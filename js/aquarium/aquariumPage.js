/**
 * Aquarium — Page
 * ────────────────
 * Renders the Aquarium section: the tank list and a tank's detail view
 * (Tank · Residents · Water · History tabs and ⚙ Setup — see aquariumLayout.js),
 * plus the tank form and fish/plant counts. All writes go through aquariumState.js.
 * Split out: aquariumCharts · aquariumIdeal · aquariumSpeciesCard · aquariumLogs · aquariumTasks.
 *
 * Entry point: aqInit(), called by AQ_HOST.goTo('aquarium') in index.js.
 */

let _aqOpenTankId = null;
let _aqTab = 'tank';
let _aqMenuTaskId = null;
let _aqPendingOpenId = null;   // tank to open once it lands in AQ_STATE (e.g. just created)
let _aqLogUnsubs = [];
const _aqLogs = { waterChanges: [], params: [], doses: [], activity: [], glimmers: [], timeline: [] };
const AQ_LOG_PREVIEW = 5;                 // log rows shown before "Show all"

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
  if (typeof aqStopArranging === 'function') aqStopArranging();
  if (!aqTankById(id)) { _aqPendingOpenId = id; return; }
  _aqPendingOpenId = null;
  if (typeof _aqRoomTools !== 'undefined') { _aqRoomOpen = false; _aqRoomTools = false; _aqToolPicking = null; _aqRoomView = null; }   // back from the tank lands on the Fish Room
  _aqOpenTankId = id;
  _aqTab = 'tank';
  aqEnsureMarimoTask(aqTankById(id));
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
  _aqLogUnsubs = Object.keys(_aqLogs).map(kind =>
    aqListenLog(id, kind, rows => {
      _aqLogs[kind] = rows;
      if (kind === 'timeline' && typeof aqTlSyncCover === 'function') aqTlSyncCover(id);
      if (_aqTab === 'water' || _aqTab === 'history' || (_aqTab === 'tools' && kind === 'doses') || (_aqTab === 'tank' && (kind === 'activity' || kind === 'timeline')) || aqIsCycling(aqTankById(id))) aqRenderTank();
    }));
}

function aqSetTab(tab, toolView) {
  _aqTab = AQ_TAB_ALIASES[tab] || tab;
  if (_aqTab === 'tools' && typeof _aqToolView !== 'undefined') _aqToolView = toolView || null;   // 🧰 opens on the tiles
  aqRenderTank();
  if (_aqTab === 'setup' || _aqTab === 'tools') window.scrollTo(0, 0);
}

// ── Tank list ────────────────────────────────────────────────────
/** List / grid toggle (☰ / ▦), remembered on this device per place. */
function aqView(key, dflt) { const v = AQ_HOST.local.get('view:' + key); return v === 'list' || v === 'grid' ? v : (dflt || 'list'); }
function aqToggleView(key, dflt) {
  AQ_HOST.local.set('view:' + key, aqView(key, dflt) === 'grid' ? 'list' : 'grid');
  if (typeof _aqGuideOpen !== 'undefined' && _aqGuideOpen) aqRenderGuide(); else aqRenderList();
}
function aqViewBtnHtml(key, dflt) {
  const g = aqView(key, dflt) === 'grid', l = g ? 'Show as a list' : 'Show as tiles';
  return `<button class="aq-icon-btn aq-view-btn" onclick="aqToggleView('${key}', '${dflt || 'list'}')" title="${l}" aria-label="${l}">${g ? '☰' : '▦'}</button>`;
}

