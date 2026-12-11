/**
 * Aquarium — Fish-sitter sheet
 * ─────────────────────────────
 * A simple one-page guide for whoever looks after the tanks while you're away,
 * made step by step: which tanks → how long → how they feed → feeding → daily checks → call me if → preview.
 * Assumes the sitter isn't a fishkeeper: feeding and a few glances, nothing more
 * unless you add jobs as an optional extra.
 *
 *   Feeding comes from your own feeds logged in the last two weeks (the foods you
 *   actually use, and how you mix them), laid out over the days they're there.
 *   Plans: 'same' (as you do it), 'alt' (every other day), 'box' (pre-portioned in a pill box).
 *   Daily checks come from each tank's equipment (filter flowing, air pump bubbling,
 *   thermometer in range, lights). Shared as text or a picture after a preview.
 *
 *   tank.sitter = { amount, dayEdits: { [plan]: { [day]: { feeds: [{ label, foods, amt: { food: text } }] } | { text } } } (sheet only), checksOff: [ids], checksExtra, light: { mode: 'timer'|'manual', on, off },
 *                   jobs: [taskIds], fish: bool,
 *                   // the same on every tank on the sheet:
 *                   made (the day you first previewed it: the sheet is kept until `to`), from, to, plan, callOff: [ids], callExtra, notes, contactName, contactPhone, contact2Name, contact2Phone }
 */

const AQ_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const AQ_SIT_WINDOW_DAYS = 14;
// The picture: each tank's colour (band, panel) and the shared part's
const AQ_SIT_TANK_COLS = [['#0E6B83', '#DCEEF2'], ['#6A4C93', '#ECE6F4'], ['#2E7D5B', '#E1F0E7'], ['#B5651D', '#F6EADF'], ['#2D5A9A', '#E2EAF5']];
const AQ_SIT_SHARED_COL = ['#4A5A63', '#E8ECEE'];
const AQ_SIT_PLANS = [
  ['same', 'Usual routine', 'They feed the way you do, mixing foods the way you have been lately.', ''],
  ['alt', 'Every other day', 'They feed on alternate days.', 'Common hobby practice: a little less food while you\'re away is safer than too much, so many keepers ask sitters to feed every other day.'],
  ['box', 'Pre-portioned', 'You fill a pill box before you go. They open that day\'s compartment (AM or PM if your box has them) and tip it into the tank.', 'Tip: no measuring means no overfeeding. Only dry food goes in a pill box, so frozen and live food are left out.'],
];

function _aqSitter(tank) { return (tank && tank.sitter) || {}; }
const _aqSitMs = t => t && t.toMillis ? t.toMillis() : +new Date(t || 0);
const _aqSitKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const _aqSitDate = k => new Date(k + 'T12:00:00');
const _aqSitDay = k => _aqSitDate(k).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });
const _aqSitLong = k => _aqSitDate(k).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/** The days they're looking after the tanks, from and to inclusive (at most two months). */
function aqSitterDays(from, to) {
  if (!from || !to || to < from) return [];
  const out = [], d = _aqSitDate(from), end = _aqSitDate(to);
  while (d <= end && out.length < 62) { out.push(_aqSitKey(d)); d.setDate(d.getDate() + 1); }
  return out;
}

// ── Feeding ──────────────────────────────────────────────────────
/**
 * How you've been feeding: each distinct mix of foods from the last two weeks, in the
 * order you first used them. Nothing logged: each of the tank's foods on its own, in turn.
 */
function aqSitterRotation(tank, feeds) {
  const allowed = aqFoods(tank);
  const since = Date.now() - AQ_SIT_WINDOW_DAYS * 86400000;
  const sets = [];
  (feeds || []).filter(e => e.kind === 'feed' && _aqSitMs(e.at) >= since).sort((a, b) => _aqSitMs(a.at) - _aqSitMs(b.at)).forEach(e => {
    const fs = (e.foods || (e.food ? [e.food] : [])).filter(f => allowed.includes(f));
    const k = [...fs].sort().join('|');
    if (fs.length && !sets.some(x => x.k === k)) sets.push({ k, foods: fs });
  });
  return { rotation: sets.length ? sets.map(x => x.foods) : allowed.map(f => [f]), fromLogs: sets.length > 0, allowed };
}

function _aqSitFast(tank) { return tank.fastWeekday != null && tank.fastWeekday !== '' ? Number(tank.fastWeekday) : null; }

/**
 * What goes in each day: [{ key, feeds: [{ label, foods, amt }], text, none?, fast?, box?, own?, edited? }].
 * `feeds` is each feed that day (Morning and Evening when they're fed twice); `foods: null` means
 * "their usual food" (no foods in Supplies yet). Your own changes to a day (tank.sitter.dayEdits[plan][day])
 * replace what's recommended: other foods or amounts, or your own words (`own`). For 'box', `box` is
 * what you put in that day's compartment.
 */
function aqSitterFeedPlan(tank, days, plan, feeds) {
  const { rotation } = aqSitterRotation(tank, feeds);
  // Only dry food can sit in a pill box
  const rot = plan === 'box' ? rotation.map(r => r.filter(f => aqFoodType(f) === 'dry')).filter(r => r.length) : rotation;
  const per = aqFeedTarget(tank), fast = _aqSitFast(tank);
  const edits = ((_aqSitter(tank).dayEdits || {})[plan]) || {};
  let n = 0, fedDays = 0;
  const next = () => rot.length ? [...rot[n++ % rot.length]] : null;
  return days.map(key => {
    let cell;
    if (fast === _aqSitDate(key).getDay()) cell = { key, feeds: [], none: true, fast: true };
    else if (plan === 'alt') cell = fedDays++ % 2 === 0 ? { key, feeds: [{ label: null, foods: next() }] } : { key, feeds: [], none: true };
    else if (plan !== 'alt' && per === 2) cell = { key, feeds: [{ label: 'Morning', foods: next() }, { label: 'Evening', foods: next() }] };
    else cell = { key, feeds: [{ label: null, foods: next() }] };
    const ed = edits[key];
    if (ed && ed.text && String(ed.text).trim()) cell = { key, feeds: [], own: String(ed.text).trim(), edited: true };
    else if (ed && Array.isArray(ed.feeds)) {
      const fs = ed.feeds.map(f => ({ label: f.label || null, foods: [...(f.foods || [])], amt: { ...(f.amt || {}) } }));
      cell = { key, feeds: fs, none: fs.every(f => !f.foods.length), edited: true };
    }
    return _aqSitCellText(tank, cell, plan);
  });
}

/** One feed in words: "Flakes (a pinch) + Bloodworms". Your own amount for that day wins over Supplies. */
function aqSitterFeedWhat(tank, feed, withAmounts) {
  if (!feed.foods) return 'Their usual food';
  return feed.foods.map(f => {
    const a = !withAmounts ? '' : feed.amt && Object.prototype.hasOwnProperty.call(feed.amt, f) ? String(feed.amt[f] || '').trim() : aqFoodAmount(f, tank);
    return a ? `${f} (${a})` : f;
  }).join(' + ');
}

function _aqSitCellText(tank, cell, plan) {
  if (cell.own) return { ...cell, text: cell.own };
  if (cell.fast) return { ...cell, text: 'No food (fast day)' };
  if (cell.none) return plan === 'box' ? { ...cell, text: 'That day\'s box', box: '' } : { ...cell, text: 'No food today' };
  if (plan === 'box') return { ...cell, text: 'That day\'s box', box: [...new Set(cell.feeds.flatMap(f => f.foods || []))].join(' + ') };
  const parts = cell.feeds.map(f => aqSitterFeedWhat(tank, f, true) || 'No food');
  if (cell.feeds.length === 2) {
    const [a, b] = parts, [la, lb] = cell.feeds.map(f => f.label || '');
    return { ...cell, text: a === b && la === 'Morning' && lb === 'Evening' ? `Morning and evening: ${a}` : `${la || 'First'}: ${a}\n${lb || 'Second'}: ${b}` };
  }
  return { ...cell, text: parts.join('\n') };
}

/** A day as rows for the feeding step: [{ label, text, none }], each feed on its own row. */
function aqSitterDayRows(tank, cell, plan) {
  if (cell.own) return [{ label: null, text: cell.own }];
  if (cell.none) return [{ label: null, text: cell.text, none: true }];
  const two = cell.feeds.length > 1;
  return cell.feeds.map(f => {
    const t = aqSitterFeedWhat(tank, f, true);
    return { label: two ? f.label : null, text: t || 'No food', none: !t };
  });
}

