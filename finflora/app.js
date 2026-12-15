/**
 * Pebblescape — the app around the aquarium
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
  document.addEventListener('keydown', e => { if (e.key === 'Escape') ffCloseTankMenu(); });
  document.getElementById('ff-cog').innerHTML = aqIcon('settings');   // same icon as settings everywhere in the aquarium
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
      <h1 class="ff-gate-title">Pebblescape</h1>
      <p class="ff-gate-sub">Your cosy aquarium journal</p>
      <p class="ff-gate-text">A calm little home for your tanks: who lives there, what you've done and what's coming up.</p>
      <button class="ff-btn ff-btn-primary" id="ff-signin-btn" onclick="ffSignIn()">Sign in with Google</button>
      <p class="ff-gate-small">Use the same Google account as Jottie. Your tanks are shared between the two.</p>`,
    nohousehold: `
      <div class="ff-gate-wave" aria-hidden="true">🪴</div>
      <h1 class="ff-gate-title">Set up in Jottie first</h1>
      <p class="ff-gate-text">For now, Pebblescape opens the tanks in your Jottie household. Start or join a household in Jottie, then come back here.</p>
      ${jottie}${out}`,
    notplus: `
      <div class="ff-gate-wave" aria-hidden="true">🪴</div>
      <h1 class="ff-gate-title">Not open for this household yet</h1>
      <p class="ff-gate-text">Pebblescape is an early preview for households with the Aquarium in Jottie. You can keep using Jottie as normal.</p>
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
  if (!skipAsk && !(await ffConfirm('Sign out of Pebblescape on this device?', { title: 'Sign out', confirmLabel: 'Sign out' }))) return;
  await firebase.auth().signOut();
  location.reload();
}

// ── Views and the bottom nav ───────────────────────────────────────
/** 'tanks' | 'guide' | 'journal' | 'more' (Settings). For the guide, kind is 'fish' or 'plants'. */
function ffGo(view, kind) {
  ffCloseSheet();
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
    else {
      // Tanks is always the fish room itself, not a Settings / Supplies / tap water page left open in it
      if (typeof _aqRoomOpen !== 'undefined') { _aqRoomOpen = false; _aqRoomView = null; _aqRoomTools = false; _aqToolPicking = null; }
      aqInit();
    }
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
  ffSyncTop();
  // Record the page once it has settled: one tap can pass through several views on the way (tank → list → guide)
  clearTimeout(_ffRecordTimer);
  _ffRecordTimer = setTimeout(ffRecordPlace, 0);
}

// ── Back: a history of the places you've been ──────────────────────
// Each page is a browser history entry, so the ← in the top bar and the
// phone's own back button do the same thing. A drawer or menu that's open
// closes first.
let _ffRestoring = false;
let _ffRecordTimer = null;
let _ffCur = null;          // { p: place, d: depth } of the page on screen

/** Where you are, small enough to keep in history.state. */
function _ffPlace() {
  if (_ffView === 'more') return { v: 'more' };
  if (typeof _aqGuideOpen !== 'undefined' && _aqGuideOpen) return { g: _aqGuideKind, gt: _aqGuideFromTank || null };
  const tank = _ffShownTank();
  if (tank) {
    const p = { t: tank.id, tab: _aqTab };
    if (_aqTab === 'tools' && typeof _aqToolView !== 'undefined' && _aqToolView) p.tv = _aqToolView;
    return p;
  }
  if (typeof _aqRoomOpen !== 'undefined' && _aqRoomOpen) return { r: 'settings' };
  if (typeof _aqRoomView !== 'undefined' && _aqRoomView) return { r: _aqRoomView };
  if (typeof _aqToolPicking !== 'undefined' && _aqToolPicking) return { r: 'pick', tool: _aqToolPicking };
  return {};
}

