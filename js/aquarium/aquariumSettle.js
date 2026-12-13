/**
 * Aquarium — Settling in new arrivals
 * ────────────────────────────────────
 * A step-by-step timer for bringing new fish, shrimp or snails home. Pick a
 * suggested routine (common hobby practice, editable) or your own, start it,
 * and the app counts each step down and nudges you when it's time for the next.
 * Your own routines are saved on the tank (tank.settleRoutines = [{ name, steps }]).
 *
 * A routine's steps: [{ text, min, times }]: min = minutes to wait (0 = no timer),
 * times = how many times the step repeats (e.g. add a cup of water ×4, 5 min apart).
 *
 * The run in progress lives on this device (local 'settle:run') so it survives
 * closing the sheet or the app, and shows as a banner on the Tank tab.
 */

const AQ_SETTLE_ROUTINES = [
  { id: 'fish', icon: '🐟', name: 'Most fish', how: 'Float, then mix in tank water', steps: [
    { text: 'Turn the tank light off', min: 0 },
    { text: 'Float the sealed bag in the tank', min: 15 },
    { text: 'Open the bag and add a small cup of tank water', min: 5, times: 4 },
    { text: 'Net the fish into the tank. Don\'t pour the bag water in', min: 0 },
    { text: 'Leave the light off for the rest of the day', min: 0 },
  ] },
  { id: 'sensitive', icon: '🐌', name: 'Sensitive fish and snails', how: 'Slow drip, about an hour', steps: [
    { text: 'Turn the tank light off', min: 0 },
    { text: 'Float the sealed bag in the tank', min: 15 },
    { text: 'Tip them and their water into a clean container', min: 0 },
    { text: 'Drip tank water in slowly (about 2–3 drops a second) until the water has roughly doubled', min: 60 },
    { text: 'Move them into the tank with a net or cup. Don\'t add the container water', min: 0 },
  ] },
  { id: 'shrimp', icon: '🦐', name: 'Shrimp', how: 'Cherry, Amano and similar · slow drip, 1½ hours', steps: [
    { text: 'Float the sealed bag in the tank', min: 20 },
    { text: 'Tip them and their water into a clean container', min: 0 },
    { text: 'Drip tank water in slowly (about 1–2 drops a second) until the water has roughly tripled', min: 90 },
    { text: 'Move them into the tank with a net or cup. Don\'t add the container water', min: 0 },
  ] },
  { id: 'caridina', icon: '💎', name: 'Crystal and bee shrimp', how: 'Caridina · very slow drip, 2½ hours or more', steps: [
    { text: 'Float the sealed bag in the tank', min: 20 },
    { text: 'Tip them and their water into a clean container', min: 0 },
    { text: 'Drip tank water in very slowly (about 1 drop a second) until the water has roughly tripled. Go longer if your water is very different from theirs', min: 150 },
    { text: 'Move them into the tank with a net or cup. Don\'t add the container water', min: 0 },
  ] },
];

/** The suggested routine for a species: Caridina shrimp, other shrimp, snails and delicate fish, or most fish. */
function aqSettleRoutineFor(name) {
  const n = String(name || '').toLowerCase(), sp = aqMatchSpecies(name), info = sp && typeof aqFishInfo === 'function' ? aqFishInfo(sp) : null;
  if (/caridina|crystal|bee shrimp|taiwan|pinto|tiger shrimp|king kong|sulawesi/.test(n) || (sp && sp[0] === 'Crystal red shrimp')) return 'caridina';
  if (/shrimp/.test(n) || (info && info.flags.includes('i'))) return 'shrimp';
  if (/snail|otocinclus|\boto\b/.test(n) || (info && info.flags.includes('z')) || (sp && sp[0] === 'Otocinclus')) return 'sensitive';
  return 'fish';
}
/** For several arrivals at once, the gentlest routine any of them needs. */
function aqSettleSuggest(names) {
  const order = ['fish', 'sensitive', 'shrimp', 'caridina'];
  return (names || []).map(aqSettleRoutineFor).reduce((a, b) => order.indexOf(b) > order.indexOf(a) ? b : a, (names || []).length ? 'fish' : null);
}

/**
 * After fish are added from the guide: offer the settling-in timer, opened on the
 * routine suggested for that species. Asked once; "Not now" leaves it.
 */
