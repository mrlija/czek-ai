'use strict';
// Spouští `opencode serve` na pozadí (bez konzolového okna). Server zároveň servíruje
// grafické rozhraní OpenCode, které Zdarma zobrazí ve vlastním okně.
const { spawn, spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { npmGlobalRoots, spawnDetached, killTree } = require('./platform');

const IS_WIN = process.platform === 'win32';
const EXE = IS_WIN ? 'opencode.exe' : 'opencode';

// Složky, kam czek-ai OpenCode a Git Bash sama nainstaluje, když chybí (src/installer.js); nastaví je main.js.
let localDir = null;
let localGitDir = null;
const setLocalDir = (d) => { localDir = d; };
const setLocalGitDir = (d) => { localGitDir = d; };

function findOpencode() {
  const cands = [
    process.env.OPENCODE_BIN,
    ...npmGlobalRoots().map((r) => path.join(r, 'opencode-ai', 'bin', EXE)), // %APPDATA%\npm (Win), npm root -g (mac/Linux)
    path.join(os.homedir(), '.opencode', 'bin', EXE), // oficiální instalační skript
    ...String(process.env.PATH || '').split(path.delimiter).map((d) => d && path.join(d, EXE)),
    localDir && path.join(localDir, EXE), // vlastní instalace czek-ai (jen když jiná není)
  ].filter(Boolean);
  return cands.find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } }) || null;
}

// Git Bash pro nástroj „bash“ v OpenCode. Bez proměnné SHELL (Zdarma spuštěná z plochy) OpenCode na
// Windows vezme PowerShell a modely, učené na bashi, v něm zápasí s uvozovkami (živý záznam 8. 11.:
// „PowerShell is mangling the quotes in my node -e command“, několik kroků navíc).
function findGitBash() {
  if (!IS_WIN) return null;
  const pf = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs')];
  const cands = [
    process.env.OPENCODE_GIT_BASH_PATH,
    ...String(process.env.PATH || '').split(path.delimiter).filter((d) => d && fs.existsSync(path.join(d, 'git.exe'))).map((d) => path.join(d, '..', 'bin', 'bash.exe')),
    ...pf.filter(Boolean).map((d) => path.join(d, 'Git', 'bin', 'bash.exe')),
  ].filter(Boolean);
  if (process.env.ZDARMA_IGNORE_SYSTEM_GIT) cands.length = 0; // test: chovat se jako PC bez Gitu
  if (localGitDir) cands.push(path.join(localGitDir, 'bin', 'bash.exe'));
  return cands.map((p) => path.resolve(p)).find((p) => { try { return fs.statSync(p).size > 0; } catch { return false; } }) || null;
}

// Git na macOS. /usr/bin/git je jen záskok: když chybí Command Line Tools, jeho spuštění otevře dialog instalátoru.
// Proto se ten záskok nespouští, dokud neexistuje skutečný git z xcode-select -p nebo z /Library/Developer/CommandLineTools.
function findSystemGit(opts = {}) {
  const platform = opts.platform || process.platform;
  if (platform !== 'darwin') return null;
  const env = opts.env || process.env;
  const spawnFn = opts.spawnSync || spawnSync;
  const exists = opts.exists || ((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } });
  let clt;
  const realClt = () => {
    if (clt !== undefined) return clt;
    clt = null;
    const found = [];
    try {
      const r = spawnFn('xcode-select', ['-p'], { encoding: 'utf8', timeout: 8000, windowsHide: true });
      const dev = r && r.status === 0 ? String(r.stdout || '').trim() : '';
      if (dev) found.push(path.join(dev, 'usr', 'bin', 'git'));
    } catch {}
    found.push('/Library/Developer/CommandLineTools/usr/bin/git');
    clt = found.find((p) => exists(p)) || null;
    return clt;
  };
  const versionOk = (bin) => {
    try {
      const r = spawnFn(bin, ['--version'], { encoding: 'utf8', timeout: 8000, windowsHide: true });
      return !!(r && r.status === 0 && /git version/i.test(String(r.stdout || '')));
    } catch { return false; }
  };
  const cands = [
    ...String(env.PATH || '').split(path.delimiter).filter(Boolean).map((d) => path.join(d, 'git')),
    '/opt/homebrew/bin/git',
    '/usr/local/bin/git',
  ];
  const seen = new Set();
  for (const bin of cands) {
    if (!bin || seen.has(bin)) continue;
    seen.add(bin);
    if (bin === '/usr/bin/git' && !realClt()) continue;
    if (!exists(bin)) continue;
    if (versionOk(bin)) return bin;
  }
  const cltBin = realClt();
  if (cltBin && !seen.has(cltBin) && versionOk(cltBin)) return cltBin;
  return null;
}

