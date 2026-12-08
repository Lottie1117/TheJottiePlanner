/**
 * Aquarium — mini games in Fish TV
 * ─────────────────────────────────
 * Played with the tank's own fish, plants and background. Nothing here counts as
 * real care: a game feed is not logged as a feed. Best scores are kept per tank on
 * this device.
 *
 *   feed   Feeding frenzy — tap to drop flakes, the fish chase them. Flakes that
 *          reach the sand cloud the water; too many and the round is over.
 *   glass  Glass rush — algae blooms on the glass; swipe it off before it spreads.
 *   spot   Spot the fish — a name pops up; tap that fish before time runs out.
 *   bubble Bubble pop — pop the rising bubbles for a minute; golden ones are worth more.
 */

const AQ_GAMES = [
  { id: 'feed', icon: '🍤', name: 'Feeding frenzy', blurb: 'Tap to drop flakes and let your fish catch them. Don\'t let food sink to the sand!' },
  { id: 'glass', icon: '🧽', name: 'Glass rush', blurb: 'Algae is blooming on the glass. Swipe it away before it spreads.' },
  { id: 'spot', icon: '🔍', name: 'Spot the fish', blurb: 'A name pops up. Tap that fish before time runs out!' },
  { id: 'bubble', icon: '🫧', name: 'Bubble pop', blurb: 'A calm one: pop bubbles for a minute. Golden ones are worth more.' },
];
const AQ_SPOT_LIVES = 3;
const AQ_BUBBLE_TIME = 60;
const AQ_GAME_LIVES = 5;            // flakes that may reach the sand
const AQ_GLASS_LIMIT = 0.2;         // share of the glass that may turn green
const AQ_SAND_Y = 0.87;             // where the sand starts, as a share of the tank's height

let _aqGame = null;

function aqGameBest(tankId, id) { return Number(AQ_HOST.local.get(`game:${id}:${tankId}`)) || 0; }
function _aqGameSetBest(tankId, id, score) {
  if (score > aqGameBest(tankId, id)) { AQ_HOST.local.set(`game:${id}:${tankId}`, String(score)); return true; }
  return false;
}

/** Whether the tank has fish that can play (feeding frenzy needs swimmers). */
function aqGameCanFeed(scene) { return !!(scene && scene.querySelector('.aq-swimmer:not(.aq-glass)')); }

/** What a swimmer answers to in Spot the fish: its own name, or its species. */
function _aqSpotLabel(el) { return el.dataset.name || (el.getAttribute('aria-label') || '').replace(/ on the glass$/, ''); }
function _aqSpotSpecies(el) { const a = (el.getAttribute('aria-label') || '').replace(/ on the glass$/, ''); return el.dataset.name ? a.slice(el.dataset.name.length + 2) : a; }

/** The things to find: each named fish, and each species (needs at least two to be a game). */
function aqSpotTargets(scene) {
  const els = scene ? [...scene.querySelectorAll('.aq-swimmer')] : [];
  const out = new Map();
  els.forEach(el => {
    const sp = _aqSpotSpecies(el);
    if (sp && !out.has('sp:' + sp)) out.set('sp:' + sp, { label: sp, named: false });
    if (el.dataset.name) out.set('n:' + el.dataset.name, { label: el.dataset.name, named: true, sp });
  });
  return [...out.values()];
}

function _aqGameOff(id, scene) {
  if (id === 'feed' && !aqGameCanFeed(scene)) return 'Add fish with pictures to play this one';
  if (id === 'spot' && aqSpotTargets(scene).length < 2) return 'Needs two kinds of fish (or a named fish) to play';
  return '';
}

