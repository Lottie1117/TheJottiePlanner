/**
 * Aquarium logic tests — the numbers people rely on, no browser or database needed.
 *
 *   node --test tests/aquarium.logic.test.mjs
 *
 * Loads the real aquarium scripts into a sandbox with a stand-in AQ_HOST (the only
 * Jottie touchpoint), then checks water change advice, dosing, units, compatibility,
 * plant checks, task schedules, fast days, holiday mode and the year in review.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const DAY = 86400000;
const ts = ms => ({ toMillis: () => ms, toDate: () => new Date(ms) });

/** A fresh sandbox with the aquarium scripts loaded. */
function load() {
  const store = {}, patches = [];
  const ctx = { console, Date, Math, JSON, Number, String, Object, Array, Set, Map, Promise, isNaN, parseInt };
  ctx.window = ctx;
  vm.createContext(ctx);
  ctx.AQ_HOST = {
    db: () => null, me: () => 'Tester', now: () => ts(Date.now()), fromDate: d => ts(+d), deleteField: () => null,
    has: () => true, esc: s => String(s), toast() {}, todayKey: () => new Date().toISOString().slice(0, 10),
    local: { get: k => store[k] ?? null, set: (k, v) => { store[k] = v; } },
  };
  ctx.document = { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, visibilityState: 'visible' };
  ctx.setTimeout = setTimeout; ctx.clearInterval = clearInterval; ctx.setInterval = setInterval;
  for (const f of ['Config', 'Species', 'Habitat', 'Plants', 'Compat', 'State', 'Dosing', 'Tap', 'Cycle', 'Milestones', 'Wishlist', 'Share', 'Wrapped', 'Sitter', 'Settle', 'Courses', 'Timeline', 'Cards', 'Hardscape']) {
    vm.runInContext(fs.readFileSync(new URL(`../js/aquarium/aquarium${f}.js`, import.meta.url), 'utf8'), ctx, { filename: `aquarium${f}.js` });
  }
  // Writes are recorded instead of going to Firestore
  ctx.aqUpdateTank = (id, patch) => { patches.push({ id, patch }); return Promise.resolve(); };
  vm.runInContext('aqUpdateTank = window.aqUpdateTank', ctx);
  return { aq: ctx, store, patches };
}

const tank60 = extra => ({ id: 't1', name: 'Tank', lengthCm: 60, widthCm: 30, heightCm: 35, fish: [], plants: [], tasks: {}, ...extra });

// ── Volume and units ──────────────────────────────────────────────
test('tank volume from cm', () => {
  const { aq } = load();
  assert.equal(aq.aqVolumeLitres(tank60()), 63);
  assert.equal(aq.aqVolumeLitres({ lengthCm: 30, widthCm: 30 }), 0);
});

test('the water a tank really holds is used when set; guide sizes keep the tank size', () => {
  const { aq } = load();
  const t = tank60({ waterLitres: 52.34 });
  assert.equal(aq.aqVolumeLitres(t), 52.3);
  assert.equal(aq.aqTankSizeLitres(t), 63);
  assert.equal(aq.aqVolumeLitres(tank60({ waterLitres: 0 })), 63);
  assert.equal(aq.aqVolumeLitres(tank60({ waterLitres: '' })), 63);
});

test('units: litres/cm/°C by default, gallons/inches/°F when set', () => {
  const { aq, store } = load();
  assert.equal(aq.aqVolTxt(63), '63 L');
  assert.equal(aq.aqTempNum(25), 25);
  store['unitVol'] = 'gal'; store['unitTemp'] = 'F';
  assert.equal(aq.aqVolTxt(63), '16.6 gal');
  assert.equal(aq.aqLenNum(60), 23.6);
  assert.equal(aq.aqLenToCm(23.6), 59.9);
  assert.equal(aq.aqTempNum(25), 77);
  assert.equal(aq.aqTempToC(77), 25);
  assert.equal(aq.aqTempRangeTxt([24, 28]), '75–82°F');
  assert.equal(aq.aqMinTankTxt(54), '14 gal');
  const temp = aq.AQ_PARAMS.find(p => p.id === 'temp'), nitrate = aq.AQ_PARAMS.find(p => p.id === 'nitrate');
  assert.equal(aq.aqParamFromInput(temp, '77'), 25);       // °F typed → °C stored
  assert.equal(aq.aqParamFromInput(nitrate, '20'), 20);    // other readings unchanged
  assert.equal(aq.aqParamUnit(temp), '°F');
});

// ── Dosing ────────────────────────────────────────────────────────
test('dose scales with the water treated', () => {
  const { aq } = load();
  const prime = { amount: 5, unit: 'ml', perLitres: 200 };
  assert.equal(aq.aqDoseFor(prime, 50), 1.25);
  assert.equal(aq.aqDoseFor(prime, 200), 5);
  assert.equal(aq.aqDoseFor(prime, 0), 0);
  assert.equal(aq.aqDoseFor({ amount: 0, perLitres: 10 }, 50), 0);
});

test('doses show up to 2 decimal places for ml and g, whole drops, quarter capfuls', () => {
  const { aq } = load();
  const optimus = { amount: 2.5, unit: 'ml', perLitres: 100 };
  assert.equal(aq.aqFmtDose(aq.aqDoseFor(optimus, 10), 'ml'), '0.25 ml');    // not rounded up to 0.3
  assert.equal(aq.aqFmtDose(aq.aqDoseFor(optimus, 7), 'ml'), '0.18 ml');
  assert.equal(aq.aqFmtDose(1, 'ml'), '1 ml');
  assert.equal(aq.aqFmtDose(0.004, 'ml'), 'less than 0.01 ml');
  assert.equal(aq.aqFmtDose(0.126, 'g'), '0.13 g');
  assert.equal(aq.aqFmtDose(2.4, 'drops'), '2 drops');
  assert.equal(aq.aqFmtDose(1.3, 'capfuls'), '1¼ capfuls');
});

// ── Water change advice ───────────────────────────────────────────
const tested = (params, extra) => tank60({ ideal: { nitrate: [0, 20] }, lastParams: { at: ts(Date.now() - DAY), ...params }, ...extra });

test('water change advice: nitrate a little high → a modest change', () => {
  const { aq } = load();
  const a = aq.aqWaterChangeAdvice(tested({ nitrate: 25 }));
  assert.equal(a.percent, 30);              // 25 → 18 needs 28%, rounded up to 30
  assert.equal(a.repeat, false);
  assert.equal(a.litres, 18.9);
});

test('water change advice: very high nitrate is capped, with a repeat', () => {
  const { aq } = load();
  const a = aq.aqWaterChangeAdvice(tested({ nitrate: 80 }));
  assert.equal(a.percent, 50);
  assert.equal(a.repeat, true);
});

test('water change advice allows for nitrate in the tap water', () => {
  const { aq } = load();
  aq.AQ_STATE.tapTests = [{ at: ts(Date.now()), nitrate: 10 }];
  const a = aq.aqWaterChangeAdvice(tested({ nitrate: 25 }));
  assert.equal(a.percent, 50);              // tap at 10 means more water has to change
  assert.equal(a.tap, true);
});

test('water change advice: tap at or above the max → stuck, no %', () => {
  const { aq } = load();
  aq.AQ_STATE.tapTests = [{ at: ts(Date.now()), nitrate: 25 }];
  const a = aq.aqWaterChangeAdvice(tested({ nitrate: 30 }));
  assert.equal(a.percent, 0);
  assert.equal(a.reasons[0].stuck, true);
});

test('water change advice: any ammonia halves it, even with no ideal set', () => {
  const { aq } = load();
  const a = aq.aqWaterChangeAdvice(tank60({ lastParams: { at: ts(Date.now()), ammonia: 0.5 } }));
  assert.equal(a.percent, 50);
});

test('no advice when in range, after a newer water change, or during a fishless cycle', () => {
  const { aq } = load();
  assert.equal(aq.aqWaterChangeAdvice(tested({ nitrate: 15 })), null);
  assert.equal(aq.aqWaterChangeAdvice(tested({ nitrate: 40 }, { lastWaterChange: { at: ts(Date.now()) } })), null);
  assert.equal(aq.aqWaterChangeAdvice(tested({ nitrate: 40 }, { cycle: { startedAt: ts(Date.now() - 5 * DAY), method: 'fishless' } })), null);
});

// ── Tasks ─────────────────────────────────────────────────────────
test('task schedule status', () => {
  const { aq } = load();
  assert.equal(aq.aqTaskStatus({ freqDays: null }).state, 'unscheduled');
  assert.equal(aq.aqTaskStatus({ freqDays: 7 }).state, 'due');
  assert.equal(aq.aqTaskStatus({ freqDays: 7, lastDone: ts(Date.now() - 8 * DAY) }).state, 'due');
  assert.equal(aq.aqTaskStatus({ freqDays: 7, lastDone: ts(Date.now() - 6.5 * DAY) }).state, 'soon');
  assert.equal(aq.aqTaskStatus({ freqDays: 7, lastDone: ts(Date.now() - 2 * DAY) }).state, 'ok');
});

