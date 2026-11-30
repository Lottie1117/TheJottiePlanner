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

// ── Start / join ────────────────────────────────────────────────────
async function hhCreate({ creationCode, name, householdName }) {
  const db0 = HH.rootDb, user = firebase.auth().currentUser;
  const code = hhNormCode(creationCode);
  if (!code) throw new Error('That code doesn\'t look right — it\'s 8 letters/numbers, like K7QM-X3PA.');
  const codeSnap = await db0.collection('creationCodes').doc(code).get().catch(() => null);
  if (!codeSnap || !codeSnap.exists) throw new Error('That code wasn\'t recognised.');
  if (codeSnap.data().usedBy) throw new Error('That code has already been used.');

  const hRef = db0.collection('households').doc();
  const invite = hhNewCode();
  const now = firebase.firestore.FieldValue.serverTimestamp();
  const b = db0.batch();
  b.set(hRef, {
    name: householdName, members: [user.uid], memberNames: { [user.uid]: name },
    ownerUid: user.uid, inviteCode: invite, createdWith: code, createdAt: now,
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
async function hhCreateCreationCode(note) {
  const code = hhNewCode();
  await HH.rootDb.collection('creationCodes').doc(code).set({
    createdBy: HH.uid, note: note || '', usedBy: null, usedAt: null, householdId: null,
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
  if (!name) { _hhErr('Add your first name'); return; }
  _hhErr(''); _hhBusy(btn, true, 'Creating…');
  try {
    await hhCreate({ creationCode, name, householdName });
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
  el.innerHTML = `
    <div class="hh-pref-name">${esc(HH.data.name || 'Your household')}</div>
    <div class="hh-pref-members">${names.map(n => `<span class="hh-chip">${esc(n)}</span>`).join('')}</div>
    ${full ? '<div class="hh-pref-hint">You\'re both in ✓</div>' : `
      <div class="hh-pref-hint">Invite your partner — they sign in with Google, then use this code or link:</div>
      <div class="hh-code-big" id="hh-invite-code">${esc(HH.data.inviteCode || '—')}</div>
      <div class="hh-pref-actions">
        <button class="aq-btn-ghost" onclick="hhShareInvite()">📤 Share link</button>
        <button class="aq-btn-ghost" onclick="hhCopy(hhInviteLink())">📋 Copy link</button>
        <button class="aq-btn-ghost" onclick="hhRegenInvite()">↻ New code</button>
      </div>`}
    ${hhIsAdmin() ? `
      <div class="hh-admin">
        <div class="add-card-title" style="margin-top:14px">🔑 Start-a-household codes</div>
        <div class="hh-pref-hint">Give one to a friend so they can start their own household. Each code works once.</div>
        <button class="btn-primary" onclick="hhAdminGenerate()">+ Generate a code</button>
        <div id="hh-admin-list" class="hh-admin-list"><div class="dash-empty">Loading…</div></div>
      </div>` : ''}`;
  if (hhIsAdmin()) hhAdminRenderList();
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

async function hhAdminGenerate() {
  try {
    const code = await hhCreateCreationCode('');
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
          <b>${esc(c.code)}</b>${c.note ? ` · ${esc(c.note)}` : ''}
          <div class="hh-pref-hint" style="margin:2px 0 0">${c.usedBy ? '✅ Used' : 'Not used yet'}</div>
        </div>
        ${c.usedBy ? '' : `<button class="aq-link-btn" onclick="hhCopy('${esc(c.code)}')">Copy</button>
        <button class="aq-remove" onclick="hhAdminDelete('${esc(c.code)}')" aria-label="Delete code">✕</button>`}
      </div>`).join('') : '<div class="dash-empty">No codes yet</div>';
  } catch (e) { el.innerHTML = '<div class="dash-empty">Couldn\'t load codes</div>'; }
}

async function hhAdminDelete(code) {
  if (!(await appConfirm(`Delete code ${code}? It won't work any more.`, { confirmLabel: 'Delete', danger: true }))) return;
  await hhDeleteCreationCode(code).catch(() => showToast('⚠️ Couldn\'t delete'));
  hhAdminRenderList();
}

Object.assign(window, {
  HH, hhNewCode, hhNormCode, hhScopedDb, hhResolve, hhMemberNames, hhMyName, hhIsAdmin,
  hhCreate, hhJoin, hhLookupInvite, hhNewInvite, hhInviteLink,
  hhCreateCreationCode, hhListCreationCodes, hhDeleteCreationCode,
  hhShowOnboarding, hhScreenChoose, hhScreenStart, hhScreenJoin, hhSubmitStart, hhSubmitJoin, _hhClearJoinParam,
  hhRenderPrefsCard, hhShareInvite, hhCopy, hhRegenInvite, hhAdminGenerate, hhAdminRenderList, hhAdminDelete,
});
