// gcc-map-layers.js v0.3.0 — 2026-12-06
// v0.3.0: the subhex layer joins in. record(op) takes undo/redo steps from other stores (gcc-subhex-data.js and
// gcc-subhex-paths.js send cell, lake, region and path edits); a cloud pull clears the history. getStatus() reports
// subhexDirty (unpublished subhex changes) and publish() also sends them through gcc-publish.js.
//
// v0.2.0 — 2026-12-06
// v0.2.0: undo and redo for every world-map edit (GCCMapLayers.undo/redo/label); getStatus() reports undoLabel,
// redoLabel and undoCount.
//
// v0.1.0 — 2026-12-06
// Server copies of the world-map edits made in the Hex Editor: terrain, rivers, roads, crossings, landmarks and regions.
//
// The editors keep their edits in localStorage keys (WATCHED below). This file adds two Firestore documents:
//   mapDrafts/greyhawk  — the GM's working copy, autosaved a few seconds after each edit; a GM opening the map on
//                         another computer picks up the newer draft.
//   mapLayers/greyhawk  — the published copy. Every signed-in visitor's map loads it over the repo files.
// Published values are cached in localStorage (CACHE) so the next visit has them before Firestore answers. Reads of a
// watched key return the published value with this browser's own edits on top (objects merged by key, lists joined),
// so the stores (gcc-terrain, gcc-paths, gcc-landmarks, gcc-regions) need no other change. Must load BEFORE them.
// Firestore rules v24: mapLayers read by any signed-in user, written by a GM; mapDrafts GM only.
(function(){
  'use strict';
  const MAP = 'greyhawk';
  const WATCHED = ['gcc-terrain-overrides-v1', 'gcc-paths-rivers', 'gcc-paths-rivers-deleted', 'gcc-paths-crossings',
    'gcc-paths-roads', 'gcc-paths-roads-deleted', 'gcc-landmark-overrides-v1', 'gcc-region-defs-v1', 'gcc-region-hexes-v1'];
  const LABEL = { 'gcc-terrain-overrides-v1': 'terrain', 'gcc-paths-rivers': 'rivers', 'gcc-paths-rivers-deleted': 'rivers',
    'gcc-paths-crossings': 'crossings', 'gcc-paths-roads': 'roads', 'gcc-paths-roads-deleted': 'roads',
    'gcc-landmark-overrides-v1': 'landmarks', 'gcc-region-defs-v1': 'regions', 'gcc-region-hexes-v1': 'regions' };
  const CACHE = 'gcc-map-pub-cache', STAMP = 'gcc-map-draft-stamp';
  const FB_FIRESTORE_URL = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js';
  const watched = new Set(WATCHED);
  const proto = Storage.prototype, rawGet = proto.getItem, rawSet = proto.setItem, rawRemove = proto.removeItem;
  const lsGet = k => rawGet.call(localStorage, k), lsSet = (k, v) => rawSet.call(localStorage, k, v), lsRemove = k => rawRemove.call(localStorage, k);

  const parse = s => { try { return s == null ? null : JSON.parse(s); } catch (e) { return null; } };
  function readCache(){ return parse(lsGet(CACHE)) || { version: 0, keys: {} }; }
  let pub = readCache();
  function merged(key){
    const mine = lsGet(key), theirs = pub.keys && pub.keys[key];
    if (theirs == null) return mine;
    if (mine == null) return theirs;
    const a = parse(theirs), b = parse(mine);
    if (Array.isArray(a) && Array.isArray(b)) return JSON.stringify([...new Set([...a, ...b])]);
    if (a && b && typeof a === 'object' && typeof b === 'object') return JSON.stringify(Object.assign({}, a, b));
    return mine;
  }
  proto.getItem = function(k){ return (this === localStorage && watched.has(k)) ? merged(k) : rawGet.call(this, k); };
  proto.setItem = function(k, v){
    const mine = this === localStorage && watched.has(k), prev = mine ? lsGet(k) : null;
    rawSet.call(this, k, v); if (mine) { note(k, prev); changed(k); }
  };
  proto.removeItem = function(k){
    const mine = this === localStorage && watched.has(k), prev = mine ? lsGet(k) : null;
    rawRemove.call(this, k); if (mine) { note(k, prev); changed(k); }
  };

  // ── undo / redo ──
  // Every write to a watched key is recorded. Writes that come together (one save, one paint stroke: until the mouse
  // is released and 0.6 s pass with no write) make one step. A step holds each key's raw local value before and after,
  // so undo puts the old values back and reloads the stores. Publish, Discard draft and adopting a server draft clear it.
  const hist = { undo: [], redo: [] };
  let group = null, groupTimer = null, applying = false, nextLabel = null;
  function note(k, prev){
    if (applying) return;
    openGroup();
    if (!(k in group.before)) group.before[k] = prev;
    group.after[k] = lsGet(k);
    if (nextLabel) { group.label = nextLabel; nextLabel = null; }
    clearTimeout(groupTimer); groupTimer = setTimeout(closeGroup, 600);
  }
  function openGroup(){ if (!group) group = { before: {}, after: {}, label: null, ops: [], tooBig: false }; }
  // Other stores (the subhex layer) hand in their own steps: { kind, undo(), redo() }, grouped with any key writes.
  const MAX_OPS = 20000;
  function record(op){
    if (applying || !op || typeof op.undo !== 'function' || typeof op.redo !== 'function') return;
    openGroup();
    if (group.ops.length < MAX_OPS) group.ops.push(op); else group.tooBig = true;
    if (nextLabel) { group.label = nextLabel; nextLabel = null; }
    clearTimeout(groupTimer); groupTimer = setTimeout(closeGroup, 600);
  }
  function closeGroup(){
    clearTimeout(groupTimer);
    if (!group) return;
    const g = group; group = null;
    const keys = Object.keys(g.before).filter(k => g.before[k] !== g.after[k]);
    if (!keys.length && !g.ops.length) return;
    if (g.tooBig){ hist.undo = []; hist.redo = []; emit(); return; }   // too large to keep (a scanner run): history starts again
    const pick = o => keys.reduce((m, k) => (m[k] = o[k], m), {});
    const label = g.label || [...new Set(keys.map(k => LABEL[k] || k).concat(g.ops.map(o => o.kind || 'subhex')))].join(', ') + ' edit';
    hist.undo.push({ before: pick(g.before), after: pick(g.after), ops: g.ops, label });
    if (hist.undo.length > 100) hist.undo.shift();
    hist.redo = [];
    emit();
  }
  window.addEventListener('mouseup', () => { if (group) { clearTimeout(groupTimer); groupTimer = setTimeout(closeGroup, 60); } }, true);
  function applyStep(step, side){
    applying = true;
    try {
      Object.entries(step[side]).forEach(([k, v]) => { if (v == null) lsRemove(k); else lsSet(k, v); });
      const ops = step.ops || [];
      if (side === 'before') for (let i = ops.length - 1; i >= 0; i--) { try { ops[i].undo(); } catch (e) { console.warn('[map-layers] undo', e); } }
      else ops.forEach(op => { try { op.redo(); } catch (e) { console.warn('[map-layers] redo', e); } });
    }
    finally { applying = false; }
    Object.keys(step[side]).forEach(changed);
    if (Object.keys(step[side]).length) reloadStores();
    window.dispatchEvent(new CustomEvent('gcc-map-undo', { detail: { side, label: step.label } }));
    emit();
  }
  // A pull from the cloud replaces subhex data under the history: start the history again.
  window.addEventListener('gcc-subhex-changed', e => { if (e.detail && e.detail.reason === 'cloud-pull') { clearHistory(); emit(); } });
  function undo(){ closeGroup(); const s = hist.undo.pop(); if (!s) return null; applyStep(s, 'before'); hist.redo.push(s); emit(); return s.label; }
  function redo(){ closeGroup(); const s = hist.redo.pop(); if (!s) return null; applyStep(s, 'after'); hist.undo.push(s); emit(); return s.label; }
  function clearHistory(){ clearTimeout(groupTimer); group = null; hist.undo = []; hist.redo = []; }
  // Name the step the next write starts (e.g. "Split Selintan"); otherwise steps are named by layer.
  function label(text){ if (group) group.label = text; else nextLabel = text; }

  // ── state ──
  let db = null, uid = null, isGM = false, draftTimer = null, status = { draft: 'none', changed: new Set(), at: null, publishedAt: pub.updatedAt || null };
  const listeners = [];
  // Unpublished subhex changes (cells, paths, lakes, regions), counted by gcc-publish.js.
  let subhexDirty = { total: 0 }, subhexCountTimer = null;
  function refreshSubhexDirty(){
    clearTimeout(subhexCountTimer);
    subhexCountTimer = setTimeout(async () => {
      if (!window.GCCPublish || typeof GCCPublish.getDirtyCounts !== 'function') return;
      try { const c = await GCCPublish.getDirtyCounts(); if (c && c.total !== subhexDirty.total) { subhexDirty = c; emit(); } else if (c) subhexDirty = c; } catch (e) {}
    }, 250);
  }
  window.addEventListener('gcc-subhex-dirty-changed', refreshSubhexDirty);
  window.addEventListener('gcc-subhex-changed', refreshSubhexDirty);
  window.addEventListener('load', refreshSubhexDirty);
  function emit(){ listeners.forEach(fn => { try { fn(getStatus()); } catch (e) {} }); }
  function getStatus(){
    return { isGM, signedIn: !!uid, draft: status.draft, savedAt: status.at, publishedAt: status.publishedAt,
      changed: [...new Set([...status.changed].map(k => LABEL[k] || k))], unpublished: unpublishedLayers(),
      undoLabel: hist.undo.length ? hist.undo[hist.undo.length - 1].label : null,
      redoLabel: hist.redo.length ? hist.redo[hist.redo.length - 1].label : null,
      undoCount: hist.undo.length, subhexDirty: subhexDirty.total, subhexDirtyBy: subhexDirty };
  }
  function unpublishedLayers(){
    const out = new Set();
    WATCHED.forEach(k => { const mine = lsGet(k); if (mine != null && mine !== (pub.keys || {})[k] && !sameAsPublished(k, mine)) out.add(LABEL[k]); });
    return [...out];
  }
  function sameAsPublished(k, mine){
    const theirs = (pub.keys || {})[k];
    if (theirs == null) { const v = parse(mine); return v == null || (Array.isArray(v) ? !v.length : !Object.keys(v).length); }
    return JSON.stringify(parse(theirs)) === JSON.stringify(parse(mine));
  }
  let resetTimer = null;
  function changed(k){
    status.changed.add(k);
    // a store cleared its own edits (Reset in the editor): re-read so the published edits show through again
    const v = lsGet(k);
    if ((v == null || v === '{}' || v === '[]') && (pub.keys || {})[k] != null) { clearTimeout(resetTimer); resetTimer = setTimeout(reloadStores, 50); }
    if (!isGM) { emit(); return; }
    status.draft = 'pending'; emit();
    clearTimeout(draftTimer);
    draftTimer = setTimeout(saveDraft, 2500);
  }

  // ── Firestore ──
  function loadSdk(){
    return new Promise((resolve, reject) => {
      if (window.firebase && firebase.firestore) { resolve(); return; }
      const have = document.querySelector('script[src="' + FB_FIRESTORE_URL + '"]');
      const s = have || document.createElement('script');
      s.addEventListener('load', () => resolve()); s.addEventListener('error', () => reject(new Error('firestore SDK load failed')));
      if (!have) { s.src = FB_FIRESTORE_URL; document.head.appendChild(s); }
    });
  }
  async function getDb(){
    if (db) return db;
    for (let i = 0; i < 100 && !(window.firebase && firebase.apps && firebase.apps.length); i++) await new Promise(r => setTimeout(r, 100));
    if (!(window.firebase && firebase.apps && firebase.apps.length)) throw new Error('firebase not initialised');
    await loadSdk();
    db = firebase.firestore();
    return db;
  }
  function localSnapshot(){ const keys = {}; WATCHED.forEach(k => { const v = lsGet(k); if (v != null) keys[k] = v; }); return keys; }

  async function saveDraft(){
    if (!isGM) return;
    try {
      const d = await getDb(), now = Date.now();
      await d.collection('mapDrafts').doc(MAP).set({ keys: localSnapshot(), updatedAt: now, uid });
      lsSet(STAMP, String(now));
      status.draft = 'saved'; status.at = now; emit();
    } catch (e) { console.warn('[map-layers] draft save failed', e); status.draft = 'failed'; emit(); }
  }
  async function publish(){
    if (!isGM) return { ok: false, reason: 'Only a GM can publish map edits.' };
    clearTimeout(draftTimer);
    const d = await getDb(), now = Date.now();
    // publish the merged view (what this GM sees), so earlier published edits are kept
    const keys = {};
    WATCHED.forEach(k => { const v = merged(k); if (v != null) keys[k] = v; });
    const size = JSON.stringify(keys).length;
    if (size > 900000) return { ok: false, reason: 'Too much to publish in one document (' + Math.round(size / 1024) + ' KB). Export the files and commit them, then Reset.' };
    await d.collection('mapLayers').doc(MAP).set({ keys, version: now, updatedAt: now, uid });
    pub = { version: now, updatedAt: now, keys };
    lsSet(CACHE, JSON.stringify(pub));
    // the working copy is now the published copy: clear local edits so later edits show as unpublished again
    WATCHED.forEach(k => lsRemove(k));
    clearHistory();
    await d.collection('mapDrafts').doc(MAP).set({ keys: {}, updatedAt: now, uid });
    lsSet(STAMP, String(now));
    status.changed.clear(); status.draft = 'saved'; status.at = now; status.publishedAt = now;
    reloadStores(); emit();
    // Subhex cells, paths, lakes and regions go to their own collections (subHexes, paths, lakes, mapRegions).
    let subhex = null;
    if (window.GCCPublish && typeof GCCPublish.publish === 'function' && subhexDirty.total > 0){
      try {
        subhex = await GCCPublish.publish();
        if (subhex && subhex.ok === false) return { ok: false, size, reason: 'Map layers published, but subhex changes were not: ' + (subhex.reason || 'unknown error') };
      } catch (e) { return { ok: false, size, reason: 'Map layers published, but subhex changes were not: ' + e.message }; }
      if (typeof GCCPublish.refreshBadge === 'function') { try { GCCPublish.refreshBadge(); } catch (e) {} }
      refreshSubhexDirty();
    }
    return { ok: true, size, subhex };
  }
  async function discardDraft(){
    WATCHED.forEach(k => lsRemove(k));
    clearHistory();
    status.changed.clear();
    if (isGM) await saveDraft();
    reloadStores(); emit();
  }

  function reloadStores(){
    ['GCCTerrain', 'GCCPaths', 'GCCLandmarks', 'GCCRegions'].forEach(n => { const s = window[n]; if (s && typeof s.reload === 'function') { try { s.reload(); } catch (e) { console.warn('[map-layers] reload', n, e); } } });
    if (typeof window.buildHexGrid === 'function') { try { window.buildHexGrid(); } catch (e) {} }
    window.dispatchEvent(new CustomEvent('gcc-map-layers-changed'));
  }

  async function start(){
    let d;
    try { d = await getDb(); } catch (e) { console.warn('[map-layers] offline — using the repo files and the last published copy', e); return; }
    const user = await new Promise(res => {
      if (window.GCCAuth && GCCAuth.getUser && GCCAuth.getUser()) { res(GCCAuth.getUser()); return; }
      let done = false; const fin = u => { if (!done) { done = true; res(u); } };
      if (window.GCCAuth && GCCAuth.onAuthChange) GCCAuth.onAuthChange(u => { if (u) fin(u); });
      setTimeout(() => fin(window.GCCAuth && GCCAuth.getUser ? GCCAuth.getUser() : null), 6000);
    });
    uid = user && user.uid || null;
    if (!uid) { emit(); return; }
    let reload = false;
    try {
      const snap = await d.collection('mapLayers').doc(MAP).get();
      const P = snap.exists ? snap.data() : null;
      if (P && P.version !== pub.version) { pub = { version: P.version, updatedAt: P.updatedAt, keys: P.keys || {} }; lsSet(CACHE, JSON.stringify(pub)); status.publishedAt = P.updatedAt; reload = true; }
    } catch (e) { console.warn('[map-layers] published copy not read', e); }
    try { isGM = (await d.collection('gms').doc(uid).get()).exists; } catch (e) { isGM = false; }
    if (isGM) {
      try {
        const snap = await d.collection('mapDrafts').doc(MAP).get();
        const D = snap.exists ? snap.data() : null, mine = +(lsGet(STAMP) || 0);
        if (D && D.updatedAt > mine) {
          WATCHED.forEach(k => { if (D.keys && D.keys[k] != null) lsSet(k, D.keys[k]); else lsRemove(k); });
          clearHistory();
          lsSet(STAMP, String(D.updatedAt)); status.at = D.updatedAt; status.draft = 'saved'; reload = true;
        } else if (status.changed.size) saveDraft();
        else { status.draft = D ? 'saved' : 'none'; status.at = D ? D.updatedAt : null; }
      } catch (e) { console.warn('[map-layers] draft not read', e); }
    }
    if (reload) reloadStores();
    emit();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(start, 0)); else setTimeout(start, 0);

  window.GCCMapLayers = { publish, discardDraft, saveDraft, getStatus, undo, redo, label, record, isApplying: () => applying, closeStep: closeGroup, onChange: fn => { listeners.push(fn); fn(getStatus()); }, WATCHED };
})();
