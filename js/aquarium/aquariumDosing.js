/**
 * Aquarium — Dosing
 * ──────────────────
 * "My products": water conditioners, fertilisers, medication… each with the
 * dose from its own label (e.g. 2 drops per 1 L). Shared by every tank.
 * The calculator scales that dose to however much water you're treating
 * (10% / 25% / 50% of the tank, the whole tank, or any number of litres),
 * and doses can be logged per tank (tanks/{id}/doses) to see when you last did.
 *
 *   aquariumProducts/{id} — { name, type, amount, unit, perLitres, note, conditioner }
 *
 * No preset products on purpose: labels differ by product and region, so the
 * user's own label is the source of truth.
 */

const AQ_PRODUCT_TYPES = [
  { id: 'conditioner', label: 'Water conditioner', icon: '💧' },
  { id: 'fertiliser',  label: 'Fertiliser',        icon: '🌿' },
  { id: 'bacteria',    label: 'Bacteria starter',  icon: '🦠' },
  { id: 'medication',  label: 'Medication',        icon: '💊' },
  { id: 'other',       label: 'Other',             icon: '🧴' },
];

// round: 1 = whole numbers, 0.25 = quarters, 0.1 = one decimal place
const AQ_DOSE_UNITS = [
  { id: 'drops',   one: 'drop',   many: 'drops',   round: 1 },
  { id: 'ml',      one: 'ml',     many: 'ml',      round: 0.01 },
  { id: 'pumps',   one: 'pump',   many: 'pumps',   round: 1 },
  { id: 'capfuls', one: 'capful', many: 'capfuls', round: 0.25 },
  { id: 'tsp',     one: 'tsp',    many: 'tsp',     round: 0.25 },
  { id: 'g',       one: 'g',      many: 'g',       round: 0.01 },
];

AQ_STATE.products = [];
let _aqProductsUnsub = null;

function aqListenProducts() {
  const d = AQ_HOST.db();
  if (!d || _aqProductsUnsub) return;
  _aqProductsUnsub = d.collection('aquariumProducts').orderBy('createdAt', 'asc').onSnapshot(snap => {
    AQ_STATE.products = snap.docs.map(x => ({ id: x.id, ...x.data() }));
    _aqNotify();
  }, e => console.warn('aqListenProducts:', e));
}

function aqProductById(id) { return AQ_STATE.products.find(p => p.id === id) || null; }
/** The products used in a tank (product.tankIds; none saved = every tank). */
function aqProductsFor(tank) { return AQ_STATE.products.filter(p => aqUsedIn(p.tankIds, tank)); }
/**
 * A tank's water conditioner (tank.conditionerId; null = none chosen). Tanks that
 * have never chosen fall back to a product marked as the conditioner before
 * this became per tank.
 */
function aqConditioner(tank) {
  if (tank && tank.conditionerId !== undefined) return tank.conditionerId ? aqProductById(tank.conditionerId) : null;
  return AQ_STATE.products.find(p => p.conditioner) || null;
}
function aqProductType(p) { return AQ_PRODUCT_TYPES.find(t => t.id === (p && p.type)) || AQ_PRODUCT_TYPES[AQ_PRODUCT_TYPES.length - 1]; }
function _aqUnit(id) { return AQ_DOSE_UNITS.find(u => u.id === id) || AQ_DOSE_UNITS[1]; }

// ── Maths ────────────────────────────────────────────────────────
/** Raw dose of a product for this many litres (in the product's unit). */
function aqDoseFor(product, litres) {
  const amount = Number(product.amount), per = Number(product.perLitres);
  if (!(amount > 0) || !(per > 0) || !(litres > 0)) return 0;
  return amount * litres / per;
}

const _AQ_QUARTERS = { 0.25: '¼', 0.5: '½', 0.75: '¾' };
/** "8 drops", "4.5 ml", "1½ capfuls", "less than 1 drop" — rounded to something you can measure. */
function aqFmtDose(v, unitId) {
  const u = _aqUnit(unitId);
  if (!(v > 0)) return `0 ${u.many}`;
  const r = Math.round(v / u.round) * u.round;
  if (r <= 0) return `less than ${u.round === 1 ? '1' : u.round === 0.25 ? '¼' : '0.01'} ${u.one}`;
  if (u.round === 0.25) {
    const whole = Math.floor(r), frac = Math.round((r - whole) * 4) / 4;
    const txt = `${whole || ''}${_AQ_QUARTERS[frac] || ''}`;
    return `${txt} ${r > 1 ? u.many : u.one}`;
  }
  const n = u.round === 1 ? r : Math.round(r * 100) / 100;   // ml and g: up to 2 decimal places
  return `${n} ${n === 1 ? u.one : u.many}`;
}