async function aqOfferSettle(tankId, name, qty) {
  if (aqSettleRun()) return;
  const kind = aqSettleRoutineFor(name), r = AQ_SETTLE_ROUTINES.find(x => x.id === kind);
  if (!r) return;
  const them = qty > 1 ? 'them' : 'it';
  const ok = await AQ_HOST.confirm(
    `Bringing ${them} home today? The settling-in timer can walk you through it step by step. For ${name}, a common routine is "${r.name}" (${aqSettleTimeTxt(aqSettleMinutes(r.steps))}). You can change any step.`,
    { title: 'Settle them in?', confirmLabel: 'Settle them in', cancelLabel: 'Not now' });
  if (!ok) return;
  if (typeof _aqGuideOpen !== 'undefined' && _aqGuideOpen) aqCloseGuide();
  if (_aqOpenTankId !== tankId) aqOpenTank(tankId);
  _aqSettleWho = [name];
  aqOpenSettle();
  aqSettleOpenRoutine(kind);
}

function aqSettleMinutes(steps) { return (steps || []).reduce((m, s) => m + (Number(s.min) || 0) * Math.max(1, Number(s.times) || 1), 0); }
function aqSettleTimeTxt(min) {
  if (!min) return 'no timers';
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}

// ── Running a routine (on this device) ───────────────────────────
function aqSettleRun() {
  try { const r = JSON.parse(AQ_HOST.local.get('settle:run') || 'null'); return r && r.steps ? r : null; } catch (e) { return null; }
}
function _aqSettleSave(run) { AQ_HOST.local.set('settle:run', run ? JSON.stringify(run) : ''); _aqSettleTick(); }

function _aqSettleStartStep(run) {
  const s = run.steps[run.i];
  run.endsAt = s && Number(s.min) > 0 ? Date.now() + Number(s.min) * 60000 : null;
  run.alerted = false;
}

function aqSettleStart(tankId, name, steps, who) {
  const run = { tankId, name, who: who || [], steps: steps.map(s => ({ text: s.text, min: Number(s.min) || 0, times: Math.max(1, Number(s.times) || 1) })), i: 0, rep: 1, startedAt: Date.now() };
  _aqSettleStartStep(run);
  _aqSettleSave(run);
  _aqSettleView = 'run'; aqRenderSettle();
  _aqSettleWake();
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
}

/** On to the next repeat or step. */
function aqSettleNext() {
  const run = aqSettleRun(); if (!run) return;
  const s = run.steps[run.i];
  if (s && run.rep < (s.times || 1)) run.rep++;
  else { run.i++; run.rep = 1; }
  if (run.i >= run.steps.length) { run.done = true; run.endsAt = null; }
  else _aqSettleStartStep(run);
  _aqSettleSave(run);
  aqRenderSettle(); _aqSettleRefreshTank();
}

function aqSettleAddMinute() {
  const run = aqSettleRun(); if (!run) return;
  run.endsAt = Math.max(Date.now(), run.endsAt || Date.now()) + 60000; run.alerted = false;
  _aqSettleSave(run); aqRenderSettle();
}

async function aqSettleStop() {
  const run = aqSettleRun(); if (!run) return;
  if (!run.done && !(await AQ_HOST.confirm('Stop the settling-in timer?', { title: 'Stop timer', confirmLabel: 'Stop' }))) return;
  _aqSettleSave(null); _aqSettleView = 'pick';
  aqRenderSettle(); _aqSettleRefreshTank();
}

/** Finished: note it in History. */
function aqSettleLog() {
  const run = aqSettleRun(); if (!run) return;
  const who = run.who.length ? run.who.join(', ') : 'new arrivals';
  aqLogActivity(run.tankId, { kind: 'settle', icon: '🫧', label: `Settled in ${who}`, routine: run.name, minutes: Math.round((Date.now() - run.startedAt) / 60000) })
    .then(() => AQ_HOST.toast('Logged in History'), () => AQ_HOST.toast('⚠️ Could not save'));
  _aqSettleSave(null); _aqSettleView = 'pick';
  AQ_HOST.closeSheet && AQ_HOST.closeSheet();
  _aqSettleRefreshTank();
}

// Keep the screen on while a step is counting down; a nudge when a timer ends
let _aqSettleLock = null, _aqSettleTimer = null;
async function _aqSettleWake() {
  if (!aqSettleRun() || document.visibilityState !== 'visible' || !navigator.wakeLock || _aqSettleLock) return;
  try { _aqSettleLock = await navigator.wakeLock.request('screen'); _aqSettleLock.addEventListener('release', () => { _aqSettleLock = null; }); } catch (e) { /* not allowed */ }
}
document.addEventListener('visibilitychange', () => { _aqSettleWake(); _aqSettleTick(); });

