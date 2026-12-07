/**
 * Aquarium — Cycle tracker
 * ─────────────────────────
 * Guides a new tank through the nitrogen cycle:
 *   Ammonia appears → Nitrite appears → Nitrate appears (ammonia + nitrite at 0)
 *   → Cycled (two tests in a row with ammonia 0, nitrite 0 and some nitrate).
 *
 * Stored on the tank as `cycle: { startedAt, method: 'fishless'|'fish-in', doneAt }`.
 * The stage is worked out from the test readings logged since startedAt, so
 * there's nothing extra to fill in — just keep logging tests.
 */

const AQ_CYCLE_TEST_EVERY_DAYS = 2;   // test more often while cycling
const AQ_CYCLE_STEPS = [
  { key: 'ammonia', label: 'Ammonia' },
  { key: 'nitrite', label: 'Nitrite' },
  { key: 'nitrate', label: 'Nitrate' },
  { key: 'done',    label: 'Cycled' },
];

/** True while a tank's cycle is being tracked (started, not finished). */
function aqIsCycling(tank) {
  const c = tank && tank.cycle;
  return !!(c && c.startedAt && !c.doneAt);
}

/** Day number of the cycle (day 1 = the day it started). */
function aqCycleDay(tank) {
  if (!aqIsCycling(tank)) return 0;
  const start = tank.cycle.startedAt.toDate();
  const d0 = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const n = new Date(); const d1 = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  return Math.round((d1 - d0) / 86400000) + 1;
}

function _aqNum(r, k) {
  const v = r && r[k];
  return v == null || v === '' || isNaN(Number(v)) ? null : Number(v);
}

/**
 * Where the cycle has got to, from readings (newest first, as the log listener gives them).
 *   stage 0 = waiting for ammonia · 1 ammonia · 2 nitrite · 3 nitrate · 4 ready to mark as cycled
 */
function aqCycleStage(tank, readings) {
  if (!aqIsCycling(tank)) return null;
  const s = tank.cycle.startedAt.toDate();
  const from = new Date(s.getFullYear(), s.getMonth(), s.getDate()).getTime();
  const rs = (readings || []).filter(r => r.at && r.at.toMillis() >= from);
  const seen = k => rs.some(r => (_aqNum(r, k) || 0) > 0);
  const clear = r => _aqNum(r, 'ammonia') === 0 && _aqNum(r, 'nitrite') === 0;
  const hasNitrate = r => (_aqNum(r, 'nitrate') || 0) > 0;
  const latest = rs[0] || null;

  let stage = 0;
  if (seen('ammonia')) stage = 1;
  if (seen('nitrite')) stage = 2;
  if (latest && clear(latest) && hasNitrate(latest)) stage = 3;
  if (stage === 3 && rs.length >= 2 && clear(rs[1])) stage = 4;
  return { stage, latest, count: rs.length };
}

/** What to do next, by stage and method. */
function _aqCycleTip(stage, method) {
  const fishIn = method === 'fish-in';
  switch (stage) {
    case 0: return fishIn
      ? 'Feed lightly and test every couple of days. Ammonia from the fish starts the cycle.'
      : 'Add an ammonia source (bottled ammonia or a pinch of fish food) and test every couple of days. Bottled bacteria can speed it up.';
    case 1: return fishIn
      ? 'Ammonia is building. If it goes above about 0.25 ppm, do a partial water change to protect the fish.'
      : 'Ammonia is there — bacteria are starting to grow. Keep the ammonia source going; nitrite should appear soon.';
    case 2: return fishIn
      ? 'Nitrite is showing — it harms fish too. Keep up partial water changes while ammonia or nitrite are above about 0.25 ppm.'
      : 'Nitrite is showing — the slowest stage, often 2–4 weeks. Keep feeding the ammonia source and testing.';
    case 3: return 'Ammonia and nitrite both read 0 with nitrate present. One more clear test confirms it.';
    default: return fishIn
      ? 'Two clear tests in a row — the cycle is done. Add any new fish gradually.'
      : 'Two clear tests in a row — the cycle is done! Do a big water change to bring nitrate down, then add fish a few at a time.';
  }
}