// ── Species and plants ────────────────────────────────────────────
test('typed names match the guide', () => {
  const { aq } = load();
  assert.equal(aq.aqMatchSpecies('Neon tetras')[0], 'Neon tetra');
  assert.equal(aq.aqMatchSpecies('black neon')[0], 'Black neon tetra');
  assert.equal(aq.aqMatchSpecies('Wonderfish'), null);
  assert.equal(aq.aqMatchPlant('java fern')[0], 'Java fern');
  assert.equal(aq.aqMatchPlant('frogbit')[0], 'Amazon frogbit');
  assert.ok(Object.keys(aq.AQ_FISH_INFO).length === aq.AQ_SPECIES.length, 'every species has fish info');
  aq.AQ_SPECIES.forEach(sp => assert.ok(aq.AQ_FISH_INFO[sp[0]], `${sp[0]} has fish info`));
});

test('every species has a natural habitat and a fun fact', () => {
  const { aq } = load();
  assert.equal(Object.keys(aq.AQ_FISH_HABITAT).length, aq.AQ_SPECIES.length);
  aq.AQ_SPECIES.forEach(sp => {
    const h = aq.aqFishHabitat(sp);
    assert.ok(h, `${sp[0]} has a habitat`);
    assert.ok(aq.AQ_FLOW[h.flow], `${sp[0]} has a known flow`);
    assert.ok(h.from && h.wild && h.fact, `${sp[0]} has region, description and fact`);
  });
});

test('suggested ranges are the overlap of every fish', () => {
  const { aq } = load();
  const s = aq.aqSuggestRanges({ fish: [{ name: 'Neon tetra', qty: 6 }, { name: 'Corydoras', qty: 6 }] });
  assert.deepEqual([...s.ranges.temp], [22, 26]);
  const clash = aq.aqSuggestRanges({ fish: [{ name: 'Goldfish', qty: 2 }, { name: 'Discus', qty: 5 }] });
  assert.ok(clash.conflicts.some(c => c.param.id === 'temp'));
});

// ── Compatibility ─────────────────────────────────────────────────
const sp = (aq, n) => aq.aqMatchSpecies(n);

test('compatibility: predators, fin-nippers, shrimp, temperatures', () => {
  const { aq } = load();
  const has = (a, b, re) => aq.aqPairIssues(sp(aq, a), sp(aq, b)).some(t => re.test(t));
  assert.ok(has('Angelfish', 'Neon tetra', /Angelfish may eat Neon tetra/));
  assert.ok(has('Tiger barb', 'Betta', /fin-nipper/));
  assert.ok(has('Betta', 'Cherry shrimp', /may eat Cherry shrimp/));
  assert.ok(has('Betta', 'Dwarf gourami', /labyrinth/));
  assert.ok(has('Goldfish', 'Discus', /different temperatures/));
  assert.equal(aq.aqPairIssues(sp(aq, 'Neon tetra'), sp(aq, 'Corydoras')).length, 0);
});

test('compatibility: group size, tank size and stable keys for hiding', () => {
  const { aq } = load();
  const issues = aq.aqCompatIssues(tank60({ fish: [{ name: 'Corydoras', qty: 4 }, { name: 'Clown loach', qty: 5 }] }));
  const g = issues.find(x => x.key === 'g:Corydoras'), t = issues.find(x => x.key === 't:Clown loach');
  assert.ok(g && /group of 6/.test(g.text));
  assert.ok(t && t.level === 'bad');
  // Keys don't change with the count, so a hidden flag stays hidden
  const again = aq.aqCompatIssues(tank60({ fish: [{ name: 'Corydoras', qty: 5 }] }));
  assert.ok(again.some(x => x.key === 'g:Corydoras'));
});

test('stocking level from adult sizes', () => {
  const { aq } = load();
  const st = aq.aqStocking(tank60({ fish: [{ name: 'Neon tetra', qty: 8 }, { name: 'Betta', qty: 1 }, { name: 'Corydoras', qty: 4 }] }));
  assert.equal(st.label, 'Fully stocked');
  assert.equal(aq.aqStocking(tank60({ fish: [{ name: 'Neon tetra', qty: 6 }] })).label, 'Lightly stocked');
  assert.equal(aq.aqStocking(tank60()), null);
});

test('plant checks: temperature, plant-eaters, CO₂ and light', () => {
  const { aq } = load();
  const plant = n => aq.aqMatchPlant(n);
  const cold = tank60({ ideal: { temp: [16, 20] }, fish: [{ name: 'Goldfish', qty: 2 }] });
  assert.ok(aq.aqPlantIssues(cold, plant('Amazon sword')).some(x => x.key === 'pl:temp:Amazon sword'));
  assert.ok(aq.aqPlantIssues(cold, plant('Amazon sword')).some(x => /Goldfish may eat/.test(x.text)));
  assert.ok(!aq.aqPlantIssues(cold, plant('Anubias nana')).some(x => /may eat/.test(x.text)), 'anubias is tough');
  const plain = tank60({ equipment: [{ type: 'light', strength: 'low' }] });
  assert.ok(aq.aqPlantIssues(plain, plant('Monte Carlo')).some(x => /needs CO₂/.test(x.text)));
  assert.ok(aq.aqPlantIssues(plain, plant('Rotala rotundifolia')).some(x => x.key === 'pl:light:Rotala rotundifolia' && x.level === 'warn'));
  assert.ok(!aq.aqPlantIssues(plain, plant('Java fern')).length);
});

// ── Fast days and holiday mode ────────────────────────────────────
test('fast days: one-off and weekly', () => {
  const { aq } = load();
  const today = aq.AQ_HOST.todayKey();
  assert.equal(aq.aqIsFastDay(tank60()), false);
  assert.equal(aq.aqIsFastDay(tank60({ fastDay: today })), true);
  assert.equal(aq.aqIsFastDay(tank60({ fastWeekday: new Date().getDay() })), true);
  assert.equal(aq.aqIsFastDay(tank60({ fastWeekday: (new Date().getDay() + 1) % 7 })), false);
});

test('holiday mode marks every scheduled task as reminded, in the server\'s key format', async () => {
  const { aq, patches } = load();
  const done = Date.now() - 3 * DAY;
  aq.AQ_STATE.tanks = [tank60({ tasks: {
    glass: { label: 'Clean glass', freqDays: 7, lastDone: ts(done) },
    filter: { label: 'Rinse filter', freqDays: 30 },
    plants: { label: 'Trim plants', freqDays: null },
  } })];
  const until = new Date(Date.now() + 5 * DAY).toISOString().slice(0, 10);
  await aq.aqStartHoliday(until);
  const p = patches[0].patch;
  assert.equal(p.awayUntil, until);
  // Same keys functions.js sendAquariumReminders compares against
  assert.equal(p['tasks.glass.remindedFor'], `${done}:7`);
  assert.equal(p['tasks.filter.remindedFor'], 'never:30');
  assert.ok(!('tasks.plants.remindedFor' in p), 'unscheduled tasks are left alone');
  assert.equal(aq.aqAway(tank60({ awayUntil: until })), until);
  assert.equal(aq.aqAway(tank60({ awayUntil: '2000-01-01' })), null);

  aq.AQ_STATE.tanks[0].awayUntil = until;
  await aq.aqEndHoliday();
  const end = patches[1].patch;
  assert.equal(end.awayUntil, null);
  assert.equal(end['tasks.glass.remindedFor'], null);
});

test('the server reminder key format still matches', () => {
  // If functions.js changes how it builds dueKey, holiday mode needs updating too
  const src = fs.readFileSync(new URL('../functions.js', import.meta.url), 'utf8');
  assert.ok(src.includes('`${task.lastDone.toMillis()}:${task.freqDays}` : `never:${task.freqDays}`'));
});

// ── Milestones and tank age ───────────────────────────────────────
test('tank age reads naturally', () => {
  const { aq } = load();
  const to = new Date(2026, 11, 8, 12);
  assert.equal(aq.aqAgeTxt(new Date(2026, 10, 26, 12), to), '12 days');
  assert.equal(aq.aqAgeTxt(new Date(2026, 6, 8, 12), to), '5 months');
  assert.equal(aq.aqAgeTxt(new Date(2025, 2, 9, 12), to), '1 year 8 months');
  assert.equal(aq.aqAgeTxt(new Date(2024, 11, 8, 12), to), '2 years');
});

test('tank start: set date, then cycle start, then when it was added', () => {
  const { aq } = load();
  const added = ts(+new Date(2025, 0, 5)), cycled = ts(+new Date(2024, 11, 1));
  assert.equal(aq._aqKey(aq.aqTankSince(tank60({ createdAt: added }))), '2025-01-05');
  assert.equal(aq._aqKey(aq.aqTankSince(tank60({ createdAt: added, cycle: { startedAt: cycled } }))), '2024-12-01');
  assert.equal(aq._aqKey(aq.aqTankSince(tank60({ createdAt: added, startedOn: '2023-06-15' }))), '2023-06-15');
  assert.equal(aq.aqTankSince(tank60()), null);
});

