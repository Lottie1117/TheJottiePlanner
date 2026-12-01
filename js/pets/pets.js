/**
 * Pets — one or more per household
 * ─────────────────────────────────
 * Each pet is a doc in households/{hid}/pets/{petId}:
 *   { name, type, image?, treatTitle?, treatSub?, praise?, order, legacyDocs?, lunaDefaults? }
 *
 * A pet's day lives in luna-routine/current-{petId} (ticks + treat count) and its
 * edited routine in luna-routine/config-{petId}. The household's first pet from
 * before multi-pet (legacyDocs) keeps the original luna-routine/current and
 * /config docs, so nothing had to move.
 *
 * The pet page shows the *selected* pet (avatar switcher at the top); the
 * dashboard gets one card per pet (widget id pet-{petId}).
 * More than one pet and pet photos are Plus features.
 */

// Luna's original routine — used for the pet migrated from the first household
const LUNA_ROUTINE_DEFAULTS = [
  { id: 'walk1',  icon: '🦮', title: 'Morning walk',              time: '08:00', sub: 'Quick one round the block' },
  { id: 'bfast',  icon: '🍳', title: 'Breakfast + YuMove vitamin', time: '08:30', sub: 'Joint vitamin tucked in her bowl' },
  { id: 'chew1',  icon: '🥨', title: 'Twisty chew',                time: '13:00', sub: 'Lunchtime treat' },
  { id: 'walk2',  icon: '🐾', title: 'Afternoon walk',             time: '17:30', sub: 'The long loop round the park' },
  { id: 'dinner', icon: '🍽️', title: 'Dinner',                     time: '18:00', sub: '' },
  { id: 'chew2',  icon: '🦷', title: 'Chompy chew',                time: '19:00', sub: 'Evening dental chew' },
  { id: 'wee',    icon: '🌙', title: 'Night-time wee',              time: '22:30', sub: 'Last garden trip before bed' },
];
const LUNA_MAX_TREATS = 14;

const PETS = { list: [], loaded: false, selected: null, state: {} };   // state[id] = { routine, saved, defs, unsubs }

// The selected pet's routine — kept in these names for the rest of the app
let LUNA_ROUTINE_DEFS = [];
let _lunaRoutine = null;

