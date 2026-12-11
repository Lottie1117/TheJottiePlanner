// js/aquarium/aquariumRoom.js
/**
 * 🐠 My Fish Room: everything that's for all your tanks.
 *   ⚙ Settings   units, the living tank switches, reminders (same for every tank, or per tank)
 *   🧺 Supplies  foods and care products, each used in all tanks or the ones you pick
 *   🚰 My tap water
 * Plus 🏖 Holiday mode (a toolbox tile; it pauses every tank).
 */

let _aqRoomOpen = false;      // ⚙ Settings
let _aqRoomView = null;       // null | 'supplies' | 'tap'
let _aqSupTab = 'food';       // Supplies: 'food' | 'products'

function aqOpenRoomSettings() {
  if (_aqOpenTankId && typeof aqCloseTank === 'function') aqCloseTank();
  _aqRoomOpen = true; _aqRoomView = null;
  if (typeof _aqRoomTools !== 'undefined') _aqRoomTools = false;
  aqRenderList();
  window.scrollTo(0, 0);
}
/** 🧺 Supplies or 🚰 My tap water (from the Fish Room, or from inside a tank). */
function aqOpenRoomView(view, tab) {
  if (_aqOpenTankId && typeof aqCloseTank === 'function') aqCloseTank();
  _aqRoomOpen = false; _aqRoomView = view;
  if (tab) _aqSupTab = tab;
  if (typeof _aqRoomTools !== 'undefined') _aqRoomTools = false;
  aqRenderList();
  window.scrollTo(0, 0);
}
function aqCloseRoomView() {
  _aqRoomView = null;
  aqRenderList();
  window.scrollTo(0, 0);
}
function aqSupTab(tab) { _aqSupTab = tab; aqRenderList(); }

// ── 🧺 Supplies ─────────────────────────────────────────────────
function aqSuppliesLineHtml() {
  const f = aqFoods().length, p = AQ_STATE.products.length;
  return `
    <button class="aq-card aq-cards-line aq-room-line" onclick="aqOpenRoomView('supplies')">
      <span>🧺 Supplies</span>
      <span class="aq-cards-line-n">${f || p ? `${f} food${f === 1 ? '' : 's'} · ${p} product${p === 1 ? '' : 's'}` : 'Add your foods and products'} ›</span>
    </button>`;
}
function aqSuppliesHtml() {
  const tab = _aqSupTab === 'products' && AQ_HOST.has('dosing') ? 'products' : 'food';
  return `
    <div class="aq-setup-hdr">
      <button class="aq-link-btn" onclick="aqCloseRoomView()">‹ My Fish Room</button>
      <div class="aq-setup-title">🧺 Supplies</div>
    </div>
    ${AQ_HOST.has('dosing') ? `
    <div class="aq-switch aq-sup-tabs" role="tablist">
      <button role="tab" aria-selected="${tab === 'food'}" class="${tab === 'food' ? 'active' : ''}" onclick="aqSupTab('food')">🍤 Food</button>
      <button role="tab" aria-selected="${tab === 'products'}" class="${tab === 'products' ? 'active' : ''}" onclick="aqSupTab('products')">🧴 Care products</button>
    </div>` : ''}
    ${tab === 'food' ? _aqFoodsCardHtml() : _aqSupProductsHtml()}`;
}
function _aqSupProductsHtml() {
  const rows = AQ_STATE.products.map(p => {
    const condFor = AQ_STATE.tanks.filter(t => { const c = aqConditioner(t); return c && c.id === p.id; });
    const used = aqUsedInTxt(p.tankIds);
    const meta = [aqFmtLabel(p), used ? `for ${used}` : (AQ_STATE.tanks.length > 1 ? 'all tanks' : '')].filter(Boolean).join(' · ');
    return `
      <div class="aq-prod-row" onclick="aqOpenProductSheet('${p.id}')">
        <div class="aq-prod-body">
          <div class="aq-prod-name">${aqProductType(p).icon} ${aqEsc(p.name)}</div>
          <div class="aq-prod-meta">${aqEsc(meta)}</div>
          ${condFor.length ? `<div class="aq-prod-meta">💧 Conditioner for ${aqEsc(AQ_STATE.tanks.length > 1 && condFor.length === AQ_STATE.tanks.length ? 'every tank' : condFor.map(t => t.name || 'Tank').join(', '))}</div>` : ''}
        </div>
        <button class="aq-icon-btn" onclick="event.stopPropagation(); aqOpenProductSheet('${p.id}')" title="Edit ${aqEsc(p.name)}" aria-label="Edit ${aqEsc(p.name)}">✏️</button>
      </div>`;
  }).join('');
  return `
    <div class="aq-card">
      <div class="aq-card-hdr">
        <div class="aq-card-title">🧴 Care products</div>
        <span class="aq-link" onclick="aqOpenProductSheet()">+ Add product</span>
      </div>
      ${rows ? `<div class="aq-hint" style="margin-top:0">${AQ_STATE.tanks.length > 1 ? 'Each tank only lists the products picked for it. ' : ''}Dose them from inside a tank.</div>${rows}`
        : '<div class="aq-feed-line">Add your conditioner, fertiliser or medication with the dose from its label. The app works out how much to add for any amount of water.</div>'}
    </div>`;
}