test('milestones at 1, 3, 6 months then yearly, with today\'s shown until closed', () => {
  const { aq, store } = load();
  const now = new Date();
  const ago = (months, years = 0) => { const d = new Date(now.getFullYear() - years, now.getMonth() - months, now.getDate(), 12); return d; };
  const tank = tank60({ startedOn: aq._aqKey(ago(0, 1)),
    fish: [{ name: 'Betta', qty: 1, nick: 'Bubbles', since: ts(+ago(3)) }, { name: 'Neon Tetra', qty: 6, since: ts(+ago(2)) }] });
  const ms = aq.aqMilestones(tank).map(m => m.text);
  assert.ok(ms.includes('Tank is 1 year old'));
  assert.ok(ms.includes('Tank is 6 months old'));
  assert.ok(ms.includes('Bubbles has been with you 3 months'));
  assert.ok(ms.includes('Your 6 Neon Tetra have been with you 1 month'));
  assert.ok(!ms.some(t => t.includes('2 years')));
  const today = [...aq.aqTodaysMilestones(tank).map(m => m.text)].sort();
  assert.deepEqual(today, ['Bubbles has been with you 3 months', 'Tank is 1 year old']);
  // Closing one hides it on this device
  const key = aq.aqTodaysMilestones(tank).find(m => m.text.startsWith('Bubbles')).key;
  store['ms:t1:' + key] = 'seen';
  assert.deepEqual([...aq.aqTodaysMilestones(tank).map(m => m.text)], ['Tank is 1 year old']);
});

test('a month on from the 31st lands on the last day of a short month', () => {
  const { aq } = load();
  const now = new Date();
  // started on 31 Jan two years ago → its 1-month milestone is 28/29 Feb
  const tank = tank60({ startedOn: `${now.getFullYear() - 2}-01-31` });
  const m1 = aq.aqMilestones(tank).find(m => m.text === 'Tank is 1 month old');
  assert.equal(m1.date.getMonth(), 1);
  assert.ok(m1.date.getDate() >= 28);
});

// ── Quarantine ────────────────────────────────────────────────────
test('quarantine counts days from arrival in the tank, then says done', () => {
  const { aq } = load();
  const now = Date.now();
  const qt = tank60({ quarantine: true, qtDays: 21 });
  assert.equal(aq.aqQtStatus(tank60(), { since: ts(now) }), null);                    // not a quarantine tank
  assert.deepEqual({ ...aq.aqQtStatus(qt, { since: ts(now) }) }, { day: 1, of: 21, done: false });
  assert.equal(aq.aqQtStatus(qt, { since: ts(now - 60 * DAY), arrived: ts(now - 9 * DAY) }).day, 10);
  assert.equal(aq.aqQtStatus(qt, { arrived: ts(now - 21 * DAY) }).done, true);
  assert.equal(aq.aqQtDays(tank60({ quarantine: true })), 28);
});

// ── Adaptive test reminder ────────────────────────────────────────
test('test reminder comes sooner when the water is off, back to weekly when fine', () => {
  const { aq } = load();
  const ideal = { ammonia: [0, 0], nitrite: [0, 0], nitrate: [0, 20], ph: [6.5, 7.5] };
  const at = ts(Date.now());
  assert.deepEqual({ ...aq.aqTestPlan(tank60({ ideal, lastParams: { at, nitrate: 10, ph: 7 } })) }, { days: 7, reason: '' });
  assert.deepEqual({ ...aq.aqTestPlan(tank60({ ideal, lastParams: { at, ammonia: 0.25, nitrate: 10 } })) }, { days: 2, reason: 'Ammonia was up last time' });
  assert.deepEqual({ ...aq.aqTestPlan(tank60({ ideal, lastParams: { at, nitrate: 40 } })) }, { days: 3, reason: 'Nitrate was high last time' });
  assert.deepEqual({ ...aq.aqTestPlan(tank60({ ideal, lastParams: { at, ph: 6 } })) }, { days: 3, reason: 'pH was low last time' });
  assert.equal(aq.aqTestPlan(tank60({ ideal, lastParams: { at, nitrate: 15, rising: ['nitrate'] } })).days, 4);
  assert.equal(aq.aqTestPlan(tank60({ ideal, adaptiveTest: false, lastParams: { at, nitrate: 40 } })).days, 7);
});

test('nitrate rising three tests running', () => {
  const { aq } = load();
  assert.deepEqual([...aq.aqRisingParams([{ nitrate: 20 }, { nitrate: 15 }, { nitrate: 10 }])], ['nitrate']);
  assert.deepEqual([...aq.aqRisingParams([{ nitrate: 20 }, { nitrate: 20 }, { nitrate: 10 }])], []);
  assert.deepEqual([...aq.aqRisingParams([{ nitrate: 20 }, { nitrate: 15 }])], []);
  assert.deepEqual([...aq.aqRisingParams([{ nitrate: 20 }, {}, { nitrate: 10 }])], []);
});

test('the scheduled test task follows the plan and goes back afterwards', async () => {
  const { aq, patches } = load();
  const ideal = { nitrate: [0, 20] };
  const tank = tank60({ ideal, lastParams: { at: ts(Date.now()), nitrate: 40 }, tasks: { test: { label: 'Test', link: 'params', freqDays: 7 } } });
  aq.AQ_STATE.tanks = [tank];
  await aq._aqAdaptTestTask('t1');
  assert.deepEqual({ ...patches.at(-1).patch }, { 'tasks.test.freqDays': 3, 'tasks.test.baseFreq': 7 });
  tank.tasks.test = { ...tank.tasks.test, freqDays: 3, baseFreq: 7 };
  tank.lastParams = { at: ts(Date.now()), nitrate: 10 };
  await aq._aqAdaptTestTask('t1');
  assert.equal(patches.at(-1).patch['tasks.test.freqDays'], 7);
  assert.ok('tasks.test.baseFreq' in patches.at(-1).patch);
});

// ── Export ────────────────────────────────────────────────────────
test('history export: one row per entry, newest first, readings in columns, safe CSV', () => {
  const { aq } = load();
  const at = (d, h = 9) => ts(+new Date(2026, 10, d, h, 5));
  const tank = tank60({ fish: [{ name: 'Betta', qty: 1, nick: 'Bubbles', since: at(1), notes: 'Loves, "flaring"' }] });
  const rows = aq.aqHistoryRows(tank, {
    waterChanges: [{ at: at(5), percent: 25, litres: 15, notes: 'Gravel too', by: 'Lottie' }],
    params: [{ at: at(4), ammonia: 0, nitrate: 20, ph: 7.2, temp: 25 }],
    doses: [{ at: at(5, 10), name: 'Easy Green', amount: 0.25, unit: 'ml', litres: 15 }],
    activity: [{ at: at(6), kind: 'feed', foods: ['Flakes', 'Bloodworms'] }],
    glimmers: [], });
  const head = [...rows[0]];
  assert.deepEqual(head.slice(0, 4), ['Date', 'Time', 'Type', 'What']);
  assert.deepEqual([...rows.slice(1).map(r => r[2])], ['Feed', 'Dose', 'Water change', 'Water test', 'Joined']);
  const test = rows.find(r => r[2] === 'Water test');
  assert.equal(String(test[head.indexOf('Nitrate (ppm)')]), '20');
  assert.equal(String(test[head.indexOf('Ammonia (ppm)')]), '0');
  assert.equal(rows.find(r => r[2] === 'Dose')[head.indexOf('Amount')], '0.25 ml for 15 L');
  assert.equal(rows[1][0], '2026-11-06');
  const csv = aq.aqRowsToCsv(rows);
  assert.ok(csv.includes('"Loves, ""flaring"""'));
  assert.ok(csv.startsWith('﻿Date,Time,'));
});

