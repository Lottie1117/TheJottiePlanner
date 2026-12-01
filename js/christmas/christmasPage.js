/**
 * Christmas Shopping List — Page
 * ───────────────────────────────
 * List view (summary, people) and a person's page (gift ideas → bought →
 * wrapped). Forms open in the shared bottom sheet via the `bs-tpl-xm-*`
 * templates in index.html. Writes go through christmasState.js.
 *
 * Entry point: xmInit(), called by navTo('christmas') in index.js.
 */

const XM_LINK_PREVIEW_URL = 'https://europe-west2-jottieplans.cloudfunctions.net/linkPreview';

let _xmYear = null;
let _xmFilter = 'all';            // 'all' | 'todo' | 'sorted'
let _xmOpenId = null;             // person page currently open
let _xmEditPersonId = null;       // person being edited in the sheet (null = new)
let _xmEditGift = null;           // { recipientId, giftId } being edited (giftId null = new)
let _xmFormPreview = null;        // { image, site } fetched for the gift form
let _xmPreviewSeq = 0;

// ── Helpers ──────────────────────────────────────────────────────
function xmEsc(v) { return esc(v == null ? '' : String(v)); }
function xmMoney(n) {
  const v = Number(n) || 0;
  return '£' + (Number.isInteger(v) ? v : v.toFixed(2));
}
function xmParseMoney(s) {
  if (s == null) return null;
  const n = parseFloat(String(s).replace(/[£,\s]/g, ''));
  return isNaN(n) || n < 0 ? null : Math.round(n * 100) / 100;
}
function xmDaysToChristmas(year) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((new Date(year, 11, 25) - today) / 86400000);
}
function xmSiteFromUrl(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
}
/** Best-effort title from a product URL's slug, e.g. /Lego-Botanical-Orchid/dp/… */
function xmTitleFromUrl(url) {
  try {
    const parts = new URL(url).pathname.split('/').filter(p => p && p.length > 3 && /[a-z]/i.test(p) && /[-_]/.test(p));
    if (!parts.length) return '';
    const best = parts.sort((a, b) => b.length - a.length)[0].replace(/\.\w+$/, '');
    const words = decodeURIComponent(best).replace(/[-_]+/g, ' ').trim();
    return words.charAt(0).toUpperCase() + words.slice(1);
  } catch (e) { return ''; }
}
function xmFirstUrl(text) {
  const m = String(text || '').match(/https?:\/\/[^\s<>"']+/i);
  return m ? m[0] : '';
}
function xmMeterClass(spent, budget) {
  if (!budget) return '';
  return spent > budget ? 'over' : spent >= budget * 0.9 ? 'near' : '';
}

// ── Entry / view switching ───────────────────────────────────────
function xmInit() {
  if (_xmYear == null) _xmYear = xmCurrentYear();
  xmClosePerson();
}

function xmRefresh() {
  if (_xmOpenId) xmRenderPerson(); else xmRenderList();
}

function xmOpenPerson(id) {
  if (!xmById(id)) return;
  _xmOpenId = id;
  document.getElementById('xm-list-view').style.display = 'none';
  document.getElementById('xm-person-view').style.display = '';
  if (typeof updateFabForSection === 'function') updateFabForSection('christmas-detail');
  xmRenderPerson();
  window.scrollTo(0, 0);
}

function xmClosePerson() {
  _xmOpenId = null;
  const list = document.getElementById('xm-list-view');
  const person = document.getElementById('xm-person-view');
  if (list) list.style.display = '';
  if (person) person.style.display = 'none';
  if (typeof updateFabForSection === 'function' && window._jottieActiveSection && window._jottieActiveSection.startsWith('christmas')) {
    updateFabForSection('christmas');
  }
  xmRenderList();
}

function xmSetFilter(f) { _xmFilter = f; xmRenderList(); }
function xmSetYear(y) { _xmYear = Number(y); xmRenderList(); }

// ── List view ────────────────────────────────────────────────────
function xmRenderList() {
  const el = document.getElementById('xm-list-view');
  if (!el) return;
  if (_xmYear == null) _xmYear = xmCurrentYear();
  if (!XM_STATE.loaded) { el.innerHTML = '<div class="loading">Loading…</div>'; return; }

  const year = _xmYear;
  const t = xmTotals(year);
  const days = xmDaysToChristmas(year);
  const people = xmYearRecipients(year).slice().sort((a, b) =>
    (xmIsSorted(a) - xmIsSorted(b)) || String(a.name).localeCompare(String(b.name)));
  const shown = people.filter(r => _xmFilter === 'all' || (_xmFilter === 'sorted') === xmIsSorted(r));

  const years = xmYears();
  const yearBar = years.length > 1 ? `
    <div class="xm-yearbar">
      <select onchange="xmSetYear(this.value)" aria-label="Year">
        ${years.map(y => `<option value="${y}"${y === year ? ' selected' : ''}>Christmas ${y}</option>`).join('')}
      </select>
    </div>` : '';
  // A new, empty year can start from last year's people (and budgets)
  const lastYear = xmYearRecipients(year - 1).length ? year - 1 : null;
  const copyBtn = !people.length && lastYear
    ? `<button class="aq-btn-ghost xm-copy-year" onclick="xmStartNextYear(${lastYear}, ${year})">📋 Copy everyone from Christmas ${lastYear}</button>` : '';

  const countdown = days > 1 ? `${days} days to go` : days === 1 ? 'Christmas Eve tomorrow!' : days === 0 ? 'Merry Christmas! 🎅' : 'Christmas is done 🎁';
  const pct = t.budget ? Math.min(100, Math.round(t.spent / t.budget * 100)) : 0;
  const summary = `
    <div class="xm-summary">
      <div class="xm-summary-top">
        <div class="xm-summary-count">🎄 ${countdown}</div>
        <div class="xm-summary-sorted">${t.sorted}/${t.people} sorted</div>
      </div>
      <div class="xm-summary-money"><b>${xmMoney(t.spent)}</b> spent${t.budget ? ` of ${xmMoney(t.budget)}` : ''}</div>
      ${t.budget ? `<div class="xm-meter ${xmMeterClass(t.spent, t.budget)}"><div style="width:${pct}%"></div></div>` : ''}
      ${t.toWrap ? `<div class="xm-summary-wrap">🎀 ${t.toWrap} gift${t.toWrap === 1 ? '' : 's'} still to wrap</div>` : ''}
    </div>`;

  const chips = `
    <div class="xm-filters">
      ${[['all', 'All'], ['todo', 'To buy'], ['sorted', 'Sorted']].map(([k, l]) =>
        `<button class="aq-chart-pill${_xmFilter === k ? ' active' : ''}" onclick="xmSetFilter('${k}')">${l}</button>`).join('')}
    </div>`;

  const cards = shown.map(r => {
    const spent = xmSpent(r), budget = Number(r.budget) || 0;
    const gifts = xmGifts(r);
    const ideas = gifts.filter(g => g.status === 'idea').length;
    const sorted = xmIsSorted(r);
    const status = sorted ? '<span class="dash-chip chip-today">✅ Sorted</span>'
      : ideas ? `<span class="dash-chip chip-far">💡 ${ideas} idea${ideas === 1 ? '' : 's'}</span>`
      : '<span class="dash-chip chip-either">No ideas yet</span>';
    return `
      <div class="xm-person-card${sorted ? ' sorted' : ''}" onclick="xmOpenPerson('${r.id}')">
        <div class="xm-avatar">${xmEsc(String(r.name || '?').trim().charAt(0).toUpperCase())}</div>
        <div class="xm-person-body">
          <div class="xm-person-name">${xmEsc(r.name)}${r.private ? ' <span class="xm-private" title="Only you can see this person">🤫</span>' : ''}</div>
          <div class="xm-person-meta">${budget ? `<span class="${xmMeterClass(spent, budget)}">${xmMoney(spent)} / ${xmMoney(budget)}</span>` : (spent ? xmMoney(spent) + ' spent' : 'No budget set')}</div>
        </div>
        ${status}
      </div>`;
  }).join('');

  el.innerHTML = yearBar + (people.length ? summary + chips : '') +
    (people.length
      ? (cards || `<div class="dash-empty" style="padding:16px 4px">${_xmFilter === 'sorted' ? 'Nobody sorted yet — you\'ve got this 💪' : 'Everyone\'s sorted! 🎉'}</div>`)
      : `<div class="empty"><div class="emo">🎁</div><p>Who are you buying for this year?</p></div>` + copyBtn) +
    `<button class="btn-primary xm-add-person" onclick="xmOpenPersonSheet()">+ Add a person</button>`;
}

async function xmStartNextYear(from, to) {
  if (!(await appConfirm(`Copy everyone (and their budgets) into Christmas ${to}? Gifts aren't copied.`, { title: `Start ${to}?`, confirmLabel: 'Start' }))) return;
  try { await xmStartYear(from, to); _xmYear = to; xmRenderList(); showToast(`🎄 Christmas ${to} started`); }
  catch (e) { showToast('⚠️ Couldn\'t copy — try again'); }
}

// ── Person page ──────────────────────────────────────────────────
function xmRenderPerson() {
  const r = xmById(_xmOpenId);
  if (!r) { xmClosePerson(); return; }
  document.getElementById('xm-person-title').innerHTML = xmEsc(r.name) + (r.private ? ' <span class="xm-private">🤫</span>' : '');

  const gifts = xmGifts(r);
  const ideas = gifts.filter(g => g.status === 'idea');
  const bought = gifts.filter(xmIsBought);
  const spent = xmSpent(r), budget = Number(r.budget) || 0;
  const pct = budget ? Math.min(100, Math.round(spent / budget * 100)) : 0;
  const left = budget - spent;

  document.getElementById('xm-person-body').innerHTML = `
    <div class="add-card xm-budget-card">
      <div class="xm-budget-line"><b>${xmMoney(spent)}</b> spent${budget ? ` of ${xmMoney(budget)}` : ''}</div>
      ${budget ? `<div class="xm-meter ${xmMeterClass(spent, budget)}"><div style="width:${pct}%"></div></div>
        <div class="xm-budget-left">${left >= 0 ? `${xmMoney(left)} left` : `${xmMoney(-left)} over budget`}</div>`
        : `<div class="xm-budget-left"><span class="aq-link" onclick="xmOpenPersonSheet('${r.id}')">Set a budget</span></div>`}
      ${r.private ? '<div class="xm-hint">🤫 Private — only you can see this person and their gifts.</div>' : ''}
    </div>

    ${r.notes ? `<div class="add-card"><div class="add-card-title">📝 Notes</div><div class="xm-notes">${xmEsc(r.notes).replace(/\n/g, '<br>')}</div></div>` : ''}

    <div class="add-card">
      <div class="aq-card-hdr">
        <div class="add-card-title">💡 Gift ideas</div>
        <span class="aq-link" onclick="xmOpenGiftSheet('${r.id}')">+ Add</span>
      </div>
      ${ideas.length ? ideas.map(g => _xmGiftRow(r, g)).join('') : '<div class="dash-empty">No ideas yet — paste a link or jot one down</div>'}
    </div>

    ${bought.length ? `
    <div class="add-card">
      <div class="add-card-title">🛍 Bought</div>
      ${bought.map(g => _xmGiftRow(r, g)).join('')}
    </div>` : ''}`;
}

function _xmGiftRow(r, g) {
  const isBought = xmIsBought(g);
  const edit = `xmOpenGiftSheet('${r.id}','${g.id}')`;
  const thumbInner = g.image
    ? `<img class="xm-thumb" src="${xmEsc(g.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'xm-thumb xm-thumb-empty',textContent:'🎁'}))">`
    : `<div class="xm-thumb xm-thumb-empty">${g.url ? '🔗' : '🎁'}</div>`;
  const title = xmEsc(g.title || g.site || 'Gift idea');
  // With a link: picture + title open the shop page. Without one: they open the editor.
  const open = g.url
    ? inner => `<a class="xm-link" href="${xmEsc(g.url)}" target="_blank" rel="noopener noreferrer">${inner}</a>`
    : inner => `<span class="xm-link" onclick="${edit}">${inner}</span>`;
  const meta = [];
  if (g.site) meta.push(xmEsc(g.site));
  if (isBought) meta.push(`Paid ${xmMoney(xmGiftCost(g))}`);
  else if (g.price != null) meta.push(xmMoney(g.price));
  const wrap = isBought
    ? `<button class="xm-wrap-chip${g.status === 'wrapped' ? ' on' : ''}" onclick="xmToggleWrapped('${r.id}','${g.id}')">🎀 ${g.status === 'wrapped' ? 'Wrapped' : 'Wrap'}</button>`
    : '';
  return `
    <div class="xm-gift${isBought ? ' bought' : ''}">
      ${open(thumbInner)}
      <div class="xm-gift-body">
        <div class="xm-gift-title">${open(title + (g.url ? ' <span class="xm-ext" aria-hidden="true">↗</span>' : ''))}</div>
        ${meta.length ? `<div class="xm-gift-meta">${meta.join(' · ')}</div>` : ''}
        ${wrap}
      </div>
      <button class="xm-edit-btn" onclick="${edit}" aria-label="Edit gift">✎</button>
      <button class="note-item-check${isBought ? ' checked' : ''}" onclick="xmToggleBought('${r.id}','${g.id}')" aria-label="${isBought ? 'Mark as not bought' : 'Mark as bought'}">✓</button>
    </div>`;
}

// ── Gift actions ─────────────────────────────────────────────────
async function xmToggleBought(rid, gid) {
  const r = xmById(rid); const g = r && r.gifts && r.gifts[gid];
  if (!g) return;
  if (xmIsBought(g)) {
    if (!(await appConfirm(`Move "${g.title || 'this gift'}" back to ideas?`, { title: 'Not bought?', confirmLabel: 'Move back' }))) return;
    return xmUpdateGift(rid, gid, { status: 'idea', paid: null });
  }
  const input = document.getElementById('app-dialog-input');
  if (input) input.inputMode = 'decimal';
  const val = await appPrompt('How much did it cost?', {
    title: '🛍 Bought!', defaultValue: g.price != null ? String(g.price) : '', placeholder: '£', confirmLabel: 'Save',
  });
  if (input) input.inputMode = '';
  if (val === null) return;
  const paid = xmParseMoney(val);
  await xmUpdateGift(rid, gid, { status: 'bought', paid: paid ?? 0 });
  showToast('🛍 Marked as bought');
}

function xmToggleWrapped(rid, gid) {
  const r = xmById(rid); const g = r && r.gifts && r.gifts[gid];
  if (!g) return;
  return xmUpdateGift(rid, gid, { status: g.status === 'wrapped' ? 'bought' : 'wrapped' });
}

// ── Person menu ──────────────────────────────────────────────────
function xmOpenPersonMenu() {
  const r = xmById(_xmOpenId);
  const btn = document.getElementById('xm-menu-done');
  if (r && btn) btn.textContent = xmIsSorted(r) ? '🛒 Still shopping for them' : '✅ Mark as sorted';
  document.getElementById('xm-person-menu-overlay').classList.add('open');
  document.getElementById('xm-person-menu').classList.add('open');
}
function xmClosePersonMenu() {
  document.getElementById('xm-person-menu-overlay').classList.remove('open');
  document.getElementById('xm-person-menu').classList.remove('open');
}
function xmMenuEdit() { xmClosePersonMenu(); xmOpenPersonSheet(_xmOpenId); }
function xmMenuToggleDone() {
  xmClosePersonMenu();
  const r = xmById(_xmOpenId); if (!r) return;
  const sorted = xmIsSorted(r);
  const anyBought = xmGifts(r).some(xmIsBought);
  // Clear the override when it matches what the gifts already say
  const next = sorted ? (anyBought ? false : null) : (anyBought ? null : true);
  xmUpdateRecipient(r.id, { done: next });
}
async function xmMenuDelete() {
  xmClosePersonMenu();
  const r = xmById(_xmOpenId); if (!r) return;
  if (!(await appConfirm(`Delete ${r.name} and all their gift ideas?`, { title: 'Delete person?', confirmLabel: 'Delete', danger: true }))) return;
  const id = r.id;
  xmClosePerson();
  xmDeleteRecipient(id);
}

// ── Person sheet (add / edit) ────────────────────────────────────
function xmOpenPersonSheet(id) {
  _xmEditPersonId = id || null;
  openBottomSheet('xm-person');
  const r = id && xmById(id);
  document.getElementById('bs-title').textContent = r ? 'Edit person' : 'Add a person';
  document.getElementById('xm-f-name').value = r ? r.name || '' : '';
  document.getElementById('xm-f-budget').value = r && r.budget != null ? r.budget : '';
  document.getElementById('xm-f-notes').value = r ? r.notes || '' : '';
  document.getElementById('xm-f-private').checked = r ? !!r.private : false;
  // Privacy is fixed after creation (it decides who can ever read the doc)
  document.getElementById('xm-f-private-row').style.display = r ? 'none' : '';
  if (!r) setTimeout(() => document.getElementById('xm-f-name').focus(), 250);
}

async function xmSubmitPersonForm() {
  const name = document.getElementById('xm-f-name').value.trim();
  const budget = xmParseMoney(document.getElementById('xm-f-budget').value);
  const notes = document.getElementById('xm-f-notes').value.trim();
  const isPrivate = document.getElementById('xm-f-private').checked;
  if (!name) { showToast('Add a name'); return; }
  closeBottomSheet();
  try {
    if (_xmEditPersonId) await xmUpdateRecipient(_xmEditPersonId, { name, budget, notes });
    else await xmCreateRecipient({ name, budget, notes, isPrivate, year: _xmYear || xmCurrentYear() });
  } catch (e) { showToast('⚠️ Couldn\'t save — try again'); }
}

// ── Gift sheet (add / edit) ──────────────────────────────────────
function xmOpenGiftSheet(recipientId, giftId, prefill) {
  _xmEditGift = { recipientId: recipientId || null, giftId: giftId || null };
  openBottomSheet('xm-gift');
  const r = recipientId && xmById(recipientId);
  const g = r && giftId && r.gifts && r.gifts[giftId] ? { id: giftId, ...r.gifts[giftId] } : null;
  document.getElementById('bs-title').textContent = g ? 'Edit gift' : r ? `Gift for ${r.name}` : 'Add a gift idea';

  // Recipient picker only when we don't know who it's for (e.g. shared from another app)
  const pickRow = document.getElementById('xm-g-recipient-row');
  if (!r) {
    const people = xmYearRecipients(_xmYear || xmCurrentYear());
    document.getElementById('xm-g-recipient').innerHTML = people.length
      ? '<option value="">Who\'s it for?</option>' + people.map(p => `<option value="${p.id}">${xmEsc(p.name)}</option>`).join('')
      : '<option value="">Add a person first</option>';
    pickRow.style.display = '';
  } else pickRow.style.display = 'none';

  const src = g || prefill || {};
  document.getElementById('xm-g-url').value = src.url || '';
  document.getElementById('xm-g-title').value = src.title || '';
  document.getElementById('xm-g-price').value = src.price != null ? src.price : '';
  _xmFormPreview = { image: src.image || '', site: src.site || (src.url ? xmSiteFromUrl(src.url) : '') };
  _xmRenderFormPreview();

  const bought = g && xmIsBought(g);
  document.getElementById('xm-g-paid-row').style.display = bought ? '' : 'none';
  document.getElementById('xm-g-paid').value = bought && g.paid != null ? g.paid : '';
  document.getElementById('xm-g-delete').style.display = g ? '' : 'none';
  document.getElementById('xm-g-status').textContent = '';

  if (!g && src.url) xmFetchPreview(true);
  else if (!g && !src.url) setTimeout(() => document.getElementById('xm-g-url').focus(), 250);
}

function _xmRenderFormPreview() {
  const el = document.getElementById('xm-g-preview');
  if (!el) return;
  const p = _xmFormPreview || {};
  el.innerHTML = p.image
    ? `<img class="xm-thumb" src="${xmEsc(p.image)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">`
    : '';
  el.style.display = p.image ? '' : 'none';
}

/** Ask our linkPreview function for the page's title / image / price. Falls back to the URL itself. */
async function xmFetchPreview(force) {
  const url = document.getElementById('xm-g-url').value.trim();
  const status = document.getElementById('xm-g-status');
  if (!/^https?:\/\//i.test(url)) { if (url && status) status.textContent = 'Links start with https://'; return; }
  if (typeof hhHas === 'function' && !hhHas('linkPreviews')) {
    // Free plan: no server lookup — just a title from the link itself
    _xmFormPreview = { image: '', site: xmSiteFromUrl(url) };
    const t = document.getElementById('xm-g-title');
    if (!t.value.trim()) t.value = xmTitleFromUrl(url);
    _xmRenderFormPreview();
    if (status) status.textContent = '🔒 Pictures & prices from links are part of Plus';
    return;
  }
  const seq = ++_xmPreviewSeq;
  const titleEl = document.getElementById('xm-g-title');
  const priceEl = document.getElementById('xm-g-price');
  _xmFormPreview = { image: '', site: xmSiteFromUrl(url) };
  if (status) status.textContent = '✨ Fetching details…';
  let data = null;
  try {
    const res = await fetch(XM_LINK_PREVIEW_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, idToken: await authIdToken() }),
    });
    if (res.ok) data = await res.json();
  } catch (e) { /* function not deployed yet / offline — fall back below */ }
  if (seq !== _xmPreviewSeq) return; // a newer link was pasted
  if (data) {
    _xmFormPreview = { image: data.image || '', site: data.site || _xmFormPreview.site };
    if (data.title && (force || !titleEl.value.trim())) titleEl.value = data.title;
    if (data.price != null && !priceEl.value) priceEl.value = data.price;
  }
  if (!titleEl.value.trim()) titleEl.value = xmTitleFromUrl(url);
  _xmRenderFormPreview();
  if (status) status.textContent = data && (data.title || data.image) ? '' : 'Couldn\'t read that page — add a title yourself';
}

