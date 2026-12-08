// Výběr okna na macOS (src/look-darwin.js). Seznam je falešný, desktopCapturer se nevolá a okno se neotevře.
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pickWindow, captureWindow } = require('../src/look-darwin');

const sources = [
  { pid: 11, process: 'Notes', name: 'Notes', title: 'Shopping list' },
  { pid: 22, process: 'Safari', name: 'Safari', title: 'Secret Title From Another App' },
  { pid: 33, process: 'FurryBee', name: 'FurryBee.exe', title: 'FurryBee' },
];

assert.equal(pickWindow(sources, { pid: 22, target: 'Notes' }).pid, 22, 'pid wins');
assert.equal(pickWindow(sources, { target: 'Notes' }).process, 'Notes', 'process name');
assert.equal(pickWindow(sources, { target: 'FurryBee.exe' }).pid, 33, 'trailing .exe stripped');
assert.equal(pickWindow(sources, { target: 'Shopping' }).pid, 11, 'title substring');
const miss = pickWindow(sources, { target: 'Nope' });
assert.deepStrictEqual(miss, { error: 'not found', windows: ['Notes', 'Safari', 'FurryBee'] });
assert.ok(!JSON.stringify(miss).includes('Secret Title'), 'miss lists process names only');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zd-look-darwin-'));
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const out = path.join(dir, 'shot.png');
(async () => {
  const shot = await captureWindow({ target: 'Notes', out }, {
    listWindows: async () => [{ pid: 11, process: 'Notes', title: 'Shopping list', width: 40, height: 20, png }],
  });
  assert.equal(shot.method, 'desktopCapturer');
  assert.equal(shot.file, out);
  assert.equal(shot.process, 'Notes');
  assert.equal(shot.width, 40);
  assert.equal(shot.height, 20);
  assert.ok(fs.readFileSync(out).equals(png));
  const denied = await captureWindow({ target: 'Notes', out }, {
    listWindows: async () => { throw new Error('screen recording permission denied'); },
  });
  assert.equal(denied.error, 'screen recording denied');
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('look-darwin OK');
})().catch((e) => { console.error(e); process.exit(1); });
