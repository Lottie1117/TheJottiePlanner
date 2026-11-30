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
function _aqRef(id) { return db.collection('aquariumTanks').doc(id); }
function _aqNow() { return firebase.firestore.Timestamp.now(); }

/** Start the shared tank listener. Idempotent — called from initFirebase. */
function aqListenTanks() {
  if (typeof db === 'undefined' || !db || _aqTanksUnsub) return;
  _aqTanksUnsub = db.collection('aquariumTanks').orderBy('createdAt', 'asc').onSnapshot(snap => {
    AQ_STATE.tanks = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    AQ_STATE.loaded = true;
    _aqNotify();
  }, e => console.warn('aqListenTanks:', e));
}

// ── Tanks ────────────────────────────────────────────────────────
function aqCreateTank(data) {
  return db.collection('aquariumTanks').add({
    ...data,
    fish: [], plants: [], notes: '',
    tasks: aqDefaultTasksMap(),
    feeds: null,
    lastWaterChange: null,
    createdAt: _aqNow(),
    createdBy: me || null,
  });
}

function aqUpdateTank(id, data) { return _aqRef(id).update(data); }

/** Deletes a tank and its logs; resolves with a restore() for the undo toast. */
async function aqDeleteTank(id) {
  const ref = _aqRef(id);
  const [tankSnap, wcSnap, pSnap] = await Promise.all([
    ref.get(), ref.collection('waterChanges').get(), ref.collection('params').get(),
  ]);
  const saved = {
    tank: tankSnap.data(),
    waterChanges: wcSnap.docs.map(d => ({ id: d.id, data: d.data() })),
    params: pSnap.docs.map(d => ({ id: d.id, data: d.data() })),
  };
  const batch = db.batch();
  wcSnap.docs.forEach(d => batch.delete(d.ref));
  pSnap.docs.forEach(d => batch.delete(d.ref));
  batch.delete(ref);
  await batch.commit();
  return function restore() {
    const b = db.batch();
    b.set(ref, saved.tank);
    saved.waterChanges.forEach(e => b.set(ref.collection('waterChanges').doc(e.id), e.data));
    saved.params.forEach(e => b.set(ref.collection('params').doc(e.id), e.data));
    return b.commit();
  };
}

// ── Livestock (fish / plants arrays: [{ name, qty }]) ─────────────
function aqSetLivestock(tankId, kind, list) {
  return aqUpdateTank(tankId, { [kind]: list });
}

// ── Maintenance tasks (map keyed by task id) ─────────────────────
function aqSetTaskField(tankId, taskId, fields) {
  const update = {};
  Object.keys(fields).forEach(k => { update[`tasks.${taskId}.${k}`] = fields[k]; });
  return aqUpdateTank(tankId, update);
}

function aqCompleteTask(tankId, taskId, at) {
  return aqSetTaskField(tankId, taskId, { lastDone: at || _aqNow(), lastDoneBy: me || null });
}

function aqUncompleteTask(tankId, taskId) {
  return aqSetTaskField(tankId, taskId, { lastDone: null, lastDoneBy: null });
}

function aqAddTask(tankId, label) {
  const tank = aqTankById(tankId);
  const order = tank ? Object.keys(tank.tasks || {}).length : 0;
  const id = 't' + Date.now().toString(36);
  return aqUpdateTank(tankId, {
    [`tasks.${id}`]: { icon: '🔧', label, link: null, order, freqDays: null,
                       lastDone: null, lastDoneBy: null, remindedFor: null },
  });
}

function aqDeleteTask(tankId, taskId) {
  return aqUpdateTank(tankId, { [`tasks.${taskId}`]: firebase.firestore.FieldValue.delete() });
}

/** Sorted task list for a tank, each with its id. */
function aqTaskList(tank) {
  return Object.entries((tank && tank.tasks) || {})
    .map(([id, t]) => ({ id, ...t }))
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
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
function aqFeedsToday(tank) {
  const f = tank && tank.feeds;
  return f && f.dateKey === lunaDateKey() ? f : { dateKey: lunaDateKey(), count: 0, lastAt: null, lastBy: null };
}

function aqLogFeed(tankId) {
  const f = aqFeedsToday(aqTankById(tankId));
  return aqUpdateTank(tankId, { feeds: { dateKey: f.dateKey, count: f.count + 1, lastAt: _aqNow(), lastBy: me || null } });
}

function aqUndoFeed(tankId) {
  const f = aqFeedsToday(aqTankById(tankId));
  if (!f.count) return Promise.resolve();
  return aqUpdateTank(tankId, { feeds: { ...f, count: f.count - 1, lastAt: f.count > 1 ? f.lastAt : null, lastBy: f.count > 1 ? f.lastBy : null } });
}

// ── Logs (water changes + parameter readings) ────────────────────
function aqListenLog(tankId, kind, onData) {
  return _aqRef(tankId).collection(kind).orderBy('at', 'desc').limit(30)
    .onSnapshot(snap => onData(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
                e => console.warn('aqListenLog:', e));
}

async function aqAddWaterChange(tankId, { at, percent, litres, notes }) {
  await _aqRef(tankId).collection('waterChanges').add({ at, percent, litres, notes: notes || '', by: me || null });
  const tank = aqTankById(tankId);
  const last = tank && tank.lastWaterChange;
  if (!last || !last.at || last.at.toMillis() <= at.toMillis()) {
    await aqUpdateTank(tankId, { lastWaterChange: { at, percent, litres, by: me || null } });
  }
  _aqCompleteLinked(tankId, 'waterChange', at);
}

async function aqAddParams(tankId, reading) {
  await _aqRef(tankId).collection('params').add({ ...reading, by: me || null });
  _aqCompleteLinked(tankId, 'params', reading.at);
}

/** Deletes a log entry; resolves with a restore() for the undo toast. */
async function aqDeleteLogEntry(tankId, kind, entryId) {
  const ref = _aqRef(tankId).collection(kind).doc(entryId);
  const data = (await ref.get()).data();
  await ref.delete();
  if (kind === 'waterChanges') await _aqRecalcLastWaterChange(tankId);
  return () => ref.set(data).then(() => kind === 'waterChanges' && _aqRecalcLastWaterChange(tankId));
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
window.aqSetTaskField = aqSetTaskField;
window.aqCompleteTask = aqCompleteTask;
window.aqUncompleteTask = aqUncompleteTask;
window.aqAddTask = aqAddTask;
window.aqDeleteTask = aqDeleteTask;
window.aqTaskList = aqTaskList;
window.aqTaskStatus = aqTaskStatus;
window.aqFeedsToday = aqFeedsToday;
window.aqLogFeed = aqLogFeed;
window.aqUndoFeed = aqUndoFeed;
window.aqListenLog = aqListenLog;
window.aqAddWaterChange = aqAddWaterChange;
window.aqAddParams = aqAddParams;
window.aqDeleteLogEntry = aqDeleteLogEntry;
