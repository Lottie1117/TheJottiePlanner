/**
 * Aquarium — Glimmers
 * ────────────────────
 * Little moments from a tank: a note, an optional photo, and the fish it's about.
 *   aquariumTanks/{id}/glimmers/{doc} = { at, text, by, images: [url], paths: [storage path], fish: [names] }
 * They show in the History timeline (with a Glimmers filter) and on each fish's sheet.
 * Photos go to households/{hid}/aquarium/ in Storage (already allowed by the rules).
 * In the standalone app Glimmers become their own section.
 */

let _aqGlim = null;          // { id?, entry?, blob, previewUrl, fish: Set, removePhoto }

/** Names you can tag in a tank: each named fish, then each species. */
function _aqGlimTags(tank) {
  const out = [];
  (tank.fish || []).forEach(f => {
    if ((Number(f.qty) || 1) === 1 && f.nick) out.push(f.nick);
    (f.names || []).forEach(n => out.push(n));
    out.push(f.name);
  });
  return [...new Set(out.filter(Boolean))];
}

function aqOpenGlimmerSheet(opts) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const entry = opts && opts.id ? (_aqLogs.glimmers || []).find(g => g.id === opts.id) : null;
  _aqGlim = { id: entry ? entry.id : null, entry, blob: null, previewUrl: null, removePhoto: false,
              fish: new Set(entry ? entry.fish || [] : opts && opts.fish ? [opts.fish] : []) };
  _aqOpenSheet('aquarium-glimmer', entry ? '✨ Edit glimmer' : '✨ New glimmer');
  _aqRenderGlimmerSheet();
}

function _aqRenderGlimmerSheet() {
  const el = document.getElementById('aq-glimmer-sheet'); if (!el || !_aqGlim) return;
  const tank = aqTankById(_aqOpenTankId), g = _aqGlim, e = g.entry;
  const text = (document.getElementById('aq-glim-text') || {}).value ?? (e ? e.text : '');
  const photo = g.previewUrl || (!g.removePhoto && e && (e.images || [])[0]) || null;
  const tags = _aqGlimTags(tank);
  el.innerHTML = `
    <textarea id="aq-glim-text" placeholder="What happened? e.g. Bubbles built a bubble nest! 🫧" maxlength="500">${aqEsc(text)}</textarea>
    ${photo ? `
      <div class="aq-glim-preview"><img src="${aqEsc(photo)}" alt=""><button onclick="aqGlimRemovePhoto()" aria-label="Remove photo">✕</button></div>`
    : `<label class="aq-glim-photo">📷 Add a photo <span class="aq-opt">(optional)</span>
         <input type="file" accept="image/*" onchange="aqGlimPickPhoto(this)" hidden></label>`}
    ${tags.length ? `
      <div class="aq-form-label">Who's it about? <span class="aq-opt">(optional)</span></div>
      <div class="aq-chart-pills">${tags.map(t => `<button class="aq-chart-pill${g.fish.has(t) ? ' active' : ''}" onclick="aqGlimTag(this)" data-tag="${aqEsc(t)}">${aqEsc(t)}</button>`).join('')}</div>` : ''}
    <button class="aq-btn-primary" id="aq-glim-save" onclick="aqSaveGlimmer()">${e ? 'Save changes' : 'Save glimmer'}</button>
    ${e ? '<button class="aq-btn-ghost aq-btn-danger aq-wide-btn" onclick="aqDeleteGlimmer()">🗑 Delete glimmer</button>' : ''}`;
}

function aqGlimTag(btn) {
  const t = btn.dataset.tag;
  if (_aqGlim.fish.has(t)) _aqGlim.fish.delete(t); else _aqGlim.fish.add(t);
  btn.classList.toggle('active');
}

async function aqGlimPickPhoto(input) {
  const file = input.files && input.files[0]; if (!file || !_aqGlim) return;
  try {
    AQ_HOST.toast('⏳ Preparing photo…');
    _aqGlim.blob = await AQ_HOST.compressPhoto(file);
    if (_aqGlim.previewUrl) URL.revokeObjectURL(_aqGlim.previewUrl);
    _aqGlim.previewUrl = URL.createObjectURL(_aqGlim.blob);
    _aqRenderGlimmerSheet();
  } catch (e) { AQ_HOST.toast('⚠️ Could not use that photo — try another'); }
}

function aqGlimRemovePhoto() {
  if (_aqGlim.previewUrl) URL.revokeObjectURL(_aqGlim.previewUrl);
  Object.assign(_aqGlim, { blob: null, previewUrl: null, removePhoto: true });
  _aqRenderGlimmerSheet();
}