// ── Menu ────────────────────────────────────────────────────────
function aqGameMenu(on) {
  const tv = document.querySelector('.aq-tv'); if (!tv) return;
  const old = tv.querySelector('.aq-game-menu'); if (old) old.remove();
  if (!on) return;
  const tankId = _aqTv && _aqTv.tankId, scene = tv.querySelector('.aq-scene');
  const menu = document.createElement('div');
  menu.className = 'aq-game-menu';
  menu.innerHTML = `<div class="aq-game-card">
      <div class="aq-game-title">Play with your tank</div>
      <div class="aq-game-picks">${AQ_GAMES.map(g => {
        const off = _aqGameOff(g.id, scene), best = aqGameBest(tankId, g.id);
        return `<button class="aq-game-pick" onclick="aqGameStart('${g.id}')"${off ? ' disabled' : ''}>
          <span class="aq-game-pick-icon">${g.icon}</span>
          <span class="aq-game-pick-text"><b>${g.name}</b><span>${off || g.blurb}</span></span>
          ${best ? `<span class="aq-game-pick-best">Best<br><b>${best}</b></span>` : ''}
        </button>`;
      }).join('')}</div>
      <div class="aq-game-note">Just for fun: nothing here is logged as real care.</div>
      <button class="aq-game-ghost" onclick="aqGameMenu(false)">Back to TV</button>
    </div>`;
  menu.addEventListener('click', e => e.stopPropagation());
  tv.querySelector('.aq-tv-stage').appendChild(menu);
}

// ── Shared set-up ───────────────────────────────────────────────
function aqGameStart(id) {
  const tv = document.querySelector('.aq-tv'), scene = tv && tv.querySelector('.aq-scene');
  if (!scene || !_aqTv) return;
  aqGameMenu(false);
  if (_aqGame) _aqGameStop(true);
  tv.classList.remove('aq-tv-show');
  tv.classList.add('aq-tv-playing');
  const layer = document.createElement('div');
  layer.className = `aq-game-layer aq-game-${id}`;
  scene.appendChild(layer);
  const hud = document.createElement('div');
  hud.className = 'aq-game-hud';
  hud.innerHTML = `<span class="aq-game-score">0</span><span class="aq-game-meter" aria-hidden="true"></span>
    <button class="aq-game-quit" onclick="aqGameQuit()" aria-label="Stop playing">✕</button>`;
  hud.addEventListener('click', e => e.stopPropagation());
  tv.querySelector('.aq-tv-stage').appendChild(hud);
  _aqGame = { id, tv, scene, layer, hud, tankId: _aqTv.tankId, score: 0, t: 0, last: 0, raf: 0, over: false };
  AQ_GAME_RUN[id].init(_aqGame);
  _aqGameHud();
  _aqGame.last = performance.now();
  _aqGame.raf = requestAnimationFrame(_aqGameFrame);
  document.addEventListener('visibilitychange', _aqGameVis);
}

function _aqGameFrame(now) {
  const g = _aqGame; if (!g || g.over) return;
  const dt = Math.min(0.05, Math.max(0, (now - g.last) / 1000)); g.last = now; g.t += dt;
  const W = g.scene.offsetWidth, H = g.scene.offsetHeight;
  if (W && H) AQ_GAME_RUN[g.id].step(g, dt, W, H);
  if (_aqGame === g && !g.over) g.raf = requestAnimationFrame(_aqGameFrame);
}

/** Paused while the phone is locked or the app is in the background. */
function _aqGameVis() {
  const g = _aqGame; if (!g || g.over) return;
  cancelAnimationFrame(g.raf);
  if (document.visibilityState === 'visible') { g.last = performance.now(); g.raf = requestAnimationFrame(_aqGameFrame); }
}

function _aqGameHud() {
  const g = _aqGame; if (!g) return;
  g.hud.querySelector('.aq-game-score').textContent = g.score;
  const m = g.hud.querySelector('.aq-game-meter');
  m.classList.toggle('aq-meter-bar', g.id === 'glass' || g.id === 'bubble');
  if (g.id === 'feed' || g.id === 'spot') {
    const n = g.id === 'feed' ? AQ_GAME_LIVES : AQ_SPOT_LIVES;
    m.innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i < g.misses ? 'gone' : ''}${g.id === 'spot' ? ' heart' : ''}"></i>`).join('');
    m.title = g.id === 'feed' ? 'Clear water left' : 'Tries left';
  } else if (g.id === 'bubble') {
    m.innerHTML = `<i class="time" style="width:${Math.max(0, 100 - g.t / AQ_BUBBLE_TIME * 100).toFixed(1)}%"></i>`;
    m.title = 'Time left';
  } else {
    m.innerHTML = `<i style="width:${Math.min(100, g.cover / AQ_GLASS_LIMIT * 100).toFixed(0)}%"></i>`;
    m.title = 'How green the glass is';
  }
}

