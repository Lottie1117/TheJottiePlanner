/**
 * Aquarium — My tank timeline
 * ────────────────────────────
 * Photos of the tank taken from straight on. After each upload you mark the
 * tank's four corners in the photo, so every photo can be squared up to the
 * same frame (a perspective warp done with a CSS matrix3d). With two or more,
 * a slider with the dates above it fades from one photo to the next.
 *
 *   aquariumTanks/{id}/timeline/{photoId} = { at, url, path, w, h,
 *       corners: [{ x, y } × 4] (0–1 of the photo, top-left, top-right, bottom-right, bottom-left), by }
 */

const AQ_TL_CORNERS = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];

// ── Maths ────────────────────────────────────────────────────────
/** 3×3 homography (row-major, h[8] = 1) taking the four `src` points to the four `dst` points. */
function aqHomography(src, dst) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  // Gaussian elimination with partial pivoting
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-12) return null;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  return [...b.map((v, i) => v / A[i][i]), 1];
}

/** Where the homography sends a point. */
function aqHomApply(h, [x, y]) {
  const w = h[6] * x + h[7] * y + h[8];
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
}

/** CSS matrix3d for a homography (element laid out at its own pixel size, transform-origin 0 0). */
function aqHomCss(h) {
  const n = v => +v.toFixed(10);
  return `matrix3d(${[h[0], h[3], 0, h[6], h[1], h[4], 0, h[7], 0, 0, 1, 0, h[2], h[5], 0, h[8]].map(n).join(',')})`;
}

/** Width ÷ height of the tank's front: from its measurements, else from the marked corners. */
function aqTlAspect(tank, photo) {
  const l = Number(tank && tank.lengthCm), h = Number(tank && tank.heightCm);
  if (l > 0 && h > 0) return l / h;
  if (photo && photo.corners && photo.w && photo.h) {
    const c = photo.corners.map(p => [p.x * photo.w, p.y * photo.h]), d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    return (d(c[0], c[1]) + d(c[3], c[2])) / (d(c[0], c[3]) + d(c[1], c[2])) || 2;
  }
  return 2;
}

/** Opacity of each photo for slider position `v` (0 … n−1): the two either side cross-fade. */
function aqTlOpacities(n, v) {
  const lo = Math.max(0, Math.min(n - 1, Math.floor(v))), f = Math.max(0, Math.min(1, v - lo));
  return Array.from({ length: n }, (_, i) => i === lo ? 1 : i === lo + 1 ? f : 0);
}

/** Photos oldest first. */
function aqTlPhotos() {
  return [...(_aqLogs.timeline || [])].filter(p => p.url && p.corners && p.corners.length === 4)
    .sort((a, b) => _aqTlMs(a.at) - _aqTlMs(b.at));
}
function _aqTlMs(t) { return t && t.toMillis ? t.toMillis() : +new Date(t || 0); }
function _aqTlDate(t, opts) { return new Date(_aqTlMs(t)).toLocaleDateString('en-GB', opts || { day: 'numeric', month: 'long', year: 'numeric' }); }

// ── Card (Tank tab: under the living tank, or at the top when it's off) ──
let _aqTlPos = null;          // slider position chosen by you; null = newest
let _aqTlFocus = null;        // photo id to show next render (one just added)
let _aqTlPlay = null;
let _aqTlResize = null;
let _aqTlFullOn = false;

