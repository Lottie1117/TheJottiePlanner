/**
 * Aquarium — Residents: names, moving tanks, and the hall of fame
 * ─────────────────────────────────────────────────────────────────
 * Each fish entry on a tank (tank.fish[i]) can carry:
 *   nick   — a name: the fish's own name when there's one, or a group nickname
 *   names  — individually named fish within a group (["Wonky", …])
 *   since  — when they joined this tank
 * tank.pastFish keeps former residents for the hall of fame:
 *   [{ species, name?, count, from?, to, reason: 'died'|'rehomed'|'moved', toTank?, variant? }]
 * Each hall of fame entry can be edited (✎) — name, colour, species, count, reason — or removed.
 *
 * Tapping a fish tile opens the "About your fish" sheet (names, guide card,
 * move to another tank, say goodbye).
 */

let _aqFishIdx = null;   // which tank.fish entry the sheet is showing

function _aqFishEntry() {
  const tank = aqTankById(_aqOpenTankId);
  return tank && _aqFishIdx != null ? (tank.fish || [])[_aqFishIdx] || null : null;
}

/** Title for a tile: the fish's name or group nickname, else the species. */
function aqFishTitle(f) { return (f && f.nick) || ''; }

function _aqSaveFish(patch) {
  const tank = aqTankById(_aqOpenTankId);
  if (!tank || _aqFishIdx == null) return Promise.resolve();
  const list = [...(tank.fish || [])];
  if (!list[_aqFishIdx]) return Promise.resolve();
  list[_aqFishIdx] = { ...list[_aqFishIdx], ...patch };
  return aqSetLivestock(tank.id, 'fish', list);
}

function aqFishSetNotes(v) { _aqSaveFish({ notes: v.trim() || null }); }

// Sex: one fish picks Male / Female / Not sure; a group counts males and females, the rest not sure
/** Show the change straight away, then save it (the saved copy catches up a moment later). */
function _aqFishSexSave(patch) {
  const f = _aqFishEntry(); if (!f) return;
  Object.assign(f, patch);
  aqRenderFishSheet();
  _aqSaveFish(patch);
}
function aqFishSetSex(v) { _aqFishSexSave({ sex: v || null }); }
function aqFishSexStep(key, d) {
  const f = _aqFishEntry(); if (!f) return;
  const s = aqFishSex(f);
  const next = Math.max(0, s[key] + d);
  if (d > 0 && !s.unsure) return;   // everyone's already counted
  _aqFishSexSave({ [key]: next || null });
}
function _aqFishSexHtml(f) {
  const s = aqFishSex(f);
  if (s.qty === 1) return `
      <div class="aq-form-label">Sex <span class="aq-opt">(optional)</span></div>
      ${aqSegHtml([['m', 'Male'], ['f', 'Female'], ['', 'Not sure']], f.sex === 'm' || f.sex === 'f' ? f.sex : '', v => `aqFishSetSex('${v}')`)}`;
  const row = (key, label) => `
      <div class="aq-stock-row aq-sex-row">
        <div class="aq-stock-name">${label}</div>
        <div class="aq-stepper">
          <button onclick="aqFishSexStep('${key}', -1)" aria-label="Fewer ${label.toLowerCase()}"${s[key] ? '' : ' disabled'}>−</button>
          <span>${s[key]}</span>
          <button onclick="aqFishSexStep('${key}', 1)" aria-label="More ${label.toLowerCase()}"${s.unsure ? '' : ' disabled'}>+</button>
        </div>
      </div>`;
  return `
      <div class="aq-form-label">Sex <span class="aq-opt">(optional)</span></div>
      <div class="aq-sex-box">${row('male', 'Male')}${row('female', 'Female')}
        <div class="aq-hint">${s.unsure ? `${s.unsure} not sure` : 'Everyone counted'}</div></div>`;
}

