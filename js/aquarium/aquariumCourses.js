/**
 * Aquarium — Treatment courses
 * ─────────────────────────────
 * A course of a product (usually medication): how many doses, how many days apart,
 * and the steps before and after — all typed in from the label or your vet, never
 * suggested by the app. While it runs:
 *   • a reminder task ("💊 <name> course") on the Tank tab, linked to the product,
 *     so logging a dose ticks it off;
 *   • a card on the Tank tab with progress, the next dose and your checklists.
 * Progress is counted from the doses logged since the course started.
 *
 *   tank.courses[productId] = { startedAt, doses, every, before: [{ text, done }], after: [{ text, done }], note }
 */

function aqCourseTaskId(productId) { return 'course_' + productId; }
function aqCourses(tank) { return Object.entries((tank && tank.courses) || {}).filter(([, c]) => c).map(([productId, c]) => ({ productId, ...c })); }
function aqCourseFor(tank, productId) { const c = ((tank && tank.courses) || {})[productId]; return c ? { productId, ...c } : null; }

/** Doses of the product logged since the course started (newest first). */
function aqCourseDosesGiven(course, doses) {
  const from = course.startedAt && course.startedAt.toMillis ? course.startedAt.toMillis() : 0;
  return (doses || []).filter(d => d.productId === course.productId && d.at && d.at.toMillis && d.at.toMillis() >= from - 60000);
}

/** { given, total, done, nextAt (ms) | null } */
function aqCourseProgress(course, doses) {
  const given = aqCourseDosesGiven(course, doses), total = Math.max(1, Number(course.doses) || 1);
  const done = given.length >= total;
  const last = given[0];
  const nextAt = done ? null : last ? last.at.toMillis() + (Number(course.every) || 1) * 86400000 : Date.now();
  return { given: Math.min(given.length, total), total, done, nextAt };
}

function _aqCourseWhen(ms) {
  const d = new Date(ms), today = new Date(); today.setHours(0, 0, 0, 0);
  const day = new Date(d); day.setHours(0, 0, 0, 0);
  const diff = Math.round((day - today) / 86400000);
  return diff <= 0 ? 'today' : diff === 1 ? 'tomorrow' : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
}

// ── Start / edit ─────────────────────────────────────────────────
let _aqCourseEdit = null;   // productId

function aqOpenCourseSheet(productId) {
  const p = aqProductById(productId); if (!p) return;
  _aqCourseEdit = productId;
  _aqOpenSheet('aquarium-course', `💊 ${p.name} course`);
  const tank = aqTankById(_aqOpenTankId), c = aqCourseFor(tank, productId) || {};
  const lines = list => (list || []).map(x => x.text).join('\n');
  document.getElementById('aq-course-sheet').innerHTML = `
    <div class="aq-hint">Copy these from the label or your vet's instructions. The app just keeps track and reminds you.</div>
    <div class="aq-row aq-course-nums">
      <label><span class="aq-form-label">Number of doses</span><input type="number" id="aq-course-doses" min="1" max="60" inputmode="numeric" value="${aqEsc(c.doses || '')}" placeholder="e.g. 3"></label>
      <label><span class="aq-form-label">Every … days</span><input type="number" id="aq-course-every" min="1" max="30" inputmode="numeric" value="${aqEsc(c.every || '')}" placeholder="e.g. 2"></label>
    </div>
    <div class="aq-form-label">Before you start <span class="aq-course-opt">optional · one per line</span></div>
    <textarea id="aq-course-before" rows="3" placeholder="As the label says, e.g. take the carbon out of the filter">${aqEsc(lines(c.before))}</textarea>
    <div class="aq-form-label">When it's finished <span class="aq-course-opt">optional · one per line</span></div>
    <textarea id="aq-course-after" rows="3" placeholder="As the label says, e.g. a water change">${aqEsc(lines(c.after))}</textarea>
    <div class="aq-form-label">Notes <span class="aq-course-opt">optional</span></div>
    <input type="text" id="aq-course-note" value="${aqEsc(c.note || '')}" placeholder="What it's for, who advised it…">
    <button class="aq-btn-primary aq-wide-btn" onclick="aqSaveCourse()">${c.startedAt ? 'Save changes' : '💊 Start the course'}</button>
    ${c.startedAt ? '<button class="aq-btn-ghost aq-btn-danger aq-wide-btn" onclick="aqStopCourse()">Stop this course</button>' : ''}`;
}

