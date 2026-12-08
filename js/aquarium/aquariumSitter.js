/**
 * Aquarium — Fish-sitter sheet
 * ─────────────────────────────
 * Care notes for whoever looks after the tank while you're away, made from what
 * the app already knows (feeding schedule, foods, who lives here, your tasks)
 * plus your own words. Nothing is suggested by the app: it only repeats your setup.
 * Shared as text (WhatsApp, Messages…) or as a picture.
 *
 *   tank.sitter = { amount, foods: [names] | null (all), jobs: [taskIds], fish: bool, notes, contactName, contactPhone }
 */

const AQ_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function _aqSitter(tank) { return (tank && tank.sitter) || {}; }

/** Everything the sheet says, in order: [{ icon, title, lines: [text], fish?: [{ text, art }] }] */
function aqSitterSections(tank) {
  const s = _aqSitter(tank), out = [];
  // Feeding
  const foods = (tank.foods || []).filter(f => !s.foods || s.foods.includes(f));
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
  if (s.notes && s.notes.trim()) out.push({ icon: '📝', title: 'Notes', lines: s.notes.trim().split('\n').filter(l => l.trim()) });
  const contact = [s.contactName, s.contactPhone].filter(Boolean).join(' · ');
  if (contact) out.push({ icon: '📞', title: 'If anything seems wrong', lines: [contact] });
  return out;
}

function _aqSitterHeader(tank) {
  const away = aqAway(tank);
  return { title: `${aqTankIcon(tank)} ${tank.name || 'My tank'}`, sub: away ? `Fish-sitter notes · until ${_aqDayTxt(away)}` : 'Fish-sitter notes' };
}

/** The sheet as plain text, for a message. */
function aqSitterText(tank) {
  const h = _aqSitterHeader(tank);
  return [`${h.title} — ${h.sub}`, '', ...aqSitterSections(tank).flatMap(sec => [`${sec.icon} ${sec.title}`, ...sec.lines.map(l => `• ${l}`), ''])]
    .join('\n').trim() + '\n\nThank you for looking after them! 🫧';
}

// ── The sheet (editor) ───────────────────────────────────────────
function aqOpenSitterSheet() {
  _aqOpenSheet('aquarium-sitter', '📋 Fish-sitter sheet');
  aqRenderSitterSheet();
}

function aqRenderSitterSheet() {
  const el = document.getElementById('aq-sitter-sheet'), tank = aqTankById(_aqOpenTankId);
  if (!el || !tank) return;
  if (el.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;   // don't reset what's being typed
  const s = _aqSitter(tank), id = tank.id;
  const foods = tank.foods || [], tasks = aqTaskList(tank).filter(t => !t.hidden);
  const chip = (on, call, label) => `<button class="aq-chip${on ? ' active' : ''}" onclick="${call}">${aqEsc(label)}</button>`;
  el.innerHTML = `
    <div class="aq-hint aq-sitter-intro">Made from your tank's setup plus your own notes. Check it over, then send it to whoever's looking after ${aqEsc(tank.name || 'your tank')}.</div>
    <div class="aq-form-label">🍤 Feeding · ${aqFeedTarget(tank) === 2 ? 'twice a day' : 'once a day'}${tank.fastWeekday != null && tank.fastWeekday !== '' ? `, no food on ${AQ_DAYS[Number(tank.fastWeekday)]}s` : ''}</div>
    ${foods.length ? `<div class="aq-chips">${foods.map(f => chip(!s.foods || s.foods.includes(f), `aqSitterToggle('foods', ${JSON.stringify(f).replace(/"/g, '&quot;')})`, f)).join('')}</div>`
      : '<div class="aq-hint">Add your foods in Setup → Feeding to list them here.</div>'}
    <input type="text" class="aq-sitter-in" placeholder="How much? In your words, e.g. one small pinch" value="${aqEsc(s.amount || '')}" onchange="aqSitterSet('amount', this.value)" aria-label="How much food">
    <label class="aq-sitter-check"><input type="checkbox"${s.fish !== false ? ' checked' : ''} onchange="aqSitterSet('fish', this.checked)"> 🐟 List who lives here${(tank.fish || []).length ? '' : ' (none added yet)'}</label>
    ${tasks.length ? `<div class="aq-form-label">✅ Jobs for them to do</div><div class="aq-chips">${tasks.map(t => chip((s.jobs || []).includes(t.id), `aqSitterToggle('jobs', '${t.id}')`, `${t.icon || ''} ${t.label}`)).join('')}</div>` : ''}
    <div class="aq-form-label">📝 Notes</div>
    <textarea class="aq-sitter-in" rows="4" placeholder="Anything they should know: where the food is, what's normal for your fish, what not to touch…" onchange="aqSitterSet('notes', this.value)">${aqEsc(s.notes || '')}</textarea>
    <div class="aq-form-label">📞 Who to call</div>
    <div class="aq-row aq-sitter-contact">
      <input type="text" class="aq-sitter-in" placeholder="Name" value="${aqEsc(s.contactName || '')}" onchange="aqSitterSet('contactName', this.value)" aria-label="Contact name">
      <input type="text" inputmode="tel" class="aq-sitter-in" placeholder="Phone" value="${aqEsc(s.contactPhone || '')}" onchange="aqSitterSet('contactPhone', this.value)" aria-label="Contact phone">
    </div>
    <div class="aq-sitter-btns">
      <button class="aq-btn-primary" onclick="aqShareSitterText()">💬 Share as text</button>
      <button class="aq-btn-ghost" onclick="aqShareSitterPicture()">🖼 Share as picture</button>
    </div>`;
}

function aqSitterSet(key, value) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return Promise.resolve();
  return aqUpdateTank(tank.id, { [`sitter.${key}`]: typeof value === 'string' ? value.trim() : value });
}

