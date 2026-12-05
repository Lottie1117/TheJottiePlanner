/**
 * Aquarium — Page
 * ────────────────
 * Renders the Aquarium section: the tank list and a tank's detail view
 * (Tank · Residents · Water · History tabs and ⚙ Setup — see aquariumLayout.js). All writes go through
 * aquariumState.js. Forms open in the shared bottom sheet using the
 * `bs-tpl-aquarium*` templates in index.html.
 *
 * Entry point: aqInit(), called by AQ_HOST.goTo('aquarium') in index.js.
 */

let _aqOpenTankId = null;
let _aqTab = 'tank';
let _aqMenuTaskId = null;
let _aqPendingOpenId = null;   // tank to open once it lands in AQ_STATE (e.g. just created)
let _aqLogUnsubs = [];
const _aqLogs = { waterChanges: [], params: [], doses: [], activity: [], glimmers: [] };
const AQ_LOG_PREVIEW = 5;                 // log rows shown before "Show all"
const _aqLogsAll = { waterChanges: false, params: false, doses: false };

// ── Formatting helpers ───────────────────────────────────────────
function aqEsc(v) { return AQ_HOST.esc(v == null ? '' : String(v)); }

function aqDaysAgo(ts) {
  if (!ts || !ts.toDate) return '';
  const start = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((start(new Date()) - start(ts.toDate())) / 86400000);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
}

function aqFmtDay(ts) {
  return ts && ts.toDate ? ts.toDate().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
}

function aqFmtTime(ts) {
  return ts && ts.toDate ? ts.toDate().toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' }) : '';
}

function aqStatusChip(task) {
  const s = aqTaskStatus(task);
  if (s.state === 'unscheduled') return '<span class="dash-chip chip-either">No schedule</span>';
  if (s.state === 'due') {
    const over = s.dueAt ? Math.floor((Date.now() - s.dueAt) / 86400000) : 0;
    return `<span class="dash-chip aq-chip-due">${over > 0 ? `Overdue ${over}d` : 'Due now'}</span>`;
  }
  if (s.state === 'soon') return '<span class="dash-chip chip-near">Due tomorrow</span>';
  return `<span class="dash-chip chip-far">Due in ${s.daysLeft} days</span>`;
}

function aqDueCount(tank) {
  return aqTaskList(tank).filter(t => aqTaskStatus(t).state === 'due').length;
}

/** Date input value → Timestamp (now if today, otherwise midday on that date). */
function aqTimestampFromInput(val) {
  const todayStr = AQ_HOST.todayKey();
  if (!val || val === todayStr) return AQ_HOST.now();
  return AQ_HOST.fromDate(new Date(val + 'T12:00:00'));
}

// ── Entry / view switching ───────────────────────────────────────
function aqInit() {
  aqCloseTank();
}

function aqRefresh() {
  if (_aqGuideOpen) { aqRenderGuide(); return; }
  if (_aqOpenTankId) aqRenderTank(); else aqRenderList();
}

function aqOpenTank(id) {
  if (!aqTankById(id)) { _aqPendingOpenId = id; return; }
  _aqPendingOpenId = null;
  _aqOpenTankId = id;
  _aqTab = 'tank';
  _aqStockEdit.fish = false; _aqStockEdit.plants = false;
  _aqStockRemoved.fish = []; _aqStockRemoved.plants = [];
  document.getElementById('aq-list-view').style.display = 'none';
  document.getElementById('aq-guide-view').style.display = 'none';
  _aqGuideOpen = false;
  document.getElementById('aq-tank-view').style.display = '';
  AQ_HOST.setFab('aquarium-detail');
  _aqListenLogs(id);
  aqRenderTank();
  window.scrollTo(0, 0);
}

function aqCloseTank() {
  _aqOpenTankId = null;
  _aqPendingOpenId = null;
  _aqLogUnsubs.forEach(u => u());
  _aqLogUnsubs = [];
  const list = document.getElementById('aq-list-view');
  const tank = document.getElementById('aq-tank-view');
  const guide = document.getElementById('aq-guide-view');
  if (list) list.style.display = '';
  if (tank) tank.style.display = 'none';
  if (guide) guide.style.display = 'none';
  if (typeof _aqGuideOpen !== 'undefined') _aqGuideOpen = false;
  AQ_HOST.setFab('aquarium');
  aqRenderList();
}

function _aqListenLogs(id) {
  _aqLogUnsubs.forEach(u => u());
  Object.keys(_aqLogs).forEach(k => { _aqLogs[k] = []; });
  _aqLogsAll.waterChanges = false; _aqLogsAll.params = false; _aqLogsAll.doses = false;
  _aqLogUnsubs = Object.keys(_aqLogs).map(kind =>
    aqListenLog(id, kind, rows => { _aqLogs[kind] = rows; if (_aqTab === 'water' || _aqTab === 'history' || (_aqTab === 'tank' && kind === 'activity') || aqIsCycling(aqTankById(id))) aqRenderTank(); }));
}

function aqSetTab(tab) {
  _aqTab = AQ_TAB_ALIASES[tab] || tab;
  aqRenderTank();
  if (_aqTab === 'setup') window.scrollTo(0, 0);
}

// ── Tank list ────────────────────────────────────────────────────
function aqRenderList() {
  const el = document.getElementById('aq-list-view');
  if (!el) return;
  if (!AQ_STATE.loaded) { el.innerHTML = '<div class="loading">Loading…</div>'; return; }
  const switcher = `
    <div class="aq-switch" role="tablist">
      <button role="tab" aria-selected="true" class="active">🐠 My tanks</button>
      <button role="tab" aria-selected="false" onclick="aqOpenGuide('fish')">📖 Guide</button>
    </div>`;
  if (!AQ_STATE.tanks.length) {
    el.innerHTML = `${switcher}
      <div class="empty"><div class="emo">🐠</div><p>No tanks yet — add your first one!</p></div>
      <button class="btn-primary" onclick="aqOpenTankSheet()">+ Add a tank</button>`;
    return;
  }
  // The same cards as the dashboard (squarish tanks half width), each with a "show on Today" pin
  const old = {};
  el.querySelectorAll('.aq-list-card').forEach(c => { const sc = c.querySelector('.aq-scene'); if (sc) old[c.dataset.tank] = sc; });
  el.innerHTML = `${switcher}<div class="aq-list-grid">${AQ_STATE.tanks.map(t => `
      <div class="aq-list-card${aqDashDefaultSize('aq-tank-' + t.id) === 'full' ? ' full' : ''}" data-tank="${t.id}">${_aqDashCard(t, { inList: true })}</div>`).join('')}
    </div>
    <button class="aq-btn-ghost aq-add-tank" onclick="aqOpenTankSheet()">+ Add a tank</button>`;
  el.querySelectorAll('.aq-list-card').forEach(c => {
    const sc = c.querySelector('.aq-scene'), was = old[c.dataset.tank];
    if (sc && was && was.dataset.key === sc.dataset.key) sc.replaceWith(was);
  });
}

function aqToggleOnDashboard(tankId) {
  const t = aqTankById(tankId); if (!t) return;
  const show = t.onDashboard === false;
  aqUpdateTank(tankId, { onDashboard: show }).then(() => AQ_HOST.toast(show ? `📌 ${t.name} is on Today` : `${t.name} hidden from Today`));
}

