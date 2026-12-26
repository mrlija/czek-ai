// Přechod na novější sestavení z plochy (src/upgrade.js): najde nejnovější czek-ai-X.Y.Z.exe, skript počká,
// dokud je stará exe zamčená (běží), pak ji nahradí. Tady bez spuštění (start: false).
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { newerBuild, upgradeScript, upgradeTarget } = require('../src/upgrade');
const { helperScriptMac, macBundleFromExec } = require('../src/devUpdate');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zd-upgrade-'));
fs.writeFileSync(path.join(dir, 'czek-ai.exe'), 'OLD');
for (const v of ['0.15.8', '0.15.10', '0.15.9']) fs.writeFileSync(path.join(dir, `czek-ai-${v}.exe`), 'NEW ' + v);
fs.writeFileSync(path.join(dir, 'czek-ai-sdileni.zip'), 'zip');
const nb = newerBuild(dir, '0.15.9');
assert.deepStrictEqual(nb && nb.version, '0.15.10', 'picks newest above current (semver, not string order)');
assert.strictEqual(newerBuild(dir, '0.15.10'), null, 'nothing newer');
if (process.platform === 'win32') {
winLock();
} else if (process.platform === 'darwin') {
  macZip();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('upgrade OK (mac zip, karanténa jen u nového .app)');
} else {
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('upgrade OK (bez Windows jen výběr)');
}

function winLock() {
const target = path.join(dir, 'czek-ai.exe');
// stará exe „běží“: PowerShell ji 4 s drží zamčenou (FileShare.None)
const lock = spawn('powershell', ['-NoProfile', '-Command', `$f=[IO.File]::Open('${target}','Open','Read','None'); Start-Sleep -Seconds 4; $f.Close()`], { windowsHide: true, stdio: 'ignore' });
const t0 = Date.now();
spawnSync('powershell', ['-NoProfile', '-Command', 'Start-Sleep -Milliseconds 800'], { windowsHide: true });
const cmd = path.join(dir, 'up.cmd');
fs.writeFileSync(cmd, upgradeScript({ from: nb.file, to: target, start: false }));
const r = spawnSync('cmd.exe', ['/c', cmd], { windowsHide: true, timeout: 60000 });
const waited = Date.now() - t0;
lock.kill();
assert.strictEqual(r.status, 0, 'script exit ' + r.status);
assert.strictEqual(fs.readFileSync(target, 'utf8'), 'NEW 0.15.10', 'replaced');
assert.ok(!fs.existsSync(nb.file), 'source moved away');
assert.ok(waited >= 3000, 'waited while the old exe was locked: ' + waited + ' ms');
// běží verzovaná czek-ai-0.15.11.exe (uživatel 14. 11. spustil rovnou ji): nová → czek-ai.exe, stará pryč
assert.deepStrictEqual(upgradeTarget(path.join(dir, 'czek-ai.exe')), { to: path.join(dir, 'czek-ai.exe'), old: null });
const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'zd-upgrade2-'));
const running = path.join(dir2, 'czek-ai-0.15.11.exe');
fs.writeFileSync(running, 'OLD 0.15.11');
fs.writeFileSync(path.join(dir2, 'czek-ai-0.15.12.exe'), 'NEW 0.15.12');
const tg = upgradeTarget(running);
assert.deepStrictEqual(tg, { to: path.join(dir2, 'czek-ai.exe'), old: running });
const nb2 = newerBuild(dir2, '0.15.11');
const lock2 = spawn('powershell', ['-NoProfile', '-Command', `$f=[IO.File]::Open('${running}','Open','Read','None'); Start-Sleep -Seconds 4; $f.Close()`], { windowsHide: true, stdio: 'ignore' });
const t2 = Date.now();
spawnSync('powershell', ['-NoProfile', '-Command', 'Start-Sleep -Milliseconds 800'], { windowsHide: true });
const cmd2 = path.join(dir2, 'up.cmd');
fs.writeFileSync(cmd2, upgradeScript({ from: nb2.file, to: tg.to, old: tg.old, start: false }));
const r2 = spawnSync('cmd.exe', ['/c', cmd2], { windowsHide: true, timeout: 60000 });
const waited2 = Date.now() - t2;
lock2.kill();
assert.strictEqual(r2.status, 0, 'script 2 exit ' + r2.status);
assert.strictEqual(fs.readFileSync(tg.to, 'utf8'), 'NEW 0.15.12', 'new version is czek-ai.exe');
assert.ok(!fs.existsSync(running), 'old versioned exe deleted');
assert.ok(!fs.existsSync(nb2.file), 'source moved away');
assert.ok(waited2 >= 3000, 'waited until the old app exited: ' + waited2 + ' ms');
setTimeout(() => {
  assert.ok(!fs.existsSync(cmd) && !fs.existsSync(cmd2), 'scripts deleted themselves');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.rmSync(dir2, { recursive: true, force: true });
  console.log(`upgrade OK (vybral 0.15.10, počkal ${Math.round(waited / 1000)} s na zamčenou exe, nahradil; běžela czek-ai-0.15.11.exe → nová je czek-ai.exe po ${Math.round(waited2 / 1000)} s, stará smazaná)`);
}, 500);
}

