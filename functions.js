const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { onSchedule }        = require('firebase-functions/v2/scheduler');
const { onRequest, onCall } = require('firebase-functions/v2/https');
const { initializeApp }     = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getMessaging }      = require('firebase-admin/messaging');
const { getAuth }           = require('firebase-admin/auth');
const { getStorage }        = require('firebase-admin/storage');

initializeApp();

// ── Households ─────────────────────────────────────────────────────
// Each couple's data lives in households/{hid}/… (see js/household/household.js).
// hhDb(hid) gives a db-like handle scoped to one household, so the code below
// reads the same as before: db.collection('calendar'), etc.
function hhDb(hid) {
  const base = getFirestore().collection('households').doc(hid);
  return { collection: name => base.collection(name), runTransaction: fn => getFirestore().runTransaction(fn), hid };
}

/** Every household: [{ id, db, data, names: [person 1, person 2] }]. */
async function allHouseholds() {
  const snap = await getFirestore().collection('households').get();
  return snap.docs.map(d => ({ id: d.id, db: hhDb(d.id), data: d.data(), names: Object.values(d.data().memberNames || {}) }));
}

/**
 * Checks the request carries an ID token for someone who belongs to a household.
 * Returns { uid, hid, db, names } — or sends 401/403 and returns false.
 */
async function requireMember(req, res) {
  const idToken = (req.body && req.body.idToken) ||
    (req.get('Authorization') || '').replace(/^Bearer /, '');
  if (!idToken) { res.status(401).json({ error: 'Sign in required' }); return false; }
  let decoded;
  try { decoded = await getAuth().verifyIdToken(idToken); }
  catch (e) { res.status(401).json({ error: 'Invalid sign-in' }); return false; }
  const prof = await getFirestore().collection('users').doc(decoded.uid).get();
  const hid = prof.exists && prof.data().householdId;
  const hh = hid ? await getFirestore().collection('households').doc(hid).get() : null;
  if (!hh || !hh.exists || !(hh.data().members || []).includes(decoded.uid)) {
    res.status(403).json({ error: 'Not allowed' }); return false;
  }
  return { uid: decoded.uid, hid, db: hhDb(hid), names: Object.values(hh.data().memberNames || {}), plan: hh.data().plan || 'free' };
}

async function sendPush(db, targetUser, title, body) {
  const deviceDoc = await db.collection('devices').doc(targetUser).get();
  if (!deviceDoc.exists) return;
  const token = deviceDoc.data().token;
  if (!token) return;
  try {
    await getMessaging().send({
      token,
      notification: { title, body },
      webpush: { fcmOptions: { link: 'https://jottieplans.web.app/' } }
    });
  } catch(e) {
    console.error('Push send failed:', e.message);
    if (e.code === 'messaging/registration-token-not-registered' ||
        e.code === 'messaging/invalid-registration-token') {
      await db.collection('devices').doc(targetUser).delete();
    }
  }
}

// A new notification in any household → push it to that person (unless they
// prefer roundups). Replaces the pre-household sendShoppingNotification.
exports.onHouseholdNotification = onDocumentCreated(
  'households/{hid}/notifications/{docId}',
  async (event) => {
    const db = hhDb(event.params.hid);
    const { targetUser, title, body } = event.data.data();
    const settingsDoc = await db.collection('settings').doc(targetUser).get();
    const notifMode = settingsDoc.exists && settingsDoc.data().notificationSettings
      ? settingsDoc.data().notificationSettings.mode
      : 'instant';
    if (notifMode === 'roundup') return;
    await sendPush(db, targetUser, title, body);
  }
);

async function sendRoundups(timeKey) {
  for (const hh of await allHouseholds()) {
    if ((hh.data.plan || 'free') !== 'plus') continue;   // roundups are a Plus feature
    try { await sendHouseholdRoundups(hh.db, timeKey, (hh.data.pet && hh.data.pet.name) || 'Pet'); }
    catch (e) { console.error('roundup', hh.id, e.message); }
  }
}

