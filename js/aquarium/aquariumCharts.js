/**
 * Aquarium — Charts
 * ──────────────────
 * The water readings chart on the Water tab and the small SVG line chart it
 * (and the cycle tracker, tap water card) draw with.
 */

// ── Water readings chart ─────────────────────────────────────────
let _aqChartParam = null;
let _aqChartPeriod = 90;            // days shown; 0 = all
const AQ_CHART_PERIODS = [[30, '1M'], [90, '3M'], [180, '6M'], [0, 'All']];

let _aqChartOpen = false;           // folded away until asked for
function aqToggleChart() { _aqChartOpen = !_aqChartOpen; aqRenderTank(); }
function aqSetChartParam(id) { _aqChartParam = id; aqRenderTank(); }
function aqSetChartPeriod(days) {
  if (days !== 30 && !AQ_HOST.has('fullHistory')) { AQ_HOST.toast('Full history is a paid feature'); return; }
  _aqChartPeriod = days; aqRenderTank();
}

function _aqChartCardHtml(tank) {
  const has = p => _aqLogs.params.some(e => e[p.id] != null && e[p.id] !== '' && !isNaN(Number(e[p.id])));
  const withData = AQ_PARAMS.filter(has);
  if (!withData.length) return '';
  if (!_aqChartOpen) return `
    <button class="aq-card aq-fold-card" onclick="aqToggleChart()" aria-expanded="false">
      <span class="aq-card-title">Readings over time</span><span class="aq-fold-ch">Show ▾</span>
    </button>`;
  if (!withData.some(p => p.id === _aqChartParam)) {
    _aqChartParam = (withData.find(p => p.id === 'nitrate') || withData[0]).id;
  }
  if (!AQ_HOST.has('fullHistory')) _aqChartPeriod = 30;
  const param = AQ_PARAMS.find(p => p.id === _aqChartParam);
  const pills = withData.map(p => `
    <button class="aq-chart-pill${p.id === param.id ? ' active' : ''}" onclick="aqSetChartParam('${p.id}')">${p.label}</button>`).join('');
  const periods = AQ_CHART_PERIODS.map(([d, l]) => `
    <button class="${_aqChartPeriod === d ? 'active' : ''}" onclick="aqSetChartPeriod(${d})">${l}</button>`).join('');

  const since = _aqChartPeriod ? Date.now() - _aqChartPeriod * 86400000 : 0;
  const pts = _aqLogs.params
    .filter(e => e.at && e.at.toMillis() >= since && e[param.id] != null && e[param.id] !== '' && !isNaN(Number(e[param.id])))
    .map(e => ({ t: e.at.toMillis(), v: Number(aqParamVal(param, e[param.id])), bad: aqOutOfRange(tank, param, e[param.id]) }))
    .sort((a, b) => a.t - b.t);
  const ideal = aqIdeal(tank, param.id);
  const chart = pts.length
    ? aqLineChart({ series: [{ name: param.label, cls: '', pts }], band: ideal && [aqParamVal(param, ideal[0]), aqParamVal(param, ideal[1])], unit: aqParamUnit(param), label: `${param.label} readings over time` })
    : `<div class="aq-empty-line" style="padding:22px 0">No ${param.label} readings in this period</div>`;
  return `
    <div class="aq-card">
      <button class="aq-fold-hdr" onclick="aqToggleChart()" aria-expanded="true">
        <span class="aq-card-title">Readings over time</span><span class="aq-fold-ch">Hide ▴</span>
      </button>
      <div class="aq-feed-sched aq-period aq-chart-periods" role="group" aria-label="Period">${periods}</div>
      ${chart}
      <div class="aq-chart-pills aq-chart-pills-below">${pills}</div>
      <div class="aq-hint">${ideal ? `Shaded band = this tank's ideal range (${aqParamVal(param, ideal[0])}–${aqParamVal(param, ideal[1])}${aqParamUnit(param) ? ' ' + aqParamUnit(param) : ''}). Red dots are out of range.` : `Set an ideal range for ${param.label} below to shade it here.`}</div>
    </div>`;
}

/**
 * Small SVG line chart, shared by the readings chart and the cycle tracker.
 *   series: [{ name, cls, pts: [{ t, v, bad? }] }] (pts oldest first)
 *   band:   optional [lo, hi] shaded as the ideal range
 * With more than one series a legend is drawn underneath.
 */
function aqLineChart({ series, band, unit, label }) {
  const all = series.flatMap(s => s.pts);
  if (!all.length) return '';
  const W = 320, H = 160, L = 34, R = 10, T = 10, B = 22;
  let lo = Math.min(...all.map(p => p.v), ...(band || [])), hi = Math.max(...all.map(p => p.v), ...(band || []));
  const pad = (hi - lo) * 0.1 || 1; lo = Math.max(0, lo - pad); hi += pad;
  const t0 = Math.min(...all.map(p => p.t)), t1 = Math.max(...all.map(p => p.t));
  const x = t => t1 === t0 ? (L + W - R) / 2 : L + (t - t0) / (t1 - t0) * (W - L - R);
  const y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const fmt = v => Math.round(v * 100) / 100;
  const day = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const u = unit ? ' ' + unit : '';

  const grid = [hi, (hi + lo) / 2, lo].map(v => `
      <line x1="${L}" y1="${y(v).toFixed(1)}" x2="${W - R}" y2="${y(v).toFixed(1)}" class="aq-grid"/>
      <text x="${L - 5}" y="${(y(v) + 3).toFixed(1)}" text-anchor="end" class="aq-tick">${fmt(v)}</text>`).join('');
  const lines = series.map(s => {
    const d = s.pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
    const dots = s.pts.map(p => `<circle cx="${x(p.t).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="4"
      class="${p.bad ? 'aq-dot-bad' : 'aq-dot'} ${s.cls}"><title>${s.name} · ${day(p.t)}: ${p.v}${u}</title></circle>`).join('');
    return `<path d="${d}" class="aq-line ${s.cls}"/>${dots}`;
  }).join('');
  const bandTop = band ? y(Math.min(band[1], hi)) : 0, bandBot = band ? y(Math.max(band[0], lo)) : 0;
  const legend = series.length > 1
    ? `<div class="aq-legend">${series.map(s => `<span class="${s.cls}"><i></i>${s.name}</span>`).join('')}</div>` : '';

  return `
    <svg class="aq-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">
      ${band ? `<rect x="${L}" y="${bandTop.toFixed(1)}" width="${W - L - R}" height="${Math.max(0, bandBot - bandTop).toFixed(1)}" class="aq-band"/>` : ''}
      ${grid}
      <line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" class="aq-axis"/>
      <text x="${L}" y="${H - 6}" class="aq-tick">${day(t0)}</text>
      ${t1 > t0 ? `<text x="${W - R}" y="${H - 6}" text-anchor="end" class="aq-tick">${day(t1)}</text>` : ''}
      ${lines}
    </svg>${legend}`;
}

Object.assign(window, {
  aqSetChartParam, aqSetChartPeriod, aqToggleChart, aqLineChart,
});
