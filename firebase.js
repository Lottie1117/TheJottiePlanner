// ════════════════════════════════════════════════════════════════
//  FIREBASE CONFIG
//  Replace the values below with your own from Firebase Console →
//  Project Settings → Your Apps → Web App → firebaseConfig
// ════════════════════════════════════════════════════════════════
const firebaseConfig = {
  apiKey:            "AIzaSyD8V6vSAQh8dhaat4euCWh6aevPBDg-aUc",
  authDomain:        "jottieplans.firebaseapp.com",
  projectId:         "jottieplans",
  storageBucket:     "jottieplans.firebasestorage.app",
  messagingSenderId: "1068707407091",
  appId:             "1:1068707407091:web:a827b16ba13c7d84ce0386"
};
// ════════════════════════════════════════════════════════════════

// ── State ───────────────────────────────────────────────────────
let db;         // points at the household's folder once signed in (see _enterHousehold)
let rootDb;     // the whole database — only used for users/households/invites
let storage;
var me = localStorage.getItem('jottie-name');
const configured = firebaseConfig.apiKey !== 'YOUR_API_KEY';


// ── Shared dashboard state ─────────────────────────────────────────
let _calData  = [];
let _shopData = [];
let _todoData = [];

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function fmtFullDate(d) {
  return d.toLocaleDateString('en-GB', {weekday:'long', day:'numeric', month:'long', year:'numeric'});
}

function countdownChip(dateStr) {
  const today = new Date(); today.setHours(0,0,0,0);
  const diff  = Math.round((new Date(dateStr + 'T00:00:00') - today) / 86400000);
  if (diff === 0) return {label:'Today',            cls:'chip-today'};
  if (diff === 1) return {label:'Tomorrow',          cls:'chip-tom'};
  if (diff < 8)  return {label:`In ${diff} days`,   cls:'chip-near'};
  return             {label:`In ${diff} days`,       cls:'chip-far'};
}

function whoChip(who) {
  const cls = {[U1()]:'chip-lottie',[U2()]:'chip-jonny',Both:'chip-both',Either:'chip-either'};
  return `<span class="dash-chip ${cls[who]||'chip-either'}">${esc(who)}</span>`;
}

// Dashboard cards can be switched off (sections), so their elements may not exist —
// writes to a missing card just go nowhere.
function _dashEl(id) {
  return document.getElementById(id) || { style: {}, classList: { add() {}, remove() {}, toggle() {} }, querySelector() { return null; } };
}

