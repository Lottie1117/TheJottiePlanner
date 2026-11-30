/**
 * Aquarium — Page
 * ────────────────
 * Renders the Aquarium section: the tank list and a tank's detail view
 * (Overview · Maintenance · Water tabs). All writes go through
 * aquariumState.js. Forms open in the shared bottom sheet using the
 * `bs-tpl-aquarium*` templates in index.html.
 *
 * Entry point: aqInit(), called by navTo('aquarium') in index.js.
 */

let _aqOpenTankId = null;
let _aqTab = 'overview';
let _aqStockKind = null;       // 'fish' | 'plants' while the stock sheet is open
let _aqMenuTaskId = null;
let _aqPendingOpenId = null;   // tank to open once it lands in AQ_STATE (e.g. just created)
let _aqLogUnsubs = [];
const _aqLogs = { waterChanges: [], params: [] };

// ── Formatting helpers ───────────────────────────────────────────
function aqEsc(v) { return esc(v == null ? '' : String(v)); }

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
  const todayStr = lunaDateKey();
  if (!val || val === todayStr) return firebase.firestore.Timestamp.now();
  return firebase.firestore.Timestamp.fromDate(new Date(val + 'T12:00:00'));
}

// ── Entry / view switching ───────────────────────────────────────
function aqInit() {
  aqCloseTank();
}

function aqRefresh() {
  if (_aqOpenTankId) aqRenderTank(); else aqRenderList();
}

function aqOpenTank(id) {
  if (!aqTankById(id)) { _aqPendingOpenId = id; return; }
  _aqPendingOpenId = null;
  _aqOpenTankId = id;
  _aqTab = 'overview';
  _aqStockEdit.fish = false; _aqStockEdit.plants = false;
  _aqStockRemoved.fish = []; _aqStockRemoved.plants = [];
  document.getElementById('aq-list-view').style.display = 'none';
  document.getElementById('aq-tank-view').style.display = '';
  if (typeof updateFabForSection === 'function') updateFabForSection('aquarium-detail');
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
  if (list) list.style.display = '';
  if (tank) tank.style.display = 'none';
  if (typeof updateFabForSection === 'function') updateFabForSection('aquarium');
  aqRenderList();
}

function _aqListenLogs(id) {
  _aqLogUnsubs.forEach(u => u());
  _aqLogs.waterChanges = []; _aqLogs.params = [];
  _aqLogUnsubs = ['waterChanges', 'params'].map(kind =>
    aqListenLog(id, kind, rows => { _aqLogs[kind] = rows; if (_aqTab === 'water') aqRenderTank(); }));
}

function aqSetTab(tab) {
  _aqTab = tab;
  aqRenderTank();
}

// ── Tank list ────────────────────────────────────────────────────
function aqRenderList() {
  const el = document.getElementById('aq-list-view');
  if (!el) return;
  if (!AQ_STATE.loaded) { el.innerHTML = '<div class="loading">Loading…</div>'; return; }
  if (!AQ_STATE.tanks.length) {
    el.innerHTML = `
      <div class="empty"><div class="emo">🐠</div><p>No tanks yet — add your first one!</p></div>
      <button class="btn-primary" onclick="aqOpenTankSheet()">+ Add a tank</button>`;
    return;
  }
  el.innerHTML = AQ_STATE.tanks.map(t => {
    const fishCount = (t.fish || []).reduce((n, f) => n + (Number(f.qty) || 0), 0);
    const plantCount = (t.plants || []).length;
    const due = aqDueCount(t);
    const wc = t.lastWaterChange && t.lastWaterChange.at;
    return `
      <div class="aq-tank-card" onclick="aqOpenTank('${t.id}')">
        <div class="aq-tank-card-icon">🐠</div>
        <div class="aq-tank-card-body">
          <div class="aq-tank-card-name">${aqEsc(t.name)}</div>
          <div class="aq-tank-card-meta">${aqVolumeLitres(t)} L · 🐟 ${fishCount} · 🌿 ${plantCount}</div>
          <div class="aq-chip-row">
            <span class="dash-chip chip-far">💧 ${wc ? aqDaysAgo(wc) : 'No water change yet'}</span>
            ${due ? `<span class="dash-chip aq-chip-due">${due} due</span>` : ''}
          </div>
        </div>
        <div class="aq-chevron">›</div>
      </div>`;
  }).join('');
}