function aqTimelineCardHtml(tank) {
  const photos = aqTlPhotos(), n = photos.length;
  const top = !aqSceneOn();   // standing in for the living tank
  if (!n) return top ? `
    <button class="aq-tl-placeholder" onclick="aqOpenTimelineSheet()" style="aspect-ratio:${aqTlAspect(tank).toFixed(4)}">
      <span class="aq-tl-placeholder-i">📷</span><b>Add a photo of your tank here</b>
      <span>Take one from straight on. Adding a new one every so often lets you see how it has changed over time.</span>
    </button>` : `
    <div class="aq-card aq-tl-card aq-tl-empty">
      <div class="aq-card-title">📸 My tank timeline</div>
      <div class="aq-feed-line">Take a photo of the tank from straight on every so often, and watch it grow and change over time.</div>
      <button class="aq-btn-primary aq-wide-btn" onclick="aqOpenTimelineSheet()">📷 Add the first photo</button>
    </div>`;
  const fi = _aqTlFocus ? photos.findIndex(p => p.id === _aqTlFocus) : -1;
  if (fi >= 0) { _aqTlPos = fi; _aqTlFocus = null; }
  const v = _aqTlPos == null || _aqTlPos > n - 1 ? n - 1 : _aqTlPos;
  const ys = new Set(photos.map(p => new Date(_aqTlMs(p.at)).getFullYear()));
  const tick = p => _aqTlDate(p.at, ys.size > 1 ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' });
  return `
    <div class="aq-card aq-tl-card" id="aq-tl-card">
      <div class="aq-card-hdr">
        <div class="aq-card-title">📸 My tank timeline</div>
        <span class="aq-tl-tools">
          <button class="aq-icon-btn" onclick="aqTimelineFull()" aria-label="Full screen" title="Full screen">⤢</button>
          <span class="aq-link" onclick="aqOpenTimelineSheet()">+ Photo</span>
        </span>
      </div>
      <div class="aq-tl-stage" id="aq-tl-stage" style="aspect-ratio:${aqTlAspect(tank, photos[0]).toFixed(4)};--tlar:${aqTlAspect(tank, photos[0]).toFixed(4)}">
        ${photos.map((p, i) => `<img src="${aqEsc(p.url)}" alt="" data-i="${i}" draggable="false" onload="aqTimelineLayout()">`).join('')}
      </div>
      <div class="aq-tl-now" id="aq-tl-now"></div>
      ${n > 1 ? `
      <div class="aq-tl-slider">
        <button class="aq-icon-btn aq-tl-play" id="aq-tl-play" onclick="aqTimelinePlay()" title="Play" aria-label="Play">▶</button>
        <div class="aq-tl-track">
          <div class="aq-tl-ticks" id="aq-tl-ticks">${photos.map((p, i) => `
            <span class="aq-tl-tick" data-i="${i}" style="left:${(i / (n - 1) * 100).toFixed(3)}%" onclick="aqTimelineGo(${i})"><b>${aqEsc(tick(p))}</b><i></i></span>`).join('')}
          </div>
          <input type="range" id="aq-tl-range" min="0" max="${n - 1}" step="0.01" value="${v}" oninput="aqTimelineSlide(this.value)" onchange="aqTimelineSettle()" aria-label="Timeline">
        </div>
      </div>` : `<div class="aq-hint">Add another photo later and a slider appears to fade between them.</div>`}
      ${top && n > 1 ? `<div class="aq-hint">Adding a new photo every so often lets you see how your tank has changed over time.</div>` : ''}
    </div>`;
}

// ── Cover photo: the newest timeline photo, kept on the tank so the Fish Room and Today can show it ──
/** Called when the open tank's timeline loads or changes. */
function aqTlSyncCover(tankId) {
  const tank = aqTankById(tankId); if (!tank) return;
  const ps = aqTlPhotos(), p = ps[ps.length - 1];
  const want = p ? { url: p.url, w: p.w || 0, h: p.h || 0, corners: p.corners.map(c => ({ x: c.x, y: c.y })) } : null;
  const cur = tank.coverPhoto || null;
  const same = (!want && !cur) || (want && cur && want.url === cur.url && JSON.stringify(want.corners) === JSON.stringify(cur.corners || []));
  if (!same) aqUpdateTank(tankId, { coverPhoto: want || AQ_HOST.deleteField() }).catch(() => {});
}

/** With the living tank off: the tank's latest photo, squared up, or a gentle "add a photo" box. */
function aqTankPhotoHtml(tank) {
  const c = tank.coverPhoto;
  const ar = aqTlAspect(tank, c).toFixed(4);
  if (!c || !c.url) return `
    <span class="aq-cover aq-cover-add" role="button" tabindex="0" style="aspect-ratio:${ar}" onclick="event.stopPropagation(); aqAddTankPhoto('${tank.id}')">
      <span class="aq-cover-add-i">📷</span><span>Add a photo of your tank here</span>
    </span>`;
  return `<span class="aq-cover" style="aspect-ratio:${ar}"><img src="${aqEsc(c.url)}" alt="${aqEsc(tank.name || 'Tank')}" data-tank="${tank.id}" draggable="false" onload="aqCoverFit(this)"></span>`;
}
function aqAddTankPhoto(tankId) {
  aqDashOpenTank(tankId, 'tank');
  setTimeout(() => aqOpenTimelineSheet(), 200);
}
/** Square the cover photo up to its box, like the timeline does. */
function aqCoverFit(img, tries) {
  const tank = aqTankById(img.dataset.tank), c = tank && tank.coverPhoto, box = img.parentElement;
  if (!c || !box) return;
  const W = box.clientWidth, H = box.clientHeight, w = img.naturalWidth, h = img.naturalHeight;
  if (!W || !H) { if ((tries || 0) < 5) requestAnimationFrame(() => aqCoverFit(img, (tries || 0) + 1)); return; }
  const hm = aqHomography(c.corners.map(p => [p.x * w, p.y * h]), [[0, 0], [W, 0], [W, H], [0, H]]);
  if (!hm) return;
  img.style.width = w + 'px'; img.style.height = h + 'px';
  img.style.transform = aqHomCss(hm);
  img.classList.add('fit');
}

/** Called after the Tank tab renders. */
function aqTimelineMounted() {
  const stage = document.getElementById('aq-tl-stage');
  if (!stage) return;
  if (!_aqTlResize && typeof ResizeObserver !== 'undefined') _aqTlResize = new ResizeObserver(() => aqTimelineLayout());
  if (_aqTlResize) { _aqTlResize.disconnect(); _aqTlResize.observe(stage); }
  if (_aqTlFullOn) _aqTlSetFull(true);
  aqTimelineLayout();
  _aqTlThinTicks();
}

/** Square every photo up to the stage. */
function aqTimelineLayout() {
  const stage = document.getElementById('aq-tl-stage'); if (!stage) return;
  const photos = aqTlPhotos(), W = stage.clientWidth, H = stage.clientHeight;
  if (!W || !H) return;
  stage.querySelectorAll('img').forEach(img => {
    const p = photos[Number(img.dataset.i)], w = img.naturalWidth, h = img.naturalHeight;
    if (!p || !w || !h) return;
    const hm = aqHomography(p.corners.map(c => [c.x * w, c.y * h]), [[0, 0], [W, 0], [W, H], [0, H]]);
    if (!hm) return;
    img.style.width = w + 'px'; img.style.height = h + 'px';
    img.style.transform = aqHomCss(hm);
  });
  _aqTlShow((document.getElementById('aq-tl-range') || {}).value ?? photos.length - 1);
}

/** Slider moved (by you or the glide/play animation). */
function aqTimelineSlide(v) { _aqTlPos = Number(v); _aqTlShow(v); }

function _aqTlShow(v) {
  v = Number(v);
  const photos = aqTlPhotos(), ops = aqTlOpacities(photos.length, v);
  document.querySelectorAll('#aq-tl-stage img').forEach(img => { img.style.opacity = ops[Number(img.dataset.i)]; });
  const near = Math.round(v), p = photos[near], now = document.getElementById('aq-tl-now');
  if (now && p) now.innerHTML = `<b>${aqEsc(_aqTlDate(p.at))}</b>${photos.length > 1 ? ` · ${near + 1} of ${photos.length}` : ''}<span class="aq-link" onclick="aqOpenTimelineSheet('${p.id}')">Edit</span>`;
  document.querySelectorAll('#aq-tl-ticks .aq-tl-tick').forEach(t => t.classList.toggle('on', Number(t.dataset.i) === near));
}

/** Let go of the slider: glide to the nearest photo. */
function aqTimelineSettle() {
  const r = document.getElementById('aq-tl-range'); if (!r) return;
  aqTimelineGo(Math.round(Number(r.value)), 260);
}

function aqTimelineGo(i, ms) {
  const r = document.getElementById('aq-tl-range'); if (!r) return;
  _aqTlStop();
  const from = Number(r.value), dur = ms || 700, t0 = performance.now();
  const step = t => {
    const k = Math.min(1, (t - t0) / dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    r.value = from + (i - from) * e; aqTimelineSlide(r.value);
    if (k < 1 && document.body.contains(r)) _aqTlPlay = { raf: requestAnimationFrame(step), glide: true };
    else _aqTlPlay = null;
  };
  _aqTlPlay = { raf: requestAnimationFrame(step), glide: true };
}

/** ▶ fades through every photo from the first. */
function aqTimelinePlay() {
  const r = document.getElementById('aq-tl-range'); if (!r) return;
  if (_aqTlPlay && !_aqTlPlay.glide) { _aqTlStop(); return; }
  _aqTlStop();
  const n = Number(r.max), per = 1600;
  let start = Number(r.value) >= n ? 0 : Number(r.value);
  const t0 = performance.now(), btn = document.getElementById('aq-tl-play');
  if (btn) { btn.textContent = '⏸'; btn.setAttribute('aria-label', 'Pause'); }
  const step = t => {
    if (!document.body.contains(r)) { _aqTlPlay = null; return; }
    const v = Math.min(n, start + (t - t0) / per);
    r.value = v; aqTimelineSlide(v);
    if (v < n) _aqTlPlay = { raf: requestAnimationFrame(step) };
    else _aqTlStop();
  };
  _aqTlPlay = { raf: requestAnimationFrame(step) };
}

function _aqTlStop() {
  if (_aqTlPlay) cancelAnimationFrame(_aqTlPlay.raf);
  _aqTlPlay = null;
  const btn = document.getElementById('aq-tl-play');
  if (btn) { btn.textContent = '▶'; btn.setAttribute('aria-label', 'Play'); }
}

/** Hide date labels that would overlap (always keeping the first and last). */
function _aqTlThinTicks() {
  const box = document.getElementById('aq-tl-ticks'); if (!box) return;
  const ticks = [...box.querySelectorAll('.aq-tl-tick')], W = box.clientWidth, n = ticks.length;
  if (n < 2 || !W) return;
  const gap = W / (n - 1), every = Math.max(1, Math.ceil(56 / gap));
  ticks.forEach((t, i) => {
    const show = i === n - 1 || (i % every === 0 && (n - 1 - i) * gap >= 56);
    t.classList.toggle('quiet', !show);
  });
}

function aqTimelineFull() { _aqTlSetFull(!_aqTlFullOn); }

function _aqTlSetFull(on) {
  const card = document.getElementById('aq-tl-card');
  _aqTlFullOn = !!(on && card);
  if (card) {
    card.classList.toggle('aq-tl-full', _aqTlFullOn);
    const b = card.querySelector('.aq-tl-tools .aq-icon-btn');
    if (b) { b.textContent = _aqTlFullOn ? '✕' : '⤢'; b.setAttribute('aria-label', _aqTlFullOn ? 'Close full screen' : 'Full screen'); }
  }
  document.body.classList.toggle('aq-tl-noscroll', _aqTlFullOn);
  requestAnimationFrame(() => { aqTimelineLayout(); _aqTlThinTicks(); });
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && _aqTlFullOn) _aqTlSetFull(false); });