async function sendHouseholdRoundups(db, timeKey, petName) {
  const settingsSnap = await db.collection('settings').get();
  for (const doc of settingsSnap.docs) {
    const targetUser = doc.id;
    const ns = doc.data().notificationSettings;
    if (!ns || ns.mode !== 'roundup' || !ns.times || !ns.times[timeKey]) continue;
    const lastRoundupSent = doc.data().lastRoundupSent || null;
    const sinceMillis = lastRoundupSent ? lastRoundupSent.toMillis() : 0;
    const notifSnap = await db.collection('notifications')
      .where('targetUser', '==', targetUser)
      .orderBy('createdAt', 'desc')
      .limit(200)
      .get();
    const recent = notifSnap.docs
      .map(d => d.data())
      .filter(d => d.createdAt && d.createdAt.toMillis() > sinceMillis);
    if (recent.length === 0) continue;
    const groups = {};
    for (const n of recent) {
      const key = n.type || 'other';
      groups[key] = (groups[key] || []);
      groups[key].push(n);
    }
    const greetings = { morning: '💜 Good morning!', lunch: '💜 Good afternoon!', evening: '💜 Good evening!' };
    const greeting = greetings[timeKey] || '💜 Your Jottie Roundup';
    const typeLabels = {
      glimmer_liked:  (items) => `❤️ ${items.length} glimmer reaction${items.length > 1 ? 's' : ''}`,
      luna_update:    (items) => `🐾 ${items.length} ${petName} update${items.length > 1 ? 's' : ''}`,
      task_completed: (items) => `☑️ ${items.length} task${items.length > 1 ? 's' : ''} completed`,
      shopping:       (items) => `🛒 ${items.length} shopping update${items.length > 1 ? 's' : ''}`,
      plans:          (items) => `📅 ${items.length} plan update${items.length > 1 ? 's' : ''}`,
      thinking:       (items) => `💭 ${items.length} Thinking of You`,
      birthday:       (items) => `🎂 ${items.length} birthday reminder${items.length > 1 ? 's' : ''}`,
      aquarium:       (items) => `🐠 ${items.length} aquarium task${items.length > 1 ? 's' : ''} due`,
    };
    const lines = [];
    for (const [type, items] of Object.entries(groups)) {
      if (lines.length >= 4) break;
      if (typeLabels[type]) {
        lines.push(typeLabels[type](items));
      } else {
        const icon = items[0].icon || '🔔';
        lines.push(`${icon} ${items.length} new update${items.length > 1 ? 's' : ''}`);
      }
    }
    const body = lines.join('\n') + '\nTap to catch up →';
    await sendPush(db, targetUser, greeting, body);
    await doc.ref.set({ lastRoundupSent: new Date() }, { merge: true });
  }
}

exports.sendMorningRoundup = onSchedule(
  { schedule: '0 8 * * *', timeZone: 'Europe/London' },
  () => sendRoundups('morning')
);
exports.sendLunchRoundup = onSchedule(
  { schedule: '0 13 * * *', timeZone: 'Europe/London' },
  () => sendRoundups('lunch')
);
exports.sendEveningRoundup = onSchedule(
  { schedule: '0 20 * * *', timeZone: 'Europe/London' },
  () => sendRoundups('evening')
);

exports.sendTestRoundup = onRequest(
  { region: 'europe-west2', cors: true },
  async (req, res) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') { res.status(204).send(''); return; }
    if (req.method !== 'POST') { res.status(405).send('Method Not Allowed'); return; }
    const member = await requireMember(req, res);
    if (!member) return;
    const { targetUser } = req.body;
    if (!member.names.includes(targetUser)) { res.status(400).send('Bad targetUser'); return; }
    const title = '💜 Good evening!';
    const body  = [
      '✨ 2 new memories added',
      '❤️ 1 glimmer reaction',
      '🛒 2 shopping updates',
      '📅 1 plan tomorrow',
      'Tap to catch up →',
    ].join('\n');
    await sendPush(member.db, targetUser, title, body);
    res.status(200).send('ok');
  }
);

