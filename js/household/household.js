/**
 * Households
 * ───────────
 * Each couple's data lives in its own folder: households/{householdId}/…
 * (shopping, plans, notes, tanks, …). After Google sign-in we look up the
 * person's household and point the app's `db` handle at that folder, so the
 * rest of the app keeps calling db.collection('shopping') unchanged.
 *
 *   users/{uid}                 { name, email, householdId, admin?, legacy? }
 *   households/{hid}            { name, members: [uid], memberNames: {uid: name},
 *                                 ownerUid, inviteCode, createdWith, createdAt }
 *   households/{hid}/<data>     everything the app stores
 *   householdInvites/{code}     { householdId, householdName, createdBy }   ← partner joins with this
 *   creationCodes/{code}        { createdBy, usedBy, usedAt, householdId } ← needed to start a household
 *
 * Starting a household needs a creation code (admins generate these in
 * Preferences). The partner joins with the household's invite code or link
 * (…/?join=CODE). firestore.rules enforces all of this server-side.
 */

const HH = { id: null, data: null, profile: null, uid: null, rootDb: null };
const HH_MAX_MEMBERS = 2;
const _HH_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // no 0/O, 1/I/L

/** A random code like "K7QM-X3PA" (8 characters, ~10^12 combinations). */
function hhNewCode() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const c = Array.from(bytes, b => _HH_ALPHABET[b % _HH_ALPHABET.length]).join('');
  return c.slice(0, 4) + '-' + c.slice(4);
}

function hhNormCode(s) {
  const c = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return c.length === 8 ? c.slice(0, 4) + '-' + c.slice(4) : null;
}

/** A db-like handle whose collections live inside the household's folder. */
function hhScopedDb(rootDb, hid) {
  const base = rootDb.collection('households').doc(hid);
  return {
    collection: name => base.collection(name),
    batch: () => rootDb.batch(),
    runTransaction: fn => rootDb.runTransaction(fn),
    root: rootDb,
    householdRef: base,
  };
}

/**
 * Find the signed-in person's household.
 * Resolves true when they're a member of one (HH filled in), false if they need onboarding.
 */
async function hhResolve(rootDb, user) {
  HH.rootDb = rootDb; HH.uid = user.uid;
  const profSnap = await rootDb.collection('users').doc(user.uid).get();
  HH.profile = profSnap.exists ? profSnap.data() : null;
  const hid = HH.profile && HH.profile.householdId;
  if (!hid) return false;
  try {
    const hSnap = await rootDb.collection('households').doc(hid).get();
    if (!hSnap.exists || !(hSnap.data().members || []).includes(user.uid)) return false;
    HH.id = hid; HH.data = hSnap.data();
    return true;
  } catch (e) {
    if (e.code === 'permission-denied') return false;   // not a member (any more)
    throw e;
  }
}

/** Display names, owner first: [me-or-owner, partner]. */
function hhMemberNames() {
  const d = HH.data || {};
  const names = d.memberNames || {};
  const order = [d.ownerUid, ...(d.members || []).filter(u => u !== d.ownerUid)].filter(Boolean);
  return order.map(u => names[u]).filter(Boolean);
}

function hhMyName() {
  return (HH.data && HH.data.memberNames && HH.data.memberNames[HH.uid]) || (HH.profile && HH.profile.name) || '';
}

function hhIsAdmin() { return !!(HH.profile && HH.profile.admin); }

// ── Pet ────────────────────────────────────────────────────────────
// households/{hid}.pet = { name, type, image?, treatTitle?, treatSub?, praise? } or null.
const HH_PET_TYPES = {
  dog: { label: 'Dog', emoji: '🐶', routine: [
    { id: 'walk1', icon: '🦮', title: 'Morning walk', time: '08:00', sub: '' },
    { id: 'bfast', icon: '🥣', title: 'Breakfast', time: '08:30', sub: '' },
    { id: 'walk2', icon: '🐾', title: 'Afternoon walk', time: '17:30', sub: '' },
    { id: 'dinner', icon: '🍽️', title: 'Dinner', time: '18:00', sub: '' },
    { id: 'wee', icon: '🌙', title: 'Last trip outside', time: '22:30', sub: '' },
  ] },
  cat: { label: 'Cat', emoji: '🐱', routine: [
    { id: 'bfast', icon: '🥣', title: 'Breakfast', time: '07:30', sub: '' },
    { id: 'water', icon: '💧', title: 'Fresh water', time: '08:00', sub: '' },
    { id: 'play', icon: '🧶', title: 'Play time', time: '18:00', sub: '' },
    { id: 'dinner', icon: '🍽️', title: 'Dinner', time: '18:30', sub: '' },
    { id: 'litter', icon: '🧹', title: 'Litter tray', time: '21:00', sub: '' },
  ] },
  rabbit: { label: 'Rabbit', emoji: '🐰', routine: [
    { id: 'hay', icon: '🌾', title: 'Fresh hay & water', time: '08:00', sub: '' },
    { id: 'greens', icon: '🥬', title: 'Morning greens', time: '08:30', sub: '' },
    { id: 'run', icon: '🐾', title: 'Run-around time', time: '17:00', sub: '' },
    { id: 'pellets', icon: '🥣', title: 'Evening pellets', time: '18:30', sub: '' },
  ] },
  other: { label: 'Other', emoji: '🐾', routine: [
    { id: 'am', icon: '🥣', title: 'Morning feed', time: '08:00', sub: '' },
    { id: 'pm', icon: '🍽️', title: 'Evening feed', time: '18:00', sub: '' },
  ] },
};
// Luna's original setup, applied once to the household that existed before households
const HH_LEGACY_PET = {
  name: 'Luna', type: 'dog', image: 'images/lunaface.png',
  treatTitle: 'Good-girl biscuits', treatSub: 'A treat for every wee outside 🐾',
  praise: 'Every walk, meal & chew done. Good girl 🐾',
};

