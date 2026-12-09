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

/**
 * Reads the living tank as it is right now: colours, and where every plant, piece of
 * hardscape and fish sits. Uses the tank on screen if it's showing, else a fresh one off-screen.
 */
function _aqSnapScene(tank) {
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
  // Plants and hardscape can be turned: use its unturned box and turn it on the canvas
  const plantImgs = [...scene.querySelectorAll('.aq-plant img')].map(img => {
    const box = img.closest('.aq-plant'), hs = box.classList.contains('aq-plant-hardscape');
    const rot = (parseFloat(box.style.getPropertyValue('--rot')) || 0) * Math.PI / 180, flip = box.classList.contains('aq-hs-flip');
    if (hs || !rot) return { src: img.src, r: (hs ? box : img).getBoundingClientRect(), flip, rot, pivot: 'centre' };
    // A turned plant: its unturned box, turned on the canvas round its base (floating: round its top)
    const left = sr.left + scene.clientLeft + box.offsetLeft - box.offsetWidth / 2, top = sr.top + scene.clientTop + box.offsetTop;
    return { src: img.src, r: { left, top, width: img.offsetWidth, height: img.offsetHeight }, flip, rot,
      pivot: box.classList.contains('aq-plant-floating') ? 'top' : 'base' };
  });
  const fish = [...scene.querySelectorAll('.aq-swimmer img')].map(img => ({ src: img.src, r: img.getBoundingClientRect(), flip: _aqFlipped(img, scene) }));
  if (temp) temp.remove();
  return { dark, water, sand, sr, plantImgs, fish, ar: sr.width / sr.height || 1.6 };
}

/** Draws the tank (water, poster, plants, sand, fish, glass and frame) into the box tx, ty, tw × th. */
async function _aqDrawTank(ctx, tank, snap, tx, ty, tw, th) {
  const { dark, water, sand, sr, plantImgs, fish } = snap;
  const sx = tw / sr.width, sy = th / sr.height, rad = Math.max(18, tw * 0.04);
  ctx.save();
  _aqRoundRect(ctx, tx, ty, tw, th, rad); ctx.clip();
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
  // plants and hardscape, between the back and front sand like in the app
  const pims = await Promise.all(plantImgs.map(p => _aqLoadImg(p.src)));
  plantImgs.forEach((p, i) => {
    if (!pims[i]) return;
    const x = tx + (p.r.left - sr.left) * sx, y = ty + (p.r.top - sr.top) * sy, w = p.r.width * sx, h = p.r.height * sy;
    if (!p.flip && !p.rot) { ctx.drawImage(pims[i], x, y, w, h); return; }
    const py = p.pivot === 'base' ? h : p.pivot === 'top' ? 0 : h / 2;
    ctx.save(); ctx.translate(x + w / 2, y + py); ctx.rotate(p.rot); if (p.flip) ctx.scale(-1, 1);
    ctx.drawImage(pims[i], -w / 2, -py, w, h); ctx.restore();
  });
  curve([[0, 10], [15, 7], [28, 13], [42, 10], [56, 7], [66, 6], [80, 11], [94, 16], [95, 12], [100, 9]], sand[1]);
  // substrate grain (sand, gravel, aquasoil, pebbles) over the front sand
  if (typeof aqSubstrate === 'function') {
    const [gid, , gspec] = aqSubstrate(tank), gim = await _aqLoadImg(aqGrainUri(gid));
    const pat = gim && ctx.createPattern(gim, 'repeat');
    if (pat) {
      const k = tw * gspec.pct / 100 / AQ_GRAIN_T;
      if (pat.setTransform) pat.setTransform(new DOMMatrix().translate(tx, sy0).scale(k));
      curve([[0, 10], [15, 7], [28, 13], [42, 10], [56, 7], [66, 6], [80, 11], [94, 16], [95, 12], [100, 9]], pat);
    }
  }
  // fish where they are right now
  const imgs = await Promise.all(fish.map(f => _aqLoadImg(f.src)));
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
  _aqRoundRect(ctx, tx, ty, tw, th, rad);
  ctx.lineWidth = Math.max(5, tw * 0.01); ctx.strokeStyle = dark ? '#B97A5B' : '#8A4B32'; ctx.stroke();
}