/** The sitter's feeding section: a line or two, plus a day-by-day row only when the food changes. */
function aqSitterFeeding(tank, days, plan, feeds) {
  const s = _aqSitter(tank), per = aqFeedTarget(tank), fast = _aqSitFast(tank);
  const cells = aqSitterFeedPlan(tank, days, plan, feeds);
  const edited = cells.some(c => c.edited) || undefined;
  const fastLine = fast != null && cells.some(c => c.fast) ? `No food on ${AQ_DAYS[fast]}s (fast day)` : null;
  const lines = [];
  if (plan === 'box') {
    lines.push(per === 2 ? 'Morning and evening: open the compartment for that day (AM or PM if your pill box has them) and tip it into the tank'
      : 'Once a day: open the compartment for that day and tip it into the tank');
    if (fastLine) lines.push(fastLine);
    return { lines, grid: null, cells, edited };
  }
  const fed = cells.filter(c => !c.none);
  const kinds = new Set(fed.map(c => c.text));
  if (kinds.size <= 1 && !cells.some(c => c.none && !c.fast && c.edited)) {
    const what = fed[0] ? fed[0].text.replace(/^Morning and evening: /, '') : aqSitterRotation(tank, feeds).rotation.map(r => r.join(' + ')).join(', ');
    lines.push(plan === 'alt' ? `Every other day: ${what}` : `${per === 2 ? 'Twice a day' : 'Once a day'}: ${what}`);
    if (fastLine) lines.push(fastLine);
  } else lines.push(plan === 'alt' ? 'Every other day, as below' : `${per === 2 ? 'Twice a day' : 'Once a day'}, as below`);
  const anyAmt = aqSitterRotation(tank, feeds).allowed.some(x => aqFoodAmount(x, tank));
  if (s.amount && !anyAmt) lines.push(`Amount: ${s.amount}`);   // from before amounts lived on each food
  const grid = kinds.size > 1 || lines[0].endsWith('as below') ? cells : null;
  return { lines, grid, cells, edited };
}

// ── Daily checks (from the tank's equipment) ─────────────────────
const _aqSitHas = (tank, type) => (tank.equipment || []).some(e => e.type === type);
const AQ_SIT_CHECKS = [
  { id: 'filter', need: 'filter', text: () => 'Water is flowing out of the filter' },
  { id: 'air', need: 'air', text: () => 'Bubbles are coming from the air pump' },
  { id: 'temp', need: 'thermo', text: t => { const r = aqIdeal(t, 'temp'); return r ? `The thermometer reads ${aqTempRangeTxt(r)}` : 'The thermometer reads about the same each day'; } },
  { id: 'light', need: 'light', text: t => { const l = _aqSitter(t).light || {}; return l.mode === 'manual' ? `Lights on at ${l.on || '9am'}, off at ${l.off || '9pm'}` : 'The lights are on a timer: leave them be'; } },
  { id: 'co2', need: 'co2', text: () => 'Leave the CO₂ alone' },
  { id: 'fish', text: () => 'The fish are swimming about as normal' },
  { id: 'lid', text: () => 'The lid is closed' },
  { id: 'nothing', text: () => 'Nothing else goes in: no extra food, treatments or tap water' },
];
function aqSitterChecksFor(tank) { return AQ_SIT_CHECKS.filter(c => !c.need || _aqSitHas(tank, c.need)); }
function aqSitterChecks(tank) {
  const s = _aqSitter(tank), off = s.checksOff || [];
  return [...aqSitterChecksFor(tank).filter(c => !off.includes(c.id)).map(c => c.text(tank)),
    ...String(s.checksExtra || '').split('\n').map(l => l.trim()).filter(Boolean)];
}

// ── Call me if… (the same for the whole sheet) ───────────────────
const AQ_SIT_CALL = [
  ['temp', 'The temperature is outside the range on this sheet'],
  ['filter', 'A filter or air pump has stopped'],
  ['fish', 'A fish is gasping at the surface, hiding a lot or not eating'],
  ['water', 'The water turns cloudy or smells bad'],
  ['leak', 'There\'s a leak or a power cut'],
  ['died', 'A fish has died (scoop it out if you can)'],
];
function _aqSitterShared(tanks) {
  const has = k => (tanks.map(_aqSitter).find(x => x[k] != null && x[k] !== '') || {})[k];
  return { made: has('made') || '', from: has('from') || '', to: has('to') || '', plan: has('plan') || 'same', callOff: has('callOff') || [], callExtra: has('callExtra') || '',
    notes: has('notes') || '', contactName: has('contactName') || '', contactPhone: has('contactPhone') || '',
    contact2Name: has('contact2Name') || '', contact2Phone: has('contact2Phone') || '' };
}
function _aqSitCallFor(tanks) {
  const temp = tanks.some(t => _aqSitHas(t, 'thermo') && aqIdeal(t, 'temp'));
  return AQ_SIT_CALL.filter(([id]) => id !== 'temp' || temp);
}
function _aqSitterSharedSections(tanks, sh) {
  const out = [];
  const call = [..._aqSitCallFor(tanks).filter(([id]) => !sh.callOff.includes(id)).map(([, t]) => t),
    ...String(sh.callExtra).split('\n').map(l => l.trim()).filter(Boolean)];
  const people = [[sh.contactName, sh.contactPhone], [sh.contact2Name, sh.contact2Phone]].map(p => p.filter(Boolean).join(' · ')).filter(Boolean);
  if (call.length || people.length) out.push({ icon: '📞', title: 'Call me if…', lines: call, contacts: people });
  if (sh.notes && sh.notes.trim()) out.push({ icon: '📝', title: 'Notes', lines: sh.notes.trim().split('\n').filter(l => l.trim()) });
  return out;
}

// ── The sheet ────────────────────────────────────────────────────
/** One tank's part: feeding, daily checks, then the optional extras. [{ icon, title, lines, grid?, fish? }] */
function aqSitterTankSections(tank, sh, feeds) {
  const s = _aqSitter(tank), out = [];
  sh = sh || _aqSitterShared([tank]);
  const f = aqSitterFeeding(tank, aqSitterDays(sh.from, sh.to), sh.plan, feeds);
  out.push({ icon: '🍤', title: 'Feeding', lines: f.lines, grid: f.grid });
  const checks = aqSitterChecks(tank);
  if (checks.length) out.push({ icon: '👀', title: 'Quick look each day', lines: checks });
  if (s.fish && (tank.fish || []).length) {
    const fish = (tank.fish || []).map(x => {
      const qty = Number(x.qty) || 1, sp = aqMatchSpecies(x.name);
      const text = qty === 1 && x.nick ? `${x.nick} (${x.name})`
        : `${qty} × ${x.name}${x.nick ? ` "${x.nick}"` : ''}${(x.names || []).length ? ` — ${x.names.join(', ')}` : ''}`;
      return { text, art: sp ? aqSpeciesArt(sp, x.variant) : null, emoji: /shrimp/i.test(x.name) ? '🦐' : /snail/i.test(x.name) ? '🐌' : /crab/i.test(x.name) ? '🦀' : '🐟' };
    });
    out.push({ icon: '🐟', title: 'Who lives here', lines: fish.map(x => x.text), fish });
  }
  const jobs = aqTaskList(tank).filter(t => (s.jobs || []).includes(t.id)).map(t => `${t.label}${t.freqDays ? ` (every ${t.freqDays === 1 ? 'day' : t.freqDays + ' days'})` : ''}`);
  if (jobs.length) out.push({ icon: '✅', title: 'Jobs while I\'m away', lines: jobs });
  return out;
}

/** Everything the sheet says, in order. Several tanks: a heading ({ head: true }) before each tank's part. */
function aqSitterSheetSections(tanks, feedsMap) {
  tanks = (tanks || []).filter(Boolean);
  const sh = _aqSitterShared(tanks), feeds = id => (feedsMap || _aqSitFeeds)[id] || [];
  const parts = tanks.length > 1
    ? tanks.flatMap((t, i) => [{ head: true, title: `${aqTankIcon(t)} ${t.name || 'Tank'}`, n: i + 1, of: tanks.length, lines: [] }, ...aqSitterTankSections(t, sh, feeds(t.id))])
    : tanks.flatMap(t => aqSitterTankSections(t, sh, feeds(t.id)));
  const shared = _aqSitterSharedSections(tanks, sh);
  return [...parts, ...(tanks.length > 1 && shared.length ? [{ head: true, shared: true, title: '🏠 For every tank', lines: [] }] : []), ...shared];
}
/** One tank's whole sheet. */
function aqSitterSections(tank) { return aqSitterSheetSections([tank]); }

