/**
 * Aquarium — Tank Wrapped
 * ────────────────────────
 * A year in review for one tank: water changed (in bathtubs), the longest weekly
 * water-change streak, feeds, tests, tasks, new arrivals… drawn as a picture to share.
 *
 * In December and January a banner on the Tank tab offers it (January shows the year
 * just gone); it's always in History → 🎁.
 */

const AQ_BATHTUB_L = 80;
const AQ_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The year to wrap: this year, or last year during January. */
function aqWrappedYear(now) {
  const d = now || new Date();
  return d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear();
}
const aqWrappedSeason = now => { const m = (now || new Date()).getMonth(); return m === 11 || m === 0; };

/** Everything worth celebrating from a year of logs (pure: no DOM, no Firestore). */
function aqWrappedStats(tank, logs, year) {
  const when = e => { const t = e && e.at && e.at.toDate ? e.at.toDate() : null; return t && t.getFullYear() === year ? t : null; };
  const of = k => (logs[k] || []).filter(when);
  const wcs = of('waterChanges'), tests = of('params'), doses = of('doses'), glimmers = of('glimmers');
  const acts = of('activity'), feeds = acts.filter(e => e.kind === 'feed'), tasks = acts.filter(e => e.kind === 'task');

  const vol = aqVolumeLitres(tank);
  const litres = Math.round(wcs.reduce((n, e) => n + (Number(e.litres) || (vol && e.percent ? vol * Number(e.percent) / 100 : 0)), 0));

  // Longest run of weeks in a row with at least one water change
  const start = new Date(year, 0, 1).getTime(), weeks = new Set(wcs.map(e => Math.floor((when(e) - start) / (7 * 86400000))));
  let streak = 0, run = 0;
  for (let w = 0; w <= 53; w++) { run = weeks.has(w) ? run + 1 : 0; streak = Math.max(streak, run); }

  // Tests where every reading with an ideal range was in it
  let judged = 0, good = 0;
  tests.forEach(e => {
    const checked = AQ_PARAMS.filter(p => aqIdeal(tank, p.id) && e[p.id] != null && e[p.id] !== '');
    if (!checked.length) return;
    judged++;
    if (checked.every(p => !aqOutOfRange(tank, p, e[p.id]))) good++;
  });

  const count = {};
  tasks.forEach(e => { const l = e.label || 'Task'; count[l] = (count[l] || 0) + 1; });
  const topTask = Object.entries(count).sort((a, b) => b[1] - a[1])[0] || null;

  const months = Array(12).fill(0);
  [...wcs, ...tests, ...doses, ...glimmers, ...acts].forEach(e => { months[when(e).getMonth()]++; });
  const busiest = Math.max(...months) > 0 ? months.indexOf(Math.max(...months)) : null;

  const newFish = (tank.fish || []).filter(f => { const t = f.since && f.since.toDate ? f.since.toDate() : null; return t && t.getFullYear() === year; });

  return {
    year, waterChanges: wcs.length, litres, bathtubs: Math.round(litres / AQ_BATHTUB_L * 10) / 10, streak,
    feeds: feeds.length, tests: tests.length, inRange: judged ? Math.round(good / judged * 100) : null,
    tasks: tasks.length, topTask: topTask ? topTask[0] : null, doses: doses.length, glimmers: glimmers.length,
    newFish: newFish.reduce((n, f) => n + (Number(f.qty) || 1), 0), newFishNames: newFish.map(f => f.nick || f.name).slice(0, 3),
    busiestMonth: busiest == null ? null : AQ_MONTHS[busiest],
    total: wcs.length + tests.length + doses.length + glimmers.length + acts.length,
  };
}