function aqFmtLabel(p) {
  return `${_aqNumTxt(p.amount)} ${Number(p.amount) === 1 ? _aqUnit(p.unit).one : _aqUnit(p.unit).many} per ${_aqNumTxt(aqVolNum(p.perLitres))} ${aqVolUnit()}`;
}
function _aqNumTxt(v) { return String(Math.round(Number(v) * 100) / 100); }
function _aqLitresTxt(l) { return String(Math.round(l * 10) / 10); }

// ── Products ─────────────────────────────────────────────────────
async function aqSaveProduct(id, data) {
  const d = AQ_HOST.db();
  const col = d.collection('aquariumProducts');
  const ref = id ? col.doc(id) : col.doc();
  if (id) await ref.update(data);
  else await ref.set({ ...data, createdAt: AQ_HOST.now(), createdBy: AQ_HOST.me() });
  return ref.id;
}

async function aqDeleteProduct(id) {
  const ref = AQ_HOST.db().collection('aquariumProducts').doc(id);
  const data = (await ref.get()).data();
  // Its reminders go too (undo brings them back)
  const tasks = AQ_STATE.tanks.map(t => ({ t, task: (t.tasks || {})[aqDoseTaskId(id)] })).filter(x => x.task);
  await ref.delete();
  await Promise.all(tasks.map(({ t }) => aqDeleteTask(t.id, aqDoseTaskId(id))));
  return () => Promise.all([ref.set(data), ...tasks.map(({ t, task }) => aqUpdateTank(t.id, { [`tasks.${aqDoseTaskId(id)}`]: task }))]);
}

// ── Dosing schedules: a product's reminder is a task on the Tank tab that opens the calculator ──
const AQ_DOSE_EVERY = [[0, 'Off'], [1, 'Every day'], [2, 'Every 2 days'], [3, 'Every 3 days'], [7, 'Every week'], [14, 'Every 2 weeks'], [30, 'Every month']];
function aqDoseTaskId(productId) { return 'dose_' + productId; }
function aqDoseTask(tank, productId) { return ((tank && tank.tasks) || {})[aqDoseTaskId(productId)] || null; }

function aqDoseSchedule(productId, days) {
  const tank = aqTankById(_aqOpenTankId), p = aqProductById(productId); if (!tank || !p) return;
  const id = aqDoseTaskId(productId), cur = aqDoseTask(tank, productId);
  days = Number(days) || 0;
  if (!days) {
    if (cur) aqDeleteTask(tank.id, id).then(() => AQ_HOST.toast(`⏰ ${p.name} reminder off`));
    return;
  }
  if (cur) { aqSetTaskField(tank.id, id, { freqDays: days, hidden: AQ_HOST.deleteField(), parkedFreq: AQ_HOST.deleteField() }); }
  else {
    const last = (_aqLogs.doses || []).find(d => d.productId === productId);
    aqUpdateTank(tank.id, { [`tasks.${id}`]: { icon: aqProductType(p).icon, label: p.name, link: 'dose:' + productId,
      order: Object.keys(tank.tasks || {}).length, freqDays: days, lastDone: last ? last.at : null, lastDoneBy: last ? last.by || null : null, remindedFor: null } });
  }
  AQ_HOST.toast(`⏰ ${p.name}: ${AQ_DOSE_EVERY.find(x => x[0] === days)[1].toLowerCase()} — it's on the Tank tab`);
}

