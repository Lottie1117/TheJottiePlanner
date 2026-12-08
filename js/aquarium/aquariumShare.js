/**
 * Aquarium — Share and export
 * ────────────────────────────
 * Share my tank: draws the living tank as it is right now (water, sand, fish where
 * they're swimming) onto a card with the tank's name and a few facts, then opens the
 * share sheet (or downloads the picture where sharing files isn't supported).
 *
 * Export history: every log for a tank as a CSV spreadsheet (opens in Excel, Numbers,
 * Google Sheets): one row per entry, test readings in their own columns.
 */

const AQ_SHARE_W = 1080, AQ_SHARE_H = 1350;

const _aqLoadImg = src => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });

/** Whether an element is mirrored by its own and its parents' transforms (fish swimming left). */
function _aqFlipped(el, stop) {
  let sign = 1;
  for (let e = el; e && e !== stop; e = e.parentElement) {
    const m = getComputedStyle(e).transform;
    if (m && m.startsWith('matrix(') && parseFloat(m.slice(7)) < 0) sign = -sign;
  }
  return sign < 0;
}

function _aqRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function _aqWrap(ctx, text, maxW) {
  const words = String(text).split(' '), lines = [];
  let line = '';
  words.forEach(w => { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; });
  if (line) lines.push(line);
  return lines;
}

