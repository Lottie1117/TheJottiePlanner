/**
 * Aquarium — Tank layout
 * ───────────────────────
 * The four sections of a tank, plus its setup page:
 *
 *   Tank       the living tank, water health, one nudge, and today's tasks as buttons
 *   Residents  fish, plants, the guide and the hall of fame
 *   Water      readings, chart, ideal ranges, water changes, dosing, tap water, cycle
 *   History    one timeline of everything done to the tank, with filters
 *   ⚙ Setup    tank details, look, feeding, task schedules, equipment, notes, settings
 *
 * Doing a task on the Tank tab plays a short animation in the living tank,
 * every time. Both the animations and the living tank can
 * be switched off (per device) under Setup → Settings.
 */

const AQ_TANK_TABS = [['tank', 'Tank'], ['residents', 'Residents'], ['water', 'Water'], ['history', 'Journal']];
// Older links (dashboard, notifications) still use the old tab names
const AQ_TAB_ALIASES = { overview: 'tank', care: 'tank', details: 'water' };

// ── Settings (this device) ───────────────────────────────────────
function aqAnimOn() { return AQ_HOST.local.get('anim') !== 'off'; }
function aqSceneOn() { return AQ_HOST.local.get('scene') !== 'off'; }
function aqSetUnit(key, v) {
  AQ_HOST.local.set(key, v);
  aqRenderTank(); if (typeof aqRenderList === 'function') aqRenderList();
  if (typeof aqRenderDashWidget === 'function') aqRenderDashWidget();
}
function aqSetSetting(key, on) {
  AQ_HOST.local.set(key, on ? 'on' : 'off');
  aqRenderTank(); if (typeof aqRenderList === 'function') aqRenderList();
  if (typeof aqRenderDashWidget === 'function') aqRenderDashWidget();
}

// ── Tank tab ─────────────────────────────────────────────────────
const AQ_ACTION_ANIM = { waterChange: 'waterChange', waterTest: 'test', gravel: 'gravel', glass: 'glass', filter: 'filter', plants: 'plants', marimo: 'marimo' };

// ── Tank tab ─────────────────────────────────────────────────────
// Calm by default: the tank first, one note at a time, only today's jobs,
// and everything else folded into "Coming up". Words never count days late.

/** A task ticked off today (a fresh start doesn't count as done). */
function aqDoneToday(t) { return !!t && _aqIsToday(t.lastDone) && t.lastDoneBy !== 'fresh'; }

/** Days a task has been waiting since it fell due (0 when not due). */
function aqDaysWaiting(t) {
  const s = aqTaskStatus(t);
  return s.state === 'due' && s.dueAt ? Math.max(0, Math.floor((Date.now() - s.dueAt) / 86400000)) : 0;
}

/** Gentle words for a task tile: never "overdue" or a count of days late. */
function aqTaskWord(t) {
  if (aqDoneToday(t)) return 'Done ✓';
  const s = aqTaskStatus(t);
  if (s.state === 'unscheduled') return t.lastDone && t.lastDoneBy !== 'fresh' ? `Last done ${aqDaysAgo(t.lastDone)}` : 'Whenever suits';
  if (s.state === 'due') {
    if (!t.lastDone) return 'Whenever suits';
    const w = aqDaysWaiting(t);
    return w < 2 ? 'Today' : w < 7 ? 'Been a little while' : 'Been a while';
  }
  if (s.state === 'soon') return 'Tomorrow';
  return s.daysLeft <= 6 ? `On ${new Date(s.dueAt).toLocaleDateString('en-GB', { weekday: 'long' })}` : `In ${s.daysLeft} days`;
}

/** Tasks that have built up: due and waiting a day or more. */
function aqBuiltUp(tank) { return aqCareTasks(tank).filter(t => t.lastDone && aqDaysWaiting(t) >= 1); }

/** "Welcome back" shows when 3+ jobs have built up (and not waved away this week). */
function aqWelcomeBackDue(tank) {
  if (!tank || aqAway(tank) || aqBuiltUp(tank).length < 3) return false;
  const seen = Number(AQ_HOST.local.get('welcome:' + tank.id)) || 0;
  return Date.now() - seen > 7 * 86400000;
}

/** Start fresh: every job that has built up starts its timer again from today. History is untouched. */
async function aqStartFresh() {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const list = aqBuiltUp(tank);
  const before = list.map(t => ({ id: t.id, lastDone: t.lastDone || null, lastDoneBy: t.lastDoneBy || null }));
  const patch = {};
  list.forEach(t => { patch[`tasks.${t.id}.lastDone`] = _aqNow(); patch[`tasks.${t.id}.lastDoneBy`] = 'fresh'; });
  if (list.length) await aqUpdateTank(tank.id, patch);
  AQ_HOST.toast('Fresh start. Every job counts from today', { label: 'Undo', onClick: () => {
    const back = {};
    before.forEach(t => { back[`tasks.${t.id}.lastDone`] = t.lastDone; back[`tasks.${t.id}.lastDoneBy`] = t.lastDoneBy; });
    aqUpdateTank(tank.id, back);
  } });
}

function aqWelcomeLater() { AQ_HOST.local.set('welcome:' + _aqOpenTankId, String(Date.now())); aqRenderTank(); }

let _aqUpOpen = false;
function aqToggleComingUp() { _aqUpOpen = !_aqUpOpen; aqRenderTank(); }

