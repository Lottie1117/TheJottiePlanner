/**
 * Aquarium — Fish-sitter sheet
 * ─────────────────────────────
 * Care notes for whoever looks after the tank while you're away, made from what
 * the app already knows (feeding schedule, foods, who lives here, your tasks)
 * plus your own words. Nothing is suggested by the app: it only repeats your setup.
 * Shared as text (WhatsApp, Messages…) or as a picture. One sheet can cover several tanks:
 * each tank gets its own feeding / who lives here / jobs, then the notes and who to call once.
 *
 *   tank.sitter = { amount, foods: [names] | null (all), jobs: [taskIds], fish: bool, notes, contactName, contactPhone }
 *   (notes and contact are written to every tank on the sheet, so any of them can make it again)
 */

const AQ_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function _aqSitter(tank) { return (tank && tank.sitter) || {}; }

/** One tank's part: feeding, who lives here, jobs. [{ icon, title, lines: [text], fish?: [{ text, art }] }] */
function aqSitterTankSections(tank) {
  const s = _aqSitter(tank), out = [];
  // Feeding
  const foods = aqFoods(tank).filter(f => !s.foods || s.foods.includes(f));
  const feed = [`${aqFeedTarget(tank) === 2 ? 'Twice a day' : 'Once a day'}${foods.length ? `: ${foods.join(', ')}` : ''}`];
  if (s.amount) feed.push(`How much: ${s.amount}`);
  if (tank.fastWeekday != null && tank.fastWeekday !== '') feed.push(`No food on ${AQ_DAYS[Number(tank.fastWeekday)]}s (fast day)`);
  out.push({ icon: '🍤', title: 'Feeding', lines: feed });
  // Who lives here
  if (s.fish !== false && (tank.fish || []).length) {
    const fish = (tank.fish || []).map(f => {
      const qty = Number(f.qty) || 1, sp = aqMatchSpecies(f.name);
      const text = qty === 1 && f.nick ? `${f.nick} (${f.name})`
        : `${qty} × ${f.name}${f.nick ? ` "${f.nick}"` : ''}${(f.names || []).length ? ` — ${f.names.join(', ')}` : ''}`;
      return { text, art: sp ? aqSpeciesArt(sp, f.variant) : null, emoji: /shrimp/i.test(f.name) ? '🦐' : /snail/i.test(f.name) ? '🐌' : /crab/i.test(f.name) ? '🦀' : '🐟' };
    });
    out.push({ icon: '🐟', title: 'Who lives here', lines: fish.map(f => f.text), fish });
  }
  // Jobs you picked
  const jobs = aqTaskList(tank).filter(t => (s.jobs || []).includes(t.id)).map(t => `${t.label}${t.freqDays ? ` (every ${t.freqDays === 1 ? 'day' : t.freqDays + ' days'})` : ''}`);
  if (jobs.length) out.push({ icon: '✅', title: 'Jobs while I\'m away', lines: jobs });
  return out;
}

/** Notes and who to call: the same for the whole sheet. */
function _aqSitterShared(tanks) {
  const has = k => (tanks.map(_aqSitter).find(x => x[k]) || {})[k] || '';
  return { notes: has('notes'), contactName: has('contactName'), contactPhone: has('contactPhone') };
}
function _aqSitterSharedSections(sh) {
  const out = [];
  if (sh.notes && sh.notes.trim()) out.push({ icon: '📝', title: 'Notes', lines: sh.notes.trim().split('\n').filter(l => l.trim()) });
  const contact = [sh.contactName, sh.contactPhone].filter(Boolean).join(' · ');
  if (contact) out.push({ icon: '📞', title: 'If anything seems wrong', lines: [contact] });
  return out;
}

/** Everything the sheet says, in order. Several tanks: a heading ({ head: true }) before each tank's part. */
function aqSitterSheetSections(tanks) {
  tanks = (tanks || []).filter(Boolean);
  const parts = tanks.length > 1
    ? tanks.flatMap(t => [{ head: true, title: `${aqTankIcon(t)} ${t.name || 'Tank'}`, lines: [] }, ...aqSitterTankSections(t)])
    : tanks.flatMap(aqSitterTankSections);
  return [...parts, ..._aqSitterSharedSections(_aqSitterShared(tanks))];
}
/** One tank's whole sheet. */
function aqSitterSections(tank) { return aqSitterSheetSections([tank]); }

function _aqSitterHeader(tanks) {
  tanks = Array.isArray(tanks) ? tanks : [tanks];
  const away = tanks.map(aqAway).find(Boolean);
  const title = tanks.length === 1 ? `${aqTankIcon(tanks[0])} ${tanks[0].name || 'My tank'}` : `🐠 ${tanks.length} tanks`;
  return { title, sub: away ? `Fish-sitter notes · until ${_aqDayTxt(away)}` : 'Fish-sitter notes' };
}

