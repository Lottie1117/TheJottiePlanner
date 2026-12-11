/**
 * Aquarium — Markup
 * ──────────────────
 * The aquarium's HTML, so it doesn't live in Jottie's index.html: the section's
 * views (tank list, tank detail with its tabs, guide), the bottom-sheet form
 * templates (bs-tpl-aquarium*), the Today-page card template and the task menu.
 * Jottie's page only provides an empty <div id="aquarium-section" class="section">.
 * Loaded first of the aquarium scripts (after aquariumHost.js); the scripts sit at
 * the end of <body>, so the page is already there to fill in.
 */
(function aqInjectMarkup() {
  const section = document.getElementById('aquarium-section');
  if (section) section.innerHTML = `
  <div id="aq-list-view"></div>
  <div id="aq-tank-view" style="display:none">
    <div class="aq-detail-header">
      <button class="aq-back-btn" onclick="aqCloseTank()" aria-label="Back to My Fish Room">‹ Fish Room</button>
      <div class="aq-detail-title" id="aq-tank-title"></div>
      <div class="aq-title-volume" id="aq-tank-volume"></div>
      <button class="aq-header-btn aq-tools-btn" onclick="aqSetTab('tools')" title="Tools" aria-label="Tools">${aqIcon('toolbox')}</button>
      <button class="aq-header-btn aq-setup-btn" onclick="aqSetTab('setup')" title="Tank setup" aria-label="Tank setup">${aqIcon('settings')}</button>
    </div>
    <div class="aq-tabs">
      <button class="aq-tab active" data-tab="tank" onclick="aqSetTab('tank')">Tank</button>
      <button class="aq-tab" data-tab="residents" onclick="aqSetTab('residents')">Residents</button>
      <button class="aq-tab" data-tab="water" onclick="aqSetTab('water')">Water</button>
      <button class="aq-tab" data-tab="history" onclick="aqSetTab('history')">Journal</button>
    </div>
    <div id="aq-tank-body"></div>
  </div>
  <div id="aq-guide-view" style="display:none"></div>`;

  // Bottom-sheet forms (opened with AQ_HOST.openSheet('aquarium…')) and the Today-page card
  const templates = `
<template id="bs-tpl-aquarium">
  <input type="text" id="aq-f-name" placeholder="Tank name (e.g. Living room tank)">
  <div class="aq-form-label">Icon</div>
  <div class="aq-icon-pick" id="aq-f-icons"></div>
  <div class="aq-form-label" id="aq-f-dims-label">Measurements (cm)</div>
  <div class="aq-row">
    <input type="number" inputmode="decimal" min="0" id="aq-f-length" placeholder="Length" oninput="aqPreviewVolume()">
    <input type="number" inputmode="decimal" min="0" id="aq-f-width" placeholder="Width" oninput="aqPreviewVolume()">
    <input type="number" inputmode="decimal" min="0" id="aq-f-height" placeholder="Height" oninput="aqPreviewVolume()">
  </div>
  <div class="aq-form-preview" id="aq-f-volume">Enter measurements to calculate volume</div>
  <label class="aq-check-row" id="aq-f-cycle-row">
    <input type="checkbox" id="aq-f-cycle">
    <span>It's a new tank — track its cycle<small>Guides you from setup to safe-for-fish, step by step, from your test results.</small></span>
  </label>
  <button class="aq-btn-primary" id="aq-f-save" onclick="aqSubmitTankForm()">Save Tank</button>
</template>

<template id="bs-tpl-aquarium-glimmer">
  <div id="aq-glimmer-sheet"></div>
</template>

<template id="bs-tpl-aquarium-new">
  <div id="aq-setup"></div>
</template>

<template id="bs-tpl-aquarium-wc">
  <input type="date" id="aq-wc-date">
  <div id="aq-wc-amount"></div>
  <div class="aq-form-preview" id="aq-wc-litres"></div>
  <div id="aq-wc-cond"></div>
  <textarea id="aq-wc-notes" placeholder="Notes (optional)"></textarea>
  <button class="aq-btn-primary" id="aq-wc-save" onclick="aqSubmitWaterChange()">Save Water Change</button>
  <button class="aq-btn-ghost aq-delete-entry" id="aq-wc-delete" onclick="aqDeleteEditing()" style="display:none">Delete entry</button>
</template>

<template id="bs-tpl-aquarium-product">
  <input type="text" id="aq-pr-name" placeholder="Product (e.g. Seachem Prime)">
  <select id="aq-pr-type" aria-label="Type" onchange="aqProductTypeChanged()"></select>
  <div class="aq-form-label">Dose from the label</div>
  <div class="aq-pr-dose">
    <input type="number" inputmode="decimal" min="0" step="any" id="aq-pr-amount" placeholder="2" aria-label="Amount">
    <select id="aq-pr-unit" aria-label="Unit"></select>
    <span>per</span>
    <input type="number" inputmode="decimal" min="0" step="any" id="aq-pr-litres" placeholder="1" aria-label="Volume">
    <span id="aq-pr-vol-unit">L</span>
  </div>
  <div class="aq-form-label">Opened on <span class="aq-opt">(optional)</span></div>
  <input type="date" id="aq-pr-opened" class="aq-since-input" aria-label="Opened on">
  <div class="aq-form-label">Best before <span class="aq-opt">(optional, from the bottle)</span></div>
  <input type="date" id="aq-pr-bb" class="aq-since-input" aria-label="Best before">
  <div class="aq-hint">Nothing shows until a month before, so you can top up a few things in one trip.</div>
  <div id="aq-pr-tanks"></div>
  <textarea id="aq-pr-note" placeholder="Notes (optional) — e.g. double dose for new tanks"></textarea>
  <button class="aq-btn-primary" onclick="aqSubmitProduct()">Save</button>
  <button class="aq-btn-ghost" id="aq-pr-delete" onclick="aqDeleteProductFromSheet()" style="width:100%;height:44px;margin-top:8px;color:#C62828">Delete product</button>
</template>

<template id="bs-tpl-aquarium-share">
  <div id="aq-share-sheet"></div>
</template>
<template id="bs-tpl-aquarium-look">
  <div id="aq-look-sheet"></div>
</template>

<template id="bs-tpl-aquarium-fish">
  <div id="aq-fish-sheet"></div>
</template>

<template id="bs-tpl-aquarium-supinfo">
  <div id="aq-sup-info"></div>
</template>

<template id="bs-tpl-aquarium-food">
  <div id="aq-food-sheet"></div>
</template>
<template id="bs-tpl-aquarium-foods">
  <div id="aq-foods-sheet-body"></div>
</template>
<template id="bs-tpl-aquarium-holiday">
  <div id="aq-holiday-sheet"></div>
</template>
<template id="bs-tpl-aquarium-feed">
  <div id="aq-feed-sheet"></div>
</template>

<template id="bs-tpl-aquarium-sitter">
  <div id="aq-sitter-sheet"></div>
</template>

<template id="bs-tpl-aquarium-settle">
  <div id="aq-settle-sheet"></div>
</template>

<template id="bs-tpl-aquarium-timeline">
  <div id="aq-tl-sheet"></div>
</template>

<template id="bs-tpl-aquarium-course">
  <div id="aq-course-sheet"></div>
</template>

<template id="bs-tpl-aquarium-equip">
  <div id="aq-equip-sheet"></div>
</template>

<template id="bs-tpl-aquarium-fame">
  <div id="aq-fame-sheet"></div>
</template>

<template id="bs-tpl-aquarium-ideal">
  <div id="aq-ideal-sheet"></div>
</template>

<template id="bs-tpl-aquarium-dose">
  <div id="aq-dose-body"></div>
</template>

<template id="bs-tpl-aquarium-params">
  <input type="date" id="aq-p-date">
  <div class="aq-p-grid" id="aq-p-fields"></div>
  <textarea id="aq-p-notes" placeholder="Notes (optional)"></textarea>
  <button class="aq-btn-primary" id="aq-p-save" onclick="aqSubmitParams()">Save Results</button>
  <button class="aq-btn-ghost aq-delete-entry" id="aq-p-delete" onclick="aqDeleteEditing()" style="display:none">Delete entry</button>
</template>

<template id="bs-tpl-aquarium-dose-edit">
  <input type="date" id="aq-de-date">
  <div class="aq-form-label">How much you added</div>
  <div class="aq-pr-dose">
    <input type="number" inputmode="decimal" min="0" step="any" id="aq-de-amount" aria-label="Amount">
    <span id="aq-de-unit"></span>
  </div>
  <div class="aq-form-label" id="aq-de-litres-label">For how many litres</div>
  <input type="number" inputmode="decimal" min="0" step="any" id="aq-de-litres" aria-label="Litres">
  <button class="aq-btn-primary" onclick="aqSubmitDoseEdit()">Save Changes</button>
  <button class="aq-btn-ghost aq-delete-entry" onclick="aqDeleteEditing()">Delete entry</button>
</template>

<template id="widget-tpl-aq-tank">
    <div class="aq-dash-holder"><div class="aq-dcard"><div class="aq-empty-line">Loading…</div></div></div>
  </template>`;

  // Task options menu (slides up from the bottom)
  const menu = `
<div class="aq-menu-overlay" id="aq-task-menu-overlay" onclick="aqCloseTaskMenu()"></div>
<div class="aq-menu" id="aq-task-menu"></div>

<!-- ── Home Sweet Home ──────────────────────────────────────────────
     House → Hotspots → Room Data → Room Pages (see /js/homeSweetHome/) -->
<div id="home-section" class="section">
  <div id="hsh-house-view" class="hsh-house-view">
    <div class="hsh-caption">
      <span class="hsh-caption-box">Check the mailbox to see which rooms could use a little refresh,<br>or select a room to focus on.</span>
    </div>

    <div class="hsh-house-stage">
      <!-- House + hotspots share a slightly-oversized, side-cropped box so
           the illustration runs edge-to-edge (see homeSweetHome.css). -->
      <div class="hsh-house-scale">
        <img src="images/fullhouse2.png" alt="An illustrated three-storey doll's house. Tap a room to open its routine." class="hsh-house-img" id="hsh-house-img">
        <div class="hsh-overlay-layer" id="hsh-overlay-layer"></div>
        <div class="hsh-hotspot-layer" id="hsh-hotspot-layer"></div>
      </div>

      <!-- Mailbox — a calm notification centre, anchored to the stage in the
           cleared grass on the right, with plant pots layered over its base. -->
      <div class="hsh-mailbox-glow" id="hsh-mailbox-glow" aria-hidden="true" style="display:none"></div>
      <button type="button" class="hsh-mailbox-btn" id="hsh-mailbox-btn" aria-label="Open the mailbox for today's House Notes">
        <img class="hsh-mailbox-art" id="hsh-mailbox-img" src="images/mailboxfull.png" alt="" aria-hidden="true">
      </button>
      <img class="hsh-plantpots" src="images/plantpots.png" alt="" aria-hidden="true">
    </div>
  </div>

  <div id="hsh-room-view" class="hsh-room-view" style="display:none"></div>

  <!-- House Notes panel (mailbox popover) -->
  <div id="hsh-notes-modal" class="hsh-notes-modal" role="dialog" aria-modal="true" aria-label="Today's House Notes" style="display:none">
    <div class="hsh-notes-scrim" id="hsh-notes-scrim"></div>
    <div class="hsh-notes-card" id="hsh-notes-card"></div>
  </div>
</div>`;

  document.body.insertAdjacentHTML('beforeend', templates + menu);
})();