async function aqSaveCourse() {
  const tank = aqTankById(_aqOpenTankId), p = aqProductById(_aqCourseEdit); if (!tank || !p) return;
  const doses = Math.round(Number(document.getElementById('aq-course-doses').value));
  const every = Math.round(Number(document.getElementById('aq-course-every').value));
  if (!(doses >= 1)) { AQ_HOST.toast('How many doses? Check the label'); return; }
  if (doses > 1 && !(every >= 1)) { AQ_HOST.toast('How many days apart? Check the label'); return; }
  const old = aqCourseFor(tank, p.id);
  const list = (id, prev) => document.getElementById(id).value.split('\n').map(t => t.trim()).filter(Boolean)
    .map(text => ({ text, done: !!((prev || []).find(x => x.text === text) || {}).done }));
  const course = {
    startedAt: old ? old.startedAt : AQ_HOST.now(), doses, every: every || 1,
    before: list('aq-course-before', old && old.before), after: list('aq-course-after', old && old.after),
    note: document.getElementById('aq-course-note').value.trim(),
  };
  const taskId = aqCourseTaskId(p.id), task = (tank.tasks || {})[taskId];
  const patch = { [`courses.${p.id}`]: course };
  patch[`tasks.${taskId}`] = task ? { ...task, freqDays: course.every }
    : { icon: '💊', label: `${p.name} course`, link: 'dose:' + p.id, order: -1, freqDays: course.every, lastDone: null, lastDoneBy: null, remindedFor: null };
  try {
    await aqUpdateTank(tank.id, patch);
    if (!old) aqLogActivity(tank.id, { kind: 'course', icon: '💊', label: `Started a course of ${p.name}`, note: `${doses} dose${doses === 1 ? '' : 's'}${doses > 1 ? `, every ${course.every === 1 ? 'day' : course.every + ' days'}` : ''}` }).catch(() => {});
    AQ_HOST.closeSheet();
    AQ_HOST.toast(old ? '💊 Course updated' : `💊 Course started · first dose ${course.before.length ? 'after your checklist' : 'today'}`);
  } catch (e) { AQ_HOST.toast('⚠️ Could not save'); }
}

async function aqStopCourse() {
  const tank = aqTankById(_aqOpenTankId), p = aqProductById(_aqCourseEdit); if (!tank || !p) return;
  if (!(await AQ_HOST.confirm(`Stop the ${p.name} course? Doses you've logged stay in History.`, { title: 'Stop course', confirmLabel: 'Stop' }))) return;
  await aqUpdateTank(tank.id, { [`courses.${p.id}`]: AQ_HOST.deleteField(), [`tasks.${aqCourseTaskId(p.id)}`]: AQ_HOST.deleteField() });
  aqLogActivity(tank.id, { kind: 'course', icon: '💊', label: `Stopped the ${p.name} course` }).catch(() => {});
  AQ_HOST.closeSheet();
}

/** Tick a checklist item. */
function aqCourseCheck(productId, which, i) {
  const tank = aqTankById(_aqOpenTankId), c = aqCourseFor(tank, productId); if (!c) return;
  const list = (c[which] || []).map((x, j) => j === i ? { ...x, done: !x.done } : x);
  aqUpdateTank(tank.id, { [`courses.${productId}.${which}`]: list });
}