/** Draws the share card. Uses the tank on screen if it's showing, else a fresh one off-screen. */
async function aqTankCardCanvas(tank) {
  const dark = document.documentElement.classList.contains('dark');
  let scene = document.querySelector('#aq-tank-body .aq-scene'), temp = null;
  if (!scene) {
    temp = document.createElement('div');
    temp.style.cssText = 'position:fixed;left:-2000px;top:0;width:600px';
    temp.innerHTML = aqSceneHtml(tank);
    document.body.appendChild(temp);
    scene = temp.querySelector('.aq-scene');
  }
  const cs = getComputedStyle(scene), v = k => cs.getPropertyValue(k).trim();
  const water = dark ? [v('--w1d') || '#2B5C70', v('--w2d') || '#1F4A5E', v('--w3d') || '#163847'] : [v('--w1') || '#CFEFF6', v('--w2') || '#9ED8E8', v('--w3') || '#6DBCD6'];
  const sand = dark ? [v('--s1d') || '#9C7F55', v('--s2d') || '#B8986A'] : [v('--s1') || '#E6C48A', v('--s2') || '#F1D9A8'];
  const sr = scene.getBoundingClientRect();
  // Hardscape can be turned: use its unturned box and turn it on the canvas
  const plantImgs = [...scene.querySelectorAll('.aq-plant img')].map(img => {
    const box = img.closest('.aq-plant'), hs = box.classList.contains('aq-plant-hardscape');
    return { img, r: (hs ? box : img).getBoundingClientRect(), flip: box.classList.contains('aq-hs-flip'),
      rot: hs ? (parseFloat(box.style.getPropertyValue('--rot')) || 0) * Math.PI / 180 : 0 };
  });
  const fish = [...scene.querySelectorAll('.aq-swimmer img')].map(img => ({ img, r: img.getBoundingClientRect(), flip: _aqFlipped(img, scene) }));

  // Size: the tank in its real shape, then the fish and plant names; the card grows to fit (square at least)
  const maxW = AQ_SHARE_W - 144, maxH = 640, ar = sr.width / sr.height || 1.6;
  let tw = maxW, th = tw / ar; if (th > maxH) { th = maxH; tw = th * ar; }
  const c = document.createElement('canvas'); c.width = AQ_SHARE_W;
  const ctx = c.getContext('2d');
  const list = tank.fish || [], plants = tank.plants || [];
  const names = list.map(f => { const q = Number(f.qty) || 1; return f.nick ? (q === 1 ? `${f.nick} the ${f.name}` : `${f.nick} (${q} ${f.name})`) : `${q} ${f.name}`; });
  ctx.font = '500 32px Inter, system-ui, sans-serif';
  const fishLines = _aqWrap(ctx, names.join(' · '), AQ_SHARE_W - 144).slice(0, 5);
  const plantLines = plants.length ? _aqWrap(ctx, '🌿 ' + plants.map(x => x.name).join(' · '), AQ_SHARE_W - 144).slice(0, 3) : [];
  const H = Math.min(AQ_SHARE_H, Math.max(AQ_SHARE_W, Math.round(240 + th + 90 + 56 + (fishLines.length + plantLines.length) * 44 + (plantLines.length ? 16 : 0) + 130)));
  c.height = H;
  const ink = dark ? '#F3EEF8' : '#2A2340', soft = dark ? '#B8AECB' : '#6E6585';
  // Card background
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, dark ? '#211C30' : '#F4F0FB'); bg.addColorStop(1, dark ? '#16131F' : '#E9F5F8');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, AQ_SHARE_W, H);

  // Title
  ctx.textBaseline = 'alphabetic'; ctx.fillStyle = ink;
  ctx.font = '800 64px Inter, system-ui, sans-serif';
  ctx.fillText(`${aqTankIcon(tank)} ${tank.name || 'My tank'}`, 72, 140);
  const since = aqTankSince(tank);
  ctx.font = '600 32px Inter, system-ui, sans-serif'; ctx.fillStyle = soft;
  const vol = aqVolumeLitres(tank);
  ctx.fillText([vol ? aqVolTxt(vol) : '', since ? `running ${aqAgeTxt(since)}` : ''].filter(Boolean).join(' · '), 72, 192);

  // The tank, in its real shape, as wide as fits
  const tx = (AQ_SHARE_W - tw) / 2, ty = 240, sx = tw / sr.width, sy = th / sr.height;
  ctx.save();
  _aqRoundRect(ctx, tx, ty, tw, th, 36); ctx.clip();
  const wg = ctx.createLinearGradient(0, ty, 0, ty + th);
  wg.addColorStop(0, water[0]); wg.addColorStop(0.47, water[1]); wg.addColorStop(1, water[2]);
  ctx.fillStyle = wg; ctx.fillRect(tx, ty, tw, th);
  // background poster, if the tank has one
  const poster = tank.look && tank.look.poster && tank.look.poster !== 'none' ? aqPosterSvg(tank.look.poster) : '';
  if (poster) { const pim = await _aqLoadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(poster)); if (pim) ctx.drawImage(pim, tx, ty, tw, th); }
  // light rays
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  [[0.12, 0.08], [0.38, 0.05], [0.66, 0.07]].forEach(([x, w]) => {
    ctx.beginPath(); ctx.moveTo(tx + tw * x, ty); ctx.lineTo(tx + tw * (x + w), ty);
    ctx.lineTo(tx + tw * (x + w + 0.12), ty + th); ctx.lineTo(tx + tw * (x + 0.08), ty + th); ctx.fill();
  });
  // sand: the same curves as the scene's SVG (viewBox 100 × 20 across the bottom)
  const sandH = th * 0.2, sy0 = ty + th - sandH, P = (px, py) => [tx + tw * px / 100, sy0 + sandH * py / 20];
  const curve = (pts, fill) => {
    ctx.beginPath(); ctx.moveTo(...P(...pts[0]));
    for (let i = 1; i < pts.length; i += 3) ctx.bezierCurveTo(...P(...pts[i]), ...P(...pts[i + 1]), ...P(...pts[i + 2]));
    ctx.lineTo(...P(100, 20)); ctx.lineTo(...P(0, 20)); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  };
  curve([[0, 6], [12, 2], [22, 9], [35, 5], [48, 1], [58, 1], [70, 6], [82, 11], [90, 9], [100, 4]], sand[0]);
  // plants, between the back and front sand like in the app
  const pims = await Promise.all(plantImgs.map(p => _aqLoadImg(p.img.src)));
  plantImgs.forEach((p, i) => {
    if (!pims[i]) return;
    const x = tx + (p.r.left - sr.left) * sx, y = ty + (p.r.top - sr.top) * sy, w = p.r.width * sx, h = p.r.height * sy;
    if (!p.flip && !p.rot) { ctx.drawImage(pims[i], x, y, w, h); return; }
    ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(p.rot); if (p.flip) ctx.scale(-1, 1);
    ctx.drawImage(pims[i], -w / 2, -h / 2, w, h); ctx.restore();
  });
  curve([[0, 10], [15, 7], [28, 13], [42, 10], [56, 7], [66, 6], [80, 11], [94, 16], [95, 12], [100, 9]], sand[1]);
  // fish where they are right now
  const imgs = await Promise.all(fish.map(f => _aqLoadImg(f.img.src)));
  fish.forEach((f, i) => {
    const im = imgs[i]; if (!im) return;
    const x = tx + (f.r.left - sr.left) * sx, y = ty + (f.r.top - sr.top) * sy, w = f.r.width * sx, h = f.r.height * sy;
    if (f.flip) { ctx.save(); ctx.translate(x + w, y); ctx.scale(-1, 1); ctx.drawImage(im, 0, 0, w, h); ctx.restore(); }
    else ctx.drawImage(im, x, y, w, h);
  });
  // glass shine
  const gl = ctx.createLinearGradient(tx, ty, tx + tw, ty + th);
  gl.addColorStop(0, 'rgba(255,255,255,0.22)'); gl.addColorStop(0.35, 'rgba(255,255,255,0)');
  ctx.fillStyle = gl; ctx.fillRect(tx, ty, tw, th);
  ctx.restore();
  _aqRoundRect(ctx, tx, ty, tw, th, 36);
  ctx.lineWidth = 9; ctx.strokeStyle = dark ? '#B97A5B' : '#8A4B32'; ctx.stroke();
  if (temp) temp.remove();

  // Who lives here
  let y = ty + th + 90;
  const total = list.reduce((n, f) => n + (Number(f.qty) || 1), 0);
  ctx.fillStyle = ink; ctx.font = '800 38px Inter, system-ui, sans-serif';
  ctx.fillText(total ? `${total} fish${plants.length ? ` · ${plants.length} plant${plants.length === 1 ? '' : 's'}` : ''}` : 'Waiting for its first fish', 72, y);
  y += 56;
  ctx.font = '500 32px Inter, system-ui, sans-serif'; ctx.fillStyle = soft;
  fishLines.forEach(line => { ctx.fillText(line, 72, y); y += 44; });
  if (plantLines.length) { y += 16; plantLines.forEach(line => { ctx.fillText(line, 72, y); y += 44; }); }

  // Footer
  ctx.font = '700 28px Inter, system-ui, sans-serif'; ctx.fillStyle = soft; ctx.textAlign = 'right';
  ctx.fillText(`made with ${AQ_HOST.appName || 'Jottie'} 🐠`, AQ_SHARE_W - 72, H - 60);
  ctx.textAlign = 'left';
  return c;
}

