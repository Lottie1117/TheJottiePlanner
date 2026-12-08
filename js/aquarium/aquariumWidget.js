/**
 * Aquarium — Dashboard cards (one per tank)
 * ──────────────────────────────────────────
 * Each tank gets its own dashboard card (widget id `aq-tank-<tankId>`, built
 * from `widget-tpl-aq-tank` in index.html by dashBuildGrid). Like Luna's
 * routine card, it shows a bubble for each thing that's due right now:
 *
 *   🍤 Feed   — until fed the scheduled number of times today (1 or 2)
 *   🧽 Clean  — any due maintenance task that isn't the water change / test
 *   🪣 Water  — water change due → pick 10% / 25% / 50% to log it
 *   🧪 Test   — last water test was 7+ days ago (or never)
 *
 * Tapping ticks it off (with Undo); it reappears when next due. The 💧 drop in
 * the corner shows water health from the latest test vs the tank's ideal ranges.
 */

const AQ_WC_CHOICES = [10, 25, 50];
const _aqDashAnimating = new Set();   // tankIds mid-animation (don't re-render under them)
let _aqDashWcOpen = null;             // tankId whose 10/25/50 picker is open
const _aqDashDose = {};               // tankId → litres just changed (shows a conditioner bubble)

const AQ_HEALTH_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <path class="aq-drop" d="M12 2.2C8.6 6.9 4.8 10.9 4.8 15a7.2 7.2 0 0 0 14.4 0c0-4.1-3.8-8.1-7.2-12.8z"/>
  <path class="aq-plus" d="M12 11.2v7.2M8.4 14.8h7.2"/></svg>`;

/** Dashboard widget ids for the current tanks (used by dashGetOrder). */
/** Dashboard widget ids for the tanks shown on the dashboard (tank.onDashboard !== false). */
function aqDashWidgetIds() {
  return AQ_STATE.tanks.filter(t => t.onDashboard !== false).map(t => 'aq-tank-' + t.id);
}

/** Card width by tank shape: squarish tanks get a half-width card (the user can still resize). */
function aqDashDefaultSize(widgetId) {
  const tank = aqTankById(String(widgetId).replace('aq-tank-', ''));
  return tank && aqSceneAspect(tank) < 1.35 ? 'half' : 'full';
}
function aqTankIcon(tank) { return (tank && tank.icon) || '🐠'; }

function _aqDashSteps(tank) {
  const steps = [];
  const feeds = aqFeedsToday(tank), target = aqFeedTarget(tank);
  const fishless = aqIsCycling(tank) && tank.cycle.method !== 'fish-in';   // nothing to feed yet
  if (feeds.count < target && !fishless) {
    steps.push({ key: 'feed', icon: '🍤', label: target > 1 ? `Feed ${feeds.count + 1}/${target}` : 'Feed' });
  }
  const cleaning = aqDueCleaningTasks(tank);
  if (cleaning.length) steps.push({ key: 'clean', icon: '🧽', label: 'Clean', badge: cleaning.length > 1 ? cleaning.length : 0 });
  const cond = _aqDashDose[tank.id] && aqConditioner(tank);
  if (cond) steps.push({ key: 'dose', icon: '🧴', label: aqFmtDose(aqDoseFor(cond, _aqDashDose[tank.id]), cond.unit) });
  const wc = aqTaskList(tank).find(t => t.link === 'waterChange');
  const advice = aqWaterChangeAdvice(tank);
  if (advice && advice.percent) steps.push({ key: 'water', icon: '🪣', label: `Water ${advice.percent}%`, alert: true });
  else if (wc && aqTaskStatus(wc).state === 'due') steps.push({ key: 'water', icon: '🪣', label: 'Water' });
  if (aqTestDue(tank)) steps.push({ key: 'test', icon: '🧪', label: 'Test' });
  return steps;
}

/** "Next: Water change in 3 days" for the all-done state. */
function _aqDashNext(tank) {
  const ups = aqTaskList(tank).filter(t => t.link !== 'params')
    .map(t => ({ t, s: aqTaskStatus(t) })).filter(x => x.s.dueAt)
    .map(x => ({ label: aqIsCleaningTask(x.t) ? 'Clean' : x.t.label, at: x.s.dueAt.getTime() }));
  const lastTest = aqLastTestAt(tank);
  if (lastTest) ups.push({ label: 'Water test', at: lastTest + aqTestEveryDays(tank) * 86400000 });
  if (!ups.length) return '';
  const next = ups.sort((a, b) => a.at - b.at)[0];
  const days = Math.max(1, Math.ceil((next.at - Date.now()) / 86400000));
  return `Next: ${aqEsc(next.label)} ${days === 1 ? 'tomorrow' : `in ${days} days`}`;
}

function _aqDashCardBody(tank) {
  if (_aqDashWcOpen === tank.id) {
    const advice = aqWaterChangeAdvice(tank), rec = advice && advice.percent ? advice.percent : 0;
    return `
      <div class="aq-dash-ask">Water change — how much?${rec ? ` <span class="aq-rec-note">★ recommended</span>` : ''}</div>
      <div class="aq-steps aq-wc-pick">
        ${[...new Set([...AQ_WC_CHOICES, ...(rec ? [rec] : [])])].sort((a, b) => a - b).map(p => `
          <div class="aq-step" onclick="event.stopPropagation(); aqDashWaterChange('${tank.id}', ${p}, this)">
            <div class="aq-step-circle aq-wc-pct${p === rec ? ' aq-wc-rec' : ''}">${p}%</div>
            <div class="aq-step-label">${aqVolTxt(aqVolumeLitres(tank) * p / 100)}</div>
          </div>`).join('')}
        <div class="aq-step" onclick="event.stopPropagation(); aqDashCloseWc('${tank.id}')">
          <div class="aq-step-circle aq-wc-cancel">✕</div>
          <div class="aq-step-label">Cancel</div>
        </div>
      </div>`;
  }
  const steps = _aqDashSteps(tank);
  if (!steps.length) {
    const next = _aqDashNext(tank);
    return `<div class="aq-steps-alldone aq-dash-done">All done ✨${next ? `<div class="aq-dash-next">${next}</div>` : ''}</div>`;
  }
  return `<div class="aq-steps">` + steps.map(s => `
    <div class="aq-step" onclick="event.stopPropagation(); aqDashStep('${tank.id}','${s.key}', this)">
      <div class="aq-step-circle${s.alert ? ' aq-step-alert' : ''}">${s.icon}${s.badge ? `<span class="aq-dash-badge">${s.badge}</span>` : ''}</div>
      <div class="aq-step-label">${s.label}</div>
    </div>`).join('') + `</div>`;
}

/** Today's jobs for a tank: { done, total } — feeds, due maintenance, water change advice, water test. */
function _aqDashTaskCounts(tank) {
  const isToday = ms => ms && new Date(ms).toDateString() === new Date().toDateString();
  const fishless = aqIsCycling(tank) && tank.cycle.method !== 'fish-in';
  const away = !!aqAway(tank), feeds = aqFeedsToday(tank);
  const target = fishless || away || (aqIsFastDay(tank) && !feeds.count) ? 0 : aqFeedTarget(tank);
  let total = target, done = Math.min(feeds.count, target);
  let wcDue = false;
  aqTaskList(tank).forEach(t => {
    if (t.link === 'params') return;   // the water test is counted below
    if (t.lastDone && isToday(t.lastDone.toMillis())) { total++; done++; }
    else if (!away && aqTaskStatus(t).state === 'due') { total++; if (t.link === 'waterChange') wcDue = true; }
  });
  const advice = aqWaterChangeAdvice(tank);
  if (advice && advice.percent && !wcDue && !away) total++;
  if (isToday(aqLastTestAt(tank))) { total++; done++; } else if (aqTestDue(tank) && !away) total++;
  return { done, total };
}

function _aqDashHealthShort(h) {
  if (h.state === 'ok') return 'All in range';
  if (h.state === 'warn' || h.state === 'bad') return `${h.out.slice(0, 2).join(', ')} out`;
  return h.label;
}


function _aqDashCard(tank, opts) {
  const inList = !!(opts && opts.inList);
  const h = aqWaterHealth(tank);
  const c = _aqDashTaskCounts(tank);
  const pending = c.total - c.done;
  return `
    <div class="aq-dcard aq-dash-card" onclick="aqDashOpenTank('${tank.id}')">
      <div class="aq-dcard-hdr">
        <div class="aq-dcard-title">${aqEsc(aqTankIcon(tank))} ${aqEsc(tank.name || 'Tank')}${aqIsCycling(tank) ? ` <span class="aq-dash-cycle">🔄 Day ${aqCycleDay(tank)}</span>` : ''}${aqAway(tank) ? ' <span class="aq-dash-cycle">🏖 Away</span>' : ''}${tank.quarantine ? ' <span class="aq-dash-cycle">🏥 Quarantine</span>' : ''}${inList && aqTankSince(tank) ? `<div class="aq-dcard-since">since ${aqTankSince(tank).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}</div>` : ''}</div>
        ${inList ? `<button class="aq-pin${tank.onDashboard !== false ? ' on' : ''}" onclick="event.stopPropagation(); aqToggleOnDashboard('${tank.id}')"
            aria-pressed="${tank.onDashboard !== false}" title="${tank.onDashboard !== false ? 'Shown on Today — tap to hide' : 'Hidden from Today — tap to show'}">${tank.onDashboard !== false ? '📌 On Today' : 'Show on Today'}</button>` : ''}
      </div>
      <div class="aq-dash-split">
        <div class="aq-dash-tank">${aqSceneOn() ? aqSceneHtml(tank, { compact: true }) : aqNoSceneHtml(tank)}</div>
        <div class="aq-dash-side">
          <button class="aq-dash-side-btn" title="Water health: ${aqEsc(h.label)}" aria-label="Water health: ${aqEsc(h.label)}"
            onclick="event.stopPropagation(); aqDashOpenTank('${tank.id}', 'water')">
            <span class="aq-health aq-health-${h.state}">${AQ_HEALTH_SVG}</span>
            <span class="aq-dash-side-lbl">${aqEsc(_aqDashHealthShort(h))}</span>
          </button>
          <button class="aq-dash-side-btn aq-dash-tasks${pending ? ' has-pending' : ''}" aria-label="Today's tasks: ${c.done} of ${c.total} done"
            onclick="event.stopPropagation(); aqDashOpenTank('${tank.id}', 'tank')">
            <span class="aq-dash-count">${c.total ? `${c.done}/${c.total}` : '✨'}</span>
            <span class="aq-dash-side-lbl">${c.total ? (pending ? 'tasks today' : 'all done ✨') : 'nothing due'}</span>
          </button>
        </div>
      </div>
      ${_aqDashFeedHtml(tank)}
    </div>`;
}

/** A slim feeding line under the tank: how many feeds today, tap to feed. */
function _aqDashFeedHtml(tank) {
  if (aqIsCycling(tank) && tank.cycle.method !== 'fish-in') return '';
  if (!(tank.fish || []).length) return '';
  const feeds = aqFeedsToday(tank), target = aqFeedTarget(tank);
  const fast = aqIsFastDay(tank) && !feeds.count, away = aqAway(tank) && !feeds.count, fed = feeds.count >= target;
  const txt = fast ? 'Fast day' : away ? 'Away' : fed ? `Fed ${feeds.count}/${target} ✓` : `${feeds.count}/${target} fed`;
  return `
      <button class="aq-dash-feed${fed || fast || away ? ' done' : ''}" onclick="event.stopPropagation(); aqDashFeed('${tank.id}')" aria-label="Feeding: ${aqEsc(txt)}">
        <span>🍤</span><span class="aq-dash-feed-txt">${txt}</span>${fed || fast || away ? '' : '<span class="aq-dash-feed-go">Feed</span>'}
      </button>`;
}

/** Opens the tank on the Tank tab and the feed picker (once today's log has loaded). */
function aqDashFeed(tankId) {
  if (AQ_HOST.dashEditing()) return;
  aqDashOpenTank(tankId, 'tank');
  const tank = aqTankById(tankId);
  if (tank && aqFeedsToday(tank).count < aqFeedTarget(tank)) setTimeout(() => aqTankAction('feed'), 250);
}

function aqRenderDashWidget() {
  document.querySelectorAll('.dash-widget-slot[data-widget-id^="aq-tank-"]').forEach(slot => {
    const tankId = slot.dataset.widgetId.slice('aq-tank-'.length);
    if (_aqDashAnimating.has(tankId)) return;
    const tank = aqTankById(tankId);
    const holder = slot.querySelector('.aq-dash-holder');
    if (!holder) return;
    const oldScene = holder.querySelector('.aq-scene');
    holder.innerHTML = tank ? _aqDashCard(tank)
      : `<div class="aq-dcard"><div class="aq-empty-line">${AQ_STATE.loaded ? 'Tank removed' : 'Loading…'}</div></div>`;
    // Keep the little tank's fish mid-swim when nothing in it changed
    const newScene = holder.querySelector('.aq-scene');
    if (oldScene && newScene && oldScene.dataset.key === newScene.dataset.key) newScene.replaceWith(oldScene);
  });
}

// ── Actions ──────────────────────────────────────────────────────
function aqDashOpenTank(tankId, tab) {
  if (AQ_HOST.dashEditing()) return;
  AQ_HOST.goTo('aquarium');
  aqOpenTank(tankId);
  if (tab) aqSetTab(tab);
}

/** Luna-style tick animation, then run the action and re-render. */
function _aqDashAnimate(tankId, el, run) {
  if (_aqDashAnimating.has(tankId)) return;
  _aqDashAnimating.add(tankId);
  el.classList.add('aq-step-done');
  const circle = el.querySelector('.aq-step-circle');
  if (circle) circle.textContent = '✓';
  setTimeout(() => {
    el.classList.add('aq-step-leaving');
    setTimeout(async () => {
      try { await run(); } catch (e) { AQ_HOST.toast('⚠️ Couldn\'t save — try again'); }
      _aqDashAnimating.delete(tankId);
      aqRenderDashWidget();
    }, 300);
  }, 650);
}

function aqDashStep(tankId, key, el) {
  const tank = aqTankById(tankId);
  if (!tank) return;
  const name = tank.name || 'Tank';
  if (key === 'water') { _aqDashWcOpen = tankId; aqRenderDashWidget(); return; }
  if (key === 'test') { aqDashOpenTank(tankId, 'water'); setTimeout(() => aqOpenParamsSheet(), 150); return; }
  if (key === 'dose') {
    const cond = aqConditioner(tank), litres = _aqDashDose[tankId];
    if (!cond || !litres) return;
    _aqDashAnimate(tankId, el, async () => {
      delete _aqDashDose[tankId];
      const ref = await aqLogDose(tankId, cond, litres);
      AQ_HOST.toast(`🧴 ${cond.name} dosed`, { label: 'Undo', onClick: () => ref.delete() });
    });
  }
  if (key === 'feed') {
    _aqDashAnimate(tankId, el, async () => {
      await aqLogFeed(tankId);
      AQ_HOST.toast(`🍤 ${name} fed`, { label: 'Undo', onClick: () => aqUndoFeed(tankId) });
    });
  }
  if (key === 'clean') {
    _aqDashAnimate(tankId, el, async () => {
      const res = await aqCompleteCleaning(tankId);
      AQ_HOST.toast(`🧽 Cleaned: ${res.labels.join(', ')}`, { label: 'Undo', onClick: () => res.undo() });
    });
  }
}

function aqDashWaterChange(tankId, percent, el) {
  _aqDashAnimate(tankId, el, async () => {
    _aqDashWcOpen = null;
    const undo = await aqQuickWaterChange(tankId, percent);
    const cond = aqConditioner(aqTankById(tankId)), litres = Math.round(aqVolumeLitres(aqTankById(tankId)) * percent / 10) / 10;
    if (cond && litres > 0) _aqDashDose[tankId] = litres;   // next bubble: how much conditioner to add
    AQ_HOST.toast(cond ? `🪣 ${percent}% logged — add ${aqFmtDose(aqDoseFor(cond, litres), cond.unit)} ${cond.name}` : `🪣 ${percent}% water change logged`,
      { label: 'Undo', onClick: () => { delete _aqDashDose[tankId]; undo().then(aqRenderDashWidget); } });
  });
}

function aqDashCloseWc(tankId) {
  if (_aqDashWcOpen === tankId) _aqDashWcOpen = null;
  aqRenderDashWidget();
}

// Rebuild the dashboard grid when tanks are added/removed; otherwise just re-render the cards.
let _aqDashTankIds = '';
aqOnUpdate(() => {
  const ids = aqDashWidgetIds().join(',');
  if (ids !== _aqDashTankIds) {
    _aqDashTankIds = ids;
    AQ_HOST.dashRebuild();
  }
  aqRenderDashWidget();
});

Object.assign(window, {
  aqDashFeed,
  aqDashWidgetIds, aqDashDefaultSize, aqTankIcon, aqRenderDashWidget, _aqDashCard, aqDashOpenTank, aqDashStep, aqDashWaterChange, aqDashCloseWc,
});