// ── Tank detail ──────────────────────────────────────────────────
function aqRenderTank() {
  const tank = aqTankById(_aqOpenTankId);
  if (!tank) { aqCloseTank(); return; } // deleted elsewhere
  document.getElementById('aq-tank-title').textContent = tank.name || 'Tank';
  const vol = aqVolumeLitres(tank);
  document.getElementById('aq-tank-volume').textContent = vol ? `${vol} L` : '';
  document.querySelectorAll('.aq-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === _aqTab));

  const body = document.getElementById('aq-tank-body');
  // Preserve anything being typed (e.g. notes) across live re-renders.
  const focusedId = document.activeElement && body.contains(document.activeElement) ? document.activeElement.id : null;
  const kept = {};
  body.querySelectorAll('textarea[id], input[id]').forEach(i => { kept[i.id] = i.value; });

  body.innerHTML = _aqTab === 'care' ? _aqCareHtml(tank)
                 : _aqTab === 'water' ? _aqWaterHtml(tank)
                 : _aqOverviewHtml(tank);

  Object.keys(kept).forEach(id => { const i = document.getElementById(id); if (i && id === focusedId) i.value = kept[id]; });
  if (focusedId) { const f = document.getElementById(focusedId); if (f) f.focus(); }
}

function _aqOverviewHtml(tank) {
  const feeds = aqFeedsToday(tank);
  const target = aqFeedTarget(tank);
  const fedLine = feeds.count
    ? `Fed ${feeds.count}/${target} today · last ${aqFmtTime(feeds.lastAt)}${feeds.lastBy ? ' by ' + aqEsc(feeds.lastBy) : ''}`
    : `Not fed yet today (0/${target})`;
  return `
    <div class="add-card">
      <div class="aq-card-hdr">
        <div class="add-card-title">🍤 Feeding</div>
        <div class="aq-feed-sched" role="radiogroup" aria-label="Feeding schedule">
          ${[[1, 'Once a day'], [2, 'Twice a day']].map(([n, l]) =>
            `<button role="radio" aria-checked="${target === n}" class="${target === n ? 'active' : ''}" onclick="aqUpdateTank('${tank.id}', { feedPerDay: ${n} })">${l}</button>`).join('')}
        </div>
      </div>
      <div class="aq-feed-line${feeds.count >= target ? ' fed' : ''}">${fedLine}</div>
      <div class="row">
        <button class="btn-primary" onclick="aqLogFeed('${tank.id}')">Log a feed</button>
        ${feeds.count ? `<button class="aq-btn-ghost" onclick="aqUndoFeed('${tank.id}')">Undo</button>` : ''}
      </div>
    </div>

    ${_aqStockCardHtml(tank, 'fish', '🐟 Fish', 'No fish added yet')}
    ${_aqStockCardHtml(tank, 'plants', '🌿 Plants', 'No plants added yet')}

    <div class="add-card">
      <div class="add-card-title">📝 Notes</div>
      <textarea id="aq-notes" placeholder="Anything worth remembering about this tank…"
        onchange="aqUpdateTank('${tank.id}', { notes: this.value })">${aqEsc(tank.notes)}</textarea>
    </div>

    <div class="add-card">
      <div class="add-card-title">📐 Dimensions</div>
      <div class="aq-dims">${aqEsc(tank.lengthCm)} × ${aqEsc(tank.widthCm)} × ${aqEsc(tank.heightCm)} cm <span>(L × W × H)</span></div>
    </div>`;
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
    // Fish always show a count; plants only when there's more than one
    const badge = kind === 'fish' || qty > 1 ? `<span class="aq-count-badge">${qty}</span>` : '';
    return `
      <div class="aq-stock-row">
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
          ${kind === 'fish' ? `<button class="aq-icon-btn" onclick="aqOpenGuide()" aria-label="Fish guide">📖</button>` : ''}
          <button class="aq-icon-btn" onclick="aqOpenStockSheet('${kind}')" aria-label="Add ${kind === 'fish' ? 'fish' : 'a plant'}">＋</button>
          ${list.length || editing ? `<button class="aq-icon-btn${editing ? ' active' : ''}" onclick="aqToggleStockEdit('${kind}')" aria-label="${editing ? 'Done editing' : 'Edit'}">${editing ? 'Done' : '<span class="aq-pencil">✎</span>'}</button>` : ''}
        </div>
      </div>
      ${rows || `<div class="dash-empty">${emptyText}</div>`}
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

function _aqWaterHtml(tank) {
  const vol = aqVolumeLitres(tank);
  const wcRows = _aqLogs.waterChanges.map(e => `
    <div class="aq-log-row">
      <div class="aq-log-main"><b>${aqFmtDay(e.at)}</b> · ${aqEsc(e.percent)}% · ${aqEsc(e.litres)} L
        ${e.notes ? `<div class="aq-log-notes">${aqEsc(e.notes)}</div>` : ''}</div>
      <div class="aq-log-by">${aqEsc(e.by)}</div>
      <button class="aq-remove" onclick="aqDeleteLog('waterChanges','${e.id}')" aria-label="Delete">✕</button>
    </div>`).join('');

  const latest = _aqLogs.params[0];
  const tiles = latest ? AQ_PARAMS.map(p => `
    <div class="aq-param-tile">
      <div class="aq-param-val aq-param-${aqParamStatus(tank, p, latest[p.id]) || 'none'}">${latest[p.id] == null || latest[p.id] === '' ? '–' : aqEsc(latest[p.id])}</div>
      <div class="aq-param-lbl">${p.label}${p.unit ? ' <span>' + p.unit + '</span>' : ''}</div>
    </div>`).join('') : '';
  const pRows = _aqLogs.params.map(e => `
    <div class="aq-log-row">
      <div class="aq-log-main"><b>${aqFmtDay(e.at)}</b>
        <div class="aq-log-notes">${AQ_PARAMS.filter(p => e[p.id] != null && e[p.id] !== '')
          .map(p => `${p.label} ${aqEsc(e[p.id])}`).join(' · ')}${e.notes ? ' — ' + aqEsc(e.notes) : ''}</div></div>
      <div class="aq-log-by">${aqEsc(e.by)}</div>
      <button class="aq-remove" onclick="aqDeleteLog('params','${e.id}')" aria-label="Delete">✕</button>
    </div>`).join('');

  const last = tank.lastWaterChange;
  return `
    <div class="add-card">
      <div class="add-card-title">💧 Water changes</div>
      <div class="aq-feed-line">${last && last.at ? `Last change ${aqDaysAgo(last.at)} · ${aqEsc(last.percent)}% (${aqEsc(last.litres)} L)` : 'No water changes logged yet'}</div>
      <button class="btn-primary" onclick="aqOpenWaterChangeSheet()" ${vol ? '' : 'disabled'}>+ Log water change</button>
      <div class="aq-log-list">${wcRows}</div>
    </div>

    <div class="add-card">
      <div class="add-card-title">🧪 Water parameters</div>
      ${latest ? `<div class="aq-hint" style="margin-top:0">Latest test · ${aqFmtDay(latest.at)}</div><div class="aq-param-grid">${tiles}</div>`
               : '<div class="aq-feed-line">No tests logged yet</div>'}
      <button class="btn-primary" onclick="aqOpenParamsSheet()">+ Log test results</button>
      <div class="aq-log-list">${pRows}</div>
    </div>
    ${_aqChartCardHtml(tank)}
    ${_aqIdealCardHtml(tank)}`;
}

// ── Water readings chart ─────────────────────────────────────────
let _aqChartParam = null;

function aqSetChartParam(id) { _aqChartParam = id; aqRenderTank(); }

function _aqChartCardHtml(tank) {
  const has = p => _aqLogs.params.some(e => e[p.id] != null && e[p.id] !== '' && !isNaN(Number(e[p.id])));
  const withData = AQ_PARAMS.filter(has);
  if (!withData.length) return '';
  if (!withData.some(p => p.id === _aqChartParam)) {
    _aqChartParam = (withData.find(p => p.id === 'nitrate') || withData[0]).id;
  }
  const param = AQ_PARAMS.find(p => p.id === _aqChartParam);
  const pills = withData.map(p => `
    <button class="aq-chart-pill${p.id === param.id ? ' active' : ''}" onclick="aqSetChartParam('${p.id}')">${p.label}</button>`).join('');
  return `
    <div class="add-card">
      <div class="add-card-title">📈 Readings over time</div>
      <div class="aq-chart-pills">${pills}</div>
      ${_aqChartSvg(tank, param)}
      <div class="aq-hint">${(r => r ? `Shaded band = this tank's ideal range (${r[0]}–${r[1]}${param.unit ? ' ' + param.unit : ''}).` : `Set an ideal range for ${param.label} below to shade it here.`)(aqIdeal(tank, param.id))}</div>
    </div>`;
}

function _aqChartSvg(tank, param) {
  const ideal = aqIdeal(tank, param.id);
  const pts = _aqLogs.params
    .filter(e => e.at && e[param.id] != null && e[param.id] !== '' && !isNaN(Number(e[param.id])))
    .map(e => ({ t: e.at.toMillis(), v: Number(e[param.id]) }))
    .sort((a, b) => a.t - b.t);
  if (!pts.length) return '';

  const W = 320, H = 150, L = 34, R = 10, T = 10, B = 22;
  const vals = pts.map(p => p.v);
  let lo = Math.min(...vals, ...(ideal || [])), hi = Math.max(...vals, ...(ideal || []));
  const pad = (hi - lo) * 0.1 || 1; lo = Math.max(0, lo - pad); hi += pad;
  const t0 = pts[0].t, t1 = pts[pts.length - 1].t;
  const x = t => pts.length === 1 ? (L + W - R) / 2 : L + (t - t0) / (t1 - t0) * (W - L - R);
  const y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const fmt = v => Math.round(v * 100) / 100;
  const day = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const dots = pts.map(p => `<circle cx="${x(p.t).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="4"
      class="${aqOutOfRange(tank, param, p.v) ? 'aq-dot-bad' : 'aq-dot'}"><title>${day(p.t)}: ${p.v}${param.unit ? ' ' + param.unit : ''}</title></circle>`).join('');
  const bandTop = ideal ? y(Math.min(ideal[1], hi)) : 0, bandBot = ideal ? y(Math.max(ideal[0], lo)) : 0;

  return `
    <svg class="aq-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${param.label} readings over time">
      ${ideal ? `<rect x="${L}" y="${bandTop.toFixed(1)}" width="${W - L - R}" height="${Math.max(0, bandBot - bandTop).toFixed(1)}" class="aq-band"/>` : ''}
      <line x1="${L}" y1="${T}" x2="${L}" y2="${H - B}" class="aq-axis"/>
      <line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" class="aq-axis"/>
      <text x="${L - 5}" y="${T + 4}" text-anchor="end" class="aq-tick">${fmt(hi)}</text>
      <text x="${L - 5}" y="${H - B}" text-anchor="end" class="aq-tick">${fmt(lo)}</text>
      <text x="${L}" y="${H - 6}" class="aq-tick">${day(t0)}</text>
      ${pts.length > 1 ? `<text x="${W - R}" y="${H - 6}" text-anchor="end" class="aq-tick">${day(t1)}</text>` : ''}
      <path d="${line}" class="aq-line"/>
      ${dots}
    </svg>`;
}

// ── Ideal ranges (per tank, set by hand) ─────────────────────────
function _aqFmtNum(v) { return Math.round(v * 100) / 100; }

function _aqIdealCardHtml(tank) {
  const rows = AQ_PARAMS.map(p => {
    const r = aqIdeal(tank, p.id);
    const [smin, smax] = p.scale;
    if (!r) {
      return `
        <div class="aq-ideal-row off">
          <div class="aq-ideal-head"><b>${p.label}</b>${p.unit ? ` <span>${p.unit}</span>` : ''}
            <button class="aq-link-btn" onclick="aqSetIdeal('${tank.id}','${p.id}',[${smin},${smax}])">+ Set range</button></div>
        </div>`;
    }
    const pct = v => ((v - smin) / (smax - smin) * 100).toFixed(1);
    return `
      <div class="aq-ideal-row" data-param="${p.id}">
        <div class="aq-ideal-head"><b>${p.label}</b>${p.unit ? ` <span>${p.unit}</span>` : ''}
          <span class="aq-ideal-val" id="aq-ideal-val-${p.id}">${_aqFmtNum(r[0])} – ${_aqFmtNum(r[1])}</span>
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
    <div class="add-card">
      <div class="add-card-title">🎯 Ideal ranges</div>
      <div class="aq-hint" style="margin-top:0">Drag to set the healthy range for this tank. These drive the 💧 health drop, the test results and the chart.</div>
      ${_aqSuggestHtml(tank)}
      ${rows}
    </div>`;
}

/** "Suggested for your fish" — from the species guide (aquariumSpecies.js). */
function _aqSuggestHtml(tank) {
  if (!(tank.fish || []).length) return '';
  const s = aqSuggestRanges(tank);
  const fmt = (p, r) => `${p.label} ${r[0]}–${r[1]}${p.unit ? ' ' + p.unit.replace('°dH', '°dH') : ''}`;
  const suggested = AQ_SUGGEST_PARAMS.filter(p => s.ranges[p.id]);
  const applied = suggested.length && suggested.every(p => {
    const cur = aqIdeal(tank, p.id); return cur && cur[0] === s.ranges[p.id][0] && cur[1] === s.ranges[p.id][1];
  });
  const who = s.matched.map(m => `${aqEsc(m.sp[0])}${Number(m.qty) > 1 ? ' ×' + aqEsc(m.qty) : ''}`).join(', ');
  return `
    <div class="aq-suggest">
      <div class="aq-suggest-title">💡 Suggested for your fish</div>
      ${s.matched.length ? `<div class="aq-suggest-who">${who}</div>` : ''}
      ${suggested.length ? `<div class="aq-suggest-vals">${suggested.map(p => fmt(p, s.ranges[p.id])).join(' · ')}</div>` : ''}
      ${s.conflicts.map(c => `<div class="aq-suggest-warn">⚠️ No shared ${c.param.label} range: ${aqEsc(c.low.sp[0])} (up to ${c.low.sp[c.param.idx][1]}${c.param.unit ? ' ' + c.param.unit : ''}) vs ${aqEsc(c.high.sp[0])} (from ${c.high.sp[c.param.idx][0]}${c.param.unit ? ' ' + c.param.unit : ''})</div>`).join('')}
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
    const param = AQ_PARAMS.find(x => x.id === p.id);
    const [lo, hi] = s.ranges[p.id];
    prev[`ideal.${p.id}`] = aqIdeal(tank, p.id) || firebase.firestore.FieldValue.delete();
    // Keep within the slider's scale (e.g. goldfish down to 10°C → 15°C)
    upd[`ideal.${p.id}`] = [Math.max(param.scale[0], Math.min(lo, param.scale[1])), Math.min(param.scale[1], Math.max(hi, param.scale[0]))];
  });
  if (!Object.keys(upd).length) return;
  await aqUpdateTank(tankId, upd);
  showToast('🎯 Suggested ranges applied', { label: 'Undo', onClick: () => aqUpdateTank(tankId, prev) });
}