// ── 🚰 My tap water ─────────────────────────────────────────────
function aqTapLineHtml() {
  const latest = (AQ_STATE.tapTests || [])[0];
  return `
    <button class="aq-card aq-cards-line aq-room-line" onclick="aqOpenRoomView('tap')">
      <span>🚰 My tap water</span>
      <span class="aq-cards-line-n">${latest ? `tested ${aqDaysAgo(latest.at)}` : 'not tested yet'} ›</span>
    </button>`;
}
function aqRoomTapHtml() {
  return `
    <div class="aq-setup-hdr">
      <button class="aq-link-btn" onclick="aqCloseRoomView()">‹ My Fish Room</button>
      <div class="aq-setup-title">🚰 My tap water</div>
    </div>
    ${aqTapCardHtml(null)}`;
}
function aqCloseRoomSettings() {
  _aqRoomOpen = false;
  aqRenderList();
  window.scrollTo(0, 0);
}

// ── Reminders: one choice for all tanks, or one per tank ─────────
const AQ_REMINDER_STYLES = [['each', 'As each job comes up'], ['weekly', 'One summary on Sundays']];
const _aqRemStyle = t => t.reminders === 'weekly' ? 'weekly' : 'each';
/** 'all' or 'per': what the user picked, else 'per' only when their tanks already differ. */
function aqRemindersMode() {
  const saved = AQ_HOST.local.get('remMode');
  if (saved === 'all' || saved === 'per') return saved;
  return new Set(AQ_STATE.tanks.map(_aqRemStyle)).size > 1 ? 'per' : 'all';
}
function aqSetRemindersMode(mode) {
  AQ_HOST.local.set('remMode', mode);
  // Back to one choice: every tank takes the first tank's style
  if (mode === 'all' && AQ_STATE.tanks.length) aqSetReminders(null, _aqRemStyle(AQ_STATE.tanks[0]));
  else aqRenderList();
}
/** tankId null: every tank. */
function aqSetReminders(tankId, style) {
  const tanks = tankId ? [aqTankById(tankId)].filter(Boolean) : AQ_STATE.tanks;
  return Promise.all(tanks.map(t => aqUpdateTank(t.id, { reminders: style }))).catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

function _aqRemindersCardHtml() {
  const tanks = AQ_STATE.tanks, mode = aqRemindersMode();
  const seg = (cur, onclick) => `<div class="aq-seg">${AQ_REMINDER_STYLES.map(([id, l]) => `<button class="${cur === id ? 'active' : ''}" onclick="${onclick(id)}">${l}</button>`).join('')}</div>`;
  const allStyle = tanks.length ? _aqRemStyle(tanks[0]) : 'each';
  return `
    <div class="aq-card">
      <div class="aq-card-title">⏰ Reminders</div>
      ${tanks.length > 1 ? `
      <div class="aq-chart-pills aq-rem-mode">
        <button class="aq-chart-pill${mode === 'all' ? ' active' : ''}" onclick="aqSetRemindersMode('all')">Same for every tank</button>
        <button class="aq-chart-pill${mode === 'per' ? ' active' : ''}" onclick="aqSetRemindersMode('per')">Set each tank</button>
      </div>` : ''}
      ${mode === 'all' || tanks.length < 2 ? `
      ${seg(allStyle, id => `aqSetReminders(null, '${id}')`)}
      <div class="aq-hint">${allStyle === 'weekly' ? 'Sunday morning, one note with the week\'s jobs, e.g. "This week: water change and clean glass". Nothing in between.' : 'A reminder when each job falls due.'}</div>` : `
      ${tanks.map(t => `
      <div class="aq-rem-tank">
        <div class="aq-rem-name">${aqEsc(aqTankIcon(t))} ${aqEsc(t.name || 'Tank')}</div>
        ${seg(_aqRemStyle(t), id => `aqSetReminders('${t.id}', '${id}')`)}
      </div>`).join('')}
      <div class="aq-hint">Sunday summaries are one note with the week's jobs. Nothing in between.</div>`}
    </div>`;
}

function aqRoomSettingsHtml() {
  const toggle = (key, on, label, hint) => `
      <label class="aq-setting">
        <span><b>${label}</b><span class="aq-setting-hint">${hint}</span></span>
        <input type="checkbox" ${on ? 'checked' : ''} onchange="aqSetSetting('${key}', this.checked)">
      </label>`;
  const scene = aqSceneOn();
  return `
    <div class="aq-setup-hdr">
      <button class="aq-link-btn" onclick="aqCloseRoomSettings()">‹ My Fish Room</button>
      <div class="aq-setup-title">⚙ Settings</div>
    </div>
    <div class="aq-hint aq-room-intro">These apply to all your tanks. Things about one tank live in its own ⚙ Tank setup.</div>
    <div class="aq-card">
      <div class="aq-card-title">📏 Units</div>
      <div class="aq-setting aq-setting-seg"><span><b>Volume and size</b></span>
        <div class="aq-feed-sched">${[['L', 'Litres, cm'], ['gal', 'Gallons, in']].map(([v, l]) => `<button class="${(aqUS() ? 'gal' : 'L') === v ? 'active' : ''}" onclick="aqSetUnit('unitVol','${v}')">${l}</button>`).join('')}</div></div>
      <div class="aq-setting aq-setting-seg"><span><b>Temperature</b></span>
        <div class="aq-feed-sched">${[['C', '°C'], ['F', '°F']].map(([v, l]) => `<button class="${(aqFahr() ? 'F' : 'C') === v ? 'active' : ''}" onclick="aqSetUnit('unitTemp','${v}')">${l}</button>`).join('')}</div></div>
    </div>
    <div class="aq-card">
      <div class="aq-card-title">🐟 Living tank</div>
      ${toggle('scene', scene, 'Living tank', scene ? 'Show your fish swimming in the tank' : 'Off: each tank shows your latest photo of it instead')}
      ${scene ? `
      ${toggle('anim', aqAnimOn(), 'Animations', 'A little animation each time you log a task')}
      ${toggle('dirt', AQ_HOST.local.get('dirt') !== 'off', 'Dirt that shows', 'Algae creeps over the glass and specks build up on the sand when cleaning is overdue')}
      <div class="aq-hint">Design each tank in 🪴 Aquascape, under its living tank.</div>` : `
      <div class="aq-hint">Add photos from each tank's page. Taking a new one every so often lets you see how it has changed over time.</div>`}
    </div>
    ${_aqRemindersCardHtml()}
    <div class="aq-hint aq-room-note">Units and the living tank are saved on this device.</div>`;
}

// ── 🏖 Holiday mode (Tools) ──────────────────────────────────────
function aqOpenHolidaySheet() {
  _aqOpenSheet('aquarium-holiday', '🏖 Holiday mode');
  aqRenderHolidaySheet();
}
function aqRenderHolidaySheet() {
  const el = document.getElementById('aq-holiday-sheet'); if (!el) return;
  const away = AQ_STATE.tanks.map(aqAway).find(Boolean);
  el.innerHTML = away ? `
    <div class="aq-feed-line">Away until <b>${_aqDayTxt(away)}</b>. Reminders are paused and nothing shows as due for any of your tanks.</div>
    <button class="aq-btn-ghost aq-wide-btn" onclick="aqOpenSitterSheet()">📋 Fish-sitter sheet</button>
    <button class="aq-btn-primary" onclick="AQ_HOST.closeSheet(); aqEndHolidayAsk()">I'm back — end holiday mode</button>` : `
    <div class="aq-feed-line">Going away? Pause reminders for all your tanks until you're back. It switches off by itself after that day.</div>
    <div class="aq-form-label">Back on</div>
    <input type="date" id="aq-away-until" min="${AQ_HOST.todayKey()}" aria-label="Away until">
    <button class="aq-btn-primary" onclick="aqStartHolidayFromSetup()">🏖 Start holiday mode</button>
    <button class="aq-btn-ghost aq-wide-btn" onclick="aqOpenSitterSheet()">📋 Make a fish-sitter sheet</button>`;
}
aqOnUpdate(() => aqRenderHolidaySheet());

Object.assign(window, {
  aqOpenRoomSettings, aqCloseRoomSettings, aqOpenRoomView, aqCloseRoomView, aqSupTab, aqSuppliesLineHtml, aqSuppliesHtml, aqTapLineHtml, aqRoomTapHtml, aqRemindersMode, aqSetRemindersMode, aqSetReminders, aqRoomSettingsHtml,
  aqOpenHolidaySheet, aqRenderHolidaySheet,
});