/**
 * A point on the screen → a point in the tank (px from its top-left corner),
 * allowing for the tank being drawn sideways on an upright phone.
 */
function _aqGamePoint(scene, cx, cy) {
  const r = scene.getBoundingClientRect(), W = scene.offsetWidth, H = scene.offsetHeight;
  const side = Math.abs(r.width - H) < 2 && Math.abs(r.height - W) < 2 && Math.abs(W - H) > 2;
  if (side) return { x: (cy - r.top) / r.height * W, y: (r.right - cx) / r.width * H };
  return { x: (cx - r.left) / r.width * W, y: (cy - r.top) / r.height * H };
}

function _aqGamePop(g, x, y, text, cls) {
  const p = document.createElement('div');
  p.className = `aq-game-pop${cls ? ' ' + cls : ''}`; p.textContent = text;
  p.style.left = `${x / g.scene.offsetWidth * 100}%`; p.style.top = `${y / g.scene.offsetHeight * 100}%`;
  g.layer.appendChild(p);
  setTimeout(() => p.remove(), 900);
}

function _aqGameOver(title, lesson) {
  const g = _aqGame; if (!g || g.over) return;
  g.over = true; cancelAnimationFrame(g.raf);
  const best = _aqGameSetBest(g.tankId, g.id, g.score), prev = aqGameBest(g.tankId, g.id);
  const end = document.createElement('div');
  end.className = 'aq-game-menu aq-game-end';
  end.innerHTML = `<div class="aq-game-card">
      <div class="aq-game-title">${title}</div>
      <div class="aq-game-final">${g.score}</div>
      <div class="aq-game-best">${best && g.score ? '🏆 New best for this tank!' : `Best: ${prev}`}</div>
      <div class="aq-game-lesson">${lesson}</div>
      <button class="aq-game-again" onclick="aqGameStart('${g.id}')">Play again</button>
      <button class="aq-game-ghost" onclick="aqGameQuit(); aqGameMenu(true)">Other games</button>
      <button class="aq-game-ghost" onclick="aqGameQuit()">Back to TV</button>
    </div>`;
  end.addEventListener('click', e => e.stopPropagation());
  g.tv.querySelector('.aq-tv-stage').appendChild(end);
}

/** Leave the game and put the tank back as it was. */
function aqGameQuit() { _aqGameStop(false); }

function _aqGameStop(restarting) {
  const g = _aqGame; if (!g) return;
  _aqGame = null; g.over = true;
  cancelAnimationFrame(g.raf);
  document.removeEventListener('visibilitychange', _aqGameVis);
  if (g.cleanup) g.cleanup();
  g.layer.remove(); g.hud.remove();
  g.tv.querySelectorAll('.aq-game-end').forEach(e => e.remove());
  if (!restarting) g.tv.classList.remove('aq-tv-playing');
}

