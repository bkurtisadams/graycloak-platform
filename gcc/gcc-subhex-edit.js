// gcc-subhex-edit.js v0.11.0 — Lake and region previews.
// v0.8.0: a 3-mile feature named after a 30-mile landmark is that landmark — placing or naming one moves the landmark to the
//   feature's hex (bringing it back if it was deleted) and pins it there. Opening the Map Editor does the same for landmarks
//   already deleted at 30 miles that have a like-named feature.
// v0.7.1: the cell card can be dragged by its title bar.
// v0.7.0: Features — with no kind picked, a click on a cell opens its card to edit the feature's kind, name and notes (Pick shows the same); feature names are drawn on the map.
// v0.6.0: roads and trails run into their settlements: Snap ends button, and ends within 4 cells snap when a 30-mile road is taken over, within 2 when an end is dragged.
// v0.5.1: Paths — pressing on a path that is not selected picks it and the same drag bends it; a 30-mile road or trail is taken over when the drag starts.
// v0.5.0: docked panel layout: icon tabs, pinned path inspector, one-line path list with kind filters, crossing notice with a Fix, hints in a strip over the map.
// gcc-subhex-edit.js v0.4.0 — 2026-12-08
// v0.4.0: Paths — drag the line anywhere, not just on a point, and it bends: the further the pull, the longer the
//         stretch of the path that swings out to meet it (before, one point moved and left a spike). Pressing on a
//         cell beside the line grabs it too.
//
// gcc-subhex-edit.js v0.3.0 — 2026-12-08
// v0.3.0: Paths — the 30-mile roads and trails in view are listed and can be clicked on the map; "Edit at 3 miles"
//         turns one into a subhex path with points to drag (greyhawk-map.html GHRoads.takeOver).
//
// gcc-subhex-edit.js v0.2.0 — 2026-12-06
// v0.2.0: fog brush (from the GM menu) — reveal or hide subhex cells for players with the brush.
//
// gcc-subhex-edit.js v0.1.0 — 2026-12-06
// The Map Editor's subhex tools (slice 2 of the zoom-in editor; mockup boards 9 and 10).
// When the Hex Editor (gcc-hex-edit.js) is open and greyhawk-map.html is drawing the subhex map in place (zoomed in,
// or ⬡ Subhex: On), the editor panel switches to these tabs — Paint, Paths, Lakes, Features, Regions — and map
// clicks and drags edit 3-mile cells instead of 30-mile hexes. Everything writes through GCCSubhexData /
// GCCSubhexPaths, so undo, the unpublished count and Publish (gcc-map-layers.js) cover it.
//
// Globals used from greyhawk-map.html: screenToMap, mapToStage, getHexTerrain, TERRAIN, hexIdStr, showToast.
(function(){
  'use strict';
  const SD = () => window.GCCSubhexData, SP = () => window.GCCSubhexPaths, IC = () => window.GCCSubhexIcons;
  const NS = 'http://www.w3.org/2000/svg';
  const TERRAINS = ['plains', 'clear', 'forest', 'hardwood', 'conifer', 'jungle', 'hills', 'forest_hills', 'mountains',
    'desert', 'barrens', 'swamp', 'water_fresh', 'water_inland_sea', 'water_coastal', 'water_shallow', 'water_deep'];
  const FEATURE_GROUPS = [
    ['Settlements', ['city', 'town', 'village', 'castle', 'tower']],
    ['Sites', ['ruin', 'camp', 'cache', 'shrine', 'lair', 'grave', 'landmark']],
    ['Crossings', ['bridge', 'ford', 'ferry', 'crossroads']],
  ];
  const BRUSH_RADIUS = { 1: 0, 3: 1, 7: 3 };
  const KIND_COLOR = { river: '#2f5f86', road: '#7a4a22', trail: '#6e4520' };
  const TIER_LABEL = { stream: 'stream', river: 'river', great_river: 'great river' };

  const S = {
    on: false, tab: 'paint', terrain: 'forest', brush: 1, withRegion: false, pick: false,
    path: null, pathMode: null,            // pathMode: 'draw' | 'split' | 'join'
    feature: null, featureName: '', world: null,
    lake: null, region: null,
    stroke: null, drag: null, card: null, hover: null, flushT: null, fog: false, fogHide: false,
    pf: 'all', xi: 0,
  };

  // ── geometry ──
  function cellAtEvent(ev){
    if (typeof screenToMap !== 'function' || !SD()) return null;
    const m = screenToMap(ev.clientX, ev.clientY);
    return m ? SD().svgToAxial(m.x, m.y) : null;
  }
  const same = (a, b) => a && b && a.Q === b.Q && a.R === b.R;
  const key = c => c.Q + ',' + c.R;
  function stagePt(Q, R){ const c = SD().subhexSvgCenter(Q, R); return mapToStage(c.x, c.y); }
  function parentTerrainOf(Q, R){ const o = SD().ownerOf(Q, R); return o ? getHexTerrain(o.col, o.row) : null; }
  function subAt(Q, R){ return SD().getSubhex(Q, R, parentTerrainOf(Q, R)); }
  function hexDist(a, b){ return (Math.abs(a.Q - b.Q) + Math.abs(a.R - b.R) + Math.abs(a.Q + a.R - b.Q - b.R)) / 2; }
  function parentLabel(Q, R){ const o = SD().ownerOf(Q, R); return o ? hexIdStr(o.col, o.row) : '?'; }
  function brushCells(c,width=S.brush){
    const r = BRUSH_RADIUS[width] || 0, out = [];
    for (let dq = -r; dq <= r; dq++) for (let dr = Math.max(-r, -dq - r); dr <= Math.min(r, -dq + r); dr++) out.push({ Q: c.Q + dq, R: c.R + dr });
    return out;
  }
  function viewBox(){
    const w = document.getElementById('map-wrap');
    const top = (document.getElementById('gcc-bar')?.offsetHeight || 0) + 46;
    const a = screenToMap(0, top), b = screenToMap(w.clientWidth, top + w.clientHeight);
    return { minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minY: Math.min(a.y, b.y), maxY: Math.max(a.y, b.y) };
  }
  function inView(cells, bb){
    return (cells || []).some(c => { const p = SD().subhexSvgCenter(c.Q, c.R); return p.x >= bb.minX && p.x <= bb.maxX && p.y >= bb.minY && p.y <= bb.maxY; });
  }
  function label(t){ return (TERRAIN[t] && TERRAIN[t].label) || t; }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }
  function toast(m){ if (typeof showToast === 'function') showToast(m); }

  // ── panel ──
  let host = null;
  function mount(container){ host = container; render(); }
  function useTerrain(t){
    if (t!=='__erase' && !TERRAINS.includes(t)) return false;
    S.terrain=t==='__erase'?null:t;
    return true;
  }
  function selectTool(tab){
    if (S.drag || S.stroke || S.held) onUp();
    if(areas[S.tab]&&tab!==S.tab){areas[S.tab].mode='select';areas[S.tab].paint=false;}
    const fog=S.fog;
    S.tab=tab; S.fog=tab==='fog'; S.pick=false; S.pathMode=null; S.hover=null;
    if (tab==='features') S.feature=null;
    closeCard(); render();
    if (fog!==S.fog && typeof scheduleSubhexLayer==='function') scheduleSubhexLayer();
  }
  function inspectPane(){
    return `<div class="hs-welcome"><b>Inspect a cell</b>
      <p>Click a 3-mile cell to see its terrain, routes and sites. Edit its label, add notes or expand Discoveries to place a clue or hidden entrance.</p>
      <p>Right-drag to pan. Scroll to zoom.</p></div>`;
  }
  function labelsPane(){
    const bb=viewBox();
    const named=SD().allAuthored().filter(c=>(c.name || c.feature?.name || c.notes) && inView([c],bb));
    const name=c=>c.feature?.name || c.name || 'Cell notes';
    named.sort((a,b)=>name(a).localeCompare(name(b)));
    return `<div class="hs-hint">Click a cell to add a map label or notes. A named site takes priority over its cell label.</div>
      <div class="hs-lbl">In view · ${named.length}</div>
      <div class="hs-list">${named.map(c=>`<button type="button" class="hs-li" data-hs-label="${c.Q},${c.R}">${esc(name(c))}<small>Q${c.Q}, R${c.R}</small></button>`).join('')}</div>`;
  }
  function fogPane(){
    return `<div class="hs-lbl">Brush size</div><div class="hs-acts">${[1,3,7].map(n=>`<button type="button" class="hs-btn${S.brush===n?' on':''}" data-hs-brush="${n}">${n}</button>`).join('')}</div>`;
  }
  function render(){
    if (!host) return;
    host.innerHTML = `
      ${S.fog ? `<div class="hs-fogbar"><b>Fog brush</b><span>Click or drag to reveal · Shift to hide${window.GCCFog && GCCFog.isPreview && !GCCFog.isPreview() ? ' · turn on “See the map as players do” in the GM menu to see the fog' : ''}</span><button type="button" class="hs-btn" data-hs-fogoff>Stop</button></div>` : ''}
      <div class="hs-body">${({ inspect: inspectPane, labels: labelsPane, fog:fogPane, paint: paintPane, paths: pathsPane, lakes: areaPane, features: featuresPane, regions: areaPane })[S.tab]()}</div>`;
    wire();
    modeStrip();
    drawOverlay();
  }
  function swatch(t){
    const rgb = TERRAIN[t] && TERRAIN[t].rgb;
    return `<span class="hs-chip" style="background:${rgb ? `rgb(${rgb})` : 'repeating-linear-gradient(45deg,#3a2d1c 0 4px,#241b12 4px 8px)'}"></span>`;
  }
  function paintPane(){
    const reg = S.region && SD().getRegion(S.region);
    if(!reg||reg.terrain!==S.terrain)S.withRegion=false;
    return `
      <div class="hs-card hs-pin m3-brush">
        <b>${S.pick?'Click to sample terrain':S.terrain?esc(label(S.terrain)):'Restore base terrain'}</b>
        <div class="hs-acts">${[1,3,7].map(n=>`<button class="hs-btn${S.brush===n?' on':''}" data-hs-brush="${n}" aria-pressed="${n===S.brush}">${n} wide</button>`).join('')}</div>
        <div class="hs-acts"><button class="hs-btn${S.pick?' on':''}" data-hs-pick>Sample (P)</button><button class="hs-btn" data-hs-terrain="">Erase paint</button></div>
        <small data-brush-info>${brushCells({Q:0,R:0}).length} cells per stamp · Alt-click to sample</small>
      </div>
      <div class="hs-lbl">Terrain</div>
      <div class="hs-grid2">
        ${TERRAINS.filter(t => TERRAIN[t]).map(t => `<button type="button" class="hs-item${S.terrain === t && !S.pick ? ' on' : ''}" data-hs-terrain="${t}">${swatch(t)}<span>${esc(label(t))}</span></button>`).join('')}
      </div>
      <div class="hs-lbl">Also paint</div>
      <label class="hs-radio"><input type="radio" name="hs-also" value="0" ${S.withRegion ? '' : 'checked'}> Terrain only</label>
      <label class="hs-radio"><input type="radio" name="hs-also" value="1" ${S.withRegion ? 'checked' : ''} ${reg && reg.terrain===S.terrain ? '' : 'disabled'}> Terrain + region <i>${reg ? '(' + esc(reg.name) + ' · ' + esc(label(reg.terrain)) + ')' : '(pick one in Regions)'}</i></label>
      <div class="hs-hint">Drag to paint. Erase paint restores the underlying terrain. Use Inspect for cell details.</div>`;
  }
  function pathsInView(){
    const bb = viewBox();
    return SP().listPaths().filter(p => inView(p.cells, bb)).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }
  function kindLabel(p){ return p.kind === 'river' ? (TIER_LABEL[p.tier] || 'river') : p.kind; }
  function pathHint(sel){
    const mode = S.pathMode;
    return mode === 'draw' ? 'Click cells to carry the path on from its end · Esc to stop'
      : mode === 'split' ? 'Click the cell where it should be cut · Esc to cancel'
      : mode === 'join' ? 'Click a path whose end meets an end of this one · Esc to cancel'
      : sel ? 'Drag the line to bend it · drag from an end point to draw on · Ctrl+Z steps back' : '';
  }
  // Where a road or trail meets a river with no bridge, ford or ferry set: those on the selected path.
  function openCrossings(sel){
    if (!sel || typeof subhexCrossings !== 'function') return [];
    const mine = new Set(sel.cells.map(key));
    try { return subhexCrossings().filter(x => x.kind === 'unknown' && x.cells.some(c => mine.has(key(c)))); } catch (e) { return []; }
  }
  function centerOnCell(c){
    const w = document.getElementById('map-wrap'), p = SD().subhexSvgCenter(c.Q, c.R), st = mapToStage(p.x, p.y);
    state.panX = (w.clientWidth - 300) / 2 - st.x * state.zoom; state.panY = (w.clientHeight / 2) - st.y * state.zoom;
    if (typeof clampPan === 'function') clampPan();
    applyTransform();
  }
  function fixCrossing(kind){
    const sel = S.path && SP().getPath(S.path), xs = openCrossings(sel); if (!xs.length) return;
    const x = xs[S.xi % xs.length];
    const free = [x.at].concat(x.cells).find(c => !(subAt(c.Q, c.R).feature && subAt(c.Q, c.R).feature.kind));
    if (!free){ toast('Every subhex there already has a feature'); return; }
    SD().setSubhexOverride(free.Q, free.R, { feature: { kind } });
    toast('Added a ' + kind + ' at Q' + free.Q + ', R' + free.R);
    render();
  }
  // Keep preview points separate from the shared map until Finish.
  let trace=null;
  function traceCells(){
    const cells=[];
    for(const c of trace.points){
      if(!cells.length)cells.push(c);
      else cells.push(...SP().hexLine(cells.at(-1),c).slice(1));
    }
    return cells;
  }
  function tracePanel(){
    const cells=traceCells(), river=trace.kind==='river';
    return `<div class="hs-card m3-trace">
      <div class="hs-lbl">Preview · ${esc(trace.kind)}</div>
      <label class="hs-field">Path name<input data-trace-name value="${esc(trace.name)}" placeholder="Name this ${trace.kind}" autocomplete="off"></label>
      <small data-trace-error role="status"></small>
      <div>${trace.points.length} points · ${cells.length} cells · ${Math.max(0,cells.length-1)*3} mi</div>
      <div>${cells.length?'Click the next bend or destination.':river?'Click the headwaters and draw downstream.':'Click the starting cell on the map.'}</div>
      ${river?'<small>First point is upstream. Last point is downstream.</small>':''}
      <button class="hs-btn on" data-trace="finish" ${cells.length<2?'disabled':''}>Finish path</button>
      <div class="hs-acts"><button class="hs-btn" data-trace="back" ${!cells.length?'disabled':''}>Back one point</button>
      <button class="hs-btn" data-trace="cancel">Cancel</button></div>
      <small>Enter to finish · Backspace to step back · Esc to cancel. Publish after finishing.</small>
    </div>`;
  }
  function traceAction(action){
    if(!trace)return;
    if(action==='back'){trace.points.pop();render();return;}
    if(action==='finish'){
      const cells=traceCells();
      if(cells.length<2)return toast('Choose at least two different cells.');
      if(cells.some(c=>!SD().ownerOf(c.Q,c.R)))return toast('The path leaves the map. Back up one point.');
      trace.name=trace.name.trim();
      if(!trace.name||SP().findByKindName(trace.kind,trace.name)){
        host.querySelector('[data-trace-error]').textContent=trace.name?'Name already used. Choose a different name.':'Enter a name to finish.';
        host.querySelector('[data-trace-name]').focus();return;
      }
      const L=window.GCCMapLayers;
      L?.closeStep?.(); label2('Draw '+trace.name);
      const p=SP().createPath(trace.kind,trace.name,cells);
      L?.closeStep?.();
      if(!p)return toast('Could not save this path. Check the points.');
      S.path=p.id;
      toast(p.name+' added to the draft. Publish to share it.');
    }
    trace=null;render();
  }
  function pathsPane(){
    if(trace)return tracePanel();
    const all = pathsInView(), list = all.filter(p => S.pf === 'all' || p.kind === S.pf);
    const sel = S.path && SP().getPath(S.path);
    const mode = S.pathMode;
    let card = '';
    if (sel){
      const a = sel.cells[0], z = sel.cells[sel.cells.length - 1], xs = openCrossings(sel), xi = xs.length ? S.xi % xs.length : 0;
      const what = sel.kind === 'river' ? 'A road or trail crosses it' : 'It crosses a river';
      card = `
      <div class="hs-card hs-pin">
        <div class="hs-card-title"><b>${esc(sel.name)}</b><span>${esc(kindLabel(sel))} · ${Math.max(0,sel.cells.length-1)*3} mi · ${sel.cells.length} cells${a ? ' · ' + esc(parentLabel(a.Q, a.R)) + ' to ' + esc(parentLabel(z.Q, z.R)) : ''}</span></div>
        ${sel.kind === 'river' ? `<label class="hs-field">Size<select data-hs-tier>${['great_river', 'river', 'stream'].map(t => `<option value="${t}" ${sel.tier === t ? 'selected' : ''}>${TIER_LABEL[t][0].toUpperCase() + TIER_LABEL[t].slice(1)}</option>`).join('')}</select></label>` : ''}
        <div class="hs-acts">
          <button type="button" class="hs-btn${mode === 'draw' ? ' on' : ''}" data-hs-pact="draw">${mode==='draw'?'Finish extending':'Extend end'}</button>
          <button class="hs-btn" data-hs-pact="first" ${a?'':'disabled'}>${sel.kind==='river'?'Headwaters':'Show start'}</button>
          <button class="hs-btn" data-hs-pact="last" ${z?'':'disabled'}>${sel.kind==='river'?'Mouth':'Show end'}</button>
          <button type="button" class="hs-btn" data-hs-pact="rename">Rename</button>
          <button type="button" class="hs-btn" data-hs-pact="reverse">Reverse</button>
          ${sel.kind !== 'river' ? '<button type="button" class="hs-btn" data-hs-pact="snap" title="Run each end on into the town, village or city it serves">Snap ends</button>' : ''}
          <button type="button" class="hs-btn${mode === 'split' ? ' on' : ''}" data-hs-pact="split">Split</button>
          <button type="button" class="hs-btn${mode === 'join' ? ' on' : ''}" data-hs-pact="join">Join</button>
          <button type="button" class="hs-btn hs-danger" data-hs-pact="delete">Delete</button>
        </div>
        ${xs.length ? `<div class="hs-notice">
          <div>${what} in ${xs.length === 1 ? 'one place' : xs.length + ' places'} with no bridge or ford: parties need floats (half a day).${xs.length > 1 ? ` <i>Crossing ${xi + 1} of ${xs.length}.</i>` : ''}</div>
          <div class="hs-acts"><button type="button" class="hs-btn" data-hs-xshow>${xs.length > 1 ? 'Show next' : 'Show'}</button>
            ${['bridge', 'ford', 'ferry'].map(k => `<button type="button" class="hs-btn" data-hs-xfix="${k}">+ ${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>
        </div>` : ''}
      </div>`;
    }
    const GR = window.GHRoads, wlist = GR ? GR.inView(viewBox()) : [], winfo = S.world && GR ? GR.info(S.world) : null;
    if (!sel && winfo){
      card = `
      <div class="hs-card hs-pin">
        <div class="hs-card-title"><b>${esc(winfo.name)}</b><span>30-mile ${winfo.kind} · ${winfo.hexes} hexes</span></div>
        <button type="button" class="hs-btn hs-wide on" data-hs-takeover>Edit at 3 miles</button>
        <div class="hs-hint">Makes this ${winfo.kind} a subhex path along the line you see, that you can drag around the terrain. ${winfo.kind === 'river' ? 'Other rivers through the same hexes come with it, and its bridges and fords are set on the subhexes where they were.' : ''}</div>
      </div>`;
    }
    const worldList = wlist.length ? `
      <details class="hs-world"${S.world ? ' open' : ''}><summary>From the 30-mile map · ${wlist.length}</summary>
      <div class="hs-list">${wlist.map(n => { const i = GR.info(n) || {}; return `
        <button type="button" class="hs-li${n === S.world ? ' on' : ''}" data-hs-world="${esc(n)}">
          <svg width="22" height="10" aria-hidden="true"><path d="M1 5 H21" fill="none" stroke="${KIND_COLOR[i.kind] || '#7a4a22'}" stroke-width="3" ${i.kind === 'trail' ? 'stroke-dasharray="4 3"' : ''}></path></svg>
          <span><b>${esc(n)}</b><i>${esc(i.kind || 'road')}</i></span></button>`; }).join('')}</div></details>` : '';
    const chips = [['all', 'All'], ['river', 'Rivers'], ['road', 'Roads'], ['trail', 'Trails']];
    return `
      ${card}
      <div class="hs-acts m3-new">${['road','trail','river'].map(k=>`<button type="button" class="hs-btn" data-hs-new="${k}">+ ${k}</button>`).join('')}</div>
      <div class="hs-bar">
        <div class="hs-chips">${chips.map(([k, l]) => `<button type="button" class="hs-fchip${S.pf === k ? ' on' : ''}" data-hs-filter="${k}">${l}</button>`).join('')}</div>
      </div>
      <div class="hs-list hs-tight">${list.length ? list.map(p => `
        <button type="button" class="hs-li hs-one${p.id === S.path ? ' on' : ''}" data-hs-path="${esc(p.id)}">
          <svg width="22" height="10" aria-hidden="true"><path d="M1 7 Q7 1 11 5 T21 3" fill="none" stroke="${KIND_COLOR[p.kind] || '#2f5f86'}" stroke-width="3" ${p.kind === 'trail' ? 'stroke-dasharray="4 3"' : ''}></path></svg>
          <b>${esc(p.name)}</b><i>${esc(kindLabel(p))}</i></button>`).join('')
        : `<div class="hs-note">${all.length ? 'None of that kind in view.' : 'No subhex paths in view. Click a path on the map to pick it, or choose + road, + trail or + river.'}</div>`}</div>
      ${worldList}`;
  }
  // The hint for what the mouse does now sits in a strip along the foot of the map, out of the panel.
  function modeStrip(){
    let el = document.getElementById('hs-modebar');
    const sel = S.tab === 'paths' && S.path && SP().getPath(S.path);
    const text = S.on&&pendingArea&&areas[S.tab]!==pendingArea.a?'Pending '+pendingArea.a.key+' preview · '+pendingArea.name+' · Return to '+pendingArea.a.key+' editing to apply or cancel':S.on && S.tab === 'paths' ? (trace?'Preview · '+(trace.name||trace.kind)+' · Click to add points · Enter to finish':pathHint(sel)) : '';
    if (!text){ if (el) el.remove(); return; }
    if (!el){ el = document.createElement('div'); el.id = 'hs-modebar'; (document.getElementById('map-status') || document.body).appendChild(el); }
    el.textContent = text;
  }
  // Local lakes and terrain regions share a cell editor. Strokes stay in
  // memory until the GM applies them. Removing membership preserves terrain.
  const areas={
    lakes:{key:'lake',field:'lakeId',query:'',form:null,mode:'select',brush:1,paint:false},
    regions:{key:'region',field:'regionId',query:'',form:null,mode:'select',brush:1,paint:false}
  };
  let pendingArea=null;
  const areaItem=a=>a.key==='lake'?SD().getLake(S.lake):SD().getRegion(S.region);
  const areaList=a=>a.key==='lake'?SD().listLakes():SD().listRegions();
  function members(a){
    if(a.cache?.id!==S[a.key]||!a.cache){
      a.cache={id:S[a.key],cells:a.key==='lake'?SD().lakeMembers(S.lake):SD().regionMembers(S.region)};
    }
    return a.cache.cells;
  }
  window.addEventListener('gcc-subhex-changed',()=>{areas.lakes.cache=areas.regions.cache=null;});
  const opts=(xs,v)=>xs.map(x=>`<option value="${esc(x)}"${x===v?' selected':''}>${esc(TERRAIN[x]?label(x):x)}</option>`).join('');
  function areaStep(name,fn){
    const L=window.GCCMapLayers;
    L?.closeStep?.(); L?.beginStep?.(); label2(name);
    try{fn();}finally{L?.endStep?.();L?.closeStep?.();}
  }
  function areaPane(){
    const a=areas[S.tab], lake=a.key==='lake', item=areaItem(a), f=a.form;
    const tag=lake?'lake or sea':'terrain region';
    if(f)return `<div class="hs-card m4">
      <b>${f.id?'Edit':'New'} ${tag}</b>
      <label>Name<input data-area-name value="${esc(f.name)}" maxlength="100" placeholder="${lake?'Lake of Dreams':'Whisperwood'}"></label>
      ${lake?`<div class="hs-grid2"><label>Kind<select data-prop="kind">${opts(SD().LAKE_KINDS,f.kind)}</select></label>
        <label>Depth<select data-prop="depth">${opts(SD().LAKE_DEPTHS,f.depth)}</select></label></div>
        <label>Notes<textarea data-prop="notes" rows="3">${esc(f.notes)}</textarea></label>`:
        f.id?`<span>Terrain · ${esc(label(f.terrain))}</span>`:`<label>Terrain<select data-prop="terrain">${opts(TERRAINS.filter(t=>TERRAIN[t]),f.terrain)}</select></label>`}
      <small role="status" data-area-error></small>
      <div class="hs-grid2"><button data-area="save" class="primary">${f.id?'Save changes':'Create'}</button><button data-area="cancel">Cancel</button></div>
    </div>`;
    const p=pendingArea?.a===a?pendingArea:null;
    if(p)return `<div class="hs-card m4"><b>Preview · ${esc(p.name)}</b>
      <span>${p.cells.size} cells to ${p.mode} · ${p.change} terrain changes</span>
      <small>${esc(summary(p))}</small>
      <div class="hs-grid2"><button class="primary" data-area="apply">Apply changes</button><button data-area="cancel">Cancel</button></div>
      <small>Enter to apply · Esc to cancel. Publish after applying.</small></div>`;
    const count=item?members(a).length:0;
    const desc=lake?(item?.kind==='sea'?'inland sea':'fresh water'):item&&label(item.terrain);
    return `<div class="m4">
      ${item?`<div class="hs-card">
        <b>${esc(item.name)}</b>
        <small>${count} cells · ${esc(lake?item.kind+' · '+item.depth:desc)}</small>
        <div class="hs-acts">${['select','add','remove'].map(m=>`<button data-mode="${m}" aria-pressed="${a.mode===m}">${m==='select'?'Select':m==='add'?'Add':'Remove'}</button>`).join('')}</div>
        ${a.mode!=='select'?`<div class="hs-acts">${[1,3,7].map(n=>`<button data-width="${n}" aria-pressed="${a.brush===n}">${n} wide</button>`).join('')}</div>
          ${a.mode==='add'?`<label class="m4-check"><input type="checkbox" data-convert ${a.paint?'checked':''}>Also paint ${esc(desc)}</label>
          <small>${a.paint?'Preview terrain changes before applying.':lake?'Only existing water joins. Check above to convert land.':'Only matching terrain joins. Check above to paint it too.'}</small>`:'<small>Removing cells keeps their terrain.</small>'}`:'<small>Click a member cell to select another area.</small>'}
        <div class="hs-acts"><button data-area="center" ${count?'':'disabled'}>Center</button><button data-area="edit">Edit</button><button data-area="delete" class="danger">Delete</button></div>
      </div>`:`<small>Click a member cell or choose a ${tag} below.</small>`}
      <small role="status" data-area-status>${esc(a.status||'')}</small>
      <button data-area="new" class="primary">+ New ${tag}</button>
      <input type="search" aria-label="Search all ${S.tab}" placeholder="Search all ${S.tab}" data-area-search value="${esc(a.query)}">
      <div class="m4-list"></div></div>`;
  }
  function summary(p){
    return Object.entries(p.skip).map(([why,n])=>n+' '+why).join(' · ')||'No cells skipped.';
  }
  function selectArea(a,id){
    S[a.key]=id; a.mode='select';a.paint=false;a.status='';render();
  }
  function wireArea(a){
    const root=host.querySelector('.m4'), find=s=>root.querySelector(s);
    const lake=a.key==='lake', item=areaItem(a), search=find('[data-area-search]');
    if(search){
      const list=areaList(a);
      function filter(){
        const box=find('.m4-list');box.replaceChildren();
        for(const obj of list){
          if(!obj.name.toLowerCase().includes(a.query.trim().toLowerCase()))continue;
          const b=document.createElement('button');
          b.type='button';b.textContent=obj.name;
          b.setAttribute('aria-pressed',String(item?.id===obj.id));
          const sub=document.createElement('small');
          sub.textContent=lake?obj.kind:label(obj.terrain);b.append(sub);
          b.onclick=()=>selectArea(a,obj.id);box.append(b);
        }
        if(!box.childElementCount)box.textContent='No matching areas.';
      }
      search.oninput=()=>{a.query=search.value;filter();};filter();
    }
    if(a.form){
      find('[data-area-name]').oninput=e=>a.form.name=e.target.value;
      root.querySelectorAll('[data-prop]').forEach(el=>el.oninput=()=>a.form[el.dataset.prop]=el.value);
    }
    root.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{a.mode=b.dataset.mode;a.status='';render();});
    root.querySelectorAll('[data-width]').forEach(b=>b.onclick=()=>{a.brush=Number(b.dataset.width);render();});
    if(find('[data-convert]'))find('[data-convert]').onchange=e=>{a.paint=e.target.checked;render();};
    root.querySelectorAll('[data-area]').forEach(b=>b.onclick=()=>{
      const action=b.dataset.area;
      if(action==='cancel')return cancelArea(a);
      if(action==='apply')return commitArea(a);
      if(action==='new'||action==='edit'){
        a.form=action==='new'?{name:'',terrain:S.terrain||'forest',kind:'lake',depth:'shallow',notes:''}:{...item};
        render();host.querySelector('[data-area-name]').focus();return;
      }
      if(action==='save'){
        const f=a.form,n=f.name.trim(),err=find('[data-area-error]');
        if(!n){err.textContent='Enter a name.';return;}
        if(areaList(a).some(o=>o.id!==f.id&&o.name.trim().toLowerCase()===n.toLowerCase())){err.textContent='That name is already used.';return;}
        if(f.id&&item?.id!==f.id){err.textContent='This area changed. Cancel and select it again.';return;}
        let obj=item;
        areaStep((f.id?'Edit ':'Create ')+n,()=>{
          if(!f.id)obj=lake?SD().createLake(n,f.kind,f.depth,null,f.notes):SD().createRegion(n,f.terrain);
          else if(lake){
            SD().updateLake(item.id,{name:n,kind:f.kind,depth:f.depth,notes:f.notes});
          }else SD().renameRegion(item.id,n);
        });
        if(!obj){err.textContent='Unable to save this area.';return;}
        a.form=null;a.query='';a.status='';S[a.key]=obj.id;a.mode=f.id?'select':'add';a.paint=false;
      }
      if(action==='center'){
        const cells=members(a);if(cells.length)centerOnCell(cells[Math.floor(cells.length/2)]);return;
      }
      if(action==='delete'){
        if(!confirm('Delete '+item.name+' and detach '+members(a).length+' cells? Terrain will stay unchanged.'))return;
        areaStep('Delete '+item.name,()=>lake?SD().deleteLake(item.id):SD().deleteRegion(item.id));
        a.status='';a.mode='select';a.paint=false;
      }
      render();
    });
  }
  function cancelArea(a){
    a.form=null;a.status='';
    if(pendingArea?.a===a)pendingArea=null;
    render();
  }
  function areaPatch(p,c){
    const a=p.a,item=areaItem(a),D=SD();
    if(!item||item.id!==p.id||!D.ownerOf(c.Q,c.R))return 'outside area';
    const sub=subAt(c.Q,c.R),old=sub[a.field],lake=a.key==='lake';
    if(p.mode==='remove')return old===p.id?{[a.field]:null}:'not members';
    if(old)return old===p.id?'already members':'in another area';
    const patch={[a.field]:p.id};
    if(lake?D.WATER_TERRAINS.has(sub.terrain):item.terrain===sub.terrain)return patch;
    if(!p.paint)return 'terrain mismatches';
    if(sub.lakeId||sub.regionId||sub.feature||D.peekOverride(c.Q,c.R)?.discoveries?.length||anchorAt(c)||nativeSite(c.Q,c.R))return 'protected cells';
    patch.terrain=lake?(item.kind==='sea'?'water_inland_sea':'water_fresh'):item.terrain;
    return patch;
  }
  function stampArea(p,c){
    for(const x of brushCells(c,p.a.brush)){
      const k=key(x);if(p.seen.has(k))continue;p.seen.add(k);
      const patch=areaPatch(p,x);
      if(typeof patch==='string'){p.skip[patch]=(p.skip[patch]||0)+1;continue;}
      p.cells.set(k,{x,patch});if(patch.terrain)p.change++;
    }
  }
  function startArea(a,c,ev){
    if(a.form||pendingArea?.a===a)return;
    const obj=areaItem(a);
    if(!obj||a.mode==='select'||ev.altKey){
      const id=subAt(c.Q,c.R)[a.field];
      if(id&&areaList(a).some(o=>o.id===id))selectArea(a,id);
      else toast('No named '+a.key+' on this cell.');
      return;
    }
    if(pendingArea)return toast('Apply or cancel the preview in '+pendingArea.a.key+' editing first.');
    const p={a,id:obj.id,name:obj.name,mode:a.mode,paint:a.paint,skip:{},cells:new Map(),seen:new Set(),change:0};
    S.drag={area:p,prev:c,last:key(c)};stampArea(p,c);drawOverlay();
  }
  function commitArea(a){
    const p=pendingArea;if(!p||p.a!==a)return;
    for(const {x,patch} of p.cells.values()){
      if(JSON.stringify(areaPatch(p,x))!==JSON.stringify(patch)){
        cancelArea(a);toast('The map changed. Preview the stroke again.');return;
      }
    }
    const op=p.mode==='add'?'Add to ':'Remove from ';
    areaStep(op+p.name,()=>{
      for(const {x,patch} of p.cells.values())SD().setSubhexOverride(x.Q,x.R,patch,{deferSave:true});
      SD().flushOverrides();
    });
    a.status=p.cells.size+' cells changed · '+p.change+' terrain changes';
    pendingArea=null;render();
  }
  function areaOverlay(g,R,a){
    // Draw shared boundaries only once, using the six axial neighbor directions.
    const point=c=>stagePt(c.Q,c.R);
    const draw=(d,fill,stroke,width)=>{
      if(!d)return;
      const el=document.createElementNS(NS,'path');
      el.setAttribute('d',d);el.setAttribute('fill',fill);el.setAttribute('stroke',stroke);
      el.setAttribute('vector-effect','non-scaling-stroke');el.setAttribute('stroke-width',width);g.appendChild(el);
    };
    const p=S.drag?.area||(pendingArea?.a===a?pendingArea:null);
    const cells=areaItem(a)?members(a):[], keys=cells.length?(a.cache.keys ||= new Set(cells.map(key))):new Set();
    let inside='',edge='',preview='';
    const bb=viewBox();
    for(const c of cells){
      const m=SD().subhexSvgCenter(c.Q,c.R);
      if(m.x<bb.minX-2*R||m.x>bb.maxX+2*R||m.y<bb.minY-2*R||m.y>bb.maxY+2*R)continue;
      const {x,y}=point(c);inside+=subhexHexD(x,y,R);
      SD().NEIGHBOR_DELTAS.forEach(([q,r],i)=>{
        if(keys.has(key({Q:c.Q+q,R:c.R+r})))return;
        const vertex=j=>[x+R*Math.cos(j*Math.PI/3),y+R*Math.sin(j*Math.PI/3)].join(',');
        edge+='M'+vertex(i)+'L'+vertex(i+1);
      });
    }
    const color=a.key==='lake'?'#6de5ff':'#ffe070';
    draw(inside,a.key==='lake'?'#189cef44':'#ffbb1144','none',0);draw(edge,'none',color,2.5);
    if(p){
      for(const {x:c} of p.cells.values()){const {x,y}=point(c);preview+=subhexHexD(x,y,R);}
      const add=p.mode==='add';draw(preview,add?'#38db8377':'#ef4f5777',add?'#065230':'#821720',1.5);
    }
  }
  function featuresPane(){
    const icon = k => { if (!IC()) return ''; const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', '20'); s.setAttribute('height', '20'); IC().appendFeature(s, k, 12, 12, 14); return s.outerHTML; };
    return FEATURE_GROUPS.map(([g, kinds]) => `
      <div class="hs-lbl">${g}</div>
      <div class="hs-grid2">${kinds.map(k => `<button type="button" class="hs-item${S.feature === k ? ' on' : ''}" data-hs-feature="${k}">${icon(k)}<span>${k[0].toUpperCase() + k.slice(1)}</span></button>`).join('')}</div>`).join('') + `
      <div class="hs-row"><button type="button" class="hs-btn${S.feature === 'erase' ? ' on' : ''}" data-hs-feature="erase">⌫ Remove feature</button></div>
      <label class="hs-field">Name<input type="text" data-hs-fname value="${esc(S.featureName)}" placeholder="Optional — e.g. Old Mill"></label>
      <div class="hs-hint">Pick a kind, then click a cell to place it. With no kind picked, click a cell that has a feature to edit its kind, name and notes.</div>`;
  }
  function wire(){
    const q = (sel, fn) => host.querySelectorAll(sel).forEach(fn);
    q('[data-hs-label]', b=>b.onclick=()=>{
      const [Q,R]=b.dataset.hsLabel.split(',').map(Number);
      centerOnCell({Q,R}); showCard({Q,R});
    });
    q('[data-hs-fogoff]', b => b.onclick = () => setFogBrush(false));
    q('[data-hs-terrain]', b => b.onclick = () => { S.terrain = b.dataset.hsTerrain || null; S.pick = false; closeCard(); render(); });
    q('[data-hs-brush]', b => b.onclick = () => { S.brush = +b.dataset.hsBrush; render(); });
    q('[data-hs-pick]', b => b.onclick = () => { S.pick = !S.pick; render(); });
    q('input[name="hs-also"]', r => r.onchange = () => { S.withRegion = r.value === '1' && r.checked; });
    q('[data-hs-path]', b => b.onclick = () => { S.path = b.dataset.hsPath; S.pathMode = null; S.world = null; render(); });
    q('[data-trace-name]',input=>{
      input.oninput=()=>{
        trace.name=input.value;
        host.querySelector('[data-trace-error]').textContent='';
        modeStrip();
      };
      input.onkeydown=e=>{
        if(e.key==='Enter'||e.key==='Escape'){
          e.preventDefault();e.stopPropagation();
          if(e.key==='Escape')traceAction('cancel');
          else if(trace.points.length>1)traceAction('finish');
          else input.blur();
        }
      };
    });
    q('[data-trace]',b=>b.onclick=()=>traceAction(b.dataset.trace));
    q('[data-hs-new]', b => b.onclick = () => newPath(b.dataset.hsNew));
    q('[data-hs-filter]', b => b.onclick = () => { S.pf = b.dataset.hsFilter; render(); });
    q('[data-hs-xshow]', b => b.onclick = () => { const sel = S.path && SP().getPath(S.path), xs = openCrossings(sel); if (!xs.length) return; const i = S.xi % xs.length; centerOnCell(xs[i].at); S.xi = i + 1; render(); });
    q('[data-hs-xfix]', b => b.onclick = () => fixCrossing(b.dataset.hsXfix));
    q('[data-hs-world]', b => b.onclick = () => { S.world = S.world === b.dataset.hsWorld ? null : b.dataset.hsWorld; S.path = null; S.pathMode = null; render(); });
    q('[data-hs-takeover]', b => b.onclick = takeOver);
    q('[data-hs-pact]', b => b.onclick = () => pathAction(b.dataset.hsPact));
    q('[data-hs-tier]', s => s.onchange = () => { SP().setPathTier(S.path, s.value); render(); });
    if(areas[S.tab])wireArea(areas[S.tab]);
    q('[data-hs-feature]', b => b.onclick = () => { S.feature = S.feature === b.dataset.hsFeature ? null : b.dataset.hsFeature; render(); });
    q('[data-hs-fname]', i => i.oninput = () => { S.featureName = i.value; });
  }

  // ── actions ──
  function label2(t){ if (window.GCCMapLayers && GCCMapLayers.label) GCCMapLayers.label(t); }
  function takeOver(){
    const name = S.world; if (!name || !window.GHRoads) return;
    label2(`Edit ${name} at 3 miles`);
    const L = window.GCCMapLayers;
    if (L && L.beginStep) L.beginStep();
    let id = null;
    try { id = GHRoads.takeOver(name); } finally { if (L && L.endStep) L.endStep(); }
    if (!id){ toast(`${name} is already drawn from subhex paths here`); S.world = null; render(); return; }
    S.world = null; S.path = id; S.pathMode = null;
    const reached = snapEnds(id, 4);
    toast(`${name} can now be dragged — pull the line around the terrain${reached.length ? '; it runs into ' + reached.join(' and ') : ''}`);
    render();
  }
  function focusPath(id,cell,kind){
    if(trace)return toast('Finish or cancel the open path preview first.');
    if(kind) return newPath(kind);
    if(!SP().getPath(id)) return toast('Path no longer available');
    S.path=id; S.world=null; S.pathMode=null; S.xi=0; S.pf='all';
    if(cell) centerOnCell(cell);
    render();
    host.scrollTop=0;
  }
  function newPath(kind){
    trace={name:'',kind,points:[]};
    S.path=null; S.pathMode=null; S.world=null; S.pf='all';
    render();
  }
  // A road or trail ends in the settlement it serves: an end within `reach` cells of a city, town or village runs on
  // into that settlement's subhex. Returns the names reached.
  function snapEnds(id, reach){
    const p = SP().getPath(id); if (!p || p.kind === 'river' || p.cells.length < 2 || !SD().settlementCells) return [];
    const sites = SD().settlementCells(), hit = [];
    const nearest = c => sites.filter(x => { const d = hexDist(x, c); return d > 0 && d <= reach; }).sort((a, b) => hexDist(a, c) - hexDist(b, c))[0];
    const first = p.cells[0], last = p.cells[p.cells.length - 1];
    const onSite = c => sites.some(x => same(x, c));
    const tail = !onSite(last) && nearest(last), head = !onSite(first) && nearest(first);
    const prev = S.path; S.path = id;
    if (tail){ extendTo(tail); hit.push(tail.name || 'a settlement'); }
    if (head){ prependTo(head); hit.push(head.name || 'a settlement'); }
    S.path = prev;
    return hit;
  }
  function pathAction(a){
    const p = SP().getPath(S.path); if (!p) return;
    if(a==='first'||a==='last'){const c=a==='first'?p.cells[0]:p.cells.at(-1);if(c)centerOnCell(c);return;}
    if (a === 'draw' || a === 'split' || a === 'join'){ S.pathMode = S.pathMode === a ? null : a; render(); return; }
    if (a === 'rename'){ const n = (prompt('New name:', p.name) || '').trim(); if (n && n !== p.name){ SP().renamePath(p.id, n); render(); } return; }
    if (a === 'reverse'){ label2(`Reverse ${p.name}`); SP().reverseCells(p.id); toast(`${p.name} now runs the other way`); render(); return; }
    if (a === 'snap'){
      label2(`Run ${p.name} into its settlements`);
      const L = window.GCCMapLayers; if (L && L.beginStep) L.beginStep();
      let hit = []; try { hit = snapEnds(p.id, 12); } finally { if (L && L.endStep) L.endStep(); }
      toast(hit.length ? `${p.name} now runs into ${hit.join(' and ')}` : 'Both ends are already at a settlement, or none is within 12 cells');
      render(); return;
    }
    if (a === 'delete'){
      const links=window.GHRoads?.links?.(p)||[];
      const extra=links.length ? '\nAlso remove the underlying 30-mile stretch of '+[...new Set(links.map(l=>l.name))].join(', ')+'.' : '';
      if (!confirm(`Delete ${p.name}?${extra}\nCtrl+Z brings it back. Publish removes it from players’ maps.`)) return;
      if(links.length) GHRoads.removeDetail(p,links);
      else { label2(`Delete ${p.name}`); SP().deletePath(p.id); }
      S.path = null; S.pathMode = null; render();
    }
  }
  function splitAt(c){
    const p = SP().getPath(S.path);
    const i = p.cells.findIndex(x => same(x, c));
    if (i <= 0 || i >= p.cells.length - 1){ toast('Click a cell part way along it'); return; }
    let n = `${p.name} 2`; for (let k = 3; SP().findByKindName(p.kind, n); k++) n = `${p.name} ${k}`;
    n = (prompt(`Cut ${p.name} here. Both parts keep this cell.\n\nName for the part after it:`, n) || '').trim();
    if (!n) return;
    const tail = p.cells.slice(i);
    label2(`Split ${p.name}`);
    const q = SP().createPath(p.kind, n, tail);
    if (!q){ toast(`There is already a ${p.kind} called ${n}`); return; }
    const links=window.GHRoads?.links?.(p)||[];
    if(links.length){
      const headHexes=roadParents(p.cells.slice(0,i+1)), tailHexes=roadParents(tail);
      const part=keep=>links.map(l=>({...l,hexes:l.hexes.filter(keep)})).filter(l=>l.hexes.length);
      SP().setWorldLinks(p.id,part(k=>headHexes.has(k)||!tailHexes.has(k)));
      SP().setWorldLinks(q.id,part(k=>tailHexes.has(k)));
    }
    if (p.tier) SP().setPathTier(q.id, p.tier);
    SP().replaceSpan(p.id, i + 1, p.cells.length - 1, []);
    S.pathMode = null; render();
    toast(`Split ${p.name}: ${i + 1} and ${tail.length} cells`);
  }
  function joinAt(c){
    const a = SP().getPath(S.path);
    const other = SP().pathsAtCell(c.Q, c.R).map(id => SP().getPath(typeof id === 'string' ? id : id.id)).find(p => p && p.id !== a.id && p.kind === a.kind);
    if (!other){ toast(`No other ${a.kind} at that cell`); return; }
    const A0 = a.cells[0], A1 = a.cells[a.cells.length - 1], B0 = other.cells[0], B1 = other.cells[other.cells.length - 1];
    const adj = (x, y) => SP().isNeighbor(x, y);
    let cells = null;
    if (same(A1, B0)) cells = a.cells.concat(other.cells.slice(1));
    else if (adj(A1, B0)) cells = a.cells.concat(other.cells);
    else if (same(B1, A0)) cells = other.cells.concat(a.cells.slice(1));
    else if (adj(B1, A0)) cells = other.cells.concat(a.cells);
    else if (a.kind !== 'river' && (same(A1, B1) || adj(A1, B1))) cells = a.cells.concat(other.cells.slice().reverse().slice(same(A1, B1) ? 1 : 0));
    else if (a.kind !== 'river' && (same(A0, B0) || adj(A0, B0))) cells = other.cells.slice().reverse().concat(a.cells.slice(same(A0, B0) ? 1 : 0));
    if (!cells){ toast(a.kind === 'river' ? `${other.name} doesn't start where ${a.name} ends (Reverse one first?)` : `${other.name} has no end next to an end of ${a.name}`); return; }
    if (!confirm(`Join ${other.name} onto ${a.name}? ${other.name} becomes part of ${a.name}.`)) return;
    label2(`Join ${other.name} onto ${a.name}`);
    const links=window.GHRoads?.links && a.kind!=='river'?[...GHRoads.links(a),...GHRoads.links(other)]:null;
    if(!SP().replaceSpan(a.id,0,a.cells.length-1,cells))return toast('Join failed. Both paths were kept.');
    if(links)SP().setWorldLinks(a.id,links);
    SP().deletePath(other.id);
    S.pathMode = null; render();
  }
  function extendTo(c){
    const p = SP().getPath(S.path); if (!p) return;
    if (!p.cells.length){ SP().appendCell(p.id, c.Q, c.R); return; }
    const last = p.cells[p.cells.length - 1];
    if (same(last, c)) return;
    SP().replaceSpan(p.id,p.cells.length-1,p.cells.length-1,SP().hexLine(last,c));
  }
  function prependTo(c){
    const p = SP().getPath(S.path); if (!p || !p.cells.length) return;
    const first = p.cells[0]; if (same(first, c)) return;
    SP().replaceSpan(p.id,0,0,SP().hexLine(first,c).reverse());
  }
  // ── painting (cells) ──
  function applyBrush(c){
    const D = SD();
    if (S.fog){
      const F = window.GCCFog; if (!F) return;
      for (const x of brushCells(c)){ if (S.fogHide) F.hideSubhex(x.Q, x.R, { deferSave: true }); else F.revealSubhex(x.Q, x.R, { deferSave: true }); }
      if (!S.flushT) S.flushT = setTimeout(() => { S.flushT = null; F.flush(); }, 150);
      return;
    }
    for (const x of brushCells(c)){
      const pt = parentTerrainOf(x.Q, x.R);
      if (S.tab === 'paint'){
        if(!D.ownerOf(x.Q,x.R)||S.drag.painted.has(key(x)))continue;
        S.drag.painted.add(key(x));
        const t = S.terrain;
        const cur = D.peekOverride(x.Q, x.R);
        if ((cur && cur.terrain || null) !== t) D.setSubhexOverride(x.Q, x.R, { terrain: t }, { deferSave: true });
        if (t && S.withRegion && S.region){ const r = D.getRegion(S.region); if (r && r.terrain === t) D.setSubhexOverride(x.Q, x.R, { regionId: S.region }, { deferSave: true }); }
      }
    }
    if (!S.flushT) S.flushT = setTimeout(() => { S.flushT = null; SD().flushOverrides(); }, 120);
  }
  let lmSync = false;
  function landmarkFollows(Q, R){
    const D = SD(), L = (typeof GCCLandmarks !== 'undefined') ? GCCLandmarks : null;
    if (lmSync || !L || !L.deletedNames || typeof hexIdStr !== 'function') return null;
    const f = (D.peekOverride(Q, R) || {}).feature; if (!f || !f.kind || !f.name) return null;
    const want = f.name.trim().toLowerCase(), gone = L.deletedNames();
    const name = L.allNames().concat(gone).find(n => n.toLowerCase() === want); if (!name) return null;
    const o = D.ownerOf(Q, R); if (!o) return null;
    const id = hexIdStr(o.col, o.row), c = D.subhexSvgCenter(Q, R), was = gone.includes(name) ? null : L.getByName(name);
    const sym = was && was.symbolPixel;
    if (was && was.id === id && f.landmarkId === id && sym && Math.abs(sym.mx - c.x) < .5 && Math.abs(sym.my - c.y) < .5) return null;
    const there = L.getById(id);
    if (there && there.name !== name){ toast(`${there.name} is already in ${id}: ${name} is not moved on the 30-mile map`); return null; }
    lmSync = true;
    try {
      if (!was) L.restoreLandmark(name);
      const base = L.getByName(name) || {}, pin = base.id && base.id !== id && D.findCellPinnedToLandmark(base.id);
      if (pin && !(pin.Q === Q && pin.R === R)) D.unpinLandmark(base.id);
      L.setOverride({ name, id, kind: base.kind, symbolPixel: { mx: c.x, my: c.y } });
      D.pinLandmarkToCell(Q, R, id, { kind: f.kind, name: f.name });
    } finally { lmSync = false; }
    if (typeof rebuildLandmarkOverlay === 'function') rebuildLandmarkOverlay();
    return name;
  }
  function reconcileLandmarks(){
    const L = (typeof GCCLandmarks !== 'undefined') ? GCCLandmarks : null, D = SD();
    if (!L || !L.deletedNames || !D || !D.allAuthored) return [];
    const out = [];
    for (const o of D.allAuthored()){
      const n = o.feature && o.feature.name ? o.feature.name.trim().toLowerCase() : '';
      if (!n || !L.deletedNames().some(x => x.toLowerCase() === n)) continue;
      const got = landmarkFollows(o.Q, o.R); if (got) out.push(got);
    }
    if (out.length){ if (D.flushOverrides) D.flushOverrides(); toast(`Back on the 30-mile map, where the 3-mile map has ${out.length === 1 ? 'it' : 'them'}: ${out.join(', ')}`); }
    return out;
  }
  function anchorAt(c){
    const owner=SD().ownerOf(c.Q,c.R);
    if(!owner)return null;
    const lm=GCCLandmarks.getByHex(owner.col,owner.row);
    return lm && same(c,defaultPartySub(owner.col,owner.row)) ? lm : null;
  }
  function findSites(query){
    const q=query.trim().toLowerCase();
    if(!q)return [];
    const results=[], seen=new Set();
    function add(c,name,kind,id){
      const k=key(c)+'/'+name.toLowerCase();
      if(seen.has(k))return;
      seen.add(k);
      results.push({Q:c.Q,R:c.R,name,kind,id});
    }
    for(const o of SD().allAuthored()){
      const n=o.feature?.name;
      if(n&&n.toLowerCase().includes(q))add(o,n,o.feature.kind,parentLabel(o.Q,o.R));
    }
    for(const [id,lm] of GCCLandmarks.all()){
      if(!lm.name.toLowerCase().includes(q))continue;
      const h=GCCLandmarks.hex(id), c=h&&defaultPartySub(h.col,h.row);
      if(c)add(c,lm.name,lm.kind,id);
    }
    const rank=o=>o.name.toLowerCase()===q?0:o.name.toLowerCase().startsWith(q)?1:2;
    return results.sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name));
  }
  function focusSite(c){
    if(!S.on||!SD().ownerOf(c.Q,c.R))return toast('Switch to Local to inspect this site.');
    centerOnStagePoint(stagePt(c.Q,c.R));
    showCard(c);
  }
  function placeFeature(c){
    const D=SD(), existing=D.getCellFeature(c.Q,c.R);
    if (S.feature==='erase'){
      if(!D.peekOverride(c.Q,c.R)?.feature)return toast('No editable local feature here.');
      if(!confirm('Remove '+(existing.name||existing.kind)+' from this cell? The world landmark will remain.'))return;
      label2('Remove feature'); D.setSubhexOverride(c.Q,c.R,{feature:null}); return;
    }
    if(existing||anchorAt(c)||nativeSite(c.Q,c.R)){
      S.feature=null; render(); showCard(c);
      return toast('Site already here. Inspect it or move it first.');
    }
    const name=S.featureName.trim();
    if(name && findSites(name).some(o=>o.name.toLowerCase()===name.toLowerCase()&&GCCLandmarks.getByName(o.name)?.id)){
      return toast('That landmark exists. Use Find site to move it.');
    }
    if(S.feature==='city' && /^water/.test(subAt(c.Q,c.R).terrain))return toast('Choose land beside the water for a city.');
    label2('Place '+S.feature);
    const f = { kind: S.feature, siteId:GHDiscoveries.newId() }; if (S.featureName.trim()) f.name = S.featureName.trim();
    D.setSubhexOverride(c.Q, c.R, { feature: f });
    const lm = landmarkFollows(c.Q, c.R); if (lm) toast(`${lm} is here on the 30-mile map too`);
  }

  // ── cell card (⌖ Pick) ──
  // A world city can exist before the GM has authored any local feature.
  let moving=null;
  function moveSite(from,to,name,preview=false){
    const D=SD(),L=window.GCCLandmarks, old=D.peekOverride(from.Q,from.R);
    const source=old?.feature, lm=L.getByName(name);
    const reject=text=>{
      if(moving){
        moving.to=null;
        S.card.querySelector('[data-move-note]').textContent=text;
        S.card.querySelector('[data-confirm-move]').hidden=true;
        drawOverlay();
      }
      toast(text);return false;
    };
    if(!D.ownerOf(to.Q,to.R)||same(from,to))return reject('Choose a different cell on the map.');
    if(moving && moving.source!==JSON.stringify(source))return reject('Site details changed. Cancel and inspect the site again.');
    if(!source && anchorAt(from)?.name!==name)return reject('Site moved. Cancel and find the site again.');
    if(source && source.name!==name)return reject('The original site changed. Inspect it again.');
    if(!source && (!lm?.id || lm.id!==parentLabel(from.Q,from.R)))return reject('Inspect the original site again.');
    if(D.getCellFeature(to.Q,to.R)||nativeSite(to.Q,to.R)||anchorAt(to))return reject('That cell already has a site.');
    const id=parentLabel(to.Q,to.R), other=L.getById(id);
    if((lm?.id||source?.landmarkId)&&other&&other.name!==name)return reject('That world hex already contains '+other.name+'.');
    if((lm?.kind==='city'||source?.kind==='city') && /^water/.test(subAt(to.Q,to.R).terrain))return reject('Choose a land cell beside the water.');
    const site=nativeSite(from.Q,from.R);
    const f=source?{...source}:{kind:D.FEATURE_KINDS.includes(lm.kind)?lm.kind:'landmark',name};
    if(site){ f.siteId='scene-'+site.scene; f.sceneId ||= site.scene; }
    if(f.sceneId && (D.peekOverride(to.Q,to.R)?.discoveries||[]).some(x=>x.scene))return reject('Destination already has an entrance.');
    if(preview){
      moving.to=to;
      const adjacent=D.NEIGHBOR_DELTAS.some(([x,y])=>D.ownerOf(to.Q+x,to.R+y)&&/^water/.test(subAt(to.Q+x,to.R+y).terrain));
      const coast=adjacent?'Borders a water cell.':'No adjacent water cell.';
      const crossing=parentLabel(from.Q,from.R)!==id && lm?.id?' The world marker will change hex.':'';
      S.card.querySelector('[data-move-note]').textContent=
        'To '+id+' · Q'+to.Q+', R'+to.R+' · '+label(subAt(to.Q,to.R).terrain)+' · '+hexDist(from,to)*3+' mi. '+coast+crossing+' Choose another cell or confirm.';
      S.card.querySelector('[data-confirm-move]').hidden=false;
      drawOverlay();
      return;
    }
    f.siteId ||= GHDiscoveries.newId();
    delete f.landmarkId;
    const layers=window.GCCMapLayers;
    layers?.closeStep?.();
    label2('Move '+name);
    layers?.beginStep?.();
    try{
      if(source)D.setSubhexOverride(from.Q,from.R,{feature:null,...(old.name===name?{name:''}:{})});
      D.setSubhexFeature(to.Q,to.R,f);
      landmarkFollows(to.Q,to.R);
    }finally{ layers?.endStep?.(); layers?.closeStep?.(); }
    showCard(to);
    toast(name+' moved to '+id+' · Q'+to.Q+', R'+to.R+'. Review before publishing.');
    return true;
  }
  function closeCard(){
    moving=null;
    if (S.card){ S.card.remove(); S.card=null; S.selected=null; drawOverlay(); }
  }
  function refreshCard(){ if (S.selected) showCard(S.selected); }
  function showCard(c){
    closeCard();
    const sub = subAt(c.Q, c.R), ov = SD().peekOverride(c.Q, c.R) || {};
    const landmark=anchorAt(c);
    const original=typeof nativeSite==='function' && nativeSite(c.Q,c.R);
    const source=original || landmark;
    const movable=ov.feature?.name || (!sub.feature && landmark?.name);
    const paths = SP().pathsAtCell(c.Q, c.R).map(id => SP().getPath(typeof id === 'string' ? id : id.id)).filter(Boolean).map(p => p.name);
    const reg = sub.regionId && SD().getRegion(sub.regionId), lake = sub.lakeId && SD().getLake(sub.lakeId);
    const rows = [['Terrain', label(sub.terrain) + (ov.terrain ? ' (set by you)' : sub.source === 'canonical' ? ' (scanned)' : ' (generated)')]];
    if (paths.length) rows.push(['On', paths.join(' · ')]);
    if (sub.feature && sub.feature.kind) rows.push(['Feature', sub.feature.kind + (sub.feature.name ? ' — ' + sub.feature.name : '')]);
    if (reg) rows.push(['Region', reg.name]);
    if (lake) rows.push(['Lake', lake.name]);
    const d = document.createElement('div');
    d.className = 'hs-cellcard';
    d.innerHTML = `<div class="hs-card-title"><b>${esc(movable||source?.name||'Cell')}</b><span>${esc(parentLabel(c.Q, c.R))} · Q${c.Q}, R${c.R}</span><button type="button" aria-label="Close" data-hs-x>×</button></div>
      ${movable?'<button class="hs-btn hs-wide" type="button" data-move-site>Move '+esc(movable)+'</button><div class="hs-note" data-move-note role="status"></div>':''}
      ${rows.map(([k, v]) => `<div class="hs-kv"><span>${k}</span><span>${esc(v)}</span></div>`).join('')}
      ${sub.feature && sub.feature.kind ? `<div class="hs-lbl">Feature</div>
      <label class="hs-field">Kind<select data-hs-fkind>${(SD().FEATURE_KINDS || []).map(k => `<option value="${k}" ${sub.feature.kind === k ? 'selected' : ''}>${k[0].toUpperCase() + k.slice(1)}</option>`).join('')}</select></label>
      <label class="hs-field">Feature name<input type="text" data-hs-fnm value="${esc(sub.feature.name || '')}" placeholder="Shown on the map"></label>
      <label class="hs-field">Feature notes<textarea rows="2" data-hs-fnotes>${esc(sub.feature.notes || '')}</textarea></label>
      <div class="hs-lbl">Public site details</div>
      <label class="hs-field">Description<textarea rows="3" maxlength="600" data-site="description">${esc(sub.feature.description)}</textarea></label>
      <label class="hs-field">Population<input maxlength="32" data-site="population" value="${esc(sub.feature.population)}"></label>
      <label class="hs-field">Services<input maxlength="240" data-site="services" placeholder="Inn, stables, temple" value="${esc(sub.feature.services)}"></label>
      <label class="hs-field">Game scene<select data-site="sceneId">
        <option value="">${typeof nativeSite==='function' && nativeSite(c.Q,c.R) ? 'Use original entrance' : 'Map only'}</option>
        ${Object.entries(window.ADNDLocations?.scenes(typeof ADNDWhere==='undefined'?null:ADNDWhere.camp()) || {}).map(([id,s])=>`<option value="${esc(id)}" ${id===sub.feature.sceneId?'selected':''}>${esc(s.name)}</option>`).join('')}
      </select></label>
      <div class="hs-note">Links to the existing scene. Leaving returns you here.</div>
      <button type="button" class="hs-btn hs-danger hs-wide" data-hs-fgone>Remove feature</button>` : ''}
      ${!sub.feature && source ? `<button type="button" class="hs-btn hs-wide" data-add-site>Add details for ${esc(source.name)}</button>` : ''}
      <label class="hs-field">Map label<input type="text" placeholder="Shown on empty cells" data-hs-cname value="${esc(ov.name || '')}"></label>
      <label class="hs-field">GM notes<textarea rows="2" data-hs-cnotes>${esc(ov.notes || '')}</textarea></label>`;
    const detail=document.getElementById('he-detail');
    detail.appendChild(d); S.card=d; S.selected=c;
    detail.parentElement.classList.remove('he-collapsed');
    detail.parentElement.querySelector('.he-collapse').textContent='▴';
    detail.scrollTop=0;
    const move=d.querySelector('[data-move-site]');
    function startMove(from,name){
      moving={from,name,to:null,source:JSON.stringify(SD().peekOverride(from.Q,from.R)?.feature)};
      S.selected=from;
      d.innerHTML='<div class="hs-card-title"><b>Move '+esc(name)+'</b></div>'+
        '<div>From '+esc(parentLabel(from.Q,from.R))+' · Q'+from.Q+', R'+from.R+'</div>'+
        '<div class="hs-preview" data-move-note role="status">Click an empty destination to preview it. For a lake port, choose land beside water.</div>'+
        '<button type="button" class="hs-btn hs-wide" data-confirm-move hidden>Confirm move</button>'+
        '<button type="button" class="hs-btn hs-wide" data-cancel-move>Cancel move (Esc)</button>';
      detail.scrollTop=0;
      d.querySelector('[data-confirm-move]').onclick=()=>{
        if(moving?.to)moveSite(from,moving.to,name);
      };
      d.querySelector('[data-cancel-move]').onclick=()=>showCard(c);
      moving.cancel=()=>showCard(c);
      drawOverlay();
    }
    if(move)move.onclick=()=>{
      startMove(c,movable);
    };
    d.querySelector('[data-hs-x]').onclick=()=>{ closeCard(); render(); };
    if (S.tab==='labels') d.querySelector('[data-hs-cname]').focus({preventScroll:true});
    drawOverlay();
    window.GHDiscoveries?.editor(d,c,()=>showCard(c));
    if(!sub.feature && !source){
      const more=document.createElement('details');
      more.innerHTML='<summary class="hs-lbl">Move a map feature here</summary><select aria-label="Existing feature"></select><button type="button" class="hs-btn">Move feature</button>';
      const select=more.querySelector('select');
      more.ontoggle=()=>{
        if(!more.open)return;
        select.replaceChildren(new Option('Choose a feature…',''));
        const options=SD().allAuthored().filter(o=>o.feature?.name).map(o=>({name:o.feature.name,Q:o.Q,R:o.R}));
        const names=new Set(options.map(o=>o.name.toLowerCase()));
        for(const [id,lm] of GCCLandmarks.all()){
          if(lm.kind!=='city'||names.has(lm.name.toLowerCase()))continue;
          const h=GCCLandmarks.hex(id), a=h&&defaultPartySub(h.col,h.row);
          if(a&&!SD().getCellFeature(a.Q,a.R))options.push({...a,name:lm.name});
        }
        for(const o of options.sort((a,b)=>a.name.localeCompare(b.name))){
          const option=new Option(o.name+' · '+o.Q+','+o.R,o.Q+','+o.R);
          option.dataset.name=o.name;
          select.add(option);
        }
      };
      more.querySelector('button').onclick=()=>{
        if(!select.value)return toast('Choose a feature first.');
        const [Q,R]=select.value.split(',').map(Number);
        const name=select.selectedOptions[0].dataset.name;
        startMove({Q,R},name);
        moveSite({Q,R},c,name,true);
      };
      d.append(more);
    }
    const setF = patch => { const cur = (SD().peekOverride(c.Q, c.R) || {}).feature || sub.feature; const f = Object.assign({siteId:GHDiscoveries.newId()}, cur, patch); for (const k of ['name', 'notes']) if (!f[k]) delete f[k]; label2('Edit feature'); SD().setSubhexOverride(c.Q, c.R, { feature: f }); const lm = landmarkFollows(c.Q, c.R); if (lm) toast(`${lm} is here on the 30-mile map too`); };
    d.querySelector('[data-add-site]')?.addEventListener('click',()=>{
      const kind=source.kind || landmark?.kind;
      label2('Add site details');
      SD().setSubhexFeature(c.Q,c.R,{kind:SD().FEATURE_KINDS.includes(kind)?kind:'landmark',name:source.name});
      showCard(c);
    });
    d.querySelectorAll('[data-site]').forEach(el=>el.onchange=()=>setF({[el.dataset.site]:el.value.trim()}));
    const fk = d.querySelector('[data-hs-fkind]'); if (fk){
      fk.onchange = e => setF({ kind: e.target.value });
      d.querySelector('[data-hs-fnm]').onchange = e => {
        const name=e.target.value.trim();
        if(name && GCCLandmarks.all().some(([,lm])=>lm.name.toLowerCase()===name.toLowerCase() && lm.name!==sub.feature.name)){
          e.target.value=sub.feature.name||'';
          return toast('That landmark exists. Use Find site to move it.');
        }
        setF({name}); showCard(c);
      };
      d.querySelector('[data-hs-fnotes]').onchange = e => setF({ notes: e.target.value.trim() });
      d.querySelector('[data-hs-fgone]').onclick = () => { if(!confirm('Remove this local feature and its details? The world landmark will remain.'))return; label2('Remove feature'); SD().setSubhexOverride(c.Q, c.R, { feature: null }); closeCard(); };
    }
    d.querySelector('[data-hs-cname]').onchange = e => { label2('Edit map label'); SD().setSubhexOverride(c.Q,c.R,{name:e.target.value.trim()}); };
    d.querySelector('[data-hs-cnotes]').onchange = e => { label2('Edit cell notes'); SD().setSubhexOverride(c.Q,c.R,{notes:e.target.value}); };
    ['mousedown', 'click', 'wheel'].forEach(t => d.addEventListener(t, e => e.stopPropagation()));
  }

  // ── overlay: brush ring, selected path, drag ghost ──
  function overlay(){
    const svg = document.getElementById('hex-svg'); if (!svg) return null;
    let g = document.getElementById('subhex-edit-overlay');
    if (!g){ g = document.createElementNS(NS, 'g'); g.id = 'subhex-edit-overlay'; g.style.pointerEvents = 'none'; svg.appendChild(g); }
    else if (g !== svg.lastElementChild) svg.appendChild(g);
    return g;
  }
  function polyD(cells){ return cells.map((c, i) => { const p = stagePt(c.Q, c.R); return (i ? 'L' : 'M') + p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(''); }
  function drawOverlay(){
    if(S.tab==='paint' && S.hover && host){
      const info=host.querySelector('[data-brush-info]');
      if(info && SD().ownerOf(S.hover.Q,S.hover.R)){
        const c=S.hover;
        info.textContent=parentLabel(c.Q,c.R)+' · '+label(subAt(c.Q,c.R).terrain)+' · '+(S.drag?.painted?S.drag.painted.size+' covered':brushCells(c).length+' per stamp');
      }
    }
    const g = overlay(); if (!g) return;
    g.innerHTML = '';
    if (!S.on) return;
    const R = SD().SUB_R;
    if(moving?.to){
      const t=stagePt(moving.to.Q,moving.to.R);
      for(const [shape,stroke,fill] of [[polyD([moving.from,moving.to]),'#fff2bc','none'],[subhexHexD(t.x,t.y,R),'#83ffb7','#26a65766']]){
        const path=document.createElementNS(NS,'path');
        path.setAttribute('d',shape); path.setAttribute('fill',fill); path.setAttribute('stroke',stroke);
        path.setAttribute('stroke-width','2');path.setAttribute('vector-effect','non-scaling-stroke');
        if(fill==='none')path.setAttribute('stroke-dasharray','5 4');
        g.appendChild(path);
      }
    }
    if (S.selected){
      const m=stagePt(S.selected.Q,S.selected.R), ring=document.createElementNS(NS,'path');
      ring.setAttribute('d',subhexHexD(m.x,m.y,R));
      ring.setAttribute('fill','#e8b84033'); ring.setAttribute('stroke','#ffda7b');
      ring.setAttribute('stroke-width','2'); ring.setAttribute('vector-effect','non-scaling-stroke'); g.appendChild(ring);
    }
    if(S.tab==='paths'&&trace?.points.length){
      const line=(points,preview)=>{
        const el=document.createElementNS(NS,'path');
        el.setAttribute('d',polyD(points));el.setAttribute('fill','none');
        el.setAttribute('stroke',preview?'#fff9d1':'#f6b128');
        el.setAttribute('stroke-width',R*.65);
        if(preview)el.setAttribute('stroke-dasharray',R+' '+R);
        g.appendChild(el);
      };
      line(traceCells(),false);
      if(S.hover)line(SP().hexLine(trace.points.at(-1),S.hover),true);
      trace.points.forEach((c,i)=>{
        const a=stagePt(c.Q,c.R), dot=document.createElementNS(NS,'circle');
        dot.setAttribute('cx',a.x);dot.setAttribute('cy',a.y);dot.setAttribute('r',R*.58);
        dot.setAttribute('fill',i?'#ffdb77':'#89ffb7');dot.setAttribute('stroke','#342313');dot.setAttribute('stroke-width',R*.12);g.appendChild(dot);
      });
    }
    if (S.tab === 'paths' && S.path){
      const p = SP().getPath(S.path);
      if (p && p.cells.length){
        const cells = S.drag && S.drag.ghost ? S.drag.ghost : p.cells;
        const path = document.createElementNS(NS, 'path');
        path.setAttribute('d', polyD(cells)); path.setAttribute('fill', 'none'); path.setAttribute('stroke', '#f0b429');
        path.setAttribute('stroke-width', R * 0.9); path.setAttribute('stroke-linecap', 'round'); path.setAttribute('stroke-linejoin', 'round');
        path.setAttribute('opacity', '.55'); if (S.drag && S.drag.ghost) path.setAttribute('stroke-dasharray', `${R} ${R * 0.6}`);
        g.appendChild(path);
        p.cells.forEach((c, i) => {
          const s = stagePt(c.Q, c.R), dot = document.createElementNS(NS, 'circle');
          const end = i === 0 || i === p.cells.length - 1;
          dot.setAttribute('cx', s.x); dot.setAttribute('cy', s.y); dot.setAttribute('r', R * (end ? 0.55 : 0.38));
          dot.setAttribute('fill', end ? '#fff3c8' : '#f3cf86'); dot.setAttribute('stroke', '#5a4108'); dot.setAttribute('stroke-width', R * 0.12);
          g.appendChild(dot);
        });
      }
    }
    const area=areas[S.tab];
    if(area)areaOverlay(g,R,area);
    if(S.hover&&(S.fog||S.tab==='paint'&&!S.pick||area&&area.mode!=='select'&&areaItem(area)&&!area.form&&!pendingArea)){
      let d = '';
      for (const x of brushCells(S.hover,area?.brush)){
        const s = stagePt(x.Q, x.R);
        for (let i = 0; i < 6; i++){ const a = Math.PI / 3 * i; d += (i ? 'L' : 'M') + (s.x + R * Math.cos(a)).toFixed(1) + ',' + (s.y + R * Math.sin(a)).toFixed(1); }
        d += 'Z';
      }
      const ring = document.createElementNS(NS, 'path');
      ring.setAttribute('d', d); ring.setAttribute('fill', S.tab==='paint'&&TERRAIN[S.terrain]?.rgb?'rgba('+TERRAIN[S.terrain].rgb+',.55)':'rgba(255,243,200,.18)'); ring.setAttribute('stroke', '#fff3c8'); ring.setAttribute('stroke-width', R * 0.15);
      g.appendChild(ring);
    }
    if (S.tab === 'features' && S.hover && S.feature){
      const s = stagePt(S.hover.Q, S.hover.R), c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', s.x); c.setAttribute('cy', s.y); c.setAttribute('r', R); c.setAttribute('fill', 'none'); c.setAttribute('stroke', '#fff3c8'); c.setAttribute('stroke-width', R * 0.15);
      g.appendChild(c);
    }
  }

  // ── map events (capture phase on #map-wrap, registered at load so they run before the 30-mile handlers) ──
  function active(){ return S.on; }
  function onDown(ev){
    if (!S.on || ev.button !== 0 || ev.target.closest('.hs-cellcard')) return;
    const c = cellAtEvent(ev); if (!c) return;
    ev.stopImmediatePropagation(); ev.preventDefault();
    if(moving){moveSite(moving.from,c,moving.name,true);return;}
    if (S.tab==='inspect' || S.tab==='labels'){
      if (SD().ownerOf(c.Q,c.R)) showCard(c);
      return;
    }
    if(areas[S.tab]){
      if(SD().ownerOf(c.Q,c.R))startArea(areas[S.tab],c,ev);
      return;
    }
    if(S.tab==='paths'&&trace){
      if(!SD().ownerOf(c.Q,c.R))return toast('Choose a cell on the map.');
      if(!same(trace.points.at(-1),c))trace.points.push(c);
      render();return;
    }
    S.drag = { start: c, last: key(c), moved: false };
    if (S.fog){ S.fogHide = ev.shiftKey; S.stroke = true; applyBrush(c); return; }
    if (S.tab === 'paint'){
      if (!SD().ownerOf(c.Q,c.R)){ S.drag=null; return; }
      if (S.pick||ev.altKey){
        S.drag=null;
        const t=subAt(c.Q,c.R).terrain;
        if(!useTerrain(t))return toast('This terrain has no brush.');
        S.pick=false; render(); toast('Sampled '+label(t)); return;
      }
      S.drag.prev=c; S.drag.painted=new Set();
      window.GCCMapLayers?.closeStep?.();
      beginStroke(); applyBrush(c);
    }
    else if (S.tab === 'features'){ if (S.feature) placeFeature(c); else showCard(c, ev); S.drag = null; }
    else if (S.tab === 'paths'){
      // Pressing on a path that is not the selected one picks it, so one press-and-drag bends it; a road or trail that
      // is still drawn from the 30-mile map is taken over the moment the drag starts.
      if (!S.pathMode){
        const here = SP().pathsAtCell(c.Q, c.R).map(id => typeof id === 'string' ? id : id.id);
        const mine = S.path && SP().getPath(S.path);
        const onMine = mine && mine.cells.some(x => hexDist(x, c) <= 1);
        if (here.length && !here.includes(S.path) && !onMine){ S.path = here[0]; S.world = null; S.drag.pre = true; }
        else if (!here.length && !onMine && window.GHRoads){ const w = GHRoads.at(c); if (w){ S.world = w; S.path = null; S.drag.takeover = w; S.drag.pre = true; } }
      }
      const p = S.path && SP().getPath(S.path);
      if (p && !S.pathMode){
        let i = p.cells.findIndex(x => same(x, c));
        if (i < 0){
          // beside the line: grab the nearest point of it (not an end)
          const near = p.cells.findIndex((x, n) => n > 0 && n < p.cells.length - 1 && hexDist(x, c) === 1);
          if (near > 0){ S.drag.mode = 'move'; S.drag.index = near; }
        }
        if (i === p.cells.length - 1){ S.drag.mode = 'extend'; holdStep(); }
        else if (i === 0 && p.cells.length > 1){ S.drag.mode = 'prepend'; holdStep(); }
        else if (i > 0) S.drag.mode = 'move', S.drag.index = i;
      }
    }
  }
  function onMove(ev){
    if (!S.on) return;
    const c = cellAtEvent(ev);
    if (c && (!S.hover || !same(S.hover, c))){ S.hover = c; if (!S.drag) drawOverlay(); }
    const d = S.drag; if (!d || !c) return;
    if (key(c) === d.last) return;
    d.last = key(c); d.moved = true;
    if(d.area){
      if(!SD().ownerOf(c.Q,c.R)){d.prev=null;return;}
      for(const x of d.prev?SP().hexLine(d.prev,c).slice(1):[c])stampArea(d.area,x);
      d.prev=c;drawOverlay();return;
    }
    if (d.takeover){
      takeOver(); d.takeover = null;
      const p = S.path && SP().getPath(S.path), i = p ? p.cells.findIndex(x => same(x, d.start)) : -1;
      if (!p || i < 0){ S.drag = null; return; }
      if (i === 0 || i === p.cells.length - 1){ S.drag = null; return; }
      d.mode = 'move'; d.index = i;
    }
    if(S.stroke && S.tab==='paint'){
      if(!SD().ownerOf(c.Q,c.R)){d.prev=null;return;}
      const cells=d.prev?SP().hexLine(d.prev,c).slice(1):[c];
      for(const point of cells)applyBrush(point);
      d.prev=c;
      drawOverlay();return;
    }
    if (S.stroke){ applyBrush(c); drawOverlay(); return; }
    if (d.mode === 'extend'){ extendTo(c); drawOverlay(); }
    else if (d.mode === 'prepend'){ prependTo(c); drawOverlay(); }
    else if (d.mode === 'move'){
      // The pull bends a stretch of the path: it leaves the line `reach` points either side of the grabbed one and
      // runs straight to the pointer and back, so a longer pull makes a wider bend.
      const p = SP().getPath(S.path), i = d.index, cells = p.cells;
      const reach = Math.max(1, Math.round(hexDist(cells[i], c) * 1.5));
      const a = Math.max(0, i - reach), b = Math.min(cells.length - 1, i + reach);
      const mid = SP().hexLine(cells[a], c).slice(1).concat(SP().hexLine(c, cells[b]).slice(1, -1));
      d.ghost = cells.slice(0, a + 1).concat(mid, cells.slice(b)); d.target = c; d.span = [a + 1, b - 1]; d.mid = mid;
      drawOverlay();
    }
  }
  function onUp(){
    if (!S.on) return;
    const d = S.drag; S.drag = null;
    if(d?.area){
      const p=d.area;
      if(p.cells.size)pendingArea=p;
      else p.a.status='No changes · '+summary(p);
      render();return;
    }
    if (S.stroke){ S.stroke = null; clearTimeout(S.flushT); S.flushT = null; if (S.fog){ if (window.GCCFog) GCCFog.flush(); } else SD().flushOverrides(); }
    if (d && d.moved && (d.mode === 'extend' || d.mode === 'prepend') && S.path) snapEnds(S.path, 2);
    if (S.held){ S.held = false; if (window.GCCMapLayers && GCCMapLayers.endStep) GCCMapLayers.endStep(); }
    if(d?.painted)window.GCCMapLayers?.closeStep?.();
    if (d && d.mode === 'move' && d.target && d.mid){
      label2('Bend the path');
      if (!SP().replaceSpan(S.path, d.span[0], d.span[1], d.mid)) SP().moveCell(S.path, d.index, d.target.Q, d.target.R);
    }
    if (d && S.tab === 'paths' && !d.moved){ if (d.pre){ if (d.takeover) pathClick(d.start); else render(); } else pathClick(d.start); }
    if (d && d.moved && S.tab === 'paths') setTimeout(render, 0);
    drawOverlay();
  }
  function holdStep(){ if (!S.held && window.GCCMapLayers && GCCMapLayers.beginStep){ GCCMapLayers.beginStep(); S.held = true; } }
  function beginStroke(){
    S.stroke = true;
    label2(S.terrain ? `Paint ${label(S.terrain)}` : 'Reset cells');
    holdStep();
  }
  function pathClick(c){
    if (S.pathMode === 'draw' && S.path){ extendTo(c); render(); return; }
    if (S.pathMode === 'split' && S.path){ splitAt(c); return; }
    if (S.pathMode === 'join' && S.path){ joinAt(c); return; }
    // pick the path at this cell, cycling through several
    const ids = SP().pathsAtCell(c.Q, c.R).map(id => typeof id === 'string' ? id : id.id);
    if (!ids.length){
      // not a subhex path: a road or trail drawn from the 30-mile map can be picked to take over
      const w = window.GHRoads ? GHRoads.at(c) : null;
      if (w || S.path || S.world){ S.world = w; S.path = null; render(); }
      return;
    }
    S.world = null;
    const at = ids.indexOf(S.path);
    S.path = ids[(at + 1) % ids.length]; render();
  }
  function onClick(ev){ if (S.on && !ev.target.closest('.hs-cellcard')){ ev.stopImmediatePropagation(); ev.preventDefault(); } }
  function onKey(ev){
    if (!S.on) return;
    const area=areas[S.tab];
    if(area&&ev.key==='Escape'&&(S.drag?.area||area.form||pendingArea?.a===area||area.mode!=='select')){
      if(S.drag?.area){S.drag=null;drawOverlay();}
      else if(area.form||pendingArea?.a===area)cancelArea(area);
      else {area.mode='select';area.paint=false;render();}
      ev.stopImmediatePropagation();ev.preventDefault();return;
    }
    if(area&&pendingArea?.a===area&&ev.key==='Enter'&&ev.target.tagName!=='BUTTON'){
      ev.stopImmediatePropagation();ev.preventDefault();commitArea(area);return;
    }
    if(moving&&ev.key==='Escape'){
      moving.cancel(); ev.stopImmediatePropagation(); ev.preventDefault(); return;
    }
    const t = ev.target, tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if(trace&&S.tab==='paths'&&!ev.ctrlKey&&!ev.metaKey){
      const action={Escape:'cancel',Backspace:'back',Enter:'finish'}[ev.key];
      if(action&&!(ev.key==='Enter'&&tag==='BUTTON')){
        ev.preventDefault();ev.stopImmediatePropagation();traceAction(action);return;
      }
    }
    if (ev.key === 'Escape' && (S.pathMode || S.pick || S.card)){ S.pathMode = null; S.pick = false; closeCard(); render(); ev.stopImmediatePropagation(); ev.preventDefault(); }
    else if ((ev.key === 'p' || ev.key === 'P') && !ev.ctrlKey && !ev.metaKey && S.tab === 'paint'){ S.pick = !S.pick; render(); }
  }
  function attach(){
    const wrap = document.getElementById('map-wrap');
    if (!wrap){ setTimeout(attach, 200); return; }
    wrap.addEventListener('mousedown', onDown, true);
    wrap.addEventListener('click', onClick, true);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('blur', onUp);
    document.addEventListener('keydown', onKey, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', attach); else attach();

  // Subhex data changed (undo, pull, another tool): refresh the list and overlay.
  let restorePath=null;
  window.addEventListener('gcc-map-undo',()=>{
    if(S.on&&areas[S.tab]){
      areas[S.tab].status='';
      render();return;
    }
    if(!S.on||S.tab!=='paths'||trace)return;
    if(S.path&&!SP().getPath(S.path)){
      restorePath=S.path;S.path=null;S.pathMode=null;
    }else if(!S.path&&!S.world&&restorePath&&SP().getPath(restorePath)){
      S.path=restorePath;restorePath=null;
    }
    render();
  });
  let refreshT = null;
  window.addEventListener('gcc-subhex-changed', () => {
    if (!S.on) return;
    clearTimeout(refreshT);
    refreshT = setTimeout(() => {
      if (S.path && !SP().getPath(S.path)) S.path = null;
      // Keep area IDs through Undo so Redo can restore the active selection.
      if (!S.drag && document.activeElement?.closest?.('#he-sub') == null) render(); else drawOverlay();
    }, 200);
  });

  // Called by gcc-hex-edit.js when the editor opens/closes or the map switches scale.
  function setOn(on){
    if (S.on === !!on) return;
    if(!on&&areas[S.tab]){areas[S.tab].mode='select';areas[S.tab].paint=false;}
    if (!on && (S.drag || S.stroke || S.held)) onUp();
    S.on = !!on;
    if (!S.on){ closeCard(); S.drag = null; S.pathMode = null; S.hover = null; S.fog = false; modeStrip(); }
    if (S.on) render(); else drawOverlay();
  }
  // Panning and zooming move the cells under the overlay: redraw it, and refresh the "in view" lists.
  let viewT = null;
  function viewChanged(){ if (!S.on) return; drawOverlay(); clearTimeout(viewT); viewT = setTimeout(() => { if (!S.drag && document.activeElement?.closest?.('#he-sub') == null) render(); }, 300); }

  // Fog brush (GM menu): reveal or hide subhex cells for players, with the current brush size.
  function setFogBrush(on){ window.GCCHexEdit.chooseTool(on?'fog':'inspect'); }
  function fogBrushOn(){ return S.fog; }

  window.GCCSubhexEdit = { findSites, focusSite, focusPath, selectedPath:()=>S.path, useTerrain, terrain:()=>S.terrain || '__erase', mount, setOn, selectTool, refreshCard, active, viewChanged, render, setFogBrush, fogBrushOn, reconcileLandmarks };
})();
