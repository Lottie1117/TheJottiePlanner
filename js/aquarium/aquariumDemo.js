/**
 * Aquarium — Demo preview (?demo)
 * ────────────────────────────────
 * Opening the app with ?demo in the address (e.g. https://jottieplans.web.app/?demo)
 * skips sign-in and shows only the aquarium, filled with two example tanks.
 *
 * Nothing touches the real database: AQ_HOST.db() is swapped for a small
 * in-browser stand-in that speaks the parts of Firestore the aquarium uses
 * (collection / doc / add / set / update / delete / get / orderBy / limit /
 * onSnapshot / batch / runTransaction). Changes are kept in this browser's
 * localStorage only, so a tester can try anything; "Start over" resets it.
 */

const AQ_DEMO_KEY = 'aqDemo:v1';

function aqDemoOn() {
  try { return new URLSearchParams(location.search).has('demo'); } catch (e) { return false; }
}

// ── Timestamps (same methods the app uses on Firestore's) ─────────
class AqDemoTs {
  constructor(ms) { this._ms = Math.round(ms); }
  get seconds() { return Math.floor(this._ms / 1000); }
  get nanoseconds() { return (this._ms % 1000) * 1e6; }
  toMillis() { return this._ms; }
  toDate() { return new Date(this._ms); }
  valueOf() { return this._ms; }
  isEqual(o) { return !!o && o.toMillis && o.toMillis() === this._ms; }
  toJSON() { return { __ts: this._ms }; }
  static now() { return new AqDemoTs(Date.now()); }
  static fromDate(d) { return new AqDemoTs(+d); }
  static fromMillis(ms) { return new AqDemoTs(ms); }
}
const AQ_DEMO_DEL = { __aqDemoDelete: true };

/** Deep copy that keeps timestamps as timestamps. */
function _aqDemoClone(v) {
  if (v instanceof AqDemoTs) return new AqDemoTs(v._ms);
  if (v && typeof v === 'object' && typeof v.toMillis === 'function') return new AqDemoTs(v.toMillis());
  if (v instanceof Date) return new AqDemoTs(+v);
  if (Array.isArray(v)) return v.map(_aqDemoClone);
  if (v && typeof v === 'object') {
    const o = {};
    Object.keys(v).forEach(k => { if (v[k] !== undefined && v[k] !== AQ_DEMO_DEL) o[k] = _aqDemoClone(v[k]); });
    return o;
  }
  return v;
}
const _aqDemoPlain = v => v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof AqDemoTs);

// ── The stand-in database ─────────────────────────────────────────
const AQ_DEMO = {
  store: {},        // 'aquariumTanks' or 'aquariumTanks/<id>/activity' → { docId: data }
  listeners: [],    // { query, cb }
  pending: false,

  load() {
    try {
      const raw = localStorage.getItem(AQ_DEMO_KEY);
      if (raw) { this.store = JSON.parse(raw, (k, v) => (v && typeof v === 'object' && '__ts' in v ? new AqDemoTs(v.__ts) : v)); return true; }
    } catch (e) {}
    return false;
  },
  save() { try { localStorage.setItem(AQ_DEMO_KEY, JSON.stringify(this.store)); } catch (e) { console.warn('demo save:', e); } },
  col(path) { return this.store[path] || (this.store[path] = {}); },
  changed() {
    this.save();
    if (this.pending) return;
    this.pending = true;
    setTimeout(() => { this.pending = false; this.listeners.slice().forEach(l => l.fire()); }, 0);
  },
  id() { return Math.random().toString(36).slice(2, 12) + Date.now().toString(36); },

  // Writes (used by refs, batches and transactions)
  set(path, id, data, merge) {
    const c = this.col(path), cur = c[id];
    if (merge && cur) {
      const mergeIn = (into, from) => Object.keys(from).forEach(k => {
        if (from[k] === AQ_DEMO_DEL) delete into[k];
        else if (_aqDemoPlain(from[k]) && _aqDemoPlain(into[k])) mergeIn(into[k], from[k]);
        else if (from[k] !== undefined) into[k] = _aqDemoClone(from[k]);
      });
      mergeIn(cur, data);
    } else c[id] = _aqDemoClone(data);
    this.changed();
  },
  update(path, id, data) {
    const c = this.col(path), cur = c[id];
    if (!cur) return Promise.reject(new Error('No document to update: ' + path + '/' + id));
    Object.keys(data).forEach(key => {
      const ks = key.split('.'); let o = cur;
      ks.slice(0, -1).forEach(k => { if (!_aqDemoPlain(o[k])) o[k] = {}; o = o[k]; });
      const last = ks[ks.length - 1], v = data[key];
      if (v === AQ_DEMO_DEL) delete o[last]; else if (v !== undefined) o[last] = _aqDemoClone(v);
    });
    this.changed();
    return Promise.resolve();
  },
  remove(path, id) { delete this.col(path)[id]; this.changed(); },
};

