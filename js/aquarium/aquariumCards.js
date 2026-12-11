/**
 * Aquarium — Fin cards (collectable cards for your fish)
 * ────────────────────────────────────────────────────────
 * Little gifts for looking after a tank. Every day with any care logged (a feed,
 * a task, a water change, a test, a dose) adds one to tank.care.days. That's a
 * running total, not a streak, so a missed day never takes anything away.
 * The first gift arrives straight away, then one more every AQ_CARD_EVERY care days.
 *
 * A gift is a card for one of the tank's residents: a named fish, a single fish,
 * or a group. Once everyone has a card, gifts turn a card shinier:
 * Sea-glass → Pearl → Golden. Cards are kept forever, even after a fish has gone.
 *
 * Data on the tank doc:
 *   care         { days, last: 'YYYY-MM-DD' }
 *   giftsOpened  number
 *   cards        [{ key, species, name, variant, edition, flavour, careDays, at, firstAt, by }]
 */

const AQ_CARD_EVERY = 7;
const AQ_CARD_EDITIONS = ['Sea-glass', 'Pearl', 'Golden'];
const _AQ_MOVES = {
  top: ['Surface Skim', 'Bubble Peek', 'Lily-pad Lurk'],
  mid: ['Shoal Shimmer', 'Glide & Glow', 'Current Drift'],
  bottom: ['Sand Sift', 'Pebble Patrol', 'Leaf-litter Snooze'],
  all: ['Grand Tour', 'Loop-de-loop', 'Hide & Seek'],
  inv: ['Algae Graze', 'Biofilm Buffet', 'Moss Forage'],
  fast: ['Current Cling', 'Rapid Ride', 'Rock Hug'],
};

// ── Care days ────────────────────────────────────────────────────
/** Count today as a care day for the tank (once a day, whoever did it). */
function aqNoteCareDay(tankId) {
  const tank = aqTankById(tankId);
  if (!tank) return Promise.resolve();
  const today = AQ_HOST.todayKey(), c = tank.care || {};
  if (c.last === today) return Promise.resolve();
  tank.care = { days: (Number(c.days) || 0) + 1, last: today };   // so a second log today doesn't count again
  return aqUpdateTank(tankId, { care: tank.care }).catch(() => {});
}

function aqCareDays(tank) { return Number(tank && tank.care && tank.care.days) || 0; }
function aqGiftsEarned(tank) { return 1 + Math.floor(aqCareDays(tank) / AQ_CARD_EVERY) + (Number(tank && tank.giftsBonus) || 0); }
function aqGiftsWaiting(tank) {
  return aqNextCard(tank, () => 0) ? Math.max(0, aqGiftsEarned(tank) - (Number(tank.giftsOpened) || 0)) : 0;
}
/** Care days until the next gift. */
function aqCareToNextGift(tank) { return AQ_CARD_EVERY - (aqCareDays(tank) % AQ_CARD_EVERY); }

// ── Who can have a card ──────────────────────────────────────────
function _aqCardKey(species, name, variant) { return [species, name || '', variant || ''].join('|').toLowerCase(); }

/** Each resident that can have a card: named fish one by one, then any unnamed rest of a group. */
function aqCardSubjects(tank) {
  const out = [];
  ((tank && tank.fish) || []).forEach((f, idx) => {
    const sp = aqMatchSpecies(f.name), species = sp ? sp[0] : String(f.name || '').trim();
    if (!species) return;
    const qty = Number(f.qty) || 1, base = { species, variant: f.variant || null, idx, notes: f.notes || '', since: f.since || null };
    if (qty === 1) { out.push({ ...base, name: f.nick || (f.names || [])[0] || null, group: 0 }); return; }
    const names = (f.names || []).filter(Boolean);
    names.forEach(n => out.push({ ...base, name: n, group: 0, notes: '' }));
    if (names.length < qty) out.push({ ...base, name: f.nick || null, group: qty - names.length });
  });
  return out.map(s => ({ ...s, key: _aqCardKey(s.species, s.name, s.variant) }));
}

/**
 * What the next gift would be: { subject, edition, upgrade } or null.
 * A resident without a card first; once everyone has one, the least shiny card goes up an edition.
 */
