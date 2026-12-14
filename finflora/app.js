/**
 * Fin & Flora — the app around the aquarium
 * ──────────────────────────────────────────
 * Sign-in, the household lookup, the top bar with its bell, the bottom nav
 * (Tanks · Guide · ＋ · Journal · More), the More page with settings, and
 * installing as an app. Everything inside a tank is js/aquarium/, shared with
 * Jottie and reached through AQ_HOST (finflora/host.js).
 *
 * Phase 1 of the split: same Firebase project and the same household data as
 * Jottie, so Jottie's Aquarium section stays a live copy of everything here.
 */

const FF_FIREBASE = {
  apiKey:            'AIzaSyD8V6vSAQh8dhaat4euCWh6aevPBDg-aUc',
  authDomain:        'jottieplans.firebaseapp.com',
  projectId:         'jottieplans',
  storageBucket:     'jottieplans.firebasestorage.app',
  messagingSenderId: '1068707407091',
  appId:             '1:1068707407091:web:a827b16ba13c7d84ce0386',
};
// Where Jottie lives (the "set up in Jottie" screen and the More page link to it)
const FF_JOTTIE_URL = 'https://jottieplans.web.app/';

let _ffView = 'tanks';          // 'tanks' | 'more' (Guide and Journal live inside the tanks view)
let _ffDemo = false;
let _ffInstallEvt = null;
let _ffNotifs = [];
let _ffNotifUnsub = null;

// ── Start ──────────────────────────────────────────────────────────
function ffStart() {
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); _ffInstallEvt = e; if (_ffView === 'more') ffRenderMore(); });
  window.addEventListener('appinstalled', () => { _ffInstallEvt = null; if (_ffView === 'more') ffRenderMore(); });
  // Keep the bottom nav in step with whatever the aquarium code just showed (guide, a tank's Journal tab…)
  document.addEventListener('click', () => setTimeout(ffSyncNav, 0), true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { ffCloseTankMenu(); ffCloseNotifs(); } });
  // The tank's name can change (renamed in Tank setup, or live from the other app)
  const title = document.getElementById('aq-tank-title');
  if (title && window.MutationObserver) new MutationObserver(ffSyncTankSwitch).observe(title, { childList: true, characterData: true, subtree: true });
  ffRegisterSw();

  if (typeof aqDemoOn === 'function' && aqDemoOn()) {
    _ffDemo = true;
    ffGate(null);
    aqDemoBoot();
    ffApplyLinks();
    return;
  }
  // Sign-in goes through this site's own domain (Hosting serves /__/auth/*), which keeps
  // Google sign-in working in Safari and the home-screen app.
  if (/\.(web\.app|firebaseapp\.com)$/.test(location.hostname)) FF_FIREBASE.authDomain = location.hostname;
  firebase.initializeApp(FF_FIREBASE);
  rootDb = firebase.firestore();
  storage = firebase.storage();
  ffGate('loading');
  firebase.auth().getRedirectResult().catch(e => ffGate('signin', ffAuthError(e)));
  firebase.auth().onAuthStateChanged(ffOnUser);
}

async function ffOnUser(user) {
  if (!user) { ffGate('signin'); return; }
  ffGate('loading');
  try {
    if (!(await hhResolve(rootDb, user))) { ffGate('nohousehold'); return; }
  } catch (e) {
    console.warn('household:', e);
    ffGate('error');
    return;
  }
  if (HH.data.plan !== 'plus') { ffGate('notplus'); return; }
  db = hhScopedDb(rootDb, HH.id);
  me = hhMyName() || user.displayName || 'You';
  hhWatch(() => { me = hhMyName() || me; if (_ffView === 'more') ffRenderMore(); });
  ffGate(null);
  aqListenTanks();
  aqStartReminders();
  ffListenNotifs();
  ffGo('tanks');
  ffApplyLinks();
}

