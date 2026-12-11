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
 * Each dose can have its own amount (e.g. a double first dose), typed in per the
 * product's label volume; the dose sheet then works it out for the water you're treating.
 *
 *   tank.courses[productId] = { startedAt, doses, every, amounts: [n, …] | null,
 *                               before: [{ text, done }], after: [{ text, done }], note }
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

/** Amount (per the product's label volume) for dose number i (0-based). */
function aqCourseAmount(course, product, i) {
  const a = Number(((course && course.amounts) || [])[i]);
  return a > 0 ? a : Number(product && product.amount) || 0;
}

/** The product as it should be dosed right now: the course's amount for the next dose, if one is running. */
function aqCourseDoseProduct(tank, product, doses) {
  const c = aqCourseFor(tank, product && product.id);
  if (!c || !(c.amounts || []).length) return { product, course: null };
  const pr = aqCourseProgress(c, doses);
  if (pr.done) return { product, course: null };
  return { product: { ...product, amount: aqCourseAmount(c, product, pr.given) }, course: { n: pr.given + 1, total: pr.total } };
}

function _aqCourseWhen(ms) {
  const d = new Date(ms), today = new Date(); today.setHours(0, 0, 0, 0);
  const day = new Date(d); day.setHours(0, 0, 0, 0);
  const diff = Math.round((day - today) / 86400000);
  return diff <= 0 ? 'today' : diff === 1 ? 'tomorrow' : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
}

// ── Start / edit ─────────────────────────────────────────────────
let _aqCourseEdit = null;   // productId
let _aqCourseTank = null;   // where a new course is given: this tank or a hospital (quarantine) tank
const _aqCourseAmt = { vary: false, list: [] };

/** "Where are you treating?" — this tank, any hospital tank you have, or set one up. A choice, never a nudge. */
function _aqCourseWhereHtml() {
  const here = aqTankById(_aqOpenTankId); if (!here) return '';
  const hospitals = AQ_STATE.tanks.filter(t => t.quarantine && t.id !== here.id);
  const opt = (t, label) => `<button role="radio" aria-checked="${_aqCourseTank === t.id}" class="aq-course-where-opt${_aqCourseTank === t.id ? ' active' : ''}" onclick="aqCourseWhere('${t.id}')">${label}</button>`;
  return `
    <div class="aq-form-label">Where are you treating?</div>
    <div class="aq-course-where" role="radiogroup">
      ${opt(here, `${aqEsc(aqTankIcon(here))} This tank · ${aqEsc(here.name || 'Tank')}`)}
      ${hospitals.map(t => opt(t, `🏥 ${aqEsc(t.name || 'Hospital tank')}`)).join('')}
    </div>
    ${hospitals.length ? '' : `<button class="aq-link-btn aq-course-hospital" onclick="aqCourseNewHospital()">＋ Set up a hospital tank</button>`}`;
}

function aqCourseWhere(tankId) {
  _aqCourseTank = tankId;
  const el = document.getElementById('aq-course-where-wrap'); if (el) el.innerHTML = _aqCourseWhereHtml();
}

/** Add a hospital tank (quarantine on), then come back to this course in it. */
function aqCourseNewHospital() {
  const pid = _aqCourseEdit;
  AQ_HOST.closeSheet();
  setTimeout(() => aqStartSetup({ name: 'Hospital tank', icon: '🫧', quarantine: true, course: pid }), 250);
}

function aqOpenCourseSheet(productId) {
  const p = aqProductById(productId); if (!p) return;
  _aqCourseEdit = productId;
  _aqOpenSheet('aquarium-course', `💊 ${p.name} course`);
  const tank = aqTankById(_aqOpenTankId), c = aqCourseFor(tank, productId) || {};
  _aqCourseTank = tank ? tank.id : null;
  const lines = list => (list || []).map(x => x.text).join('\n');
  _aqCourseAmt.vary = !!(c.amounts || []).length;
  _aqCourseAmt.list = (c.amounts || []).slice();
  document.getElementById('aq-course-sheet').innerHTML = `
    ${c.startedAt ? '' : `<div id="aq-course-where-wrap">${_aqCourseWhereHtml()}</div>`}
    <div class="aq-hint">Copy these from the label or your vet's instructions. The app just keeps track and reminds you.</div>
    <div class="aq-row aq-course-nums">
      <label><span class="aq-form-label">Number of doses</span><input type="number" id="aq-course-doses" min="1" max="60" inputmode="numeric" value="${aqEsc(c.doses || '')}" placeholder="e.g. 3" oninput="aqRenderCourseAmounts()"></label>
      <label><span class="aq-form-label">Every … days</span><input type="number" id="aq-course-every" min="1" max="30" inputmode="numeric" value="${aqEsc(c.every || '')}" placeholder="e.g. 2"></label>
    </div>
    <div class="aq-form-label">How much each dose</div>
    <div id="aq-course-amounts"></div>
    <div class="aq-form-label">Before you start <span class="aq-course-opt">optional · one per line</span></div>
    <textarea id="aq-course-before" rows="3" placeholder="As the label says, e.g. take the carbon out of the filter">${aqEsc(lines(c.before))}</textarea>
    <div class="aq-form-label">When it's finished <span class="aq-course-opt">optional · one per line</span></div>
    <textarea id="aq-course-after" rows="3" placeholder="As the label says, e.g. a water change">${aqEsc(lines(c.after))}</textarea>
    <div class="aq-form-label">Notes <span class="aq-course-opt">optional</span></div>
    <input type="text" id="aq-course-note" value="${aqEsc(c.note || '')}" placeholder="What it's for, who advised it…">
    <button class="aq-btn-primary aq-wide-btn" onclick="aqSaveCourse()">${c.startedAt ? 'Save changes' : '💊 Start the course'}</button>
    ${c.startedAt ? '<button class="aq-btn-ghost aq-btn-danger aq-wide-btn" onclick="aqStopCourse()">Stop this course</button>' : ''}`;
  aqRenderCourseAmounts();
}