/** Draws the share card (social post, 4:5 at most): the tank with its name, age and residents. */
async function aqTankCardCanvas(tank, snapIn) {
  const snap = snapIn || _aqSnapScene(tank), dark = snap.dark;
  // Size: the tank in its real shape, then the fish and plant names; the card grows to fit (square at least)
  const maxW = AQ_SHARE_W - 144, maxH = 640, ar = snap.ar;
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
  const tx = (AQ_SHARE_W - tw) / 2, ty = 240;
  await _aqDrawTank(ctx, tank, snap, tx, ty, tw, th);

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

// ── Picture options ──────────────────────────────────────────────
// 📸 opens a choice of pictures: a post for socials (the card above), a story, wallpapers for a
// phone or computer (the tank on a soft sea-glass background, never stretched), or just the tank.
const AQ_SHARE_FORMATS = [
  { id: 'post',    icon: '🖼️', label: 'Social post',       sub: 'Your tank, name and residents', ar: 4 / 5 },
  { id: 'story',   icon: '📱', label: 'Story',             sub: 'Tall, for stories and status', ar: 9 / 16 },
  { id: 'phone',   icon: '🌊', label: 'Phone wallpaper',   sub: 'Clear of the clock and icons', ar: 9 / 19.5 },
  { id: 'desktop', icon: '🖥️', label: 'Computer wallpaper', sub: 'Widescreen background', ar: 16 / 9 },
  { id: 'year',    icon: '🎁', label: 'Year card',         sub: 'Your tank and its year in numbers', ar: 4 / 5 },
  { id: 'tank',    icon: '✂️', label: 'Just the tank',     sub: 'No background, for your own edits', ar: 1.6 },
];
const _aqShare = { snap: null, format: null, blob: null, url: null };

const _aqRgb = h => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h).trim()); if (!m) return null; const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
/** Mixes colour a towards b (t = 0 → a, 1 → b); falls back to a when a colour isn't #rrggbb. */
function _aqMixSafe(a, b, t) {
  const x = _aqRgb(a), y = _aqRgb(b); if (!x || !y) return a;
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

/** A soft sea-glass background in the tank's own water colours: gentle light from above, glows and bubbles. */
function _aqBackdrop(ctx, W, H, snap, seedKey) {
  const [w1, w2, w3] = snap.water, deep = snap.dark ? '#0b1a22' : '#1d4b5c';
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, _aqMixSafe(w1, '#ffffff', snap.dark ? 0.05 : 0.35)); g.addColorStop(0.45, w2);
  g.addColorStop(1, _aqMixSafe(w3, deep, 0.55));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const r = _aqSeeded(seedKey), U = Math.min(W, H);
  // light falling from the surface
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  [[0.1, 0.07], [0.34, 0.05], [0.6, 0.08], [0.82, 0.04]].forEach(([x, w]) => {
    ctx.beginPath(); ctx.moveTo(W * x, 0); ctx.lineTo(W * (x + w), 0); ctx.lineTo(W * (x + w + 0.18), H); ctx.lineTo(W * (x + 0.12), H); ctx.fill();
  });
  // big soft glows, like light through sea glass
  for (let i = 0; i < 7; i++) {
    const x = r() * W, y = r() * H, rad = U * (0.12 + r() * 0.25);
    const rg = ctx.createRadialGradient(x, y, 0, x, y, rad);
    rg.addColorStop(0, `rgba(255,255,255,${(0.05 + r() * 0.08).toFixed(3)})`); rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // bubbles drifting up
  ctx.lineWidth = Math.max(1.5, U * 0.003);
  for (let i = 0; i < 26; i++) {
    const x = r() * W, y = r() * H, rad = U * (0.004 + r() * 0.014);
    ctx.strokeStyle = `rgba(255,255,255,${(0.2 + r() * 0.3).toFixed(2)})`;
    ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.stroke();
  }
}

/** The tank, with a soft shadow under it, fitted inside maxW × maxH and centred on (cx, cy). */
async function _aqTankOn(ctx, tank, snap, cx, cy, maxW, maxH) {
  let tw = maxW, th = tw / snap.ar; if (th > maxH) { th = maxH; tw = th * snap.ar; }
  const tx = cx - tw / 2, ty = cy - th / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = tw * 0.06; ctx.shadowOffsetY = tw * 0.02;
  _aqRoundRect(ctx, tx, ty, tw, th, Math.max(18, tw * 0.04)); ctx.fillStyle = snap.water[1]; ctx.fill();
  ctx.restore();
  await _aqDrawTank(ctx, tank, snap, tx, ty, tw, th);
  return { tx, ty, tw, th };
}

/** Makes the picture for one of AQ_SHARE_FORMATS. */
async function aqSharePicture(tank, format, snapIn) {
  const snap = snapIn || _aqSnapScene(tank);
  if (format === 'post') return aqTankCardCanvas(tank, snap);
  if (format === 'year') return aqYearCardCanvas(tank, aqWrappedStats(tank, await aqYearLogs(tank), aqWrappedYear()), snap);
  const c = document.createElement('canvas'), ctx = c.getContext('2d');
  const seed = `${tank.id}|${format}`;
  if (format === 'tank') {
    const tw = 1800, th = Math.round(tw / snap.ar), pad = 60;
    c.width = tw + pad * 2; c.height = th + pad * 2;
    await _aqDrawTank(ctx, tank, snap, pad, pad, tw, th);
    return c;
  }
  if (format === 'phone') {
    c.width = 1170; c.height = 2532;
    _aqBackdrop(ctx, c.width, c.height, snap, seed);
    // Below the clock and above the dock
    await _aqTankOn(ctx, tank, snap, c.width / 2, c.height * 0.56, c.width * 0.94, c.height * 0.42);
    return c;
  }
  if (format === 'desktop') {
    c.width = 2560; c.height = 1440;
    _aqBackdrop(ctx, c.width, c.height, snap, seed);
    await _aqTankOn(ctx, tank, snap, c.width / 2, c.height * 0.48, c.width * 0.7, c.height * 0.66);
    return c;
  }
  // story: name at the top, the tank in the middle, who lives there underneath — text on frosted sea-glass panels
  c.width = 1080; c.height = 1920;
  _aqBackdrop(ctx, c.width, c.height, snap, seed);
  const ink = snap.dark ? '#F3EEF8' : '#1F3540', soft = snap.dark ? '#C9D8DE' : '#4A6470';
  const panel = (x, y, w, h) => {
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.12)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 8;
    _aqRoundRect(ctx, x, y, w, h, 40); ctx.fillStyle = snap.dark ? 'rgba(10,25,32,0.55)' : 'rgba(255,255,255,0.62)'; ctx.fill();
    ctx.restore(); _aqRoundRect(ctx, x, y, w, h, 40); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.stroke();
  };
  ctx.textAlign = 'center';
  panel(90, 190, c.width - 180, 230);
  ctx.fillStyle = ink; ctx.font = '800 72px Inter, system-ui, sans-serif';
  ctx.fillText(`${aqTankIcon(tank)} ${tank.name || 'My tank'}`, c.width / 2, 300);
  const since = aqTankSince(tank), vol = aqVolumeLitres(tank);
  ctx.font = '600 36px Inter, system-ui, sans-serif'; ctx.fillStyle = soft;
  ctx.fillText([vol ? aqVolTxt(vol) : '', since ? `running ${aqAgeTxt(since)}` : ''].filter(Boolean).join(' · '), c.width / 2, 365);
  const box = await _aqTankOn(ctx, tank, snap, c.width / 2, 870, c.width - 110, 760);
  const list = tank.fish || [], plants = tank.plants || [];
  const total = list.reduce((n, f) => n + (Number(f.qty) || 1), 0);
  const names = list.map(f => { const q = Number(f.qty) || 1; return f.nick ? (q === 1 ? `${f.nick} the ${f.name}` : `${f.nick} (${q} ${f.name})`) : `${q} ${f.name}`; });
  ctx.font = '500 38px Inter, system-ui, sans-serif';
  const lines = _aqWrap(ctx, names.join(' · '), c.width - 260).slice(0, 5);
  const py = box.ty + box.th + 80, ph = 150 + lines.length * 54;
  panel(90, py, c.width - 180, ph);
  let y = py + 92;
  ctx.fillStyle = ink; ctx.font = '800 48px Inter, system-ui, sans-serif';
  ctx.fillText(total ? `${total} fish${plants.length ? ` · ${plants.length} plant${plants.length === 1 ? '' : 's'}` : ''}` : 'Waiting for its first fish', c.width / 2, y);
  y += 66; ctx.font = '500 38px Inter, system-ui, sans-serif'; ctx.fillStyle = soft;
  lines.forEach(line => { ctx.fillText(line, c.width / 2, y); y += 54; });
  ctx.font = '700 30px Inter, system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 12;
  ctx.fillText(`made with ${AQ_HOST.appName || 'Jottie'} 🐠`, c.width / 2, c.height - 110);
  ctx.textAlign = 'left'; ctx.shadowColor = 'transparent';
  return c;
}

