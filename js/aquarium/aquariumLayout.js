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
  aqRenderTank();
  if (typeof aqRenderDashWidget === 'function') aqRenderDashWidget();
}
function aqSetSetting(key, on) {
  AQ_HOST.local.set(key, on ? 'on' : 'off');
  aqRenderTank();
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
  AQ_HOST.toast('🌱 Fresh start. Every job counts from today', { label: 'Undo', onClick: () => {
    const back = {};
    before.forEach(t => { back[`tasks.${t.id}.lastDone`] = t.lastDone; back[`tasks.${t.id}.lastDoneBy`] = t.lastDoneBy; });
    aqUpdateTank(tank.id, back);
  } });
}

function aqWelcomeLater() { AQ_HOST.local.set('welcome:' + _aqOpenTankId, String(Date.now())); aqRenderTank(); }

let _aqNotesOpen = false, _aqUpOpen = false;
function aqToggleNotes() { _aqNotesOpen = !_aqNotesOpen; aqRenderTank(); }
function aqToggleComingUp() { _aqUpOpen = !_aqUpOpen; aqRenderTank(); }

/** Everything that wants a word, most important first. Only the first shows until you ask for more. */
function _aqTankNotes(tank) {
  const notes = [];
  if (aqWelcomeBackDue(tank)) notes.push(`
    <div class="aq-welcome">
      <div class="aq-welcome-h">Welcome back 👋</div>
      <p>Life gets busy. Want a fresh start? Every job's timer starts again from today, and nothing is lost from your history.</p>
      <div class="aq-welcome-row"><button class="aq-pill-btn" onclick="aqStartFresh()">🌱 Start fresh</button><button class="aq-pill-btn soft" onclick="aqWelcomeLater()">Not now</button></div>
      ${tank.simple ? '' : `<button class="aq-link-btn aq-welcome-simple" onclick="aqSetSimple('${tank.id}', true).then(() => AQ_HOST.toast('🌿 Keeping it simple. Change it any time in ⚙ Setup'))">Feeling swamped? Keep it simple: just feeding, water changes and one clean ›</button>`}
    </div>`);
  [aqSettleBannerHtml(tank), aqQtNudgeHtml(tank), _aqNudgeHtml(tank), aqGiftNoteHtml(tank), aqMilestoneBannerHtml(tank), aqWrappedBannerHtml(tank)]
    .forEach(h => { if (h && h.trim()) notes.push(...h.split(/(?=\n\s*<div class="aq-(?:nudge|milestone))/).filter(x => x.trim())); });
  if (!notes.length) {
    const h = aqWaterHealth(tank);
    if (h.state === 'ok') notes.push(`
      <div class="aq-nudge aq-note-calm" onclick="aqSetTab('water')" role="button">
        <span class="aq-nudge-icon">💧</span><span class="aq-nudge-text"><b>The water's looking good</b>${tank.lastParams && tank.lastParams.at ? `<span class="aq-nudge-sub">Tested ${aqDaysAgo(tank.lastParams.at)}</span>` : ''}</span><span class="aq-health-go">›</span>
      </div>`);
  }
  return notes;
}

function _aqNotesHtml(tank) {
  const notes = _aqTankNotes(tank);
  if (!notes.length) return '';
  const more = notes.length - 1;
  return `
    <div class="aq-notes">${_aqNotesOpen ? notes.join('') : notes[0]}</div>
    ${more ? `<button class="aq-notes-more" onclick="aqToggleNotes()" aria-expanded="${_aqNotesOpen}">
      <span class="aq-dots">${notes.map((_, i) => `<i class="${_aqNotesOpen || !i ? 'on' : ''}"></i>`).join('')}</span>
      <span>${_aqNotesOpen ? 'Show less' : `${more} more note${more === 1 ? '' : 's'} ›`}</span></button>` : ''}`;
}

function _aqTogetherHtml(tank) {
  const since = typeof aqTankSince === 'function' && aqTankSince(tank);
  return since ? `<div class="aq-together">${aqEsc(tank.name || 'Your tank')} · ${aqEsc(aqAgeTxt(since))} together</div>` : '';
}

const _AQ_COUNT_WORD = ['No', 'One', 'Two', 'Three'];

function _aqTankTabHtml(tank) {
  const feeds = aqFeedsToday(tank), target = aqFeedTarget(tank);
  const tile = (onclick, icon, label, sub, cls, taskId) => `
      <button class="aq-act${cls ? ' ' + cls : ''}" onclick="${onclick}"${taskId && _aqTasksEditing ? ` data-task-id="${taskId}" onpointerdown="aqTaskDragStart(event, this)"` : ' onpointerdown="aqTaskPress(event)"'}>
        ${taskId && _aqTasksEditing ? '<span class="aq-act-grip" aria-hidden="true">⠿</span>' : ''}
        <span class="aq-act-icon">${icon}</span>
        <span class="aq-act-label">${aqEsc(label)}</span>
        <span class="aq-act-sub">${sub}</span>
      </button>`;
  const fed = feeds.count >= target;
  const ed = _aqTasksEditing, away = aqAway(tank), fast = aqIsFastDay(tank) && !feeds.count;
  const foods = _aqFoodsOn(0).length ? ` · ${aqEsc(_aqFoodsOn(0).join(', '))}` : '';
  const feedTile = ed
    ? tile(`aqUpdateTank('${tank.id}', { feedPerDay: ${target === 1 ? 2 : 1} })`, '🍤', 'Feed', target === 1 ? 'Once a day ⇄' : 'Twice a day ⇄', 'editing')
    : away && !feeds.count ? tile(`aqTankAction('feed')`, '🍤', 'Feed', 'Away', '')
    : fast ? tile(`aqTankAction('feed')`, '🍤', 'Feed', '🌙 Fast day', 'done')
    : tile(`aqTankAction('feed')`, '🍤', 'Feed', (fed ? `Fed ${feeds.count} of ${target} ✓` : `${feeds.count} of ${target}`) + foods, fed ? 'done' : feeds.count ? 'done part' : 'due');
  const today = [feedTile], later = [];
  let waiting = fed || fast || (away && !feeds.count) ? 0 : 1;
  aqTaskList(tank).forEach(t => {
    if (ed) { today.push(tile(`aqOpenTaskMenu('${t.id}')`, aqEsc(t.icon), t.label, t.hidden ? 'Hidden' : t.freqDays ? `Every ${t.freqDays} day${t.freqDays === 1 ? '' : 's'}${t.baseFreq && t.baseFreq !== t.freqDays ? ` · usually ${t.baseFreq}` : ''}` : 'No schedule', t.hidden ? 'editing aq-act-hidden' : 'editing', t.id)); return; }
    if (aqTaskQuiet(tank, t)) return;
    const done = aqDoneToday(t), s = aqTaskStatus(t);
    if (away && !done) { later.push(tile(`aqTankAction('${t.id}')`, aqEsc(t.icon), t.label, 'Paused', '')); return; }
    const isToday = done || s.state === 'due';
    if (isToday && !done) waiting++;
    (isToday && s.state !== 'unscheduled' ? today : later).push(
      tile(`aqTankAction('${t.id}')`, aqEsc(t.icon), t.label, aqTaskWord(t), done ? 'done' : s.state === 'due' && t.lastDone ? 'due' : ''));
  });
  const dose = AQ_HOST.has('dosing') && !tank.hideDose && !tank.simple;
  if (ed) {
    if (AQ_HOST.has('dosing')) today.push(tile(`aqUpdateTank('${tank.id}', { hideDose: ${!tank.hideDose} })`, '🧴', 'Dose', tank.hideDose ? 'Hidden · tap to show' : 'Tap to hide', tank.hideDose ? 'editing aq-act-hidden' : 'editing'));
    today.push(tile('aqAddTaskPrompt()', '＋', 'Add task', '', 'editing aq-act-add'));
  } else if (dose) later.push(tile(`aqTankAction('dose')`, '🧴', 'Dose', AQ_STATE.products.length ? 'When you need it' : 'Add a product', ''));

  const welcome = !ed && aqWelcomeBackDue(tank);
  const summary = ed ? '' : away ? 'Reminders are paused while you\'re away 🏖'
    : welcome || waiting > 3 ? 'Pick one, there\'s no rush 🌿'
    : waiting ? `${_AQ_COUNT_WORD[waiting]} small job${waiting === 1 ? '' : 's'} today 🌿`
    : today.length > 1 || fed ? 'All done. Enjoy your tank ✨' : 'Nothing due today. Enjoy your tank ✨';
  // Coming up: the soonest scheduled job, then everything else on tap
  const next = ed ? null : aqCareTasks(tank).filter(t => !aqDoneToday(t) && ['soon', 'ok'].includes(aqTaskStatus(t).state))
    .sort((a, b) => aqTaskStatus(a).dueAt - aqTaskStatus(b).dueAt)[0];
  const nextTxt = next ? `${aqEsc(next.label.charAt(0).toLowerCase() + next.label.slice(1))} ${aqTaskWord(next).replace(/^On /, 'on ').replace(/^In /, 'in ').replace('Tomorrow', 'tomorrow')}` : 'other jobs, whenever you like';

  return `
    ${aqSceneOn() ? aqSceneHtml(tank) : ''}
    ${ed ? '' : _aqTogetherHtml(tank)}
    ${ed ? '' : _aqNotesHtml(tank)}
    ${aqCourseCardsHtml(tank)}
    <div class="aq-acts-head">
      <div><div class="aq-acts-title">${ed ? 'Edit tasks' : 'Today\'s care'}</div>${summary ? `<div class="aq-acts-sum">${summary}</div>` : ''}</div>
      <button class="aq-icon-btn${ed ? ' active' : ''}" onclick="aqToggleTasksEdit()" aria-label="${ed ? 'Done editing' : 'Edit tasks'}">${ed ? 'Done' : '<span class="aq-pencil">✎</span>'}</button>
    </div>
    <div class="aq-acts">${today.join('')}</div>
    ${!ed && later.length ? `
    <button class="aq-coming-up" onclick="aqToggleComingUp()" aria-expanded="${_aqUpOpen}">
      <span class="aq-coming-up-i">🗓️</span><span class="aq-coming-up-t"><b>Coming up</b> · ${nextTxt}</span>
      <span class="aq-coming-up-n">${_aqUpOpen ? 'Hide' : `${later.length} ›`}</span>
    </button>
    ${_aqUpOpen ? `<div class="aq-acts aq-acts-later">${later.join('')}</div>` : ''}` : ''}
    <div class="aq-hint aq-acts-hint">${ed ? 'Drag a task to move it. Tap it to set how often it\'s due, rename, hide or remove it. Tap Feed to switch between once and twice a day.' : 'Tap to tick off · tap again to undo · hold to edit'}</div>`;
}

/** At most one prompt under the tank: the most useful thing to do next, in gentle words. */
function _aqNudgeHtml(tank) {
  const n = (icon, text, onclick, btn, cls) => `
    <div class="aq-nudge${cls ? ' ' + cls : ''}" onclick="${onclick}" role="button">
      <span class="aq-nudge-icon">${icon}</span><span class="aq-nudge-text">${text}</span>${btn ? `<span class="aq-nudge-btn">${btn}</span>` : '<span class="aq-health-go">›</span>'}
    </div>`;
  if (aqAway(tank)) return n('🏖', `<b>Away until ${_aqDayTxt(aqAway(tank))}</b><span class="aq-nudge-sub">Reminders are paused</span>`, 'aqEndHolidayAsk()', "I'm back");
  if (aqIsCycling(tank)) return n('🔄', `<b>Cycling · day ${aqCycleDay(tank)}</b><span class="aq-nudge-sub">See how it's going</span>`, "aqSetTab('water')");
  const a = aqWaterChangeAdvice(tank);
  const toxic = a && a.reasons.some(r => r.param.toxic);
  const names = a ? a.reasons.map(r => r.param.label).join(' and ') : '';
  if (a && a.percent) return toxic
    ? n('💧', `<b>${aqEsc(names)} is showing</b><span class="aq-nudge-sub">A water change of about ${a.percent}% (${aqVolTxt(a.litres)}) would help your fish</span>`, `aqOpenWaterChangeSheet(${a.percent})`, 'Log it', 'aq-note-alert')
    : n('💧', `<b>${aqEsc(names)} ${a.reasons.length > 1 ? 'are' : 'is'} a little above your range</b><span class="aq-nudge-sub">A water change of about ${a.percent}% would help, whenever suits you</span>`, `aqOpenWaterChangeSheet(${a.percent})`, 'Log it');
  if (a) return n('💧', `<b>${aqEsc(names)} ${a.reasons.length > 1 ? 'are' : 'is'} a little above your range</b><span class="aq-nudge-sub">Have a look on the Water tab</span>`, "aqSetTab('water')", '', toxic ? 'aq-note-alert' : '');
  if (aqTestDue(tank)) {
    return n('🧪', !tank.lastParams ? '<b>Log your first water test</b><span class="aq-nudge-sub">Whenever you\'re ready</span>'
      : `<b>A water test would be nice</b><span class="aq-nudge-sub">The last one was ${aqDaysAgo(tank.lastParams.at)}</span>`, 'aqOpenParamsSheet()', 'Test');
  }
  if (!tank.simple && (!tank.ideal || !Object.keys(tank.ideal).length)) return n('🎯', '<b>Set your ideal ranges</b><span class="aq-nudge-sub">So the app can keep an eye on the water for you</span>', "aqSetTab('water')");
  return '';
}

let _aqTasksEditing = false;
function aqToggleTasksEdit() { _aqTasksEditing = !_aqTasksEditing; aqRenderTank(); }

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
    const p = AQ_STATE.products, cond = aqConditioner(tank);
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
  _aqOpenSheet('aquarium-feed', '🍤 What are you feeding?');
  const yest = _aqFoodsOn(1), before = _aqFoodsOn(2);
  const same = tank.foodNudge !== false && yest.length === 1 && before.length === 1 && yest[0] === before[0] ? yest[0] : null;
  const hasFoods = (tank.foods || []).length, fastToday = tank.fastDay === AQ_HOST.todayKey();
  document.getElementById('aq-feed-sheet').innerHTML = `
${hasFoods ? `    <div class="aq-feed-recent">
      ${_aqFoodsOn(0).length ? `<div><b>Today:</b> ${aqEsc(_aqFoodsOn(0).join(', '))}</div>` : ''}
      <div><b>Yesterday:</b> ${yest.length ? aqEsc(yest.join(', ')) : 'nothing logged'}</div>
      ${same ? `<div class="aq-feed-tip">💡 ${aqEsc(same)} two days running — something different today?</div>` : ''}
    </div>` : ''}
    ${hasFoods ? `<div class="aq-food-list">${(tank.foods || []).map((f, i) => {
      const last = _aqLastFed(f);
      return `<button class="aq-food-btn" onclick="aqToggleFood(this)" data-i="${i}" aria-pressed="false">
        <span class="aq-food-tick">✓</span>
        <span class="aq-food-icon">${_aqFoodIcon(f)}</span>
        <span class="aq-food-name">${aqEsc(f)}</span>
        <span class="aq-food-last">${aqFoodAge(tank, f) && aqFoodAge(tank, f).stale ? '<span title="Opened over ' + AQ_FOOD_STALE_MONTHS + ' months ago">⚠️</span> ' : ''}${last ? (last === 'today' ? 'today' : last) : 'not yet'}</span>
      </button>`; }).join('')}</div>` : ''}
    ${hasFoods ? `<button class="aq-btn-primary aq-feed-go" id="aq-feed-go" onclick="aqFeedSelected()" disabled>Choose what you're feeding</button>
    <button class="aq-link-btn aq-feed-plain" onclick="aqFeedSelected(true)">Just log a feed</button>`
      : `<button class="aq-btn-primary aq-feed-go" onclick="aqFeedSelected(true)">Log a feed</button>`}
    ${!aqFeedsToday(tank).count ? `<button class="aq-btn-ghost aq-fast-btn" onclick="aqSetFastDay(${fastToday ? 'false' : 'true'})">${fastToday ? 'Not a fast day after all' : '🌙 Fast day today'}</button>` : ''}
    <div class="aq-hint">${hasFoods ? 'Change your foods' : 'Add your foods to choose what you feed'} in <span class="aq-link" onclick="AQ_HOST.closeSheet(); aqSetTab('setup')">⚙ Setup</span>.</div>`;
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
  const foods = none ? [] : [...document.querySelectorAll('#aq-feed-sheet .aq-food-btn.selected')].map(b => (tank.foods || [])[Number(b.dataset.i)]).filter(Boolean);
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
  if (ok) aqEndHoliday().then(() => AQ_HOST.toast('🏠 Welcome back'));
}

function aqStartHolidayFromSetup() {
  const v = (document.getElementById('aq-away-until') || {}).value;
  if (!v || v < AQ_HOST.todayKey()) { AQ_HOST.toast('Pick the day you\'re back'); return; }
  aqStartHoliday(v).then(() => AQ_HOST.toast(`🏖 Away until ${_aqDayTxt(v)} — reminders paused`));
}

function aqAddFood(name) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  name = String(name || '').trim(); if (!name) return;
  const foods = tank.foods || [];
  if (foods.some(f => f.toLowerCase() === name.toLowerCase())) return;
  aqUpdateTank(tank.id, { foods: [...foods, name] });
}
function aqAddFoodInput() {
  const el = document.getElementById('aq-food-new'); if (!el) return;
  aqAddFood(el.value); el.value = '';
}
function aqRemoveFood(i) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const name = (tank.foods || [])[i];
  aqUpdateTank(tank.id, { foods: (tank.foods || []).filter((_, j) => j !== i), ...(name && (tank.foodOpened || {})[name] ? { foodOpened: _aqWithout(tank.foodOpened, name) } : {}) });
}
const _aqWithout = (obj, key) => { const o = { ...obj }; delete o[key]; return o; };

/** When each food was opened (YYYY-MM-DD) — most lose their vitamins after about 6 months. */
const AQ_FOOD_STALE_MONTHS = 6;
function aqSetFoodOpened(i, v) {
  const tank = aqTankById(_aqOpenTankId), name = tank && (tank.foods || [])[i]; if (!name) return;
  aqUpdateTank(tank.id, { foodOpened: v ? { ...(tank.foodOpened || {}), [name]: v } : _aqWithout(tank.foodOpened || {}, name) });
}
function aqFoodAge(tank, name) {
  const k = (tank.foodOpened || {})[name]; if (!k) return null;
  const d = new Date(k + 'T12:00:00'), now = new Date();
  const months = (now.getFullYear() - d.getFullYear()) * 12 + now.getMonth() - d.getMonth() - (now.getDate() < d.getDate() ? 1 : 0);
  return { date: d, months, stale: months >= AQ_FOOD_STALE_MONTHS, txt: aqAgeTxt(d) };
}

function _aqFoodsCardHtml(tank) {
  const foods = tank.foods || [];
  const sugg = AQ_FOOD_SUGGEST.filter(s => !foods.some(f => f.toLowerCase() === s.toLowerCase()));
  return `
    <div class="aq-card">
      <div class="aq-card-title">🍤 Foods</div>
      ${foods.length ? `<div class="aq-food-rows">${foods.map((f, i) => { const age = aqFoodAge(tank, f); return `
        <div class="aq-food-row">
          <span class="aq-food-icon">${_aqFoodIcon(f)}</span>
          <div class="aq-food-main"><div class="aq-food-name">${aqEsc(f)}</div>
            <div class="aq-food-opened${age && age.stale ? ' stale' : ''}">${age ? `${age.stale ? '⚠️ ' : ''}Opened ${age.txt} ago${age.stale ? ' — worth replacing' : ''}` : 'When did you open it?'}</div></div>
          <input type="date" class="aq-since-input" value="${(tank.foodOpened || {})[f] || ''}" max="${_aqKey(new Date())}" onchange="aqSetFoodOpened(${i}, this.value)" aria-label="${aqEsc(f)} opened on">
          <button class="aq-remove" onclick="aqRemoveFood(${i})" aria-label="Remove ${aqEsc(f)}">✕</button>
        </div>`; }).join('')}</div>
        <div class="aq-hint">Most foods lose their vitamins about ${AQ_FOOD_STALE_MONTHS} months after opening.</div>`
        : '<div class="aq-feed-line">Add the foods you use and Feed will ask which one — handy for mixing up their diet.</div>'}
      <div class="aq-row aq-food-add">
        <input type="text" id="aq-food-new" placeholder="Add a food…" maxlength="40" onkeydown="if(event.key==='Enter') aqAddFoodInput()">
        <button class="aq-btn-ghost" onclick="aqAddFoodInput()">Add</button>
      </div>
      ${sugg.length ? `<div class="aq-chart-pills">${sugg.map(s => `<button class="aq-chart-pill" onclick="aqAddFood('${s}')">+ ${s}</button>`).join('')}</div>` : ''}
      <label class="aq-setting">
        <span><b>Regular fast day</b><span class="aq-setting-hint">Feed shows a fast day instead of due</span></span>
        <select onchange="aqUpdateTank('${tank.id}', { fastWeekday: this.value === '' ? null : Number(this.value) })" aria-label="Regular fast day">
          <option value="">None</option>
          ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d, i) => `<option value="${i}"${tank.fastWeekday != null && Number(tank.fastWeekday) === i ? ' selected' : ''}>${d}</option>`).join('')}
        </select>
      </label>
      ${foods.length ? `
      <label class="aq-setting">
        <span><b>Remind me to mix up foods</b><span class="aq-setting-hint">A nudge on Feed after the same food two days running</span></span>
        <input type="checkbox" ${tank.foodNudge !== false ? 'checked' : ''} onchange="aqUpdateTank('${tank.id}', { foodNudge: this.checked })">
      </label>` : ''}
    </div>`;
}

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
    ${_aqStockCardHtml(tank, 'fish', '🐟 Fish', 'No fish added yet')}
    ${aqSettleCardHtml(tank)}
    ${aqCardsLineHtml(tank)}
    ${_aqStockCardHtml(tank, 'plants', '🌿 Plants', 'No plants added yet')}
    ${aqWishlistCardHtml(tank)}
    ${aqStockingCardHtml(tank)}
    ${aqFameCardHtml(tank)}`;
}

// ── History tab ──────────────────────────────────────────────────
// The Journal opens on ✨ Glimmers (glimmers, plus milestones, arrivals and goodbyes); the full log is one tap away.
const AQ_HISTORY_FILTERS = [['moments', '✨ Glimmers'], ['all', 'Everything'], ['wc', 'Water changes'], ['test', 'Tests'], ['dose', 'Doses'], ['task', 'Tasks'], ['feed', 'Feeding'], ['residents', 'Residents']];
let _aqHistFilter = 'moments';
let _aqHistShown = 40;

function aqHistoryFilter(f) { _aqHistFilter = f; _aqHistShown = 40; if (_aqTab !== 'history') aqSetTab('history'); else aqRenderTank(); }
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
      out.push({ t: ms(e.at), kind: e.kind === 'settle' ? 'residents' : e.kind === 'course' ? 'dose' : 'task', icon: aqEsc(e.icon || '✅'), title: aqEsc(e.label || 'Task'),
        sub: e.kind === 'settle' && e.routine ? `${aqEsc(e.routine)}${e.minutes ? ` · ${aqSettleTimeTxt(e.minutes)}` : ''}` : e.kind === 'course' && e.note ? aqEsc(e.note) : '',
        action: `<button class="aq-log-edit" onclick="aqDeleteActivity('${e.id}')" aria-label="Remove entry">✕</button>` });
    }
  });
  Object.values(feedDays).forEach(f => { f.title = `Fed ${f.n}×`; f.sub = aqEsc(f.foods.join(', ')); });
  // Residents: arrivals and goodbyes
  (tank.fish || []).forEach((f, i) => { if (f.since) out.push({ t: ms(f.since), kind: 'residents', icon: '🐟', title: `${aqEsc(f.qty || 1)} ${aqEsc(f.nick ? `${f.nick} (${f.name})` : f.name)} joined`, sub: '', moment: true, action: `<button class="aq-log-edit" onclick="aqSetTab('residents'); aqOpenFishSheet(${i})" aria-label="Open">›</button>` }); });
  (tank.pastFish || []).forEach((p, i) => {
    const who = p.name ? aqEsc(p.name) : `${p.count > 1 ? p.count + ' ' : ''}${aqEsc(p.species)}`;
    const what = p.reason === 'died' ? 'passed away' : p.reason === 'rehomed' ? 'rehomed' : `moved to ${aqEsc(p.toTank || 'another tank')}`;
    out.push({ t: ms(p.to), kind: 'residents', icon: p.reason === 'died' ? '🌈' : p.reason === 'rehomed' ? '🏡' : '🔀', title: `${who} ${what}`, sub: p.name ? aqEsc(p.species) : '', moment: true, action: edit(`aqOpenFameEdit(${i})`) });
  });
  out.push(..._aqGlimmerEntries().map(e => ({ ...e, moment: true })));
  out.push(..._aqMilestoneEntries(tank).map(e => ({ ...e, moment: true })));
  if (typeof aqCardEntries === 'function') out.push(...aqCardEntries(tank));
  if (tank.cycle && tank.cycle.startedAt) out.push({ t: ms(tank.cycle.startedAt), kind: 'test', icon: '🔄', title: 'Started cycling', sub: '' });
  if (tank.cycle && tank.cycle.doneAt) out.push({ t: ms(tank.cycle.doneAt), kind: 'test', icon: '🎉', title: 'Cycle complete', sub: '', moment: true });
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
  const pills = AQ_HISTORY_FILTERS.map(([id, l]) => `<button class="aq-chart-pill${_aqHistFilter === id ? ' active' : ''}" onclick="aqHistoryFilter('${id}')">${l}</button>`).join('');
  return `
    ${typeof aqTimelineCardHtml === 'function' ? aqTimelineCardHtml(tank) : ''}
    <button class="aq-btn-ghost aq-wide-btn aq-glim-add" onclick="aqOpenGlimmerSheet()">✨ Add a glimmer</button>
    <div class="aq-hist-bar">
      <div class="aq-chart-pills aq-hist-pills">${pills}</div>
      <div class="aq-hist-tools">
        <button class="aq-icon-btn aq-hist-tool${_aqHistSearchOpen ? ' on' : ''}" onclick="aqToggleHistSearch()" aria-label="Search history" aria-expanded="${_aqHistSearchOpen}">${AQ_SVG_SEARCH}</button>
        <button class="aq-icon-btn aq-hist-tool aq-hist-wrapped" onclick="aqOpenWrapped()" aria-label="${aqWrappedYear()} in review" title="${aqWrappedYear()} Tank Wrapped">🎁</button>
        <button class="aq-icon-btn aq-hist-tool" onclick="aqExportHistory()" aria-label="Export history as a spreadsheet" title="Export as a spreadsheet">${AQ_SVG_EXPORT}</button>
      </div>
    </div>
    ${_aqHistSearchOpen ? `<input type="search" id="aq-hist-search" class="aq-hist-search" placeholder="Search history…" value="${aqEsc(_aqHistQuery)}" oninput="aqHistorySearch(this.value)" aria-label="Search history">` : ''}
    <div class="aq-card aq-hist" id="aq-hist-list">${_aqHistListHtml(tank)}</div>`;
}

function _aqHistListHtml(tank) {
  const all = _aqHistoryEntries(tank), q = _aqHistQuery.trim().toLowerCase();
  let list = _aqHistFilter === 'all' ? all : _aqHistFilter === 'moments' ? all.filter(e => e.moment) : all.filter(e => e.kind === _aqHistFilter);
  if (q) list = (_aqHistFilter === 'moments' ? all : list).filter(e => q.split(/\s+/).every(w => (_aqPlain(e.title) + ' ' + _aqPlain(e.sub)).includes(w)));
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
    return `${head}
      <div class="aq-hist-row">
        <span class="aq-hist-icon">${e.icon}</span>
        <div class="aq-hist-main"><div class="aq-hist-title">${e.title}</div>${e.sub ? `<div class="aq-hist-sub">${e.sub}</div>` : ''}</div>
        ${e.action || ''}
      </div>`;
  }).join('');
  return `
      ${rows || `<div class="aq-empty-line">${q ? `Nothing matches “${aqEsc(_aqHistQuery.trim())}”` : _aqHistFilter === 'all' ? 'Nothing logged yet — what you do on the Tank tab shows up here.' : _aqHistFilter === 'moments' ? 'Your glimmers live here, with milestones and new arrivals. Add one any time ✨' : 'Nothing here yet'}</div>`}
      ${list.length > shown.length ? `<button class="aq-link-btn aq-log-more" onclick="aqHistoryMore()">Show more</button>` : ''}`;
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
const _aqEquipType = id => AQ_EQUIP_TYPES.find(t => t[0] === id) || AQ_EQUIP_TYPES[AQ_EQUIP_TYPES.length - 1];

/** Setup: Keep it simple, and how reminders arrive. */
function _aqEaseCardHtml(tank) {
  const keep = tank.simpleKeep || aqSimpleDefaultKeep(tank);
  const cleans = aqTaskList(tank).filter(t => aqIsCleaningTask(t) && !t.hidden);
  const weekly = tank.reminders === 'weekly';
  return `
    <div class="aq-card">
      <div class="aq-card-title">⏰ Care &amp; reminders</div>
      <label class="aq-setting">
        <span><b>Keep it simple</b><span class="aq-setting-hint">Just feeding, water changes and one cleaning job. Tests, dosing and the rest step back (nothing's deleted) and there are no test reminders.</span></span>
        <input type="checkbox" ${tank.simple ? 'checked' : ''} onchange="aqSetSimple('${tank.id}', this.checked)">
      </label>
      ${tank.simple && cleans.length > 1 ? `
      <div class="aq-form-label">The cleaning job to keep</div>
      <div class="aq-chips">${cleans.map(t => `<button class="aq-chip${keep.includes(t.id) ? ' active' : ''}" onclick="aqSimpleClean('${t.id}')">${aqEsc(t.icon || '')} ${aqEsc(t.label)}</button>`).join('')}</div>` : ''}
      <div class="aq-form-label">Reminders</div>
      <div class="aq-seg">
        <button class="${weekly ? '' : 'active'}" onclick="aqUpdateTank('${tank.id}', { reminders: 'each' })">As each job comes up</button>
        <button class="${weekly ? 'active' : ''}" onclick="aqUpdateTank('${tank.id}', { reminders: 'weekly' })">One summary on Sundays</button>
      </div>
      <div class="aq-hint">${weekly ? 'Sunday morning, one note with the week\'s jobs, e.g. "This week: water change and clean glass". Nothing in between.' : 'A reminder when each job falls due.'}</div>
      ${tank.simple ? '' : `      <label class="aq-setting">
        <span><b>Test sooner when the water's off</b><span class="aq-setting-hint">After a reading out of range (or nitrate creeping up), the test reminder comes in 2–4 days instead of a week</span></span>
        <input type="checkbox" ${tank.adaptiveTest !== false ? 'checked' : ''} onchange="aqUpdateTank('${tank.id}', { adaptiveTest: this.checked }).then(() => _aqAdaptTestTask('${tank.id}'))">
      </label>`}
      <button class="aq-btn-ghost aq-wide-btn" onclick="aqTankMenuCycle()">${aqIsCycling(tank) ? '⏹ Stop tracking the cycle' : '🔄 Track tank cycle'}</button>
    </div>`;
}

function aqSimpleClean(taskId) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const wc = aqTaskList(tank).filter(t => t.link === 'waterChange').map(t => t.id);
  aqUpdateTank(tank.id, { simpleKeep: [...wc, taskId] });
}

function _aqSetupHtml(tank) {
  const vol = aqVolumeLitres(tank), target = aqFeedTarget(tank);
  const toggle = (key, on, label, hint) => `
      <label class="aq-setting">
        <span><b>${label}</b><span class="aq-setting-hint">${hint}</span></span>
        <input type="checkbox" ${on ? 'checked' : ''} onchange="aqSetSetting('${key}', this.checked)">
      </label>`;
  const equip = (tank.equipment || []).map((e, i) => {
    const [, icon, label] = _aqEquipType(e.type);
    const filterTask = e.type === 'filter' && aqTaskList(tank).find(t => t.id === 'filter');
    const since = e.since ? new Date(e.since + 'T12:00:00').toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '';
    return `
      <div class="aq-equip-row" onclick="aqOpenEquipSheet(${i})" role="button">
        <span class="aq-equip-icon">${icon}</span>
        <div class="aq-equip-main">
          <div class="aq-equip-name">${aqEsc(e.name || label)}</div>
          <div class="aq-equip-meta">${[label, e.type === 'light' && e.strength ? AQ_PLANT_LIGHT[e.strength] : '', since ? 'since ' + since : '', filterTask && filterTask.lastDone ? `rinsed ${aqDaysAgo(filterTask.lastDone)}` : ''].filter(Boolean).join(' · ')}</div>
          ${e.notes ? `<div class="aq-equip-notes">${aqEsc(e.notes)}</div>` : ''}
        </div>
        <span class="aq-pencil">✎</span>
      </div>`;
  }).join('');
  return `
    <div class="aq-setup-hdr">
      <button class="aq-link-btn" onclick="aqSetTab('tank')">‹ Back to tank</button>
      <div class="aq-setup-title">⚙ Tank setup</div>
    </div>

    <div class="aq-setup-sec">🐠 This tank</div>
    <div class="aq-card">
      <div class="aq-card-hdr">
        <div class="aq-card-title">${aqEsc(aqTankIcon(tank))} ${aqEsc(tank.name || 'Tank')}</div>
        <span class="aq-link" onclick="aqOpenTankSheet('${tank.id}')">Edit</span>
      </div>
      <div class="aq-dims">${aqLenNum(tank.lengthCm)} × ${aqLenNum(tank.widthCm)} × ${aqLenNum(tank.heightCm)} ${aqLenUnit()} <span>(L × W × H)</span></div>
      ${vol ? `<div class="aq-hint">≈ ${aqVolNum(vol)} ${aqVolWord()}</div>` : ''}
      ${aqTankSinceHtml(tank)}
      ${aqQuarantineSettingHtml(tank)}
      <label class="aq-setting">
        <span><b>Show on Today</b><span class="aq-setting-hint">This tank's card on your Today page</span></span>
        <input type="checkbox" ${tank.onDashboard !== false ? 'checked' : ''} onchange="aqToggleOnDashboard('${tank.id}')">
      </label>
    </div>
    <div class="aq-card">
      <div class="aq-card-hdr">
        <div class="aq-card-title">🔌 Equipment</div>
        <span class="aq-link" onclick="aqOpenEquipSheet()">+ Add</span>
      </div>
      ${equip || '<div class="aq-feed-line">Keep a note of your filter, heater, light and so on — make, model, when you got it, and what\'s inside.</div>'}
      ${equip ? `<button class="aq-link-btn aq-equip-scape" onclick="aqOpenAquascape('gear')">🪴 Show it in your living tank</button>` : ''}
    </div>
    <div class="aq-card">
      <div class="aq-card-title">📝 Notes</div>
      <textarea id="aq-notes" placeholder="Anything worth remembering about this tank…"
        onchange="aqUpdateTank('${tank.id}', { notes: this.value })">${aqEsc(tank.notes)}</textarea>
    </div>
    <div class="aq-setup-sec">🌿 Day-to-day care</div>
    ${_aqEaseCardHtml(tank)}
    ${_aqFoodsCardHtml(tank)}
    <div class="aq-card">
      <div class="aq-card-title">🏖 Holiday mode</div>
      ${aqAway(tank) ? `
      <div class="aq-feed-line">Away until <b>${_aqDayTxt(aqAway(tank))}</b>. Reminders are paused and nothing shows as due for any of your tanks.</div>
      <button class="aq-btn-ghost aq-wide-btn" onclick="aqOpenSitterSheet()">📋 Fish-sitter sheet for ${aqEsc(tank.name || 'this tank')}</button>
      <button class="aq-btn-ghost aq-wide-btn" onclick="aqEndHolidayAsk()">I'm back — end holiday mode</button>` : `
      <div class="aq-feed-line">Going away? Pause reminders for all your tanks until you're back. It switches off by itself after that day.</div>
      <div class="aq-row aq-food-add">
        <input type="date" id="aq-away-until" min="${AQ_HOST.todayKey()}" aria-label="Away until">
        <button class="aq-btn-ghost" onclick="aqStartHolidayFromSetup()">Start</button>
      </div>
      <button class="aq-btn-ghost aq-wide-btn" onclick="aqOpenSitterSheet()">📋 Make a fish-sitter sheet</button>`}
    </div>
    <div class="aq-setup-sec">🎨 Look &amp; feel</div>
    <div class="aq-card">
      <div class="aq-card-title">🐟 Living tank</div>
      <button class="aq-btn-ghost aq-wide-btn" onclick="aqOpenAquascape()">🪴 Open Aquascape</button>
      ${toggle('scene', aqSceneOn(), 'Living tank', 'Show your fish swimming in the tank')}
      ${toggle('anim', aqAnimOn(), 'Animations', 'A little animation each time you log a task')}
      ${toggle('dirt', AQ_HOST.local.get('dirt') !== 'off', 'Dirt that shows', 'Algae creeps over the glass and specks build up on the sand when cleaning is overdue')}
      <div class="aq-hint">These switches apply to all your tanks on this device.</div>
    </div>
    <div class="aq-setup-sec">📤 Sharing</div>
    <div class="aq-card">
      <div class="aq-card-title">📤 Share &amp; export</div>
      <div class="aq-share-btns">
        <button class="aq-btn-ghost" onclick="aqShareTank()">📸 Share a picture of ${aqEsc(tank.name || 'your tank')}</button>
        <button class="aq-btn-ghost" onclick="aqExportHistory()">📄 Export history as a spreadsheet</button>
        <button class="aq-btn-ghost" onclick="aqOpenSitterSheet()">📋 Fish-sitter sheet</button>
      </div>
      <div class="aq-hint">The spreadsheet has every water change, test, dose, feed, task and glimmer — opens in Excel, Numbers or Google Sheets.</div>
    </div>
    <div class="aq-setup-sec">📱 On this device</div>
    <div class="aq-card">
      <div class="aq-card-title">📏 Units</div>
      <div class="aq-setting aq-setting-seg"><span><b>Volume and size</b></span>
        <div class="aq-feed-sched">${[['L', 'Litres, cm'], ['gal', 'Gallons, in']].map(([v, l]) => `<button class="${(aqUS() ? 'gal' : 'L') === v ? 'active' : ''}" onclick="aqSetUnit('unitVol','${v}')">${l}</button>`).join('')}</div></div>
      <div class="aq-setting aq-setting-seg"><span><b>Temperature</b></span>
        <div class="aq-feed-sched">${[['C', '°C'], ['F', '°F']].map(([v, l]) => `<button class="${(aqFahr() ? 'F' : 'C') === v ? 'active' : ''}" onclick="aqSetUnit('unitTemp','${v}')">${l}</button>`).join('')}</div></div>
      <div class="aq-hint">These apply to all your tanks on this device.</div>
    </div>

    <div class="aq-setup-actions">
      <button class="aq-btn-ghost aq-btn-danger" onclick="aqTankMenuDelete()">🗑 Delete tank</button>
    </div>`;
}

// Equipment sheet
let _aqEquipIdx = null;
function aqOpenEquipSheet(i) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  _aqEquipIdx = i == null ? null : i;
  const e = _aqEquipIdx != null ? (tank.equipment || [])[_aqEquipIdx] || {} : {};
  _aqOpenSheet('aquarium-equip', _aqEquipIdx != null ? '🔌 Edit equipment' : '🔌 Add equipment');
  document.getElementById('aq-equip-sheet').innerHTML = `
    <div class="aq-form-label">Type</div>
    <div class="aq-equip-types">${AQ_EQUIP_TYPES.map(([id, icon, l]) => `
      <button class="aq-chart-pill${(e.type || 'filter') === id ? ' active' : ''}" data-type="${id}" onclick="aqPickEquipType(this)">${icon} ${l}</button>`).join('')}</div>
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
    ${_aqEquipIdx != null ? '<button class="aq-btn-ghost aq-btn-danger" onclick="aqDeleteEquip()">🗑 Remove</button>' : ''}`;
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
  aqUpdateTank(tank.id, { equipment: list }).then(() => AQ_HOST.toast(_aqEquipIdx != null ? 'Equipment updated' : '🔌 Equipment added'))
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

Object.assign(window, {
  AQ_TANK_TABS, AQ_TAB_ALIASES, aqSetUnit, aqToggleTasksEdit, aqOpenFeedSheet, aqToggleFood, aqFeedSelected, aqSetFastDay, aqEndHolidayAsk, aqStartHolidayFromSetup, aqAddFood, aqAddFoodInput, aqRemoveFood, aqAnimOn, aqSceneOn, aqSetSetting, aqTankAction, aqPlayAnim,
  aqHistoryFilter, aqHistoryMore, aqHistorySearch, aqToggleHistSearch, aqSetFoodOpened, aqFoodAge, aqDeleteActivity, aqOpenEquipSheet, aqPickEquipType, aqSubmitEquip, aqDeleteEquip, aqNoSceneHtml,
  _aqTankTabHtml, _aqResidentsTabHtml, _aqHistoryTabHtml, _aqSetupHtml,
});
