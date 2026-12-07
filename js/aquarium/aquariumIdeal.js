/**
 * Aquarium — Ideal ranges
 * ────────────────────────
 * Each tank's healthy range per parameter: the summary card on the Water tab,
 * the slider sheet, and suggestions from the fish guide.
 */

// ── Ideal ranges (per tank, set by hand) ─────────────────────────
function _aqFmtNum(v) { return Math.round(v * 100) / 100; }

/** A suggested range kept within the slider's scale (e.g. goldfish down to 10°C → 15°C). */
function _aqClampToScale(paramId, r) {
  const param = AQ_PARAMS.find(x => x.id === paramId);
  return [Math.max(param.scale[0], Math.min(r[0], param.scale[1])), Math.min(param.scale[1], Math.max(r[1], param.scale[0]))];
}

/** 'none' (nothing set) · 'recommended' (pH/GH/KH/temp match the fish guide) · 'custom' */
function aqIdealSource(tank) {
  if (!AQ_PARAMS.some(p => aqIdeal(tank, p.id))) return 'none';
  if (!(tank.fish || []).length) return 'custom';
  const s = aqSuggestRanges(tank);
  const sugg = AQ_SUGGEST_PARAMS.filter(p => s.ranges[p.id]);
  return sugg.length && sugg.every(p => {
    const cur = aqIdeal(tank, p.id), want = _aqClampToScale(p.id, s.ranges[p.id]);
    return cur && cur[0] === want[0] && cur[1] === want[1];
  }) ? 'recommended' : 'custom';
}

/** Details tab: the ranges as small tiles, where they came from, and a Change button. */
function _aqIdealSummaryHtml(tank) {
  const set = AQ_PARAMS.filter(p => aqIdeal(tank, p.id));
  const src = aqIdealSource(tank);
  const canRecommend = (tank.fish || []).some(f => aqMatchSpecies(f.name));
  const tiles = set.map(p => { const r = aqIdeal(tank, p.id); return `
    <div class="aq-param-tile">
      <div class="aq-param-val aq-ideal-tile-val">${_aqFmtNum(aqParamVal(p, r[0]))}–${_aqFmtNum(aqParamVal(p, r[1]))}</div>
      <div class="aq-param-lbl">${p.label}${aqParamUnit(p) ? ' <span>' + aqParamUnit(p) + '</span>' : ''}</div>
    </div>`; }).join('');
  const status = src === 'none' ? 'No ranges set yet'
    : src === 'recommended' ? '<span class="aq-ideal-src rec">✓ Recommended ranges applied</span>'
    : '<span class="aq-ideal-src">✎ Custom ranges applied</span>';
  return `
    <div class="aq-card">
      <div class="aq-card-title">🎯 Ideal ranges</div>
      ${set.length ? `<div class="aq-param-grid">${tiles}</div>` : `<div class="aq-hint" style="margin-top:0">Ideal ranges drive the 💧 health drop, the test results, the chart and water change advice.${canRecommend ? ' Recommended ranges are ready for your fish.' : ''}</div>`}
      <div class="aq-ideal-foot">
        <div class="aq-ideal-status">${status}</div>
        <button class="aq-dose-go" onclick="aqOpenIdealSheet()">${set.length ? 'Change ranges' : 'Set ranges'}</button>
      </div>
    </div>`;
}

