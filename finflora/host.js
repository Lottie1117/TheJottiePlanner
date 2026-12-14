/**
 * Fin & Flora — Host bridge
 * ──────────────────────────
 * Fin & Flora's own answers to AQ_HOST (see js/aquarium/aquariumHost.js).
 * Loaded straight after aquariumHost.js, so every aquarium file sees these
 * instead of Jottie's. Same data as Jottie: households/{hid}/aquarium*.
 *
 * The UI helpers here (ffEsc, ffToast, ffConfirm, ffPrompt, ffOpenSheet,
 * ffCloseSheet) drive the drawer, toast and dialog in finflora/index.html.
 */

// Globals the aquarium demo (aquariumDemo.js) and the household helpers expect.
var db = null;        // household-scoped Firestore handle (hhScopedDb), or the demo stand-in
var rootDb = null;    // whole database: users / households only
var storage = null;
var me = null;        // the signed-in person's name in the household

// ── Small helpers ──────────────────────────────────────────────────
function ffEsc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** Local YYYY-MM-DD. */
function ffDateKey(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// ── Toast ──────────────────────────────────────────────────────────
let _ffToastTimer;
function ffToast(msg, action) {
  const t = document.getElementById('toast');
  if (!t) return;
  clearTimeout(_ffToastTimer);
  if (action) {
    t.innerHTML = `<span>${ffEsc(msg)}</span><button class="toast-action-btn" id="toast-action-btn">${ffEsc(action.label)}</button>`;
    t.classList.add('has-action');
    document.getElementById('toast-action-btn').onclick = () => {
      t.classList.remove('show'); clearTimeout(_ffToastTimer); action.onClick();
    };
    t.classList.add('show');
    _ffToastTimer = setTimeout(() => { t.classList.remove('show'); t.classList.remove('has-action'); }, 5000);
  } else {
    t.classList.remove('has-action');
    t.textContent = msg;
    t.classList.add('show');
    _ffToastTimer = setTimeout(() => t.classList.remove('show'), 2800);
  }
}

// ── Confirm / prompt dialog ────────────────────────────────────────
let _ffDialogResolve = null;
function _ffCloseDialog(result) {
  document.getElementById('app-dialog-overlay').classList.remove('open');
  const r = _ffDialogResolve; _ffDialogResolve = null;
  if (r) r(result);
}
function ffDialogBackdrop() {
  const isPrompt = document.getElementById('app-dialog-input').style.display !== 'none';
  _ffCloseDialog(isPrompt ? null : false);
}
function _ffDialog(title, body, { input, value, placeholder, okLabel, cancelLabel, danger }) {
  return new Promise(resolve => {
    _ffDialogResolve = resolve;
    document.getElementById('app-dialog-title').textContent = title;
    document.getElementById('app-dialog-body').textContent = body || '';
    const inp = document.getElementById('app-dialog-input');
    inp.style.display = input ? '' : 'none';
    inp.value = value || ''; inp.placeholder = placeholder || '';
    const ok = document.getElementById('app-dialog-confirm-btn');
    ok.textContent = okLabel; ok.classList.toggle('danger', !!danger);
    ok.onclick = () => _ffCloseDialog(input ? (inp.value.trim() || null) : true);
    const cancel = document.getElementById('app-dialog-cancel-btn');
    cancel.textContent = cancelLabel || 'Cancel';
    cancel.onclick = () => _ffCloseDialog(input ? null : false);
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ok.click(); } };
    document.getElementById('app-dialog-overlay').classList.add('open');
    if (input) setTimeout(() => inp.focus(), 50);
  });
}
function ffConfirm(message, opts) {
  opts = opts || {};
  return _ffDialog(opts.title || 'Are you sure?', message, { okLabel: opts.confirmLabel || 'Confirm', cancelLabel: opts.cancelLabel, danger: opts.danger });
}
function ffPrompt(message, opts) {
  opts = opts || {};
  return _ffDialog(opts.title || message, opts.title ? message : '', {
    input: true, value: opts.defaultValue, placeholder: opts.placeholder,
    okLabel: opts.confirmLabel || 'Save', cancelLabel: opts.cancelLabel,
  });
}

// ── Slide-up drawer ────────────────────────────────────────────────
const FF_SHEET_TITLES = { aquarium: 'Add tank' };
function ffOpenSheet(section) {
  const tpl = document.getElementById('bs-tpl-' + section);
  const body = document.getElementById('bs-body');
  if (!tpl || !body) return;
  document.getElementById('bs-title').textContent = FF_SHEET_TITLES[section] || '';
  body.innerHTML = '';
  body.appendChild(document.importNode(tpl.content, true));
  ffShowSheet();
  // "Add tank" opens the step-by-step setup (the old one-page form is only for editing)
  if (section === 'aquarium' && !window._aqEditingTankSheet && typeof aqStartSetup === 'function') aqStartSetup();
}
/** Open the drawer with HTML the shell made itself (the ＋ menu, tank picker…). */
function ffOpenSheetHtml(title, html) {
  document.getElementById('bs-title').textContent = title || '';
  document.getElementById('bs-body').innerHTML = '<div data-host-sheet>' + html + '</div>';
  ffShowSheet();
}
function ffShowSheet() {
  document.getElementById('bs-overlay').classList.add('open');
  document.getElementById('bottom-sheet').classList.add('open');
  document.body.classList.add('ff-sheet-open');
}
function ffCloseSheet() {
  document.getElementById('bottom-sheet').classList.remove('open');
  document.getElementById('bs-overlay').classList.remove('open');
  document.body.classList.remove('ff-sheet-open');
}

// ── Photos ─────────────────────────────────────────────────────────
/** Resize + compress an image file to a JPEG blob (max 1200px wide). */
function ffCompressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('FileReader failed'));
    reader.onload = e => {
      const img = new Image();
      img.onerror = () => reject(new Error('Image load failed'));
      img.onload = () => {
        let w = img.naturalWidth, h = img.naturalHeight;
        if (w > 1200) { h = Math.round(h * 1200 / w); w = 1200; }
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        c.toBlob(b => b ? resolve(b) : reject(new Error('toBlob failed')), 'image/jpeg', 0.75);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

// ── The bridge ─────────────────────────────────────────────────────
Object.assign(AQ_HOST, {
  db: () => db || null,
  me: () => me || null,
  people: () => (typeof hhMemberNames === 'function' && HH.data ? hhMemberNames() : [me]).filter(Boolean),
  has: () => true,
  appName: 'Fin & Flora',

  esc: ffEsc,
  toast: ffToast,
  confirm: ffConfirm,
  prompt: ffPrompt,
  openSheet: ffOpenSheet,
  closeSheet: ffCloseSheet,
  todayKey: () => ffDateKey(),

  compressPhoto: ffCompressImage,
  uploadPhoto: async blob => {
    const path = `households/${HH.id}/aquarium/${Date.now()}_${Math.random().toString(36).slice(2)}.jpg`;
    const ref = storage.ref(path);
    await ref.put(blob, { contentType: 'image/jpeg' });
    return { url: await ref.getDownloadURL(), path };
  },
  deletePhoto: path => storage.ref(path).delete().catch(() => {}),

  goTo: section => ffGo(section === 'aquarium' ? 'tanks' : section),
  setFab: context => ffSetContext(context),

  // No dashboard in Fin & Flora
  dashEditing: () => false,
  dashRebuild: () => {},
});
