'use strict';
// Snímek okna na macOS pro nástroj look. Electron desktopCapturer běží v hlavním procesu
// (POST /czek/look). Výběr okna je čistá funkce: test jí podstrčí seznam a okno neotevře.
const fs = require('fs');
const path = require('path');

const procName = (s) => String(s.process || s.name || '').replace(/\.exe$/i, '');

/**
 * Vybere okno. pid má přednost. Jinak název procesu (koncové .exe se odřízne), jinak podřetězec titulku.
 * Bez shody: { error: 'not found', windows: [jen názvy procesů] }. Titulky cizích oken se nevrací.
 */
function pickWindow(sources, { target = '', pid = 0 } = {}) {
  const list = Array.isArray(sources) ? sources : [];
  const wantedPid = Number(pid) || 0;
  let hit = null;
  if (wantedPid) {
    hit = list.find((s) => Number(s.pid) === wantedPid) || null;
  } else {
    const name = String(target || '').trim().replace(/\.exe$/i, '');
    if (name) {
      const nl = name.toLowerCase();
      hit = list.find((s) => procName(s).toLowerCase() === nl) || null;
      if (!hit) hit = list.find((s) => String(s.title || '').toLowerCase().includes(nl)) || null;
    }
  }
  if (!hit) {
    const windows = [];
    for (const s of list) {
      const n = procName(s);
      if (n && !windows.includes(n)) windows.push(n);
    }
    return { error: 'not found', windows };
  }
  return hit;
}

function denied(e) {
  return /denied|not authorized|permission|restricted|screen recording/i.test(String(e && (e.message || e) || ''));
}

/** Seznam oken z Electronu. Jednotkový test tuhle funkci nevolá (dostane listWindows). */
async function electronWindows() {
  const { desktopCapturer, screen } = require('electron');
  const display = screen.getPrimaryDisplay();
  const scale = display.scaleFactor || 1;
  const width = Math.max(1, Math.round((display.size?.width || 1280) * scale));
  const height = Math.max(1, Math.round((display.size?.height || 800) * scale));
  let sources;
  try {
    sources = await desktopCapturer.getSources({
      types: ['window'],
      thumbnailSize: { width, height },
      fetchWindowIcons: false,
    });
  } catch (e) {
    if (denied(e)) throw Object.assign(new Error('screen recording denied'), { cause: e });
    throw e;
  }
  return sources.map((s) => {
    const sz = typeof s.thumbnail?.getSize === 'function' ? s.thumbnail.getSize() : { width, height };
    return {
      id: s.id,
      pid: Number(s.pid) || 0,
      name: s.name,
      process: s.name,
      title: s.name,
      width: sz.width || width,
      height: sz.height || height,
      thumbnail: s.thumbnail,
    };
  });
}

/**
 * Snímek vybraného okna do `out`. listWindows je injektovaný seznam (test nikdy neotevře okno).
 * @returns {Promise<{file,title,process,width,height,method}|{error:string,windows?:string[]}>}
 */
async function captureWindow({ target = '', pid = 0, out } = {}, deps = {}) {
  const listWindows = deps.listWindows || electronWindows;
  let sources;
  try { sources = await listWindows(); } catch (e) {
    if (denied(e)) return { error: 'screen recording denied' };
    return { error: String(e && e.message || e) };
  }
  const hit = pickWindow(sources, { target, pid });
  if (hit.error) return hit;
  let png = hit.png;
  if (!png && hit.thumbnail && typeof hit.thumbnail.toPNG === 'function') png = hit.thumbnail.toPNG();
  if (!Buffer.isBuffer(png)) return { error: 'capture failed' };
  if (!out) return { error: 'capture failed' };
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, png);
  return {
    file: out,
    title: hit.title || hit.name || '',
    process: procName(hit),
    width: hit.width,
    height: hit.height,
    method: 'desktopCapturer',
  };
}

module.exports = { pickWindow, captureWindow };
