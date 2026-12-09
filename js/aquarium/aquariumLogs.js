/**
 * Aquarium — Log forms
 * ─────────────────────
 * Logging and editing water changes, test results and doses (the ✎ on log rows).
 */

// ── Editing log entries (✎ on each row) ─────────────────────────
let _aqEdit = null;   // { kind: 'waterChanges'|'params'|'doses'|'tap', id, entry } while a form is editing

/** Local YYYY-MM-DD for a Timestamp. */
function _aqDateKey(ts) {
  const d = ts && ts.toDate ? ts.toDate() : new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** When editing, keep the original time if the date wasn't changed. */
function _aqEntryTs(val) {
  if (_aqEdit && _aqEdit.entry.at && _aqDateKey(_aqEdit.entry.at) === val) return _aqEdit.entry.at;
  return aqTimestampFromInput(val);
}
/** Switch a form between "log new" and "edit" (title, save label, delete button). */
function _aqFormMode(prefix, title, saveLabel) {
  const t = document.getElementById('bs-title'); if (t) t.textContent = title;
  const save = document.getElementById(`${prefix}-save`); if (save) save.textContent = saveLabel;
  const del = document.getElementById(`${prefix}-delete`); if (del) del.style.display = _aqEdit ? '' : 'none';
}

function aqEditLog(kind, id) {
  const list = kind === 'tap' ? AQ_STATE.tapTests : _aqLogs[kind];
  const entry = (list || []).find(e => e.id === id);
  if (!entry) return;
  _aqEdit = { kind, id, entry };
  if (kind === 'waterChanges') aqOpenWaterChangeSheet(null, true);
  else if (kind === 'doses') aqOpenDoseEditSheet();
  else aqOpenParamsSheet({ tap: kind === 'tap', edit: true });
}

function aqDeleteEditing() {
  const e = _aqEdit; if (!e) return;
  _aqEdit = null;
  AQ_HOST.closeSheet();
  if (e.kind === 'tap') aqTapDelete(e.id); else aqDeleteLog(e.kind, e.id);
}

function aqOpenDoseEditSheet() {
  const e = _aqEdit.entry;
  _aqOpenSheet('aquarium-dose-edit', `Edit dose · ${e.name || ''}`);
  document.getElementById('aq-de-date').value = _aqDateKey(e.at);
  document.getElementById('aq-de-amount').value = e.amount != null ? e.amount : '';
  document.getElementById('aq-de-unit').textContent = (AQ_DOSE_UNITS.find(u => u.id === e.unit) || {}).many || e.unit || '';
  document.getElementById('aq-de-litres').value = e.litres != null ? aqVolNum(e.litres) : '';
  document.getElementById('aq-de-litres-label').textContent = `For how many ${aqVolWord()}`;
}

function aqSubmitDoseEdit() {
  const e = _aqEdit; if (!e) return;
  const amount = Number(document.getElementById('aq-de-amount').value);
  const litres = aqVolToL(document.getElementById('aq-de-litres').value);
  if (!(amount > 0)) { AQ_HOST.toast('Enter how much you added'); return; }
  const data = { at: _aqEntryTs(document.getElementById('aq-de-date').value), amount, litres: litres > 0 ? litres : e.entry.litres || 0 };
  _aqEdit = null;
  AQ_HOST.closeSheet();
  aqUpdateLogEntry(_aqOpenTankId, 'doses', e.id, data).then(() => AQ_HOST.toast('Dose updated')).catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

// Water change form: log it as a % of the tank or as an amount of water, from a few common
// options or "Other". Remembers which way you logged last time (this device).
const _aqWc = { mode: 'pct', value: AQ_DEFAULT_WC_PERCENT, other: false, dose: true, condId: null };
const AQ_WC_PCTS = [10, 20, 25, 30, 50];
const _aqWcVols = () => aqUS() ? [1, 2, 3, 5, 10] : [5, 10, 15, 20, 30];   // in the user's unit

function aqOpenWaterChangeSheet(percent, editing) {
  if (!editing) _aqEdit = null;
  _aqOpenSheet('aquarium-wc', 'Log Water Change');
  const e = _aqEdit && _aqEdit.entry;
  document.getElementById('aq-wc-date').value = e ? _aqDateKey(e.at) : AQ_HOST.todayKey();
  document.getElementById('aq-wc-notes').value = e ? (e.notes || '') : '';
  if (e) Object.assign(_aqWc, { mode: 'pct', value: Number(e.percent) || AQ_DEFAULT_WC_PERCENT });
  else if (percent) Object.assign(_aqWc, { mode: 'pct', value: percent });
  else {
    const mode = AQ_HOST.local.get('wcMode') === 'vol' ? 'vol' : 'pct';
    const last = Number(AQ_HOST.local.get('wcValue'));
    Object.assign(_aqWc, { mode, value: last > 0 ? last : (mode === 'pct' ? AQ_DEFAULT_WC_PERCENT : _aqWcVols()[1]) });
  }
  const presets = _aqWc.mode === 'pct' ? AQ_WC_PCTS : _aqWcVols();
  _aqWc.other = !presets.includes(_aqWc.value);
  // The tank's water conditioner: how much to add for this much new water, logged with the change
  const cond = aqConditioner(aqTankById(_aqOpenTankId));
  Object.assign(_aqWc, { dose: true, condId: cond ? cond.id : null });
  _aqFormMode('aq-wc', e ? 'Edit Water Change' : 'Log Water Change', e ? 'Save Changes' : 'Save Water Change');
  aqRenderWcAmount();
}

function aqWcMode(mode) {
  if (_aqWc.mode === mode) return;
  const vol = aqVolumeLitres(aqTankById(_aqOpenTankId));
  const { litres } = _aqWcAmount();
  _aqWc.mode = mode;
  // Carry the amount across, then snap to the nearest option
  const v = mode === 'pct' ? (vol ? litres / vol * 100 : AQ_DEFAULT_WC_PERCENT) : aqVolNum(litres);
  const presets = mode === 'pct' ? AQ_WC_PCTS : _aqWcVols();
  _aqWc.value = presets.reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a);
  _aqWc.other = false;
  aqRenderWcAmount();
}

function aqWcPick(v) {
  if (v === 'other') { _aqWc.other = true; aqRenderWcAmount(); setTimeout(() => { const i = document.getElementById('aq-wc-other'); if (i) i.focus(); }, 50); return; }
  _aqWc.other = false; _aqWc.value = v; aqRenderWcAmount();
}

/** { percent, litres } from the form. */
function _aqWcAmount() {
  const vol = aqVolumeLitres(aqTankById(_aqOpenTankId));
  if (_aqWc.mode === 'pct') {
    const percent = _aqWc.value;
    return { percent, litres: Math.round(vol * percent / 10) / 10 };
  }
  const litres = Math.round(aqVolToL(_aqWc.value) * 10) / 10;
  return { percent: vol ? Math.round(litres / vol * 1000) / 10 : 0, litres };
}

function aqRenderWcAmount() {
  const el = document.getElementById('aq-wc-amount'); if (!el) return;
  const vol = aqVolumeLitres(aqTankById(_aqOpenTankId));
  const pct = _aqWc.mode === 'pct';
  const presets = pct ? AQ_WC_PCTS : _aqWcVols().filter(v => !vol || aqVolToL(v) <= vol);
  const chip = v => {
    const other = pct ? `${aqVolTxt(vol * v / 100)}` : vol ? `${Math.round(aqVolToL(v) / vol * 100)}%` : '';
    return `<button class="aq-dose-choice${!_aqWc.other && _aqWc.value === v ? ' active' : ''}" onclick="aqWcPick(${v})"><b>${pct ? v + '%' : v + ' ' + aqVolUnit()}</b>${other ? `<span>${other}</span>` : ''}</button>`;
  };
  el.innerHTML = `
    <div class="aq-form-label">How much did you change?</div>
    <div class="aq-feed-sched aq-wc-mode" role="radiogroup">
      <button role="radio" aria-checked="${pct}" class="${pct ? 'active' : ''}" onclick="aqWcMode('pct')">Percentage</button>
      <button role="radio" aria-checked="${!pct}" class="${!pct ? 'active' : ''}" onclick="aqWcMode('vol')">${aqUS() ? 'Gallons' : 'Litres'}</button>
    </div>
    <div class="aq-dose-choices">${presets.map(chip).join('')}
      <button class="aq-dose-choice${_aqWc.other ? ' active' : ''}" onclick="aqWcPick('other')"><b>Other</b><span>${pct ? '%' : aqVolWord()}</span></button>
    </div>
    ${_aqWc.other ? `<input type="number" inputmode="decimal" min="0" step="any" id="aq-wc-other" value="${_aqWc.value || ''}"
        placeholder="${pct ? '% of the tank' : aqUS() ? 'Gallons' : 'Litres'}" oninput="_aqWc.value = Number(this.value) || 0; aqPreviewWaterChange()">` : ''}`;
  aqPreviewWaterChange();
}

function aqPreviewWaterChange() {
  const { percent, litres } = _aqWcAmount();
  document.getElementById('aq-wc-litres').textContent = percent > 0
    ? (_aqWc.mode === 'pct' ? `≈ ${aqVolNum(litres)} ${aqVolWord()}` : `≈ ${Math.round(percent)}% of the tank`) : '';
  _aqWcCondRender(litres);
  return litres;
}

/** Conditioner products to choose from: the ones typed as conditioner, plus the tank's chosen one. */
function _aqWcConditioners() {
  const tank = aqTankById(_aqOpenTankId), cur = aqConditioner(tank);
  const list = (AQ_STATE.products || []).filter(p => p.type === 'conditioner');
  return cur && !list.some(p => p.id === cur.id) ? [cur, ...list] : list;
}

/** In the water change form: "Add 6 ml of Prime" for the new water, and log it too. */
function _aqWcCondRender(litres) {
  const el = document.getElementById('aq-wc-cond'); if (!el) return;
  if (_aqEdit || !AQ_HOST.has('dosing')) { el.innerHTML = ''; return; }
  const list = _aqWcConditioners();
  if (!list.length) {
    el.innerHTML = `<button class="aq-setting aq-wc-cond-add" onclick="aqOpenProductSheet(null, 'conditioner')">
      <span><b>💧 Water conditioner</b><span class="aq-setting-hint">Add yours, with the dose from its label, and the app will say how much to add for each water change</span></span><span class="aq-health-go">›</span></button>`;
    return;
  }
  const p = aqProductById(_aqWc.condId) || list[0];
  _aqWc.condId = p.id;
  el.innerHTML = `
    <div class="aq-wc-cond${_aqWc.dose ? '' : ' aq-wc-cond-off'}">
      <div class="aq-wc-cond-top">
        <span class="aq-wc-cond-icon">💧</span>
        <div class="aq-wc-cond-body">
          ${litres > 0 ? `<div class="aq-wc-cond-amt">Add ${aqEsc(aqFmtDose(aqDoseFor(p, litres), p.unit))} of ${aqEsc(p.name)}</div>
          <div class="aq-wc-cond-for">for ${aqVolTxt(litres)} of new water · label: ${aqEsc(aqFmtLabel(p))}</div>` : `<div class="aq-wc-cond-for">Pick how much you changed to see how much ${aqEsc(p.name)} to add</div>`}
        </div>
      </div>
      ${list.length > 1 ? `<div class="aq-chips aq-wc-cond-pick">${list.map(x => `<button class="aq-chip${x.id === p.id ? ' active' : ''}" onclick="_aqWc.condId='${x.id}'; aqPreviewWaterChange()">${aqEsc(x.name)}</button>`).join('')}</div>` : ''}
      <label class="aq-check-row aq-wc-cond-log"><input type="checkbox" ${_aqWc.dose ? 'checked' : ''} onchange="_aqWc.dose = this.checked; aqPreviewWaterChange()"> Log this dose with the water change</label>
    </div>`;
}

function aqSubmitWaterChange() {
  const { percent, litres } = _aqWcAmount();
  if (!percent || percent <= 0 || percent > 100) { AQ_HOST.toast(_aqWc.mode === 'pct' ? 'Enter a % between 1 and 100' : 'That\'s more water than the tank holds'); return; }
  if (!_aqEdit) { AQ_HOST.local.set('wcMode', _aqWc.mode); AQ_HOST.local.set('wcValue', String(_aqWc.value)); }
  const at = _aqEntryTs(document.getElementById('aq-wc-date').value);
  const notes = document.getElementById('aq-wc-notes').value.trim();
  AQ_HOST.closeSheet();
  if (_aqEdit) {
    const id = _aqEdit.id; _aqEdit = null;
    aqUpdateLogEntry(_aqOpenTankId, 'waterChanges', id, { at, percent, litres, notes })
      .then(() => AQ_HOST.toast('Water change updated 💧')).catch(() => AQ_HOST.toast('⚠️ Could not save'));
    return;
  }
  const tankId = _aqOpenTankId;
  const cond = AQ_HOST.has('dosing') && _aqWc.dose && litres > 0 ? aqProductById(_aqWc.condId) : null;
  aqAddWaterChange(tankId, { at, percent, litres, notes })
    .then(async () => {
      aqPlayAnim('waterChange', tankId);
      if (!cond) { AQ_HOST.toast('Water change logged 💧'); return; }
      // The conditioner dose goes in the log too (and ticks off a dose reminder for it)
      await aqLogDose(tankId, cond, litres, at);
      if (typeof _aqCompleteLinked === 'function') _aqCompleteLinked(tankId, 'dose:' + cond.id, at);
      // Remember it as this tank's conditioner
      const tank = aqTankById(tankId);
      if (tank && tank.conditionerId !== cond.id) aqUpdateTank(tankId, { conditionerId: cond.id }).catch(() => {});
      AQ_HOST.toast(`Water change and ${cond.name} logged 💧`);
    })
    .catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

let _aqParamsForTap = false;
/** Test results form; { tap: true } logs a tap water test instead of a tank test. */
function aqOpenParamsSheet(opts) {
  if (!(opts && opts.edit)) _aqEdit = null;
  _aqParamsForTap = !!(opts && opts.tap);
  _aqOpenSheet('aquarium-params', _aqParamsForTap ? '🚰 Log Tap Water Test' : 'Log Test Results');
  const e = _aqEdit && _aqEdit.entry;
  document.getElementById('aq-p-date').value = e ? _aqDateKey(e.at) : AQ_HOST.todayKey();
  document.getElementById('aq-p-fields').innerHTML = (_aqParamsForTap ? AQ_TAP_PARAMS : AQ_PARAMS).map(p => `
    <label class="aq-p-field">
      <span>${p.label}${aqParamUnit(p) ? ' <em>' + aqParamUnit(p) + '</em>' : ''}</span>
      <input type="number" inputmode="decimal" step="${p.step}" min="0" id="aq-p-${p.id}" value="${e && e[p.id] != null && e[p.id] !== '' ? aqEsc(aqParamVal(p, e[p.id])) : ''}">
    </label>`).join('');
  document.getElementById('aq-p-notes').value = e ? (e.notes || '') : '';
  _aqFormMode('aq-p', e ? (_aqParamsForTap ? '🚰 Edit Tap Water Test' : 'Edit Test Results') : (_aqParamsForTap ? '🚰 Log Tap Water Test' : 'Log Test Results'),
    e ? 'Save Changes' : 'Save Results');
}

function aqSubmitParams() {
  const reading = { at: _aqEntryTs(document.getElementById('aq-p-date').value),
                    notes: document.getElementById('aq-p-notes').value.trim() };
  let any = false;
  (_aqParamsForTap ? AQ_TAP_PARAMS : AQ_PARAMS).forEach(p => {
    const v = document.getElementById('aq-p-' + p.id).value;
    reading[p.id] = v === '' ? null : aqParamFromInput(p, v);
    if (v !== '') any = true;
  });
  if (!any) { AQ_HOST.toast('Enter at least one result'); return; }
  AQ_HOST.closeSheet();
  if (_aqEdit) {
    const { kind, id } = _aqEdit; _aqEdit = null;
    const save = kind === 'tap' ? AQ_HOST.db().collection('aquariumTapWater').doc(id).update(reading)
                                : aqUpdateLogEntry(_aqOpenTankId, 'params', id, reading);
    save.then(() => AQ_HOST.toast(kind === 'tap' ? '🚰 Tap test updated' : 'Test results updated 🧪')).catch(() => AQ_HOST.toast('⚠️ Could not save'));
    return;
  }
  if (_aqParamsForTap) {
    aqAddTapTest(reading).then(() => AQ_HOST.toast('🚰 Tap water test logged')).catch(() => AQ_HOST.toast('⚠️ Could not save'));
    return;
  }
  const tankId = _aqOpenTankId;
  aqAddParams(tankId, reading)
    .then(() => {
      aqPlayAnim('test', tankId);
      const t = aqTankById(tankId);
      const a = t && aqWaterChangeAdvice({ ...t, lastParams: reading, lastWaterChange: null });
      if (a && a.percent) AQ_HOST.toast(`💧 ${a.reasons.map(r => r.param.label).join(' & ')} high — ${a.percent}% water change recommended`,
        { label: 'Log it', onClick: () => aqOpenWaterChangeSheet(a.percent) });
      else if (a) AQ_HOST.toast(`💧 ${a.reasons.map(r => r.param.label).join(' & ')} above range — see the tank's Water tab`);
      else AQ_HOST.toast('Test results logged 🧪');
    })
    .catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

function aqDeleteLog(kind, entryId) {
  const tankId = _aqOpenTankId;
  aqDeleteLogEntry(tankId, kind, entryId)
    .then(restore => AQ_HOST.toast('Entry deleted', { label: 'Undo', onClick: () => restore().then(() => AQ_HOST.toast('Entry restored')) }))
    .catch(() => AQ_HOST.toast('⚠️ Delete failed'));
}

Object.assign(window, {
  aqOpenWaterChangeSheet, aqPreviewWaterChange, aqWcMode, aqWcPick, aqRenderWcAmount, aqSubmitWaterChange, aqOpenParamsSheet, aqSubmitParams, aqDeleteLog, aqEditLog, aqDeleteEditing, aqSubmitDoseEdit,
});