function macZip() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zd-macup-'));
  const bundle = path.join(root, 'Czek.app');
  const exe = path.join(bundle, 'Contents', 'MacOS', 'czek-ai');
  fs.mkdirSync(path.dirname(exe), { recursive: true });
  fs.writeFileSync(exe, 'OLD-BYTES');
  assert.equal(macBundleFromExec(exe), bundle);
  assert.equal(macBundleFromExec(path.join(root, 'Contents', 'MacOS', 'czek-ai')), null);
  const decoy = path.join(root, 'Other.app');
  fs.mkdirSync(path.join(decoy, 'Contents', 'MacOS'), { recursive: true });
  fs.writeFileSync(path.join(decoy, 'Contents', 'MacOS', 'x'), 'DECOY');
  const marked = spawnSync('/usr/bin/xattr', ['-w', 'com.apple.quarantine', '0083;00000000;;', decoy]);
  assert.equal(marked.status, 0, marked.stderr && marked.stderr.toString());

  const badStage = path.join(root, 'bad');
  for (const name of ['One.app', 'Two.app']) {
    const p = path.join(badStage, name, 'Contents', 'MacOS', 'bin');
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, name);
  }
  const badZip = path.join(root, 'bad.zip');
  assert.equal(spawnSync('zip', ['-qr', badZip, 'One.app', 'Two.app'], { cwd: badStage }).status, 0);
  let gonePid = 2147483000;
  for (let p = 200000; p < 200200; p++) {
    try { process.kill(p, 0); } catch (e) { if (e.code === 'ESRCH') { gonePid = p; break; } }
  }
  const badScript = path.join(root, 'bad.sh');
  fs.writeFileSync(badScript, helperScriptMac({ pid: gonePid, zip: badZip, bundle, log: path.join(root, 'bad.log') }));
  fs.chmodSync(badScript, 0o755);
  const bad = spawnSync('/bin/sh', [badScript], { timeout: 20000 });
  assert.notEqual(bad.status, 0, 'dva .app → nenulový konec');
  assert.equal(fs.readFileSync(exe, 'utf8'), 'OLD-BYTES', 'staré .app zůstalo');

  const stage = path.join(root, 'stage');
  const newExe = path.join(stage, 'Czek.app', 'Contents', 'MacOS', 'czek-ai');
  fs.mkdirSync(path.dirname(newExe), { recursive: true });
  fs.writeFileSync(newExe, 'NEW-BYTES', { mode: 0o755 });
  const zip = path.join(root, 'czek.zip');
  assert.equal(spawnSync('zip', ['-qr', zip, 'Czek.app'], { cwd: stage }).status, 0);
  const bin = path.join(root, 'bin');
  fs.mkdirSync(bin);
  const unzip = path.join(bin, 'unzip');
  fs.writeFileSync(unzip, `#!/bin/sh
/usr/bin/unzip "$@" || exit $?
dest=
prev=
for a in "$@"; do
  if [ "$prev" = "-d" ]; then dest=$a; fi
  prev=$a
done
app=$(/usr/bin/find "$dest" -maxdepth 2 -type d -name '*.app' | /usr/bin/head -n 1)
/usr/bin/xattr -w com.apple.quarantine "0083;00000000;;" "$app"
`);
  const openLog = path.join(root, 'opened');
  fs.writeFileSync(path.join(bin, 'open'), `#!/bin/sh\nprintf '%s\\n' "$@" >> ${JSON.stringify(openLog)}\nexit 0\n`);
  fs.chmodSync(unzip, 0o755);
  fs.chmodSync(path.join(bin, 'open'), 0o755);
  const script = path.join(root, 'up.sh');
  fs.writeFileSync(script, helperScriptMac({ pid: gonePid, zip, bundle, log: path.join(root, 'up.log') }));
  fs.chmodSync(script, 0o755);
  const failedOpen = path.join(root, 'failed-open');
  fs.mkdirSync(failedOpen);
  fs.writeFileSync(path.join(failedOpen, 'open'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  const rollback = spawnSync('/bin/sh', [script], { env: { ...process.env, PATH: `${failedOpen}:${bin}:${process.env.PATH}` }, timeout: 20000 });
  assert.notEqual(rollback.status, 0, 'neúspěšné otevření');
  assert.equal(fs.readFileSync(exe, 'utf8'), 'OLD-BYTES', 'po chybě otevření zpět původní aplikace');
  const empty = path.join(root, 'empty.zip');
  assert.equal(spawnSync('zip', ['-q', empty, 'up.sh'], { cwd: root }).status, 0);
  const missing = spawnSync('/bin/sh', ['-c', helperScriptMac({ pid: gonePid, zip: empty, bundle, log: path.join(root, 'empty.log') })]);
  assert.notEqual(missing.status, 0, 'archiv bez .app odmítnut');
  assert.equal(fs.readFileSync(exe, 'utf8'), 'OLD-BYTES');
  const r = spawnSync('/bin/sh', [script], { env: { ...process.env, PATH: `${bin}:${process.env.PATH}` }, timeout: 20000 });
  assert.equal(r.status, 0, (r.stderr && r.stderr.toString()) || (r.stdout && r.stdout.toString()));
  assert.equal(fs.readFileSync(exe, 'utf8'), 'NEW-BYTES', 'bundle bytes changed');
  const qNew = spawnSync('/usr/bin/xattr', ['-p', 'com.apple.quarantine', bundle], { encoding: 'utf8' });
  assert.notEqual(qNew.status, 0, 'quarantine cleared on the new app');
  const qOld = spawnSync('/usr/bin/xattr', ['-p', 'com.apple.quarantine', decoy], { encoding: 'utf8' });
  assert.equal(qOld.status, 0, 'decoy quarantine stays');
  assert.match(qOld.stdout, /0083/);
  assert.equal(fs.readFileSync(openLog, 'utf8').trim(), bundle);
  fs.rmSync(root, { recursive: true, force: true });
}