function renderToday() {
  if (!me) {
    document.getElementById('header-greeting').textContent = 'Welcome! ';
    document.getElementById('header-date').textContent = fmtFullDate(new Date());
    return;
  }
  document.getElementById('header-greeting').textContent = `${getGreeting()}, ${me}!`;
  document.getElementById('header-date').textContent = fmtFullDate(new Date());

  const sizeOf = (id) => (typeof window.dashGetWidgetSize === 'function') ? window.dashGetWidgetSize(id) : 'half';
  const todayStr = new Date().toISOString().split('T')[0];

  // ── To-Dos ────────────────────────────────────────────────────────
  const openTodos = _todoData.filter(t => !t.completed);
  const todayTasks = openTodos.filter(t => !t.due || t.due <= todayStr);
  const displayTodos = todayTasks.length > 0 ? todayTasks : openTodos;
  const taskLimit = sizeOf('tasks') === 'full' ? 10 : 3;
  _dashEl('dash-todo-count').textContent = openTodos.length;
  _dashEl('dash-todos').innerHTML = displayTodos.length === 0
    ? "<div class=\"dash-empty\">You're all caught up! 🎉</div>" 
    : displayTodos.slice(0, taskLimit).map(t => {
        const whoH = t.who ? whoChip(t.who) : '';
        const dueH = t.due ? `<span class="dash-chip chip-far">Due ${fmtDate(t.due)}</span>` : '';
        return sizeOf('tasks') === 'full'
          ? `<div class="dash-row"><div class="dash-row-title">${esc(t.title)}</div>${whoH}${dueH}</div>`
          : `<div class="dash-row">${esc(t.title)}</div>`;
      }).join('');

  // ── Coming up ─────────────────────────────────────────────────────
  const monthEnd = new Date(); monthEnd.setDate(monthEnd.getDate() + 30);
  const monthEndStr = monthEnd.toISOString().split('T')[0];
  const evLimit = sizeOf('events') === 'full' ? 10 : 3;
  const upcomingEvents = _calData
    .filter(e => (e.next || e.date) >= todayStr && (e.next || e.date) <= monthEndStr)
    .sort((a,b) => (a.next || a.date).localeCompare(b.next || b.date))
    .slice(0, evLimit)
    .map(ev => {
      const chip = countdownChip(ev.next || ev.date);
      const notes = sizeOf('events') === 'full' && ev.notes
        ? `<div class="dash-row-sub">${esc(ev.notes)}</div>` : '';
      return `<div class="dash-row"><div class="dash-row-title">${esc(ev.title)}</div><span class="dash-chip ${chip.cls}">${chip.label}</span></div>${notes}`;
    });
  const upcomingBdays = typeof _birthdaysData !== 'undefined' ? _birthdaysData
    .map(b => ({...b, ...getBirthdayInfo(b.date, b.birthYear)}))
    .filter(b => b.diffDays <= 30)
    .sort((a,b) => a.diffDays - b.diffDays)
    .map(b => {
      const dayLabel = b.diffDays === 0 ? 'Today! 🎉' : b.diffDays === 1 ? 'Tomorrow' : `In ${b.diffDays} days`;
      return `<div class="dash-row"><div class="dash-row-title">${esc(b.name)}</div><span class="dash-chip chip-soon">${dayLabel}</span></div>`;
    }) : [];
  const allUpcoming = [...upcomingEvents, ...upcomingBdays].sort(() => 0);
  _dashEl('dash-ev-count').textContent = allUpcoming.length;
  _dashEl('dash-events').innerHTML = allUpcoming.length === 0
    ? '<div class="dash-empty">Nothing coming up this month</div>'
    : allUpcoming.join('');

  // ── Completed it mate ─────────────────────────────────────────────
  renderCompletedFeed();

  // ── Shopping ─────────────────────────────────────────────────────
  const activeShop = _shopData.filter(i => !i.completed);
  const shopLimit = sizeOf('shopping') === 'full' ? 10 : 3;
  _dashEl('dash-shop-count').textContent =
    activeShop.length === 1 ? '1 item' : `${activeShop.length} items`;
  _dashEl('dash-shop').innerHTML = activeShop.length === 0
    ? '<div class="dash-empty">Shopping list is empty</div>'
    : activeShop.slice(0, shopLimit).map(i =>
        `<div class="dash-row">${esc(i.name)}</div>`
      ).join('');

  // ── Luna (dashboard routine card) ─────────────────────────────────
  const lunaCountEl = _dashEl('dash-luna-count');
  const lunaSummaryEl = _dashEl('dash-luna-summary');
  if (lunaSummaryEl) {
    if (typeof _lunaRoutine !== 'undefined' && _lunaRoutine) {
      const items = lunaMergedItems();
      const total = items.length;
      const doneCount = items.filter(i => i.done).length;
      const _p = (typeof SETTINGS !== 'undefined' && SETTINGS.petName) || 'Luna';
      if (lunaCountEl) lunaCountEl.textContent = `${doneCount}/${total} done`;
      // A tap animation may be mid-flight on the row — leave the DOM alone
      // and let the Firestore write at the end of it trigger the real render.
      if (typeof _lunaDashAnimating === 'undefined' || _lunaDashAnimating.size === 0) {
        if (doneCount === total) {
          lunaSummaryEl.innerHTML = `<div class="luna-dash-alldone">🎉 ${esc(_p)}'s all set for today</div>`;
        } else {
          const pending = items.filter(i => !i.done);
          lunaSummaryEl.innerHTML = `<div class="luna-dash-scroll">` + pending.map(it => `
            <div class="luna-dash-step" onclick="lunaDashToggleStep('${it.id}', this)">
              <div class="luna-dash-step-circle">${it.icon}</div>
              <div class="luna-dash-step-label">${esc(it.title)}</div>
            </div>`).join('') + `</div>`;
        }
      }
    } else {
      lunaSummaryEl.innerHTML = '<div class="dash-empty">Loading…</div>';
    }
  }

  // ── Recent Glimmers ───────────────────────────────────────────────
  if (typeof renderDashGlimmers === 'function') renderDashGlimmers();

  // ── Aquarium (last water change + feeding) ────────────────────────
  if (typeof aqRenderDashWidget === 'function') aqRenderDashWidget();
  if (typeof xmRenderDashWidget === 'function') xmRenderDashWidget();
}
// ── Firebase init ───────────────────────────────────────────────
function initFirebase() {
  if (!configured) {
    document.getElementById('setup-notice').style.display = 'block';
    ['calendar-list','shopping-list','todo-list'].forEach(id => {
      document.getElementById(id).innerHTML =
        '<div class="empty"><div class="emo">⚙️</div><p>Add your Firebase config to enable sync</p></div>';
    });
    return;
  }
  // Sign-in goes through this site's own domain (Firebase Hosting serves /__/auth/*),
  // which keeps Google sign-in working in Safari and the home-screen app.
  const host = window.location.hostname;
  if (/\.(web\.app|firebaseapp\.com)$/.test(host)) firebaseConfig.authDomain = host;

  firebase.initializeApp(firebaseConfig);
  db = firebase.firestore();
  rootDb = db;
  storage = firebase.storage();
  initMessaging();
  initAuth(startApp);
}