// Pets live in households/{hid}/pets (js/pets/pets.js). hhPet() = the selected one.
function hhPets() { return (typeof PETS !== 'undefined' && PETS.list) || []; }
function hhPet() { return (typeof petSelected === 'function' && petSelected()) || null; }
function hhPetEmoji(p) { p = p || hhPet(); return ((p && HH_PET_TYPES[p.type]) || HH_PET_TYPES.other).emoji; }
function hhPetTag(name) { return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }

/** Starting routine for the pet (until it's edited in the app). */
function hhDefaultRoutine(p) {
  p = p || hhPet();
  if (p && p.lunaDefaults && typeof LUNA_ROUTINE_DEFAULTS !== 'undefined') return LUNA_ROUTINE_DEFAULTS;
  return (HH_PET_TYPES[(p && p.type) || 'other'] || HH_PET_TYPES.other).routine;
}

// ── Sections (switch off what a household doesn't use) ─────────────
// households/{hid}.sections = { pet: true, mood: false, … } — missing means on.
const HH_SECTIONS = [
  { key: 'calendar', label: 'Plans', icon: '📅', sections: ['calendar', 'event-detail'], widgets: ['events', 'pinned-plans'], fab: ['calendar'] },
  { key: 'shopping', label: 'Shopping', icon: '🛒', sections: ['shopping'], widgets: ['shopping'], fab: ['shopping'] },
  { key: 'todos', label: 'To-Do', icon: '✅', sections: ['todos', 'task-detail'], widgets: ['tasks'], fab: ['todos'] },
  { key: 'lists', label: 'Notes', icon: '📝', sections: ['lists', 'note-detail', 'note-item-detail'], widgets: ['pinned-notes'], fab: [] },
  { key: 'pet', label: 'Pets', icon: '🐾', sections: ['luna'], widgets: ['pet-*'], fab: ['luna'] },
  { key: 'mood', label: 'Mood', icon: '😊', sections: ['mood'], widgets: ['mood'], fab: [] },
  { key: 'glimmers', label: 'Glimmers', icon: '✨', sections: ['glimmers', 'glimmer-detail'], widgets: ['pinned-glimmer-1', 'pinned-glimmer-2', 'pinned-glimmer-3', 'pinned-glimmer-4'], fab: ['glimmers'] },
  { key: 'birthdays', label: 'Birthdays', icon: '🎂', sections: ['birthdays', 'birthday-detail'], widgets: [], fab: ['birthdays'] },
  { key: 'christmas', label: 'Christmas', icon: '🎄', sections: ['christmas'], widgets: ['christmas'], fab: [] },
  { key: 'home', label: 'Home Sweet Home', icon: '🏡', sections: ['home'], widgets: [], fab: [], plus: true },
  { key: 'aquarium', label: 'Aquarium', icon: '🐠', sections: ['aquarium'], widgets: ['aq-tank-*'], fab: [], plus: true },
];

// ── Plans (Free / Plus) ─────────────────────────────────────────────
// households/{hid}.plan = 'free' | 'plus' (missing = free). Only admins can
// change it (firestore.rules); start codes can carry a plan.
const HH_PLUS_FEATURES = {
  photoGlimmers: 'Photo glimmers',
  multiPet: 'More than one pet',
  petPhotos: 'Pet photos',
  linkPreviews: 'Link previews',
  roundups: 'Notification roundups',
};
function hhPlan() { return (HH.data && HH.data.plan) || 'free'; }
function hhIsPlus() { return hhPlan() === 'plus'; }
/** Can this household use a feature? (Free features aren't listed, so always true.) */
function hhHas(feature) { return !HH_PLUS_FEATURES[feature] || hhIsPlus(); }
function hhPlusToast(feature) { showToast(`🔒 ${HH_PLUS_FEATURES[feature] || 'This'} — part of Jottie Plus`); }

// ── Solo households ─────────────────────────────────────────────────
function hhHasPartner() { return !!(HH.data && (HH.data.members || []).length > 1); }

function hhSectionOn(key) {
  if (key === 'pet' && !hhPets().length) return false;
  const def = HH_SECTIONS.find(x => x.key === key);
  if (def && def.plus && !hhIsPlus()) return false;
  const s = HH.data && HH.data.sections;
  return !s || s[key] !== false;
}