function ffRecordPlace() {
  if (_ffRestoring || document.body.classList.contains('ff-gated')) return;
  const p = _ffPlace();
  if (_ffCur && JSON.stringify(_ffCur.p) === JSON.stringify(p)) { ffSyncBack(); return; }
  if (!_ffCur) { _ffCur = { p, d: 0 }; history.replaceState({ ff: _ffCur }, ''); }
  else { _ffCur = { p, d: _ffCur.d + 1 }; history.pushState({ ff: _ffCur }, ''); }
  ffSyncBack();
}

/** Show a place again (from history), without adding a new entry. */
function _ffRestore(p) {
  _ffRestoring = true;
  try {
    ffCloseSheet(); ffCloseTankMenu();
    if (p.v === 'more') ffGo('more');
    else if (p.g) {
      ffGo('tanks');
      if (p.gt && aqTankById(p.gt)) aqOpenTank(p.gt); else aqCloseTank();
      aqOpenGuide(p.g);
    } else if (p.t && aqTankById(p.t)) {
      ffGo('tanks');
      aqOpenTank(p.t);
      if (p.tab && p.tab !== 'tank') aqSetTab(p.tab, p.tv || null);
    } else {
      ffGo('tanks');
      if (p.r === 'settings') aqOpenRoomSettings();
      else if (p.r === 'supplies' || p.r === 'tap') aqOpenRoomView(p.r);
      else if (p.r === 'pick' && typeof aqToolPick === 'function') aqToolPick(p.tool);
    }
  } finally { _ffRestoring = false; }
  ffSyncNav();
}

/** Something open on top of the page (a drawer, the tank menu)? Close it and say so. */
function _ffCloseOverlay() {
  const pop = document.getElementById('aq-species-pop');
  if (pop && pop.classList.contains('open')) { aqCloseSpecies(); return true; }
  if (document.getElementById('ff-tank-menu').classList.contains('open')) { ffCloseTankMenu(); return true; }
  if (document.getElementById('bottom-sheet').classList.contains('open')) {
    const x = document.querySelector('#bottom-sheet .aq-sheet-close');
    if (x) x.click(); else ffCloseSheet();     // the aquarium's ✕ also tidies up its drawer
    return true;
  }
  return false;
}

/** The ← in the top bar. */
function ffBack() {
  if (_ffCloseOverlay()) return;
  if (_ffCur && _ffCur.d > 0) { history.back(); return; }
  // First page you opened: back goes up to Tanks
  if (Object.keys(_ffPlace()).length) { _ffCur = null; ffGo('tanks'); }
}

function ffSyncBack() {
  const btn = document.getElementById('ff-back');
  if (!btn) return;
  const can = (_ffCur && _ffCur.d > 0) || Object.keys(_ffPlace()).length > 0;
  btn.disabled = !can;
}

window.addEventListener('popstate', e => {
  const st = e.state && e.state.ff;
  // The phone's back button with a drawer open: just close the drawer and stay on this page
  if (_ffCur && _ffCloseOverlay()) { history.pushState({ ff: _ffCur }, ''); return; }
  if (!st) return;
  _ffCur = st;
  _ffRestore(st.p);
});