// ── Add / edit a photo ───────────────────────────────────────────
let _aqTl = null;   // { id, entry, blob, url, date, corners, step }

function aqOpenTimelineSheet(id) {
  const entry = id ? (_aqLogs.timeline || []).find(p => p.id === id) : null;
  _aqTl = entry
    ? { id, entry, blob: null, url: entry.url, date: _aqTlKey(new Date(_aqTlMs(entry.at))), corners: entry.corners.map(c => ({ ...c })), step: 'corners' }
    : { id: null, entry: null, blob: null, url: null, date: _aqTlKey(new Date()), corners: null, step: 'pick' };
  _aqOpenSheet('aquarium-timeline', entry ? '📸 Timeline photo' : '📸 Add to your timeline');
  _aqRenderTlSheet();
}

function _aqTlKey(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }

function _aqRenderTlSheet() {
  const el = document.getElementById('aq-tl-sheet'), t = _aqTl; if (!el || !t) return;
  if (t.step === 'pick') {
    el.innerHTML = `
      <div class="aq-tl-tips">
        <div>📐 Stand straight in front of the tank, at about the middle of its height.</div>
        <div>🖼️ Get the whole tank in, with a little space round the edges.</div>
        <div>💡 Try to use the same spot and lighting each time, so the photos line up nicely.</div>
      </div>
      <label class="aq-btn-primary aq-wide-btn aq-tl-pick">📷 Choose or take a photo
        <input type="file" accept="image/*" onchange="aqTimelinePicked(this)" hidden>
      </label>`;
    return;
  }
  const marked = t.corners;
  el.innerHTML = `
    <div class="aq-hint">Drag each dot onto that corner of the tank (the inside edge of the frame). Your finger moves the dot from wherever you touch, and the magnifier shows exactly where it is.</div>
    <div class="aq-tl-mark" id="aq-tl-mark">
      <img src="${aqEsc(t.url)}" alt="" draggable="false" id="aq-tl-mark-img" onload="_aqTlDrawMark()">
      <svg class="aq-tl-quad" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon id="aq-tl-poly" points=""/></svg>
      ${marked.map((c, i) => `<div class="aq-tl-dot" data-i="${i}" aria-label="${AQ_TL_CORNERS[i]}"><span>${i + 1}</span></div>`).join('')}
      <div class="aq-tl-loupe" id="aq-tl-loupe"></div>
    </div>
    <div class="aq-tl-legend">${AQ_TL_CORNERS.map((l, i) => `<span><b>${i + 1}</b> ${l}</span>`).join('')}</div>
    <label class="aq-tl-date"><span class="aq-form-label">Date taken</span><input type="date" id="aq-tl-date" value="${t.date}" max="${_aqTlKey(new Date())}" onchange="_aqTl.date=this.value"></label>
    <button class="aq-btn-primary aq-wide-btn" id="aq-tl-save" onclick="aqSaveTimelinePhoto()">${t.id ? 'Save changes' : '✅ Corners look right, save'}</button>
    ${t.id ? '<button class="aq-btn-ghost aq-btn-danger aq-wide-btn" onclick="aqDeleteTimelinePhoto()">Delete this photo</button>' : ''}`;
  _aqTlBindMark();
}

