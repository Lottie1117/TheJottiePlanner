/**
 * Security rules tests (firestore.rules) — run against the Firestore emulator.
 *
 *   npm install --no-save firebase-tools @firebase/rules-unit-testing firebase
 *   npx firebase emulators:exec --only firestore --project jottie-test "node tests/firestore.rules.test.mjs"
 *
 * (Needs a firebase.json "emulators.firestore.port" of 8085, or change the port below.)
 */
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, getDocs, collection, writeBatch, arrayUnion, serverTimestamp, deleteDoc } from 'firebase/firestore';
import fs from 'fs';

const env = await initializeTestEnvironment({ projectId: 'jottie-test', firestore: { rules: fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8085 } });
await env.withSecurityRulesDisabled(async c => {
  const d = c.firestore();
  await setDoc(doc(d, 'households/H1'), { name: 'L&J', members: ['lottie', 'jonny'], memberNames: { lottie: 'Lottie', jonny: 'Jonny' }, ownerUid: 'lottie', inviteCode: 'AAAA-BBBB' });
  await setDoc(doc(d, 'households/H2'), { name: 'Sam', members: ['sam'], memberNames: { sam: 'Sam' }, ownerUid: 'sam', inviteCode: 'H2IN-VITE' });
  await setDoc(doc(d, 'householdInvites/H2IN-VITE'), { householdId: 'H2', householdName: 'Sam' });
  await setDoc(doc(d, 'householdInvites/AAAA-BBBB'), { householdId: 'H1', householdName: 'L&J' });
  await setDoc(doc(d, 'users/lottie'), { name: 'Lottie', householdId: 'H1', admin: true, legacy: true });
  await setDoc(doc(d, 'users/jonny'), { name: 'Jonny', householdId: 'H1', legacy: true });
  await setDoc(doc(d, 'households/H1/shopping/s1'), { name: 'Milk' });
  await setDoc(doc(d, 'households/H1/notes/n1/items/i1'), { text: 'x' });
  await setDoc(doc(d, 'households/H1/xmasRecipients/secret'), { name: 'Jonny', private: true, ownerEmail: 'lottie@x.com' });
  await setDoc(doc(d, 'households/H1/xmasRecipients/mum'), { name: 'Mum', private: false, ownerEmail: 'jonny@x.com' });
  await setDoc(doc(d, 'creationCodes/CODE-0001'), { usedBy: null, createdBy: 'lottie' });
  await setDoc(doc(d, 'shopping/legacy1'), { name: 'old' });
});

const as = (uid, email) => env.authenticatedContext(uid, { email: email || uid + '@x.com', email_verified: true }).firestore();
const L = as('lottie'), J = as('jonny'), S = as('sam'), anon = env.unauthenticatedContext().firestore();
let pass = 0, fail = 0;
async function t(name, p, expectOk) {
  try { await (expectOk ? assertSucceeds(p) : assertFails(p)); pass++; console.log('  ✓', name); }
  catch (e) { fail++; console.log('  ✗ FAILED:', name, '-', e.message.split('\n')[0]); }
}

console.log('Household data');
await t('Lottie reads her shopping', getDoc(doc(L, 'households/H1/shopping/s1')), true);
await t('Jonny writes shopping', setDoc(doc(J, 'households/H1/shopping/s2'), { name: 'Eggs' }), true);
await t('Nested subcollection (notes/items) readable by member', getDoc(doc(J, 'households/H1/notes/n1/items/i1')), true);
await t('Sam cannot read L&J shopping', getDoc(doc(S, 'households/H1/shopping/s1')), false);
await t('Sam cannot list L&J shopping', getDocs(collection(S, 'households/H1/shopping')), false);
await t('Sam cannot write into L&J', setDoc(doc(S, 'households/H1/shopping/x'), { a: 1 }), false);
await t('Signed-out cannot read', getDoc(doc(anon, 'households/H1/shopping/s1')), false);
await t('Old top-level collections closed', getDoc(doc(L, 'shopping/legacy1')), false);
await t('Household doc readable by member', getDoc(doc(J, 'households/H1')), true);
await t('Household doc not readable by others', getDoc(doc(S, 'households/H1')), false);

console.log('Christmas privacy');
await t('Lottie sees her private person', getDoc(doc(L, 'households/H1/xmasRecipients/secret')), true);
await t('Jonny cannot see Lottie\'s private person', getDoc(doc(J, 'households/H1/xmasRecipients/secret')), false);
await t('Jonny sees shared person', getDoc(doc(J, 'households/H1/xmasRecipients/mum')), true);