let _xmUrlTimer = null;
function xmOnUrlInput() {
  clearTimeout(_xmUrlTimer);
  _xmUrlTimer = setTimeout(() => xmFetchPreview(false), 600);
}

async function xmSubmitGiftForm() {
  const ctx = _xmEditGift || {};
  const recipientId = ctx.recipientId || document.getElementById('xm-g-recipient').value;
  if (!recipientId) { showToast('Choose who it\'s for'); return; }
  const url = document.getElementById('xm-g-url').value.trim();
  const title = document.getElementById('xm-g-title').value.trim();
  const price = xmParseMoney(document.getElementById('xm-g-price').value);
  if (!title && !url) { showToast('Add a link or a title'); return; }
  const p = _xmFormPreview || {};
  const data = {
    title: title || xmTitleFromUrl(url) || xmSiteFromUrl(url), url: /^https?:\/\//i.test(url) ? url : '',
    image: p.image || '', site: url ? (p.site || xmSiteFromUrl(url)) : '', price,
  };
  closeBottomSheet();
  try {
    if (ctx.giftId) {
      const r = xmById(recipientId), g = r && r.gifts && r.gifts[ctx.giftId];
      if (g && xmIsBought(g)) data.paid = xmParseMoney(document.getElementById('xm-g-paid').value) ?? 0;
      await xmUpdateGift(recipientId, ctx.giftId, data);
    } else {
      await xmAddGift(recipientId, data);
      if (!ctx.recipientId) { const r = xmById(recipientId); showToast(`🎁 Added for ${r ? r.name : 'them'}`); }
    }
  } catch (e) { showToast('⚠️ Couldn\'t save — try again'); }
}