/** Everything that wants a word, most important first. Only the first shows until you ask for more. */
function _aqTankNotes(tank) {
  const notes = [];
  if (aqWelcomeBackDue(tank)) notes.push(`
    <div class="aq-welcome">
      <div class="aq-welcome-h">Welcome back 👋</div>
      <p>Life gets busy. Want a fresh start? Every job's timer starts again from today, and nothing is lost from your history.</p>
      <div class="aq-welcome-row"><button class="aq-pill-btn" onclick="aqStartFresh()">Start fresh</button><button class="aq-pill-btn soft" onclick="aqWelcomeLater()">Not now</button></div>
      ${tank.simple ? '' : `<button class="aq-link-btn aq-welcome-simple" onclick="aqSetSimple('${tank.id}', true).then(() => AQ_HOST.toast('Keeping it simple. Change it any time in Setup'))">Feeling swamped? Keep it simple: just feeding, water changes and one clean ›</button>`}
    </div>`);
  [aqSettleBannerHtml(tank), aqQtNudgeHtml(tank), _aqNudgeHtml(tank), aqGiftNoteHtml(tank), aqMilestoneBannerHtml(tank), aqWrappedBannerHtml(tank)]
    .forEach(h => { if (h && h.trim()) notes.push(...h.split(/(?=\n\s*<div class="aq-(?:nudge|milestone))/).filter(x => x.trim())); });
  if (!notes.length) {
    const h = aqWaterHealth(tank);
    if (h.state === 'ok') notes.push(`
      <div class="aq-nudge aq-note-calm" onclick="aqSetTab('water')" role="button">
        <span class="aq-nudge-icon">${aqIcon('drop')}</span><span class="aq-nudge-text"><b>The water's looking good</b>${tank.lastParams && tank.lastParams.at ? `<span class="aq-nudge-sub">Tested ${aqDaysAgo(tank.lastParams.at)}</span>` : ''}</span><span class="aq-health-go">›</span>
      </div>`);
  }
  return notes;
}

/** One note sits on its own; two or more scroll sideways, the next one peeking in, with dots to show where you are. */
function _aqNotesHtml(tank) {
  const notes = _aqTankNotes(tank);
  if (!notes.length) return '';
  if (notes.length === 1) return `<div class="aq-notes">${notes[0]}</div>`;
  return `
    <div class="aq-notes-wrap">
      <div class="aq-notes aq-notes-scroll" role="region" tabindex="0" aria-label="${notes.length} notes: scroll sideways for the next one" onscroll="aqNotesScrolled(this)">
        ${notes.map((n, i) => `<div class="aq-note-slide" aria-label="Note ${i + 1} of ${notes.length}">${n}</div>`).join('')}
      </div>
      <div class="aq-dots aq-notes-dots" aria-hidden="true">${notes.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>
    </div>`;
}
/** Light the dot of the note that's mostly in view. */
function aqNotesScrolled(el) {
  const slides = [...el.children];
  const left = el.getBoundingClientRect().left;
  let at = 0, best = Infinity;
  slides.forEach((s, i) => { const d = Math.abs(s.getBoundingClientRect().left - left); if (d < best) { best = d; at = i; } });
  const dots = el.parentNode.querySelectorAll('.aq-notes-dots i');
  dots.forEach((d, i) => d.classList.toggle('on', i === at));
}

function _aqTogetherHtml(tank) {
  const since = typeof aqTankSince === 'function' && aqTankSince(tank);
  return since ? `<div class="aq-together">${aqEsc(tank.name || 'Your tank')} · ${aqEsc(aqAgeTxt(since))} together</div>` : '';
}

const _AQ_COUNT_WORD = ['No', 'One', 'Two', 'Three'];

function _aqTankTabHtml(tank) {
  const feeds = aqFeedsToday(tank), target = aqFeedTarget(tank);
  const tile = (onclick, icon, label, sub, cls, taskId) => `
      <button class="aq-act${cls ? ' ' + cls : ''}" onclick="${onclick}"${_aqTasksEditing ? '' : ' onpointerdown="aqTaskPress(event)"'}>
        <span class="aq-act-icon">${aqIco(icon)}</span>
        <span class="aq-act-label">${aqEsc(label)}</span>
        <span class="aq-act-sub">${sub}</span>
      </button>`;
  const fed = feeds.count >= target;
  const ed = _aqTasksEditing, away = aqAway(tank), fast = aqIsFastDay(tank) && !feeds.count;
  const foods = _aqFoodsOn(0).length ? ` · ${aqEsc(_aqFoodsOn(0).join(', '))}` : '';
  const feedTile = ed
    ? tile(`aqUpdateTank('${tank.id}', { feedPerDay: ${target === 1 ? 2 : 1} })`, '🍤', 'Feed', target === 1 ? 'Once a day ⇄' : 'Twice a day ⇄', 'editing')
    : away && !feeds.count ? tile(`aqTankAction('feed')`, '🍤', 'Feed', 'Away', '')
    : fast ? tile(`aqTankAction('feed')`, '🍤', 'Feed', 'Fast day', 'done')
    : tile(`aqTankAction('feed')`, '🍤', 'Feed', (fed ? `Fed ${feeds.count} of ${target} ✓` : `${feeds.count} of ${target}`) + foods, fed ? 'done' : feeds.count ? 'done part' : 'due');
  // The same order in both modes, so holding a task to edit doesn't shuffle the row:
  // today's jobs, then coming up (soonest first), then (editing only) quiet / hidden tasks
  const today = [feedTile], later = [], quiet = [];   // later: [dueAt, tile]
  let waiting = fed || fast || (away && !feeds.count) ? 0 : 1;
  aqTaskList(tank).forEach(t => {
    const edTile = () => tile(`aqOpenTaskMenu('${t.id}')`, t.icon, t.label, t.hidden ? 'Hidden' : t.freqDays ? `Every ${t.freqDays} day${t.freqDays === 1 ? '' : 's'}${t.baseFreq && t.baseFreq !== t.freqDays ? ` · usually ${t.baseFreq}` : ''}` : 'No schedule', t.hidden ? 'editing aq-act-hidden' : 'editing', t.id);
    if (aqTaskQuiet(tank, t)) { if (ed) quiet.push(edTile()); return; }
    const done = aqDoneToday(t), s = aqTaskStatus(t);
    if (away && !done) { later.push([Infinity, ed ? edTile() : tile(`aqTankAction('${t.id}')`, t.icon, t.label, 'Paused', 'aq-act-later')]); return; }
    const isToday = done || s.state === 'due';
    if (isToday && !done) waiting++;
    if (isToday && s.state !== 'unscheduled') today.push(ed ? edTile() : tile(`aqTankAction('${t.id}')`, t.icon, t.label, aqTaskWord(t), done ? 'done' : s.state === 'due' && t.lastDone ? 'due' : ''));
    else later.push([s.dueAt || Infinity, ed ? edTile() : tile(`aqTankAction('${t.id}')`, t.icon, t.label, aqTaskWord(t), 'aq-act-later')]);
  });
  const dose = AQ_HOST.has('dosing') && !tank.hideDose && !tank.simple;
  if (ed && AQ_HOST.has('dosing')) later.push([Infinity, tile(`aqUpdateTank('${tank.id}', { hideDose: ${!tank.hideDose} })`, '🧴', 'Dose', tank.hideDose ? 'Hidden · tap to show' : 'Tap to hide', tank.hideDose ? 'editing aq-act-hidden' : 'editing')]);
  else if (!ed && dose) later.push([Infinity, tile(`aqTankAction('dose')`, '🧴', 'Dose', aqProductsFor(tank).length ? 'When you need it' : 'Add a product', 'aq-act-later')]);

  const welcome = !ed && aqWelcomeBackDue(tank);
  const summary = ed ? '' : away ? 'Reminders are paused while you\'re away'
    : welcome || waiting > 3 ? 'Pick one, there\'s no rush'
    : waiting ? `${_AQ_COUNT_WORD[waiting]} small job${waiting === 1 ? '' : 's'} today`
    : today.length > 1 || fed ? 'All done. Enjoy your tank' : 'Nothing due today. Enjoy your tank';
  // One row: today's jobs first (as they are), then what's coming up, soonest first, on a plainer tile
  const row = [...today, ...later.sort((x, y) => x[0] - y[0]).map(x => x[1]), ...quiet, tile('aqAddTaskPrompt()', '＋', 'Add task', '', ed ? 'editing aq-act-add' : 'aq-act-later aq-act-add')];
  const timeline = typeof aqTimelineCardHtml === 'function' ? aqTimelineCardHtml(tank) : '';
  return `
    ${aqSceneOn() ? aqSceneHtml(tank) : timeline}
    ${_aqTankInfoHtml(tank)}
    ${_aqNotesHtml(tank)}
    ${aqCourseCardsHtml(tank)}
    <div class="aq-acts-head">
      <div><div class="aq-acts-title">${ed ? 'Edit tasks' : 'Today\'s care'}</div>${summary ? `<div class="aq-acts-sum">${summary}</div>` : ''}</div>
      ${ed ? `<button class="aq-icon-btn aq-text-btn active" onclick="aqToggleTasksEdit()" title="Done editing" aria-label="Done editing">Done</button>` : ''}
    </div>
    <div class="aq-acts aq-acts-row">${row.join('')}</div>
    <div class="aq-hint aq-acts-hint">${ed ? 'Tap a task to set how often it\'s due, rename, hide or remove it. Tap Feed to switch between once and twice a day.' : 'Tap to tick off · tap again to undo · hold to edit'}</div>
    <div class="aq-room-sec aq-tank-tools-h">Tools</div>
    ${typeof _aqToolTilesHtml === 'function' ? _aqToolTilesHtml(tank) : ''}
    ${aqSceneOn() ? _aqTimelineLinkHtml() : ''}`;
}

/** Tank info: the key facts as labelled pills. Tap for Tank setup. */
function _aqTankInfoHtml(tank) {
  const vol = aqVolumeLitres(tank);
  const count = k => (tank[k] || []).reduce((n, x) => n + (Number(x.qty) || 1), 0);
  const fish = count('fish'), plants = count('plants');
  const since = typeof aqTankSince === 'function' && aqTankSince(tank);
  const bits = [
    ['Size', tank.lengthCm && tank.widthCm && tank.heightCm ? `${aqLenNum(tank.lengthCm)}×${aqLenNum(tank.widthCm)}×${aqLenNum(tank.heightCm)} ${aqLenUnit()}` : ''],
    ['Volume', vol ? aqVolTxt(vol) : ''],
    ['Fish', fish ? String(fish) : ''], ['Plants', plants ? String(plants) : ''],
    ['Age', since ? aqAgeTxt(since) : ''],
  ].filter(b => b[1]);
  if (!bits.length) return '';
  return `
    <div class="aq-room-sec aq-tank-info-h">Tank info</div>
    <button class="aq-tank-info" onclick="aqSetTab('setup')" aria-label="Tank info: ${aqEsc(bits.map(b => b.join(' ')).join(', '))}. Open tank setup">
      ${bits.map(([l, v]) => `<span class="aq-tank-info-bit"><small>${l}</small>${aqEsc(v)}</span>`).join('')}
    </button>`;
}

/** The photo timeline lives in the Journal; a quick way there from the Tank tab. */
function _aqTimelineLinkHtml() {
  const n = typeof aqTlPhotos === 'function' ? aqTlPhotos().length : 0;
  return `<button class="aq-line-link" onclick="aqOpenTimelineInJournal()">
      <span class="aq-line-link-i">${aqIcon('camera')}</span><span class="aq-line-link-t"><b>My tank timeline</b>${n ? ` · ${n} photo${n === 1 ? '' : 's'}` : ' · add the first photo'}</span><span class="aq-sup-chev" aria-hidden="true">›</span></button>`;
}
function aqOpenTimelineInJournal() {
  if (_aqJournalSide() !== 'moments') _aqHistFilter = _aqLastFilter.moments;   // the timeline lives on the Moments side
  aqSetTab('history');
  // The timeline is the first thing in the Journal: land on the tabs, with it just below
  window.scrollTo(0, 0);
}

/** At most one prompt under the tank: the most useful thing to do next, in gentle words. */
function _aqNudgeHtml(tank) {
  const n = (icon, text, onclick, btn, cls) => `
    <div class="aq-nudge${cls ? ' ' + cls : ''}" onclick="${onclick}" role="button">
      <span class="aq-nudge-icon">${aqIco(icon)}</span><span class="aq-nudge-text">${text}</span>${btn ? `<span class="aq-nudge-btn">${btn}</span>` : '<span class="aq-health-go">›</span>'}
    </div>`;
  if (aqAway(tank)) return n('🏖', `<b>Away until ${_aqDayTxt(aqAway(tank))}</b><span class="aq-nudge-sub">Reminders are paused</span>`, 'aqEndHolidayAsk()', "I'm back");
  if (aqIsCycling(tank)) return n('🔄', `<b>Cycling · day ${aqCycleDay(tank)}</b><span class="aq-nudge-sub">See how it's going</span>`, "aqSetTab('water')");
  // Same words as "How's the water?" on the Water tab, so the two never disagree
  const w = aqWaterSummary(tank, aqPrevTest(tank), aqOlderReadings(tank, _aqLogs.params)), cls = w.tone === 'alert' ? 'aq-note-alert' : '';
  const sub = w.action === 'wc' ? `A water change of about ${w.wc.percent}% (${aqVolTxt(w.wc.litres)}) should bring it back` : w.sub;
  const txt = `<b>${aqEsc(w.title)}</b><span class="aq-nudge-sub">${aqEsc(sub)}</span>`;
  if (w.action === 'wc') return n('💧', txt, `aqOpenWaterChangeSheet(${w.wc.percent})`, 'Log it', cls);
  if (w.off.length && w.action === 'test') return n('🧪', txt, 'aqOpenParamsSheet()', 'Test', cls);
  if (w.off.length) return n('💧', `<b>${aqEsc(w.title)}</b><span class="aq-nudge-sub">Have a look on the Water tab</span>`, "aqSetTab('water')", '', cls);
  if (aqTestDue(tank)) return n('🧪', !tank.lastParams ? '<b>Log your first water test</b><span class="aq-nudge-sub">Whenever you\'re ready</span>'
      : `<b>A water test would be nice</b><span class="aq-nudge-sub">The last one was ${aqDaysAgo(tank.lastParams.at)}</span>`, 'aqOpenParamsSheet()', 'Test');
  if (!tank.simple && (!tank.ideal || !Object.keys(tank.ideal).length)) return n('🎯', '<b>Set your ideal ranges</b><span class="aq-nudge-sub">So the app can keep an eye on the water for you</span>', "aqSetTab('water')");
  return '';
}

let _aqTasksEditing = false;
function aqToggleTasksEdit() {
  // Keep the task row where it was on screen (and scrolled to the same tile) as it switches mode
  const before = document.querySelector('.aq-acts-row');
  const left = before ? before.scrollLeft : 0, top = before ? before.getBoundingClientRect().top : null;
  _aqTasksEditing = !_aqTasksEditing; aqRenderTank();
  const after = document.querySelector('.aq-acts-row');
  if (!after) return;
  after.scrollLeft = left;
  if (top != null) window.scrollBy(0, after.getBoundingClientRect().top - top);
}

const _aqIsToday = ts => ts && ts.toDate && aqDaysAgo(ts) === 'today';
const _aqActRef = id => AQ_HOST.db().collection('aquariumTanks').doc(_aqOpenTankId).collection('activity').doc(id);

/**
 * A Tank tab button: feed, dose, open the right log, or tick the task off.
 * Tapping something already done today undoes it (feeding: once the day's feeds are all done).
 */
function aqTankAction(id) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  if (id === 'feed') {
    const feeds = aqFeedsToday(tank);
    if (feeds.count >= aqFeedTarget(tank)) {   // all fed → undo the last feed
      const last = _aqLogs.activity.find(e => e.kind === 'feed' && _aqIsToday(e.at));
      aqUndoFeed(tank.id).then(() => { if (last) _aqActRef(last.id).delete(); });
      return;
    }
    aqOpenFeedSheet();
    return;
  }
  if (id === 'dose') {
    const p = aqProductsFor(tank), cond = aqConditioner(tank);
    if (p.length === 1) aqOpenDoseSheet(p[0].id);
    else if (!p.length) aqOpenProductSheet();
    else aqSetTab('tools', 'dosing');
    return;
  }
  const task = (tank.tasks || {})[id]; if (!task) return;
  if (aqDoneToday(task)) { _aqUndoTask(tank, id, task); return; }
  if (task.link === 'waterChange') { aqOpenWaterChangeSheet(); return; }
  if (task.link === 'params') { aqOpenParamsSheet(); return; }
  if (String(task.link || '').startsWith('dose:') && aqProductById(task.link.slice(5))) { aqOpenDoseSheet(task.link.slice(5)); return; }
  aqTickTask(id);
}

/** Undo today's tick (or, for water change / test, today's log entry) and go back to the time before. */
async function _aqUndoTask(tank, id, task) {
  const doseOf = String(task.link || '').startsWith('dose:') ? task.link.slice(5) : null;
  const kind = task.link === 'waterChange' ? 'waterChanges' : task.link === 'params' ? 'params' : doseOf ? 'doses' : null;
  const mine = kind ? _aqLogs[kind].filter(e => !doseOf || e.productId === doseOf) : [];
  const todays = mine.filter(e => _aqIsToday(e.at));
  if (todays.length) {
    const what = kind === 'waterChanges' ? 'water change' : kind === 'doses' ? `${task.label} dose` : 'water test';
    const ok = await AQ_HOST.confirm(`Remove today's ${what}${todays.length > 1 ? ` (the latest of ${todays.length})` : ''}?`, { title: `Undo ${what}`, confirmLabel: 'Remove' });
    if (!ok) return;
    const before = mine.find(e => e.at && !_aqIsToday(e.at));
    await aqDeleteLogEntry(tank.id, kind, todays[0].id);
    if (todays.length === 1) aqSetTaskField(tank.id, id, { lastDone: before ? before.at : null, lastDoneBy: before ? before.by || null : null });
    return;
  }
  // A plain tick: back to the last time it was done before today (from the activity log)
  const ticks = _aqLogs.activity.filter(e => e.kind === 'task' && e.taskId === id);
  const prior = ticks.find(e => e.at && !_aqIsToday(e.at));
  await aqSetTaskField(tank.id, id, { lastDone: prior ? prior.at : null, lastDoneBy: prior ? prior.by || null : null });
  ticks.filter(e => _aqIsToday(e.at)).forEach(e => _aqActRef(e.id).delete());
}

// ── Foods: pick what you're feeding, see what was fed recently ───
const AQ_FOOD_SUGGEST = ['Flakes', 'Pellets', 'Granules', 'Bloodworms', 'Daphnia', 'Brine shrimp', 'Algae wafers', 'Blanched veg'];
function _aqFoodIcon(name) {
  const n = String(name).toLowerCase();
  return /worm/.test(n) ? '🪱' : /shrimp|daphnia|mysis|krill/.test(n) ? '🦐' : /wafer|algae|spirulina/.test(n) ? '🟢'
    : /veg|cucumber|courgette|zucchini|pea|spinach/.test(n) ? '🥒' : /pellet|granule/.test(n) ? '🟤' : /flake/.test(n) ? '🍂' : /frozen/.test(n) ? '🧊' : '🍤';
}
/** Foods fed `daysAgo` days ago (0 = today), most recent first, no repeats. */
function _aqFoodsOn(daysAgo) {
  const want = daysAgo === 0 ? 'today' : daysAgo === 1 ? 'yesterday' : `${daysAgo} days ago`;
  return [...new Set(_aqLogs.activity.filter(e => e.kind === 'feed' && aqDaysAgo(e.at) === want).flatMap(_aqFeedFoods))];
}
/** Foods on a feed entry: `foods` (several) or the older single `food`. */
function _aqFeedFoods(e) { return e.foods || (e.food ? [e.food] : []); }
function _aqLastFed(food) {
  const e = _aqLogs.activity.find(x => x.kind === 'feed' && _aqFeedFoods(x).includes(food));
  return e ? aqDaysAgo(e.at) : null;
}

function _aqDoFeed(tank, foods) {
  aqLogFeed(tank.id)
    .then(() => aqLogActivity(tank.id, { kind: 'feed', label: 'Fed', icon: '🍤', ...(foods && foods.length ? { foods } : {}) }).catch(() => {}))
    .then(() => aqPlayAnim('feed', tank.id))
    .catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

function aqOpenFeedSheet() {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  _aqOpenSheet('aquarium-feed', 'What are you feeding?');
  const yest = _aqFoodsOn(1), before = _aqFoodsOn(2);
  const same = tank.foodNudge !== false && yest.length === 1 && before.length === 1 && yest[0] === before[0] ? yest[0] : null;
  const hasFoods = aqFoods(tank).length, fastToday = tank.fastDay === AQ_HOST.todayKey();
  document.getElementById('aq-feed-sheet').innerHTML = `
${hasFoods ? `    <div class="aq-feed-recent">
      ${_aqFoodsOn(0).length ? `<div><b>Today:</b> ${aqEsc(_aqFoodsOn(0).join(', '))}</div>` : ''}
      <div><b>Yesterday:</b> ${yest.length ? aqEsc(yest.join(', ')) : 'nothing logged'}</div>
      ${same ? `<div class="aq-feed-tip">${aqEsc(same)} two days running — something different today?</div>` : ''}
    </div>` : ''}
    ${hasFoods ? `<div class="aq-food-list">${aqFoods(tank).map((f, i) => {
      const last = _aqLastFed(f);
      return `<button class="aq-food-btn" onclick="aqToggleFood(this)" data-i="${i}" aria-pressed="false">
        <span class="aq-food-tick">✓</span>
        <span class="aq-food-icon">${_aqFoodIcon(f)}</span>
        <span class="aq-food-name">${aqEsc(f)}${aqFoodAmount(f, tank) ? `<small class="aq-food-amt">${aqEsc(aqFoodAmount(f, tank))}</small>` : ''}</span>
        <span class="aq-food-last">${(aqFoodUseBy(f) || {}).past ? '<span title="Past its use-by date">⚠️</span> ' : ''}${last ? (last === 'today' ? 'today' : last) : 'not yet'}</span>
      </button>`; }).join('')}</div>` : ''}
    ${hasFoods ? `<button class="aq-btn-primary aq-feed-go" id="aq-feed-go" onclick="aqFeedSelected()" disabled>Choose what you're feeding</button>
    <button class="aq-link-btn aq-feed-plain" onclick="aqFeedSelected(true)">Just log a feed</button>`
      : `<button class="aq-btn-primary aq-feed-go" onclick="aqFeedSelected(true)">Log a feed</button>`}
    ${!aqFeedsToday(tank).count ? `<button class="aq-btn-ghost aq-fast-btn" onclick="aqSetFastDay(${fastToday ? 'false' : 'true'})">${fastToday ? 'Not a fast day after all' : 'Fast day today'}</button>` : ''}
    <button class="aq-link-btn aq-feed-manage" onclick="aqOpenFoodsSheet(true)">✎ ${hasFoods ? 'Manage foods' : 'Add your foods to choose what you feed'}</button>`;
}

/** Tap foods to pick one or several (a community tank often gets a mix). */
function aqToggleFood(btn) {
  const on = btn.getAttribute('aria-pressed') !== 'true';
  btn.setAttribute('aria-pressed', on);
  btn.classList.toggle('selected', on);
  const n = document.querySelectorAll('#aq-feed-sheet .aq-food-btn.selected').length;
  const go = document.getElementById('aq-feed-go');
  go.disabled = !n;
  go.textContent = n ? `Log feed · ${n} food${n === 1 ? '' : 's'}` : 'Choose what you\'re feeding';
}

function aqFeedSelected(none) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const foods = none ? [] : [...document.querySelectorAll('#aq-feed-sheet .aq-food-btn.selected')].map(b => aqFoods(tank)[Number(b.dataset.i)]).filter(Boolean);
  AQ_HOST.closeSheet();
  _aqDoFeed(tank, foods);
}

function aqSetFastDay(on) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  AQ_HOST.closeSheet();
  aqUpdateTank(tank.id, { fastDay: on ? AQ_HOST.todayKey() : null });
  if (on) aqLogActivity(tank.id, { kind: 'fast', label: 'Fast day', icon: '🌙' }).catch(() => {});
  else _aqLogs.activity.filter(e => e.kind === 'fast' && _aqIsToday(e.at)).forEach(e => _aqActRef(e.id).delete());
}

function _aqDayTxt(key) {
  return new Date(key + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

async function aqEndHolidayAsk() {
  const ok = await AQ_HOST.confirm('End holiday mode for all your tanks? Reminders start again.', { title: "Welcome back!", confirmLabel: "I'm back" });
  if (ok) aqEndHoliday().then(() => AQ_HOST.toast('Welcome back'));
}

function aqStartHolidayFromSetup() {
  const v = (document.getElementById('aq-away-until') || {}).value;
  if (!v || v < AQ_HOST.todayKey()) { AQ_HOST.toast('Pick the day you\'re back'); return; }
  aqStartHoliday(v).then(() => AQ_HOST.toast(`Away until ${_aqDayTxt(v)} — reminders paused`));
}

// ── Foods: one list shared by all your tanks ──────────────────────
// Kept on every tank (foods, foodOpened, foodTanks, foodInfo, foodNudge) so each tank still has it; reads merge them all.
/** Saves the shared foods to every tank. */
function aqSaveFoods(patch) {
  const data = { foods: aqFoods(), foodOpened: aqFoodOpenedMap(), foodTanks: aqFoodTanksMap(), foodInfo: aqFoodInfoMap(), ...patch };
  return Promise.all(AQ_STATE.tanks.map(t => aqUpdateTank(t.id, data))).catch(() => AQ_HOST.toast('⚠️ Could not save'));
}
function aqSetFoodNudge(on) { return Promise.all(AQ_STATE.tanks.map(t => aqUpdateTank(t.id, { foodNudge: on }))); }
/** Quick add by name (with today as the day it was opened). */
function aqAddFood(name) {
  name = String(name || '').trim(); if (!name) return;
  const foods = aqFoods();
  if (foods.some(f => f.toLowerCase() === name.toLowerCase())) return;
  return aqSaveFoods({ foods: [...foods, name], foodOpened: { ...aqFoodOpenedMap(), [name]: _aqKey(new Date()) } });
}
function aqRemoveFood(i) {
  const foods = aqFoods(), name = foods[i]; if (!name) return;
  const before = { foods, foodOpened: aqFoodOpenedMap(), foodTanks: aqFoodTanksMap(), foodInfo: aqFoodInfoMap() };
  aqSaveFoods({ foods: foods.filter((_, j) => j !== i), foodOpened: _aqWithout(before.foodOpened, name), foodTanks: _aqWithout(before.foodTanks, name), foodInfo: _aqWithout(before.foodInfo, name) })
    .then(() => AQ_HOST.toast(`${name} removed`, { label: 'Undo', onClick: () => aqSaveFoods(before) }));
}
const _aqWithout = (obj, key) => { const o = { ...obj }; delete o[key]; return o; };

/** How long ago each food was opened (YYYY-MM-DD). Shown on its info card only. */
function aqFoodAge(tank, name) {
  const k = aqFoodOpenedMap()[name]; if (!k) return null;
  const d = new Date(k + 'T12:00:00');
  return { date: d, txt: k === _aqKey(new Date()) ? 'today' : aqAgeTxt(d) + ' ago' };
}
/** "Top up soon · use by 3 Mar" / "Past its use-by date (3 Mar)". Nothing until the last month. */
function aqUseByTxt(u) {
  if (!u || !(u.soon || u.past)) return '';
  return u.past ? `Past its use-by date (${_aqOpenedTxt(u.by)})` : `Top up soon · use by ${_aqOpenedTxt(u.by)}`;
}
const _aqOpenedTxt = k => new Date(k + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: new Date(k + 'T12:00:00').getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });

/** One item in 🧺 Supplies (foods and care products look the same): a row, or a tile in grid view. */
function aqSupRowHtml({ icon, name, meta, tags, pills, onOpen, useBy, grid }) {
  const due = aqUseByTxt(useBy);
  const extras = `
        ${(tags || []).length || (pills || []).length ? `<div class="aq-sup-tags">${(tags || []).map(t => `<span class="aq-prod-tag">${aqEsc(t)}</span>`).join('')}${(pills || []).map(t => `<span class="aq-tank-pill">${aqEsc(aqTankIcon(t))} ${aqEsc(t.name || 'Tank')}</span>`).join('')}</div>` : ''}
        ${(meta || []).filter(Boolean).map(m => `<div class="aq-sup-meta">${aqEsc(m)}</div>`).join('')}
        ${due ? `<div class="aq-sup-due${useBy.past ? ' past' : ''}">${useBy.past ? '⚠️' : aqIcon('basket')} ${aqEsc(due)}</div>` : ''}`;
  const tap = `role="button" tabindex="0" onclick="${onOpen}" onkeydown="if (event.key === 'Enter') { ${onOpen} }"`;
  if (grid) return `
    <div class="aq-sup-tile" ${tap}>
      <span class="aq-sup-tile-icon">${icon}</span>
      <div class="aq-sup-name">${aqEsc(name)}</div>${extras}
    </div>`;
  return `
    <div class="aq-sup-row" ${tap}>
      <span class="aq-sup-icon">${icon}</span>
      <div class="aq-sup-main">
        <div class="aq-sup-name">${aqEsc(name)}</div>${extras}
      </div>
      <span class="aq-sup-chev" aria-hidden="true">›</span>
    </div>`;
}
/** A Supplies group card: rows, or tiles two to a row. */
function aqSupGroupHtml(title, items, grid) {
  return items.length ? `<div class="aq-card aq-sup-group"><div class="aq-card-title">${title}</div>${grid ? `<div class="aq-sup-tiles">${items.join('')}</div>` : items.join('')}</div>` : '';
}
/** The tanks to show as pills: only when it's some tanks, not all (and "All" is the filter). */
function aqSupPills(tankIds, filter) {
  return AQ_STATE.tanks.length > 1 && !filter && Array.isArray(tankIds) ? AQ_STATE.tanks.filter(t => tankIds.includes(t.id)) : [];
}

/**
 * The foods list, grouped Dry / Fresh & frozen / Live. Read-only rows: ✏️ opens the food sheet.
 * filter: a tank id (only what that tank uses) or null.
 */
function _aqFoodsCardHtml(opts) {
  const filter = opts && opts.filter ? aqTankById(opts.filter) : null, many = AQ_STATE.tanks.length > 1;
  const tanksMap = aqFoodTanksMap(), all = aqFoods();
  const shown = all.map((f, i) => ({ f, i })).filter(x => aqUsedIn(tanksMap[x.f], filter));
  const amountTxt = f => {
    const tanks = AQ_STATE.tanks.filter(t => aqUsedIn(tanksMap[f], t) && (!filter || t.id === filter.id));
    const amts = tanks.map(t => [t, aqFoodAmount(f, t)]).filter(([, a]) => a);
    if (!amts.length || (many && !filter)) return '';   // under "All", amounts live on the info card
    if (!many || filter || amts.length === 1 && tanks.length === 1) return amts[0][1];
    return amts.map(([t, a]) => `${t.name || 'Tank'}: ${a}`).join(' · ');
  };
  const grid = !(opts && opts.inSheet) && aqView('supplies') === 'grid';
  const groups = AQ_FOOD_TYPES.map(([type, icon, label]) => aqSupGroupHtml(`${icon} ${label}`,
    shown.filter(x => aqFoodType(x.f) === type).map(({ f, i }) =>
      aqSupRowHtml({ icon: _aqFoodIcon(f), name: f, meta: [amountTxt(f)], pills: aqSupPills(tanksMap[f], filter), useBy: aqFoodUseBy(f), onOpen: `aqViewFood(${i})`, grid })), grid)).join('');
  return `
    ${groups || `<div class="aq-card"><div class="aq-feed-line">${all.length ? 'Nothing here for this tank yet.' : 'Add the foods you use. Feed asks which ones you gave, and the fish-sitter sheet uses them too.'}</div></div>`}
    ${all.length && !(opts && opts.inSheet) ? `
    <div class="aq-card">
      <label class="aq-setting">
        <span><b>Remind me to mix up foods</b><span class="aq-setting-hint">A nudge on Feed after the same food two days running</span></span>
        <input type="checkbox" ${aqFoodNudgeOn() ? 'checked' : ''} onchange="aqSetFoodNudge(this.checked)">
      </label>
    </div>` : ''}`;
}

// ── Add / edit a food (a sheet, laid out like a care product's) ──
let _aqFd = null;   // { i (index being edited, or null), name, type, opened, tanks, amounts }
let _aqFoodsFromFeed = false;

function aqOpenFoodSheet(i, fromFeed) {
  if (fromFeed !== undefined) _aqFoodsFromFeed = !!fromFeed;
  const name = i != null ? aqFoods()[i] : null;
  const tank = aqTankById(_aqOpenTankId);
  _aqFd = name != null ? {
    i, name, type: aqFoodType(name), opened: aqFoodOpenedMap()[name] || '',
    bestBefore: (aqFoodInfoMap()[name] || {}).bestBefore || '', useWithin: Number((aqFoodInfoMap()[name] || {}).useWithin) || 0,
    tanks: Array.isArray(aqFoodTanksMap()[name]) ? [...aqFoodTanksMap()[name]] : null,
    amounts: { ...((aqFoodInfoMap()[name] || {}).amount || {}) },
  } : { i: null, name: '', type: 'dry', opened: _aqKey(new Date()), bestBefore: '', useWithin: 0, tanks: null, amounts: {} };
  if (name == null && !tank && AQ_STATE.tanks.length > 1 && _aqSupFilterTank()) _aqFd.tanks = [_aqSupFilterTank().id];
  _aqOpenSheet('aquarium-food', name != null ? 'Edit food' : 'Add food');
  _aqRenderFoodSheet();
}
const _aqSupFilterTank = () => typeof _aqSupFilter !== 'undefined' && _aqSupFilter ? aqTankById(_aqSupFilter) : null;

/** Keep what's typed before redrawing. */
function _aqFdRead() {
  if (!_aqFd) return;
  const n = document.getElementById('aq-fd-name'), o = document.getElementById('aq-fd-opened'), bb = document.getElementById('aq-fd-bb');
  if (n) _aqFd.name = n.value; if (o) _aqFd.opened = o.value; if (bb) _aqFd.bestBefore = bb.value;
  document.querySelectorAll('#aq-food-sheet [data-amt]').forEach(el => { _aqFd.amounts[el.dataset.amt] = el.value; });
}
function _aqRenderFoodSheet() {
  const el = document.getElementById('aq-food-sheet'), f = _aqFd; if (!el || !f) return;
  const used = AQ_STATE.tanks.filter(t => aqUsedIn(f.tanks, t)), many = AQ_STATE.tanks.length > 1;
  const sugg = f.i == null ? AQ_FOOD_SUGGEST.filter(x => !aqFoods().some(y => y.toLowerCase() === x.toLowerCase())) : [];
  el.innerHTML = `
    <input type="text" id="aq-fd-name" placeholder="Food (e.g. Micro pellets)" maxlength="40" value="${aqEsc(f.name)}" aria-label="Food name">
    ${sugg.length ? `<div class="aq-chart-pills aq-fd-sugg">${sugg.map(x => `<button class="aq-chart-pill" onclick="aqFoodSheetPick(${JSON.stringify(x).replace(/"/g, '&quot;')})">${aqEsc(x)}</button>`).join('')}</div>` : ''}
    <div class="aq-form-label">Type</div>
    <div class="aq-seg aq-fd-type">${AQ_FOOD_TYPES.map(([id, icon, l]) => `<button class="${f.type === id ? 'active' : ''}" onclick="aqFoodSheetSet('type', '${id}')">${icon} ${l}</button>`).join('')}</div>
    <div class="aq-form-label">Opened on <span class="aq-opt">(optional)</span></div>
    <input type="date" id="aq-fd-opened" class="aq-since-input" value="${aqEsc(f.opened)}" max="${_aqKey(new Date())}" aria-label="Opened on">
    <div class="aq-form-label">Best before <span class="aq-opt">(optional, from the tub)</span></div>
    <input type="date" id="aq-fd-bb" class="aq-since-input" value="${aqEsc(f.bestBefore)}" aria-label="Best before">
    <div class="aq-form-label">Use within, once opened <span class="aq-opt">(if the tub says)</span>
      <button type="button" class="aq-tip-dot" aria-label="About this" onclick="aqToggleTip('aq-fd-tip')">ⓘ</button></div>
    <div class="aq-seg aq-fd-within">${AQ_USE_WITHIN.map(m => `<button class="${f.useWithin === m ? 'active' : ''}" onclick="aqFoodSheetSet('useWithin', ${m})">${m ? `${m} mo` : 'Not printed'}</button>`).join('')}</div>
    <div class="aq-hint aq-tip" id="aq-fd-tip" hidden>Common hobby practice: some keepers replace opened food after about 6 months, as vitamins fade once it's open. Check what your tub says.</div>
    <div class="aq-hint">Nothing shows until a month before the earlier date, so you can top up a few things in one trip.</div>
    ${many ? `<div class="aq-form-label">Used in</div>${aqTankChipsHtml(f.tanks, k => `aqFoodSheetTank('${k}')`, ' ')}` : ''}
    <div class="aq-form-label">How much per feed <span class="aq-opt">(optional, in your words)</span></div>
    ${used.map(t => `<label class="aq-fd-amt">${many ? `<span>${aqEsc(aqTankIcon(t))} ${aqEsc(t.name || 'Tank')}</span>` : ''}
      <textarea data-amt="${t.id}" rows="1" maxlength="200" placeholder="e.g. a small pinch, 3 pellets" aria-label="How much per feed${many ? ' in ' + aqEsc(t.name) : ''}" oninput="this.style.height='auto';this.style.height=this.scrollHeight+'px'">${aqEsc(f.amounts[t.id] || '')}</textarea></label>`).join('')}
    <div class="aq-hint">Shown when you feed, and on the fish-sitter sheet.</div>
    <button class="aq-btn-primary" onclick="aqSaveFoodSheet()">Save</button>
    ${f.i != null ? `<button class="aq-btn-ghost aq-wide-btn aq-danger-btn" onclick="aqDeleteFoodSheet()">Remove food</button>` : ''}`;
  el.querySelectorAll('textarea[data-amt]').forEach(t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; });
}
function aqFoodSheetPick(name) {
  _aqFdRead(); _aqFd.name = name; _aqFd.type = aqFoodType(name); _aqRenderFoodSheet();
}
function aqFoodSheetSet(key, v) { _aqFdRead(); _aqFd[key] = v; _aqRenderFoodSheet(); }
function aqFoodSheetTank(key) {
  _aqFdRead();
  _aqFd.tanks = aqToggleTankIn(_aqFd.tanks, key, AQ_STATE.tanks.map(t => t.id));
  _aqRenderFoodSheet();
}
function _aqAfterFoodSheet() {
  if (_aqFoodsFromFeed && _aqOpenTankId) setTimeout(() => aqOpenFeedSheet(), 120);
}
function aqSaveFoodSheet() {
  _aqFdRead();
  const f = _aqFd, name = String(f.name || '').trim(); if (!f) return;
  if (!name) { AQ_HOST.toast('Give the food a name'); return; }
  const foods = aqFoods(), orig = f.i != null ? foods[f.i] : null;
  if (foods.some(x => x.toLowerCase() === name.toLowerCase() && x !== orig)) { AQ_HOST.toast(`${name} is already on your list`); return; }
  const opened = _aqWithout(aqFoodOpenedMap(), orig), tanksMap = _aqWithout(aqFoodTanksMap(), orig), info = _aqWithout(aqFoodInfoMap(), orig);
  if (f.opened) opened[name] = f.opened;
  if (f.tanks) tanksMap[name] = f.tanks;
  const amount = {};
  AQ_STATE.tanks.filter(t => aqUsedIn(f.tanks, t)).forEach(t => { const v = String(f.amounts[t.id] || '').trim(); if (v) amount[t.id] = v; });
  info[name] = { type: f.type, ...(Object.keys(amount).length ? { amount } : {}),
    ...(f.bestBefore ? { bestBefore: f.bestBefore } : {}), ...(f.useWithin ? { useWithin: f.useWithin } : {}) };
  AQ_HOST.closeSheet();
  aqSaveFoods({ foods: orig != null ? foods.map(x => x === orig ? name : x) : [...foods, name], foodOpened: opened, foodTanks: tanksMap, foodInfo: info })
    .then(() => { AQ_HOST.toast(orig != null ? `${name} saved` : `${name} added`); _aqAfterFoodSheet(); });
  _aqFd = null;
}
function aqDeleteFoodSheet() {
  const i = _aqFd && _aqFd.i; if (i == null) return;
  AQ_HOST.closeSheet(); _aqFd = null;
  aqRemoveFood(i);
  _aqAfterFoodSheet();
}

/** ✎ Your foods (from Feed): the list in a pop-up, with + Add food. */
function aqOpenFoodsSheet(fromFeed) {
  _aqFoodsFromFeed = !!fromFeed;
  _aqOpenSheet('aquarium-foods', 'Your foods');
  aqRenderFoodsSheet();
}
function aqRenderFoodsSheet() {
  const el = document.getElementById('aq-foods-sheet-body'); if (!el) return;
  const tank = _aqFoodsFromFeed ? aqTankById(_aqOpenTankId) : null;
  el.innerHTML = `<button class="aq-btn-ghost aq-wide-btn aq-sup-add" onclick="aqOpenFoodSheet(null)">＋ Add food</button>`
    + _aqFoodsCardHtml({ inSheet: true, filter: tank && AQ_STATE.tanks.length > 1 ? tank.id : null })
    + `<button class="aq-btn-primary" onclick="${_aqFoodsFromFeed && _aqOpenTankId ? 'aqOpenFeedSheet()' : 'AQ_HOST.closeSheet()'}">${_aqFoodsFromFeed && _aqOpenTankId ? '‹ Back to feeding' : 'Done'}</button>`;
}
aqOnUpdate(() => { if (document.getElementById('aq-foods-sheet-body')) aqRenderFoodsSheet(); });

// ── Animations (every time a task is logged) ────────────────────
function aqPlayAnim(kind, tankId) {
  if (!aqAnimOn() || !aqSceneOn()) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const scene = document.querySelector('#aq-tank-body .aq-scene');
  if (!scene || _aqTab !== 'tank') return;
  scene.querySelectorAll('.aq-fx').forEach(x => x.remove());
  if (kind === 'marimo') {
    // The moss balls in the tank roll over (sparkles if none are showing)
    const balls = [...scene.querySelectorAll('.aq-plant img[src*="marimo-moss-ball"]')];
    balls.forEach((img, i) => { img.classList.remove('aq-roll'); void img.offsetWidth; img.style.animationDelay = `${i * 0.15}s`; img.classList.add('aq-roll');
      setTimeout(() => { img.classList.remove('aq-roll'); img.style.animationDelay = ''; }, 2600 + i * 150); });
    if (balls.length) return;
    kind = 'sparkle';
  }
  const rnd = (a, b) => (a + Math.random() * (b - a)).toFixed(1);
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const fx = {
    feed: () => many(16, i => `<i style="left:${rnd(18, 82)}%;--d:${(i * 0.06).toFixed(2)}s;--sx:${rnd(-14, 14)}px;--to:${rnd(38, 70)}%"></i>`),
    waterChange: () => '<div class="aq-fx-air"></div>',
    test: () => '<div class="aq-fx-tube">🧪</div><div class="aq-fx-tick">✓</div>',
    dose: () => many(5, i => `<i style="--d:${(i * 0.22).toFixed(2)}s"></i>`) + '<b></b>',
    glass: () => '<div class="aq-fx-wipe"></div>' + many(4, i => `<s style="left:${rnd(15, 85)}%;top:${rnd(15, 65)}%;--d:${(0.9 + i * 0.1).toFixed(2)}s">✨</s>`),
    gravel: () => many(10, i => `<i style="left:${rnd(10, 90)}%;--d:${(i * 0.09).toFixed(2)}s;--up:${rnd(10, 22)}%"></i>`),
    filter: () => many(14, i => `<i style="left:${rnd(4, 16)}%;--d:${(i * 0.08).toFixed(2)}s;--sx:${rnd(-10, 30)}px;--s:${rnd(5, 11)}px"></i>`),
    plants: () => many(6, i => `<s style="left:${rnd(15, 85)}%;--d:${(i * 0.18).toFixed(2)}s;--sx:${rnd(-30, 30)}px">🍃</s>`),
    sparkle: () => many(7, i => `<s style="left:${rnd(10, 90)}%;top:${rnd(10, 70)}%;--d:${(i * 0.12).toFixed(2)}s">✨</s>`),
  };
  const k = fx[kind] ? kind : 'sparkle';
  const el = document.createElement('div');
  el.className = `aq-fx aq-fx-${k}`;
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = fx[k]();
  scene.appendChild(el);
  if (k === 'feed') { scene.classList.add('aq-feeding'); setTimeout(() => scene.classList.remove('aq-feeding'), 2600); }
  setTimeout(() => el.remove(), 2800);
}

// ── Residents tab ────────────────────────────────────────────────
// Your fish and plants first; the guide-ish cards (stocking) fold to one line.
function _aqResidentsTabHtml(tank) {
  return `
    ${_aqStockCardHtml(tank, 'fish', 'Fish', 'No fish added yet')}
    ${_aqStockCardHtml(tank, 'plants', 'Plants', 'No plants added yet')}
    ${_aqEquipCardHtml(tank)}
    ${aqWishlistCardHtml(tank)}
    ${aqStockingCardHtml(tank)}
    ${aqFameCardHtml(tank)}`;
}

// ── History tab ──────────────────────────────────────────────────
// The Journal has two sides (one switch at the top):
//   Moments: glimmers, milestones, arrivals and goodbyes, Fin cards, the photo timeline
//   Log:     the practical record: water changes, tests, doses, tasks, feeding (arrivals and goodbyes too)
const AQ_MOMENT_FILTERS = [['moments', 'All'], ['glimmer', 'Glimmers'], ['milestone', 'Milestones'], ['arrivals', 'Residents']];
const AQ_LOG_FILTERS = [['all', 'Everything'], ['wc', 'Water changes'], ['test', 'Tests'], ['dose', 'Doses'], ['task', 'Tasks'], ['feed', 'Feeding'], ['residents', 'Residents']];
let _aqHistFilter = 'moments';
let _aqHistShown = 40;
const _aqLastFilter = { moments: 'moments', log: 'all' };   // each side remembers its own filter
const _aqJournalSide = () => AQ_MOMENT_FILTERS.some(([id]) => id === _aqHistFilter) ? 'moments' : 'log';

function aqHistoryFilter(f) { _aqHistFilter = f; _aqLastFilter[_aqJournalSide()] = f; _aqHistShown = 40; if (_aqTab !== 'history') aqSetTab('history'); else aqRenderTank(); }
function aqJournalSide(side) { if (side !== _aqJournalSide()) aqHistoryFilter(_aqLastFilter[side]); }
function aqHistoryMore() { _aqHistShown += 40; aqRenderTank(); }

function _aqHistoryEntries(tank) {
  const out = [];
  const ms = ts => ts && ts.toMillis ? ts.toMillis() : 0;
  const edit = call => `<button class="aq-log-edit" onclick="${call}" aria-label="Edit entry"><span class="aq-pencil">✎</span></button>`;
  _aqLogs.waterChanges.forEach(e => out.push({ t: ms(e.at), kind: 'wc', icon: '💧', title: `Water change · ${aqEsc(e.percent)}%${e.litres ? ` (${aqVolTxt(e.litres)})` : ''}`, sub: aqEsc(e.notes || ''), action: edit(`aqEditLog('waterChanges','${e.id}')`) }));
  _aqLogs.params.forEach(e => out.push({ t: ms(e.at), kind: 'test', icon: '🧪', title: 'Water test',
    sub: AQ_PARAMS.filter(p => e[p.id] != null && e[p.id] !== '').map(p => `<span class="aq-hist-p aq-param-${aqParamStatus(tank, p, e[p.id]) || 'none'}">${p.label} ${aqEsc(aqParamVal(p, e[p.id]))}${p.id === 'temp' ? aqTempUnit() : ''}</span>`).join(' ') + (e.notes ? ' — ' + aqEsc(e.notes) : ''),
    action: edit(`aqEditLog('params','${e.id}')`) }));
  _aqLogs.doses.forEach(e => out.push({ t: ms(e.at), kind: 'dose', icon: '🧴', title: `${aqEsc(e.name)} · ${aqEsc(aqFmtDose(e.amount, e.unit))}`, sub: e.litres ? `for ${aqVolTxt(e.litres)}` : '', action: edit(`aqEditLog('doses','${e.id}')`) }));
  // Feeds: one row per day ("Fed 2×"), task ticks one row each
  const feedDays = {};
  _aqLogs.activity.forEach(e => {
    if (e.kind === 'fast') { out.push({ t: ms(e.at), kind: 'feed', icon: '🌙', title: 'Fast day', sub: '' }); return; }
    if (e.kind === 'feed') {
      const d = e.at && e.at.toDate ? e.at.toDate().toDateString() : '';
      if (!feedDays[d]) out.push(feedDays[d] = { t: ms(e.at), kind: 'feed', icon: '🍤', n: 0, title: '', sub: '', ids: [], foods: [] });
      feedDays[d].n++; feedDays[d].ids.push(e.id);
      _aqFeedFoods(e).forEach(f => { if (!feedDays[d].foods.includes(f)) feedDays[d].foods.push(f); });
    } else {
      out.push({ t: ms(e.at), kind: e.kind === 'settle' ? 'residents' : e.kind === 'course' ? 'dose' : 'task', icon: e.icon || '✅', title: aqEsc(e.label || 'Task'),
        sub: e.kind === 'settle' && e.routine ? `${aqEsc(e.routine)}${e.minutes ? ` · ${aqSettleTimeTxt(e.minutes)}` : ''}` : e.kind === 'course' && e.note ? aqEsc(e.note) : '',
        action: `<button class="aq-log-edit" onclick="aqAskDeleteActivity('${e.id}')" aria-label="Remove entry">✕</button>` });
    }
  });
  Object.values(feedDays).forEach(f => { f.title = `Fed ${f.n}×`; f.sub = aqEsc(f.foods.join(', ')); });
  // Residents: arrivals and goodbyes
  (tank.fish || []).forEach((f, i) => { if (f.since) out.push({ t: ms(f.since), kind: 'residents', icon: '🐟', title: `${aqEsc(f.qty || 1)} ${aqEsc(f.nick ? `${f.nick} (${f.name})` : f.name)} joined`, sub: '', moment: true, mk: 'residents', both: true, action: `<button class="aq-log-edit" onclick="aqSetTab('residents'); aqOpenFishSheet(${i})" aria-label="Open">›</button>` }); });
  (tank.pastFish || []).forEach((p, i) => {
    const who = p.name ? aqEsc(p.name) : `${p.count > 1 ? p.count + ' ' : ''}${aqEsc(p.species)}`;
    const what = p.reason === 'died' ? 'passed away' : p.reason === 'rehomed' ? 'rehomed' : `moved to ${aqEsc(p.toTank || 'another tank')}`;
    out.push({ t: ms(p.to), kind: 'residents', icon: p.reason === 'died' ? '🌈' : p.reason === 'rehomed' ? '🏡' : '🔀', title: `${who} ${what}`, sub: p.name ? aqEsc(p.species) : '', moment: true, mk: 'residents', both: true, action: edit(`aqOpenFameEdit(${i})`) });
  });
  out.push(..._aqGlimmerEntries().map(e => ({ ...e, moment: true })));
  out.push(..._aqMilestoneEntries(tank).map(e => ({ ...e, moment: true, mk: 'milestone' })));
  if (typeof aqCardEntries === 'function') out.push(...aqCardEntries(tank).map(e => ({ ...e, mk: 'residents' })));
  if (tank.cycle && tank.cycle.startedAt) out.push({ t: ms(tank.cycle.startedAt), kind: 'test', icon: '🔄', title: 'Started cycling', sub: '' });
  if (tank.cycle && tank.cycle.doneAt) out.push({ t: ms(tank.cycle.doneAt), kind: 'test', icon: '🎉', title: 'Cycle complete', sub: '', moment: true, mk: 'milestone', both: true });
  return out.filter(e => e.t).sort((a, b) => b.t - a.t);
}

let _aqHistQuery = '', _aqHistSearchOpen = false;
const _aqSvg = d => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const AQ_SVG_SEARCH = _aqSvg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>');
const AQ_SVG_EXPORT = _aqSvg('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2"/>');

/** 🔍 shows the search box (focused); tapping again hides it and clears the search. */
function aqToggleHistSearch() {
  _aqHistSearchOpen = !_aqHistSearchOpen;
  if (!_aqHistSearchOpen) { _aqHistQuery = ''; _aqHistShown = 40; }
  aqRenderTank();
  if (_aqHistSearchOpen) document.getElementById('aq-hist-search')?.focus();
}
const _aqPlain = html => String(html || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&quot;|&lt;|&gt;/g, ' ').toLowerCase();

/** Typing in the History search box only redraws the list, so the box keeps focus. */
function aqHistorySearch(v) {
  _aqHistQuery = v; _aqHistShown = 40;
  const el = document.getElementById('aq-hist-list'), tank = aqTankById(_aqOpenTankId);
  if (el && tank) el.innerHTML = _aqHistListHtml(tank);
}

function _aqHistoryTabHtml(tank) {
  const side = _aqJournalSide();
  const pills = (side === 'moments' ? AQ_MOMENT_FILTERS : AQ_LOG_FILTERS).map(([id, l]) => `<button class="aq-chart-pill${_aqHistFilter === id ? ' active' : ''}" onclick="aqHistoryFilter('${id}')">${l}</button>`).join('');
  const tool = (call, label, icon, extra) => `<button class="aq-icon-btn aq-hist-tool${extra || ''}" onclick="${call}" title="${label}" aria-label="${label}">${icon}</button>`;
  return `
    ${aqSegHtml([['moments', 'Moments'], ['log', 'Log']], side, id => `aqJournalSide('${id}')`, 'aq-journal-side')}
    ${side === 'moments' ? `
    ${aqSceneOn() && typeof aqTimelineCardHtml === 'function' ? aqTimelineCardHtml(tank) : ''}
    <button class="aq-btn-ghost aq-wide-btn aq-glim-add" onclick="aqOpenGlimmerSheet()">✨ Add a glimmer</button>` : ''}
    <div class="aq-hist-bar">
      <div class="aq-chart-pills aq-hist-pills">${pills}</div>
      <div class="aq-hist-tools">
        <button class="aq-icon-btn aq-hist-tool${_aqHistSearchOpen ? ' on' : ''}" onclick="aqToggleHistSearch()" title="Search" aria-label="Search" aria-expanded="${_aqHistSearchOpen}">${AQ_SVG_SEARCH}</button>
        ${side === 'moments' ? tool('aqOpenWrapped()', `${aqWrappedYear()} in review`, aqIcon('gift'), ' aq-hist-wrapped')
          : tool('aqExportHistory()', 'Export the log as a spreadsheet', AQ_SVG_EXPORT)}
      </div>
    </div>
    ${_aqHistSearchOpen ? `<input type="search" id="aq-hist-search" class="aq-hist-search" placeholder="${side === 'moments' ? 'Search moments…' : 'Search the log…'}" value="${aqEsc(_aqHistQuery)}" oninput="aqHistorySearch(this.value)" aria-label="Search">` : ''}
    <div class="aq-card aq-hist" id="aq-hist-list">${_aqHistListHtml(tank)}</div>`;
}

function _aqHistListHtml(tank) {
  const all = _aqHistoryEntries(tank), q = _aqHistQuery.trim().toLowerCase();
  const f = _aqHistFilter, side = _aqJournalSide();
  const pool = side === 'moments' ? all.filter(e => e.moment) : all.filter(e => !e.moment || e.both);
  let list = f === 'moments' || f === 'all' ? pool
    : f === 'glimmer' ? pool.filter(e => e.kind === 'glimmer')
    : f === 'milestone' ? pool.filter(e => e.mk === 'milestone')
    : f === 'arrivals' ? pool.filter(e => e.mk === 'residents')
    : pool.filter(e => e.kind === f);
  if (q) list = pool.filter(e => q.split(/\s+/).every(w => (_aqPlain(e.title) + ' ' + _aqPlain(e.sub)).includes(w)));
  const shown = list.slice(0, _aqHistShown);
  const dayLabel = t => {
    const d = new Date(t), start = x => new Date(x.getFullYear(), x.getMonth(), x.getDate());
    const days = Math.round((start(new Date()) - start(d)) / 86400000);
    return days <= 0 ? 'Today' : days === 1 ? 'Yesterday'
      : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
  };
  let lastDay = '';
  const rows = shown.map(e => {
    const day = dayLabel(e.t), head = day !== lastDay ? `<div class="aq-hist-day">${day}</div>` : '';
    lastDay = day;
    // Like Supplies: the whole row opens it (edit, the card, or "remove?"), with a › — no little buttons
    const open = ((e.action || '').match(/onclick="([^"]*)"/) || [])[1];
    return `${head}
      <div class="aq-hist-row${open ? ' aq-row-tap' : ''}"${open ? ` role="button" tabindex="0" onclick="${open}" onkeydown="if (event.key === 'Enter') { ${open} }"` : ''}>
        <span class="aq-hist-icon">${aqIco(e.icon)}</span>
        <div class="aq-hist-main"><div class="aq-hist-title">${e.title}</div>${e.sub ? `<div class="aq-hist-sub">${e.sub}</div>` : ''}</div>
        ${open ? '<span class="aq-sup-chev" aria-hidden="true">›</span>' : ''}
      </div>`;
  }).join('');
  return `
      ${rows || `<div class="aq-empty-line">${q ? `Nothing matches “${aqEsc(_aqHistQuery.trim())}”` : f === 'all' ? 'Nothing logged yet. What you do on the Tank tab shows up here.' : f === 'moments' ? 'Your glimmers live here, with milestones and new arrivals. Add one any time.' : 'Nothing here yet'}</div>`}
      ${list.length > shown.length ? `<button class="aq-link-btn aq-log-more" onclick="aqHistoryMore()">Show more</button>` : ''}`;
}

/** A ticked-off job in the journal: nothing to edit, so tapping it offers to remove it. */
async function aqAskDeleteActivity(id) {
  const ok = await AQ_HOST.confirm('Remove this from the journal? It will count as not done.', { title: 'Remove entry', confirmLabel: 'Remove', danger: true });
  if (ok) aqDeleteActivity(id);
}

function aqDeleteActivity(id) {
  const ref = AQ_HOST.db().collection('aquariumTanks').doc(_aqOpenTankId).collection('activity').doc(id);
  ref.get().then(snap => {
    const data = snap.data();
    return ref.delete().then(() => AQ_HOST.toast('Entry removed', { label: 'Undo', onClick: () => ref.set(data) }));
  }).catch(() => AQ_HOST.toast('⚠️ Delete failed'));
}

// ── Setup (⚙) ────────────────────────────────────────────────────
const AQ_EQUIP_TYPES = [
  ['filter', '🌀', 'Filter'], ['heater', '🔥', 'Heater'], ['light', '💡', 'Light'], ['co2', '🫧', 'CO₂'],
  ['air', '💨', 'Air pump'], ['thermo', '🌡️', 'Thermometer'], ['other', '🔧', 'Other'],
];
const AQ_EQUIP_LINE_ICON = { filter: 'filter', heater: 'heater', light: 'light', co2: 'bubbles', air: 'air', thermo: 'thermo', other: 'wrench' };

/** Residents: the tank's equipment, in the same card and tiles as fish and plants. Tap one to see or change it. */
/** Equipment → Edit: move items up or down, or remove them (Undo in the toast). */
let _aqEquipEditing = false;
function aqToggleEquipEdit() { _aqEquipEditing = !_aqEquipEditing; aqRenderTank(); }
function aqEquipMove(i, d) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const list = [...(tank.equipment || [])], j = i + d;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  aqUpdateTank(tank.id, { equipment: list });
}
function aqEquipRemove(i) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const prev = tank.equipment || [], item = prev[i];
  aqUpdateTank(tank.id, { equipment: prev.filter((_, j) => j !== i) })
    .then(() => AQ_HOST.toast(`${item && (item.name || _aqEquipType(item.type)[2]) || 'Equipment'} removed`, { label: 'Undo', onClick: () => aqUpdateTank(tank.id, { equipment: prev }) }));
}

function _aqEquipCardHtml(tank) {
  const list = tank.equipment || [], editing = _aqEquipEditing && list.length, grid = !editing && _aqResView('equipment') === 'grid';
  const items = list.map((e, i) => {
    const [id, , label] = _aqEquipType(e.type);
    const filterTask = e.type === 'filter' && aqTaskList(tank).find(t => t.id === 'filter');
    const since = e.since ? new Date(e.since + 'T12:00:00').toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '';
    const icon = aqIcon(AQ_EQUIP_LINE_ICON[id] || 'wrench');
    const meta = [e.name ? label : '', e.type === 'light' && e.strength ? AQ_PLANT_LIGHT[e.strength] : '', since ? 'since ' + since : '', filterTask && filterTask.lastDone ? `rinsed ${aqDaysAgo(filterTask.lastDone)}` : ''].filter(Boolean);
    const tap = `onclick="aqOpenEquipSheet(${i})" role="button" tabindex="0" onkeydown="if (event.key === 'Enter') aqOpenEquipSheet(${i})"`;
    if (editing) return `
      <div class="aq-stock-row aq-equip-edit-row">
        <span class="aq-equip-icon">${icon}</span>
        <div class="aq-stock-name">${aqEsc(e.name || label)}</div>
        <div class="aq-stepper">
          <button onclick="aqEquipMove(${i}, -1)" aria-label="Move up" ${i ? '' : 'disabled'}>↑</button>
          <button onclick="aqEquipMove(${i}, 1)" aria-label="Move down" ${i < list.length - 1 ? '' : 'disabled'}>↓</button>
          <button onclick="aqEquipRemove(${i})" aria-label="Remove">✕</button>
        </div>
      </div>`;
    return grid ? `
      <div class="aq-fish-tile aq-equip-tile" ${tap}>
        <div class="aq-fish-tile-art">${icon}</div>
        <div class="aq-fish-tile-name">${aqEsc(e.name || label)}</div>
        ${meta.length ? `<div class="aq-fish-tile-species">${aqEsc(meta[0])}</div>` : ''}
      </div>` : `
      <div class="aq-equip-row" ${tap}>
        <span class="aq-equip-icon">${icon}</span>
        <div class="aq-equip-main">
          <div class="aq-equip-name">${aqEsc(e.name || label)}</div>
          ${meta.length ? `<div class="aq-equip-meta">${aqEsc(meta.join(' · '))}</div>` : ''}
          ${e.notes ? `<div class="aq-equip-notes">${aqEsc(e.notes)}</div>` : ''}
        </div>
        <span class="aq-sup-chev" aria-hidden="true">›</span>
      </div>`;
  }).join('');
  const l = grid ? 'Show as a list' : 'Show as tiles';
  return `
    <div class="aq-card">
      <div class="aq-card-hdr">
        <div class="aq-card-title">Equipment</div>
        <div class="aq-card-actions">
          <button class="aq-icon-btn" onclick="aqOpenEquipSheet()" title="Add equipment" aria-label="Add equipment">＋</button>
          ${list.length && !editing ? `<button class="aq-icon-btn aq-view-btn" onclick="aqResToggleView('equipment')" title="${l}" aria-label="${l}">${grid ? '☰' : '▦'}</button>` : ''}
          ${list.length ? `<button class="aq-icon-btn aq-text-btn${editing ? ' active' : ''}" onclick="aqToggleEquipEdit()" title="${editing ? 'Done editing' : 'Edit'}" aria-label="${editing ? 'Done editing' : 'Edit'}">${editing ? 'Done' : 'Edit'}</button>` : ''}
        </div>
      </div>
      ${!items ? '<div class="aq-empty-line">Keep a note of your filter, heater, light and so on: make, model, when you got it, and what\'s inside.</div>'
        : grid ? `<div class="aq-fish-tiles">${items}</div>` : items}
      ${items ? `<button class="aq-link-btn aq-equip-scape" onclick="aqOpenAquascape('gear')">Show it in your living tank</button>` : ''}
    </div>`;
}
const _aqEquipType = id => AQ_EQUIP_TYPES.find(t => t[0] === id) || AQ_EQUIP_TYPES[AQ_EQUIP_TYPES.length - 1];

/** Setup: Keep it simple, and how reminders arrive. */
function _aqEaseCardHtml(tank) {
  const keep = tank.simpleKeep || aqSimpleDefaultKeep(tank);
  const cleans = aqTaskList(tank).filter(t => aqIsCleaningTask(t) && !t.hidden);
  const target = aqFeedTarget(tank);
  return `
    <div class="aq-card">
      <div class="aq-card-title">Care</div>
      <label class="aq-setting">
        <span><b>Keep it simple</b><span class="aq-setting-hint">Just feeding, water changes and one cleaning job. Tests, dosing and the rest step back (nothing's deleted) and there are no test reminders.</span></span>
        <input type="checkbox" ${tank.simple ? 'checked' : ''} onchange="aqSetSimple('${tank.id}', this.checked)">
      </label>
      ${tank.simple && cleans.length > 1 ? `
      <div class="aq-form-label">The cleaning job to keep</div>
      <div class="aq-chips">${cleans.map(t => `<button class="aq-chip${keep.includes(t.id) ? ' active' : ''}" onclick="aqSimpleClean('${t.id}')">${aqEsc(t.icon || '')} ${aqEsc(t.label)}</button>`).join('')}</div>` : ''}
      <div class="aq-setting aq-setting-seg"><span><b>Feeding</b></span>
        <div class="aq-feed-sched">${[[1, 'Once a day'], [2, 'Twice a day']].map(([v, l]) => `<button class="${target === v ? 'active' : ''}" onclick="aqUpdateTank('${tank.id}', { feedPerDay: ${v} })">${l}</button>`).join('')}</div></div>
      <label class="aq-setting">
        <span><b>Regular fast day</b><span class="aq-setting-hint">Feed shows a fast day instead of due</span></span>
        <select onchange="aqUpdateTank('${tank.id}', { fastWeekday: this.value === '' ? null : Number(this.value) })" aria-label="Regular fast day">
          <option value="">None</option>
          ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d, i) => `<option value="${i}"${tank.fastWeekday != null && Number(tank.fastWeekday) === i ? ' selected' : ''}>${d}</option>`).join('')}
        </select>
      </label>
    </div>`;
}

function aqSimpleClean(taskId) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const wc = aqTaskList(tank).filter(t => t.link === 'waterChange').map(t => t.id);
  aqUpdateTank(tank.id, { simpleKeep: [...wc, taskId] });
}

