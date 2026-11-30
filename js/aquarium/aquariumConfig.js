/**
 * Aquarium — Config
 * ──────────────────
 * Static definitions only (no Firebase, no DOM). Add new default care
 * tasks or water parameters here and the rest of the module picks them up.
 *
 * Firestore layout (see aquariumState.js):
 *   aquariumTanks/{tankId}                 — tank, livestock, tasks, feeding
 *   aquariumTanks/{tankId}/waterChanges/*  — water change log
 *   aquariumTanks/{tankId}/params/*        — water parameter readings
 */

// Default maintenance tasks seeded on every new tank. `freqDays: null`
// means no schedule yet — the task can still be ticked off, but it never
// sends reminders until a frequency is set from the Maintenance tab.
// `link` ties a task to a log: logging that entry ticks the task off too.
const AQ_DEFAULT_TASKS = [
  { id: 'waterChange', icon: '💧', label: 'Water change',  link: 'waterChange' },
  { id: 'waterTest',   icon: '🧪', label: 'Test water',    link: 'params' },
  { id: 'gravel',      icon: '🧹', label: 'Gravel vacuum' },
  { id: 'glass',       icon: '🪟', label: 'Clean glass' },
  { id: 'filter',      icon: '🌀', label: 'Rinse filter media' },
  { id: 'plants',      icon: '🌿', label: 'Trim plants' },
];

// Freshwater parameters logged per reading. Order = display order.
// `scale` = the slider's full range in the Ideal ranges card. Each tank sets
// its own ideal min/max per parameter (tank.ideal) — nothing is assumed.
const AQ_PARAMS = [
  { id: 'ammonia', label: 'Ammonia', unit: 'ppm', step: '0.01', scale: [0, 1],   toxic: true },
  { id: 'nitrite', label: 'Nitrite', unit: 'ppm', step: '0.01', scale: [0, 1],   toxic: true },
  { id: 'nitrate', label: 'Nitrate', unit: 'ppm', step: '1',    scale: [0, 100] },
  { id: 'ph',      label: 'pH',      unit: '',    step: '0.1',  scale: [5, 9] },
  { id: 'gh',      label: 'GH',      unit: '°dH', step: '1',    scale: [0, 30] },
  { id: 'kh',      label: 'KH',      unit: '°dH', step: '1',    scale: [0, 20] },
  { id: 'temp',    label: 'Temp',    unit: '°C',  step: '0.5',  scale: [15, 32] },
];

// Water test nudge: a "Test" bubble appears once the last test is this old.
const AQ_TEST_EVERY_DAYS = 7;

/** The tank's ideal [min, max] for a parameter, or null if not set. */
function aqIdeal(tank, paramId) {
  const r = tank && tank.ideal && tank.ideal[paramId];
  return Array.isArray(r) && r.length === 2 ? r : null;
}

/**
 * How a reading compares with the tank's ideal range:
 *   null (no range / no value) · 'ok' · 'warn' (slightly out) · 'bad' (well out, or toxic above range)
 */
function aqParamStatus(tank, param, v) {
  const range = aqIdeal(tank, param.id);
  const n = Number(v);
  if (!range || v == null || v === '' || isNaN(n)) return null;
  const [lo, hi] = range;
  if (n >= lo && n <= hi) return 'ok';
  if (param.toxic && n > hi) return 'bad';
  const span = (hi - lo) || (param.scale[1] - param.scale[0]) * 0.1;
  const off = n < lo ? lo - n : n - hi;
  return off > span * 0.25 ? 'bad' : 'warn';
}

/** True if a reading is outside the tank's ideal range. */
function aqOutOfRange(tank, param, v) {
  const s = aqParamStatus(tank, param, v);
  return s === 'warn' || s === 'bad';
}

const AQ_DEFAULT_WC_PERCENT = 25;

/** Rectangular tank volume in litres from cm dimensions (1 L = 1000 cm³). */
function aqVolumeLitres(t) {
  const l = Number(t.lengthCm), w = Number(t.widthCm), h = Number(t.heightCm);
  if (!l || !w || !h) return 0;
  return Math.round((l * w * h) / 100) / 10; // 1 decimal place
}

function aqDefaultTasksMap() {
  const map = {};
  AQ_DEFAULT_TASKS.forEach((d, i) => {
    map[d.id] = { icon: d.icon, label: d.label, link: d.link || null, order: i,
                  freqDays: null, lastDone: null, lastDoneBy: null, remindedFor: null };
  });
  return map;
}

window.AQ_DEFAULT_TASKS = AQ_DEFAULT_TASKS;
window.AQ_PARAMS = AQ_PARAMS;
window.aqOutOfRange = aqOutOfRange;
window.aqIdeal = aqIdeal;
window.aqParamStatus = aqParamStatus;
window.AQ_TEST_EVERY_DAYS = AQ_TEST_EVERY_DAYS;
window.aqVolumeLitres = aqVolumeLitres;
window.aqDefaultTasksMap = aqDefaultTasksMap;
