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



function aqTankMenuCycle() {
  const tank = aqTankById(_aqOpenTankId);
  if (!tank) return;
  if (aqIsCycling(tank)) aqCycleStop(tank.id);
  else aqCycleStart(tank.id).then(() => aqSetTab('water'));
}


async function aqTankMenuDelete() {
  const tank = aqTankById(_aqOpenTankId);
  if (!tank) return;
  const ok = await AQ_HOST.confirm(`Delete ${tank.name} and all of its logs?`, { title: 'Delete Tank', confirmLabel: 'Delete', danger: true });
  if (!ok) return;
  aqCloseTank();
  aqDeleteTank(tank.id)
    .then(restore => AQ_HOST.toast('Tank deleted', { label: 'Undo', onClick: () => restore().then(() => AQ_HOST.toast('Tank restored')) }))
    .catch(() => AQ_HOST.toast('⚠️ Delete failed'));
}

Object.assign(window, {
  aqTickTask, aqOpenTaskMenu, aqCloseTaskMenu, aqTaskMenuFrequency, aqTaskMenuRename, aqTaskMenuDelete, aqAddTaskPrompt, aqTankMenuDelete, aqTankMenuCycle,
});