/** 📸: the picture options (the tank is captured as it is the moment you tap). */
function aqShareTank() {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  try { _aqShare.snap = _aqSnapScene(tank); } catch (e) { _aqShare.snap = null; }
  _aqShareReset();
  _aqOpenSheet('aquarium-share', '📸 Share a picture');
  aqRenderShareSheet();
}

function _aqShareReset() { if (_aqShare.url) URL.revokeObjectURL(_aqShare.url); Object.assign(_aqShare, { format: null, blob: null, url: null }); }

function aqRenderShareSheet() {
  const el = document.getElementById('aq-share-sheet'), tank = aqTankById(_aqOpenTankId);
  if (!el || !tank) return;
  const f = AQ_SHARE_FORMATS.find(x => x.id === _aqShare.format);
  if (!f) {
    el.innerHTML = `
      <div class="aq-hint" style="margin:0 0 10px">Pick a picture of ${aqEsc(tank.name || 'your tank')}, just as it is right now.</div>
      <div class="aq-share-opts">${AQ_SHARE_FORMATS.map(o => `
        <button class="aq-share-opt" onclick="aqShareMake('${o.id}')">
          <span class="aq-share-shape aq-share-shape-${o.id}" style="aspect-ratio:${o.ar.toFixed(3)}"><i></i></span>
          <span class="aq-share-txt"><b>${o.icon} ${o.label}</b><small>${o.sub}</small></span>
        </button>`).join('')}
      </div>`;
    return;
  }
  el.innerHTML = `
    <button class="aq-link-btn" onclick="_aqShareReset(); aqRenderShareSheet()">‹ All pictures</button>
    <div class="aq-share-preview${f.id === 'tank' ? ' aq-share-preview-clear' : ''}">${_aqShare.url ? `<img src="${_aqShare.url}" alt="${aqEsc(f.label)} of ${aqEsc(tank.name || 'your tank')}">` : '<div class="aq-share-making">🎨 Making your picture…</div>'}</div>
    <button class="aq-btn-primary" onclick="aqShareSend()"${_aqShare.blob ? '' : ' disabled'}>📤 Share or save</button>`;
}