// ── The sheet ────────────────────────────────────────────────────
function aqOpenFishSheet(idx) {
  _aqFishIdx = idx;
  const f = _aqFishEntry(); if (!f) return;
  _aqOpenSheet('aquarium-fish', '');
  aqRenderFishSheet();
}

function aqRenderFishSheet() {
  const el = document.getElementById('aq-fish-sheet');
  const f = _aqFishEntry();
  if (!el || !f) return;
  const tank = aqTankById(_aqOpenTankId);
  const qty = Number(f.qty) || 1;
  const sp = aqMatchSpecies(f.name), art = sp && aqSpeciesArt(sp, f.variant);
  const variants = sp ? aqSpeciesVariants(sp) : [];
  const names = f.names || [];
  const others = AQ_STATE.tanks.filter(t => t.id !== tank.id);
  const nameBlock = qty === 1 ? `
      <div class="aq-form-label">What's their name?</div>
      <input type="text" id="aq-fs-nick" value="${aqEsc(f.nick || '')}" placeholder="e.g. Pebbles" maxlength="40" onchange="aqFishSetNick(this.value)">`
    : `
      <div class="aq-form-label">Group nickname <span class="aq-opt">(optional)</span></div>
      <input type="text" id="aq-fs-nick" value="${aqEsc(f.nick || '')}" placeholder="e.g. The Neon Squad" maxlength="40" onchange="aqFishSetNick(this.value)">
      <div class="aq-form-label">Named fish <span class="aq-opt">(optional)</span></div>
      ${names.map((n, i) => `
        <div class="aq-fs-name-row">
          <input type="text" value="${aqEsc(n)}" maxlength="40" onchange="aqFishRename(${i}, this.value)" aria-label="Name">
          <button class="aq-remove" onclick="aqFishUnname(${i})" aria-label="Remove name">✕</button>
        </div>`).join('')}
      ${names.length < qty ? `<button class="aq-link-btn" onclick="aqFishAddName()">＋ Name one</button>` : ''}`;
  el.innerHTML = `
    ${variants.length ? `
    <div class="aq-fs-variant">
      <button class="aq-fs-arrow" onclick="aqFishVariant(-1)" aria-label="Previous colour">‹</button>
      <div class="aq-fs-variant-pic"><img src="${art}" alt=""><div class="aq-fs-variant-name">${aqEsc(aqVariantLabel(sp, f.variant))}</div></div>
      <button class="aq-fs-arrow" onclick="aqFishVariant(1)" aria-label="Next colour">›</button>
    </div>
    ${qty > 1 ? `<div class="aq-fs-split"><button class="aq-link-btn" onclick="aqFishSplit()">Not all the same colour? Split some off</button></div>` : ''}` : ''}
    <div class="aq-fs-head">
      ${variants.length ? '' : art ? `<img src="${art}" alt="">` : '<span class="aq-fish-tile-none">🐟</span>'}
      <div>
        <div class="aq-fs-title">${aqEsc(f.nick || f.name)}</div>
        <div class="aq-fs-sub">${f.nick ? aqEsc(f.name) + ' · ' : ''}${qty} in ${aqEsc(tank.name)}${f.since ? ` · ${aqAgeTxt(f.since.toDate())} with you` : ''}</div>
      </div>
    </div>
    ${nameBlock}
    ${_aqFishSexHtml(f)}
    <div class="aq-form-label">With you since</div>
    <input type="date" class="aq-since-input" value="${f.since && f.since.toDate ? _aqKey(f.since.toDate()) : ''}" max="${_aqKey(new Date())}" onchange="aqFishSetSince(this.value)" aria-label="With you since">
    <div class="aq-form-label">Notes <span class="aq-opt">(optional)</span></div>
    <textarea id="aq-fs-notes" class="aq-fs-notes" maxlength="1000" placeholder="Personality, quirks, where they came from…" onchange="aqFishSetNotes(this.value)">${aqEsc(f.notes || '')}</textarea>
    <div class="aq-fs-actions">
      ${sp ? `<button class="aq-btn-ghost" onclick="AQ_HOST.closeSheet(); aqShowSpecies(${AQ_SPECIES.indexOf(sp)}, { fromTank: true })">Guide card</button>` : ''}
      ${others.length ? `<button class="aq-btn-ghost" onclick="aqFishMoveStart()">Move to another tank</button>` : ''}
      <button class="aq-btn-ghost" onclick="aqFishGoodbyeStart()">Say goodbye</button>
    </div>
    ${aqFishGlimmersHtml(f)}
    <div id="aq-fs-step"></div>`;
}