// ── AI Subtask Suggestions ─────────────────────────────────────────
exports.generateSubtasks = onRequest(
  { region: 'europe-west2', cors: true, secrets: ['GEMINI_API_KEY'] },
  async (req, res) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') { res.status(204).send(''); return; }
    if (req.method !== 'POST') { res.status(405).send('Method Not Allowed'); return; }

    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch(e) { body = {}; }
    }
    if (!body || typeof body !== 'object') body = {};
    req.body = body;
    if (!(await requireMember(req, res))) return;

    const taskTitle = String(body.taskTitle || '').trim().slice(0, 200);
    if (!taskTitle) { res.status(400).json({ error: 'Missing taskTitle' }); return; }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) { res.status(500).json({ error: 'GEMINI_API_KEY not configured' }); return; }

    const prompt = `You are a helpful assistant for a couple's shared household planner app called Jottie.
They have added a task: "${taskTitle}"
Suggest 3 to 5 short, practical subtasks that would help them complete it.
Keep each subtask concise (under 8 words). Be specific and actionable.
Reply with ONLY a valid JSON array of strings. No markdown, no explanation.
Example: ["Buy ingredients from supermarket","Check recipe beforehand","Preheat oven to 180°C"]`;

    try {
      const apiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
        }
      );
      if (!apiRes.ok) {
        const errData = await apiRes.json();
        throw new Error(JSON.stringify(errData));
      }
      const data = await apiRes.json();
      const text = data.candidates[0].content.parts[0].text.trim();
      let subtasks;
      try {
        subtasks = JSON.parse(text);
      } catch (e) {
        subtasks = JSON.parse(text.replace(/```json|```/g, '').trim());
      }
      if (!Array.isArray(subtasks)) throw new Error('Unexpected response format');
      subtasks = subtasks.filter(s => typeof s === 'string' && s.trim()).slice(0, 6);
      res.status(200).json({ subtasks });
    } catch (e) {
      console.error('generateSubtasks error:', e.message);
      res.status(500).json({ error: e.message });
    }
  }
);



// ══════════════════════════════════════════════════════════════════
//  Scheduled reminders (run on the server, so they arrive even if
//  nobody opens the app). Each reminder is written to `notifications`
//  for BOTH of you — that shows it in the in-app bell and, via
//  sendShoppingNotification above, sends the push (or saves it for the
//  roundup if that's your notification setting).
// ══════════════════════════════════════════════════════════════════

const TZ = 'Europe/London';

/** Notify every member of the household (by name, as the app does). */
async function notifyBoth(hh, { type, icon, title, body, deepLink }) {
  const db = hh.db;
  await Promise.all(hh.names.map(targetUser => db.collection('notifications').add({
    targetUser, type, icon, title, subtitle: body, body,
    deepLink: deepLink || null, read: false, createdAt: FieldValue.serverTimestamp(),
  })));
}

/** Today's date in London as YYYY-MM-DD. */
function londonToday() {
  return new Date().toLocaleDateString('en-CA', { timeZone: TZ });
}

/** Whole days from London-today until the next MM-DD occurrence (0 = today). */
function daysUntilNext(mmdd, todayStr) {
  const [y, m, d] = todayStr.split('-').map(Number);
  const [bm, bd] = mmdd.split('-').map(Number);
  const today = Date.UTC(y, m - 1, d);
  let next = Date.UTC(y, bm - 1, bd);
  if (next < today) next = Date.UTC(y + 1, bm - 1, bd);
  return Math.round((next - today) / 86400000);
}