function aqRenderList() {
  const el = document.getElementById('aq-list-view');
  if (!el) return;
  if (!AQ_STATE.loaded) { el.innerHTML = '<div class="aq-loading">Loading…</div>'; return; }
  const has = AQ_STATE.tanks.length;
  if (_aqRoomOpen && has) { el.innerHTML = aqRoomSettingsHtml(); return; }
  if (_aqRoomTools && _aqToolPicking && has) { el.innerHTML = aqRoomToolsHtml(); return; }
  if (_aqRoomView === 'supplies' && has) { el.innerHTML = aqSuppliesHtml(); return; }
  if (_aqRoomView === 'tap' && has) { el.innerHTML = aqRoomTapHtml(); return; }
  _aqRoomOpen = false; _aqRoomTools = false; _aqToolPicking = null; _aqRoomView = null;
  const switcher = `
    <div class="aq-room-top">
      <div class="aq-switch" role="tablist">
        <button role="tab" aria-selected="true" class="active">My Fish Room</button>
        <button role="tab" aria-selected="false" onclick="aqOpenGuide('fish')">Guide</button>
      </div>
      ${has ? `<button class="aq-room-cog" onclick="aqOpenRoomSettings()" title="Settings for all your tanks" aria-label="Settings for all your tanks">${aqIcon('settings')}</button>` : ''}
    </div>`;
  if (!has) {
    el.innerHTML = `${switcher}
      <div class="aq-empty"><div class="aq-empty-emo">🐠</div><p>No tanks yet — add your first one!</p></div>
      <button class="aq-btn-primary" onclick="aqOpenTankSheet()">＋ Add a tank</button>`;
    return;
  }
  // Each tank: its living tank (or latest photo) and its name. The busy bits live on Today and in the tank.
  const old = {};
  el.querySelectorAll('.aq-list-card').forEach(c => { const sc = c.querySelector('.aq-scene'); if (sc) old[c.dataset.tank] = sc; });
  const tankList = has > 1 && aqView('tanks', 'grid') === 'list';
  const count = (t, k) => (t[k] || []).reduce((n, x) => n + (Number(x.qty) || 1), 0);
  const tankMeta = t => [aqVolumeLitres(t) ? aqVolTxt(aqVolumeLitres(t)) : '', count(t, 'fish') ? `${count(t, 'fish')} fish` : '', count(t, 'plants') ? `${count(t, 'plants')} plant${count(t, 'plants') === 1 ? '' : 's'}` : '', t.quarantine ? 'Hospital' : ''].filter(Boolean);
  // Same card as Residents: a title with ＋ and ☰ / ▦, then tiles or a list
  el.innerHTML = `${switcher}
    <div class="aq-card aq-room-tanks-card">
      <div class="aq-card-hdr">
        <div class="aq-card-title">Your tanks</div>
        <div class="aq-card-actions">
          <button class="aq-icon-btn" onclick="aqOpenTankSheet()" title="Add a tank" aria-label="Add a tank">＋</button>
          ${has > 1 ? aqViewBtnHtml('tanks', 'grid') : ''}
        </div>
      </div>
    ${tankList ? AQ_STATE.tanks.map(t => `
      <div class="aq-sup-row" role="button" tabindex="0" onclick="aqDashOpenTank('${t.id}')" onkeydown="if(event.key==='Enter') aqDashOpenTank('${t.id}')">
        <span class="aq-sup-icon">${aqEsc(aqTankIcon(t))}</span>
        <div class="aq-sup-main"><div class="aq-sup-name">${aqEsc(t.name || 'Tank')}</div>
          <div class="aq-sup-meta">${tankMeta(t).join(' · ')}</div></div>
        <span class="aq-sup-chev" aria-hidden="true">›</span>
      </div>`).join('') : `
      <div class="aq-fish-tiles aq-tank-tiles${has > 1 ? '' : ' one'}">${AQ_STATE.tanks.map(t => `
        <div class="aq-fish-tile aq-tank-tile aq-list-card" data-tank="${t.id}" role="button" tabindex="0" onclick="aqDashOpenTank('${t.id}')" onkeydown="if(event.key==='Enter') aqDashOpenTank('${t.id}')">
          <div class="aq-fish-tile-art aq-room-tank-view">${aqSceneOn() ? aqSceneHtml(t, { compact: true }) : aqTankPhotoHtml(t)}</div>
          <div class="aq-fish-tile-name">${aqEsc(aqTankIcon(t))} ${aqEsc(t.name || 'Tank')}</div>
          ${tankMeta(t).length ? `<div class="aq-fish-tile-species">${aqEsc(tankMeta(t).slice(0, 2).join(' · '))}</div>` : ''}
        </div>`).join('')}
      </div>`}
    </div>
    <div class="aq-room-sec" id="aq-toolbox">Toolbox</div>
    ${_aqToolTilesHtml(null)}
    ${aqSuppliesLineHtml()}
    ${aqTapLineHtml()}
    ${aqRoomCardsLineHtml()}`;
  el.querySelectorAll('.aq-list-card').forEach(c => {
    const sc = c.querySelector('.aq-scene'), was = old[c.dataset.tank];
    aqKeepScene(was, sc);
  });
}