/** The sheet as plain text, for a message. */
function aqSitterText(tanks) {
  tanks = Array.isArray(tanks) ? tanks : [tanks];
  const h = _aqSitterHeader(tanks);
  return [`${h.title} — ${h.sub}`, '', ...aqSitterSheetSections(tanks).flatMap(sec => sec.head
    ? [`━━ ${sec.title} ━━`, '']
    : [`${sec.icon} ${sec.title}`, ...sec.lines.map(l => `• ${l}`), ''])]
    .join('\n').trim() + '\n\nThank you for looking after them! 🫧';
}

// ── The sheet (editor) ───────────────────────────────────────────
let _aqSitterIds = [];   // the tanks on the sheet

/** ids: the tanks to start with (from a tank: just that one). None given: every tank. */
function aqOpenSitterSheet(ids) {
  const all = AQ_STATE.tanks.map(t => t.id);
  _aqSitterIds = (ids && ids.length ? ids : all).filter(id => all.includes(id));
  _aqOpenSheet('aquarium-sitter', '📋 Fish-sitter sheet');
  aqRenderSitterSheet();
}
const _aqSitterTanks = () => AQ_STATE.tanks.filter(t => _aqSitterIds.includes(t.id));

function aqSitterPickTank(id) {
  _aqSitterIds = _aqSitterIds.includes(id) ? _aqSitterIds.filter(x => x !== id) : [..._aqSitterIds, id];
  aqRenderSitterSheet(true);
}