/** Live update while dragging (keeps min ≤ max, updates the label and track fill). */
function aqIdealInput(input, paramId, which) {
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
  document.getElementById('aq-ideal-val-' + paramId).textContent = `${_aqFmtNum(lo)} – ${_aqFmtNum(hi)}`;
}

function aqIdealCommit(tankId, paramId) {
  const row = document.querySelector(`.aq-ideal-row[data-param="${paramId}"]`);
  if (!row) return;
  const [a, b] = row.querySelectorAll('input[type=range]');
  aqSetIdeal(tankId, paramId, [Number(a.value), Number(b.value)]);
}

function aqSetIdeal(tankId, paramId, range) {
  return aqUpdateTank(tankId, { [`ideal.${paramId}`]: range ? range : firebase.firestore.FieldValue.delete() });
}

// ── Bottom sheet forms ───────────────────────────────────────────
function _aqOpenSheet(section, title) {
  openBottomSheet(section);
  const t = document.getElementById('bs-title');
  if (t && title) t.textContent = title;
}

function aqOpenTankSheet(editId) {
  _aqOpenSheet('aquarium', editId ? 'Edit Tank' : 'Add Tank');
  const tank = editId && aqTankById(editId);
  if (tank) {
    document.getElementById('aq-f-name').value = tank.name || '';
    document.getElementById('aq-f-length').value = tank.lengthCm || '';
    document.getElementById('aq-f-width').value = tank.widthCm || '';
    document.getElementById('aq-f-height').value = tank.heightCm || '';
    const save = document.getElementById('aq-f-save');
    save.textContent = 'Save Changes';
    save.dataset.editId = editId; // a fresh sheet (e.g. from the FAB) never has this
  }
  aqPreviewVolume();
}

