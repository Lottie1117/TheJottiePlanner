const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { onSchedule }        = require('firebase-functions/v2/scheduler');
const { onRequest, onCall } = require('firebase-functions/v2/https');
const { initializeApp }     = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getMessaging }      = require('firebase-admin/messaging');
const { getAuth }           = require('firebase-admin/auth');

initializeApp();

/**
 * Returns true if the request carries an ID token for a Google account listed in
 * allowedUsers/{email}. Otherwise sends 401/403 and returns false.
 */
async function requireMember(req, res) {
  const idToken = (req.body && req.body.idToken) ||
    (req.get('Authorization') || '').replace(/^Bearer /, '');
  if (!idToken) { res.status(401).json({ error: 'Sign in required' }); return false; }
  try {
    const decoded = await getAuth().verifyIdToken(idToken);
    const ok = decoded.email && decoded.email_verified &&
      (await getFirestore().collection('allowedUsers').doc(decoded.email).get()).exists;
    if (!ok) { res.status(403).json({ error: 'Not allowed' }); return false; }
    return true;
  } catch (e) {
    res.status(401).json({ error: 'Invalid sign-in' });
    return false;
  }
}

async function sendPush(targetUser, title, body) {
  const deviceDoc = await getFirestore().collection('devices').doc(targetUser).get();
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
      await getFirestore().collection('devices').doc(targetUser).delete();
    }
  }
}

exports.sendShoppingNotification = onDocumentCreated(
  'notifications/{docId}',
  async (event) => {
    const { targetUser, title, body } = event.data.data();
    const settingsDoc = await getFirestore().collection('settings').doc(targetUser).get();
    const notifMode = settingsDoc.exists && settingsDoc.data().notificationSettings
      ? settingsDoc.data().notificationSettings.mode
      : 'instant';
    if (notifMode === 'roundup') return;
    await sendPush(targetUser, title, body);
  }
);

async function sendRoundups(timeKey) {
  const db = getFirestore();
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
      luna_update:    (items) => `🐾 ${items.length} Luna update${items.length > 1 ? 's' : ''}`,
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
    await sendPush(targetUser, greeting, body);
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
    if (!(await requireMember(req, res))) return;
    const { targetUser } = req.body;
    if (!['Lottie', 'Jonny'].includes(targetUser)) { res.status(400).send('Bad targetUser'); return; }
    const title = '💜 Good evening!';
    const body  = [
      '✨ 2 new memories added',
      '❤️ 1 glimmer reaction',
      '🛒 2 shopping updates',
      '📅 1 plan tomorrow',
      'Tap to catch up →',
    ].join('\n');
    await sendPush(targetUser, title, body);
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

const HOUSEHOLD = ['Lottie', 'Jonny'];
const TZ = 'Europe/London';

async function notifyBoth({ type, icon, title, body, deepLink }) {
  const db = getFirestore();
  await Promise.all(HOUSEHOLD.map(targetUser => db.collection('notifications').add({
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
    const db = getFirestore();
    const today = londonToday();

    // Plans happening today (including repeating ones) — one reminder listing them all
    const plansSnap = await db.collection('calendar').get();
    const plans = plansSnap.docs.map(d => ({ id: d.id, ...d.data() }))
      .filter(p => planNextDate(p, today) === today)
      .sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
    if (plans.length) {
      const body = plans.map(p => (p.time ? fmtTime(p.time) + (p.endTime ? '–' + fmtTime(p.endTime) : '') + ' ' : '') + p.title).join(' · ');
      await notifyBoth({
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

      await notifyBoth({
        type: 'birthday', icon: '🎂',
        title: `🎂 ${b.name}'s birthday ${days === 1 ? 'is tomorrow' : 'is in a week'}${turning}`,
        body: giftLine,
        deepLink: { section: 'birthdays', birthdayId: doc.id },
      });
    }
  }
);

// ── Every hour: aquarium maintenance that has fallen due ─────────────
// Same rules as the app (js/aquarium): a task is due once lastDone + freqDays
// has passed (or it has a schedule but was never done). `remindedFor` stamps the
// due cycle so a reminder is only sent once — shared with the app's own check,
// so the two never double up.
exports.sendAquariumReminders = onSchedule(
  { schedule: '0 * * * *', timeZone: TZ, region: 'europe-west2' },
  async () => {
    const db = getFirestore();
    const tanks = await db.collection('aquariumTanks').get();
    for (const tankDoc of tanks.docs) {
      const tank = tankDoc.data();
      for (const [taskId, task] of Object.entries(tank.tasks || {})) {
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
        await notifyBoth({
          type: 'aquarium', icon: '🐠',
          title: `${task.icon || '🐠'} ${tank.name || 'Tank'}: ${task.label}`,
          body, deepLink: { section: 'aquarium', tankId: tankDoc.id },
        });
      }
    }
  }
);