function _aqDoseScheduleHtml(tank, p) {
  const cur = aqDoseTask(tank, p.id), days = cur ? (cur.freqDays || cur.parkedFreq || 0) : 0;
  const opts = AQ_DOSE_EVERY.some(x => x[0] === days) ? AQ_DOSE_EVERY : [...AQ_DOSE_EVERY, [days, `Every ${days} days`]];
  return `
    <label class="aq-setting aq-dose-sched">
      <span><b>⏰ Remind me</b><span class="aq-setting-hint">${cur ? `A ${aqEsc(p.name)} tile on the Tank tab` : 'For fertiliser or a course of treatment'}</span></span>
      <select onchange="aqDoseSchedule('${p.id}', this.value)" aria-label="Remind me to dose">
        ${opts.map(([d, l]) => `<option value="${d}"${d === days ? ' selected' : ''}>${l}</option>`).join('')}
      </select>
    </label>`;
}

// ── Dose log (per tank) ──────────────────────────────────────────
function aqLogDose(tankId, product, litres, at) {
  aqNoteCareDay(tankId);
  return _aqRef(tankId).collection('doses').add({
    productId: product.id, name: product.name, unit: product.unit,
    amount: Math.round(aqDoseFor(product, litres) * 100) / 100, litres: Math.round(litres * 10) / 10,
    at: at || AQ_HOST.now(), by: AQ_HOST.me(),
  });
}

// ── Sheets (tank page) ───────────────────────────────────────────
let _aqProductEditId = null;

// Which tanks the product is for (null = all), and which tanks use it as their water conditioner.
const _aqPr = { tanks: null, cond: [] };

function aqOpenProductSheet(editId, presetType) {
  _aqProductEditId = editId || null;
  const p = editId && aqProductById(editId);
  const tank = aqTankById(_aqOpenTankId), cond = aqConditioner(tank);
  _aqOpenSheet('aquarium-product', p ? 'Edit care product' : 'Add a care product');
  document.getElementById('aq-pr-type').innerHTML = AQ_PRODUCT_TYPES.map(t => `<option value="${t.id}">${t.icon} ${t.label}</option>`).join('');
  document.getElementById('aq-pr-unit').innerHTML = AQ_DOSE_UNITS.map(u => `<option value="${u.id}">${u.many}</option>`).join('');
  document.getElementById('aq-pr-name').value = p ? p.name : '';
  document.getElementById('aq-pr-type').value = p ? p.type : presetType || (cond ? 'fertiliser' : 'conditioner');
  document.getElementById('aq-pr-amount').value = p ? p.amount : '';
  document.getElementById('aq-pr-unit').value = p ? p.unit : 'ml';
  document.getElementById('aq-pr-litres').value = p ? (aqUS() ? Math.round(p.perLitres / AQ_GAL * 1000) / 1000 : p.perLitres) : '';
  document.getElementById('aq-pr-vol-unit').textContent = aqVolUnit();
  document.getElementById('aq-pr-note').value = p ? (p.note || '') : '';
  const op = document.getElementById('aq-pr-opened');
  op.value = p ? (p.openedOn || '') : _aqKey(new Date()); op.max = _aqKey(new Date());
  document.getElementById('aq-pr-bb').value = p ? (p.bestBefore || '') : '';
  document.getElementById('aq-pr-delete').style.display = p ? '' : 'none';
  _aqPr.tanks = p && Array.isArray(p.tankIds) ? [...p.tankIds]
    : !p && AQ_STATE.tanks.length > 1 && typeof _aqSupFilter !== 'undefined' && _aqSupFilter && !_aqOpenTankId ? [_aqSupFilter] : null;
  _aqPr.cond = p ? AQ_STATE.tanks.filter(t => { const c = aqConditioner(t); return c && c.id === p.id; }).map(t => t.id)
    : _aqPrCondSuggest();
  _aqPrRender();
}

/** A new conditioner: suggested for the tank you're in, or every tank that hasn't got one. */
function _aqPrCondSuggest() {
  if ((document.getElementById('aq-pr-type') || {}).value !== 'conditioner') return [];
  const tank = aqTankById(_aqOpenTankId);
  return (tank ? [tank] : AQ_STATE.tanks).filter(t => !aqConditioner(t) || (_aqProductEditId && aqConditioner(t).id === _aqProductEditId)).map(t => t.id);
}