async function aqTimelinePicked(input) {
  const file = input.files && input.files[0]; if (!file) return;
  try {
    AQ_HOST.toast('⏳ Preparing photo…');
    const blob = await AQ_HOST.compressPhoto(file);
    if (_aqTl.url && _aqTl.blob) URL.revokeObjectURL(_aqTl.url);
    const taken = file.lastModified ? new Date(file.lastModified) : new Date();
    Object.assign(_aqTl, { blob, url: URL.createObjectURL(blob), date: _aqTlKey(taken > new Date() ? new Date() : taken),
      corners: [{ x: 0.1, y: 0.12 }, { x: 0.9, y: 0.12 }, { x: 0.9, y: 0.88 }, { x: 0.1, y: 0.88 }], step: 'corners' });
    _aqRenderTlSheet();
  } catch (e) { AQ_HOST.toast('⚠️ Could not use that photo, try another'); }
}

function _aqTlDrawMark() {
  const t = _aqTl; if (!t || !t.corners) return;
  document.querySelectorAll('#aq-tl-mark .aq-tl-dot').forEach(d => {
    const c = t.corners[Number(d.dataset.i)];
    d.style.left = c.x * 100 + '%'; d.style.top = c.y * 100 + '%';
  });
  const poly = document.getElementById('aq-tl-poly');
  if (poly) poly.setAttribute('points', t.corners.map(c => `${c.x * 100},${c.y * 100}`).join(' '));
}