// ── Tank Wrapped ──────────────────────────────────────────────────
test('tank wrapped: counts a year of logs, streak, bathtubs, in-range share', () => {
  const { aq } = load();
  const day = (m, d) => ts(+new Date(2026, m, d, 10));
  const tank = tank60({ ideal: { nitrate: [0, 20] },
    fish: [{ name: 'Neon tetra', qty: 6, since: day(3, 2) }, { name: 'Betta', qty: 1, nick: 'Bubbles', since: ts(+new Date(2025, 5, 1)) }] });
  const s = aq.aqWrappedStats(tank, {
    // weekly water changes for 4 weeks in a row in March, one in June, one the year before (ignored)
    waterChanges: [day(2, 2), day(2, 9), day(2, 16), day(2, 23), day(5, 1)].map(at => ({ at, percent: 25, litres: 15 }))
      .concat([{ at: ts(+new Date(2025, 11, 30)), percent: 50, litres: 30 }, { at: day(6, 1), percent: 50 }]),
    params: [{ at: day(2, 3), nitrate: 10 }, { at: day(4, 3), nitrate: 40 }, { at: day(4, 4), ph: 7 }],
    activity: [{ at: day(2, 1), kind: 'feed' }, { at: day(2, 2), kind: 'feed' }, { at: day(2, 5), kind: 'task', label: 'Clean glass' },
               { at: day(3, 5), kind: 'task', label: 'Clean glass' }, { at: day(3, 6), kind: 'task', label: 'Rinse filter media' }],
    doses: [], glimmers: [{ at: day(7, 7) }] }, 2026);
  assert.equal(s.waterChanges, 6);
  assert.equal(s.litres, 15 * 5 + 32);          // the one without litres uses half of the 63 L tank
  assert.equal(s.streak, 4);
  assert.equal(s.feeds, 2);
  assert.equal(s.tests, 3);
  assert.equal(s.inRange, 50);                   // the pH-only test has no range set, so isn't judged
  assert.equal(s.tasks, 3);
  assert.equal(s.topTask, 'Clean glass');
  assert.equal(s.newFish, 6);                    // Bubbles joined the year before
  assert.equal(s.busiestMonth, 'March');
  const tiles = aq.aqWrappedTiles(s);
  assert.equal(tiles[0][0], '💧');
  assert.ok(tiles.length <= 8);
  assert.equal(aq.aqWrappedYear(new Date(2027, 0, 10)), 2026);
  assert.equal(aq.aqWrappedYear(new Date(2026, 11, 8)), 2026);
});

// ── Marimo ────────────────────────────────────────────────────────
test('marimo: adding a moss ball adds a roll task once', () => {
  const { aq } = load();
  const tank = tank60({ tasks: { glass: { order: 0 } } });
  const patch = aq.aqMarimoTaskPatch(tank, [{ name: 'Moss ball', qty: 2 }]);
  assert.equal(patch['tasks.marimo'].label, 'Roll moss balls');
  assert.equal(patch['tasks.marimo'].freqDays, 14);
  assert.equal(patch.marimoTask, true);
  assert.deepEqual({ ...aq.aqMarimoTaskPatch({ ...tank, marimoTask: true }, [{ name: 'Marimo' }]) }, {});   // removed later: stays gone
  assert.deepEqual({ ...aq.aqMarimoTaskPatch(tank, [{ name: 'Java fern' }]) }, {});
});

test('settling in: suggests the gentlest routine any arrival needs', () => {
  const { aq } = load();
  assert.equal(aq.aqSettleRoutineFor('Neon tetra'), 'fish');
  assert.equal(aq.aqSettleRoutineFor('Otocinclus'), 'sensitive');
  assert.equal(aq.aqSettleRoutineFor('Nerite snail'), 'sensitive');
  assert.equal(aq.aqSettleRoutineFor('Cherry shrimp'), 'shrimp');
  assert.equal(aq.aqSettleRoutineFor('Amano shrimp'), 'shrimp');
  assert.equal(aq.aqSettleRoutineFor('Crystal red shrimp'), 'caridina');
  assert.equal(aq.aqSettleRoutineFor('Taiwan bee shrimp'), 'caridina');
  assert.equal(aq.aqSettleSuggest(['Neon tetra', 'Cherry shrimp']), 'shrimp');
  assert.equal(aq.aqSettleSuggest([]), null);
  // minutes count repeats: the "most fish" routine is a 15 min float + 4 × 5 min
  assert.equal(aq.aqSettleMinutes(aq.AQ_SETTLE_ROUTINES.find(r => r.id === 'fish').steps), 35);
  assert.equal(aq.aqSettleTimeTxt(170), '2 h 50 min');
});

test('treatment course: progress counts doses since it started', () => {
  const { aq } = load();
  const now = Date.now();
  const course = { productId: 'm1', startedAt: ts(now - 5 * DAY), doses: 3, every: 2 };
  const dose = (id, daysAgo, productId = 'm1') => ({ id, productId, at: ts(now - daysAgo * DAY) });
  let p = aq.aqCourseProgress(course, []);
  assert.deepEqual([p.given, p.total, p.done], [0, 3, false]);
  assert.ok(p.nextAt <= Date.now());                        // first dose due now
  // newest first, as the log comes; a dose before the course and another product don't count
  p = aq.aqCourseProgress(course, [dose('b', 1), dose('x', 1, 'other'), dose('a', 3), dose('old', 9)]);
  assert.deepEqual([p.given, p.done], [2, false]);
  assert.equal(Math.round((p.nextAt - now) / DAY), 1);     // last dose a day ago, every 2 days
  p = aq.aqCourseProgress(course, [dose('c', 0), dose('b', 1), dose('a', 3)]);
  assert.deepEqual([p.given, p.done, p.nextAt], [3, true, null]);
});

test('treatment course: each dose can have its own amount', () => {
  const { aq } = load();
  const now = Date.now();
  const product = { id: 'm1', name: 'Med', amount: 5, unit: 'ml', perLitres: 50 };
  const dose = (id, daysAgo) => ({ id, productId: 'm1', at: ts(now - daysAgo * DAY) });
  const course = { startedAt: ts(now - 5 * DAY), doses: 3, every: 2, amounts: [10, 5, 5] };
  const tank = tank60({ courses: { m1: course } });
  assert.equal(aq.aqCourseAmount(course, product, 0), 10);
  assert.equal(aq.aqCourseAmount(course, product, 7), 5);           // missing → label amount
  let r = aq.aqCourseDoseProduct(tank, product, []);
  assert.equal(r.product.amount, 10);
  assert.equal(r.course.n, 1);
  assert.equal(aq.aqDoseFor(r.product, 25), 5);                     // 10 ml per 50 L, for 25 L
  r = aq.aqCourseDoseProduct(tank, product, [dose('a', 3)]);
  assert.equal(r.product.amount, 5);
  assert.equal(r.course.n, 2);
  // finished, or the same amount every time: the label as it is
  assert.equal(aq.aqCourseDoseProduct(tank, product, [dose('c', 0), dose('b', 1), dose('a', 3)]).course, null);
  const same = tank60({ courses: { m1: { ...course, amounts: null } } });
  assert.equal(aq.aqCourseDoseProduct(same, product, []).product, product);
});

test('tank timeline: corners square up, photos cross-fade', () => {
  const { aq } = load();
  // a photo where the tank front is a skewed quad → the stage rectangle
  const src = [[120, 80], [1050, 130], [1010, 700], [150, 660]], dst = [[0, 0], [600, 0], [600, 350], [0, 350]];
  const h = aq.aqHomography(src, dst);
  src.forEach((p, i) => { const q = aq.aqHomApply(h, p); assert.ok(Math.abs(q[0] - dst[i][0]) < 1e-6 && Math.abs(q[1] - dst[i][1]) < 1e-6); });
  assert.match(aq.aqHomCss(h), /^matrix3d\(([-\d.e]+,){15}[-\d.e]+\)$/);
  // aspect from the tank's own measurements
  assert.equal(aq.aqTlAspect({ lengthCm: 60, heightCm: 30 }), 2);
  // slider at 1.25 of 4 photos: photo 1 full, photo 2 a quarter in
  assert.equal(aq.aqTlOpacities(4, 1.25).join(), '0,1,0.25,0');
  assert.equal(aq.aqTlOpacities(3, 2).join(), '0,0,1');
  // corners in order (clockwise from top left) are fine; crossed or flat ones aren't
  const c = (...xy) => xy.map(([x, y]) => ({ x, y }));
  assert.ok(aq.aqTlCornersOk(c([0.1, 0.1], [0.9, 0.12], [0.88, 0.9], [0.12, 0.88])));
  assert.ok(!aq.aqTlCornersOk(c([0.9, 0.1], [0.1, 0.1], [0.1, 0.9], [0.9, 0.9])));   // mirrored
  assert.ok(!aq.aqTlCornersOk(c([0.1, 0.1], [0.9, 0.9], [0.9, 0.1], [0.1, 0.9])));   // crossed
  assert.ok(!aq.aqTlCornersOk(c([0.1, 0.5], [0.9, 0.5], [0.9, 0.51], [0.1, 0.51]))); // squashed
});

