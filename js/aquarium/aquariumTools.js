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

// Dose calculator and medication courses open as their own page within Tools (‹ Tools to go back)
let _aqToolView = null;   // null (the tiles) | 'dosing' | 'courses'

function aqToolOpen(view) {
  _aqToolView = view || null;
  aqRenderTank();
  const top = document.getElementById('aq-tank-body'); if (top) top.scrollIntoView({ block: 'start' });
}

function _aqToolsCoursesHtml(tank) {
  const running = typeof aqCourseCardsHtml === 'function' ? aqCourseCardsHtml(tank) : '';
  // Only products tagged as medication (and anything already on a course)
  const meds = (AQ_STATE.products || []).filter(p => p.type === 'medication');
  const idle = meds.filter(p => !aqCourseFor(tank, p.id));
  return `
    <div class="aq-card">
      <div class="aq-hint" style="margin-top:0">For a treatment given over several days. Follow the directions on the label; the app keeps track of which dose you're on.</div>
      ${idle.length ? `<div class="aq-form-label">Start a course with</div>
        <div class="aq-chips">${idle.map(p => `<button class="aq-chip" onclick="aqOpenCourseSheet('${p.id}')">💊 ${aqEsc(p.name)}</button>`).join('')}</div>`
        : meds.length ? '' : '<div class="aq-feed-line">No medication saved yet. Add one with the dose from its label and it will show here.</div>'}
      <button class="aq-btn-ghost aq-wide-btn" style="margin-top:10px" onclick="aqOpenProductSheet(null, 'medication')">＋ Add a medication</button>
    </div>
    ${running}`;
}

function aqToolsHtml(tank) {
  if (_aqToolView === 'courses' || _aqToolView === 'dosing') {
    return `
      <div class="aq-setup-hdr">
        <button class="aq-link-btn" onclick="aqToolOpen(null)">‹ Tools</button>
        <div class="aq-setup-title">${_aqToolView === 'courses' ? '💊 Medication courses' : '🧴 Dose calculator'}</div>
      </div>
      ${_aqToolView === 'courses' ? _aqToolsCoursesHtml(tank) : aqDosingCardHtml(tank, _aqLogs.doses, '', '')}`;
  }
  const run = typeof aqSettleRun === 'function' && aqSettleRun();
  const cards = (tank.cards || []).length, gifts = typeof aqGiftsWaiting === 'function' ? aqGiftsWaiting(tank) : 0;
  return `
    <div class="aq-setup-hdr">
      <button class="aq-link-btn" onclick="aqSetTab('tank')">‹ Back to tank</button>
      <div class="aq-setup-title">🧰 Tools</div>
    </div>
    <div class="aq-tools">
      ${_aqToolTile('aqOpenAquascape()', '🪴', 'Aquascape', 'Design your living tank')}
      ${_aqToolTile('aqOpenSettle()', '🫧', 'Settling-in timer', run ? 'Running now' : 'Bringing fish home')}
      ${AQ_HOST.has('dosing') ? _aqToolTile("aqToolOpen('dosing')", '🧴', 'Dose calculator', 'Any product, any amount of water') : ''}
      ${AQ_HOST.has('dosing') ? _aqToolTile("aqToolOpen('courses')", '💊', 'Medication courses', aqCourses(tank).length ? `${aqCourses(tank).length} running` : 'Track a treatment') : ''}
      ${_aqToolTile('aqOpenWaterChangeSheet()', '💧', 'Water change', 'How much to take out')}
      ${_aqToolTile("aqOpenGuide('fish')", '📖', 'Fish guide', 'Water, size, habitat')}
      ${_aqToolTile("aqOpenGuide('plants')", '🌿', 'Plant guide', 'Light, growth, colour')}
      ${_aqToolTile('aqOpenHolidaySheet()', '🏖', 'Holiday mode', AQ_STATE.tanks.map(aqAway).find(Boolean) ? `Away until ${_aqDayTxt(AQ_STATE.tanks.map(aqAway).find(Boolean))}` : 'Pause reminders while away')}
      ${_aqToolTile('aqOpenSitterSheet()', '📋', 'Fish-sitter sheet', 'For when you\'re away')}
      ${_aqToolTile(`aqShowCollection('${tank.id}')`, '🃏', 'Fin cards', gifts ? `🎁 ${gifts} to open` : `${cards} collected`)}
      ${typeof aqFishTv === 'function' ? _aqToolTile('aqFishTv(true)', '📺', 'Fish TV', 'Your tank, full screen') : ''}
      ${_aqToolTile('aqShareTank()', '📸', 'Share a picture', 'Of your tank')}
    </div>`;
}

Object.assign(window, { aqToolsHtml, aqToolOpen });
