/**
 * Aquarium — First tank setup
 * ────────────────────────────
 * "Add a tank" walks through five quick steps in the bottom sheet:
 *   1 Name and icon · 2 Size · 3 New or already running · 4 Who lives in it · 5 Ready!
 * On finishing it creates the tank with its fish, fills in recommended ideal
 * ranges for them (plus ammonia 0, nitrite 0, nitrate up to 20), turns on the
 * cycle tracker for a new tank, and opens the tank so the fish start swimming.
 * Editing an existing tank still uses the simple form (aqOpenTankSheet(id)).
 */

const _aqNew = { step: 1, name: '', icon: '🐠', l: '', w: '', h: '', start: null, fish: {}, q: '', busy: false };
const AQ_SETUP_STEPS = 4;   // steps with questions; 5 = done

/** preset (optional): { name, icon, quarantine, course: productId } — e.g. a hospital tank from a medication course. */
function aqStartSetup(preset) {
  const pre = preset && typeof preset === 'object' && !preset.target ? preset : {};
  Object.assign(_aqNew, { step: 1, name: pre.name || '', icon: pre.icon || '🐠', l: '', w: '', h: '', start: null, fish: {}, q: '', busy: false, createdId: null,
    quarantine: !!pre.quarantine, course: pre.course || null });
  _aqOpenSheet('aquarium-new', 'New tank');
  _aqRenderSetup();
}

function _aqSetupVol() {
  return aqVolumeLitres({ lengthCm: aqLenToCm(_aqNew.l), widthCm: aqLenToCm(_aqNew.w), heightCm: aqLenToCm(_aqNew.h) });
}