/** Is this dashboard widget's section switched on? */
function hhWidgetOn(widgetId) {
  if (widgetId === 'thinking' && !hhHasPartner()) return false;   // nobody to send love to (yet)
  const sec = HH_SECTIONS.find(x => x.widgets.some(w => w.endsWith('*') ? widgetId.startsWith(w.slice(0, -1)) : w === widgetId));
  return !sec || hhSectionOn(sec.key);
}

/** Put the pet's name/face/tag into the page and hide switched-off sections. */
function applyPetSettings() {
  const pet = hhPet();
  const name = pet ? pet.name : 'Pet';
  document.querySelectorAll('.pet-name').forEach(el => { el.textContent = name; });
  const tile = document.querySelector('.drawer-tile[data-section="luna"] .tile-label');
  if (tile) tile.textContent = hhPets().length > 1 ? 'Pets' : name;
  document.querySelectorAll('.pet-tag').forEach(el => { el.textContent = '#' + name; });
  document.querySelectorAll('img.pet-face').forEach(img => {
    let emo = img.nextElementSibling && img.nextElementSibling.classList.contains('pet-emoji') ? img.nextElementSibling : null;
    if (pet && pet.image) { img.src = pet.image; img.style.display = ''; if (emo) emo.remove(); return; }
    img.style.display = 'none';
    if (!emo) { emo = document.createElement('span'); emo.className = 'pet-emoji ' + img.className.replace('pet-face', ''); img.after(emo); }
    emo.textContent = hhPetEmoji();
  });
  const tt = document.getElementById('pet-treat-title'), ts = document.getElementById('pet-treat-sub');
  if (tt) tt.textContent = (pet && pet.treatTitle) || 'Treats';
  if (ts) ts.textContent = (pet && pet.treatSub) || "Keep count of today's treats 🐾";
  document.querySelectorAll('.fab-item').forEach(b => {
    if ((b.getAttribute('onclick') || '').includes("'luna'")) { b.textContent = hhPetEmoji(); b.setAttribute('aria-label', `Add ${name} note`); }
  });
  // Each pet's tag (e.g. #luna) is offered as a preset tag on glimmers & notes
  if (typeof PRESET_TAGS !== 'undefined') {
    const tags = hhPets().map(p => hhPetTag(p.name)).filter(Boolean);
    const base = ['us', 'family', 'holiday'];
    PRESET_TAGS.length = 0;
    PRESET_TAGS.push(...tags, ...base);
  }
  // Sections: hide menu tiles and quick-add buttons for what's switched off
  HH_SECTIONS.forEach(sec => {
    const on = hhSectionOn(sec.key);
    sec.sections.forEach(id => document.querySelectorAll(`.drawer-tile[data-section="${id}"]`).forEach(t => { t.style.display = on ? '' : 'none'; }));
    document.querySelectorAll('.fab-item').forEach(b => {
      if (sec.fab.some(id => (b.getAttribute('onclick') || '').includes(`'${id}'`))) b.style.display = on ? '' : 'none';
    });
  });
}

/**
 * The household that existed before households gets Luna written once, and its
 * routine saved exactly as it was (so it isn't replaced by a generic one).
 */
async function hhEnsureLegacyDefaults() {
  // The admin's own household starts on Plus (only admins may set plans)
  if (hhIsAdmin() && HH.data && !HH.data.plan) {
    await HH.rootDb.collection('households').doc(HH.id).update({ plan: 'plus' });
    HH.data.plan = 'plus';
  }
  if (!HH.profile || !HH.profile.legacy || !HH.data || HH.data.pet !== undefined) return;
  const ref = HH.rootDb.collection('households').doc(HH.id);
  await ref.update({ pet: HH_LEGACY_PET });
  HH.data.pet = HH_LEGACY_PET;
  const cfg = ref.collection('luna-routine').doc('config');
  if (!(await cfg.get()).exists && typeof LUNA_ROUTINE_DEFAULTS !== 'undefined') {
    await cfg.set({ items: LUNA_ROUTINE_DEFAULTS, updatedAt: firebase.firestore.FieldValue.serverTimestamp(), updatedBy: null });
  }
}

/**
 * Pets moved from a single households/{hid}.pet to households/{hid}/pets/{id}.
 * Copy the old one across once; it keeps its routine docs (legacyDocs).
 */
