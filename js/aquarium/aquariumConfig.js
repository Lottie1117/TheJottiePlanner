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
// `safe` = a typical range for a tropical freshwater community tank (a general
// guide for the chart and tiles — some fish want different values).
const AQ_PARAMS = [
  { id: 'ammonia', label: 'Ammonia', unit: 'ppm', step: '0.01', safe: [0, 0.25] },
  { id: 'nitrite', label: 'Nitrite', unit: 'ppm', step: '0.01', safe: [0, 0.25] },
  { id: 'nitrate', label: 'Nitrate', unit: 'ppm', step: '1',    safe: [0, 40] },
  { id: 'ph',      label: 'pH',      unit: '',    step: '0.1',  safe: [6.5, 7.8] },
  { id: 'gh',      label: 'GH',      unit: '°dH', step: '1',    safe: [4, 12] },
  { id: 'kh',      label: 'KH',      unit: '°dH', step: '1',    safe: [3, 8] },
  { id: 'temp',    label: 'Temp',    unit: '°C',  step: '0.5',  safe: [23, 27] },
];

/** True if a reading is outside the parameter's typical safe range. */
function aqOutOfRange(param, v) {
  const n = Number(v);
  if (v == null || v === '' || isNaN(n) || !param.safe) return false;
  return n < param.safe[0] || n > param.safe[1];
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
window.aqVolumeLitres = aqVolumeLitres;
window.aqDefaultTasksMap = aqDefaultTasksMap;
