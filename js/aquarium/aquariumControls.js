/**
 * Aquarium — ways to choose things
 * ─────────────────────────────────
 * One look for each kind of choice, used across the aquarium:
 *   aqSegHtml        a segmented bar, for 2–4 short one-of options (°C / °F)
 *   aqRadioRowsHtml  radio rows with a heading and a line of description, for options that need explaining
 *   aqTickRowHtml    a tick row, for on/off items in a list
 * Pills (.aq-chart-pill) are for tags and picking several; picture tiles where there's art.
 * The rows share their look with the fish-sitter sheet (.aq-sit-opt).
 */

/** opts: [[id, label]] · cur: the chosen id · call(id): the onclick for that option. */
function aqSegHtml(opts, cur, call, cls) {
  return `<div class="aq-seg${cls ? ' ' + cls : ''}" role="radiogroup" style="grid-template-columns: repeat(${opts.length}, minmax(0, 1fr))">${opts.map(([id, l]) =>
    `<button type="button" role="radio" aria-checked="${cur === id}" class="${cur === id ? 'active' : ''}" onclick="${call(id)}">${l}</button>`).join('')}</div>`;
}

/** opts: [[id, heading, description]] (headings and descriptions are HTML-safe text). */
function aqRadioRowsHtml(opts, cur, call, cls) {
  return `<div class="aq-sit-opts${cls ? ' ' + cls : ''}" role="radiogroup">${opts.map(([id, h, d]) => `
    <button type="button" role="radio" aria-checked="${cur === id}" class="aq-sit-opt aq-sit-radio${cur === id ? ' on' : ''}" onclick="${call(id)}">
      <span class="aq-sit-mark" aria-hidden="true"></span><span class="aq-sit-opt-txt"><b>${h}</b>${d ? `<small>${d}</small>` : ''}</span>
    </button>`).join('')}</div>`;
}

function aqTickRowHtml(on, call, label, sub) {
  return `<button type="button" class="aq-sit-opt${on ? ' on' : ''}" role="checkbox" aria-checked="${!!on}" onclick="${call}">
      <span class="aq-sit-mark" aria-hidden="true"></span><span class="aq-sit-opt-txt">${label}${sub ? `<small>${sub}</small>` : ''}</span></button>`;
}

Object.assign(window, { aqSegHtml, aqRadioRowsHtml, aqTickRowHtml });