/** Drag a dot: the nearest one to where you touch moves by as much as your finger does. */
function _aqTlBindMark() {
  const box = document.getElementById('aq-tl-mark'), img = document.getElementById('aq-tl-mark-img'), loupe = document.getElementById('aq-tl-loupe');
  if (!box) return;
  _aqTlDrawMark();
  let drag = null;
  const rel = e => { const r = img.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, r }; };
  const showLoupe = (c, r) => {
    const Z = 3, S = loupe.offsetWidth || 120;
    loupe.style.backgroundImage = `url("${_aqTl.url}")`;
    loupe.style.backgroundSize = `${r.width * Z}px ${r.height * Z}px`;
    loupe.style.backgroundPosition = `${S / 2 - c.x * r.width * Z}px ${S / 2 - c.y * r.height * Z}px`;
    const above = c.y * r.height > S + 30;
    loupe.style.left = Math.max(0, Math.min(r.width - S, c.x * r.width - S / 2)) + 'px';
    loupe.style.top = (above ? c.y * r.height - S - 28 : c.y * r.height + 28) + 'px';
    loupe.classList.add('on');
  };
  box.onpointerdown = e => {
    const p = rel(e), cs = _aqTl.corners, ar = p.r.width / p.r.height;
    let best = 0, bd = Infinity;
    cs.forEach((c, i) => { const d = Math.hypot((c.x - p.x) * ar, c.y - p.y); if (d < bd) { bd = d; best = i; } });
    drag = { i: best, sx: p.x, sy: p.y, cx: cs[best].x, cy: cs[best].y, id: e.pointerId };
    box.setPointerCapture(e.pointerId);
    box.querySelector(`.aq-tl-dot[data-i="${best}"]`).classList.add('on');
    showLoupe(cs[best], p.r);
    e.preventDefault();
  };
  box.onpointermove = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = rel(e), c = _aqTl.corners[drag.i];
    c.x = Math.max(0, Math.min(1, drag.cx + p.x - drag.sx));
    c.y = Math.max(0, Math.min(1, drag.cy + p.y - drag.sy));
    _aqTlDrawMark(); showLoupe(c, p.r);
  };
  box.onpointerup = box.onpointercancel = () => {
    if (!drag) return;
    box.querySelectorAll('.aq-tl-dot').forEach(d => d.classList.remove('on'));
    loupe.classList.remove('on'); drag = null;
  };
}

