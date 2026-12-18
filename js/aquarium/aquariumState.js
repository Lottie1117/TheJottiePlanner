/**
 * Aquarium — State (Firebase I/O)
 * ────────────────────────────────
 * Owns every Firestore read/write for the aquarium section and keeps an
 * in-memory cache (AQ_STATE) so the page and dashboard widget render
 * synchronously. Rendering lives in aquariumPage.js / aquariumWidget.js.
 *
 * All timestamps are client Timestamps (not serverTimestamp) so they are
 * never null in the first snapshot and back-dated log entries work.
 */

const AQ_STATE = {
  loaded: false,
  tanks: [],          // [{ id, name, lengthCm, widthCm, heightCm, fish, plants, notes, tasks, feeds, lastWaterChange }]
};

let _aqTanksUnsub = null;
const _aqListeners = new Set(); // render callbacks fired on every tank update

function aqOnUpdate(fn) { _aqListeners.add(fn); }
function _aqNotify() { _aqListeners.forEach(fn => { try { fn(); } catch (e) { console.warn('aq render:', e); } }); }

function aqTankById(id) { return AQ_STATE.tanks.find(t => t.id === id) || null; }
function _aqRef(id) { return AQ_HOST.db().collection('aquariumTanks').doc(id); }
function _aqNow() { return AQ_HOST.now(); }

/** Start the shared tank listener. Idempotent — called from initFirebase. */
function aqListenTanks() {
  if (!AQ_HOST.db() || _aqTanksUnsub) return;
  _aqTanksUnsub = AQ_HOST.db().collection('aquariumTanks').orderBy('createdAt', 'asc').onSnapshot(snap => {
    AQ_STATE.tanks = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    AQ_STATE.loaded = true;
    _aqNotify();
    // Tanks from before lastParams existed: fill it in once from their log
    AQ_STATE.tanks.filter(t => t.lastParams === undefined).forEach(t => _aqRecalcLastParams(t.id));
  }, e => console.warn('aqListenTanks:', e));
  if (typeof aqListenProducts === 'function') aqListenProducts();
  if (typeof aqListenTap === 'function') aqListenTap();
}

// ── Tanks ────────────────────────────────────────────────────────
function aqCreateTank(data) {
  return AQ_HOST.db().collection('aquariumTanks').add({
    ...data,
    fish: [], plants: [], notes: '',
    tasks: aqDefaultTasksMap(),
    feeds: null,
    lastWaterChange: null,
    createdAt: _aqNow(),
    createdBy: AQ_HOST.me(),
  });
}

function aqUpdateTank(id, data) { return _aqRef(id).update(data); }

/** Deletes a tank and its logs; resolves with a restore() for the undo toast. */
async function aqDeleteTank(id) {
  const ref = _aqRef(id);
  const kinds = ['waterChanges', 'params', 'doses', 'activity', 'glimmers'];
  const [tankSnap, ...snaps] = await Promise.all([ref.get(), ...kinds.map(k => ref.collection(k).get())]);
  const saved = { tank: tankSnap.data() };
  kinds.forEach((k, i) => { saved[k] = snaps[i].docs.map(d => ({ id: d.id, data: d.data() })); });
  const batch = AQ_HOST.db().batch();
  snaps.forEach(sn => sn.docs.forEach(d => batch.delete(d.ref)));
  batch.delete(ref);
  await batch.commit();
  return function restore() {
    const b = AQ_HOST.db().batch();
    b.set(ref, saved.tank);
    kinds.forEach(k => saved[k].forEach(e => b.set(ref.collection(k).doc(e.id), e.data)));
    return b.commit();
  };
}

// ── Livestock (fish / plants arrays: [{ name, qty }]) ─────────────
function aqSetLivestock(tankId, kind, list) {
  return aqUpdateTank(tankId, { [kind]: list, ...(kind === 'plants' ? aqMarimoTaskPatch(aqTankById(tankId), list) : {}) });
}

// Marimo moss balls like to be turned now and then: the first time a tank has one, it gets
// a "Roll moss balls" task (every 2 weeks, starting from today). Only added once, so
// removing the task keeps it gone.
const AQ_MARIMO_TASK = { icon: '🟢', label: 'Roll moss balls', link: null, freqDays: 14 };
function aqMarimoTaskPatch(tank, plants) {
  if (!tank || tank.marimoTask || (tank.tasks || {}).marimo) return {};
  const has = (plants || tank.plants || []).some(p => { const m = aqMatchPlant(p.name); return m && m[0] === 'Marimo moss ball'; });
  if (!has) return {};
  return { 'tasks.marimo': { ...AQ_MARIMO_TASK, order: Object.keys(tank.tasks || {}).length, lastDone: _aqNow(), lastDoneBy: null, remindedFor: null }, marimoTask: true };
}
/** Tanks that already had a marimo before the task existed. */
function aqEnsureMarimoTask(tank) {
  const patch = aqMarimoTaskPatch(tank);
  if (Object.keys(patch).length) aqUpdateTank(tank.id, patch).catch(() => {});
}

// ── Maintenance tasks (map keyed by task id) ─────────────────────
function aqSetTaskField(tankId, taskId, fields) {
  const update = {};
  Object.keys(fields).forEach(k => { update[`tasks.${taskId}.${k}`] = fields[k]; });
  return aqUpdateTank(tankId, update);
}

function aqCompleteTask(tankId, taskId, at) {
  return aqSetTaskField(tankId, taskId, { lastDone: at || _aqNow(), lastDoneBy: AQ_HOST.me() });
}


function aqAddTask(tankId, label, freqDays) {
  const tank = aqTankById(tankId);
  const order = tank ? Object.keys(tank.tasks || {}).length : 0;
  const id = 't' + Date.now().toString(36);
  return aqUpdateTank(tankId, {
    [`tasks.${id}`]: { icon: '🔧', label, link: null, order, freqDays: Number(freqDays) > 0 ? Math.round(Number(freqDays)) : null,
                       lastDone: null, lastDoneBy: null, remindedFor: null },
  });
}

