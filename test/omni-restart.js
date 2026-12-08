// Skutečný OmniRoute v dočasné složce: když ho zabije cizí program, ozve se onExit (Zdarma ho spustí znovu);
// ukončení přes stop() onExit nevolá. Živě 8. 11.: agent spustil `taskkill //F //IM node.exe`.
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { OmniRoute } = require('../src/omniroute');
const { killTree } = require('../src/platform');
// jako sousední omni-probe-* testy: OmniRoute z czek-bench, ne jen globální instalace (find() v src/omniroute.js)
process.env.ZDARMA_OMNIROUTE_ROOT ||= path.join(os.homedir(), '.local/share/czek-bench/node_modules/omniroute');

// IT 57: stejná smlouva jako omni-probe-gate-safety/probe-restart (IT 55) – archiv výsledku + úklid tmp.
const RESULTS_DIR = path.join(__dirname, '..', 'docs/research/loop-czek-perf-qwen4/results');
function archiveRun(name, payload) {
  try {
    const ts = new Date().toISOString().replace(/:/g, '-').slice(0, 19);
    fs.mkdirSync(RESULTS_DIR, { recursive: true });
    fs.writeFileSync(path.join(RESULTS_DIR, `${name}-${ts}.json`), JSON.stringify(payload, null, 1));
  } catch { /* archiv je best-effort – kvůli FS ať test nepadá */ }
}
function sweepStaleTmp(prefix, maxAgeMs = 2 * 3600 * 1000) {
  try {
    for (const n of fs.readdirSync(os.tmpdir())) {
      if (!n.startsWith(prefix)) continue;
      const p = path.join(os.tmpdir(), n);
      try { if (Date.now() - fs.statSync(p).mtimeMs > maxAgeMs) fs.rmSync(p, { recursive: true, force: true }); } catch { /* složku právě někdo používá */ }
    }
  } catch { /* tmp nedostupné */ }
}
sweepStaleTmp('zd-omni-restart-');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zd-omni-restart-'));
  let exits = 0;
  const eng = new OmniRoute({ dataDir: dir, onExit: () => { exits++; } });
  try {
    await eng.start();
    // „cizí“ zabití celého stromu. OmniRoute běží detached (src/omniroute.js), takže killTree
    // trefí skupinu: Windows taskkill /T, Unix signál skupině. Samotný SIGKILL obalu nechává
    // vnouče (server) a /proc na macOS není.
    killTree(eng.proc, process.platform, { signal: 'SIGKILL' });
    for (let i = 0; i < 40 && !exits; i++) await new Promise((r) => setTimeout(r, 250));
    assert.strictEqual(exits, 1, 'onExit po cizím zabití');
    assert.strictEqual(eng.ready, false);

    const eng2 = new OmniRoute({ dataDir: dir, onExit: () => { exits++; } });
    await eng2.start();
    await eng2.stop(); // IT 57: await stop() – promise vyřeší, když child opravdu skončí (smlouva src/omniroute.js)
    await new Promise((r) => setTimeout(r, 2000));
    assert.strictEqual(exits, 1, 'stop() nesmí volat onExit');
    console.log('omni-restart OK');
    archiveRun('omni-restart', { when: new Date().toISOString(), platform: process.platform, exits, ok: true });
  } finally {
    // IT 57: await stop() + rmSync s opakováním – bez awaita ENOTEMPTY z flushe childa nechává zd-omni-restart-* v tmp
    try { await eng.stop(); } catch {}
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch {}
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