function aqToggleOnDashboard(tankId) {
  const t = aqTankById(tankId); if (!t) return;
  const show = t.onDashboard === false;
  aqUpdateTank(tankId, { onDashboard: show }).then(() => AQ_HOST.toast(show ? `${t.name} is on Today` : `${t.name} hidden from Today`));
}

// ── Tank detail ──────────────────────────────────────────────────
function aqRenderTank() {
  const tank = aqTankById(_aqOpenTankId);
  if (!tank) { aqCloseTank(); return; } // deleted elsewhere
  document.getElementById('aq-tank-title').textContent = `${aqTankIcon(tank)} ${tank.name || 'Tank'}`;

  document.querySelectorAll('.aq-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === _aqTab));

  const body = document.getElementById('aq-tank-body');
  // Preserve anything being typed (e.g. notes) across live re-renders.
  const focusedId = document.activeElement && body.contains(document.activeElement) ? document.activeElement.id : null;
  const kept = {};
  body.querySelectorAll('textarea[id], input[id]').forEach(i => { kept[i.id] = i.value; });

  const oldScene = body.querySelector('.aq-scene');
  // Live re-renders keep the notes where they were scrolled to (same tank only)
  const oldNotes = body.querySelector('.aq-notes-scroll');
  const notesAt = oldNotes && body.dataset.tank === tank.id ? oldNotes.scrollLeft : 0;
  body.dataset.tank = tank.id;
  body.innerHTML = _aqTab === 'residents' ? _aqResidentsTabHtml(tank)
                 : _aqTab === 'water' ? _aqWaterHtml(tank)
                 : _aqTab === 'history' ? _aqHistoryTabHtml(tank)
                 : _aqTab === 'setup' ? _aqSetupHtml(tank)
                 : _aqTab === 'tools' ? aqToolsHtml(tank)
                 : _aqTankTabHtml(tank);

  // Keep the living tank's swimmers mid-swim when nothing in it changed
  const newScene = body.querySelector('.aq-scene');
  aqKeepScene(oldScene, newScene);
  Object.keys(kept).forEach(id => { const i = document.getElementById(id); if (i && id === focusedId) i.value = kept[id]; });
  if (focusedId) { const f = document.getElementById(focusedId); if (f) f.focus(); }
  const newNotes = body.querySelector('.aq-notes-scroll');
  if (newNotes && notesAt) { newNotes.scrollLeft = notesAt; aqNotesScrolled(newNotes); }
  body.querySelectorAll('.aq-scene-arrange .aq-plant-sel').forEach(_aqMarkTiny);
  _aqSizeSync();
  if (_aqTab === 'tank' && typeof aqTimelineMounted === 'function') aqTimelineMounted();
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

/** Residents: 'grid' (tiles, rows of 3) or 'list', per kind, remembered on this device. */
function _aqResView(kind) { return AQ_HOST.local.get('resView:' + kind) === 'list' ? 'list' : 'grid'; }
function aqResToggleView(kind) { AQ_HOST.local.set('resView:' + kind, _aqResView(kind) === 'grid' ? 'list' : 'grid'); aqRenderTank(); }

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
    // Fish and plants: tiles in rows of 3 (grid) or a compact list — the ▦ / ☰ toggle, remembered per kind
    const isFish = kind === 'fish';
    const sp = isFish ? aqMatchSpecies(s.name) : null, pm = isFish ? null : aqMatchPlant(s.name);
    const art = isFish ? sp && aqSpeciesArt(sp, s.variant) : aqPlantArt(pm);
    const vLabel = sp && aqSpeciesVariants(sp).length ? aqVariantLabel(sp, s.variant) : '';
    const sub = [vLabel, s.nick ? s.name : '', isFish ? aqFishSex(s).label : ''].filter(Boolean).join(' · ');
    const tap = isFish ? `aqOpenFishSheet(${i})` : pm ? `aqShowPlant(${AQ_PLANTS.indexOf(pm)}, { fromTank: true })` : '';
    const none = `<span class="aq-fish-tile-none">${isFish ? '🐟' : '🌿'}</span>`;
    if (_aqResView(kind) === 'grid') return `
      <div class="aq-fish-tile${isFish ? '' : ' aq-plant-tile'}"${tap ? ` onclick="${tap}" role="button" tabindex="0"` : ''}>
        ${isFish || qty > 1 ? `<span class="aq-fish-tile-count">${qty}</span>` : ''}
        <div class="aq-fish-tile-art">${art ? `<img src="${art}" alt="" loading="lazy">` : none}</div>
        <div class="aq-fish-tile-name">${aqEsc(s.nick || s.name)}</div>
        ${sub ? `<div class="aq-fish-tile-species">${aqEsc(sub)}</div>` : ''}
        ${isFish ? aqQtBadgeHtml(tank, s) : ''}
      </div>`;
    return `
      <div class="aq-stock-row aq-res-row${tap ? ' aq-stock-tap' : ''}"${tap ? ` onclick="${tap}" role="button" tabindex="0"` : ''}>
        ${art ? `<img class="aq-stock-plant-art${isFish ? ' aq-res-fish-art' : ''}" src="${art}" alt="" loading="lazy">` : `<span class="aq-stock-plant-art aq-stock-plant-none">${isFish ? '🐟' : '🌿'}</span>`}
        <div class="aq-stock-name">${aqEsc(s.nick || s.name)}${sub ? `<small>${aqEsc(sub)}</small>` : ''}</div>
        ${isFish ? aqQtBadgeHtml(tank, s) : ''}
        ${isFish || qty > 1 ? `<span class="aq-count-badge">${qty}</span>` : ''}
      </div>`;
  }).join('') + (editing ? removed.map((r, n) => `
      <div class="aq-stock-row aq-stock-removed">
        <div class="aq-stock-name">${aqEsc(r.item.name)}</div>
        <button class="aq-undo-btn" onclick="aqStockUndoRemove('${kind}', ${n})">Undo</button>
      </div>`).join('') : '');
  return `
    <div class="aq-card">
      <div class="aq-card-hdr">
        <div class="aq-card-title">${title}</div>
        <div class="aq-card-actions">
          <button class="aq-icon-btn" onclick="aqOpenGuide('${kind}')" title="Add ${kind === 'fish' ? 'fish' : 'a plant'}" aria-label="Add ${kind === 'fish' ? 'fish' : 'a plant'}">＋</button>
          ${list.length && !editing ? `<button class="aq-icon-btn aq-view-btn" onclick="aqResToggleView('${kind}')" title="${_aqResView(kind) === 'grid' ? 'Show as a list' : 'Show as tiles'}" aria-label="${_aqResView(kind) === 'grid' ? 'Show as a list' : 'Show as tiles'}">${_aqResView(kind) === 'grid' ? '☰' : '▦'}</button>` : ''}
          ${list.length || editing ? `<button class="aq-icon-btn aq-text-btn${editing ? ' active' : ''}" onclick="aqToggleStockEdit('${kind}')" title="${editing ? 'Done editing' : 'Edit'}" aria-label="${editing ? 'Done editing' : 'Edit'}">${editing ? 'Done' : 'Edit'}</button>` : ''}
        </div>
      </div>
      ${!rows ? `<div class="aq-empty-line">${emptyText}</div>`
        : !editing && _aqResView(kind) === 'grid' ? `<div class="aq-fish-tiles">${rows}</div>` : rows}
    </div>`;
}