function _aqDemoDocSnap(path, id) {
  const data = AQ_DEMO.col(path)[id];
  return { id, exists: !!data, ref: _aqDemoDoc(path, id), data: () => (data ? _aqDemoClone(data) : undefined), get: k => data && data[k] };
}

function _aqDemoDoc(path, id) {
  return {
    id, path: path + '/' + id,
    collection: name => _aqDemoCol(path + '/' + id + '/' + name),
    get: () => Promise.resolve(_aqDemoDocSnap(path, id)),
    set: (data, opts) => { AQ_DEMO.set(path, id, data, opts && opts.merge); return Promise.resolve(); },
    update: data => AQ_DEMO.update(path, id, data),
    delete: () => { AQ_DEMO.remove(path, id); return Promise.resolve(); },
    onSnapshot(cb) {
      const l = { fire: () => cb(_aqDemoDocSnap(path, id)) };
      AQ_DEMO.listeners.push(l); setTimeout(l.fire, 0);
      return () => { AQ_DEMO.listeners = AQ_DEMO.listeners.filter(x => x !== l); };
    },
  };
}

function _aqDemoSortVal(v) {
  if (v == null) return -Infinity;
  if (typeof v === 'object' && typeof v.toMillis === 'function') return v.toMillis();
  return v;
}

function _aqDemoQuery(path, orders, lim) {
  const run = () => {
    const c = AQ_DEMO.col(path);
    let ids = Object.keys(c);
    if (orders.length) ids.sort((a, b) => {
      for (const [f, dir] of orders) {
        const x = _aqDemoSortVal(c[a][f]), y = _aqDemoSortVal(c[b][f]);
        if (x < y) return dir === 'desc' ? 1 : -1;
        if (x > y) return dir === 'desc' ? -1 : 1;
      }
      return 0;
    });
    if (lim != null) ids = ids.slice(0, lim);
    const docs = ids.map(id => _aqDemoDocSnap(path, id));
    return { docs, size: docs.length, empty: !docs.length, forEach: fn => docs.forEach(fn), docChanges: () => [] };
  };
  return {
    orderBy: (f, dir) => _aqDemoQuery(path, [...orders, [f, dir || 'asc']], lim),
    limit: n => _aqDemoQuery(path, orders, n),
    get: () => Promise.resolve(run()),
    onSnapshot(cb) {
      const l = { fire: () => { try { cb(run()); } catch (e) { console.error(e); } } };
      AQ_DEMO.listeners.push(l); setTimeout(l.fire, 0);
      return () => { AQ_DEMO.listeners = AQ_DEMO.listeners.filter(x => x !== l); };
    },
  };
}

function _aqDemoCol(path) {
  const q = _aqDemoQuery(path, [], null);
  return {
    ...q, id: path.split('/').pop(), path,
    doc: id => _aqDemoDoc(path, id || AQ_DEMO.id()),
    add: data => { const id = AQ_DEMO.id(); AQ_DEMO.set(path, id, data); return Promise.resolve(_aqDemoDoc(path, id)); },
  };
}

const _aqDemoSplit = ref => { const parts = ref.path.split('/'); return [parts.slice(0, -1).join('/'), parts[parts.length - 1]]; };

const AQ_DEMO_DB = {
  collection: name => _aqDemoCol(name),
  batch() {
    const ops = [];
    const b = {
      set: (ref, data, opts) => { ops.push(() => AQ_DEMO.set(..._aqDemoSplit(ref), data, opts && opts.merge)); return b; },
      update: (ref, data) => { ops.push(() => AQ_DEMO.update(..._aqDemoSplit(ref), data)); return b; },
      delete: ref => { ops.push(() => AQ_DEMO.remove(..._aqDemoSplit(ref))); return b; },
      commit: () => { ops.forEach(op => op()); return Promise.resolve(); },
    };
    return b;
  },
  runTransaction: fn => fn({
    get: ref => ref.get(),
    set: (ref, data, opts) => ref.set(data, opts),
    update: (ref, data) => ref.update(data),
    delete: ref => ref.delete(),
  }),
};