test('plant guide: every plant has colour, location and growth, and filters combine', () => {
  const { aq } = load();
  const P = n => aq.AQ_PLANTS.find(p => p[0] === n);
  for (const [name, , i] of aq.AQ_PLANTS) {
    assert.ok(aq.aqPlantColours(i).length && aq.aqPlantColours(i).every(c => aq.AQ_PLANT_COLOUR[c]), name + ' colour');
    assert.ok(aq.aqPlantZones(i).every(z => aq.AQ_PLANT_ZONE[z]), name + ' zones');
    assert.ok(aq.AQ_PLANT_GROWTH[i.growth], name + ' growth');
  }
  assert.equal(aq.aqPlantZones(P('Monte Carlo')[2]).join(), 'foreground,carpet');
  assert.equal(aq.aqPlantZones(P('Java fern')[2]).join(), 'midground,background');   // tied on, used mid/back
  assert.equal(aq.aqPlantMethod(P('Java fern')[2]), 'attach');
  assert.equal(aq.aqPlantMethod(P('Tiger lotus')[2]), 'bulb');
  const f = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, new Set(v)]));
  const names = filters => aq.AQ_PLANTS.filter(p => aq.aqPlantMatches(p[2], filters)).map(p => p[0]);
  // within a group: any; across groups: all
  const red = names(f({ colour: ['red'] }));
  assert.ok(red.includes('Alternanthera reineckii') && red.includes('Red root floater') && !red.includes('Java fern'));
  assert.deepEqual(names(f({ colour: ['red'], zone: ['floating'] })).join(), 'Red root floater');
  const carpets = names(f({ zone: ['carpet'], co2: ['no'] }));
  assert.ok(carpets.includes('Dwarf sagittaria') && !carpets.includes('Monte Carlo'));
  assert.equal(names({}).length, aq.AQ_PLANTS.length);
  // grouping keeps the group's order and drops empty groups
  const g = aq.aqPlantGroupBy(aq.AQ_PLANTS, 'growth');
  assert.equal(g.map(x => x[0]).join(), 'Slow,Medium,Fast');
  assert.equal(g.reduce((n, x) => n + x[1].length, 0), aq.AQ_PLANTS.length);
});

test('fresh start: restarts the test timer but never counts as a test', () => {
  const { aq } = load();
  const now = Date.now();
  const tank = tank60({ lastParams: { at: ts(now - 40 * DAY), ph: 7 },
    tasks: { test: { label: 'Water test', link: 'params', freqDays: 7, lastDone: ts(now - 40 * DAY) } } });
  assert.ok(aq.aqTestDue(tank));
  tank.tasks.test = { ...tank.tasks.test, lastDone: ts(now), lastDoneBy: 'fresh' };
  assert.ok(!aq.aqTestDue(tank));                                   // timer starts again from today
  assert.equal(aq.aqLastTestAt(tank), now - 40 * DAY);              // …but the last real test is still 40 days ago
});

test('foods are one list shared by every tank', () => {
  const { aq } = load();
  aq.AQ_STATE.tanks = [tank60({ id: 'a', foods: ['Flakes', 'Bloodworms'], foodOpened: { Flakes: '2026-01-01' } }),
    tank60({ id: 'b', foods: ['flakes', 'Pellets'], foodOpened: { Flakes: '2026-03-01' }, foodNudge: false })];
  assert.equal(aq.aqFoods().join('|'), 'Flakes|Bloodworms|Pellets');     // no duplicates, whatever the case
  assert.equal(aq.aqFoodOpenedMap().Flakes, '2026-03-01');               // the newest opened date wins
  assert.equal(aq.aqFoodNudgeOn(), false);
  aq.AQ_STATE.tanks = [];
});

test('fish-sitter sheet: feeding from your own logged feeds, quick looks from your equipment', () => {
  const { aq } = load();
  aq.aqTankIcon = t => t.icon || '🐠';   // from the page script, not loaded here
  const ago = d => new Date(Date.now() - d * 86400000);
  const feeds = [
    { kind: 'feed', at: ago(3), foods: ['Flakes'] }, { kind: 'feed', at: ago(2), foods: ['Bloodworms'] },
    { kind: 'feed', at: ago(1), foods: ['Flakes'] }, { kind: 'feed', at: ago(30), foods: ['Algae wafers'] },   // too long ago
  ];
  const tank = tank60({ name: 'Den', feedPerDay: 1, fastWeekday: 0, foods: ['Flakes', 'Bloodworms', 'Algae wafers'],
    fish: [{ name: 'Neon tetra', qty: 6, names: ['Zip'] }, { name: 'Corydoras', qty: 1, nick: 'Captain' }],
    equipment: [{ type: 'filter' }, { type: 'thermo' }], ideal: { temp: [24, 27] },
    tasks: { glass: { label: 'Clean glass', icon: '🪟', freqDays: 7, order: 0 }, gravel: { label: 'Gravel vacuum', freqDays: 14, order: 1 } },
    sitter: { amount: 'one pinch', jobs: ['glass'], checksOff: ['lid'], from: '2026-12-12', to: '2026-12-14',
      notes: 'Food is in the cupboard\n\nThank you', contactName: 'Sam', contactPhone: '0123' } });
  assert.deepEqual([...aq.aqSitterDays('2026-12-12', '2026-12-14')], ['2026-12-12', '2026-12-13', '2026-12-14']);
  assert.deepEqual([...aq.aqSitterRotation(tank, feeds).rotation.map(r => r.join('+'))], ['Flakes', 'Bloodworms']);
  const text = aq.aqSitterText([tank], { [tank.id]: feeds });
  assert.match(text, /Fish-sitter notes · Sat 12 Dec – Mon 14 Dec/);
  assert.match(text, /• Once a day, as below/);
  assert.match(text, /Sat 12: Flakes\n.*Sun 13: No food \(fast day\)\n.*Mon 14: Bloodworms/);
  assert.doesNotMatch(text, /Algae wafers/);
  assert.match(text, /Amount: one pinch/);
  assert.match(text, /Water is flowing out of the filter/);
  assert.match(text, /The thermometer reads 24–27°C/);
  assert.doesNotMatch(text, /lid/i, 'unticked check left off');
  assert.doesNotMatch(text, /Bubbles are coming/, 'no air pump, no check for it');
  assert.match(text, /Call me if…\n• The temperature is outside the range on this sheet/);
  assert.match(text, /☎️ Sam · 0123/);
  assert.match(text, /Clean glass \(every 7 days\)/);
  assert.doesNotMatch(text, /Gravel vacuum/);
  assert.doesNotMatch(text, /Captain/, 'who lives here is an optional extra');
  assert.match(text, /• Food is in the cupboard\n• Thank you/);
  // One food: a single line, no day-by-day
  const plain = aq.aqSitterFeeding(tank60({ foods: ['Flakes'] }), aq.aqSitterDays('2026-12-14', '2026-12-18'), 'same', []);
  assert.equal(plain.lines[0], 'Once a day: Flakes');
  assert.equal(plain.grid, null);
  // Every other day
  const alt = aq.aqSitterFeedPlan(tank60({ foods: ['Flakes'] }), aq.aqSitterDays('2026-12-14', '2026-12-17'), 'alt', []);
  assert.deepEqual([...alt.map(c => c.text)], ['Flakes', 'No food today', 'Flakes', 'No food today']);
  // Pill box: frozen food can't go in
  const box = aq.aqSitterFeedPlan(tank60({ foods: ['Flakes', 'Frozen bloodworms'] }), aq.aqSitterDays('2026-12-14', '2026-12-15'), 'box',
    [{ kind: 'feed', at: ago(1), foods: ['Flakes', 'Frozen bloodworms'] }]);
  assert.deepEqual([...box.map(c => c.box)], ['Flakes', 'Flakes']);
});

test('fish-sitter sheet: several tanks, each with its own part, notes and contact once', () => {
  const { aq } = load();
  aq.aqTankIcon = t => t.icon || '🐠';
  const a = tank60({ id: 'a', name: 'Den', icon: '🌿', feedPerDay: 2, foods: ['Flakes'], fish: [{ name: 'Guppy', qty: 3 }],
    sitter: { notes: 'Food is in the cupboard', contactName: 'Sam' } });
  const b = tank60({ id: 'b', name: 'Cube', icon: '🐟', feedPerDay: 1, foods: ['Flakes'], fish: [{ name: 'Betta', qty: 1, nick: 'Bubbles' }],
    sitter: { amount: 'three pellets', fish: true } });
  const text = aq.aqSitterText([a, b]);
  assert.match(text, /^🌿 Den  🐟 Cube — Fish-sitter notes/);
  assert.match(text, /━━ 🌿 Den ━━\n\n🍤 Feeding\n• Twice a day: Flakes/);
  assert.match(text, /━━ 🐟 Cube ━━\n\n🍤 Feeding\n• Once a day: Flakes\n• Amount: three pellets/);
  assert.match(text, /Bubbles \(Betta\)/);
  assert.equal(text.match(/Food is in the cupboard/g).length, 1, 'notes once for the whole sheet');
  assert.ok(text.indexOf('Food is in the cupboard') > text.indexOf('Cube'), 'shared notes come after every tank');
  // one tank: no tank headings
  assert.doesNotMatch(aq.aqSitterText([b]), /━━/);
});