function _aqRenderSetup() {
  const el = document.getElementById('aq-setup'); if (!el) return;
  const n = _aqNew, vol = _aqSetupVol();
  const dots = n.step <= AQ_SETUP_STEPS ? `<div class="aq-setup-dots">${[1, 2, 3, 4].map(i => `<span class="${i === n.step ? 'on' : i < n.step ? 'done' : ''}"></span>`).join('')}</div>` : '';
  const back = n.step > 1 && n.step <= AQ_SETUP_STEPS ? `<button class="aq-link-btn aq-setup-back" onclick="aqSetupGo(-1)">‹ Back</button>` : '';
  let body = '';

  if (n.step === 1) {
    body = `
      <div class="aq-setup-q">What's your tank called?</div>
      <input type="text" id="aq-new-name" value="${aqEsc(n.name)}" placeholder="e.g. Living room tank" maxlength="40"
        oninput="_aqNew.name = this.value" onkeydown="if (event.key === 'Enter') aqSetupGo(1)">
      <div class="aq-form-label">Pick an icon</div>
      <div class="aq-icon-pick">${AQ_TANK_ICONS.map(i => `<button type="button" class="${n.icon === i ? 'active' : ''}" onclick="_aqNew.icon = '${i}'; _aqRenderSetup()" aria-label="Icon ${i}">${i}</button>`).join('')}</div>
      <button class="aq-btn-primary aq-setup-next" onclick="aqSetupGo(1)">Next</button>`;
  } else if (n.step === 2) {
    const u = aqLenUnit();
    body = `
      <div class="aq-setup-q">How big is ${aqEsc(n.name || 'it')}?</div>
      <div class="aq-hint" style="margin-top:0">Measure the outside of the glass in ${u === 'in' ? 'inches' : 'centimetres'} — close enough is fine.</div>
      <div class="aq-setup-dims">
        ${[['l', 'Length'], ['w', 'Depth'], ['h', 'Height']].map(([k, l]) => `
          <label><span>${l}</span><input type="number" inputmode="decimal" min="0" value="${aqEsc(n[k])}" placeholder="${u}"
            oninput="_aqNew.${k} = this.value; _aqSetupVolPreview()"></label>`).join('')}
      </div>
      <div class="aq-setup-vol" id="aq-new-vol">${vol ? `≈ <b>${aqVolNum(vol)} ${aqVolWord()}</b>` : 'Enter all three to work out the volume'}</div>
      <button class="aq-btn-primary aq-setup-next" onclick="aqSetupGo(1)">Next</button>`;
  } else if (n.step === 3) {
    body = `
      <div class="aq-setup-q">Is it a new tank?</div>
      <button class="aq-setup-choice${n.start === 'new' ? ' active' : ''}" onclick="_aqNew.start = 'new'; aqSetupGo(1)">
        <span class="aq-setup-choice-icon">🌱</span>
        <span><b>Brand new</b><small>Just set up, or about to be. The cycle tracker will guide you until it's safe for fish.</small></span>
      </button>
      <button class="aq-setup-choice${n.start === 'running' ? ' active' : ''}" onclick="_aqNew.start = 'running'; aqSetupGo(1)">
        <span class="aq-setup-choice-icon">🐠</span>
        <span><b>Already running</b><small>It's cycled and has (or is ready for) fish.</small></span>
      </button>`;
  } else if (n.step === 4) {
    const chosen = Object.entries(n.fish).filter(([, q]) => q > 0);
    body = `
      <div class="aq-setup-q">${n.start === 'new' ? 'Any fish in it yet?' : 'Who lives in it?'}</div>
      <div class="aq-hint" style="margin-top:0">${n.start === 'new'
        ? 'Most new tanks start empty — skip this and add fish once it\'s cycled. If there are fish already, add them and the cycle tracker will switch to a fish-in cycle.'
        : 'Tap + for each fish. The app will set recommended water ranges for them. You can add more later.'}</div>
      ${chosen.length ? `<div class="aq-setup-chosen">${chosen.map(([name, q]) => `<span>${q} × ${aqEsc(name)}</span>`).join('')}</div>` : ''}
      <input type="text" id="aq-new-q" value="${aqEsc(n.q)}" placeholder="Search fish, shrimp, snails…" autocomplete="off" oninput="_aqNew.q = this.value; _aqSetupFishList()">
      <div class="aq-setup-fish" id="aq-new-fish"></div>
      <button class="aq-btn-primary aq-setup-next" onclick="aqSetupFinish()" ${n.busy ? 'disabled' : ''}>${n.busy ? 'Setting up…' : chosen.length ? 'Create tank' : n.start === 'new' ? 'Not yet — create tank' : 'Skip for now — create tank'}</button>`;
  } else {
    const t = aqTankById(n.createdId);
    const count = Object.values(n.fish).reduce((s, q) => s + q, 0);
    body = `
      <div class="aq-setup-done">
        <div class="aq-setup-done-icon">${aqEsc(n.icon)}</div>
        <div class="aq-setup-q">${aqEsc(n.name)} is ready! 🎉</div>
        <ul>
          <li>${aqVolNum(vol)} ${aqVolWord()}</li>
          ${count ? `<li>${count} fish added, with recommended water ranges for them</li>` : '<li>Recommended ranges for ammonia, nitrite and nitrate set</li>'}
          ${n.start === 'new' ? '<li>Cycle tracker on — test your water every few days and it\'ll guide you</li>' : ''}
          <li>Maintenance tasks ready to schedule</li>
        </ul>
        <button class="aq-btn-primary" onclick="aqSetupOpenTank()">See your tank</button>
      </div>`;
  }
  el.innerHTML = `${dots}${back}${body}`;
  if (n.step === 4) _aqSetupFishList();
  const focus = n.step === 1 ? 'aq-new-name' : null;
  if (focus) setTimeout(() => { const i = document.getElementById(focus); if (i && !i.value) i.focus(); }, 250);
}

function _aqSetupVolPreview() {
  const el = document.getElementById('aq-new-vol'); if (!el) return;
  const vol = _aqSetupVol();
  el.innerHTML = vol ? `≈ <b>${aqVolNum(vol)} ${aqVolWord()}</b>` : 'Enter all three to work out the volume';
}