function _aqSettleBeep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
    const a = new Ctx();
    [0, 0.25, 0.5].forEach(t => {
      const o = a.createOscillator(), g = a.createGain();
      o.frequency.value = 880; g.gain.setValueAtTime(0.0001, a.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, a.currentTime + t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t + 0.18);
      o.connect(g).connect(a.destination); o.start(a.currentTime + t); o.stop(a.currentTime + t + 0.2);
    });
    setTimeout(() => a.close(), 1200);
  } catch (e) { /* no sound here */ }
}

function _aqSettleLeftTxt(run) {
  const ms = Math.max(0, (run.endsAt || 0) - Date.now()), s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Once a second while a timer runs: update the countdowns on screen, alert when one ends. */
function _aqSettleTick() {
  const run = aqSettleRun();
  if (!run || run.done || !run.endsAt) { clearInterval(_aqSettleTimer); _aqSettleTimer = null; }
  else if (!_aqSettleTimer) _aqSettleTimer = setInterval(_aqSettleTick, 1000);
  if (!run) return;
  document.querySelectorAll('[data-settle-left]').forEach(el => { el.textContent = run.endsAt ? _aqSettleLeftTxt(run) : ''; });
  const ring = document.querySelector('.aq-settle-ring');
  if (ring && run.endsAt) {
    const s = run.steps[run.i], total = (Number(s && s.min) || 1) * 60000;
    ring.style.setProperty('--p', Math.min(1, Math.max(0, 1 - (run.endsAt - Date.now()) / total)).toFixed(3));
  }
  if (run.endsAt && Date.now() >= run.endsAt && !run.alerted) {
    run.alerted = true; AQ_HOST.local.set('settle:run', JSON.stringify(run));
    const nextTxt = _aqSettleNextTxt(run);
    if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
    _aqSettleBeep();
    AQ_HOST.toast('⏰ Time\'s up: on to the next step');
    if (document.visibilityState !== 'visible' && 'Notification' in window && Notification.permission === 'granted') {
      try { new Notification('⏰ Settling in: time for the next step', { body: nextTxt, tag: 'aq-settle' }); } catch (e) { /* not from here */ }
    }
    aqRenderSettle(); _aqSettleRefreshTank();
  }
}

function _aqSettleNextTxt(run) {
  const s = run.steps[run.i];
  if (s && run.rep < (s.times || 1)) return `${s.text} (${run.rep + 1} of ${s.times})`;
  const n = run.steps[run.i + 1];
  return n ? n.text : 'All done';
}

function _aqSettleRefreshTank() { if (typeof aqRenderTank === 'function' && document.getElementById('aq-tank-body')) aqRenderTank(); }

// ── The sheet ────────────────────────────────────────────────────
let _aqSettleView = 'pick';      // 'pick' | 'edit' | 'run'
let _aqSettleWho = [];           // arrivals picked
let _aqSettleDraft = null;       // { name, steps, own: index|null }

function aqOpenSettle() {
  _aqOpenSheet('aquarium-settle', 'Guided acclimation');
  _aqSettleView = aqSettleRun() ? 'run' : 'pick';
  aqRenderSettle();
}

function _aqSettleArrivals(tank) {
  const names = [...(tank.wishlist || []).map(w => w.name), ...(tank.fish || []).map(f => f.name)];
  return [...new Set(names.filter(Boolean))];
}

function aqSettleToggleWho(i) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const n = _aqSettleArrivals(tank)[i]; if (!n) return;
  _aqSettleWho = _aqSettleWho.includes(n) ? _aqSettleWho.filter(x => x !== n) : [..._aqSettleWho, n];
  aqRenderSettle();
}

function aqSettleOpenRoutine(kind, i) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const r = kind === 'own' ? (tank.settleRoutines || [])[i] : AQ_SETTLE_ROUTINES.find(x => x.id === kind);
  if (!r) return;
  _aqSettleDraft = { name: r.name, steps: r.steps.map(s => ({ text: s.text, min: s.min || 0, times: s.times || 1 })), own: kind === 'own' ? i : null };
  _aqSettleView = 'edit'; aqRenderSettle();
}
function aqSettleNewRoutine() {
  _aqSettleDraft = { name: '', steps: [{ text: '', min: 0, times: 1 }], own: null };
  _aqSettleView = 'edit'; aqRenderSettle();
}
function aqSettleBack() { _aqSettleView = 'pick'; aqRenderSettle(); }