/** ‹ › on the sheet: pick the colour variant closest to your fish. */
function aqFishVariant(dir) {
  const f = _aqFishEntry(); if (!f) return;
  const v = aqSpeciesVariants(f.name); if (!v.length) return;
  const i = Math.max(0, v.findIndex(x => x[0] === f.variant));
  const next = v[(i + dir + v.length) % v.length][0];
  _aqSaveFish({ variant: next === v[0][0] ? null : next }).then(aqRenderFishSheet);
}

/** Split some of a group off into their own entry, so they can be a different colour. */
async function aqFishSplit() {
  const tank = aqTankById(_aqOpenTankId), f = _aqFishEntry(); if (!tank || !f) return;
  const qty = Number(f.qty) || 1;
  const val = await AQ_HOST.prompt(`How many of your ${qty} ${f.name} are a different colour?`, { title: 'Split off a colour', defaultValue: '1', confirmLabel: 'Split' });
  const n = Math.min(qty - 1, Math.max(0, parseInt(val, 10) || 0));
  if (!n) return;
  const v = aqSpeciesVariants(f.name);
  const i = Math.max(0, v.findIndex(x => x[0] === f.variant));
  const other = v[(i + 1) % v.length][0];
  const list = [...(tank.fish || [])];
  list[_aqFishIdx] = { ...f, qty: qty - n };
  list.splice(_aqFishIdx + 1, 0, { name: f.name, qty: n, since: f.since || AQ_HOST.now(), variant: other === v[0][0] ? null : other });
  await aqSetLivestock(tank.id, 'fish', list);
  _aqFishIdx = _aqFishIdx + 1;   // show the new group so its colour can be picked
  aqRenderFishSheet();
  AQ_HOST.toast(`Split off ${n} — pick their colour with ‹ ›`);
}

function aqFishSetNick(v) { _aqSaveFish({ nick: v.trim() || null }); }
function aqFishRename(i, v) {
  const f = _aqFishEntry(); if (!f) return;
  const names = [...(f.names || [])]; names[i] = v.trim();
  _aqSaveFish({ names: names.filter(Boolean) });
}
function aqFishUnname(i) {
  const f = _aqFishEntry(); if (!f) return;
  const names = [...(f.names || [])]; names.splice(i, 1);
  _aqSaveFish({ names }).then(aqRenderFishSheet);
}
async function aqFishAddName() {
  const f = _aqFishEntry(); if (!f) return;
  const n = await AQ_HOST.prompt('Which one are you naming?', { title: `Name a ${f.name}`, placeholder: 'e.g. Wonky', confirmLabel: 'Add' });
  if (!n) return;
  await _aqSaveFish({ names: [...(f.names || []), n.trim()] });
  aqRenderFishSheet();
}