function _aqSitterHeader(tanks) {
  tanks = Array.isArray(tanks) ? tanks : [tanks];
  const sh = _aqSitterShared(tanks), days = aqSitterDays(sh.from, sh.to);
  const title = tanks.length === 1 ? `${aqTankIcon(tanks[0])} ${tanks[0].name || 'My tank'}` : tanks.map(t => `${aqTankIcon(t)} ${t.name || 'Tank'}`).join('  ');
  const when = days.length ? `${_aqSitLong(days[0])} – ${_aqSitLong(days[days.length - 1])}` : '';
  return { title, sub: when ? `Fish-sitter notes · ${when}` : 'Fish-sitter notes' };
}

/** The sheet as plain text, for a message. */
function aqSitterText(tanks, feedsMap) {
  tanks = Array.isArray(tanks) ? tanks : [tanks];
  const h = _aqSitterHeader(tanks);
  return [`${h.title} — ${h.sub}`, '', ...aqSitterSheetSections(tanks, feedsMap).flatMap(sec => sec.head
    ? [`━━ ${sec.title} ━━`, '']
    : [`${sec.icon} ${sec.title}`, ...sec.lines.map(l => `• ${l}`),
      ...(sec.grid || []).map(c => `   ${_aqSitDay(c.key)}: ${c.text.replace(/\n/g, ' · ')}`),
      ...(sec.contacts || []).map(c => `☎️ ${c}`), ''])]
    .join('\n').trim() + '\n\nThank you for looking after them! 🫧';
}

// ── Your saved sheet ─────────────────────────────────────────────
/**
 * The sheet you made last (or the one `ids` are on): { ids, from, to, current }. Kept in the app
 * until its last day (current), then offered as "Same as last time" when you make the next one.
 */
function aqSitterSaved(ids, today) {
  today = today || AQ_HOST.todayKey();
  const made = AQ_STATE.tanks.filter(t => _aqSitter(t).made && _aqSitter(t).to);
  if (!made.length) return null;
  const pick = (ids || []).length ? made.filter(t => ids.includes(t.id)) : made;
  if (!pick.length) return null;
  const to = pick.map(t => _aqSitter(t).to).sort().pop();
  const tanks = made.filter(t => _aqSitter(t).to === to);
  const sh = _aqSitterShared(tanks);
  return { ids: tanks.map(t => t.id), from: sh.from, to, current: to >= today };
}

// ── The steps ────────────────────────────────────────────────────
const _aqSit = { ids: [], step: 0, extras: false, preview: null, day: null, again: null };   // again: 'same' | 'fresh' while asking how to start
let _aqSitFeeds = {};   // tankId → recent feed entries

function _aqSitSteps() { return [...(AQ_STATE.tanks.length > 1 ? ['tanks'] : []), 'dates', 'plan', 'feed', 'checks', 'call', 'preview']; }
const AQ_SIT_STEP_TITLE = { tanks: 'Which tanks?', dates: 'How long?', plan: 'How should they feed?', feed: 'Feeding', checks: 'A quick look each day', call: 'Call me if…', preview: 'Preview' };
const _aqSitterTanks = () => AQ_STATE.tanks.filter(t => _aqSit.ids.includes(t.id));

/** ids: start with these tanks (from inside a tank). From the Fish Room nothing is picked yet. */
function aqOpenSitterSheet(ids) {
  const all = AQ_STATE.tanks.map(t => t.id);
  _aqSit.ids = (ids || []).filter(id => all.includes(id));
  if (all.length === 1) _aqSit.ids = all;
  _aqSit.extras = false; _aqSit.preview = null; _aqSit.day = null; _aqSit.again = null;
  const saved = aqSitterSaved(_aqSit.ids);
  const steps = () => _aqSitSteps();
  if (saved && saved.current) {
    // Still in use: straight to it, ready to share or change
    _aqSit.ids = saved.ids; _aqSit.step = steps().indexOf('preview');
  } else if (saved) {
    // Made one before: same as last time, or start from scratch?
    _aqSit.ids = saved.ids; _aqSit.again = 'same'; _aqSit.step = 0;
  } else if (_aqSit.ids.length) _aqSit.step = steps().indexOf('dates');
  else {
    // From the Fish Room: the tanks you were last making a sheet for are already picked
    _aqSit.ids = AQ_STATE.tanks.filter(t => Object.keys(_aqSitter(t)).length).map(t => t.id);
    _aqSit.step = 0;
  }
  _aqOpenSheet('aquarium-sitter', '📋 Fish-sitter sheet');
  _aqSitLoadFeeds();
  if (!_aqSit.again) _aqSitPrefillDates();
  aqRenderSitterSheet(true);
}

/** "Start a new sheet" from the saved one. */
function aqSitterStartAgain() { _aqSit.again = 'same'; _aqSit.preview = null; aqRenderSitterSheet(true); }
function aqSitterAgainPick(v) { _aqSit.again = v; aqRenderSitterSheet(true); }
/** Same as last time: keep everything but the dates (and the day-by-day changes made for them). From scratch: clear it all. */
async function aqSitterAgainGo() {
  const how = _aqSit.again, tanks = _aqSitterTanks();
  const patch = how === 'fresh' ? { sitter: AQ_HOST.deleteField() }
    : { 'sitter.plan': _aqSitterShared(tanks).plan, 'sitter.made': AQ_HOST.deleteField(), 'sitter.from': AQ_HOST.deleteField(), 'sitter.to': AQ_HOST.deleteField(), 'sitter.dayEdits': AQ_HOST.deleteField() };
  try { await _aqSitTrack(Promise.all(tanks.map(t => aqUpdateTank(t.id, patch)))); }
  catch (e) { AQ_HOST.toast('⚠️ Could not save'); return; }
  _aqSit.again = null; _aqSit.preview = null;
  if (how === 'fresh' && AQ_STATE.tanks.length > 1) { _aqSit.ids = []; _aqSit.step = 0; }
  else { _aqSit.step = _aqSitSteps().indexOf('dates'); _aqSitPrefillDates(); }
  aqRenderSitterSheet(true);
}

/** Your recent feeds for each tank on the sheet (once each). */
function _aqSitLoadFeeds() {
  _aqSit.ids.filter(id => !_aqSitFeeds[id]).forEach(id => {
    _aqSitFeeds[id] = [];
    _aqRef(id).collection('activity').orderBy('at', 'desc').limit(150).get()
      .then(snap => { _aqSitFeeds[id] = snap.docs.map(d => d.data()).filter(e => e.kind === 'feed'); aqRenderSitterSheet(); })
      .catch(() => {});
  });
}

/** Dates: last time's if they're still ahead, else holiday mode's. */
function _aqSitPrefillDates() {
  const tanks = _aqSitterTanks(); if (!tanks.length) return;
  const sh = _aqSitterShared(tanks), today = AQ_HOST.todayKey();
  if (sh.to && sh.to >= today) return;
  const away = AQ_STATE.tanks.map(aqAway).find(Boolean);
  if (away) aqSitterSetShared({ from: today, to: away });
}

function aqSitterPickTank(id) {
  _aqSit.ids = _aqSit.ids.includes(id) ? _aqSit.ids.filter(x => x !== id) : [..._aqSit.ids, id];
  aqRenderSitterSheet(true);
}

function aqSitterGo(delta) {
  _aqSitterFlush();
  if (_aqSit.day) aqSitterDaySave();   // keep a day you were changing when moving on
  const steps = _aqSitSteps(), cur = steps[_aqSit.step];
  if (delta > 0 && cur === 'tanks' && !_aqSit.ids.length) { AQ_HOST.toast('Pick the tanks they\'re looking after'); return; }
  if (delta > 0 && cur === 'tanks') { _aqSitLoadFeeds(); _aqSitPrefillDates(); }
  if (delta > 0 && cur === 'dates') {
    const sh = _aqSitterShared(_aqSitterTanks());
    if (!aqSitterDays(sh.from, sh.to).length) { AQ_HOST.toast('Pick the first and last day they\'re looking after them'); return; }
  }
  _aqSit.step = Math.max(0, Math.min(steps.length - 1, _aqSit.step + delta));
  if (steps[_aqSit.step] === 'preview') { _aqSit.preview = null; _aqSitMarkMade(); }
  aqRenderSitterSheet(true);
  const sheet = document.getElementById('aq-sitter-sheet'); if (sheet) sheet.scrollIntoView({ block: 'start' });
}
/** Reaching the preview saves the sheet in the app until its last day. */
function _aqSitMarkMade() { if (!_aqSitterShared(_aqSitterTanks()).made) aqSitterSetShared({ made: AQ_HOST.todayKey() }); }
/** Changing a saved sheet: straight back to it from any step. */
function aqSitterBackToSheet() {
  _aqSitterFlush(); if (_aqSit.day) aqSitterDaySave();
  const sh = _aqSitterShared(_aqSitterTanks());
  if (!aqSitterDays(sh.from, sh.to).length) { AQ_HOST.toast('Pick the first and last day they\'re looking after them'); return; }
  _aqSit.step = _aqSitSteps().indexOf('preview'); _aqSit.preview = null;
  aqRenderSitterSheet(true);
}
function aqSitterJump(step) { _aqSitterFlush(); if (_aqSit.day) aqSitterDaySave(); const i = _aqSitSteps().indexOf(step); if (i >= 0) { _aqSit.step = i; aqRenderSitterSheet(true); } }
function aqSitterToggleExtras() { _aqSit.extras = !_aqSit.extras; aqRenderSitterSheet(true); }

