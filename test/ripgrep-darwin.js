// ensureRipgrep na macOS (arm64 nebo x64): falešný tar z lokálního serveru, bez GitHubu.
// Soubor musí skončit v XDG_CACHE_HOME/opencode/bin/rg a `rg --version` začíná ripgrep 15.1.0.
'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), crypto = require('crypto');
const { spawnSync } = require('child_process');
const { ensureRipgrep, rgPaths, RG } = require('../src/installer');

(async () => {
  const darwin = process.platform === 'darwin' && (process.arch === 'arm64' || process.arch === 'x64');
  if (!darwin) { console.log('ripgrep-darwin SKIP (jen macOS arm64 nebo x64)'); return; }

  assert.equal(RG.darwinArm64Sha256, '378e973289176ca0c6054054ee7f631a065874a352bf43f0fa60ef079b6ba715');
  assert.equal(RG.darwinX64Sha256, '64811cb24e77cac3057d6c40b63ac9becf9082eedd54ca411b475b755d334882');
  assert.equal(RG.darwinArm64Url(), 'https://github.com/BurntSushi/ripgrep/releases/download/15.1.0/ripgrep-15.1.0-aarch64-apple-darwin.tar.gz');
  assert.equal(RG.darwinX64Url(), 'https://github.com/BurntSushi/ripgrep/releases/download/15.1.0/ripgrep-15.1.0-x86_64-apple-darwin.tar.gz');

  const tmp = (t) => fs.mkdtempSync(path.join(os.tmpdir(), t));
  const env = (cache) => ({ PATH: '', XDG_DATA_HOME: tmp('rgd-'), XDG_CACHE_HOME: cache });
  const triple = process.arch === 'arm64' ? 'aarch64-apple-darwin' : 'x86_64-apple-darwin';
  const src = tmp('rgsrc-');
  const inner = `ripgrep-${RG.version}-${triple}`;
  const body = `#!/bin/sh\necho "ripgrep ${RG.version} (fake)"\n`;
  fs.mkdirSync(path.join(src, inner));
  fs.writeFileSync(path.join(src, inner, 'rg'), body, { mode: 0o755 });
  const tgz = path.join(src, 'rg.tar.gz');
  assert.equal(spawnSync('tar', ['-czf', tgz, '-C', src, inner]).status, 0);
  const buf = fs.readFileSync(tgz);
  const sum = crypto.createHash('sha256').update(buf).digest('hex');
  let hits = 0;
  const srv = http.createServer((q, r) => { hits++; r.end(buf); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}/rg.tar.gz`;

  const cache = tmp('rgc-');
  const e1 = env(cache);
  const p = await ensureRipgrep({ env: e1, url, sha256: sum });
  const dest = path.join(cache, 'opencode', 'bin', 'rg');
  assert.equal(p, dest);
  assert.equal(fs.readFileSync(dest, 'utf8'), body);
  assert.equal(fs.statSync(dest).mode & 0o777, 0o755);
  assert.ok(spawnSync(p, ['--version'], { encoding: 'utf8' }).stdout.startsWith('ripgrep ' + RG.version));

  const before = hits;
  assert.equal(await ensureRipgrep({ env: e1, url, sha256: sum }), p);
  assert.equal(hits, before, 'podruhé nic nestahuje');

  const cache3 = tmp('rgc-');
  await assert.rejects(ensureRipgrep({ env: env(cache3), url, sha256: '0'.repeat(64) }), /kontrolní součet/);
  assert.equal(rgPaths(env(cache3)).found, null);
  srv.close();
  console.log('ripgrep-darwin OK');
})().catch((e) => { console.error(e); process.exit(1); });
