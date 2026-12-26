'use strict';
// Dev verze z klonu soukromého repa (uživatel 26. 11.: „dej mi na plochu dev verzi, která si sama bude stahovat
// updates z private repa“). Běží ze zdrojáků (electron.exe z node_modules klonu, tools/dev-install.js), nové commity
// z origin/main stahuje sama na pozadí (git fetch s přihlášením gitu uživatele – žádný token v appce).
//  - změny mimo kód appky (docs/, test/, tools/…) → sloučí hned, restart netřeba;
//  - změny kódu (src/, skills/, build/, package*.json) → použije při startu, za běhu lišta „Restartovat“;
//  - změna závislostí → po ukončení appky pomocný skript: sloučit, npm install, spustit znovu.
// Během aktualizace závislostí je v klonu značka .git/czek-dev-updating: další spuštění hned skončí (27. 11.: druhý
// klik během npm install spustil starý kód, který pak spadl do starého chatového okna) a skript ukazuje okno s průběhem.
// Jen klon se značkou .git/czek-dev-channel (pracovní repo, ze kterého běží testy, se nikdy samo nemění) a jen čistý
// klon na větvi main bez vlastních commitů (nic se nepřepíše).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile, spawn } = require('child_process');

const MARK = 'czek-dev-channel';
const BRANCH = 'main';
const UP = `origin/${BRANCH}`;
const BUSY = 'czek-dev-updating';
const BUSY_MS = 5 * 60e3; // starší značka = skript spadl, nesmí blokovat spouštění
const busyFile = (dir) => path.join(dir, '.git', BUSY);
function updating(dir) {
  try { return Date.now() - fs.statSync(busyFile(dir)).mtimeMs < BUSY_MS; } catch { return false; }
}
// co appka za běhu načítá ze složky (zbytek repa jsou dokumenty, testy a nástroje)
const RUNTIME = /^(src|skills|build)\/|^package(-lock)?\.json$/;
const DEPS = /^package(-lock)?\.json$/;

/** Kořen dev klonu, nebo null (zabalená appka, pracovní repo bez značky). */
function devRoot(dir) {
  try { return fs.existsSync(path.join(dir, '.git', MARK)) ? dir : null; } catch { return null; }
}

function git(dir, args, ms = 20000) {
  return new Promise((resolve) => {
    execFile('git', args, { cwd: dir, timeout: ms, windowsHide: true, maxBuffer: 4 << 20,
      // nikdy se na nic neptat (okno správce přihlášení, výzva v konzoli): bez přihlášení fetch prostě selže
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GIT_ASKPASS: '' } },
    (err, out, errOut) => resolve({ ok: !err, out: String(out || '').trim(), err: String(errOut || err?.message || '').trim().split('\n').pop() }));
  });
}

const fetch = (dir, ms = 30000) => git(dir, ['fetch', '--quiet', 'origin', BRANCH], ms);

/** Kde klon je vůči origin/main (bez sítě, z posledního fetch). */
async function status(dir) {
  const [head, up, branch, dirty, behind, ahead] = await Promise.all([
    git(dir, ['rev-parse', '--short', 'HEAD']), git(dir, ['rev-parse', '--short', UP]),
    git(dir, ['rev-parse', '--abbrev-ref', 'HEAD']), git(dir, ['status', '--porcelain', '--untracked-files=no']),
    git(dir, ['rev-list', '--count', `HEAD..${UP}`]), git(dir, ['rev-list', '--count', `${UP}..HEAD`]),
  ]);
  const s = { head: head.out, up: up.out, branch: branch.out, dirty: !!dirty.out, behind: Number(behind.out) || 0, ahead: Number(ahead.out) || 0, files: [], subject: '' };
  if (s.behind) {
    s.files = (await git(dir, ['diff', '--name-only', 'HEAD', UP])).out.split('\n').filter(Boolean);
    s.subject = (await git(dir, ['log', '-1', '--format=%s', UP])).out;
  }
  s.canApply = s.behind > 0 && !s.ahead && !s.dirty && s.branch === BRANCH;
  s.restart = s.files.some((f) => RUNTIME.test(f));
  s.deps = s.files.some((f) => DEPS.test(f));
  s.why = !s.behind ? 'aktuální' : s.branch !== BRANCH ? `větev ${s.branch}` : s.dirty ? 'změněné soubory v klonu' : s.ahead ? `${s.ahead} vlastních commitů` : '';
  return s;
}

const merge = (dir) => git(dir, ['merge', '--ff-only', '--quiet', UP]);