/** The page's name in the top bar, and what the cog opens. */
function ffPageTitle() {
  if (_ffView === 'more') return 'Settings';
  if (typeof _aqGuideOpen !== 'undefined' && _aqGuideOpen) return _aqGuideKind === 'plants' ? 'Plant guide' : 'Fish guide';
  if (typeof _aqRoomOpen !== 'undefined' && _aqRoomOpen) return 'Fish room settings';
  if (typeof _aqRoomView !== 'undefined' && _aqRoomView === 'supplies') return 'Supplies';
  if (typeof _aqRoomView !== 'undefined' && _aqRoomView === 'tap') return 'My tap water';
  if (typeof _aqToolPicking !== 'undefined' && _aqToolPicking) return (typeof AQ_TOOL_NAMES !== 'undefined' && AQ_TOOL_NAMES[_aqToolPicking]) || 'Toolbox';
  return 'Tanks';
}
function ffSyncTop() {
  const title = document.getElementById('ff-title');
  if (!title) return;
  const tank = _ffShownTank();
  const name = tank ? (tank.name || 'Tank') : ffPageTitle();
  title.textContent = name;
  title.hidden = !!tank;               // inside a tank the switcher is the title
  document.title = `${name} · Pebblescape`;
  const cog = document.getElementById('ff-cog');
  const inSetup = tank && _aqTab === 'setup';
  cog.hidden = _ffView === 'more';
  cog.classList.toggle('active', !!inSetup);
  cog.setAttribute('aria-label', tank ? `Tank setup for ${tank.name || 'this tank'}` : 'Settings');
}
/** Top-right cog: this tank's setup inside a tank, otherwise Settings. */
function ffCog() {
  ffCloseSheet(); ffCloseTankMenu();
  const tank = _ffShownTank();
  if (tank) { aqSetTab(_aqTab === 'setup' ? 'tank' : 'setup'); ffSyncNav(); return; }
  ffGo('more');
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

// ── More: a drawer of places, reminders first ──────────────────────
function _ffMenuOpen() { return document.getElementById('bottom-sheet').classList.contains('open') && !!document.querySelector('#bs-body .ff-more-menu'); }

function ffMoreMenu() {
  if (_ffMenuOpen()) { ffCloseSheet(); return; }
  ffCloseTankMenu();
  ffOpenSheetHtml('More', _ffMoreMenuHtml());
}

function _ffMoreMenuHtml() {
  const tanks = AQ_STATE.tanks || [];
  const tile = (icon, label, fn, cur) => `
    <button class="ff-tile${cur ? ' current' : ''}" onclick="${fn}"${cur ? ' aria-current="page"' : ''}>
      <span class="ff-tile-icon" aria-hidden="true">${icon}</span><span class="ff-tile-label">${label}</span>
    </button>`;
  const unread = _ffNotifs.filter(n => !n.read);
  const shown = unread.slice(0, 3);
  const notifs = `
    <section class="ff-menu-notifs" aria-label="Notifications">
      <div class="ff-menu-notifs-hdr">
        <span class="ff-menu-notifs-title">${aqIcon('bell')} Notifications${unread.length ? ` <span class="ff-count">${unread.length}</span>` : ''}</span>
        ${unread.length ? '<button class="ff-link" onclick="ffMarkAllRead()">Mark all read</button>' : ''}
      </div>
      ${shown.length ? _ffNotifRowsHtml(shown) : `<div class="ff-notif-empty">${_ffDemo ? 'Reminders for your tanks show here once you sign in.' : 'All calm. Nothing needs you right now.'}</div>`}
      ${_ffNotifs.length > shown.length ? `<button class="ff-link ff-menu-notifs-all" onclick="ffAllNotifs()">${shown.length ? 'See all' : 'See earlier'} ›</button>` : ''}
    </section>`;
  const curTank = _ffShownTank();
  return `<div class="ff-more-menu">
    ${notifs}
    <div class="ff-tiles">
      ${tile(aqIcon('settings'), 'Settings', "ffGo('more')", _ffView === 'more')}
      ${tile(aqIcon('toolbox'), 'Toolbox', 'ffToolbox()')}
      ${tile(aqIcon('fish'), 'Fish guide', "ffGo('guide', 'fish')", typeof _aqGuideOpen !== 'undefined' && _aqGuideOpen && _aqGuideKind === 'fish')}
      ${tile(aqIcon('leaf'), 'Plant guide', "ffGo('guide', 'plants')", typeof _aqGuideOpen !== 'undefined' && _aqGuideOpen && _aqGuideKind === 'plants')}
    </div>
    ${tanks.length ? `<div class="ff-menu-label">Your tanks</div>
    <div class="ff-tiles ff-tiles-tanks">
      ${tanks.map(t => tile(`<span class="ff-tile-emoji">${ffEsc(aqTankIcon(t))}</span>`, ffEsc(t.name || 'Tank'), `ffGoTank('${t.id}')`, curTank && curTank.id === t.id)).join('')}
    </div>` : ''}
  </div>`;
}

/** Every reminder, in the drawer. */
function ffAllNotifs() {
  const unread = _ffNotifs.some(n => !n.read);
  ffOpenSheetHtml('Notifications', `<div class="ff-all-notifs">
    <div class="ff-menu-notifs-hdr">
      <button class="ff-link" onclick="ffOpenSheetHtml('More', _ffMoreMenuHtml())">‹ More</button>
      ${unread ? '<button class="ff-link" onclick="ffMarkAllRead()">Mark all read</button>' : ''}
    </div>
    ${_ffNotifRowsHtml(_ffNotifs)}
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
      ffSyncNotifDot();
      if (_ffMenuOpen()) document.getElementById('bs-body').innerHTML = _ffMoreMenuHtml();
      else if (document.querySelector('#bs-body .ff-all-notifs')) ffAllNotifs();
    }, e => console.warn('ff notifications:', e));
}

/** A dot on More while anything is unread. */
function ffSyncNotifDot() {
  const n = _ffNotifs.filter(x => !x.read).length;
  document.getElementById('ff-more-dot').hidden = !n;
  document.getElementById('ff-more-label').parentNode.setAttribute('aria-label', n ? `More, ${n} unread notification${n === 1 ? '' : 's'}` : 'More');
}


function _ffWhen(ts) {
  if (!ts || !ts.toDate) return '';
  const d = ts.toDate(), mins = Math.floor((Date.now() - d) / 60000);
  if (mins < 2) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  if (mins < 1440) return `${Math.floor(mins / 60)}h ago`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function _ffNotifRowsHtml(list) {
  return list.map(n => `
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
  ffCloseSheet();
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
    : _ffInstallEvt ? '<button class="ff-btn ff-btn-primary ff-btn-small" onclick="ffInstall()">Install Pebblescape</button>'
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
      <div class="ff-hint">Reminders for your tanks show at the top of More. Phone notifications still come through Jottie for now; they'll move here soon.</div>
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

    <div class="ff-foot">Pebblescape · early preview</div>`;
}

// ── Links: ?tank=<id> · ?view=guide|journal|more ───────────────────
// Links from the home-screen widget and elsewhere:
//   ?tank=<id or name>            open that tank
//   ?tank=<id or name>&do=feed    …and the feed log
//   ?tank=<id or name>&do=tv      …and Tank TV
//   ?view=guide|journal|more      open that page
function ffApplyLinks() {
  let q;
  try { q = new URLSearchParams(location.search); } catch (e) { return; }
  const tank = q.get('tank'), view = q.get('view'), todo = q.get('do');
  if (tank || view) {   // a reload doesn't run it again
    ['tank', 'view', 'do'].forEach(k => q.delete(k));
    const rest = q.toString().replace(/=(&|$)/g, '$1');
    try { history.replaceState(history.state, '', location.pathname + (rest ? '?' + rest : '')); } catch (e) {}
  }
  if (tank) { _ffOpenLinkedTank(tank, todo); return; }
  if (['guide', 'journal', 'more'].includes(view)) setTimeout(() => ffGo(view), view === 'journal' ? 600 : 0);
}

const _ffKey = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
/** The tank by id, else by name (case, spaces and emoji ignored). */
function ffFindTank(ref) {
  const tanks = AQ_STATE.tanks || [];
  return tanks.find(t => t.id === ref) || tanks.find(t => _ffKey(t.name) && _ffKey(t.name) === _ffKey(ref)) || null;
}

function _ffOpenLinkedTank(ref, todo, tries = 0) {
  if (!AQ_STATE.loaded && tries < 75) { setTimeout(() => _ffOpenLinkedTank(ref, todo, tries + 1), 200); return; }   // tanks still loading (up to 15 s)
  const tank = ffFindTank(ref);
  if (!tank) { ffGo('tanks'); ffToast(`Couldn't find the tank "${ref}"`); return; }
  ffGo('tanks'); aqOpenTank(tank.id); ffSyncNav();
  if (todo === 'feed') setTimeout(() => aqOpenFeedSheet(), 300);
  else if (todo === 'tv') setTimeout(() => aqFishTv(true), 300);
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
