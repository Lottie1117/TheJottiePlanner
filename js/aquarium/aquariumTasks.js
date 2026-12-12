/**
 * Aquarium — Tasks and tank options
 * ──────────────────────────────────
 * Ticking tasks off, the task menu (how often, rename, delete), adding tasks,
 * and the tank's cycle / delete actions from ⚙ Setup.
 */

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
  const tank = aqTankById(_aqOpenTankId), list = aqTaskList(tank), i = list.findIndex(t => t.id === taskId);
  const task = list[i]; if (!task) return;
  document.getElementById('aq-task-menu').innerHTML = task.hidden ? `
    <button onclick="aqTaskMenuHide(false)">Show on Tank tab</button>
    <button onclick="aqTaskMenuDelete()" class="aq-menu-danger">Delete task</button>` : `
    <button onclick="aqTaskMenuFrequency()">How often</button>
    <button onclick="aqTaskMenuRename()">Rename</button>
    <button onclick="aqTaskMenuHide(true)">Hide from Tank tab</button>
    <button onclick="aqTaskMenuDelete()" class="aq-menu-danger">Delete task</button>`;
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
    title: `${task.label} frequency`, defaultValue: task.baseFreq || task.freqDays ? String(task.baseFreq || task.freqDays) : '', placeholder: 'e.g. 7',
  });
  if (val === null) return; // cancelled
  const days = parseInt(val, 10);
  aqSetTaskField(tank.id, _aqMenuTaskId, { freqDays: days > 0 ? days : null, ...(task.baseFreq ? { baseFreq: AQ_HOST.deleteField() } : {}) });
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

/** Swap a task with its neighbour; every task gets a fresh order so gaps and ties sort out. */
function aqTaskMenuMove(dir) {
  aqCloseTaskMenu();
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const list = aqTaskList(tank), i = list.findIndex(t => t.id === _aqMenuTaskId), j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  const update = {};
  list.forEach((t, n) => { update[`tasks.${t.id}.order`] = n; });
  aqUpdateTank(tank.id, update);
}

// ── Drag to reorder (edit mode) and hold to start editing ────────
// Same feel as the Home dashboard: hold a tile to start editing, then drag tasks
// into place. A short tap still opens the task menu; Feed and Dose stay put.
let _aqDrag = null, _aqPressTimer = null, _aqSwallowClickUntil = 0;
document.addEventListener('click', e => {
  if (Date.now() < _aqSwallowClickUntil && e.target.closest && e.target.closest('.aq-acts')) { e.preventDefault(); e.stopPropagation(); }
}, true);

function aqTaskPress(e) {
  if (_aqTasksEditing || (e.pointerType === 'mouse' && e.button !== 0)) return;
  const x = e.clientX, y = e.clientY;
  const cancel = () => { clearTimeout(_aqPressTimer); document.removeEventListener('pointerup', cancel); document.removeEventListener('pointercancel', cancel); document.removeEventListener('pointermove', moved); };
  const moved = ev => { if (Math.hypot(ev.clientX - x, ev.clientY - y) > 8) cancel(); };
  clearTimeout(_aqPressTimer);
  _aqPressTimer = setTimeout(() => {
    cancel();
    _aqSwallowClickUntil = Date.now() + 800;
    if (navigator.vibrate) navigator.vibrate(15);
    aqToggleTasksEdit();
  }, 500);
  document.addEventListener('pointerup', cancel); document.addEventListener('pointercancel', cancel); document.addEventListener('pointermove', moved);
}

function aqTaskDragStart(e, el) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  _aqDrag = { el, x: e.clientX, y: e.clientY, on: false, clone: null, dx: 0, dy: 0 };
  document.addEventListener('pointermove', _aqDragMove, { passive: false });
  document.addEventListener('pointerup', _aqDragEnd);
  document.addEventListener('pointercancel', _aqDragEnd);
}

function _aqDragMove(e) {
  const d = _aqDrag; if (!d) return;
  if (!d.on) {
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return;
    const r = d.el.getBoundingClientRect();
    d.on = true; d.dx = d.x - r.left; d.dy = d.y - r.top;
    d.clone = d.el.cloneNode(true);
    d.clone.removeAttribute('onclick'); d.clone.removeAttribute('onpointerdown');
    d.clone.classList.add('aq-act-ghost');
    Object.assign(d.clone.style, { width: r.width + 'px', height: r.height + 'px' });
    document.body.appendChild(d.clone);
    d.el.classList.add('aq-act-dragging');
  }
  e.preventDefault();
  d.clone.style.left = (e.clientX - d.dx) + 'px';
  d.clone.style.top = (e.clientY - d.dy) + 'px';
  // Move the real tile into the slot under the finger, so the others shuffle round as you go
  const under = document.elementFromPoint(e.clientX, e.clientY);
  const target = under && under.closest('[data-task-id]');
  if (!target || target === d.el || target.parentNode !== d.el.parentNode) return;
  const tiles = [...d.el.parentNode.querySelectorAll('[data-task-id]')];
  d.el.parentNode.insertBefore(d.el, tiles.indexOf(target) > tiles.indexOf(d.el) ? target.nextSibling : target);
}