console.log('Profiles');
await t('Read own profile', getDoc(doc(J, 'users/jonny')), true);
await t('Cannot read someone else\'s profile', getDoc(doc(J, 'users/lottie')), false);
await t('Cannot make yourself admin', updateDoc(doc(J, 'users/jonny'), { admin: true }), false);
await t('New user cannot create profile with admin', setDoc(doc(as('eve'), 'users/eve'), { name: 'Eve', admin: true }), false);
await t('Can update own name', updateDoc(doc(J, 'users/jonny'), { name: 'Jon' }), true);

console.log('Start a household');
const alex = as('alex');
{
  const b = writeBatch(alex);
  b.set(doc(alex, 'households/H3'), { name: 'Alex', members: ['alex'], memberNames: { alex: 'Alex' }, ownerUid: 'alex', inviteCode: 'ALEX-INVT', createdWith: 'CODE-0001', createdAt: serverTimestamp() });
  b.update(doc(alex, 'creationCodes/CODE-0001'), { usedBy: 'alex', usedAt: serverTimestamp(), householdId: 'H3' });
  b.set(doc(alex, 'householdInvites/ALEX-INVT'), { householdId: 'H3', householdName: 'Alex', createdBy: 'alex' });
  b.set(doc(alex, 'users/alex'), { name: 'Alex', householdId: 'H3' }, { merge: true });
  await t('Alex starts a household with an unused code', b.commit(), true);
}
{
  const bob = as('bob');
  const b = writeBatch(bob);
  b.set(doc(bob, 'households/H4'), { name: 'Bob', members: ['bob'], ownerUid: 'bob', createdWith: 'CODE-0001' });
  b.update(doc(bob, 'creationCodes/CODE-0001'), { usedBy: 'bob', householdId: 'H4' });
  await t('Bob cannot reuse a spent code', b.commit(), false);
  await t('Bob cannot start a household without a code', setDoc(doc(bob, 'households/H5'), { name: 'Bob', members: ['bob'], ownerUid: 'bob' }), false);
  await t('Bob cannot use a made-up code', setDoc(doc(bob, 'households/H6'), { name: 'Bob', members: ['bob'], ownerUid: 'bob', createdWith: 'FAKE-CODE' }), false);
}

console.log('Join a household');
const casey = as('casey');
await t('Anyone signed in can look up an invite', getDoc(doc(casey, 'householdInvites/H2IN-VITE')), true);
await t('Casey cannot join H1 with H2\'s invite', updateDoc(doc(casey, 'households/H1'), { members: arrayUnion('casey'), 'memberNames.casey': 'C', joinedWith: 'H2IN-VITE' }), false);
{
  const b = writeBatch(casey);
  b.update(doc(casey, 'households/H2'), { members: arrayUnion('casey'), 'memberNames.casey': 'Casey', joinedWith: 'H2IN-VITE' });
  b.set(doc(casey, 'users/casey'), { name: 'Casey', householdId: 'H2' }, { merge: true });
  await t('Casey joins H2 with its invite', b.commit(), true);
}
await t('Casey can now read H2', getDoc(doc(casey, 'households/H2')), true);
await t('A third person cannot join a full household', updateDoc(doc(as('dana'), 'households/H2'), { members: arrayUnion('dana'), 'memberNames.dana': 'D', joinedWith: 'H2IN-VITE' }), false);
await t('Joiner cannot sneak other changes in', updateDoc(doc(as('erin'), 'households/H3'), { members: arrayUnion('erin'), ownerUid: 'erin', joinedWith: 'ALEX-INVT' }), false);
await t('Member cannot remove their partner', updateDoc(doc(S, 'households/H2'), { members: ['sam'] }), false);
await t('Member can rename the household', updateDoc(doc(S, 'households/H2'), { name: 'Sam & Casey' }), true);

console.log('Invites & admin codes');
{
  const b = writeBatch(J);
  b.set(doc(J, 'householdInvites/NEWW-CODE'), { householdId: 'H1', createdBy: 'jonny' });
  b.delete(doc(J, 'householdInvites/AAAA-BBBB'));
  b.update(doc(J, 'households/H1'), { inviteCode: 'NEWW-CODE' });
  await t('Member can replace their invite code', b.commit(), true);
}
await t('Non-member cannot create an invite for H1', setDoc(doc(S, 'householdInvites/HACK-CODE'), { householdId: 'H1' }), false);
await t('Admin (Lottie) can create a start code', setDoc(doc(L, 'creationCodes/NEW1-CODE'), { usedBy: null, createdBy: 'lottie' }), true);
await t('Admin can list start codes', getDocs(collection(L, 'creationCodes')), true);
await t('Non-admin cannot create start codes', setDoc(doc(J, 'creationCodes/JON1-CODE'), { usedBy: null }), false);
await t('Non-admin cannot list start codes', getDocs(collection(J, 'creationCodes')), false);
await t('Admin can delete a start code', deleteDoc(doc(L, 'creationCodes/NEW1-CODE')), true);