/** Pomocný skript po ukončení appky: počká na konec procesu, sloučí, npm install, spustí appku znovu. */
function helperScript({ dir, pid, exe, args = [], log }) {
  const q = (s) => `"${String(s).replace(/"/g, '')}"`;
  return [
    '@echo off', 'chcp 65001 >nul', 'title czek-ai dev - aktualizace', 'echo Aktualizuji czek-ai dev, za chvili se spusti sama. Znovu nespoustej.', 'set GIT_TERMINAL_PROMPT=0', 'set GCM_INTERACTIVE=never',
    `cd /d ${q(dir)}`,
    `:wait`, `tasklist /FI "PID eq ${pid}" 2>nul | find "${pid}" >nul && (ping -n 2 127.0.0.1 >nul & goto wait)`,
    `echo [%date% %time%] dev aktualizace se závislostmi >> ${q(log)}`,
    `git merge --ff-only ${UP} >> ${q(log)} 2>&1`,
    // npm install (ne npm ci: ten by při chybě sítě smazal node_modules i s electron.exe → zástupce na ploše mrtvý)
    `call npm install --no-audit --no-fund >> ${q(log)} 2>&1`,
    // npm umí přepsat package-lock.json jiným formátem → klon by byl „změněný“ a další aktualizace by se zastavily
    `git checkout -- package-lock.json package.json >nul 2>&1`,
    `del /q ${q(busyFile(dir))} >nul 2>&1`,
    `start "" ${q(exe)} ${args.map(q).join(' ')}`,
    '',
  ].join('\r\n');
}

/** Stejný pomocník pro macOS/Linux: počká na konec procesu, sloučí, npm install, spustí znovu. */
function helperScriptPosix({ dir, pid, exe, args = [], log }) {
  const q = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
  return [
    '#!/bin/sh',
    'export GIT_TERMINAL_PROMPT=0 GCM_INTERACTIVE=never',
    `while kill -0 ${Number(pid)} 2>/dev/null; do sleep 1; done`,
    `cd ${q(dir)} || exit 1`,
    `echo "[dev] $(date '+%Y-%m-%d %H:%M:%S') aktualizace se závislostmi" >> ${q(log)}`,
    `git -c credential.helper= -c core.askPass=true merge --ff-only ${UP} >> ${q(log)} 2>&1`,
    `npm install --no-audit --no-fund >> ${q(log)} 2>&1`,
    `git checkout -- package-lock.json package.json >> ${q(log)} 2>&1`,
    `rm -f ${q(busyFile(dir))}`,
    `${q(exe)}${args.map((a) => ' ' + q(a)).join('')} >/dev/null 2>&1 &`,
    '',
  ].join('\n');
}

/** Cesta k .app z process.execPath: …/Jméno.app/Contents/MacOS/binárka → …/Jméno.app. Jinak null. */
function macBundleFromExec(execPath) {
  const parts = path.resolve(String(execPath || '')).split(path.sep);
  const i = parts.lastIndexOf('Contents');
  if (i < 1 || !parts[i - 1].endsWith('.app') || parts[i + 1] !== 'MacOS' || i + 3 !== parts.length) return null;
  return parts.slice(0, i).join(path.sep);
}

/**
 * Výměna běžícího .app ze zipu vydání. /bin/sh, oddělený proces: počká, až pid appky skončí, rozbalí zip,
 * vyžaduje právě jedno *.app nahoře nebo o úroveň níž (jinak skončí nenulově a staré .app nechá),
 * smaže com.apple.quarantine jen u toho nového, nahradí balík a otevře ho.
 */