/** Foods: null means "all of them", so a food added later is included too. */
function aqSitterToggle(key, value) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const s = _aqSitter(tank);
  let list = key === 'foods' ? (s.foods || [...(tank.foods || [])]) : [...(s.jobs || [])];
  list = list.includes(value) ? list.filter(v => v !== value) : [...list, value];
  if (key === 'foods' && (tank.foods || []).every(f => list.includes(f))) list = null;
  aqSitterSet(key, list).then(() => aqRenderSitterSheet());
}

/** Save whatever's still being typed before sharing. */
function _aqSitterFlush() {
  const a = document.activeElement;
  if (a && a.closest && a.closest('#aq-sitter-sheet') && a.onchange) { a.onchange(); a.blur(); }
}

async function aqShareSitterText() {
  _aqSitterFlush();
  await new Promise(r => setTimeout(r, 50));
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const text = aqSitterText(tank);
  if (navigator.share) {
    try { await navigator.share({ title: `${tank.name || 'Tank'} — fish-sitter notes`, text }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(text); AQ_HOST.toast('📋 Copied — paste it into a message'); }
  catch (e) { AQ_HOST.toast('⚠️ Could not share from here'); }
}

// ── Picture ──────────────────────────────────────────────────────
function _aqSitterImg(src) {
  return new Promise(res => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
}

async function aqSitterCanvas(tank) {
  const W = 1080, pad = 72, inner = W - pad * 2, secs = aqSitterSections(tank), h = _aqSitterHeader(tank);
  const arts = {};
  await Promise.all(secs.flatMap(s => s.fish || []).map(async f => { if (f.art && !arts[f.art]) arts[f.art] = await _aqSitterImg(f.art); }));
  const font = (w, px) => `${w} ${px}px Inter, system-ui, sans-serif`;
  // Lay out once to measure, then draw
  const layout = ctx => {
    const ops = []; let y = 330;
    secs.forEach(sec => {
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
    if (o.k === 'title') { ctx.fillStyle = '#1F3B47'; ctx.font = font(800, 40); ctx.fillText(o.text, pad - 8, o.y); }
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
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  AQ_HOST.toast('🖼 Making the picture…');
  try {
    const c = await aqSitterCanvas(tank);
    const blob = await new Promise(res => c.toBlob(res, 'image/png'));
    const name = `${String(tank.name || 'tank').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'tank'}-sitter-notes.png`;
    const how = await aqShareOrDownload(blob, name, `${tank.name || 'Tank'} — fish-sitter notes`);
    if (how === 'downloaded') AQ_HOST.toast('🖼 Picture saved to your downloads');
  } catch (e) { console.warn('aqShareSitterPicture:', e); AQ_HOST.toast('⚠️ Could not make the picture'); }
}

aqOnUpdate(() => aqRenderSitterSheet());

Object.assign(window, { aqSitterSections, aqSitterText, aqOpenSitterSheet, aqRenderSitterSheet, aqSitterSet, aqSitterToggle,
  aqShareSitterText, aqShareSitterPicture, aqSitterCanvas });
