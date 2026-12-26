// Platformní vrstva pro macOS (src/platform.js) + příprava balíčků: čistě jednotkové testy, žádný profil ani klíče.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const { nodeRel, nodeIn, npmGlobalRoots, fileUrl, spawnDetached, killTree, prefixDevBins, shellLabel } = require('../src/platform');
const { findSystemGit, toolIncluded, isOpencodePage, redactOpencodeLog, serveEnv } = require('../src/opencodeServer');
const { NODE, OC_INTEGRITY } = require('../src/installer');
const pkg = require('../package.json');

// Přenosný Node: Windows má node.exe v kořeni, macOS/Linux bin/node.
assert.equal(nodeRel('win32'), 'node.exe');
assert.equal(nodeRel('darwin'), path.join('bin', 'node'));
assert.equal(nodeRel('linux'), path.join('bin', 'node'));
assert.equal(nodeIn('/data/node', 'darwin'), path.join('/data/node', 'bin', 'node'));
assert.equal(nodeIn('/data/node', 'win32'), path.join('/data/node', 'node.exe'));

// Globální npm balíčky: Windows bere APPDATA, macOS Homebrew / npm root -g / ~/.npm-global.
assert.deepEqual(npmGlobalRoots('win32', { APPDATA: 'C:\\Users\\x\\AppData\\Roaming' }),
  [path.join('C:\\Users\\x\\AppData\\Roaming', 'npm', 'node_modules')]);
const macRoots = npmGlobalRoots('darwin', {});
assert.ok(macRoots.includes('/opt/homebrew/lib/node_modules'), JSON.stringify(macRoots));
assert.ok(macRoots.includes('/usr/local/lib/node_modules'), JSON.stringify(macRoots));
assert.ok(macRoots.includes(path.join(os.homedir(), '.npm-global', 'lib', 'node_modules')), JSON.stringify(macRoots));

// file:// URL pro ESM import nesmí mít čtyři lomítka ani ztratit mezery (předtím 'file:///' + cesta).
assert.equal(fileUrl('/Users/x/a b.mjs'), 'file:///Users/x/a%20b.mjs');
assert.equal(fileUrl('/Users/Šimon/cliToken.mjs'), 'file:///Users/%C5%A0imon/cliToken.mjs');

// Unix potřebuje vlastní skupinu procesů, aby šlo zabít celý strom; Windows zůstává v té původní.
assert.equal(spawnDetached('win32'), false);
assert.equal(spawnDetached('darwin'), true);
assert.equal(spawnDetached('linux'), true);
let winKill = null;
killTree({ pid: 4242, exitCode: null }, 'win32', { spawnSync: (...a) => { winKill = a; } });
assert.deepEqual(winKill[1], ['/pid', '4242', '/T', '/F']);

// Stažené verze pro macOS musí být připnuté (složka pro třídu se bez nich neobejde).
for (const arch of ['arm64', 'x64']) {
  assert.equal(NODE.darwinUrl(arch), `https://nodejs.org/dist/v${NODE.version}/node-v${NODE.version}-darwin-${arch}.tar.xz`);
  assert.match(NODE.darwinSha256(arch), /^[0-9a-f]{64}$/);
  assert.match(OC_INTEGRITY[`opencode-darwin-${arch}@1.19.5`] || '', /^sha512-/);
}
assert.notEqual(NODE.darwinSha256('arm64'), NODE.darwinSha256('x64'));
assert.ok(shellLabel('darwin').includes('bash'));
assert.ok(shellLabel('win32').includes('PowerShell'));

// ~/.cargo/bin na začátku PATH, když složka existuje. Domov bez ní ji nevloží.
{
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'zd-cargo-'));
  const bare = fs.mkdtempSync(path.join(os.tmpdir(), 'zd-nocargo-'));
  try {
    const cargo = path.join(home, '.cargo', 'bin');
    fs.mkdirSync(cargo, { recursive: true });
    const env = { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: home };
    prefixDevBins(env, 'darwin');
    assert.equal(env.PATH.split(path.delimiter)[0], cargo, env.PATH);
    const env2 = { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: bare };
    prefixDevBins(env2, 'darwin');
    assert.ok(!env2.PATH.split(path.delimiter).includes(path.join(bare, '.cargo', 'bin')), env2.PATH);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
    fs.rmSync(bare, { recursive: true, force: true });
  }
}

// Finder PATH neobsahuje Homebrew. prefixDevBins předřadí existující bin, findSystemGit z něj vrátí git.
if (process.platform === 'darwin') {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'zd-prefix-'));
  const finder = { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: home };
  prefixDevBins(finder);
  const present = ['/opt/homebrew/bin', '/usr/local/bin'].filter((d) => { try { return fs.statSync(d).isDirectory(); } catch { return false; } });
  assert.ok(present.length, 'na tomhle Macu má být aspoň jeden Homebrew bin');
  const parts = finder.PATH.split(':');
  assert.deepEqual(parts.slice(0, present.length), present, finder.PATH);
  assert.deepEqual(parts.slice(present.length), ['/usr/bin', '/bin', '/usr/sbin', '/sbin']);
  // Git ve Finder PATH není. Když soubor v předřazeném Homebrew bin existuje, vrátí se právě ten
  // (na tomhle Macu v bin Gitu není, existenci proto určí test).
  const gitFile = path.join(present[0], 'git');
  if (fs.existsSync(gitFile)) {
    assert.equal(findSystemGit({ env: finder }), gitFile);
  } else {
    const got = findSystemGit({
      platform: 'darwin',
      env: finder,
      exists: (p) => p === gitFile,
      spawnSync: (cmd, args) => (cmd === gitFile && args?.[0] === '--version'
        ? { status: 0, stdout: 'git version 2.50.0\n', stderr: '' }
        : { status: 1, stdout: '', stderr: '' }),
    });
    assert.equal(got, gitFile);
  }
  fs.rmSync(home, { recursive: true, force: true });
}
// Záskok /usr/bin/git existuje i bez Command Line Tools. Když žádný skutečný kandidát není, nesmí se spustit.
{
  const spawned = [];
  const missing = findSystemGit({
    platform: 'darwin',
    env: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin' },
    exists: (p) => p === '/usr/bin/git',
    spawnSync: (cmd, args) => { spawned.push([cmd, ...(args || [])]); return { status: 1, stdout: '', stderr: '' }; },
  });
  assert.equal(missing, null);
  assert.ok(!spawned.some((c) => c[0] === '/usr/bin/git' || (c[0] === 'git' && c[1] === '--version')), JSON.stringify(spawned));
}