/** Next date a plan happens on/after todayStr (same rules as planNextDate in index.js). */
function planNextDate(ev, todayStr) {
  if (!ev.repeat || !ev.date || ev.date >= todayStr) return ev.date;
  const [y, m, d] = ev.date.split('-').map(Number);
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const iso = (Y, M, D) => `${Y}-${String(M).padStart(2, '0')}-${String(D).padStart(2, '0')}`;
  if (ev.repeat === 'weekly' || ev.repeat === 'fortnightly') {
    const step = ev.repeat === 'weekly' ? 7 : 14;
    const start = Date.UTC(y, m - 1, d), today = Date.UTC(ty, tm - 1, td);
    const next = new Date(start + Math.ceil((today - start) / 86400000 / step) * step * 86400000);
    return iso(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate());
  }
  const clamp = (Y, M) => Math.min(d, new Date(Date.UTC(Y, M, 0)).getUTCDate());
  if (ev.repeat === 'monthly') {
    let Y = ty, M = tm;
    if (iso(Y, M, clamp(Y, M)) < todayStr) { M++; if (M > 12) { M = 1; Y++; } }
    return iso(Y, M, clamp(Y, M));
  }
  if (ev.repeat === 'yearly') {
    let Y = ty;
    if (iso(Y, m, clamp(Y, m)) < todayStr) Y++;
    return iso(Y, m, clamp(Y, m));
  }
  return ev.date;
}

function fmtTime(t) {
  if (!t) return '';
  const [h, min] = t.split(':').map(Number);
  const ampm = h >= 12 ? 'pm' : 'am';
  return `${h % 12 || 12}${min ? ':' + String(min).padStart(2, '0') : ''}${ampm}`;
}

// ── Every morning at 8am: today's plans + upcoming birthdays ──────────
exports.sendMorningReminders = onSchedule(
  { schedule: '0 8 * * *', timeZone: TZ, region: 'europe-west2' },
  async () => {
    for (const hh of await allHouseholds()) {
      try { await morningRemindersFor(hh); }
      catch (e) { console.error('morning reminders', hh.id, e.message); }
    }
  }
);

async function morningRemindersFor(hh) {
    const db = hh.db;
    const today = londonToday();

    // Plans happening today (including repeating ones) — one reminder listing them all
    const plansSnap = await db.collection('calendar').get();
    const plans = plansSnap.docs.map(d => ({ id: d.id, ...d.data() }))
      .filter(p => planNextDate(p, today) === today)
      .sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
    if (plans.length) {
      const body = plans.map(p => (p.time ? fmtTime(p.time) + (p.endTime ? '–' + fmtTime(p.endTime) : '') + ' ' : '') + p.title).join(' · ');
      await notifyBoth(hh, {
        type: 'plans', icon: '📅',
        title: plans.length === 1 ? "📅 Today's plan" : `📅 ${plans.length} plans today`,
        body,
        deepLink: plans.length === 1 ? { section: 'calendar', eventId: plans[0].id } : { section: 'calendar' },
      });
    }

    // Birthdays 7 days and 1 day away
    const bdaySnap = await db.collection('birthdays').get();
    for (const doc of bdaySnap.docs) {
      const b = doc.data();
      if (!b.date || !b.name) continue;
      const days = daysUntilNext(b.date.slice(5), today);
      if (days !== 7 && days !== 1) continue;

      const giftsSnap = await doc.ref.collection('gifts').get();
      const gifts = giftsSnap.docs.map(g => g.data());
      const sorted = gifts.some(g => g.status === 'purchased' || g.status === 'gifted');
      const giftLine = sorted ? '🛍 Gift sorted'
        : gifts.length ? `💡 ${gifts.length} gift idea${gifts.length > 1 ? 's' : ''} — nothing bought yet`
        : '🎁 No gift yet';
      const nextYear = Number(today.slice(0, 4)) + (b.date.slice(5) < today.slice(5) ? 1 : 0);
      const turning = b.birthYear ? ` (turning ${nextYear - b.birthYear})` : '';

      await notifyBoth(hh, {
        type: 'birthday', icon: '🎂',
        title: `🎂 ${b.name}'s birthday ${days === 1 ? 'is tomorrow' : 'is in a week'}${turning}`,
        body: giftLine,
        deepLink: { section: 'birthdays', birthdayId: doc.id },
      });
    }
}

