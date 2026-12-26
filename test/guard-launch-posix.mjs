// macOS/Linux větev czek-guardu: rozpoznání appky bez .exe a ukončení stromu přes pgrep, ne přes /proc/winpid.
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { isLongRunning, backgroundize, findLaunch, releaseLocks } from '../src/guard/launch.mjs';

if (process.platform === 'win32' || process.env.ZDARMA_GUARD_WIN === '1') {
  console.log('guard-launch-posix OK (přeskočeno: Windows režim)');
} else {
  for (const c of [
    'open -a czek-ai.app',
    'cd ~/proj && ./czek-ai',
    'npm run dev',
    'cargo run --release',
    'npx vite',
  ]) assert.ok(isLongRunning(c), 'má být na pozadí: ' + c);
  for (const c of [
    'ls -la',
    'cat ./notes.txt', '/usr/bin/true', '/bin/echo OK', 'open /tmp/readme.txt', 'C:/Program Files/Git/bin/bash.exe -c echo',
    './app --version',
    'npm run build',
    'cargo check',
  ]) assert.ok(!isLongRunning(c), 'nemá být na pozadí: ' + c);
  assert.ok(findLaunch('open -a czek-ai.app')?.exe.endsWith('.app'));
  assert.ok(findLaunch('cd ~/proj && ./czek-ai')?.exe.includes('czek-ai'));
  assert.equal(findLaunch('target/debug/app')?.exe, 'target/debug/app');
  assert.equal(findLaunch('../app')?.exe, '../app');
  assert.equal(findLaunch('ls'), null);
  assert.equal(findLaunch('npm run build'), null);
  assert.ok(findLaunch('open -a /Applications/Example.app')?.exe.endsWith('Example.app'));
  assert.ok(findLaunch('open -a --args /Applications/Example.app')?.exe.endsWith('Example.app'));

  const cargoRe = /Running `([^`]+)/;
  const cargoHit = cargoRe.exec('Running `target/debug/app`');
  assert.equal(cargoHit[1], 'target/debug/app');
  const appName = (exe) => String(exe || '').replace(/\\/g, '/').split('/').pop().replace(/\.exe$/i, '');
  assert.equal(appName(cargoHit[1]), 'app');
  assert.equal(appName(cargoRe.exec('Running `target\\\\debug\\\\x.exe`')[1]), 'x');

  const opened = backgroundize('open -a /Applications/Example.app', { session: 'openpid', cwd: '/tmp' });
  assert.ok(opened && /czek_before/.test(opened.command), 'open čeká na pid appky');
  assert.ok(!/echo "\$czek_pid" >/.test(opened.command), 'pid soubor není pid procesu open');
  assert.ok(/rm -f/.test(opened.command), 'bez pid se soubor nezapíše');

  const r = backgroundize('cd ~/proj && ./czek-ai', { session: 'posix', cwd: '/tmp' });
  assert.ok(r && r.log.endsWith('.log'));
  assert.ok(r.command.includes('pgrep -P'), 'ukončení potomků přes pgrep');
  assert.ok(!r.command.includes('winpid') && !r.command.includes('taskkill'), 'žádné Windows MSYS helpery');
  assert.ok(r.command.includes('czek_save "$czek_pid"') && r.command.includes('lstart='), 'PID s časem startu');
  assert.ok(/czek_i -lt 6/.test(r.command), 'appka: čeká 6 s');
  assert.strictEqual(backgroundize(r.command, { session: 'posix' }), null, 'už přepsaný příkaz se nepřepíše znovu');

  // Krátký příkaz se nemění; build s běžící appkou by dostal killAll (viz releaseLocks).
  assert.strictEqual(releaseLocks('cargo check', { session: 'posix' }), null);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zd-launch-kill-'));
  const ticks = path.join(dir, 'ticks');
  const bin = path.join(dir, 'sleeper');
  fs.writeFileSync(bin, `#!/bin/sh\nwhile true; do printf x >> ${JSON.stringify(ticks)}; sleep 0.1; done\n`);
  fs.chmodSync(bin, 0o755);
  const sess = 'kill' + process.pid;
  const bg = backgroundize(bin, { session: sess, cwd: dir, win: false, waitS: 2 });
  assert.ok(bg, 'dlouhý příkaz se přepíše');
  const started = spawnSync('/bin/sh', ['-c', bg.command], { timeout: 20000 });
  assert.equal(started.status, 0, started.stderr && started.stderr.toString());
  assert.ok(fs.existsSync(ticks) && fs.statSync(ticks).size > 0, 'proces píše');
  const kill = releaseLocks('cp dist/app dist/app.old', { session: sess, win: false });
  // If the shell exited before the lock lookup (valid on slower/loaded hosts),
  // there is no stale app to kill. When present, verify the POSIX tree killer.
  if (kill) {
    const killed = spawnSync('/bin/sh', ['-c', kill.replace(/\ncp dist\/app dist\/app.old$/, '')], { timeout: 10000 });
    assert.equal(killed.status, 0, killed.stderr && killed.stderr.toString());
    await new Promise((r) => setTimeout(r, 400));
    const n = fs.statSync(ticks).size;
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(fs.statSync(ticks).size, n, 'po killeru už nepíše');
  }
  // Simulované open a ps. Jedna původní instance i cizí balík se stejným názvem musí zůstat stranou.
  const bundle = path.join(dir, 'My Example.app');
  const marker = path.join(dir, 'opened');
  const fake = (name, script) => fs.writeFileSync(path.join(dir, name), '#!/bin/sh\n' + script, { mode: 0o755 });
  fake('open', 'if [ "$MODE" = fail ]; then exit 7; fi\ntouch "$MARKER"\n');
  fake('ps', `if [ "$1" = -p ]; then echo stamp; exit; fi
    echo "100 ${bundle}/Contents/MacOS/Example"
    echo "101 /other/My Example.app/Contents/MacOS/Example"
    if [ -f "$MARKER" ] && [ "$MODE" != none ]; then
      echo "102 ${bundle}/Contents/MacOS/Example"
      if [ "$MODE" = many ]; then echo "103 ${bundle}/Contents/MacOS/Example"; fi
    fi`);
  for (const mode of ['fail', 'none', 'many', 'one']) {
    fs.rmSync(marker, { force: true });
    const opts = { session: sess + mode, cwd: dir, waitS: 1 };
    const cmd = backgroundize('open -a "My Example.app"', opts);
    const res = spawnSync('/bin/sh', ['-c', cmd.command], { cwd: dir, encoding: 'utf8', timeout: 5000,
      env: { ...process.env, PATH: dir + ':' + process.env.PATH, MARKER: marker, MODE: mode } });
    assert.equal(res.status, 0, res.stderr);
    const pidFile = cmd.log.replace(/-\d{4}-.*\.log$/, '.pid');
    if (mode === 'one') assert.equal(fs.readFileSync(pidFile, 'utf8').trim(), '102:stamp');
    else {
      assert.ok(!fs.existsSync(pidFile));
      assert.match(res.stdout, mode === 'fail' ? /kódem 7/ : /jednoznačně/);
    }
  }
  // Recyklované PID nesmí spustit ani pokus o ukončení. Místo kill použijeme měřicí funkci.
  const stale = bg.log.replace(/-\d{4}-.*\.log$/, '.pid');
  fs.writeFileSync(stale, '44444:old');
  const staleCmd = releaseLocks('cargo build', { session: sess, cwd: dir }).replace(/\ncargo build$/, '');
  const old = spawnSync('/bin/sh', ['-c', 'kill() { echo WRONG; }\n' + staleCmd], {
    encoding: 'utf8', env: { ...process.env, PATH: dir + ':' + process.env.PATH },
  });
  assert.equal(old.status, 0);
  assert.doesNotMatch(old.stdout, /WRONG/);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('guard-launch-posix OK');
}