// ── Feeding frenzy ──────────────────────────────────────────────
function _aqFeedInit(g) {
  const W = g.scene.offsetWidth, H = g.scene.offsetHeight;
  g.misses = 0; g.flakes = []; g.dropped = 0;
  g.layer.insertAdjacentHTML('beforeend', '<div class="aq-game-cloud"></div><div class="aq-game-hint">Tap to drop food</div>');
  // Take over the swimmers: freeze each where it is now, then steer it ourselves
  g.fish = [...g.scene.querySelectorAll('.aq-swimmer:not(.aq-glass)')].map(el => {
    const r = el.getBoundingClientRect(), c = _aqGamePoint(g.scene, r.left + r.width / 2, r.top + r.height / 2);
    const w = el.offsetWidth, h = el.offsetHeight || w * 0.5;
    const bottom = el.classList.contains('aq-swimmer-bottom');
    const kind = (el.style.getPropertyValue('--dur') && parseFloat(el.style.getPropertyValue('--dur')) > 24) ? 'slow' : bottom ? 'bottom' : 'swim';
    const f = { el, img: el.querySelector('.aq-swimmer-img'), style: el.getAttribute('style'), w, h, x: c.x, y: c.y, vx: 0, vy: 0,
      dir: 1, bottom, speed: (kind === 'slow' ? 0.06 : kind === 'bottom' ? 0.16 : 0.26) * W * (0.85 + Math.random() * 0.3),
      tx: c.x, ty: c.y, wander: 0, full: 0 };
    el.classList.add('aq-game-fish');
    return f;
  });
  g.fish.forEach(f => _aqFeedPlace(f, W, H));
  const drop = e => {
    if (g.over) return;
    const p = _aqGamePoint(g.scene, e.clientX, e.clientY);
    const W2 = g.scene.offsetWidth, H2 = g.scene.offsetHeight;
    for (let i = 0; i < 3; i++) {   // a pinch of flakes
      const el = document.createElement('i'); el.className = 'aq-flake';
      g.layer.appendChild(el);
      g.flakes.push({ el, x: Math.max(4, Math.min(W2 - 4, p.x + (i - 1) * W2 * 0.012 + (Math.random() - 0.5) * W2 * 0.01)), y: H2 * 0.03 - i * 4,
        phase: Math.random() * 6, landed: 0 });
    }
    g.dropped++;
    const hint = g.layer.querySelector('.aq-game-hint'); if (hint) hint.remove();
  };
  g.layer.addEventListener('pointerdown', drop);
  g.cleanup = () => g.fish.forEach(f => {
    f.el.classList.remove('aq-game-fish', 'aq-game-chomp');
    f.el.setAttribute('style', f.style);
    f.img.style.transform = '';
  });
}

function _aqFeedPlace(f, W, H) {
  f.el.style.left = `${((f.x - f.w / 2) / W * 100).toFixed(2)}%`;
  f.el.style.top = `${((f.y - f.h / 2) / H * 100).toFixed(2)}%`;
  f.el.style.bottom = 'auto';
  f.img.style.transform = f.dir < 0 ? 'scaleX(-1)' : 'scaleX(1)';
}