// ── Every hour: aquarium maintenance that has fallen due ─────────────
// Same rules as the app (js/aquarium): a task is due once lastDone + freqDays
// has passed (or it has a schedule but was never done). `remindedFor` stamps the
// due cycle so a reminder is only sent once — shared with the app's own check,
// so the two never double up.
exports.sendAquariumReminders = onSchedule(
  { schedule: '0 * * * *', timeZone: TZ, region: 'europe-west2' },
  async () => {
    for (const hh of await allHouseholds()) {
      try { await aquariumRemindersFor(hh); }
      catch (e) { console.error('aquarium reminders', hh.id, e.message); }
    }
  }
);

/**
 * Tasks to remind about: not hidden, and when the tank is set to "Keep it simple",
 * only the ones it keeps (same rule as aqCareTasks in js/aquarium/aquariumState.js).
 */
function aquariumCareTasks(tank) {
  const all = Object.entries(tank.tasks || {}).map(([id, t]) => ({ id, ...t }))
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  let keep = null;
  if (tank.simple) {
    keep = tank.simpleKeep;
    if (!keep) {
      const isClean = t => t.link !== 'waterChange' && t.link !== 'params' && !String(t.link || '').startsWith('dose:');
      const wc = all.find(t => t.link === 'waterChange');
      const clean = all.find(t => t.id === 'glass') || all.find(t => t.id === 'gravel') || all.find(t => isClean(t) && !t.hidden);
      keep = [wc, clean].filter(Boolean).map(t => t.id);
    }
  }
  return all.filter(t => !t.hidden && (!keep || keep.includes(t.id)));
}

/** Sunday morning, 9–10am London: one note per tank with the week's jobs. */
async function aquariumWeeklySummary(hh, tankDoc, tank) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', hour: 'numeric', hour12: false }).formatToParts(new Date());
  const weekday = parts.find(p => p.type === 'weekday').value, hour = Number(parts.find(p => p.type === 'hour').value);
  if (weekday !== 'Sun' || hour !== 9) return;
  const today = londonToday();
  if (tank.weeklySentFor === today) return;
  const now = Date.now();
  const jobs = aquariumCareTasks(tank).filter(t => t.freqDays && (!t.lastDone || t.lastDone.toMillis() + t.freqDays * 86400000 < now + 7 * 86400000))
    .map(t => t.label.charAt(0).toLowerCase() + t.label.slice(1));
  const claimed = await hh.db.runTransaction(async tx => {
    const snap = await tx.get(tankDoc.ref);
    if (!snap.exists || snap.data().weeklySentFor === today) return false;
    tx.update(tankDoc.ref, { weeklySentFor: today });
    return true;
  });
  if (!claimed || !jobs.length) return;
  const list = jobs.length > 1 ? jobs.slice(0, -1).join(', ') + ' and ' + jobs[jobs.length - 1] : jobs[0];
  await notifyBoth(hh, {
    type: 'aquarium', icon: '🐠',
    title: `🐠 ${tank.name || 'Tank'} this week`,
    body: `This week: ${list}. Whenever suits you 🌿`,
    deepLink: { section: 'aquarium', tankId: tankDoc.id },
  });
}