/** "Water change recommended: 35%" — when the last test is above the ideal range. */
let _aqWaterMoreOpen = false;
function aqToggleWaterMore() { _aqWaterMoreOpen = !_aqWaterMoreOpen; aqRenderTank(); }

/** "How's the water?" — a small plain-words card under the latest readings, with one button when there's something to log. */
/** The test before the latest one (for "down from 40 ppm since your water change"). */
function aqPrevTest(tank) {
  const [last, prev] = _aqLogs.params || [];
  return last && prev && tank.lastParams && tank.lastParams.at && last.at && last.at.toMillis() === tank.lastParams.at.toMillis() ? prev : null;
}

function _aqWaterSummaryHtml(tank) {
  const s = aqWaterSummary(tank, aqPrevTest(tank), aqOlderReadings(tank, _aqLogs.params)), a = s.wc;
  const btn = s.action === 'wc'
    ? `<button class="aq-btn-primary" onclick="aqOpenWaterChangeSheet(${a.percent})" ${aqVolumeLitres(tank) ? '' : 'disabled'}>Log change</button>`
    : s.action === 'test' ? `<button class="aq-btn-primary" onclick="aqOpenParamsSheet()">Log test</button>` : '';
  return `
    <div class="aq-card aq-ws aq-ws-${s.tone}">
      <div class="aq-ws-label">How's the water?</div>
      <div class="aq-ws-main">
        <div class="aq-ws-text">
          <div class="aq-ws-title">${aqEsc(s.title)}</div>
          ${s.lines.map(l => `<div class="aq-ws-line">${aqEsc(l)}</div>`).join('')}
          ${s.sub ? `<div class="aq-ws-sub">${aqEsc(s.sub)}</div>` : ''}
        </div>
        ${btn ? `<div class="aq-ws-btns">${btn}</div>` : ''}
      </div>
      ${s.action === 'wc' && a.repeat ? '<div class="aq-ws-more">That\'s more than many keepers change in one go, so it may be worth doing it in two goes, testing in between.</div>' : ''}
      ${s.setRanges ? '<button class="aq-link-btn" onclick="aqOpenIdealSheet()">Set your ideal ranges ›</button>' : ''}
    </div>`;
}