/** Read the editor's fields back into the draft. */
function _aqSettleReadDraft() {
  const d = _aqSettleDraft, el = document.getElementById('aq-settle-sheet'); if (!d || !el) return d;
  const nameIn = el.querySelector('.aq-settle-name'); if (nameIn) d.name = nameIn.value.trim();
  d.steps = [...el.querySelectorAll('.aq-settle-step')].map(row => ({
    text: row.querySelector('.aq-settle-text').value.trim(),
    min: Math.max(0, Math.round(Number(row.querySelector('.aq-settle-min').value) || 0)),
    times: Math.max(1, Math.round(Number(row.querySelector('.aq-settle-times').value) || 1)),
  }));
  return d;
}
function aqSettleAddStep() { _aqSettleReadDraft(); _aqSettleDraft.steps.push({ text: '', min: 0, times: 1 }); aqRenderSettle(); }
function aqSettleRemoveStep(i) { _aqSettleReadDraft(); _aqSettleDraft.steps.splice(i, 1); aqRenderSettle(); }
function aqSettleMoveStep(i, by) {
  _aqSettleReadDraft(); const st = _aqSettleDraft.steps, j = i + by;
  if (j < 0 || j >= st.length) return;
  [st[i], st[j]] = [st[j], st[i]]; aqRenderSettle();
}

async function aqSettleSaveRoutine() {
  const tank = aqTankById(_aqOpenTankId), d = _aqSettleReadDraft(); if (!tank || !d) return;
  const steps = d.steps.filter(s => s.text);
  if (!steps.length) { AQ_HOST.toast('Add at least one step'); return; }
  const list = [...(tank.settleRoutines || [])], item = { name: d.name || 'My routine', steps };
  if (d.own != null) list[d.own] = item; else { list.push(item); d.own = list.length - 1; }
  await aqUpdateTank(tank.id, { settleRoutines: list });
  AQ_HOST.toast(`Saved "${item.name}" for ${tank.name || 'this tank'}`);
  aqRenderSettle();
}
async function aqSettleDeleteRoutine() {
  const tank = aqTankById(_aqOpenTankId), d = _aqSettleDraft; if (!tank || !d || d.own == null) return;
  if (!(await AQ_HOST.confirm(`Delete "${d.name}"?`, { title: 'Delete routine', confirmLabel: 'Delete' }))) return;
  await aqUpdateTank(tank.id, { settleRoutines: (tank.settleRoutines || []).filter((_, j) => j !== d.own) });
  _aqSettleView = 'pick'; aqRenderSettle();
}
function aqSettleStartDraft() {
  const tank = aqTankById(_aqOpenTankId), d = _aqSettleReadDraft(); if (!tank || !d) return;
  const steps = d.steps.filter(s => s.text);
  if (!steps.length) { AQ_HOST.toast('Add at least one step'); return; }
  aqSettleStart(tank.id, d.name || 'Settling in', steps, _aqSettleWho);
}

function aqRenderSettle() {
  const el = document.getElementById('aq-settle-sheet'), tank = aqTankById(_aqOpenTankId);
  if (!el || !tank) return;
  if (_aqSettleView === 'edit' && el.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName) && el.querySelector('.aq-settle-step')) return;
  const run = aqSettleRun();
  if (run && _aqSettleView !== 'run') _aqSettleView = 'run';
  if (_aqSettleView === 'run' && run) { el.innerHTML = _aqSettleRunHtml(run); _aqSettleTick(); return; }
  if (_aqSettleView === 'edit' && _aqSettleDraft) { el.innerHTML = _aqSettleEditHtml(tank, _aqSettleDraft); return; }
  el.innerHTML = _aqSettlePickHtml(tank);
}