/** The tiles for the picture: [icon, big number, label, small print], best first, at most 8. */
function aqWrappedTiles(s) {
  const plural = (n, one, many) => `${n === 1 ? one : many || one + 's'}`;
  const t = [];
  if (s.waterChanges) t.push(['💧', s.waterChanges, plural(s.waterChanges, 'water change'), s.litres ? `${aqVolTxt(s.litres)}${s.bathtubs >= 1 ? ` · ${s.bathtubs} bathtub${s.bathtubs === 1 ? '' : 's'}` : ''}` : '']);
  if (s.streak >= 2) t.push(['🔥', s.streak, 'weeks in a row', 'of weekly water changes']);
  if (s.feeds) t.push(['🍤', s.feeds, plural(s.feeds, 'feed'), 'logged']);
  if (s.tests) t.push(['🧪', s.tests, plural(s.tests, 'water test'), s.inRange != null ? `${s.inRange}% all in range` : '']);
  if (s.tasks) t.push(['✅', s.tasks, plural(s.tasks, 'task'), s.topTask ? `mostly ${s.topTask.toLowerCase()}` : '']);
  if (s.newFish) t.push(['🐟', s.newFish, plural(s.newFish, 'new arrival'), s.newFishNames.join(', ')]);
  if (s.doses) t.push(['🧴', s.doses, plural(s.doses, 'dose'), 'of plant food & care']);
  if (s.glimmers) t.push(['✨', s.glimmers, plural(s.glimmers, 'glimmer'), 'little moments saved']);
  if (s.busiestMonth && t.length < 8) t.push(['📅', s.busiestMonth, 'busiest month', '']);
  return t.slice(0, 8);
}