function aqPreviewVolume() {
  const v = aqVolumeLitres({
    lengthCm: document.getElementById('aq-f-length').value,
    widthCm: document.getElementById('aq-f-width').value,
    heightCm: document.getElementById('aq-f-height').value,
  });
  document.getElementById('aq-f-volume').textContent = v ? `≈ ${v} litres` : 'Enter measurements to calculate volume';
}

function aqSubmitTankForm() {
  const name = document.getElementById('aq-f-name').value.trim();
  const data = {
    name,
    lengthCm: Number(document.getElementById('aq-f-length').value) || 0,
    widthCm: Number(document.getElementById('aq-f-width').value) || 0,
    heightCm: Number(document.getElementById('aq-f-height').value) || 0,
  };
  if (!name) { showToast('Give your tank a name'); return; }
  if (!aqVolumeLitres(data)) { showToast('Add all three measurements'); return; }
  const editId = document.getElementById('aq-f-save').dataset.editId;
  closeBottomSheet();
  if (editId) {
    aqUpdateTank(editId, data).then(() => showToast('Tank updated'));
  } else {
    aqCreateTank(data).then(ref => { showToast('Tank added 🐠'); aqOpenTank(ref.id); })
      .catch(() => showToast('⚠️ Could not add tank'));
  }
}

