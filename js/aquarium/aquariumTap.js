/**
 * Aquarium — My tap water
 * ────────────────────────
 * One record for the household (every tank is filled from the same tap):
 * tap water tests with history, shown on each tank's Details tab.
 *
 *   aquariumTapWater/{id} — { at, ammonia, nitrite, nitrate, ph, gh, kh, notes, by }
 *
 * The latest tap test feeds the water change advice (fresh water isn't always
 * nitrate-free) and is compared with each tank's ideal ranges.
 */

const AQ_TAP_PARAMS = AQ_PARAMS.filter(p => p.id !== 'temp');   // temperature isn't a tap property
const AQ_TAP_COMPARE = ['ph', 'gh', 'kh', 'nitrate'];

AQ_STATE.tapTests = [];
let _aqTapUnsub = null;
let _aqTapChartParam = null;
let _aqTapAll = false;

function aqListenTap() {
  const d = AQ_HOST.db();
  if (!d || _aqTapUnsub) return;
  _aqTapUnsub = d.collection('aquariumTapWater').orderBy('at', 'desc').limit(AQ_LOG_LIMIT).onSnapshot(snap => {
    AQ_STATE.tapTests = snap.docs.map(x => ({ id: x.id, ...x.data() }));
    _aqNotify();
  }, e => console.warn('aqListenTap:', e));
}

function _aqTapNum(r, id) {
  const v = r && r[id];
  return v == null || v === '' || isNaN(Number(v)) ? null : Number(v);
}

/** Latest known tap value for a parameter (from the newest test that measured it), or null. */
function aqTapValue(id) {
  for (const r of AQ_STATE.tapTests) { const v = _aqTapNum(r, id); if (v != null) return v; }
  return null;
}

function aqAddTapTest(reading) {
  return AQ_HOST.db().collection('aquariumTapWater').add({ ...reading, by: AQ_HOST.me() });
}

async function aqDeleteTapTest(id) {
  const ref = AQ_HOST.db().collection('aquariumTapWater').doc(id);
  const data = (await ref.get()).data();
  await ref.delete();
  return () => ref.set(data);
}

/**
 * How the tap compares with a tank's ideal ranges:
 *   [{ param, value, range, dir: 'above'|'below' }]
 */
function aqTapMismatches(tank) {
  const out = [];
  AQ_TAP_COMPARE.forEach(id => {
    const param = AQ_PARAMS.find(p => p.id === id), r = aqIdeal(tank, id), v = aqTapValue(id);
    if (!r || v == null) return;
    if (v > r[1]) out.push({ param, value: v, range: r, dir: 'above' });
    else if (v < r[0] && id !== 'nitrate') out.push({ param, value: v, range: r, dir: 'below' });
  });
  return out;
}