// ── Tank detail ──────────────────────────────────────────────────
function aqRenderTank() {
  const tank = aqTankById(_aqOpenTankId);
  if (!tank) { aqCloseTank(); return; } // deleted elsewhere
  document.getElementById('aq-tank-title').textContent = `${aqTankIcon(tank)} ${tank.name || 'Tank'}`;
  const vol = aqVolumeLitres(tank);
  document.getElementById('aq-tank-volume').textContent = vol ? aqVolTxt(vol) : '';
  document.querySelectorAll('.aq-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === _aqTab));

  const body = document.getElementById('aq-tank-body');
  // Preserve anything being typed (e.g. notes) across live re-renders.
  const focusedId = document.activeElement && body.contains(document.activeElement) ? document.activeElement.id : null;
  const kept = {};
  body.querySelectorAll('textarea[id], input[id]').forEach(i => { kept[i.id] = i.value; });

  const oldScene = body.querySelector('.aq-scene');
  body.innerHTML = _aqTab === 'residents' ? _aqResidentsTabHtml(tank)
                 : _aqTab === 'water' ? _aqWaterHtml(tank)
                 : _aqTab === 'history' ? _aqHistoryTabHtml(tank)
                 : _aqTab === 'setup' ? _aqSetupHtml(tank)
                 : _aqTankTabHtml(tank);

  // Keep the living tank's swimmers mid-swim when nothing in it changed
  const newScene = body.querySelector('.aq-scene');
  if (oldScene && newScene && oldScene.dataset.key === newScene.dataset.key) newScene.replaceWith(oldScene);
  Object.keys(kept).forEach(id => { const i = document.getElementById(id); if (i && id === focusedId) i.value = kept[id]; });
  if (focusedId) { const f = document.getElementById(focusedId); if (f) f.focus(); }
}

// Fish / plant cards: a tidy list with count badges; ✎ switches to edit mode (− / +).
// Taking a count below 1 removes the entry; removed entries stay listed with
// Undo until Done is tapped.
const _aqStockEdit = { fish: false, plants: false };
const _aqStockRemoved = { fish: [], plants: [] };   // [{ item, index }] while editing

function aqToggleStockEdit(kind) {
  _aqStockEdit[kind] = !_aqStockEdit[kind];
  _aqStockRemoved[kind] = [];
  aqRenderTank();
}

function _aqStockCardHtml(tank, kind, title, emptyText) {
  const list = tank[kind] || [];
  const removed = _aqStockRemoved[kind];
  const editing = _aqStockEdit[kind] && (list.length || removed.length);
  const rows = list.map((s, i) => {
    const qty = Number(s.qty) || 1;
    if (editing) {
      return `
      <div class="aq-stock-row">
        <div class="aq-stock-name">${aqEsc(s.name)}</div>
        <div class="aq-stepper">
          <button onclick="aqStockQty('${kind}', ${i}, -1)" aria-label="Less">−</button>
          <span>${qty}</span>
          <button onclick="aqStockQty('${kind}', ${i}, 1)" aria-label="More">+</button>
        </div>
      </div>`;
    }
    if (kind === 'fish') {
      // Tiles: the fish's picture, its name, and the count in the corner. Tap → guide card.
      const sp = aqMatchSpecies(s.name), art = sp && aqSpeciesArt(sp, s.variant);
      const vLabel = sp && aqSpeciesVariants(sp).length ? aqVariantLabel(sp, s.variant) : '';
      return `
      <div class="aq-fish-tile" onclick="aqOpenFishSheet(${i})" role="button" tabindex="0">
        <span class="aq-fish-tile-count">${qty}</span>
        <div class="aq-fish-tile-art">${art ? `<img src="${art}" alt="" loading="lazy">` : '<span class="aq-fish-tile-none">🐟</span>'}</div>
        <div class="aq-fish-tile-name">${aqEsc(s.nick || s.name)}</div>
        ${s.nick || vLabel ? `<div class="aq-fish-tile-species">${aqEsc([vLabel, s.nick ? s.name : ''].filter(Boolean).join(' · '))}</div>` : ''}
      </div>`;
    }
    // Plants only show a count when there's more than one; tap one that's in the guide for its card
    const badge = qty > 1 ? `<span class="aq-count-badge">${qty}</span>` : '';
    const pm = aqMatchPlant(s.name);
    return `
      <div class="aq-stock-row${pm ? ' aq-stock-tap' : ''}"${pm ? ` onclick="aqShowPlant(${AQ_PLANTS.indexOf(pm)}, { fromTank: true })" role="button"` : ''}>
        <div class="aq-stock-name">${aqEsc(s.name)}</div>
        ${badge}
      </div>`;
  }).join('') + (editing ? removed.map((r, n) => `
      <div class="aq-stock-row aq-stock-removed">
        <div class="aq-stock-name">${aqEsc(r.item.name)}</div>
        <button class="aq-undo-btn" onclick="aqStockUndoRemove('${kind}', ${n})">Undo</button>
      </div>`).join('') : '');
  return `
    <div class="add-card">
      <div class="aq-card-hdr">
        <div class="add-card-title">${title}</div>
        <div class="aq-card-actions">
          <button class="aq-icon-btn" onclick="aqOpenGuide('${kind}')" aria-label="Add ${kind === 'fish' ? 'fish' : 'a plant'}">＋</button>
          ${list.length || editing ? `<button class="aq-icon-btn${editing ? ' active' : ''}" onclick="aqToggleStockEdit('${kind}')" aria-label="${editing ? 'Done editing' : 'Edit'}">${editing ? 'Done' : '<span class="aq-pencil">✎</span>'}</button>` : ''}
        </div>
      </div>
      ${!rows ? `<div class="dash-empty">${emptyText}</div>`
        : kind === 'fish' && !editing ? `<div class="aq-fish-tiles">${rows}</div>` : rows}
    </div>`;
}

function _aqCareHtml(tank) {
  const rows = aqTaskList(tank).map(t => {
    const doneToday = t.lastDone && aqDaysAgo(t.lastDone) === 'today';
    const last = t.lastDone ? `Done ${aqDaysAgo(t.lastDone)}${t.lastDoneBy ? ' by ' + aqEsc(t.lastDoneBy) : ''}` : 'Not done yet';
    const freq = t.freqDays ? `Every ${t.freqDays} day${t.freqDays === 1 ? '' : 's'}` : '';
    return `
      <div class="aq-task-row">
        <button class="note-item-check${doneToday ? ' checked' : ''}" onclick="aqTickTask('${t.id}')" aria-label="Mark done">✓</button>
        <div class="aq-task-body" onclick="aqOpenTaskMenu('${t.id}')">
          <div class="aq-task-label">${aqEsc(t.icon)} ${aqEsc(t.label)}</div>
          <div class="aq-task-meta">${last}${freq ? ' · ' + freq : ''}</div>
        </div>
        ${aqStatusChip(t)}
      </div>`;
  }).join('');
  return `
    <div class="add-card">
      <div class="aq-card-hdr">
        <div class="add-card-title">Maintenance & cleaning</div>
        <span class="aq-link" onclick="aqAddTaskPrompt()">+ Add</span>
      </div>
      ${rows || '<div class="dash-empty">No tasks yet</div>'}
      <div class="aq-hint">Tap a task to set how often it's due — you'll both get a reminder when it is.</div>
    </div>`;
}

function _aqLogSlice(kind) {
  return _aqLogsAll[kind] ? _aqLogs[kind] : _aqLogs[kind].slice(0, AQ_LOG_PREVIEW);
}
function _aqLogMore(kind) {
  const n = _aqLogs[kind].length;
  if (n <= AQ_LOG_PREVIEW) return '';
  return `<button class="aq-link-btn aq-log-more" onclick="aqToggleLogAll('${kind}')">${_aqLogsAll[kind] ? 'Show less' : `Show all ${n}`}</button>`;
}
function aqToggleLogAll(kind) { _aqLogsAll[kind] = !_aqLogsAll[kind]; aqRenderTank(); }

/** "Water change recommended: 35%" — when the last test is above the ideal range. */
function _aqAdviceHtml(tank) {
  const a = aqWaterChangeAdvice(tank);
  if (!a) return '';
  const u = r => aqParamUnit(r.param) ? ' ' + aqParamUnit(r.param) : '';
  const why = a.reasons.filter(r => !r.stuck).map(r => `<b>${r.param.label} ${_aqFmtNum(r.value)}${u(r)}</b> (${r.max > 0 ? `ideal max ${_aqFmtNum(r.max)}` : 'should be 0'})`).join(' · ');
  const stuck = a.reasons.filter(r => r.stuck).map(r => `
      <div class="aq-suggest-warn">⚠️ <b>${r.param.label} ${_aqFmtNum(r.value)}${u(r)}</b> is above your ideal max (${_aqFmtNum(r.max)}), but your tap water is ${_aqFmtNum(r.tap)}${u(r)} — water changes alone can't bring it into range. More live plants, mixing in RO water, or a higher range (if your fish are happy) can help.</div>`).join('');
  const tapNote = a.tap ? `Allows for your tap water (${a.reasons.filter(r => r.tap != null).map(r => `${r.param.label} ${_aqFmtNum(r.tap)}${u(r)}`).join(', ')}).`
                        : 'Assumes your fresh water has none of these — log a tap test below to include it.';
  return `
    <div class="add-card aq-advice">
      <div class="aq-advice-title">💧 ${a.percent ? `Water change recommended: ${a.percent}%` : `${a.reasons.map(r => r.param.label).join(' & ')} above range`}</div>
      ${why ? `<div class="aq-advice-why">${why}</div>` : ''}
      ${stuck}
      ${a.repeat ? `<div class="aq-advice-why">That's more than it's safe to change in one go — do ${a.percent}% now, then test again tomorrow.</div>` : ''}
      ${a.percent ? `<button class="btn-primary" onclick="aqOpenWaterChangeSheet(${a.percent})">Log ${a.percent}% water change · ${aqVolTxt(a.litres)}</button>` : ''}
      <div class="aq-hint">From your test ${aqDaysAgo(tank.lastParams.at)}. ${tapNote} A guide only — keep an eye on your fish and ask your fish shop if you're unsure.</div>
    </div>`;
}

function _aqWaterHtml(tank) {
  const vol = aqVolumeLitres(tank);
  const latest = _aqLogs.params[0];
  const tiles = latest ? AQ_PARAMS.map(p => `
    <div class="aq-param-tile">
      <div class="aq-param-val aq-param-${aqParamStatus(tank, p, latest[p.id]) || 'none'}">${latest[p.id] == null || latest[p.id] === '' ? '–' : aqEsc(aqParamVal(p, latest[p.id]))}</div>
      <div class="aq-param-lbl">${p.label}${aqParamUnit(p) ? ' <span>' + aqParamUnit(p) + '</span>' : ''}</div>
    </div>`).join('') : '';
  const last = tank.lastWaterChange;
  return `
    ${aqCycleCardHtml(tank, _aqLogs.params)}
    ${_aqAdviceHtml(tank)}
    <div class="add-card">
      <div class="aq-card-hdr">
        <div class="add-card-title">🧪 Water parameters</div>
        ${_aqLogs.params.length ? `<span class="aq-link" onclick="aqHistoryFilter('test')">All tests ›</span>` : ''}
      </div>
      ${latest ? `<div class="aq-hint" style="margin-top:0">Latest test · ${aqFmtDay(latest.at)} (${aqDaysAgo(latest.at)})</div><div class="aq-param-grid">${tiles}</div>`
               : '<div class="aq-feed-line">No tests logged yet</div>'}
      <button class="btn-primary" onclick="aqOpenParamsSheet()">+ Log test results</button>
    </div>
    ${_aqChartCardHtml(tank)}
    ${_aqIdealSummaryHtml(tank)}
    <div class="add-card">
      <div class="aq-card-hdr">
        <div class="add-card-title">💧 Water changes</div>
        ${_aqLogs.waterChanges.length ? `<span class="aq-link" onclick="aqHistoryFilter('wc')">All changes ›</span>` : ''}
      </div>
      <div class="aq-feed-line">${last && last.at ? `Last change ${aqDaysAgo(last.at)} · ${aqEsc(last.percent)}% (${aqVolTxt(last.litres)})` : 'No water changes logged yet'}</div>
      <button class="btn-primary" onclick="aqOpenWaterChangeSheet()" ${vol ? '' : 'disabled'}>+ Log water change</button>
    </div>
    <div id="aq-dosing-card">${aqDosingCardHtml(tank, _aqLogs.doses, '', '')}</div>
    ${aqTapCardHtml(tank)}`;
}

// ── Water readings chart ─────────────────────────────────────────
let _aqChartParam = null;
let _aqChartPeriod = 90;            // days shown; 0 = all
const AQ_CHART_PERIODS = [[30, '1M'], [90, '3M'], [180, '6M'], [0, 'All']];

function aqSetChartParam(id) { _aqChartParam = id; aqRenderTank(); }
function aqSetChartPeriod(days) {
  if (days !== 30 && !AQ_HOST.has('fullHistory')) { AQ_HOST.toast('🔒 Full history is a paid feature'); return; }
  _aqChartPeriod = days; aqRenderTank();
}

function _aqChartCardHtml(tank) {
  const has = p => _aqLogs.params.some(e => e[p.id] != null && e[p.id] !== '' && !isNaN(Number(e[p.id])));
  const withData = AQ_PARAMS.filter(has);
  if (!withData.length) return '';
  if (!withData.some(p => p.id === _aqChartParam)) {
    _aqChartParam = (withData.find(p => p.id === 'nitrate') || withData[0]).id;
  }
  if (!AQ_HOST.has('fullHistory')) _aqChartPeriod = 30;
  const param = AQ_PARAMS.find(p => p.id === _aqChartParam);
  const pills = withData.map(p => `
    <button class="aq-chart-pill${p.id === param.id ? ' active' : ''}" onclick="aqSetChartParam('${p.id}')">${p.label}</button>`).join('');
  const periods = AQ_CHART_PERIODS.map(([d, l]) => `
    <button class="${_aqChartPeriod === d ? 'active' : ''}" onclick="aqSetChartPeriod(${d})">${l}</button>`).join('');

  const since = _aqChartPeriod ? Date.now() - _aqChartPeriod * 86400000 : 0;
  const pts = _aqLogs.params
    .filter(e => e.at && e.at.toMillis() >= since && e[param.id] != null && e[param.id] !== '' && !isNaN(Number(e[param.id])))
    .map(e => ({ t: e.at.toMillis(), v: Number(aqParamVal(param, e[param.id])), bad: aqOutOfRange(tank, param, e[param.id]) }))
    .sort((a, b) => a.t - b.t);
  const ideal = aqIdeal(tank, param.id);
  const chart = pts.length
    ? aqLineChart({ series: [{ name: param.label, cls: '', pts }], band: ideal && [aqParamVal(param, ideal[0]), aqParamVal(param, ideal[1])], unit: aqParamUnit(param), label: `${param.label} readings over time` })
    : `<div class="dash-empty" style="padding:22px 0">No ${param.label} readings in this period</div>`;
  return `
    <div class="add-card">
      <div class="aq-card-hdr">
        <div class="add-card-title">📈 Readings over time</div>
        <div class="aq-feed-sched aq-period" role="group" aria-label="Period">${periods}</div>
      </div>
      <div class="aq-chart-pills">${pills}</div>
      ${chart}
      <div class="aq-hint">${ideal ? `Shaded band = this tank's ideal range (${aqParamVal(param, ideal[0])}–${aqParamVal(param, ideal[1])}${aqParamUnit(param) ? ' ' + aqParamUnit(param) : ''}). Red dots are out of range.` : `Set an ideal range for ${param.label} below to shade it here.`}</div>
    </div>`;
}

/**
 * Small SVG line chart, shared by the readings chart and the cycle tracker.
 *   series: [{ name, cls, pts: [{ t, v, bad? }] }] (pts oldest first)
 *   band:   optional [lo, hi] shaded as the ideal range
 * With more than one series a legend is drawn underneath.
 */
function aqLineChart({ series, band, unit, label }) {
  const all = series.flatMap(s => s.pts);
  if (!all.length) return '';
  const W = 320, H = 160, L = 34, R = 10, T = 10, B = 22;
  let lo = Math.min(...all.map(p => p.v), ...(band || [])), hi = Math.max(...all.map(p => p.v), ...(band || []));
  const pad = (hi - lo) * 0.1 || 1; lo = Math.max(0, lo - pad); hi += pad;
  const t0 = Math.min(...all.map(p => p.t)), t1 = Math.max(...all.map(p => p.t));
  const x = t => t1 === t0 ? (L + W - R) / 2 : L + (t - t0) / (t1 - t0) * (W - L - R);
  const y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const fmt = v => Math.round(v * 100) / 100;
  const day = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const u = unit ? ' ' + unit : '';

  const grid = [hi, (hi + lo) / 2, lo].map(v => `
      <line x1="${L}" y1="${y(v).toFixed(1)}" x2="${W - R}" y2="${y(v).toFixed(1)}" class="aq-grid"/>
      <text x="${L - 5}" y="${(y(v) + 3).toFixed(1)}" text-anchor="end" class="aq-tick">${fmt(v)}</text>`).join('');
  const lines = series.map(s => {
    const d = s.pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
    const dots = s.pts.map(p => `<circle cx="${x(p.t).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="4"
      class="${p.bad ? 'aq-dot-bad' : 'aq-dot'} ${s.cls}"><title>${s.name} · ${day(p.t)}: ${p.v}${u}</title></circle>`).join('');
    return `<path d="${d}" class="aq-line ${s.cls}"/>${dots}`;
  }).join('');
  const bandTop = band ? y(Math.min(band[1], hi)) : 0, bandBot = band ? y(Math.max(band[0], lo)) : 0;
  const legend = series.length > 1
    ? `<div class="aq-legend">${series.map(s => `<span class="${s.cls}"><i></i>${s.name}</span>`).join('')}</div>` : '';

  return `
    <svg class="aq-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">
      ${band ? `<rect x="${L}" y="${bandTop.toFixed(1)}" width="${W - L - R}" height="${Math.max(0, bandBot - bandTop).toFixed(1)}" class="aq-band"/>` : ''}
      ${grid}
      <line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" class="aq-axis"/>
      <text x="${L}" y="${H - 6}" class="aq-tick">${day(t0)}</text>
      ${t1 > t0 ? `<text x="${W - R}" y="${H - 6}" text-anchor="end" class="aq-tick">${day(t1)}</text>` : ''}
      ${lines}
    </svg>${legend}`;
}

// ── Ideal ranges (per tank, set by hand) ─────────────────────────
function _aqFmtNum(v) { return Math.round(v * 100) / 100; }

/** A suggested range kept within the slider's scale (e.g. goldfish down to 10°C → 15°C). */
function _aqClampToScale(paramId, r) {
  const param = AQ_PARAMS.find(x => x.id === paramId);
  return [Math.max(param.scale[0], Math.min(r[0], param.scale[1])), Math.min(param.scale[1], Math.max(r[1], param.scale[0]))];
}

/** 'none' (nothing set) · 'recommended' (pH/GH/KH/temp match the fish guide) · 'custom' */
function aqIdealSource(tank) {
  if (!AQ_PARAMS.some(p => aqIdeal(tank, p.id))) return 'none';
  if (!(tank.fish || []).length) return 'custom';
  const s = aqSuggestRanges(tank);
  const sugg = AQ_SUGGEST_PARAMS.filter(p => s.ranges[p.id]);
  return sugg.length && sugg.every(p => {
    const cur = aqIdeal(tank, p.id), want = _aqClampToScale(p.id, s.ranges[p.id]);
    return cur && cur[0] === want[0] && cur[1] === want[1];
  }) ? 'recommended' : 'custom';
}

/** Details tab: the ranges as small tiles, where they came from, and a Change button. */
function _aqIdealSummaryHtml(tank) {
  const set = AQ_PARAMS.filter(p => aqIdeal(tank, p.id));
  const src = aqIdealSource(tank);
  const canRecommend = (tank.fish || []).some(f => aqMatchSpecies(f.name));
  const tiles = set.map(p => { const r = aqIdeal(tank, p.id); return `
    <div class="aq-param-tile">
      <div class="aq-param-val aq-ideal-tile-val">${_aqFmtNum(aqParamVal(p, r[0]))}–${_aqFmtNum(aqParamVal(p, r[1]))}</div>
      <div class="aq-param-lbl">${p.label}${aqParamUnit(p) ? ' <span>' + aqParamUnit(p) + '</span>' : ''}</div>
    </div>`; }).join('');
  const status = src === 'none' ? 'No ranges set yet'
    : src === 'recommended' ? '<span class="aq-ideal-src rec">✓ Recommended ranges applied</span>'
    : '<span class="aq-ideal-src">✎ Custom ranges applied</span>';
  return `
    <div class="add-card">
      <div class="add-card-title">🎯 Ideal ranges</div>
      ${set.length ? `<div class="aq-param-grid">${tiles}</div>` : `<div class="aq-hint" style="margin-top:0">Ideal ranges drive the 💧 health drop, the test results, the chart and water change advice.${canRecommend ? ' Recommended ranges are ready for your fish.' : ''}</div>`}
      <div class="aq-ideal-foot">
        <div class="aq-ideal-status">${status}</div>
        <button class="aq-dose-go" onclick="aqOpenIdealSheet()">${set.length ? 'Change ranges' : 'Set ranges'}</button>
      </div>
    </div>`;
}

/** The sliders (+ suggestions), shown in a bottom sheet from "Change ranges". */
function _aqIdealRowsHtml(tank) {
  const rows = AQ_PARAMS.map(p => {
    const r = aqIdeal(tank, p.id);
    const [smin, smax] = p.scale;
    if (!r) {
      return `
        <div class="aq-ideal-row off">
          <div class="aq-ideal-head"><b>${p.label}</b>${aqParamUnit(p) ? ` <span>${aqParamUnit(p)}</span>` : ''}
            <button class="aq-link-btn" onclick="aqSetIdeal('${tank.id}','${p.id}',[${smin},${smax}])">+ Set range</button></div>
        </div>`;
    }
    const pct = v => ((v - smin) / (smax - smin) * 100).toFixed(1);
    return `
      <div class="aq-ideal-row" data-param="${p.id}">
        <div class="aq-ideal-head"><b>${p.label}</b>${aqParamUnit(p) ? ` <span>${aqParamUnit(p)}</span>` : ''}
          <span class="aq-ideal-val" id="aq-ideal-val-${p.id}">${_aqFmtNum(aqParamVal(p, r[0]))} – ${_aqFmtNum(aqParamVal(p, r[1]))}</span>
          <button class="aq-remove" onclick="aqSetIdeal('${tank.id}','${p.id}',null)" aria-label="Stop tracking ${p.label}">✕</button></div>
        <div class="aq-dual" style="--lo:${pct(r[0])}%;--hi:${pct(r[1])}%">
          <div class="aq-dual-track"></div>
          <input type="range" min="${smin}" max="${smax}" step="${p.step}" value="${r[0]}" aria-label="${p.label} minimum"
            oninput="aqIdealInput(this,'${p.id}',0)" onchange="aqIdealCommit('${tank.id}','${p.id}')">
          <input type="range" min="${smin}" max="${smax}" step="${p.step}" value="${r[1]}" aria-label="${p.label} maximum"
            oninput="aqIdealInput(this,'${p.id}',1)" onchange="aqIdealCommit('${tank.id}','${p.id}')">
        </div>
      </div>`;
  }).join('');
  return `
    <div class="aq-hint" style="margin-top:0">Drag to set the healthy range for this tank. These drive the 💧 health drop, the test results, the chart and water change advice.</div>
    ${_aqSuggestHtml(tank)}
    ${rows}
    <button class="btn-primary" style="margin-top:14px" onclick="AQ_HOST.closeSheet()">Done</button>`;
}

let _aqIdealDragging = false;
function aqOpenIdealSheet() {
  _aqOpenSheet('aquarium-ideal', '🎯 Ideal ranges');
  aqRenderIdealSheet();
}
function aqRenderIdealSheet() {
  const el = document.getElementById('aq-ideal-sheet');
  const tank = aqTankById(_aqOpenTankId);
  if (!el || !tank || _aqIdealDragging) return;
  el.innerHTML = _aqIdealRowsHtml(tank);
}

/** Details tab: tank size + ideal ranges (equipment will live here too). */
/** "Suggested for your fish" — from the species guide (aquariumSpecies.js). */
function _aqSuggestHtml(tank) {
  if (!(tank.fish || []).length) return '';
  const s = aqSuggestRanges(tank);
  const fmt = (p, r) => `${p.label} ${aqParamVal(p, r[0])}–${aqParamVal(p, r[1])}${aqParamUnit(p) ? ' ' + aqParamUnit(p) : ''}`;
  const suggested = AQ_SUGGEST_PARAMS.filter(p => s.ranges[p.id]);
  const applied = suggested.length && suggested.every(p => {
    const cur = aqIdeal(tank, p.id), want = _aqClampToScale(p.id, s.ranges[p.id]); return cur && cur[0] === want[0] && cur[1] === want[1];
  });
  const who = s.matched.map(m => `${aqEsc(m.sp[0])}${Number(m.qty) > 1 ? ' ×' + aqEsc(m.qty) : ''}`).join(', ');
  return `
    <div class="aq-suggest">
      <div class="aq-suggest-title">💡 Suggested for your fish</div>
      ${s.matched.length ? `<div class="aq-suggest-who">${who}</div>` : ''}
      ${suggested.length ? `<div class="aq-suggest-vals">${suggested.map(p => fmt(p, s.ranges[p.id])).join(' · ')}</div>` : ''}
      ${s.conflicts.map(c => `<div class="aq-suggest-warn">⚠️ No shared ${c.param.label} range: ${aqEsc(c.low.sp[0])} (up to ${aqParamVal(c.param, c.low.sp[c.param.idx][1])}${aqParamUnit(c.param) ? ' ' + aqParamUnit(c.param) : ''}) vs ${aqEsc(c.high.sp[0])} (from ${aqParamVal(c.param, c.high.sp[c.param.idx][0])}${aqParamUnit(c.param) ? ' ' + aqParamUnit(c.param) : ''})</div>`).join('')}
      ${s.unknown.length ? `<div class="aq-suggest-unknown">Not in the guide: ${s.unknown.map(aqEsc).join(', ')}</div>` : ''}
      ${!s.matched.length ? '<div class="aq-suggest-unknown">None of these fish are in the guide yet — pick names from the suggestions when adding fish.</div>' : ''}
      ${suggested.length ? (applied
        ? '<div class="aq-suggest-done">✓ Applied</div>'
        : `<button class="aq-suggest-btn" onclick="aqApplySuggested('${tank.id}')">Apply</button>`) : ''}
      <div class="aq-suggest-note">A general guide — check your own fish's needs.</div>
    </div>`;
}

async function aqApplySuggested(tankId) {
  const tank = aqTankById(tankId); if (!tank) return;
  const s = aqSuggestRanges(tank);
  const prev = {}, upd = {};
  AQ_SUGGEST_PARAMS.filter(p => s.ranges[p.id]).forEach(p => {
    prev[`ideal.${p.id}`] = aqIdeal(tank, p.id) || AQ_HOST.deleteField();
    upd[`ideal.${p.id}`] = _aqClampToScale(p.id, s.ranges[p.id]);
  });
  if (!Object.keys(upd).length) return;
  await aqUpdateTank(tankId, upd);
  AQ_HOST.toast('🎯 Suggested ranges applied', { label: 'Undo', onClick: () => aqUpdateTank(tankId, prev) });
}

/** Live update while dragging (keeps min ≤ max, updates the label and track fill). */
function aqIdealInput(input, paramId, which) {
  _aqIdealDragging = true;
  const row = input.closest('.aq-ideal-row');
  const [a, b] = row.querySelectorAll('input[type=range]');
  let lo = Number(a.value), hi = Number(b.value);
  if (lo > hi) { if (which === 0) { lo = hi; a.value = lo; } else { hi = lo; b.value = hi; } }
  const p = AQ_PARAMS.find(x => x.id === paramId);
  const pct = v => ((v - p.scale[0]) / (p.scale[1] - p.scale[0]) * 100).toFixed(1) + '%';
  const dual = row.querySelector('.aq-dual');
  dual.style.setProperty('--lo', pct(lo)); dual.style.setProperty('--hi', pct(hi));
  // Keep the thumb you're dragging on top when they meet
  a.style.zIndex = which === 0 ? 3 : 2; b.style.zIndex = which === 1 ? 3 : 2;
  document.getElementById('aq-ideal-val-' + paramId).textContent = `${_aqFmtNum(aqParamVal(p, lo))} – ${_aqFmtNum(aqParamVal(p, hi))}`;
}

function aqIdealCommit(tankId, paramId) {
  _aqIdealDragging = false;
  const row = document.querySelector(`.aq-ideal-row[data-param="${paramId}"]`);
  if (!row) return;
  const [a, b] = row.querySelectorAll('input[type=range]');
  aqSetIdeal(tankId, paramId, [Number(a.value), Number(b.value)]);
}

function aqSetIdeal(tankId, paramId, range) {
  return aqUpdateTank(tankId, { [`ideal.${paramId}`]: range ? range : AQ_HOST.deleteField() });
}

// ── Bottom sheet forms ───────────────────────────────────────────
function _aqOpenSheet(section, title) {
  AQ_HOST.openSheet(section);
  const t = document.getElementById('bs-title');
  if (t && title) t.textContent = title;
}

const AQ_TANK_ICONS = ['🐠', '🐟', '🐡', '🦐', '🦞', '🐌', '🦀', '🐢', '🐸', '🌿', '🪸', '🫧', '💧', '🌊', '🪨', '✨'];
let _aqTankIcon = '🐠';
function aqPickTankIcon(icon) {
  _aqTankIcon = icon;
  document.querySelectorAll('#aq-f-icons button').forEach(b => b.classList.toggle('active', b.dataset.icon === icon));
}

function aqOpenTankSheet(editId) {
  if (!editId) { aqStartSetup(); return; }   // new tanks: the step-by-step setup (aquariumSetup.js)
  window._aqEditingTankSheet = true;
  _aqOpenSheet('aquarium', 'Edit Tank');
  window._aqEditingTankSheet = false;
  const tank = editId && aqTankById(editId);
  document.getElementById('aq-f-icons').innerHTML = AQ_TANK_ICONS.map(i =>
    `<button type="button" data-icon="${i}" onclick="aqPickTankIcon('${i}')" aria-label="Icon ${i}">${i}</button>`).join('');
  aqPickTankIcon(aqTankIcon(tank));
  if (tank) {
    document.getElementById('aq-f-name').value = tank.name || '';
    document.getElementById('aq-f-length').value = tank.lengthCm ? aqLenNum(tank.lengthCm) : '';
    document.getElementById('aq-f-width').value = tank.widthCm ? aqLenNum(tank.widthCm) : '';
    document.getElementById('aq-f-height').value = tank.heightCm ? aqLenNum(tank.heightCm) : '';
    const save = document.getElementById('aq-f-save');
    save.textContent = 'Save Changes';
    save.dataset.editId = editId; // a fresh sheet (e.g. from the FAB) never has this
    document.getElementById('aq-f-cycle-row').style.display = 'none';
  }
  document.getElementById('aq-f-dims-label').textContent = `Measurements (${aqLenUnit()})`;
  aqPreviewVolume();
}

function aqPreviewVolume() {
  const v = aqVolumeLitres({
    lengthCm: aqLenToCm(document.getElementById('aq-f-length').value),
    widthCm: aqLenToCm(document.getElementById('aq-f-width').value),
    heightCm: aqLenToCm(document.getElementById('aq-f-height').value),
  });
  document.getElementById('aq-f-volume').textContent = v ? `≈ ${aqVolNum(v)} ${aqVolWord()}` : 'Enter measurements to calculate volume';
}

function aqSubmitTankForm() {
  const name = document.getElementById('aq-f-name').value.trim();
  const data = {
    name,
    lengthCm: aqLenToCm(document.getElementById('aq-f-length').value) || 0,
    widthCm: aqLenToCm(document.getElementById('aq-f-width').value) || 0,
    heightCm: aqLenToCm(document.getElementById('aq-f-height').value) || 0,
    icon: _aqTankIcon,
  };
  if (!name) { AQ_HOST.toast('Give your tank a name'); return; }
  if (!aqVolumeLitres(data)) { AQ_HOST.toast('Add all three measurements'); return; }
  const editId = document.getElementById('aq-f-save').dataset.editId;
  AQ_HOST.closeSheet();
  if (editId) {
    aqUpdateTank(editId, data).then(() => AQ_HOST.toast('Tank updated'));
  } else {
    const cycle = document.getElementById('aq-f-cycle').checked;
    aqCreateTank(data).then(async ref => {
      if (cycle) await aqCycleStart(ref.id, 'fishless');
      AQ_HOST.toast(cycle ? 'Tank added 🐠 — cycle tracker on' : 'Tank added 🐠');
      aqOpenTank(ref.id);
    })
      .catch(() => AQ_HOST.toast('⚠️ Could not add tank'));
  }
}

function aqStockQty(kind, idx, delta) {
  const tank = aqTankById(_aqOpenTankId);
  const list = [...(tank[kind] || [])];
  if (!list[idx]) return;
  const qty = (Number(list[idx].qty) || 1) + delta;
  if (qty < 1) {
    // Down past 1 removes it — kept in the card with Undo until Done
    _aqStockRemoved[kind].push({ item: { ...list[idx], qty: 1 }, index: idx });
    list.splice(idx, 1);
  } else {
    list[idx] = { ...list[idx], qty };
  }
  aqSetLivestock(tank.id, kind, list);
}

function aqStockUndoRemove(kind, n) {
  const tank = aqTankById(_aqOpenTankId);
  const r = _aqStockRemoved[kind][n];
  if (!tank || !r) return;
  _aqStockRemoved[kind].splice(n, 1);
  const list = [...(tank[kind] || [])];
  const same = list.findIndex(s => String(s.name).trim().toLowerCase() === String(r.item.name).trim().toLowerCase());
  if (same >= 0) list[same] = { ...list[same], qty: (Number(list[same].qty) || 1) + r.item.qty };
  else list.splice(Math.min(r.index, list.length), 0, r.item);
  aqSetLivestock(tank.id, kind, list);
}

// ── Fish guide (browse the species guide, tap to add) ────────────

/** Does a species' preferred water overlap the tank's ideal ranges (where set)? */
function _aqSpeciesFits(tank, sp) {
  return AQ_SUGGEST_PARAMS.every(p => {
    const r = aqIdeal(tank, p.id);
    return !r || (sp[p.idx][0] <= r[1] && sp[p.idx][1] >= r[0]);
  });
}

// Temperature pill colour: coolest ranges green → warmest red, from the range's midpoint
const _AQ_MID_TEMPS = AQ_SPECIES.map(sp => (sp[5][0] + sp[5][1]) / 2);
const _AQ_MID_MIN = Math.min(..._AQ_MID_TEMPS), _AQ_MID_MAX = Math.max(..._AQ_MID_TEMPS);
function _aqTempColour(t) {
  const f = Math.max(0, Math.min(1, (t - _AQ_MID_MIN) / (_AQ_MID_MAX - _AQ_MID_MIN)));
  return `hsl(${Math.round(140 - 140 * f)}, 62%, 42%)`;
}
function _aqTempPill(r) {
  // One solid colour per fish, from the middle of its range
  return `<span class="aq-temp-pill" style="background:${_aqTempColour((r[0] + r[1]) / 2)}">${aqTempRangeTxt(r)}</span>`;
}

function _aqInTankCounts(tank) {
  const inTank = {};
  ((tank && tank.fish) || []).forEach(f => { const sp = aqMatchSpecies(f.name); if (sp) inTank[sp[0]] = (inTank[sp[0]] || 0) + (Number(f.qty) || 0); });
  return inTank;
}

/** Popup with a species' pH / GH / KH (and temp), whether it fits, and Add to tank. */
function aqShowSpecies(i, opts) {
  const fromTank = !!(opts && opts.fromTank);   // opened from a fish already in the tank: no "Add to tank"
  const sp = AQ_SPECIES[i];
  if (!sp) return;
  const tank = _aqCtxTank();
  const have = _aqInTankCounts(tank)[sp[0]] || 0;
  const rows = [
    ['pH', sp[2], ''], ['GH', sp[3], ' °dH'], ['KH', sp[4], ' °dH'],
  ].map(([label, r, unit]) => {
    const ideal = tank && aqIdeal(tank, label.toLowerCase());
    const mark = ideal ? (r[0] <= ideal[1] && r[1] >= ideal[0] ? '<span class="aq-sp-ok">✓</span>' : '<span class="aq-sp-no" title="Outside this tank\'s range">✕</span>') : '';
    return `<div class="aq-sp-row"><span class="aq-sp-lbl">${label}</span><b>${r[0]}–${r[1]}${unit}</b>${mark}</div>`;
  }).join('');
  const hasRanges = tank && AQ_SUGGEST_PARAMS.some(p => aqIdeal(tank, p.id));
  const fits = hasRanges ? (_aqSpeciesFits(tank, sp)
    ? '<div class="aq-sp-fit ok">✓ Suits this tank\'s ideal ranges</div>'
    : '<div class="aq-sp-fit no">✕ Outside this tank\'s ideal ranges</div>') : '';
  // Size, group, tank, temperament — and how it would get on with this tank's fish
  const info = aqFishInfo(sp);
  const facts = info ? `
      <div class="aq-sp-facts">
        <div><b>${aqSizeTxt(info.size)}</b><span>adult size</span></div>
        <div><b>${info.group > 1 ? info.group + '+' : '1+'}</b><span>${info.group > 1 ? 'in a group' : 'alone or pairs'}</span></div>
        <div><b>${aqMinTankTxt(info.tank)}</b><span>min. tank</span></div>
        <div><b class="aq-temper-${info.temper}">${AQ_TEMPER[info.temper]}</b><span>temperament</span></div>
        <div><b>${AQ_SWIMS[info.swims]}</b><span>swims</span></div>
      </div>
      ${info.note ? `<div class="aq-sp-tip">💡 ${aqEsc(info.note)}</div>` : ''}` : '';
  const clash = tank && !fromTank ? aqIssuesIfAdded(tank, sp) : tank ? aqIssuesIfAdded({ ...tank, fish: (tank.fish || []).filter(f => aqMatchSpecies(f.name) !== sp) }, sp) : [];
  const clashHtml = clash.length ? `<div class="aq-sp-clash"><div class="aq-sp-clash-t">With your fish in ${aqEsc(tank.name)}</div>${clash.map(t => `<div>⚠️ ${aqEsc(t)}</div>`).join('')}</div>` : '';

  let pop = document.getElementById('aq-species-pop');
  if (!pop) {
    pop = document.createElement('div');
    pop.id = 'aq-species-pop';
    pop.onclick = e => { if (e.target === pop) aqCloseSpecies(); };
    document.body.appendChild(pop);
  }
  pop.innerHTML = `
    <div class="aq-sp-card" role="dialog" aria-modal="true" aria-label="${aqEsc(sp[0])}">
      ${aqSpeciesArt(sp) ? `<img class="aq-sp-art" id="aq-sp-art" src="${aqSpeciesArt(sp)}" alt="${aqEsc(sp[0])} illustration">` : ''}
      ${aqSpeciesVariants(sp).length ? `<div class="aq-sp-variants">${aqSpeciesVariants(sp).map(([id, label]) => `
        <button onclick="document.getElementById('aq-sp-art').src='${aqSpeciesArt(sp, id)}'; this.parentNode.querySelectorAll('button').forEach(b => b.classList.remove('active')); this.classList.add('active')" class="${id === aqSpeciesVariants(sp)[0][0] ? 'active' : ''}">
          <img src="${aqSpeciesArt(sp, id)}" alt="" loading="lazy"><span>${aqEsc(label)}</span></button>`).join('')}</div>` : ''}
      <div class="aq-sp-head">
        <div class="aq-sp-name">${aqEsc(sp[0])}</div>
        ${_aqTempPill(sp[5])}
      </div>
      ${sp[1].length ? `<div class="aq-sp-aka">Also called: ${sp[1].slice(0, 4).map(aqEsc).join(', ')}</div>` : ''}
      ${facts}
      <div class="aq-sp-rows">${rows}</div>
      ${fits}
      ${clashHtml}
      ${have ? `<div class="aq-sp-have">🐟 ${have} in ${aqEsc(tank.name)}</div>` : ''}
      <div class="aq-sp-note">A general guide — check your own fish's needs with your fish shop.</div>
      <div class="aq-sp-actions">
        <button class="aq-btn-ghost" onclick="aqCloseSpecies()">Close</button>
        ${fromTank || !tank ? '' : `<button class="btn-primary" onclick="aqCloseSpecies(); aqGuideAdd(${i})">Add to ${aqEsc(tank.name)}</button>`}
      </div>
    </div>`;
  pop.classList.add('open');
}

function aqCloseSpecies() {
  const pop = document.getElementById('aq-species-pop');
  if (pop) pop.classList.remove('open');
}

async function aqGuideAdd(i) {
  const sp = AQ_SPECIES[i];
  const tank = _aqCtxTank();
  if (!sp || !tank) return;
  const input = document.getElementById('app-dialog-input');
  if (input) input.inputMode = 'numeric';
  const val = await AQ_HOST.prompt(`How many ${sp[0]}?`, { title: `Add ${sp[0]}`, defaultValue: '1', confirmLabel: 'Add' });
  if (input) input.inputMode = '';
  if (val === null) return;
  const qty = Math.max(1, parseInt(val, 10) || 1);
  const list = [...(tank.fish || [])];
  const j = list.findIndex(f => !f.variant && (aqMatchSpecies(f.name) === sp || String(f.name).trim().toLowerCase() === sp[0].toLowerCase()));
  if (j >= 0) list[j] = { ...list[j], qty: (Number(list[j].qty) || 1) + qty };
  else list.push({ name: sp[0], qty, since: AQ_HOST.now() });
  await aqSetLivestock(tank.id, 'fish', list);
  const clash = aqIssuesIfAdded({ ...tank, fish: (tank.fish || []).filter(f => aqMatchSpecies(f.name) !== sp) }, sp);
  AQ_HOST.toast(clash.length ? `🐟 ${qty} ${sp[0]} added — ⚠️ ${clash[0]}` : `🐟 ${qty} ${sp[0]} added to ${tank.name}`);
  aqRenderGuide();
}

// ── Editing log entries (✎ on each row) ─────────────────────────
let _aqEdit = null;   // { kind: 'waterChanges'|'params'|'doses'|'tap', id, entry } while a form is editing

/** Local YYYY-MM-DD for a Timestamp. */
function _aqDateKey(ts) {
  const d = ts && ts.toDate ? ts.toDate() : new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** When editing, keep the original time if the date wasn't changed. */
function _aqEntryTs(val) {
  if (_aqEdit && _aqEdit.entry.at && _aqDateKey(_aqEdit.entry.at) === val) return _aqEdit.entry.at;
  return aqTimestampFromInput(val);
}
/** Switch a form between "log new" and "edit" (title, save label, delete button). */
function _aqFormMode(prefix, title, saveLabel) {
  const t = document.getElementById('bs-title'); if (t) t.textContent = title;
  const save = document.getElementById(`${prefix}-save`); if (save) save.textContent = saveLabel;
  const del = document.getElementById(`${prefix}-delete`); if (del) del.style.display = _aqEdit ? '' : 'none';
}

function aqEditLog(kind, id) {
  const list = kind === 'tap' ? AQ_STATE.tapTests : _aqLogs[kind];
  const entry = (list || []).find(e => e.id === id);
  if (!entry) return;
  _aqEdit = { kind, id, entry };
  if (kind === 'waterChanges') aqOpenWaterChangeSheet(null, true);
  else if (kind === 'doses') aqOpenDoseEditSheet();
  else aqOpenParamsSheet({ tap: kind === 'tap', edit: true });
}

function aqDeleteEditing() {
  const e = _aqEdit; if (!e) return;
  _aqEdit = null;
  AQ_HOST.closeSheet();
  if (e.kind === 'tap') aqTapDelete(e.id); else aqDeleteLog(e.kind, e.id);
}

function aqOpenDoseEditSheet() {
  const e = _aqEdit.entry;
  _aqOpenSheet('aquarium-dose-edit', `Edit dose · ${e.name || ''}`);
  document.getElementById('aq-de-date').value = _aqDateKey(e.at);
  document.getElementById('aq-de-amount').value = e.amount != null ? e.amount : '';
  document.getElementById('aq-de-unit').textContent = (AQ_DOSE_UNITS.find(u => u.id === e.unit) || {}).many || e.unit || '';
  document.getElementById('aq-de-litres').value = e.litres != null ? aqVolNum(e.litres) : '';
  document.getElementById('aq-de-litres-label').textContent = `For how many ${aqVolWord()}`;
}

function aqSubmitDoseEdit() {
  const e = _aqEdit; if (!e) return;
  const amount = Number(document.getElementById('aq-de-amount').value);
  const litres = aqVolToL(document.getElementById('aq-de-litres').value);
  if (!(amount > 0)) { AQ_HOST.toast('Enter how much you added'); return; }
  const data = { at: _aqEntryTs(document.getElementById('aq-de-date').value), amount, litres: litres > 0 ? litres : e.entry.litres || 0 };
  _aqEdit = null;
  AQ_HOST.closeSheet();
  aqUpdateLogEntry(_aqOpenTankId, 'doses', e.id, data).then(() => AQ_HOST.toast('Dose updated')).catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

// Water change form: log it as a % of the tank or as an amount of water, from a few common
// options or "Other". Remembers which way you logged last time (this device).
const _aqWc = { mode: 'pct', value: AQ_DEFAULT_WC_PERCENT, other: false };
const AQ_WC_PCTS = [10, 20, 25, 30, 50];
const _aqWcVols = () => aqUS() ? [1, 2, 3, 5, 10] : [5, 10, 15, 20, 30];   // in the user's unit

function aqOpenWaterChangeSheet(percent, editing) {
  if (!editing) _aqEdit = null;
  _aqOpenSheet('aquarium-wc', 'Log Water Change');
  const e = _aqEdit && _aqEdit.entry;
  document.getElementById('aq-wc-date').value = e ? _aqDateKey(e.at) : AQ_HOST.todayKey();
  document.getElementById('aq-wc-notes').value = e ? (e.notes || '') : '';
  if (e) Object.assign(_aqWc, { mode: 'pct', value: Number(e.percent) || AQ_DEFAULT_WC_PERCENT });
  else if (percent) Object.assign(_aqWc, { mode: 'pct', value: percent });
  else {
    const mode = AQ_HOST.local.get('wcMode') === 'vol' ? 'vol' : 'pct';
    const last = Number(AQ_HOST.local.get('wcValue'));
    Object.assign(_aqWc, { mode, value: last > 0 ? last : (mode === 'pct' ? AQ_DEFAULT_WC_PERCENT : _aqWcVols()[1]) });
  }
  const presets = _aqWc.mode === 'pct' ? AQ_WC_PCTS : _aqWcVols();
  _aqWc.other = !presets.includes(_aqWc.value);
  _aqFormMode('aq-wc', e ? 'Edit Water Change' : 'Log Water Change', e ? 'Save Changes' : 'Save Water Change');
  aqRenderWcAmount();
}

function aqWcMode(mode) {
  if (_aqWc.mode === mode) return;
  const vol = aqVolumeLitres(aqTankById(_aqOpenTankId));
  const { litres } = _aqWcAmount();
  _aqWc.mode = mode;
  // Carry the amount across, then snap to the nearest option
  const v = mode === 'pct' ? (vol ? litres / vol * 100 : AQ_DEFAULT_WC_PERCENT) : aqVolNum(litres);
  const presets = mode === 'pct' ? AQ_WC_PCTS : _aqWcVols();
  _aqWc.value = presets.reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a);
  _aqWc.other = false;
  aqRenderWcAmount();
}

function aqWcPick(v) {
  if (v === 'other') { _aqWc.other = true; aqRenderWcAmount(); setTimeout(() => { const i = document.getElementById('aq-wc-other'); if (i) i.focus(); }, 50); return; }
  _aqWc.other = false; _aqWc.value = v; aqRenderWcAmount();
}

/** { percent, litres } from the form. */
function _aqWcAmount() {
  const vol = aqVolumeLitres(aqTankById(_aqOpenTankId));
  if (_aqWc.mode === 'pct') {
    const percent = _aqWc.value;
    return { percent, litres: Math.round(vol * percent / 10) / 10 };
  }
  const litres = Math.round(aqVolToL(_aqWc.value) * 10) / 10;
  return { percent: vol ? Math.round(litres / vol * 1000) / 10 : 0, litres };
}

function aqRenderWcAmount() {
  const el = document.getElementById('aq-wc-amount'); if (!el) return;
  const vol = aqVolumeLitres(aqTankById(_aqOpenTankId));
  const pct = _aqWc.mode === 'pct';
  const presets = pct ? AQ_WC_PCTS : _aqWcVols().filter(v => !vol || aqVolToL(v) <= vol);
  const chip = v => {
    const other = pct ? `${aqVolTxt(vol * v / 100)}` : vol ? `${Math.round(aqVolToL(v) / vol * 100)}%` : '';
    return `<button class="aq-dose-choice${!_aqWc.other && _aqWc.value === v ? ' active' : ''}" onclick="aqWcPick(${v})"><b>${pct ? v + '%' : v + ' ' + aqVolUnit()}</b>${other ? `<span>${other}</span>` : ''}</button>`;
  };
  el.innerHTML = `
    <div class="aq-form-label">How much did you change?</div>
    <div class="aq-feed-sched aq-wc-mode" role="radiogroup">
      <button role="radio" aria-checked="${pct}" class="${pct ? 'active' : ''}" onclick="aqWcMode('pct')">Percentage</button>
      <button role="radio" aria-checked="${!pct}" class="${!pct ? 'active' : ''}" onclick="aqWcMode('vol')">${aqUS() ? 'Gallons' : 'Litres'}</button>
    </div>
    <div class="aq-dose-choices">${presets.map(chip).join('')}
      <button class="aq-dose-choice${_aqWc.other ? ' active' : ''}" onclick="aqWcPick('other')"><b>Other</b><span>${pct ? '%' : aqVolWord()}</span></button>
    </div>
    ${_aqWc.other ? `<input type="number" inputmode="decimal" min="0" step="any" id="aq-wc-other" value="${_aqWc.value || ''}"
        placeholder="${pct ? '% of the tank' : aqUS() ? 'Gallons' : 'Litres'}" oninput="_aqWc.value = Number(this.value) || 0; aqPreviewWaterChange()">` : ''}`;
  aqPreviewWaterChange();
}

function aqPreviewWaterChange() {
  const { percent, litres } = _aqWcAmount();
  document.getElementById('aq-wc-litres').textContent = percent > 0
    ? (_aqWc.mode === 'pct' ? `≈ ${aqVolNum(litres)} ${aqVolWord()}` : `≈ ${Math.round(percent)}% of the tank`) : '';
  return litres;
}

function aqSubmitWaterChange() {
  const { percent, litres } = _aqWcAmount();
  if (!percent || percent <= 0 || percent > 100) { AQ_HOST.toast(_aqWc.mode === 'pct' ? 'Enter a % between 1 and 100' : 'That\'s more water than the tank holds'); return; }
  if (!_aqEdit) { AQ_HOST.local.set('wcMode', _aqWc.mode); AQ_HOST.local.set('wcValue', String(_aqWc.value)); }
  const at = _aqEntryTs(document.getElementById('aq-wc-date').value);
  const notes = document.getElementById('aq-wc-notes').value.trim();
  AQ_HOST.closeSheet();
  if (_aqEdit) {
    const id = _aqEdit.id; _aqEdit = null;
    aqUpdateLogEntry(_aqOpenTankId, 'waterChanges', id, { at, percent, litres, notes })
      .then(() => AQ_HOST.toast('Water change updated 💧')).catch(() => AQ_HOST.toast('⚠️ Could not save'));
    return;
  }
  aqAddWaterChange(_aqOpenTankId, { at, percent, litres, notes })
    .then(() => {
      AQ_HOST.toast('Water change logged 💧');
      aqPlayAnim('waterChange', _aqOpenTankId);
      const cond = aqConditioner(aqTankById(_aqOpenTankId));
      if (cond && litres > 0) setTimeout(() => aqOpenDoseSheet(cond.id, litres), 350);
    })
    .catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

let _aqParamsForTap = false;
/** Test results form; { tap: true } logs a tap water test instead of a tank test. */
function aqOpenParamsSheet(opts) {
  if (!(opts && opts.edit)) _aqEdit = null;
  _aqParamsForTap = !!(opts && opts.tap);
  _aqOpenSheet('aquarium-params', _aqParamsForTap ? '🚰 Log Tap Water Test' : 'Log Test Results');
  const e = _aqEdit && _aqEdit.entry;
  document.getElementById('aq-p-date').value = e ? _aqDateKey(e.at) : AQ_HOST.todayKey();
  document.getElementById('aq-p-fields').innerHTML = (_aqParamsForTap ? AQ_TAP_PARAMS : AQ_PARAMS).map(p => `
    <label class="aq-p-field">
      <span>${p.label}${aqParamUnit(p) ? ' <em>' + aqParamUnit(p) + '</em>' : ''}</span>
      <input type="number" inputmode="decimal" step="${p.step}" min="0" id="aq-p-${p.id}" value="${e && e[p.id] != null && e[p.id] !== '' ? aqEsc(aqParamVal(p, e[p.id])) : ''}">
    </label>`).join('');
  document.getElementById('aq-p-notes').value = e ? (e.notes || '') : '';
  _aqFormMode('aq-p', e ? (_aqParamsForTap ? '🚰 Edit Tap Water Test' : 'Edit Test Results') : (_aqParamsForTap ? '🚰 Log Tap Water Test' : 'Log Test Results'),
    e ? 'Save Changes' : 'Save Results');
}

function aqSubmitParams() {
  const reading = { at: _aqEntryTs(document.getElementById('aq-p-date').value),
                    notes: document.getElementById('aq-p-notes').value.trim() };
  let any = false;
  (_aqParamsForTap ? AQ_TAP_PARAMS : AQ_PARAMS).forEach(p => {
    const v = document.getElementById('aq-p-' + p.id).value;
    reading[p.id] = v === '' ? null : aqParamFromInput(p, v);
    if (v !== '') any = true;
  });
  if (!any) { AQ_HOST.toast('Enter at least one result'); return; }
  AQ_HOST.closeSheet();
  if (_aqEdit) {
    const { kind, id } = _aqEdit; _aqEdit = null;
    const save = kind === 'tap' ? AQ_HOST.db().collection('aquariumTapWater').doc(id).update(reading)
                                : aqUpdateLogEntry(_aqOpenTankId, 'params', id, reading);
    save.then(() => AQ_HOST.toast(kind === 'tap' ? '🚰 Tap test updated' : 'Test results updated 🧪')).catch(() => AQ_HOST.toast('⚠️ Could not save'));
    return;
  }
  if (_aqParamsForTap) {
    aqAddTapTest(reading).then(() => AQ_HOST.toast('🚰 Tap water test logged')).catch(() => AQ_HOST.toast('⚠️ Could not save'));
    return;
  }
  const tankId = _aqOpenTankId;
  aqAddParams(tankId, reading)
    .then(() => {
      aqPlayAnim('test', tankId);
      const t = aqTankById(tankId);
      const a = t && aqWaterChangeAdvice({ ...t, lastParams: reading, lastWaterChange: null });
      if (a && a.percent) AQ_HOST.toast(`💧 ${a.reasons.map(r => r.param.label).join(' & ')} high — ${a.percent}% water change recommended`,
        { label: 'Log it', onClick: () => aqOpenWaterChangeSheet(a.percent) });
      else if (a) AQ_HOST.toast(`💧 ${a.reasons.map(r => r.param.label).join(' & ')} above range — see the tank's Water tab`);
      else AQ_HOST.toast('Test results logged 🧪');
    })
    .catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