async function hhEnsurePetsMigrated() {
  if (!HH.data || HH.data.petsMigrated) return;
  const ref = HH.rootDb.collection('households').doc(HH.id);
  const b = HH.rootDb.batch();
  if (HH.data.pet) {
    const p = HH.data.pet;
    b.set(ref.collection('pets').doc('first'), {
      ...p, order: 0, legacyDocs: true,
      lunaDefaults: !!(HH.profile && HH.profile.legacy && p.image === HH_LEGACY_PET.image),
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
  }
  b.update(ref, { petsMigrated: true });
  await b.commit();
  HH.data.petsMigrated = true;
}

/** Keep HH.data live (renames, pet or section changes by either person). */
let _hhUnsub = null;
function hhWatch(onChange) {
  if (_hhUnsub) _hhUnsub();
  _hhUnsub = HH.rootDb.collection('households').doc(HH.id).onSnapshot(snap => {
    if (!snap.exists) return;
    HH.data = snap.data();
    if (onChange) onChange();
  }, e => console.warn('household watch:', e));
}

// ── Start / join ────────────────────────────────────────────────────
async function hhCreate({ creationCode, name, householdName, pet }) {
  const db0 = HH.rootDb, user = firebase.auth().currentUser;
  const code = hhNormCode(creationCode);
  if (!code) throw new Error('That code doesn\'t look right — it\'s 8 letters/numbers, like K7QM-X3PA.');
  const codeSnap = await db0.collection('creationCodes').doc(code).get().catch(() => null);
  if (!codeSnap || !codeSnap.exists) throw new Error('That code wasn\'t recognised.');
  if (codeSnap.data().usedBy) throw new Error('That code has already been used.');
  const plan = codeSnap.data().plan === 'plus' ? 'plus' : 'free';

  const hRef = db0.collection('households').doc();
  const invite = hhNewCode();
  const now = firebase.firestore.FieldValue.serverTimestamp();
  const b = db0.batch();
  b.set(hRef, {
    name: householdName, members: [user.uid], memberNames: { [user.uid]: name },
    ownerUid: user.uid, inviteCode: invite, createdWith: code, createdAt: now,
    pet: pet || null, sections: {}, plan,
  });
  b.update(db0.collection('creationCodes').doc(code), { usedBy: user.uid, usedAt: now, householdId: hRef.id });
  b.set(db0.collection('householdInvites').doc(invite), { householdId: hRef.id, householdName, createdBy: user.uid, createdAt: now });
  b.set(db0.collection('users').doc(user.uid), { name, email: user.email || '', householdId: hRef.id, createdAt: now }, { merge: true });
  await b.commit();
}

/** Looks up an invite: { code, householdId, householdName } or throws. */
async function hhLookupInvite(rawCode) {
  const code = hhNormCode(rawCode);
  if (!code) throw new Error('That invite code doesn\'t look right — it\'s 8 letters/numbers, like K7QM-X3PA.');
  const snap = await HH.rootDb.collection('householdInvites').doc(code).get().catch(() => null);
  if (!snap || !snap.exists) throw new Error('That invite wasn\'t recognised — ask for a fresh one.');
  return { code, ...snap.data() };
}

async function hhJoin({ inviteCode, name }) {
  const db0 = HH.rootDb, user = firebase.auth().currentUser;
  const inv = await hhLookupInvite(inviteCode);
  const b = db0.batch();
  b.update(db0.collection('households').doc(inv.householdId), {
    members: firebase.firestore.FieldValue.arrayUnion(user.uid),
    [`memberNames.${user.uid}`]: name,
    joinedWith: inv.code,
  });
  b.set(db0.collection('users').doc(user.uid), {
    name, email: user.email || '', householdId: inv.householdId,
    createdAt: firebase.firestore.FieldValue.serverTimestamp(),
  }, { merge: true });
  try { await b.commit(); }
  catch (e) {
    if (e.code === 'permission-denied') throw new Error('Couldn\'t join — that household may already be full.');
    throw e;
  }
}

/** Replace the partner invite code (the old one stops working). */
async function hhNewInvite() {
  const db0 = HH.rootDb;
  const code = hhNewCode();
  const b = db0.batch();
  b.set(db0.collection('householdInvites').doc(code), {
    householdId: HH.id, householdName: HH.data.name || '', createdBy: HH.uid,
    createdAt: firebase.firestore.FieldValue.serverTimestamp(),
  });
  if (HH.data.inviteCode) b.delete(db0.collection('householdInvites').doc(HH.data.inviteCode));
  b.update(db0.collection('households').doc(HH.id), { inviteCode: code });
  await b.commit();
  HH.data.inviteCode = code;
  return code;
}

function hhInviteLink(code) {
  return `${location.origin}${location.pathname}?join=${encodeURIComponent(code || HH.data.inviteCode || '')}`;
}

// ── Admin: start-a-household codes ─────────────────────────────────
async function hhCreateCreationCode(note, plan) {
  const code = hhNewCode();
  await HH.rootDb.collection('creationCodes').doc(code).set({
    createdBy: HH.uid, note: note || '', plan: plan === 'plus' ? 'plus' : 'free',
    usedBy: null, usedAt: null, householdId: null,
    createdAt: firebase.firestore.FieldValue.serverTimestamp(),
  });
  return code;
}

async function hhListCreationCodes() {
  const snap = await HH.rootDb.collection('creationCodes').orderBy('createdAt', 'desc').limit(50).get();
  return snap.docs.map(d => ({ code: d.id, ...d.data() }));
}

function hhDeleteCreationCode(code) {
  return HH.rootDb.collection('creationCodes').doc(code).delete();
}

// ── Onboarding screens (shown after sign-in when there's no household) ──
let _hhOnDone = null;

function hhPendingJoinCode() {
  const fromUrl = new URLSearchParams(location.search).get('join');
  if (fromUrl) { try { sessionStorage.setItem('jottie-join', fromUrl); } catch (e) {} return fromUrl; }
  try { return sessionStorage.getItem('jottie-join'); } catch (e) { return null; }
}

function _hhClearJoinParam() {
  try { sessionStorage.removeItem('jottie-join'); } catch (e) {}
  if (new URLSearchParams(location.search).has('join')) history.replaceState(null, '', location.pathname);
}

function hhShowOnboarding(onDone) {
  _hhOnDone = onDone;
  document.getElementById('hh-overlay').style.display = 'flex';
  const join = hhPendingJoinCode();
  if (join) hhScreenJoin(join); else hhScreenChoose();
}

function _hhBox(html) { document.getElementById('hh-box').innerHTML = html; }
function _hhErr(msg) { const e = document.getElementById('hh-err'); if (e) { e.textContent = msg || ''; e.style.display = msg ? 'block' : 'none'; } }
function _hhBusy(btn, busy, label) { if (btn) { btn.disabled = busy; if (label) btn.textContent = label; } }

function hhScreenChoose() {
  const u = firebase.auth().currentUser;
  _hhBox(`
    <div style="font-size:48px;margin-bottom:8px">🏡</div>
    <h2>Welcome to Jottie</h2>
    <p>Signed in as ${esc(u ? u.email : '')}. Are you starting a new household, or joining your partner's?</p>
    <div class="name-choices">
      <button class="name-btn primary-btn" style="text-align:center" onclick="hhScreenStart()">Start a household</button>
      <button class="name-btn" style="text-align:center" onclick="hhScreenJoin()">I've got an invite code</button>
    </div>
    <button class="hh-link" onclick="signOutOfJottie()">Use a different account</button>`);
}

function hhScreenStart() {
  _hhBox(`
    <h2>Start a household</h2>
    <p>You'll need a start code from the person who invited you to Jottie.</p>
    <input type="text" id="hh-code" class="hh-input" placeholder="Start code (e.g. K7QM-X3PA)" autocapitalize="characters" autocomplete="off">
    <input type="text" id="hh-name" class="hh-input" placeholder="Your first name" autocomplete="given-name">
    <input type="text" id="hh-hname" class="hh-input" placeholder="Household name (e.g. Sam & Alex)">
    <select id="hh-pettype" class="hh-input" onchange="document.getElementById('hh-petname').style.display = this.value ? '' : 'none'">
      <option value="">No pet</option>
      ${Object.entries(HH_PET_TYPES).map(([k, t]) => `<option value="${k}">${t.emoji} ${k === 'other' ? 'Another pet' : 'A ' + t.label.toLowerCase()}</option>`).join('')}
    </select>
    <input type="text" id="hh-petname" class="hh-input" placeholder="Pet's name" style="display:none">
    <div id="hh-err" class="hh-err" style="display:none"></div>
    <button class="name-btn primary-btn hh-go" id="hh-go" onclick="hhSubmitStart()">Create household</button>
    <button class="hh-link" onclick="hhScreenChoose()">‹ Back</button>`);
}

async function hhScreenJoin(prefill) {
  _hhBox(`
    <h2>Join your partner</h2>
    <p id="hh-join-intro">Enter the invite code from your partner's Jottie (Preferences → Household).</p>
    <input type="text" id="hh-code" class="hh-input" placeholder="Invite code (e.g. K7QM-X3PA)" autocapitalize="characters" autocomplete="off" value="${esc(prefill || '')}">
    <input type="text" id="hh-name" class="hh-input" placeholder="Your first name" autocomplete="given-name">
    <div id="hh-err" class="hh-err" style="display:none"></div>
    <button class="name-btn primary-btn hh-go" id="hh-go" onclick="hhSubmitJoin()">Join household</button>
    <button class="hh-link" onclick="_hhClearJoinParam(); hhScreenChoose()">‹ Back</button>`);
  if (prefill) {
    try {
      const inv = await hhLookupInvite(prefill);
      const intro = document.getElementById('hh-join-intro');
      if (intro) intro.textContent = `You've been invited to join ${inv.householdName || 'a household'}.`;
    } catch (e) { _hhErr(e.message); }
  }
}

async function hhSubmitStart() {
  const btn = document.getElementById('hh-go');
  const creationCode = document.getElementById('hh-code').value;
  const name = document.getElementById('hh-name').value.trim();
  const householdName = document.getElementById('hh-hname').value.trim() || (name ? `${name}'s household` : '');
  const petType = document.getElementById('hh-pettype').value;
  const petName = document.getElementById('hh-petname').value.trim();
  if (!name) { _hhErr('Add your first name'); return; }
  if (petType && !petName) { _hhErr("What's your pet called?"); return; }
  const pet = petType ? { name: petName, type: petType } : null;
  _hhErr(''); _hhBusy(btn, true, 'Creating…');
  try {
    await hhCreate({ creationCode, name, householdName, pet });
    _hhFinish();
  } catch (e) {
    _hhErr(e.message || 'Something went wrong — try again.');
    _hhBusy(btn, false, 'Create household');
  }
}

async function hhSubmitJoin() {
  const btn = document.getElementById('hh-go');
  const inviteCode = document.getElementById('hh-code').value;
  const name = document.getElementById('hh-name').value.trim();
  if (!name) { _hhErr('Add your first name'); return; }
  _hhErr(''); _hhBusy(btn, true, 'Joining…');
  try {
    await hhJoin({ inviteCode, name });
    _hhClearJoinParam();
    _hhFinish();
  } catch (e) {
    _hhErr(e.message || 'Something went wrong — try again.');
    _hhBusy(btn, false, 'Join household');
  }
}

async function _hhFinish() {
  const ok = await hhResolve(HH.rootDb, firebase.auth().currentUser);
  if (!ok) { _hhErr('Couldn\'t open your household — try again.'); return; }
  document.getElementById('hh-overlay').style.display = 'none';
  if (_hhOnDone) _hhOnDone();
}

// ── Preferences: Household card ─────────────────────────────────────
async function hhRenderPrefsCard() {
  const el = document.getElementById('pref-household');
  if (!el || !HH.data) return;
  const names = hhMemberNames();
  const full = (HH.data.members || []).length >= HH_MAX_MEMBERS;
  const pet = hhPet();
  el.innerHTML = `
    <div class="hh-pref-name">${esc(HH.data.name || 'Your household')} <button class="aq-link-btn" onclick="hhEditField('name')">Rename</button></div>
    <div class="hh-pref-members">${names.map(n => `<span class="hh-chip">${esc(n)}</span>`).join('')}
      <button class="aq-link-btn" onclick="hhEditField('me')">Change my name</button></div>
    ${full ? '<div class="hh-pref-hint">You\'re both in ✓</div>' : `
      <div class="hh-pref-hint">Invite your partner — they sign in with Google, then use this code or link:</div>
      <div class="hh-code-big" id="hh-invite-code">${esc(HH.data.inviteCode || '—')}</div>
      <div class="hh-pref-actions">
        <button class="aq-btn-ghost" onclick="hhShareInvite()">📤 Share link</button>
        <button class="aq-btn-ghost" onclick="hhCopy(hhInviteLink())">📋 Copy link</button>
        <button class="aq-btn-ghost" onclick="hhRegenInvite()">↻ New code</button>
      </div>`}
    <div class="add-card-title" style="margin-top:16px">🐾 Pets</div>
    <div class="hh-pref-members">
      ${hhPets().map(p => `<button class="hh-chip hh-chip-btn" onclick="petSelect('${p.id}'); closeNotificationSettings(); navTo('luna')">${hhPetEmoji(p)} ${esc(p.name)}</button>`).join('') || '<span class="hh-pref-hint" style="margin:0">No pets yet</span>'}
      <button class="aq-link-btn" onclick="petAdd()">${hhPets().length && !hhHas('multiPet') ? '🔒 ' : '+ '}Add a dog</button>
    </div>
    <div class="hh-pref-hint" style="margin-top:4px">Tap a pet to see its page — rename, add a photo or remove it there.</div>

    <div class="add-card-title" style="margin-top:16px">Sections</div>
    <div class="hh-pref-hint" style="margin-top:0">Switch off anything you don't use — it disappears from the menu and dashboard for both of you.</div>
    ${HH_SECTIONS.filter(sec => sec.key !== 'pet' || hhPets().length).map(sec => {
      const label = sec.key === 'pet' ? (hhPets().length > 1 ? '🐾 Pets' : hhPetEmoji() + ' ' + esc(pet.name)) : sec.icon + ' ' + sec.label;
      if (sec.plus && !hhIsPlus()) return `
      <div class="hh-toggle-row hh-locked" onclick="showToast('🔒 ${sec.label} — part of Jottie Plus')">
        <span>${label}</span><span class="hh-plus-badge">🔒 Plus</span>
      </div>`;
      return `
      <label class="hh-toggle-row">
        <span>${label}</span>
        <input type="checkbox" ${hhSectionOn(sec.key) ? 'checked' : ''} onchange="hhSetSection('${sec.key}', this.checked)">
      </label>`;
    }).join('')}

    <div class="add-card-title" style="margin-top:16px">Plan</div>
    <div class="hh-plan-line">${hhIsPlus() ? '✨ <b>Jottie Plus</b> — everything unlocked' : `<b>Free</b> · Plus adds ${Object.values(HH_PLUS_FEATURES).join(', ').toLowerCase()}, Home Sweet Home and Aquarium`}</div>

    <div class="add-card-title" style="margin-top:16px">Account</div>
    <div class="hh-pref-actions">
      <button class="aq-btn-ghost" onclick="hhLeave()">🚪 Leave household</button>
      <button class="aq-btn-ghost hh-danger" onclick="hhDeleteAccount()">🗑️ Delete my account</button>
    </div>

    ${hhIsAdmin() ? `
      <div class="hh-admin">
        <div class="add-card-title" style="margin-top:14px">🔑 Start-a-household codes</div>
        <div class="hh-pref-hint">Give one to a friend so they can start their own household. Each code works once.</div>
        <div class="hh-pref-actions">
          <button class="btn-primary" style="flex:1" onclick="hhAdminGenerate('free')">+ Free code</button>
          <button class="btn-primary" style="flex:1" onclick="hhAdminGenerate('plus')">+ ✨ Plus code</button>
        </div>
        <div id="hh-admin-list" class="hh-admin-list"><div class="dash-empty">Loading…</div></div>
        <div class="add-card-title" style="margin-top:14px">🏠 Households</div>
        <div class="hh-pref-hint">Everyone using Jottie. Switch a household between Free and Plus.</div>
        <div id="hh-admin-households" class="hh-admin-list"><div class="dash-empty">Loading…</div></div>
      </div>` : ''}`;
  if (hhIsAdmin()) { hhAdminRenderList(); hhAdminRenderHouseholds(); }
}

async function hhEditField(which) {
  const ref = HH.rootDb.collection('households').doc(HH.id);
  try {
    if (which === 'name') {
      const v = await appPrompt('Household name', { defaultValue: HH.data.name || '', confirmLabel: 'Save' });
      if (v) await ref.update({ name: v });
    } else if (which === 'me') {
      const v = await appPrompt('Your name', { defaultValue: hhMyName(), confirmLabel: 'Save' });
      if (v) {
        await ref.update({ [`memberNames.${HH.uid}`]: v });
        await HH.rootDb.collection('users').doc(HH.uid).set({ name: v }, { merge: true });
        showToast('Name updated — older items keep the name they were added with');
      }
    } else if (which === 'pet') {
      const v = await appPrompt("Pet's name", { defaultValue: (hhPet() || {}).name || '', confirmLabel: 'Save' });
      if (v) await ref.update({ 'pet.name': v });
    }
  } catch (e) { showToast("⚠️ Couldn't save — try again"); }
}

async function hhSetPetType(type) {
  const ref = HH.rootDb.collection('households').doc(HH.id);
  try {
    if (!type) {
      if (hhPet() && !(await appConfirm(`Remove ${hhPet().name}? Their routine and notes are kept if you add them back.`, { confirmLabel: 'Remove' }))) { hhRenderPrefsCard(); return; }
      await ref.update({ pet: null });
    } else if (hhPet()) {
      await ref.update({ 'pet.type': type });
    } else {
      const name = await appPrompt("What's your pet called?", { confirmLabel: 'Add' });
      if (!name) { hhRenderPrefsCard(); return; }
      await ref.update({ pet: { name, type } });
    }
  } catch (e) { showToast("⚠️ Couldn't save — try again"); }
}

function hhSetSection(key, on) {
  return HH.rootDb.collection('households').doc(HH.id).update({ [`sections.${key}`]: !!on })
    .catch(() => showToast("⚠️ Couldn't save — try again"));
}

async function hhShareInvite() {
  const link = hhInviteLink();
  const text = `Join our household on The Jottie Planner 💜 Sign in with Google, then use code ${HH.data.inviteCode}: ${link}`;
  if (navigator.share) { try { await navigator.share({ title: 'The Jottie Planner', text, url: link }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  hhCopy(text);
}

async function hhCopy(text) {
  try { await navigator.clipboard.writeText(text); showToast('📋 Copied'); }
  catch (e) { appPrompt('Copy this:', { defaultValue: text, confirmLabel: 'Done' }); }
}

async function hhRegenInvite() {
  if (!(await appConfirm('Make a new invite code? The current one will stop working.', { title: 'New invite code?', confirmLabel: 'New code' }))) return;
  try { await hhNewInvite(); hhRenderPrefsCard(); showToast('New invite code ready'); }
  catch (e) { showToast('⚠️ Couldn\'t make a new code'); }
}

async function hhAdminGenerate(plan) {
  try {
    const code = await hhCreateCreationCode('', plan);
    hhAdminRenderList();
    hhCopy(`You're invited to The Jottie Planner 💜 Open ${location.origin}${location.pathname}, sign in with Google, choose "Start a household" and use code ${code}`);
  } catch (e) { showToast('⚠️ Couldn\'t create a code'); }
}

async function hhAdminRenderList() {
  const el = document.getElementById('hh-admin-list');
  if (!el) return;
  try {
    const codes = await hhListCreationCodes();
    el.innerHTML = codes.length ? codes.map(c => `
      <div class="hh-admin-row">
        <div class="hh-admin-main">
          <b>${esc(c.code)}</b> <span class="hh-plus-badge${c.plan === 'plus' ? '' : ' free'}">${c.plan === 'plus' ? '✨ Plus' : 'Free'}</span>${c.note ? ` · ${esc(c.note)}` : ''}
          <div class="hh-pref-hint" style="margin:2px 0 0">${c.usedBy ? '✅ Used' : 'Not used yet'}</div>
        </div>
        ${c.usedBy ? '' : `<button class="aq-link-btn" onclick="hhCopy('${esc(c.code)}')">Copy</button>
        <button class="aq-remove" onclick="hhAdminDelete('${esc(c.code)}')" aria-label="Delete code">✕</button>`}
      </div>`).join('') : '<div class="dash-empty">No codes yet</div>';
  } catch (e) { el.innerHTML = '<div class="dash-empty">Couldn\'t load codes</div>'; }
}

async function hhAdminRenderHouseholds() {
  const el = document.getElementById('hh-admin-households');
  if (!el) return;
  try {
    const snap = await HH.rootDb.collection('households').get();
    el.innerHTML = snap.docs.map(d => {
      const h = d.data(), plus = h.plan === 'plus';
      return `
      <div class="hh-admin-row">
        <div class="hh-admin-main">${esc(h.name || 'Household')}${d.id === HH.id ? ' (you)' : ''}
          <div class="hh-pref-hint" style="margin:2px 0 0">${Object.values(h.memberNames || {}).map(esc).join(' & ') || '—'}</div>
        </div>
        <button class="hh-plus-badge${plus ? '' : ' free'}" onclick="hhAdminSetPlan('${d.id}', '${plus ? 'free' : 'plus'}')">${plus ? '✨ Plus' : 'Free'}</button>
      </div>`;
    }).join('') || '<div class="dash-empty">No households yet</div>';
  } catch (e) { el.innerHTML = '<div class="dash-empty">Couldn\'t load households</div>'; }
}

async function hhAdminSetPlan(hid, plan) {
  if (!(await appConfirm(`Switch this household to ${plan === 'plus' ? 'Plus' : 'Free'}?`, { confirmLabel: 'Switch' }))) return;
  try { await HH.rootDb.collection('households').doc(hid).update({ plan }); hhAdminRenderHouseholds(); }
  catch (e) { showToast('⚠️ Couldn\'t change the plan'); }
}

// ── Leave household / delete account (done server-side) ────────────
const HH_FN = 'https://europe-west2-jottieplans.cloudfunctions.net/';

async function _hhCallFn(name) {
  const res = await fetch(HH_FN + name, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: await authIdToken() }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'HTTP ' + res.status);
}

async function hhLeave() {
  const alone = !hhHasPartner();
  const msg = alone
    ? 'You\'re the only one in this household, so leaving deletes it and everything in it. This can\'t be undone.'
    : `You'll leave ${HH.data.name || 'this household'}. ${hhMemberNames().find(n => n !== hhMyName()) || 'Your partner'} keeps everything. You can start or join another household afterwards.`;
  if (!(await appConfirm(msg, { title: alone ? 'Leave and delete household?' : 'Leave household?', confirmLabel: 'Leave', danger: true }))) return;
  try { await _hhCallFn('leaveHousehold'); location.reload(); }
  catch (e) { showToast('⚠️ Couldn\'t leave — ' + e.message); }
}

async function hhDeleteAccount() {
  const alone = !hhHasPartner();
  const msg = alone
    ? 'This deletes your account and your household with everything in it. This can\'t be undone.'
    : 'This deletes your account and removes you from the household. Your partner keeps the shared things. This can\'t be undone.';
  if (!(await appConfirm(msg, { title: 'Delete your account?', confirmLabel: 'Delete', danger: true }))) return;
  const typed = await appPrompt('Type DELETE to confirm', { confirmLabel: 'Delete account' });
  if ((typed || '').trim().toUpperCase() !== 'DELETE') { showToast('Not deleted'); return; }
  try { await _hhCallFn('deleteAccount'); await firebase.auth().signOut().catch(() => {}); location.reload(); }
  catch (e) { showToast('⚠️ Couldn\'t delete — ' + e.message); }
}

async function hhAdminDelete(code) {
  if (!(await appConfirm(`Delete code ${code}? It won't work any more.`, { confirmLabel: 'Delete', danger: true }))) return;
  await hhDeleteCreationCode(code).catch(() => showToast('⚠️ Couldn\'t delete'));
  hhAdminRenderList();
}

Object.assign(window, {
  HH_PLUS_FEATURES, hhPlan, hhIsPlus, hhHas, hhPlusToast, hhHasPartner,
  hhAdminRenderHouseholds, hhAdminSetPlan, hhLeave, hhDeleteAccount,
  HH, HH_PET_TYPES, HH_SECTIONS, hhPet, hhPetEmoji, hhPetTag, hhDefaultRoutine, hhSectionOn, hhWidgetOn,
  hhPets, hhEnsurePetsMigrated, applyPetSettings, hhEnsureLegacyDefaults, hhWatch, hhEditField, hhSetPetType, hhSetSection, hhNewCode, hhNormCode, hhScopedDb, hhResolve, hhMemberNames, hhMyName, hhIsAdmin,
  hhCreate, hhJoin, hhLookupInvite, hhNewInvite, hhInviteLink,
  hhCreateCreationCode, hhListCreationCodes, hhDeleteCreationCode,
  hhShowOnboarding, hhScreenChoose, hhScreenStart, hhScreenJoin, hhSubmitStart, hhSubmitJoin, _hhClearJoinParam,
  hhRenderPrefsCard, hhShareInvite, hhCopy, hhRegenInvite, hhAdminGenerate, hhAdminRenderList, hhAdminDelete,
});