console.log('Plans (Free / Plus)');
await env.withSecurityRulesDisabled(async c => {
  const d = c.firestore();
  await setDoc(doc(d, 'households/FREE'), { name: 'Free', members: ['fran'], memberNames: { fran: 'Fran' }, ownerUid: 'fran', plan: 'free' });
  await setDoc(doc(d, 'households/PLUS'), { name: 'Plus', members: ['pat'], memberNames: { pat: 'Pat' }, ownerUid: 'pat', plan: 'plus' });
  await setDoc(doc(d, 'households/FREE/glimmers/old'), { text: 'old photo', images: ['https://x/old.jpg'], hearts: [] });
  await setDoc(doc(d, 'creationCodes/PLUS-CODE'), { usedBy: null, plan: 'plus' });
  await setDoc(doc(d, 'creationCodes/FREE-CODE'), { usedBy: null, plan: 'free' });
});
const fran = as('fran'), pat = as('pat');
await t('Member cannot give their household Plus', updateDoc(doc(fran, 'households/FREE'), { plan: 'plus' }), false);
await t('Admin can switch a household to Plus', updateDoc(doc(L, 'households/PLUS'), { plan: 'free' }), true);
await t('Admin switches it back', updateDoc(doc(L, 'households/PLUS'), { plan: 'plus' }), true);
await t('Admin cannot change anything else on another household', updateDoc(doc(L, 'households/PLUS'), { name: 'Hacked' }), false);
await t('Admin can list all households', getDocs(collection(L, 'households')), true);
await t('Non-admin cannot list households', getDocs(collection(fran, 'households')), false);
await t('Free: text glimmer allowed', setDoc(doc(fran, 'households/FREE/glimmers/g1'), { text: 'hi', images: [] }), true);
await t('Free: photo glimmer blocked', setDoc(doc(fran, 'households/FREE/glimmers/g2'), { text: 'hi', images: ['https://x/p.jpg'] }), false);
await t('Free: can still heart an old photo glimmer', updateDoc(doc(fran, 'households/FREE/glimmers/old'), { hearts: ['fran'] }), true);
await t('Free: can delete a glimmer', deleteDoc(doc(fran, 'households/FREE/glimmers/g1')), true);
await t('Plus: photo glimmer allowed', setDoc(doc(pat, 'households/PLUS/glimmers/g2'), { text: 'hi', images: ['https://x/p.jpg'] }), true);
await t('Free: aquarium writes blocked', setDoc(doc(fran, 'households/FREE/aquariumTanks/t1'), { name: 'Tank' }), false);
await t('Free: aquarium reads still fine', getDocs(collection(fran, 'households/FREE/aquariumTanks')), true);
await t('Plus: aquarium writes allowed', setDoc(doc(pat, 'households/PLUS/aquariumTanks/t1'), { name: 'Tank' }), true);
await t('Free: aquarium products blocked', setDoc(doc(fran, 'households/FREE/aquariumProducts/p1'), { name: 'Prime' }), false);
await t('Plus: aquarium products allowed', setDoc(doc(pat, 'households/PLUS/aquariumProducts/p1'), { name: 'Prime' }), true);
await t('Free: tap water tests blocked', setDoc(doc(fran, 'households/FREE/aquariumTapWater/w1'), { nitrate: 20 }), false);
await t('Plus: tap water tests allowed', setDoc(doc(pat, 'households/PLUS/aquariumTapWater/w1'), { nitrate: 20 }), true);
await t('Plus: products not visible to another household', getDocs(collection(fran, 'households/PLUS/aquariumProducts')), false);
await t('Free: Home Sweet Home writes blocked', setDoc(doc(fran, 'households/FREE/homeRooms/r1'), { x: 1 }), false);
{
  const gus = as('gus');
  const bad = writeBatch(gus);
  bad.set(doc(gus, 'households/GUS1'), { name: 'Gus', members: ['gus'], ownerUid: 'gus', createdWith: 'FREE-CODE', plan: 'plus' });
  bad.update(doc(gus, 'creationCodes/FREE-CODE'), { usedBy: 'gus', householdId: 'GUS1' });
  await t('Cannot start a Plus household with a Free code', bad.commit(), false);
  const ok = writeBatch(gus);
  ok.set(doc(gus, 'households/GUS2'), { name: 'Gus', members: ['gus'], ownerUid: 'gus', createdWith: 'PLUS-CODE', plan: 'plus' });
  ok.update(doc(gus, 'creationCodes/PLUS-CODE'), { usedBy: 'gus', householdId: 'GUS2' });
  await t('A Plus code starts a Plus household', ok.commit(), true);
}

console.log(`\n${pass} passed, ${fail} failed`);
await env.cleanup();
process.exit(fail ? 1 : 0);
