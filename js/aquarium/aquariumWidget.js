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

const AQ_HEALTH_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <path class="aq-drop" d="M12 2.2C8.6 6.9 4.8 10.9 4.8 15a7.2 7.2 0 0 0 14.4 0c0-4.1-3.8-8.1-7.2-12.8z"/>
  <path class="aq-plus" d="M12 11.2v7.2M8.4 14.8h7.2"/></svg>`;

/** Dashboard widget ids for the current tanks (used by dashGetOrder). */
function aqDashWidgetIds() {
  return AQ_STATE.tanks.map(t => 'aq-tank-' + t.id);
}

function _aqDashSteps(tank) {
  const steps = [];
  const feeds = aqFeedsToday(tank), target = aqFeedTarget(tank);
  const fishless = aqIsCycling(tank) && tank.cycle.method !== 'fish-in';   // nothing to feed yet
  if (feeds.count < target && !fishless) {
    steps.push({ key: 'feed', icon: '🍤', label: target > 1 ? `Feed ${feeds.count + 1}/${target}` : 'Feed' });
  }
  const cleaning = aqDueCleaningTasks(tank);
  if (cleaning.length) steps.push({ key: 'clean', icon: '🧽', label: 'Clean', badge: cleaning.length > 1 ? cleaning.length : 0 });
  const wc = aqTaskList(tank).find(t => t.link === 'waterChange');
  if (wc && aqTaskStatus(wc).state === 'due') steps.push({ key: 'water', icon: '🪣', label: 'Water' });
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
    return `
      <div class="aq-dash-ask">Water change — how much?</div>
      <div class="luna-dash-scroll aq-wc-pick">
        ${AQ_WC_CHOICES.map(p => `
          <div class="luna-dash-step" onclick="event.stopPropagation(); aqDashWaterChange('${tank.id}', ${p}, this)">
            <div class="luna-dash-step-circle aq-wc-pct">${p}%</div>
            <div class="luna-dash-step-label">${Math.round(aqVolumeLitres(tank) * p / 10) / 10} L</div>
          </div>`).join('')}
        <div class="luna-dash-step" onclick="event.stopPropagation(); aqDashCloseWc('${tank.id}')">
          <div class="luna-dash-step-circle aq-wc-cancel">✕</div>
          <div class="luna-dash-step-label">Cancel</div>
        </div>
      </div>`;
  }
  const steps = _aqDashSteps(tank);
  if (!steps.length) {
    const next = _aqDashNext(tank);
    return `<div class="luna-dash-alldone aq-dash-done">All done ✨${next ? `<div class="aq-dash-next">${next}</div>` : ''}</div>`;
  }
  return `<div class="luna-dash-scroll">` + steps.map(s => `
    <div class="luna-dash-step" onclick="event.stopPropagation(); aqDashStep('${tank.id}','${s.key}', this)">
      <div class="luna-dash-step-circle">${s.icon}${s.badge ? `<span class="aq-dash-badge">${s.badge}</span>` : ''}</div>
      <div class="luna-dash-step-label">${s.label}</div>
    </div>`).join('') + `</div>`;
}

function _aqDashCard(tank) {
  const h = aqWaterHealth(tank);
  return `
    <div class="dash-card-sm aq-dash-card" onclick="aqDashOpenTank('${tank.id}')">
      <div class="dash-hdr">
        <div class="dash-hdr-title">🐠 ${aqEsc(tank.name || 'Tank')}${aqIsCycling(tank) ? ` <span class="aq-dash-cycle">🔄 Day ${aqCycleDay(tank)}</span>` : ''}</div>
        <button class="aq-health aq-health-${h.state}" title="Water health: ${aqEsc(h.label)}" aria-label="Water health: ${aqEsc(h.label)}"
          onclick="event.stopPropagation(); aqDashOpenTank('${tank.id}', 'water')">${AQ_HEALTH_SVG}</button>
      </div>
      <div class="aq-dash-body">${_aqDashCardBody(tank)}</div>
    </div>`;
}

function aqRenderDashWidget() {
  document.querySelectorAll('.dash-widget-slot[data-widget-id^="aq-tank-"]').forEach(slot => {
    const tankId = slot.dataset.widgetId.slice('aq-tank-'.length);
    if (_aqDashAnimating.has(tankId)) return;
    const tank = aqTankById(tankId);
    const holder = slot.querySelector('.aq-dash-holder');
    if (!holder) return;
    holder.innerHTML = tank ? _aqDashCard(tank)
      : `<div class="dash-card-sm"><div class="dash-empty">${AQ_STATE.loaded ? 'Tank removed' : 'Loading…'}</div></div>`;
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
  el.classList.add('luna-dash-step-done');
  const circle = el.querySelector('.luna-dash-step-circle');
  if (circle) circle.textContent = '✓';
  setTimeout(() => {
    el.classList.add('luna-dash-step-leaving');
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
    AQ_HOST.toast(`🪣 ${percent}% water change logged`, { label: 'Undo', onClick: () => undo() });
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
  aqDashWidgetIds, aqRenderDashWidget, aqDashOpenTank, aqDashStep, aqDashWaterChange, aqDashCloseWc,
});