// ── The sign-in / welcome screen ───────────────────────────────────
function ffGate(state, msg) {
  const gate = document.getElementById('ff-gate');
  if (!state) { gate.hidden = true; document.body.classList.remove('ff-gated'); return; }
  gate.hidden = false;
  document.body.classList.add('ff-gated');
  const box = document.getElementById('ff-gate-box');
  const jottie = `<a class="ff-btn ff-btn-primary" href="${FF_JOTTIE_URL}">Open Jottie</a>`;
  const out = `<button class="ff-btn ff-btn-ghost" onclick="ffSignOut(true)">Use a different account</button>`;
  const screens = {
    loading: `<div class="ff-gate-wave" aria-hidden="true">🐠</div><p class="ff-gate-text">Opening your fish room…</p>`,
    signin: `
      <div class="ff-gate-wave" aria-hidden="true">🐠</div>
      <h1 class="ff-gate-title">Fin &amp; Flora</h1>
      <p class="ff-gate-text">A calm little home for your tanks: who lives there, what you've done and what's coming up.</p>
      <button class="ff-btn ff-btn-primary" id="ff-signin-btn" onclick="ffSignIn()">Sign in with Google</button>
      <p class="ff-gate-small">Use the same Google account as Jottie. Your tanks are shared between the two.</p>`,
    nohousehold: `
      <div class="ff-gate-wave" aria-hidden="true">🪴</div>
      <h1 class="ff-gate-title">Set up in Jottie first</h1>
      <p class="ff-gate-text">For now, Fin &amp; Flora opens the tanks in your Jottie household. Start or join a household in Jottie, then come back here.</p>
      ${jottie}${out}`,
    notplus: `
      <div class="ff-gate-wave" aria-hidden="true">🪴</div>
      <h1 class="ff-gate-title">Not open for this household yet</h1>
      <p class="ff-gate-text">Fin &amp; Flora is an early preview for households with the Aquarium in Jottie. You can keep using Jottie as normal.</p>
      ${jottie}${out}`,
    error: `
      <div class="ff-gate-wave" aria-hidden="true">🌊</div>
      <h1 class="ff-gate-title">Couldn't open your fish room</h1>
      <p class="ff-gate-text">Are you online? Your tanks are safe; this is just the connection.</p>
      <button class="ff-btn ff-btn-primary" onclick="location.reload()">Try again</button>${out}`,
  };
  box.innerHTML = screens[state] + (msg ? `<p class="ff-gate-err">${ffEsc(msg)}</p>` : '');
}

function ffAuthError(e) {
  if (!e || e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return '';
  if (e.code === 'auth/network-request-failed') return 'No connection. Try again when you\'re online.';
  return 'Sign-in didn\'t work (' + (e.code || e.message) + ').';
}

async function ffSignIn() {
  const btn = document.getElementById('ff-signin-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Signing in…'; }
  const provider = new firebase.auth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await firebase.auth().signInWithPopup(provider);
  } catch (e) {
    // Popups can be blocked (some phones, home-screen apps): fall back to a full redirect
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'].includes(e.code)) {
      return firebase.auth().signInWithRedirect(provider);
    }
    ffGate('signin', ffAuthError(e));
  }
}

async function ffSignOut(skipAsk) {
  if (!skipAsk && !(await ffConfirm('Sign out of Fin & Flora on this device?', { title: 'Sign out', confirmLabel: 'Sign out' }))) return;
  await firebase.auth().signOut();
  location.reload();
}

// ── Views and the bottom nav ───────────────────────────────────────
/** 'tanks' | 'guide' | 'journal' | 'more' (Settings). For the guide, kind is 'fish' or 'plants'. */
function ffGo(view, kind) {
  ffCloseSheet();
  ffCloseNotifs();
  ffCloseTankMenu();
  if (view === 'more') {
    _ffView = 'more';
    _ffShow('ff-more-section');
    ffRenderMore();
  } else {
    _ffView = 'tanks';
    _ffShow('aquarium-section');
    if (view === 'guide') {
      // Tapping Guide again keeps your place; asking for the other half of the guide switches to it
      const open = typeof _aqGuideOpen !== 'undefined' && _aqGuideOpen;
      if (!open || (kind && kind !== _aqGuideKind)) { aqCloseTank(); aqOpenGuide(kind || 'fish'); }
    }
    else if (view === 'journal') ffOpenJournal();
    else aqInit();
  }
  window.scrollTo(0, 0);
  ffSyncNav();
}