function _aqFeedStep(g, dt, W, H) {
  const sink = H * (0.075 + Math.min(0.11, g.t * 0.0016));   // flakes sink a little faster as the round goes on
  const sandY = H * AQ_SAND_Y;
  // Flakes
  g.flakes.forEach(k => {
    if (k.landed) { k.landed += dt; return; }
    k.phase += dt * 3;
    k.y += sink * dt;
    k.x += Math.sin(k.phase) * W * 0.012 * dt;
    if (k.y >= sandY) {
      k.y = sandY; k.landed = 0.001; k.el.classList.add('aq-flake-landed');
      g.misses++; _aqGameHud();
      g.layer.querySelector('.aq-game-cloud').style.opacity = (g.misses / AQ_GAME_LIVES * 0.75).toFixed(2);
      _aqGamePop(g, k.x, k.y - H * 0.04, 'missed', 'aq-game-pop-miss');
    }
    k.el.style.left = `${(k.x / W * 100).toFixed(2)}%`; k.el.style.top = `${(k.y / H * 100).toFixed(2)}%`;
  });
  // Landed food fades away after a while (the cloud stays)
  g.flakes = g.flakes.filter(k => { if (k.landed > 4) { k.el.remove(); return false; } return true; });
  // Fish: chase the nearest flake they can reach, or wander
  const live = g.flakes.filter(k => !k.landed);
  g.fish.forEach(f => {
    f.full = Math.max(0, f.full - dt);
    let target = null, best = Infinity;
    if (f.full <= 0) live.forEach(k => {
      if (f.bottom && k.y < H * 0.55) return;          // bottom dwellers wait for food to come down
      const d = Math.hypot(k.x - f.x, k.y - f.y);
      if (d < best) { best = d; target = k; }
    });
    if (target) { f.tx = target.x - f.dir * f.w * 0.3; f.ty = target.y; }
    else {
      f.wander -= dt;
      if (f.wander <= 0 || Math.hypot(f.tx - f.x, f.ty - f.y) < f.w * 0.3) {
        f.wander = 2 + Math.random() * 3;
        f.tx = f.w / 2 + Math.random() * (W - f.w);
        f.ty = f.bottom ? H * (0.8 + Math.random() * 0.04) : H * (0.12 + Math.random() * 0.6);
      }
    }
    const top = f.h / 2 + H * 0.04, low = f.bottom ? H * 0.84 : H * 0.8;
    const dx = f.tx - f.x, dy = f.ty - f.y, d = Math.hypot(dx, dy) || 1;
    const sp = f.speed * (target ? 1 : 0.4);
    // ease towards the target speed so turns look like swimming, not teleporting
    f.vx += ((dx / d) * Math.min(sp, d * 3) - f.vx) * Math.min(1, dt * 4);
    f.vy += ((dy / d) * Math.min(sp, d * 3) - f.vy) * Math.min(1, dt * 4);
    // keep a little space from the others, so a shoal doesn't merge into one fish
    g.fish.forEach(o => {
      if (o === f || o.bottom !== f.bottom) return;
      const ox = f.x - o.x, oy = f.y - o.y, od = Math.hypot(ox, oy) || 0.01, room = (f.w + o.w) * 0.4;
      if (od < room) { const push = (room - od) / room * f.speed * 1.2; f.vx += ox / od * push * dt * 4; f.vy += oy / od * push * dt * 4; }
    });
    f.x = Math.max(f.w / 2, Math.min(W - f.w / 2, f.x + f.vx * dt));
    f.y = Math.max(f.bottom ? H * 0.72 : top, Math.min(low, f.y + f.vy * dt));
    if (Math.abs(f.vx) > f.speed * 0.08) f.dir = f.vx < 0 ? -1 : 1;
    _aqFeedPlace(f, W, H);
    // Eat: a flake near the fish's mouth
    const mx = f.x + f.dir * f.w * 0.38, reach = Math.max(10, f.h * 0.6);
    if (f.full <= 0) for (const k of live) {
      if (k.eaten || Math.hypot(k.x - mx, k.y - f.y) > reach) continue;
      k.eaten = true; k.el.remove();
      const early = k.y < H * 0.45;
      g.score += early ? 2 : 1; _aqGameHud();
      _aqGamePop(g, k.x, k.y - H * 0.03, early ? '+2' : '+1', early ? 'aq-game-pop-gold' : '');
      f.full = 0.35;
      f.el.classList.remove('aq-game-chomp'); void f.el.offsetWidth; f.el.classList.add('aq-game-chomp');
      break;
    }
  });
  g.flakes = g.flakes.filter(k => !k.eaten);
  if (g.misses >= AQ_GAME_LIVES) _aqGameOver('The water\'s gone cloudy!',
    'Food that sinks rots and clouds the water. In your real tank, feed only what your fish finish in a minute or two.');
}