// ── Sign-in gate ────────────────────────────────────────────────
// Google sign-in, then find the person's household (js/household/household.js).
// No household yet → the Start / Join screens. Once in, `db` is pointed at the
// household's own folder so everything the app stores stays private to it.
function initAuth(onReady) {
  let started = false;
  hhPendingJoinCode();   // remember a ?join= link across the sign-in round trip
  firebase.auth().getRedirectResult().catch(e => _authShow(_authErrorText(e)));
  firebase.auth().onAuthStateChanged(async user => {
    if (!user) { _authShow(); return; }
    document.getElementById('auth-overlay').style.display = 'none';
    const proceed = async () => {
      if (started) return;
      started = true;
      try { await hhEnsureLegacyDefaults(); } catch (e) { console.warn('legacy defaults:', e); }
      _enterHousehold();
      onReady();
    };
    try {
      if (await hhResolve(rootDb, user)) proceed();
      else hhShowOnboarding(proceed);
    } catch (e) {
      console.warn('household:', e);
      _authShow('Couldn\'t open your household — are you online?');
    }
  });
}

/** Point the app at the household's folder and take names and the pet from it. */
function _enterHousehold() {
  db = hhScopedDb(rootDb, HH.id);
  _applyHousehold();
  // The dashboard was built before the household loaded — rebuild it for this pet/sections
  if (typeof dashRebuildGrid === 'function') dashRebuildGrid();
  // Live: either person renaming, changing the pet or switching sections
  const shape = () => JSON.stringify([hhMemberNames(), hhPet(), (HH.data && HH.data.sections) || {}]);
  let last = shape();
  hhWatch(() => {
    _applyHousehold();
    const now = shape();
    if (now !== last && typeof dashRebuildGrid === 'function') dashRebuildGrid();
    last = now;
    const prefs = document.getElementById('notification-settings-section');
    if (prefs && prefs.classList.contains('active')) hhRenderPrefsCard();
  });
}

function _applyHousehold() {
  const names = hhMemberNames();
  const pet = hhPet();
  SETTINGS.user1Name = names[0] || SETTINGS.user1Name;
  SETTINGS.user2Name = names[1] || 'Partner';
  SETTINGS.petName = pet ? pet.name : '';
  SETTINGS.petType = pet ? pet.type : '';
  SETTINGS.petTag = hhPetTag(pet && pet.name);
  me = hhMyName() || me;
  try { localStorage.setItem('jottie-name', me); } catch (e) {}
  if (typeof applySettings === 'function') applySettings();
  if (typeof lunaRefreshDefs === 'function') lunaRefreshDefs();
  if (typeof renderToday === 'function') renderToday();
  // If the section you're on was just switched off, go home
  const active = document.querySelector('.section.active');
  const sec = active && HH_SECTIONS.find(x => x.sections.includes(active.id.replace('-section', '')));
  if (sec && !hhSectionOn(sec.key) && typeof navTo === 'function') navTo('today');
}

function _authShow(msg) {
  document.getElementById('auth-overlay').style.display = 'flex';
  const err = document.getElementById('auth-error');
  err.textContent = msg || '';
  err.style.display = msg ? 'block' : 'none';
  const btn = document.getElementById('auth-google-btn');
  btn.disabled = false; btn.textContent = 'Sign in with Google';
}

function _authErrorText(e) {
  if (!e || e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return '';
  if (e.code === 'auth/network-request-failed') return 'No connection — try again when you\'re online.';
  return 'Sign-in didn\'t work (' + (e.code || e.message) + ').';
}

async function signInWithGoogle() {
  const btn = document.getElementById('auth-google-btn');
  btn.disabled = true; btn.textContent = 'Signing in…';
  const provider = new firebase.auth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await firebase.auth().signInWithPopup(provider);
  } catch (e) {
    // Popups can be blocked (some phones / home-screen apps) — fall back to a full redirect.
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment',
         'auth/web-storage-unsupported'].includes(e.code)) {
      return firebase.auth().signInWithRedirect(provider);
    }
    _authShow(_authErrorText(e));
  }
}

async function signOutOfJottie() {
  if (!(await appConfirm('Sign out of Jottie on this device?'))) return;
  await firebase.auth().signOut();
  window.location.reload();
}

/** ID token for calling our Cloud Functions. */
async function authIdToken() {
  const u = firebase.auth().currentUser;
  return u ? u.getIdToken() : '';
}

// ── Start syncing (only once signed in) ─────────────────────────
function startApp() {
  listenCalendar();
  listenShopping();
  listenTodos();
  listenLunaRoutine();
  listenLunaMemories();
  listenLunaNotes();
  initNotes();
  listenBirthdays();
  if (typeof aqListenTanks === 'function') { aqListenTanks(); aqStartReminders(); }
  if (typeof xmListen === 'function') { xmListen(); xmHandleShareTarget(); }
  if (typeof listenMood === 'function') listenMood();
  // Start glimmer/streak now that db is ready
  if (typeof updateDashboardStreak === 'function') updateDashboardStreak();
  if (typeof loadGlimmersList === 'function') {
    if (typeof initGlimmerSection === 'function') initGlimmerSection();
    loadGlimmersList();
    if (typeof loadStreakData === 'function') loadStreakData();
  }
  if (me) setTimeout(checkNotifStatus, 1200);
  if (typeof listenNotifications === 'function') listenNotifications();
}