function _aqSettlePickHtml(tank) {
  const arrivals = _aqSettleArrivals(tank);
  _aqSettleWho = _aqSettleWho.filter(n => arrivals.includes(n));
  const sug = aqSettleSuggest(_aqSettleWho);
  const card = (onclick, icon, name, how, steps, tag) => `
    <button class="aq-settle-card${tag ? ' aq-settle-sug' : ''}" onclick="${onclick}">
      <span class="aq-settle-card-icon">${icon}</span>
      <span class="aq-settle-card-text"><b>${aqEsc(name)}</b><span>${aqEsc(how)}</span><span class="aq-settle-card-time">${steps.length} step${steps.length === 1 ? '' : 's'} · ${aqSettleTimeTxt(aqSettleMinutes(steps))}</span></span>
      ${tag ? `<span class="aq-settle-tag">${tag}</span>` : '<span class="aq-health-go">›</span>'}
    </button>`;
  const own = tank.settleRoutines || [];
  return `
    <div class="aq-form-label">Who's arriving?</div>
    ${arrivals.length ? `<div class="aq-chips">${arrivals.map((n, i) => `<button class="aq-chip${_aqSettleWho.includes(n) ? ' active' : ''}" onclick="aqSettleToggleWho(${i})">${aqEsc(n)}</button>`).join('')}</div>`
      : '<div class="aq-hint">Your fish and wishlist show here to pick from. You can still start a routine without picking.</div>'}
    ${own.length ? `<div class="aq-form-label">Your routines</div>${own.map((r, i) => card(`aqSettleOpenRoutine('own', ${i})`, '⭐', r.name, 'Saved for this tank', r.steps)).join('')}` : ''}
    <div class="aq-form-label">Suggested routines</div>
    ${AQ_SETTLE_ROUTINES.map(r => card(`aqSettleOpenRoutine('${r.id}')`, r.icon, r.name, r.how, r.steps, sug === r.id ? 'Suggested' : '')).join('')}
    <button class="aq-btn-ghost aq-wide-btn" onclick="aqSettleNewRoutine()">＋ Make your own routine</button>
    <div class="aq-hint aq-settle-note">These are common routines from the fishkeeping hobby, not rules. If your shop or breeder gave you instructions, follow theirs. You can change any step before you start.</div>`;
}

function _aqSettleEditHtml(tank, d) {
  return `
    <button class="aq-link aq-settle-back" onclick="aqSettleBack()">‹ Routines</button>
    <input type="text" class="aq-settle-name" placeholder="Routine name" value="${aqEsc(d.name)}" aria-label="Routine name">
    <div class="aq-form-label">Steps</div>
    ${d.steps.map((s, i) => `
      <div class="aq-settle-step">
        <span class="aq-settle-num">${i + 1}</span>
        <div class="aq-settle-step-body">
          <textarea class="aq-settle-text" rows="${Math.min(5, Math.max(2, Math.ceil((s.text || '').length / 34)))}" placeholder="What to do" aria-label="Step ${i + 1}">${aqEsc(s.text)}</textarea>
          <div class="aq-settle-step-opts">
            <label>Wait <input type="number" class="aq-settle-min" min="0" max="600" inputmode="numeric" value="${s.min || 0}" aria-label="Minutes for step ${i + 1}"> min</label>
            <label>× <input type="number" class="aq-settle-times" min="1" max="20" inputmode="numeric" value="${s.times || 1}" aria-label="Times for step ${i + 1}"></label>
            <span class="aq-settle-step-tools">
              <button onclick="aqSettleMoveStep(${i}, -1)" aria-label="Move up"${i ? '' : ' disabled'}>↑</button>
              <button onclick="aqSettleMoveStep(${i}, 1)" aria-label="Move down"${i < d.steps.length - 1 ? '' : ' disabled'}>↓</button>
              <button onclick="aqSettleRemoveStep(${i})" aria-label="Remove step">✕</button>
            </span>
          </div>
        </div>
      </div>`).join('')}
    <button class="aq-btn-ghost aq-wide-btn" onclick="aqSettleAddStep()">＋ Add a step</button>
    <div class="aq-hint">Wait 0 means no timer: you tap Done when it's done. × repeats the step, e.g. a cup of water 4 times, 5 minutes apart.</div>
    <div class="aq-settle-actions">
      <button class="aq-btn-primary" onclick="aqSettleStartDraft()">▶ Start · ${aqSettleTimeTxt(aqSettleMinutes(d.steps))}</button>
      <button class="aq-btn-ghost" onclick="aqSettleSaveRoutine()">${d.own != null ? 'Save changes' : 'Save as my routine'}</button>
      ${d.own != null ? '<button class="aq-btn-ghost aq-btn-danger" onclick="aqSettleDeleteRoutine()">Delete routine</button>' : ''}
    </div>`;
}