function aqRenderSitterSheet(force) {
  const el = document.getElementById('aq-sitter-sheet');
  if (!el) return;
  if (!force && el.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;   // don't reset what's being typed
  const tanks = _aqSitterTanks(), many = tanks.length > 1, sh = _aqSitterShared(tanks);
  const chip = (on, call, label) => `<button class="aq-chip${on ? ' active' : ''}" onclick="${call}">${aqEsc(label)}</button>`;
  const q = v => JSON.stringify(v).replace(/"/g, '&quot;');
  const tankPart = tank => {
    const s = _aqSitter(tank), id = tank.id, foods = aqFoods(tank), tasks = aqTaskList(tank).filter(t => !t.hidden);
    return `
    ${many ? `<div class="aq-sitter-tank">${aqEsc(aqTankIcon(tank))} ${aqEsc(tank.name || 'Tank')}</div>` : ''}
    <div class="aq-form-label">🍤 Feeding · ${aqFeedTarget(tank) === 2 ? 'twice a day' : 'once a day'}${tank.fastWeekday != null && tank.fastWeekday !== '' ? `, no food on ${AQ_DAYS[Number(tank.fastWeekday)]}s` : ''}</div>
    ${foods.length ? `<div class="aq-chips">${foods.map(f => chip(!s.foods || s.foods.includes(f), `aqSitterToggle('${id}', 'foods', ${q(f)})`, f)).join('')}</div>`
      : '<div class="aq-hint">Add your foods in My Fish Room ⚙ to list them here.</div>'}
    <input type="text" class="aq-sitter-in" placeholder="How much? In your words, e.g. one small pinch" value="${aqEsc(s.amount || '')}" onchange="aqSitterSet('${id}', 'amount', this.value)" aria-label="How much food${many ? ' for ' + aqEsc(tank.name) : ''}">
    <label class="aq-sitter-check"><input type="checkbox"${s.fish !== false ? ' checked' : ''} onchange="aqSitterSet('${id}', 'fish', this.checked)"> 🐟 List who lives here${(tank.fish || []).length ? '' : ' (none added yet)'}</label>
    ${tasks.length ? `<div class="aq-form-label">✅ Jobs for them to do</div><div class="aq-chips">${tasks.map(t => chip((s.jobs || []).includes(t.id), `aqSitterToggle('${id}', 'jobs', '${t.id}')`, `${t.icon || ''} ${t.label}`)).join('')}</div>` : ''}`;
  };
  el.innerHTML = `
    ${AQ_STATE.tanks.length > 1 ? `
    <div class="aq-form-label">Which tanks?</div>
    <div class="aq-chips aq-sitter-tanks">${AQ_STATE.tanks.map(t => chip(_aqSitterIds.includes(t.id), `aqSitterPickTank('${t.id}')`, `${aqTankIcon(t)} ${t.name || 'Tank'}`)).join('')}</div>` : ''}
    ${!tanks.length ? '<div class="aq-hint">Pick at least one tank to put on the sheet.</div>' : `
    <div class="aq-hint aq-sitter-intro">Made from your ${many ? 'tanks\'' : 'tank\'s'} setup plus your own notes. Check it over, then send it to whoever's looking after ${many ? 'them' : aqEsc(tanks[0].name || 'your tank')}.</div>
    ${tanks.map(tankPart).join('')}
    ${many ? '<div class="aq-sitter-tank">For the whole sheet</div>' : ''}
    <div class="aq-form-label">📝 Notes</div>
    <textarea class="aq-sitter-in" rows="4" placeholder="Anything they should know: where the food is, what's normal for your fish, what not to touch…" onchange="aqSitterSetShared('notes', this.value)">${aqEsc(sh.notes)}</textarea>
    <div class="aq-form-label">📞 Who to call</div>
    <div class="aq-row aq-sitter-contact">
      <input type="text" class="aq-sitter-in" placeholder="Name" value="${aqEsc(sh.contactName)}" onchange="aqSitterSetShared('contactName', this.value)" aria-label="Contact name">
      <input type="text" inputmode="tel" class="aq-sitter-in" placeholder="Phone" value="${aqEsc(sh.contactPhone)}" onchange="aqSitterSetShared('contactPhone', this.value)" aria-label="Contact phone">
    </div>
    <div class="aq-sitter-btns">
      <button class="aq-btn-primary" onclick="aqShareSitterText()">💬 Share as text</button>
      <button class="aq-btn-ghost" onclick="aqShareSitterPicture()">🖼 Share as picture</button>
    </div>`}`;
}

function aqSitterSet(tankId, key, value) {
  const tank = aqTankById(tankId); if (!tank) return Promise.resolve();
  return aqUpdateTank(tank.id, { [`sitter.${key}`]: typeof value === 'string' ? value.trim() : value });
}
/** Notes and contact go on every tank on the sheet. */
function aqSitterSetShared(key, value) {
  return Promise.all(_aqSitterTanks().map(t => aqSitterSet(t.id, key, value))).catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

/** Foods: null means "all of them", so a food added later is included too. */
function aqSitterToggle(tankId, key, value) {
  const tank = aqTankById(tankId); if (!tank) return;
  const s = _aqSitter(tank);
  let list = key === 'foods' ? (s.foods || [...aqFoods(tank)]) : [...(s.jobs || [])];
  list = list.includes(value) ? list.filter(v => v !== value) : [...list, value];
  if (key === 'foods' && aqFoods(tank).every(f => list.includes(f))) list = null;
  aqSitterSet(tankId, key, list).then(() => aqRenderSitterSheet());
}

/** Save whatever's still being typed before sharing. */
function _aqSitterFlush() {
  const a = document.activeElement;
  if (a && a.closest && a.closest('#aq-sitter-sheet') && a.onchange) { a.onchange(); a.blur(); }
}

const _aqSitterFileName = tanks => (tanks.length === 1 ? String(tanks[0].name || 'tank') : 'my-tanks')
  .replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'tank';
const _aqSitterShareTitle = tanks => `${tanks.length === 1 ? tanks[0].name || 'Tank' : 'My tanks'} — fish-sitter notes`;

async function aqShareSitterText() {
  _aqSitterFlush();
  await new Promise(r => setTimeout(r, 50));
  const tanks = _aqSitterTanks(); if (!tanks.length) return;
  const text = aqSitterText(tanks);
  if (navigator.share) {
    try { await navigator.share({ title: _aqSitterShareTitle(tanks), text }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(text); AQ_HOST.toast('📋 Copied — paste it into a message'); }
  catch (e) { AQ_HOST.toast('⚠️ Could not share from here'); }
}

// ── Picture ──────────────────────────────────────────────────────
function _aqSitterImg(src) {
  return new Promise(res => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
}

async function aqSitterCanvas(tanks) {
  tanks = Array.isArray(tanks) ? tanks : [tanks];
  const W = 1080, pad = 72, inner = W - pad * 2, secs = aqSitterSheetSections(tanks), h = _aqSitterHeader(tanks);
  const arts = {};
  await Promise.all(secs.flatMap(s => s.fish || []).map(async f => { if (f.art && !arts[f.art]) arts[f.art] = await _aqSitterImg(f.art); }));
  const font = (w, px) => `${w} ${px}px Inter, system-ui, sans-serif`;
  // Lay out once to measure, then draw
  const layout = ctx => {
    const ops = []; let y = 330;
    secs.forEach(sec => {
      if (sec.head) { ops.push({ k: 'head', y: y + 56, text: sec.title }); y += 96; return; }
      ops.push({ k: 'title', y: y + 46, text: `${sec.icon}  ${sec.title}` }); y += 76;
      const top = y;
      if (sec.fish) sec.fish.forEach(f => {
        ctx.font = font(600, 36);
        const lines = _aqWrap(ctx, f.text, inner - 220);
        const rowH = Math.max(96, lines.length * 48 + 24);
        ops.push({ k: 'fish', y, h: rowH, art: f.art, emoji: f.emoji, lines }); y += rowH + 10;
      });
      else sec.lines.forEach(l => {
        ctx.font = font(500, 36);
        _aqWrap(ctx, l, inner - 96).forEach((t, i) => { ops.push({ k: 'line', y: y + 46, text: t, bullet: i === 0 }); y += 50; });
        y += 8;
      });
      ops.push({ k: 'card', y: top - 10, h: y - top + 18 }); y += 44;
    });
    return { ops, H: y + 90 };
  };
  const probe = document.createElement('canvas').getContext('2d');
  const { ops, H } = layout(probe);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#F4F8FA'; ctx.fillRect(0, 0, W, H);
  const band = ctx.createLinearGradient(0, 0, W, 280);
  band.addColorStop(0, '#0E6B83'); band.addColorStop(1, '#2D5A9A');
  ctx.fillStyle = band; ctx.fillRect(0, 0, W, 280);
  ctx.fillStyle = '#fff'; ctx.font = font(800, 44); ctx.fillText(h.title, pad, 118);
  ctx.font = font(900, 64); ctx.fillText(h.sub.split(' · ')[0], pad, 200);
  if (h.sub.includes(' · ')) { ctx.font = font(600, 34); ctx.fillStyle = '#BFEAF5'; ctx.fillText(h.sub.split(' · ')[1], pad, 250); }
  ops.filter(o => o.k === 'card').forEach(o => { _aqRoundRect(ctx, pad - 24, o.y, inner + 48, o.h, 28); ctx.fillStyle = '#fff'; ctx.fill(); });
  ops.forEach(o => {
    if (o.k === 'head') { ctx.fillStyle = '#0E6B83'; ctx.font = font(900, 52); ctx.fillText(o.text, pad - 8, o.y); }
    else if (o.k === 'title') { ctx.fillStyle = '#1F3B47'; ctx.font = font(800, 40); ctx.fillText(o.text, pad - 8, o.y); }
    else if (o.k === 'line') {
      ctx.fillStyle = '#2B2B33'; ctx.font = font(500, 36);
      if (o.bullet) { ctx.beginPath(); ctx.arc(pad + 14, o.y - 12, 7, 0, Math.PI * 2); ctx.fillStyle = '#2D8FA8'; ctx.fill(); ctx.fillStyle = '#2B2B33'; }
      ctx.fillText(o.text, pad + 44, o.y);
    } else if (o.k === 'fish') {
      const img = o.art && arts[o.art];
      if (img) { const w = 160, hh = Math.min(o.h - 8, w * img.height / img.width); ctx.drawImage(img, pad, o.y + (o.h - hh) / 2, w, hh); }
      else { ctx.font = font(400, 60); ctx.fillText(o.emoji || '🐟', pad + 40, o.y + o.h / 2 + 20); }
      ctx.fillStyle = '#2B2B33'; ctx.font = font(600, 36);
      o.lines.forEach((t, i) => ctx.fillText(t, pad + 200, o.y + (o.h - o.lines.length * 48) / 2 + 38 + i * 48));
    }
  });
  ctx.fillStyle = '#6B7C85'; ctx.font = font(600, 32);
  ctx.fillText('Thank you for looking after them! 🫧', pad, H - 50);
  return c;
}

async function aqShareSitterPicture() {
  _aqSitterFlush();
  await new Promise(r => setTimeout(r, 50));
  const tanks = _aqSitterTanks(); if (!tanks.length) return;
  AQ_HOST.toast('🖼 Making the picture…');
  try {
    const c = await aqSitterCanvas(tanks);
    const blob = await new Promise(res => c.toBlob(res, 'image/png'));
    const how = await aqShareOrDownload(blob, `${_aqSitterFileName(tanks)}-sitter-notes.png`, _aqSitterShareTitle(tanks));
    if (how === 'downloaded') AQ_HOST.toast('🖼 Picture saved to your downloads');
  } catch (e) { console.warn('aqShareSitterPicture:', e); AQ_HOST.toast('⚠️ Could not make the picture'); }
}

aqOnUpdate(() => aqRenderSitterSheet());

Object.assign(window, { aqSitterSections, aqSitterTankSections, aqSitterSheetSections, aqSitterText, aqOpenSitterSheet, aqRenderSitterSheet,
  aqSitterPickTank, aqSitterSet, aqSitterSetShared, aqSitterToggle, aqShareSitterText, aqShareSitterPicture, aqSitterCanvas });