function _aqPrRender() {
  const el = document.getElementById('aq-pr-tanks'); if (!el) return;
  const isCond = document.getElementById('aq-pr-type').value === 'conditioner';
  // A conditioner is on hand for every tank; "Default water conditioner for" says which tanks use it.
  const used = isCond ? AQ_STATE.tanks : AQ_STATE.tanks.filter(t => aqUsedIn(_aqPr.tanks, t)), many = AQ_STATE.tanks.length > 1;
  const condAll = used.length > 0 && used.every(t => _aqPr.cond.includes(t.id));
  el.innerHTML = `
    ${many && !isCond ? `<div class="aq-form-label">Used in</div>${aqTankChipsHtml(_aqPr.tanks, k => `aqPrTank('${k}')`, ' ')}` : ''}
    ${isCond && used.length ? `
    <div class="aq-form-label">💧 Default water conditioner for</div>
    ${many ? `<div class="aq-used-in">
      ${used.length > 1 ? `<button class="aq-chip${condAll ? ' active' : ''}" aria-pressed="${condAll}" onclick="aqPrCond('all')">All tanks</button>` : ''}
      ${used.map(t => { const on = _aqPr.cond.includes(t.id) && !(condAll && used.length > 1); return `
      <button class="aq-chip${on ? ' active' : ''}${condAll && used.length > 1 ? ' dim' : ''}" aria-pressed="${_aqPr.cond.includes(t.id)}" onclick="aqPrCond('${t.id}')">${aqEsc(aqTankIcon(t))} ${aqEsc(t.name || 'Tank')}</button>`; }).join('')}
    </div>` : `<label class="aq-check-row"><input type="checkbox"${_aqPr.cond.includes(used[0].id) ? ' checked' : ''} onchange="aqPrCond('${used[0].id}')"><span>Use it for ${aqEsc(used[0].name || 'this tank')}</span></label>`}
    <div class="aq-hint">Suggested after every water change, worked out for the water you changed. Each tank has one default, and picking this one replaces the old one. Others stay on the shelf.</div>` : ''}`;
}
function aqPrTank(key) {
  _aqPr.tanks = aqToggleTankIn(_aqPr.tanks, key, AQ_STATE.tanks.map(t => t.id));
  _aqPrRender();
}
function aqPrCond(id) {
  const used = AQ_STATE.tanks.map(t => t.id);
  const all = used.every(x => _aqPr.cond.includes(x));
  if (id === 'all') _aqPr.cond = all ? [] : used;
  else if (all && used.length > 1) _aqPr.cond = [id];   // from "All tanks", a tank picks just that one
  else _aqPr.cond = _aqPr.cond.includes(id) ? _aqPr.cond.filter(x => x !== id) : [..._aqPr.cond, id];
  _aqPrRender();
}

/** Picking "Water conditioner" as the type suggests it for tanks without one. */
function aqProductTypeChanged() {
  if (document.getElementById('aq-pr-type').value === 'conditioner') { if (!_aqPr.cond.length) _aqPr.cond = _aqPrCondSuggest(); }
  _aqPrRender();
}