function serveEnv(base = process.env) {
  const env = { ...base };
  if (IS_WIN && !env.SHELL) { const b = findGitBash(); if (b) env.SHELL = b; }
  // macOS: prázdný SHELL (Finder) → bash. SHELL, který volající už nastavil, se nepřepisuje.
  if (process.platform === 'darwin' && !env.SHELL) env.SHELL = '/bin/bash';
  if (env.XDG_DATA_HOME && !env.OPENCODE_DATA_DIR) env.OPENCODE_DATA_DIR = path.join(env.XDG_DATA_HOME, 'opencode');
  return env;
}

/**
 * Jestli nástroj patří do seznamu pro systémový prompt. Na macOS se git počítá jen když
 * findSystemGit vrátí cestu (zástup /usr/bin/git bez Command Line Tools ne). Ostatní názvy jdou přes has().
 */
function toolIncluded(name, has, findGit = findSystemGit, platform = process.platform) {
  if (name === 'git' && platform === 'darwin') return !!(typeof findGit === 'function' ? findGit() : findGit);
  return !!has(name);
}

const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer();
  s.once('error', reject);
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
});

/** Úvodní stránka OpenCode. 1.19.5 má `<title>OpenCode</title>`, 2.4.6 `<title data-sm>OpenCode</title>`. */
function isOpencodePage(html) {
  return /<title\b[^>]*>\s*OpenCode\s*<\/title>/i.test(String(html || ''));
}

/** Heslo z `opencode serve` nepatří do dialogu. */
function redactOpencodeLog(text) {
  return String(text || '').replace(/server password\s+\S+/gi, 'server password <skryto>');
}

/** Basic auth, kterou web OpenCode 2 posílá jako `opencode:<heslo>`. */
function opencodeBasicHeader(password) {
  if (!password) return {};
  return { authorization: 'Basic ' + Buffer.from(`opencode:${password}`, 'utf8').toString('base64') };
}

/** Jednorázový odkaz, který prohlížeči nastaví cookie a přesměruje do aplikace. */
function opencodeConnectUrl(base, code) {
  return new URL(`/auth/connect/${encodeURIComponent(code)}`, base).href;
}

/** `Set-Cookie` z párování. Cesta `/auth/connect/…` není cesta rozhraní OpenCode 2. */
function parseSessionCookie(header) {
  const raw = String(header || '').split(',')[0].trim();
  const m = /^([^=;\s]+)=([^;]*)/.exec(raw);
  if (!m || !m[1].startsWith('opencode_session_')) return null;
  return { name: m[1], value: m[2] };
}

async function isOpencodeAt(port) {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(1500) });
    return r.ok && isOpencodePage(await r.text());
  } catch { return false; }
}

class OpencodeServer {
  constructor() { this.child = null; this.port = null; this.log = []; this.password = null; }

  get url() { return this.port ? `http://127.0.0.1:${this.port}/` : null; }

  authHeaders() { return opencodeBasicHeader(this.password); }

  /** OpenCode 2 bez hesla vrátí 401. 1.19.5 /api/info nemá (404) a heslo nechce. */
  async authed(port = this.port) {
    if (!port) return false;
    try {
      const r = await fetch(`http://127.0.0.1:${port}/api/info`, { headers: this.authHeaders(), signal: AbortSignal.timeout(1500) });
      if (r.ok || r.status === 404) return true;
      return false;
    } catch { return false; }
  }

  /**
   * Cookie relace pro okno. Párovací odkaz se nenačítá v okně: OpenCode 2 ho nezná jako cestu
   * a vyhodí „Unrecognised route!“.
   */
  async sessionCookie() {
    if (!this.url || !this.password) return null;
    try {
      const paired = await fetch(new URL('/api/pair', this.url), {
        method: 'POST',
        headers: { ...this.authHeaders(), 'content-type': 'application/json' },
        body: '{}',
        signal: AbortSignal.timeout(5000),
      });
      if (!paired.ok) return null;
      const code = (await paired.json()).code;
      if (!code) return null;
      const r = await fetch(opencodeConnectUrl(this.url, code), {
        redirect: 'manual',
        headers: { accept: 'text/html' },
        signal: AbortSignal.timeout(5000),
      });
      const lines = typeof r.headers.getSetCookie === 'function' ? r.headers.getSetCookie() : [r.headers.get('set-cookie') || ''];
      for (const line of lines) {
        const cookie = parseSessionCookie(line);
        if (cookie) return cookie;
      }
      return null;
    } catch { return null; }
  }

