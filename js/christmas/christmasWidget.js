/**
 * Christmas Shopping List — Dashboard widget
 * ───────────────────────────────────────────
 * Fills `widget-tpl-christmas` (index.html). Deliberately shows no money —
 * just the countdown, how many people are sorted and what's left to wrap.
 */

function xmRenderDashWidget() {
  const bodyEl = document.getElementById('dash-xm-body');
  const countEl = document.getElementById('dash-xm-count');
  if (!bodyEl) return;
  if (!XM_STATE.loaded) { bodyEl.innerHTML = '<div class="dash-empty">Loading…</div>'; return; }

  const year = xmCurrentYear();
  const t = xmTotals(year);
  const days = xmDaysToChristmas(year);
  if (countEl) countEl.textContent = days > 0 ? `${days} day${days === 1 ? '' : 's'}` : '🎅';

  if (!t.people) {
    bodyEl.innerHTML = '<div class="dash-empty" onclick="navTo(\'christmas\')">Start your list →</div>';
    return;
  }
  const pct = Math.round(t.sorted / t.people * 100);
  bodyEl.innerHTML = `
    <div class="xm-dash" onclick="navTo('christmas')">
      <div class="xm-dash-line"><b>${t.sorted}</b> of ${t.people} sorted</div>
      <div class="xm-meter xm-meter-sm"><div style="width:${pct}%"></div></div>
      ${t.toWrap ? `<div class="xm-dash-sub">🎀 ${t.toWrap} to wrap</div>` : t.sorted === t.people ? '<div class="xm-dash-sub">All sorted 🎉</div>' : ''}
    </div>`;
}

xmOnUpdate(xmRenderDashWidget);
window.xmRenderDashWidget = xmRenderDashWidget;