async function aqSaveGlimmer() {
  const tank = aqTankById(_aqOpenTankId), g = _aqGlim; if (!tank || !g) return;
  const text = document.getElementById('aq-glim-text').value.trim();
  if (!text && !g.blob && !(g.entry && (g.entry.images || []).length && !g.removePhoto)) { AQ_HOST.toast('✏️ Write something or add a photo'); return; }
  const btn = document.getElementById('aq-glim-save');
  btn.disabled = true; btn.textContent = g.blob ? '📤 Uploading…' : '💾 Saving…';
  try {
    const old = g.entry || {};
    let images = g.removePhoto ? [] : old.images || [], paths = g.removePhoto ? [] : old.paths || [];
    if (g.blob) { const up = await AQ_HOST.uploadPhoto(g.blob); images = [up.url]; paths = [up.path]; }
    // A replaced or removed photo is tidied out of storage
    (old.paths || []).filter(p => !paths.includes(p)).forEach(p => AQ_HOST.deletePhoto(p));
    const data = { text, images, paths, fish: [...g.fish] };
    const col = AQ_HOST.db().collection('aquariumTanks').doc(tank.id).collection('glimmers');
    if (g.id) await col.doc(g.id).update(data);
    else await col.add({ ...data, at: AQ_HOST.now(), by: AQ_HOST.me() });
    if (g.previewUrl) URL.revokeObjectURL(g.previewUrl);
    _aqGlim = null;
    AQ_HOST.closeSheet();
    AQ_HOST.toast(g.id ? '✨ Glimmer updated' : '✨ Glimmer saved');
  } catch (e) {
    console.warn('aqSaveGlimmer:', e);
    btn.disabled = false; btn.textContent = g.id ? 'Save changes' : 'Save glimmer';
    AQ_HOST.toast('⚠️ Could not save');
  }
}

async function aqDeleteGlimmer() {
  const tank = aqTankById(_aqOpenTankId), g = _aqGlim; if (!tank || !g || !g.id) return;
  const ok = await AQ_HOST.confirm('Delete this glimmer?', { title: 'Delete glimmer', confirmLabel: 'Delete', danger: true });
  if (!ok) return;
  AQ_HOST.closeSheet();
  await AQ_HOST.db().collection('aquariumTanks').doc(tank.id).collection('glimmers').doc(g.id).delete();
  (g.entry.paths || []).forEach(p => AQ_HOST.deletePhoto(p));
  _aqGlim = null;
  AQ_HOST.toast('Glimmer deleted');
}

/** Full-screen photo. */
function aqGlimView(url) {
  let v = document.getElementById('aq-photo-view');
  if (!v) {
    v = document.createElement('div'); v.id = 'aq-photo-view';
    v.onclick = () => v.classList.remove('open');
    document.body.appendChild(v);
  }
  v.innerHTML = `<img src="${aqEsc(url)}" alt="">`;
  v.classList.add('open');
}

/** History rows for glimmers. */
function _aqGlimmerEntries() {
  return (_aqLogs.glimmers || []).map(g => ({
    t: g.at && g.at.toMillis ? g.at.toMillis() : 0, kind: 'glimmer', icon: '✨',
    title: aqEsc(g.text || 'Photo'),
    sub: `${(g.images || [])[0] ? `<img class="aq-glim-thumb" src="${aqEsc(g.images[0])}" alt="" loading="lazy" onclick="event.stopPropagation(); aqGlimView('${aqEsc(g.images[0])}')">` : ''}${(g.fish || []).length ? `<span class="aq-glim-tags">${g.fish.map(aqEsc).join(' · ')}</span>` : ''}`,
    action: `<button class="aq-log-edit" onclick="aqOpenGlimmerSheet({ id: '${g.id}' })" aria-label="Edit glimmer"><span class="aq-pencil">✎</span></button>`,
  }));
}

/** A fish's glimmers (by its nickname, names or species) for its sheet. */
function aqFishGlimmersHtml(f) {
  const keys = new Set([f.nick, f.name, ...(f.names || [])].filter(Boolean));
  const mine = (_aqLogs.glimmers || []).filter(g => (g.fish || []).some(n => keys.has(n)));
  const who = (Number(f.qty) || 1) === 1 && f.nick ? f.nick : f.nick || f.name;
  return `
    <div class="aq-fs-glims">
      ${mine.slice(0, 3).map(g => `
        <div class="aq-fs-glim" onclick="AQ_HOST.closeSheet(); aqOpenGlimmerSheet({ id: '${g.id}' })" role="button">
          ${(g.images || [])[0] ? `<img src="${aqEsc(g.images[0])}" alt="" loading="lazy">` : '<span>✨</span>'}
          <div><div class="aq-fs-glim-text">${aqEsc(g.text || 'Photo')}</div><div class="aq-fs-glim-when">${aqFmtDay(g.at)}</div></div>
        </div>`).join('')}
      <button class="aq-btn-ghost" onclick="AQ_HOST.closeSheet(); aqOpenGlimmerSheet({ fish: '${aqEsc(who).replace(/'/g, "\\'")}' })">✨ Add a glimmer about ${aqEsc(who)}</button>
      ${mine.length > 3 ? `<button class="aq-link-btn" onclick="AQ_HOST.closeSheet(); aqHistoryFilter('glimmer')">See all ${mine.length}</button>` : ''}
    </div>`;
}

Object.assign(window, {
  aqOpenGlimmerSheet, aqGlimTag, aqGlimPickPhoto, aqGlimRemovePhoto, aqSaveGlimmer, aqDeleteGlimmer, aqGlimView,
  _aqGlimmerEntries, aqFishGlimmersHtml,
});