  /** Běží v některém projektu agent? (stav relací přes API serveru) */
  async busy() {
    if (!this.port) return false;
    const base = `http://127.0.0.1:${this.port}`;
    const get = async (p) => (await fetch(base + p, { headers: this.authHeaders(), signal: AbortSignal.timeout(3000) })).json();
    try {
      const projects = await get('/project');
      // IT 43: kořenový worktree ('/' a kořeny disků Windows) z dotazu vynecháme – GET
      // /session/status?directory=/ na serveru instanci s directory=/ VYTVOŘÍ a rozběhne její
      // bootstrap (sken celého filesystemu, 1–2 jádra CPU), který blokuje vydávání dokumentů →
      // obnova okna si tím svůj vlastní zásah zhoršila (živý záznam IT 42: run-1 fulllog
      // 12:18:56.005, 7 ms po frozen verdictu; deterministicky test/oc-busy-root.js). Agent v '/'
      // neběží – root URL vždy nasměruje na projekt (IT 35) – a výchozí instanci (cwd) dotaz
      // bez directory pořád pokryje.
      const isRootDir = (d) => d === '/' || /^[A-Za-z]:[\\/]?$/i.test(d);
      const dirs = [undefined, ...(Array.isArray(projects) ? projects.map((p) => p.worktree).filter((d) => d && !isRootDir(d)) : [])];
      for (const d of dirs) {
        const st = await get('/session/status' + (d ? `?directory=${encodeURIComponent(d)}` : ''));
        if (Object.values(st || {}).some((s) => s && s.type && s.type !== 'idle')) return true;
      }
      return false;
    } catch { return true; } // radši počkat, než shodit rozdělanou práci
  }

  /** Spustí server (nebo vrátí běžící). Vyhodí chybu s pochopitelnou zprávou. */
  async start(preferredPort = 4096, cwd = os.homedir(), attempt = 1) {
    this.cwd = cwd;
    // OpenCode 2.4.6 si jinak vymyslí heslo a web chce párování. Tohle heslo zná jen tenhle proces.
    if (!this.password) this.password = process.env.OPENCODE_SERVER_PASSWORD || crypto.randomBytes(24).toString('base64url');
    if (this.child && this.port && await isOpencodeAt(this.port) && await this.authed(this.port)) return this.url;
    const bin = findOpencode();
    if (!bin) throw new Error('OpenCode není nainstalovaný. Nainstaluj ho příkazem: npm i -g opencode-ai');
    let port = preferredPort;
    if (await isOpencodeAt(port)) {
      if (await this.authed(port)) { this.port = port; return this.url; } // náš server, nebo 1.19.5 bez hesla
      port = await freePort(); // cizí zamčený OpenCode na preferredPort necháme být
    }
    try { await new Promise((res, rej) => { const s = net.createServer(); s.once('error', rej); s.listen(port, '127.0.0.1', () => s.close(res)); }); } catch { port = await freePort(); }
    this.log = [];
    const child = spawn(bin, ['serve', '--port', String(port), '--hostname', '127.0.0.1', ...(this.extraArgs || [])], {
      cwd: fs.existsSync(cwd) ? cwd : os.homedir(), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...serveEnv(), OPENCODE_SERVER_PASSWORD: this.password },
      detached: spawnDetached(),
    });
    const keep = (d) => { this.log.push(String(d)); if (this.log.length > 200) this.log.shift(); try { this.onOutput?.(d); } catch {} };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    child.on('exit', () => { if (this.child === child) { this.child = null; this.port = null; } });
    this.child = child;
    this.port = port;
    for (let i = 0; i < 120; i++) { // až 60 s (první start si stahuje balíčky poskytovatelů)
      if (await isOpencodeAt(port)) return this.url;
      if (!this.child) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    const tail = redactOpencodeLog(this.log.join('').slice(-600));
    this.stop();
    // databázi chvíli drží jiný (končící) OpenCode – 27. 11. to shodilo start na „database is locked“ → zkusit znovu
    if (attempt < 4 && /database is locked/i.test(tail)) { await new Promise((r) => setTimeout(r, 3000)); return this.start(preferredPort, cwd, attempt + 1); }
    throw new Error(`OpenCode server se nespustil.${tail ? '\n' + tail : ''}`);
  }

  stop() {
    const c = this.child;
    this.child = null;
    this.port = null;
    if (!c || c.exitCode != null) return;
    killTree(c);
  }

  async restart() {
    const p = this.port;
    this.stop();
    await new Promise((r) => setTimeout(r, 400)); // ať se port uvolní
    return this.start(p || 4096, this.cwd);
  }
}

module.exports = { OpencodeServer, findOpencode, isOpencodeAt, isOpencodePage, redactOpencodeLog, opencodeBasicHeader, opencodeConnectUrl, parseSessionCookie, findGitBash, findSystemGit, serveEnv, toolIncluded, setLocalDir, setLocalGitDir };