// A save (e.g. leaving a text box) can redraw the sheet between pressing and releasing a
// button, losing the tap: while a press is down, redraws wait until just after the click.
let _aqSitHold = false, _aqSitPending = false;
document.addEventListener('pointerdown', e => { if (e.target && e.target.closest && e.target.closest('#aq-sitter-sheet')) _aqSitHold = true; }, true);
['pointerup', 'pointercancel'].forEach(ev => document.addEventListener(ev, () => {
  if (!_aqSitHold) return;
  setTimeout(() => { _aqSitHold = false; if (_aqSitPending) { _aqSitPending = false; aqRenderSitterSheet(); } }, 0);
}, true));

function aqRenderSitterSheet(force) {
  const el = document.getElementById('aq-sitter-sheet');
  if (!el) return;
  if (!force && _aqSitHold) { _aqSitPending = true; return; }
  const a = document.activeElement;
  const typing = a && el.contains(a) && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && /^(text|tel|)$/.test(a.type)));
  if (!force && typing) return;   // don't reset what's being typed
  const steps = _aqSitSteps(), step = steps[Math.min(_aqSit.step, steps.length - 1)];
  if (step === 'preview' && !force && _aqSit.preview) return;
  const tanks = _aqSitterTanks(), many = tanks.length > 1, sh = _aqSitterShared(tanks);
  const chip = (on, call, label) => `<button class="aq-chip${on ? ' active' : ''}" aria-pressed="${!!on}" onclick="${call}">${aqEsc(label)}</button>`;
  const q = v => JSON.stringify(v).replace(/"/g, '&quot;');
  const tankHead = t => many ? `<div class="aq-sitter-tank">${aqEsc(aqTankIcon(t))} ${aqEsc(t.name || 'Tank')}</div>` : '';
  // Every choice is a row you tap: a round radio for one-of, a tick box for any-of
  const tick = (on, call, label, sub) => `<button type="button" class="aq-sit-opt${on ? ' on' : ''}" role="checkbox" aria-checked="${!!on}" onclick="${call}">
      <span class="aq-sit-mark" aria-hidden="true"></span><span class="aq-sit-opt-txt">${aqEsc(label)}${sub ? `<small>${aqEsc(sub)}</small>` : ''}</span></button>`;
  const ownRows = (text, tankId, key) => String(text || '').split('\n').map(l => l.trim()).filter(Boolean).map((l, i) => `
      <div class="aq-sit-opt on aq-sit-own"><span class="aq-sit-mark" aria-hidden="true"></span><span class="aq-sit-opt-txt">${aqEsc(l)}</span>
        <button type="button" class="aq-sit-x" onclick="aqSitterRemoveLine('${tankId}', '${key}', ${i})" aria-label="Remove ${aqEsc(l)}">✕</button></div>`).join('');
  const addRow = (tankId, key, ph) => { const id = `aq-sit-add-${key}-${tankId || 'all'}`; return `
      <div class="aq-sit-add"><input type="text" id="${id}" class="aq-sitter-in" placeholder="${aqEsc(ph)}" onkeydown="if(event.key==='Enter'){event.preventDefault();this.blur();}" onchange="aqSitterAddLine('${tankId}', '${key}', '${id}')">
        <button type="button" class="aq-btn-ghost" onclick="aqSitterAddLine('${tankId}', '${key}', '${id}')">＋ Add</button></div>`; };
  let body = '';

  if (_aqSit.again) {
    const last = aqSitterSaved(_aqSit.ids), when = last && last.from ? `${_aqSitLong(last.from)} – ${_aqSitLong(last.to)}` : '';
    const opt = (id, title, desc) => `
        <button type="button" class="aq-sit-opt aq-sit-radio${_aqSit.again === id ? ' on' : ''}" role="radio" aria-checked="${_aqSit.again === id}" onclick="aqSitterAgainPick('${id}')">
          <span class="aq-sit-mark" aria-hidden="true"></span><span class="aq-sit-opt-txt"><b>${title}</b><small>${desc}</small></span></button>`;
    el.innerHTML = `
      <div class="aq-sit-title">New fish-sitter sheet</div>
      <div class="aq-hint" style="margin-top:0">${when ? `Your last sheet was for ${aqEsc(when)}${many ? ` (${aqEsc(tanks.map(t => t.name || 'Tank').join(', '))})` : ''}.` : 'You\'ve made a sheet before.'}</div>
      <div class="aq-sit-opts" role="radiogroup" aria-label="How to start">
        ${opt('same', 'Same as last time', 'Keeps the tanks, how they feed, the daily checks, call me if, contacts and notes. You just pick the new dates.')}
        ${opt('fresh', 'Start from scratch', 'A blank sheet. Everything from last time is cleared.')}
      </div>
      <div class="aq-sit-nav"><button class="aq-btn-primary" onclick="aqSitterAgainGo()">Next</button></div>`;
    return;
  }

  if (step === 'tanks') {
    body = `
      <div class="aq-hint" style="margin-top:0">Pick the tanks they'll be looking after.</div>
      <div class="aq-chips aq-sitter-tanks">${AQ_STATE.tanks.map(t => chip(_aqSit.ids.includes(t.id), `aqSitterPickTank('${t.id}')`, `${aqTankIcon(t)} ${t.name || 'Tank'}`)).join('')}</div>`;
  } else if (step === 'dates') {
    const days = aqSitterDays(sh.from, sh.to), away = AQ_STATE.tanks.map(aqAway).find(Boolean);
    body = `
      <div class="aq-row aq-sit-dates">
        <label><span class="aq-form-label">First day</span><input type="date" class="aq-sitter-in" value="${aqEsc(sh.from)}" onchange="aqSitterSetShared({ from: this.value })"></label>
        <label><span class="aq-form-label">Last day</span><input type="date" class="aq-sitter-in" value="${aqEsc(sh.to)}" min="${aqEsc(sh.from)}" onchange="aqSitterSetShared({ to: this.value })"></label>
      </div>
      <div class="aq-feed-line">${days.length ? `That's <b>${days.length} day${days.length === 1 ? '' : 's'}</b>, ${aqEsc(_aqSitLong(days[0]))} to ${aqEsc(_aqSitLong(days[days.length - 1]))}.` : 'The days someone is popping in to look after them.'}</div>
      ${away && sh.to !== away ? `<button class="aq-link-btn" onclick="aqSitterSetShared({ from: AQ_HOST.todayKey(), to: '${away}' })">Use your holiday dates (until ${aqEsc(_aqDayTxt(away))})</button>` : ''}`;
  } else if (step === 'plan') {
    body = `
      <div class="aq-hint" style="margin-top:0">Pick how they'll feed. You'll see each day on the next step.</div>
      <div class="aq-sit-opts" role="radiogroup" aria-label="How should they feed?">${AQ_SIT_PLANS.map(([id, l, d, tip]) => `
        <button type="button" class="aq-sit-opt aq-sit-radio${sh.plan === id ? ' on' : ''}" role="radio" aria-checked="${sh.plan === id}" onclick="aqSitterPlan('${id}')">
          <span class="aq-sit-mark" aria-hidden="true"></span>
          <span class="aq-sit-opt-txt"><b>${aqEsc(l)}</b><small>${aqEsc(d)}</small>${tip ? `<span class="aq-sit-tip">💡 ${aqEsc(tip)}</span>` : ''}</span>
        </button>`).join('')}</div>`;
  } else if (step === 'feed') {
    const days = aqSitterDays(sh.from, sh.to), plan = (AQ_SIT_PLANS.find(p => p[0] === sh.plan) || AQ_SIT_PLANS[0])[0];
    const fromLogs = tanks.some(t => aqSitterRotation(t, _aqSitFeeds[t.id] || []).fromLogs);
    body = `
      <div class="aq-sit-found">✨ ${fromLogs ? 'We\'ve recommended foods for each day from your recent feeding logs.' : 'No feeds logged lately, so each day takes turns with your foods.'} Tap a day to change it if you need to.</div>
      <div class="aq-sit-planline">${aqEsc((AQ_SIT_PLANS.find(p => p[0] === plan) || [])[1] || '')} · <button class="aq-link-btn" onclick="aqSitterJump('plan')">Change</button></div>
      ${plan === 'box' ? '<div class="aq-hint">What to put in each day\'s compartment. The sheet just tells them to tip it in.</div>' : ''}
      ${tanks.map(t => {
        const cells = aqSitterFeedPlan(t, days, plan, _aqSitFeeds[t.id] || []);
        return `${tankHead(t)}
        ${!aqFoods(t).length ? '<div class="aq-hint">Add your foods in 🧺 Supplies and they show here.</div>' : ''}
        <div class="aq-sit-days">${cells.map(c => _aqSit.day && _aqSit.day.tankId === t.id && _aqSit.day.key === c.key ? _aqSitDayEditorHtml(t, c, plan) : `
          <button type="button" class="aq-sit-day${c.none ? ' none' : ''}" onclick="aqSitterDayOpen('${t.id}', '${c.key}')" aria-label="Change ${aqEsc(_aqSitLong(c.key))}">
            <span class="aq-sit-day-head"><b>${aqEsc(_aqSitDay(c.key))}</b>${c.edited ? '<span class="aq-sit-changed">Changed</span>' : ''}<span class="aq-sit-day-go" aria-hidden="true">›</span></span>
            ${aqSitterDayRows(t, c, plan).map(r => `<span class="aq-sit-day-row${r.none ? ' none' : ''}">${r.label ? `<span class="aq-sit-when">${r.label === 'Morning' ? '☀️' : r.label === 'Evening' ? '🌙' : ''} ${aqEsc(r.label)}</span>` : ''}<span>${aqEsc(r.text)}</span></span>`).join('')}
          </button>`).join('')}</div>
        ${cells.some(c => c.edited) ? `<button class="aq-link-btn aq-sit-resetall" onclick="aqSitterDayResetAll('${t.id}')">↺ Use the recommendation for every day</button>` : ''}`;
      }).join('')}`;
  } else if (step === 'checks') {
    body = `
      <div class="aq-hint" style="margin-top:0">A glance when they feed, made from each tank's equipment. Tap to leave anything off.</div>
      ${tanks.map(t => {
        const s = _aqSitter(t), off = s.checksOff || [], light = s.light || {};
        return `${tankHead(t)}
        <div class="aq-sit-opts">${aqSitterChecksFor(t).map(c => `${tick(!off.includes(c.id), `aqSitterToggle('${t.id}', 'checksOff', '${c.id}')`, c.text(t))}
          ${c.id === 'light' && !off.includes('light') ? `
          <div class="aq-sit-light">
            <div class="aq-seg">${[['timer', 'On a timer'], ['manual', 'They switch them']].map(([m, l]) => `<button class="${(light.mode || 'timer') === m ? 'active' : ''}" onclick="aqSitterSet('${t.id}', 'light', ${q({ ...light, mode: m })})">${l}</button>`).join('')}</div>
            ${light.mode === 'manual' ? `<div class="aq-row"><label><span class="aq-form-label">On at</span><input type="time" class="aq-sitter-in" value="${aqEsc(_aqSitTime(light.on) || '09:00')}" onchange="aqSitterLight('${t.id}', 'on', this.value)"></label>
              <label><span class="aq-form-label">Off at</span><input type="time" class="aq-sitter-in" value="${aqEsc(_aqSitTime(light.off) || '21:00')}" onchange="aqSitterLight('${t.id}', 'off', this.value)"></label></div>` : ''}
          </div>` : ''}`).join('')}
          ${ownRows(s.checksExtra, t.id, 'checksExtra')}
        </div>
        ${addRow(t.id, 'checksExtra', 'Anything else to glance at?')}`;
      }).join('')}
      <button class="aq-sit-extras-btn" onclick="aqSitterToggleExtras()" aria-expanded="${_aqSit.extras}">
        <span>➕ Optional extras</span><span>${_aqSit.extras ? 'Hide ▴' : 'Jobs, who lives here ▾'}</span>
      </button>
      ${_aqSit.extras ? tanks.map(t => {
        const s = _aqSitter(t), tasks = aqTaskList(t).filter(x => !x.hidden);
        return `${tankHead(t)}
        <div class="aq-sit-opts">${tick(!!s.fish, `aqSitterSet('${t.id}', 'fish', ${!s.fish}).then(() => aqRenderSitterSheet(true))`, '🐟 List who lives here', (t.fish || []).length ? '' : 'None added yet')}</div>
        ${tasks.length ? `<div class="aq-form-label">✅ Jobs for them to do</div><div class="aq-sit-opts">${tasks.map(x => tick((s.jobs || []).includes(x.id), `aqSitterToggle('${t.id}', 'jobs', '${x.id}')`, `${x.icon || ''} ${x.label}`.trim())).join('')}</div>` : ''}`;
      }).join('') : ''}`;
  } else if (step === 'call') {
    body = `
      <div class="aq-hint" style="margin-top:0">When they should get in touch. Tap to leave any off.</div>
      <div class="aq-sit-opts">${_aqSitCallFor(tanks).map(([id, l]) => tick(!sh.callOff.includes(id), `aqSitterCallToggle('${id}')`, l)).join('')}
        ${ownRows(sh.callExtra, '', 'callExtra')}</div>
      ${addRow('', 'callExtra', 'Anything else?')}
      <div class="aq-form-label">📞 Who to call</div>
      <div class="aq-row aq-sitter-contact">
        <input type="text" class="aq-sitter-in" placeholder="Name" value="${aqEsc(sh.contactName)}" onchange="aqSitterSetShared({ contactName: this.value })" aria-label="Contact name">
        <input type="text" inputmode="tel" class="aq-sitter-in" placeholder="Phone" value="${aqEsc(sh.contactPhone)}" onchange="aqSitterSetShared({ contactPhone: this.value })" aria-label="Contact phone">
      </div>
      <div class="aq-row aq-sitter-contact">
        <input type="text" class="aq-sitter-in" placeholder="Back-up (optional)" value="${aqEsc(sh.contact2Name)}" onchange="aqSitterSetShared({ contact2Name: this.value })" aria-label="Back-up contact name">
        <input type="text" inputmode="tel" class="aq-sitter-in" placeholder="Phone" value="${aqEsc(sh.contact2Phone)}" onchange="aqSitterSetShared({ contact2Phone: this.value })" aria-label="Back-up contact phone">
      </div>
      <div class="aq-form-label">📝 Notes <span class="aq-opt">(optional)</span></div>
      <textarea class="aq-sitter-in" rows="3" placeholder="Where the food is, where the spare key is…" onchange="aqSitterSetShared({ notes: this.value })">${aqEsc(sh.notes)}</textarea>`;
  } else if (step === 'preview') {
    body = `
      <div class="aq-sit-saved">✅ Saved in the app until ${aqEsc(sh.to ? _aqSitLong(sh.to) : 'the last day')}. Open 📋 Sitter sheet any time to share it again or make changes.</div>
      <div class="aq-sit-preview" id="aq-sit-preview">${_aqSit.preview ? `<img src="${_aqSit.preview}" alt="Your fish-sitter sheet">` : '<div class="aq-loading">Making your sheet…</div>'}</div>
      <div class="aq-sitter-btns">
        <button class="aq-btn-primary" onclick="aqShareSitterPicture()">🖼 Share as picture</button>
        <button class="aq-btn-ghost" onclick="aqShareSitterText()">💬 Share as text</button>
      </div>
      <div class="aq-sit-edit"><span>Make changes:</span>${steps.filter(x => x !== 'preview').map(x => `<button class="aq-link-btn" onclick="aqSitterJump('${x}')">${AQ_SIT_STEP_TITLE[x].replace('…', '')}</button>`).join('')}</div>
      <button class="aq-link-btn aq-sit-new" onclick="aqSitterStartAgain()">＋ Start a new sheet</button>`;
    if (!_aqSit.preview) _aqSitMakePreview();
  }

  const i = steps.indexOf(step);
  el.innerHTML = `
    <div class="aq-sit-progress" aria-label="Step ${i + 1} of ${steps.length}">${steps.map((x, j) => `<span class="${j < i ? 'done' : j === i ? 'on' : ''}"></span>`).join('')}</div>
    <div class="aq-sit-title">${aqEsc(AQ_SIT_STEP_TITLE[step])}</div>
    ${body}
    ${step === 'preview' ? `<button class="aq-link-btn aq-sit-back" onclick="aqSitterGo(-1)">‹ Back</button>` : `
    <div class="aq-sit-nav">
      ${i > 0 ? '<button class="aq-btn-ghost" onclick="aqSitterGo(-1)">‹ Back</button>' : ''}
      <button class="aq-btn-primary" onclick="aqSitterGo(1)"${step === 'tanks' && !_aqSit.ids.length ? ' disabled' : ''}>${steps[i + 1] === 'preview' ? (sh.made ? 'Done' : 'Preview') : 'Next'}</button>
    </div>
    ${sh.made && steps[i + 1] !== 'preview' && _aqSit.ids.length ? '<button class="aq-link-btn aq-sit-back" onclick="aqSitterBackToSheet()">✓ Done, back to the sheet</button>' : ''}`}`;
}

const _aqSitTime = v => /^\d\d:\d\d$/.test(v || '') ? v : '';
const _aqSitClock = v => { const [h, m] = v.split(':').map(Number); const hh = h % 12 || 12; return `${hh}${m ? ':' + String(m).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}`; };
function aqSitterLight(tankId, key, v) {
  const t = aqTankById(tankId); if (!t || !v) return;
  const light = { ...(_aqSitter(t).light || {}), mode: 'manual', [key]: _aqSitClock(v) };
  aqSitterSet(tankId, 'light', light);
}

const _aqSitSaving = new Set();   // saves still on their way (the preview waits for them)
const _aqSitTrack = pr => { _aqSitSaving.add(pr); pr.finally(() => _aqSitSaving.delete(pr)); return pr; };

async function _aqSitMakePreview() {
  await Promise.all([..._aqSitSaving]).catch(() => {});
  await new Promise(r => setTimeout(r, 40));   // and for the tanks to refresh with them
  const tanks = _aqSitterTanks(); if (!tanks.length) return;
  try {
    const c = await aqSitterCanvas(tanks);
    _aqSit.preview = c.toDataURL('image/png');
    const box = document.getElementById('aq-sit-preview');
    if (box) box.innerHTML = `<img src="${_aqSit.preview}" alt="Your fish-sitter sheet">`;
  } catch (e) { console.warn('sitter preview:', e); }
}

// ── Changing one day ─────────────────────────────────────────────
// A draft while you change a day: _aqSit.day = { tankId, key, feeds: [{ label, foods, amt }], text (null = pick foods), dirty }
const _aqSitPlanNow = () => _aqSitterShared(_aqSitterTanks()).plan;
const _aqSitDaysNow = () => { const sh = _aqSitterShared(_aqSitterTanks()); return aqSitterDays(sh.from, sh.to); };
const _aqSitCellOf = (tank, key, sitter) => aqSitterFeedPlan(sitter ? { ...tank, sitter } : tank, _aqSitDaysNow(), _aqSitPlanNow(), _aqSitFeeds[tank.id] || []).find(c => c.key === key);

function aqSitterPlan(id) {
  if (_aqSitterShared(_aqSitterTanks()).plan === id) return;
  aqSitterSetShared({ plan: id }).then(() => aqRenderSitterSheet(true));
}

function aqSitterDayOpen(tankId, key) {
  if (_aqSit.day) aqSitterDaySave();
  const tank = aqTankById(tankId), c = tank && _aqSitCellOf(tank, key); if (!c) return;
  const twice = _aqSitPlanNow() !== 'alt' && aqFeedTarget(tank) === 2;
  let feeds = (c.feeds || []).map(f => ({ label: f.label || null, foods: [...(f.foods || [])], amt: { ...(f.amt || {}) } }));
  if (!feeds.length) feeds = twice ? [{ label: 'Morning', foods: [], amt: {} }, { label: 'Evening', foods: [], amt: {} }] : [{ label: null, foods: [], amt: {} }];
  _aqSit.day = { tankId, key, feeds, text: c.own != null ? c.own : null, edited: !!c.edited, dirty: false };
  aqRenderSitterSheet(true);
}

function _aqSitDayEditorHtml(tank, cell, plan) {
  const d = _aqSit.day, box = plan === 'box';
  const foods = aqFoods(tank).filter(f => !box || aqFoodType(f) === 'dry' || d.feeds.some(x => x.foods.includes(f)));
  const chip = (on, call, label) => `<button type="button" class="aq-chip${on ? ' active' : ''}" aria-pressed="${!!on}" onclick="${call}">${aqEsc(label)}</button>`;
  const feedHtml = (f, i) => `
    ${d.feeds.length > 1 ? `<div class="aq-sit-when-head">${f.label === 'Morning' ? '☀️' : f.label === 'Evening' ? '🌙' : ''} ${aqEsc(f.label || '')}</div>` : ''}
    <div class="aq-chips">${foods.map(x => chip(f.foods.includes(x), `aqSitterDayFood(${i}, ${aqEsc(JSON.stringify(x))})`, x)).join('')}</div>
    ${!f.foods.length ? `<div class="aq-hint aq-sit-nofood">No food${d.feeds.length > 1 ? ' this time' : ' this day'}. Tap a food to add it.</div>` : f.foods.map(x => {
      const usual = aqFoodAmount(x, tank), other = Object.prototype.hasOwnProperty.call(f.amt, x);
      const input = `<input type="text" class="aq-sitter-in aq-sit-amt-in" maxlength="80" placeholder="Amount${usual ? '' : ' (optional)'}" value="${aqEsc(other ? f.amt[x] : '')}" oninput="aqSitterDayAmtText(${i}, ${aqEsc(JSON.stringify(x))}, this.value)" aria-label="Amount of ${aqEsc(x)}">`;
      return `<div class="aq-sit-amt"><div class="aq-sit-amt-name">${aqEsc(x)}</div>
        ${usual ? `<div class="aq-seg aq-sit-amt-seg">
          <button type="button" class="${other ? '' : 'active'}" onclick="aqSitterDayAmt(${i}, ${aqEsc(JSON.stringify(x))}, false)">Usual · ${aqEsc(usual)}</button>
          <button type="button" class="${other ? 'active' : ''}" onclick="aqSitterDayAmt(${i}, ${aqEsc(JSON.stringify(x))}, true)">Other amount</button></div>
          ${other ? input : ''}` : input}</div>`;
    }).join('')}`;
  return `<div class="aq-sit-dayedit" id="aq-sit-dayedit">
    <div class="aq-sit-day-head"><b>${aqEsc(_aqSitLong(cell.key))}</b>${cell.fast ? '<span class="aq-sit-changed">Fast day</span>' : ''}</div>
    ${d.text != null ? `
      <textarea class="aq-sitter-in aq-sit-day-text" id="aq-sit-day-text" rows="3" maxlength="300" placeholder="What should they do this day?" oninput="aqSitterDayText(this.value);this.style.height='auto';this.style.height=this.scrollHeight+'px'">${aqEsc(d.text)}</textarea>
      <button type="button" class="aq-link-btn" onclick="aqSitterDayWrite(false)">Pick foods instead</button>`
    : `${d.feeds.map(feedHtml).join('')}
      ${box ? '<div class="aq-hint">Only dry food goes in a pill box.</div>' : ''}
      <button type="button" class="aq-link-btn" onclick="aqSitterDayWrite(true)">✍️ Write it myself instead</button>`}
    <div class="aq-hint">This only changes the sitter sheet. Amounts in 🧺 Supplies stay as they are.</div>
    <div class="aq-sit-edit-btns">
      <button type="button" class="aq-btn-primary" onclick="aqSitterDaySave()">Done</button>
      <button type="button" class="aq-btn-ghost" onclick="aqSitterDayCancel()">Cancel</button>
    </div>
    ${d.edited ? `<button type="button" class="aq-link-btn" onclick="aqSitterDayReset()">↺ Use the recommendation</button>` : ''}
  </div>`;
}

function aqSitterDayFood(i, food) {
  const f = _aqSit.day && _aqSit.day.feeds[i]; if (!f) return;
  f.foods = f.foods.includes(food) ? f.foods.filter(x => x !== food) : [...f.foods, food];
  _aqSit.day.dirty = true; aqRenderSitterSheet(true);
}
function aqSitterDayAmt(i, food, other) {
  const f = _aqSit.day && _aqSit.day.feeds[i]; if (!f) return;
  if (other) { if (!Object.prototype.hasOwnProperty.call(f.amt, food)) f.amt[food] = ''; } else delete f.amt[food];
  _aqSit.day.dirty = true; aqRenderSitterSheet(true);
  if (other) setTimeout(() => { const el = [...document.querySelectorAll('.aq-sit-amt-in')].find(x => x.getAttribute('aria-label') === `Amount of ${food}`); if (el) el.focus(); }, 30);
}
function aqSitterDayAmtText(i, food, v) {
  const f = _aqSit.day && _aqSit.day.feeds[i]; if (!f) return;
  f.amt[food] = v; _aqSit.day.dirty = true;
}
function aqSitterDayWrite(on) {
  const d = _aqSit.day; if (!d) return;
  const tank = aqTankById(d.tankId);
  if (on && d.text == null) {
    const c = _aqSitCellText(tank, { key: d.key, feeds: d.feeds, none: d.feeds.every(f => !f.foods.length) }, _aqSitPlanNow());
    d.text = _aqSitPlanNow() === 'box' ? c.box || '' : c.text;
  } else if (!on) d.text = null;
  d.dirty = true; aqRenderSitterSheet(true);
  if (on) setTimeout(() => { const el = document.getElementById('aq-sit-day-text'); if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; el.focus(); } }, 30);
}
function aqSitterDayText(v) { if (_aqSit.day) { _aqSit.day.text = v; _aqSit.day.dirty = true; } }
function aqSitterDayCancel() { _aqSit.day = null; aqRenderSitterSheet(true); }

function _aqSitSaveDay(tank, key, edit) {
  const plan = _aqSitPlanNow(), s = _aqSitter(tank);
  const all = { ...((s.dayEdits || {})[plan] || {}) };
  delete all[key];
  if (edit) {
    // The same as what's recommended: nothing to keep
    const rec = _aqSitCellOf(tank, key, { ...s, dayEdits: {} });
    const mine = _aqSitCellOf(tank, key, { ...s, dayEdits: { [plan]: { [key]: edit } } });
    const sig = c => c && JSON.stringify(aqSitterDayRows(tank, c, plan));
    if (sig(rec) !== sig(mine)) all[key] = edit;
  }
  return aqSitterSet(tank.id, 'dayEdits', { ...(s.dayEdits || {}), [plan]: all });
}
function aqSitterDaySave() {
  const d = _aqSit.day; _aqSit.day = null;
  const tank = d && aqTankById(d.tankId);
  if (!tank || !d.dirty) { aqRenderSitterSheet(true); return Promise.resolve(); }
  const edit = d.text != null
    ? (String(d.text).trim() ? { text: String(d.text).trim() } : null)
    : { feeds: d.feeds.map(f => ({ label: f.label || null, foods: f.foods,
        amt: Object.fromEntries(Object.entries(f.amt).filter(([k]) => f.foods.includes(k)).map(([k, v]) => [k, String(v).trim()])) })) };
  return _aqSitSaveDay(tank, d.key, edit).then(() => aqRenderSitterSheet(true));
}
function aqSitterDayReset() {
  const d = _aqSit.day; _aqSit.day = null;
  const tank = d && aqTankById(d.tankId); if (!tank) return;
  _aqSitSaveDay(tank, d.key, null).then(() => aqRenderSitterSheet(true));
}
function aqSitterDayResetAll(tankId) {
  const tank = aqTankById(tankId); if (!tank) return;
  _aqSit.day = null;
  const s = _aqSitter(tank);
  aqSitterSet(tankId, 'dayEdits', { ...(s.dayEdits || {}), [_aqSitPlanNow()]: {} }).then(() => aqRenderSitterSheet(true));
}

/** "＋ Add" your own line to a list (daily checks, call me if). */
function aqSitterAddLine(tankId, key, inputId) {
  const el = document.getElementById(inputId), v = el ? el.value.trim() : '';
  if (!v) return;
  el.value = '';
  const cur = tankId ? _aqSitter(aqTankById(tankId))[key] : _aqSitterShared(_aqSitterTanks())[key];
  const next = [...String(cur || '').split('\n').map(l => l.trim()).filter(Boolean), v].join('\n');
  (tankId ? aqSitterSet(tankId, key, next) : aqSitterSetShared({ [key]: next })).then(() => aqRenderSitterSheet(true));
}
function aqSitterRemoveLine(tankId, key, i) {
  const cur = tankId ? _aqSitter(aqTankById(tankId))[key] : _aqSitterShared(_aqSitterTanks())[key];
  const lines = String(cur || '').split('\n').map(l => l.trim()).filter(Boolean);
  lines.splice(i, 1);
  (tankId ? aqSitterSet(tankId, key, lines.join('\n')) : aqSitterSetShared({ [key]: lines.join('\n') })).then(() => aqRenderSitterSheet(true));
}

function aqSitterSet(tankId, key, value) {
  const tank = aqTankById(tankId); if (!tank) return Promise.resolve();
  return _aqSitTrack(aqUpdateTank(tank.id, { [`sitter.${key}`]: typeof value === 'string' ? value.trim() : value }));
}
/** Dates, plan, call-me-if, contacts and notes go on every tank on the sheet. */
function aqSitterSetShared(patch, value) {
  if (typeof patch === 'string') patch = { [patch]: value };
  const data = {};
  Object.entries(patch).forEach(([k, v]) => { data[`sitter.${k}`] = typeof v === 'string' ? v.trim() : v; });
  return _aqSitTrack(Promise.all(_aqSitterTanks().map(t => aqUpdateTank(t.id, data)))).then(() => aqRenderSitterSheet()).catch(() => AQ_HOST.toast('⚠️ Could not save'));
}
function aqSitterCallToggle(id) {
  const off = _aqSitterShared(_aqSitterTanks()).callOff;
  aqSitterSetShared({ callOff: off.includes(id) ? off.filter(x => x !== id) : [...off, id] });
}

/** Foods: null means "all of them", so a food added later is included too. */
function aqSitterToggle(tankId, key, value) {
  const tank = aqTankById(tankId); if (!tank) return;
  const s = _aqSitter(tank);
  let list = key === 'foods' ? (s.foods || [...aqFoods(tank)]) : [...(s[key] || [])];
  list = list.includes(value) ? list.filter(v => v !== value) : [...list, value];
  if (key === 'foods' && aqFoods(tank).every(f => list.includes(f))) list = null;
  aqSitterSet(tankId, key, list).then(() => aqRenderSitterSheet(true));
}

/** Save whatever's still being typed before moving on. */
function _aqSitterFlush() {
  const a = document.activeElement;
  if (a && a.closest && a.closest('#aq-sitter-sheet') && a.onchange) { a.onchange(); a.blur(); }
}

const _aqSitterFileName = tanks => (tanks.length === 1 ? String(tanks[0].name || 'tank') : 'my-tanks')
  .replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'tank';
const _aqSitterShareTitle = tanks => `${tanks.length === 1 ? tanks[0].name || 'Tank' : 'My tanks'} — fish-sitter notes`;

async function aqShareSitterText() {
  _aqSitterFlush();
  await new Promise(r => setTimeout(r, 50));
  const tanks = _aqSitterTanks(); if (!tanks.length) return;
  const text = aqSitterText(tanks);
  if (navigator.share) {
    try { await navigator.share({ title: _aqSitterShareTitle(tanks), text }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(text); AQ_HOST.toast('📋 Copied — paste it into a message'); }
  catch (e) { AQ_HOST.toast('⚠️ Could not share from here'); }
}

// ── Picture ──────────────────────────────────────────────────────
function _aqSitterImg(src) {
  return new Promise(res => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
}

async function aqSitterCanvas(tanks) {
  tanks = Array.isArray(tanks) ? tanks : [tanks];
  const W = 1080, pad = 72, inner = W - pad * 2, secs = aqSitterSheetSections(tanks), h = _aqSitterHeader(tanks);
  const arts = {};
  await Promise.all(secs.flatMap(s => s.fish || []).map(async f => { if (f.art && !arts[f.art]) arts[f.art] = await _aqSitterImg(f.art); }));
  const font = (w, px) => `${w} ${px}px Inter, system-ui, sans-serif`;
  // Lay out once to measure, then draw
  const layout = ctx => {
    // Several tanks: each tank's part sits on its own coloured panel, headed by a band with its name
    const ops = []; let y = 330, panel = null, col = AQ_SIT_TANK_COLS[0];
    const closePanel = () => { if (!panel) return; y += 6; panel.h = y - panel.y; ops.push(panel); panel = null; y += 56; };
    secs.forEach(sec => {
      if (sec.head) {
        closePanel();
        col = sec.shared ? AQ_SIT_SHARED_COL : AQ_SIT_TANK_COLS[(sec.n - 1) % AQ_SIT_TANK_COLS.length];
        panel = { k: 'panel', y, col };
        ops.push({ k: 'head', y, h: 116, text: sec.title, n: sec.n, of: sec.of, col });
        y += 116 + 34; return;
      }
      ops.push({ k: 'title', y: y + 46, text: `${sec.icon}  ${sec.title}` }); y += 76;
      const top = y;
      if (sec.fish) sec.fish.forEach(f => {
        ctx.font = font(600, 36);
        const lines = _aqWrap(ctx, f.text, inner - 220);
        const rowH = Math.max(96, lines.length * 48 + 24);
        ops.push({ k: 'fish', y, h: rowH, art: f.art, emoji: f.emoji, lines }); y += rowH + 10;
      });
      else sec.lines.forEach(l => {
        ctx.font = font(500, 36);
        _aqWrap(ctx, l, inner - 96).forEach((t, i) => { ops.push({ k: 'line', y: y + 46, text: t, bullet: i === 0 }); y += 50; });
        y += 8;
      });
      // Day by day, only when the food changes: up to four days a row (two when they're fed twice)
      if (sec.grid && sec.grid.length) {
        const cols = Math.min(sec.grid.some(c => c.text.includes('\n')) ? 2 : 4, sec.grid.length), gap = 14, cw = (inner - gap * (cols - 1)) / cols;
        y += 10;
        for (let r = 0; r < sec.grid.length; r += cols) {
          const row = sec.grid.slice(r, r + cols).map(c => { ctx.font = font(600, 28); return { c, lines: c.text.split('\n').flatMap(t => _aqWrap(ctx, t, cw - 28)) }; });
          const rh = Math.max(...row.map(x => x.lines.length)) * 36 + 72;
          row.forEach((x, j) => ops.push({ k: 'cell', x: pad + j * (cw + gap), y, w: cw, h: rh, day: _aqSitDay(x.c.key), lines: x.lines, none: !!x.c.none, col }));
          y += rh + gap;
        }
      }
      (sec.contacts || []).forEach((t, i) => { ops.push({ k: 'contact', y: y + (i ? 46 : 62), text: `☎️  ${t}` }); y += i ? 54 : 70; });
      ops.push({ k: 'card', y: top - 10, h: y - top + 18 }); y += 44;
    });
    closePanel();
    return { ops, H: y + 90 };
  };
  const probe = document.createElement('canvas').getContext('2d');
  const { ops, H } = layout(probe);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#F4F8FA'; ctx.fillRect(0, 0, W, H);
  const band = ctx.createLinearGradient(0, 0, W, 280);
  band.addColorStop(0, '#0E6B83'); band.addColorStop(1, '#2D5A9A');
  ctx.fillStyle = band; ctx.fillRect(0, 0, W, 280);
  ctx.fillStyle = '#fff'; ctx.font = font(800, 44);
  let title = h.title; while (ctx.measureText(title).width > inner && title.length > 4) title = title.slice(0, -2);
  ctx.fillText(title === h.title ? title : title.trimEnd() + '…', pad, 118);
  ctx.font = font(900, 64); ctx.fillText(h.sub.split(' · ')[0], pad, 200);
  if (h.sub.includes(' · ')) { ctx.font = font(600, 34); ctx.fillStyle = '#BFEAF5'; ctx.fillText(h.sub.split(' · ')[1], pad, 250); }
  ops.filter(o => o.k === 'panel').forEach(o => { _aqRoundRect(ctx, pad - 48, o.y, inner + 96, o.h, 36); ctx.fillStyle = o.col[1]; ctx.fill(); });
  ops.filter(o => o.k === 'card').forEach(o => { _aqRoundRect(ctx, pad - 24, o.y, inner + 48, o.h, 28); ctx.fillStyle = '#fff'; ctx.fill(); });
  ops.forEach(o => {
    if (o.k === 'cell') {
      _aqRoundRect(ctx, o.x, o.y, o.w, o.h, 18); ctx.fillStyle = o.none ? '#F1F3F4' : '#E6F4F7'; ctx.fill();
      ctx.fillStyle = (o.col || AQ_SIT_TANK_COLS[0])[0]; ctx.font = font(800, 28); ctx.fillText(o.day, o.x + 14, o.y + 40);
      ctx.fillStyle = o.none ? '#8A979E' : '#2B2B33'; ctx.font = font(600, 28);
      o.lines.forEach((t, i) => ctx.fillText(t, o.x + 14, o.y + 80 + i * 36));
    } else if (o.k === 'contact') { ctx.fillStyle = '#0E6B83'; ctx.font = font(800, 38); ctx.fillText(o.text, pad - 8, o.y); }
    else if (o.k === 'head') {
      _aqRoundRect(ctx, pad - 48, o.y, inner + 96, o.h, 36); ctx.fillStyle = o.col[0]; ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = font(900, 50);
      const tag = o.n ? `Tank ${o.n} of ${o.of}` : '';
      ctx.font = font(700, 30); const tw = tag ? ctx.measureText(tag).width + 24 : 0;
      ctx.font = font(900, 50);
      let t = o.text; while (ctx.measureText(t).width > inner - tw - 16 && t.length > 4) t = t.slice(0, -2);
      ctx.fillText(t === o.text ? t : t.trimEnd() + '…', pad - 8, o.y + 74);
      if (tag) { ctx.font = font(700, 30); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillText(tag, pad + inner + 8 - ctx.measureText(tag).width, o.y + 70); }
    }
    else if (o.k === 'title') { ctx.fillStyle = '#1F3B47'; ctx.font = font(800, 40); ctx.fillText(o.text, pad - 8, o.y); }
    else if (o.k === 'line') {
      ctx.fillStyle = '#2B2B33'; ctx.font = font(500, 36);
      if (o.bullet) { ctx.beginPath(); ctx.arc(pad + 14, o.y - 12, 7, 0, Math.PI * 2); ctx.fillStyle = '#2D8FA8'; ctx.fill(); ctx.fillStyle = '#2B2B33'; }
      ctx.fillText(o.text, pad + 44, o.y);
    } else if (o.k === 'fish') {
      const img = o.art && arts[o.art];
      if (img) { const w = 160, hh = Math.min(o.h - 8, w * img.height / img.width); ctx.drawImage(img, pad, o.y + (o.h - hh) / 2, w, hh); }
      else { ctx.font = font(400, 60); ctx.fillText(o.emoji || '🐟', pad + 40, o.y + o.h / 2 + 20); }
      ctx.fillStyle = '#2B2B33'; ctx.font = font(600, 36);
      o.lines.forEach((t, i) => ctx.fillText(t, pad + 200, o.y + (o.h - o.lines.length * 48) / 2 + 38 + i * 48));
    }
  });
  ctx.fillStyle = '#6B7C85'; ctx.font = font(600, 32);
  ctx.fillText('Thank you for looking after them! 🫧', pad, H - 50);
  return c;
}

async function aqShareSitterPicture() {
  _aqSitterFlush();
  await new Promise(r => setTimeout(r, 50));
  const tanks = _aqSitterTanks(); if (!tanks.length) return;
  AQ_HOST.toast('🖼 Making the picture…');
  try {
    const c = await aqSitterCanvas(tanks);
    const blob = await new Promise(res => c.toBlob(res, 'image/png'));
    const how = await aqShareOrDownload(blob, `${_aqSitterFileName(tanks)}-sitter-notes.png`, _aqSitterShareTitle(tanks));
    if (how === 'downloaded') AQ_HOST.toast('🖼 Picture saved to your downloads');
  } catch (e) { console.warn('aqShareSitterPicture:', e); AQ_HOST.toast('⚠️ Could not make the picture'); }
}

aqOnUpdate(() => aqRenderSitterSheet());

Object.assign(window, { aqSitterSections, aqSitterTankSections, aqSitterSheetSections, aqSitterText, aqOpenSitterSheet, aqRenderSitterSheet,
  aqSitterPickTank, aqSitterSet, aqSitterSetShared, aqSitterToggle, aqShareSitterText, aqShareSitterPicture, aqSitterCanvas,
  aqSitterDays, aqSitterRotation, aqSitterFeedPlan, aqSitterFeeding, aqSitterFeedWhat, aqSitterDayRows, aqSitterPlan, aqSitterDayOpen, aqSitterDayFood, aqSitterDayAmt,
  aqSitterDayAmtText, aqSitterDayWrite, aqSitterDayText, aqSitterDayCancel, aqSitterDaySave, aqSitterDayReset, aqSitterDayResetAll, aqSitterAddLine, aqSitterRemoveLine, aqSitterChecks, aqSitterChecksFor, aqSitterGo, aqSitterJump,
  aqSitterToggleExtras, aqSitterLight, aqSitterCallToggle, aqSitterSaved, aqSitterBackToSheet, aqSitterStartAgain, aqSitterAgainPick, aqSitterAgainGo });
