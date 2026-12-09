/**
 * Aquarium — Tools
 * ─────────────────
 * One place for the handy extras, opened from 🧰 in the tank header:
 * the settling-in timer, the dose calculator for every product,
 * medication courses, guides, the fish-sitter sheet and so on.
 * Each tool is the same one used elsewhere in the app; this page just gathers them.
 */

function _aqToolTile(onclick, icon, label, sub) {
  return `
    <button class="aq-tool" onclick="${onclick}">
      <span class="aq-tool-icon">${icon}</span>
      <span class="aq-tool-label">${aqEsc(label)}</span>
      ${sub ? `<span class="aq-tool-sub">${sub}</span>` : ''}
    </button>`;
}

function _aqToolsCoursesHtml(tank) {
  const running = typeof aqCourseCardsHtml === 'function' ? aqCourseCardsHtml(tank) : '';
  const products = AQ_STATE.products || [];
  const idle = products.filter(p => !aqCourseFor(tank, p.id));
  return `
    <div class="aq-card" id="aq-tools-courses">
      <div class="aq-card-title">💊 Medication courses</div>
      <div class="aq-hint" style="margin-top:4px">For a treatment given over several days. Follow the directions on the label; the app keeps track of which dose you're on.</div>
      ${idle.length ? `<div class="aq-form-label">Start a course with</div>
        <div class="aq-chips">${idle.map(p => `<button class="aq-chip" onclick="aqOpenCourseSheet('${p.id}')">${aqProductType(p).icon} ${aqEsc(p.name)}</button>`).join('')}</div>`
        : products.length ? '' : '<div class="aq-feed-line">Add a product below first, with the dose from its label.</div>'}
    </div>
    ${running}`;
}

function aqToolsHtml(tank) {
  const run = typeof aqSettleRun === 'function' && aqSettleRun();
  const cards = (tank.cards || []).length, gifts = typeof aqGiftsWaiting === 'function' ? aqGiftsWaiting(tank) : 0;
  const scrollTo = id => `document.getElementById('${id}').scrollIntoView({ behavior: 'smooth', block: 'start' })`;
  return `
    <div class="aq-setup-hdr">
      <button class="aq-link-btn" onclick="aqSetTab('tank')">‹ Back to tank</button>
      <div class="aq-setup-title">🧰 Tools</div>
    </div>
    <div class="aq-tools">
      ${_aqToolTile('aqOpenSettle()', '🫧', 'Settling-in timer', run ? 'Running now' : 'Bringing fish home')}
      ${AQ_HOST.has('dosing') ? _aqToolTile(scrollTo('aq-tools-dosing'), '🧴', 'Dose calculator', 'Any product, any amount of water') : ''}
      ${AQ_HOST.has('dosing') ? _aqToolTile(scrollTo('aq-tools-courses'), '💊', 'Medication courses', aqCourses(tank).length ? `${aqCourses(tank).length} running` : 'Track a treatment') : ''}
      ${_aqToolTile('aqOpenWaterChangeSheet()', '💧', 'Water change', 'How much to take out')}
      ${_aqToolTile("aqOpenGuide('fish')", '📖', 'Fish guide', 'Water, size, habitat')}
      ${_aqToolTile("aqOpenGuide('plants')", '🌿', 'Plant guide', 'Light, growth, colour')}
      ${_aqToolTile('aqOpenSitterSheet()', '📋', 'Fish-sitter sheet', 'For when you\'re away')}
      ${_aqToolTile(`aqShowCollection('${tank.id}')`, '🃏', 'Fin cards', gifts ? `🎁 ${gifts} to open` : `${cards} collected`)}
      ${typeof aqFishTv === 'function' ? _aqToolTile('aqFishTv(true)', '📺', 'Fish TV', 'Your tank, full screen') : ''}
      ${_aqToolTile('aqShareTank()', '📸', 'Share a picture', 'Of your tank')}
    </div>
    ${AQ_HOST.has('dosing') ? `${_aqToolsCoursesHtml(tank)}<div id="aq-tools-dosing">${aqDosingCardHtml(tank, _aqLogs.doses, '', '')}</div>` : ''}`;
}

Object.assign(window, { aqToolsHtml });