// ── Glass rush ──────────────────────────────────────────────────
function _aqGlassInit(g) {
  g.spots = []; g.cover = 0; g.spawnIn = 0.4; g.cleaned = 0;
  g.layer.insertAdjacentHTML('beforeend', '<div class="aq-game-hint">Swipe to wipe the algae away</div><div class="aq-sponge" aria-hidden="true">🧽</div>');
  const sponge = g.layer.querySelector('.aq-sponge');
  let down = null;
  const move = e => {
    if (g.over) return;
    const p = _aqGamePoint(g.scene, e.clientX, e.clientY);
    const W = g.scene.offsetWidth;
    sponge.style.left = `${p.x / W * 100}%`; sponge.style.top = `${p.y / g.scene.offsetHeight * 100}%`;
    if (!down) return;
    const len = Math.hypot(p.x - down.x, p.y - down.y) + 0.5;
    _aqGlassScrub(g, down, p, len, W);
    down = p;
  };
  g.layer.addEventListener('pointerdown', e => {
    if (g.over) return;
    try { g.layer.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
    down = _aqGamePoint(g.scene, e.clientX, e.clientY);
    sponge.classList.add('on');
    const hint = g.layer.querySelector('.aq-game-hint'); if (hint) hint.remove();
    move(e);
  });
  g.layer.addEventListener('pointermove', move);
  const up = () => { down = null; sponge.classList.remove('on'); };
  g.layer.addEventListener('pointerup', up);
  g.layer.addEventListener('pointercancel', up);
}

/** Rub every spot along the stroke from a to b. */
function _aqGlassScrub(g, a, b, len, W) {
  const R = W * 0.045;   // the sponge
  g.spots.forEach(s => {
    // distance from the spot's centre to the stroke
    const vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy;
    const t = l2 ? Math.max(0, Math.min(1, ((s.x - a.x) * vx + (s.y - a.y) * vy) / l2)) : 0;
    const d = Math.hypot(a.x + vx * t - s.x, a.y + vy * t - s.y);
    if (d > s.r + R) return;
    s.dmg += len;
    if (s.dmg >= s.hpMax && !s.gone) {
      s.gone = true; s.el.classList.add('aq-spot-gone'); setTimeout(() => s.el.remove(), 300);
      const young = s.r < s.max * 0.6;
      g.score += young ? 2 : 1; g.cleaned++; _aqGameHud();
      _aqGamePop(g, s.x, s.y, young ? '+2' : '+1', young ? 'aq-game-pop-gold' : '');
    }
  });
  g.spots = g.spots.filter(s => !s.gone);
}

function _aqGlassSpawn(g, W, H, near) {
  const max = W * (0.06 + Math.random() * 0.05);
  const x = near ? near.x + (Math.random() - 0.5) * near.r * 3 : W * (0.06 + Math.random() * 0.88);
  const y = near ? near.y + (Math.random() - 0.5) * near.r * 3 : H * (0.08 + Math.random() * 0.72);
  if (x < 0 || x > W || y < 0 || y > H * 0.9) return;
  const el = document.createElement('div'); el.className = 'aq-spot';
  el.style.setProperty('--hue', (88 + Math.random() * 30).toFixed(0));
  g.layer.appendChild(el);
  g.spots.push({ el, x, y, r: max * 0.25, max, dmg: 0, hpMax: max * 0.65, ripe: 0 });
}

function _aqGlassStep(g, dt, W, H) {
  // New spots come faster as the round goes on
  g.spawnIn -= dt;
  if (g.spawnIn <= 0) { _aqGlassSpawn(g, W, H); g.spawnIn = Math.max(0.55, 2 - g.t * 0.03) * (0.7 + Math.random() * 0.6); }
  const grow = W * (0.012 + Math.min(0.02, g.t * 0.0004));
  const born = [];
  let area = 0;
  g.spots.forEach(s => {
    if (s.r < s.max) s.r = Math.min(s.max, s.r + grow * dt);
    else if ((s.ripe += dt) > 2.4) { s.ripe = 0; born.push(s); }   // a full-grown spot spreads
    s.hpMax = s.r * 2.6;                                             // bigger spots need more rubbing
    s.dmg = Math.max(0, s.dmg - grow * dt * 2);                      // a half-wiped spot slowly grows back
    const left = Math.max(0.25, 1 - s.dmg / s.hpMax);
    s.el.style.left = `${(s.x / W * 100).toFixed(2)}%`; s.el.style.top = `${(s.y / H * 100).toFixed(2)}%`;
    s.el.style.width = s.el.style.height = `${(s.r * 2).toFixed(1)}px`;
    s.el.style.opacity = left.toFixed(2);
    area += Math.PI * s.r * s.r * left;
  });
  born.forEach(s => _aqGlassSpawn(g, W, H, s));
  g.cover = area / (W * H);
  _aqGameHud();
  if (g.cover >= AQ_GLASS_LIMIT) _aqGameOver('The glass has gone green!',
    'Algae is easiest to beat when it\'s small. A quick wipe each week stops it taking hold.');
}

// ── Spot the fish ───────────────────────────────────────────────
// The fish keep swimming as normal; a name pops up and the player taps that fish.
function _aqSpotInit(g) {
  g.misses = 0; g.round = 0; g.targets = aqSpotTargets(g.scene);
  g.layer.insertAdjacentHTML('beforeend', '<div class="aq-spot-ask"><span class="aq-spot-q"></span><i class="aq-spot-timer"><b></b></i></div>');
  g.layer.addEventListener('pointerdown', e => _aqSpotTap(g, e.clientX, e.clientY));
  _aqSpotNext(g);
}

function _aqSpotNext(g) {
  const prev = g.ask;
  let pick;
  do { pick = g.targets[Math.floor(Math.random() * g.targets.length)]; } while (g.targets.length > 1 && prev && pick.label === prev.label);
  g.ask = pick; g.round++;
  g.limit = Math.max(2.4, 6 - g.round * 0.22); g.left = g.limit;
  const q = g.layer.querySelector('.aq-spot-q');
  q.innerHTML = `Find ${pick.named ? '<b></b>' : 'a <b></b>'}`;
  q.querySelector('b').textContent = pick.label;
  const ask = g.layer.querySelector('.aq-spot-ask');
  ask.classList.remove('aq-spot-new'); void ask.offsetWidth; ask.classList.add('aq-spot-new');
}

/** Does this swimmer answer to what was asked? */
function _aqSpotIs(g, el) {
  return g.ask.named ? el.dataset.name === g.ask.label : _aqSpotSpecies(el) === g.ask.label;
}

function _aqSpotTap(g, cx, cy) {
  if (g.over || g.wait) return;
  // the swimmer nearest the tap, with a little room around small fish
  let hit = null, best = Infinity;
  g.scene.querySelectorAll('.aq-swimmer').forEach(el => {
    const r = el.getBoundingClientRect(), pad = Math.max(10, Math.min(r.width, r.height) * 0.3);
    if (cx < r.left - pad || cx > r.right + pad || cy < r.top - pad || cy > r.bottom + pad) return;
    const d = Math.hypot(cx - (r.left + r.width / 2), cy - (r.top + r.height / 2));
    if (d < best) { best = d; hit = el; }
  });
  const p = _aqGamePoint(g.scene, cx, cy);
  if (!hit) { _aqGamePop(g, p.x, p.y, '·', 'aq-game-pop-miss'); return; }    // tapped water: no penalty
  if (_aqSpotIs(g, hit)) {
    const quick = g.left > g.limit * 0.55;
    g.score += quick ? 2 : 1; _aqGameHud();
    _aqGamePop(g, p.x, p.y, quick ? '✓ +2' : '✓ +1', quick ? 'aq-game-pop-gold' : '');
    _aqSpotFlash(hit, 'aq-spot-right');
    _aqSpotNext(g);
  } else _aqSpotWrong(g, `That's ${hit.dataset.name ? hit.dataset.name : 'a ' + _aqSpotSpecies(hit)}`, p);
}

function _aqSpotFlash(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), 1200); }

