// Platformní vrstva pro macOS (src/platform.js) + příprava balíčků: čistě jednotkové testy, žádný profil ani klíče.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const { nodeRel, nodeIn, npmGlobalRoots, fileUrl, spawnDetached, killTree, shellLabel } = require('../src/platform');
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

// Build target existuje (sestavení samotné nejde ověřit na Linuxu – dmg/zip vyžaduje macOS).
assert.equal(pkg.scripts['dist:mac'], 'electron-builder --mac dmg zip --arm64 --x64');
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