/** The shareable picture. */
function aqWrappedCanvas(tank, s) {
  const W = AQ_SHARE_W, H = AQ_SHARE_H;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0E4D64'); bg.addColorStop(0.55, '#2D3A7A'); bg.addColorStop(1, '#5B2D7A');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  // soft bubbles
  const r = _aqSeeded(`${tank.id}|wrapped|${s.year}`);
  for (let i = 0; i < 22; i++) {
    ctx.beginPath(); ctx.arc(r() * W, r() * H, 6 + r() * 26, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${(0.04 + r() * 0.06).toFixed(2)})`; ctx.fill();
  }
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'alphabetic';
  ctx.font = '800 40px Inter, system-ui, sans-serif'; ctx.globalAlpha = 0.85;
  ctx.fillText(`${aqTankIcon(tank)} ${tank.name || 'My tank'}`, 72, 130);
  ctx.globalAlpha = 1; ctx.font = '900 104px Inter, system-ui, sans-serif';
  ctx.fillText(`${s.year}`, 72, 250);
  ctx.font = '800 64px Inter, system-ui, sans-serif'; ctx.fillStyle = '#9FE7F5';
  ctx.fillText('Tank Wrapped', 72, 326);

  const tiles = aqWrappedTiles(s);
  if (!tiles.length) {
    ctx.fillStyle = '#fff'; ctx.font = '600 40px Inter, system-ui, sans-serif';
    _aqWrap(ctx, `A quiet year in the logbook — here's to ${s.year + 1}! 🫧`, W - 144).forEach((l, i) => ctx.fillText(l, 72, 480 + i * 56));
  }
  const gap = 28, tw = (W - 144 - gap) / 2, th = 196, y0 = 390;
  tiles.forEach(([icon, num, label, small], i) => {
    const x = 72 + (i % 2) * (tw + gap), y = y0 + Math.floor(i / 2) * (th + gap);
    _aqRoundRect(ctx, x, y, tw, th, 30); ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '44px Inter, system-ui, sans-serif'; ctx.fillText(icon, x + 28, y + 64);
    const big = String(num), size = big.length > 7 ? 46 : 64;
    ctx.font = `900 ${size}px Inter, system-ui, sans-serif`; ctx.fillText(big, x + 90, y + 70);
    ctx.font = '700 30px Inter, system-ui, sans-serif'; ctx.fillText(_aqWrap(ctx, label, tw - 56)[0], x + 28, y + 124);
    if (small) { ctx.font = '500 25px Inter, system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillText(_aqWrap(ctx, small, tw - 56)[0], x + 28, y + 164); }
  });
  ctx.font = '700 28px Inter, system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.textAlign = 'right';
  ctx.fillText(`made with ${AQ_HOST.appName || 'Jottie'} 🐠`, W - 72, H - 60);
  ctx.textAlign = 'left';
  return c;
}

let _aqWrapped = null;   // { el, canvas, tank }

/** Opens the year in review: gathers the logs, draws the picture, shows it with Share. */
async function aqOpenWrapped(tankId) {
  const tank = aqTankById(tankId || _aqOpenTankId); if (!tank) return;
  const year = aqWrappedYear();
  AQ_HOST.local.set(`wrapped:${tank.id}:${year}`, 'seen');
  AQ_HOST.toast('🎁 Wrapping your year…');
  try {
    const ref = AQ_HOST.db().collection('aquariumTanks').doc(tank.id), logs = {};
    await Promise.all(['waterChanges', 'params', 'doses', 'activity', 'glimmers'].map(async k => {
      const snap = await ref.collection(k).orderBy('at', 'desc').get(); logs[k] = snap.docs.map(x => x.data());
    }));
    const c = aqWrappedCanvas(tank, aqWrappedStats(tank, logs, year));
    _aqWrappedShow(tank, c, year);
  } catch (e) { console.warn('aqOpenWrapped:', e); AQ_HOST.toast('⚠️ Could not make your year in review'); }
}

function _aqWrappedShow(tank, canvas, year) {
  _aqWrappedClose();
  const el = document.createElement('div');
  el.className = 'aq-wrapped';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', `${tank.name} ${year} Tank Wrapped`);
  el.innerHTML = `
    <div class="aq-wrapped-box">
      <img src="${canvas.toDataURL('image/png')}" alt="${aqEsc(tank.name || 'Tank')}: ${year} in review">
      <div class="aq-wrapped-actions">
        <button class="aq-btn-ghost" onclick="aqCloseWrapped()">Close</button>
        <button class="aq-btn-primary" onclick="aqShareWrapped()">Share</button>
      </div>
    </div>`;
  el.addEventListener('click', e => { if (e.target === el) _aqWrappedClose(); });
  document.body.appendChild(el);
  _aqWrapped = { el, canvas, tank, year };
  if (typeof aqRenderTank === 'function' && _aqOpenTankId) aqRenderTank();   // the banner goes once seen
}

function _aqWrappedClose() { if (_aqWrapped) { _aqWrapped.el.remove(); _aqWrapped = null; } }

async function aqShareWrapped() {
  const w = _aqWrapped; if (!w) return;
  const blob = await new Promise(res => w.canvas.toBlob(res, 'image/png'));
  const name = `${String(w.tank.name || 'tank').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'tank'}-${w.year}-wrapped.png`;
  const how = await aqShareOrDownload(blob, name, `${w.tank.name} · ${w.year} Tank Wrapped`);
  if (how === 'downloaded') AQ_HOST.toast('🎁 Picture saved to your downloads');
}

/** The Tank tab banner, in December and January until opened or dismissed. */
function aqWrappedBannerHtml(tank) {
  const year = aqWrappedYear();
  if (!aqWrappedSeason() || AQ_HOST.local.get(`wrapped:${tank.id}:${year}`)) return '';
  return `
    <div class="aq-nudge aq-wrapped-banner" onclick="aqOpenWrapped('${tank.id}')" role="button">
      <span class="aq-nudge-icon">🎁</span><span class="aq-nudge-text"><b>Your ${year} Tank Wrapped is ready</b></span>
      <span class="aq-nudge-btn">See it</span>
      <button class="aq-wrapped-x" onclick="event.stopPropagation(); aqDismissWrapped('${tank.id}')" aria-label="Not now">✕</button>
    </div>`;
}

function aqDismissWrapped(tankId) {
  AQ_HOST.local.set(`wrapped:${tankId}:${aqWrappedYear()}`, 'dismissed');
  if (typeof aqRenderTank === 'function') aqRenderTank();
  AQ_HOST.toast('🎁 It\'s in History whenever you want it');
}

Object.assign(window, { aqWrappedYear, aqWrappedStats, aqWrappedTiles, aqWrappedCanvas, aqOpenWrapped, aqShareWrapped, aqWrappedBannerHtml, aqDismissWrapped,
  aqCloseWrapped: _aqWrappedClose });
