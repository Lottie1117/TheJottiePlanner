/**
 * Christmas Shopping List — State (Firebase I/O)
 * ───────────────────────────────────────────────
 * One Firestore doc per recipient in `xmasRecipients`, with that person's
 * gifts stored in a `gifts` map on the same doc (so a private person's gifts
 * are private too, and the whole list loads with one listener).
 *
 *   xmasRecipients/{id} = {
 *     name, budget (number|null), notes, year,
 *     private (bool), ownerEmail, owner,      ← private = only the owner sees it
 *     done (true|false|null),                 ← manual override of "sorted"
 *     createdAt,
 *     gifts: { [giftId]: { title, url, image, site, price, status: 'idea'|'bought'|'wrapped',
 *                          paid, buyer: ''|'Lottie'|'Jonny'|'Both', createdBy, createdAt } }
 *   }
 *
 * Two listeners: everything shared (private == false) + my own private people.
 * firestore.rules enforces the same split on the server.
 */

const XM_STATE = { loaded: false, recipients: [] };
const _xmListeners = new Set();
let _xmUnsubs = [];
const _xmShared = new Map(), _xmMine = new Map();
let _xmLoadedParts = 0;

function xmOnUpdate(fn) { _xmListeners.add(fn); }
function _xmNotify() { _xmListeners.forEach(fn => { try { fn(); } catch (e) { console.warn('xmas render:', e); } }); }

function xmMyEmail() {
  const u = typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser;
  return u ? u.email : null;
}

/** The Christmas we're planning for: this year's, until Boxing Day is over. */
function xmCurrentYear() {
  const d = new Date();
  return d.getMonth() === 11 && d.getDate() > 26 ? d.getFullYear() + 1 : d.getFullYear();
}

function xmListen() {
  if (typeof db === 'undefined' || !db || _xmUnsubs.length) return;
  const email = xmMyEmail();
  const col = db.collection('xmasRecipients');
  const merge = () => {
    const all = new Map([..._xmShared, ..._xmMine]);
    XM_STATE.recipients = [...all.values()];
    XM_STATE.loaded = _xmLoadedParts >= (email ? 2 : 1);
    _xmNotify();
  };
  const watch = (query, map) => {
    let first = true;
    return query.onSnapshot(snap => {
      map.clear();
      snap.docs.forEach(d => map.set(d.id, { id: d.id, ...d.data() }));
      if (first) { first = false; _xmLoadedParts++; }
      merge();
    }, e => { console.warn('xmas listen:', e); if (first) { first = false; _xmLoadedParts++; merge(); } });
  };
  _xmUnsubs.push(watch(col.where('private', '==', false), _xmShared));
  if (email) _xmUnsubs.push(watch(col.where('ownerEmail', '==', email), _xmMine));
}

function xmById(id) { return XM_STATE.recipients.find(r => r.id === id) || null; }
function _xmRef(id) { return db.collection('xmasRecipients').doc(id); }
function xmNewId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

// ── Derived values ───────────────────────────────────────────────
function xmGifts(r) {
  return Object.entries((r && r.gifts) || {}).map(([id, g]) => ({ id, ...g }))
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}
function xmIsBought(g) { return g.status === 'bought' || g.status === 'wrapped'; }
function xmGiftCost(g) { return xmIsBought(g) ? Number(g.paid ?? g.price ?? 0) || 0 : 0; }
function xmSpent(r) { return xmGifts(r).reduce((n, g) => n + xmGiftCost(g), 0); }
function xmIsSorted(r) {
  if (r.done === true) return true;
  if (r.done === false) return false;
  return xmGifts(r).some(xmIsBought);
}

function xmYearRecipients(year) {
  return XM_STATE.recipients.filter(r => (r.year || xmCurrentYear()) === year);
}

function xmYears() {
  const ys = new Set(XM_STATE.recipients.map(r => r.year || xmCurrentYear()));
  ys.add(xmCurrentYear());
  return [...ys].sort((a, b) => b - a);
}

function xmTotals(year) {
  const people = xmYearRecipients(year);
  const gifts = people.flatMap(xmGifts);
  return {
    people: people.length,
    sorted: people.filter(xmIsSorted).length,
    spent: people.reduce((n, r) => n + xmSpent(r), 0),
    budget: people.reduce((n, r) => n + (Number(r.budget) || 0), 0),
    toWrap: gifts.filter(g => g.status === 'bought').length,
    ideas: gifts.filter(g => g.status === 'idea').length,
  };
}

// ── Writes ───────────────────────────────────────────────────────
function xmCreateRecipient({ name, budget, notes, isPrivate, year }) {
  return db.collection('xmasRecipients').add({
    name, budget: budget ?? null, notes: notes || '', year: year || xmCurrentYear(),
    private: !!isPrivate, ownerEmail: xmMyEmail(), owner: me || null,
    done: null, gifts: {},
    createdAt: firebase.firestore.FieldValue.serverTimestamp(),
  });
}

function xmUpdateRecipient(id, data) { return _xmRef(id).update(data); }
function xmDeleteRecipient(id) { return _xmRef(id).delete(); }

function xmAddGift(recipientId, gift) {
  const id = xmNewId();
  return _xmRef(recipientId).update({
    [`gifts.${id}`]: {
      title: gift.title || '', url: gift.url || '', image: gift.image || '', site: gift.site || '',
      price: gift.price ?? null, status: 'idea', paid: null, buyer: gift.buyer || '',
      createdBy: me || null, createdAt: Date.now(),
    },
  }).then(() => id);
}

function xmUpdateGift(recipientId, giftId, data) {
  const upd = {};
  Object.entries(data).forEach(([k, v]) => { upd[`gifts.${giftId}.${k}`] = v; });
  return _xmRef(recipientId).update(upd);
}

function xmDeleteGift(recipientId, giftId) {
  return _xmRef(recipientId).update({ [`gifts.${giftId}`]: firebase.firestore.FieldValue.delete() });
}

/** Copy this year's people (name, budget, notes, privacy) into a new year — no gifts. */
async function xmStartYear(fromYear, toYear) {
  const batch = db.batch();
  xmYearRecipients(fromYear).forEach(r => {
    batch.set(db.collection('xmasRecipients').doc(), {
      name: r.name, budget: r.budget ?? null, notes: r.notes || '', year: toYear,
      private: !!r.private, ownerEmail: r.private ? r.ownerEmail : xmMyEmail(), owner: r.owner || me || null,
      done: null, gifts: {}, createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
  });
  await batch.commit();
}

Object.assign(window, {
  XM_STATE, xmOnUpdate, xmListen, xmById, xmGifts, xmIsBought, xmGiftCost, xmSpent, xmIsSorted,
  xmYearRecipients, xmYears, xmTotals, xmCurrentYear, xmMyEmail,
  xmCreateRecipient, xmUpdateRecipient, xmDeleteRecipient, xmAddGift, xmUpdateGift, xmDeleteGift, xmStartYear,
});