/** After a dose is logged: once the last one is in, the reminder goes (the card stays until you finish). */
function aqCourseAfterDose(tankId, productId, doseRefId) {
  const tank = aqTankById(tankId), c = aqCourseFor(tank, productId); if (!c) return;
  const given = aqCourseDosesGiven(c, _aqLogs.doses);
  const n = given.length + (given.some(d => d.id === doseRefId) ? 0 : 1);
  const total = Number(c.doses) || 1;
  if (n >= total) {
    aqUpdateTank(tankId, { [`tasks.${aqCourseTaskId(productId)}`]: AQ_HOST.deleteField() });
    AQ_HOST.toast(`💊 That was the last dose of ${c.after && c.after.length ? 'the course: see your checklist' : 'the course'}`);
  }
}

async function aqFinishCourse(productId) {
  const tank = aqTankById(_aqOpenTankId), p = aqProductById(productId), c = aqCourseFor(tank, productId); if (!tank || !c) return;
  const name = p ? p.name : 'treatment', pr = aqCourseProgress(c, _aqLogs.doses);
  await aqUpdateTank(tank.id, { [`courses.${productId}`]: AQ_HOST.deleteField(), [`tasks.${aqCourseTaskId(productId)}`]: AQ_HOST.deleteField() });
  aqLogActivity(tank.id, { kind: 'course', icon: '✅', label: `Finished a course of ${name}`, note: `${pr.given} dose${pr.given === 1 ? '' : 's'}` }).catch(() => {});
  AQ_HOST.toast(`✅ ${name} course finished`);
}

// ── Tank tab card ────────────────────────────────────────────────
function aqCourseCardsHtml(tank) {
  return aqCourses(tank).map(c => {
    const p = aqProductById(c.productId), name = p ? p.name : 'Treatment';
    const pr = aqCourseProgress(c, _aqLogs.doses);
    const check = (which, list) => list.map((x, i) => `
      <label class="aq-course-item${x.done ? ' done' : ''}"><input type="checkbox"${x.done ? ' checked' : ''} onchange="aqCourseCheck('${c.productId}', '${which}', ${i})"><span>${aqEsc(x.text)}</span></label>`).join('');
    const before = (c.before || []), after = (c.after || []);
    return `
      <div class="aq-card aq-course">
        <div class="aq-card-hdr">
          <div class="aq-card-title">💊 ${aqEsc(name)} course</div>
          <span class="aq-link" onclick="aqOpenCourseSheet('${c.productId}')">Edit</span>
        </div>
        <div class="aq-course-dots" aria-label="${pr.given} of ${pr.total} doses">${Array.from({ length: pr.total }, (_, i) => `<i class="${i < pr.given ? 'on' : ''}"></i>`).join('')}</div>
        <div class="aq-feed-line">${pr.done ? `<b>All ${pr.total} doses given</b>` : `<b>Dose ${pr.given + 1} of ${pr.total}</b> · ${pr.nextAt <= Date.now() ? 'due today' : `next ${_aqCourseWhen(pr.nextAt)}`}`}${c.note ? ` · ${aqEsc(c.note)}` : ''}</div>
        ${before.length && !pr.given ? `<div class="aq-form-label">Before you start</div>${check('before', before)}` : ''}
        ${pr.done && after.length ? `<div class="aq-form-label">Now it's finished</div>${check('after', after)}` : ''}
        ${pr.done ? `<button class="aq-btn-primary aq-wide-btn" onclick="aqFinishCourse('${c.productId}')">✅ Finish course</button>`
          : `<button class="aq-btn-primary aq-wide-btn" onclick="aqOpenDoseSheet('${c.productId}')">🧴 Dose now</button>`}
      </div>`;
  }).join('');
}

Object.assign(window, { aqCourseTaskId, aqCourses, aqCourseFor, aqCourseDosesGiven, aqCourseProgress, aqOpenCourseSheet, aqSaveCourse,
  aqStopCourse, aqCourseCheck, aqCourseAfterDose, aqFinishCourse, aqCourseCardsHtml });