async function aquariumRemindersFor(hh) {
    const db = hh.db;
    const tanks = await db.collection('aquariumTanks').get();
    for (const tankDoc of tanks.docs) {
      const tank = tankDoc.data();
      if (tank.awayUntil && tank.awayUntil >= londonToday()) continue;   // holiday mode
      if (tank.reminders === 'weekly') { await aquariumWeeklySummary(hh, tankDoc, tank); continue; }
      for (const task of aquariumCareTasks(tank)) {
        const taskId = task.id;
        if (!task.freqDays) continue;
        const due = !task.lastDone ||
          task.lastDone.toMillis() + task.freqDays * 86400000 <= Date.now();
        if (!due) continue;
        const dueKey = task.lastDone ? `${task.lastDone.toMillis()}:${task.freqDays}` : `never:${task.freqDays}`;
        if (task.remindedFor === dueKey) continue;

        const claimed = await db.runTransaction(async tx => {
          const snap = await tx.get(tankDoc.ref);
          const cur = snap.exists && snap.data().tasks && snap.data().tasks[taskId];
          if (!cur || cur.remindedFor === dueKey) return false;
          tx.update(tankDoc.ref, { [`tasks.${taskId}.remindedFor`]: dueKey });
          return true;
        });
        if (!claimed) continue;

        const body = task.lastDone
          ? `Due today · every ${task.freqDays} day${task.freqDays === 1 ? '' : 's'}`
          : 'Not logged yet';
        await notifyBoth(hh, {
          type: 'aquarium', icon: '🐠',
          title: `${task.icon || '🐠'} ${tank.name || 'Tank'}: ${task.label}`,
          body, deepLink: { section: 'aquarium', tankId: tankDoc.id },
        });
      }
    }
}

// ══════════════════════════════════════════════════════════════════
//  Link preview for the Christmas list: given a product URL, returns
//  { title, image, site, price } read from the page's Open Graph /
//  structured data. Members only; refuses private/internal addresses.
// ══════════════════════════════════════════════════════════════════
const dns = require('dns').promises;
const net = require('net');

function isPrivateIp(ip) {
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v.startsWith('::ffff:')) return isPrivateIp(v.slice(7));
    return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80');
  }
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

async function assertPublicUrl(raw) {
  const u = new URL(raw);
  if (!/^https?:$/.test(u.protocol)) throw new Error('Only http(s) links');
  if (net.isIP(u.hostname) || /(^|\.)(localhost|internal|local)$/i.test(u.hostname)) throw new Error('Address not allowed');
  const addrs = await dns.lookup(u.hostname, { all: true });
  if (!addrs.length || addrs.some(a => isPrivateIp(a.address))) throw new Error('Address not allowed');
  return u;
}

function decodeEntities(s) {
  return String(s || '')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ').trim();
}

function metaContent(html, names) {
  for (const name of names) {
    const re1 = new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${name}["'][^>]*content=["']([^"']*)["']`, 'i');
    const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name|itemprop)=["']${name}["']`, 'i');
    const m = html.match(re1) || html.match(re2);
    if (m && m[1].trim()) return decodeEntities(m[1]);
  }
  return '';
}

function jsonLdPrice(html) {
  const blocks = html.match(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi) || [];
  for (const b of blocks) {
    const m = b.match(/"price"\s*:\s*"?([\d.,]+)"?/);
    if (m) return m[1];
  }
  return '';
}

