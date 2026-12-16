// gcc-map-layers.js v0.6.0 — 2026-12-07
// v0.6.0: deleting a published entry sticks — removals are listed under '<key>::rm' (kept in drafts and undo) and taken
// out of the published values when merging. Reset All now resets to the repo files (published edits too, once you
// Publish); Discard draft is the way back to what is published.
// v0.5.0 — 2026-12-06
// v0.5.0: beginStep()/endStep() keep a slow drag stroke as one undo step.
// v0.4.3 — 2026-12-06
// v0.4.3: subhex changes that leave nothing dirty (a delete) still refresh the players' copy on Publish.
// v0.4.2 — 2026-12-06
// v0.4.2: find GCCAuth by name — it is a top-level const, not window.GCCAuth, so sign-in was never seen.
// v0.4.1 — 2026-12-06
// v0.4.1: connects when the user signs in after the page loaded (or sign-in takes longer than 6 s).
// v0.4.0 — 2026-12-06
// v0.4.0: players get the subhex layer. Publishing subhex changes also writes the GM's whole subhex layer to
// mapSubhex/ as a few large documents (publishSubhexBundle); a signed-in player's browser reads mapSubhex/meta on load
// and, when the version is new, loads the copy once (loadSubhexBundle). getStatus() adds subhexForPlayers / subhexNotSent.
//
// v0.3.0 — 2026-12-06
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
  // v0.6.0: removals. A store writes its whole set back, so an entry it has dropped (a deleted road, an undeleted base
  // river) is listed under '<key>::rm' and taken out of the published values when merging — before, a published entry
  // could never be deleted in the browser: the merge put it straight back.
  const RM = k => k + '::rm';
  const rmList = k => { const v = parse(lsGet(RM(k))); return Array.isArray(v) ? v : []; };
  function merged(key){
    const mine = lsGet(key), theirs = pub.keys && pub.keys[key];
    if (theirs == null) return mine;
    const a = parse(theirs), b = mine == null ? null : parse(mine), rm = new Set(rmList(key));
    if (Array.isArray(a)){
      const base = a.filter(x => !rm.has(typeof x === 'string' ? x : JSON.stringify(x)));
      return JSON.stringify(Array.isArray(b) ? [...new Set([...base, ...b])] : base);
    }
    if (a && typeof a === 'object'){
      const base = {}; Object.keys(a).forEach(x => { if (!rm.has(x)) base[x] = a[x]; });
      return JSON.stringify(b && typeof b === 'object' ? Object.assign(base, b) : base);
    }
    return mine == null ? theirs : mine;
  }
  // What the published values hold that the new local value leaves out: those are removals.
  function trackRemovals(k, prevMerged, next){
    const a = parse(prevMerged), b = parse(next), theirs = parse(pub.keys && pub.keys[k]);
    if (theirs == null || b == null) return;
    const id = x => typeof x === 'string' ? x : JSON.stringify(x);
    let rm = new Set(rmList(k));
    if (Array.isArray(theirs) && Array.isArray(b)){
      const inNext = new Set(b.map(id));
      (Array.isArray(a) ? a : []).map(id).forEach(x => { if (!inNext.has(x)) rm.add(x); });
      inNext.forEach(x => rm.delete(x));
    } else if (theirs && typeof theirs === 'object' && b && typeof b === 'object'){
      Object.keys(a && typeof a === 'object' ? a : {}).forEach(x => { if (!(x in b)) rm.add(x); });
      Object.keys(b).forEach(x => rm.delete(x));
    } else return;
    rm = [...rm];
    if (rm.length) rawSet.call(localStorage, RM(k), JSON.stringify(rm)); else rawRemove.call(localStorage, RM(k));
  }
  proto.getItem = function(k){ return (this === localStorage && watched.has(k)) ? merged(k) : rawGet.call(this, k); };
  proto.setItem = function(k, v){
    const mine = this === localStorage && watched.has(k), prev = mine ? lsGet(k) : null;
    const prevMerged = mine ? merged(k) : null, prevRm = mine ? lsGet(RM(k)) : null;
    rawSet.call(this, k, v);
    if (mine) { trackRemovals(k, prevMerged, v); note(k, prev); note(RM(k), prevRm); changed(k); }
  };
  proto.removeItem = function(k){
    const mine = this === localStorage && watched.has(k), prev = mine ? lsGet(k) : null, prevRm = mine ? lsGet(RM(k)) : null;
    rawRemove.call(this, k); if (mine) { rawRemove.call(localStorage, RM(k)); note(k, prev); note(RM(k), prevRm); changed(k); }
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
    clearTimeout(groupTimer); if (!held) groupTimer = setTimeout(closeGroup, 600);
  }
  function openGroup(){ if (!group) group = { before: {}, after: {}, label: null, ops: [], tooBig: false }; }
  // Other stores (the subhex layer) hand in their own steps: { kind, undo(), redo() }, grouped with any key writes.
  const MAX_OPS = 20000;
  function record(op){
    if (applying || !op || typeof op.undo !== 'function' || typeof op.redo !== 'function') return;
    openGroup();
    if (group.ops.length < MAX_OPS) group.ops.push(op); else group.tooBig = true;
    if (nextLabel) { group.label = nextLabel; nextLabel = null; }
    clearTimeout(groupTimer); if (!held) groupTimer = setTimeout(closeGroup, 600);
  }
  function closeGroup(){
    clearTimeout(groupTimer);
    if (!group) return;
    const g = group; group = null;
    const keys = Object.keys(g.before).filter(k => g.before[k] !== g.after[k]);
    if (!keys.length && !g.ops.length) return;
    if (g.tooBig){ hist.undo = []; hist.redo = []; emit(); return; }   // too large to keep (a scanner run): history starts again
    const pick = o => keys.reduce((m, k) => (m[k] = o[k], m), {});
    const label = g.label || [...new Set(keys.map(k => LABEL[k.replace('::rm', '')] || k).concat(g.ops.map(o => o.kind || 'subhex')))].join(', ') + ' edit';
    hist.undo.push({ before: pick(g.before), after: pick(g.after), ops: g.ops, label });
    if (hist.undo.length > 100) hist.undo.shift();
    hist.redo = [];
    emit();
  }
  window.addEventListener('mouseup', () => { if (group && !held) { clearTimeout(groupTimer); groupTimer = setTimeout(closeGroup, 60); } }, true);
  // A drag stroke holds its step open however slowly it goes (beginStep on mouse down, endStep on mouse up).
  let held = 0;
  function beginStep(){ held++; clearTimeout(groupTimer); }
  function endStep(){ held = Math.max(0, held - 1); if (!held) { clearTimeout(groupTimer); groupTimer = setTimeout(closeGroup, 60); } }
  function applyStep(step, side){
    applying = true;
    try {
      Object.entries(step[side]).forEach(([k, v]) => { if (v == null) lsRemove(k); else lsSet(k, v); });
      const ops = step.ops || [];
      if (side === 'before') for (let i = ops.length - 1; i >= 0; i--) { try { ops[i].undo(); } catch (e) { console.warn('[map-layers] undo', e); } }
      else ops.forEach(op => { try { op.redo(); } catch (e) { console.warn('[map-layers] redo', e); } });
    }
    finally { applying = false; }
    Object.keys(step[side]).filter(k => watched.has(k)).forEach(changed);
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
  // Any local subhex change since the players' copy was written (a delete leaves nothing dirty, so count changes too).
  const SUBHEX_STALE = 'gcc-subhex-bundle-stale';
  window.addEventListener('gcc-subhex-changed', e => {
    const r = e.detail && e.detail.reason;
    if (r === 'cloud-pull' || r === 'idb-hydrate' || lsGet(SUBHEX_STALE) === '1') return;
    try {lsSet(SUBHEX_STALE, '1')}catch(e){if(e.name!=='QuotaExceededError')throw e} emit();
  });
  window.addEventListener('gcc-subhex-dirty-changed', refreshSubhexDirty);
  window.addEventListener('gcc-subhex-changed', refreshSubhexDirty);
  window.addEventListener('load', refreshSubhexDirty);
  function emit(){ listeners.forEach(fn => { try { fn(getStatus()); } catch (e) {} }); }
  function getStatus(){
    return { isGM, signedIn: !!uid, draft: status.draft, savedAt: status.at, publishedAt: status.publishedAt,
      changed: [...new Set([...status.changed].map(k => LABEL[k] || k))], unpublished: unpublishedLayers(),
      undoLabel: hist.undo.length ? hist.undo[hist.undo.length - 1].label : null,
      redoLabel: hist.redo.length ? hist.redo[hist.redo.length - 1].label : null,
      undoCount: hist.undo.length, subhexDirty: subhexDirty.total, subhexDirtyBy: subhexDirty,
      subhexForPlayers: bundleMeta ? { version: bundleMeta.version, counts: bundleMeta.counts } : null,
      subhexStale: !!(isGM && bundleMeta && lsGet('gcc-subhex-bundle-stale') === '1'),
      subhexNotSent: !!(isGM && !bundleMeta && window.GCCSubhexData && GCCSubhexData.authoredCount && (GCCSubhexData.authoredCount() > 0 || (window.GCCSubhexPaths && GCCSubhexPaths.listPaths().length > 0))) };
  }
  function unpublishedLayers(){
    const out = new Set();
    WATCHED.forEach(k => { const mine = lsGet(k); if ((mine != null && mine !== (pub.keys || {})[k] && !sameAsPublished(k, mine)) || rmList(k).length) out.add(LABEL[k]); });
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
    if (v == null && (pub.keys || {})[k] != null) { clearTimeout(resetTimer); resetTimer = setTimeout(reloadStores, 50); }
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
  function localSnapshot(){ const keys = {}; WATCHED.forEach(k => { const v = lsGet(k); if (v != null) keys[k] = v; const r = lsGet(RM(k)); if (r != null) keys[RM(k)] = r; }); return keys; }

  async function saveDraft(){
    if (!isGM) return;
    try {
      const d = await getDb(), now = Date.now();
      await d.collection('mapDrafts').doc(MAP).set({ keys: localSnapshot(), updatedAt: now, uid });
      lsSet(STAMP, String(now));
      status.draft = 'saved'; status.at = now; emit();
    } catch (e) { console.warn('[map-layers] draft save failed', e); status.draft = 'failed'; emit(); }
  }
  let publishing=false;
  async function publish(){
    if(publishing) return {ok:false,reason:'A publish is already in progress.'};
    publishing=true;
    try { return await publishLayers(); } finally { publishing=false; }
  }
  async function publishLayers(){
    if (!isGM) return { ok: false, reason: 'Only a GM can publish map edits.' };
    if(window.GCCGeography?.active && !geographyReady) return {ok:false,reason:'Reload the published geography before saving.'};
    clearTimeout(draftTimer);
    const d = await getDb(), now = Math.max(Date.now(),(pub.version||0)+1);
    const server = await d.collection('mapLayers').doc(MAP).get();
    if(server.exists && server.data().version !== pub.version)
      return {ok:false,reason:'The published map changed. Reload and review your edits before publishing.'};
    const before=localSnapshot();
    // publish the merged view (what this GM sees), so earlier published edits are kept
    const keys = {};
    WATCHED.forEach(k => { const v = merged(k); if (v != null) keys[k] = v; });
    const size = JSON.stringify(keys).length;
    if (size > 900000) return { ok: false, reason: 'Too much to publish in one document (' + Math.round(size / 1024) + ' KB). Export the files and commit them, then Reset.' };
    await d.collection('mapLayers').doc(MAP).set({ keys, version: now, updatedAt: now, uid });
    pub = { version: now, updatedAt: now, keys };
    lsSet(CACHE, JSON.stringify(pub));
    // the working copy is now the published copy: clear local edits so later edits show as unpublished again
    const edited = JSON.stringify(before)!==JSON.stringify(localSnapshot());
    if(!edited) WATCHED.forEach(k => { lsRemove(k); lsRemove(RM(k)); });
    if(edited){
      await saveDraft();
      return {ok:false,reason:'The map changed during publishing. Review the remaining edits and publish again.'};
    }
    await d.collection('mapDrafts').doc(MAP).set({ keys: {}, updatedAt: now, uid });
    lsSet(STAMP, String(now));
    status.changed.clear(); status.draft = 'saved'; status.at = now; status.publishedAt = now;
    reloadStores(); emit();
    // Subhex cells, paths, lakes and regions go to their own collections (subHexes, paths, lakes, mapRegions).
    let subhex = null;
    // The badge is debounced. It is never authoritative for a publish.
    const pending = window.GCCPublish ? await GCCPublish.getDirtyCounts() : subhexDirty;
    if (pending.total && !window.GCCPublish) return {ok:false,reason:'Subhex publisher unavailable.'};
    if (pending.total > 0){
      try {
        subhex = await GCCPublish.publish();
        if (subhex && subhex.ok === false) return { ok: false, size, reason: 'Map layers published, but subhex changes were not: ' + (subhex.reason || 'unknown error') };
        if (subhex && subhex.bundle && subhex.bundle.ok === false) return { ok: false, size, reason: 'Subhex changes published, but the players\' copy was not: ' + subhex.bundle.reason };
      } catch (e) { return { ok: false, size, reason: 'Map layers published, but subhex changes were not: ' + e.message }; }
      if (typeof GCCPublish.refreshBadge === 'function') { try { GCCPublish.refreshBadge(); } catch (e) {} }
      refreshSubhexDirty();
    } else if (getStatus().subhexNotSent || getStatus().subhexStale){
      subhex = await publishSubhexBundle();
      if (!subhex.ok) return { ok: false, size, reason: 'Map layers published, but the subhex copy for players was not: ' + subhex.reason };
    }
    clearHistory();
    refreshSubhexDirty();
    return { ok: true, size, subhex };
  }
  async function discardDraft(){
    WATCHED.forEach(k => { lsRemove(k); lsRemove(RM(k)); });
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

  // ── Subhex copy for players (v0.4.0) ──
  // The per-document collections (subHexes, paths, lakes, mapRegions) can hold tens of thousands of documents, too many
  // to read on every page load. So whenever subhex changes are published, the GM's whole subhex layer is also written
  // as one JSON text split over a few documents: mapSubhex/v{version}-{i}, then mapSubhex/meta {version, parts, counts}
  // last, then the previous version's parts are deleted. A signed-in player reads meta (one read); when its version
  // differs from the one this browser holds, the parts are read once and replace the browser's subhex data.
  const GM_PATH_VER='gcc-map-gm-path-version', SUBHEX_COL = 'mapSubhex', SUBHEX_VER = 'gcc-subhex-bundle-version', CHUNK = 700000;
  let bundleMeta = null, geographyReady=false;
  const stripStamps = o => JSON.parse(JSON.stringify(o || {}, (k, v) => (k === '_dirtyAt' || k === '_fromBundle' || k === '_publishedAt' || k === 'authoredAt' || k === 'source') ? undefined : v));
  async function publishSubhexBundle(opts){
    if (!isGM) return { ok: false, reason: 'Only a GM can publish.' };
    const SD = window.GCCSubhexData, SP = window.GCCSubhexPaths;
    if (!SD || !SP || !SD.exportOverrides) return { ok: false, reason: 'Subhex data is not loaded on this page.' };
    if (window.GCCSubhexStore && GCCSubhexStore.ready) { try { await GCCSubhexStore.ready(); } catch (e) {} }
    await window.GCCGeography?.flush();
    if (SP.getDirtyCount()) return {ok:false,reason:'Unpublished path changes remain. Publish again before updating the player copy.'};
    const data = { v: 1, unified: !!window.GCCGeography?.active, overrides: stripStamps(SD.exportOverrides()), paths: stripStamps(SP.exportPaths()),
      lakes: stripStamps(SD.exportLakes()), regions: stripStamps(SD.exportRegions()) };
    const counts = { cells: Object.keys(data.overrides).length, paths: Object.keys(data.paths).length,
      lakes: Object.keys(data.lakes).length, regions: Object.keys(data.regions).length };
    const d = await getDb(), col = d.collection(SUBHEX_COL);
    let prev = null;
    const snapshot=await col.doc('meta').get();
    prev=snapshot.exists?snapshot.data():null;
    if(prev?.unified && !data.unified) return {ok:false,reason:'Reload the unified map before publishing.'};
    if (prev && prev.version!==bundleMeta?.version)
      return {ok:false,reason:'The player map changed. Reload before publishing again.'};
    if (prev && prev.counts && !(opts && opts.force) && counts.cells < prev.counts.cells * 0.5)
      return { ok: false, reason: `This browser has ${counts.cells} subhex cells but the players' copy has ${prev.counts.cells}. Use ⬇ pull first so publishing doesn't drop them.` };
    const json = JSON.stringify(data), version = Math.max(Date.now(),(prev?.version||0)+1), parts = Math.max(1, Math.ceil(json.length / CHUNK));
    for (let i = 0; i < parts; i++) await col.doc(`v${version}-${i}`).set({ s: json.slice(i * CHUNK, (i + 1) * CHUNK), i, version });
    const meta = { version, unified:data.unified, parts, counts, size: json.length, updatedAt: version, uid };
    await col.doc('meta').set(meta);
    if(data.unified) await GCCGeography.published();
    if (prev && prev.version && prev.parts) for (let i = 0; i < prev.parts; i++) { try { await col.doc(`v${prev.version}-${i}`).delete(); } catch (e) {} }
    bundleMeta = meta; lsSet(GM_PATH_VER,String(version)); lsSet(SUBHEX_VER, String(version)); lsRemove(SUBHEX_STALE); emit();
    return { ok: true, parts, size: json.length, counts };
  }
  async function loadSubhexBundle(d,gm=false){
    const SD = window.GCCSubhexData, SP = window.GCCSubhexPaths;
    if (!SD || !SP || !SD.replaceAllFromBundle || !SP.replaceAllFromBundle) return;
    const col = d.collection(SUBHEX_COL);
    const snap = await col.doc('meta').get();
    if (!snap.exists) return;
    const M = snap.data(); bundleMeta = M;
    if (String(M.version) === lsGet(SUBHEX_VER) || (gm && String(M.version)===lsGet(GM_PATH_VER))){
      if(M.unified && !window.GCCGeography?.active) window.GCCGeography?.activate();
      return;
    }
    const docs = await Promise.all(Array.from({ length: M.parts }, (_, i) => col.doc(`v${M.version}-${i}`).get()));
    if (docs.some(s => !s.exists)) {
      bundleMeta=null;
      throw new Error('Incomplete player map. Reload before publishing.');
    }
    const data = JSON.parse(docs.map(s => s.data().s).join(''));
    await SD.ready?.();
    if(data.unified) window.GCCGeography?.activate();
    if(gm){
      // A fresh GM must also receive the 3-mile crossing features.
      // Preserve occupied and pending cells in existing GM workspaces.
      if(data.unified){
        const updates={};
        for(const [key,value] of Object.entries(data.overrides||{})){
          const at=SD.parseSubhexId(key);
          if(!at || SD.peekOverride(at.Q,at.R)) continue;
          if(['bridge','footbridge','ford','ferry'].includes(value.feature?.kind)) updates[key]=value;
        }
        if(Object.keys(updates).length) await SD.applyOverridesFromCloud(updates);
      }
      // Keep the editor's unpublished paths and pending removals, but reconcile
      // clean paths deleted on a different computer. Other GM layers use Pull.
      SP.reconcilePublishedPaths(data.paths || {},M.version);
      await window.GCCGeography?.flush();
      lsSet(GM_PATH_VER,String(M.version));
      return;
    }
    if (window.GCCSubhexStore && GCCSubhexStore.ready) { try { await GCCSubhexStore.ready(); } catch (e) {} }
    SP.replaceAllFromBundle(data.paths || {});
    await SD.replaceAllFromBundle({ overrides: data.overrides, lakes: data.lakes, regions: data.regions });
    await window.GCCGeography?.flush();
    lsSet(SUBHEX_VER, String(M.version));
    console.log(`[map-layers] loaded the published subhex copy: ${M.counts ? M.counts.cells : '?'} cells, ${M.counts ? M.counts.paths : '?'} paths`);
    try { if (typeof window.rebuildPathOverlay === 'function') window.rebuildPathOverlay(); } catch (e) {}
  }

  async function start(){
    let d;
    try { d = await getDb(); } catch (e) { console.warn('[map-layers] offline — using the repo files and the last published copy', e); return; }
    const user = await new Promise(res => {
      const A = authApi();
      if (A && A.getUser && A.getUser()) { res(A.getUser()); return; }
      let done = false; const fin = u => { if (!done) { done = true; res(u); } };
      if (A && A.onAuthChange) A.onAuthChange(u => { if (u) fin(u); });
      setTimeout(() => { const B = authApi(); fin(B && B.getUser ? B.getUser() : null); }, 6000);
    });
    watchAuth();
    uid = user && user.uid || null;
    if (!uid) { emit(); return; }
    await connect(d);
  }
  // gcc-auth.js declares `const GCCAuth` at the top level of a classic script, which is NOT a property of window:
  // look it up by name (v0.4.2 — window.GCCAuth was always undefined, so the page never saw the signed-in user).
  function authApi(){ return (typeof GCCAuth !== 'undefined' && GCCAuth) || window.GCCAuth || null; }
  // v0.4.1: signing in after the page loaded (or a slow sign-in) still connects; signing out drops back to local.
  let authWatched = false;
  function watchAuth(){
    const A = authApi();
    if (authWatched || !A || !A.onAuthChange) return;
    authWatched = true;
    A.onAuthChange(async u => {
      const next = u && u.uid || null;
      if (next === uid) return;
      uid = next; isGM = false; bundleMeta = null;
      if (!uid) { emit(); return; }
      try { await connect(await getDb()); } catch (e) { console.warn('[map-layers] connect after sign-in failed', e); emit(); }
    });
  }
  async function connect(d){
    await window.GCCSubhexPaths?.ready;
    geographyReady=false;
    let reload = false, complete=true;
    try {
      const snap = await d.collection('mapLayers').doc(MAP).get();
      const P = snap.exists ? snap.data() : null;
      if (P && P.version !== pub.version) { pub = { version: P.version, updatedAt: P.updatedAt, keys: P.keys || {} }; lsSet(CACHE, JSON.stringify(pub)); status.publishedAt = P.updatedAt; reload = true; }
    } catch (e) { complete=false; console.warn('[map-layers] published copy not read', e); }
    try { isGM = (await d.collection('gms').doc(uid).get()).exists; } catch (e) { isGM = false; }
    if (isGM) {
      try {
        const snap = await d.collection('mapDrafts').doc(MAP).get();
        const D = snap.exists ? snap.data() : null, mine = +(lsGet(STAMP) || 0);
        if (D && D.updatedAt > mine && !status.changed.size) {
          WATCHED.forEach(k => [k, RM(k)].forEach(x => { if (D.keys && D.keys[x] != null) lsSet(x, D.keys[x]); else lsRemove(x); }));
          clearHistory();
          lsSet(STAMP, String(D.updatedAt)); status.at = D.updatedAt; status.draft = 'saved'; reload = true;
        } else if (status.changed.size) saveDraft();
        else { status.draft = D ? 'saved' : 'none'; status.at = D ? D.updatedAt : null; }
      } catch (e) { complete=false; console.warn('[map-layers] draft not read', e); }
    }
    if (reload) reloadStores();
    try { await loadSubhexBundle(d,isGM); geographyReady=complete; } catch (e) { console.warn('[map-layers] subhex copy not loaded', e); }
    emit();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(start, 0)); else setTimeout(start, 0);

  window.GCCMapLayers = { geographyReady:()=>geographyReady, clearMigrationHistory:clearHistory, publish, publishSubhexBundle, discardDraft, saveDraft, getStatus, undo, redo, label, record, beginStep, endStep, isApplying: () => applying, closeStep: closeGroup, onChange: fn => { listeners.push(fn); fn(getStatus()); }, WATCHED };
})();