/** Setup: the water the tank really holds (optional) — water changes and doses use it. */
function _aqWaterVolHtml(tank) {
  const real = Number(tank.waterLitres) > 0;
  return `
      <label class="aq-setting aq-water-vol">
        <span><b>Water it holds</b><span class="aq-setting-hint">${real
          ? `Water changes and doses use ${aqVolTxt(aqVolumeLitres(tank))}`
          : `Sand, wood and the gap at the top take up room. If you know the real amount, add it here`}</span></span>
        <span class="aq-water-vol-in"><input type="number" inputmode="decimal" min="0" step="0.1" placeholder="${aqVolNum(aqTankSizeLitres(tank))}"
          value="${real ? aqVolNum(tank.waterLitres) : ''}" onchange="aqSetWaterLitres('${tank.id}', this.value)" aria-label="Water it holds, in ${aqVolWord()}"><em>${aqVolUnit()}</em></span>
      </label>`;
}

function aqSetWaterLitres(tankId, v) {
  const n = Number(String(v).replace(',', '.'));
  const litres = n > 0 ? Math.round(aqVolToL(n) * 10) / 10 : 0;
  aqUpdateTank(tankId, { waterLitres: litres || AQ_HOST.deleteField() })
    .then(() => AQ_HOST.toast(litres ? `Using ${aqVolTxt(litres)} for water changes and doses` : 'Back to the size estimate'))
    .catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

function _aqSetupHtml(tank) {
  const vol = aqVolumeLitres(tank), target = aqFeedTarget(tank);
  const toggle = (key, on, label, hint) => `
      <label class="aq-setting">
        <span><b>${label}</b><span class="aq-setting-hint">${hint}</span></span>
        <input type="checkbox" ${on ? 'checked' : ''} onchange="aqSetSetting('${key}', this.checked)">
      </label>`;
  return `
    <div class="aq-setup-hdr">
      <button class="aq-link-btn" onclick="aqSetTab('tank')">‹ Tank</button>
      <div class="aq-setup-title">Tank setup</div>
    </div>

    <div class="aq-card">
      <div class="aq-card-hdr">
        <div class="aq-card-title">${aqEsc(aqTankIcon(tank))} ${aqEsc(tank.name || 'Tank')}</div>
        <span class="aq-link" onclick="aqOpenTankSheet('${tank.id}')">Edit</span>
      </div>
      <div class="aq-dims">${aqLenNum(tank.lengthCm)} × ${aqLenNum(tank.widthCm)} × ${aqLenNum(tank.heightCm)} ${aqLenUnit()} <span>(L × W × H)</span></div>
      ${aqTankSizeLitres(tank) ? `<div class="aq-hint">≈ ${aqVolNum(aqTankSizeLitres(tank))} ${aqVolWord()} from the outside measurements</div>` : ''}
      ${aqTankSizeLitres(tank) ? _aqWaterVolHtml(tank) : ''}
      ${aqTankSinceHtml(tank)}
      ${aqQuarantineSettingHtml(tank)}
      <label class="aq-setting">
        <span><b>Show on Today</b><span class="aq-setting-hint">This tank's card on your Today page</span></span>
        <input type="checkbox" ${tank.onDashboard !== false ? 'checked' : ''} onchange="aqToggleOnDashboard('${tank.id}')">
      </label>
    </div>
    ${_aqEaseCardHtml(tank)}
    <div class="aq-card">
      <div class="aq-card-title">Notes</div>
      <textarea id="aq-notes" placeholder="Anything worth remembering about this tank…"
        onchange="aqUpdateTank('${tank.id}', { notes: this.value })">${aqEsc(tank.notes)}</textarea>
    </div>
    <button class="aq-room-link" onclick="aqOpenRoomSettings()">
      <span>🐠</span><span><b>Settings for all your tanks</b><em>Units, living tank and reminders in My Fish Room</em></span><span>›</span>
    </button>

    <div class="aq-setup-actions">
      <button class="aq-btn-ghost aq-btn-danger" onclick="aqTankMenuDelete()">Delete tank</button>
    </div>`;
}

// Equipment sheet
let _aqEquipIdx = null;
function aqOpenEquipSheet(i) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  _aqEquipIdx = i == null ? null : i;
  const e = _aqEquipIdx != null ? (tank.equipment || [])[_aqEquipIdx] || {} : {};
  _aqOpenSheet('aquarium-equip', _aqEquipIdx != null ? 'Edit equipment' : 'Add equipment');
  document.getElementById('aq-equip-sheet').innerHTML = `
    <div class="aq-form-label">Type</div>
    <div class="aq-equip-types">${AQ_EQUIP_TYPES.map(([id, icon, l]) => `
      <button class="aq-chart-pill${(e.type || 'filter') === id ? ' active' : ''}" data-type="${id}" onclick="aqPickEquipType(this)">${l}</button>`).join('')}</div>
    <div id="aq-eq-strength-wrap"${(e.type || 'filter') === 'light' ? '' : ' style="display:none"'}>
      <div class="aq-form-label">How strong is it?</div>
      <div class="aq-equip-strength">${[['low', 'Low'], ['medium', 'Medium'], ['high', 'High']].map(([id, l]) => `
        <button class="aq-chart-pill${(e.strength || 'medium') === id ? ' active' : ''}" data-strength="${id}" onclick="aqPickEquipType(this)">${l}</button>`).join('')}</div>
      <div class="aq-hint">Low: a basic light that came with the tank. High: a strong planted-tank light. Used to check your plants.</div>
    </div>
    <div class="aq-form-label">Make and model</div>
    <input type="text" id="aq-eq-name" value="${aqEsc(e.name || '')}" placeholder="e.g. Fluval 207" maxlength="80">
    <div class="aq-form-label">Since <span class="aq-opt">(optional)</span></div>
    <input type="date" id="aq-eq-since" value="${aqEsc(e.since || '')}">
    <div class="aq-form-label">Notes <span class="aq-opt">(optional)</span></div>
    <textarea id="aq-eq-notes" placeholder="e.g. sponge + ceramic rings, set to 25 °C" maxlength="300">${aqEsc(e.notes || '')}</textarea>
    <button class="aq-btn-primary" onclick="aqSubmitEquip()">${_aqEquipIdx != null ? 'Save changes' : 'Add'}</button>
    ${_aqEquipIdx != null ? '<button class="aq-btn-ghost aq-btn-danger" onclick="aqDeleteEquip()">Remove</button>' : ''}`;
}