// ── Choosing which fish (for moving / goodbyes) ──────────────────
// Named fish are picked individually; the rest are a count.
function _aqPickerHtml(f, verb) {
  const qty = Number(f.qty) || 1, names = f.names || [];
  if (qty === 1) return '';
  const unnamed = qty - names.length;
  return `
    ${names.length ? `<div class="aq-fs-pick">${names.map((n, i) => `
      <label class="aq-check-row"><input type="checkbox" class="aq-fs-pick-name" value="${i}"><span>${aqEsc(n)}</span></label>`).join('')}</div>` : ''}
    ${unnamed > 0 ? `<div class="aq-form-label">${names.length ? 'And how many others?' : `How many ${verb}?`}</div>
      <input type="number" inputmode="numeric" id="aq-fs-count" min="0" max="${unnamed}" value="${names.length ? 0 : unnamed}">` : ''}`;
}
function _aqPicked(f) {
  const qty = Number(f.qty) || 1, names = f.names || [];
  if (qty === 1) return { named: names.length ? [0] : [], count: names.length ? 0 : 1, total: 1 };
  const named = [...document.querySelectorAll('.aq-fs-pick-name:checked')].map(c => Number(c.value));
  const max = qty - names.length;
  const count = Math.max(0, Math.min(max, parseInt((document.getElementById('aq-fs-count') || {}).value, 10) || 0));
  return { named, count, total: named.length + count };
}

/** Takes the picked fish off this tank's entry; returns the updated list and what left. */
function _aqTakeFish(tank, idx, picked) {
  const list = [...(tank.fish || [])], f = { ...list[idx] };
  const names = f.names || [];
  const leaving = picked.named.map(i => names[i]);
  if ((Number(f.qty) || 1) === 1 && f.nick && !leaving.length) leaving.push(f.nick);
  f.names = names.filter((_, i) => !picked.named.includes(i));
  f.qty = (Number(f.qty) || 1) - picked.total;
  if (f.qty <= 0) list.splice(idx, 1); else list[idx] = f;
  return { list, leavingNames: leaving, entry: list[idx] === f ? f : null };
}

function _aqPastEntries(f, picked, leavingNames, reason, toTank) {
  const base = { species: f.name, from: f.since || null, to: AQ_HOST.now(), reason, toTank: toTank || null, ...(f.variant ? { variant: f.variant } : {}), ...(f.notes ? { notes: f.notes } : {}) };
  const out = leavingNames.map(n => ({ ...base, name: n, count: 1 }));
  const unnamed = picked.total - leavingNames.length;
  if (unnamed > 0) out.push({ ...base, name: (Number(f.qty) || 1) === picked.total && f.nick ? f.nick : null, count: unnamed });
  return out;
}

// ── Say goodbye (passed away / rehomed) ──────────────────────────
function aqFishGoodbyeStart() {
  const f = _aqFishEntry(); if (!f) return;
  document.getElementById('aq-fs-step').innerHTML = `
    <div class="aq-fs-step">
      <div class="aq-fs-step-title">Say goodbye</div>
      ${_aqPickerHtml(f, 'are leaving')}
      <div class="aq-fs-reasons">
        <button class="aq-btn-primary" onclick="aqFishGoodbye('died')">Passed away</button>
        <button class="aq-btn-primary aq-btn-alt" onclick="aqFishGoodbye('rehomed')">Rehomed</button>
      </div>
      <div class="aq-hint">They'll be remembered in the Hall of fame on the Residents tab.</div>
    </div>`;
}

async function aqFishGoodbye(reason) {
  const tank = aqTankById(_aqOpenTankId), f = _aqFishEntry(); if (!tank || !f) return;
  const picked = _aqPicked(f);
  if (!picked.total) { AQ_HOST.toast('Pick at least one fish'); return; }
  const { list, leavingNames } = _aqTakeFish(tank, _aqFishIdx, picked);
  const past = [...(tank.pastFish || []), ..._aqPastEntries(f, picked, leavingNames, reason)];
  const prev = { fish: tank.fish || [], pastFish: tank.pastFish || [] };
  AQ_HOST.closeSheet();
  await aqUpdateTank(tank.id, { fish: list, pastFish: past });
  const who = leavingNames.length === 1 && picked.total === 1 ? leavingNames[0] : `${picked.total} ${f.name}`;
  AQ_HOST.toast(reason === 'died' ? `Goodbye, ${who}` : `${who} rehomed`, { label: 'Undo', onClick: () => aqUpdateTank(tank.id, prev) });
}

