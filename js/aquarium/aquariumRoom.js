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
let _aqSupFilter = null;      // Supplies: only what one tank uses (tank id), or null for everything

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
function aqSupFilter(id) { _aqSupFilter = id === 'all' ? null : id; aqRenderList(); }

// ── 🧺 Supplies ─────────────────────────────────────────────────
function aqSuppliesLineHtml() {
  const f = aqFoods().length, p = AQ_STATE.products.length, due = aqToTopUp().length;
  return `
    <button class="aq-card aq-cards-line aq-room-line" onclick="aqOpenRoomView('supplies')">
      <span>🧺 Supplies</span>
      <span class="aq-cards-line-n">${f || p ? (due ? `🛒 ${due} to top up soon` : `${f} food${f === 1 ? '' : 's'} · ${p} product${p === 1 ? '' : 's'}`) : 'Add your foods and products'} ›</span>
    </button>`;
}
function aqSuppliesHtml() {
  const tab = _aqSupTab === 'products' && AQ_HOST.has('dosing') ? 'products' : 'food';
  if (_aqSupFilter && !aqTankById(_aqSupFilter)) _aqSupFilter = null;
  const many = AQ_STATE.tanks.length > 1;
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
    ${many ? `<div class="aq-fc-tabs aq-sup-filter">${[['all', 'All'], ...AQ_STATE.tanks.map(t => [t.id, `${aqTankIcon(t)} ${t.name || 'Tank'}`])].map(([id, l]) =>
      `<button class="${(_aqSupFilter || 'all') === id ? 'active' : ''}" onclick="aqSupFilter('${id}')">${aqEsc(l)}</button>`).join('')}</div>` : ''}
    <button class="aq-btn-ghost aq-wide-btn aq-sup-add" onclick="${tab === 'food' ? 'aqOpenFoodSheet(null)' : 'aqOpenProductSheet()'}">＋ Add ${tab === 'food' ? 'food' : 'a care product'}</button>
    ${tab === 'food' ? _aqFoodsCardHtml({ filter: _aqSupFilter }) : _aqSupProductsHtml()}`;
}
/** Care products grouped by type. Water conditioners: each tank's default first, then any on the shelf. */
function _aqSupProductsHtml() {
  const filter = _aqSupFilter ? aqTankById(_aqSupFilter) : null, many = AQ_STATE.tanks.length > 1;
  const list = AQ_STATE.products.filter(p => aqUsedIn(p.tankIds, filter));
  const defaultFor = p => AQ_STATE.tanks.filter(t => { const c = aqConditioner(t); return c && c.id === p.id && (!filter || t.id === filter.id); });
  const row = p => {
    const def = p.type === 'conditioner' ? defaultFor(p) : [];
    const used = many && !filter ? aqUsedInTxt(p.tankIds) : '';
    const tags = p.type !== 'conditioner' ? [] : def.length ? [many && !filter ? (def.length === AQ_STATE.tanks.length ? 'Default for all tanks' : `Default for ${def.map(t => t.name || 'Tank').join(', ')}`) : 'Default'] : ['On the shelf'];
    return aqSupRowHtml({ icon: aqProductType(p).icon, name: p.name, tags, meta: [aqFmtLabel(p), used ? `Only ${used}` : ''], useBy: aqProductUseBy(p), onOpen: `aqViewProduct('${p.id}')` });
  };
  const groups = AQ_PRODUCT_TYPES.map(type => {
    let items = list.filter(p => aqProductType(p).id === type.id);
    if (type.id === 'conditioner') items = [...items.filter(p => defaultFor(p).length), ...items.filter(p => !defaultFor(p).length)];
    return items.length ? `<div class="aq-card aq-sup-group"><div class="aq-card-title">${type.icon} ${type.label}</div>${items.map(row).join('')}</div>` : '';
  }).join('');
  return groups || `<div class="aq-card"><div class="aq-feed-line">${AQ_STATE.products.length ? 'Nothing here for this tank yet.' : 'Add your conditioner, fertiliser or medication with the dose from its label. The app works out how much to add for any amount of water.'}</div></div>`;
}

// ── Info cards: tap a food or product to see it; Edit turns it into the form ──
let _aqInfo = null;   // { kind: 'food' | 'product', key, last: null | string }
function aqToggleTip(id) { const el = document.getElementById(id); if (el) el.hidden = !el.hidden; }
function aqViewFood(i) {
  const name = aqFoods()[i]; if (name == null) return;
  _aqInfo = { kind: 'food', key: name, i, last: null };
  _aqOpenSheet('aquarium-supinfo', 'Food');
  aqRenderSupInfo();
  _aqInfoLoadLast('activity', aqFoodTanks(name), e => e.kind === 'feed' && _aqFeedFoods(e).includes(name), 'fed');
}
function aqViewProduct(id) {
  const p = aqProductById(id); if (!p) return;
  _aqInfo = { kind: 'product', key: id, last: null };
  _aqOpenSheet('aquarium-supinfo', 'Care product');
  aqRenderSupInfo();
  _aqInfoLoadLast('doses', AQ_STATE.tanks.filter(t => aqUsedIn(p.tankIds, t)), e => e.productId === id, 'dosed');
}
const aqFoodTanks = name => AQ_STATE.tanks.filter(t => aqUsedIn(aqFoodTanksMap()[name], t));

/** "Last fed 2 days ago (Living room) · 9 times in the last 30 days", from your own logs. */
function _aqInfoLoadLast(kind, tanks, match, verb) {
  const want = _aqInfo, many = AQ_STATE.tanks.length > 1, monthAgo = Date.now() - 30 * 86400000;
  Promise.all(tanks.map(t => _aqRef(t.id).collection(kind).orderBy('at', 'desc').limit(150).get()
    .then(snap => snap.docs.map(d => ({ ...d.data(), tank: t }))).catch(() => [])))
    .then(lists => {
      if (_aqInfo !== want) return;
      const hits = lists.flat().filter(match).filter(e => e.at && e.at.toMillis).sort((a, b) => b.at.toMillis() - a.at.toMillis());
      const n = hits.filter(e => e.at.toMillis() >= monthAgo).length;
      const when = hits.length ? aqDaysAgo(hits[0].at) : '';
      want.last = !hits.length ? `Not ${verb} yet` : `${when.charAt(0).toUpperCase() + when.slice(1)}${many ? ` (${hits[0].tank.name || 'Tank'})` : ''}`
        + (n > 1 ? ` · ${n} times in the last 30 days` : '');
      aqRenderSupInfo();
    });
}
const _aqInfoRow = (label, value) => !value ? '' : `<div class="aq-info-row${/<br>/.test(value) || value.replace(/<[^>]+>/g, '').length > 26 ? ' stack' : ''}"><span>${label}</span><b>${value}</b></div>`;
function aqRenderSupInfo() {
  const el = document.getElementById('aq-sup-info'), x = _aqInfo; if (!el || !x) return;
  const many = AQ_STATE.tanks.length > 1, esc = aqEsc;
  let head, rows, u, notes = '', edit;
  if (x.kind === 'food') {
    const f = x.key, info = aqFoodInfoMap()[f] || {}, type = AQ_FOOD_TYPES.find(t => t[0] === aqFoodType(f));
    const tanks = aqFoodTanks(f), opened = aqFoodOpenedMap()[f], age = aqFoodAge(null, f);
    const amts = tanks.map(t => [t, aqFoodAmount(f, t)]).filter(([, a]) => a);
    u = aqFoodUseBy(f);
    head = { icon: _aqFoodIcon(f), name: f, sub: `${type[1]} ${type[2]}` };
    rows = [
      _aqInfoRow('How much per feed', amts.map(([t, a]) => many && tanks.length > 1 ? `${esc(t.name || 'Tank')}: ${esc(a)}` : esc(a)).join('<br>')),
      many ? _aqInfoRow('Used in', esc(aqUsedInTxt(aqFoodTanksMap()[f]) || 'All tanks')) : '',
      _aqInfoRow('Last fed', esc(x.last || '…')),
      _aqInfoRow('Opened', opened ? `${esc(_aqOpenedTxt(opened))} · ${esc(age.txt)}` : ''),
      _aqInfoRow('Best before', info.bestBefore ? esc(_aqOpenedTxt(info.bestBefore)) : ''),
      _aqInfoRow('Use within', info.useWithin ? `${info.useWithin} month${info.useWithin === 1 ? '' : 's'} of opening` : ''),
    ];
    edit = `aqOpenFoodSheet(${x.i})`;
  } else {
    const p = aqProductById(x.key); if (!p) { AQ_HOST.closeSheet(); return; }
    const type = aqProductType(p);
    const def = p.type === 'conditioner' ? AQ_STATE.tanks.filter(t => { const c = aqConditioner(t); return c && c.id === p.id; }) : null;
    const rem = AQ_STATE.tanks.map(t => [t, aqDoseTask(t, p.id)]).filter(([, k]) => k && k.freqDays && !k.hidden)
      .map(([t, k]) => `${(AQ_DOSE_EVERY.find(d => d[0] === k.freqDays) || [0, `Every ${k.freqDays} days`])[1]}${many ? ` in ${esc(t.name || 'Tank')}` : ''}`);
    u = aqProductUseBy(p);
    head = { icon: type.icon, name: p.name, sub: `${type.icon} ${type.label}` };
    rows = [
      _aqInfoRow('Dose from the label', esc(aqFmtLabel(p))),
      def ? _aqInfoRow('Default conditioner', def.length ? esc(many ? (def.length === AQ_STATE.tanks.length ? 'All tanks' : def.map(t => t.name || 'Tank').join(', ')) : 'Yes') : 'On the shelf') : '',
      many ? _aqInfoRow('Used in', esc(aqUsedInTxt(p.tankIds) || 'All tanks')) : '',
      _aqInfoRow('Reminder', rem.join('<br>')),
      _aqInfoRow('Last dosed', esc(x.last || '…')),
      _aqInfoRow('Opened', p.openedOn ? esc(_aqOpenedTxt(p.openedOn)) : ''),
      _aqInfoRow('Best before', p.bestBefore ? esc(_aqOpenedTxt(p.bestBefore)) : ''),
    ];
    notes = p.note ? `<div class="aq-info-note">${esc(p.note)}</div>` : '';
    edit = `aqOpenProductSheet('${p.id}')`;
  }
  const due = aqUseByTxt(u);
  el.innerHTML = `
    <div class="aq-info-head"><span class="aq-info-icon">${head.icon}</span>
      <div><div class="aq-info-name">${esc(head.name)}</div><div class="aq-info-sub">${esc(head.sub)}</div></div></div>
    ${due ? `<div class="aq-sup-due aq-info-due${u.past ? ' past' : ''}">${u.past ? '⚠️' : '🛒'} ${esc(due)}</div>` : ''}
    <div class="aq-info-rows">${rows.join('')}</div>
    ${notes}
    <button class="aq-btn-primary" onclick="${edit}">Edit</button>
    ${x.kind === 'food' && _aqFoodsFromFeed && _aqOpenTankId ? `<button class="aq-link-btn aq-wide-btn" onclick="aqOpenFoodsSheet(true)">‹ Back to your foods</button>` : ''}`;
}
aqOnUpdate(() => { if (document.getElementById('aq-sup-info')) aqRenderSupInfo(); });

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
/**
 * Who's feeding them while you're away? (tank.holidayFeeding, the same on every tank)
 *   'sitter' → the fish-sitter sheet · 'fast' → no one: holiday days count as fast days
 *   'feeder' → an auto feeder or holiday block: one gentle line of common hobby practice
 */
const AQ_HOLIDAY_FEEDING = [
  ['sitter', '👋', 'A friend or neighbour'],
  ['fast', '🌙', 'No one: a few days off'],
  ['feeder', '⚙️', 'An auto feeder or holiday block'],
];
function aqHolidayFeeding() { const t = AQ_STATE.tanks.find(x => x.holidayFeeding); return t ? t.holidayFeeding : null; }
function aqSetHolidayFeeding(v) {
  const cur = aqHolidayFeeding();
  return Promise.all(AQ_STATE.tanks.map(t => aqUpdateTank(t.id, { holidayFeeding: cur === v ? null : v }))).catch(() => AQ_HOST.toast('⚠️ Could not save'));
}
function _aqHolidayFeedingHtml() {
  const who = aqHolidayFeeding();
  const note = who === 'sitter' ? `
      <div class="aq-hint">Make them a simple one-page guide: what to feed each day, a quick look at the tank and when to call you.</div>
      <button class="aq-btn-ghost aq-wide-btn" onclick="aqOpenSitterSheet()">📋 Make their fish-sitter sheet</button>`
    : who === 'fast' ? `
      <div class="aq-hint">While you're away, feeding counts as a fast day in every tank, so nothing shows as missed.</div>`
    : who === 'feeder' ? `
      <div class="aq-hint aq-holiday-tip">💡 Common hobby practice: many keepers find a few days without food safer than a holiday block or auto feeder, which can leave too much food in the water. If you use a feeder, a trial run on its lowest setting for a week before you go helps.</div>` : '';
  return `
    <div class="aq-form-label">Who's feeding them?</div>
    <div class="aq-holiday-who">${AQ_HOLIDAY_FEEDING.map(([id, icon, l]) => `<button class="aq-course-where-opt${who === id ? ' active' : ''}" aria-pressed="${who === id}" onclick="aqSetHolidayFeeding('${id}')">${icon} ${l}</button>`).join('')}</div>
    ${note}`;
}
function aqRenderHolidaySheet() {
  const el = document.getElementById('aq-holiday-sheet'); if (!el) return;
  const away = AQ_STATE.tanks.map(aqAway).find(Boolean);
  const typed = (document.getElementById('aq-away-until') || {}).value || '';   // keep the date while it redraws
  el.innerHTML = away ? `
    <div class="aq-feed-line">Away until <b>${_aqDayTxt(away)}</b>. Reminders are paused and nothing shows as due for any of your tanks.</div>
    ${_aqHolidayFeedingHtml()}
    <button class="aq-btn-primary aq-holiday-end" onclick="AQ_HOST.closeSheet(); aqEndHolidayAsk()">I'm back — end holiday mode</button>` : `
    <div class="aq-feed-line">Going away? Pause reminders for all your tanks until you're back. It switches off by itself after that day.</div>
    <div class="aq-form-label">Back on</div>
    <input type="date" id="aq-away-until" min="${AQ_HOST.todayKey()}" value="${aqEsc(typed)}" aria-label="Away until">
    ${_aqHolidayFeedingHtml()}
    <button class="aq-btn-primary aq-holiday-end" onclick="aqStartHolidayFromSetup()">🏖 Start holiday mode</button>`;
}
aqOnUpdate(() => aqRenderHolidaySheet());

Object.assign(window, {
  aqToggleTip, aqViewFood, aqViewProduct, aqRenderSupInfo, aqFoodTanks,
  aqOpenRoomSettings, aqCloseRoomSettings, aqOpenRoomView, aqCloseRoomView, aqSupTab, aqSupFilter, aqSuppliesLineHtml, aqSuppliesHtml, aqTapLineHtml, aqRoomTapHtml, aqRemindersMode, aqSetRemindersMode, aqSetReminders, aqRoomSettingsHtml,
  aqOpenHolidaySheet, aqRenderHolidaySheet, aqHolidayFeeding, aqSetHolidayFeeding,
});