// ── Example tanks ─────────────────────────────────────────────────
function _aqDemoSeed() {
  const D = 86400000, now = Date.now();
  const ago = (days, hour) => { const d = new Date(now - days * D); if (hour != null) d.setHours(hour, 15, 0, 0); return new AqDemoTs(Math.min(+d, now - 60000)); };
  const key = days => { const d = new Date(now - days * D); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const me = 'You';
  const store = AQ_DEMO.store = {};
  const put = (path, data, id) => { id = id || AQ_DEMO.id(); AQ_DEMO.col(path)[id] = _aqDemoClone(data); return id; };

  // Products (shared by all tanks; plant food is only for the planted one)
  const livingId = AQ_DEMO.id(), cubeId = AQ_DEMO.id();
  const conditioner = put('aquariumProducts', { name: 'Water conditioner', type: 'conditioner', unit: 'ml', amount: 1, perLitres: 20, createdAt: ago(400), createdBy: me });
  const ferts = put('aquariumProducts', { name: 'Liquid plant food', type: 'fertiliser', unit: 'pumps', amount: 1, perLitres: 25, tankIds: [livingId], createdAt: ago(380), createdBy: me });
  put('aquariumProducts', { name: 'Fungus treatment', type: 'medication', unit: 'ml', amount: 5, perLitres: 40, bestBefore: key(-20), createdAt: ago(200), createdBy: me });

  const tasks = (o) => {
    const map = aqDefaultTasksMap();
    Object.entries(o).forEach(([id, [freq, days]]) => { if (map[id]) Object.assign(map[id], { freqDays: freq, lastDone: days == null ? null : ago(days, 11), lastDoneBy: days == null ? null : me }); });
    return map;
  };
  const foods = ['Micro pellets', 'Flakes', 'Frozen bloodworms', 'Algae wafers', 'Betta pellets'];
  const foodOpened = { 'Micro pellets': key(40), 'Flakes': key(165), 'Frozen bloodworms': key(20), 'Algae wafers': key(60), 'Betta pellets': key(30) };
  const hour = new Date().getHours();
  const foodTanks = { 'Betta pellets': [cubeId], 'Algae wafers': [livingId], 'Frozen bloodworms': [livingId] };
  // Dates from the tubs: Flakes are near their "use within 6 months" date, so Supplies shows a gentle 🛒
  const foodInfo = {
    'Micro pellets': { type: 'dry', bestBefore: key(-400), amount: { [livingId]: 'A small pinch: what they finish in a minute', [cubeId]: '2 pellets' } },
    'Flakes': { type: 'dry', useWithin: 6, amount: { [livingId]: 'A pinch, crushed for the shrimp' } },
    'Betta pellets': { type: 'dry', amount: { [cubeId]: '3 pellets' } },
  };

  // 1 — a planted community tank
  const living = put('aquariumTanks', {
    name: 'Living room', icon: '🌿', lengthCm: 60, widthCm: 30, heightCm: 36, startedOn: key(420),
    fish: [
      { name: 'Neon tetra', qty: 10 },
      { name: 'Harlequin rasbora', qty: 8 },
      { name: 'Corydoras', qty: 6, names: ['Pip', 'Squeak', 'Biscuit'] },
      { name: 'Otocinclus', qty: 3 },
      { name: 'Amano shrimp', qty: 5 },
      { name: 'Nerite snail', qty: 2, names: ['Pebble', 'Sprout'] },
    ],
    plants: [
      { name: 'Vallisneria', qty: 4 },
      { name: 'Java fern', qty: 2 },
      { name: 'Cryptocoryne wendtii', qty: 3 },
      { name: 'Anubias nana', qty: 2 },
      { name: 'Monte Carlo', qty: 3 },
      { name: 'Amazon frogbit', qty: 5 },
    ],
    hardscape: [
      { name: 'mopani-wood--arch' },
      { name: 'seiryu-stone--tall' },
      { name: 'seiryu-stone--small' },
      { name: 'river-pebbles' },
    ],
    equipment: [
      { type: 'filter', name: 'Canister filter', since: key(420), show: true, art: 'intake' },
      { type: 'heater', name: 'Heater 100W', since: key(420), strength: '100W', show: true },
      { type: 'light', name: 'LED light', since: key(300), notes: 'On 2pm – 10pm' },
      { type: 'thermo', name: 'Glass thermometer', since: key(420), show: true },
    ],
    look: { water: 'planted', poster: 'planted', sand: 'soil', substrate: 'aquasoil' },
    ideal: { temp: [23, 27] },
    tasks: tasks({ waterChange: [7, 5], waterTest: [14, 9], gravel: [14, 12], glass: [7, 8], filter: [30, 24], plants: [21, 3] }),
    feeds: { dateKey: key(0), count: hour >= 9 ? 1 : 0, lastAt: ago(0, Math.min(9, hour)), lastBy: me },
    feedPerDay: 2, fastWeekday: 0,
    foods, foodOpened, foodTanks, foodInfo,
    lastWaterChange: { at: ago(5, 11), percent: 25, litres: 16, by: me },
    conditionerId: conditioner,
    wishlist: [{ name: 'Pygmy corydoras' }, { name: 'Rotala rotundifolia' }],
    notes: 'Corys love the cave under the arch. Frogbit gets thinned on water change day.',
    createdAt: ago(420), createdBy: me,
  }, livingId);

  // 2 — a betta cube
  const cube = put('aquariumTanks', {
    name: "Bubbles' cube", icon: '🐟', lengthCm: 30, widthCm: 30, heightCm: 30, startedOn: key(150),
    fish: [
      { name: 'Betta', qty: 1, nick: 'Bubbles', variant: 'blue' },
      { name: 'Nerite snail', qty: 1, nick: 'Turbo' },
    ],
    plants: [
      { name: 'Anubias nana', qty: 2 },
      { name: 'Bucephalandra', qty: 2 },
      { name: 'Java moss', qty: 1 },
      { name: 'Marimo moss ball', qty: 2 },
      { name: 'Salvinia', qty: 6 },
    ],
    hardscape: [
      { name: 'spider-wood--branch' },
      { name: 'dragon-stone--small' },
    ],
    equipment: [
      { type: 'filter', name: 'Sponge filter', since: key(150), show: true, art: 'sponge' },
      { type: 'thermo', name: 'Stick-on thermometer', since: key(150) },
      { type: 'heater', name: 'Heater 50W', since: key(150), strength: '50W', show: true },
      { type: 'air', name: 'Air pump', since: key(150), notes: 'Runs the sponge filter' },
    ],
    look: { water: 'tropical', poster: 'black', sand: 'sand', substrate: 'pebbles' },
    ideal: { temp: [25, 28] },
    tasks: tasks({ waterChange: [7, 3], waterTest: [14, 16], glass: [10, 4], filter: [30, 33] }),
    feeds: null,
    feedPerDay: 1, fastWeekday: 0,
    foods, foodOpened, foodTanks, foodInfo,
    lastWaterChange: { at: ago(3, 18), percent: 30, litres: 7, by: me },
    conditionerId: conditioner,
    notes: 'Bubbles flares at the heater every morning. Likes a leaf to rest on near the top.',
    createdAt: ago(150), createdBy: me,
  }, cubeId);

  // Logs
  const log = (tank, sub, data) => put(`aquariumTanks/${tank}/${sub}`, { by: me, ...data });
  const wave = (i, base, amp) => Math.round((base + amp * Math.sin(i * 1.3)) * 10) / 10;
  [[living, 16, 5, 12], [cube, 7, 3, 8]].forEach(([tank, litres, first, weeks]) => {
    for (let w = 0; w < weeks; w++) log(tank, 'waterChanges', { at: ago(first + w * 7, 11), percent: tank === cube ? 30 : 25, litres, notes: w === 3 ? 'Trimmed the vals too' : '' });
  });
  [[living, 9, 10], [cube, 16, 6]].forEach(([tank, first, n]) => {
    for (let i = 0; i < n; i++) log(tank, 'params', {
      at: ago(first + i * 12, 19), ammonia: 0, nitrite: 0, nitrate: tank === living ? Math.round(wave(i, 12, 6)) : Math.round(wave(i, 8, 4)),
      ph: tank === living ? wave(i, 6.9, 0.2) : wave(i, 6.6, 0.2), temp: tank === living ? wave(i, 25, 0.6) : wave(i, 26.5, 0.5),
      ...(i % 3 === 0 ? { gh: 6, kh: 3 } : {}),
    });
  });
  for (let w = 0; w < 10; w++) log(living, 'doses', { productId: ferts, name: 'Liquid plant food', unit: 'pumps', amount: 2, litres: 50, at: ago(2 + w * 7, 20) });
  for (let w = 0; w < 6; w++) log(living, 'doses', { productId: conditioner, name: 'Water conditioner', unit: 'ml', amount: 1, litres: 16, at: ago(5 + w * 7, 11) });

  const feedsFor = (tank, perDay, menu) => {
    for (let d = 1; d <= 14; d++) {
      const day = new Date(now - d * D);
      if (day.getDay() === 0) { log(tank, 'activity', { at: ago(d, 9), kind: 'fast', label: 'Fast day', icon: '🌙' }); continue; }
      log(tank, 'activity', { at: ago(d, 8), kind: 'feed', label: 'Fed', icon: '🍤', foods: [menu[d % menu.length]] });
      if (perDay === 2) log(tank, 'activity', { at: ago(d, 18), kind: 'feed', label: 'Fed', icon: '🍤', foods: [menu[(d + 1) % menu.length]] });
    }
  };
  feedsFor(living, 2, ['Micro pellets', 'Flakes', 'Frozen bloodworms', 'Algae wafers']);
  feedsFor(cube, 1, ['Betta pellets', 'Frozen bloodworms']);
  if (hour >= 9) log(living, 'activity', { at: ago(0, 9), kind: 'feed', label: 'Fed', icon: '🍤', foods: ['Micro pellets'] });
  const taskLog = (tank, id, icon, label, days) => log(tank, 'activity', { at: ago(days, 11), kind: 'task', taskId: id, icon, label });
  taskLog(living, 'plants', '🌿', 'Trim plants', 3); taskLog(living, 'glass', '🪟', 'Clean glass', 8);
  taskLog(living, 'gravel', '🧹', 'Gravel vacuum', 12); taskLog(living, 'filter', '🌀', 'Rinse filter media', 24);
  taskLog(cube, 'glass', '🪟', 'Clean glass', 4); taskLog(cube, 'filter', '🌀', 'Rinse filter media', 33);

  log(living, 'glimmers', { at: ago(2, 20), text: 'All six corys piled into the cave under the arch at once 🥹', images: [], paths: [], fish: ['Corydoras'] });
  log(living, 'glimmers', { at: ago(19, 13), text: 'The Amazon frogbit has doubled — first time the roots touched the wood.', images: [], paths: [], fish: [] });
  log(living, 'glimmers', { at: ago(61, 10), text: 'Spotted Pebble on the front glass making little zigzags.', images: [], paths: [], fish: ['Nerite snail'] });
  log(cube, 'glimmers', { at: ago(6, 8), text: 'Bubbles built a bubble nest under the salvinia!', images: [], paths: [], fish: ['Betta'] });
  log(cube, 'glimmers', { at: ago(40, 19), text: 'Turbo has found the marimo balls and keeps pushing them about.', images: [], paths: [], fish: ['Nerite snail'] });

  put('aquariumTapWater', { at: ago(30, 10), ph: 7.4, gh: 8, kh: 5, nitrate: 5, by: me });
  AQ_DEMO.save();
  return store;
}

// ── Start ─────────────────────────────────────────────────────────
function aqDemoReset() {
  try { localStorage.removeItem(AQ_DEMO_KEY); } catch (e) {}
  location.reload();
}

function aqDemoBoot() {
  document.documentElement.classList.add('aq-demo');
  const auth = document.getElementById('auth-overlay'); if (auth) auth.style.display = 'none';
  const nameOv = document.getElementById('name-overlay'); if (nameOv) nameOv.style.display = 'none';

  me = 'You';
  db = AQ_DEMO_DB;
  Object.assign(AQ_HOST, {
    db: () => AQ_DEMO_DB,
    now: () => AqDemoTs.now(),
    fromDate: d => AqDemoTs.fromDate(d),
    deleteField: () => AQ_DEMO_DEL,
    serverTime: () => AqDemoTs.now(),
    me: () => 'You',
    people: () => ['You'],
    appName: 'Fin & Flora',
    notifyAll: () => {},
    uploadPhoto: blob => new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res({ url: r.result, path: 'demo' });
      r.onerror = () => rej(r.error);
      r.readAsDataURL(blob);
    }),
    deletePhoto: () => Promise.resolve(),
  });

  if (!AQ_DEMO.load()) _aqDemoSeed();

  const bar = document.createElement('div');
  bar.className = 'aq-demo-bar';
  bar.innerHTML = '<b>Preview</b><button type="button" onclick="aqDemoReset()" title="Put the example tanks back">Start over</button>';
  document.body.appendChild(bar);

  const greet = document.getElementById('header-greeting'); if (greet) greet.textContent = 'Fin & Flora';
  aqListenTanks();
  AQ_HOST.goTo('aquarium');
  setTimeout(() => AQ_HOST.toast('🐠 Preview: try anything, it stays on this device'), 800);
}

window.aqDemoOn = aqDemoOn;
window.aqDemoBoot = aqDemoBoot;
window.aqDemoReset = aqDemoReset;