// ── Move to another tank ─────────────────────────────────────────
function aqFishMoveStart() {
  const tank = aqTankById(_aqOpenTankId), f = _aqFishEntry(); if (!f) return;
  const others = AQ_STATE.tanks.filter(t => t.id !== tank.id);
  document.getElementById('aq-fs-step').innerHTML = `
    <div class="aq-fs-step">
      <div class="aq-fs-step-title">Move to another tank</div>
      <select id="aq-fs-to" aria-label="Move to">${others.map(t => `<option value="${t.id}">${aqEsc(t.name)}</option>`).join('')}</select>
      ${_aqPickerHtml(f, 'are moving')}
      <button class="aq-btn-primary" onclick="aqFishMove()">Move</button>
    </div>`;
}

async function aqFishMove() {
  const tank = aqTankById(_aqOpenTankId), f = _aqFishEntry(); if (!tank || !f) return;
  const to = aqTankById(document.getElementById('aq-fs-to').value); if (!to) return;
  const picked = _aqPicked(f);
  if (!picked.total) { AQ_HOST.toast('Pick at least one fish'); return; }
  const { list, leavingNames } = _aqTakeFish(tank, _aqFishIdx, picked);
  const past = [...(tank.pastFish || []), ..._aqPastEntries(f, picked, leavingNames, 'moved', to.name)];
  // Join the other tank: add to the same species there (names come along), or a new entry
  const dest = [...(to.fish || [])];
  const j = dest.findIndex(x => String(x.name).trim().toLowerCase() === String(f.name).trim().toLowerCase() && (x.variant || null) === (f.variant || null));
  const movedNames = leavingNames.filter(n => n !== f.nick || (Number(f.qty) || 1) > 1);
  const soloNick = (Number(f.qty) || 1) === 1 && f.nick ? f.nick : null;
  if (j >= 0) {
    const d = dest[j];
    dest[j] = { ...d, qty: (Number(d.qty) || 1) + picked.total, names: [...(d.names || []), ...movedNames, ...(soloNick ? [soloNick] : [])] };
  } else {
    dest.push({ name: f.name, qty: picked.total, since: f.since || AQ_HOST.now(), arrived: AQ_HOST.now(), ...(f.variant ? { variant: f.variant } : {}), ...(f.notes ? { notes: f.notes } : {}),
      ...(picked.total === 1 && leavingNames[0] ? { nick: leavingNames[0] } : movedNames.length ? { names: movedNames } : {}) });
  }
  const prevFrom = { fish: tank.fish || [], pastFish: tank.pastFish || [] }, prevTo = { fish: to.fish || [] };
  AQ_HOST.closeSheet();
  await Promise.all([aqUpdateTank(tank.id, { fish: list, pastFish: past }), aqUpdateTank(to.id, { fish: dest })]);
  AQ_HOST.toast(`Moved to ${to.name}`, { label: 'Undo', onClick: () => Promise.all([aqUpdateTank(tank.id, prevFrom), aqUpdateTank(to.id, prevTo)]) });
}

// ── Hall of fame (Details tab, collapsed) ────────────────────────
let _aqFameOpen = false;
function aqToggleFame() { _aqFameOpen = !_aqFameOpen; aqRenderTank(); }