async function aqShareMake(format) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  _aqShareReset(); _aqShare.format = format; aqRenderShareSheet();
  try {
    const c = await aqSharePicture(tank, format, _aqShare.snap || undefined);
    const blob = await new Promise(res => c.toBlob(res, 'image/png'));
    if (_aqShare.format !== format) return;   // picked another meanwhile
    Object.assign(_aqShare, { blob, url: URL.createObjectURL(blob) });
    aqRenderShareSheet();
  } catch (e) { console.warn('aqShareMake:', e); AQ_HOST.toast('⚠️ Could not make the picture'); _aqShareReset(); aqRenderShareSheet(); }
}

async function aqShareSend() {
  const tank = aqTankById(_aqOpenTankId); if (!tank || !_aqShare.blob) return;
  const name = _aqFileName(tank, 'png').replace(/\.png$/, `-${_aqShare.format}.png`);
  const how = await aqShareOrDownload(_aqShare.blob, name, tank.name || 'My tank');
  if (how === 'downloaded') AQ_HOST.toast('📸 Picture saved to your downloads');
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

Object.assign(window, { aqTankCardCanvas, aqShareTank, aqSharePicture, aqShareMake, aqShareSend, aqRenderShareSheet, _aqShareReset, AQ_SHARE_FORMATS, aqShareOrDownload, aqHistoryRows, aqRowsToCsv, aqExportHistory });