function _aqSettleRunHtml(run) {
  if (run.done) return `
    <div class="aq-settle-done">
      <div class="aq-settle-done-icon">🎉</div>
      <div class="aq-settle-done-title">All settled in!</div>
      <div class="aq-hint">${aqEsc(run.who.length ? run.who.join(', ') : 'Your new arrivals')} · ${(m => m < 1 ? 'under a minute' : aqSettleTimeTxt(m))(Math.round((Date.now() - run.startedAt) / 60000))}</div>
      <button class="aq-btn-primary aq-wide-btn" onclick="aqSettleLog()">Log it in the journal</button>
      <button class="aq-btn-ghost aq-wide-btn" onclick="aqSettleStop()">Close without logging</button>
    </div>`;
  const s = run.steps[run.i], up = run.endsAt && Date.now() >= run.endsAt;
  return `
    <div class="aq-settle-run">
      <div class="aq-settle-progress">${run.steps.map((_, i) => `<i class="${i < run.i ? 'done' : i === run.i ? 'now' : ''}"></i>`).join('')}</div>
      <div class="aq-hint">${aqEsc(run.name)} · step ${run.i + 1} of ${run.steps.length}${s.times > 1 ? ` · ${run.rep} of ${s.times}` : ''}</div>
      <div class="aq-settle-now">${aqEsc(s.text)}</div>
      ${run.endsAt ? `
        <div class="aq-settle-ring${up ? ' up' : ''}" style="--p:0"><span data-settle-left>${_aqSettleLeftTxt(run)}</span></div>
        ${up ? '<div class="aq-settle-up">⏰ Time\'s up</div>' : '<button class="aq-link aq-settle-more" onclick="aqSettleAddMinute()">+1 minute</button>'}` : ''}
      <button class="aq-btn-primary aq-wide-btn" onclick="aqSettleNext()">${run.endsAt && !up ? 'Skip ahead' : 'Done'} · next</button>
      <div class="aq-settle-next">Next: ${aqEsc(_aqSettleNextTxt(run))}</div>
      <button class="aq-btn-ghost aq-wide-btn" onclick="aqSettleStop()">Stop</button>
    </div>`;
}

/** Tank tab banner while settling in (on any tank's page, for the tank it's for). */
function aqSettleBannerHtml(tank) {
  const run = aqSettleRun();
  if (!run || run.tankId !== tank.id) return '';
  const s = run.steps[run.i];
  const text = run.done ? '<b>All settled in!</b> Tap to log it' : run.endsAt && Date.now() < run.endsAt
    ? `<b>Settling in</b> · ${aqEsc(s.text)} · <span data-settle-left>${_aqSettleLeftTxt(run)}</span>`
    : `<b>Settling in</b> · next: ${aqEsc(s ? s.text : '')}`;
  return `
    <div class="aq-nudge aq-settle-banner" onclick="aqOpenSettle()" role="button">
      <span class="aq-nudge-icon">${aqIcon('bubbles')}</span><span class="aq-nudge-text">${text}</span><span class="aq-health-go">›</span>
    </div>`;
}

/** The Residents tab card. */
function aqSettleCardHtml(tank) {
  const run = aqSettleRun();
  if (!(run && run.tankId === tank.id)) return `
    <button class="aq-settle-link" onclick="aqOpenSettle()">Bringing new fish home? <span>Guided acclimation ›</span></button>`;
  return `
    <button class="aq-settle-entry" onclick="aqOpenSettle()">
      <span class="aq-nudge-icon">${aqIcon('bubbles')}</span>
      <span class="aq-nudge-text"><b>Settling in new arrivals</b><span>${run && run.tankId === tank.id ? 'A timer is running · tap to see it' : 'A step-by-step timer for bringing fish, shrimp or snails home'}</span></span>
      <span class="aq-health-go">›</span>
    </button>`;
}

aqOnUpdate(() => { if (_aqSettleView !== 'run') aqRenderSettle(); });
if (aqSettleRun()) setTimeout(_aqSettleTick, 0);

Object.assign(window, { AQ_SETTLE_ROUTINES, aqOfferSettle, aqSettleRoutineFor, aqSettleSuggest, aqSettleMinutes, aqSettleTimeTxt, aqSettleRun,
  aqSettleStart, aqSettleNext, aqSettleAddMinute, aqSettleStop, aqSettleLog, aqOpenSettle, aqSettleToggleWho, aqSettleOpenRoutine,
  aqSettleNewRoutine, aqSettleBack, aqSettleAddStep, aqSettleRemoveStep, aqSettleMoveStep, aqSettleSaveRoutine, aqSettleDeleteRoutine,
  aqSettleStartDraft, aqRenderSettle, aqSettleBannerHtml, aqSettleCardHtml });