function _aqSpotWrong(g, text, p) {
  g.misses++; _aqGameHud();
  const W = g.scene.offsetWidth, H = g.scene.offsetHeight;
  _aqGamePop(g, p ? p.x : W / 2, p ? p.y : H / 2, text, 'aq-game-pop-wrong');
  // show where the right one was
  g.scene.querySelectorAll('.aq-swimmer').forEach(el => { if (_aqSpotIs(g, el)) _aqSpotFlash(el, 'aq-spot-show'); });
  if (g.misses >= AQ_SPOT_LIVES) {
    g.wait = true;
    setTimeout(() => _aqGameOver('Good spotting!', 'Knowing your fish by sight helps you notice when one is missing, hiding or not quite right.'), 1100);
    return;
  }
  g.wait = true;
  setTimeout(() => { if (_aqGame === g && !g.over) { g.wait = false; _aqSpotNext(g); } }, 1100);
}

function _aqSpotStep(g, dt) {
  if (g.wait) return;
  g.left -= dt;
  const bar = g.layer.querySelector('.aq-spot-timer b');
  bar.style.width = `${Math.max(0, g.left / g.limit * 100).toFixed(1)}%`;
  bar.classList.toggle('low', g.left < g.limit * 0.3);
  if (g.left <= 0) _aqSpotWrong(g, 'Too slow!');
}