function aqPickEquipType(btn) {
  btn.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('active', b === btn));
  if (btn.dataset.type) document.getElementById('aq-eq-strength-wrap').style.display = btn.dataset.type === 'light' ? '' : 'none';
}

function aqSubmitEquip() {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const type = (document.querySelector('.aq-equip-types .active') || {}).dataset?.type || 'other';
  const strength = type === 'light' ? ((document.querySelector('.aq-equip-strength .active') || {}).dataset?.strength || 'medium') : null;
  const item = {
    type, strength, name: document.getElementById('aq-eq-name').value.trim(),
    since: document.getElementById('aq-eq-since').value || null,
    notes: document.getElementById('aq-eq-notes').value.trim(),
  };
  const list = [...(tank.equipment || [])];
  if (_aqEquipIdx != null) list[_aqEquipIdx] = { ...list[_aqEquipIdx], ...item }; else list.push(item);
  AQ_HOST.closeSheet();
  aqUpdateTank(tank.id, { equipment: list }).then(() => AQ_HOST.toast(_aqEquipIdx != null ? 'Equipment updated' : 'Equipment added'))
    .catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

function aqDeleteEquip() {
  const tank = aqTankById(_aqOpenTankId); if (!tank || _aqEquipIdx == null) return;
  const prev = tank.equipment || [];
  AQ_HOST.closeSheet();
  aqUpdateTank(tank.id, { equipment: prev.filter((_, j) => j !== _aqEquipIdx) })
    .then(() => AQ_HOST.toast('Equipment removed', { label: 'Undo', onClick: () => aqUpdateTank(tank.id, { equipment: prev }) }));
}

// ── Living tank switched off: a simple tile for the dashboard ────
function aqNoSceneHtml(tank) {
  const n = (tank.fish || []).reduce((s, f) => s + (Number(f.qty) || 1), 0);
  return `<div class="aq-noscene"><span class="aq-noscene-icon">${aqEsc(aqTankIcon(tank))}</span><span>${n ? `${n} fish` : 'No fish yet'}</span></div>`;
}

Object.assign(window, { aqJournalSide, aqOpenTimelineInJournal, aqToggleEquipEdit, aqEquipMove, aqEquipRemove,
  aqSaveFoods, aqSetFoodNudge, aqOpenFoodsSheet, aqRenderFoodsSheet, aqOpenFoodSheet, aqFoodSheetPick, aqFoodSheetSet, aqFoodSheetTank, aqSaveFoodSheet, aqDeleteFoodSheet, aqSupRowHtml,
  AQ_TANK_TABS, AQ_TAB_ALIASES, aqSetUnit, aqToggleTasksEdit, aqOpenFeedSheet, aqToggleFood, aqFeedSelected, aqSetFastDay, aqEndHolidayAsk, aqStartHolidayFromSetup, aqAddFood, aqRemoveFood, aqAnimOn, aqSceneOn, aqSetSetting, aqTankAction, aqPlayAnim,
  aqHistoryFilter, aqHistoryMore, aqHistorySearch, aqToggleHistSearch, aqFoodAge, aqUseByTxt, aqDeleteActivity, aqAskDeleteActivity, aqOpenEquipSheet, aqPickEquipType, aqSubmitEquip, aqDeleteEquip, aqNoSceneHtml,
  _aqTankTabHtml, _aqResidentsTabHtml, _aqHistoryTabHtml, _aqSetupHtml,
});
