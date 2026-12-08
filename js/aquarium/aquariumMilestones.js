/**
 * Aquarium — Milestones and tank age
 * ───────────────────────────────────
 * When a tank started (tank.startedOn, YYYY-MM-DD — falls back to the cycle start,
 * then the day it was added) and the anniversaries worth celebrating:
 *   fish (each entry's `since`): 1, 3 and 6 months, then every year
 *   the tank itself:             1, 3 and 6 months, then every year
 * Today's show as a 🎉 banner on the Tank tab (closable); past ones appear in History.
 */

const AQ_MILESTONE_MONTHS = [1, 3, 6, 12, 24, 36, 48, 60, 72, 84, 96, 108, 120];

const _aqKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const _aqFromKey = k => new Date(k + 'T12:00:00');

/** When the tank started, as a Date (or null). */
function aqTankSince(tank) {
  if (!tank) return null;
  if (tank.startedOn) return _aqFromKey(tank.startedOn);
  const t = (tank.cycle && tank.cycle.startedAt) || tank.createdAt;
  return t && t.toDate ? t.toDate() : null;
}

/** "1 year 9 months", "5 months", "12 days" */
function aqAgeTxt(from, to) {
  to = to || new Date();
  let months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
  if (to.getDate() < from.getDate()) months--;
  if (months < 1) { const d = Math.max(0, Math.round((to - from) / 86400000)); return `${d} day${d === 1 ? '' : 's'}`; }
  const y = Math.floor(months / 12), m = months % 12;
  return [y ? `${y} year${y === 1 ? '' : 's'}` : '', m ? `${m} month${m === 1 ? '' : 's'}` : ''].filter(Boolean).join(' ');
}

function _aqAddMonths(d, n) {
  const r = new Date(d.getFullYear(), d.getMonth() + n, d.getDate(), 12);
  if (r.getDate() !== d.getDate()) r.setDate(0);   // e.g. 31 Jan + 1 month → 28/29 Feb
  return r;
}
const _aqSpan = n => n < 12 ? `${n} month${n === 1 ? '' : 's'}` : `${n / 12} year${n === 12 ? '' : 's'}`;

/**
 * Every milestone up to today: [{ key, date, icon, text }] (newest first).
 */
function aqMilestones(tank) {
  const out = [], today = new Date();
  const add = (from, who, kind) => {
    if (!from) return;
    AQ_MILESTONE_MONTHS.forEach(n => {
      const d = _aqAddMonths(from, n);
      if (d > today && _aqKey(d) !== _aqKey(today)) return;
      const key = `${kind}:${who}:${n}`;
      out.push(kind === 'tank'
        ? { key, date: d, icon: '🎂', text: `${who} is ${_aqSpan(n)} old` }
        : { key, date: d, icon: '🎉', text: `${who} ${who.startsWith('Your ') ? 'have' : 'has'} been with you ${_aqSpan(n)}` });
    });
  };
  add(aqTankSince(tank), tank.name || 'Your tank', 'tank');
  (tank.fish || []).forEach(f => {
    if (!f.since || !f.since.toDate) return;
    const qty = Number(f.qty) || 1;
    const who = qty === 1 && f.nick ? f.nick : f.nick ? f.nick : qty === 1 ? `Your ${f.name}` : `Your ${qty} ${f.name}`;
    add(f.since.toDate(), who, 'fish');
  });
  return out.sort((a, b) => b.date - a.date);
}

/** Today's milestones not closed on this device. */
function aqTodaysMilestones(tank) {
  const today = _aqKey(new Date());
  return aqMilestones(tank).filter(m => _aqKey(m.date) === today && AQ_HOST.local.get('ms:' + tank.id + ':' + m.key) !== 'seen');
}

function aqMilestoneBannerHtml(tank) {
  const ms = aqTodaysMilestones(tank);
  if (!ms.length) return '';
  return ms.map(m => `
    <div class="aq-milestone">
      <span class="aq-milestone-icon">${m.icon}</span>
      <span class="aq-milestone-text"><b>${aqEsc(m.text)}</b> today!</span>
      <button class="aq-flag-hide" onclick="aqCloseMilestone('${encodeURIComponent(m.key)}')" aria-label="Close">✕</button>
    </div>`).join('');
}

function aqCloseMilestone(key) {
  AQ_HOST.local.set('ms:' + _aqOpenTankId + ':' + decodeURIComponent(key), 'seen');
  aqRenderTank();
}

/** History rows for past milestones. */
function _aqMilestoneEntries(tank) {
  return aqMilestones(tank).map(m => ({ t: m.date.getTime(), kind: 'residents', icon: m.icon, title: aqEsc(m.text), sub: '' }));
}

/** Setup: "Running since" with a date to change. */
function aqTankSinceHtml(tank) {
  const since = aqTankSince(tank);
  return `
    <label class="aq-setting">
      <span><b>Running since</b><span class="aq-setting-hint">${since ? `${since.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })} · ${aqAgeTxt(since)}` : 'When the tank was set up'}</span></span>
      <input type="date" class="aq-since-input" value="${since ? _aqKey(since) : ''}" max="${_aqKey(new Date())}"
        onchange="if (this.value) aqUpdateTank('${tank.id}', { startedOn: this.value })" aria-label="Running since">
    </label>`;
}

/** Fish sheet: "With you since" (changes the entry's `since`). */
function aqFishSetSince(v) {
  if (!v) return;
  _aqSaveFish({ since: AQ_HOST.fromDate(_aqFromKey(v)) }).then(aqRenderFishSheet);
}

Object.assign(window, {
  aqTankSince, aqAgeTxt, aqMilestones, aqTodaysMilestones, aqMilestoneBannerHtml, aqCloseMilestone, _aqMilestoneEntries,
  aqTankSinceHtml, aqFishSetSince, _aqKey,
});