function aqOpenStockSheet(kind) {
  _aqStockKind = kind;
  _aqOpenSheet('aquarium-stock', kind === 'fish' ? 'Add Fish' : 'Add Plant');
  const input = document.getElementById('aq-s-name');
  input.placeholder = kind === 'fish' ? 'Species (e.g. Neon tetra)' : 'Plant (e.g. Java fern)';
  // Fish: suggest species from the guide as you type (keeps names matchable)
  if (kind === 'fish') {
    let dl = document.getElementById('aq-species-list');
    if (!dl) {
      dl = document.createElement('datalist'); dl.id = 'aq-species-list';
      dl.innerHTML = AQ_SPECIES.map(sp => `<option value="${aqEsc(sp[0])}">`).join('');
      document.body.appendChild(dl);
    }
    input.setAttribute('list', 'aq-species-list');
  } else input.removeAttribute('list');
  setTimeout(() => input.focus(), 250);
}

function aqSubmitStockForm() {
  const tank = aqTankById(_aqOpenTankId);
  const name = document.getElementById('aq-s-name').value.trim();
  const qty = Math.max(1, parseInt(document.getElementById('aq-s-qty').value, 10) || 1);
  if (!tank || !name) { showToast('Add a name first'); return; }
  closeBottomSheet();
  // Adding something that's already listed just adds to its count
  const list = [...(tank[_aqStockKind] || [])];
  const i = list.findIndex(s => String(s.name).trim().toLowerCase() === name.toLowerCase());
  if (i >= 0) list[i] = { ...list[i], qty: (Number(list[i].qty) || 1) + qty };
  else list.push({ name, qty });
  aqSetLivestock(tank.id, _aqStockKind, list);
  if (i >= 0) showToast(`${list[i].name}: now ${list[i].qty}`);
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
let _aqGuideFits = false;

function aqOpenGuide() {
  _aqGuideFits = false;
  _aqOpenSheet('aquarium-guide', '📖 Fish guide');
  aqRenderGuide();
}

/** Does a species' preferred water overlap the tank's ideal ranges (where set)? */
function _aqSpeciesFits(tank, sp) {
  return AQ_SUGGEST_PARAMS.every(p => {
    const r = aqIdeal(tank, p.id);
    return !r || (sp[p.idx][0] <= r[1] && sp[p.idx][1] >= r[0]);
  });
}

function aqToggleGuideFits() { _aqGuideFits = !_aqGuideFits; aqRenderGuide(); }

// Temperature pill colour: coolest ranges green → warmest red, from the range's midpoint
const _AQ_MID_TEMPS = AQ_SPECIES.map(sp => (sp[5][0] + sp[5][1]) / 2);
const _AQ_MID_MIN = Math.min(..._AQ_MID_TEMPS), _AQ_MID_MAX = Math.max(..._AQ_MID_TEMPS);
function _aqTempColour(t) {
  const f = Math.max(0, Math.min(1, (t - _AQ_MID_MIN) / (_AQ_MID_MAX - _AQ_MID_MIN)));
  return `hsl(${Math.round(140 - 140 * f)}, 62%, 42%)`;
}
function _aqTempPill(r) {
  // One solid colour per fish, from the middle of its range
  return `<span class="aq-temp-pill" style="background:${_aqTempColour((r[0] + r[1]) / 2)}">${r[0]}–${r[1]}°C</span>`;
}

function _aqInTankCounts(tank) {
  const inTank = {};
  ((tank && tank.fish) || []).forEach(f => { const sp = aqMatchSpecies(f.name); if (sp) inTank[sp[0]] = (inTank[sp[0]] || 0) + (Number(f.qty) || 0); });
  return inTank;
}

function aqRenderGuide() {
  const el = document.getElementById('aq-guide-list');
  if (!el) return;
  const tank = aqTankById(_aqOpenTankId);
  const q = (document.getElementById('aq-guide-q').value || '').trim().toLowerCase();
  const hasRanges = tank && AQ_SUGGEST_PARAMS.some(p => aqIdeal(tank, p.id));
  const fitsOn = _aqGuideFits && hasRanges;
  const inTank = _aqInTankCounts(tank);

  const list = AQ_SPECIES.slice().sort((a, b) => a[0].localeCompare(b[0])).filter(sp =>
    (!q || [sp[0], ...sp[1]].some(n => n.toLowerCase().includes(q))) &&
    (!fitsOn || _aqSpeciesFits(tank, sp)));

  const chip = document.getElementById('aq-guide-fits');
  chip.classList.toggle('active', fitsOn);
  chip.disabled = !hasRanges;
  chip.title = hasRanges ? '' : 'Set ideal ranges on the Water tab first';
  chip.textContent = fitsOn ? `Fits this tank · ${list.length}` : 'Fits this tank';

  el.innerHTML = list.length ? list.map(sp => `
      <div class="aq-guide-row" onclick="aqShowSpecies(${AQ_SPECIES.indexOf(sp)})">
        <div class="aq-guide-name">${aqEsc(sp[0])}${inTank[sp[0]] ? ` <span class="aq-count-badge">${inTank[sp[0]]}</span>` : ''}</div>
        ${_aqTempPill(sp[5])}
      </div>`).join('')
    : `<div class="dash-empty" style="padding:14px 2px">${fitsOn ? 'Nothing in the guide fits this tank\'s ranges' : 'No matches'}</div>`;
}

/** Popup with a species' pH / GH / KH (and temp), whether it fits, and Add to tank. */
function aqShowSpecies(i) {
  const sp = AQ_SPECIES[i];
  if (!sp) return;
  const tank = aqTankById(_aqOpenTankId);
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

  let pop = document.getElementById('aq-species-pop');
  if (!pop) {
    pop = document.createElement('div');
    pop.id = 'aq-species-pop';
    pop.onclick = e => { if (e.target === pop) aqCloseSpecies(); };
    document.body.appendChild(pop);
  }
  pop.innerHTML = `
    <div class="aq-sp-card" role="dialog" aria-modal="true" aria-label="${aqEsc(sp[0])}">
      <div class="aq-sp-head">
        <div class="aq-sp-name">${aqEsc(sp[0])}</div>
        ${_aqTempPill(sp[5])}
      </div>
      ${sp[1].length ? `<div class="aq-sp-aka">Also called: ${sp[1].slice(0, 4).map(aqEsc).join(', ')}</div>` : ''}
      <div class="aq-sp-rows">${rows}</div>
      ${fits}
      ${have ? `<div class="aq-sp-have">🐟 ${have} in this tank</div>` : ''}
      <div class="aq-sp-actions">
        <button class="aq-btn-ghost" onclick="aqCloseSpecies()">Close</button>
        <button class="btn-primary" onclick="aqCloseSpecies(); aqGuideAdd(${i})">Add to tank</button>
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
  const tank = aqTankById(_aqOpenTankId);
  if (!sp || !tank) return;
  const input = document.getElementById('app-dialog-input');
  if (input) input.inputMode = 'numeric';
  const val = await appPrompt(`How many ${sp[0]}?`, { title: `Add ${sp[0]}`, defaultValue: '1', confirmLabel: 'Add' });
  if (input) input.inputMode = '';
  if (val === null) return;
  const qty = Math.max(1, parseInt(val, 10) || 1);
  const list = [...(tank.fish || [])];
  const j = list.findIndex(f => aqMatchSpecies(f.name) === sp || String(f.name).trim().toLowerCase() === sp[0].toLowerCase());
  if (j >= 0) list[j] = { ...list[j], qty: (Number(list[j].qty) || 1) + qty };
  else list.push({ name: sp[0], qty });
  await aqSetLivestock(tank.id, 'fish', list);
  showToast(`🐟 ${qty} ${sp[0]} added`);
  aqRenderGuide();
}

function aqOpenWaterChangeSheet() {
  _aqOpenSheet('aquarium-wc', 'Log Water Change');
  document.getElementById('aq-wc-date').value = lunaDateKey();
  document.getElementById('aq-wc-percent').value = AQ_DEFAULT_WC_PERCENT;
  aqPreviewWaterChange();
}

function aqPreviewWaterChange() {
  const tank = aqTankById(_aqOpenTankId);
  const pct = Number(document.getElementById('aq-wc-percent').value) || 0;
  const litres = Math.round(aqVolumeLitres(tank) * pct / 10) / 10;
  document.getElementById('aq-wc-litres').textContent = pct ? `≈ ${litres} litres` : '';
  return litres;
}

function aqSubmitWaterChange() {
  const percent = Number(document.getElementById('aq-wc-percent').value);
  if (!percent || percent <= 0 || percent > 100) { showToast('Enter a % between 1 and 100'); return; }
  const litres = aqPreviewWaterChange();
  const at = aqTimestampFromInput(document.getElementById('aq-wc-date').value);
  const notes = document.getElementById('aq-wc-notes').value.trim();
  closeBottomSheet();
  aqAddWaterChange(_aqOpenTankId, { at, percent, litres, notes })
    .then(() => showToast('Water change logged 💧'))
    .catch(() => showToast('⚠️ Could not save'));
}

function aqOpenParamsSheet() {
  _aqOpenSheet('aquarium-params', 'Log Test Results');
  document.getElementById('aq-p-date').value = lunaDateKey();
  document.getElementById('aq-p-fields').innerHTML = AQ_PARAMS.map(p => `
    <label class="aq-p-field">
      <span>${p.label}${p.unit ? ' <em>' + p.unit + '</em>' : ''}</span>
      <input type="number" inputmode="decimal" step="${p.step}" min="0" id="aq-p-${p.id}">
    </label>`).join('');
}

function aqSubmitParams() {
  const reading = { at: aqTimestampFromInput(document.getElementById('aq-p-date').value),
                    notes: document.getElementById('aq-p-notes').value.trim() };
  let any = false;
  AQ_PARAMS.forEach(p => {
    const v = document.getElementById('aq-p-' + p.id).value;
    reading[p.id] = v === '' ? null : Number(v);
    if (v !== '') any = true;
  });
  if (!any) { showToast('Enter at least one result'); return; }
  closeBottomSheet();
  aqAddParams(_aqOpenTankId, reading)
    .then(() => showToast('Test results logged 🧪'))
    .catch(() => showToast('⚠️ Could not save'));
}

function aqDeleteLog(kind, entryId) {
  const tankId = _aqOpenTankId;
  aqDeleteLogEntry(tankId, kind, entryId)
    .then(restore => showToast('Entry deleted', { label: 'Undo', onClick: () => restore().then(() => showToast('Entry restored')) }))
    .catch(() => showToast('⚠️ Delete failed'));
}

// ── Maintenance tasks ────────────────────────────────────────────
function aqTickTask(taskId) {
  const tank = aqTankById(_aqOpenTankId);
  const task = tank && tank.tasks && tank.tasks[taskId];
  if (!task) return;
  const prev = { lastDone: task.lastDone || null, lastDoneBy: task.lastDoneBy || null };
  aqCompleteTask(tank.id, taskId).then(() => showToast(`${task.label} done ✓`, {
    label: 'Undo', onClick: () => aqSetTaskField(tank.id, taskId, prev),
  }));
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
  const val = await appPrompt('Every how many days? Enter 0 to turn off the schedule.', {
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
  const label = await appPrompt('Task name', { title: 'Rename task', defaultValue: task.label });
  if (label) aqSetTaskField(tank.id, _aqMenuTaskId, { label });
}

async function aqTaskMenuDelete() {
  aqCloseTaskMenu();
  const tank = aqTankById(_aqOpenTankId);
  const task = tank && tank.tasks[_aqMenuTaskId];
  if (!task) return;
  const id = _aqMenuTaskId;
  aqDeleteTask(tank.id, id).then(() => showToast('Task deleted', {
    label: 'Undo', onClick: () => aqUpdateTank(tank.id, { [`tasks.${id}`]: task }),
  }));
}

async function aqAddTaskPrompt() {
  const label = await appPrompt('What needs doing?', { title: 'New maintenance task', placeholder: 'e.g. Clean heater' });
  if (label && _aqOpenTankId) aqAddTask(_aqOpenTankId, label);
}

// ── Tank options menu ────────────────────────────────────────────
function aqOpenTankMenu() {
  document.getElementById('aq-tank-menu-overlay').classList.add('open');
  document.getElementById('aq-tank-menu').classList.add('open');
}

function aqCloseTankMenu() {
  document.getElementById('aq-tank-menu-overlay').classList.remove('open');
  document.getElementById('aq-tank-menu').classList.remove('open');
}

function aqTankMenuEdit() {
  aqCloseTankMenu();
  aqOpenTankSheet(_aqOpenTankId);
}

async function aqTankMenuDelete() {
  aqCloseTankMenu();
  const tank = aqTankById(_aqOpenTankId);
  if (!tank) return;
  const ok = await appConfirm(`Delete ${tank.name} and all of its logs?`, { title: 'Delete Tank', confirmLabel: 'Delete', danger: true });
  if (!ok) return;
  aqCloseTank();
  aqDeleteTank(tank.id)
    .then(restore => showToast('Tank deleted', { label: 'Undo', onClick: () => restore().then(() => showToast('Tank restored')) }))
    .catch(() => showToast('⚠️ Delete failed'));
}

aqOnUpdate(() => {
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
  aqOpenGuide, aqToggleGuideFits, aqRenderGuide, aqGuideAdd, aqShowSpecies, aqCloseSpecies,
  aqOpenStockSheet, aqSubmitStockForm, aqStockQty,
  aqOpenWaterChangeSheet, aqPreviewWaterChange, aqSubmitWaterChange,
  aqOpenParamsSheet, aqSubmitParams, aqDeleteLog,
  aqTickTask, aqOpenTaskMenu, aqCloseTaskMenu, aqTaskMenuFrequency, aqTaskMenuRename, aqTaskMenuDelete, aqAddTaskPrompt,
  aqOpenTankMenu, aqCloseTankMenu, aqTankMenuEdit, aqTankMenuDelete,
  aqDaysAgo, aqDueCount,
});