// ── Details tab card ─────────────────────────────────────────────
function aqTapCardHtml(tank) {
  const tests = AQ_STATE.tapTests;
  const latest = tests[0];
  if (!latest) {
    return `
      <div class="aq-card">
        <div class="aq-card-title">My tap water</div>
        <div class="aq-feed-line">Tap water isn't always pure — it can carry nitrate, and pH, GH and KH vary by area. Log a tap test and the app allows for it in water change advice and checks it against your fish.</div>
        <div class="aq-hint" style="margin-top:0">In the UK your water company publishes a free water quality report for your postcode.</div>
        <button class="aq-btn-primary" onclick="aqOpenParamsSheet({ tap: true })">＋ Log a tap water test</button>
      </div>`;
  }
  const tiles = AQ_TAP_PARAMS.map(p => {
    const v = aqTapValue(p.id);
    return v == null ? '' : `
      <div class="aq-param-tile">
        <div class="aq-param-val aq-param-${aqParamStatus(tank, p, v) || 'none'}">${_aqFmtNum(v)}</div>
        <div class="aq-param-lbl">${p.label}${aqParamUnit(p) ? ' <span>' + aqParamUnit(p) + '</span>' : ''}</div>
      </div>`;
  }).join('');
  const warn = aqTapMismatches(tank).map(m => {
    const unit = m.param.unit ? ' ' + m.param.unit : '';
    const effect = m.param.id === 'nitrate'
      ? `Water changes can't bring nitrate below ${_aqFmtNum(m.value)}${unit} — more live plants, mixing in RO water, or a higher range if your fish are happy can help.`
      : `Water changes will pull ${m.param.label} ${m.dir === 'above' ? 'up' : 'down'} towards it.`;
    return `<div class="aq-suggest-warn">⚠️ Tap ${m.param.label} ${_aqFmtNum(m.value)}${unit} is ${m.dir} this tank's ideal (${_aqFmtNum(m.range[0])}–${_aqFmtNum(m.range[1])}). ${effect}</div>`;
  }).join('');

  // History chart for one parameter (nitrate by default)
  const charted = AQ_TAP_PARAMS.filter(p => tests.filter(r => _aqTapNum(r, p.id) != null).length >= 2);
  if (!charted.some(p => p.id === _aqTapChartParam)) _aqTapChartParam = (charted.find(p => p.id === 'nitrate') || charted[0] || {}).id || null;
  const cp = charted.find(p => p.id === _aqTapChartParam);
  const chart = cp ? `
    <div class="aq-chart-pills">${charted.map(p => `<button class="aq-chart-pill${p.id === cp.id ? ' active' : ''}" onclick="aqSetTapChart('${p.id}')">${p.label}</button>`).join('')}</div>
    ${aqLineChart({ series: [{ name: `Tap ${cp.label}`, cls: '', pts: tests.filter(r => r.at && _aqTapNum(r, cp.id) != null)
        .map(r => ({ t: r.at.toMillis(), v: _aqTapNum(r, cp.id) })).sort((a, b) => a.t - b.t) }], unit: cp.unit, label: `Tap water ${cp.label} over time` })}` : '';

  const shown = _aqTapAll ? tests : tests.slice(0, AQ_LOG_PREVIEW);
  const rows = shown.map(e => `
    <div class="aq-log-row aq-row-tap" role="button" tabindex="0" onclick="aqEditLog('tap','${e.id}')" onkeydown="if (event.key === 'Enter') aqEditLog('tap','${e.id}')">
      <div class="aq-log-main"><b>${aqFmtDay(e.at)}</b>
        <div class="aq-log-notes">${AQ_TAP_PARAMS.filter(p => _aqTapNum(e, p.id) != null).map(p => `${p.label} ${aqEsc(e[p.id])}`).join(' · ')}${e.notes ? ' — ' + aqEsc(e.notes) : ''}</div></div>
      <span class="aq-sup-chev" aria-hidden="true">›</span>
    </div>`).join('');
  const more = tests.length > AQ_LOG_PREVIEW
    ? `<button class="aq-link-btn aq-log-more" onclick="aqToggleTapAll()">${_aqTapAll ? 'Show less' : `Show all ${tests.length}`}</button>` : '';

  return `
    <div class="aq-card">
      <div class="aq-card-hdr">
        <div class="aq-card-title">My tap water</div>
        <span class="aq-tap-shared">Shared by all tanks</span>
      </div>
      <div class="aq-hint" style="margin-top:0">Latest readings · last tested ${aqFmtDay(latest.at)}${aqDaysAgo(latest.at) !== 'today' ? ` (${aqDaysAgo(latest.at)})` : ''}</div>
      <div class="aq-param-grid">${tiles}</div>
      ${warn}
      ${chart}
      <button class="aq-btn-primary" onclick="aqOpenParamsSheet({ tap: true })">＋ Log a tap water test</button>
      <div class="aq-log-list">${rows}</div>${more}
    </div>`;
}

/** On a tank's Water tab: how your tap water compares with this tank, and a way to the full card in My Fish Room. */
function aqTapTankNoteHtml(tank) {
  const latest = AQ_STATE.tapTests[0];
  const warn = latest ? aqTapMismatches(tank).map(m => {
    const unit = m.param.unit ? ' ' + m.param.unit : '';
    return `<div class="aq-suggest-warn">⚠️ Tap ${m.param.label} ${_aqFmtNum(m.value)}${unit} is ${m.dir} this tank's ideal (${_aqFmtNum(m.range[0])}–${_aqFmtNum(m.range[1])}).</div>`;
  }).join('') : '';
  return `
    <button class="aq-card aq-cards-line aq-room-line" onclick="aqOpenRoomView('tap')">
      <span>My tap water</span>
      <span class="aq-cards-line-n">${latest ? `tested ${aqDaysAgo(latest.at)}` : 'not tested yet'} · in My Fish Room ›</span>
    </button>
    ${warn}`;
}

function _aqTapRerender() { if (_aqOpenTankId) aqRenderTank(); else if (typeof aqRenderList === 'function') aqRenderList(); }
function aqSetTapChart(id) { _aqTapChartParam = id; _aqTapRerender(); }
function aqToggleTapAll() { _aqTapAll = !_aqTapAll; _aqTapRerender(); }

function aqTapDelete(id) {
  aqDeleteTapTest(id)
    .then(restore => AQ_HOST.toast('Tap test deleted', { label: 'Undo', onClick: () => restore() }))
    .catch(() => AQ_HOST.toast('⚠️ Delete failed'));
}

Object.assign(window, {
  AQ_TAP_PARAMS, aqListenTap, aqTapValue, aqAddTapTest, aqDeleteTapTest, aqTapMismatches, aqTapCardHtml, aqTapTankNoteHtml,
  aqSetTapChart, aqToggleTapAll, aqTapDelete,
});