function aqDeleteLog(kind, entryId) {
  const tankId = _aqOpenTankId;
  aqDeleteLogEntry(tankId, kind, entryId)
    .then(restore => AQ_HOST.toast('Entry deleted', { label: 'Undo', onClick: () => restore().then(() => AQ_HOST.toast('Entry restored')) }))
    .catch(() => AQ_HOST.toast('⚠️ Delete failed'));
}

// ── Maintenance tasks ────────────────────────────────────────────
function aqTickTask(taskId) {
  const tank = aqTankById(_aqOpenTankId);
  const task = tank && tank.tasks && tank.tasks[taskId];
  if (!task) return;
  aqCompleteTask(tank.id, taskId)
    .then(() => aqLogActivity(tank.id, { kind: 'task', taskId, label: task.label, icon: task.icon || '✅' }).catch(() => {}))
    .then(() => aqPlayAnim(AQ_ACTION_ANIM[taskId] || 'sparkle', tank.id))
    .catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

function aqOpenTaskMenu(taskId) {
  _aqMenuTaskId = taskId;
  document.getElementById('aq-task-menu-overlay').classList.add('open');
  document.getElementById('aq-task-menu').classList.add('open');
}

function aqCloseTaskMenu() {
  document.getElementById('aq-task-menu-overlay').classList.remove('open');
  document.getElementById('aq-task-menu').classList.remove('open');
}

async function aqTaskMenuFrequency() {
  aqCloseTaskMenu();
  const tank = aqTankById(_aqOpenTankId);
  const task = tank && tank.tasks[_aqMenuTaskId];
  if (!task) return;
  const val = await AQ_HOST.prompt('Every how many days? Enter 0 to turn off the schedule.', {
    title: `${task.label} frequency`, defaultValue: task.freqDays ? String(task.freqDays) : '', placeholder: 'e.g. 7',
  });
  if (val === null) return; // cancelled
  const days = parseInt(val, 10);
  aqSetTaskField(tank.id, _aqMenuTaskId, { freqDays: days > 0 ? days : null });
}

async function aqTaskMenuRename() {
  aqCloseTaskMenu();
  const tank = aqTankById(_aqOpenTankId);
  const task = tank && tank.tasks[_aqMenuTaskId];
  if (!task) return;
  const label = await AQ_HOST.prompt('Task name', { title: 'Rename task', defaultValue: task.label });
  if (label) aqSetTaskField(tank.id, _aqMenuTaskId, { label });
}

async function aqTaskMenuDelete() {
  aqCloseTaskMenu();
  const tank = aqTankById(_aqOpenTankId);
  const task = tank && tank.tasks[_aqMenuTaskId];
  if (!task) return;
  const id = _aqMenuTaskId;
  aqDeleteTask(tank.id, id).then(() => AQ_HOST.toast('Task deleted', {
    label: 'Undo', onClick: () => aqUpdateTank(tank.id, { [`tasks.${id}`]: task }),
  }));
}

async function aqAddTaskPrompt() {
  const label = await AQ_HOST.prompt('What needs doing?', { title: 'New maintenance task', placeholder: 'e.g. Clean heater' });
  if (label && _aqOpenTankId) aqAddTask(_aqOpenTankId, label);
}

// ── Tank options menu ────────────────────────────────────────────
function aqOpenTankMenu() {
  const btn = document.getElementById('aq-tank-menu-cycle');
  if (btn) btn.textContent = aqIsCycling(aqTankById(_aqOpenTankId)) ? '🔄 Stop Cycle Tracker' : '🔄 Track Tank Cycle';
  document.getElementById('aq-tank-menu-overlay').classList.add('open');
  document.getElementById('aq-tank-menu').classList.add('open');
}

function aqCloseTankMenu() {
  document.getElementById('aq-tank-menu-overlay').classList.remove('open');
  document.getElementById('aq-tank-menu').classList.remove('open');
}

function aqTankMenuCycle() {
  aqCloseTankMenu();
  const tank = aqTankById(_aqOpenTankId);
  if (!tank) return;
  if (aqIsCycling(tank)) aqCycleStop(tank.id);
  else aqCycleStart(tank.id).then(() => aqSetTab('water'));
}

function aqTankMenuEdit() {
  aqCloseTankMenu();
  aqOpenTankSheet(_aqOpenTankId);
}

async function aqTankMenuDelete() {
  aqCloseTankMenu();
  const tank = aqTankById(_aqOpenTankId);
  if (!tank) return;
  const ok = await AQ_HOST.confirm(`Delete ${tank.name} and all of its logs?`, { title: 'Delete Tank', confirmLabel: 'Delete', danger: true });
  if (!ok) return;
  aqCloseTank();
  aqDeleteTank(tank.id)
    .then(restore => AQ_HOST.toast('Tank deleted', { label: 'Undo', onClick: () => restore().then(() => AQ_HOST.toast('Tank restored')) }))
    .catch(() => AQ_HOST.toast('⚠️ Delete failed'));
}

aqOnUpdate(() => {
  aqRenderIdealSheet();
  const sec = document.getElementById('aquarium-section');
  if (!sec || !sec.classList.contains('active')) return;
  if (_aqPendingOpenId && aqTankById(_aqPendingOpenId)) aqOpenTank(_aqPendingOpenId);
  else aqRefresh();
});

// Globals for inline onclick handlers (see index.html).
Object.assign(window, {
  aqInit, aqOpenTank, aqCloseTank, aqSetTab,
  aqOpenTankSheet, aqPreviewVolume, aqSubmitTankForm, aqSetChartParam, aqIdealInput, aqIdealCommit, aqSetIdeal,
  aqToggleStockEdit, aqApplySuggested, aqStockUndoRemove,
  aqGuideAdd, aqShowSpecies, aqCloseSpecies,
  aqStockQty,
  aqOpenWaterChangeSheet, aqPreviewWaterChange, aqWcMode, aqWcPick, aqRenderWcAmount, aqSubmitWaterChange,
  aqOpenParamsSheet, aqSubmitParams, aqDeleteLog,
  aqTickTask, aqOpenTaskMenu, aqCloseTaskMenu, aqTaskMenuFrequency, aqTaskMenuRename, aqTaskMenuDelete, aqAddTaskPrompt,
  aqOpenTankMenu, aqCloseTankMenu, aqTankMenuEdit, aqTankMenuDelete, aqTankMenuCycle, aqToggleOnDashboard, aqPickTankIcon,
  aqSetChartPeriod, aqToggleLogAll, aqLineChart, aqEditLog, aqDeleteEditing, aqSubmitDoseEdit, aqOpenIdealSheet, aqRenderIdealSheet, aqIdealSource,
  aqDaysAgo, aqDueCount,
});