/** The sliders (+ suggestions), shown in a bottom sheet from "Change ranges". */
function _aqIdealRowsHtml(tank) {
  const rows = AQ_PARAMS.map(p => {
    const r = aqIdeal(tank, p.id);
    const [smin, smax] = p.scale;
    if (!r) {
      return `
        <div class="aq-ideal-row off">
          <div class="aq-ideal-head"><b>${p.label}</b>${aqParamUnit(p) ? ` <span>${aqParamUnit(p)}</span>` : ''}
            <button class="aq-link-btn" onclick="aqSetIdeal('${tank.id}','${p.id}',[${smin},${smax}])">+ Set range</button></div>
        </div>`;
    }
    const pct = v => ((v - smin) / (smax - smin) * 100).toFixed(1);
    return `
      <div class="aq-ideal-row" data-param="${p.id}">
        <div class="aq-ideal-head"><b>${p.label}</b>${aqParamUnit(p) ? ` <span>${aqParamUnit(p)}</span>` : ''}
          <span class="aq-ideal-val" id="aq-ideal-val-${p.id}">${_aqFmtNum(aqParamVal(p, r[0]))} – ${_aqFmtNum(aqParamVal(p, r[1]))}</span>
          <button class="aq-remove" onclick="aqSetIdeal('${tank.id}','${p.id}',null)" aria-label="Stop tracking ${p.label}">✕</button></div>
        <div class="aq-dual" style="--lo:${pct(r[0])}%;--hi:${pct(r[1])}%">
          <div class="aq-dual-track"></div>
          <input type="range" min="${smin}" max="${smax}" step="${p.step}" value="${r[0]}" aria-label="${p.label} minimum"
            oninput="aqIdealInput(this,'${p.id}',0)" onchange="aqIdealCommit('${tank.id}','${p.id}')">
          <input type="range" min="${smin}" max="${smax}" step="${p.step}" value="${r[1]}" aria-label="${p.label} maximum"
            oninput="aqIdealInput(this,'${p.id}',1)" onchange="aqIdealCommit('${tank.id}','${p.id}')">
        </div>
      </div>`;
  }).join('');
  return `
    <div class="aq-hint" style="margin-top:0">Drag to set the healthy range for this tank. These drive the 💧 health drop, the test results, the chart and water change advice.</div>
    ${_aqSuggestHtml(tank)}
    ${rows}
    <button class="aq-btn-primary" style="margin-top:14px" onclick="AQ_HOST.closeSheet()">Done</button>`;
}

let _aqIdealDragging = false;
function aqOpenIdealSheet() {
  _aqOpenSheet('aquarium-ideal', '🎯 Ideal ranges');
  aqRenderIdealSheet();
}
function aqRenderIdealSheet() {
  const el = document.getElementById('aq-ideal-sheet');
  const tank = aqTankById(_aqOpenTankId);
  if (!el || !tank || _aqIdealDragging) return;
  el.innerHTML = _aqIdealRowsHtml(tank);
}

/** Details tab: tank size + ideal ranges (equipment will live here too). */
/** "Suggested for your fish" — from the species guide (aquariumSpecies.js). */
function _aqSuggestHtml(tank) {
  if (!(tank.fish || []).length) return '';
  const s = aqSuggestRanges(tank);
  const fmt = (p, r) => `${p.label} ${aqParamVal(p, r[0])}–${aqParamVal(p, r[1])}${aqParamUnit(p) ? ' ' + aqParamUnit(p) : ''}`;
  const suggested = AQ_SUGGEST_PARAMS.filter(p => s.ranges[p.id]);
  const applied = suggested.length && suggested.every(p => {
    const cur = aqIdeal(tank, p.id), want = _aqClampToScale(p.id, s.ranges[p.id]); return cur && cur[0] === want[0] && cur[1] === want[1];
  });
  const who = s.matched.map(m => `${aqEsc(m.sp[0])}${Number(m.qty) > 1 ? ' ×' + aqEsc(m.qty) : ''}`).join(', ');
  return `
    <div class="aq-suggest">
      <div class="aq-suggest-title">💡 Suggested for your fish</div>
      ${s.matched.length ? `<div class="aq-suggest-who">${who}</div>` : ''}
      ${suggested.length ? `<div class="aq-suggest-vals">${suggested.map(p => fmt(p, s.ranges[p.id])).join(' · ')}</div>` : ''}
      ${s.conflicts.map(c => `<div class="aq-suggest-warn">⚠️ No shared ${c.param.label} range: ${aqEsc(c.low.sp[0])} (up to ${aqParamVal(c.param, c.low.sp[c.param.idx][1])}${aqParamUnit(c.param) ? ' ' + aqParamUnit(c.param) : ''}) vs ${aqEsc(c.high.sp[0])} (from ${aqParamVal(c.param, c.high.sp[c.param.idx][0])}${aqParamUnit(c.param) ? ' ' + aqParamUnit(c.param) : ''})</div>`).join('')}
      ${s.unknown.length ? `<div class="aq-suggest-unknown">Not in the guide: ${s.unknown.map(aqEsc).join(', ')}</div>` : ''}
      ${!s.matched.length ? '<div class="aq-suggest-unknown">None of these fish are in the guide yet — pick names from the suggestions when adding fish.</div>' : ''}
      ${suggested.length ? (applied
        ? '<div class="aq-suggest-done">✓ Applied</div>'
        : `<button class="aq-suggest-btn" onclick="aqApplySuggested('${tank.id}')">Apply</button>`) : ''}
      <div class="aq-suggest-note">A general guide — check your own fish's needs.</div>
    </div>`;
}