// ── Helpers ──────────────────────────────────────────────────────
function lunaDateKey(d) {
  d = d || new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function lunaFmtSchedTime(t) {
  const [h, m] = String(t || '00:00').split(':').map(Number);
  return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + (h >= 12 ? 'pm' : 'am');
}
function lunaFmtLoggedTime(ts) {
  if (!ts || !ts.toDate) return '';
  const d = ts.toDate();
  return (d.getHours() % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0') + (d.getHours() >= 12 ? 'pm' : 'am');
}
function _lunaSortDefs(list) {
  return list.slice().sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
}

function petById(id) { return PETS.list.find(p => p.id === id) || null; }
function petSelected() { return petById(PETS.selected) || PETS.list[0] || null; }
function petDashWidgetIds() { return PETS.list.map(p => 'pet-' + p.id); }
function petEmoji(pet) { return ((pet && HH_PET_TYPES[pet.type]) || HH_PET_TYPES.other).emoji; }
function petTag(pet) { return hhPetTag(pet && pet.name); }

function _petSt(id) { return PETS.state[id] || (PETS.state[id] = { routine: null, saved: null, defs: [], unsubs: [] }); }
function _petDoc(pet, kind) { return db.collection('luna-routine').doc(pet.legacyDocs ? kind : `${kind}-${pet.id}`); }
function _petFreshDay(defs) {
  const items = {};
  defs.forEach(d => { items[d.id] = { done: false, by: null, at: null }; });
  return { dateKey: lunaDateKey(), items, treats: 0, updatedAt: firebase.firestore.FieldValue.serverTimestamp() };
}

/** Point the app-wide "selected pet" names at the selected pet's state. */
function _petSync() {
  const p = petSelected();
  const st = p ? _petSt(p.id) : null;
  _lunaRoutine = st ? st.routine : null;
  LUNA_ROUTINE_DEFS = st ? st.defs : [];
}

function petRefreshDefs(id) {
  const pet = petById(id);
  if (!pet) return;
  const st = _petSt(id);
  st.defs = _lunaSortDefs(st.saved || hhDefaultRoutine(pet));
  _petSync();
  renderLunaRoutine();
  petRenderDashCards();
}
/** Called when the household changes (e.g. pet type) — recompute every pet's routine. */
function lunaRefreshDefs() { PETS.list.forEach(p => petRefreshDefs(p.id)); }

// ── Listening ────────────────────────────────────────────────────
let _petsUnsub = null;
function listenLunaRoutine() {   // (name kept — called from startApp)
  if (!db || _petsUnsub) return;
  _petsUnsub = db.collection('pets').orderBy('order').onSnapshot(snap => {
    const before = petDashWidgetIds().join(',');
    PETS.list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    PETS.loaded = true;
    // Start listening to new pets' routines; stop for removed ones
    PETS.list.forEach(p => { if (!_petSt(p.id).unsubs.length) _petListenRoutine(p); });
    Object.keys(PETS.state).forEach(id => {
      if (!petById(id)) { PETS.state[id].unsubs.forEach(u => u()); delete PETS.state[id]; }
    });
    if (!petById(PETS.selected)) {
      let saved = null;
      try { saved = localStorage.getItem('jottie-pet'); } catch (e) {}
      PETS.selected = petById(saved) ? saved : (PETS.list[0] && PETS.list[0].id) || null;
    }
    lunaRefreshDefs();
    _petSync();
    if (typeof onPetsChanged === 'function') onPetsChanged(before !== petDashWidgetIds().join(','));
  }, e => console.warn('pets:', e));

  // Roll each pet's day over at midnight even if the app is left open
  if (!window._lunaRolloverInterval) {
    window._lunaRolloverInterval = setInterval(() => {
      PETS.list.forEach(p => {
        const st = _petSt(p.id);
        if (st.routine && st.routine.dateKey !== lunaDateKey()) _petDoc(p, 'current').set(_petFreshDay(st.defs));
      });
    }, 30000);
  }
}

function _petListenRoutine(pet) {
  const st = _petSt(pet.id);
  st.unsubs.push(_petDoc(pet, 'config').onSnapshot(snap => {
    st.saved = snap.exists && Array.isArray(snap.data().items) ? snap.data().items : null;
    petRefreshDefs(pet.id);
  }));
  st.unsubs.push(_petDoc(pet, 'current').onSnapshot(snap => {
    if (!snap.exists || snap.data().dateKey !== lunaDateKey()) {
      _petDoc(pet, 'current').set(_petFreshDay(st.defs));
      return;   // fires again once the fresh day lands
    }
    st.routine = snap.data();
    _petSync();
    renderLunaRoutine();
    petRenderDashCards();
  }));
}

// ── Ticking things off ───────────────────────────────────────────
function petMergedItems(pet) {
  const st = pet && _petSt(pet.id);
  if (!st || !st.routine) return [];
  return st.defs.map(d => ({ ...d, ...(st.routine.items[d.id] || { done: false, by: null, at: null }) }));
}
function lunaMergedItems() { return petMergedItems(petSelected()); }

function lunaToggleItem(id, petId) {
  const pet = petById(petId) || petSelected();
  const st = pet && _petSt(pet.id);
  if (!db || !st || !st.routine) return;
  const cur = st.routine.items[id] || {};
  const def = st.defs.find(d => d.id === id);
  const next = cur.done
    ? { done: false, by: null, at: null }
    : { done: true, by: me, at: firebase.firestore.FieldValue.serverTimestamp() };
  _petDoc(pet, 'current').update({ ['items.' + id]: next }).then(() => {
    if (!cur.done && def) {
      sendNotification(`${petEmoji(pet)} ${pet.name}`, `${me} logged: ${def.title}`);
      writeNotif({ type: 'luna_update', icon: petEmoji(pet), title: `${pet.name}: ${def.title}`, subtitle: `Logged by ${me}`, deepLink: { section: 'luna' } });
    }
  });
}

function lunaAddTreat(petId) {
  const pet = petById(petId) || petSelected(); const st = pet && _petSt(pet.id);
  if (!db || !st || !st.routine) return;
  _petDoc(pet, 'current').update({ treats: Math.min((st.routine.treats || 0) + 1, LUNA_MAX_TREATS) });
}
function lunaRemoveTreat(petId) {
  const pet = petById(petId) || petSelected(); const st = pet && _petSt(pet.id);
  if (!db || !st || !st.routine) return;
  _petDoc(pet, 'current').update({ treats: Math.max((st.routine.treats || 0) - 1, 0) });
}

// ── Dashboard: one card per pet ──────────────────────────────────
// Steps mid-animation are tracked so a snapshot landing mid-flight doesn't wipe it.
const _lunaDashAnimating = new Set();

function lunaDashToggleStep(id, el, petId) {
  const key = petId + ':' + id;
  if (_lunaDashAnimating.has(key) || !el) return;
  _lunaDashAnimating.add(key);
  el.classList.add('luna-dash-step-done');
  const circle = el.querySelector('.luna-dash-step-circle');
  if (circle) circle.textContent = '✓';
  setTimeout(() => {
    el.classList.add('luna-dash-step-leaving');
    setTimeout(() => {
      lunaToggleItem(id, petId);
      _lunaDashAnimating.delete(key);
    }, 300);
  }, 650);
}

function _petFace(pet, cls) {
  return pet && pet.image
    ? `<img class="${cls}" src="${esc(pet.image)}" alt="">`
    : `<span class="${cls} pet-emoji">${petEmoji(pet)}</span>`;
}

function petRenderDashCards() {
  document.querySelectorAll('.dash-widget-slot[data-widget-id^="pet-"]').forEach(slot => {
    const pet = petById(slot.dataset.widgetId.slice(4));
    const holder = slot.querySelector('.pet-dash-holder');
    if (!holder || !pet) return;
    if ([..._lunaDashAnimating].some(k => k.startsWith(pet.id + ':'))) return;
    const items = petMergedItems(pet);
    const done = items.filter(i => i.done).length;
    const body = !_petSt(pet.id).routine ? '<div class="dash-empty">Loading…</div>'
      : done === items.length ? `<div class="luna-dash-alldone">🎉 ${esc(pet.name)}'s all set for today</div>`
      : `<div class="luna-dash-scroll">` + items.filter(i => !i.done).map(it => `
          <div class="luna-dash-step" onclick="lunaDashToggleStep('${it.id}', this, '${pet.id}')">
            <div class="luna-dash-step-circle">${it.icon}</div>
            <div class="luna-dash-step-label">${esc(it.title)}</div>
          </div>`).join('') + `</div>`;
    holder.innerHTML = `
      <div class="dash-card-sm">
        <div class="dash-hdr">
          <div class="dash-hdr-title dash-hdr-title-luna" onclick="petSelect('${pet.id}'); navTo('luna')" style="cursor:pointer">
            ${_petFace(pet, 'dash-luna-face')}<span>${esc(pet.name)}'s routine</span>
          </div>
          <span class="dash-count dash-count-link" onclick="petSelect('${pet.id}'); navTo('luna'); event.stopPropagation()">${items.length ? `${done}/${items.length} done` : '-'}</span>
        </div>
        ${body}
      </div>`;
  });
}

// ── Pet page ─────────────────────────────────────────────────────
function petSelect(id) {
  if (!petById(id)) return;
  PETS.selected = id;
  try { localStorage.setItem('jottie-pet', id); } catch (e) {}
  _lunaEditing = false;
  _petSync();
  if (typeof onPetsChanged === 'function') onPetsChanged(false);
  renderLunaRoutine();
  if (typeof listenLunaMemories === 'function') listenLunaMemories();
  if (typeof listenLunaNotes === 'function') listenLunaNotes();
}

function _renderPetSwitcher() {
  const el = document.getElementById('pet-switcher');
  if (!el) return;
  const sel = petSelected();
  const canAdd = hhHas('multiPet') || !PETS.list.length;
  el.innerHTML = PETS.list.map(p => `
      <button class="pet-chip${sel && p.id === sel.id ? ' active' : ''}" onclick="petSelect('${p.id}')">
        ${_petFace(p, 'pet-chip-face')}<span>${esc(p.name)}</span>
      </button>`).join('') +
    `<button class="pet-chip pet-chip-add" onclick="petAdd()" aria-label="Add a pet">${canAdd ? '＋' : '🔒'}<span>Add</span></button>`;
}

function renderLunaRoutine() {
  _renderPetSwitcher();
  const timelineEl = document.getElementById('luna-timeline');
  const pet = petSelected();
  if (!timelineEl || !pet) return;
  // Page header follows the selected pet
  const sec = document.getElementById('luna-section');
  if (sec && sec.classList.contains('active')) {
    ['header-section-title', 'section-title'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = `${pet.name} 🐾`; });
  }
  const st = _petSt(pet.id);
  if (!st.routine) { timelineEl.innerHTML = '<div class="loading">Loading…</div>'; return; }
  const items = petMergedItems(pet);
  const total = items.length;
  const doneCount = items.filter(i => i.done).length;
  const pct = total ? Math.round((doneCount / total) * 100) : 0;
  const next = items.find(i => !i.done);

  document.getElementById('luna-hero-ring').style.background = `conic-gradient(#fff ${pct}%, rgba(255,255,255,.30) 0)`;
  document.getElementById('luna-hero-bar-fill').style.width = pct + '%';
  document.getElementById('luna-hero-count').textContent = `${doneCount}/${total}`;
  document.getElementById('luna-routine-chip').textContent = `${doneCount}/${total} done`;

  let headline, sub;
  if (doneCount === total) {
    headline = `${pet.name}'s all set for today!`;
    sub = pet.praise || 'Everything done for today 🐾';
  } else if (doneCount === 0) {
    headline = `${pet.name}'s day awaits 🐾`;
    sub = 'Nothing logged yet · first up: ' + next.title;
  } else {
    headline = `${pet.name}'s having a lovely day`;
    sub = `${doneCount} of ${total} done · next: ${next.title} at ${lunaFmtSchedTime(next.time)}`;
  }
  document.getElementById('luna-hero-headline').textContent = headline;
  document.getElementById('luna-hero-sub').textContent = sub;

  const editBtn = document.getElementById('luna-routine-edit');
  if (editBtn) editBtn.textContent = _lunaEditing ? 'Done' : 'Edit';
  timelineEl.classList.toggle('editing', _lunaEditing);
  timelineEl.innerHTML = items.map((it, idx) => `
    <div class="luna-tl-row" onclick="${_lunaEditing ? `lunaOpenStepEditor('${it.id}')` : `lunaToggleItem('${it.id}')`}">
      <div class="luna-tl-time">${lunaFmtSchedTime(it.time)}</div>
      <div class="luna-tl-icon-col">
        <div class="luna-tl-line" style="top:${idx === 0 ? '25px' : '0'};bottom:${idx === total - 1 ? 'calc(100% - 25px)' : '0'}"></div>
        <div class="luna-tl-icon">${it.icon}${it.done ? '<span class="luna-tl-badge">✓</span>' : ''}</div>
      </div>
      <div class="luna-tl-body">
        <div class="luna-tl-info">
          <div class="luna-tl-title${it.done ? ' done' : ''}">${esc(it.title)}</div>
          ${it.sub ? `<div class="luna-tl-sub">${esc(it.sub)}</div>` : ''}
        </div>
        ${_lunaEditing ? '<div class="luna-tl-edit">✎</div>' : `<div class="luna-tl-check${it.done ? ' done' : ''}">✓</div>`}
      </div>
    </div>`).join('') + (_lunaEditing
      ? '<button class="luna-add-step" onclick="lunaOpenStepEditor()">+ Add a step</button>'
      : (total ? '' : '<div class="dash-empty">No routine steps yet — tap Edit to add some</div>'));

  const treats = st.routine.treats || 0;
  document.getElementById('luna-biscuits-count').textContent = treats;
  document.getElementById('luna-biscuits-dots').innerHTML =
    Array.from({ length: treats }).map(() => '<span class="luna-biscuit-dot">🦴</span>').join('');
}

// ── Editing the selected pet's routine ───────────────────────────
let _lunaEditing = false;
let _lunaEditingId = null;

function lunaToggleEditRoutine() { _lunaEditing = !_lunaEditing; renderLunaRoutine(); }

function lunaOpenStepEditor(id) {
  _lunaEditingId = id || null;
  openBottomSheet('luna-step');
  const step = id && LUNA_ROUTINE_DEFS.find(d => d.id === id);
  document.getElementById('bs-title').textContent = step ? 'Edit step' : 'Add a step';
  document.getElementById('ls-icon').value  = step ? step.icon : '🐾';
  document.getElementById('ls-title').value = step ? step.title : '';
  document.getElementById('ls-time').value  = step ? step.time : '';
  document.getElementById('ls-sub').value   = step ? (step.sub || '') : '';
  document.getElementById('ls-delete').style.display = step ? '' : 'none';
  if (!step) setTimeout(() => document.getElementById('ls-title').focus(), 250);
}

function _lunaSaveDefs(list) {
  const pet = petSelected();
  return _petDoc(pet, 'config').set({
    items: _lunaSortDefs(list).map(({ id, icon, title, time, sub }) => ({ id, icon, title, time, sub: sub || '' })),
    updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    updatedBy: me || null,
  });
}

async function lunaSaveStep() {
  const icon  = document.getElementById('ls-icon').value.trim() || '🐾';
  const title = document.getElementById('ls-title').value.trim();
  const time  = document.getElementById('ls-time').value;
  const sub   = document.getElementById('ls-sub').value.trim();
  if (!title || !time) { showToast('Add a name and a time'); return; }
  const list = LUNA_ROUTINE_DEFS.slice();
  const i = list.findIndex(d => d.id === _lunaEditingId);
  const step = { id: i >= 0 ? list[i].id : 's' + Date.now().toString(36), icon, title, time, sub };
  if (i >= 0) list[i] = step; else list.push(step);
  closeBottomSheet();
  try { await _lunaSaveDefs(list); } catch (e) { showToast("⚠️ Couldn't save — try again"); }
}

async function lunaDeleteStep() {
  const step = LUNA_ROUTINE_DEFS.find(d => d.id === _lunaEditingId);
  if (!step) return;
  if (!(await appConfirm(`Remove "${step.title}" from the routine?`))) return;
  closeBottomSheet();
  try { await _lunaSaveDefs(LUNA_ROUTINE_DEFS.filter(d => d.id !== step.id)); }
  catch (e) { showToast("⚠️ Couldn't save — try again"); }
}

// ── Adding / editing pets ────────────────────────────────────────
async function petAdd() {
  if (PETS.list.length >= 1 && !hhHas('multiPet')) { hhPlusToast('multiPet'); return; }
  const name = await appPrompt('What\'s your dog called?', { title: 'Add a dog 🐶', confirmLabel: 'Add' });
  if (!name) return;
  const order = PETS.list.reduce((m, p) => Math.max(m, p.order || 0), -1) + 1;
  try {
    const ref = await db.collection('pets').add({ name, type: 'dog', order, createdAt: firebase.firestore.FieldValue.serverTimestamp() });
    PETS.selected = ref.id;
    try { localStorage.setItem('jottie-pet', ref.id); } catch (e) {}
    showToast(`🐶 ${name} added`);
  } catch (e) { showToast("⚠️ Couldn't add — try again"); }
}

let _petEditingId = null;
function petOpenEditor() {
  const pet = petSelected();
  if (!pet) return;
  _petEditingId = pet.id;
  openBottomSheet('pet-edit');
  document.getElementById('bs-title').textContent = `Edit ${pet.name}`;
  document.getElementById('pe-name').value = pet.name || '';
  document.getElementById('pe-face').innerHTML = _petFace(pet, 'pe-face-img');
  const lbl = document.getElementById('pe-photo-label');
  if (lbl) lbl.textContent = hhHas('petPhotos') ? (pet.image ? 'Change photo' : 'Add a photo') : '🔒 Pet photos are part of Plus';
  const rm = document.getElementById('pe-photo-remove');
  if (rm) rm.style.display = pet.image ? '' : 'none';
}

function petPickPhoto() {
  if (!hhHas('petPhotos')) { hhPlusToast('petPhotos'); return; }
  document.getElementById('pe-photo-input').click();
}

async function petPhotoChosen(input) {
  const file = input.files && input.files[0];
  const pet = petById(_petEditingId);
  if (!file || !pet) return;
  const lbl = document.getElementById('pe-photo-label');
  if (lbl) lbl.textContent = '📤 Uploading…';
  try {
    const blob = await compressImage(file);
    const ref = storage.ref(`households/${HH.id}/pets/${pet.id}-${Date.now()}.jpg`);
    await ref.put(blob, { contentType: 'image/jpeg' });
    const url = await ref.getDownloadURL();
    await db.collection('pets').doc(pet.id).update({ image: url });
    document.getElementById('pe-face').innerHTML = _petFace({ ...pet, image: url }, 'pe-face-img');
    if (lbl) lbl.textContent = 'Change photo';
    showToast('📸 Photo updated');
  } catch (e) {
    console.warn('pet photo:', e);
    if (lbl) lbl.textContent = 'Add a photo';
    showToast("⚠️ Couldn't upload the photo");
  }
  input.value = '';
}

async function petRemovePhoto() {
  const pet = petById(_petEditingId);
  if (!pet || !pet.image) return;
  await db.collection('pets').doc(pet.id).update({ image: firebase.firestore.FieldValue.delete() });
  document.getElementById('pe-face').innerHTML = _petFace({ ...pet, image: null }, 'pe-face-img');
  document.getElementById('pe-photo-remove').style.display = 'none';
}

async function petSaveEditor() {
  const pet = petById(_petEditingId);
  const name = document.getElementById('pe-name').value.trim();
  if (!pet || !name) return;
  closeBottomSheet();
  if (name !== pet.name) await db.collection('pets').doc(pet.id).update({ name }).catch(() => showToast("⚠️ Couldn't save"));
}

async function petRemove() {
  const pet = petById(_petEditingId);
  if (!pet) return;
  if (!(await appConfirm(`Remove ${pet.name}? Their notes and memories are kept.`, { title: 'Remove pet?', confirmLabel: 'Remove', danger: true }))) return;
  closeBottomSheet();
  await db.collection('pets').doc(pet.id).delete().catch(() => showToast("⚠️ Couldn't remove"));
}

Object.assign(window, {
  PETS, LUNA_ROUTINE_DEFAULTS, petById, petSelected, petDashWidgetIds, petEmoji, petTag, petRefreshDefs, lunaRefreshDefs,
  listenLunaRoutine, petMergedItems, lunaMergedItems, lunaToggleItem, lunaAddTreat, lunaRemoveTreat,
  lunaDashToggleStep, petRenderDashCards, petSelect, renderLunaRoutine, lunaToggleEditRoutine,
  lunaOpenStepEditor, lunaSaveStep, lunaDeleteStep, lunaDateKey, lunaFmtSchedTime, lunaFmtLoggedTime,
  petAdd, petOpenEditor, petPickPhoto, petPhotoChosen, petRemovePhoto, petSaveEditor, petRemove,
});