test('supplies: foods and products used in all tanks or only picked ones', () => {
  const { aq } = load();
  const all = ['a', 'b', 'c'];
  assert.deepEqual([...aq.aqToggleTankIn(null, 'b', all)], ['b'], 'from All tanks, a chip picks just that tank');
  assert.deepEqual([...aq.aqToggleTankIn(['b'], 'a', all)], ['b', 'a']);
  assert.equal(aq.aqToggleTankIn(['b'], 'b', all), null, 'none left = all tanks');
  assert.equal(aq.aqToggleTankIn(['a', 'b'], 'c', all), null, 'every tank picked = all tanks');
  assert.equal(aq.aqToggleTankIn(['a'], 'all', all), null);
  assert.deepEqual([...aq.aqToggleTankIn(['gone', 'a'], 'b', all)], ['a', 'b'], 'deleted tanks drop out');
  const a = tank60({ id: 'a', foods: ['Flakes', 'Betta pellets', 'Algae wafers'], foodTanks: { 'Betta pellets': ['b'], 'Algae wafers': ['a'] } });
  const b = tank60({ id: 'b', foods: ['Flakes', 'Betta pellets', 'Algae wafers'], foodTanks: { 'Betta pellets': ['b'], 'Algae wafers': ['a'] } });
  aq.AQ_STATE.tanks = [a, b];
  assert.deepEqual([...aq.aqFoods()], ['Flakes', 'Betta pellets', 'Algae wafers'], 'no tank: every food');
  assert.deepEqual([...aq.aqFoods(a)], ['Flakes', 'Algae wafers']);
  assert.deepEqual([...aq.aqFoods(b)], ['Flakes', 'Betta pellets']);
  assert.ok(aq.aqUsedIn(undefined, a) && aq.aqUsedIn(null, b) && !aq.aqUsedIn(['a'], b));
  if (aq.aqProductsFor) {
    aq.AQ_STATE.products = [{ id: 'p1', name: 'Prime' }, { id: 'p2', name: 'Plant food', tankIds: ['a'] }];
    assert.deepEqual([...aq.aqProductsFor(b).map(p => p.name)], ['Prime']);
    assert.deepEqual([...aq.aqProductsFor(a).map(p => p.name)], ['Prime', 'Plant food']);
  }
});

test('supplies: food types and how much per feed reach the sitter sheet', () => {
  const { aq } = load();
  aq.aqTankIcon = t => t.icon || '🐠';
  const info = { 'Betta pellets': { type: 'dry', amount: { b: '3 pellets' } }, 'Mystery mix': { type: 'live' } };
  const a = tank60({ id: 'a', foods: ['Flakes', 'Frozen bloodworms', 'Betta pellets', 'Live daphnia', 'Mystery mix'], foodInfo: info });
  const b = tank60({ id: 'b', foods: ['Flakes', 'Frozen bloodworms', 'Betta pellets', 'Live daphnia', 'Mystery mix'], foodInfo: info });
  aq.AQ_STATE.tanks = [a, b];
  assert.equal(aq.aqFoodType('Flakes'), 'dry');
  assert.equal(aq.aqFoodType('Frozen bloodworms'), 'fresh', 'guessed from the name');
  assert.equal(aq.aqFoodType('Live daphnia'), 'live');
  assert.equal(aq.aqFoodType('Mystery mix'), 'live', 'saved type wins');
  assert.equal(aq.aqFoodAmount('Betta pellets', b), '3 pellets');
  assert.equal(aq.aqFoodAmount('Betta pellets', a), '', 'amounts are per tank');
  const cube = tank60({ id: 'b', foods: ['Betta pellets'], foodInfo: info });
  aq.AQ_STATE.tanks = [cube];
  const f = aq.aqSitterFeeding(cube, aq.aqSitterDays('2026-12-14', '2026-12-15'), 'same', []);
  assert.equal(f.lines[0], 'Once a day: Betta pellets (3 pellets)');
  // Holiday with no one feeding them: those days count as fast days
  const away = tank60({ awayUntil: '2999-01-01', holidayFeeding: 'fast' });
  assert.equal(aq.aqIsFastDay(away), true);
  assert.equal(aq.aqIsFastDay(tank60({ awayUntil: '2999-01-01', holidayFeeding: 'sitter' })), false);
});

test('supplies: use-by dates stay quiet until the last month', () => {
  const { aq } = load();
  const today = '2026-12-11';
  assert.equal(aq.aqUseBy({ opened: '2026-01-01' }, today), null, 'an opened date alone never nags');
  assert.equal(aq.aqAddMonthsKey('2026-08-31', 6), '2027-02-28', 'month ends are kept in range');
  const far = aq.aqUseBy({ opened: '2026-10-01', useWithin: 6 }, today);
  assert.equal(far.by, '2027-04-01'); assert.equal(far.soon, false); assert.equal(far.past, false);
  const soon = aq.aqUseBy({ opened: '2026-06-20', useWithin: 6 }, today);
  assert.equal(soon.by, '2026-12-20'); assert.equal(soon.soon, true);
  const both = aq.aqUseBy({ opened: '2026-06-20', useWithin: 6, bestBefore: '2026-12-01' }, today);
  assert.equal(both.by, '2026-12-01', 'the earlier date wins'); assert.equal(both.past, true); assert.equal(both.fromOpened, false);
  assert.equal(aq.aqUseBy({ bestBefore: '2027-01-11' }, today).soon, true, 'a month before counts');
  assert.equal(aq.aqUseBy({ bestBefore: '2027-01-12' }, today).soon, false);
  aq.AQ_STATE.tanks = [tank60({ foods: ['Flakes', 'Pellets'], foodOpened: { Flakes: '2026-06-20', Pellets: '2026-06-20' }, foodInfo: { Flakes: { useWithin: 6 } } })];
  aq.AQ_STATE.products = [{ id: 'p', name: 'Prime', bestBefore: '2026-12-30' }, { id: 'q', name: 'Ferts' }];
  assert.deepEqual([...aq.aqToTopUp(today)], ['Flakes', 'Prime']);
});

test('sitter sheet: change one day, and a simple pill box', () => {
  const { aq } = load();
  aq.aqTankIcon = t => t.icon || '🐠';
  const days = aq.aqSitterDays('2026-12-14', '2026-12-16');
  const info = { Flakes: { amount: { t: 'a pinch' } } };
  const t = tank60({ id: 't', feedPerDay: 2, foods: ['Flakes', 'Bloodworms'], foodInfo: info, sitter: { dayEdits: { same: {
    '2026-12-15': { feeds: [{ label: 'Morning', foods: ['Flakes'], amt: { Flakes: 'two pinches' } }, { label: 'Evening', foods: [], amt: {} }] },
    '2026-12-16': { text: 'Just one bloodworm cube' } } } } });
  aq.AQ_STATE.tanks = [t];
  const cells = aq.aqSitterFeedPlan(t, days, 'same', []);
  assert.equal(cells[0].text, 'Morning: Flakes (a pinch)\nEvening: Bloodworms', 'recommended: usual amount from Supplies');
  assert.equal(cells[1].text, 'Morning: Flakes (two pinches)\nEvening: No food', 'your own amount wins for that day');
  assert.equal(cells[2].text, 'Just one bloodworm cube');
  assert.ok(cells[1].edited && cells[2].edited && !cells[0].edited);
  const rows = aq.aqSitterDayRows(t, cells[0], 'same');
  assert.deepEqual([...rows.map(r => r.label)], ['Morning', 'Evening'], 'each feed on its own row');
  const f = aq.aqSitterFeeding(t, days, 'same', []);
  assert.equal(f.edited, true); assert.equal(f.lines[0], 'Twice a day, as below'); assert.equal(f.grid.length, 3);
  assert.equal(aq.aqSitterFeeding(t, days, 'alt', []).edited, undefined, 'changes are kept for the routine they were made in');
  const box = aq.aqSitterFeeding(tank60({ foods: ['Flakes'] }), days, 'box', []);
  assert.equal(box.lines[0], 'Once a day: open the compartment for that day and tip it into the tank');
  assert.equal(box.grid, null);
});

test('sitter sheet: kept until its last day, then offered again', () => {
  const { aq } = load();
  const sit = (to, made) => ({ made, from: '2026-12-01', to });
  const a = tank60({ id: 'a', sitter: sit('2026-12-16', '2026-12-10') }), b = tank60({ id: 'b', sitter: sit('2026-12-16', '2026-12-10') });
  const c = tank60({ id: 'c', sitter: sit('2026-11-02', '2026-10-28') }), d = tank60({ id: 'd', sitter: { from: '2026-12-01', to: '2026-12-30' } });
  aq.AQ_STATE.tanks = [a, b, c, d];
  const now = aq.aqSitterSaved(null, '2026-12-11');
  assert.deepEqual([...now.ids], ['a', 'b'], 'the latest sheet, with every tank on it');
  assert.equal(now.current, true);
  assert.equal(aq.aqSitterSaved(null, '2026-12-17').current, false, 'after the last day: offered as last time');
  assert.deepEqual([...aq.aqSitterSaved(['c'], '2026-12-11').ids], ['c'], 'from inside a tank: that tank\'s sheet');
  assert.equal(aq.aqSitterSaved(['d'], '2026-12-11'), null, 'never previewed: not saved');
});