function aqFameCardHtml(tank) {
  const past = [...(tank.pastFish || [])].sort((a, b) => (b.to ? b.to.toMillis() : 0) - (a.to ? a.to.toMillis() : 0));
  if (!past.length) return '';
  const when = ts => ts && ts.toDate ? ts.toDate().toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '?';
  const why = p => p.reason === 'died' ? 'Passed away' : p.reason === 'rehomed' ? 'Rehomed' : `Moved to ${aqEsc(p.toTank || 'another tank')}`;
  const rows = past.map(p => {
    const art = aqSpeciesArt(p.species, p.variant), i = (tank.pastFish || []).indexOf(p);
    const colour = p.variant ? ' · ' + aqEsc(aqVariantLabel(aqMatchSpecies(p.species), p.variant)) : '';
    return `
      <div class="aq-fame-row aq-row-tap" role="button" tabindex="0" onclick="aqOpenFameEdit(${i})" onkeydown="if (event.key === 'Enter') aqOpenFameEdit(${i})">
        <div class="aq-fame-art">${art ? `<img src="${art}" alt="" loading="lazy">` : '🐟'}</div>
        <div class="aq-fame-body">
          <div class="aq-fame-name">${p.name ? aqEsc(p.name) : `${p.count > 1 ? p.count + ' × ' : ''}${aqEsc(p.species)}`}</div>
          <div class="aq-fame-meta">${p.name ? aqEsc(p.species) + colour + (p.count > 1 ? ` ×${p.count}` : '') + ' · ' : colour ? colour.slice(3) + ' · ' : ''}${p.from ? `${when(p.from)} – ${when(p.to)}` : `Until ${when(p.to)}`} · ${why(p)}</div>
        </div>
        <span class="aq-sup-chev" aria-hidden="true">›</span>
      </div>`;
  }).join('');
  return `
    <div class="aq-fame">
      <button class="aq-fame-toggle" onclick="aqToggleFame()">Hall of fame · ${past.length} ${_aqFameOpen ? '▴' : '▾'}</button>
      ${_aqFameOpen ? `<div class="aq-card aq-fame-card">${rows}</div>` : ''}
    </div>`;
}

// ── Editing a hall of fame entry ─────────────────────────────────
let _aqFameIdx = null;

function _aqFameEntry() {
  const tank = aqTankById(_aqOpenTankId);
  return tank && _aqFameIdx != null ? (tank.pastFish || [])[_aqFameIdx] || null : null;
}

function _aqSaveFame(patch) {
  const tank = aqTankById(_aqOpenTankId);
  if (!tank || !_aqFameEntry()) return Promise.resolve();
  const past = [...tank.pastFish];
  past[_aqFameIdx] = { ...past[_aqFameIdx], ...patch };
  return aqUpdateTank(tank.id, { pastFish: past });
}

function aqOpenFameEdit(i) {
  _aqFameIdx = i;
  if (!_aqFameEntry()) return;
  _aqOpenSheet('aquarium-fame', 'Hall of fame');
  aqRenderFameEdit();
}

