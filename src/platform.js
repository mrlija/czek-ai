'use strict';
// Společné rozdíly mezi Windows a Unixem (macOS/Linux), aby se neopakovaly v každém modulu zvlášť.
// Funkce berou platformu jako argument – díky tomu je lze otestovat i na jiném operačním systému.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');

const WIN = process.platform === 'win32';
const MAC = process.platform === 'darwin';

/** Cesta k Node.js v přenosné instalaci: Windows má node.exe v kořeni, Unix bin/node. */
const nodeRel = (platform = process.platform) => (platform === 'win32' ? 'node.exe' : path.join('bin', 'node'));
const nodeIn = (dir, platform = process.platform) => path.join(dir, nodeRel(platform));

let npmRootCache;
function npmRoot() {
  if (npmRootCache !== undefined) return npmRootCache;
  npmRootCache = null;
  try {
    const r = spawnSync('npm', ['root', '-g'], { encoding: 'utf8', windowsHide: true, timeout: 10000 });
    const out = String(r.stdout || '').trim().split(/\r?\n/).filter(Boolean).pop();
    if (r.status === 0 && out && path.isAbsolute(out)) npmRootCache = out;
  } catch {}
  return npmRootCache;
}

/** Kam se instalují globální npm balíčky (OmniRoute, OpenCode). Pořadí = priorita. */
function npmGlobalRoots(platform = process.platform, env = process.env) {
  if (platform === 'win32') return env.APPDATA ? [path.join(env.APPDATA, 'npm', 'node_modules')] : [];
  const home = os.homedir();
  const roots = platform === 'darwin'
    ? [npmRoot(), '/opt/homebrew/lib/node_modules', '/usr/local/lib/node_modules']
    : [npmRoot(), '/usr/local/lib/node_modules', '/usr/lib/node_modules'];
  roots.push(path.join(home, '.npm-global', 'lib', 'node_modules'));
  return [...new Set(roots.filter(Boolean))];
}

/** file:// URL pro import ESM modulu: pathToFileURL escapuje mezery i diakritiku na obou platformách. */
const fileUrl = (p) => pathToFileURL(p).href;

/** Spuštění potomka v nové skupině procesů – na Unixu bez toho nejde ukončit celý strom přes process.kill(-pid). */
const spawnDetached = (platform = process.platform) => platform !== 'win32';

/**
 * Ukončí příkaz i jeho potomky. Windows taskkill /T, Unix signál celé skupině (viz spawnDetached).
 * @param {object} child child_process instance
 * @param {string} [platform]
 * @param {{signal?: string, spawnSync?: Function}} [deps] signal a injektovaný spawnSync pro testy
 */
function killTree(child, platform = process.platform, deps = {}) {
  if (!child || child.pid == null || child.exitCode != null) return;
  const signal = deps.signal || 'SIGTERM';
  if (platform === 'win32') {
    (deps.spawnSync || spawnSync)('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    return;
  }
  try { process.kill(-child.pid, signal); return; } catch {}
  try { child.kill(signal); } catch {}
}

/**
 * Finder spouští .app s PATH=/usr/bin:/bin:/usr/sbin:/sbin, takže Git, npm, cargo i bash dítě OpenCode
 * Homebrew a rustup nevidí. Na macOS předřadí existující ~/.cargo/bin, /opt/homebrew/bin a /usr/local/bin,
 * když tam ještě nejsou. Chybějící složku nevloží. Mění `env` na místě (dědí ho OmniRoute i OpenCode) a vrátí ho.
 * Druhý argument je platforma (testy mimo macOS).
 */
function prefixDevBins(env = process.env, platform = process.platform) {
  if (platform !== 'darwin') return env;
  const parts = String(env.PATH || '').split(path.delimiter).filter((p) => p !== '');
  const has = (d) => parts.some((p) => p.replace(/\/+$/, '') === d);
  const cargo = path.join(env.HOME || os.homedir(), '.cargo', 'bin');
  const add = [cargo, '/opt/homebrew/bin', '/usr/local/bin'].filter((d) => {
    if (has(d)) return false;
    try { return fs.statSync(d).isDirectory(); } catch { return false; }
  });
  if (add.length) env.PATH = [...add, ...parts].join(path.delimiter);
  return env;
}

/** Popis shellu do systémového promptu agenta (v češtině, stejně jako zbytek promptu). */
const shellLabel = (platform = process.platform) => platform === 'win32'
  ? 'Windows PowerShell 5.1 (powershell.exe). Používej PowerShell syntaxi: `;` místo `&&`, Get-ChildItem, Select-String…'
  : platform === 'darwin'
    ? 'bash na macOS (interaktivně bývá zsh, nástroj ale spouští bash). Používej Unixové cesty a syntaxi (`;`, `&&`, `ls`, `grep`).'
    : 'bash';

module.exports = { WIN, MAC, nodeRel, nodeIn, npmRoot, npmGlobalRoots, fileUrl, spawnDetached, killTree, prefixDevBins, shellLabel };