async function aqApplySuggested(tankId) {
  const tank = aqTankById(tankId); if (!tank) return;
  const s = aqSuggestRanges(tank);
  const prev = {}, upd = {};
  AQ_SUGGEST_PARAMS.filter(p => s.ranges[p.id]).forEach(p => {
    prev[`ideal.${p.id}`] = aqIdeal(tank, p.id) || AQ_HOST.deleteField();
    upd[`ideal.${p.id}`] = _aqClampToScale(p.id, s.ranges[p.id]);
  });
  if (!Object.keys(upd).length) return;
  await aqUpdateTank(tankId, upd);
  AQ_HOST.toast('🎯 Suggested ranges applied', { label: 'Undo', onClick: () => aqUpdateTank(tankId, prev) });
}

/** Live update while dragging (keeps min ≤ max, updates the label and track fill). */
function aqIdealInput(input, paramId, which) {
  _aqIdealDragging = true;
  const row = input.closest('.aq-ideal-row');
  const [a, b] = row.querySelectorAll('input[type=range]');
  let lo = Number(a.value), hi = Number(b.value);
  if (lo > hi) { if (which === 0) { lo = hi; a.value = lo; } else { hi = lo; b.value = hi; } }
  const p = AQ_PARAMS.find(x => x.id === paramId);
  const pct = v => ((v - p.scale[0]) / (p.scale[1] - p.scale[0]) * 100).toFixed(1) + '%';
  const dual = row.querySelector('.aq-dual');
  dual.style.setProperty('--lo', pct(lo)); dual.style.setProperty('--hi', pct(hi));
  // Keep the thumb you're dragging on top when they meet
  a.style.zIndex = which === 0 ? 3 : 2; b.style.zIndex = which === 1 ? 3 : 2;
  document.getElementById('aq-ideal-val-' + paramId).textContent = `${_aqFmtNum(aqParamVal(p, lo))} – ${_aqFmtNum(aqParamVal(p, hi))}`;
}

function aqIdealCommit(tankId, paramId) {
  _aqIdealDragging = false;
  const row = document.querySelector(`.aq-ideal-row[data-param="${paramId}"]`);
  if (!row) return;
  const [a, b] = row.querySelectorAll('input[type=range]');
  aqSetIdeal(tankId, paramId, [Number(a.value), Number(b.value)]);
}

function aqSetIdeal(tankId, paramId, range) {
  return aqUpdateTank(tankId, { [`ideal.${paramId}`]: range ? range : AQ_HOST.deleteField() });
}

Object.assign(window, {
  aqIdealInput, aqIdealCommit, aqSetIdeal, aqApplySuggested, aqOpenIdealSheet, aqRenderIdealSheet, aqIdealSource,
});