test('friendly "ago": days, then weeks, then months', () => {
  const { aq } = load();
  const ago = d => ({ toDate: () => { const x = new Date(); x.setDate(x.getDate() - d); return x; } });
  assert.equal(aq.aqAgo(ago(0)), 'today');
  assert.equal(aq.aqAgo(ago(1)), 'yesterday');
  assert.equal(aq.aqAgo(ago(5)), '5 days ago');
  assert.equal(aq.aqAgo(ago(15)), '2 weeks ago');
  assert.equal(aq.aqAgo(ago(32)), '5 weeks ago');
  assert.equal(aq.aqAgo(ago(70)), '2 months ago');
  assert.equal(aq.aqAgo(ago(31 * 3)), '3 months ago');
});

// ── Fin cards ─────────────────────────────────────────────────────
test('care days add up once a day and never reset', async () => {
  const { aq, patches } = load();
  const tank = tank60({ fish: [{ name: 'Neon tetra', qty: 1 }] });
  aq.AQ_STATE.tanks = [tank];
  await aq.aqNoteCareDay('t1');
  await aq.aqNoteCareDay('t1');
  assert.equal(aq.aqCareDays(tank), 1);
  assert.equal(patches.filter(p => p.patch.care).length, 1, 'only one write per day');
  tank.care = { days: 6, last: '2000-01-01' };
  await aq.aqNoteCareDay('t1');
  assert.equal(aq.aqCareDays(tank), 7);
  assert.equal(aq.aqGiftsEarned(tank), 2, 'first gift straight away, then every 7 care days');
});

test('card subjects: named fish one by one, then the rest of the group', () => {
  const { aq } = load();
  const s = aq.aqCardSubjects({ fish: [
    { name: 'Neon tetras', qty: 6, names: ['Zip', 'Zap'], nick: 'The Squad' },
    { name: 'Betta', qty: 1, nick: 'Pebbles', notes: 'Flares at his reflection every morning.' },
    { name: 'Corydoras', qty: 4 },
  ] });
  assert.deepEqual(JSON.parse(JSON.stringify(s.map(x => [x.species, x.name, x.group]))), [
    ['Neon tetra', 'Zip', 0], ['Neon tetra', 'Zap', 0], ['Neon tetra', 'The Squad', 4],
    ['Betta', 'Pebbles', 0], ['Corydoras', null, 4],
  ]);
  assert.equal(aq.aqCardFlavour(s[3]), 'Flares at his reflection every morning.');
  assert.equal(aq.aqCardFlavour(s[4]), aq.aqFishHabitat(aq.aqMatchSpecies('Corydoras')).fact);
});

test('gifts give new cards first, then shinier editions, and stop at golden', async () => {
  const { aq } = load();
  const tank = tank60({ fish: [{ name: 'Betta', qty: 1, nick: 'Pebbles' }, { name: 'Otocinclus', qty: 3 }], care: { days: 40 } });
  aq.AQ_STATE.tanks = [tank];
  aq.aqUpdateTank = (id, patch) => { Object.assign(tank, patch); return Promise.resolve(); };
  const first = await aq.aqOpenGiftCard('t1', () => 0);
  const second = await aq.aqOpenGiftCard('t1', () => 0);
  assert.deepEqual([first.card.name, second.card.species], ['Pebbles', 'Otocinclus']);
  assert.equal(first.upgrade, false);
  const third = await aq.aqOpenGiftCard('t1', () => 0);
  assert.equal(third.upgrade, true);
  assert.equal(third.card.edition, 1);
  for (let i = 0; i < 3; i++) await aq.aqOpenGiftCard('t1', () => 0);
  assert.deepEqual(JSON.parse(JSON.stringify(tank.cards.map(c => c.edition))), [2, 2]);
  assert.equal(aq.aqGiftsWaiting(tank), 0, 'nothing left to give');
  assert.equal(await aq.aqOpenGiftCard('t1'), null);
  assert.equal(tank.giftsOpened, 6);
});

test('card stats are just for fun but always the same for the same fish', () => {
  const { aq } = load();
  const card = { key: 'betta|pebbles|', species: 'Betta', name: 'Pebbles' };
  const a = aq.aqCardStats(card), b = aq.aqCardStats({ ...card });
  assert.deepEqual({ ...a }, { ...b });
  Object.values(a).forEach(n => assert.ok(n >= 1 && n <= 5));
  assert.ok(aq.aqCardMove(card));
  assert.equal(aq.aqCardMove({ key: 'x', species: 'Hillstream loach' }).length > 0, true);
});

// ── Newest of each reading ────────────────────────────────────────
test('latest readings: the newest of each, and the summary names what the last test covered', () => {
  const { aq } = load();
  const day = 86400000, now = ts(Date.now()), d6 = ts(Date.now() - 6 * day), d40 = ts(Date.now() - 40 * day);
  const tests = [{ at: now, ph: 7, kh: 4 }, { at: d6, ph: 6.8, nitrate: 20, ammonia: '' }, { at: d40, nitrate: 5, gh: 6 }];
  const n = aq.aqNewestReadings(tests);
  assert.equal(n.ph.value, 7);
  assert.equal(n.nitrate.value, 20);                       // the newer nitrate wins
  assert.equal(n.gh.at.toMillis(), d40.toMillis());
  assert.equal(n.ammonia, undefined);                      // a blank isn't a reading
  assert.equal(aq.aqAgeShort(d6), '6 days ago');
  assert.equal(aq.aqAgeShort(d40), '6 wks ago');
  const tank = tank60({ ideal: { nitrate: [0, 10], ph: [6.5, 7.5], kh: [3, 6] }, lastParams: { at: now, ph: 7, kh: 4 } });
  const older = aq.aqOlderReadings(tank, tests);
  assert.equal(older.map(o => o.param.id).sort().join(), 'gh,nitrate');
  const s = aq.aqWaterSummary(tank, null, older);
  assert.equal(s.title, 'pH and KH are in your range');
  assert.ok(s.lines.some(l => /^Nitrate was 20 ppm 6 days ago, outside your range then$/.test(l)));
  assert.ok(s.lines.some(l => /^Earlier, 6 wks ago: GH 6/.test(l)));
  // a full latest test (or no log given): as before
  assert.equal(aq.aqWaterSummary(tank).title, 'All in your range');
});

