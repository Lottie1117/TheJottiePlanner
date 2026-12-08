/**
 * Aquarium — Fish TV
 * ───────────────────
 * The living tank on its own, filling the screen: no buttons, the screen kept awake,
 * for an old phone or tablet propped up by the real tank. Tap to show the way out.
 */

let _aqTv = null;   // { el, lock, hideTimer, tankId }

function aqFishTv(on) {
  if (!on) { _aqTvClose(); return; }
  const tank = aqTankById(_aqOpenTankId); if (!tank || _aqTv) return;
  const el = document.createElement('div');
  el.className = 'aq-tv';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', `Fish TV: ${tank.name || 'Tank'}`);
  el.innerHTML = `${aqSceneHtml(tank, { tv: true })}
    <div class="aq-tv-bar"><span>${aqEsc(aqTankIcon(tank))} ${aqEsc(tank.name || 'Tank')}</span><button onclick="aqFishTv(false)">✕ Exit</button></div>
    <div class="aq-tv-turn">Turn your phone sideways for a bigger tank</div>`;
  el.addEventListener('click', e => { if (!e.target.closest('.aq-tv-bar button')) _aqTvShowBar(); });
  document.body.appendChild(el);
  document.body.classList.add('aq-tv-open');
  _aqTv = { el, lock: null, hideTimer: null, tankId: tank.id };
  _aqTvShowBar();
  if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
  _aqTvWake();
  document.addEventListener('keydown', _aqTvKey);
  document.addEventListener('fullscreenchange', _aqTvFsChange);
  document.addEventListener('visibilitychange', _aqTvWake);
}

function _aqTvShowBar() {
  if (!_aqTv) return;
  _aqTv.el.classList.add('aq-tv-show');
  clearTimeout(_aqTv.hideTimer);
  _aqTv.hideTimer = setTimeout(() => _aqTv && _aqTv.el.classList.remove('aq-tv-show'), 3000);
}

/** Keep the screen on while Fish TV is showing (asked again when the page comes back). */
async function _aqTvWake() {
  if (!_aqTv || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
  try { _aqTv.lock = await navigator.wakeLock.request('screen'); } catch (e) { /* not allowed here */ }
}

function _aqTvKey(e) { if (e.key === 'Escape') _aqTvClose(); }
function _aqTvFsChange() { if (_aqTv && !document.fullscreenElement && _aqTv.wasFull) _aqTvClose(); else if (_aqTv && document.fullscreenElement) _aqTv.wasFull = true; }

function _aqTvClose() {
  const tv = _aqTv; if (!tv) return;
  _aqTv = null;
  clearTimeout(tv.hideTimer);
  document.removeEventListener('keydown', _aqTvKey);
  document.removeEventListener('fullscreenchange', _aqTvFsChange);
  document.removeEventListener('visibilitychange', _aqTvWake);
  if (tv.lock) tv.lock.release().catch(() => {});
  if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
  tv.el.remove();
  document.body.classList.remove('aq-tv-open');
}

/** Live updates while watching (a fish added on another phone, the glass cleaned…). */
aqOnUpdate(() => {
  if (!_aqTv) return;
  const tank = aqTankById(_aqTv.tankId); if (!tank) { _aqTvClose(); return; }
  const old = _aqTv.el.querySelector('.aq-scene'), tmp = document.createElement('div');
  tmp.innerHTML = aqSceneHtml(tank, { tv: true });
  const fresh = tmp.querySelector('.aq-scene');
  if (old.dataset.key === fresh.dataset.key) aqSyncSceneDirt(old, fresh); else old.replaceWith(fresh);
});

window.aqFishTv = aqFishTv;