function aqSubmitProduct() {
  const data = {
    name: document.getElementById('aq-pr-name').value.trim(),
    type: document.getElementById('aq-pr-type').value,
    amount: Number(document.getElementById('aq-pr-amount').value),
    unit: document.getElementById('aq-pr-unit').value,
    perLitres: aqVolToL(document.getElementById('aq-pr-litres').value),
    note: document.getElementById('aq-pr-note').value.trim(),
    openedOn: document.getElementById('aq-pr-opened').value || null,
    bestBefore: document.getElementById('aq-pr-bb').value || null,
    tankIds: _aqPr.tanks ? [..._aqPr.tanks] : null,
  };
  if (data.type === 'conditioner') data.tankIds = null;   // on the shelf for every tank; the default is per tank
  const condFor = data.type === 'conditioner' ? _aqPr.cond.filter(id => aqUsedIn(data.tankIds, { id })) : [];
  if (!data.name) { AQ_HOST.toast('Give the product a name'); return; }
  if (!(data.amount > 0) || !(data.perLitres > 0)) { AQ_HOST.toast('Add the dose from the label, e.g. 2 drops per 1 L'); return; }
  AQ_HOST.closeSheet();
  const editId = _aqProductEditId;
  aqSaveProduct(editId, data)
    .then(async id => {
      // The conditioner is chosen per tank (suggested after that tank's water changes)
      await Promise.all(AQ_STATE.tanks.map(t => {
        const cur = aqConditioner(t), want = condFor.includes(t.id);
        if (want && (!cur || cur.id !== id || t.conditionerId === undefined)) return aqUpdateTank(t.id, { conditionerId: id });
        if (!want && cur && cur.id === id) return aqUpdateTank(t.id, { conditionerId: null });
        return null;
      }));
      AQ_HOST.toast(editId ? 'Product updated' : `🧴 ${data.name} added`);
    })
    .catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

async function aqDeleteProductFromSheet() {
  const p = aqProductById(_aqProductEditId);
  if (!p) return;
  AQ_HOST.closeSheet();
  const restore = await aqDeleteProduct(p.id);
  AQ_HOST.toast(`${p.name} deleted`, { label: 'Undo', onClick: () => restore() });
}

// The calculator: product + how much water → the amount to add
// How much water: in litres/gallons (default) or as a % of the tank — remembered on this device.
// choice: 'wc' (this water change) | 'whole' | 'other' | 'v<amount in the user's unit>' | 'p<percent>'
const _aqDose = { productId: null, choice: null, litres: 0, wcLitres: 0 };
const AQ_DOSE_PCTS = [10, 25, 50];
const _aqDoseMode = () => AQ_HOST.local.get('doseMode') === 'pct' ? 'pct' : 'vol';
function _aqDoseVols(vol) {
  const opts = aqUS() ? [1, 2, 3, 5, 10, 20] : [5, 10, 15, 20, 30, 50];
  return opts.filter(v => !vol || aqVolToL(v) < vol);
}
/** The usual choice for a fresh calculator: about a quarter of the tank. */
function _aqDoseDefault(vol) {
  if (_aqDoseMode() === 'pct') return 'p25';
  const vs = _aqDoseVols(vol); if (!vs.length) return 'whole';
  const want = aqVolNum(vol * 0.25);
  return 'v' + vs.reduce((a, b) => Math.abs(b - want) < Math.abs(a - want) ? b : a);
}

/** Opens the calculator. `wcLitres` = straight after a water change of that many litres. */
function aqOpenDoseSheet(productId, wcLitres) {
  const p = aqProductById(productId);
  if (!p) return;
  const tank = aqTankById(_aqOpenTankId);
  Object.assign(_aqDose, { productId, wcLitres: wcLitres || 0, choice: wcLitres ? 'wc' : _aqDoseDefault(tank ? aqVolumeLitres(tank) : 0) });
  _aqOpenSheet('aquarium-dose', `${aqProductType(p).icon} ${p.name}`);
  aqRenderDose();
}

function _aqDoseLitres(tank) {
  const vol = aqVolumeLitres(tank);
  if (_aqDose.choice === 'wc') return _aqDose.wcLitres;
  if (_aqDose.choice === 'whole') return vol;
  if (_aqDose.choice === 'other') return aqVolToL((document.getElementById('aq-dose-other') || {}).value) || 0;
  const c = String(_aqDose.choice);
  if (c[0] === 'p') return vol * Number(c.slice(1)) / 100;
  if (c[0] === 'v') return aqVolToL(Number(c.slice(1)));
  return 0;
}

function aqDoseMode(mode) {
  AQ_HOST.local.set('doseMode', mode);
  const tank = aqTankById(_aqOpenTankId);
  if (_aqDose.choice !== 'wc' && _aqDose.choice !== 'whole' && _aqDose.choice !== 'other') _aqDose.choice = _aqDoseDefault(tank ? aqVolumeLitres(tank) : 0);
  aqRenderDose();
}

function aqDoseChoose(choice) {
  _aqDose.choice = choice;
  aqRenderDose();
  if (choice === 'other') setTimeout(() => { const i = document.getElementById('aq-dose-other'); if (i) i.focus(); }, 50);
}

/** The product to dose with: a running course's amount for this dose, otherwise the label. */
function _aqDoseProduct(tank, p) {
  return typeof aqCourseDoseProduct === 'function' && tank && p ? aqCourseDoseProduct(tank, p, _aqLogs.doses) : { product: p, course: null };
}

function aqRenderDose() {
  const el = document.getElementById('aq-dose-body');
  const base = aqProductById(_aqDose.productId), tank = aqTankById(_aqOpenTankId);
  if (!el || !base || !tank) return;
  const { product: p, course } = _aqDoseProduct(tank, base);
  const vol = aqVolumeLitres(tank);
  const otherVal = (document.getElementById('aq-dose-other') || {}).value || '';
  const pct = _aqDoseMode() === 'pct';
  const pc = l => vol ? `${Math.round(l / vol * 100)}%` : '';
  // [choice, big label, small label]
  const choices = [
    ...(_aqDose.wcLitres ? [['wc', 'This water change', `${aqVolTxt(_aqDose.wcLitres)}${vol ? ' · ' + pc(_aqDose.wcLitres) : ''}`]] : []),
    ...(pct ? AQ_DOSE_PCTS.map(n => ['p' + n, n + '%', aqVolTxt(vol * n / 100)])
            : _aqDoseVols(vol).map(v => ['v' + v, `${v} ${aqVolUnit()}`, pc(aqVolToL(v))])),
    ['whole', 'Whole tank', aqVolTxt(vol)], ['other', 'Other', aqVolWord()],
  ];
  const litres = _aqDoseLitres(tank);
  el.innerHTML = `
    ${course ? `<div class="aq-dose-label aq-dose-course">💊 Course dose ${course.n} of ${course.total}: ${aqEsc(aqFmtLabel(p))}</div><div class="aq-dose-label">Label: ${aqEsc(aqFmtLabel(base))}</div>`
      : `<div class="aq-dose-label">Label: ${aqEsc(aqFmtLabel(p))}</div>`}
    <div class="aq-form-label">How much water are you treating?</div>
    <div class="aq-feed-sched aq-wc-mode" role="radiogroup">
      <button role="radio" aria-checked="${!pct}" class="${!pct ? 'active' : ''}" onclick="aqDoseMode('vol')">${aqUS() ? 'Gallons' : 'Litres'}</button>
      <button role="radio" aria-checked="${pct}" class="${pct ? 'active' : ''}" onclick="aqDoseMode('pct')">Percentage</button>
    </div>
    <div class="aq-dose-choices">
      ${choices.map(([c, l, sub]) => `
        <button class="aq-dose-choice${_aqDose.choice === c ? ' active' : ''}" onclick="aqDoseChoose('${c}')">
          <b>${l}</b>${sub ? `<span>${sub}</span>` : ''}</button>`).join('')}
    </div>
    ${_aqDose.choice === 'other' ? `<input type="number" inputmode="decimal" min="0" step="0.5" id="aq-dose-other" placeholder="${aqUS() ? 'Gallons' : 'Litres'}" value="${aqEsc(otherVal)}" oninput="aqRenderDoseResult()">` : ''}
    <div class="aq-dose-result" id="aq-dose-result"></div>
    ${p.note ? `<div class="aq-dose-note">📝 ${aqEsc(p.note)}</div>` : ''}
    <div class="aq-hint">Always double-check against the product label.</div>
    <button class="aq-btn-primary" id="aq-dose-log" onclick="aqSubmitDose()">Log dose</button>
    ${_aqDoseScheduleHtml(tank, p)}
    ${_aqDoseCourseHtml(tank, p)}`;
  aqRenderDoseResult();
}

/** Medication (and "other"): start or see a course of treatment. */
function _aqDoseCourseHtml(tank, p) {
  const c = typeof aqCourseFor === 'function' ? aqCourseFor(tank, p.id) : null;
  if (!c && !['medication', 'other'].includes(p.type)) return '';
  const pr = c ? aqCourseProgress(c, _aqLogs.doses) : null;
  return `
    <button class="aq-setting aq-course-link" onclick="aqOpenCourseSheet('${p.id}')">
      <span><b>💊 ${c ? 'Course' : 'Start a course'}</b><span class="aq-setting-hint">${c ? `Dose ${Math.min(pr.given + 1, pr.total)} of ${pr.total} · edit or stop` : 'Several doses, days apart, as the label says'}</span></span><span class="aq-health-go">›</span>
    </button>`;
}

function aqRenderDoseResult() {
  const base = aqProductById(_aqDose.productId), tank = aqTankById(_aqOpenTankId);
  const out = document.getElementById('aq-dose-result');
  if (!base || !tank || !out) return;
  const p = _aqDoseProduct(tank, base).product;
  const litres = _aqDoseLitres(tank);
  out.innerHTML = litres > 0
    ? `<div class="aq-dose-amount">Add ${aqEsc(aqFmtDose(aqDoseFor(p, litres), p.unit))}</div><div class="aq-dose-for">for ${aqVolTxt(litres)} of water</div><div class="aq-sp-note">Worked out from the dose you entered — always check the product label, especially for medication.</div>`
    : `<div class="aq-dose-for">Enter how many ${aqVolWord()}</div>`;
  document.getElementById('aq-dose-log').disabled = !(litres > 0);
}

function aqSubmitDose() {
  const base = aqProductById(_aqDose.productId), tank = aqTankById(_aqOpenTankId);
  const litres = tank ? _aqDoseLitres(tank) : 0;
  if (!base || !(litres > 0)) return;
  const p = _aqDoseProduct(tank, base).product;
  AQ_HOST.closeSheet();
  const at = AQ_HOST.now();
  aqLogDose(tank.id, p, litres)
    .then(ref => { _aqCompleteLinked(tank.id, 'dose:' + p.id, at); aqPlayAnim('dose', tank.id); if (typeof aqCourseAfterDose === 'function') aqCourseAfterDose(tank.id, p.id, ref && ref.id); return ref; })
    .then(ref => AQ_HOST.toast(`🧴 ${p.name} dosed`, { label: 'Undo', onClick: () => ref.delete() }))
    .catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

// ── Dosing card (Water tab) ──────────────────────────────────────
function aqDosingCardHtml(tank, doses, rowsHtml, moreHtml) {
  if (!AQ_HOST.has('dosing')) return '';
  const lastFor = id => (doses || []).find(d => d.productId === id);
  const cond = aqConditioner(tank);
  const products = aqProductsFor(tank).map(p => {
    const last = lastFor(p.id);
    return `
      <div class="aq-prod-row">
        <div class="aq-prod-body" onclick="aqOpenDoseSheet('${p.id}')">
          <div class="aq-prod-name">${aqProductType(p).icon} ${aqEsc(p.name)}${cond && cond.id === p.id ? ' <span class="aq-prod-tag">Conditioner</span>' : ''}</div>
          <div class="aq-prod-meta">${aqEsc(aqFmtLabel(p))} · ${last ? `last dosed ${aqDaysAgo(last.at)}` : 'not dosed in this tank yet'}${typeof aqCourseFor === 'function' && aqCourseFor(tank, p.id) ? ' · 💊 course running' : ''}${aqDoseTask(tank, p.id) && aqDoseTask(tank, p.id).freqDays ? ` · ⏰ every ${aqDoseTask(tank, p.id).freqDays === 1 ? 'day' : aqDoseTask(tank, p.id).freqDays + ' days'}` : ''}</div>
        </div>
        <button class="aq-icon-btn" onclick="aqOpenProductSheet('${p.id}')" title="Edit ${aqEsc(p.name)}" aria-label="Edit ${aqEsc(p.name)}">✏️</button>
        <button class="aq-dose-go" onclick="aqOpenDoseSheet('${p.id}')">Dose</button>
      </div>`;
  }).join('');
  return `
    <div class="aq-card">
      <div class="aq-card-hdr">
        <div class="aq-card-title">🧴 Care products</div>
        <span class="aq-link" onclick="aqOpenProductSheet()">+ Add product</span>
      </div>
      ${products || '<div class="aq-feed-line">Add your conditioner, fertiliser or medication with the dose from its label — the app works out how much to add for any amount of water.</div>'}
      ${rowsHtml ? `<div class="aq-form-label" style="margin-top:12px">Recent doses</div><div class="aq-log-list">${rowsHtml}</div>${moreHtml}` : ''}
    </div>`;
}

Object.assign(window, {
  AQ_PRODUCT_TYPES, AQ_DOSE_UNITS, aqListenProducts, aqProductById, aqProductsFor, aqPrTank, aqPrCond, aqConditioner, aqDoseFor, aqFmtDose, aqFmtLabel,
  aqSaveProduct, aqDeleteProduct, aqLogDose,
  aqOpenProductSheet, aqProductTypeChanged, aqSubmitProduct, aqDeleteProductFromSheet,
  aqDoseTaskId, aqDoseTask, aqDoseSchedule,
  aqOpenDoseSheet, aqDoseChoose, aqDoseMode, aqRenderDose, aqRenderDoseResult, aqSubmitDose, aqDosingCardHtml,
});