function helperScriptMac({ pid, zip, bundle, log }) {
  const q = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
  return [
    '#!/bin/sh',
    `while kill -0 ${Number(pid)} 2>/dev/null; do sleep 1; done`,
    `tmp=$(mktemp -d ${q(path.join(path.dirname(bundle), '.czek-update.XXXXXXXX'))}) || exit 1`,
    `trap 'if [ ! -e "$tmp/previous.app" ]; then rm -rf "$tmp"; fi' EXIT`,
    `mkdir "$tmp/stage" || exit 1`,
    `unzip -q ${q(zip)} -d "$tmp/stage" || exit 1`,
    `count=$(find "$tmp/stage" -maxdepth 2 -type d -name '*.app' | wc -l | tr -d ' ')`,
    `[ "$count" = 1 ] || exit 1`,
    `app=$(find "$tmp/stage" -maxdepth 2 -type d -name '*.app' | head -n 1)`,
    `[ -x "$app/Contents/MacOS/czek-ai" ] || exit 1`,
    `xattr -dr com.apple.quarantine "$app" || exit 1`,
    `mv ${q(bundle)} "$tmp/previous.app" || exit 1`,
    `if ! mv "$app" ${q(bundle)} || ! open ${q(bundle)}; then`,
    `  if [ -e ${q(bundle)} ]; then mv ${q(bundle)} "$tmp/failed.app" || { trap - EXIT; exit 1; }; fi`,
    `  mv "$tmp/previous.app" ${q(bundle)} || { trap - EXIT; exit 1; }`,
    `  exit 1`,
    `fi`,
    `rm -rf "$tmp/previous.app"`,
    `echo "replaced" >> ${q(log)}`,
    '',
  ].join('\n');
}

async function spawnMacAppUpdate(opts) {
  fs.accessSync(path.dirname(opts.bundle), fs.constants.W_OK);
  const script = helperScriptMac(opts);
  const child = spawn('/bin/sh', ['-c', script], { detached: true, stdio: 'ignore' });
  await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('spawn', resolve);
  });
  child.unref();
}

function spawnHelper(opts) {
  const win = process.platform === 'win32';
  const file = path.join(os.tmpdir(), `czek-dev-update-${Date.now()}${win ? '.cmd' : '.sh'}`);
  fs.writeFileSync(file, win ? helperScript(opts) : helperScriptPosix(opts));
  if (!win) fs.chmodSync(file, 0o700);
  fs.writeFileSync(busyFile(opts.dir), new Date().toISOString() + '\n');
  if (win) {
    // okno s průběhem (samo se zavře); hidden: testy bez oken. „start“ dá skriptu vlastní viditelnou konzoli.
    const argv = opts.hidden ? ['/c', file] : ['/c', 'start', '/wait', '', 'cmd.exe', '/c', file];
    spawn('cmd.exe', argv, { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  } else {
    spawn('/bin/sh', [file], { detached: true, stdio: 'ignore' }).unref();
  }
  return file;
}

/**
 * Při startu dev verze (před oknem): fetch (krátký limit, offline nevadí) a nové commity použít.
 * → 'relaunch' (sloučeno, appka se má spustit znovu), 'helper' (závislosti: appka skončí, skript ji spustí),
 *   'merged' (jen dokumenty – běží se dál), nebo null (nic / nejde).
 */
async function startup(dir, { log = () => {}, fetchMs = 6000, helper = null } = {}) {
  if (updating(dir)) { log('[dev] právě běží aktualizace → toto spuštění končí'); return 'busy'; }
  const f = await fetch(dir, fetchMs);
  if (!f.ok) log('[dev] fetch nevyšel (použije se poslední stažený stav):', f.err);
  const s = await status(dir);
  if (!s.behind) return null;
  if (!s.canApply) { log('[dev] nové commity', `${s.head}→${s.up}`, 'nejdou použít:', s.why); return null; }
  if (s.deps && helper) { log('[dev] nové závislosti', `${s.head}→${s.up}`, '→ npm install po ukončení'); spawnHelper({ dir, ...helper }); return 'helper'; }
  const m = await merge(dir);
  if (!m.ok) { log('[dev] sloučení selhalo:', m.err); return null; }
  log('[dev] aktualizováno', `${s.head}→${s.up}`, s.subject, s.restart ? '→ nové spuštění' : '(bez restartu)');
  return s.restart ? 'relaunch' : 'merged';
}

/**
 * Za běhu (každých pár minut): fetch; změny mimo kód appky sloučí hned, jinak vrátí stav pro lištu.
 * → { behind, up, subject, … } když čeká restart, jinak null.
 */
async function poll(dir, { log = () => {} } = {}) {
  const f = await fetch(dir);
  if (!f.ok) return null;
  const s = await status(dir);
  if (!s.canApply) { if (s.behind) log('[dev] nové commity nejdou použít:', s.why); return null; }
  if (!s.restart) {
    const m = await merge(dir);
    log('[dev] sloučeny změny mimo appku', `${s.head}→${s.up}`, m.ok ? '' : m.err);
    return null;
  }
  return s;
}

module.exports = { BUSY, updating, MARK, RUNTIME, devRoot, git, fetch, status, merge, helperScript, helperScriptPosix, helperScriptMac, macBundleFromExec, spawnMacAppUpdate, spawnHelper, startup, poll };