// ── Bubble pop ──────────────────────────────────────────────────
function _aqBubbleInit(g) {
  g.bubbles = []; g.spawnIn = 0; g.combo = 0; g.lastPop = -9;
  g.layer.insertAdjacentHTML('beforeend', '<div class="aq-game-hint">Pop the bubbles!</div>');
  g.layer.addEventListener('pointerdown', e => {
    if (g.over) return;
    const p = _aqGamePoint(g.scene, e.clientX, e.clientY);
    const hint = g.layer.querySelector('.aq-game-hint'); if (hint) hint.remove();
    let hit = null, best = Infinity;
    g.bubbles.forEach(b => { const d = Math.hypot(b.x - p.x, b.y - p.y); if (d < b.r + 12 && d < best) { best = d; hit = b; } });
    if (!hit) return;
    hit.popped = true;
    hit.el.classList.add('aq-bubble-popped'); setTimeout(() => hit.el.remove(), 260);
    g.combo = g.t - g.lastPop < 0.7 ? g.combo + 1 : 1; g.lastPop = g.t;
    const pts = (hit.gold ? 5 : 1) * Math.min(3, Math.ceil(g.combo / 3));
    g.score += pts; _aqGameHud();
    _aqGamePop(g, hit.x, hit.y, `+${pts}${g.combo >= 3 ? ' combo!' : ''}`, hit.gold ? 'aq-game-pop-gold' : '');
  });
}

function _aqBubbleStep(g, dt, W, H) {
  g.spawnIn -= dt;
  if (g.spawnIn <= 0) {
    g.spawnIn = Math.max(0.2, 0.42 - g.t * 0.004) * (0.6 + Math.random() * 0.8);
    const gold = Math.random() < 0.07;
    const r = W * (gold ? 0.028 : 0.018 + Math.random() * 0.03) * Math.max(0.65, 1 - g.t / 150);
    const el = document.createElement('i'); el.className = `aq-bubble${gold ? ' aq-bubble-gold' : ''}`;
    g.layer.appendChild(el);
    g.bubbles.push({ el, gold, r, x: W * (0.06 + Math.random() * 0.88), y: H * 0.9 + r, phase: Math.random() * 6,
      speed: H * (0.14 + Math.random() * 0.1) * (1 + g.t / 90) * (gold ? 1.35 : 1) });
  }
  g.bubbles.forEach(b => {
    if (b.popped) return;
    b.phase += dt * 2.4; b.y -= b.speed * dt; b.x += Math.sin(b.phase) * W * 0.02 * dt;
    b.el.style.left = `${(b.x / W * 100).toFixed(2)}%`; b.el.style.top = `${(b.y / H * 100).toFixed(2)}%`;
    b.el.style.width = b.el.style.height = `${(b.r * 2).toFixed(1)}px`;
    if (b.y < -b.r) { b.gone = true; b.el.remove(); }
  });
  g.bubbles = g.bubbles.filter(b => !b.gone && !b.popped);
  _aqGameHud();
  if (g.t >= AQ_BUBBLE_TIME) _aqGameOver('Time\'s up!', 'Bubbles at the surface mean oxygen is getting into the water, which your fish need to breathe.');
}

const AQ_GAME_RUN = {
  feed: { init: _aqFeedInit, step: _aqFeedStep },
  glass: { init: _aqGlassInit, step: _aqGlassStep },
  spot: { init: _aqSpotInit, step: _aqSpotStep },
  bubble: { init: _aqBubbleInit, step: _aqBubbleStep },
};

Object.assign(window, { aqSpotTargets, AQ_GAMES, aqGameMenu, aqGameStart, aqGameQuit, aqGameBest, _aqGamePoint });