function aqNextCard(tank, rand = Math.random) {
  const subjects = aqCardSubjects(tank);
  const have = {};
  ((tank && tank.cards) || []).forEach(c => { have[c.key] = c; });
  const fresh = subjects.filter(s => !have[s.key]);
  if (fresh.length) return { subject: fresh[Math.floor(rand() * fresh.length) % fresh.length], edition: 0, upgrade: false };
  const shiny = subjects.filter(s => have[s.key].edition < AQ_CARD_EDITIONS.length - 1);
  if (!shiny.length) return null;
  const low = Math.min(...shiny.map(s => have[s.key].edition));
  const pick = shiny.filter(s => have[s.key].edition === low);
  return { subject: pick[Math.floor(rand() * pick.length) % pick.length], edition: low + 1, upgrade: true };
}

// ── What's on a card ─────────────────────────────────────────────
function _aqSeed(str) {
  let h = 2166136261;
  for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Made-up, just-for-fun stats (1–5), always the same for the same fish. */
function aqCardStats(card) {
  const sp = aqMatchSpecies(card.species), info = sp && aqFishInfo(sp), hab = sp && aqFishHabitat(sp);
  const h = _aqSeed(card.key || _aqCardKey(card.species, card.name, card.variant));
  const flow = { still: 1, gentle: 2, moderate: 3, fast: 4 }[hab && hab.flow] || 2;
  const clamp = n => Math.max(1, Math.min(5, n));
  return {
    zoomies: clamp(flow + (h % 2) + (info && info.group > 1 ? 1 : 0) - (info && info.swims === 'bottom' ? 1 : 0)),
    sparkle: clamp(2 + ((h >>> 3) % 4)),
    snacks: clamp(2 + ((h >>> 7) % 4)),
  };
}

function _aqIsInvert(species) { return /shrimp|snail/i.test(species); }

/** A signature move, from where they swim and the water they come from. */
function aqCardMove(card) {
  const sp = aqMatchSpecies(card.species), info = sp && aqFishInfo(sp), hab = sp && aqFishHabitat(sp);
  const list = _aqIsInvert(card.species) ? _AQ_MOVES.inv : hab && hab.flow === 'fast' ? _AQ_MOVES.fast : _AQ_MOVES[(info && info.swims) || 'mid'] || _AQ_MOVES.mid;
  return list[_aqSeed(card.key + 'move') % list.length];
}

/** Their own notes (first bit), or a fun fact about the species. */
function aqCardFlavour(subject) {
  const n = String(subject.notes || '').trim().replace(/\s+/g, ' ');
  if (n) return n.length > 140 ? n.slice(0, 137).replace(/\s+\S*$/, '') + '…' : n;
  const h = aqFishHabitat(aqMatchSpecies(subject.species));
  return h ? h.fact : `A much-loved ${subject.species.toLowerCase()}.`;
}

function aqCardTitle(card) { return card.name || (card.group > 1 ? `The ${card.species} crew` : card.species); }

// ── Opening a gift ───────────────────────────────────────────────
/** Saves the next card and returns it, or null if there's nothing to give. */
async function aqOpenGiftCard(tankId, rand) {
  const tank = aqTankById(tankId);
  if (!tank || !aqGiftsWaiting(tank)) return null;
  const next = aqNextCard(tank, rand);
  if (!next) return null;
  const s = next.subject, cards = [...(tank.cards || [])];
  const old = cards.findIndex(c => c.key === s.key);
  const card = {
    key: s.key, species: s.species, name: s.name || null, variant: s.variant || null, group: s.group || 0,
    edition: next.edition, flavour: old >= 0 ? cards[old].flavour : aqCardFlavour(s),
    careDays: aqCareDays(tank), at: AQ_HOST.now(), firstAt: old >= 0 ? cards[old].firstAt || cards[old].at : AQ_HOST.now(), by: AQ_HOST.me(),
  };
  if (old >= 0) cards[old] = card; else cards.push(card);
  await aqUpdateTank(tankId, { cards, giftsOpened: (Number(tank.giftsOpened) || 0) + 1 });
  return { card, upgrade: next.upgrade };
}

// ── Card markup ──────────────────────────────────────────────────
function aqCardHtml(card, tank, opts = {}) {
  const sp = aqMatchSpecies(card.species), art = sp && aqSpeciesArt(sp, card.variant);
  const hab = sp && aqFishHabitat(sp), info = sp && aqFishInfo(sp), flow = hab && AQ_FLOW[hab.flow];
  const stats = aqCardStats(card), num = sp ? String(AQ_SPECIES.indexOf(sp) + 1).padStart(3, '0') : '—';
  const bar = (label, n) => `<div class="aq-fc-stat"><span>${label}</span><i>${'●'.repeat(n)}<s>${'●'.repeat(5 - n)}</s></i></div>`;
  const when = ts => ts && ts.toDate ? ts.toDate().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const swims = info ? { top: 'Surface swimmer', mid: 'Mid-water swimmer', bottom: 'Bottom dweller', all: 'All-over explorer' }[info.swims] : '';
  return `
    <div class="aq-fc aq-fc-e${card.edition || 0}${opts.small ? ' small' : ''}"${opts.onclick ? ` onclick="${opts.onclick}" role="button" tabindex="0"` : ''}>
      <div class="aq-fc-in">
        <div class="aq-fc-top">
          <div class="aq-fc-name">${aqEsc(aqCardTitle(card))}</div>
          ${flow ? `<div class="aq-fc-flow" title="${flow[0]}">${flow[1]}</div>` : ''}
        </div>
        <div class="aq-fc-art aq-fc-flow-${hab ? hab.flow : 'gentle'}">
          ${art ? `<img src="${art}" alt="" loading="lazy">` : `<span>${_aqIsInvert(card.species) ? '🦐' : '🐟'}</span>`}
          <span class="aq-fc-edition">${AQ_CARD_EDITIONS[card.edition || 0]}</span>
        </div>
        ${opts.small ? '' : `
        <div class="aq-fc-type">${aqEsc(card.name ? card.species : card.group > 1 ? `${card.group} ${card.species}` : '')}${card.name || card.group > 1 ? (swims ? ' · ' : '') : ''}${swims}</div>
        <div class="aq-fc-move"><b>✦ ${aqEsc(aqCardMove(card))}</b></div>
        <div class="aq-fc-stats">${bar('Zoomies', stats.zoomies)}${bar('Sparkle', stats.sparkle)}${bar('Snack drive', stats.snacks)}</div>
        <div class="aq-fc-flavour">${aqEsc(card.flavour || '')}</div>
        <div class="aq-fc-foot">
          <span>${hab ? '📍 ' + aqEsc(hab.from.split(',')[0]) : ''}</span>
          <span>No. ${num}</span>
        </div>
        <div class="aq-fc-foot soft">
          <span>${tank ? aqEsc(tank.name) + ' · ' : ''}${when(card.firstAt || card.at)}</span>
          <span>${card.careDays ? `${card.careDays} care day${card.careDays === 1 ? '' : 's'}` : ''}</span>
        </div>`}
      </div>
    </div>`;
}

// ── The pop-up (gift, single card, collection) ───────────────────
let _aqCardsTankId = null;

function _aqCardsPop() {
  let pop = document.getElementById('aq-cards-pop');
  if (!pop) {
    pop = document.createElement('div');
    pop.id = 'aq-cards-pop';
    pop.onclick = e => { if (e.target === pop) aqCloseCards(); };
    document.body.appendChild(pop);
  }
  pop.classList.add('open');
  return pop;
}

function aqCloseCards() {
  const pop = document.getElementById('aq-cards-pop');
  if (pop) pop.classList.remove('open');
  if (typeof aqRenderTank === 'function' && _aqOpenTankId) aqRenderTank();
  else if (typeof aqRenderList === 'function') aqRenderList();
}

/** A wrapped gift; tap to open. */
function aqOpenGift(tankId) {
  const tank = aqTankById(tankId || _aqOpenTankId);
  if (!tank || !aqGiftsWaiting(tank)) return;
  _aqCardsTankId = tank.id;
  const pop = _aqCardsPop();
  pop.innerHTML = `
    <div class="aq-gift" role="dialog" aria-modal="true" aria-label="A little gift">
      <button class="aq-gift-box" onclick="aqUnwrapGift()" aria-label="Open the gift">🎁</button>
      <div class="aq-gift-h">A little gift</div>
      <p>For looking after ${aqEsc(tank.name)}${aqCareDays(tank) ? ` — ${aqCareDays(tank)} day${aqCareDays(tank) === 1 ? '' : 's'} of care so far` : ''}.</p>
      <button class="aq-btn-primary" onclick="aqUnwrapGift()">Open it</button>
    </div>`;
}

async function aqUnwrapGift() {
  const pop = document.getElementById('aq-cards-pop');
  const box = pop && pop.querySelector('.aq-gift-box');
  if (box) box.classList.add('opening');
  const res = await aqOpenGiftCard(_aqCardsTankId);
  if (!res) { aqCloseCards(); return; }
  const tank = aqTankById(_aqCardsTankId);
  const waiting = aqGiftsWaiting(tank);
  setTimeout(() => {
    pop.innerHTML = `
      <div class="aq-fc-reveal" role="dialog" aria-modal="true" aria-label="Your new card">
        <div class="aq-fc-reveal-h">${res.upgrade ? `✨ ${aqEsc(aqCardTitle(res.card))}'s card turned ${AQ_CARD_EDITIONS[res.card.edition]}!` : `✨ A card for ${aqEsc(aqCardTitle(res.card))}!`}</div>
        <div class="aq-fc-flip">${aqCardHtml(res.card, tank)}</div>
        <div class="aq-fc-actions">
          <button class="aq-btn-ghost" onclick="aqShowCollection('all')">🃏 All cards</button>
          ${waiting ? `<button class="aq-btn-primary" onclick="aqOpenGift('${tank.id}')">🎁 Open the next one</button>` : `<button class="aq-btn-primary" onclick="aqCloseCards()">Lovely</button>`}
        </div>
      </div>`;
  }, box ? 450 : 0);
}

/** One card, big. */
function aqShowCard(tankId, key) {
  const tank = aqTankById(tankId);
  const card = tank && (tank.cards || []).find(c => c.key === key);
  if (!card) return;
  _aqCardsTankId = tank.id;
  _aqCardsPop().innerHTML = `
    <div class="aq-fc-reveal" role="dialog" aria-modal="true" aria-label="${aqEsc(aqCardTitle(card))}'s card">
      ${aqCardHtml(card, tank)}
      <div class="aq-fc-actions">
        <button class="aq-btn-ghost" onclick="aqShowCollection('all')">🃏 All cards</button>
        <button class="aq-btn-primary" onclick="aqCloseCards()">Close</button>
      </div>
    </div>`;
}

/** Every card collected, newest first: all tanks together, or one tank's tab.
 *  tankId: a tank's id, 'all', or empty for all (the Fish Room's view). */
let _aqAlbumTab = 'all';
function aqShowCollection(tankId) {
  const tanks = AQ_STATE.tanks || [];
  const one = tankId && tankId !== 'all' ? aqTankById(tankId) : null;
  if (tankId && tankId !== 'all' && !one) return;
  _aqAlbumTab = one ? one.id : 'all';
  if (one) _aqCardsTankId = one.id;
  const shown = one ? [one] : tanks;
  const cards = shown.flatMap(t => (t.cards || []).map(c => ({ c, t })))
    .sort((a, b) => (b.c.at ? b.c.at.toMillis() : 0) - (a.c.at ? a.c.at.toMillis() : 0));
  const gifts = shown.filter(t => aqGiftsWaiting(t));
  const toGo = one ? aqCareToNextGift(one) : null;
  const tabs = tanks.length > 1 ? `
      <div class="aq-fc-tabs" role="tablist">
        <button role="tab" aria-selected="${!one}" class="${!one ? 'active' : ''}" onclick="aqShowCollection('all')">All</button>
        ${tanks.map(t => `<button role="tab" aria-selected="${one === t}" class="${one === t ? 'active' : ''}" onclick="aqShowCollection('${t.id}')">${aqEsc(aqTankIcon(t))} ${aqEsc(t.name || 'Tank')}</button>`).join('')}
      </div>` : '';
  const giftLine = t => `<button class="aq-gift-line" onclick="aqOpenGift('${t.id}')">🎁 ${aqGiftsWaiting(t) === 1 ? 'A gift is' : aqGiftsWaiting(t) + ' gifts are'} waiting${one ? '' : ` from ${aqEsc(t.name)}`} — open ›</button>`;
  _aqCardsPop().innerHTML = `
    <div class="aq-fc-album" role="dialog" aria-modal="true" aria-label="Fin cards">
      <div class="aq-fc-album-h" onclick="aqCardsTitleTap()">🃏 Fin cards${tanks.length > 1 ? '' : ` · ${aqEsc((one || tanks[0] || {}).name || '')}`}</div>
      ${tabs}
      <div class="aq-fc-album-sub">${cards.length} collected${one && !gifts.length ? ` · next gift in ${toGo} care day${toGo === 1 ? '' : 's'}` : ''}</div>
      ${gifts.map(giftLine).join('')}
      ${cards.length ? `<div class="aq-fc-grid">${cards.map(({ c, t }) => aqCardHtml(c, t, { small: true, onclick: `aqShowCard('${t.id}','${aqEsc(c.key).replace(/'/g, '&#39;')}')` })).join('')}</div>`
        : `<p class="aq-fc-empty">No cards yet. Gifts arrive as you look after ${one ? 'your tank' : 'your tanks'} — any feed, task, test or water change counts.</p>`}
      ${_aqCardsTestOn() && (one || tanks.length === 1) ? `
      <div class="aq-fc-test">
        <b>🧪 Test mode</b>
        <button class="aq-btn-ghost" onclick="aqCardsTestGift('${(one || tanks[0]).id}')">🎁 Give a test gift</button>
        <button class="aq-btn-ghost" onclick="aqCardsPreview('${(one || tanks[0]).id}')">👀 Preview every card (not saved)</button>
        <button class="aq-link-btn" onclick="aqCardsTestMode(false)">Turn off test mode</button>
      </div>` : ''}
      <p class="aq-fc-note">Days of care add up and never reset, so there's no streak to keep. Stats are just for fun.</p>
      <div class="aq-fc-actions"><button class="aq-btn-primary" onclick="aqCloseCards()">Close</button></div>
    </div>`;
}

/** The Fish Room's line: every tank's cards in one album. */
function aqRoomCardsLineHtml() {
  const tanks = AQ_STATE.tanks || [];
  const cards = tanks.reduce((n, t) => n + (t.cards || []).length, 0), waiting = tanks.reduce((n, t) => n + aqGiftsWaiting(t), 0);
  return `
    <button class="aq-card aq-cards-line aq-room-cards" onclick="aqShowCollection('all')">
      <span>🃏 Fin cards</span>
      <span class="aq-cards-line-n">${waiting ? `🎁 ${waiting} to open · ` : ''}${cards} collected ›</span>
    </button>`;
}

// ── Test mode (tap the album title 5 times) ─────────────────────
// For trying cards out without waiting for care days. A test gift is a real gift
// (the card is kept); the preview shows every resident's card in each edition, unsaved.
let _aqCardsTaps = 0, _aqCardsTapTimer = null;
function _aqCardsTestOn() { try { return AQ_HOST.local.get('fincards:test') === '1'; } catch (e) { return false; } }
function aqCardsTestMode(on) {
  AQ_HOST.local.set('fincards:test', on ? '1' : '');
  AQ_HOST.toast(on ? '🧪 Fin cards test mode on' : 'Test mode off');
  aqShowCollection(_aqAlbumTab);
}
function aqCardsTitleTap() {
  _aqCardsTaps++;
  clearTimeout(_aqCardsTapTimer);
  _aqCardsTapTimer = setTimeout(() => { _aqCardsTaps = 0; }, 1500);
  if (_aqCardsTaps >= 5) { _aqCardsTaps = 0; aqCardsTestMode(!_aqCardsTestOn()); }
}
async function aqCardsTestGift(tankId) {
  const tank = aqTankById(tankId); if (!tank) return;
  if (!aqNextCard(tank, () => 0)) { AQ_HOST.toast('Every card here is already Golden ✨'); return; }
  await aqUpdateTank(tankId, { giftsBonus: (Number(tank.giftsBonus) || 0) + 1 });
  aqOpenGift(tankId);
}
function aqCardsPreview(tankId) {
  const tank = aqTankById(tankId); if (!tank) return;
  const subjects = aqCardSubjects(tank);
  const cards = subjects.flatMap(s => AQ_CARD_EDITIONS.map((_, e) => ({
    key: s.key, species: s.species, name: s.name, variant: s.variant, group: s.group, edition: e,
    flavour: aqCardFlavour(s), careDays: aqCareDays(tank), at: AQ_HOST.now(),
  })));
  _aqCardsPop().innerHTML = `
    <div class="aq-fc-album" role="dialog" aria-modal="true" aria-label="Card preview">
      <div class="aq-fc-album-h">👀 Preview · ${aqEsc(tank.name)}</div>
      <div class="aq-fc-album-sub">Every resident in each edition. Nothing here is saved.</div>
      <div class="aq-fc-preview">${cards.map(c => aqCardHtml(c, tank)).join('') || '<p class="aq-fc-empty">Add some fish to see their cards.</p>'}</div>
      <div class="aq-fc-actions"><button class="aq-btn-ghost" onclick="aqShowCollection('${tank.id}')">‹ Back</button></div>
    </div>`;
}

// ── Around the app ───────────────────────────────────────────────
/** Tank tab note when a gift is waiting. */
function aqGiftNoteHtml(tank) {
  const n = aqGiftsWaiting(tank);
  if (!n) return '';
  return `
    <div class="aq-nudge aq-note-gift" onclick="aqOpenGift('${tank.id}')" role="button">
      <span class="aq-nudge-icon">${aqIcon('gift')}</span><span class="aq-nudge-text"><b>${n === 1 ? 'A little gift for you' : `${n} little gifts for you`}</b><span class="aq-nudge-sub">For looking after ${aqEsc(tank.name)} — tap to open</span></span><span class="aq-health-go">›</span>
    </div>`;
}

/** The line on the Residents tab. */
function aqCardsLineHtml(tank) {
  const cards = (tank.cards || []).length, waiting = aqGiftsWaiting(tank);
  if (!cards && !waiting) return '';
  return `
    <button class="aq-card aq-cards-line" onclick="${waiting ? `aqOpenGift('${tank.id}')` : `aqShowCollection('${tank.id}')`}">
      <span>🃏 Fin cards</span>
      <span class="aq-cards-line-n">${waiting ? `🎁 ${waiting} to open` : `${cards} collected`} ›</span>
    </button>`;
}

/** Card for a fish on the About-your-fish sheet, if there is one. */
function aqFishCardKey(tank, f) {
  const sp = aqMatchSpecies(f.name), species = sp ? sp[0] : f.name;
  const keys = [f.nick || (f.names || [])[0] || null, ...(f.names || []), f.nick || null].map(n => _aqCardKey(species, n, f.variant));
  const c = (tank.cards || []).find(x => keys.includes(x.key));
  return c ? c.key : null;
}

/** Journal moments: each card collected or turned shinier. */
function aqCardEntries(tank) {
  return (tank.cards || []).map(c => ({
    t: c.at && c.at.toMillis ? c.at.toMillis() : 0, kind: 'residents', icon: '🃏', moment: true,
    title: c.edition ? `${aqEsc(aqCardTitle(c))}'s card turned ${AQ_CARD_EDITIONS[c.edition]}` : `Collected ${aqEsc(aqCardTitle(c))}'s card`,
    sub: `${AQ_CARD_EDITIONS[c.edition || 0]} edition`,
    action: `<button class="aq-log-edit" onclick="aqShowCard('${tank.id}','${aqEsc(c.key).replace(/'/g, '&#39;')}')" aria-label="See the card">›</button>`,
  }));
}

Object.assign(window, {
  aqNoteCareDay, aqCareDays, aqGiftsEarned, aqGiftsWaiting, aqCareToNextGift, aqCardSubjects, aqNextCard,
  aqCardStats, aqCardMove, aqCardFlavour, aqCardTitle, aqOpenGiftCard, aqCardHtml,
  aqOpenGift, aqUnwrapGift, aqShowCard, aqShowCollection, aqCloseCards, aqRoomCardsLineHtml,
  aqCardsTitleTap, aqCardsTestMode, aqCardsTestGift, aqCardsPreview,
  aqGiftNoteHtml, aqCardsLineHtml, aqFishCardKey, aqCardEntries,
});