// ── Water summary ─────────────────────────────────────────────────
test("how's the water: the states, in order, using only the user's ranges", () => {
  const { aq } = load();
  const ideal = { nitrate: [0, 20], ammonia: [0, 0], ph: [6.5, 7.5] };
  const now = ts(Date.now()), day = 86400000;
  const first = aq.aqWaterSummary(tank60({}));
  assert.equal(first.title, 'No tests yet');
  assert.equal(first.action, 'test');
  const calm = aq.aqWaterSummary(tank60({ ideal, lastParams: { at: now, nitrate: 10, ph: 7 } }));
  assert.equal(calm.tone, 'calm');
  assert.equal(calm.title, 'All in your range');
  assert.equal(calm.action, null);
  // nitrate above range: says the value against the range, and how big a water change
  const n = aq.aqWaterSummary(tank60({ ideal, lastParams: { at: now, nitrate: 40 } }));
  assert.equal(n.tone, 'gentle');
  assert.equal(n.title, 'Nitrate is outside your range');
  assert.match(n.lines[0], /Nitrate is 40 ppm · your range is up to 20 ppm/);
  assert.equal(n.action, 'wc');
  assert.match(n.sub, new RegExp(`about ${n.wc.percent}%`));
  assert.equal(aq.aqWaterSummary(tank60({ ideal, lastParams: { at: now, ammonia: 0.5 } })).tone, 'alert');
  // pH: just says so, no water change
  const ph = aq.aqWaterSummary(tank60({ ideal, lastParams: { at: now, ph: 8.4, nitrate: 5 } }));
  assert.equal(ph.title, 'pH is outside your range');
  assert.match(ph.lines[0], /pH is 8.4 · your range is 6.5–7.5/);
  assert.equal(ph.action, null);
  // a water change after that test: test again tomorrow
  const after = aq.aqWaterSummary(tank60({ ideal, lastParams: { at: ts(Date.now() - 3600000), nitrate: 40 }, lastWaterChange: { at: now } }));
  assert.equal(after.title, 'You did a water change today');
  assert.match(after.sub, /Nitrate was 40 ppm before it. Test again tomorrow to see if it's come down/);
  assert.equal(after.action, 'test');
  // off, over a week old and no water change since: test again first
  const old = aq.aqWaterSummary(tank60({ ideal, lastParams: { at: ts(Date.now() - 9 * day), nitrate: 40 } }));
  assert.match(old.title, /Your last test was/);
  assert.equal(old.action, 'test');
  assert.equal(aq.aqWaterSummary(tank60({ lastParams: { at: now, nitrate: 5 } })).setRanges, true);
  // a test, a water change, then another test: says what changed
  const prev = { at: ts(Date.now() - 2 * day), nitrate: 40 }, wc = { at: ts(Date.now() - day) };
  const still = aq.aqWaterSummary(tank60({ ideal, lastParams: { at: now, nitrate: 30 }, lastWaterChange: wc }), prev);
  assert.match(still.lines[0], /Nitrate is 30 ppm · your range is up to 20 ppm · down from 40 ppm since your water change/);
  const back = aq.aqWaterSummary(tank60({ ideal, lastParams: { at: now, nitrate: 15, ph: 7 }, lastWaterChange: wc }), prev);
  assert.equal(back.title, 'Back in your range');
  assert.match(back.sub, /Nitrate went from 40 ppm to 15 ppm after your water change/);
  // no water change in between: nothing about it
  assert.equal(aq.aqWaterSummary(tank60({ ideal, lastParams: { at: now, nitrate: 15, ph: 7 } }), prev).title, 'All in your range');
});

// ── Keep it simple and weekly summaries ───────────────────────────
test('keep it simple: only the water change and one clean stay in view', () => {
  const { aq, patches } = load();
  const old = ts(Date.now() - 30 * 86400000);
  const tasks = { waterChange: { label: 'Water change', link: 'waterChange', freqDays: 7, lastDone: old, order: 0 },
    waterTest: { label: 'Test water', link: 'params', freqDays: 7, order: 1 }, gravel: { label: 'Gravel vacuum', freqDays: 14, lastDone: old, order: 2 },
    glass: { label: 'Clean glass', freqDays: 7, lastDone: old, order: 3 }, filter: { label: 'Rinse filter', freqDays: 30, lastDone: old, order: 4 } };
  const tank = tank60({ tasks });
  aq.AQ_STATE.tanks = [tank];
  assert.equal(aq.aqCareTasks(tank).length, 5);
  tank.simple = true;
  assert.deepEqual(JSON.parse(JSON.stringify(aq.aqCareTasks(tank).map(t => t.id))), ['waterChange', 'glass']);
  assert.equal(aq.aqTestDue(tank), false, 'no test reminders');
  tank.simpleKeep = ['waterChange', 'gravel'];
  assert.deepEqual(JSON.parse(JSON.stringify(aq.aqDueCleaningTasks(tank).map(t => t.id))), ['gravel']);
  aq.aqSetSimple('t1', false);
  assert.equal(patches.at(-1).patch.simple, false);
});

test('weekly summary lists the jobs due in the coming week', () => {
  const { aq } = load();
  const day = 86400000, at = n => ts(Date.now() - n * day);
  const tank = tank60({ tasks: {
    waterChange: { label: 'Water change', link: 'waterChange', freqDays: 7, lastDone: at(3) },
    glass: { label: 'Clean glass', freqDays: 7, lastDone: at(10) },
    filter: { label: 'Rinse filter', freqDays: 30, lastDone: at(2) },
    plants: { label: 'Trim plants', freqDays: 14, lastDone: at(1), hidden: true } } });
  assert.deepEqual(JSON.parse(JSON.stringify(aq.aqWeekAhead(tank))), ['Water change', 'Clean glass']);
});

// ── Hardscape shapes and layers ─────────────────────────────────────
test('every hardscape piece in the image script is in the app catalogue, and the other way round', () => {
  const { aq } = load();
  const src = fs.readFileSync(new URL('../scripts/generate-fish-images.mjs', import.meta.url), 'utf8');
  const block = src.slice(src.indexOf('const HARDSCAPE = ['), src.indexOf('const PLANT_MODE'));
  const drawn = [...block.matchAll(/^  \['([a-z-]+)',/gm)].map(m => m[1]).sort();
  const app = JSON.parse(vm.runInContext('JSON.stringify(AQ_HARDSCAPE.map(h => h[0]).sort())', aq));
  assert.deepEqual(app, drawn);
  // every shape has a label and belongs to a kind with a classic piece
  for (const h of JSON.parse(vm.runInContext('JSON.stringify(AQ_HARDSCAPE)', aq))) {
    assert.ok(h[4], `${h[0]} has a shape label`);
    assert.ok(app.includes(h[0].split('--')[0]), `${h[0]} has a classic piece`);
  }
});

test('front / back steps past the next overlapping layer', () => {
  const { aq } = load();
  assert.equal(aq.aqNextLayer(1.5, [0, 2, 4], 1), 3);       // past the midground plants, behind the foreground
  assert.equal(aq.aqNextLayer(3, [0, 2, 4], 1), 4.5);       // past the foreground: right at the front
  assert.equal(aq.aqNextLayer(4.5, [0, 2, 4], 1), null);    // already at the front
  assert.equal(aq.aqNextLayer(1.5, [0, 2, 4], -1), -0.5);   // behind the background plants
  const z = aq.aqNextLayer(2.5, [1.501, 2], -1);             // two pieces close together: lands between them
  assert.ok(z > 1.501 && z < 2, String(z));
});

test('every fish picture in the app can be redrawn by the image script', () => {
  const { aq } = load();
  const src = fs.readFileSync(new URL('../scripts/generate-fish-images.mjs', import.meta.url), 'utf8');
  const drawn = new Set([...src.matchAll(/^  \['([a-z0-9-]+)',/gm)].map(m => m[1]));
  const files = JSON.parse(vm.runInContext('JSON.stringify(Object.values(AQ_FISH_ART))', aq));
  assert.deepEqual(files.filter(f => !drawn.has(f)), []);
});

test('fish sex: one fish, a group, and counts kept within the group', () => {
  const { aq } = load();
  assert.deepEqual(JSON.parse(vm.runInContext(`JSON.stringify(aqFishSex({ qty: 1, sex: 'f' }))`, aq)), { qty: 1, male: 0, female: 1, unsure: 0, label: '♀' });
  assert.equal(vm.runInContext(`aqFishSex({ qty: 1 }).label`, aq), '');
  const g = JSON.parse(vm.runInContext(`JSON.stringify(aqFishSex({ qty: 6, male: 2, female: 3 }))`, aq));
  assert.deepEqual(g, { qty: 6, male: 2, female: 3, unsure: 1, label: '♂2 ♀3' });
  // the group shrank after counts were set: never more than the group
  const s = JSON.parse(vm.runInContext(`JSON.stringify(aqFishSex({ qty: 3, male: 2, female: 3 }))`, aq));
  assert.deepEqual([s.male, s.female, s.unsure], [2, 1, 0]);
});

test('aquarium code reaches Jottie only through AQ_HOST (so Pebblescape can host it too)', () => {
  const root = new URL('../', import.meta.url);
  const read = p => fs.readFileSync(new URL(p, root), 'utf8');
  const list = dir => fs.readdirSync(new URL(dir, root)).filter(f => f.endsWith('.js')).map(f => dir + f);
  const jottieFiles = ['index.js', 'firebase.js', 'settings.js', ...['js/christmas/', 'js/homeSweetHome/', 'js/household/', 'js/pets/'].flatMap(list)];
  const aqFiles = list('js/aquarium/');
  const names = src => new Set([...src.matchAll(/^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)|^(?:const|let|var)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1] || m[2]));
  const aqOwn = new Set(aqFiles.flatMap(f => [...read(f).matchAll(/(?:function|const|let|var)\s+([A-Za-z_$][\w$]*)/g)].map(m => m[1])));
  const jottie = new Set(jottieFiles.flatMap(f => [...names(read(f))]).filter(n => n.length > 2 && !aqOwn.has(n)));
  const leaks = [];
  for (const f of aqFiles) {
    if (f.endsWith('aquariumHost.js')) continue;
    const code = read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const n of jottie) {
      // a call or a property read on it: name( or name. — not obj.name, not { name: … }
      if (new RegExp(`(?<![\\w$.'"-])${n.replace(/\$/g, '\\$')}\\s*[(.]`).test(code)) leaks.push(`${f}: ${n}`);
    }
  }
  assert.deepEqual(leaks, [], 'use AQ_HOST (js/aquarium/aquariumHost.js) instead');
});

test('Pebblescape loads the same aquarium scripts as Jottie, in the same order, with its own AQ_HOST', () => {
  const root = new URL('../', import.meta.url);
  const read = p => fs.readFileSync(new URL(p, root), 'utf8');
  const scripts = html => [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  const aq = list => list.filter(s => s.startsWith('js/aquarium/'));
  const jottie = scripts(read('index.html')), ff = scripts(read('finflora/index.html'));
  assert.deepEqual(aq(ff), aq(jottie), 'add new js/aquarium files to finflora/index.html too');
  // finflora/host.js straight after aquariumHost.js, so every other aquarium file sees Pebblescape's answers
  assert.equal(ff[ff.indexOf('js/aquarium/aquariumHost.js') + 1], 'finflora/host.js');
  // and it answers everything Jottie's AQ_HOST does that needs the app around it
  const host = read('finflora/host.js');
  for (const k of ['db', 'me', 'people', 'appName', 'esc', 'toast', 'confirm', 'prompt', 'openSheet', 'closeSheet', 'todayKey',
    'compressPhoto', 'uploadPhoto', 'deletePhoto', 'goTo', 'setFab', 'dashEditing', 'dashRebuild']) {
    assert.match(host, new RegExp(`\\n  ${k}:`), `finflora/host.js should set AQ_HOST.${k}`);
  }
});