function _aqSetupFishList() {
  const el = document.getElementById('aq-new-fish'); if (!el) return;
  const q = (_aqNew.q || '').trim().toLowerCase();
  const list = AQ_SPECIES.slice().sort((a, b) => {
    // Chosen fish first, then illustrated ones, then A–Z
    const ca = _aqNew.fish[a[0]] ? 0 : 1, cb = _aqNew.fish[b[0]] ? 0 : 1;
    if (ca !== cb) return ca - cb;
    const pa = aqSpeciesArt(a) ? 0 : 1, pb = aqSpeciesArt(b) ? 0 : 1;
    return pa - pb || a[0].localeCompare(b[0]);
  }).filter(sp => !q || [sp[0], ...sp[1]].some(x => x.toLowerCase().includes(q)));
  el.innerHTML = list.length ? list.map(sp => {
    const qty = _aqNew.fish[sp[0]] || 0, i = AQ_SPECIES.indexOf(sp);
    return `
      <div class="aq-setup-fish-row${qty ? ' on' : ''}">
        <div class="aq-guide-art">${aqSpeciesArt(sp) ? `<img src="${aqSpeciesArt(sp)}" alt="" loading="lazy">` : ''}</div>
        <div class="aq-guide-main"><div class="aq-guide-name">${aqEsc(sp[0])}</div>
          ${aqFishInfo(sp) ? `<div class="aq-guide-meta">${aqFishInfo(sp).group > 1 ? `groups of ${aqFishInfo(sp).group}+` : 'alone or pairs'}</div>` : ''}</div>
        <div class="aq-stepper">
          ${qty ? `<button onclick="aqSetupFish(${i}, -1)" aria-label="Fewer">−</button><span>${qty}</span>` : ''}
          <button onclick="aqSetupFish(${i}, 1)" aria-label="Add ${aqEsc(sp[0])}">+</button>
        </div>
      </div>`;
  }).join('') : '<div class="aq-empty-line" style="padding:14px 2px">No matches — you can add it from the tank later</div>';
}

function aqSetupFish(i, d) {
  const sp = AQ_SPECIES[i]; if (!sp) return;
  const info = aqFishInfo(sp);
  const cur = _aqNew.fish[sp[0]] || 0;
  // The first + adds a sensible group (e.g. 6 neons), after that one at a time
  const next = cur === 0 && d > 0 ? Math.max(1, info && info.group > 1 ? info.group : 1) : Math.max(0, cur + d);
  if (next) _aqNew.fish[sp[0]] = next; else delete _aqNew.fish[sp[0]];
  _aqRenderSetup();
}

function aqSetupGo(dir) {
  const n = _aqNew;
  if (dir > 0) {
    if (n.step === 1 && !n.name.trim()) { AQ_HOST.toast('Give your tank a name'); return; }
    if (n.step === 2 && !_aqSetupVol()) { AQ_HOST.toast('Add all three measurements'); return; }
    if (n.step === 3 && !n.start) return;
  }
  n.step = Math.min(AQ_SETUP_STEPS, Math.max(1, n.step + dir));
  _aqRenderSetup();
}

async function aqSetupFinish() {
  const n = _aqNew;
  if (n.busy) return;
  n.busy = true; _aqRenderSetup();
  const now = AQ_HOST.now();
  const fish = Object.entries(n.fish).filter(([, q]) => q > 0).map(([name, qty]) => ({ name, qty, since: now }));
  const data = {
    name: n.name.trim(), icon: n.icon,
    lengthCm: aqLenToCm(n.l) || 0, widthCm: aqLenToCm(n.w) || 0, heightCm: aqLenToCm(n.h) || 0,
  };
  try {
    const ref = await aqCreateTank(data);
    // Recommended ranges: the fish guide's pH/GH/KH/temp, plus the usual nitrogen limits
    const ideal = { ammonia: [0, 0], nitrite: [0, 0], nitrate: [0, 20] };
    if (fish.length) {
      const s = aqSuggestRanges({ fish });
      AQ_SUGGEST_PARAMS.filter(p => s.ranges[p.id]).forEach(p => { ideal[p.id] = _aqClampToScale(p.id, s.ranges[p.id]); });
    }
    await aqUpdateTank(ref.id, { fish, ideal, ...(n.quarantine ? { quarantine: true } : {}) });
    if (n.start === 'new') await aqCycleStart(ref.id, fish.length ? 'fish-in' : 'fishless');
    n.createdId = ref.id;
    n.busy = false; n.step = 5;
    _aqRenderSetup();
  } catch (e) {
    n.busy = false; _aqRenderSetup();
    AQ_HOST.toast('⚠️ Could not create the tank');
  }
}

function aqSetupOpenTank() {
  const id = _aqNew.createdId;
  AQ_HOST.closeSheet();
  if (!id) return;
  aqOpenTank(id);
  // Came from "Set up a hospital tank": back to that medication course, in the new tank
  if (_aqNew.course) { const pid = _aqNew.course; _aqNew.course = null; aqSetTab('tools', 'courses'); setTimeout(() => aqOpenCourseSheet(pid), 300); }
}

Object.assign(window, { aqStartSetup, aqSetupGo, aqSetupFish, aqSetupFinish, aqSetupOpenTank, _aqRenderSetup, _aqSetupVolPreview, _aqSetupFishList, _aqNew });
