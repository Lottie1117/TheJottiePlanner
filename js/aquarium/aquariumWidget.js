/**
 * Aquarium — Dashboard widget
 * ────────────────────────────
 * Fills the `widget-tpl-aquarium` card (index.html): per tank, when the
 * water was last changed plus a tap-to-log feeding chip.
 * Called from renderToday() in firebase.js and on every tank update.
 */

function aqRenderDashWidget() {
  const bodyEl = document.getElementById('dash-aq-body');
  const countEl = document.getElementById('dash-aq-count');
  if (!bodyEl) return;
  if (!AQ_STATE.loaded) { bodyEl.innerHTML = '<div class="dash-empty">Loading…</div>'; return; }

  const tanks = AQ_STATE.tanks;
  if (countEl) countEl.textContent = tanks.length === 1 ? '1 tank' : `${tanks.length} tanks`;
  if (!tanks.length) {
    bodyEl.innerHTML = '<div class="dash-empty" onclick="navTo(\'aquarium\')">Add your first tank →</div>';
    return;
  }

  const full = typeof window.dashGetWidgetSize === 'function' && window.dashGetWidgetSize('aquarium') === 'full';
  bodyEl.innerHTML = tanks.map(t => {
    const wc = t.lastWaterChange && t.lastWaterChange.at;
    const fed = aqFeedsToday(t).count;
    const due = full ? aqDueCount(t) : 0;
    return `
      <div class="dash-row aq-dash-row" onclick="navTo('aquarium'); aqOpenTank('${t.id}')">
        <div class="dash-row-title">${esc(String(t.name || ''))}
          <div class="aq-dash-sub">💧 ${wc ? aqDaysAgo(wc) : 'No water change yet'}${due ? ` · ${due} task${due === 1 ? '' : 's'} due` : ''}</div>
        </div>
        <span class="dash-chip ${fed ? 'chip-today' : 'chip-either'}" onclick="event.stopPropagation(); aqDashFeed('${t.id}')">🍤 ${fed ? 'Fed' + (fed > 1 ? ' ×' + fed : '') : 'Feed'}</span>
      </div>`;
  }).join('');
}

function aqDashFeed(tankId) {
  const tank = aqTankById(tankId);
  aqLogFeed(tankId).then(() => showToast(`${tank ? tank.name : 'Tank'} fed 🍤`, { label: 'Undo', onClick: () => aqUndoFeed(tankId) }));
}

aqOnUpdate(aqRenderDashWidget);

window.aqRenderDashWidget = aqRenderDashWidget;
window.aqDashFeed = aqDashFeed;