/** Hands a file to the share sheet, or downloads it where that isn't supported. */
async function aqShareOrDownload(blob, filename, title) {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); return 'shared'; }
    catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'downloaded';
}

const _aqFileName = (tank, ext) => `${String(tank.name || 'tank').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'tank'}-${AQ_HOST.todayKey()}.${ext}`;

async function aqShareTank() {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  AQ_HOST.toast('📸 Making your picture…');
  try {
    const c = await aqTankCardCanvas(tank);
    const blob = await new Promise(res => c.toBlob(res, 'image/png'));
    const how = await aqShareOrDownload(blob, _aqFileName(tank, 'png'), tank.name || 'My tank');
    if (how === 'downloaded') AQ_HOST.toast('📸 Picture saved to your downloads');
  } catch (e) { console.warn('aqShareTank:', e); AQ_HOST.toast('⚠️ Could not make the picture'); }
}

// ── Export history (CSV) ─────────────────────────────────────────
const _aqCsvCell = v => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

/** Rows for every log (newest first): [Date, Time, Type, What, ...readings, Amount, Notes, By]. */
function aqHistoryRows(tank, logs) {
  const params = AQ_PARAMS;
  const rows = [], d = ts => ts && ts.toDate ? ts.toDate() : null;
  const add = (at, type, what, extra) => { const t = d(at); if (!t) return;
    rows.push({ t, cells: [type, what, ...params.map(p => extra.readings && extra.readings[p.id] != null && extra.readings[p.id] !== '' ? aqParamVal(p, extra.readings[p.id]) : ''), extra.amount || '', extra.notes || '', extra.by || ''] }); };
  (logs.waterChanges || []).forEach(e => add(e.at, 'Water change', `${e.percent}%${e.litres ? ` (${aqVolTxt(e.litres)})` : ''}`, { notes: e.notes, by: e.by }));
  (logs.params || []).forEach(e => add(e.at, 'Water test', '', { readings: e, notes: e.notes, by: e.by }));
  (logs.doses || []).forEach(e => add(e.at, 'Dose', e.name, { amount: aqFmtDose(e.amount, e.unit) + (e.litres ? ` for ${aqVolTxt(e.litres)}` : ''), by: e.by }));
  (logs.activity || []).forEach(e => add(e.at, e.kind === 'feed' ? 'Feed' : e.kind === 'fast' ? 'Fast day' : 'Task',
    e.kind === 'feed' ? (e.foods || (e.food ? [e.food] : [])).join(', ') : e.kind === 'fast' ? '' : e.label || '', { by: e.by }));
  (logs.glimmers || []).forEach(e => add(e.at, 'Glimmer', e.text || 'Photo', { notes: (e.fish || []).join(', '), by: e.by }));
  (tank.fish || []).forEach(f => add(f.since, 'Joined', `${Number(f.qty) || 1} ${f.nick ? `${f.nick} (${f.name})` : f.name}`, { notes: f.notes }));
  (tank.pastFish || []).forEach(p => add(p.to, p.reason === 'died' ? 'Passed away' : p.reason === 'rehomed' ? 'Rehomed' : 'Moved',
    `${p.count > 1 ? p.count + ' ' : ''}${p.name ? `${p.name} (${p.species})` : p.species}${p.reason === 'moved' && p.toTank ? ` → ${p.toTank}` : ''}`, { notes: p.notes }));
  rows.sort((a, b) => b.t - a.t);
  const pad = n => String(n).padStart(2, '0');
  const head = ['Date', 'Time', 'Type', 'What', ...params.map(p => `${p.label}${p.id === 'temp' ? ` (${aqTempUnit()})` : p.unit ? ` (${p.unit})` : ''}`), 'Amount', 'Notes', 'By'];
  return [head, ...rows.map(r => [`${r.t.getFullYear()}-${pad(r.t.getMonth() + 1)}-${pad(r.t.getDate())}`, `${pad(r.t.getHours())}:${pad(r.t.getMinutes())}`, ...r.cells])];
}

function aqRowsToCsv(rows) { return '﻿' + rows.map(r => r.map(_aqCsvCell).join(',')).join('\r\n') + '\r\n'; }

async function aqExportHistory() {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  AQ_HOST.toast('📄 Gathering your history…');
  try {
    const ref = AQ_HOST.db().collection('aquariumTanks').doc(tank.id);
    const kinds = ['waterChanges', 'params', 'doses', 'activity', 'glimmers'], logs = {};
    await Promise.all(kinds.map(async k => { const snap = await ref.collection(k).orderBy('at', 'desc').get(); logs[k] = snap.docs.map(x => x.data()); }));
    const rows = aqHistoryRows(tank, logs);
    const blob = new Blob([aqRowsToCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const how = await aqShareOrDownload(blob, _aqFileName(tank, 'csv'), `${tank.name} history`);
    if (how === 'downloaded') AQ_HOST.toast(`📄 ${rows.length - 1} entries saved to your downloads`);
  } catch (e) { console.warn('aqExportHistory:', e); AQ_HOST.toast('⚠️ Could not export'); }
}

Object.assign(window, { aqTankCardCanvas, aqShareTank, aqShareOrDownload, aqHistoryRows, aqRowsToCsv, aqExportHistory });