function _ffShow(id) {
  document.querySelectorAll('.section').forEach(s => s.classList.toggle('active', s.id === id));
}

/** Journal: the open tank's Journal tab, or pick a tank first. */
function ffOpenJournal() {
  const tanks = AQ_STATE.tanks || [];
  const open = typeof _aqOpenTankId !== 'undefined' && _aqOpenTankId && aqTankById(_aqOpenTankId);
  if (open) { aqSetTab('history'); return; }
  if (tanks.length === 1) { aqOpenTank(tanks[0].id); aqSetTab('history'); return; }
  aqInit();
  if (!tanks.length) { ffToast('Add a tank first, then its journal lives here'); return; }
  ffPickTank('Whose journal?', id => { aqOpenTank(id); aqSetTab('history'); ffSyncNav(); });
}

/** Which nav button is lit. */
function ffSyncNav() {
  let on = 'tanks';
  if (_ffView === 'more') on = 'more';
  else if (typeof _aqGuideOpen !== 'undefined' && _aqGuideOpen) on = 'guide';
  else if (typeof _aqOpenTankId !== 'undefined' && _aqOpenTankId && _aqTab === 'history') on = 'journal';
  document.querySelectorAll('.ff-nav-btn[data-view]').forEach(b => {
    const active = b.dataset.view === on;
    b.classList.toggle('active', active);
    if (active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  ffSyncTankSwitch();
}

// ── Tank switcher (top bar, inside a tank) ─────────────────────────
/** The tank whose page is on screen, or null. */
function _ffShownTank() {
  if (_ffView !== 'tanks' || typeof _aqOpenTankId === 'undefined' || !_aqOpenTankId) return null;
  const view = document.getElementById('aq-tank-view');
  if (!view || view.style.display === 'none') return null;
  return aqTankById(_aqOpenTankId) || null;
}

function ffSyncTankSwitch() {
  const btn = document.getElementById('ff-tank-switch');
  if (!btn) return;
  const tank = _ffShownTank();
  btn.hidden = !tank;
  document.body.classList.toggle('ff-in-tank', !!tank);
  if (!tank) { ffCloseTankMenu(); return; }
  const many = (AQ_STATE.tanks || []).length > 1;
  document.getElementById('ff-tank-switch-name').textContent = `${aqTankIcon(tank)} ${tank.name || 'Tank'}`;
  btn.classList.toggle('single', !many);
  btn.disabled = !many;
  btn.setAttribute('aria-label', many ? `${tank.name || 'Tank'}. Switch tank` : (tank.name || 'Tank'));
}

function ffToggleTankMenu() {
  const menu = document.getElementById('ff-tank-menu');
  if (menu.classList.contains('open')) { ffCloseTankMenu(); return; }
  const cur = _ffShownTank(); if (!cur) return;
  ffCloseNotifs();
  menu.innerHTML = (AQ_STATE.tanks || []).map(t => `
    <button role="menuitemradio" aria-checked="${t.id === cur.id}" class="ff-tank-opt${t.id === cur.id ? ' current' : ''}" onclick="ffSwitchTank('${t.id}')">
      <span class="ff-tank-opt-icon" aria-hidden="true">${ffEsc(aqTankIcon(t))}</span>
      <span class="ff-tank-opt-name">${ffEsc(t.name || 'Tank')}</span>
      ${t.id === cur.id ? '<span class="ff-tank-opt-tick" aria-hidden="true">✓</span>' : ''}
    </button>`).join('');
  menu.classList.add('open');
  document.getElementById('ff-tank-menu-overlay').classList.add('open');
  document.getElementById('ff-tank-switch').setAttribute('aria-expanded', 'true');
  const first = menu.querySelector('.current') || menu.querySelector('button');
  if (first) first.focus();
}

function ffCloseTankMenu() {
  const menu = document.getElementById('ff-tank-menu');
  if (!menu) return;
  menu.classList.remove('open');
  document.getElementById('ff-tank-menu-overlay').classList.remove('open');
  const btn = document.getElementById('ff-tank-switch');
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

/** Same tab, other tank: Residents of one tank → Residents of the other. */
function ffSwitchTank(id) {
  ffCloseTankMenu();
  if (!aqTankById(id) || id === _aqOpenTankId) return;
  const tab = _aqTab;
  const toolView = typeof _aqToolView !== 'undefined' ? _aqToolView : null;
  aqOpenTank(id);
  if (tab && tab !== 'tank') aqSetTab(tab, toolView);
  ffSyncNav();
}

// ── More: a drawer of places ───────────────────────────────────────
function ffMoreMenu() {
  const sheet = document.getElementById('bottom-sheet');
  if (sheet.classList.contains('open') && document.querySelector('#bs-body .ff-more-menu')) { ffCloseSheet(); return; }
  ffCloseNotifs();
  ffCloseTankMenu();
  const tanks = AQ_STATE.tanks || [];
  const item = (icon, label, fn, hint) => `
    <button class="ff-plus-item" onclick="${fn}">
      <span class="ff-plus-icon" aria-hidden="true">${icon}</span>
      <span class="ff-plus-text"><b>${label}</b>${hint ? `<span>${hint}</span>` : ''}</span>
    </button>`;
  ffOpenSheetHtml('More', `<div class="ff-plus-list ff-more-menu">
    ${item('⚙︎', 'Settings', "ffGo('more')", 'Units, reminders, appearance, account')}
    ${item('🧰', 'Toolbox', 'ffToolbox()', 'Acclimation, dosing, medication, holiday mode')}
    ${tanks.length ? `<div class="ff-menu-label">Your tanks</div>
      ${tanks.map(t => item(ffEsc(aqTankIcon(t)), ffEsc(t.name || 'Tank'), `ffGoTank('${t.id}')`)).join('')}` : ''}
    <div class="ff-menu-label">Guide</div>
    ${item('🐟', 'Fish guide', "ffGo('guide', 'fish')")}
    ${item('🌿', 'Plant guide', "ffGo('guide', 'plants')")}
  </div>`);
}

function ffToolbox() {
  ffGo('tanks');
  aqOpenRoomTools();
  ffSyncNav();
}

function ffGoTank(id) {
  ffGo('tanks');
  aqOpenTank(id);
  ffSyncNav();
}

/** Called through AQ_HOST.setFab: 'aquarium' (the fish room) or 'aquarium-detail' (inside a tank). */
function ffSetContext(context) {
  if (_ffView !== 'tanks' && document.getElementById('aquarium-section').classList.contains('active')) _ffView = 'tanks';
  ffSyncNav();
}

// ── ＋ button ───────────────────────────────────────────────────────
function ffPlus() {
  if (document.getElementById('bottom-sheet').classList.contains('open')) { ffCloseSheet(); return; }
  ffCloseNotifs();
  const tanks = AQ_STATE.tanks || [];
  const open = typeof _aqOpenTankId !== 'undefined' && _aqOpenTankId ? aqTankById(_aqOpenTankId) : null;
  const item = (icon, label, fn, hint) => `
    <button class="ff-plus-item" onclick="${fn}">
      <span class="ff-plus-icon" aria-hidden="true">${icon}</span>
      <span class="ff-plus-text"><b>${label}</b>${hint ? `<span>${hint}</span>` : ''}</span>
    </button>`;
  const forTank = open ? `for ${ffEsc(open.name || 'this tank')}` : tanks.length > 1 ? 'Pick a tank next' : '';
  const html = `<div class="ff-plus-list">
    ${tanks.length ? `
      ${item('🍽', 'Feed', "ffWithTank('aqOpenFeedSheet')", forTank)}
      ${item('💧', 'Log a water change', "ffWithTank('aqOpenWaterChangeSheet')", forTank)}
      ${item('🧪', 'Log a test', "ffWithTank('aqOpenParamsSheet')", forTank)}
      ${item('✨', 'Add a glimmer', "ffWithTank('aqOpenGlimmerSheet')", 'A little moment worth keeping')}` : ''}
    ${item('🐠', 'Add a tank', 'ffCloseSheet(); aqStartSetup()', tanks.length ? '' : 'Start here')}
  </div>`;
  ffOpenSheetHtml('Add', html);
}

/** Run a tank's sheet: the open tank, the only tank, or ask which. */
function ffWithTank(fnName) {
  const run = id => {
    ffCloseSheet();
    if (_ffView !== 'tanks') { _ffView = 'tanks'; _ffShow('aquarium-section'); }
    if (_aqOpenTankId !== id) aqOpenTank(id);
    ffSyncNav();
    setTimeout(() => window[fnName](), 0);
  };
  const tanks = AQ_STATE.tanks || [];
  if (_aqOpenTankId && aqTankById(_aqOpenTankId)) return run(_aqOpenTankId);
  if (tanks.length === 1) return run(tanks[0].id);
  ffPickTank('Which tank?', run);
}

let _ffPickCb = null;
function ffPickTank(title, cb) {
  _ffPickCb = cb;
  ffOpenSheetHtml(title, `<div class="ff-plus-list">${(AQ_STATE.tanks || []).map(t => `
    <button class="ff-plus-item" onclick="_ffPicked('${t.id}')">
      <span class="ff-plus-icon" aria-hidden="true">${ffEsc(aqTankIcon(t))}</span>
      <span class="ff-plus-text"><b>${ffEsc(t.name || 'Tank')}</b></span>
    </button>`).join('')}</div>`);
}
function _ffPicked(id) { const cb = _ffPickCb; _ffPickCb = null; ffCloseSheet(); if (cb) cb(id); }

// ── Bell: aquarium reminders only ──────────────────────────────────
function _ffIsAquarium(n) { return n.type === 'aquarium' || (n.deepLink && n.deepLink.section === 'aquarium'); }

function ffListenNotifs() {
  if (!db || !me) return;
  if (_ffNotifUnsub) _ffNotifUnsub();
  // Same query as Jottie's bell (so it uses the same index); only the aquarium ones are shown
  _ffNotifUnsub = db.collection('notifications')
    .where('targetUser', '==', me).orderBy('createdAt', 'desc').limit(60)
    .onSnapshot(snap => {
      _ffNotifs = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(_ffIsAquarium);
      document.getElementById('ff-bell-dot').hidden = !_ffNotifs.some(n => !n.read);
      if (document.getElementById('ff-notif-panel').classList.contains('open')) ffRenderNotifs();
    }, e => console.warn('ff notifications:', e));
}

function ffToggleNotifs() {
  const p = document.getElementById('ff-notif-panel');
  if (p.classList.contains('open')) { ffCloseNotifs(); return; }
  ffCloseSheet();
  ffCloseTankMenu();
  ffRenderNotifs();
  p.classList.add('open');
  document.getElementById('ff-notif-overlay').classList.add('open');
  document.getElementById('ff-bell').setAttribute('aria-expanded', 'true');
}
function ffCloseNotifs() {
  document.getElementById('ff-notif-panel').classList.remove('open');
  document.getElementById('ff-notif-overlay').classList.remove('open');
  document.getElementById('ff-bell').setAttribute('aria-expanded', 'false');
}

function _ffWhen(ts) {
  if (!ts || !ts.toDate) return '';
  const d = ts.toDate(), mins = Math.floor((Date.now() - d) / 60000);
  if (mins < 2) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  if (mins < 1440) return `${Math.floor(mins / 60)}h ago`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function ffRenderNotifs() {
  const body = document.getElementById('ff-notif-body');
  const unread = _ffNotifs.some(n => !n.read);
  document.getElementById('ff-notif-all').hidden = !unread;
  if (!_ffNotifs.length) {
    body.innerHTML = `<div class="ff-notif-empty">${_ffDemo ? 'Reminders show here once you sign in.' : 'All calm. Reminders for your tanks show here.'}</div>`;
    return;
  }
  body.innerHTML = _ffNotifs.map(n => `
    <button class="ff-notif-row${n.read ? ' read' : ''}" onclick="ffOpenNotif('${n.id}')">
      <span class="ff-notif-icon" aria-hidden="true">${ffEsc(n.icon || '🐠')}</span>
      <span class="ff-notif-main">
        <b>${ffEsc(n.title || '')}</b>
        ${n.subtitle ? `<span>${ffEsc(n.subtitle)}</span>` : ''}
        <small>${_ffWhen(n.createdAt)}</small>
      </span>
      ${n.read ? '' : '<span class="ff-notif-dot" aria-label="Unread"></span>'}
    </button>`).join('');
}

function ffOpenNotif(id) {
  const n = _ffNotifs.find(x => x.id === id);
  if (!n) return;
  if (!n.read) db.collection('notifications').doc(id).update({ read: true }).catch(() => {});
  ffCloseNotifs();
  const tankId = n.deepLink && n.deepLink.tankId;
  if (tankId) { ffGo('tanks'); aqOpenTank(tankId); ffSyncNav(); }
}

function ffMarkAllRead() {
  const b = db.batch();
  _ffNotifs.filter(n => !n.read).forEach(n => b.update(db.collection('notifications').doc(n.id), { read: true }));
  b.commit().catch(e => console.warn('mark read:', e));
}

// ── More: settings and the app ─────────────────────────────────────
function ffThemePref() { try { return localStorage.getItem('ff-theme') || 'auto'; } catch (e) { return 'auto'; } }
function ffSetTheme(pref) {
  try { localStorage.setItem('ff-theme', pref); } catch (e) {}
  if (window.ffApplyTheme) window.ffApplyTheme();
  ffRenderMore();
}

function _ffStandalone() {
  return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
}
async function ffInstall() {
  if (!_ffInstallEvt) return;
  _ffInstallEvt.prompt();
  try { await _ffInstallEvt.userChoice; } catch (e) {}
  _ffInstallEvt = null;
  ffRenderMore();
}

function ffSetSimple(id, on) {
  aqSetSimple(id, on).then(() => ffToast(on ? 'Keeping it simple' : 'Everything is back')).catch(() => ffToast('Couldn\'t save that'));
}

/** Open a Fish Room page from More. */
function ffRoom(what) {
  _ffView = 'tanks';
  _ffShow('aquarium-section');
  if (what === 'settings') aqOpenRoomSettings(); else aqOpenRoomView(what);
  ffSyncNav();
}

function ffRenderMore() {
  const el = document.getElementById('ff-more-section');
  if (!el) return;
  const tanks = AQ_STATE.tanks || [];
  const theme = ffThemePref();
  const row = (icon, label, fn, hint) => `
    <button class="ff-row" onclick="${fn}">
      <span class="ff-row-icon" aria-hidden="true">${icon}</span>
      <span class="ff-row-main"><b>${label}</b>${hint ? `<span>${hint}</span>` : ''}</span>
      <span class="ff-row-chev" aria-hidden="true">›</span>
    </button>`;
  const seg = [['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) =>
    `<button role="radio" aria-checked="${theme === v}" class="${theme === v ? 'active' : ''}" onclick="ffSetTheme('${v}')">${l}</button>`).join('');
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const install = _ffStandalone() ? '<div class="ff-hint">Installed. Open it from your home screen.</div>'
    : _ffInstallEvt ? '<button class="ff-btn ff-btn-primary ff-btn-small" onclick="ffInstall()">Install Fin &amp; Flora</button>'
    : ios ? '<div class="ff-hint">In Safari, tap Share, then <b>Add to Home Screen</b>.</div>'
    : '<div class="ff-hint">Use your browser\'s menu and choose <b>Install app</b> or <b>Add to Home screen</b>.</div>';
  const who = _ffDemo ? 'Preview: nothing here is saved to an account'
    : `${ffEsc(me || '')}${HH.data && HH.data.name ? ` · ${ffEsc(HH.data.name)}` : ''}`;

  el.innerHTML = `
    <h2 class="ff-page-title">Settings</h2>

    <div class="ff-card">
      <div class="ff-card-title">Your fish room</div>
      ${row('⚙︎', 'Units, living tank and reminders', "ffRoom('settings')", 'The same for all your tanks')}
      ${row('🧺', 'Supplies', "ffRoom('supplies')", 'Foods and care products')}
      ${row('🚰', 'My tap water', "ffRoom('tap')")}
    </div>

    ${tanks.length ? `
    <div class="ff-card">
      <div class="ff-card-title">Keep it simple</div>
      <div class="ff-hint">Only feeding, the water change and one cleaning job are shown and reminded about. Nothing is deleted; switch it off to bring everything back.</div>
      ${tanks.map(t => `
        <label class="ff-toggle">
          <span>${ffEsc(aqTankIcon(t))} ${ffEsc(t.name || 'Tank')}</span>
          <input type="checkbox" ${t.simple ? 'checked' : ''} onchange="ffSetSimple('${t.id}', this.checked)">
        </label>`).join('')}
    </div>` : ''}

    <div class="ff-card">
      <div class="ff-card-title">Appearance</div>
      <div class="ff-seg" role="radiogroup" aria-label="Theme">${seg}</div>
      ${theme === 'auto' ? '<div class="ff-hint">Follows your phone\'s light or dark setting.</div>' : ''}
    </div>

    <div class="ff-card">
      <div class="ff-card-title">Notifications</div>
      <div class="ff-hint">Reminders for your tanks show in the bell at the top. Phone notifications still come through Jottie for now; they'll move here soon.</div>
      ${row('🔔', 'Reminder settings', "ffRoom('settings')")}
    </div>

    <div class="ff-card">
      <div class="ff-card-title">Use it like an app</div>
      ${install}
    </div>

    <div class="ff-card">
      <div class="ff-card-title">Account</div>
      <div class="ff-hint">${who}</div>
      <a class="ff-row" href="${FF_JOTTIE_URL}">
        <span class="ff-row-icon" aria-hidden="true">📒</span>
        <span class="ff-row-main"><b>Open Jottie</b><span>Your tanks are in Jottie too</span></span>
        <span class="ff-row-chev" aria-hidden="true">›</span>
      </a>
      ${_ffDemo ? '<button class="ff-btn ff-btn-ghost" onclick="aqDemoReset()">Start the preview over</button>'
        : '<button class="ff-btn ff-btn-ghost" onclick="ffSignOut()">Sign out</button>'}
    </div>

    <div class="ff-foot">Fin &amp; Flora · early preview</div>`;
}

// ── Links: ?tank=<id> · ?view=guide|journal|more ───────────────────
function ffApplyLinks() {
  let q;
  try { q = new URLSearchParams(location.search); } catch (e) { return; }
  const tank = q.get('tank'), view = q.get('view');
  if (tank) { ffGo('tanks'); aqOpenTank(tank); ffSyncNav(); }   // waits for the tank to load if needed
  else if (['guide', 'journal', 'more'].includes(view)) setTimeout(() => ffGo(view), view === 'journal' ? 600 : 0);
}

// ── Offline + install ──────────────────────────────────────────────
function ffRegisterSw() {
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:') return;
  // Served from /finflora/ on Jottie's site for now; its own site will serve it from /
  if (location.pathname.startsWith('/finflora/')) {
    navigator.serviceWorker.register('/finflora/sw.js', { scope: '/finflora/' }).catch(e => console.warn('sw:', e));
  }
}

window.addEventListener('DOMContentLoaded', ffStart);
