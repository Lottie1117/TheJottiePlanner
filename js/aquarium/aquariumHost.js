/**
 * Aquarium — Host bridge
 * ───────────────────────
 * The ONLY place the aquarium module touches the app around it (Jottie today,
 * the standalone aquarium app later). Every other file in js/aquarium/ goes
 * through AQ_HOST instead of calling Jottie globals directly, so splitting the
 * aquarium out means writing a new version of this one file.
 *
 * Rules for new aquarium code:
 *   - keep it inside js/aquarium/ and styles/aquarium.css
 *   - reach the outside world only through AQ_HOST (add a hook here if needed)
 *   - store data only in aquarium* collections (never in Jottie's shared lists)
 *   - gate paid features with AQ_HOST.has('<aquarium feature>'), never the
 *     Jottie plan directly, so they can map to the aquarium app's own plan
 */

const AQ_HOST = {
  // ── Data ─────────────────────────────────────────────────────────
  /** Firestore handle scoped to the signed-in household (null until ready). */
  db: () => (typeof db !== 'undefined' && db) || null,
  now: () => firebase.firestore.Timestamp.now(),
  fromDate: d => firebase.firestore.Timestamp.fromDate(d),
  deleteField: () => firebase.firestore.FieldValue.delete(),
  serverTime: () => firebase.firestore.FieldValue.serverTimestamp(),

  // ── People ───────────────────────────────────────────────────────
  /** The signed-in person's display name (stamped on logs), or null. */
  me: () => (typeof me !== 'undefined' && me) || null,
  /** Everyone who shares these tanks (gets reminders). */
  people: () => (typeof hhMemberNames === 'function' ? hhMemberNames() : [U1(), U2()]).filter(Boolean),

  // ── Paid features ────────────────────────────────────────────────
  /**
   * Aquarium-specific feature check. In Jottie the whole Aquarium section is
   * already part of Plus, so everything inside it is unlocked. The standalone
   * app will map these to its own plan (e.g. 'unlimitedTanks', 'fullHistory').
   */
  has: feature => true,
  // Name on shared pictures ("made with …")
  appName: 'Jottie',

  // ── UI ───────────────────────────────────────────────────────────
  esc: s => esc(s),
  toast: (msg, action) => showToast(msg, action),
  confirm: (msg, opts) => appConfirm(msg, opts),
  prompt: (msg, opts) => appPrompt(msg, opts),
  openSheet: section => openBottomSheet(section),
  closeSheet: () => closeBottomSheet(),
  /** Local YYYY-MM-DD for today (feeding resets, date inputs). */
  todayKey: () => lunaDateKey(),

  // ── Per-device settings ──────────────────────────────────────────
  /** Small key/value store on this device (aquarium settings, "played today" marks). Never throws. */
  local: {
    get: k => { try { return localStorage.getItem('aq:' + k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem('aq:' + k, v); } catch (e) {} },
  },

  // ── Photos (glimmers) ────────────────────────────────────────────
  /** Shrink a picked image file to a JPEG blob (max 1200px). */
  compressPhoto: file => compressImage(file),
  /** Upload a JPEG blob to the household's aquarium folder → { url, path }. */
  uploadPhoto: async blob => {
    const path = `households/${HH.id}/aquarium/${Date.now()}_${Math.random().toString(36).slice(2)}.jpg`;
    const ref = storage.ref(path);
    await ref.put(blob, { contentType: 'image/jpeg' });
    return { url: await ref.getDownloadURL(), path };
  },
  deletePhoto: path => storage.ref(path).delete().catch(() => {}),

  // ── Navigation ───────────────────────────────────────────────────
  goTo: section => navTo(section),
  /** Tell the host which floating "+" button context we're in. */
  setFab: context => { if (typeof updateFabForSection === "function") updateFabForSection(context); },

  // ── Dashboard ────────────────────────────────────────────────────
  dashEditing: () => typeof dashIsEditing === 'function' && dashIsEditing(),
  dashRebuild: () => { if (typeof dashRebuildGrid === "function") dashRebuildGrid(); },

  // ── Notifications ────────────────────────────────────────────────
  /** In-app bell + push to everyone in AQ_HOST.people(). */
  notifyAll: ({ icon, title, subtitle, deepLink }) => {
    const d = AQ_HOST.db();
    if (!d) return;
    AQ_HOST.people().forEach(targetUser => {
      d.collection('notifications').add({
        targetUser, type: 'aquarium', icon, title, subtitle, body: subtitle,
        deepLink: deepLink || null, read: false,
        createdAt: AQ_HOST.serverTime(),
      }).catch(e => console.warn('aq notify:', e));
    });
  },
};

window.AQ_HOST = AQ_HOST;