/** Corners make a sensible shape: not crossed over, and not squashed flat. */
function aqTlCornersOk(cs) {
  const p = cs.map(c => [c.x, c.y]);
  let sign = 0, area = 0;
  for (let i = 0; i < 4; i++) {
    const a = p[i], b = p[(i + 1) % 4], c = p[(i + 2) % 4];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) < 1e-9) return false;
    if (sign && Math.sign(cross) !== sign) return false;
    sign = Math.sign(cross);
    area += a[0] * b[1] - b[0] * a[1];
  }
  return sign > 0 && Math.abs(area) / 2 > 0.02;   // clockwise on screen (y down), at least 2% of the photo
}

async function aqSaveTimelinePhoto() {
  const tank = aqTankById(_aqOpenTankId), t = _aqTl; if (!tank || !t) return;
  if (!aqTlCornersOk(t.corners)) { AQ_HOST.toast('Those corners cross over: put 1 top left, then clockwise round'); return; }
  if (!t.date) { AQ_HOST.toast('When was it taken?'); return; }
  const btn = document.getElementById('aq-tl-save');
  btn.disabled = true; btn.textContent = t.blob ? '📤 Uploading…' : '💾 Saving…';
  try {
    const img = document.getElementById('aq-tl-mark-img');
    const data = { at: AQ_HOST.fromDate(new Date(t.date + 'T12:00:00')), corners: t.corners.map(c => ({ x: +c.x.toFixed(5), y: +c.y.toFixed(5) })) };
    const col = _aqRef(tank.id).collection('timeline');
    if (t.blob) {
      const up = await AQ_HOST.uploadPhoto(t.blob);
      Object.assign(data, { url: up.url, path: up.path, w: img.naturalWidth, h: img.naturalHeight });
    }
    _aqTlFocus = t.id;
    if (t.id) await col.doc(t.id).update(data);
    else { const ref = await col.add({ ...data, by: AQ_HOST.me() }); _aqTlFocus = ref.id; }
    if (t.blob) URL.revokeObjectURL(t.url);
    _aqTl = null;
    if (_aqTab === 'tank') aqRenderTank();
    AQ_HOST.closeSheet();
    AQ_HOST.toast(t.id ? '📸 Photo updated' : '📸 Added to your timeline');
    if (_aqTab !== 'tank') aqSetTab('tank');
  } catch (e) {
    console.warn('aqSaveTimelinePhoto:', e);
    btn.disabled = false; btn.textContent = t.id ? 'Save changes' : '✅ Corners look right, save';
    AQ_HOST.toast('⚠️ Could not save');
  }
}

async function aqDeleteTimelinePhoto() {
  const tank = aqTankById(_aqOpenTankId), t = _aqTl; if (!tank || !t || !t.id) return;
  if (!(await AQ_HOST.confirm('Delete this photo from the timeline?', { title: 'Delete photo', confirmLabel: 'Delete', danger: true }))) return;
  AQ_HOST.closeSheet();
  await _aqRef(tank.id).collection('timeline').doc(t.id).delete();
  if (t.entry.path) AQ_HOST.deletePhoto(t.entry.path);
  _aqTl = null; _aqTlPos = null;
  AQ_HOST.toast('Photo deleted');
}

Object.assign(window, { aqTlSyncCover, aqTankPhotoHtml, aqAddTankPhoto, aqCoverFit });