function aqDeleteTask(tankId, taskId) {
  return aqUpdateTank(tankId, { [`tasks.${taskId}`]: AQ_HOST.deleteField() });
}

/** Sorted task list for a tank, each with its id. */
function aqTaskList(tank) {
  return Object.entries((tank && tank.tasks) || {})
    .map(([id, t]) => ({ id, ...t }))
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
}

// ── Keep it simple ───────────────────────────────────────────────
/**
 * "Keep it simple" (tank.simple): only feeding, the water change and one
 * cleaning job (tank.simpleKeep, chosen when it's switched on) are shown or
 * reminded about. Nothing is deleted; switching it off brings everything back.
 */
function aqSimpleDefaultKeep(tank) {
  const list = aqTaskList(tank);
  const wc = list.find(t => t.link === 'waterChange');
  const clean = list.find(t => t.id === 'glass') || list.find(t => t.id === 'gravel') || list.find(t => aqIsCleaningTask(t) && !t.hidden);
  return [wc, clean].filter(Boolean).map(t => t.id);
}
/** A task that's out of sight: hidden, or set aside while keeping it simple. */
function aqTaskQuiet(tank, t) {
  if (t.hidden) return true;
  if (!tank || !tank.simple) return false;
  return !(tank.simpleKeep || aqSimpleDefaultKeep(tank)).includes(t.id);
}
/** The tasks shown on the Tank tab and reminded about. */
function aqCareTasks(tank) { return aqTaskList(tank).filter(t => !aqTaskQuiet(tank, t)); }

function aqSetSimple(tankId, on) {
  const tank = aqTankById(tankId); if (!tank) return Promise.resolve();
  return aqUpdateTank(tankId, on ? { simple: true, simpleKeep: tank.simpleKeep || aqSimpleDefaultKeep(tank) } : { simple: false });
}

/**
 * The weekly summary (reminders: 'weekly'): jobs due now or within the next 7 days.
 * → ['Water change', 'Clean glass']
 */
function aqWeekAhead(tank, now = Date.now()) {
  return aqCareTasks(tank).filter(t => t.freqDays && (!t.lastDone || t.lastDone.toMillis() + t.freqDays * 86400000 < now + 7 * 86400000)).map(t => t.label);
}

/**
 * Schedule status for a task, derived from lastDone + freqDays.
 *   state: 'unscheduled' | 'ok' | 'soon' (due within a day) | 'due'
 */
function aqTaskStatus(task) {
  if (!task.freqDays) return { state: 'unscheduled' };
  if (!task.lastDone) return { state: 'due', dueAt: null, daysLeft: 0 };
  const dueAt = new Date(task.lastDone.toMillis() + task.freqDays * 86400000);
  const daysLeft = Math.ceil((dueAt - Date.now()) / 86400000);
  return { state: daysLeft <= 0 ? 'due' : daysLeft <= 1 ? 'soon' : 'ok', dueAt, daysLeft };
}

/** Ticks off any task linked to a log type (e.g. 'waterChange', 'params'). */
function _aqCompleteLinked(tankId, link, at) {
  const tank = aqTankById(tankId);
  aqTaskList(tank).filter(t => t.link === link).forEach(t => {
    // Only move lastDone forwards — back-dated entries never undo newer completions.
    if (!t.lastDone || t.lastDone.toMillis() < at.toMillis()) aqCompleteTask(tankId, t.id, at);
  });
}

