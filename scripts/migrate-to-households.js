#!/usr/bin/env node
/**
 * One-off: move the original (pre-household) data into a household.
 * ─────────────────────────────────────────────────────────────────
 * Before households, everything lived in top-level collections (shopping,
 * calendar, notes, …) shared by the people in `allowedUsers`. This copies all
 * of it — including sub-collections like notes/{id}/items — into
 * households/{hid}/…, creates the household and both profiles, and makes the
 * --owner the admin (so they can generate start-a-household codes).
 *
 * The original collections are left untouched as a backup (the new security
 * rules close them off). Safe to run again: it reuses the same household and
 * overwrites the copies with the same ids.
 *
 * Run from the repo folder in Cloud Shell:
 *   node scripts/migrate-to-households.js --owner you@gmail.com            (dry run — shows what it would do)
 *   node scripts/migrate-to-households.js --owner you@gmail.com --commit   (does it)
 * Optional: --name "Lottie & Jonny"   --project jottieplans
 */
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');

const args = process.argv.slice(2);
const arg = (name, dflt) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : dflt; };
const COMMIT = args.includes('--commit');
const OWNER = (arg('owner') || '').toLowerCase();
const PROJECT = arg('project', process.env.GCLOUD_PROJECT || 'jottieplans');

// Collections that are not household data
const SYSTEM = new Set(['allowedUsers', 'users', 'households', 'householdInvites', 'creationCodes']);
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => { const c = Array.from({ length: 8 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join(''); return c.slice(0, 4) + '-' + c.slice(4); };

async function main() {
  if (!OWNER) { console.error('Please pass --owner <your google email>'); process.exit(1); }
  initializeApp({ projectId: PROJECT });
  const db = getFirestore(), auth = getAuth();
  console.log(`Project: ${PROJECT}   ${COMMIT ? 'COMMIT' : 'DRY RUN (add --commit to do it)'}\n`);

  // 1. The people: everyone on the old allow-list, with the name you gave them there
  const allowed = (await db.collection('allowedUsers').get()).docs;
  if (!allowed.length) throw new Error('allowedUsers is empty — nothing to migrate.');
  const people = [];
  for (const d of allowed) {
    const email = d.id.toLowerCase();
    let user;
    try { user = await auth.getUserByEmail(email); }
    catch (e) { throw new Error(`${email} hasn't signed in to the app yet — ask them to sign in once, then run this again.`); }
    people.push({ uid: user.uid, email, name: (d.data().name || email.split('@')[0]).trim() });
  }
  people.sort((a, b) => (a.email === OWNER ? -1 : b.email === OWNER ? 1 : 0));
  const owner = people[0];
  if (owner.email !== OWNER) throw new Error(`--owner ${OWNER} isn't in allowedUsers.`);
  console.log('People:'); people.forEach(p => console.log(`  ${p.name}${p === owner ? ' (owner, admin)' : ''}`));

  // 2. Household (reuse if already created by an earlier run)
  const existing = await db.collection('users').doc(owner.uid).get();
  const hid = (existing.exists && existing.data().householdId) || db.collection('households').doc().id;
  const hhRef = db.collection('households').doc(hid);
  const hhSnap = await hhRef.get();
  const householdName = arg('name') || (hhSnap.exists && hhSnap.data().name) || people.map(p => p.name).join(' & ');
  const inviteCode = (hhSnap.exists && hhSnap.data().inviteCode) || newCode();
  console.log(`\nHousehold: "${householdName}" (${hhSnap.exists ? 'existing' : 'new'})\n`);

  // 3. Copy every top-level collection (and its sub-collections) into the household
  const writer = COMMIT ? db.bulkWriter() : null;
  const counts = {};
  async function copyCollection(srcCol, destCol, label) {
    const refs = await srcCol.listDocuments();   // includes "empty" parents of sub-collections
    for (const ref of refs) {
      const snap = await ref.get();
      const dest = destCol.doc(ref.id);
      if (snap.exists) {
        counts[label] = (counts[label] || 0) + 1;
        if (writer) writer.set(dest, snap.data());
      }
      for (const sub of await ref.listCollections()) {
        await copyCollection(sub, dest.collection(sub.id), `${label}/${sub.id}`);
      }
    }
  }
  for (const col of await db.listCollections()) {
    if (SYSTEM.has(col.id)) continue;
    await copyCollection(col, hhRef.collection(col.id), col.id);
  }
  console.log('Documents to copy:');
  Object.entries(counts).sort().forEach(([k, n]) => console.log(`  ${k.padEnd(32)} ${n}`));

  // 4. Household, invite and profiles
  if (writer) {
    const now = FieldValue.serverTimestamp();
    writer.set(hhRef, {
      name: householdName,
      members: people.map(p => p.uid),
      memberNames: Object.fromEntries(people.map(p => [p.uid, p.name])),
      ownerUid: owner.uid, inviteCode, createdWith: 'migration',
      createdAt: hhSnap.exists ? hhSnap.data().createdAt : now,
    }, { merge: true });
    writer.set(db.collection('householdInvites').doc(inviteCode), { householdId: hid, householdName, createdBy: owner.uid, createdAt: now }, { merge: true });
    for (const p of people) {
      writer.set(db.collection('users').doc(p.uid), {
        name: p.name, email: p.email, householdId: hid, legacy: true, admin: p === owner, createdAt: now,
      }, { merge: true });
    }
    await writer.close();
    console.log(`\n✔ Done. Household id: ${hid}`);
  } else {
    console.log('\nDry run only — nothing was written. Run again with --commit.');
  }
}

main().catch(e => { console.error('\n✖ ' + e.message); process.exit(1); });
