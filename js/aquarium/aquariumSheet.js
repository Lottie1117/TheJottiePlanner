// js/aquarium/aquariumSheet.js
/**
 * Aquarium drawers: the shared Jottie bottom sheet, made calmer for the aquarium only.
 *
 *   • Two sizes. Anything with a text box opens tall (the same height every time);
 *     quick taps (feed, pickers, "are you sure?") fit their content.
 *   • The title stays at the top and the main button (Save, Done…) stays at the bottom.
 *   • The keyboard: the drawer sits on top of it and fits the space that's left,
 *     and the box you tap scrolls into view inside the drawer. The page behind stays still.
 *   • Closing: a dimmed, softly blurred background, a "⌄ Close" pill above the drawer
 *     (the word shows the first few times), tap outside, or drag the drawer down.
 *
 * Nothing here changes Jottie's own drawers: it only switches on when the drawer
 * holds aquarium content (an element whose id starts with "aq-").
 */
(function () {
  if (typeof document === 'undefined') return;
  const TEXT_BOX = 'input[type="text"], input[type="number"], input[type="date"], input[type="search"], input[type="email"], input[type="tel"], input[type="time"], input:not([type]), textarea';
  const HINT_KEY = 'sheetCloseHints';
  let sheet, body, overlay, pill, on = false, tall = false;

  const isAquarium = () => !!(body && body.querySelector('[id^="aq-"], [class^="aq-"], [class*=" aq-"]'));
  const hasTextBox = () => !!(body && body.querySelector(TEXT_BOX));

  /** Where the keyboard leaves room: the drawer's bottom edge and the height it can use. */
  function fitToKeyboard() {
    if (!on || !sheet) return;
    const vv = window.visualViewport;
    const h = vv ? vv.height : window.innerHeight;
    const kb = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
    sheet.style.setProperty('--aq-sheet-bottom', kb + 'px');
    sheet.style.setProperty('--aq-sheet-room', h + 'px');
    sheet.classList.toggle('aq-kb', kb > 80);
  }

  /** The main button (last primary button) stays in reach at the bottom. */
  function markCta() {
    body.querySelectorAll('.aq-sheet-cta').forEach(b => b.classList.remove('aq-sheet-cta'));
    const btns = [...body.querySelectorAll('.aq-btn-primary')].filter(b => b.offsetParent !== null);
    const last = btns[btns.length - 1];
    if (last && tall) last.classList.add('aq-sheet-cta');
  }

  function size() {
    if (!on) return;
    if (!tall && hasTextBox()) tall = true;   // once tall, it stays tall until it closes (no jumping)
    sheet.classList.toggle('aq-tall', tall);
    sheet.classList.toggle('aq-short', !tall);
    markCta();
  }

  function showPill() {
    let n = 0; try { n = Number(AQ_HOST.local.get(HINT_KEY)) || 0; } catch (e) { /* ignore */ }
    pill.classList.toggle('aq-sheet-close-mini', n >= 5);
    try { AQ_HOST.local.set(HINT_KEY, String(n + 1)); } catch (e) { /* ignore */ }
  }

  function start() {
    on = true; tall = false; clearTimeout(stopTimer);
    sheet.classList.add('aq-sheet');
    overlay.classList.add('aq-sheet-overlay');
    document.body.classList.add('aq-sheet-open');
    body.scrollTop = 0;
    showPill();
    size(); fitToKeyboard();
  }
  let stopTimer = null;
  function stop() {
    on = false; tall = false;
    document.body.classList.remove('aq-sheet-open');
    overlay.classList.remove('aq-sheet-overlay');
    // Keep the look while it slides away; tidy up after
    clearTimeout(stopTimer);
    stopTimer = setTimeout(() => { if (!on) tidy(); }, 350);
  }
  function tidy() {
    sheet.classList.remove('aq-sheet', 'aq-tall', 'aq-short', 'aq-kb');
    sheet.style.removeProperty('--aq-sheet-bottom'); sheet.style.removeProperty('--aq-sheet-room');
    sheet.style.transform = '';
    overlay.classList.remove('aq-sheet-overlay');
    document.body.classList.remove('aq-sheet-open');
  }

  // Drag the drawer down (from its handle or title) to close it.
  function dragToClose() {
    let y0 = null, dy = 0;
    const grab = e => { if (!on) return; y0 = e.clientY; dy = 0; sheet.style.transition = 'none'; };
    const move = e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); sheet.style.transform = `translateY(${dy}px)`; };
    const drop = () => {
      if (y0 == null) return;
      y0 = null; sheet.style.transition = ''; sheet.style.transform = '';
      if (dy > 90) closeBottomSheet();
    };
    sheet.querySelectorAll('.drawer-handle, .bs-title').forEach(h => {
      h.addEventListener('pointerdown', grab);
      h.style.touchAction = 'none';
    });
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', drop);
    window.addEventListener('pointercancel', drop);
  }

  function init() {
    sheet = document.getElementById('bottom-sheet');
    body = document.getElementById('bs-body');
    overlay = document.getElementById('bs-overlay');
    if (!sheet || !body || !overlay) return;

    pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'aq-sheet-close';
    pill.setAttribute('aria-label', 'Close');
    pill.innerHTML = '<span aria-hidden="true">⌄</span><b>Close</b>';
    pill.addEventListener('click', () => closeBottomSheet());
    sheet.appendChild(pill);

    // Opening and closing (the sheet's "open" class), and what's inside changing
    new MutationObserver(() => {
      const open = sheet.classList.contains('open');
      if (open && !on && isAquarium()) start();
      else if (!open && on) stop();
    }).observe(sheet, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(() => {
      if (!sheet.classList.contains('open')) return;
      if (!on && isAquarium()) start();
      else if (on && !isAquarium()) stop();   // a Jottie drawer replaced ours
      else size();
    }).observe(body, { childList: true, subtree: true });

    // The keyboard: fit the drawer to the space left, and bring the box you tapped into view
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', fitToKeyboard);
      window.visualViewport.addEventListener('scroll', fitToKeyboard);
    }
    window.addEventListener('resize', fitToKeyboard);
    body.addEventListener('focusin', e => {
      if (!on || !e.target.matches(TEXT_BOX)) return;
      setTimeout(() => { fitToKeyboard(); e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 300);
    });
    dragToClose();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