/** The cycle card on a tank's Overview tab (empty when not cycling). */
function aqCycleCardHtml(tank, readings) {
  if (!aqIsCycling(tank)) return '';
  const info = aqCycleStage(tank, readings);
  const method = tank.cycle.method === 'fish-in' ? 'fish-in' : 'fishless';
  const day = aqCycleDay(tank);
  const steps = AQ_CYCLE_STEPS.map((st, i) => {
    const n = i + 1;
    const state = info.stage > n || (n === 4 && info.stage === 4) ? 'done' : info.stage === n ? 'now' : 'todo';
    return `<div class="aq-cyc-step ${state}"><div class="aq-cyc-dot">${state === 'done' ? '✓' : n}</div><div class="aq-cyc-lbl">${st.label}</div></div>`;
  }).join('<div class="aq-cyc-bar"></div>');
  const l = info.latest;
  const val = k => { const v = _aqNum(l, k); return v == null ? '–' : v; };
  const latest = l ? `
    <div class="aq-cyc-latest">Latest test · ${aqFmtDay(l.at)}:
      <b>NH₃ ${val('ammonia')}</b> · <b>NO₂ ${val('nitrite')}</b> · <b>NO₃ ${val('nitrate')}</b> ppm</div>` : '';
  const chart = _aqCycleChart(tank, readings);
  return `
    <div class="aq-card aq-cyc-card">
      <div class="aq-card-hdr">
        <div class="aq-card-title">🔄 Cycling · day ${day}</div>
        <div class="aq-feed-sched" role="radiogroup" aria-label="Cycling method">
          ${[['fishless', 'Fishless'], ['fish-in', 'Fish-in']].map(([m, l]) =>
            `<button role="radio" aria-checked="${method === m}" class="${method === m ? 'active' : ''}" onclick="aqCycleSetMethod('${tank.id}','${m}')">${l}</button>`).join('')}
        </div>
      </div>
      <div class="aq-cyc-steps">${steps}</div>
      ${latest}
      <div class="aq-cyc-tip">${aqEsc(_aqCycleTip(info.stage, method))}</div>
      ${chart}
      <div class="aq-row">
        ${info.stage === 4
          ? `<button class="aq-btn-primary" onclick="aqCycleFinish('${tank.id}')">🎉 Mark as cycled</button>`
          : `<button class="aq-btn-primary" onclick="aqOpenParamsSheet()">+ Log test results</button>`}
      </div>
      <div class="aq-hint">Usually takes 4–8 weeks. Test every ${AQ_CYCLE_TEST_EVERY_DAYS} days — the dashboard will nudge you.
        <span class="aq-link" onclick="aqCycleStop('${tank.id}')">Stop tracking</span></div>
    </div>`;
}

/** Ammonia + nitrite since the cycle started (same ppm scale, so they share an axis). */
function _aqCycleChart(tank, readings) {
  const s = tank.cycle.startedAt.toDate();
  const from = new Date(s.getFullYear(), s.getMonth(), s.getDate()).getTime();
  const pts = k => (readings || []).filter(r => r.at && r.at.toMillis() >= from && _aqNum(r, k) != null)
    .map(r => ({ t: r.at.toMillis(), v: _aqNum(r, k) })).sort((a, b) => a.t - b.t);
  const series = [
    { name: 'Ammonia', cls: 'aq-s-ammonia', pts: pts('ammonia') },
    { name: 'Nitrite', cls: 'aq-s-nitrite', pts: pts('nitrite') },
  ].filter(x => x.pts.length);
  if (!series.length || series.every(x => x.pts.length < 2)) return '';
  return aqLineChart({ series, unit: 'ppm', label: 'Ammonia and nitrite since the cycle started' });
}

// ── Actions ──────────────────────────────────────────────────────
/** Starts tracking. Fish already in the tank → fish-in, otherwise fishless (switchable on the card). */
async function aqCycleStart(tankId, method) {
  const tank = aqTankById(tankId);
  if (!method) method = ((tank && tank.fish) || []).some(f => (Number(f.qty) || 0) > 0) ? 'fish-in' : 'fishless';
  await aqUpdateTank(tankId, { cycle: { startedAt: AQ_HOST.now(), method, doneAt: null } });
  AQ_HOST.toast('🔄 Cycle tracker started');
}

function aqCycleSetMethod(tankId, method) {
  return aqUpdateTank(tankId, { 'cycle.method': method });
}

async function aqCycleFinish(tankId) {
  const tank = aqTankById(tankId); if (!tank || !tank.cycle) return;
  const prev = tank.cycle;
  await aqUpdateTank(tankId, { 'cycle.doneAt': AQ_HOST.now() });
  AQ_HOST.toast('🎉 Tank cycled!', { label: 'Undo', onClick: () => aqUpdateTank(tankId, { cycle: prev }) });
}

async function aqCycleStop(tankId) {
  const tank = aqTankById(tankId); if (!tank || !tank.cycle) return;
  const ok = await AQ_HOST.confirm('Stop tracking this tank\'s cycle? Your test results are kept.', {
    title: 'Stop cycle tracker', confirmLabel: 'Stop' });
  if (!ok) return;
  const prev = tank.cycle;
  await aqUpdateTank(tankId, { cycle: AQ_HOST.deleteField() });
  AQ_HOST.toast('Cycle tracker stopped', { label: 'Undo', onClick: () => aqUpdateTank(tankId, { cycle: prev }) });
}

Object.assign(window, {
  AQ_CYCLE_TEST_EVERY_DAYS, aqIsCycling, aqCycleDay, aqCycleStage, aqCycleCardHtml,
  aqCycleStart, aqCycleSetMethod, aqCycleFinish, aqCycleStop,
});
