/**
 * Aquarium — Tools
 * ─────────────────
 * Standalone helpers: settling-in timer, dose calculator, medication courses,
 * water change, holiday mode and the fish-sitter sheet.
 * Opened from 🧰 in a tank (that tank is already chosen) or from 🧰 in My Fish Room,
 * where a tool that works on one tank first asks "Which tank?" (skipped with one tank).
 * Features with a home of their own (Aquascape, Fish TV, sharing, Fin cards, the guides) aren't repeated here.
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
  return `
    <div class="aq-setup-hdr">
      <button class="aq-link-btn" onclick="aqSetTab('tank')">‹ Back to tank</button>
      <div class="aq-setup-title">🧰 Tools</div>
    </div>
    ${_aqToolTilesHtml(tank)}`;
}

/** The six tiles. tank: the tank they work on, or null in My Fish Room (one-tank tools ask which tank first). */
function _aqToolTilesHtml(tank) {
  const run = typeof aqSettleRun === 'function' && aqSettleRun();
  const away = AQ_STATE.tanks.map(aqAway).find(Boolean);
  const courses = tank ? aqCourses(tank).length : AQ_STATE.tanks.reduce((n, t) => n + aqCourses(t).length, 0);
  const go = (inTank, tool) => tank ? inTank : `aqToolPick('${tool}')`;
  return `
    <div class="aq-tools">
      ${_aqToolTile(go('aqOpenSettle()', 'settle'), '🫧', 'Settling-in timer', run ? 'Running now' : 'Bringing fish home')}
      ${AQ_HOST.has('dosing') ? _aqToolTile(go("aqToolOpen('dosing')", 'dosing'), '🧴', 'Dose calculator', 'Any product, any amount of water') : ''}
      ${AQ_HOST.has('dosing') ? _aqToolTile(go("aqToolOpen('courses')", 'courses'), '💊', 'Medication courses', courses ? `${courses} running` : 'Track a treatment') : ''}
      ${_aqToolTile(go('aqOpenWaterChangeSheet()', 'wc'), '💧', 'Water change', 'How much to take out')}
      ${_aqToolTile('aqOpenHolidaySheet()', '🏖', 'Holiday mode', away ? `Away until ${_aqDayTxt(away)}` : 'Pause reminders while away')}
      ${_aqToolTile(tank ? `aqOpenSitterSheet(['${tank.id}'])` : 'aqOpenSitterSheet()', '📋', 'Fish-sitter sheet', 'For when you\'re away')}
    </div>`;
}

// ── My Fish Room: 🧰 Tools ───────────────────────────────────────
let _aqRoomTools = false;     // the Fish Room is showing Tools
let _aqToolPicking = null;    // a tool waiting for "Which tank?"
const AQ_TOOL_NAMES = { settle: '🫧 Settling-in timer', dosing: '🧴 Dose calculator', courses: '💊 Medication courses', wc: '💧 Water change' };

function aqOpenRoomTools() {
  if (_aqOpenTankId && typeof aqCloseTank === 'function') aqCloseTank();
  _aqRoomOpen = false; _aqRoomTools = true; _aqToolPicking = null;
  aqRenderList();
  window.scrollTo(0, 0);
}
function aqCloseRoomTools() {
  _aqRoomTools = false; _aqToolPicking = null;
  aqRenderList();
  window.scrollTo(0, 0);
}

/** A one-tank tool from the Fish Room: straight in with one tank, else "Which tank?". */
function aqToolPick(tool) {
  if (AQ_STATE.tanks.length === 1) { aqToolRun(tool, AQ_STATE.tanks[0].id); return; }
  _aqToolPicking = tool;
  aqRenderList();
  window.scrollTo(0, 0);
}

/** Open the tank, then the tool in it. */
function aqToolRun(tool, tankId) {
  _aqRoomTools = false; _aqToolPicking = null;
  aqOpenTank(tankId);
  if (tool === 'dosing' || tool === 'courses') aqSetTab('tools', tool);
  else if (tool === 'wc') { aqSetTab('water'); aqOpenWaterChangeSheet(); }
  else if (tool === 'settle') aqOpenSettle();
}

function aqRoomToolsHtml() {
  if (_aqToolPicking) {
    return `
      <div class="aq-setup-hdr">
        <button class="aq-link-btn" onclick="_aqToolPicking = null; aqRenderList()">‹ Tools</button>
        <div class="aq-setup-title">${AQ_TOOL_NAMES[_aqToolPicking] || '🧰 Tools'}</div>
      </div>
      <div class="aq-card">
        <div class="aq-card-title">Which tank?</div>
        <div class="aq-tank-pick">${AQ_STATE.tanks.map(t => `
          <button class="aq-tank-pick-btn" onclick="aqToolRun('${_aqToolPicking}', '${t.id}')">
            <span class="aq-tank-pick-icon">${aqEsc(aqTankIcon(t))}</span>
            <span class="aq-tank-pick-name">${aqEsc(t.name || 'Tank')}${t.quarantine ? ' <em>🏥 Hospital</em>' : ''}</span>
            <span class="aq-tank-pick-vol">${aqVolumeLitres(t) ? aqVolTxt(aqVolumeLitres(t)) : ''}</span>
          </button>`).join('')}
        </div>
      </div>`;
  }
  return `
    <div class="aq-setup-hdr">
      <button class="aq-link-btn" onclick="aqCloseRoomTools()">‹ Fish Room</button>
      <div class="aq-setup-title">🧰 Tools</div>
    </div>
    ${_aqToolTilesHtml(null)}`;
}

Object.assign(window, { aqToolsHtml, aqToolOpen, aqOpenRoomTools, aqCloseRoomTools, aqToolPick, aqToolRun, aqRoomToolsHtml });