function _aqCourseAmtRead() {
  document.querySelectorAll('#aq-course-amounts input[data-i]').forEach(i => { _aqCourseAmt.list[Number(i.dataset.i)] = i.value; });
}

/** "Same each time" or one amount per dose, per the product's label volume. */
function aqRenderCourseAmounts() {
  const el = document.getElementById('aq-course-amounts'), p = aqProductById(_aqCourseEdit);
  if (!el || !p) return;
  _aqCourseAmtRead();
  const n = Math.min(60, Math.max(1, Math.round(Number((document.getElementById('aq-course-doses') || {}).value)) || 1));
  const u = _aqUnit(p.unit), per = `${u.many} per ${_aqNumTxt(aqVolNum(p.perLitres))} ${aqVolUnit()}`;
  const vary = _aqCourseAmt.vary;
  el.innerHTML = `
    <div class="aq-feed-sched aq-wc-mode" role="radiogroup">
      <button role="radio" aria-checked="${!vary}" class="${!vary ? 'active' : ''}" onclick="aqCourseVary(false)">Same each time</button>
      <button role="radio" aria-checked="${vary}" class="${vary ? 'active' : ''}" onclick="aqCourseVary(true)">Different amounts</button>
    </div>
    ${vary ? `<div class="aq-course-amts">${Array.from({ length: n }, (_, i) => {
      const v = _aqCourseAmt.list[i] != null && _aqCourseAmt.list[i] !== '' ? _aqCourseAmt.list[i] : p.amount;
      return `<label class="aq-course-amt"><span>Dose ${i + 1}</span><input type="number" inputmode="decimal" min="0" step="any" data-i="${i}" value="${aqEsc(v)}"><span class="aq-course-opt">${aqEsc(per)}</span></label>`;
    }).join('')}</div>`
      : `<div class="aq-feed-line">${aqEsc(aqFmtLabel(p))}, as on the product</div>`}`;
}

function aqCourseVary(on) { _aqCourseAmtRead(); _aqCourseAmt.vary = on; aqRenderCourseAmounts(); }

async function aqSaveCourse() {
  const tank = aqTankById(_aqCourseTank || _aqOpenTankId), p = aqProductById(_aqCourseEdit); if (!tank || !p) return;
  const elsewhere = tank.id !== _aqOpenTankId;
  const doses = Math.round(Number(document.getElementById('aq-course-doses').value));
  const every = Math.round(Number(document.getElementById('aq-course-every').value));
  if (!(doses >= 1)) { AQ_HOST.toast('How many doses? Check the label'); return; }
  if (doses > 1 && !(every >= 1)) { AQ_HOST.toast('How many days apart? Check the label'); return; }
  let amounts = null;
  if (_aqCourseAmt.vary) {
    _aqCourseAmtRead();
    amounts = Array.from({ length: doses }, (_, i) => { const v = _aqCourseAmt.list[i]; return v != null && v !== '' ? Number(v) : Number(p.amount); });
    if (amounts.some(a => !(a > 0))) { AQ_HOST.toast('Each dose needs an amount'); return; }
  }
  const old = aqCourseFor(tank, p.id);
  const list = (id, prev) => document.getElementById(id).value.split('\n').map(t => t.trim()).filter(Boolean)
    .map(text => ({ text, done: !!((prev || []).find(x => x.text === text) || {}).done }));
  const course = {
    startedAt: old ? old.startedAt : AQ_HOST.now(), doses, every: every || 1, amounts,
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
    if (elsewhere) AQ_HOST.toast(`💊 Course started in ${tank.name || 'your hospital tank'}`, { label: 'Open', onClick: () => { aqOpenTank(tank.id); aqSetTab('tools', 'courses'); } });
    else AQ_HOST.toast(old ? '💊 Course updated' : `💊 Course started · first dose ${course.before.length ? 'after your checklist' : 'today'}`);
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
        ${p && (c.amounts || []).length ? `<div class="aq-course-amt-list">${Array.from({ length: pr.total }, (_, i) => `<span class="${i < pr.given ? 'given' : i === pr.given ? 'next' : ''}">${i + 1}: ${aqEsc(_aqNumTxt(aqCourseAmount(c, p, i)))} ${aqEsc(_aqUnit(p.unit).many)}</span>`).join('')}<span class="aq-course-opt">per ${aqEsc(_aqNumTxt(aqVolNum(p.perLitres)))} ${aqEsc(aqVolUnit())}</span></div>` : ''}
        ${before.length && !pr.given ? `<div class="aq-form-label">Before you start</div>${check('before', before)}` : ''}
        ${pr.done && after.length ? `<div class="aq-form-label">Now it's finished</div>${check('after', after)}` : ''}
        ${pr.done ? `<button class="aq-btn-primary aq-wide-btn" onclick="aqFinishCourse('${c.productId}')">✅ Finish course</button>`
          : `<button class="aq-btn-primary aq-wide-btn" onclick="aqOpenDoseSheet('${c.productId}')">🧴 Dose now</button>`}
      </div>`;
  }).join('');
}

Object.assign(window, { aqCourseWhere, aqCourseNewHospital, aqCourseTaskId, aqCourses, aqCourseFor, aqCourseDosesGiven, aqCourseProgress, aqOpenCourseSheet, aqSaveCourse,
  aqStopCourse, aqCourseCheck, aqCourseAfterDose, aqFinishCourse, aqCourseCardsHtml });
