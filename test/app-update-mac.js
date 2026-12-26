// Dva vlastní balíky, lokální vydání, skrytý restart. Zdrojová .app se pouze kopíruje.
// OPENCODE_BIN=… node test/app-update-mac.js <starší.app> <novější-mac-arm64.zip>
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');
const { sha256File } = require('../src/releaseUpdate');
const { killTree } = require('./app-replica');
const cdp = require('./app-cdp');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const [source, zip] = process.argv.slice(2);
if (process.platform !== 'darwin' || !source || !zip) {
  console.log('app-update-mac SKIP (vyžaduje Mac, starší .app a novější ZIP)');
  process.exit(0);
}
const match = /^czek-ai-(\d+\.\d+\.\d+)-mac-(arm64|x64)\.zip$/.exec(path.basename(zip));
assert.equal(match?.[2], process.arch);
const version = match[1];
const digest = sha256File(zip);
const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'czek-upgrade-')));
const bind = (server) => new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', () => resolve(server.address().port));
});
async function freePort() {
  const server = http.createServer();
  const port = await bind(server);
  server.close();
  return port;
}
const server = http.createServer((req, res) => {
  if (req.url === '/app.zip') { fs.createReadStream(zip).pipe(res); return; }
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ tag_name: 'v' + version, assets: [{ name: path.basename(zip),
    browser_download_url: `http://127.0.0.1:${server.address().port}/app.zip`, size: fs.statSync(zip).size, digest: 'sha256:' + digest }] }));
});
async function run(action) {
  const dir = (name) => { const p = path.join(root, action, name); fs.mkdirSync(p, { recursive: true }); return p; };
  const bundle = path.join(dir('Applications'), 'czek-ai.app');
  execFileSync('/usr/bin/ditto', [path.resolve(source), bundle]);
  const installed = () => execFileSync('/usr/libexec/PlistBuddy', ['-c', 'Print :CFBundleShortVersionString', path.join(bundle, 'Contents/Info.plist')], { encoding: 'utf8' }).trim();
  const old = installed();
  assert.notEqual(old, version);
  const ud = dir('profile'), bin = dir('bin'), project = dir('project');
  const settings = path.join(ud, 'settings.json');
  fs.writeFileSync(settings, JSON.stringify({ lang: 'cs', wizardDone: true, router: 'zdarma', providers: {}, lastCwd: project }));
  // Místo spuštění přes Finder zaznamenat přesný cíl a spustit jej s izolovaným profilem níže.
  const opened = path.join(bin, 'opened');
  fs.writeFileSync(path.join(bin, 'open'), '#!/bin/sh\nprintf "%s\\n" "$1" >> "$OPEN_LOG"\n', { mode: 0o755 });
  const port = await freePort(), debug = await freePort();
  const env = { ...process.env, HOME: dir('home'), TMPDIR: dir('tmp'), ZDARMA_USER_DATA: ud, ZDARMA_DOCS: dir('docs'),
    XDG_CONFIG_HOME: dir('config'), XDG_DATA_HOME: dir('data'), XDG_STATE_HOME: dir('state'), XDG_CACHE_HOME: dir('cache'),
    ZDARMA_HIDDEN: '1', ZDARMA_OC_PORT: String(port), ZDARMA_BRIDGE_PORT: String(await freePort()),
    CZEK_KEYS_FILE: path.join(ud, 'keys.json'), CZEK_UPDATE_API: `http://127.0.0.1:${server.address().port}/release`,
    CZEK_UPDATE_WEB: 'http://127.0.0.1:9', CZEK_UPDATE_DELAY_MS: '1000', OPEN_LOG: opened, PATH: bin + ':/usr/bin:/bin:/usr/sbin:/sbin' };
  delete env.CZEK_NO_AUTO_UPDATE;
  delete env.CZEK_UPDATE_KIND;
  const start = () => spawn(path.join(bundle, 'Contents/MacOS/czek-ai'), ['--use-mock-keychain', `--remote-debugging-port=${debug}`], { env, detached: true, stdio: 'ignore' });
  const ev = (expr) => cdp.evaluate(debug, `127.0.0.1:${port}`, expr).catch(() => null);
  const until = async (probe, reason) => {
    for (let i = 0; i < 180; i++) { if (await probe()) return; await wait(500); }
    throw new Error(action + ': ' + reason);
  };
  let child = start();
  try {
    await until(() => ev('!!document.querySelector("[data-czek-upgrade] .cu-go")'), 'chybí karta');
    const downloaded = path.join(ud, 'czek-ai-update', path.basename(zip));
    assert.equal(sha256File(downloaded), digest);
    if (action === 'settings') {
      await ev('void window.__czekOpenSettings("general")');
      const button = `[...document.querySelectorAll('[data-czek-settings] button')].find(b => b.textContent.includes('Aktualizovat a restartovat'))`;
      await until(() => ev('!!' + button), 'chybí akce v nastavení');
      await ev(button + '.click()');
    } else {
      if (action === 'damaged') fs.truncateSync(downloaded, 20);
      await ev('document.querySelector("[data-czek-upgrade] .cu-go").click()');
    }
    if (action === 'damaged') {
      await wait(2000);
      assert.equal(installed(), old);
      assert.equal(child.exitCode, null);
      assert.ok(!fs.existsSync(opened));
      assert.ok(await ev('!document.querySelector("[data-czek-upgrade] .cu-go").disabled'));
    } else {
      await until(() => fs.existsSync(opened), 'pomocný proces aplikaci znovu neotevřel');
      assert.equal(fs.readFileSync(opened, 'utf8'), bundle + '\n');
      assert.equal(installed(), version);
      execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', bundle]);
      child = start();
      await until(() => ev('!!document.body'), 'chybí okno po aktualizaci');
      assert.equal(JSON.parse(fs.readFileSync(settings, 'utf8')).wizardDone, true);
    }
    console.log('app-update-mac OK', action, old, '→', installed());
  } finally { killTree(child); await wait(1500); }
}
(async () => {
  try {
    await bind(server);
    for (const action of ['damaged', 'card', 'settings']) await run(action);
  } finally {
    server.close();
    fs.rmSync(root, { force: true, recursive: true, maxRetries: 3 });
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
