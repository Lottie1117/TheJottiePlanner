/**
 * Aquarium — Reminders
 * ─────────────────────
 * Whenever a scheduled task falls due, one reminder goes to BOTH of you:
 * an in-app bell notification, plus a push via the existing
 * `notifications` → sendShoppingNotification Cloud Function.
 *
 * The main check is the hourly `sendAquariumReminders` Cloud Function
 * (functions.js), so reminders arrive even when nobody opens the app.
 * This in-app check is a backup that runs whenever tank data changes and
 * hourly while the app is open. Both stamp `remindedFor` with the due
 * cycle in a transaction, so between them only one reminder is sent.
 */

const AQ_USERS = { forEach: fn => [U1(), U2()].forEach(fn) };   // both people in the household
let _aqReminderTimer = null;

/** Unique key for a task's current due cycle (changes each time it's done). */
function _aqDueKey(task) {
  return task.lastDone ? `${task.lastDone.toMillis()}:${task.freqDays}` : `never:${task.freqDays}`;
}

function aqCheckReminders() {
  if (typeof db === 'undefined' || !db || !me) return;
  AQ_STATE.tanks.forEach(tank => {
    aqTaskList(tank).forEach(task => {
      if (aqTaskStatus(task).state !== 'due') return;
      const dueKey = _aqDueKey(task);
      if (task.remindedFor === dueKey) return;
      _aqSendReminder(tank, task, dueKey);
    });
  });
}

function _aqSendReminder(tank, task, dueKey) {
  const ref = db.collection('aquariumTanks').doc(tank.id);
  db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    const cur = snap.exists && snap.data().tasks && snap.data().tasks[task.id];
    if (!cur || cur.remindedFor === dueKey) return false; // other phone got there first
    tx.update(ref, { [`tasks.${task.id}.remindedFor`]: dueKey });
    return true;
  }).then(claimed => {
    if (!claimed) return;
    const title = `${task.icon} ${tank.name}: ${task.label}`;
    const subtitle = task.lastDone ? `Due today · every ${task.freqDays} day${task.freqDays === 1 ? '' : 's'}` : 'Not logged yet';
    AQ_USERS.forEach(targetUser => {
      db.collection('notifications').add({
        targetUser, type: 'aquarium', icon: '🐠', title, subtitle, body: subtitle,
        deepLink: { section: 'aquarium', tankId: tank.id },
        read: false,
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      }).catch(e => console.warn('aq reminder:', e));
    });
  }).catch(e => console.warn('aq reminder tx:', e));
}

function aqStartReminders() {
  aqOnUpdate(aqCheckReminders);
  if (!_aqReminderTimer) _aqReminderTimer = setInterval(aqCheckReminders, 3600000);
}

window.aqCheckReminders = aqCheckReminders;
window.aqStartReminders = aqStartReminders;