// ── Feeding (resets daily via dateKey) ───────────────────────────
/** Feeds per day from the tank's schedule (1 or 2; once a day if not set). */
// Foods: one list shared by all your tanks (kept on every tank; reads merge them all)
/** All your foods, first-added first. tank: one to include even if it isn't saved yet. */
/** All your foods, or (given a tank) just the ones used in that tank. */
function aqFoods(tank) {
  const out = [];
  [tank, ...AQ_STATE.tanks].filter(Boolean).forEach(t => (t.foods || []).forEach(f => { if (!out.some(x => x.toLowerCase() === String(f).toLowerCase())) out.push(f); }));
  if (!tank) return out;
  const map = aqFoodTanksMap();
  return out.filter(f => aqUsedIn(map[f], tank));
}
/** Which tanks each food is used in: { name: [tankIds] } (a food missing from it is used in all of them). */
function aqFoodTanksMap() {
  const t = AQ_STATE.tanks.find(x => x.foodTanks);
  return (t && t.foodTanks) || {};
}
/** Type and how much per feed for each food: { name: { type: 'dry'|'fresh'|'live', amount: { tankId: text } } } */
function aqFoodInfoMap() {
  const t = AQ_STATE.tanks.find(x => x.foodInfo);
  return (t && t.foodInfo) || {};
}
const AQ_FOOD_TYPES = [['dry', '🥣', 'Dry'], ['fresh', '❄️', 'Fresh & frozen'], ['live', '🪱', 'Live']];
/** A food's type: as saved, else a guess from its name (Frozen bloodworms → fresh & frozen). */
function aqFoodType(name) {
  const t = (aqFoodInfoMap()[name] || {}).type;
  if (AQ_FOOD_TYPES.some(x => x[0] === t)) return t;
  if (/\blive\b/i.test(name)) return 'live';
  if (/frozen|fresh|blanch|cucumber|courgette|zucchini|\bpeas?\b|veg/i.test(name)) return 'fresh';
  return 'dry';
}
/** How much per feed of a food in a tank, in your words ('' if not set). */
function aqFoodAmount(name, tank) {
  const a = (aqFoodInfoMap()[name] || {}).amount || {};
  return (tank && a[tank.id]) || '';
}
/** "today", "yesterday", "3 days ago", "2 weeks ago", "1 month ago". */
function aqAgo(ts) {
  if (!ts || !ts.toDate) return '';
  const start = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((start(new Date()) - start(ts.toDate())) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  if (days < 60) { const w = Math.round(days / 7); return `${w} weeks ago`; }
  if (days < 365) { const m = Math.round(days / 30.44); return `${m} month${m === 1 ? '' : 's'} ago`; }
  const y = Math.floor(days / 365); return `${y > 1 ? y + ' years' : 'over a year'} ago`;
}

// ── Use-by dates: quiet until the last month ────────────────────
// Only from what's on your tub: its best-before date and "use within X months of opening".
// With neither, nothing is ever shown.
const AQ_USE_WITHIN = [0, 1, 3, 6, 12];   // months; 0 = not printed
function _aqDayKey(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function aqAddMonthsKey(key, months) {
  const d = new Date(key + 'T12:00:00'), day = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + months);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return _aqDayKey(d);
}
/** { by, soon (within a month), past, fromOpened } or null when there's nothing to go on. */
function aqUseBy({ opened, bestBefore, useWithin }, today) {
  const dates = [];
  if (bestBefore) dates.push([bestBefore, false]);
  if (opened && Number(useWithin) > 0) dates.push([aqAddMonthsKey(opened, Number(useWithin)), true]);
  if (!dates.length) return null;
  const [by, fromOpened] = dates.sort((a, b) => a[0] < b[0] ? -1 : 1)[0];
  today = today || _aqDayKey(new Date());
  return { by, fromOpened, past: today > by, soon: today <= by && today >= aqAddMonthsKey(by, -1) };
}
function aqFoodUseBy(name, today) {
  const i = aqFoodInfoMap()[name] || {};
  return aqUseBy({ opened: aqFoodOpenedMap()[name], bestBefore: i.bestBefore, useWithin: i.useWithin }, today);
}
function aqProductUseBy(p, today) { return p ? aqUseBy({ opened: p.openedOn, bestBefore: p.bestBefore, useWithin: p.useWithin }, today) : null; }
/** Foods and products to top up: within a month of their date, or past it. */
function aqToTopUp(today) {
  const due = u => u && (u.soon || u.past);
  return [...aqFoods().filter(f => due(aqFoodUseBy(f, today))), ...AQ_STATE.products.filter(p => due(aqProductUseBy(p, today))).map(p => p.name)];
}

/** A food or product saved with `tankIds` is only used in those tanks; none saved = every tank. */
function aqUsedIn(tankIds, tank) { return !Array.isArray(tankIds) || !tank || tankIds.includes(tank.id); }
/**
 * Tapping a chip in "Used in": 'all' → every tank (null). From "All tanks", a tank
 * chip picks just that tank; after that each chip toggles. None left, or every
 * tank picked, goes back to null.
 */
function aqToggleTankIn(tankIds, key, allIds) {
  if (key === 'all') return null;
  const list = Array.isArray(tankIds) ? tankIds.filter(id => allIds.includes(id)) : null;
  if (!list) return [key];
  const next = list.includes(key) ? list.filter(id => id !== key) : [...list, key];
  return !next.length || allIds.every(id => next.includes(id)) ? null : next;
}
/** The "Used in" chip row (only worth showing with two or more tanks). */
function aqTankChipsHtml(tankIds, onTap, label) {
  if (AQ_STATE.tanks.length < 2) return '';
  const all = !Array.isArray(tankIds);
  return `<div class="aq-used-in"><span class="aq-used-in-lbl">${label || 'Used in'}</span>
      <button class="aq-chip${all ? ' active' : ''}" aria-pressed="${all}" onclick="${onTap('all')}">All tanks</button>${AQ_STATE.tanks.map(t => { const on = all || tankIds.includes(t.id); return `
      <button class="aq-chip${on && !all ? ' active' : ''}${all ? ' dim' : ''}" aria-pressed="${on}" onclick="${onTap(t.id)}">${aqEsc(aqTankIcon(t))} ${aqEsc(t.name || 'Tank')}</button>`; }).join('')}
    </div>`;
}
/** "All tanks" / "Living room, Bubbles' cube" */
function aqUsedInTxt(tankIds) {
  if (!Array.isArray(tankIds) || AQ_STATE.tanks.length < 2) return '';
  const names = AQ_STATE.tanks.filter(t => tankIds.includes(t.id)).map(t => t.name || 'Tank');
  return names.length ? names.join(', ') : '';
}
function aqFoodOpenedMap() {
  const out = {};
  AQ_STATE.tanks.forEach(t => Object.entries(t.foodOpened || {}).forEach(([f, d]) => { if (d && (!out[f] || d > out[f])) out[f] = d; }));
  return out;
}
function aqFoodNudgeOn() { return AQ_STATE.tanks.every(t => t.foodNudge !== false); }

function aqFeedTarget(tank) { return tank && tank.feedPerDay === 2 ? 2 : 1; }

/** Holiday mode: the date the household is away until (YYYY-MM-DD), while it's still running; else null. */
function aqAway(tank) { return tank && tank.awayUntil && tank.awayUntil >= AQ_HOST.todayKey() ? tank.awayUntil : null; }

/** A fast day: set for today from the feed picker, or the tank's regular weekly fast day. */
function aqIsFastDay(tank) {
  if (!tank) return false;
  if (tank.fastDay === AQ_HOST.todayKey()) return true;
  if (tank.holidayFeeding === 'fast' && aqAway(tank)) return true;   // away with no one feeding them
  return tank.fastWeekday != null && tank.fastWeekday !== '' && new Date().getDay() === Number(tank.fastWeekday);
}

/** Start holiday mode on every tank; marks each task as already reminded so no reminders go out while away. */
function aqStartHoliday(until) {
  return Promise.all(AQ_STATE.tanks.map(t => {
    const patch = { awayUntil: until };
    aqTaskList(t).forEach(task => {
      if (!task.freqDays) return;
      patch[`tasks.${task.id}.remindedFor`] = task.lastDone ? `${task.lastDone.toMillis()}:${task.freqDays}` : `never:${task.freqDays}`;
    });
    return aqUpdateTank(t.id, patch);
  }));
}

/** End holiday mode everywhere; reminders for anything now due go out again. */
function aqEndHoliday() {
  return Promise.all(AQ_STATE.tanks.filter(t => t.awayUntil).map(t => {
    const patch = { awayUntil: null };
    aqTaskList(t).forEach(task => { if (task.freqDays) patch[`tasks.${task.id}.remindedFor`] = null; });
    return aqUpdateTank(t.id, patch);
  }));
}

function aqFeedsToday(tank) {
  const f = tank && tank.feeds;
  return f && f.dateKey === AQ_HOST.todayKey() ? f : { dateKey: AQ_HOST.todayKey(), count: 0, lastAt: null, lastBy: null };
}

function aqLogFeed(tankId) {
  aqNoteCareDay(tankId);
  const f = aqFeedsToday(aqTankById(tankId));
  return aqUpdateTank(tankId, { feeds: { dateKey: f.dateKey, count: f.count + 1, lastAt: _aqNow(), lastBy: AQ_HOST.me() } });
}

function aqUndoFeed(tankId) {
  const f = aqFeedsToday(aqTankById(tankId));
  if (!f.count) return Promise.resolve();
  return aqUpdateTank(tankId, { feeds: { ...f, count: f.count - 1, lastAt: f.count > 1 ? f.lastAt : null, lastBy: f.count > 1 ? f.lastBy : null } });
}

/**
 * Activity log — things done that have no log of their own (task ticks, feeds),
 * for the History tab: aquariumTanks/{id}/activity/{doc} = { at, kind: 'task'|'feed', taskId?, label, icon, by }
 */
function aqLogActivity(tankId, entry) {
  aqNoteCareDay(tankId);
  return _aqRef(tankId).collection('activity').add({ at: _aqNow(), by: AQ_HOST.me(), ...entry });
}

// ── Logs (water changes + parameter readings) ────────────────────
const AQ_LOG_LIMIT = 200;   // newest entries loaded per log (enough for ~6 months of charts)
function aqListenLog(tankId, kind, onData) {
  return _aqRef(tankId).collection(kind).orderBy('at', 'desc').limit(AQ_LOG_LIMIT)
    .onSnapshot(snap => onData(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
                e => console.warn('aqListenLog:', e));
}

async function aqAddWaterChange(tankId, { at, percent, litres, notes }) {
  aqNoteCareDay(tankId);
  const ref = await _aqRef(tankId).collection('waterChanges').add({ at, percent, litres, notes: notes || '', by: AQ_HOST.me() });
  const tank = aqTankById(tankId);
  const last = tank && tank.lastWaterChange;
  if (!last || !last.at || last.at.toMillis() <= at.toMillis()) {
    await aqUpdateTank(tankId, { lastWaterChange: { at, percent, litres, by: AQ_HOST.me() } });
  }
  _aqCompleteLinked(tankId, 'waterChange', at);
  return ref.id;
}

/** One-tap water change from the dashboard; resolves with an undo(). */
async function aqQuickWaterChange(tankId, percent) {
  const tank = aqTankById(tankId);
  const litres = Math.round(aqVolumeLitres(tank) * percent / 10) / 10;
  const linked = aqTaskList(tank).filter(t => t.link === 'waterChange').map(t => ({ id: t.id, lastDone: t.lastDone || null, lastDoneBy: t.lastDoneBy || null }));
  const id = await aqAddWaterChange(tankId, { at: _aqNow(), percent, litres, notes: '' });
  return async () => {
    await aqDeleteLogEntry(tankId, 'waterChanges', id);
    await Promise.all(linked.map(t => aqSetTaskField(tankId, t.id, { lastDone: t.lastDone, lastDoneBy: t.lastDoneBy })));
  };
}

async function aqAddParams(tankId, reading) {
  aqNoteCareDay(tankId);
  await _aqRef(tankId).collection('params').add({ ...reading, by: AQ_HOST.me() });
  const tank = aqTankById(tankId);
  const last = tank && tank.lastParams;
  if (!last || !last.at || last.at.toMillis() <= reading.at.toMillis()) {
    // Newest first: this reading, then what's already logged (only loaded for the open tank)
    const prev = typeof _aqOpenTankId !== 'undefined' && _aqOpenTankId === tankId && typeof _aqLogs !== 'undefined' ? _aqLogs.params || [] : [];
    const rising = aqRisingParams([reading, ...prev.filter(e => e.at && e.at.toMillis() < reading.at.toMillis())]);
    await aqUpdateTank(tankId, { lastParams: { ..._aqParamsSummary(reading), ...(rising.length ? { rising } : {}) } });
  }
  _aqCompleteLinked(tankId, 'params', reading.at);
  await _aqAdaptTestTask(tankId);
}

function _aqParamsSummary(r) {
  const out = { at: r.at };
  AQ_PARAMS.forEach(p => { if (r[p.id] != null && r[p.id] !== '') out[p.id] = r[p.id]; });
  return out;
}

/** Keeps the denormalised tank.lastParams (used by the dashboard health drop) in sync. */
async function _aqRecalcLastParams(tankId) {
  try {
    const snap = await _aqRef(tankId).collection('params').orderBy('at', 'desc').limit(3).get();
    const docs = snap.docs.map(d => d.data()), rising = aqRisingParams(docs);
    await aqUpdateTank(tankId, { lastParams: snap.empty ? null : { ..._aqParamsSummary(docs[0]), ...(rising.length ? { rising } : {}) } });
    await _aqAdaptTestTask(tankId);
  } catch (e) { console.warn('lastParams:', e); }
}

// ── Cleaning (every scheduled task that isn't the water change or test) ──
function aqIsCleaningTask(t) { return t.link !== 'waterChange' && t.link !== 'params' && !String(t.link || '').startsWith('dose:'); }

function aqDueCleaningTasks(tank) {
  return aqCareTasks(tank).filter(t => aqIsCleaningTask(t) && aqTaskStatus(t).state === 'due');
}

/** Ticks off every due cleaning task; resolves with an undo(). */
async function aqCompleteCleaning(tankId) {
  aqNoteCareDay(tankId);
  const due = aqDueCleaningTasks(aqTankById(tankId));
  const before = due.map(t => ({ id: t.id, lastDone: t.lastDone || null, lastDoneBy: t.lastDoneBy || null }));
  const update = {};
  due.forEach(t => { update[`tasks.${t.id}.lastDone`] = _aqNow(); update[`tasks.${t.id}.lastDoneBy`] = AQ_HOST.me(); });
  if (due.length) await aqUpdateTank(tankId, update);
  return {
    labels: due.map(t => t.label),
    undo: () => {
      const back = {};
      before.forEach(t => { back[`tasks.${t.id}.lastDone`] = t.lastDone; back[`tasks.${t.id}.lastDoneBy`] = t.lastDoneBy; });
      return before.length ? aqUpdateTank(tankId, back) : Promise.resolve();
    },
  };
}

// ── Water test + health ──────────────────────────────────────────
/** When the water was last tested (latest reading or the linked task), or null. */
function aqLastTestAt(tank) {
  const a = tank && tank.lastParams && tank.lastParams.at ? tank.lastParams.at.toMillis() : 0;
  const t = aqTaskList(tank).find(x => x.link === 'params');
  const b = t && t.lastDone && t.lastDoneBy !== 'fresh' ? t.lastDone.toMillis() : 0;   // a fresh start isn't a test
  return Math.max(a, b) || null;
}

/**
 * How soon to test again, adapting to the last reading (unless tank.adaptiveTest is false):
 *   cycling → 2 days · ammonia/nitrite up → 2 · anything else out of range → 3 ·
 *   nitrate rising three tests running → 4 · otherwise every 7.
 *   → { days, reason }   (reason is '' at the normal pace)
 */
const AQ_TEST_SOON = { toxic: 2, out: 3, rising: 4 };
function aqTestPlan(tank) {
  if (typeof aqIsCycling === 'function' && aqIsCycling(tank)) return { days: AQ_CYCLE_TEST_EVERY_DAYS, reason: 'cycling' };
  const lp = tank && tank.lastParams;
  if (!lp || tank.adaptiveTest === false || tank.simple) return { days: AQ_TEST_EVERY_DAYS, reason: '' };
  const off = AQ_PARAMS.filter(p => aqOutOfRange(tank, p, lp[p.id]));
  const toxic = off.filter(p => p.toxic);
  if (toxic.length) return { days: AQ_TEST_SOON.toxic, reason: `${toxic[0].label} was up last time` };
  if (off.length) return { days: AQ_TEST_SOON.out, reason: `${off[0].label} was ${Number(lp[off[0].id]) > aqIdeal(tank, off[0].id)[1] ? 'high' : 'low'} last time` };
  if ((lp.rising || []).length) return { days: AQ_TEST_SOON.rising, reason: `${AQ_PARAMS.find(p => p.id === lp.rising[0]).label} has crept up three tests running` };
  return { days: AQ_TEST_EVERY_DAYS, reason: '' };
}

/** Days between water tests (see aqTestPlan). */
function aqTestEveryDays(tank) { return aqTestPlan(tank).days; }

/** Params that went up on each of the last three readings (newest first). */
function aqRisingParams(readings) {
  const r = readings.slice(0, 3);
  if (r.length < 3) return [];
  return ['nitrate'].filter(id => r.every(x => x[id] != null && x[id] !== '' && !isNaN(Number(x[id])))
    && Number(r[0][id]) > Number(r[1][id]) && Number(r[1][id]) > Number(r[2][id]));
}

/**
 * The scheduled water-test task follows the plan too, so the server's reminders
 * come sooner when the water's off; its usual frequency is kept in baseFreq.
 */
function _aqAdaptTestTask(tankId) {
  const tank = aqTankById(tankId), t = aqTaskList(tank).find(x => x.link === 'params');
  if (!t || t.hidden || !(t.freqDays || t.baseFreq)) return Promise.resolve();
  const base = t.baseFreq || t.freqDays, plan = aqTestPlan(tank);
  const want = plan.reason && plan.reason !== 'cycling' ? Math.min(base, plan.days) : base;
  if (want === t.freqDays && (want === base ? !t.baseFreq : t.baseFreq === base)) return Promise.resolve();
  return aqSetTaskField(tankId, t.id, want === base ? { freqDays: base, baseFreq: AQ_HOST.deleteField() } : { freqDays: want, baseFreq: base });
}

function aqTestDue(tank) {
  if (tank && tank.simple) return false;   // keeping it simple: no test reminders
  const t = aqTaskList(tank).find(x => x.link === 'params');
  const fresh = t && t.lastDoneBy === 'fresh' && t.lastDone ? t.lastDone.toMillis() : 0;   // …but it does restart the timer
  const last = Math.max(aqLastTestAt(tank) || 0, fresh) || null;
  return !last || Date.now() - last >= aqTestEveryDays(tank) * 86400000;
}

/**
 * Overall water health from the latest test vs the tank's ideal ranges:
 *   { state: 'ok'|'warn'|'bad'|'unknown', label, out: [param labels] }
 */
function aqWaterHealth(tank) {
  const lp = tank && tank.lastParams;
  const hasRanges = tank && tank.ideal && Object.keys(tank.ideal).length;
  if (typeof aqIsCycling === 'function' && aqIsCycling(tank)) return { state: 'unknown', label: `Cycling · day ${aqCycleDay(tank)}`, out: [] };
  if (!lp) return { state: 'unknown', label: 'No tests yet', out: [] };
  if (aqTestDue(tank)) return { state: 'unknown', label: 'Test due', out: [] };
  if (!hasRanges) return { state: 'unknown', label: 'Set ideal ranges', out: [] };
  let worst = null; const out = [];
  AQ_PARAMS.forEach(p => {
    const s = aqParamStatus(tank, p, lp[p.id]);
    if (s === 'warn' || s === 'bad') out.push(p.label);
    if (s === 'bad' || (s === 'warn' && worst !== 'bad') || (s === 'ok' && !worst)) worst = s;
  });
  if (!worst) return { state: 'unknown', label: 'Nothing tracked yet', out };
  return { state: worst, label: worst === 'ok' ? 'All in range' : out.join(', ') + ' out of range', out };
}

/**
 * "How's the water?" in plain words — the Water tab card and the Tank tab note both use this,
 * so they never disagree. Checked in this order:
 *   cycling · no tests · water change since an off test ("test again") · off and over a week old
 *   ("test again") · ammonia / nitrite / nitrate above range (water change, with amount) ·
 *   anything else outside range (just says so) · test due · no ranges · all in range.
 * Returns { tone: 'calm'|'gentle'|'alert'|'none', title, sub, lines: [string], action: 'test'|'wc'|null,
 *           wc: advice|null, off: [{ param, value, range }], setRanges }
 * The app never advises beyond the user's own ranges and tap water.
 */
const _aqWsN = v => Math.round(Number(v) * 100) / 100;
function _aqWsUnit(p) { const u = aqParamUnit(p); return !u ? '' : u[0] === '°' ? u : ' ' + u; }
function _aqWsVal(p, v) { return `${_aqWsN(aqParamVal(p, v))}${_aqWsUnit(p)}`; }
function _aqWsRange(p, r) {
  return r[0] <= 0 ? `up to ${_aqWsVal(p, r[1])}` : `${_aqWsN(aqParamVal(p, r[0]))}–${_aqWsVal(p, r[1])}`;
}
function _aqWsList(names) { return names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names[0]; }

/** Readings in the latest test outside the tank's ranges (ammonia / nitrite count above 0 with no range set). */
function aqWaterOff(tank) {
  const lp = tank && tank.lastParams;
  if (!lp) return [];
  return AQ_PARAMS.map(param => {
    const raw = lp[param.id], v = Number(raw);
    if (raw == null || raw === '' || isNaN(v)) return null;
    const range = aqIdeal(tank, param.id) || (param.toxic ? [0, 0] : null);
    if (!range || (v >= range[0] && v <= range[1])) return null;
    return { param, value: v, range, above: v > range[1] };
  }).filter(Boolean);
}

/**
 * The newest value of each reading across the test log (newest first):
 *   { [paramId]: { value, at } }. A test that skipped a reading doesn't hide an older one.
 */
function aqNewestReadings(tests) {
  const out = {};
  (tests || []).forEach(e => AQ_PARAMS.forEach(p => {
    const v = e && e[p.id];
    if (!out[p.id] && v != null && v !== '' && !isNaN(Number(v))) out[p.id] = { value: v, at: e.at };
  }));
  return out;
}
/** Whole days between a reading and today, by the calendar. */
function aqDaysSince(at) {
  if (!at || !at.toMillis) return null;
  const start = ms => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  return Math.round((start(Date.now()) - start(at.toMillis())) / 86400000);
}
/** "today", "6 days ago", "3 wks ago", "2 months ago". */
function aqAgeShort(at) {
  const d = aqDaysSince(at);
  if (d == null) return '';
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 14 ? `${d} days ago` : d < 60 ? `${Math.round(d / 7)} wks ago` : `${Math.round(d / 30)} months ago`;
}
/** Readings the latest test didn't include, from earlier tests: [{ param, value, at }]. */
function aqOlderReadings(tank, tests) {
  const lp = tank && tank.lastParams;
  if (!lp || !lp.at) return [];
  const newest = aqNewestReadings(tests);
  return AQ_PARAMS.filter(p => (lp[p.id] == null || lp[p.id] === '') && newest[p.id] && newest[p.id].at && newest[p.id].at.toMillis() < lp.at.toMillis())
    .map(p => ({ param: p, value: newest[p.id].value, at: newest[p.id].at }));
}

function aqWaterSummary(tank, prev, older) {
  const lp = tank && tank.lastParams;
  const ago = lp && lp.at && typeof aqDaysAgo === 'function' ? aqDaysAgo(lp.at) : '';
  const hasRanges = !!(tank && tank.ideal && Object.keys(tank.ideal).length);
  const base = { wc: null, setRanges: !hasRanges, lines: [], action: null, off: [] };
  if (typeof aqIsCycling === 'function' && aqIsCycling(tank))
    return { ...base, tone: 'gentle', title: `Cycling · day ${aqCycleDay(tank)}`, sub: 'The cycle card below shows how it\'s going' };
  if (!lp || !lp.at) return { ...base, tone: 'none', title: 'No tests yet', sub: 'Log your first test whenever you\'re ready', action: 'test' };
  const off = aqWaterOff(tank);
  const names = off.map(o => o.param.label), list = off.length ? _aqWsList(names) : '';
  const isAre = names.length > 1 ? 'were' : 'was';
  const toxic = off.some(o => o.param.toxic && o.above);
  const wcAt = tank.lastWaterChange && tank.lastWaterChange.at;
  if (off.length && wcAt && wcAt.toMillis() >= lp.at.toMillis()) {
    const today = new Date(wcAt.toMillis()).toDateString() === new Date().toDateString();
    const wcAgo = typeof aqDaysAgo === 'function' ? aqDaysAgo(wcAt) : '';
    const wasTxt = _aqWsList(off.map(o => `${o.param.label} was ${_aqWsVal(o.param, o.value)}`));
    const how = off.every(o => o.above) ? 'come down' : 'moved back into your range';
    return { ...base, off, tone: 'gentle', action: 'test',
      title: today ? 'You did a water change today' : `You did a water change ${wcAgo}`.trim(),
      sub: `${wasTxt} before it. Test again ${today ? 'tomorrow ' : ''}to see if ${off.length > 1 ? 'they\'ve' : 'it\'s'} ${how}` };
  }
  // The test before this one, when a water change came between them: what it did
  const before = prev && prev.at && wcAt && prev.at.toMillis() < lp.at.toMillis()
    && wcAt.toMillis() >= prev.at.toMillis() && wcAt.toMillis() <= lp.at.toMillis() ? prev : null;
  const beforeOff = before ? aqWaterOff({ ...tank, lastParams: before }) : [];
  const was = id => { const b = beforeOff.find(o => o.param.id === id); return b ? b.value : null; };
  if (off.length && Date.now() - lp.at.toMillis() >= 7 * 86400000)
    return { ...base, off, tone: 'gentle', action: 'test', title: `Your last test was ${ago}`,
      sub: `${list} ${isAre} outside your range then. Test again to see where it is now` };
  if (off.length) {
    const a = aqWaterChangeAdvice(tank);
    const lines = off.map(o => {
      const line = `${o.param.label} is ${_aqWsVal(o.param, o.value)} · your range is ${_aqWsRange(o.param, o.range)}`;
      const stuck = a && a.reasons.find(r => r.param.id === o.param.id && r.stuck);
      if (stuck) return `${line}. Your tap water is ${_aqWsVal(o.param, stuck.tap)}, so a water change won't bring it down`;
      const tap = !o.param.toxic && !AQ_WC_ADVICE_PARAMS.includes(o.param.id) && typeof aqTapValue === 'function' ? aqTapValue(o.param.id) : null;
      const b = was(o.param.id);
      const better = b != null && (o.above ? o.value < b : o.value > b);
      const since = better ? ` · ${o.above ? 'down' : 'up'} from ${_aqWsVal(o.param, b)} since your water change` : '';
      return tap != null ? `${line}${since} · your tap water is ${_aqWsVal(o.param, tap)}` : line + since;
    });
    const title = `${list} ${names.length > 1 ? 'are' : 'is'} outside your range`;
    if (a && a.percent) return { ...base, off, lines, wc: a, tone: toxic ? 'alert' : 'gentle', action: 'wc', title,
      sub: `A water change of about ${a.percent}% (${aqVolTxt(a.litres)}) should bring it back · tested ${ago}` };
    return { ...base, off, lines, wc: a, tone: toxic ? 'alert' : 'gentle', title, sub: `Tested ${ago}` };
  }
  // Off before the water change, in range now
  const fixed = beforeOff.filter(o => lp[o.param.id] != null && lp[o.param.id] !== '');
  if (fixed.length && !aqTestDue(tank)) {
    const went = _aqWsList(fixed.map(o => `${o.param.label} went from ${_aqWsVal(o.param, o.value)} to ${_aqWsVal(o.param, lp[o.param.id])}`));
    return { ...base, tone: 'calm', title: 'Back in your range', sub: `${went} after your water change · tested ${ago}` };
  }
  if (aqTestDue(tank)) return { ...base, tone: 'gentle', action: 'test', title: 'Time for a test, when you\'re ready', sub: `Last tested ${ago}` };
  if (!hasRanges) return { ...base, tone: 'none', title: `Tested ${ago}`, sub: 'Set your ideal ranges so the app can keep an eye on things' };
  // Only some readings in the latest test: name them, and show the others' newest values with their age
  const tested = AQ_PARAMS.filter(p => lp[p.id] != null && lp[p.id] !== '').map(p => p.label);
  if (older && older.length && tested.length) {
    const off = o => aqIdeal(tank, o.param.id) && aqParamStatus(tank, o.param, o.value) !== 'ok';
    const groups = new Map();   // the rest, one line per age: "Earlier, 9 days ago: Nitrate 12 ppm, GH 6°dH"
    older.filter(o => !off(o)).forEach(o => { const k = aqAgeShort(o.at); groups.set(k, [...(groups.get(k) || []), `${o.param.label} ${_aqWsVal(o.param, o.value)}`]); });
    const lines = [...older.filter(off).map(o => `${o.param.label} was ${_aqWsVal(o.param, o.value)} ${aqAgeShort(o.at)}, outside your range then`),
      ...[...groups].map(([age, vals]) => `Earlier, ${age}: ${vals.join(', ')}`)];
    return { ...base, lines, tone: 'calm', title: tested.length > 3 ? 'Everything tested is in your range' : `${_aqWsList(tested)} ${tested.length > 1 ? 'are' : 'is'} in your range`, sub: `Tested ${ago}` };
  }
  return { ...base, tone: 'calm', title: 'All in your range', sub: `Tested ${ago}` };
}

// ── Water change advice (from the latest test) ───────────────────
const AQ_WC_MAX_PERCENT = 50;   // bigger changes at once can stress fish: do 50%, retest, repeat
const AQ_WC_ADVICE_PARAMS = ['ammonia', 'nitrite', 'nitrate'];

/**
 * If the latest test has ammonia / nitrite / nitrate above the tank's ideal max,
 * how big a water change brings it back in range:
 *   { percent, litres, repeat, tap, reasons: [{ param, value, max, tap, stuck }] }  or null.
 * Nitrate allows for the household's tap water (aquariumTap.js): a change of
 * fraction f leaves v·(1−f) + tap·f, so f = (v − target) / (v − tap). If the tap
 * itself is at or above the max, no water change can get there (stuck; that
 * reason adds nothing to percent). Ammonia/nitrite ignore the tap — a
 * conditioner deals with chloramine.
 * Ammonia and nitrite count as "above" anything over 0 when no range is set.
 * Gone once a water change is logged after that test. Not shown while a
 * fishless cycle is running (the ammonia is on purpose then).
 */
function aqWaterChangeAdvice(tank) {
  const lp = tank && tank.lastParams;
  if (!lp || !lp.at) return null;
  if (typeof aqIsCycling === 'function' && aqIsCycling(tank) && tank.cycle.method !== 'fish-in') return null;
  const wc = tank.lastWaterChange;
  if (wc && wc.at && wc.at.toMillis() >= lp.at.toMillis()) return null;
  let need = 0;
  const reasons = [];
  AQ_WC_ADVICE_PARAMS.forEach(id => {
    const param = AQ_PARAMS.find(p => p.id === id);
    const v = Number(lp[id]);
    if (lp[id] == null || lp[id] === '' || isNaN(v)) return;
    const ideal = aqIdeal(tank, id);
    const max = ideal ? ideal[1] : (param.toxic ? 0 : null);
    if (max == null || v <= max) return;
    const tapV = !param.toxic && typeof aqTapValue === 'function' ? aqTapValue(id) : null;
    const tap = tapV == null ? 0 : tapV;
    // Only a measured tap reading at/above the max makes water changes useless
    if (tapV != null && tapV >= max) { reasons.push({ param, value: v, max, tap: tapV, stuck: true }); return; }
    // land just inside the range (but above the tap's own level), or halve a toxic reading
    const target = max > 0 ? Math.max(max * 0.9, (max + tap) / 2) : v / 2;
    const pct = Math.max(10, Math.ceil((v - target) / (v - tap) * 100 / 5) * 5);
    need = Math.max(need, pct);
    reasons.push({ param, value: v, max, tap: tapV, stuck: false });
  });
  if (!reasons.length) return null;
  const percent = Math.min(need, AQ_WC_MAX_PERCENT);
  return { percent, repeat: need > AQ_WC_MAX_PERCENT, reasons, tap: reasons.some(r => r.tap != null),
           litres: Math.round(aqVolumeLitres(tank) * percent / 10) / 10 };
}

/** Edits a log entry (water change / test / dose) and keeps lastWaterChange / lastParams in sync. */
async function aqUpdateLogEntry(tankId, kind, entryId, data) {
  await _aqRef(tankId).collection(kind).doc(entryId).update(data);
  if (kind === 'waterChanges') await _aqRecalcLastWaterChange(tankId);
  if (kind === 'params') await _aqRecalcLastParams(tankId);
}

/** Deletes a log entry; resolves with a restore() for the undo toast. */
async function aqDeleteLogEntry(tankId, kind, entryId) {
  const ref = _aqRef(tankId).collection(kind).doc(entryId);
  const data = (await ref.get()).data();
  await ref.delete();
  const recalc = () => kind === 'waterChanges' ? _aqRecalcLastWaterChange(tankId)
                     : kind === 'params' ? _aqRecalcLastParams(tankId) : Promise.resolve();
  await recalc();
  return () => ref.set(data).then(recalc);
}

/** Keeps the denormalised tank.lastWaterChange (used by the widget) in sync. */
async function _aqRecalcLastWaterChange(tankId) {
  const snap = await _aqRef(tankId).collection('waterChanges').orderBy('at', 'desc').limit(1).get();
  const d = snap.empty ? null : snap.docs[0].data();
  return aqUpdateTank(tankId, { lastWaterChange: d ? { at: d.at, percent: d.percent, litres: d.litres, by: d.by || null } : null });
}

window.AQ_STATE = AQ_STATE;
window.aqOnUpdate = aqOnUpdate;
window.aqTankById = aqTankById;
window.aqListenTanks = aqListenTanks;
window.aqCreateTank = aqCreateTank;
window.aqUpdateTank = aqUpdateTank;
window.aqDeleteTank = aqDeleteTank;
window.aqSetLivestock = aqSetLivestock;
/**
 * Sex of a resident (optional; lots of shrimp, snails and young fish can't be told apart).
 * One fish: f.sex 'm' | 'f'. A group: f.male / f.female counts, the rest "not sure".
 * Returns the counts clamped to the group size, and a short label for tiles: "♂" / "♀" / "♂2 ♀3" / "".
 */
function aqFishSex(f) {
  const qty = Math.max(1, Number(f && f.qty) || 1);
  if (qty === 1) {
    const s = f && (f.sex === 'm' || f.sex === 'f') ? f.sex : null;
    return { qty, male: s === 'm' ? 1 : 0, female: s === 'f' ? 1 : 0, unsure: s ? 0 : 1, label: s === 'm' ? '♂' : s === 'f' ? '♀' : '' };
  }
  const male = Math.min(qty, Math.max(0, Number(f.male) || 0));
  const female = Math.min(qty - male, Math.max(0, Number(f.female) || 0));
  const label = [male ? `♂${male}` : '', female ? `♀${female}` : ''].filter(Boolean).join(' ');
  return { qty, male, female, unsure: qty - male - female, label };
}

Object.assign(window, { aqFishSex, aqMarimoTaskPatch, aqEnsureMarimoTask, aqFoodTanksMap, aqFoodInfoMap, aqFoodType, aqFoodAmount, AQ_FOOD_TYPES, aqUsedIn, aqToggleTankIn, aqTankChipsHtml, aqUsedInTxt });
window.aqSetTaskField = aqSetTaskField;
window.aqCompleteTask = aqCompleteTask;
window.aqAddTask = aqAddTask;
window.aqDeleteTask = aqDeleteTask;
window.aqTaskList = aqTaskList;
window.aqTaskStatus = aqTaskStatus;
window.aqFeedsToday = aqFeedsToday;
window.aqFeedTarget = aqFeedTarget;
window.aqQuickWaterChange = aqQuickWaterChange;
window.aqIsCleaningTask = aqIsCleaningTask;
window.aqDueCleaningTasks = aqDueCleaningTasks;
window.aqCompleteCleaning = aqCompleteCleaning;
window.aqLastTestAt = aqLastTestAt;
window.aqTestDue = aqTestDue;
window.aqWaterChangeAdvice = aqWaterChangeAdvice;
window.aqTestEveryDays = aqTestEveryDays;
window.aqTestPlan = aqTestPlan;
window.aqRisingParams = aqRisingParams;
window._aqAdaptTestTask = _aqAdaptTestTask;
window._aqCompleteLinked = _aqCompleteLinked;
window.aqWaterHealth = aqWaterHealth;
window.aqWaterSummary = aqWaterSummary;
window.aqWaterOff = aqWaterOff;
Object.assign(window, { aqSimpleDefaultKeep, aqTaskQuiet, aqCareTasks, aqSetSimple, aqWeekAhead });
window.aqLogFeed = aqLogFeed;
window.aqUndoFeed = aqUndoFeed;
window.aqListenLog = aqListenLog;
window.aqAddWaterChange = aqAddWaterChange;
window.aqAddParams = aqAddParams;
window.aqDeleteLogEntry = aqDeleteLogEntry;
window.aqUpdateLogEntry = aqUpdateLogEntry;
window.aqLogActivity = aqLogActivity;
Object.assign(window, { aqAway, aqIsFastDay, aqStartHoliday, aqEndHoliday });
Object.assign(window, { aqAgo, aqFoods, aqFoodOpenedMap, aqFoodNudgeOn, AQ_USE_WITHIN, aqAddMonthsKey, aqUseBy, aqFoodUseBy, aqProductUseBy, aqToTopUp });