function aqRenderFameEdit() {
  const el = document.getElementById('aq-fame-sheet'), p = _aqFameEntry();
  if (!el || !p) return;
  const sp = aqMatchSpecies(p.species), art = aqSpeciesArt(p.species, p.variant);
  const variants = sp ? aqSpeciesVariants(sp) : [];
  const reasons = [['died', 'Passed away'], ['rehomed', 'Rehomed'], ...(p.reason === 'moved' ? [['moved', `Moved to ${aqEsc(p.toTank || 'another tank')}`]] : [])];
  el.innerHTML = `
    ${variants.length ? `
    <div class="aq-fs-variant">
      <button class="aq-fs-arrow" onclick="aqFameVariant(-1)" aria-label="Previous colour">‹</button>
      <div class="aq-fs-variant-pic"><img src="${art}" alt=""><div class="aq-fs-variant-name">${aqEsc(aqVariantLabel(sp, p.variant))}</div></div>
      <button class="aq-fs-arrow" onclick="aqFameVariant(1)" aria-label="Next colour">›</button>
    </div>` : art ? `<div class="aq-fs-variant-pic"><img src="${art}" alt=""></div>` : ''}
    <div class="aq-form-label">Name <span class="aq-opt">(optional)</span></div>
    <input type="text" id="aq-fame-name" value="${aqEsc(p.name || '')}" placeholder="e.g. Pebbles" maxlength="40" onchange="aqFameSet('name', this.value.trim() || null)">
    <div class="aq-form-label">Species</div>
    <input type="text" id="aq-fame-species" value="${aqEsc(p.species || '')}" maxlength="60" list="aq-fame-species-list" onchange="aqFameSetSpecies(this.value)">
    <datalist id="aq-fame-species-list">${AQ_SPECIES.map(x => `<option value="${aqEsc(x[0])}">`).join('')}</datalist>
    <div class="aq-form-label">How many</div>
    <input type="number" id="aq-fame-count" value="${Number(p.count) || 1}" min="1" max="999" inputmode="numeric" onchange="aqFameSet('count', Math.max(1, parseInt(this.value, 10) || 1))">
    <div class="aq-form-label">What happened</div>
    <div class="aq-fame-reasons">${reasons.map(([id, label]) => `<button class="aq-chart-pill${p.reason === id ? ' active' : ''}" onclick="aqFameSet('reason', '${id}')">${label}</button>`).join('')}</div>
    <div class="aq-form-label">Notes <span class="aq-opt">(optional)</span></div>
    <textarea id="aq-fame-notes" class="aq-fs-notes" maxlength="1000" placeholder="What you remember about them" onchange="aqFameSet('notes', this.value.trim() || null)">${aqEsc(p.notes || '')}</textarea>
    <div class="aq-fs-actions">
      <button class="aq-btn-ghost" onclick="AQ_HOST.closeSheet()">Done</button>
      <button class="aq-btn-ghost aq-btn-danger" onclick="aqFameDelete()">Remove from hall of fame</button>
    </div>`;
}

function aqFameSet(key, value) { _aqSaveFame({ [key]: value }).then(aqRenderFameEdit); }

function aqFameSetSpecies(v) {
  const name = v.trim(); if (!name) { aqRenderFameEdit(); return; }
  const sp = aqMatchSpecies(name), p = _aqFameEntry();
  // keep the colour only if the new species has it
  const keep = p && p.variant && sp && aqSpeciesVariants(sp).some(x => x[0] === p.variant);
  _aqSaveFame({ species: sp ? sp[0] : name, variant: keep ? p.variant : null }).then(aqRenderFameEdit);
}

function aqFameVariant(dir) {
  const p = _aqFameEntry(); if (!p) return;
  const v = aqSpeciesVariants(p.species); if (!v.length) return;
  const i = Math.max(0, v.findIndex(x => x[0] === p.variant));
  const next = v[(i + dir + v.length) % v.length][0];
  _aqSaveFame({ variant: next === v[0][0] ? null : next }).then(aqRenderFameEdit);
}

async function aqFameDelete() {
  const tank = aqTankById(_aqOpenTankId), p = _aqFameEntry(); if (!tank || !p) return;
  const prev = tank.pastFish || [];
  AQ_HOST.closeSheet();
  await aqUpdateTank(tank.id, { pastFish: prev.filter((_, j) => j !== _aqFameIdx) });
  AQ_HOST.toast(`Removed ${p.name || p.species}`, { label: 'Undo', onClick: () => aqUpdateTank(tank.id, { pastFish: prev }) });
}

Object.assign(window, {
  aqFishSetSex, aqFishSexStep, aqFishTitle, aqOpenFishSheet, aqFishSetNotes, aqFishVariant, aqFishSplit, aqRenderFishSheet, aqFishSetNick, aqFishRename, aqFishUnname, aqFishAddName,
  aqFishGoodbyeStart, aqFishGoodbye, aqFishMoveStart, aqFishMove, aqToggleFame, aqFameCardHtml,
  aqOpenFameEdit, aqRenderFameEdit, aqFameSet, aqFameSetSpecies, aqFameVariant, aqFameDelete,
});