// Finder spouští .app s PATH=/usr/bin:/bin. which node tam nic nevrátí, Homebrew Node ale být musí.
if (process.platform === 'darwin' && ['/opt/homebrew/bin/node', '/usr/local/bin/node'].some((p) => fs.existsSync(p))) {
  const { spawnSync } = require('child_process');
  const r = spawnSync(process.execPath, ['-e', "const n=require('./src/omniroute').findNode(); if(!n) process.exit(2); process.stdout.write(n.node+' '+n.version)"], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PATH: '/usr/bin:/bin:/usr/sbin:/sbin', ZDARMA_IGNORE_SYSTEM_NODE: '' },
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.match(r.stdout, /^(\/opt\/homebrew\/bin\/node|\/usr\/local\/bin\/node) v(22\.22\.[2-9]|22\.(2[3-9]|[3-9]\d)|24\.|25\.|26\.)/, r.stdout);
}

// Na macOS se git počítá jen když findSystemGit vrátí cestu. Ostatní nástroje jdou přes has(). /usr/bin/git se nespouští.
{
  const calls = [];
  const finder = () => { calls.push('find'); return null; };
  assert.equal(toolIncluded('git', () => true, finder, 'darwin'), false);
  assert.equal(toolIncluded('git', () => true, () => '/opt/homebrew/bin/git', 'darwin'), true);
  assert.equal(toolIncluded('node', () => true, () => null, 'darwin'), true);
  assert.equal(toolIncluded('cargo', () => false, () => '/opt/homebrew/bin/git', 'darwin'), false);
  assert.equal(toolIncluded('git', () => true, () => null, 'win32'), true);
  assert.deepEqual(calls, ['find']);
}

// Build targets existují (sestavení samotné vyžaduje macOS). Arm64 je výchozí,
// Intel a universal jsou explicitní, aby release nemohl omylem tvrdit špatnou architekturu.
assert.equal(pkg.scripts['dist:mac'], 'npm run dist:mac:arm64');
assert.equal(pkg.scripts['dist:mac:arm64'], 'electron-builder --mac dmg zip --arm64');
assert.equal(pkg.scripts['dist:mac:x64'], 'electron-builder --mac dmg zip --x64');
assert.equal(pkg.scripts['dist:mac:universal'], 'electron-builder --mac dmg zip --universal');
assert.equal(pkg.build.mac.hardenedRuntime, true);
assert.equal(pkg.build.mac.entitlements, 'build/entitlements.mac.plist');
assert.equal(pkg.build.mac.entitlementsInherit, 'build/entitlements.mac.plist');
assert.equal(isOpencodePage('<title>OpenCode</title>'), true);
assert.equal(isOpencodePage('<title data-sm>OpenCode</title>'), true);
assert.equal(isOpencodePage('<title>Not OpenCode</title>'), false);
assert.equal(redactOpencodeLog('server listening\nserver password secret-token-value\n'), 'server listening\nserver password <skryto>\n');
if (process.platform === 'darwin') {
  assert.equal(serveEnv({ SHELL: '' }).SHELL, '/bin/bash');
  assert.equal(serveEnv({ SHELL: '/bin/zsh' }).SHELL, '/bin/zsh');
}
assert.ok(pkg.build.mac.target.includes('dmg'));
assert.ok(pkg.build.mac.target.includes('zip'));

// electron-builder pro macOS odmítá ikonu menší než 512x512 (build/icon.png je 256x256 pro Windows).
const macIcon = fs.readFileSync(path.join(__dirname, '..', pkg.build.mac.icon));
assert.equal(macIcon.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'mac ikona musí být PNG');
const macIconSize = [macIcon.readUInt32BE(16), macIcon.readUInt32BE(20)];
assert.ok(macIconSize[0] >= 512 && macIconSize[1] >= 512, `mac ikona ${macIconSize.join('x')} je příliš malá`);

// Skutečné ukončení celé skupiny procesů na této platformě (bez detached by potomek přežil).
if (process.platform !== 'win32') {
  (async () => {
    const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { detached: true, stdio: 'ignore' });
    await new Promise((r) => setTimeout(r, 150));
    killTree(child);
    await Promise.race([
      new Promise((r) => (child.exitCode != null ? r() : child.once('exit', r))),
      new Promise((_, rej) => setTimeout(() => rej(new Error('killTree neukončil podproces')), 5000)),
    ]);
    console.log('macos-platform OK');
  })().catch((e) => { console.error(e); process.exit(1); });
} else console.log('macos-platform OK');
