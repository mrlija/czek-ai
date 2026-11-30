// macOS/Linux větev czek-guardu: rozpoznání appky bez .exe a ukončení stromu přes pgrep, ne přes /proc/winpid.
import assert from 'node:assert';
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
    'cat ./notes.txt',
    './app --version',
    'npm run build',
    'cargo check',
  ]) assert.ok(!isLongRunning(c), 'nemá být na pozadí: ' + c);
  assert.ok(findLaunch('open -a czek-ai.app')?.exe.endsWith('.app'));
  assert.ok(findLaunch('cd ~/proj && ./czek-ai')?.exe.includes('czek-ai'));

  const r = backgroundize('cd ~/proj && ./czek-ai', { session: 'posix', cwd: '/tmp' });
  assert.ok(r && r.log.endsWith('.log'));
  assert.ok(r.command.includes('pgrep -P'), 'ukončení potomků přes pgrep');
  assert.ok(!r.command.includes('winpid') && !r.command.includes('taskkill'), 'žádné Windows MSYS helpery');
  assert.ok(/echo "\$czek_pid" >/.test(r.command), 'pid soubor obsahuje jen PID');
  assert.ok(/czek_i -lt 6/.test(r.command), 'appka: čeká 6 s');
  assert.strictEqual(backgroundize(r.command, { session: 'posix' }), null, 'už přepsaný příkaz se nepřepíše znovu');

  // Krátký příkaz se nemění; build s běžící appkou by dostal killAll (viz releaseLocks).
  assert.strictEqual(releaseLocks('cargo check', { session: 'posix' }), null);
  console.log('guard-launch-posix OK');
}