/** Water → More: how test reminders behave, and starting cycle tracking. */
function _aqTestingCardHtml(tank) {
  const cycling = aqIsCycling(tank);
  if (tank.simple && cycling) return '';
  return `
    <div class="aq-card">
      <div class="aq-card-title">Testing</div>
      ${tank.simple ? '' : `
      <label class="aq-setting">
        <span><b>Test sooner when the water's off</b><span class="aq-setting-hint">After a reading out of range (or nitrate creeping up), the test reminder comes in 2–4 days instead of a week</span></span>
        <input type="checkbox" ${tank.adaptiveTest !== false ? 'checked' : ''} onchange="aqUpdateTank('${tank.id}', { adaptiveTest: this.checked }).then(() => _aqAdaptTestTask('${tank.id}'))">
      </label>`}
      ${cycling ? '' : `<button class="aq-btn-ghost aq-wide-btn" onclick="aqTankMenuCycle()">Track tank cycle</button>
      <div class="aq-hint">For a new tank (or a restart): follow ammonia, nitrite and nitrate until it's ready for fish.</div>`}
    </div>`;
}

/** Water tab tools, in the same tiles as the Tank tab's. */
function _aqWaterToolsHtml(tank) {
  const vol = aqVolumeLitres(tank);
  const tile = (onclick, icon, label, off) => `
    <button class="aq-tool aq-tool-sm" onclick="${onclick}" aria-label="${label.replace('|', ' ')}"${off ? ' disabled' : ''}>
      <span class="aq-tool-icon">${aqIcon(icon)}</span><span class="aq-tool-label">${label.replace('|', '<br>')}</span></button>`;
  return `
    <div class="aq-room-sec aq-water-tools-h">Tools</div>
    <div class="aq-tools aq-toolbox">
      ${tile('aqOpenParamsSheet()', 'test', 'Log|test')}
      ${tile('aqOpenWaterChangeSheet()', 'drop', 'Log water|change', !vol)}
      ${AQ_HOST.has('dosing') ? tile("aqSetTab('tools', 'dosing')", 'bottle', 'Dosage|calculator') : ''}
    </div>`;
}

/** Previous water changes: folded like Readings over time; open shows the last few. */
let _aqWcOpen = false;
function aqToggleWcList() { _aqWcOpen = !_aqWcOpen; aqRenderTank(); }
/** Latest water change: how much and when, on one small card. */
function _aqLastWcHtml(tank) {
  const last = tank.lastWaterChange;
  return `
    <div class="aq-card aq-last-wc">
      <div class="aq-card-title">Latest water change</div>
      ${last && last.at ? `<div class="aq-last-wc-row"><b>${aqEsc(last.percent)}% · ${aqVolTxt(last.litres)}</b><span>${aqFmtDay(last.at)} (${aqDaysAgo(last.at)})</span></div>`
        : '<div class="aq-empty-line">No water changes logged yet</div>'}
      ${_aqCondLineHtml(tank)}
    </div>`;
}

/**
 * The tank's water conditioner, under the latest water change: the label's dose for the
 * usual amount of new water (the last change, or 25%). Only repeats the user's own product.
 */
function _aqCondLineHtml(tank) {
  if (!AQ_HOST.has('dosing')) return '';
  const p = aqConditioner(tank);
  const others = aqProductsFor(tank).filter(x => x.type === 'conditioner' && (!p || x.id !== p.id));
  if (!p) return others.length
    ? `<div class="aq-cond-line aq-cond-pick"><span>Which conditioner do you use?</span><div class="aq-chips">${others.map(x => `<button class="aq-chip" onclick="aqUpdateTank('${tank.id}', { conditionerId: '${x.id}' })">${aqEsc(x.name)}</button>`).join('')}</div></div>`
    : `<button class="aq-line-link aq-cond-add" onclick="aqOpenProductSheet(null, 'conditioner')"><span class="aq-line-link-i">${aqIcon('bottle')}</span><span class="aq-line-link-t">Add your water conditioner</span><span class="aq-sup-chev" aria-hidden="true">›</span></button>`;
  const last = tank.lastWaterChange;
  const litres = last && Number(last.litres) > 0 ? Number(last.litres) : Math.round(aqVolumeLitres(tank) * AQ_DEFAULT_WC_PERCENT / 10) / 10;
  const dose = litres > 0 ? aqDoseFor(p, litres) : null;
  return `
      <div class="aq-cond-line" role="button" tabindex="0" onclick="aqOpenProductSheet('${p.id}')" onkeydown="if (event.key === 'Enter') aqOpenProductSheet('${p.id}')">
        <span class="aq-cond-ico">${aqIcon('bottle')}</span>
        <div><b>${aqEsc(p.name)}</b>${dose ? `<small>${aqEsc(aqFmtDose(dose, p.unit))} for ${aqVolTxt(litres)} of new water · from your label</small>` : ''}</div>
        <span class="aq-sup-chev" aria-hidden="true">›</span>
      </div>
      ${others.length ? `<div class="aq-chips aq-cond-swap">${[p, ...others].map(x => `<button class="aq-chip${x.id === p.id ? ' active' : ''}" onclick="aqUpdateTank('${tank.id}', { conditionerId: '${x.id}' })">${aqEsc(x.name)}</button>`).join('')}</div>` : ''}`;
}

function _aqWaterChangesHtml(tank) {
  const list = (_aqLogs.waterChanges || []).slice(1);   // the latest has its own card
  if (!list.length) return '';
  if (!_aqWcOpen) return `
    <button class="aq-card aq-fold-card" onclick="aqToggleWcList()" aria-expanded="false">
      <span class="aq-card-title">Previous water changes</span><span class="aq-fold-ch">Show ▾</span>
    </button>`;
  const rows = list.slice(0, 5).map(w => `
      <div class="aq-wc-prev-row"><span>${w.at ? aqFmtDay(w.at) : ''}</span><span>${aqEsc(w.percent)}% · ${aqVolTxt(w.litres)}</span></div>`).join('');
  return `
    <div class="aq-card">
      <button class="aq-fold-hdr" onclick="aqToggleWcList()" aria-expanded="true">
        <span class="aq-card-title">Previous water changes</span><span class="aq-fold-ch">Hide ▴</span>
      </button>
      ${rows}
      ${list.length > 5 ? `<span class="aq-link aq-wc-all" onclick="aqHistoryFilter('wc')">All changes ›</span>` : ''}
    </div>`;
}

function _aqWaterHtml(tank) {
  const latest = _aqLogs.params[0], newest = aqNewestReadings(_aqLogs.params);
  // Each tile: the newest value of that reading. One from an earlier test says how old it is, and fades after a month.
  const tiles = latest ? AQ_PARAMS.map(p => {
    const n = newest[p.id], fromLatest = n && n.at && latest.at && n.at.toMillis() === latest.at.toMillis();
    const old = n && !fromLatest && aqDaysSince(n.at) > 30;
    const age = !n ? 'Not yet' : fromLatest ? '' : aqAgeShort(n.at);
    return `
    <div class="aq-param-tile${old ? ' aq-param-old' : ''}${n ? '' : ' aq-param-never'}">
      <div class="aq-param-val aq-param-${n ? aqParamStatus(tank, p, n.value) || 'none' : 'none'}">${n ? aqEsc(aqParamVal(p, n.value)) : '–'}</div>
      <div class="aq-param-lbl">${p.label}${aqParamUnit(p) ? ' <span>' + aqParamUnit(p) + '</span>' : ''}</div>
      ${age ? `<div class="aq-param-age">${age}</div>` : ''}
    </div>`; }).join('') : '';
  const last = tank.lastWaterChange, vol = aqVolumeLitres(tank);
  const latestCard = latest ? `
    <div class="aq-card">
      <div class="aq-card-hdr">
        <div class="aq-card-title">Latest readings</div>
      </div>
      <div class="aq-hint" style="margin-top:0">Last test ${aqFmtDay(latest.at)} (${aqDaysAgo(latest.at)})</div>
      <div class="aq-param-grid">${tiles}</div>
    </div>` : '';
  const more = [tank.simple ? 'tests and chart' : 'testing', AQ_HOST.has('dosing') ? 'dosing' : '', 'ideal ranges', 'tap water'].filter(Boolean);
  return `
    ${tank.simple ? '' : latestCard + _aqChartCardHtml(tank)}
    ${_aqWaterSummaryHtml(tank)}
    ${_aqWaterToolsHtml(tank)}
    ${aqCycleCardHtml(tank, _aqLogs.params)}
    ${_aqLastWcHtml(tank)}
    ${_aqWaterChangesHtml(tank)}
    <button class="aq-water-more" onclick="aqToggleWaterMore()" aria-expanded="${_aqWaterMoreOpen}">
      <span>More</span><span class="aq-water-more-sub">${_aqWaterMoreOpen ? 'Fold away ▴' : more.join(', ') + ' ▾'}</span>
    </button>
    ${_aqWaterMoreOpen ? `
    ${tank.simple ? latestCard + _aqChartCardHtml(tank) : ''}
    ${_aqTestingCardHtml(tank)}
    ${_aqIdealSummaryHtml(tank)}
    <div id="aq-dosing-card">${aqDosingCardHtml(tank, _aqLogs.doses, '', '')}</div>
    ${aqTapTankNoteHtml(tank)}` : ''}`;
}

// ── Bottom sheet forms ───────────────────────────────────────────
function _aqOpenSheet(section, title) {
  AQ_HOST.openSheet(section);
  const t = document.getElementById('bs-title');
  // Titles are plain words: drop a leading emoji if one slips in (e.g. from a product's type)
  if (t && title) t.textContent = String(title).replace(/^(?:[\u2600-\u27BF\u{1F300}-\u{1FAFF}]\uFE0F?\s*)+/u, '');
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
  _aqOpenSheet('aquarium', 'Edit tank');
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
    save.textContent = 'Save changes';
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
      AQ_HOST.toast(cycle ? 'Tank added · cycle tracker on' : 'Tank added');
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

aqOnUpdate(() => {
  aqRenderIdealSheet();
  const sec = document.getElementById('aquarium-section');
  if (!sec || !sec.classList.contains('active')) return;
  if (_aqPendingOpenId && aqTankById(_aqPendingOpenId)) aqOpenTank(_aqPendingOpenId);
  else aqRefresh();
});

// Globals for inline onclick handlers.
Object.assign(window, { aqResToggleView, aqView, aqToggleView, aqViewBtnHtml,
  aqInit, aqOpenTank, aqCloseTank, aqSetTab, aqOpenTankSheet, aqPreviewVolume, aqSubmitTankForm, aqToggleStockEdit, aqStockUndoRemove, aqStockQty, aqToggleOnDashboard, aqPickTankIcon, aqDaysAgo,
});