exports.linkPreview = onRequest(
  { region: 'europe-west2', cors: true, timeoutSeconds: 20, memory: '256MiB' },
  async (req, res) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') { res.status(204).send(''); return; }
    if (req.method !== 'POST') { res.status(405).send('Method Not Allowed'); return; }
    if (typeof req.body === 'string') { try { req.body = JSON.parse(req.body); } catch (e) { req.body = {}; } }
    const member = await requireMember(req, res);
    if (!member) return;
    if (member.plan !== 'plus') { res.status(403).json({ error: 'Link previews are part of Jottie Plus' }); return; }

    try {
      let url = await assertPublicUrl(String((req.body && req.body.url) || ''));
      let html = '';
      // Follow up to 4 redirects manually so every hop is checked.
      for (let hop = 0; hop < 5; hop++) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 8000);
        const r = await fetch(url, {
          redirect: 'manual', signal: ctrl.signal,
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; JottieLinkPreview/1.0)',
            'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'en-GB,en;q=0.9',
          },
        }).finally(() => clearTimeout(timer));
        if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
          url = await assertPublicUrl(new URL(r.headers.get('location'), url).toString());
          continue;
        }
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const buf = Buffer.from(await r.arrayBuffer());
        html = buf.subarray(0, 1500000).toString('utf8');
        break;
      }

      const title = metaContent(html, ['og:title', 'twitter:title']) ||
        decodeEntities((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
      let image = metaContent(html, ['og:image:secure_url', 'og:image', 'twitter:image']);
      if (image) { try { image = new URL(image, url).toString(); } catch (e) { image = ''; } }
      if (image && !/^https:/i.test(image)) image = '';
      const priceRaw = metaContent(html, ['product:price:amount', 'og:price:amount', 'price']) || jsonLdPrice(html);
      const price = priceRaw ? Number(String(priceRaw).replace(/,/g, '')) : null;
      const site = metaContent(html, ['og:site_name']) || url.hostname.replace(/^www\./, '');

      res.status(200).json({
        title: title.slice(0, 200), image, site: site.slice(0, 60),
        price: price != null && isFinite(price) && price > 0 ? Math.round(price * 100) / 100 : null,
      });
    } catch (e) {
      res.status(200).json({ title: '', image: '', site: '', price: null, error: String(e.message || e).slice(0, 100) });
    }
  }
);

// ══════════════════════════════════════════════════════════════════
//  Leave household / delete account
//  The last person to leave a household deletes it (all its data and photos).
//  Otherwise the partner keeps everything and becomes the owner.
// ══════════════════════════════════════════════════════════════════
async function leaveHouseholdFor(uid, hid) {
  const db = getFirestore();
  const ref = db.collection('households').doc(hid);
  const snap = await ref.get();
  if (!snap.exists) return;
  const h = snap.data();
  const myName = (h.memberNames || {})[uid];
  const remaining = (h.members || []).filter(m => m !== uid);
  if (!remaining.length) {
    await db.recursiveDelete(ref);
    if (h.inviteCode) await db.collection('householdInvites').doc(h.inviteCode).delete().catch(() => {});
    try { await getStorage().bucket().deleteFiles({ prefix: `households/${hid}/` }); }
    catch (e) { console.warn('storage cleanup', hid, e.message); }   // never block leaving
  } else {
    await ref.update({
      members: remaining,
      [`memberNames.${uid}`]: FieldValue.delete(),
      ownerUid: h.ownerUid === uid ? remaining[0] : h.ownerUid,
    });
    if (myName) {   // stop pushes to the person who left
      await ref.collection('devices').doc(myName).delete().catch(() => {});
      await ref.collection('settings').doc(myName).delete().catch(() => {});
    }
  }
  await db.collection('users').doc(uid).set({ householdId: null }, { merge: true });
}

function accountEndpoint(handler) {
  return onRequest({ region: 'europe-west2', cors: true }, async (req, res) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') { res.status(204).send(''); return; }
    if (req.method !== 'POST') { res.status(405).send('Method Not Allowed'); return; }
    if (typeof req.body === 'string') { try { req.body = JSON.parse(req.body); } catch (e) { req.body = {}; } }
    const member = await requireMember(req, res);
    if (!member) return;
    try { await handler(member); res.status(200).json({ ok: true }); }
    catch (e) { console.error('account', e); res.status(500).json({ error: 'Something went wrong' }); }
  });
}

exports.leaveHousehold = accountEndpoint(m => leaveHouseholdFor(m.uid, m.hid));

exports.deleteAccount = accountEndpoint(async m => {
  await leaveHouseholdFor(m.uid, m.hid);
  await getFirestore().collection('users').doc(m.uid).delete();
  await getAuth().deleteUser(m.uid);
});
