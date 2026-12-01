/**
 * Storage rules tests (storage.rules) — run against the Storage + Firestore emulators.
 *
 *   npm install --no-save firebase-tools @firebase/rules-unit-testing firebase
 *   npx firebase emulators:exec --only storage,firestore --project jottie-test "node tests/storage.rules.test.mjs"
 *
 * Needs firebase.json emulator ports storage 9199 / firestore 8087 (or change below).
 * Behind an HTTP proxy, unset HTTP(S)_PROXY for the emulators or cross-service lookups fail.
 */
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';
import { ref, uploadString, getBytes, deleteObject } from 'firebase/storage';
import fs from 'fs';
const env = await initializeTestEnvironment({ projectId: 'jottie-test',
  storage: { rules: fs.readFileSync(new URL('../storage.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 9199 },
  firestore: { rules: fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8087 } });
await env.withSecurityRulesDisabled(async c => {
  await setDoc(doc(c.firestore(), 'households/FREE'), { members: ['fran'], plan: 'free' });
  await setDoc(doc(c.firestore(), 'households/PLUS'), { members: ['pat'], plan: 'plus' });
  await setDoc(doc(c.firestore(), 'users/lottie'), { legacy: true });
  await uploadString(ref(c.storage(), 'households/FREE/glimmers/old.jpg'), 'x');
  await uploadString(ref(c.storage(), 'glimmers/legacy.jpg'), 'x');
  await uploadString(ref(c.storage(), 'households/FREE/glimmers/keep.jpg'), 'x');
});
const st = (uid) => env.authenticatedContext(uid).storage();
let pass = 0, fail = 0;
async function t(n, p, ok) { try { await (ok ? assertSucceeds(p) : assertFails(p)); pass++; console.log('  ✓', n); } catch (e) { fail++; console.log('  ✗', n, e.message.split('\n')[0]); } }
await t('Plus member uploads a photo', uploadString(ref(st('pat'), 'households/PLUS/glimmers/a.jpg'), 'x'), true);
await t('Free member cannot upload a photo', uploadString(ref(st('fran'), 'households/FREE/glimmers/b.jpg'), 'x'), false);
await t('Free member can view existing photos', getBytes(ref(st('fran'), 'households/FREE/glimmers/old.jpg')), true);
await t('Free member can delete a photo', deleteObject(ref(st('fran'), 'households/FREE/glimmers/old.jpg')), true);
await t('Another household cannot read your photos', getBytes(ref(st('pat'), 'households/FREE/glimmers/keep.jpg')), false);
await t('Non-legacy users cannot read the old top-level photos', getBytes(ref(st('pat'), 'glimmers/legacy.jpg')), false);
await t('Legacy user reads old top-level photo', getBytes(ref(st('lottie'), 'glimmers/legacy.jpg')), true);
console.log(`${pass} passed, ${fail} failed`); await env.cleanup(); process.exit(fail ? 1 : 0);
