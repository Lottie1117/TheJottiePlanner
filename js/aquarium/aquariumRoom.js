// js/aquarium/aquariumRoom.js
/**
 * 🐠 My Fish Room: the tanks list's ⚙ settings for all tanks —
 * reminders (the same for every tank, or set per tank), the shared foods,
 * the living tank switches and units. Plus 🏖 Holiday mode (a Tools tile; it pauses every tank).
 */

let _aqRoomOpen = false;

function aqOpenRoomSettings() {
  if (_aqOpenTankId && typeof aqCloseTank === 'function') aqCloseTank();
  _aqRoomOpen = true;
  aqRenderList();
  window.scrollTo(0, 0);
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
  return `
    <div class="aq-setup-hdr">
      <button class="aq-link-btn" onclick="aqCloseRoomSettings()">‹ My Fish Room</button>
      <div class="aq-setup-title">⚙ Settings</div>
    </div>
    <div class="aq-hint aq-room-intro">These apply to all your tanks. Things about one tank live in its own ⚙ Tank setup.</div>
    ${_aqRemindersCardHtml()}
    ${_aqFoodsCardHtml()}
    <div class="aq-card">
      <div class="aq-card-title">🐟 Living tank</div>
      ${toggle('scene', aqSceneOn(), 'Living tank', 'Show your fish swimming in the tank')}
      ${toggle('anim', aqAnimOn(), 'Animations', 'A little animation each time you log a task')}
      ${toggle('dirt', AQ_HOST.local.get('dirt') !== 'off', 'Dirt that shows', 'Algae creeps over the glass and specks build up on the sand when cleaning is overdue')}
      <div class="aq-hint">Design each tank in 🪴 Aquascape, under its living tank.</div>
    </div>
    <div class="aq-card">
      <div class="aq-card-title">📏 Units</div>
      <div class="aq-setting aq-setting-seg"><span><b>Volume and size</b></span>
        <div class="aq-feed-sched">${[['L', 'Litres, cm'], ['gal', 'Gallons, in']].map(([v, l]) => `<button class="${(aqUS() ? 'gal' : 'L') === v ? 'active' : ''}" onclick="aqSetUnit('unitVol','${v}')">${l}</button>`).join('')}</div></div>
      <div class="aq-setting aq-setting-seg"><span><b>Temperature</b></span>
        <div class="aq-feed-sched">${[['C', '°C'], ['F', '°F']].map(([v, l]) => `<button class="${(aqFahr() ? 'F' : 'C') === v ? 'active' : ''}" onclick="aqSetUnit('unitTemp','${v}')">${l}</button>`).join('')}</div></div>
    </div>
    <div class="aq-hint aq-room-note">Living tank and units are saved on this device.</div>`;
}

// ── 🏖 Holiday mode (Tools) ──────────────────────────────────────
function aqOpenHolidaySheet() {
  _aqOpenSheet('aquarium-holiday', '🏖 Holiday mode');
  aqRenderHolidaySheet();
}
function aqRenderHolidaySheet() {
  const el = document.getElementById('aq-holiday-sheet'); if (!el) return;
  const tank = aqTankById(_aqOpenTankId), away = AQ_STATE.tanks.map(aqAway).find(Boolean);
  el.innerHTML = away ? `
    <div class="aq-feed-line">Away until <b>${_aqDayTxt(away)}</b>. Reminders are paused and nothing shows as due for any of your tanks.</div>
    <button class="aq-btn-ghost aq-wide-btn" onclick="aqOpenSitterSheet()">📋 Fish-sitter sheet${tank ? ` for ${aqEsc(tank.name || 'this tank')}` : ''}</button>
    <button class="aq-btn-primary" onclick="AQ_HOST.closeSheet(); aqEndHolidayAsk()">I'm back — end holiday mode</button>` : `
    <div class="aq-feed-line">Going away? Pause reminders for all your tanks until you're back. It switches off by itself after that day.</div>
    <div class="aq-form-label">Back on</div>
    <input type="date" id="aq-away-until" min="${AQ_HOST.todayKey()}" aria-label="Away until">
    <button class="aq-btn-primary" onclick="aqStartHolidayFromSetup()">🏖 Start holiday mode</button>
    <button class="aq-btn-ghost aq-wide-btn" onclick="aqOpenSitterSheet()">📋 Make a fish-sitter sheet</button>`;
}
aqOnUpdate(() => aqRenderHolidaySheet());

Object.assign(window, {
  aqOpenRoomSettings, aqCloseRoomSettings, aqRemindersMode, aqSetRemindersMode, aqSetReminders, aqRoomSettingsHtml,
  aqOpenHolidaySheet, aqRenderHolidaySheet,
});