async function xmDeleteGiftFromSheet() {
  const ctx = _xmEditGift; if (!ctx || !ctx.giftId) return;
  if (!(await appConfirm('Delete this gift?', { confirmLabel: 'Delete', danger: true }))) return;
  closeBottomSheet();
  xmDeleteGift(ctx.recipientId, ctx.giftId);
}

// ── FAB ──────────────────────────────────────────────────────────
function xmFabAction(sec) {
  if (sec === 'christmas-detail' && _xmOpenId) xmOpenGiftSheet(_xmOpenId);
  else xmOpenPersonSheet();
}

// ── Android "Share → Jottie" (manifest share_target) ─────────────
/** Called once the user is signed in. Opens the add-gift sheet with the shared link. */
function xmHandleShareTarget() {
  // The share sheet opens ./?title=…&text=…&url=… (see manifest.json share_target)
  const params = new URLSearchParams(window.location.search);
  if (!params.has('url') && !params.has('text') && !params.has('title')) return;
  const text = params.get('text') || '', sharedTitle = params.get('title') || '';
  const url = params.get('url') || xmFirstUrl(text) || xmFirstUrl(sharedTitle);
  const title = sharedTitle || text.replace(url, '').trim();
  history.replaceState(null, '', window.location.pathname);
  if (!url && !title) return;
  const go = () => {
    navTo('christmas');
    xmOpenGiftSheet(null, null, { url, title: title.slice(0, 140) });
  };
  if (XM_STATE.loaded) go();
  else { const once = () => { if (!XM_STATE.loaded) return; _xmListenersOff(once); go(); }; xmOnUpdate(once); }
}
function _xmListenersOff(fn) { try { _xmListeners.delete(fn); } catch (e) {} }

xmOnUpdate(() => {
  const sec = document.getElementById('christmas-section');
  if (sec && sec.classList.contains('active')) xmRefresh();
});

Object.assign(window, {
  xmInit, xmRefresh, xmOpenPerson, xmClosePerson, xmSetFilter, xmSetYear, xmStartNextYear,
  xmToggleBought, xmToggleWrapped,
  xmOpenPersonMenu, xmClosePersonMenu, xmMenuEdit, xmMenuToggleDone, xmMenuDelete,
  xmOpenPersonSheet, xmSubmitPersonForm,
  xmOpenGiftSheet, xmFetchPreview, xmOnUrlInput, xmSubmitGiftForm, xmDeleteGiftFromSheet,
  xmFabAction, xmHandleShareTarget, xmDaysToChristmas,
});