function _aqDragEnd() {
  const d = _aqDrag; _aqDrag = null;
  document.removeEventListener('pointermove', _aqDragMove);
  document.removeEventListener('pointerup', _aqDragEnd);
  document.removeEventListener('pointercancel', _aqDragEnd);
  if (!d || !d.on) return;              // just a tap: the click opens the menu
  _aqSwallowClickUntil = Date.now() + 400;
  d.clone.remove(); d.el.classList.remove('aq-act-dragging');
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const ids = [...d.el.parentNode.querySelectorAll('[data-task-id]')].map(t => t.dataset.taskId);
  const before = aqTaskList(tank).map(t => t.id);
  if (ids.join() === before.join()) return;
  const update = {};
  ids.forEach((id, n) => { update[`tasks.${id}.order`] = n; });
  aqUpdateTank(tank.id, update).catch(() => { AQ_HOST.toast('⚠️ Could not save the new order'); aqRenderTank(); });
}

/** Hidden tasks keep their history; the schedule is parked so no reminders go out. */
function aqTaskMenuHide(hide) {
  aqCloseTaskMenu();
  const tank = aqTankById(_aqOpenTankId), task = tank && tank.tasks[_aqMenuTaskId]; if (!task) return;
  aqSetTaskField(tank.id, _aqMenuTaskId, hide
    ? { hidden: true, freqDays: null, parkedFreq: task.baseFreq || task.freqDays || null, baseFreq: AQ_HOST.deleteField() }
    : { hidden: AQ_HOST.deleteField(), freqDays: task.parkedFreq || null, parkedFreq: AQ_HOST.deleteField() });
  AQ_HOST.toast(hide ? `${task.label} hidden — tap Arrange to bring it back` : `${task.label} is back`);
}

/** New task: a name, and how often it comes round (optional — left blank, it never sends reminders). */
const AQ_TASK_FREQ_QUICK = [[7, 'Weekly'], [14, 'Every 2 weeks'], [30, 'Monthly']];
function aqAddTaskPrompt() {
  if (!_aqOpenTankId) return;
  _aqOpenSheet('aquarium-task', 'New task');
  document.getElementById('aq-task-sheet').innerHTML = `
    <div class="aq-form-label">What needs doing?</div>
    <input type="text" id="aq-nt-label" placeholder="e.g. Clean heater" maxlength="40">
    <div class="aq-form-label">How often? <span class="aq-opt">(optional)</span></div>
    <div class="aq-nt-freq">Every <input type="number" id="aq-nt-days" min="1" max="365" inputmode="numeric" placeholder="–" aria-label="Every how many days"> days</div>
    <div class="aq-chart-pills aq-nt-quick">${AQ_TASK_FREQ_QUICK.map(([d, l]) => `<button type="button" class="aq-chart-pill" onclick="aqNewTaskFreq(${d})">${l}</button>`).join('')}</div>
    <div class="aq-hint">Leave it blank and the task won't send reminders. You can set it later by holding the task.</div>
    <button class="aq-btn-primary aq-wide-btn" onclick="aqSaveNewTask()">Add task</button>`;
  setTimeout(() => { const i = document.getElementById('aq-nt-label'); if (i) i.focus(); }, 250);
}
function aqNewTaskFreq(d) {
  const i = document.getElementById('aq-nt-days'); if (i) i.value = d;
  document.querySelectorAll('.aq-nt-quick .aq-chart-pill').forEach(b => b.classList.toggle('active', b.getAttribute('onclick') === `aqNewTaskFreq(${d})`));
}
function aqSaveNewTask() {
  const label = (document.getElementById('aq-nt-label').value || '').trim();
  if (!label) { AQ_HOST.toast('Give the task a name'); return; }
  const days = parseInt(document.getElementById('aq-nt-days').value, 10);
  AQ_HOST.closeSheet();
  aqAddTask(_aqOpenTankId, label, days > 0 ? Math.min(days, 365) : null);
}

function aqTankMenuCycle() {
  const tank = aqTankById(_aqOpenTankId);
  if (!tank) return;
  if (aqIsCycling(tank)) aqCycleStop(tank.id);
  else aqCycleStart(tank.id).then(() => aqSetTab('water'));
}


async function aqTankMenuDelete() {
  const tank = aqTankById(_aqOpenTankId);
  if (!tank) return;
  const ok = await AQ_HOST.confirm(`Delete ${tank.name} and all of its logs?`, { title: 'Delete tank', confirmLabel: 'Delete', danger: true });
  if (!ok) return;
  aqCloseTank();
  aqDeleteTank(tank.id)
    .then(restore => AQ_HOST.toast('Tank deleted', { label: 'Undo', onClick: () => restore().then(() => AQ_HOST.toast('Tank restored')) }))
    .catch(() => AQ_HOST.toast('⚠️ Delete failed'));
}

Object.assign(window, {
  aqTickTask, aqTaskPress, aqTaskDragStart, aqOpenTaskMenu, aqCloseTaskMenu, aqTaskMenuMove, aqTaskMenuHide, aqTaskMenuFrequency, aqTaskMenuRename, aqTaskMenuDelete, aqAddTaskPrompt, aqNewTaskFreq, aqSaveNewTask, aqTankMenuDelete, aqTankMenuCycle,
});
