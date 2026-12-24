// gcc-hex-edit.js v1.11.0 — M4 lake and region tools
// v1.8.5: opening the editor puts back landmarks deleted at 30 miles that the 3-mile map still has as a named feature
//   (gcc-subhex-edit.js v0.8.0); placing a landmark with no 3-mile pin pins it to the subhex clicked when that subhex has no feature.
// v1.8.4: moving a landmark to another hex moves its 3-mile pin to the subhex clicked (the old one stayed behind); a New landmark
//   with the name of one in the file (or a deleted one) keeps that landmark's details where the form is left blank.
// v1.8.3: clicks and presses on the 3-mile cell card are left to the card (its × and Remove feature did nothing); the card's title bar shows it can be dragged.
// v1.8.2: cell card styles for the feature fields.
// v1.8.1: the docked panel can be dragged by its header again (and folded with ⇥); it starts docked each time.
// v1.8.0: Map Editor — at subhex scale the panel docks to the right edge (fold it away with ⇥), footer on two lines.
// v1.7.1: fix — closing and reopening the editor showed the panel as a plain block, so its tabs stopped scrolling and
//         the foot of the panel (Publish, Discard) was cut off with no scrollbar. Reopening keeps the panel's layout,
//         and the panel is pulled back inside the window whenever it is opened or the browser window changes size.
// v1.7.0 — 2026-12-08
// v1.7.0: Landmarks — Delete removes the chosen landmark from the map (Ctrl+Z brings it back; Publish removes it from
//         players' maps). Deleted landmarks are listed at the foot of the picker; choosing one restores it.
//
// v1.6.0 — 2026-12-07
// v1.6.0: nothing locked — the banner says where a river or road is drawn from subhex rivers/roads instead.
//
// v1.5.2 — 2026-12-07
// v1.5.2: Delete is always offered; for a river or road partly held by subhex-edited hexes it deletes everything
//         outside the held part. Reverse is only blocked when part of it is actually held.
//
// v1.5.1 — 2026-12-06
// v1.5.1: fog brush bar style.
//
// v1.5.0 — 2026-12-06
// v1.5.0: Map Editor — a scale line, and when the map shows subhexes the panel switches to gcc-subhex-edit.js
//         (Paint, Paths, Lakes, Features, Regions). Same undo, status line and Publish.
//
// v1.4.3 — 2026-12-06
// v1.4.3: status line shows subhex changes not yet sent to players.
//
// v1.4.2 — 2026-12-06
// v1.4.2: Publish stands out (gold) and stays readable when disabled; the status line says why it is disabled.
//
// v1.4.1 — 2026-12-06
// v1.4.1: status line shows the players' subhex copy; Publish sends it when it has never been sent.
//
// v1.4.0 — 2026-12-06
// v1.4.0: the status line counts unpublished subhex changes and Publish sends them too; Undo covers subhex edits.
//
// v1.3.1 — 2026-12-06
// v1.3.1: banner wording — the world map now draws subhex-edited hexes from the subhex view.
//
// v1.3.0 — 2026-12-06
// v1.3.0: Undo / Redo for every edit (header buttons, Ctrl+Z, Ctrl+Y or Ctrl+Shift+Z; while tracing Ctrl+Z steps back
// through the trace). Drag from a trace's end to draw on; drag any other point to reroute through a new hex; with a
// river or road selected, dragging one of its points starts the reroute. Split, Join (and Reverse for rivers).
// The subhex lock now holds only the parts that touch subhex-edited hexes (grey points); the rest is editable.
//
// v1.2.0 — 2026-12-06
// v1.2.0: server bar at the foot of the panel (gcc-map-layers.js): draft autosave status, Publish, Discard draft.
//
// v1.1.0 — 2026-12-06
// v1.1.0: for the drawn world map. Outline (regions) colours show again (body.he-tab-* classes). Paths: a click on the
// map picks the river or road through that hex and draws it in gold. Export writes drop-in files: Paint downloads the
// whole gcc-terrain.js; Paths downloads gcc-world-roads.js and gcc-world-rivers.js. Copy them into gcc\ and Reset.
//
// v1.0.0 — 2026-05-01
// v1.0.0 (Slice 5): per-parent authoring gate. When the currently
// selected river/road touches any parent that has subhex authoring
// (via GCCPaths.parentHasSubhexAuthoring), the panel hides edit/
// delete controls and shows a banner: "This {river/road} passes
// through subhex-authored parent(s). Edit subhex paths instead."
// Banner includes one "Open Subhex View →" button per authored
// parent (deduped, sorted by col,row). Buttons call
// GCCSubhexView.open(col, row).
//
// Crossings panel: same gating per crossing — if the crossing's
// owner-hex parent OR neighbor parent is subhex-authored, hide
// edit/delete and show the same banner.
//
// During tracing (onPathsClick): clicks on hexes whose parent is
// subhex-authored are rejected with a clear status message ("That
// parent is subhex-authored — edit subhex paths instead"). Same
// for crossing arming. The data layer's throw from Slice 3 is the
// final safety net; this UI is the friendly first line.
//
// v0.9.0 — 2026-04-27
// Hex Editor: tab shell for Landmarks / Paint / Outline / Paths.
// Requires globals: GCCLandmarks, GCCTerrain, GCCPaths, TERRAIN, hexIdStr,
//   darleneToInternal, mapToHex, screenToMap, showToast,
//   rebuildLandmarkOverlay/rebuildGrid/buildHexGrid/rebuildPathOverlay,
//   hexCenter, mapToStage,
//   makeDraggable (from greyhawk-map.html inline script).
//
// v0.9.0: Paths Phase C — Roads mode (chain-trace, identical lifecycle
//   to rivers but with kind ∈ {road, track} instead of type/current).
//   The trace UI is shared; pfTrace gains an entityKind discriminator
//   so save/header/status know which entity they're editing. Road idle
//   pane mirrors river: selector + New / Edit Trace / Edit Meta /
//   Delete. Click handler dispatches by mode.
// v0.8.0: Paths Phase B — Crossings mode (bridges/footbridges/fords/
//   ferries) with edge-snap click on a river edge, kind selector, name
//   input, save. Crossing dropdown + Edit/Delete in the Crossings idle
//   view. Edit Meta button in Rivers mode for in-place type/current/
//   name changes without retracing. Snap preview circle follows the
//   cursor when arming a new crossing.
// v0.7.1: Show/hide path overlay toggle in the Paths pane (persisted
//   via localStorage + body class so it works even when the editor
//   isn't open). Trace preview unaffected — editing remains visible.
// v0.7.0: Paths tab live (Phase A — rivers). Click-chain trace UI with
//   river selector, +New form, undo/save/cancel, type/current
//   metadata, persistence via GCCPaths overrides. Trace preview
//   renders into #path-trace-preview SVG group. Roads (Phase C),
//   bridges (Phase B), and Firebase sync (Phase F) still pending.
//
// v0.6.6: Parse LGG ⚗ button — small button beside the Description
//   label. Reads the textarea, runs parseLggHeader() to split the
//   canonical LGG city-entry format into structured fields, and
//   replaces desc with just the prose. Rejoins PDF-extracted mid-
//   sentence line breaks (including hyphenated word breaks like
//   "particu-\nlarly" → "particularly"). Idempotent: running it on
//   already-parsed prose returns null and leaves state untouched.
// v0.6.5: Panel now bounded to viewport height. LGG header + desc
//   textarea made the Landmarks pane taller than the screen on many
//   laptops — bottom fields were unreachable. Switched panel to a
//   flex column (header + tabs fixed, active pane flex:1 with its
//   own overflow-y:auto). Added a themed 6px scrollbar in the panel
//   gold.
// v0.6.4: LGG Header group — rulerName, rulerTitle, pop, popTotal,
//   demihumans, humanoids, resources. Seven inputs wired through a
//   shared LGG_FIELDS table and a unified persistLandmarkFields() save
//   function that writes all editor state (desc + LGG) in a single
//   setOverride call on any field blur. Datalist offers None/Few/Some/
//   Many suggestions for the two density fields. Supports the henchmen-
//   recruitment use case.
// v0.6.3: Description textarea on Landmarks pane — long-form landmark
//   text surfaced in the map's new landmark info panel (Layer 1+2 of
//   landmark-details). Saves on blur for placed landmarks; captured in
//   state.newFields for new-mode and applied on placement. Threaded
//   through canonical-ID override + hex-click paths.
// v0.6.2: Rename "Port ⚓" checkbox → "On Water ≈" (broad water-adjacent
//   tag). Element IDs he-is-port/he-port-hint/he-port-row → he-on-water/
//   he-water-hint/he-water-row; handler onPortToggle → onWaterToggle.
//   Type-filter input above landmark dropdown — case-insensitive substring
//   filter via refreshSelect(filter). Filter hides "+ New landmark…"
//   option while active so it doesn't match unintentionally. isPort +
//   anchor ⚓ are retained in the overlay path but reserved for voyage
//   sim; no UI toggle for it yet.
// v0.6.1: Port ⚓ checkbox on Landmarks pane — toggles isPort attribute
//   on landmarks. Immediate apply for placed landmarks (setOverride +
//   redrawOverlay so ⚓ appears/disappears without re-clicking the hex).
//   New-mode captures state; hex-click + canonical-ID paths preserve
//   isPort through re-placement.
// v0.6.0: Panel is now draggable by its header — calls global
//   makeDraggable helper on buildPanel and restores saved position on
//   re-enter (re-clamps into viewport if browser was resized). Drag
//   state persisted to 'gh-hex-edit-pos' in localStorage. Dblclick
//   header to reset to default (top:72px right:16px).
// v0.5.1: opacity slider on Paint tab controls the --hex-paint-alpha
//   CSS var on :root; all painted hexes re-render via browser cascade
//   (no JS iteration). Slider value persisted to localStorage and
//   applied on script load so first paint-session render matches
//   last-saved opacity.
// v0.5.0: Phase 2 — Paint tab live. 2-col terrain palette + Erase,
//   click-to-paint plus drag-paint (mousedown/mousemove/mouseup capture
//   while Paint tab is active, stopImmediatePropagation beats the map's
//   pan handler). Paint writes to GCCTerrain and updates the hex
//   polygon's --hex-paint CSS var directly (no grid rebuild). Per-hex
//   dedup prevents re-paint across a single hex during a drag. Paint tab
//   has its own status line, per-terrain count stats, Export, Reset All.
//   Outline and Draw remain stubs.
// v0.4.0: Phase 1 refactor. Renamed #landmark-edit-panel → #hex-edit-panel,
//   #btn-landmark-edit → #btn-hex-edit, body.le-placing → body.he-editing,
//   CSS prefix le- → he-, window.GCCLandmarkEdit → window.GCCHexEdit.
//   onMapClick routes to the active tab; non-landmark tabs still swallow
//   clicks to keep the map's side-panel/move-dialog suppressed.
// (Pre-rename history lives in gcc-landmark-edit.js v0.1.0–v0.3.1.)

(function(){
  if (typeof window === 'undefined') return;
  const LOG = (...a) => console.log('[hex-edit]', ...a);
  LOG('gcc-hex-edit.js v0.6.0 loaded');

  const KINDS = ['city','town','castle','ruin','village','feature','landmark'];

  // LGG header fields — single source of truth for the Landmarks pane's
  // input wiring, new-mode state capture, and existing-mode blur save.
  // `id`: DOM element id. `key`: field name in GCCLandmarks schema.
  // `numeric`: true → value is parsed to int before persist + compared/
  // displayed as number. Everything else is stored as a string.
  const LGG_FIELDS = [
    { id:'he-ruler-name',  key:'rulerName' },
    { id:'he-ruler-title', key:'rulerTitle' },
    { id:'he-pop',         key:'pop',        numeric:true },
    { id:'he-pop-total',   key:'popTotal',   numeric:true },
    { id:'he-demihumans',  key:'demihumans' },
    { id:'he-humanoids',   key:'humanoids' },
    { id:'he-resources',   key:'resources' },
  ];

  // Parse a raw LGG gazetteer paragraph into structured fields. The LGG
  // city-entry format is consistent:
  //   <rulerTitle line(s)>            ← anything before the em-dash
  //   — <rulerName>                   ← em-dash, en-dash, or leading "-"
  //   Population: N (city)
  //   N+ (total, including surrounding area)
  //   Demi-humans: <density>
  //   Humanoids:  <density>
  //   Resources:  <comma-list>
  //   <history + politics prose>
  // Returns an object with the seven LGG fields + cleaned `desc` (prose),
  // or null if no recognizable structured fields were found (don't touch
  // the description in that case — probably already parsed or free-form).
  // PDF-extracted prose usually has mid-sentence line breaks, which we
  // rejoin with spaces; double-newline paragraph breaks are preserved.
  function parseLggHeader(text){
    if (!text || typeof text !== 'string') return null;
    const lines = text.split(/\r?\n/);
    const out = { rulerTitle:'', rulerName:'', pop:'', popTotal:'',
                  demihumans:'', humanoids:'', resources:'', desc:'' };
    const titleLines = [], proseLines = [];
    let foundStructured = false, proseStarted = false;

    for (const raw of lines){
      if (proseStarted){ proseLines.push(raw); continue; }
      const line = raw.trim();
      if (!line) continue;  // blank lines in header zone: ignore

      let m;
      // em-dash ruler name (U+2014, U+2013, or leading ASCII hyphen)
      if (!out.rulerName && (m = line.match(/^[\u2014\u2013\-]\s*(.+)$/))){
        out.rulerName = m[1].trim(); foundStructured = true; continue;
      }
      // Population: N (optional parenthetical after)
      if ((m = line.match(/^Population:\s*([0-9,]+)/i))){
        out.pop = m[1].replace(/[^0-9]/g,''); foundStructured = true; continue;
      }
      // "N+ (total, including...)" or "(total, including surrounding area, N...)"
      if ((m = line.match(/([0-9,]+)\+?\s*\(total/i)) ||
          (m = line.match(/\(total[^0-9]*([0-9,]+)/i))){
        out.popTotal = m[1].replace(/[^0-9]/g,''); foundStructured = true; continue;
      }
      if ((m = line.match(/^Demi[\s\-]?humans?:\s*(.+)$/i))){
        out.demihumans = m[1].trim(); foundStructured = true; continue;
      }
      if ((m = line.match(/^Humanoids?:\s*(.+)$/i))){
        out.humanoids = m[1].trim(); foundStructured = true; continue;
      }
      if ((m = line.match(/^Resources?:\s*(.+)$/i))){
        out.resources = m[1].trim(); foundStructured = true; continue;
      }
      // No structured match: title if we haven't started structured parsing,
      // otherwise this line begins the prose.
      if (!foundStructured){ titleLines.push(line); }
      else { proseStarted = true; proseLines.push(raw); }
    }

    out.rulerTitle = titleLines.join(' ').trim();
    let desc = proseLines.join('\n').trim();
    desc = desc.replace(/([a-z])-\n([a-z])/g, '$1$2');  // rejoin hyphenated word breaks
    desc = desc.replace(/([^\n])\n([^\n])/g, '$1 $2');  // join single linebreaks with space
    out.desc = desc;

    // Nothing recognizable — caller should leave desc alone.
    if (!out.rulerName && !out.pop && !out.demihumans && !out.humanoids && !out.resources){
      return null;
    }
    return out;
  }
  // One toolbar drives both existing editors. A null world tool is local only.
  const tools = [
    ['inspect','Inspect','inspect','M5 3l14 10-7 1-4 6z'],
    ['paint','Terrain','paint','M4 17L17 4l3 3-13 13H4z M13 8l3 3 M3 21h17'],
    ['paths','Paths','draw','M5 19C-3 6 27 18 19 5 M5 16a3 3 0 1 0 .01 0 M19 2a3 3 0 1 0 .01 0'],
    ['features','Sites','landmarks','M4 21V5h4v4h3V5h3v4h3V5h3v16H4 M10 21v-6h4v6'],
    ['regions','Regions','outline','M3 8l6-5 6 4 6-3v13l-6 4-6-4-6 3z M9 3v14 M15 7v14'],
    ['lakes','Lakes',null,'M3 9Q7 5 12 9T21 9 M3 14Q7 10 12 14T21 14 M3 19Q7 15 12 19T21 19'],
    ['labels','Labels',null,'M5 7V4h14v3 M12 4v16 M8 20h8'],
    ['fog','Fog',null,'M3 11h18 M5 15h14 M8 19h8 M6 8a6 6 0 0 1 12 0']
  ];
  let tool='inspect', rail, selectedHex, pendingTrace;
  function buildRail(){
    rail=document.createElement('nav');
    rail.id='he-tools';
    rail.setAttribute('aria-label','Map tools');
    rail.innerHTML=tools.map(([id,name,world,path])=>
      `<button type="button" data-hs-tab="${id}" title="${name}${world?'':' · 3-mile map'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>${name}</button>`).join('');
    const header=document.createElement('div');
    header.className='he-grip';
    header.innerHTML='<span tabindex="0" role="group" aria-label="Move map tools with arrow keys" title="Drag or use arrow keys to move tools. Double-click to reset.">⠿</span><button type="button" aria-label="Reset toolbar position" title="Reset toolbar position">↺</button>';
    rail.prepend(header);
    document.body.appendChild(rail);
    const grip=header.firstElementChild;
    const key='gh-map-tools-pos';
    const drag=window.makeDraggable(rail,grip,key);
    const restore=()=>{ if(rail.offsetWidth) drag.restore(); };
    // Re-clamp after reopening, header wrapping and viewport changes.
    const observer=new ResizeObserver(restore);
    observer.observe(rail);
    observer.observe(document.getElementById('map-wrap'));
    window.addEventListener('resize',restore);
    restore();
    header.lastElementChild.onclick=()=>{
      drag.reset();
      rail.style.left=rail.style.top='';
      showToast('Toolbar position reset');
    };
    grip.onkeydown=e=>{
      const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(!delta)return;
      e.stopPropagation();
      e.preventDefault();
      const step=e.shiftKey?40:10;
      drag.place(rail.offsetLeft+step*delta[0],rail.offsetTop+step*delta[1]);
      try{localStorage.setItem(key,JSON.stringify({x:rail.offsetLeft,y:rail.offsetTop}));}catch{}
    };
    rail.onclick=e=>{
      const b=e.target.closest('[data-hs-tab]');
      if (b) chooseTool(b.dataset.hsTab);
    };
  }
  // Overview picks a canonical path. All mutations stay in the detailed editor.
  let pathQuery='', pathKind='';
  function worldPaths(){
    const pane=state.panelEl.querySelector('#he-pane-unified');
    pane.innerHTML=`<div class="up-actions">
      <button data-create="road">+ Road</button><button data-create="trail">+ Trail</button><button data-create="river">+ River</button></div>
      <p>Click a line or choose a path to edit at 3 miles. Changes appear at both scales.</p>
      <div class="up-actions"><input type="search" placeholder="Find a path…" aria-label="Find a path">
      <select aria-label="Path type"><option value="">All types</option><option value="road">Roads</option><option value="trail">Trails</option><option value="river">Rivers</option></select></div>
      <p role="status"></p><div class="up-list"></div>`;
    const search=pane.querySelector('input'), kind=pane.querySelector('select'), list=pane.querySelector('.up-list');
    search.value=pathQuery;
    kind.value=pathKind;
    function refresh(){
      pathQuery=search.value;
      pathKind=kind.value;
      const q=pathQuery.trim().toLowerCase();
      const paths=GCCSubhexPaths.listPaths().filter(p=>(!pathKind || p.kind===pathKind) &&
        (p.name||"").toLowerCase().includes(q));
      pane.querySelector('[role=status]').textContent=paths.length ? paths.length+' matching · world map' : 'No matches. Try another name or type.';
      list.replaceChildren();
      for(const p of paths){
        const row=document.createElement('button'), info=document.createElement('small');
        row.textContent=p.name;
        row.dataset.route=p.id;
        row.setAttribute('aria-current',String(GCCSubhexEdit.selectedPath()===p.id));
        info.textContent=p.kind+' · '+p.cells.length+' cells';
        row.append(info);
        row.onclick=()=>detailPath(p,p.cells[Math.floor(p.cells.length/2)]);
        list.append(row);
      }
    }
    search.oninput=kind.onchange=refresh;
    pane.querySelectorAll('[data-create]').forEach(b=>b.onclick=()=>detailPath(null,null,b.dataset.create));
    refresh();
  }
  function detailPath(p,cell,kind){
    setBarScale('local');
    if(!state.panelEl.classList.contains('he-subhex')) return showToast('Zoom in to edit this path.');
    GCCSubhexEdit.focusPath(p?.id,cell,kind);
  }
  function pickWorldPath(ev){
    const m=screenToMap(ev.clientX,ev.clientY), edge=screenToMap(ev.clientX+10,ev.clientY);
    let best=(edge.x-m.x)**2+(edge.y-m.y)**2, hit, cell;
    for(const p of GCCSubhexPaths.listPaths()){
      if(pathKind && p.kind!==pathKind) continue;
      let a,prev;
      for(const c of p.cells){
        const b=GCCSubhexData.subhexSvgCenter(c.Q,c.R);
        if(a){
          const dx=b.x-a.x,dy=b.y-a.y;
          const t=Math.max(0,Math.min(1,((m.x-a.x)*dx+(m.y-a.y)*dy)/(dx*dx+dy*dy||1)));
          const d=(m.x-a.x-t*dx)**2+(m.y-a.y-t*dy)**2;
          if(d<best){ best=d; hit=p; cell=t<.5?prev:c; }
        }
        a=b; prev=c;
      }
    }
    if(hit) detailPath(hit,cell);
    else showToast('No nearby path. Check the type filter or click closer to a line.');
  }
  function chooseTool(id){
    const p=state.panelEl, local=p.classList.contains('he-subhex');
    const def=tools.find(t=>t[0]===id);
    if (!def) return;
    if (!local && !def[2]){
      setBarScale('local');
      if (!p.classList.contains('he-subhex')){ showToast('Zoom in to use this tool.'); return; }
      return chooseTool(id);
    }
    finishStroke();
    tool=id;
    p.classList.remove('he-collapsed');
    p.querySelector('.he-collapse').textContent='▴';
    if (local) GCCSubhexEdit.selectTool(id);
    else if(id==='paths' && window.GCCGeography?.active){
      setActiveTab('unified');
      worldPaths();
    } else setActiveTab(def[2]);
    if (!local && id==='paths' && !window.GCCGeography?.active && pendingTrace){
      const trace=pendingTrace;
      pendingTrace=null;
      onPfModeClick(trace.entityKind);
      pfStartTrace(trace);
    }
    if (id!=='inspect') clearSelection();
    refreshTools();
    fitPanel();
  }
  function refreshTools(){
    const p=state.panelEl, local=p.classList.contains('he-subhex');
    for (const b of rail.querySelectorAll('[data-hs-tab]')){
      const id=b.dataset.hsTab;
      b.setAttribute('aria-pressed',String(id===tool));
      b.classList.toggle('local-only',!local && !tools.find(t=>t[0]===id)[2]);
    }
    p.querySelector('.he-tool-title').textContent=tools.find(t=>t[0]===tool)[1];
    p.querySelectorAll('[data-he-scale]').forEach(b=>b.setAttribute('aria-pressed',String((b.dataset.heScale==='local')===local)));
  }
  function clearSelection(){
    selectedHex=null;
    document.querySelector('.he-picked')?.classList.remove('he-picked');
    const view=state.panelEl?.querySelector('#he-pane-inspect');
    if (view) view.innerHTML='<b>Inspect a hex</b><p>Click the map for terrain, region, landmarks and routes.</p><p>Right-drag to pan. Scroll to zoom.</p>';
  }
  function inspectHex(hit){
    clearSelection();
    if (!hit) return;
    selectedHex=hit;
    const {col,row}=hit, view=state.panelEl.querySelector('#he-pane-inspect');
    document.getElementById('hex-'+col+'-'+row)?.classList.add('he-picked');
    const terrain=getHexTerrain(col,row), lm=GCCLandmarks.getByHex(col,row);
    view.replaceChildren();
    const title=document.createElement('b');
    title.textContent=hexIdStr(col,row)+(lm?' · '+lm.name:''); view.appendChild(title);
    const rows=[['Terrain',TERRAIN[terrain]?.label || terrain],['Region',getRegion(col,row)],
      ['Roads',window.GCCPaths?.roadsAt?.(col,row)],['Rivers',window.GCCPaths?.riversAt?.(col,row)]];
    for (const [label,value] of rows){
      const line=document.createElement('div'), k=document.createElement('span');
      k.textContent=label;
      line.append(k,(Array.isArray(value)?[...new Set(value.map(v=>v.name||v))].join(', '):value)||'—');
      view.appendChild(line);
    }
    const zoom=document.createElement('button');
    zoom.className='he-btn'; zoom.textContent=lm?'Inspect '+lm.name+' at 3 miles':'Inspect at 3 miles';
    zoom.onclick=()=>{
      centerOnHex(col,row); setBarScale('local'); syncScale();
      if(lm && window.GCCSubhexEdit?.active())GCCSubhexEdit.focusSite(defaultPartySub(col,row));
    };
    view.appendChild(zoom);
    if (lm){
      const edit=document.createElement('button');
      edit.className='he-btn'; edit.textContent='Edit landmark';
      edit.onclick=()=>{ chooseTool('features'); refreshSelect(); const el=state.panelEl.querySelector('#he-select'); el.value=lm.name; onSelect({target:el}); };
      view.appendChild(edit);
    }
  }

  // ── Paint overlay opacity ─────────────────────────────────────────────────
  // Persisted 0..1; applied to :root as --hex-paint-alpha so all painted
  // hexes re-render via the CSS cascade whenever it changes. Loaded at
  // script start so the initial buildHexGrid renders at the right opacity.
  const PAINT_OPACITY_KEY = 'gcc-terrain-opacity';
  const DEFAULT_PAINT_OPACITY = 0.4;
  function loadPaintOpacity(){
    try {
      const raw = localStorage.getItem(PAINT_OPACITY_KEY);
      if (raw == null) return DEFAULT_PAINT_OPACITY;
      const v = parseFloat(raw);
      return (isFinite(v) && v >= 0 && v <= 1) ? v : DEFAULT_PAINT_OPACITY;
    } catch(e){ return DEFAULT_PAINT_OPACITY; }
  }
  function applyPaintOpacity(v){
    document.documentElement.style.setProperty('--hex-paint-alpha', String(v));
  }
  const initialOpacity = loadPaintOpacity();
  applyPaintOpacity(initialOpacity);

  const state = {
    active: false,
    activeTab: 'inspect',
    selectedName: null,
    newMode: false,
    newFields: {
      name:'', kind:'city', region:'',
      onWater:false, desc:'',
      rulerName:'', rulerTitle:'',
      pop:'', popTotal:'',
      demihumans:'', humanoids:'',
      resources:''
    },
    paintTerrain: 'plains',
    paintOpacity: initialOpacity,
    paintDragging: false,
    lastPaintKey: null,
    rgSelected: null,        // currently selected region name
    rgMode: 'paint',         // 'paint' | 'erase' | 'trace'
    rgFilter: 'all',         // 'all' | 'political' | 'geographic'
    rgOpacity: 0.55,
    rgDragging: false,
    rgLastKey: null,
    rgTrace: [],             // [{col,row}] in-progress polygon vertices
    rgFormMode: null,        // null | 'new' | 'edit'
    pfSelected: null,        // currently selected river name
    pfMode: 'river',         // 'river' | 'road' | 'crossing'
    pfFormOpen: false,       // +New River form visible
    pfMetaOpen: false,       // Edit Meta form visible
    pfTrace: null,           // null | { entityKind, name, type/kind, current?, chain, isNew }
    pfShowRivers: true,      // river overlay visibility (persisted)
    pfShowRoads:  true,      // road overlay visibility (persisted)
    pfRoadSelected: null,    // currently selected road name
    pfRoadFormOpen: false,   // +New Road form visible
    pfRoadMetaOpen: false,   // Edit road meta form visible
    pfCrossingSelected: null, // currently selected crossing key "col-row-edge"
    pfCrossingFormOpen: false, // crossing kind/name form visible
    pfCrossingArmed: false,    // edge-snap mode armed (waiting for click)
    pfCrossingFormCtx: null,   // {hexA, hexB, riverName, kind, name, isEdit}
    pfCrossingHover: null,     // {hexA, hexB} during hover preview, or null
    pfDrag: null,              // drag-to-draw / reroute in progress
    pfSuppressClick: false,    // swallow the click that ends a drag
    pfArmed: null,             // {what:'split'|'join', kind, name} waiting for a map click
    panelEl: null,
  };

  // ── UI: floating panel ────────────────────────────────────────────────────
  function wireFinder(p){
    const toggle=p.querySelector('#he-find'), panel=p.querySelector('#he-finder');
    const input=panel.querySelector('input'), status=panel.querySelector('small'), list=panel.querySelector('.he-results');
    function close(){
      panel.hidden=true;
      toggle.setAttribute('aria-expanded','false');
    }
    function search(){
      const q=input.value.trim();
      list.replaceChildren();
      if(!q){status.textContent='Find a world landmark or named local feature.';return;}
      const matches=GCCSubhexEdit.findSites(q);
      status.textContent=!matches.length?'No matching sites.':matches.length>30?'First 30 matches. Type more to narrow the list.':'Select a site to inspect it at 3 miles.';
      for(const c of matches.slice(0,30)){
        const row=document.createElement('button');
        row.type='button';
        row.textContent=c.name;
        const info=document.createElement('small');
        info.textContent=[c.kind,c.id,'Q'+c.Q+', R'+c.R].filter(Boolean).join(' · ');
        row.append(info);
        row.onclick=()=>{
          close();
          if(!subhexOnMap())setBarScale('local');
          syncScale();
          chooseTool('inspect');
          GCCSubhexEdit.focusSite(c);
        };
        list.append(row);
      }
    }
    toggle.onclick=()=>{
      if(!panel.hidden)return close();
      panel.hidden=false;
      toggle.setAttribute('aria-expanded','true');
      search();input.focus();input.select();
    };
    input.oninput=search;
    input.onkeydown=e=>{
      if(e.key==='Enter'&&!e.isComposing){e.preventDefault();list.firstElementChild?.click();}
    };
    panel.querySelector('button').onclick=()=>{close();toggle.focus();};
    p.addEventListener('click',e=>{if(!panel.contains(e.target)&&e.target!==toggle)close();});
    document.addEventListener('pointerdown',e=>{if(!panel.hidden&&!panel.contains(e.target)&&e.target!==toggle)close();},true);
    window.addEventListener('keydown',e=>{
      if(!panel.hidden&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();toggle.focus();}
    },true);
  }
  function buildPanel(){
    const p = document.createElement('div');
    p.id = 'hex-edit-panel';
    p.innerHTML = `
      <div class="he-hdr">
        <span class="he-tool-title">Inspect</span>
        <span class="he-hist">
          <button class="he-hist-btn" id="he-undo" title="Undo (Ctrl+Z)" disabled>↶ Undo</button>
          <button class="he-hist-btn" id="he-redo" title="Redo (Ctrl+Y)" disabled>↷ Redo</button>
          <button class="he-collapse" title="Fold the panel away to see the whole map">⇥</button>
          <button class="he-close" title="Exit (Esc)">✕</button>
        </span>
      </div>
      <div class="he-scale" id="he-scale">
        <button type="button" data-he-scale="world">World · 30 mi</button>
        <button type="button" data-he-scale="local">Local · 3 mi</button>
        <button type="button" id="he-find" aria-expanded="false" aria-controls="he-finder">Find site</button>
      </div>
      <section id="he-finder" hidden>
        <div><input type="search" placeholder="Site name, e.g. Dyvers" aria-label="Site name"><button type="button" aria-label="Close search">✕</button></div>
        <small role="status"></small><div class="he-results"></div>
      </section>
      <div class="he-pane" id="he-pane-unified"></div>
      <div class="he-pane" id="he-pane-inspect"></div>
      <div id="he-detail"></div>
      ${buildLandmarksPane()}
      ${buildPaintPane()}
      ${buildOutlinePane()}
      ${buildPathsPane()}
      <div class="he-sub" id="he-sub"></div>
      <div class="he-srv" id="he-srv">
        <div class="he-srv-line" id="he-srv-line">Checking the server…</div>
        <div class="he-srv-btns">
          <button class="he-btn" id="he-srv-publish" title="Make these edits live on every player's map">Publish</button>
          <button class="he-btn he-btn-ghost" id="he-srv-discard" title="Throw away the edits made since the last publish">Discard world edits</button>
        </div>
      </div>
    `;
    document.body.appendChild(p);
    state.panelEl = p;
    buildRail();
    clearSelection();
    p.querySelectorAll('[data-he-scale]').forEach(b=>b.onclick=()=>setBarScale(b.dataset.heScale));
    wireFinder(p);
    wireServerBar(p);

    // Make the panel draggable by its header. makeDraggable is defined as a
    // global in greyhawk-map.html's inline script. Drag ignores button clicks
    // inside the header (so .he-close still works). Position persists to
    // localStorage; double-click the header to reset to default.
    if (typeof window.makeDraggable === 'function'){
      const hdr = p.querySelector('.he-hdr');
      if (hdr){
        state.heDrag = window.makeDraggable(p, hdr, 'gh-hex-edit-pos');
        state.heDrag.restore();  // apply saved pos if any; CSS default otherwise
      }
    }

    // Restore saved panel height. The CSS default is 50vh so first-time
    // users get a compact panel; subsequent opens use whatever they
    // dragged the resize grip to. ResizeObserver writes back on every
    // size change (debounced via rAF) so closing-and-reopening preserves it.
    try {
      const savedH = parseInt(localStorage.getItem('gh-hex-edit-h'), 10);
      if (savedH && savedH >= 200 && savedH <= window.innerHeight - 88){
        p.style.height = savedH + 'px';
      }
    } catch(e){}
    let resizeFrame = null;
    if (typeof ResizeObserver === 'function'){
      const ro = new ResizeObserver(() => {
        if (resizeFrame) return;
        resizeFrame = requestAnimationFrame(() => {
          resizeFrame = null;
          if (!state.active || p.classList.contains('he-collapsed') || !p.offsetHeight) return;
          try { localStorage.setItem('gh-hex-edit-h', String(p.offsetHeight)); } catch(e){}
        });
      });
      ro.observe(p);
    }

    p.querySelector('.he-close').onclick = exit;
    p.querySelector('.he-collapse').onclick = () => {
      const folded=p.classList.toggle('he-collapsed');
      p.querySelector('.he-collapse').textContent=folded?'▾':'▴';
      if (!folded) fitPanel();
    };

    // Landmarks tab wiring
    p.querySelector('#he-select').onchange  = onSelect;
    p.querySelector('#he-remove').onclick   = onRemove;
    p.querySelector('#he-delete').onclick   = onDelete;
    p.querySelector('#he-export').onclick   = onExport;
    p.querySelector('#he-reset').onclick    = onReset;
    p.querySelector('#he-set-id').onclick   = onSetCanonicalId;
    p.querySelector('#he-parse-lgg').onclick = onParseLggClick;
    p.querySelector('#he-canon-id').addEventListener('keydown', e => {
      if (e.key === 'Enter'){ e.preventDefault(); onSetCanonicalId(); }
    });
    p.querySelector('#he-new-name').oninput   = e => state.newFields.name   = e.target.value;
    p.querySelector('#he-new-kind').onchange  = e => state.newFields.kind   = e.target.value;
    p.querySelector('#he-new-region').oninput = e => state.newFields.region = e.target.value;
    p.querySelector('#he-on-water').onchange  = onWaterToggle;
    p.querySelector('#he-filter').oninput     = e => refreshSelect(e.target.value);
    // Description textarea: in new-mode, capture state; for existing placed
    // landmarks, persist on blur (so we don't thrash setOverride every
    // keystroke). Hint text mirrors the pattern used by the water toggle.
    const descEl = p.querySelector('#he-desc');
    descEl.addEventListener('input', () => {
      const hint = p.querySelector('#he-desc-hint');
      if (state.newMode){ state.newFields.desc = descEl.value; hint.textContent = descEl.value ? 'saved on place' : 'optional'; }
      else if (state.selectedName){ hint.textContent = 'unsaved — click out to save'; }
    });
    descEl.addEventListener('blur', onDescBlur);
    // LGG header fields — unified handler. Each input captures to
    // state.newFields in new-mode; on blur for a placed existing landmark,
    // the full LGG block is written via persistLandmarkLggFields() so we
    // only hit setOverride once per field-exit regardless of how many
    // fields the user touched.
    LGG_FIELDS.forEach(({id, key, numeric}) => {
      const el = p.querySelector('#' + id);
      if (!el) return;
      el.addEventListener('input', () => {
        if (state.newMode){
          state.newFields[key] = numeric ? (el.value.replace(/[^0-9]/g,'') || '') : el.value;
        }
        setLggHint(state.newMode ? 'saved on place' : 'unsaved — click out to save');
      });
      el.addEventListener('blur', onLggFieldBlur);
    });

    // Paint tab wiring
    p.querySelectorAll('.he-swatch').forEach(sw =>
      sw.onclick = () => setPaintTerrain(sw.dataset.terrain));
    p.querySelector('#he-sample').onclick=()=>{
      if(state.sampling)return setPaintTerrain(state.paintTerrain);
      state.sampling=true;
      p.querySelector('#he-sample').setAttribute('aria-pressed','true');
      p.querySelector('#he-paint-status').textContent='Click a world hex to copy terrain. Esc cancels.';
    };
    p.querySelector('#he-paint-export').onclick = onPaintExport;
    p.querySelector('#he-paint-reset').onclick  = onPaintReset;
    const opacityInput = p.querySelector('#he-opacity');
    const opacityVal   = p.querySelector('#he-opacity-val');
    opacityInput.addEventListener('input', e => {
      const pct = parseInt(e.target.value, 10) || 0;
      const v = pct / 100;
      state.paintOpacity = v;
      applyPaintOpacity(v);
      opacityVal.textContent = `${pct}%`;
    });
    opacityInput.addEventListener('change', e => {
      // Persist on release rather than every 'input' tick to avoid
      // localStorage churn while dragging the slider.
      try { localStorage.setItem(PAINT_OPACITY_KEY, String(state.paintOpacity)); } catch(err){}
    });
    setPaintTerrain(state.paintTerrain);
    updatePaintStats();

    // Outline tab wiring
    p.querySelector('#he-rg-search').oninput=filterRegions;
    p.querySelector('#he-rg-select').onchange    = onRgSelect;
    p.querySelector('#he-rg-newbtn').onclick     = onRgNewBtn;
    p.querySelector('#he-rg-editbtn').onclick    = onRgEditBtn;
    p.querySelector('#he-rg-form-cancel').onclick   = onRgFormCancel;
    p.querySelector('#he-rg-form-save').onclick     = onRgFormSave;
    p.querySelector('#he-rg-form-clearhex').onclick = onRgFormClearHex;
    p.querySelector('#he-rg-form-delete').onclick   = onRgFormDelete;
    p.querySelector('#he-rg-bootstrap').onclick  = onRgBootstrap;
    p.querySelector('#he-rg-export').onclick     = onRgExport;
    p.querySelector('#he-rg-reset').onclick      = onRgReset;
    p.querySelector('#he-rg-trace-fill').onclick  = onRgTraceFill;
    p.querySelector('#he-rg-trace-undo').onclick  = onRgTraceUndo;
    p.querySelector('#he-rg-trace-clear').onclick = onRgTraceClear;
    p.querySelectorAll('.he-rg-filter-btn').forEach(b =>
      b.onclick = () => setRgFilter(b.dataset.filter));
    p.querySelectorAll('.he-rg-mode').forEach(b =>
      b.onclick = () => setRgMode(b.dataset.mode));
    const rgOp = p.querySelector('#he-rg-opacity');
    const rgOpVal = p.querySelector('#he-rg-opacity-val');
    rgOp.addEventListener('input', e => {
      const pct = parseInt(e.target.value, 10) || 0;
      state.rgOpacity = pct / 100;
      rgOpVal.textContent = `${pct}%`;
      if (state.activeTab === 'outline') redrawAllRegionOverlay();
    });
    refreshRegionSelect();
    setRgMode(state.rgMode);
    updateRgStats();

    // Paths tab wiring.
    p.querySelector('#he-pf-select').onchange  = onPfSelectChange;
    p.querySelector('#he-pf-new').onclick      = onPfNewClick;
    p.querySelector('#he-pf-edit').onclick     = onPfEditClick;
    p.querySelector('#he-pf-meta-edit').onclick = onPfMetaEditClick;
    p.querySelector('#he-pf-delete').onclick   = onPfDeleteClick;
    p.querySelector('#he-pf-split').onclick    = () => pfArm('split', 'river');
    p.querySelector('#he-pf-join').onclick     = () => pfArm('join', 'river');
    p.querySelector('#he-pf-reverse').onclick  = onPfReverseClick;
    p.querySelector('#he-pf-road-split').onclick = () => pfArm('split', 'road');
    p.querySelector('#he-pf-road-join').onclick  = () => pfArm('join', 'road');
    p.querySelector('#he-undo').onclick = () => histStep('undo');
    p.querySelector('#he-redo').onclick = () => histStep('redo');
    p.querySelector('#he-pf-form-begin').onclick  = onPfFormBegin;
    p.querySelector('#he-pf-form-cancel').onclick = onPfFormCancel;
    p.querySelector('#he-pf-meta-save').onclick   = onPfMetaSave;
    p.querySelector('#he-pf-meta-cancel').onclick = onPfMetaCancel;
    p.querySelector('#he-pf-undo').onclick     = onPfUndo;
    p.querySelector('#he-pf-save').onclick     = onPfSave;
    p.querySelector('#he-pf-cancel').onclick   = onPfCancel;
    p.querySelector('#he-pf-export').onclick    = onPfExport;
    p.querySelector('#he-pf-reset').onclick     = onPfReset;
    // Mode tab buttons (river / road / crossing).
    p.querySelectorAll('.he-pf-mode').forEach(btn => {
      btn.onclick = () => onPfModeClick(btn.dataset.pfmode);
    });
    // Roads mode wiring.
    p.querySelector('#he-pf-road-select').onchange = onPfRoadSelectChange;
    p.querySelector('#he-pf-road-new').onclick     = onPfRoadNewClick;
    p.querySelector('#he-pf-road-edit').onclick    = onPfRoadEditClick;
    p.querySelector('#he-pf-road-meta-edit').onclick = onPfRoadMetaEditClick;
    p.querySelector('#he-pf-road-delete').onclick  = onPfRoadDeleteClick;
    p.querySelector('#he-pf-road-form-begin').onclick  = onPfRoadFormBegin;
    p.querySelector('#he-pf-road-form-cancel').onclick = onPfRoadFormCancel;
    p.querySelector('#he-pf-road-meta-save').onclick   = onPfRoadMetaSave;
    p.querySelector('#he-pf-road-meta-cancel').onclick = onPfRoadMetaCancel;
    // Crossings mode wiring.
    p.querySelector('#he-pf-cross-select').onchange = onPfCrossSelectChange;
    p.querySelector('#he-pf-cross-new').onclick     = onPfCrossNewClick;
    p.querySelector('#he-pf-cross-edit').onclick    = onPfCrossEditClick;
    p.querySelector('#he-pf-cross-delete').onclick  = onPfCrossDeleteClick;
    p.querySelector('#he-pf-cross-arm-cancel').onclick = onPfCrossArmCancel;
    p.querySelector('#he-pf-cross-form-save').onclick   = onPfCrossFormSave;
    p.querySelector('#he-pf-cross-form-cancel').onclick = onPfCrossFormCancel;
    const pfShowRiversBox = p.querySelector('#he-pf-show-rivers');
    pfShowRiversBox.checked  = state.pfShowRivers;
    pfShowRiversBox.onchange = onPfShowRiversToggle;
    const pfShowRoadsBox = p.querySelector('#he-pf-show-roads');
    pfShowRoadsBox.checked  = state.pfShowRoads;
    pfShowRoadsBox.onchange = onPfShowRoadsToggle;
    refreshPfSelect();
    refreshPfStats();

    injectStyles();
    setActiveTab(state.activeTab);
    refreshSelect();
    return p;
  }

  function buildPaintPane(){
    // Canon-driven palette (1980 WoG + 1983 Darlene key). Order flows open
    // → forested → rough → water. Short labels fit the 3-col narrow cells;
    // full labels live in TERRAIN[id].label and show in the hover readout.
    const types = [
      { id:'plains',           short:'Plains'    },
      { id:'clear',            short:'Clear'     },
      { id:'forest',           short:'Forest'    },
      { id:'hardwood',         short:'Hwd Forest'},
      { id:'conifer',          short:'Con Forest'},
      { id:'jungle',           short:'Jungle'    },
      { id:'hills',            short:'Hills'     },
      { id:'forest_hills',     short:'Fst Hills' },
      { id:'mountains',        short:'Mountains' },
      { id:'desert',           short:'Desert'    },
      { id:'barrens',          short:'Barrens'   },
      { id:'swamp',            short:'Swamp'     },
      { id:'water',            short:'Water'     },
      { id:'water_fresh',      short:'Fresh'     },
      { id:'water_inland_sea', short:'Inld Sea'  },
      { id:'water_coastal',    short:'Coastal'   },
      { id:'water_shallow',    short:'Shallow'   },
      { id:'water_deep',       short:'Deep'      },
    ];
    const swatches = types.map(({id, short}) => {
      // Swatch chip always shows full-saturation rgb so the palette stays
      // legible regardless of the overlay opacity slider.
      const rgb = (typeof TERRAIN !== 'undefined' && TERRAIN[id]?.rgb) || '0, 0, 0';
      const full = (typeof TERRAIN !== 'undefined' && TERRAIN[id]?.label) || id;
      return `<button class="he-swatch" data-terrain="${id}" style="--swatch:rgb(${rgb})" title="${full}"><span class="he-swatch-chip"></span><span class="he-swatch-lbl">${short}</span></button>`;
    }).join('');
    const pct = Math.round(state.paintOpacity * 100);
    return `
      <div class="he-pane" id="he-pane-paint">
        <div class="m3-world">
          <button type="button" class="he-btn" id="he-sample" aria-pressed="false">Sample</button>
          <div id="he-paint-status" role="status">Click or drag to paint</div>
        </div>
        <div class="he-palette">
          ${swatches}
          <button class="he-swatch he-swatch-erase" data-terrain="__erase" title="Clear paint on clicked hex (reverts to base)"><span class="he-swatch-chip he-swatch-chip-erase">⌫</span><span class="he-swatch-lbl">Erase</span></button>
        </div>
        <div class="he-opacity-row">
          <label class="he-lbl">Overlay Opacity</label>
          <div class="he-opacity-controls">
            <input type="range" class="he-opacity" id="he-opacity" min="0" max="100" step="1" value="${pct}">
            <span class="he-opacity-val" id="he-opacity-val">${pct}%</span>
          </div>
        </div>

        <div class="he-btns">
          <button class="he-btn" id="he-paint-export">Export</button>
          <button class="he-btn he-danger" id="he-paint-reset">Reset All</button>
        </div>
        <div class="he-paint-stats" id="he-paint-stats">Nothing painted yet.</div>
      </div>
    `;
  }

  function buildLandmarksPane(){
    return `
      <div class="he-pane" id="he-pane-landmarks">
        <label class="he-lbl">Landmark</label>
        <input class="he-input" id="he-filter" type="text" placeholder="Filter…" autocomplete="off" spellcheck="false" style="margin-bottom:4px">
        <select class="he-select" id="he-select"></select>

        <label class="he-lbl" style="margin-top:8px">Canonical Hex ID</label>
        <div class="he-id-row">
          <input class="he-input he-id-input" id="he-canon-id" type="text"
                 placeholder="e.g. D4-86" autocomplete="off" spellcheck="false">
          <button class="he-btn he-id-btn" id="he-set-id" title="Apply this ID directly, overriding any placed pixel position">Set</button>
        </div>
        <div class="he-id-hint" id="he-id-hint">Select a landmark first.</div>

        <label class="he-lbl he-water-row" style="margin-top:8px;display:flex;align-items:center;gap:6px;cursor:pointer">
          <input type="checkbox" id="he-on-water" style="margin:0;cursor:pointer">
          <span>On Water ≈</span>
          <span class="he-water-hint" id="he-water-hint" style="color:#88ccdd;font-weight:normal;font-size:9px;margin-left:auto">—</span>
        </label>

        <div class="he-group-hdr" style="margin-top:10px;padding-top:6px;border-top:1px solid rgba(139,110,69,.3);font-family:'Cinzel',serif;font-size:9px;color:#8b6e45;letter-spacing:.1em;text-transform:uppercase">LGG Header
          <span class="he-lgg-hint" id="he-lgg-hint" style="color:#88ccdd;font-weight:normal;font-size:9px;letter-spacing:normal;text-transform:none;float:right;font-family:inherit">—</span>
        </div>
        <label class="he-lbl">Ruler Name</label>
        <input class="he-input he-lgg-field" id="he-ruler-name" type="text" placeholder="e.g. Nerof Gasgol" autocomplete="off">
        <label class="he-lbl">Ruler Title</label>
        <input class="he-input he-lgg-field" id="he-ruler-title" type="text" placeholder="e.g. Lord Mayor" autocomplete="off">
        <label class="he-lbl">Population</label>
        <input class="he-input he-lgg-field" id="he-pop" type="number" min="0" placeholder="e.g. 58000">
        <label class="he-lbl">Pop. Total</label>
        <input class="he-input he-lgg-field" id="he-pop-total" type="number" min="0" placeholder="e.g. 75000 (including surroundings)">
        <label class="he-lbl">Demi-humans</label>
        <input class="he-input he-lgg-field" id="he-demihumans" type="text" list="he-density-list" placeholder="None / Few / Some / Many" autocomplete="off">
        <label class="he-lbl">Humanoids</label>
        <input class="he-input he-lgg-field" id="he-humanoids" type="text" list="he-density-list" placeholder="None / Few / Some / Many" autocomplete="off">
        <label class="he-lbl">Resources</label>
        <input class="he-input he-lgg-field" id="he-resources" type="text" placeholder="e.g. silver, gold, gems (I-IV)" autocomplete="off">
        <datalist id="he-density-list">
          <option value="None">
          <option value="Few">
          <option value="Some">
          <option value="Many">
        </datalist>

        <label class="he-lbl" style="margin-top:8px;display:flex;justify-content:space-between;align-items:center;gap:6px">
          <span style="flex-shrink:0">Description</span>
          <span style="display:flex;align-items:center;gap:6px;font-weight:normal">
            <button class="he-btn he-btn-mini" id="he-parse-lgg" type="button" title="Parse LGG header from description: extracts ruler / population / density / resources fields, leaves the narrative prose behind.">Parse LGG ⚗</button>
            <span class="he-desc-hint" id="he-desc-hint" style="color:#88ccdd;font-size:9px">—</span>
          </span>
        </label>
        <textarea class="he-input" id="he-desc" rows="5" placeholder="Long-form description shown in the map's landmark info panel. Player-visible." style="resize:vertical;min-height:70px;font-family:inherit"></textarea>

        <div class="he-new" id="he-new" style="display:none">
          <label class="he-lbl">Name</label>
          <input class="he-input" id="he-new-name" type="text" placeholder="e.g. Highfolk">
          <label class="he-lbl">Kind</label>
          <select class="he-input" id="he-new-kind">
            ${KINDS.map(k => `<option value="${k}">${k}</option>`).join('')}
          </select>
          <label class="he-lbl">Region (optional)</label>
          <input class="he-input" id="he-new-region" type="text" placeholder="e.g. Highvale">
        </div>

        <div class="he-status" id="he-status">Pick a landmark, then click a hex.</div>

        <div class="he-btns">
          <button class="he-btn he-danger" id="he-delete" title="Remove this landmark from the map. Ctrl+Z brings it back.">Delete</button>
          <button class="he-btn" id="he-remove" title="Undo your changes to this landmark and put it back as it ships">Clear Override</button>
          <button class="he-btn" id="he-export">Export</button>
          <button class="he-btn he-danger" id="he-reset">Reset All</button>
        </div>
      </div>
    `;
  }

  function buildOutlinePane(){
    return `
      <div class="he-pane" id="he-pane-outline">
        <div class="he-rg-filter">
          <button class="he-rg-filter-btn active" data-filter="all"        title="Show all regions">All</button>
          <button class="he-rg-filter-btn"        data-filter="political"  title="Show political regions">Political</button>
          <button class="he-rg-filter-btn"        data-filter="geographic" title="Show geographic regions">Geographic</button>
        </div>
        <input class="he-input" id="he-rg-search" type="search" aria-label="Search world regions" placeholder="Search world regions">
        <select class="he-select" aria-label="World region" id="he-rg-select"></select>

        <div class="he-rg-form" id="he-rg-form" style="display:none">
          <label class="he-lbl" style="margin-top:6px">
            <span id="he-rg-form-title">New Region</span>
            <span class="he-rg-form-base" id="he-rg-form-base" style="display:none;color:#88ccdd;font-weight:normal;font-size:9px;float:right">BASE</span>
          </label>
          <input class="he-input" id="he-rg-form-name" type="text" placeholder="e.g. Sea Princes" autocomplete="off">
          <div class="he-rg-newctl">
            <input class="he-input he-rg-color" id="he-rg-form-color" type="color" value="#888888" title="Region tint">
            <select class="he-input he-rg-kind" id="he-rg-form-kind">
              <option value="land">land</option>
              <option value="water">water</option>
            </select>
          </div>
          <div class="he-rg-newctl he-rg-newctl-cat">
            <select class="he-input" id="he-rg-form-category" title="political = kingdoms, duchies, city-states; geographic = forests, mountains, lakes, etc.">
              <option value="political">political</option>
              <option value="geographic">geographic</option>
            </select>
            <select class="he-input" id="he-rg-form-subkind" title="Only used for geographic regions; helps the picker show the right glyph and groups for filtering">
              <option value="">(no subkind)</option>
              <option value="forest">forest</option>
              <option value="mountains">mountains</option>
              <option value="hills">hills</option>
              <option value="swamp">swamp</option>
              <option value="desert">desert</option>
              <option value="lake">lake</option>
              <option value="sea">sea</option>
              <option value="river">river</option>
              <option value="canyon">canyon</option>
            </select>
          </div>
          <div class="he-rg-form-btns">
            <button class="he-btn" id="he-rg-form-save">Save</button>
            <button class="he-btn" id="he-rg-form-cancel">Cancel</button>
          </div>
          <div class="he-rg-form-btns" id="he-rg-form-danger" style="display:none">
            <button class="he-btn he-danger" id="he-rg-form-clearhex" title="Clear painted hexes for this region; metadata kept">Clear Hexes</button>
            <button class="he-btn he-danger" id="he-rg-form-delete" title="Delete this region entirely (override-only)">Delete Region</button>
          </div>
        </div>

        <div class="he-rg-modes">
          <button class="he-rg-mode" data-mode="paint"  title="Click/drag hexes to add to selected region">Paint</button>
          <button class="he-rg-mode" data-mode="erase"  title="Click/drag hexes to remove from any region">Erase</button>
          <button class="he-rg-mode" data-mode="trace"  title="Click vertices, then Fill — claims all hexes inside the polygon for the selected region">Trace</button>
        </div>

        <div class="he-rg-traceaux" id="he-rg-traceaux" style="display:none">
          <button class="he-btn" id="he-rg-trace-fill" title="Claim all hexes inside the traced polygon">Fill (0 pts)</button>
          <button class="he-btn" id="he-rg-trace-undo" title="Undo last vertex">Undo</button>
          <button class="he-btn he-danger" id="he-rg-trace-clear" title="Discard the polygon in progress">Clear</button>
        </div>

        <div class="he-opacity-row">
          <label class="he-lbl">Overlay Opacity</label>
          <div class="he-opacity-controls">
            <input type="range" class="he-opacity" id="he-rg-opacity" min="0" max="100" step="1" value="55">
            <span class="he-opacity-val" id="he-rg-opacity-val">55%</span>
          </div>
        </div>

        <div class="he-status" id="he-rg-status">Pick a region, then click or drag.</div>

        <div class="he-btns">
          <button class="he-btn" id="he-rg-newbtn"   title="Create a new region">+ New</button>
          <button class="he-btn" id="he-rg-editbtn"  title="Edit metadata for the selected region" disabled>Edit</button>
          <button class="he-btn" id="he-rg-bootstrap" title="Seed regions from landmark region tags">Bootstrap</button>
        </div>
        <div class="he-btns">
          <button class="he-btn" id="he-rg-export" title="Print merged GH_REGIONS source for paste-back">Export</button>
          <button class="he-btn he-danger" id="he-rg-reset" title="Clear all region overrides">Reset All</button>
        </div>
        <div class="he-paint-stats" id="he-rg-stats">No regions tagged.</div>
      </div>
    `;
  }

  function buildStubPane(id, title, body, phase){
    return `
      <div class="he-pane" id="he-pane-${id}">
        <div class="he-stub">
          <h3 class="he-stub-h">${title}</h3>
          <p class="he-stub-p">${body}</p>
          <div class="he-stub-phase">${phase}</div>
        </div>
      </div>
    `;
  }

  // ── Paths pane ────────────────────────────────────────────────────────
  // Mode tabs: Rivers | Roads | Crossings.
  // Rivers: selector + +New / Edit Trace / Edit Meta / Delete.
  //   New form swaps in for the action row, as does Edit Meta. Trace UI
  //   swaps in for everything else once tracing begins.
  // Roads: same shape as Rivers; trace UI shared (pfTrace.entityKind
  //   discriminates).
  // Crossings: selector + +New / Edit / Delete. +New arms edge-snap and
  //   the form opens once the user clicks near a river edge.
  function buildPathsPane(){
    return `
      <div class="he-pane" id="he-pane-draw">
        <div class="he-pf-modes">
          <button class="he-pf-mode active" data-pfmode="river">Rivers</button>
          <button class="he-pf-mode" data-pfmode="road">Roads</button>
          <button class="he-pf-mode" data-pfmode="crossing">Crossings</button>
        </div>

        <div class="he-pf-idle" id="he-pf-idle">
          <label class="he-lbl">River</label>
          <select class="he-select" id="he-pf-select">
            <option value="">— choose —</option>
          </select>
          <div class="he-pf-meta" id="he-pf-meta">No river selected.</div>
          <div class="he-pf-banner" id="he-pf-banner" style="display:none"></div>
          <div class="he-pf-actrow he-pf-actrow-4">
            <button class="he-btn he-pf-act-wide" id="he-pf-new">+ New River</button>
            <button class="he-btn" id="he-pf-edit"      disabled>Edit Trace</button>
            <button class="he-btn" id="he-pf-meta-edit" disabled>Edit Meta</button>
            <button class="he-btn he-danger" id="he-pf-delete" disabled>Delete</button>
          </div>
          <div class="he-pf-actrow he-pf-actrow-6">
            <button class="he-btn" id="he-pf-split" disabled title="Cut this river in two at a hex you click">Split</button>
            <button class="he-btn" id="he-pf-join" disabled title="Join another river onto the end of this one">Join</button>
            <button class="he-btn" id="he-pf-reverse" disabled title="Make it flow the other way">Reverse</button>
          </div>
        </div>

        <div class="he-pf-form" id="he-pf-form" style="display:none">
          <label class="he-lbl">New River</label>
          <input class="he-input" id="he-pf-form-name" type="text" placeholder="Name (e.g. Nesser)" autocomplete="off">
          <div class="he-pf-formrow">
            <select class="he-input" id="he-pf-form-type">
              <option value="stream">stream</option>
              <option value="river" selected>river</option>
              <option value="great_river">great river</option>
            </select>
            <input class="he-input" id="he-pf-form-current" type="number" min="1" max="5" value="2" title="Current 1–5">
          </div>
          <div class="he-pf-form-btns">
            <button class="he-btn" id="he-pf-form-begin">Begin Tracing</button>
            <button class="he-btn" id="he-pf-form-cancel">Cancel</button>
          </div>
        </div>

        <div class="he-pf-form" id="he-pf-meta-form" style="display:none">
          <label class="he-lbl">Edit River Meta</label>
          <input class="he-input" id="he-pf-meta-name" type="text" placeholder="Name" autocomplete="off">
          <div class="he-pf-formrow">
            <select class="he-input" id="he-pf-meta-type">
              <option value="stream">stream</option>
              <option value="river">river</option>
              <option value="great_river">great river</option>
            </select>
            <input class="he-input" id="he-pf-meta-current" type="number" min="1" max="5" title="Current 1–5">
          </div>
          <div class="he-pf-form-btns">
            <button class="he-btn" id="he-pf-meta-save">Save</button>
            <button class="he-btn" id="he-pf-meta-cancel">Cancel</button>
          </div>
        </div>

        <div class="he-pf-road-idle" id="he-pf-road-idle" style="display:none">
          <label class="he-lbl">Road</label>
          <select class="he-select" id="he-pf-road-select">
            <option value="">— choose —</option>
          </select>
          <div class="he-pf-meta" id="he-pf-road-meta">No road selected.</div>
          <div class="he-pf-banner" id="he-pf-road-banner" style="display:none"></div>
          <div class="he-pf-actrow he-pf-actrow-4">
            <button class="he-btn he-pf-act-wide" id="he-pf-road-new">+ New Road</button>
            <button class="he-btn" id="he-pf-road-edit"      disabled>Edit Trace</button>
            <button class="he-btn" id="he-pf-road-meta-edit" disabled>Edit Meta</button>
            <button class="he-btn he-danger" id="he-pf-road-delete" disabled>Delete</button>
          </div>
          <div class="he-pf-actrow">
            <button class="he-btn" id="he-pf-road-split" disabled title="Cut this road in two at a hex you click">Split</button>
            <button class="he-btn" id="he-pf-road-join" disabled title="Join another road or trail onto this one">Join</button>
          </div>
        </div>

        <div class="he-pf-form" id="he-pf-road-form" style="display:none">
          <label class="he-lbl">New Road</label>
          <input class="he-input" id="he-pf-road-form-name" type="text" placeholder="Name (e.g. Greatroad)" autocomplete="off">
          <div class="he-pf-formrow he-pf-formrow-1">
            <select class="he-input" id="he-pf-road-form-kind">
              <option value="road" selected>road</option>
              <option value="track">track</option>
            </select>
          </div>
          <div class="he-pf-form-btns">
            <button class="he-btn" id="he-pf-road-form-begin">Begin Tracing</button>
            <button class="he-btn" id="he-pf-road-form-cancel">Cancel</button>
          </div>
        </div>

        <div class="he-pf-form" id="he-pf-road-meta-form" style="display:none">
          <label class="he-lbl">Edit Road Meta</label>
          <input class="he-input" id="he-pf-road-meta-name" type="text" placeholder="Name" autocomplete="off">
          <div class="he-pf-formrow he-pf-formrow-1">
            <select class="he-input" id="he-pf-road-meta-kind">
              <option value="road">road</option>
              <option value="track">track</option>
            </select>
          </div>
          <div class="he-pf-form-btns">
            <button class="he-btn" id="he-pf-road-meta-save">Save</button>
            <button class="he-btn" id="he-pf-road-meta-cancel">Cancel</button>
          </div>
        </div>

        <div class="he-pf-trace" id="he-pf-trace" style="display:none">
          <div class="he-pf-tracehdr" id="he-pf-tracehdr"></div>
          <div class="he-status" id="he-pf-status">Click an upstream hex to start.</div>
          <div class="he-pf-hint">Drag from the end point to draw on. Drag any other point to reroute through a new hex. Grey points sit in subhex-edited hexes and stay put.</div>
          <div class="he-pf-tracebtns">
            <button class="he-btn" id="he-pf-undo"   disabled>Undo</button>
            <button class="he-btn" id="he-pf-save"   disabled>Save</button>
            <button class="he-btn he-danger" id="he-pf-cancel">Cancel</button>
          </div>
        </div>

        <div class="he-pf-cross-idle" id="he-pf-cross-idle" style="display:none">
          <label class="he-lbl">Crossing</label>
          <select class="he-select" id="he-pf-cross-select">
            <option value="">— choose —</option>
          </select>
          <div class="he-pf-meta" id="he-pf-cross-meta">No crossing selected.</div>
          <div class="he-pf-banner" id="he-pf-cross-banner" style="display:none"></div>
          <div class="he-pf-actrow">
            <button class="he-btn" id="he-pf-cross-new">+ New</button>
            <button class="he-btn" id="he-pf-cross-edit"   disabled>Edit</button>
            <button class="he-btn he-danger" id="he-pf-cross-delete" disabled>Delete</button>
          </div>
        </div>

        <div class="he-pf-cross-arm" id="he-pf-cross-arm" style="display:none">
          <div class="he-status armed" id="he-pf-cross-arm-status">Click a river edge to drop a crossing.</div>
          <div class="he-pf-form-btns">
            <button class="he-btn he-danger" id="he-pf-cross-arm-cancel">Cancel</button>
          </div>
        </div>

        <div class="he-pf-form" id="he-pf-cross-form" style="display:none">
          <label class="he-lbl" id="he-pf-cross-form-title">New Crossing</label>
          <div class="he-pf-meta" id="he-pf-cross-form-loc">—</div>
          <select class="he-input" id="he-pf-cross-form-kind">
            <option value="bridge">bridge</option>
            <option value="footbridge">footbridge</option>
            <option value="ford">ford</option>
            <option value="ferry">ferry</option>
          </select>
          <input class="he-input" id="he-pf-cross-form-name" type="text" placeholder="Name (optional)" autocomplete="off">
          <textarea class="he-input he-pf-cross-form-notes" id="he-pf-cross-form-notes" rows="3" placeholder="Notes (optional)"></textarea>
          <div class="he-pf-form-btns">
            <button class="he-btn" id="he-pf-cross-form-save">Save</button>
            <button class="he-btn" id="he-pf-cross-form-cancel">Cancel</button>
          </div>
        </div>

        <label class="he-pf-toggle">
          <input type="checkbox" id="he-pf-show-rivers" checked> Show rivers
        </label>
        <label class="he-pf-toggle">
          <input type="checkbox" id="he-pf-show-roads" checked> Show roads
        </label>

        <div class="he-paint-stats" id="he-pf-stats">No rivers yet.</div>
        <div class="he-btns">
          <button class="he-btn" id="he-pf-export">Export</button>
          <button class="he-btn he-danger" id="he-pf-reset">Reset All</button>
        </div>
      </div>
    `;
  }

  function injectStyles(){
    if (document.getElementById('he-styles')) return;
    const s = document.createElement('style');
    s.id = 'he-styles';
    s.textContent = `
      #hex-edit-panel {
        position:fixed; top:72px; right:16px; width:260px; z-index:2000;
        background:rgba(20,14,6,.96); border:1px solid #c8941a; border-radius:3px;
        font-family:'Cinzel',serif; color:#f4e4b8; box-shadow:0 4px 20px rgba(0,0,0,.6);
        /* Default to half-height so the panel doesn't dominate the map.
           User can drag the bottom-right grip to resize; height is
           persisted in localStorage via the ResizeObserver below.
           min/max bound the drag so the panel can't shrink past
           usefulness or balloon past the viewport. */
        height: 50vh;
        min-height: 200px;
        max-height: calc(100vh - 88px);
        resize: vertical;
        display: flex; flex-direction: column; overflow: hidden;
      }
      #hex-edit-panel::-webkit-resizer {
        background:
          linear-gradient(135deg, transparent 0 6px, #c8941a 6px 7px, transparent 7px 9px,
                                  #c8941a 9px 10px, transparent 10px);
      }
      #hex-edit-panel .he-hdr {
        display:flex; justify-content:space-between; align-items:center;
        padding:8px 10px; background:rgba(200,148,26,.18); border-bottom:1px solid #8b6e45;
        font-size:13px; font-weight:600; letter-spacing:.05em;
        cursor:grab; user-select:none; flex-shrink:0;
      }
      #hex-edit-panel .he-hdr.dragging { cursor:grabbing; }
      #hex-edit-panel .he-close {
        background:none; border:none; color:#c8a96e; font-size:14px; cursor:pointer; padding:0 4px;
      }
      #hex-edit-panel .he-close:hover { color:#e8b840; }
      #hex-edit-panel .he-hist { display:flex; align-items:center; gap:4px; }
      #hex-edit-panel .he-hist-btn { background:rgba(0,0,0,.3); border:1px solid #8b6e45; border-radius:3px; color:#e8d8a8;
        font-family:inherit; font-size:11px; padding:2px 6px; cursor:pointer; }
      #hex-edit-panel .he-hist-btn:hover:not(:disabled) { border-color:#e8b840; color:#fff3c8; }
      #hex-edit-panel .he-hist-btn:disabled { opacity:.4; cursor:default; }
      #hex-edit-panel .he-pf-actrow-6 { grid-template-columns:1fr 1fr 1fr; }
      #hex-edit-panel .he-scale { flex-shrink:0; display:flex; align-items:center; gap:8px; padding:7px 10px; border-bottom:1px solid #5a3a0a;
        font-family:'Crimson Text',serif; font-size:12.5px; color:#c8a96e; line-height:1.3; }
      #hex-edit-panel .he-scale .chip { flex-shrink:0; border-radius:10px; padding:1px 9px; font-size:11.5px; background:#5a3d14; color:#fff0c8; }
      #hex-edit-panel .he-scale .chip.sub { background:#2e4a5e; color:#e6f0f6; }
      #hex-edit-panel.he-subhex .he-pane { display:none !important; }
      #hex-edit-panel:not(.he-subhex) .he-sub { display:none; }
      #hex-edit-panel .he-sub { flex:1; min-height:0; display:flex; flex-direction:column; }
      #hex-edit-panel .hs-fogbar { display:flex; align-items:center; gap:8px; flex-wrap:wrap; padding:7px 10px; background:#2b2416; border-bottom:1px solid #8b6e45;
        font-size:12.5px; color:#d8c8a0; }
      #hex-edit-panel .hs-fogbar b { font-family:'Cinzel',serif; font-size:12px; color:#fff0c8; }
      #hex-edit-panel .hs-fogbar span { flex:1; min-width:150px; }
      #hex-edit-panel .hs-body { flex:1; min-height:0; overflow-y:auto; padding:10px; display:flex; flex-direction:column; gap:9px; }
      #hex-edit-panel .hs-lbl { font-family:'Cinzel',serif; font-size:10.5px; letter-spacing:.08em; color:#a8977a; text-transform:uppercase; }
      #hex-edit-panel .hs-grid2 { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:4px; }
      #hex-edit-panel .hs-grid3 { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:5px; }
      #hex-edit-panel .hs-item { display:flex; align-items:center; gap:7px; padding:5px 7px; border-radius:3px; border:1px solid #3a2d1c;
        background:#1d1610; color:#eadfc6; font-family:'Crimson Text',serif; font-size:13px; text-align:left; cursor:pointer; min-height:30px; }
      #hex-edit-panel .hs-item:hover { border-color:#8b6e45; }
      #hex-edit-panel .hs-item.on { border-color:#e2b45c; background:#2e2418; }
      #hex-edit-panel .hs-item svg { flex-shrink:0; }
      #hex-edit-panel .hs-chip { flex-shrink:0; width:18px; height:16px; clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%); }
      #hex-edit-panel .hs-row { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
      #hex-edit-panel .hs-btn { font-family:'Crimson Text',serif; font-size:13px; color:#eadfc6; background:#2a2117; border:1px solid #6b5230;
        border-radius:3px; padding:5px 8px; cursor:pointer; }
      #hex-edit-panel .hs-btn:hover { border-color:#c8941a; }
      #hex-edit-panel .hs-btn.on { background:#4a3720; border-color:#e2b45c; color:#fff3c8; }
      #hex-edit-panel .hs-btn.hs-num { min-width:36px; }
      #hex-edit-panel .hs-btn.hs-wide { width:100%; }
      #hex-edit-panel .hs-btn.hs-danger { color:#f0a090; border-color:#8a3a2a; }
      #hex-edit-panel .hs-note { font-size:12px; color:#9a8660; }
      #hex-edit-panel .hs-hint { font-size:12px; color:#9a8660; line-height:1.4; }
      #hex-edit-panel .hs-radio { display:flex; gap:7px; align-items:center; font-size:13px; color:#cdbf9f; }
      #hex-edit-panel .hs-radio i { color:#a8977a; }
      #hex-edit-panel .hs-list { display:flex; flex-direction:column; gap:4px; }
      #hex-edit-panel .hs-li { display:flex; align-items:center; gap:9px; padding:7px 9px; border-radius:3px; border:1px solid #3a2d1c;
        background:#1d1610; cursor:pointer; text-align:left; }
      #hex-edit-panel .hs-li.on { border-color:#e2b45c; background:#2e2418; }
      #hex-edit-panel .hs-li span { display:flex; flex-direction:column; min-width:0; }
      #hex-edit-panel .hs-li b { font-family:'Crimson Text',serif; font-size:14px; color:#f4ead2; font-weight:600; }
      #hex-edit-panel .hs-li i { font-style:normal; font-size:12px; color:#a8977a; }
      #hex-edit-panel .hs-card { border:1px solid #6b5230; border-radius:4px; padding:9px 10px; background:#1d1610; display:flex; flex-direction:column; gap:8px; }
      #hex-edit-panel .hs-card-title, .hs-cellcard .hs-card-title { display:flex; align-items:baseline; gap:8px; flex-wrap:wrap; }
      #hex-edit-panel .hs-card-title b, .hs-cellcard .hs-card-title b { font-family:'Cinzel',serif; font-size:14px; color:#f4ead2; }
      #hex-edit-panel .hs-card-title span, .hs-cellcard .hs-card-title span { font-size:12px; color:#a8977a; }
      #hex-edit-panel .hs-field, .hs-cellcard .hs-field { display:flex; flex-direction:column; gap:3px; font-size:12px; color:#a8977a; }
      #hex-edit-panel .hs-field select, #hex-edit-panel .hs-field input, .hs-cellcard input, .hs-cellcard textarea {
        font-family:'Crimson Text',serif; font-size:13px; color:#eadfc6; background:#0f0c09; border:1px solid #6b5230; border-radius:3px; padding:4px 6px; }
      .hs-cellcard { position:absolute; z-index:60; width:260px; background:rgba(20,15,10,.97); border:1px solid #8a6a3a; border-radius:4px;
        padding:9px 11px; display:flex; flex-direction:column; gap:6px; box-shadow:0 8px 24px rgba(0,0,0,.55); color:#eadfc6; }
      .hs-cellcard .hs-card-title { cursor:move; user-select:none; }
      .hs-cellcard select { background:#1d1610; color:#f4ead2; border:1px solid #5a4630; border-radius:3px; padding:3px 6px; font-family:'Crimson Text',serif; font-size:13px; }
      .hs-cellcard .hs-lbl { font-family:'Cinzel',serif; font-size:10.5px; letter-spacing:.08em; color:#a8977a; text-transform:uppercase; margin-top:4px; }
      .hs-cellcard .hs-btn { padding:4px 10px; border:1px solid #6b5230; border-radius:3px; background:#241b12; color:#f4ead2; font-family:'Crimson Text',serif; font-size:13px; cursor:pointer; }
      .hs-cellcard .hs-btn.hs-danger { color:#e8a090; border-color:#7a3a2a; }
      .hs-cellcard .hs-wide { width:100%; margin-top:4px; }
      .hs-cellcard [data-hs-x] { margin-left:auto; background:none; border:0; color:#eadfc6; font-size:16px; cursor:pointer; }
      .hs-cellcard .hs-kv { display:flex; justify-content:space-between; gap:8px; font-family:'Crimson Text',serif; font-size:13px; }
      .hs-cellcard .hs-kv span:first-child { color:#a8977a; } .hs-cellcard .hs-kv span:last-child { color:#f4ead2; text-align:right; }
      /* Subhex editing: the panel docks to the right edge, full height, instead of floating. */
      #hex-edit-panel .he-collapse { display:none; background:none; border:none; color:#c8a96e; font-size:14px; cursor:pointer; padding:0 4px; }
      #hex-edit-panel.he-subhex.he-collapsed { bottom:auto; height:auto; }
      #hex-edit-panel.he-subhex.he-collapsed > :not(.he-hdr) { display:none !important; }
      #hex-edit-panel.he-subhex .he-srv { flex-direction:row; flex-wrap:wrap; align-items:center; gap:4px 8px; padding:6px 10px; }
      #hex-edit-panel.he-subhex .he-srv-line { flex:1 1 100%; font-size:12px; }
      #hex-edit-panel.he-subhex .he-srv-sub, #hex-edit-panel.he-subhex .he-srv-line br { display:none; }
      #hex-edit-panel.he-subhex .he-srv-btns { flex:1 1 100%; align-items:center; gap:10px; }
      #hex-edit-panel.he-subhex .he-srv-btns #he-srv-discard { flex:0 0 auto; background:none; border:0; color:#a8977a; text-decoration:underline; font-size:12px; padding:0; }
      #hex-edit-panel.he-subhex .he-srv-btns #he-srv-discard:hover { color:#e8b840; }
      #hex-edit-panel .hs-pin { position:sticky; top:-10px; z-index:2; margin:-10px -10px 0; border-radius:0; border-width:0 0 1px; box-shadow:0 4px 10px rgba(0,0,0,.45); padding:9px 10px; }
      #hex-edit-panel .hs-acts { display:flex; flex-wrap:wrap; gap:4px; }
      #hex-edit-panel .hs-acts .hs-btn { padding:3px 6px; font-size:12px; }
      #hex-edit-panel .hs-notice { display:flex; flex-direction:column; gap:6px; padding:7px 8px; border:1px solid #8a6a2a; border-left:3px solid #e2b45c; border-radius:3px;
        background:rgba(226,180,92,.09); font-size:12.5px; color:#e8d8a8; line-height:1.35; }
      #hex-edit-panel .hs-notice i { font-style:normal; color:#a8977a; }
      #hex-edit-panel .hs-bar { display:flex; align-items:center; gap:6px; }
      #hex-edit-panel .hs-chips { display:flex; gap:3px; flex:1; }
      #hex-edit-panel .hs-fchip { flex:1; padding:3px 0; border:1px solid #3a2d1c; border-radius:11px; background:#1d1610; color:#a8977a; font-family:'Crimson Text',serif; font-size:12.5px; cursor:pointer; }
      #hex-edit-panel .hs-fchip.on { border-color:#e2b45c; color:#fff3c8; background:#2e2418; }
      #hex-edit-panel .hs-plus { padding:1px 9px; font-size:17px; line-height:1.2; }
      #hex-edit-panel .hs-tight { gap:2px; }
      #hex-edit-panel .hs-li.hs-one { padding:4px 8px; gap:8px; }
      #hex-edit-panel .hs-li.hs-one b { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:13.5px; }
      #hex-edit-panel .hs-li.hs-one i { flex-shrink:0; }
      #hex-edit-panel .hs-world summary { cursor:pointer; font-family:'Cinzel',serif; font-size:10.5px; letter-spacing:.08em; color:#a8977a; text-transform:uppercase; padding:4px 0; }
      #hex-edit-panel .hs-world .hs-list { margin-top:4px; }
      #hs-modebar { position:fixed; left:calc(50% - 150px); transform:translateX(-50%); bottom:104px; z-index:1900; max-width:60vw; padding:5px 14px; border-radius:14px;
        background:rgba(20,14,6,.92); border:1px solid #8b6e45; color:#f4e4b8; font-family:'Crimson Text',serif; font-size:13.5px; pointer-events:none; text-align:center; }
      /* Active pane takes remaining vertical space and scrolls its own
         content. min-height:0 is the flex-child incantation that lets the
         pane actually shrink + scroll instead of ballooning past its parent. */
      #hex-edit-panel .he-pane { display:none; padding:10px; }
      #hex-edit-panel .he-pane.active { display:block; flex:1 1 auto; min-height:0; overflow-y:auto; }
      #hex-edit-panel .he-pane::-webkit-scrollbar { width:6px; }
      #hex-edit-panel .he-pane::-webkit-scrollbar-track { background:rgba(0,0,0,.2); }
      #hex-edit-panel .he-pane::-webkit-scrollbar-thumb { background:rgba(200,148,26,.35); border-radius:3px; }
      #hex-edit-panel .he-pane::-webkit-scrollbar-thumb:hover { background:rgba(200,148,26,.55); }
      #hex-edit-panel .he-lbl {
        display:block; font-size:10px; text-transform:uppercase; letter-spacing:.08em;
        color:#c8a96e; margin:6px 0 3px;
      }
      #hex-edit-panel .he-select, #hex-edit-panel .he-input {
        width:100%; background:rgba(0,0,0,.4); color:#f4e4b8; border:1px solid #8b6e45;
        border-radius:2px; padding:4px 6px; font-family:'Crimson Text',Georgia,serif; font-size:13px; box-sizing:border-box;
      }
      #hex-edit-panel .he-status {
        margin-top:8px; padding:6px 8px; background:rgba(0,0,0,.35); border-left:2px solid #c8941a;
        font-size:11px; line-height:1.4; color:#c8a96e; min-height:14px;
      }
      #hex-edit-panel .he-status.armed { color:#44ffbb; border-left-color:#44ffbb; }
      #hex-edit-panel .he-id-row { display:flex; gap:6px; align-items:stretch; }
      #hex-edit-panel .he-id-input { flex:1; font-family:monospace; letter-spacing:.04em; text-transform:uppercase; }
      #hex-edit-panel .he-id-btn {
        flex:0 0 auto; padding:4px 10px; font-size:11px;
        background:rgba(68,255,187,.14); border:1px solid #44ffbb; color:#aaffdd;
        border-radius:2px; font-family:inherit; cursor:pointer;
      }
      #hex-edit-panel .he-id-btn:hover { background:rgba(68,255,187,.28); color:#ddffee; }
      #hex-edit-panel .he-id-hint { font-size:10px; color:#c8a96e; margin-top:3px; min-height:12px; line-height:1.3; }
      #hex-edit-panel .he-btns { display:flex; gap:6px; margin-top:10px; flex-wrap:wrap; }
      #hex-edit-panel .he-btn {
        flex:1; min-width:70px; background:rgba(200,148,26,.1); border:1px solid #8b6e45;
        color:#c8a96e; padding:5px 8px; border-radius:2px; font-family:inherit; font-size:11px;
        cursor:pointer; transition:all .12s;
      }
      #hex-edit-panel .he-btn:hover { background:rgba(200,148,26,.25); color:#e8b840; border-color:#c8941a; }
      #hex-edit-panel .he-srv { flex-shrink:0; border-top:1px solid #5a3a0a; padding:8px 10px; display:flex; flex-direction:column; gap:6px; background:rgba(0,0,0,.25); }
      #hex-edit-panel .he-srv-line { font-family:'Crimson Text',serif; font-size:12px; color:#c8a96e; line-height:1.35; }
      #hex-edit-panel .he-srv-line.warn { color:#ff8866; }
      #hex-edit-panel .he-srv-sub { color:#8a7550; }
      #hex-edit-panel .he-srv-btns { display:flex; gap:6px; }
      #hex-edit-panel .he-srv-btns .he-btn { flex:1; }
      #hex-edit-panel .he-srv-btns #he-srv-publish { background:#7a5410; border-color:#e8b840; color:#fff3c8; font-weight:600; }
      #hex-edit-panel .he-srv-btns .he-btn[disabled] { opacity:.6; color:#b89a68; background:rgba(0,0,0,.25); border-color:#6a5030; }
      #hex-edit-panel .he-btn:disabled { opacity:.45; cursor:default; }
      #hex-edit-panel .he-btn.he-danger { color:#cc6644; border-color:#663311; }
      #hex-edit-panel .he-btn.he-danger:hover { background:rgba(180,50,20,.2); color:#ff7755; }
      /* Mini variant: inline alongside labels. No flex:1 / min-width, so
         it sits snug next to the hint span instead of stretching. */
      #hex-edit-panel .he-btn.he-btn-mini {
        flex:0 0 auto; min-width:0; padding:2px 7px; font-size:9.5px; letter-spacing:.04em;
      }
      #hex-edit-panel .he-stub { padding:10px 4px 6px; }
      #hex-edit-panel .he-stub-h {
        margin:0 0 8px; font-size:14px; font-weight:600; color:#e8b840; letter-spacing:.04em;
      }
      #hex-edit-panel .he-stub-p {
        margin:0 0 12px; font-family:'Crimson Text',Georgia,serif; font-size:12.5px;
        line-height:1.45; color:#c8a96e;
      }
      #hex-edit-panel .he-stub-phase {
        display:inline-block; padding:2px 8px; background:rgba(200,148,26,.12);
        border:1px solid #8b6e45; border-radius:2px; font-size:9.5px;
        letter-spacing:.1em; color:#c8a96e; text-transform:uppercase;
      }
      #hex-edit-panel .he-palette {
        display:grid; grid-template-columns:1fr 1fr 1fr; gap:4px; margin-top:4px;
      }
      #hex-edit-panel .he-swatch {
        display:flex; align-items:center; gap:5px; padding:4px 5px;
        background:rgba(0,0,0,.25); border:1px solid #8b6e45; border-radius:2px;
        color:#c8a96e; font-family:'Crimson Text',Georgia,serif; font-size:11px;
        cursor:pointer; transition:all .1s; text-align:left; min-width:0;
      }
      #hex-edit-panel .he-swatch:hover { border-color:#c8941a; color:#e8b840; }
      #hex-edit-panel .he-swatch.active {
        border-color:#e8b840; background:rgba(200,148,26,.15); color:#ffeebb;
        box-shadow:inset 0 0 0 1px rgba(232,184,64,.4);
      }
      #hex-edit-panel .he-swatch-chip {
        display:inline-block; width:14px; height:14px; border-radius:2px;
        background:var(--swatch, transparent); border:1px solid rgba(0,0,0,.4); flex-shrink:0;
      }
      #hex-edit-panel .he-swatch-chip-erase {
        display:flex; align-items:center; justify-content:center;
        background:rgba(180,50,20,.2); color:#cc6644; font-size:10px;
      }
      #hex-edit-panel .he-swatch-erase.active { border-color:#cc6644; background:rgba(180,50,20,.15); color:#ff7755; }
      #hex-edit-panel .he-swatch-lbl {
        flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;
      }
      #hex-edit-panel .he-paint-stats {
        margin-top:8px; padding:5px 8px; background:rgba(0,0,0,.25);
        border-left:2px solid #8b6e45; font-family:'Crimson Text',Georgia,serif;
        font-size:11px; line-height:1.35; color:#c8a96e; word-wrap:break-word;
      }
      #hex-edit-panel .he-opacity-row { margin-top:8px; }
      #hex-edit-panel .he-opacity-controls {
        display:flex; align-items:center; gap:8px;
      }
      #hex-edit-panel .he-opacity {
        flex:1; -webkit-appearance:none; appearance:none;
        height:4px; background:rgba(0,0,0,.4); border:1px solid #8b6e45;
        border-radius:2px; outline:none; cursor:pointer;
      }
      #hex-edit-panel .he-opacity::-webkit-slider-thumb {
        -webkit-appearance:none; appearance:none;
        width:14px; height:14px; background:#c8941a; border:1px solid #5a3d0a;
        border-radius:50%; cursor:pointer;
      }
      #hex-edit-panel .he-opacity::-moz-range-thumb {
        width:14px; height:14px; background:#c8941a; border:1px solid #5a3d0a;
        border-radius:50%; cursor:pointer;
      }
      #hex-edit-panel .he-opacity-val {
        flex:0 0 auto; min-width:36px; text-align:right;
        font-family:monospace; font-size:11px; color:#ffeebb;
      }
      /* Outline tab — region editor */
      #hex-edit-panel .he-rg-filter {
        display:grid; grid-template-columns:1fr 1fr 1fr; gap:4px;
        margin-bottom:6px;
      }
      #hex-edit-panel .he-rg-filter-btn {
        background:#1a1408; color:#a89066; border:1px solid #5a3d0a;
        padding:3px 4px; font-size:9px; font-family:inherit; cursor:pointer;
        border-radius:2px; letter-spacing:.04em; text-transform:uppercase;
      }
      #hex-edit-panel .he-rg-filter-btn:hover { border-color:#c8941a; color:#e8b840; }
      #hex-edit-panel .he-rg-filter-btn.active {
        background:rgba(200,148,26,.22); color:#ffeebb; border-color:#c8941a;
      }
      #hex-edit-panel .he-rg-modes {
        display:grid; grid-template-columns:1fr 1fr 1fr; gap:4px;
        margin:6px 0 4px;
      }
      #hex-edit-panel .he-rg-mode {
        background:#1a1408; color:#c8a96e; border:1px solid #5a3d0a;
        padding:4px 6px; font-size:10px; font-family:inherit; cursor:pointer;
        border-radius:2px; letter-spacing:.04em;
      }
      #hex-edit-panel .he-rg-mode:hover { border-color:#c8941a; color:#e8b840; }
      #hex-edit-panel .he-rg-mode.active {
        background:rgba(200,148,26,.22); color:#ffeebb; border-color:#c8941a;
      }
      #hex-edit-panel .he-rg-form {
        margin:6px 0; padding:6px; background:rgba(20,14,6,.6);
        border:1px solid #5a3d0a; border-radius:2px;
      }
      #hex-edit-panel .he-rg-newctl {
        display:grid; grid-template-columns:36px 1fr; gap:4px;
        margin-top:6px; align-items:center;
      }
      #hex-edit-panel .he-rg-newctl-cat {
        grid-template-columns:1fr 1fr;
      }
      #hex-edit-panel .he-rg-newctl-cat select {
        font-size:10px; padding:2px 4px; height:24px;
      }
      #hex-edit-panel .he-rg-color {
        padding:0; height:24px; cursor:pointer; border:1px solid #5a3d0a;
        background:none;
      }
      #hex-edit-panel .he-rg-kind {
        font-size:10px; padding:2px 4px; height:24px;
      }
      #hex-edit-panel .he-rg-form-btns {
        display:grid; grid-template-columns:1fr 1fr; gap:4px; margin-top:6px;
      }
      #hex-edit-panel .he-rg-form-btns .he-btn { font-size:10px; padding:4px 6px; }
      #hex-edit-panel .he-btn[disabled] {
        opacity:.4; cursor:not-allowed; color:#5a3d0a;
      }
      #hex-edit-panel .he-rg-traceaux {
        display:grid; grid-template-columns:1fr 1fr 1fr; gap:4px;
        margin-bottom:6px;
      }
      #hex-edit-panel .he-rg-traceaux .he-btn { font-size:10px; padding:3px 4px; }
      /* Paths tab — river/road/bridge editor */
      #hex-edit-panel .he-pf-modes {
        display:grid; grid-template-columns:1fr 1fr 1fr; gap:4px;
        margin-bottom:6px;
      }
      #hex-edit-panel .he-pf-mode {
        background:#1a1408; color:#c8a96e; border:1px solid #5a3d0a;
        padding:4px 6px; font-size:10px; font-family:inherit; cursor:pointer;
        border-radius:2px; letter-spacing:.04em;
      }
      #hex-edit-panel .he-pf-mode:hover:not([disabled]) { border-color:#c8941a; color:#e8b840; }
      #hex-edit-panel .he-pf-mode.active {
        background:rgba(200,148,26,.22); color:#ffeebb; border-color:#c8941a;
      }
      #hex-edit-panel .he-pf-meta {
        margin:4px 0 6px; font-size:10px; color:#a89066; font-style:italic;
      }
      #hex-edit-panel .he-pf-banner {
        margin:4px 0 6px; padding:6px 8px;
        background:rgba(140, 90, 30, 0.18);
        border:1px solid #8b5a1a;
        border-left:3px solid #c8941a;
        border-radius:2px;
        font-size:10px; color:#d4b070;
      }
      #hex-edit-panel .he-pf-banner-title {
        font-weight:600; color:#e8c080; margin-bottom:3px;
      }
      #hex-edit-panel .he-pf-banner-parents {
        margin-top:4px; display:flex; flex-wrap:wrap; gap:3px;
      }
      #hex-edit-panel .he-pf-banner-btn {
        background:rgba(40,28,12,0.8);
        color:#e8c080;
        border:1px solid #8b5a1a;
        padding:2px 6px;
        font-size:10px;
        cursor:pointer;
        font-family:inherit;
      }
      #hex-edit-panel .he-pf-banner-btn:hover {
        background:rgba(60,40,16,0.9);
        border-color:#c8941a;
      }
      #hex-edit-panel .he-pf-cross-meta-notes {
        margin-top:2px; font-size:10px; color:#c8a96e; font-style:normal;
        white-space:pre-wrap; line-height:1.35;
      }
      #hex-edit-panel textarea.he-pf-cross-form-notes {
        margin-top:4px; resize:vertical; min-height:48px; font-family:inherit;
      }
      #hex-edit-panel .he-pf-actrow,
      #hex-edit-panel .he-pf-form-btns {
        display:grid; grid-template-columns:1fr 1fr 1fr; gap:4px;
      }
      #hex-edit-panel .he-pf-form-btns { grid-template-columns:1fr 1fr; margin-top:6px; }
      #hex-edit-panel .he-pf-actrow .he-btn,
      #hex-edit-panel .he-pf-form-btns .he-btn { font-size:10px; padding:4px 6px; }
      /* Rivers actions: 3-col grid; +New River spans full width on top
         row, then Edit Trace / Edit Meta / Delete share the bottom row. */
      #hex-edit-panel .he-pf-hint { font-size:11px; color:#9a8660; line-height:1.35; margin:4px 0; }
      #hex-edit-panel .he-pf-actrow + .he-pf-actrow { margin-top:4px; }
      #hex-edit-panel .he-pf-actrow-4 { grid-template-columns:1fr 1fr 1fr; }
      #hex-edit-panel .he-pf-act-wide { grid-column:1 / -1; }
      #hex-edit-panel .he-pf-form {
        margin:6px 0; padding:6px; background:rgba(20,14,6,.6);
        border:1px solid #5a3d0a; border-radius:2px;
      }
      #hex-edit-panel .he-pf-formrow {
        display:grid; grid-template-columns:1fr 60px; gap:4px; margin-top:6px;
      }
      #hex-edit-panel .he-pf-formrow-1 { grid-template-columns:1fr; }
      #hex-edit-panel .he-pf-formrow select,
      #hex-edit-panel .he-pf-formrow input { font-size:10px; padding:2px 4px; height:24px; }
      #hex-edit-panel .he-pf-trace {
        margin:6px 0; padding:6px; background:rgba(20,14,6,.6);
        border:1px solid #5a3d0a; border-radius:2px;
      }
      #hex-edit-panel .he-pf-tracehdr {
        font-size:11px; color:#ffeebb; font-weight:600; letter-spacing:.04em;
        margin-bottom:4px;
      }
      #hex-edit-panel .he-pf-tracebtns {
        display:grid; grid-template-columns:1fr 1fr 1fr; gap:4px; margin-top:6px;
      }
      #hex-edit-panel .he-pf-tracebtns .he-btn { font-size:10px; padding:4px 6px; }
      #hex-edit-panel .he-pf-toggle {
        display:flex; align-items:center; gap:6px; margin:6px 0;
        font-size:10px; color:#c8a96e; cursor:pointer; user-select:none;
      }
      #hex-edit-panel .he-pf-toggle:hover { color:#e8b840; }
      #hex-edit-panel .he-pf-toggle input { cursor:pointer; }
      #he-tools { display:none; }
      body.he-editing #he-tools {
        display:flex; flex-direction:column; position:fixed; top:calc(var(--gcc-bar-h) + 56px); left:10px;
        z-index:2001; box-sizing:border-box; overscroll-behavior:contain; padding:4px; gap:2px; background:#201910f7; border:1px solid #99713b;
        border-radius:8px; box-shadow:0 4px 16px #0005; max-height:calc(100dvh - var(--gcc-bar-h) - 82px); overflow:auto;
      }
      #he-tools button { display:grid; place-items:center; gap:3px; width:60px; min-height:48px; font:600 11px system-ui;
        cursor:pointer; border:1px solid transparent; color:#e7dbc2; border-radius:4px; background:none; position:relative; }
      body.he-editing #gh-sky { left:105px; max-width:calc(100vw - 115px); }
      #he-tools .he-grip { position:sticky; top:-4px; z-index:1; display:flex; flex:none; background:#392c1a; color:#ebc583; border-radius:4px; }
      #he-tools .he-grip span { flex:1; text-align:center; font:21px/32px system-ui; cursor:grab; touch-action:none; user-select:none; }
      #he-tools .he-grip span.dragging { cursor:grabbing; }
      #he-tools .he-grip button { width:28px; min-height:28px; padding:0; font-size:18px; }
      #he-tools button:hover,#hex-edit-panel .he-scale button:hover { border-color:#d0a969; }
      #he-tools button.local-only:after { content:'3'; position:absolute; right:4px; top:2px; font-size:10px; color:#e0b25f; }
      #he-tools svg { width:21px; height:21px; fill:none; stroke:currentColor; stroke-width:1.7; stroke-linecap:round; stroke-linejoin:round; }
      #hex-edit-panel, #hex-edit-panel.he-subhex {
        top:calc(var(--gcc-bar-h) + 56px); right:10px; bottom:auto; width:min(308px,calc(100vw - 98px)); height:min(540px,calc(100dvh - var(--gcc-bar-h) - 75px));
        max-height:calc(100dvh - var(--gcc-bar-h) - 74px); border:1px solid #99713b; border-radius:8px; resize:vertical;
        box-sizing:border-box; background:#1d170ff7; box-shadow:0 5px 20px #0005;
      }
      #hex-edit-panel .he-hdr { padding:8px; gap:3px; flex-wrap:wrap; font:600 14px system-ui; }
      #hex-edit-panel .he-hist-btn { font:12px system-ui; padding:4px; }
      #hex-edit-panel .he-collapse { display:inline-block; }
      #hex-edit-panel.he-collapsed, #hex-edit-panel.he-subhex.he-collapsed { height:auto !important; min-height:0 !important; resize:none; }
      #hex-edit-panel.he-collapsed > :not(.he-hdr) { display:none !important; }
      #hex-edit-panel .he-scale, #hex-edit-panel.he-subhex .he-scale { display:flex; gap:3px; padding:7px; }
      #hex-edit-panel .he-scale button { flex:1; border-radius:4px; padding:6px; background:#342a1c; border:1px solid #59442a; color:#e4d6b9; font:600 12px system-ui; cursor:pointer; }
      #he-tools button[aria-pressed=true], #hex-edit-panel .he-scale button[aria-pressed=true] { color:#211809; background:#e2b861; }
      #he-pane-unified { font:13px/1.4 system-ui; color:#e3d5b6; }
      #he-pane-unified .up-actions {display:flex; gap:4px}
      #he-pane-unified :is(button,input,select) {font:inherit; color:inherit; background:#30261b; border:1px solid #705837; border-radius:4px; padding:6px; min-width:0}
      #he-pane-unified :is(button,input) {flex:1; cursor:pointer}
      #he-pane-unified input {cursor:text}
      #he-pane-unified .up-list button {display:flex; width:100%; align-items:center; justify-content:space-between; gap:6px; text-align:left; overflow-wrap:anywhere; border-width:0 0 1px; border-radius:0}
      #he-pane-unified small {white-space:nowrap; color:#dbbc86}
      #he-pane-unified button:is(:hover,[aria-current=true]) {background:#594226; color:white}
      #hex-edit-panel #he-pane-inspect, #hex-edit-panel .hs-welcome { font:14px/1.5 system-ui; padding:14px; color:#e3d5b6; }
      #he-pane-inspect b,#hex-edit-panel .hs-welcome b { color:#f1ca80; }
      #he-pane-inspect div { display:flex; justify-content:space-between; gap:10px; padding:8px 0; border-bottom:1px solid #58452c; text-align:right; }
      #he-pane-inspect div span { color:#bca681; }
      #he-pane-inspect button { margin-top:10px; width:100%; }
      body.he-editing #hex-svg .he-picked { stroke:#ffe190 !important; stroke-width:2px !important; fill:#dfb054 !important; fill-opacity:.3 !important; }
      #hex-edit-panel #he-find {flex:0 0 auto;color:#ffda88}
      #he-finder:not([hidden]) {position:absolute;inset:0;z-index:100;background:#21190f;padding:12px;display:flex;flex-direction:column;gap:8px;font:14px system-ui}
      #he-finder > div:first-child {display:flex;gap:5px}
      #he-finder :is(input,button){font:inherit;padding:8px;color:#f4e4b8;background:#342a1c;border:1px solid #846838;border-radius:4px}
      #he-finder input {min-width:0;flex:1}
      #he-finder small {display:block;color:#d6be94;font-size:12px}
      #he-finder .he-results {overflow:auto;overscroll-behavior:contain}
      #he-finder .he-results button {width:100%;text-align:left;cursor:pointer;margin-bottom:4px;overflow-wrap:anywhere}
      #he-finder button:is(:focus-visible,:hover){background:#554126}
      #he-detail .hs-cellcard {font:14px/1.4 system-ui;overflow-wrap:anywhere}
      #he-detail .hs-cellcard .hs-btn {font:600 13px system-ui;padding:8px}
      #he-detail .hs-cellcard :is([data-move-site],[data-confirm-move]){color:#241a0a;background:#e4b75f}
      #he-detail .hs-preview {background:#392d1c;padding:9px;border-left:3px solid #e4b75f;color:#ffe3a8}
      #hex-edit-panel :is(.m3-world,.m3-brush,.m3-trace,.m3-new){font:13px/1.4 system-ui;color:#eddcbb}
      #hex-edit-panel .m3-world{position:sticky;top:-10px;z-index:1;display:flex;gap:8px;align-items:center;background:#2d2518;padding:8px;margin:-10px -10px 8px}
      #hex-edit-panel :is(.m3-trace,.m3-brush){display:grid;gap:6px}
      #hex-edit-panel :is(.m3-trace,.m3-brush) b{font-size:15px;color:#f8d58b;overflow-wrap:anywhere}
      #hex-edit-panel :is(.m3-new,.m3-brush,.m3-trace) .hs-btn{padding:6px 4px;flex:1;font:600 12px system-ui}
      #hex-edit-panel :is(.m3-brush,.m3-trace) .hs-btn.on,#hex-edit-panel #he-sample[aria-pressed=true]{background:#edc16c;color:#241807}
      #hex-edit-panel .m3-trace .hs-btn:disabled{opacity:.52;cursor:default}
      #hex-edit-panel .hs-acts.m3-new{position:static}
      #hex-edit-panel .hs-card.hs-pin:not(.m3-brush){position:static}
      #hex-edit-panel .m3-trace input{font:14px system-ui;padding:7px}
      #hex-edit-panel [data-trace-error]:empty{display:none}
      #hex-edit-panel [data-trace-error]{color:#ffcd98}
      #hex-edit-panel .m4{display:flex;flex-direction:column;gap:8px;font:14px/1.4 system-ui;color:#f4dfbb;overflow-wrap:anywhere}
      #hex-edit-panel .m4 :is(button,input,select,textarea){background:#302519;color:inherit;border:1px solid #85683c;border-radius:5px;padding:7px;box-sizing:border-box;min-width:0;font:13px system-ui}
      #hex-edit-panel .m4 :is(input:not([type=checkbox]),select,textarea){width:100%;background:#170f09}
      #hex-edit-panel .m4 button{cursor:pointer;flex:1}
      #hex-edit-panel .m4 button:hover{border-color:#f7cf84}
      #hex-edit-panel .m4 button:disabled{opacity:.5;cursor:default}
      #hex-edit-panel .m4 button:is(.primary,[aria-pressed=true]){background:#edc16c;color:#241807;font-weight:600}
      #hex-edit-panel .m4 button.danger{color:#ffb9ac}
      #hex-edit-panel .m4 small{color:#dbc399;font-size:12px}
      #hex-edit-panel .m4 small:empty{display:none}
      #hex-edit-panel .m4 .m4-list button{display:flex;justify-content:space-between;text-align:left;gap:6px;width:100%;margin:3px 0}
      #hex-edit-panel .m4 .m4-list small{color:inherit;opacity:.86}
      #hex-edit-panel .m4-check{display:flex;align-items:center;gap:6px;cursor:pointer}
      #he-detail:empty { display:none; }
      #hex-edit-panel #he-detail:not(:empty) { overflow:auto; min-height:0; flex:1; }
      #hex-edit-panel #he-detail:not(:empty) ~ .he-sub { display:none; }
      #he-detail .hs-cellcard { position:static; width:auto; max-height:none; border:0; background:none; padding:12px; }
      #he-detail .hs-card-title { cursor:default; }
      #he-detail .hs-kv { border-bottom:1px solid #56452f; padding:6px 0; }
      #he-detail textarea,#he-detail input,#he-detail select { box-sizing:border-box; width:100%; }
      #hex-edit-panel .hs-body > * { flex-shrink:0; }
      #hex-edit-panel .he-pane, #hex-edit-panel .hs-body, #he-detail { scrollbar-width:thin; scrollbar-color:#846838 #21190f; }
      @media(max-height:555px){ #he-tools button { min-height:34px; } #he-tools svg { height:14px; } }
      body.he-pathing #map-wrap { cursor:crosshair !important; }
      body.he-editing #map-wrap { cursor:crosshair !important; }
      body.he-painting #map-wrap { cursor:cell !important; }
      #btn-hex-edit.active { background:rgba(200,148,26,.28); color:#ffeebb; border-color:#c8941a; }
    `;
    document.head.appendChild(s);
  }

  function setActiveTab(id){
    if(state.sampling)setPaintTerrain(state.paintTerrain);
    const prev = state.activeTab;
    state.activeTab = id;
    if (!state.panelEl) return;
    state.panelEl.querySelectorAll('.he-pane').forEach(p =>
      p.classList.toggle('active', p.id === `he-pane-${id}`));
    ['landmarks', 'paint', 'outline', 'draw'].forEach(t => document.body.classList.toggle('he-tab-' + t, t === id && !(state.panelEl && state.panelEl.classList.contains('he-subhex'))));
    setTimeout(pfHighlight, 0);
    // Region overlay: paint when entering, restore terrain when leaving.
    if (id === 'outline' && prev !== 'outline'){
      redrawAllRegionOverlay();
      if (state.rgTrace.length) drawTraceOverlay();
    } else if (prev === 'outline' && id !== 'outline'){
      restoreTerrainOverlay();
      clearTraceOverlay();
    }
    // Paths tab: refresh selector on enter; cancel trace + crossing on leave.
    if (id === 'draw' && prev !== 'draw'){
      refreshPfSelect();
      refreshPfStats();
      document.body.classList.add('he-pathing');
    } else if (prev === 'draw' && id !== 'draw'){
      // Keep unfinished world lines in memory when switching tools or zooming.
      if (state.pfTrace) pendingTrace=state.pfTrace;
      pfCancelTrace();
      pfCancelCrossing();
      setPfFormVisible(false);
      setPfMetaFormVisible(false);
      setPfRoadFormVisible(false);
      setPfRoadMetaFormVisible(false);
      document.body.classList.remove('he-pathing');
    }
  }

  // ── Landmarks tab ─────────────────────────────────────────────────────────
  // Rebuilds the <select>'s options. Optional filter string hides names
  // that don't contain it (case-insensitive substring) — called on every
  // keystroke from #he-filter. Current state.selectedName is preserved
  // even if filtered out; clearing the filter restores the full list.
  function refreshSelect(filter){
    const sel = state.panelEl.querySelector('#he-select');
    const names = GCCLandmarks.allNames();
    const unplaced = new Set(GCCLandmarks.unplacedPending().map(p => p.name));
    const overridden = new Set(Object.keys(GCCLandmarks.exportOverrides()));
    const deleted = GCCLandmarks.deletedNames ? GCCLandmarks.deletedNames() : [];
    const f = (filter || '').trim().toLowerCase();
    const visible = f ? names.filter(n => n.toLowerCase().includes(f)) : names;
    sel.innerHTML =
      '<option value="">— choose —</option>' +
      visible.map(n => {
        let tag = '';
        if (unplaced.has(n)) tag = ' ◇';
        else if (overridden.has(n)) tag = ' ●';
        return `<option value="${n}">${n}${tag}</option>`;
      }).join('') +
      (f ? '' : '<option value="__new__">+ New landmark…</option>') +
      (deleted.length ? '<optgroup label="Deleted — choose to restore">' + deleted.filter(n => !f || n.toLowerCase().includes(f))
        .map(n => `<option value="__restore__${n}">${n}</option>`).join('') + '</optgroup>' : '');
    sel.value = state.selectedName || '';
  }

  function onSelect(e){
    const v = e.target.value;
    const newBlock = state.panelEl.querySelector('#he-new');
    const idInput  = state.panelEl.querySelector('#he-canon-id');
    const idHint   = state.panelEl.querySelector('#he-id-hint');
    const waterCb   = state.panelEl.querySelector('#he-on-water');
    const waterHint = state.panelEl.querySelector('#he-water-hint');
    const descEl    = state.panelEl.querySelector('#he-desc');
    const descHint  = state.panelEl.querySelector('#he-desc-hint');
    // Small helper — fills an LGG input from a source object, tolerating
    // missing keys (bare landmarks just show empty fields).
    const fillLgg = src => {
      LGG_FIELDS.forEach(({id, key}) => {
        const el = state.panelEl.querySelector('#' + id);
        if (el) el.value = (src && src[key] != null) ? src[key] : '';
      });
    };
    if (typeof v === 'string' && v.indexOf('__restore__') === 0){
      const name = v.slice(11);
      if (window.GCCMapLayers && GCCMapLayers.label) GCCMapLayers.label(`Restore ${name}`);
      GCCLandmarks.restoreLandmark(name);
      showToast(`Restored ${name}`);
      state.newMode = false;
      state.selectedName = name;
      refreshSelect();
      redrawOverlay();
      onSelect({ target: { value: name } });
      return;
    }
    if (v === '__new__'){
      state.newMode = true;
      state.selectedName = null;
      newBlock.style.display = 'block';
      idInput.value = '';
      idHint.textContent = 'New landmarks get their ID from the hex you click.';
      waterCb.checked = !!state.newFields.onWater;
      waterHint.textContent = 'applied on place';
      descEl.value = state.newFields.desc || '';
      descHint.textContent = 'saved on place';
      fillLgg(state.newFields);
      setLggHint('saved on place');
      setStatus('Fill in name + kind, then click a hex.', false);
    } else if (v){
      state.newMode = false;
      state.selectedName = v;
      newBlock.style.display = 'none';
      const existing = GCCLandmarks.getByName(v);
      idInput.value = (existing && existing.id) ? existing.id : '';
      idHint.textContent = existing && existing.id
        ? 'Type the canonical ID and press Enter (or Set) to override.'
        : 'No ID yet — type the canonical ID or click a hex.';
      waterCb.checked = !!(existing && existing.onWater);
      waterHint.textContent = existing && existing.id ? 'toggle to apply' : 'place landmark first';
      descEl.value = (existing && existing.desc) || '';
      descHint.textContent = existing && existing.id ? 'edit, then click out to save' : 'place landmark first';
      fillLgg(existing);
      setLggHint(existing && existing.id ? 'edit, then click out to save' : 'place landmark first');
      const idLabel = existing && existing.id ? ` (currently ${existing.id})` : ' (unplaced)';
      setStatus(`Armed: ${v}${idLabel}. Click a hex, or type an ID above.`, true);
    } else {
      state.newMode = false;
      state.selectedName = null;
      newBlock.style.display = 'none';
      idInput.value = '';
      idHint.textContent = 'Select a landmark first.';
      waterCb.checked = false;
      waterHint.textContent = '—';
      descEl.value = '';
      descHint.textContent = '—';
      fillLgg({});
      setLggHint('—');
      setStatus('Pick a landmark, then click a hex.', false);
    }
  }

  // On-water toggle: for new-mode, capture the flag for use at placement.
  // For an existing landmark already assigned to a hex, apply immediately
  // via setOverride + redraw so the ≈ overlay updates without a re-click.
  function onWaterToggle(e){
    const checked = !!e.target.checked;
    const waterHint = state.panelEl.querySelector('#he-water-hint');
    if (state.newMode){
      state.newFields.onWater = checked;
      waterHint.textContent = checked ? 'will be on water' : 'applied on place';
      return;
    }
    const name = state.selectedName;
    if (!name){ e.target.checked = false; return; }
    const existing = GCCLandmarks.getByName(name) || {};
    if (!existing.id){
      e.target.checked = !!existing.onWater;
      waterHint.textContent = 'place landmark first';
      return;
    }
    const payload = {
      name,
      id:      existing.id,
      kind:    existing.kind || 'city',
      region:  existing.region,
      notes:   existing.notes,
      onWater: checked,
      isPort:  !!existing.isPort,  // preserve reserved flag (seaport)
    };
    if (existing.symbolPixel) payload.symbolPixel = existing.symbolPixel;
    const ok = GCCLandmarks.setOverride(payload);
    LOG('onWater toggle →', { name, onWater: checked, ok });
    if (ok){
      waterHint.textContent = checked ? '✓ on water' : '✓ not on water';
      showToast(`${name} ${checked ? 'is now on water ≈' : 'is no longer on water'}`);
      redrawOverlay();
    } else {
      e.target.checked = !checked;
      waterHint.textContent = 'failed';
    }
  }

  // Description blur: for new-mode, state.newFields already holds current
  // value (via input handler) — nothing to persist until placement. For an
  // existing placed landmark, write all editor fields (desc + LGG header)
  // to the override in one setOverride call via persistLandmarkFields.
  function onDescBlur(e){
    if (state.newMode) return;
    const hint = state.panelEl.querySelector('#he-desc-hint');
    const ok = persistLandmarkFields();
    if (ok === null){ hint.textContent = 'place landmark first'; return; }
    if (ok === 'nochange'){ hint.textContent = e.currentTarget.value ? 'saved' : 'optional'; return; }
    hint.textContent = ok ? (e.currentTarget.value ? '✓ saved' : '✓ cleared') : 'save failed';
  }

  // LGG header blur: same unified save path. One hint span covers the
  // whole block since users can't tell which field's blur fired.
  function onLggFieldBlur(){
    if (state.newMode) return;
    const ok = persistLandmarkFields();
    if (ok === null){ setLggHint('place landmark first'); return; }
    if (ok === 'nochange'){ setLggHint('saved'); return; }
    setLggHint(ok ? '✓ saved' : 'save failed');
  }

  function setLggHint(msg){
    const h = state.panelEl.querySelector('#he-lgg-hint');
    if (h) h.textContent = msg;
  }

  // Parse LGG button: reads the Description textarea, runs parseLggHeader,
  // and splits the header fields out into the structured LGG inputs. The
  // description is replaced with just the prose. If the parser returns
  // null (no recognizable LGG markers) the current state is untouched and
  // the hint tells the user why — safer than silently doing nothing.
  // For new-mode: populates state.newFields + DOM; applied on placement.
  // For existing placed landmarks: calls persistLandmarkFields() to write
  // all seven LGG fields + desc in a single setOverride.
  function onParseLggClick(){
    const descEl = state.panelEl.querySelector('#he-desc');
    const hint   = state.panelEl.querySelector('#he-desc-hint');
    const raw    = descEl.value;
    if (!raw.trim()){
      hint.textContent = 'paste LGG text first';
      return;
    }
    const parsed = parseLggHeader(raw);
    if (!parsed){
      hint.textContent = 'no LGG header found';
      showToast('Parse LGG: no ruler / population / density / resources lines detected.');
      return;
    }
    // Populate the seven structured inputs. Only overwrite when the parser
    // found a value — a partial paste (e.g. just "Resources: gold") updates
    // one field without wiping the others.
    LGG_FIELDS.forEach(({id, key}) => {
      const el = state.panelEl.querySelector('#' + id);
      if (!el) return;
      if (parsed[key] !== '' && parsed[key] !== undefined){
        el.value = parsed[key];
      }
    });
    // Replace desc with just the prose
    descEl.value = parsed.desc;

    const populated = LGG_FIELDS.filter(({key}) => parsed[key] !== '' && parsed[key] !== undefined).length;
    if (state.newMode){
      // Capture everything into state.newFields — applied on placement
      LGG_FIELDS.forEach(({id, key, numeric}) => {
        const el = state.panelEl.querySelector('#' + id);
        if (el) state.newFields[key] = numeric ? (el.value.replace(/[^0-9]/g,'') || '') : el.value;
      });
      state.newFields.desc = parsed.desc;
      setLggHint('saved on place');
      hint.textContent = 'saved on place';
    } else {
      const ok = persistLandmarkFields();
      setLggHint(ok === true ? '✓ saved' : ok === 'nochange' ? 'saved' : ok === null ? 'place landmark first' : 'save failed');
      if (ok === true) hint.textContent = '✓ saved';
      else if (ok === null) hint.textContent = 'place landmark first';
    }
    showToast(`Parsed ${populated} LGG field${populated === 1 ? '' : 's'}.`);
    LOG('parseLgg →', { populated, newMode: state.newMode, descLen: parsed.desc.length });
  }

  // Unified save for existing-mode landmark editing. Reads every editor
  // field and writes a single setOverride. Returns:
  //   true         — saved with changes
  //   'nochange'   — nothing differed from existing, skip save
  //   null         — no selection, or landmark not placed yet
  //   false        — setOverride failed
  // Called from onDescBlur and onLggFieldBlur so one user blur persists
  // the whole editor state, and hints can report meaningful status.
  function persistLandmarkFields(){
    const name = state.selectedName;
    if (!name) return null;
    const existing = GCCLandmarks.getByName(name) || {};
    if (!existing.id) return null;

    const getVal = id => {
      const el = state.panelEl.querySelector('#' + id);
      return el ? el.value : '';
    };
    const parseNum = v => {
      const n = parseInt(String(v).replace(/[^0-9]/g,''), 10);
      return isNaN(n) || n <= 0 ? '' : n;
    };

    // Collect current editor state
    const current = {
      desc:       getVal('he-desc'),
      rulerName:  getVal('he-ruler-name'),
      rulerTitle: getVal('he-ruler-title'),
      pop:        parseNum(getVal('he-pop')),
      popTotal:   parseNum(getVal('he-pop-total')),
      demihumans: getVal('he-demihumans'),
      humanoids:  getVal('he-humanoids'),
      resources:  getVal('he-resources'),
    };

    // Change detection — every tracked field must match existing
    const unchanged = Object.keys(current).every(k => {
      const cur = current[k] === '' ? undefined : current[k];
      const exi = existing[k] === '' ? undefined : existing[k];
      return (cur || '') === (exi || '') || (cur === undefined && exi === undefined);
    });
    if (unchanged) return 'nochange';

    const payload = Object.assign({
      name,
      id:      existing.id,
      kind:    existing.kind || 'city',
      region:  existing.region,
      notes:   existing.notes,
      onWater: !!existing.onWater,
      isPort:  !!existing.isPort,
    }, current);
    if (existing.symbolPixel) payload.symbolPixel = existing.symbolPixel;

    const ok = GCCLandmarks.setOverride(payload);
    LOG('landmark fields saved →', { name, ok, fields: Object.keys(current).filter(k => current[k]) });
    return ok;
  }

  function onSetCanonicalId(){
    const idInput = state.panelEl.querySelector('#he-canon-id');
    const idHint  = state.panelEl.querySelector('#he-id-hint');
    if (!state.selectedName){
      idHint.textContent = 'Pick a landmark first (Canonical ID override needs a name).';
      return;
    }
    const raw = (idInput.value || '').trim().toUpperCase();
    if (!raw){
      idHint.textContent = 'Type a hex ID like D4-86.';
      return;
    }
    const parsed = (typeof darleneToInternal === 'function') ? darleneToInternal(raw) : null;
    if (!parsed){
      idHint.textContent = `"${raw}" is not a valid hex ID.`;
      return;
    }
    const name = state.selectedName;
    const normalized = (typeof hexIdStr === 'function')
      ? hexIdStr(parsed.col, parsed.row)
      : raw;

    const existing = GCCLandmarks.getByName(name) || {};
    const payload = {
      name,
      id:         normalized,
      kind:       existing.kind   || 'city',
      region:     existing.region,
      notes:      existing.notes,
      desc:       existing.desc || '',
      rulerName:  existing.rulerName  || '',
      rulerTitle: existing.rulerTitle || '',
      pop:        existing.pop,
      popTotal:   existing.popTotal,
      demihumans: existing.demihumans || '',
      humanoids:  existing.humanoids  || '',
      resources:  existing.resources  || '',
      onWater:    !!existing.onWater,
      isPort:     !!existing.isPort,
    };
    if (existing.symbolPixel) payload.symbolPixel = existing.symbolPixel;
    const ok = GCCLandmarks.setOverride(payload);
    LOG('canonical ID set →', { name, id: normalized, ok });
    if (ok){
      idHint.textContent = `✓ ${name} → ${normalized}`;
      showToast(`${name} → ${normalized} [CANON]`);
      refreshSelect();
      redrawOverlay();
    } else {
      idHint.textContent = 'Failed to update override.';
    }
  }

  function setStatus(msg, armed){
    const el = state.panelEl.querySelector('#he-status');
    el.textContent = msg;
    el.classList.toggle('armed', !!armed);
  }

  // ── Map click routing ────────────────────────────────────────────────────
  function onMapClick(ev){
    if (!state.active || ev.target.closest('.hs-cellcard')) return;
    LOG('click received at', ev.clientX, ev.clientY, 'tab=', state.activeTab);
    // Suppress map's bubble-phase click unconditionally while editor is
    // open — keeps side-panel/move-dialog from firing regardless of tab.
    // stopImmediate also blocks co-registered listeners on the same target.
    ev.stopPropagation();
    ev.stopImmediatePropagation();
    ev.preventDefault();

    if (state.activeTab === 'unified') return pickWorldPath(ev);
    if (state.activeTab === 'inspect'){
      const m=screenToMap(ev.clientX,ev.clientY);
      inspectHex(mapToHex(m.x,m.y));
    } else if (state.activeTab === 'landmarks'){
      onLandmarksClick(ev);
    } else if (state.activeTab === 'outline'){
      onOutlineClick(ev);
    } else if (state.activeTab === 'draw'){
      onPathsClick(ev);
    }
    // Paint / Draw: no-op for click — Paint uses mousedown/move/up.
  }

  function onLandmarksClick(ev){
    if (typeof screenToMap !== 'function' || typeof mapToHex !== 'function'){
      LOG('✗ screenToMap or mapToHex not a function');
      setStatus('Map coord helpers not available yet.', false); return;
    }
    const m = screenToMap(ev.clientX, ev.clientY);
    if (!m) return;
    const hit = mapToHex(m.x, m.y);
    if (!hit){ setStatus('Click was outside the hex grid.', false); return; }

    let name, kind, region, notes, desc, onWater, isPort, lgg;
    if (state.newMode){
      name = (state.newFields.name || '').trim();
      if (!name){ setStatus('Enter a name first.', false); return; }
      kind = state.newFields.kind || 'city';
      region = state.newFields.region || '';
      desc = state.newFields.desc || undefined;
      onWater = state.newFields.onWater ? true : undefined;
      isPort = undefined;  // reserved: voyage sim owns this later
      lgg = {
        rulerName:  state.newFields.rulerName  || undefined,
        rulerTitle: state.newFields.rulerTitle || undefined,
        pop:        state.newFields.pop        || undefined,
        popTotal:   state.newFields.popTotal   || undefined,
        demihumans: state.newFields.demihumans || undefined,
        humanoids:  state.newFields.humanoids  || undefined,
        resources:  state.newFields.resources  || undefined,
      };
    } else if (state.selectedName){
      name = state.selectedName;
      const existing = GCCLandmarks.getByName(name) || {};
      kind = existing.kind || 'city';
      region = existing.region;
      notes = existing.notes;
      desc = existing.desc || '';
      // On-water is governed by the checkbox (onWaterToggle). Preserve
      // both flags on re-placement so dragging to a new hex doesn't lose them.
      onWater = !!existing.onWater;
      isPort  = !!existing.isPort;
      lgg = {
        rulerName:  existing.rulerName  || '',
        rulerTitle: existing.rulerTitle || '',
        pop:        existing.pop,
        popTotal:   existing.popTotal,
        demihumans: existing.demihumans || '',
        humanoids:  existing.humanoids  || '',
        resources:  existing.resources  || '',
      };
    } else {
      setStatus('Pick a landmark first.', false);
      return;
    }

    const id = hexIdStr(hit.col, hit.row);
    const payload = Object.assign({ name, id, kind, region, notes, desc, onWater, isPort }, lgg);
    payload.symbolPixel = { mx: m.x, my: m.y };
    const SD = window.GCCSubhexData, was = GCCLandmarks.getByName(name);
    const hadPin = !!(was && was.id && was.id !== id && SD && SD.findCellPinnedToLandmark && SD.findCellPinnedToLandmark(was.id));
    if (hadPin){ try { SD.unpinLandmark(was.id); } catch(e){} }
    const ok = GCCLandmarks.setOverride(payload);
    if (ok && SD && SD.svgToAxial && SD.pinLandmarkToCell){
      try {
        const a = SD.svgToAxial(m.x, m.y), cur = SD.peekOverride ? SD.peekOverride(a.Q, a.R) : null;
        if (hadPin || (!SD.findCellPinnedToLandmark(id) && !(cur && cur.feature && cur.feature.kind))) SD.pinLandmarkToCell(a.Q, a.R, id);
      } catch(e){}
    }
    LOG('setOverride →', { name, id, kind, ok, pixel: { mx: m.x, my: m.y } });
    showToast(`${name} → ${id}`);
    setStatus(`Placed: ${name} at ${id}. Pick next.`, false);

    if (state.newMode){
      state.panelEl.querySelector('#he-new-name').value = '';
      state.panelEl.querySelector('#he-new-region').value = '';
      state.panelEl.querySelector('#he-new-kind').value = 'city';
      state.panelEl.querySelector('#he-on-water').checked = false;
      state.panelEl.querySelector('#he-desc').value = '';
      LGG_FIELDS.forEach(({id, key}) => {
        const el = state.panelEl.querySelector('#' + id);
        if (el) el.value = '';
        state.newFields[key] = '';
      });
      state.newFields.name = '';
      state.newFields.region = '';
      state.newFields.kind = 'city';
      state.newFields.onWater = false;
      state.newFields.desc = '';
    }
    state.selectedName = null;
    refreshSelect();
    redrawOverlay();
  }

  // ── Landmark actions ─────────────────────────────────────────────────────
  // Keep the whole panel inside the window: its height is cut to the room below its top edge (the tabs scroll
  // inside), and if that leaves too little it is moved up first.
  function fitPanel(){
    const p = state.panelEl;
    if (!p || p.style.display === 'none' || p.classList.contains('he-collapsed')) return;
    const vh = window.innerHeight, need = Math.min(320, vh - 16);
    let r = p.getBoundingClientRect();
    if (vh - r.top - 8 < need){ p.style.top = Math.max(8, vh - 8 - need) + 'px'; p.style.bottom = 'auto'; r = p.getBoundingClientRect(); }
    const room = Math.max(160, vh - r.top - 8);
    p.style.maxHeight = room + 'px';
    p.style.minHeight = Math.min(200, room) + 'px';
  }
  window.addEventListener('resize', () => { if (state.active){ if (state.heDrag) state.heDrag.restore(); fitPanel(); } });
  window.addEventListener('mouseup', () => { if (state.active) setTimeout(fitPanel, 0); });
  window.addEventListener('touchend', () => { if (state.active) setTimeout(fitPanel, 0); });

  function onDelete(){
    const name = state.selectedName;
    if (!name || state.newMode){ setStatus('Pick a landmark to delete first.', false); return; }
    const lm = GCCLandmarks.getByName(name);
    if (!lm){ setStatus(`${name} is not on the map.`, false); return; }
    if (!confirm(`Delete ${name}? Ctrl+Z brings it back; Publish removes it from players' maps.`)) return;
    if (window.GCCMapLayers && GCCMapLayers.label) GCCMapLayers.label(`Delete ${name}`);
    if (lm.id && window.GCCSubhexData && GCCSubhexData.unpinLandmark){ try { GCCSubhexData.unpinLandmark(lm.id); } catch(e){} }
    GCCLandmarks.removeLandmark(name);
    showToast(`Deleted ${name}`);
    setStatus(`Deleted ${name}. It is listed under Deleted in the picker if you want it back.`, false);
    state.selectedName = null;
    refreshSelect();
    redrawOverlay();
  }

  function onRemove(){
    const name = state.selectedName;
    if (!name){ setStatus('Pick an overridden landmark first.', false); return; }
    if (GCCLandmarks.removeOverride(name)){
      showToast(`Cleared override for ${name}`);
      setStatus(`Cleared ${name}. File-data hex restored (if any).`, false);
      state.selectedName = null;
      refreshSelect();
      redrawOverlay();
    } else {
      setStatus(`${name} has no override to clear.`, false);
    }
  }

  function onExport(){
    const src = GCCLandmarks.exportMergedSource();
    console.log('── gcc-landmarks.js export ──');
    console.log(src);
    navigator.clipboard && navigator.clipboard.writeText(src).then(
      () => showToast('Exported to clipboard (also in console)'),
      () => showToast('Exported to console (clipboard blocked)')
    );
  }

  function onReset(){
    if (!confirm('Clear all landmark overrides? Deleted landmarks come back too. File-data entries are not touched.')) return;
    GCCLandmarks.clearOverrides();
    showToast('All overrides cleared');
    refreshSelect();
    redrawOverlay();
  }

  // ── Paint tab ─────────────────────────────────────────────────────────────
  function setPaintTerrain(t){
    state.sampling=false;
    state.panelEl?.querySelector('#he-sample')?.setAttribute('aria-pressed','false');
    state.paintTerrain = t;
    if (!state.panelEl) return;
    state.panelEl.querySelectorAll('.he-swatch').forEach(sw =>
      sw.classList.toggle('active', sw.dataset.terrain === t));
    const label = t === '__erase'
      ? 'Erase'
      : (typeof TERRAIN !== 'undefined' && TERRAIN[t]?.label) || t;
    const el = state.panelEl.querySelector('#he-paint-status');
    if (el) el.textContent = `${label} · 30 mi · Drag to paint or Alt-click to sample.`;
  }

  function applyPaintToCell(col, row){
    const el = document.getElementById(`hex-${col}-${row}`);
    if (!el) return;
    const t = GCCTerrain.get(col, row);
    if (t && typeof TERRAIN !== 'undefined' && TERRAIN[t]?.rgb){
      el.style.setProperty('--hex-paint-rgb', TERRAIN[t].rgb);
    } else {
      el.style.removeProperty('--hex-paint-rgb');
    }
  }

  function paintAt(ev){
    if (typeof screenToMap !== 'function' || typeof mapToHex !== 'function') return;
    const m = screenToMap(ev.clientX, ev.clientY);
    if (!m) return;
    const hit = mapToHex(m.x, m.y);
    if (!hit) return;
    const here={Q:hit.col,R:hit.row-Math.floor(hit.col/2)};
    const prev=state.lastPaintKey;
    if(prev && prev.Q===here.Q && prev.R===here.R)return;
    state.lastPaintKey=here;
    const cells=prev && window.GCCSubhexPaths?GCCSubhexPaths.hexLine(prev,here).slice(1):[here];
    for(const {Q,R} of cells){
      const row=R+Math.floor(Q/2);
      if(row<0||row>=GRID_ROWS||Q<0||Q>=GRID_COLS)continue;
      if(state.paintTerrain==='__erase')GCCTerrain.clear(Q,row);
      else GCCTerrain.set(Q,row,state.paintTerrain);
      applyPaintToCell(Q,row);
    }
    updatePaintStats();
  }

  function finishStroke(){
    onPaintMouseup(); onOutlineMouseup(); onPathsMouseup();
  }
  window.addEventListener('blur',finishStroke);

  function onPaintMousedown(ev){
    if (!state.active || state.activeTab !== 'paint' || ev.target.closest('.hs-cellcard')) return;
    if (ev.button !== 0) return;
    ev.stopPropagation();
    ev.stopImmediatePropagation();
    ev.preventDefault();
    if(state.sampling||ev.altKey){
      const m=screenToMap(ev.clientX,ev.clientY),hit=m&&mapToHex(m.x,m.y);
      if(!hit)return;
      const t=getHexTerrain(hit.col,hit.row);
      if(![...state.panelEl.querySelectorAll('.he-swatch')].some(sw=>sw.dataset.terrain===t))return showToast('No world brush for this terrain.');
      setPaintTerrain(t);return;
    }
    window.GCCMapLayers?.closeStep?.();
    window.GCCMapLayers?.beginStep?.();
    state.paintDragging = true;
    state.lastPaintKey = null;
    document.body.classList.add('he-painting');
    paintAt(ev);
  }

  function onPaintMousemove(ev){
    if (!state.paintDragging) return;
    paintAt(ev);
  }

  function onPaintMouseup(ev){
    if (!state.paintDragging) return;
    state.paintDragging = false;
    window.GCCMapLayers?.endStep?.();
    window.GCCMapLayers?.closeStep?.();
    state.lastPaintKey = null;
    document.body.classList.remove('he-painting');
  }

  function updatePaintStats(){
    if (!state.panelEl) return;
    const el = state.panelEl.querySelector('#he-paint-stats');
    if (!el) return;
    const by = GCCTerrain.countByTerrain();
    const total = GCCTerrain.count();
    if (total === 0){ el.textContent = 'Nothing painted yet.'; return; }
    const details = Object.entries(by)
      .sort((a, b) => b[1] - a[1])
      .map(([t, c]) => `${t}:${c}`)
      .join(' · ');
    el.textContent = `${total} painted · ${details}`;
  }

  function downloadText(name, text){
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  // Export: the whole gcc-terrain.js with this browser's paint baked into BASE_TERRAIN, downloaded as a drop-in
  // replacement (copy it over gcc\gcc-terrain.js, commit, then Reset All). Falls back to the clipboard block.
  async function onPaintExport(){
    const block = GCCTerrain.exportMergedSource();
    try {
      const src = await fetch('gcc-terrain.js', { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); });
      const re = /^[ \t]*const BASE_TERRAIN = \{[\s\S]*?^[ \t]*\};/m;
      if (!re.test(src)) throw new Error('BASE_TERRAIN block not found');
      downloadText('gcc-terrain.js', src.replace(re, block));
      showToast('Downloaded gcc-terrain.js — copy it over gcc\\gcc-terrain.js, then Reset All here');
      return;
    } catch (e) { console.warn('[hex-edit] terrain file export fell back to clipboard:', e); }
    const src = block;
    console.log('── gcc-terrain.js export ──');
    console.log(src);
    navigator.clipboard && navigator.clipboard.writeText(src).then(
      () => showToast('Terrain exported to clipboard (also in console)'),
      () => showToast('Terrain exported to console (clipboard blocked)')
    );
  }

  function onPaintReset(){
    const n = Object.keys(GCCTerrain.exportOverrides()).length;
    if (n === 0){ showToast('No terrain overrides to clear'); return; }
    if (!confirm(`Clear ${n} terrain override${n===1?'':'s'}? File-data entries are not touched.`)) return;
    // Capture the currently-overridden set BEFORE clearing so we can
    // remove their --hex-paint-rgb without a full grid rebuild.
    const overridden = GCCTerrain.allOverridden();
    GCCTerrain.clearAll();
    for (const { col, row } of overridden){
      applyPaintToCell(col, row); // re-reads GCCTerrain → now returns null → clears
    }
    showToast('Terrain overrides cleared');
    updatePaintStats();
  }

  // ── Outline tab (region editor) ───────────────────────────────────────────
  // Region overlay: while the Outline tab is active, every hex cell's
  // --hex-paint-rgb is swapped to the region color (or unset). Leaving
  // the tab restores the terrain colors via applyPaintToCell.

  // Subkind prefix: small unicode glyph that shows category at a
  // glance. Skipped for political (no glyph keeps the 47 polities
  // looking clean). Survives plain-text copy/paste better than
  // colored badges.
  const SUBKIND_PREFIX = {
    forest:    '🌲',
    mountains: '⛰',
    hills:     '⛰',
    swamp:     '〰',
    desert:    '☼',
    lake:      '◯',
    sea:       '~',
    river:     '~',
    canyon:    'V',
  };

  function refreshRegionSelect(){
    if (!state.panelEl || typeof GCCRegions === 'undefined') return;
    const sel = state.panelEl.querySelector('#he-rg-select');
    if (!sel) return;
    const stats = GCCRegions.stats();
    sel.replaceChildren(new Option('Choose a region',''));
    for(const r of GCCRegions.all().slice().sort((a,b)=>a.name.localeCompare(b.name))){
      const n=stats.counts[r.name]||0;
      const o=new Option([SUBKIND_PREFIX[r.subkind],r.name,n?n+' hexes':''].filter(Boolean).join(' '),r.name);
      o.dataset.cat=r.category||'political';
      sel.add(o);
    }
    sel.value=state.rgSelected||'';
    filterRegions();
  }
  function filterRegions(){
    const p=state.panelEl,sel=p.querySelector('#he-rg-select');
    const q=p.querySelector('#he-rg-search').value.trim().toLowerCase();
    let count=0;
    for(const o of sel.options){
      if(!o.value)continue;
      o.hidden=(state.rgFilter!=='all'&&o.dataset.cat!==state.rgFilter)||!o.value.toLowerCase().includes(q);
      if(!o.hidden)count++;
    }
    sel.options[0].textContent=count?'Choose a region · '+count:'No matching regions';
    if(sel.selectedOptions[0]?.hidden){sel.value='';onRgSelect({target:sel});}
  }
  function setRgFilter(filter){
    state.rgFilter=filter;
    state.panelEl.querySelectorAll('.he-rg-filter-btn').forEach(b=>{
      b.classList.toggle('active',b.dataset.filter===filter);
      b.setAttribute('aria-pressed',String(b.dataset.filter===filter));
    });
    filterRegions();
  }

  function onRgSelect(e){
    state.rgSelected = e.target.value || null;
    setRgStatus(state.rgSelected
      ? `Armed: ${state.rgSelected}. ${state.rgMode === 'erase' ? 'Click/drag to erase.' : state.rgMode === 'trace' ? 'Click vertices, then Fill.' : 'Click/drag to add hexes.'}`
      : 'Pick a region first.');
    const editBtn = state.panelEl.querySelector('#he-rg-editbtn');
    if (editBtn) editBtn.disabled = !state.rgSelected;
    // If the edit form is open for a different region, close it.
    if (state.rgFormMode === 'edit') closeRgForm();
  }

  function setRgMode(mode){
    state.rgMode = mode;
    if (!state.panelEl) return;
    state.panelEl.querySelectorAll('.he-rg-mode').forEach(b =>
      b.classList.toggle('active', b.dataset.mode === mode));
    const aux = state.panelEl.querySelector('#he-rg-traceaux');
    if (aux) aux.style.display = mode === 'trace' ? '' : 'none';
    if (mode !== 'trace') clearTraceOverlay();
    if (state.rgSelected){
      const hint = mode === 'erase' ? 'Click/drag to erase.'
                 : mode === 'trace' ? 'Click vertices, then Fill.'
                 : 'Click/drag to add hexes.';
      setRgStatus(`Armed: ${state.rgSelected}. ${hint}`);
    } else {
      setRgStatus('Pick a region first.');
    }
  }

  function setRgStatus(msg){
    if (!state.panelEl) return;
    const el = state.panelEl.querySelector('#he-rg-status');
    if (el) el.textContent = msg;
  }

  function openRgForm(mode, name){
    state.rgFormMode = mode;
    if (!state.panelEl) return;
    const form    = state.panelEl.querySelector('#he-rg-form');
    const title   = state.panelEl.querySelector('#he-rg-form-title');
    const baseTag = state.panelEl.querySelector('#he-rg-form-base');
    const nameEl  = state.panelEl.querySelector('#he-rg-form-name');
    const colorEl = state.panelEl.querySelector('#he-rg-form-color');
    const kindEl  = state.panelEl.querySelector('#he-rg-form-kind');
    const catEl   = state.panelEl.querySelector('#he-rg-form-category');
    const subEl   = state.panelEl.querySelector('#he-rg-form-subkind');
    const saveBtn = state.panelEl.querySelector('#he-rg-form-save');
    const dangerRow = state.panelEl.querySelector('#he-rg-form-danger');
    const delBtn  = state.panelEl.querySelector('#he-rg-form-delete');
    const clearHexBtn = state.panelEl.querySelector('#he-rg-form-clearhex');

    if (mode === 'new'){
      title.textContent = 'New Region';
      baseTag.style.display = 'none';
      nameEl.readOnly = false;
      nameEl.value = '';
      colorEl.value = '#888888';
      kindEl.value = 'land';
      // Pre-select category from active filter so a user filtering to
      // Geographic and clicking + New gets a geographic region by
      // default — matches their intent without an extra click.
      catEl.value = (state.rgFilter === 'geographic') ? 'geographic' : 'political';
      subEl.value = '';
      saveBtn.textContent = 'Create';
      dangerRow.style.display = 'none';
    } else if (mode === 'edit'){
      const r = GCCRegions.getByName(name);
      if (!r){ closeRgForm(); return; }
      const isB = GCCRegions.isBase(name);
      title.textContent = `Edit: ${name}`;
      baseTag.style.display = isB ? '' : 'none';
      nameEl.readOnly = true;
      nameEl.value = name;
      colorEl.value = r.color && r.color.startsWith('#') ? r.color : '#888888';
      kindEl.value = r.kind || 'land';
      catEl.value = r.category || 'political';
      subEl.value = r.subkind || '';
      saveBtn.textContent = 'Save';
      // Clear-hexes available if there's a hex-set; Delete only for non-BASE.
      const hasHexes = (GCCRegions.exportOverrides().hexes[name] || []).length > 0;
      const showDanger = hasHexes || !isB;
      dangerRow.style.display = showDanger ? '' : 'none';
      delBtn.style.display = isB ? 'none' : '';
      clearHexBtn.style.display = hasHexes ? '' : 'none';
    }
    form.style.display = '';
    if (mode === 'new') nameEl.focus();
  }

  function closeRgForm(){
    state.rgFormMode = null;
    if (!state.panelEl) return;
    state.panelEl.querySelector('#he-rg-form').style.display = 'none';
  }

  function onRgNewBtn(){ openRgForm('new'); }
  function onRgEditBtn(){
    if (!state.rgSelected) return;
    openRgForm('edit', state.rgSelected);
  }
  function onRgFormCancel(){ closeRgForm(); }

  function onRgFormSave(){
    const name     = state.panelEl.querySelector('#he-rg-form-name').value.trim();
    const color    = state.panelEl.querySelector('#he-rg-form-color').value;
    const kind     = state.panelEl.querySelector('#he-rg-form-kind').value;
    const category = state.panelEl.querySelector('#he-rg-form-category').value;
    const subkind  = state.panelEl.querySelector('#he-rg-form-subkind').value || null;
    if (state.rgFormMode === 'new'){
      if (!name){ setRgStatus('Enter a region name first.'); return; }
      const ok = GCCRegions.addRegion({ name, kind, color, category, subkind });
      if (!ok){ setRgStatus(`"${name}" already exists.`); return; }
      showToast(`Created region: ${name}`);
      state.rgSelected = name;
    } else if (state.rgFormMode === 'edit'){
      GCCRegions.setRegionMeta(name, { color, kind, category, subkind });
      showToast(`Saved: ${name}`);
    }
    closeRgForm();
    state.panelEl.querySelector('#he-rg-search').value='';
    setRgFilter('all');
    refreshRegionSelect();
    setRgMode(state.rgMode);
    if (state.activeTab === 'outline') redrawAllRegionOverlay();
  }

  function onRgFormClearHex(){
    const name = state.panelEl.querySelector('#he-rg-form-name').value.trim();
    if (!name) return;
    const n = (GCCRegions.exportOverrides().hexes[name] || []).length;
    if (!n) return;
    if (!confirm(`Clear ${n} painted hex${n===1?'':'es'} for "${name}"? Region metadata is kept.`)) return;
    GCCRegions.clearHexes(name);
    showToast(`Cleared ${n} hex${n===1?'':'es'} from ${name}`);
    closeRgForm();
    refreshRegionSelect();
    updateRgStats();
    if (state.activeTab === 'outline') redrawAllRegionOverlay();
  }

  function onRgFormDelete(){
    const name = state.panelEl.querySelector('#he-rg-form-name').value.trim();
    if (!name) return;
    if (GCCRegions.isBase(name)){
      setRgStatus('BASE regions cannot be deleted; use Clear Hexes.');
      return;
    }
    const n = (GCCRegions.exportOverrides().hexes[name] || []).length;
    const msg = n
      ? `Delete region "${name}" and ${n} painted hex${n===1?'':'es'}?`
      : `Delete region "${name}"?`;
    if (!confirm(msg)) return;
    GCCRegions.removeRegion(name);
    showToast(`Deleted ${name}`);
    state.rgSelected = null;
    closeRgForm();
    refreshRegionSelect();
    updateRgStats();
    redrawAllRegionOverlay();
  }

  function onRgBootstrap(){
    if (typeof GCCRegions === 'undefined' || typeof GCCLandmarks === 'undefined'){
      setRgStatus('Region or landmark module not loaded.'); return;
    }
    const r = GCCRegions.bootstrapFromLandmarks();
    if (!r){ setRgStatus('Bootstrap failed.'); return; }
    showToast(`Bootstrap: +${r.regions} regions, +${r.hexes} hexes (${r.total} regions tagged total)`);
    refreshRegionSelect();
    updateRgStats();
    if (state.activeTab === 'outline') redrawAllRegionOverlay();
  }

  function onRgExport(){
    const src = GCCRegions.exportMergedSource();
    console.log('── gcc-regions.js export ──');
    console.log(src);
    navigator.clipboard && navigator.clipboard.writeText(src).then(
      () => showToast('Regions exported to clipboard (also in console)'),
      () => showToast('Regions exported to console (clipboard blocked)')
    );
  }

  function onRgReset(){
    const ov = GCCRegions.exportOverrides();
    const n = Object.keys(ov.hexes).length + Object.keys(ov.defs).length;
    if (n === 0){ showToast('No region overrides to clear'); return; }
    if (!confirm(`Clear all region overrides (${Object.keys(ov.defs).length} defs, ${Object.keys(ov.hexes).length} hex sets)? BASE region metadata is not touched.`)) return;
    GCCRegions.clearOverrides();
    state.rgSelected = null;
    refreshRegionSelect();
    updateRgStats();
    redrawAllRegionOverlay();
    showToast('Region overrides cleared');
  }

  function updateRgStats(){
    if (!state.panelEl) return;
    const el = state.panelEl.querySelector('#he-rg-stats');
    if (!el) return;
    const s = GCCRegions.stats();
    if (s.total === 0){ el.textContent = `${s.regions} regions · no hexes tagged.`; return; }
    el.textContent = `${s.regions} regions · ${s.total} hexes tagged.`;
  }

  // Apply the region overlay tint to a single cell. When a region
  // claims the hex, paint with the region's color. When no region
  // claims it, fall back to the terrain tint at the same opacity
  // so the user can still see the map (without this fallback, the
  // map-wrap background shows through and the hex looks black,
  // hiding both terrain context and the cursor target). The
  // opacity slider is the single knob for visibility.
  function applyRegionToCell(col, row){
    const el = document.getElementById(`hex-${col}-${row}`);
    if (!el) return false;
    if (typeof GCCRegions === 'undefined') return false;
    const m = GCCRegions.getMembership(col, row);
    if (m){
      const rgb = GCCRegions.colorToRgbTriplet(m.color);
      el.style.setProperty('--hex-paint-rgb', rgb);
      el.style.setProperty('--hex-paint-alpha', String(state.rgOpacity));
      return true;
    }
    if (typeof GCCTerrain !== 'undefined' && typeof TERRAIN !== 'undefined'){
      const t = GCCTerrain.get(col, row);
      if (t && TERRAIN[t]?.rgb){
        el.style.setProperty('--hex-paint-rgb', TERRAIN[t].rgb);
        el.style.setProperty('--hex-paint-alpha', String(state.rgOpacity));
        return false;
      }
    }
    el.style.removeProperty('--hex-paint-rgb');
    el.style.removeProperty('--hex-paint-alpha');
    return false;
  }

  // Walk every hex cell once and paint the region overlay. Slow when
  // the grid is large (~14k cells) but only fires on tab activate /
  // bootstrap / reset, not per-paint-stroke.
  function redrawAllRegionOverlay(){
    const cells = document.querySelectorAll('.hex-cell');
    cells.forEach(el => {
      const m = /^hex-(\d+)-(\d+)$/.exec(el.id);
      if (!m) return;
      applyRegionToCell(+m[1], +m[2]);
    });
  }

  // Restore terrain overlay across the grid when leaving the outline tab.
  function restoreTerrainOverlay(){
    document.documentElement.style.setProperty('--hex-paint-alpha', String(state.paintOpacity));
    const cells = document.querySelectorAll('.hex-cell');
    cells.forEach(el => {
      const m = /^hex-(\d+)-(\d+)$/.exec(el.id);
      if (!m) return;
      el.style.removeProperty('--hex-paint-alpha');
      applyPaintToCell(+m[1], +m[2]);
    });
  }

  // Paint mode: drag-paint claims hexes for the selected region.
  // Erase mode: drag-erase removes hex from any region's override set.
  function rgPaintAt(ev){
    if (typeof screenToMap !== 'function' || typeof mapToHex !== 'function') return;
    const m = screenToMap(ev.clientX, ev.clientY);
    if (!m) return;
    const hit = mapToHex(m.x, m.y);
    if (!hit) return;
    const key = `${hit.col}-${hit.row}`;
    if (key === state.rgLastKey) return;
    state.rgLastKey = key;
    if (state.rgMode === 'erase'){
      const cleared = GCCRegions.erasePaintAt(hit.col, hit.row);
      if (cleared) applyRegionToCell(hit.col, hit.row);
    } else {
      if (!state.rgSelected){ setRgStatus('Pick a region first.'); return; }
      // If the hex was painted into a different region, repaint that
      // cell (since addHexes silently moved it).
      const prev = GCCRegions.getHexTagged(hit.col, hit.row);
      GCCRegions.addHexes(state.rgSelected, [`${hit.col}-${hit.row}`]);
      applyRegionToCell(hit.col, hit.row);
      if (prev && prev.name !== state.rgSelected){
        // The single cell already updated above, but the per-region
        // tint changed for that hex. No additional cells affected.
      }
    }
    updateRgStats();
  }

  function onOutlineMousedown(ev){
    if (!state.active || state.activeTab !== 'outline' || ev.target.closest('.hs-cellcard')) return;
    if (state.rgMode === 'trace') return;          // trace uses click handler
    if (ev.button !== 0) return;
    if (state.rgMode === 'paint' && !state.rgSelected) return;
    ev.stopPropagation();
    ev.stopImmediatePropagation();
    ev.preventDefault();
    window.GCCMapLayers?.beginStep?.();
    state.rgDragging = true;
    state.rgLastKey = null;
    document.body.classList.add('he-painting');
    rgPaintAt(ev);
  }
  function onOutlineMousemove(ev){
    if (!state.rgDragging) return;
    rgPaintAt(ev);
  }
  function onOutlineMouseup(){
    if (!state.rgDragging) return;
    state.rgDragging = false;
    window.GCCMapLayers?.endStep?.();
    state.rgLastKey = null;
    document.body.classList.remove('he-painting');
    refreshRegionSelect();
  }

  // Trace mode: each click adds a vertex. Vertices snap to hex
  // centers (so polygon outlines lie exactly on the same lattice the
  // hex-fill uses, avoiding sub-hex precision artifacts).
  function onOutlineClick(ev){
    if (state.rgMode !== 'trace') return;
    if (!state.rgSelected){ setRgStatus('Pick a region first.'); return; }
    if (typeof screenToMap !== 'function' || typeof mapToHex !== 'function') return;
    const m = screenToMap(ev.clientX, ev.clientY);
    if (!m) return;
    const hit = mapToHex(m.x, m.y);
    if (!hit) return;
    state.rgTrace.push({ col: hit.col, row: hit.row });
    drawTraceOverlay();
    state.panelEl.querySelector('#he-rg-trace-fill').textContent =
      `Fill (${state.rgTrace.length} pts)`;
  }

  function onRgTraceUndo(){
    if (!state.rgTrace.length) return;
    state.rgTrace.pop();
    drawTraceOverlay();
    state.panelEl.querySelector('#he-rg-trace-fill').textContent =
      `Fill (${state.rgTrace.length} pts)`;
  }
  function onRgTraceClear(){
    state.rgTrace = [];
    clearTraceOverlay();
    state.panelEl.querySelector('#he-rg-trace-fill').textContent = 'Fill (0 pts)';
  }
  function onRgTraceFill(){
    if (state.rgTrace.length < 3){
      setRgStatus(`Need at least 3 vertices (have ${state.rgTrace.length}).`);
      return;
    }
    if (!state.rgSelected){ setRgStatus('Pick a region first.'); return; }
    const verts = state.rgTrace.map(v => [v.col, v.row]);
    const bounds = (typeof GRID_COLS !== 'undefined' && typeof GRID_ROWS !== 'undefined')
      ? { colMax: GRID_COLS, rowMax: GRID_ROWS }
      : undefined;
    const n = GCCRegions.fillFromPolygon(verts, state.rgSelected, bounds);
    showToast(`Filled ${n} hexes for ${state.rgSelected}`);
    state.rgTrace = [];
    clearTraceOverlay();
    state.panelEl.querySelector('#he-rg-trace-fill').textContent = 'Fill (0 pts)';
    refreshRegionSelect();
    updateRgStats();
    redrawAllRegionOverlay();
  }

  // Trace overlay: a transparent SVG sibling layer drawn into the
  // map root showing in-progress polygon vertices and connecting lines.
  // The map's hex grid root id varies; query for the SVG root once.
  function getMapSvg(){
    return document.getElementById('hex-svg');
  }
  function drawTraceOverlay(){
    clearTraceOverlay();
    if (!state.rgTrace.length) return;
    const svg = getMapSvg();
    if (!svg) return;
    if (typeof hexCenter !== 'function' || typeof mapToStage !== 'function'){
      // No hex-center / stage-mapping helper — can't render. Trace
      // still works; user just doesn't get a preview overlay.
      return;
    }
    const ns = 'http://www.w3.org/2000/svg';
    const g = document.createElementNS(ns, 'g');
    g.id = 'he-rg-trace-overlay';
    g.setAttribute('pointer-events', 'none');
    // The SVG viewBox is stage coords (the hex grid itself is laid out
    // via mapToStage(hexCenter(...))), so trace vertices have to make
    // the same map → stage conversion or the dots land 2–3 hexes off
    // from where the user clicked.
    const pts = state.rgTrace.map(v => {
      const m = hexCenter(v.col, v.row);
      return mapToStage(m.x, m.y);
    });
    if (pts.length >= 2){
      const poly = document.createElementNS(ns, 'polyline');
      poly.setAttribute('points', pts.map(p => `${p.x},${p.y}`).join(' '));
      poly.setAttribute('fill', 'none');
      poly.setAttribute('stroke', '#ffeebb');
      poly.setAttribute('stroke-width', '2');
      poly.setAttribute('stroke-dasharray', '4,3');
      g.appendChild(poly);
      // Closing edge (dotted) so users can see what the fill polygon
      // would look like.
      if (pts.length >= 3){
        const close = document.createElementNS(ns, 'line');
        close.setAttribute('x1', pts[pts.length - 1].x);
        close.setAttribute('y1', pts[pts.length - 1].y);
        close.setAttribute('x2', pts[0].x);
        close.setAttribute('y2', pts[0].y);
        close.setAttribute('stroke', '#ffeebb');
        close.setAttribute('stroke-width', '1');
        close.setAttribute('stroke-dasharray', '2,4');
        g.appendChild(close);
      }
    }
    for (const p of pts){
      const dot = document.createElementNS(ns, 'circle');
      dot.setAttribute('cx', p.x);
      dot.setAttribute('cy', p.y);
      dot.setAttribute('r', '4');
      dot.setAttribute('fill', '#ffeebb');
      dot.setAttribute('stroke', '#553300');
      dot.setAttribute('stroke-width', '1');
      g.appendChild(dot);
    }
    svg.appendChild(g);
  }
  function clearTraceOverlay(){
    const old = document.getElementById('he-rg-trace-overlay');
    if (old) old.remove();
  }

  function redrawOverlay(){
    if (typeof rebuildLandmarkOverlay === 'function'){
      rebuildLandmarkOverlay();
    } else if (typeof rebuildGrid === 'function'){
      rebuildGrid();
    } else if (typeof buildHexGrid === 'function'){
      buildHexGrid();
    }
  }

  // ── Paths tab handlers (Phase A — rivers) ─────────────────────────────
  function pfPanel(){ return state.panelEl; }
  function pfSetStatus(msg){
    const el = pfPanel()?.querySelector('#he-pf-status');
    if (el) el.textContent = msg;
  }

  // Path overlay visibility — persisted per-layer across reloads.
  // Driven from checkboxes in the Paths pane but applied via body
  // classes so the toggles work even when the Hex Editor isn't open.
  // Crossings hide with rivers (they're meaningless without rivers
  // visible underneath); the CSS rule lives in greyhawk-map.html.
  const LS_PF_SHOW_RIVERS = 'gcc-paths-show-rivers';
  const LS_PF_SHOW_ROADS  = 'gcc-paths-show-roads';
  const LS_PF_SHOW_LEGACY = 'gcc-paths-show-overlay';   // pre-v0.10 single key
  function loadPfShowLayer(key){
    try {
      const v = localStorage.getItem(key);
      if (v !== null) return v !== '0';
      // Fallback: pre-v0.10 single overlay toggle. Apply it to both
      // layers so users who hid overlays still see them hidden after
      // upgrade.
      const legacy = localStorage.getItem(LS_PF_SHOW_LEGACY);
      if (legacy !== null) return legacy !== '0';
      return true;
    } catch (e) { return true; }
  }
  function savePfShowLayer(key, v){
    try { localStorage.setItem(key, v ? '1' : '0'); } catch (e) {}
  }
  function applyPfShowOverlay(){
    if (typeof document === 'undefined' || !document.body) return;
    document.body.classList.toggle('gcc-rivers-hidden', !state.pfShowRivers);
    document.body.classList.toggle('gcc-roads-hidden',  !state.pfShowRoads);
    // Wipe legacy class — body classes don't auto-clear when the user
    // upgrades, so do it once on apply.
    document.body.classList.remove('gcc-paths-hidden');
  }
  function onPfShowRiversToggle(ev){
    state.pfShowRivers = !!ev.target.checked;
    savePfShowLayer(LS_PF_SHOW_RIVERS, state.pfShowRivers);
    applyPfShowOverlay();
  }
  function onPfShowRoadsToggle(ev){
    state.pfShowRoads = !!ev.target.checked;
    savePfShowLayer(LS_PF_SHOW_ROADS, state.pfShowRoads);
    applyPfShowOverlay();
  }
  // Bootstrap: load preferences + apply classes as soon as <body> exists.
  state.pfShowRivers = loadPfShowLayer(LS_PF_SHOW_RIVERS);
  state.pfShowRoads  = loadPfShowLayer(LS_PF_SHOW_ROADS);
  if (typeof document !== 'undefined'){
    if (document.body) applyPfShowOverlay();
    else document.addEventListener('DOMContentLoaded', applyPfShowOverlay);
  }

  // ── Per-parent authoring gate (Slice 5) ─────────────────────────────
  // When a parent has any subhex paths or lakes authored in it, we hide
  // parent-layer edit controls for any river/road/crossing that touches
  // that parent. The gate is per-entity: an entity that touches even
  // one authored parent is fully locked at the parent layer; the GM
  // must edit at the subhex layer instead. Banner offers a one-click
  // jump into the subhex view per affected parent.

  // Returns the unique authored parents from a chain, sorted (col, row).
  // Empty array means no parent in the chain is subhex-authored.
  function _authoredParentsInChain(chain, kind){
    if (!chain || !Array.isArray(chain)) return [];
    if (typeof GCCPaths === 'undefined') return [];
    if (typeof GCCPaths.parentHasSubhexKind !== 'function') return [];
    const seen = new Set();
    const out = [];
    for (const h of chain){
      const k = `${h.col}-${h.row}`;
      if (seen.has(k)) continue;
      seen.add(k);
      if (GCCPaths.parentHasSubhexKind(h.col, h.row, kind || 'river')){
        out.push({ col: h.col, row: h.row });
      }
    }
    out.sort((a, b) => a.col - b.col || a.row - b.row);
    return out;
  }

  // Render the banner DOM for a list of authored parents. entityLabel
  // ('river' | 'road' | 'crossing') controls the wording. Returns a
  // string of HTML for innerHTML use; click handlers are wired by the
  // caller after assignment via querySelectorAll.
  function _authoringBannerHtml(entityLabel, parents){
    if (!parents.length) return '';
    const buttons = parents.map(p => {
      const id = (typeof darleneFromInternal === 'function') ? darleneFromInternal(p.col, p.row)
        : (typeof hexIdStr === 'function') ? hexIdStr(p.col, p.row) : `${p.col},${p.row}`;
      return `<button class="he-pf-banner-btn" data-pf-open-col="${p.col}" data-pf-open-row="${p.row}">Open ${id} →</button>`;
    }).join('');
    const label = entityLabel === 'crossing' ? 'crossing'
                : entityLabel === 'road'     ? 'road'
                : 'river';
    const hexWord = parents.length === 1 ? 'hex' : 'hexes';
    if (label === 'crossing') return `
      <div class="he-pf-banner-title">Subhex-edited — change it in the subhex view</div>
      <div>This crossing is in a subhex-edited hex, so it is set there.</div>
      <div class="he-pf-banner-parents">${buttons}</div>
    `;
    return `
      <div class="he-pf-banner-title">Drawn from the subhex view in ${parents.length} ${hexWord}</div>
      <div>${parents.length === 1 ? 'That hex has' : 'Those hexes have'} subhex ${label === 'road' ? 'roads' : 'rivers'}, so there the map and travel use them instead of this line. You can still edit all of it here; to change what shows in ${parents.length === 1 ? 'that hex' : 'those hexes'}, edit the subhex ${label === 'road' ? 'roads' : 'rivers'}.</div>
      <div class="he-pf-banner-parents">${buttons}</div>
    `;
  }

  // Wire the banner's "Open Subhex View" buttons. Idempotent — safe to
  // call after every refresh.
  function _wireBannerButtons(bannerEl){
    if (!bannerEl) return;
    bannerEl.querySelectorAll('.he-pf-banner-btn').forEach(btn => {
      btn.onclick = () => {
        const col = +btn.dataset.pfOpenCol;
        const row = +btn.dataset.pfOpenRow;
        if (!Number.isFinite(col) || !Number.isFinite(row)) return;
        if (window.GCCSubhexView && typeof window.GCCSubhexView.open === 'function'){
          window.GCCSubhexView.open(col, row);
        } else if (typeof showToast === 'function'){
          showToast('Subhex view module not loaded');
        }
      };
    });
  }

  // Returns the authored-parents list for the currently-selected river.
  // Empty array if none selected or none authored.
  function _selectedRiverAuthoredParents(){
    if (!state.pfSelected || typeof GCCPaths === 'undefined') return [];
    const chain = GCCPaths.getRiverChain(state.pfSelected) || [];
    return _authoredParentsInChain(chain, 'river');
  }
  function _selectedRoadAuthoredParents(){
    if (!state.pfRoadSelected || typeof GCCPaths === 'undefined') return [];
    const chain = GCCPaths.getRoadChain(state.pfRoadSelected) || [];
    return _authoredParentsInChain(chain, 'road');
  }

  function refreshPfSelect(){
    const sel = pfPanel()?.querySelector('#he-pf-select');
    if (!sel) return;
    const names = (typeof GCCPaths !== 'undefined') ? GCCPaths.allRiverNames() : [];
    const cur = state.pfSelected;
    sel.innerHTML = '<option value="">— choose —</option>' +
      names.map(n => {
        const info = GCCPaths.getRiverInfo(n);
        const tag = info?.isOverride ? ' ●' : '';
        return `<option value="${n}">${n}${tag}</option>`;
      }).join('');
    if (cur && names.includes(cur)) sel.value = cur;
    else state.pfSelected = null;
    refreshPfMeta();
    refreshPfActions();
  }
  function refreshPfMeta(){
    const el = pfPanel()?.querySelector('#he-pf-meta');
    if (!el) return;
    if (!state.pfSelected){ el.textContent = 'No river selected.'; return; }
    const info = GCCPaths.getRiverInfo(state.pfSelected);
    if (!info){ el.textContent = '—'; return; }
    const tag = info.isOverride ? ' (override)' : info.isBase ? ' (base)' : '';
    const tlabel = info.type === 'great_river' ? 'great river' : info.type;
    el.textContent = `${tlabel} · current ${info.current} · ${info.hexCount} hexes${tag}`;
  }
  function refreshPfActions(){
    const p = pfPanel(); if (!p) return;
    const has = !!state.pfSelected;
    const authored = has ? _selectedRiverAuthoredParents() : [];
    const locked = has && authored.length > 0;
    p.querySelector('#he-pf-edit').disabled      = !has;
    p.querySelector('#he-pf-meta-edit').disabled = !has;
    p.querySelector('#he-pf-delete').disabled    = !has;
    p.querySelector('#he-pf-delete').title       = locked ? 'Deletes the parts outside the subhex-edited hexes' : '';
    p.querySelector('#he-pf-split').disabled     = !has;
    p.querySelector('#he-pf-join').disabled      = !has;
    p.querySelector('#he-pf-reverse').disabled   = !has || (has && GCCPaths.lockedChainIndexes(GCCPaths.getRiverChain(state.pfSelected) || []).size > 0);
    const banner = p.querySelector('#he-pf-banner');
    if (banner){
      if (locked){
        banner.innerHTML = _authoringBannerHtml('river', authored);
        banner.style.display = '';
        _wireBannerButtons(banner);
      } else {
        banner.innerHTML = '';
        banner.style.display = 'none';
      }
    }
  }
  function refreshPfStats(){
    const el = pfPanel()?.querySelector('#he-pf-stats');
    if (!el) return;
    if (typeof GCCPaths === 'undefined'){ el.textContent = 'gcc-paths.js not loaded'; return; }
    const rivers    = GCCPaths.allRiverNames();
    const roads     = (typeof GCCPaths.allRoadNames === 'function') ? GCCPaths.allRoadNames() : [];
    const crossings = (typeof GCCPaths.allCrossings === 'function') ? GCCPaths.allCrossings() : [];
    if (rivers.length === 0 && roads.length === 0 && crossings.length === 0){
      el.textContent = 'No rivers yet.'; return;
    }
    let totalHexes = 0, overrides = 0;
    for (const n of rivers){
      const info = GCCPaths.getRiverInfo(n);
      if (info){ totalHexes += info.hexCount; if (info.isOverride) overrides++; }
    }
    let roadHexes = 0;
    for (const n of roads){
      const info = (typeof GCCPaths.getRoadInfo === 'function') ? GCCPaths.getRoadInfo(n) : null;
      if (info){ roadHexes += info.hexCount; if (info.isOverride) overrides++; }
    }
    const parts = [];
    parts.push(`${rivers.length} river${rivers.length===1?'':'s'} (${totalHexes} hex${totalHexes===1?'':'es'})`);
    parts.push(`${roads.length} road${roads.length===1?'':'s'} (${roadHexes} hex${roadHexes===1?'':'es'})`);
    parts.push(`${crossings.length} crossing${crossings.length===1?'':'s'}`);
    parts.push(`${overrides} override${overrides===1?'':'s'}`);
    el.textContent = parts.join(' · ');
  }
  function setPfFormVisible(open){
    const p = pfPanel(); if (!p) return;
    state.pfFormOpen = open;
    p.querySelector('#he-pf-form').style.display = open ? '' : 'none';
    if (open){
      pfHideAllIdles();
      p.querySelector('#he-pf-form-name').value = '';
      p.querySelector('#he-pf-form-type').value = 'river';
      p.querySelector('#he-pf-form-current').value = '2';
      setTimeout(() => p.querySelector('#he-pf-form-name').focus(), 0);
    } else {
      pfShowIdleForMode();
    }
  }
  // Restore whichever idle pane belongs to the active mode.
  function pfShowIdleForMode(){
    const p = pfPanel(); if (!p) return;
    p.querySelector('#he-pf-idle').style.display       = (state.pfMode === 'river')    ? '' : 'none';
    p.querySelector('#he-pf-road-idle').style.display  = (state.pfMode === 'road')     ? '' : 'none';
    p.querySelector('#he-pf-cross-idle').style.display = (state.pfMode === 'crossing') ? '' : 'none';
  }
  function pfHideAllIdles(){
    const p = pfPanel(); if (!p) return;
    p.querySelector('#he-pf-idle').style.display       = 'none';
    p.querySelector('#he-pf-road-idle').style.display  = 'none';
    p.querySelector('#he-pf-cross-idle').style.display = 'none';
  }
  function setPfTraceUI(visible){
    const p = pfPanel(); if (!p) return;
    setTimeout(refreshHistButtons, 0);
    p.querySelector('#he-pf-trace').style.display = visible ? '' : 'none';
    if (visible){
      pfHideAllIdles();
      const t = state.pfTrace;
      const tag = t.isNew ? ' [new]' : '';
      let hdr;
      if (t.entityKind === 'road'){
        hdr = `Tracing ${t.name}${tag} · ${t.kind}`;
      } else {
        const tlabel = t.type === 'great_river' ? 'great river' : t.type;
        hdr = `Tracing ${t.name}${tag} · ${tlabel} · current ${t.current}`;
      }
      p.querySelector('#he-pf-tracehdr').textContent = hdr;
      pfUpdateTraceButtons();
    } else {
      pfShowIdleForMode();
    }
  }
  function pfUpdateTraceButtons(){
    const p = pfPanel(); if (!p) return;
    const t = state.pfTrace;
    const len = t ? t.chain.length : 0;
    p.querySelector('#he-pf-undo').disabled = (len === 0);
    p.querySelector('#he-pf-save').disabled = (len === 0);
  }

  // ── Trace preview SVG layer ────────────────────────────────────────────
  // Owned by the Hex Editor; sits on top of the path overlay so the
  // in-progress chain is visible even while overlapping committed
  // rivers. Cleared when trace ends or panel exits.
  function pfRenderTracePreview(){
    const svg = document.getElementById('hex-svg');
    if (!svg) return;
    const old = document.getElementById('path-trace-preview');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    if (!state.pfTrace) return;
    const ns = 'http://www.w3.org/2000/svg';
    const g = document.createElementNS(ns, 'g');
    g.id = 'path-trace-preview';
    g.style.pointerEvents = 'none';
    const chain = state.pfTrace.chain;
    if (chain.length >= 2){
      const pts = chain.map(h => {
        const c = hexCenter(h.col, h.row);
        const s = mapToStage(c.x, c.y);
        return `${s.x.toFixed(1)},${s.y.toFixed(1)}`;
      }).join(' ');
      const poly = document.createElementNS(ns, 'polyline');
      poly.setAttribute('points', pts);
      poly.setAttribute('class', 'path-trace');
      g.appendChild(poly);
    }
    const locked = (typeof GCCPaths !== 'undefined' && GCCPaths.lockedChainIndexes) ? GCCPaths.lockedChainIndexes(chain) : new Set();
    for (let i = 0; i < chain.length; i++){
      const h = chain[i];
      const c = hexCenter(h.col, h.row);
      const s = mapToStage(c.x, c.y);
      const dot = document.createElementNS(ns, 'circle');
      dot.setAttribute('cx', s.x); dot.setAttribute('cy', s.y);
      const isSrc = (i === 0);
      const isEnd = (i === chain.length - 1 && chain.length > 1);
      dot.setAttribute('r', isSrc ? 5 : isEnd ? 4.5 : 3.2);
      dot.setAttribute('class', (locked.has(i) ? 'path-trace-locked ' : '') + (isSrc ? 'path-trace-source'
                              : isEnd ? 'path-trace-end'
                              :         'path-trace-vertex'));
      g.appendChild(dot);
    }
    svg.appendChild(g);
  }
  function pfClearTracePreview(){
    const old = document.getElementById('path-trace-preview');
    if (old && old.parentNode) old.parentNode.removeChild(old);
  }

  // ── Trace lifecycle ────────────────────────────────────────────────────
  // descriptor for rivers: { entityKind:'river', name, type, current, chain, isNew }
  // descriptor for roads:  { entityKind:'road',  name, kind,           chain, isNew }
  function pfStartTrace(desc){
    const chain = (desc.chain || []).map(h => ({col:h.col, row:h.row}));
    state.pfTrace = Object.assign({}, desc, { chain });
    setPfTraceUI(true);
    pfRenderTracePreview();
    const startMsg = (desc.entityKind === 'road')
      ? 'Click a hex to start the road.'
      : 'Click an upstream hex to start.';
    pfSetStatus(chain.length === 0
      ? startMsg
      : `${chain.length} hex${chain.length===1?'':'es'}. Click adjacent hex to extend.`);
  }
  function pfCancelTrace(){
    state.pfTrace = null;
    pfClearTracePreview();
    setPfTraceUI(false);
    setPfFormVisible(false);
  }

  // ── Click handler ──────────────────────────────────────────────────────
  function onPathsClick(ev){
    if (state.pfSuppressClick){ state.pfSuppressClick = false; return; }
    if (state.pfArmed){ pfArmedClick(ev); return; }
    if (state.pfMode === 'crossing'){
      onCrossingMapClick(ev);
      return;
    }
    if (!state.pfTrace){ pfPickAtClick(ev); return; }   // idle: a click picks the river or road through that hex
    if (typeof screenToMap !== 'function' || typeof mapToHex !== 'function') return;
    const m = screenToMap(ev.clientX, ev.clientY);
    if (!m) return;
    const hit = mapToHex(m.x, m.y);
    if (!hit){ pfSetStatus('Click was outside the hex grid.'); return; }
    // Subhex-authored gate (Slice 5). Any tracing click on a hex whose
    // parent has subhex authoring is rejected with a clear message.
    // The data layer's saveRiver/saveRoad throw is the safety net; this
    // is the friendly first line so the GM doesn't waste clicks.
    // v1.6.0: no longer blocked — 30-mile lines are editable everywhere.
    const chain = state.pfTrace.chain;
    // First hex: any pick is fine.
    if (chain.length === 0){
      chain.push({ col: hit.col, row: hit.row });
      pfRenderTracePreview();
      pfUpdateTraceButtons();
      pfSetStatus(`Source set at ${hexIdStr(hit.col, hit.row)}. Click adjacent hex to extend.`);
      return;
    }
    // Click an existing chain hex → trim chain to that index.
    const idx = chain.findIndex(h => h.col === hit.col && h.row === hit.row);
    if (idx >= 0){
      if (idx === chain.length - 1){
        pfSetStatus(`Already at ${hexIdStr(hit.col, hit.row)} (end of chain). Click Undo to retract.`);
        return;
      }
      chain.length = idx + 1;
      pfRenderTracePreview();
      pfUpdateTraceButtons();
      pfSetStatus(`Trimmed to ${chain.length} hex${chain.length===1?'':'es'} (now ending at ${hexIdStr(hit.col, hit.row)}).`);
      return;
    }
    // Adjacency check against the last hex.
    const last = chain[chain.length - 1];
    if (typeof GCCPaths === 'undefined' || !GCCPaths.areAdjacent(last.col, last.row, hit.col, hit.row)){
      pfSetStatus(`${hexIdStr(hit.col, hit.row)} is not adjacent to ${hexIdStr(last.col, last.row)}.`);
      return;
    }
    chain.push({ col: hit.col, row: hit.row });
    pfRenderTracePreview();
    pfUpdateTraceButtons();
    pfSetStatus(`${chain.length} hex${chain.length===1?'':'es'}. Click adjacent hex to extend, or Save when done.`);
  }

  // ── Undo / redo (gcc-map-layers.js keeps the history) ─────────────────
  function pfLabel(text){ if (window.GCCMapLayers && GCCMapLayers.label) GCCMapLayers.label(text); }
  function refreshHistButtons(){
    const p = state.panelEl; if (!p || !window.GCCMapLayers) return;
    const st = GCCMapLayers.getStatus();
    p.querySelector('#he-undo').disabled = !st.undoLabel || !!state.pfTrace;
    p.querySelector('#he-redo').disabled = !st.redoLabel || !!state.pfTrace;
  }
  function histStep(which){
    if (!window.GCCMapLayers || !GCCMapLayers.undo){ showToast('Undo needs gcc-map-layers.js'); return; }
    if (state.pfTrace){ showToast('Save or cancel the trace first'); return; }
    pfDisarm();
    const label = which === 'redo' ? GCCMapLayers.redo() : GCCMapLayers.undo();
    showToast(label ? `${which === 'redo' ? 'Redid' : 'Undid'}: ${label}` : `Nothing to ${which}`);
    refreshAfterServer();
    if (selectedHex) inspectHex(selectedHex);
    if (window.GCCSubhexEdit?.active()) GCCSubhexEdit.refreshCard();
    if (state.activeTab === 'paint'){ try { document.querySelectorAll('.hex-cell').forEach(el => { const m = /^hex-(\d+)-(\d+)$/.exec(el.id); if (m) applyPaintToCell(+m[1], +m[2]); }); } catch (e) {} }
    if (state.activeTab === 'outline'){ try { redrawAllRegionOverlay(); } catch (e) {} }
    pfHighlight();
  }

  // ── Path helpers shared by rivers and roads ───────────────────────────
  const pfSame = (a, b) => a && b && a.col === b.col && a.row === b.row;
  function pfKindOf(){ return state.pfMode === 'road' ? 'road' : 'river'; }
  function pfSel(kind){ return kind === 'road' ? state.pfRoadSelected : state.pfSelected; }
  function pfSetSel(kind, name){ if (kind === 'road') state.pfRoadSelected = name; else state.pfSelected = name; }
  function pfChain(kind, name){ return (kind === 'road' ? GCCPaths.getRoadChain(name) : GCCPaths.getRiverChain(name)) || []; }
  function pfInfo(kind, name){ return kind === 'road' ? GCCPaths.getRoadInfo(name) : GCCPaths.getRiverInfo(name); }
  function pfSave(kind, name, info, chain){
    if (kind === 'road') GCCPaths.saveRoad(name, info.kind, chain);
    else GCCPaths.saveRiver(name, info.type, info.current, chain);
  }
  function pfDel(kind, name){ if (kind === 'road') GCCPaths.deleteRoad(name); else GCCPaths.deleteRiver(name); }
  function pfRefresh(kind){ if (kind === 'road') refreshPfRoadSelect(); else refreshPfSelect(); refreshPfStats(); pfHighlight(); }
  function pfLocked(){ return false; }   // v1.6.0: nothing is locked
  function pfHexAt(ev){
    if (typeof screenToMap !== 'function' || typeof mapToHex !== 'function') return null;
    const m = screenToMap(ev.clientX, ev.clientY);
    return m ? mapToHex(m.x, m.y) : null;
  }
  // Hexes stepping from a (not included) to b (included), each a neighbour of the last, heading straight for b.
  // Subhex-edited hexes are stepped around unless b is one.
  function pfStepPath(a, b){
    const out = [], tb = hexCenter(b.col, b.row), seen = new Set([a.col + ',' + a.row]);
    let cur = a;
    for (let n = 0; n < 300 && !pfSame(cur, b); n++){
      let best = null, bd = Infinity;
      for (let e = 0; e < 6; e++){
        const nb = GCCPaths.neighborAcross(cur.col, cur.row, e);
        if (seen.has(nb.col + ',' + nb.row)) continue;
        if (!pfSame(nb, b) && pfLocked(nb)) continue;
        const c = hexCenter(nb.col, nb.row), d = (c.x - tb.x) ** 2 + (c.y - tb.y) ** 2;
        if (d < bd){ bd = d; best = nb; }
      }
      if (!best) break;
      seen.add(best.col + ',' + best.row);
      out.push({ col: best.col, row: best.row }); cur = best;
    }
    return out;
  }
  // Cut out any loop (a hex visited twice keeps its first visit and drops what lay between).
  function pfNoLoops(chain){
    const out = [], at = new Map();
    for (const h of chain){
      const k = h.col + ',' + h.row;
      if (at.has(k)){ const j = at.get(k); out.splice(j + 1).forEach(x => at.delete(x.col + ',' + x.row)); continue; }
      at.set(k, out.length); out.push({ col: h.col, row: h.row });
    }
    return out;
  }

  // ── Drag to draw, drag a point to reroute ─────────────────────────────
  // While tracing: drag from the end point to draw on (backing over the line takes it back); drag any other point to
  // move it, and the line re-forms through the new hex. With a river or road selected and no trace open, dragging one
  // of its points opens the trace and reroutes in one go. A press without a drag is still a click.
  function onPathsMousedown(ev){
    if (!state.active || state.activeTab !== 'draw' || ev.button !== 0 || ev.target.closest('.hs-cellcard')) return;
    if (state.pfMode === 'crossing' || state.pfArmed || typeof GCCPaths === 'undefined') return;
    const hit = pfHexAt(ev); if (!hit) return;
    const t = state.pfTrace;
    let d = null;
    if (!t){
      const kind = pfKindOf(), name = pfSel(kind);
      if (!name) return;
      const chain = pfChain(kind, name), idx = chain.findIndex(h => pfSame(h, hit));
      if (idx < 0 || GCCPaths.lockedChainIndexes(chain).has(idx)) return;
      d = { mode: 'idle', kind, name, idx };
    } else {
      const chain = t.chain, idx = chain.findIndex(h => pfSame(h, hit));
      if (chain.length === 0 || idx === chain.length - 1) d = { mode: 'extend' };
      else if (idx >= 0){
        if (GCCPaths.lockedChainIndexes(chain).has(idx)){ pfSetStatus(`${hexIdStr(hit.col, hit.row)} is held by a subhex-edited hex.`); return; }
        d = { mode: 'reroute', idx, base: chain.map(h => ({ col: h.col, row: h.row })) };
      } else return;
    }
    d.start = hit; d.moved = false; d.lastKey = hit.col + ',' + hit.row;
    state.pfDrag = d;
    ev.stopPropagation(); ev.stopImmediatePropagation(); ev.preventDefault();
  }
  function onPathsMousemove(ev){
    const d = state.pfDrag; if (!d) return;
    const hit = pfHexAt(ev); if (!hit) return;
    const key = hit.col + ',' + hit.row;
    if (key === d.lastKey) return;
    d.lastKey = key;
    if (!d.moved){
      d.moved = true;
      document.body.classList.add('he-painting');
      if (d.mode === 'idle'){
        if (d.kind === 'road') onPfRoadEditClick(); else onPfEditClick();
        if (!state.pfTrace){ state.pfDrag = null; return; }
        d.mode = 'reroute'; d.base = state.pfTrace.chain.map(h => ({ col: h.col, row: h.row }));
      }
      if (d.mode === 'extend' && state.pfTrace.chain.length === 0){
        if (pfLocked(d.start)){ pfSetStatus(`${hexIdStr(d.start.col, d.start.row)} is subhex-edited — start elsewhere.`); state.pfDrag = null; return; }
        state.pfTrace.chain.push({ col: d.start.col, row: d.start.row });
      }
    }
    const chain = state.pfTrace.chain;
    if (d.mode === 'extend'){
      const j = chain.findIndex(h => pfSame(h, hit));
      if (j >= 0){
        const locked = GCCPaths.lockedChainIndexes(chain);
        if ([...locked].some(i => i > j)) { pfSetStatus('Can’t back over a part held by a subhex-edited hex.'); return; }
        chain.length = j + 1;
      } else {
        for (const s of pfStepPath(chain[chain.length - 1], hit)){
          if (pfLocked(s)){ pfSetStatus(`${hexIdStr(s.col, s.row)} is subhex-edited — draw that part in the subhex view.`); break; }
          if (chain.some(h => pfSame(h, s))) break;
          chain.push(s);
        }
      }
      pfSetStatus(`${chain.length} hexes, ending at ${hexIdStr(chain[chain.length - 1].col, chain[chain.length - 1].row)}. Save when done.`);
    } else {
      const base = d.base, i = d.idx, before = base.slice(0, i), after = base.slice(i + 1);
      if (pfLocked(hit)){ pfSetStatus(`${hexIdStr(hit.col, hit.row)} is subhex-edited — pick another hex.`); return; }
      let mid = before.length ? pfStepPath(before[before.length - 1], hit) : [{ col: hit.col, row: hit.row }];
      if (!mid.length || !pfSame(mid[mid.length - 1], hit)) return;
      if (after.length){
        const tail = pfStepPath(hit, after[0]);
        if (!tail.length || !pfSame(tail[tail.length - 1], after[0])) return;
        mid = mid.concat(tail.slice(0, -1));
      }
      const next = pfNoLoops(before.concat(mid, after));
      chain.splice(0, chain.length, ...next);
      pfSetStatus(`Rerouted through ${hexIdStr(hit.col, hit.row)} · ${chain.length} hexes. Save to keep it, Ctrl+Z to step back.`);
    }
    pfRenderTracePreview();
    pfUpdateTraceButtons();
  }
  function onPathsMouseup(){
    const d = state.pfDrag; if (!d) return;
    state.pfDrag = null;
    document.body.classList.remove('he-painting');
    if (d.moved){ state.pfSuppressClick = true; setTimeout(() => { state.pfSuppressClick = false; }, 80); }
  }

  // Delete a river or road. One that runs between subhex-edited hexes can't go entirely (that part belongs to the
  // subhex view), so offer to delete everything else and keep just that part. (v1.5.2)
  function pfDeleteOrTrim(kind, name){
    const chain = pfChain(kind, name), info = pfInfo(kind, name);
    const held = GCCPaths.lockedChainIndexes(chain);
    if (!held.size){
      const details=kind==='road' && window.GHRoads?.details ? GHRoads.details(name) : [];
      const extra=details.length?'\nIncludes these linked 3-mile paths in full: '+details.map(p=>p.name).join(', ')+'.':'';
      if (!confirm(`Delete ${kind} "${name}"?${extra}\nCtrl+Z brings it back.`)) return false;
      const L=window.GCCMapLayers;
      L?.closeStep(); L?.beginStep();
      try {
        pfLabel(`Delete ${name}`); pfDel(kind, name);
        for(const p of details) GCCSubhexPaths.deletePath(p.id);
      } catch (e){ showToast(e.message); return false; }
      finally { L?.endStep(); L?.closeStep(); }
      return true;
    }
    const idx = [...held].sort((a, b) => a - b), lo = idx[0], hi = idx[idx.length - 1];
    if (hi - lo + 1 !== idx.length){
      showToast(`${name} runs through subhex-edited hexes in more than one place — Split it between them first`);
      return false;
    }
    if (lo === 0 && hi === chain.length - 1){
      showToast(`All of ${name} lies between subhex-edited hexes — delete it in the subhex view`);
      return false;
    }
    const a = chain[lo], b = chain[hi];
    if (!confirm(`${name} runs between subhex-edited hexes from ${hexIdStr(a.col, a.row)} to ${hexIdStr(b.col, b.row)}; that part belongs to the subhex view and stays (it is drawn from there).\n\nDelete the rest of ${name}? Ctrl+Z brings it back.`)) return false;
    try { pfLabel(`Delete ${name} outside the subhex view`); pfSave(kind, name, info, chain.slice(lo, hi + 1)); }
    catch (e){ showToast(e.message); return false; }
    showToast(`Deleted ${name} outside the subhex-edited hexes`);
    return true;
  }

  // ── Split, join, reverse ──────────────────────────────────────────────
  function pfArm(what, kind){
    const name = pfSel(kind); if (!name) return;
    if (state.pfTrace){ showToast('Save or cancel the trace first'); return; }
    state.pfArmed = { what, kind, name };
    document.body.classList.add('he-pf-armed');
    pfSetStatus(what === 'split'
      ? `Click the hex on ${name} where it should be cut. (Esc to cancel)`
      : `Click a ${kind === 'road' ? 'road or trail' : 'river'} whose end meets an end of ${name}. (Esc to cancel)`);
  }
  function pfDisarm(){ state.pfArmed = null; document.body.classList.remove('he-pf-armed'); }
  function pfArmedClick(ev){
    const a = state.pfArmed, hit = pfHexAt(ev);
    if (!hit){ pfSetStatus('That was off the map.'); return; }
    if (a.what === 'split') pfSplitAt(a.kind, a.name, hit);
    else pfJoinAt(a.kind, a.name, hit);
  }
  function pfSplitAt(kind, name, hit){
    const chain = pfChain(kind, name), info = pfInfo(kind, name);
    const idx = chain.findIndex(h => pfSame(h, hit));
    if (idx < 0){ pfSetStatus(`${name} doesn’t run through ${hexIdStr(hit.col, hit.row)}. Click one of its hexes.`); return; }
    if (idx === 0 || idx === chain.length - 1){ pfSetStatus('That’s an end already — click a hex part way along.'); return; }
    const suggest = (() => { for (let n = 2; ; n++){ const t = `${name} ${n}`; if (!pfInfo(kind, t)) return t; } })();
    const other = (prompt(`Cut ${name} at ${hexIdStr(hit.col, hit.row)}. Both parts keep that hex.\n\nName for the part ${kind === 'river' ? 'downstream' : 'after it'}:`, suggest) || '').trim();
    if (!other){ pfDisarm(); pfSetStatus('Split cancelled.'); return; }
    if (other === name || pfInfo(kind, other)){ pfSetStatus(`There is already a ${kind} called ${other}.`); return; }
    try {
      pfLabel(`Split ${name}`);
      GCCPaths.batch(() => { pfSave(kind, name, info, chain.slice(0, idx + 1)); pfSave(kind, other, info, chain.slice(idx)); });
    } catch (e){ pfSetStatus(`Not split: ${e.message}`); return; }
    pfDisarm();
    pfRefresh(kind);
    pfSetStatus(`Split ${name} at ${hexIdStr(hit.col, hit.row)}: ${name} (${idx + 1} hexes) and ${other} (${chain.length - idx} hexes).`);
    showToast(`Split ${name}`);
  }
  // Ways to put chain b onto chain a. Rivers keep their flow, so only end-to-start is offered for them.
  function pfJoinChains(kind, a, b){
    const A0 = a[0], A1 = a[a.length - 1], B0 = b[0], B1 = b[b.length - 1];
    const adj = (x, y) => GCCPaths.areAdjacent(x.col, x.row, y.col, y.row);
    const rev = c => c.slice().reverse();
    const opts = [
      [pfSame(A1, B0), () => a.concat(b.slice(1))], [adj(A1, B0), () => a.concat(b)],
      [pfSame(B1, A0), () => b.concat(a.slice(1))], [adj(B1, A0), () => b.concat(a)],
    ];
    if (kind === 'road') opts.push(
      [pfSame(A1, B1), () => a.concat(rev(b).slice(1))], [adj(A1, B1), () => a.concat(rev(b))],
      [pfSame(A0, B0), () => rev(b).concat(a.slice(1))], [adj(A0, B0), () => rev(b).concat(a)]);
    const hitOpt = opts.find(o => o[0]);
    return hitOpt ? hitOpt[1]() : null;
  }
  function pfJoinAt(kind, name, hit){
    const segs = kind === 'road' ? GCCPaths.roadsAt(hit.col, hit.row) : GCCPaths.riversAt(hit.col, hit.row);
    const others = [...new Set(segs.map(s => s.name).filter(n => n && n !== name))];
    if (!others.length){ pfSetStatus(`No other ${kind === 'road' ? 'road or trail' : 'river'} at ${hexIdStr(hit.col, hit.row)}.`); return; }
    const a = pfChain(kind, name), info = pfInfo(kind, name);
    let other = null, joined = null;
    for (const o of others){ const j = pfJoinChains(kind, a, pfChain(kind, o)); if (j){ other = o; joined = j; break; } }
    if (!joined){
      pfSetStatus(kind === 'river'
        ? `${others[0]} doesn’t start where ${name} ends (or end where it starts). If it flows the wrong way, Reverse it first.`
        : `${others[0]} has no end next to an end of ${name}.`);
      return;
    }
    const clean = pfNoLoops(joined);
    if (!confirm(`Join ${other} onto ${name}? ${other} becomes part of ${name} (${clean.length} hexes) and its own name goes.`)) return;
    try {
      pfLabel(`Join ${other} onto ${name}`);
      GCCPaths.batch(() => { pfDel(kind, other); pfSave(kind, name, info, clean); });
    } catch (e){ pfSetStatus(`Not joined: ${e.message}`); return; }
    pfDisarm();
    pfRefresh(kind);
    pfSetStatus(`Joined ${other} onto ${name}: ${clean.length} hexes.`);
    showToast(`Joined ${other} onto ${name}`);
  }
  function onPfReverseClick(){
    const name = state.pfSelected; if (!name) return;
    const chain = pfChain('river', name), info = pfInfo('river', name);
    try { pfLabel(`Reverse ${name}`); GCCPaths.saveRiver(name, info.type, info.current, chain.slice().reverse()); }
    catch (e){ showToast(e.message); return; }
    pfRefresh('river');
    const s = chain[chain.length - 1];
    pfSetStatus(`${name} now rises at ${hexIdStr(s.col, s.row)} and flows the other way.`);
  }

  // ── Crossings: edge-snap on map click ──────────────────────────────────
  // Only fires while pfMode === 'crossing' && state.pfCrossingArmed.
  // Walks every adjacent pair in every river chain, finds the closest
  // edge midpoint to the click, and opens the crossing form keyed to
  // that (hexA, hexB) pair.
  function onCrossingMapClick(ev){
    if (!state.pfCrossingArmed) return;
    if (typeof screenToMap !== 'function') return;
    if (typeof GCCPaths === 'undefined') return;
    const m = screenToMap(ev.clientX, ev.clientY);
    if (!m) return;
    const hit = pfFindNearestRiverEdge(m.x, m.y);
    if (!hit){
      pfSetCrossArmStatus('No river edge near that click — try again or Cancel.');
      return;
    }
    // Subhex-authored gate (Slice 5). If either side of the edge is in
    // a subhex-authored parent, abort with a clear message.
    if (typeof GCCPaths !== 'undefined' && typeof GCCPaths.parentHasSubhexKind === 'function'){
      const a = hit.hexA, b = hit.hexB;
      const aA = GCCPaths.parentHasSubhexKind(a.col, a.row, 'river');
      const bA = GCCPaths.parentHasSubhexKind(b.col, b.row, 'river');
      if (aA || bA){
        const which = aA && bA ? `${hexIdStr(a.col,a.row)} and ${hexIdStr(b.col,b.row)}`
                    : aA       ? hexIdStr(a.col, a.row)
                    :            hexIdStr(b.col, b.row);
        pfSetCrossArmStatus(`${which} subhex-authored — edit subhex paths instead.`);
        return;
      }
    }
    pfClearCrossingHover();
    state.pfCrossingArmed = false;
    setPfCrossArmVisible(false);
    pfOpenCrossingForm({
      hexA: hit.hexA, hexB: hit.hexB, riverName: hit.riverName,
      kind: 'bridge', name: '', isEdit: false,
    });
  }
  // Returns {hexA, hexB, riverName, mid:{x,y}} of the closest river edge
  // to (mx, my) in map-space, or null if nothing within snap radius.
  function pfFindNearestRiverEdge(mx, my){
    if (typeof hexCenter !== 'function') return null;
    const snapR = (typeof cal !== 'undefined' && cal && cal.hexSize) ? cal.hexSize * 0.6 : 18;
    const snapR2 = snapR * snapR;
    let best = null, bestD2 = snapR2;
    for (const name of GCCPaths.allRiverNames()){
      const chain = GCCPaths.getRiverChain(name);
      if (!chain || chain.length < 2) continue;
      for (let i = 1; i < chain.length; i++){
        const a = chain[i-1], b = chain[i];
        const ca = hexCenter(a.col, a.row), cb = hexCenter(b.col, b.row);
        const midX = (ca.x + cb.x) * 0.5, midY = (ca.y + cb.y) * 0.5;
        const dx = midX - mx, dy = midY - my;
        const d2 = dx*dx + dy*dy;
        if (d2 < bestD2){
          bestD2 = d2;
          best = { hexA: { col:a.col, row:a.row }, hexB: { col:b.col, row:b.row }, riverName: name, mid: { x: midX, y: midY } };
        }
      }
    }
    return best;
  }

  // Snap-preview circle: tracks the mouse while crossing-arm is on.
  function onCrossingArmedMousemove(ev){
    if (!state.pfCrossingArmed) return;
    if (typeof screenToMap !== 'function') return;
    const m = screenToMap(ev.clientX, ev.clientY);
    if (!m){ pfClearCrossingHover(); return; }
    const hit = pfFindNearestRiverEdge(m.x, m.y);
    if (!hit){ pfClearCrossingHover(); return; }
    state.pfCrossingHover = { mid: hit.mid, riverName: hit.riverName };
    pfRenderCrossingHover();
  }
  function pfRenderCrossingHover(){
    pfClearCrossingHover(false);
    const h = state.pfCrossingHover;
    if (!h) return;
    const svg = document.getElementById('hex-svg');
    if (!svg || typeof mapToStage !== 'function') return;
    const ns = 'http://www.w3.org/2000/svg';
    const g = document.createElementNS(ns, 'g');
    g.id = 'path-cross-hover';
    g.style.pointerEvents = 'none';
    const s = mapToStage(h.mid.x, h.mid.y);
    const c = document.createElementNS(ns, 'circle');
    c.setAttribute('cx', s.x.toFixed(1));
    c.setAttribute('cy', s.y.toFixed(1));
    c.setAttribute('r', 6);
    c.setAttribute('class', 'path-cross-hover');
    g.appendChild(c);
    svg.appendChild(g);
  }
  function pfClearCrossingHover(resetState){
    const old = document.getElementById('path-cross-hover');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    if (resetState !== false) state.pfCrossingHover = null;
  }

  // ── Idle-state actions ─────────────────────────────────────────────────
  function onPfSelectChange(ev){
    state.pfSelected = ev.target.value || null;
    refreshPfMeta();
    refreshPfActions();
    pfHighlight();
  }
  // Idle click on the map: select the river (Rivers mode) or road (Roads mode) through the clicked hex. Clicking the
  // same hex again steps through the others there. The selection is drawn in gold on the map.
  function pfPickAtClick(ev){
    if (typeof GCCPaths === 'undefined' || typeof screenToMap !== 'function' || typeof mapToHex !== 'function') return;
    const m = screenToMap(ev.clientX, ev.clientY), hit = m && mapToHex(m.x, m.y);
    if (!hit) return;
    const road = state.pfMode === 'road';
    const segs = road ? GCCPaths.roadsAt(hit.col, hit.row) : GCCPaths.riversAt(hit.col, hit.row);
    const names = [...new Set(segs.map(s => s.name).filter(Boolean))];
    if (!names.length){ pfSetStatus(`No ${road ? 'road or trail' : 'river'} runs through ${hexIdStr(hit.col, hit.row)}.`); return; }
    const cur = road ? state.pfRoadSelected : state.pfSelected;
    const pick = names[(names.indexOf(cur) + 1) % names.length];
    if (road){ state.pfRoadSelected = pick; refreshPfRoadSelect(); }
    else { state.pfSelected = pick; refreshPfSelect(); }
    pfHighlight();
    pfSetStatus(`Selected ${pick}${names.length > 1 ? ` (${names.length} here — click again for the next)` : ''}. Edit Trace to change its course.`);
  }
  function pfHighlight(){
    const name = !state.active || state.activeTab !== 'draw' ? null : state.pfMode === 'road' ? state.pfRoadSelected : state.pfMode === 'river' ? state.pfSelected : null;
    window.GCC_PATH_SELECTED = name || null;
    document.querySelectorAll('#path-overlay .path-selected').forEach(el => el.classList.remove('path-selected'));
    if (!name) return;
    document.querySelectorAll('#path-overlay [data-name]').forEach(el => { if (el.dataset.name === name) el.classList.add('path-selected'); });
  }
  function onPfNewClick(){
    setPfFormVisible(true);
  }
  function onPfFormBegin(){
    const p = pfPanel();
    const name = (p.querySelector('#he-pf-form-name').value || '').trim();
    const type = p.querySelector('#he-pf-form-type').value;
    const current = parseInt(p.querySelector('#he-pf-form-current').value, 10) || 2;
    if (!name){ pfSetStatus('Enter a name first.'); return; }
    if (typeof GCCPaths === 'undefined'){ showToast('gcc-paths.js not loaded'); return; }
    if (GCCPaths.getRiverInfo(name)){
      if (!confirm(`A river named "${name}" already exists. Replace it?`)) return;
    }
    setPfFormVisible(false);
    pfStartTrace({ entityKind:'river', name, type, current, chain:[], isNew:true });
  }
  function onPfFormCancel(){
    setPfFormVisible(false);
  }
  function onPfEditClick(){
    if (!state.pfSelected) return;
    const info = GCCPaths.getRiverInfo(state.pfSelected);
    const chain = GCCPaths.getRiverChain(state.pfSelected) || [];
    if (!info) return;
    pfStartTrace({ entityKind:'river', name:state.pfSelected, type:info.type, current:info.current, chain, isNew:false });
  }
  function onPfDeleteClick(){
    if (!state.pfSelected) return;
    const name = state.pfSelected;
    if (!pfDeleteOrTrim('river', name)) return;
    state.pfSelected = GCCPaths.getRiverInfo(name) ? name : null;
    refreshPfSelect();
    refreshPfStats();
  }

  // ── Trace-state actions ────────────────────────────────────────────────
  function onPfUndo(){
    if (!state.pfTrace) return;
    const chain = state.pfTrace.chain;
    if (chain.length === 0) return;
    chain.pop();
    pfRenderTracePreview();
    pfUpdateTraceButtons();
    if (chain.length === 0) pfSetStatus('Cleared. Click an upstream hex to start.');
    else pfSetStatus(`${chain.length} hex${chain.length===1?'':'es'}. Click adjacent hex to extend.`);
  }
  function onPfSave(){
    const t = state.pfTrace;
    if (!t || t.chain.length === 0) return;
    try {
      pfLabel(`${t.isNew ? 'Draw' : 'Retrace'} ${t.name}`);
      if (t.entityKind === 'road') GCCPaths.saveRoad(t.name, t.kind, t.chain);
      else                          GCCPaths.saveRiver(t.name, t.type, t.current, t.chain);
    } catch (e){
      pfSetStatus(`Not saved: ${e.message}`);
      showToast('Not saved — see the editor');
      return;
    }
    if (t.entityKind === 'road') state.pfRoadSelected = t.name;
    else                          state.pfSelected     = t.name;
    pfCancelTrace();
    if (t.entityKind === 'road') refreshPfRoadSelect();
    else                          refreshPfSelect();
    refreshPfStats();
    showToast(`Saved ${t.name} (${t.chain.length} hex${t.chain.length===1?'':'es'})`);
  }
  function onPfCancel(){
    pfCancelTrace();
  }

  // ── Edit Meta (rename / retype / re-current without retracing) ─────────
  function setPfMetaFormVisible(open){
    const p = pfPanel(); if (!p) return;
    state.pfMetaOpen = open;
    p.querySelector('#he-pf-meta-form').style.display = open ? '' : 'none';
    if (open){
      pfHideAllIdles();
      const info = state.pfSelected ? GCCPaths.getRiverInfo(state.pfSelected) : null;
      if (!info){ setPfMetaFormVisible(false); return; }
      p.querySelector('#he-pf-meta-name').value    = state.pfSelected;
      p.querySelector('#he-pf-meta-type').value    = info.type;
      p.querySelector('#he-pf-meta-current').value = String(info.current);
      setTimeout(() => p.querySelector('#he-pf-meta-name').focus(), 0);
    } else {
      pfShowIdleForMode();
    }
  }
  function onPfMetaEditClick(){
    if (!state.pfSelected) return;
    setPfMetaFormVisible(true);
  }
  function onPfMetaCancel(){
    setPfMetaFormVisible(false);
  }
  function onPfMetaSave(){
    const p = pfPanel();
    const oldName = state.pfSelected;
    if (!oldName) return;
    const newName = (p.querySelector('#he-pf-meta-name').value || '').trim();
    const type    = p.querySelector('#he-pf-meta-type').value;
    const current = parseInt(p.querySelector('#he-pf-meta-current').value, 10) || 2;
    if (!newName){ showToast('Name cannot be empty'); return; }
    if (newName !== oldName && GCCPaths.getRiverInfo(newName)){
      if (!confirm(`A river named "${newName}" already exists. Overwrite it?`)) return;
    }
    const chain = GCCPaths.getRiverChain(oldName);
    if (!chain){ showToast('Chain not found'); return; }
    try {
      pfLabel(newName !== oldName ? `Rename ${oldName} to ${newName}` : `Edit ${newName}`);
      GCCPaths.batch(() => {
        if (newName !== oldName) GCCPaths.deleteRiver(oldName);
        GCCPaths.saveRiver(newName, type, current, chain);
      });
    } catch (e){
      showToast(`Save failed: ${e.message}`);
      return;
    }
    state.pfSelected = newName;
    setPfMetaFormVisible(false);
    refreshPfSelect();
    refreshPfStats();
    showToast(`Updated ${newName}`);
  }

  // ── Roads: idle UI ─────────────────────────────────────────────────────
  function refreshPfRoadSelect(){
    const sel = pfPanel()?.querySelector('#he-pf-road-select');
    if (!sel) return;
    const names = (typeof GCCPaths !== 'undefined') ? GCCPaths.allRoadNames() : [];
    const cur = state.pfRoadSelected;
    sel.innerHTML = '<option value="">— choose —</option>' +
      names.map(n => {
        const info = GCCPaths.getRoadInfo(n);
        const tag = info?.isOverride ? ' ●' : '';
        return `<option value="${n}">${n}${tag}</option>`;
      }).join('');
    if (cur && names.includes(cur)) sel.value = cur;
    else state.pfRoadSelected = null;
    refreshPfRoadMeta();
    refreshPfRoadActions();
  }
  function refreshPfRoadMeta(){
    const el = pfPanel()?.querySelector('#he-pf-road-meta');
    if (!el) return;
    if (!state.pfRoadSelected){ el.textContent = 'No road selected.'; return; }
    const info = GCCPaths.getRoadInfo(state.pfRoadSelected);
    if (!info){ el.textContent = '—'; return; }
    const tag = info.isOverride ? ' (override)' : info.isBase ? ' (base)' : '';
    el.textContent = `${info.kind} · ${info.hexCount} hexes${tag}`;
  }
  function refreshPfRoadActions(){
    const p = pfPanel(); if (!p) return;
    const has = !!state.pfRoadSelected;
    const authored = has ? _selectedRoadAuthoredParents() : [];
    const locked = has && authored.length > 0;
    p.querySelector('#he-pf-road-edit').disabled      = !has;
    p.querySelector('#he-pf-road-meta-edit').disabled = !has;
    p.querySelector('#he-pf-road-delete').disabled    = !has;
    p.querySelector('#he-pf-road-delete').title       = locked ? 'Deletes the parts outside the subhex-edited hexes' : '';
    p.querySelector('#he-pf-road-split').disabled     = !has;
    p.querySelector('#he-pf-road-join').disabled      = !has;
    const banner = p.querySelector('#he-pf-road-banner');
    if (banner){
      if (locked){
        banner.innerHTML = _authoringBannerHtml('road', authored);
        banner.style.display = '';
        _wireBannerButtons(banner);
      } else {
        banner.innerHTML = '';
        banner.style.display = 'none';
      }
    }
  }
  function setPfRoadFormVisible(open){
    const p = pfPanel(); if (!p) return;
    state.pfRoadFormOpen = open;
    p.querySelector('#he-pf-road-form').style.display = open ? '' : 'none';
    if (open){
      pfHideAllIdles();
      p.querySelector('#he-pf-road-form-name').value = '';
      p.querySelector('#he-pf-road-form-kind').value = 'road';
      setTimeout(() => p.querySelector('#he-pf-road-form-name').focus(), 0);
    } else {
      pfShowIdleForMode();
    }
  }
  function setPfRoadMetaFormVisible(open){
    const p = pfPanel(); if (!p) return;
    state.pfRoadMetaOpen = open;
    p.querySelector('#he-pf-road-meta-form').style.display = open ? '' : 'none';
    if (open){
      pfHideAllIdles();
      const info = state.pfRoadSelected ? GCCPaths.getRoadInfo(state.pfRoadSelected) : null;
      if (!info){ setPfRoadMetaFormVisible(false); return; }
      p.querySelector('#he-pf-road-meta-name').value = state.pfRoadSelected;
      p.querySelector('#he-pf-road-meta-kind').value = info.kind;
      setTimeout(() => p.querySelector('#he-pf-road-meta-name').focus(), 0);
    } else {
      pfShowIdleForMode();
    }
  }
  function onPfRoadSelectChange(ev){
    state.pfRoadSelected = ev.target.value || null;
    refreshPfRoadMeta();
    refreshPfRoadActions();
    pfHighlight();
  }
  function onPfRoadNewClick(){
    setPfRoadFormVisible(true);
  }
  function onPfRoadFormBegin(){
    const p = pfPanel();
    const name = (p.querySelector('#he-pf-road-form-name').value || '').trim();
    const kind = p.querySelector('#he-pf-road-form-kind').value;
    if (!name){ pfSetStatus('Enter a name first.'); return; }
    if (typeof GCCPaths === 'undefined'){ showToast('gcc-paths.js not loaded'); return; }
    if (GCCPaths.getRoadInfo(name)){
      if (!confirm(`A road named "${name}" already exists. Replace it?`)) return;
    }
    setPfRoadFormVisible(false);
    pfStartTrace({ entityKind:'road', name, kind, chain:[], isNew:true });
  }
  function onPfRoadFormCancel(){
    setPfRoadFormVisible(false);
  }
  function onPfRoadEditClick(){
    if (!state.pfRoadSelected) return;
    const info = GCCPaths.getRoadInfo(state.pfRoadSelected);
    const chain = GCCPaths.getRoadChain(state.pfRoadSelected) || [];
    if (!info) return;
    pfStartTrace({ entityKind:'road', name:state.pfRoadSelected, kind:info.kind, chain, isNew:false });
  }
  function onPfRoadDeleteClick(){
    if (!state.pfRoadSelected) return;
    const name = state.pfRoadSelected;
    if (!pfDeleteOrTrim('road', name)) return;
    state.pfRoadSelected = GCCPaths.getRoadInfo(name) ? name : null;
    refreshPfRoadSelect();
    refreshPfStats();
  }
  function onPfRoadMetaEditClick(){
    if (!state.pfRoadSelected) return;
    setPfRoadMetaFormVisible(true);
  }
  function onPfRoadMetaCancel(){
    setPfRoadMetaFormVisible(false);
  }
  function onPfRoadMetaSave(){
    const p = pfPanel();
    const oldName = state.pfRoadSelected;
    if (!oldName) return;
    const newName = (p.querySelector('#he-pf-road-meta-name').value || '').trim();
    const kind    = p.querySelector('#he-pf-road-meta-kind').value;
    if (!newName){ showToast('Name cannot be empty'); return; }
    if (newName !== oldName && GCCPaths.getRoadInfo(newName)){
      if (!confirm(`A road named "${newName}" already exists. Overwrite it?`)) return;
    }
    const chain = GCCPaths.getRoadChain(oldName);
    if (!chain){ showToast('Chain not found'); return; }
    try {
      pfLabel(newName !== oldName ? `Rename ${oldName} to ${newName}` : `Edit ${newName}`);
      GCCPaths.batch(() => {
        if (newName !== oldName) GCCPaths.deleteRoad(oldName);
        GCCPaths.saveRoad(newName, kind, chain);
      });
    } catch (e){
      showToast(`Save failed: ${e.message}`);
      return;
    }
    state.pfRoadSelected = newName;
    setPfRoadMetaFormVisible(false);
    refreshPfRoadSelect();
    refreshPfStats();
    showToast(`Updated ${newName}`);
  }

  // ── Mode tabs (river / road / crossing) ────────────────────────────────
  function onPfModeClick(mode){
    if (!mode || mode === state.pfMode) return;
    // Tear down whatever was active in the previous mode.
    if (state.pfMode === 'river'){
      pfCancelTrace();
      setPfFormVisible(false);
      setPfMetaFormVisible(false);
    } else if (state.pfMode === 'road'){
      pfCancelTrace();
      setPfRoadFormVisible(false);
      setPfRoadMetaFormVisible(false);
    } else if (state.pfMode === 'crossing'){
      pfCancelCrossing();
    }
    state.pfMode = mode;
    setTimeout(pfHighlight, 0);
    const p = pfPanel(); if (!p) return;
    p.querySelectorAll('.he-pf-mode').forEach(b =>
      b.classList.toggle('active', b.dataset.pfmode === mode));
    pfShowIdleForMode();
    if (mode === 'river'){
      refreshPfSelect();
    } else if (mode === 'road'){
      refreshPfRoadSelect();
    } else if (mode === 'crossing'){
      refreshPfCrossSelect();
    }
  }

  // ── Crossings: idle UI ─────────────────────────────────────────────────
  function refreshPfCrossSelect(){
    const sel = pfPanel()?.querySelector('#he-pf-cross-select');
    if (!sel) return;
    const list = (typeof GCCPaths !== 'undefined' && typeof GCCPaths.allCrossings === 'function')
      ? GCCPaths.allCrossings() : [];
    list.sort((a, b) => crossingLabel(a).localeCompare(crossingLabel(b)));
    const cur = state.pfCrossingSelected;
    sel.innerHTML = '<option value="">— choose —</option>' +
      list.map(c => `<option value="${c.key}">${crossingLabel(c)}</option>`).join('');
    if (cur && list.some(c => c.key === cur)) sel.value = cur;
    else state.pfCrossingSelected = null;
    refreshPfCrossMeta();
    refreshPfCrossActions();
  }
  function crossingLabel(c){
    const kCap = c.kind.charAt(0).toUpperCase() + c.kind.slice(1);
    const where = `${hexIdStr(c.hexA.col, c.hexA.row)}↔${hexIdStr(c.hexB.col, c.hexB.row)}`;
    return c.name ? `${c.name} (${c.kind}) — ${where}` : `${kCap} @ ${where}`;
  }
  function findCrossingByKey(key){
    if (!key || typeof GCCPaths === 'undefined' || typeof GCCPaths.allCrossings !== 'function') return null;
    return GCCPaths.allCrossings().find(c => c.key === key) || null;
  }
  function refreshPfCrossMeta(){
    const el = pfPanel()?.querySelector('#he-pf-cross-meta');
    if (!el) return;
    if (!state.pfCrossingSelected){ el.textContent = 'No crossing selected.'; return; }
    const c = findCrossingByKey(state.pfCrossingSelected);
    if (!c){ el.textContent = '—'; return; }
    const river = GCCPaths.riverNameOnEdge(c.hexA.col, c.hexA.row, c.hexB.col, c.hexB.row);
    const where = `${hexIdStr(c.hexA.col, c.hexA.row)}↔${hexIdStr(c.hexB.col, c.hexB.row)}`;
    const head = `${c.kind} · ${where}${river ? ` · over ${river}` : ' · (no river)'}`;
    if (c.notes){
      el.innerHTML = '';
      const h = document.createElement('div'); h.textContent = head;
      const n = document.createElement('div'); n.className = 'he-pf-cross-meta-notes'; n.textContent = c.notes;
      el.appendChild(h); el.appendChild(n);
    } else {
      el.textContent = head;
    }
  }
  // Returns authored parents for the currently-selected crossing, if
  // either of its two hexes' parents are subhex-authored.
  function _selectedCrossingAuthoredParents(){
    if (!state.pfCrossingSelected) return [];
    const c = findCrossingByKey(state.pfCrossingSelected);
    if (!c) return [];
    return _authoredParentsInChain([c.hexA, c.hexB]);
  }
  function refreshPfCrossActions(){
    const p = pfPanel(); if (!p) return;
    const has = !!state.pfCrossingSelected;
    const authored = has ? _selectedCrossingAuthoredParents() : [];
    const locked = has && authored.length > 0;
    p.querySelector('#he-pf-cross-edit').disabled   = !has || locked;
    p.querySelector('#he-pf-cross-delete').disabled = !has || locked;
    const banner = p.querySelector('#he-pf-cross-banner');
    if (banner){
      if (locked){
        banner.innerHTML = _authoringBannerHtml('crossing', authored);
        banner.style.display = '';
        _wireBannerButtons(banner);
      } else {
        banner.innerHTML = '';
        banner.style.display = 'none';
      }
    }
  }
  function onPfCrossSelectChange(ev){
    state.pfCrossingSelected = ev.target.value || null;
    refreshPfCrossMeta();
    refreshPfCrossActions();
  }
  function onPfCrossNewClick(){
    pfArmCrossing();
  }
  function onPfCrossEditClick(){
    if (!state.pfCrossingSelected) return;
    const c = findCrossingByKey(state.pfCrossingSelected);
    if (!c) return;
    const river = GCCPaths.riverNameOnEdge(c.hexA.col, c.hexA.row, c.hexB.col, c.hexB.row);
    pfOpenCrossingForm({
      hexA: c.hexA, hexB: c.hexB, riverName: river,
      kind: c.kind, name: c.name || '', notes: c.notes || '', isEdit: true,
    });
  }
  function onPfCrossDeleteClick(){
    if (!state.pfCrossingSelected) return;
    const c = findCrossingByKey(state.pfCrossingSelected);
    if (!c) return;
    const lbl = crossingLabel(c);
    if (!confirm(`Delete ${lbl}?`)) return;
    GCCPaths.deleteCrossing(c.hexA.col, c.hexA.row, c.hexB.col, c.hexB.row);
    state.pfCrossingSelected = null;
    refreshPfCrossSelect();
    refreshPfStats();
    showToast('Crossing deleted');
  }

  // ── Crossings: arm + form lifecycle ────────────────────────────────────
  function setPfCrossArmVisible(on){
    const p = pfPanel(); if (!p) return;
    p.querySelector('#he-pf-cross-arm').style.display  = on ? '' : 'none';
    p.querySelector('#he-pf-cross-idle').style.display = on ? 'none' : '';
  }
  function setPfCrossFormVisible(on){
    const p = pfPanel(); if (!p) return;
    p.querySelector('#he-pf-cross-form').style.display = on ? '' : 'none';
    p.querySelector('#he-pf-cross-idle').style.display = on ? 'none' : '';
  }
  function pfSetCrossArmStatus(msg){
    const el = pfPanel()?.querySelector('#he-pf-cross-arm-status');
    if (el) el.textContent = msg;
  }
  function pfArmCrossing(){
    state.pfCrossingArmed = true;
    state.pfCrossingFormCtx = null;
    setPfCrossArmVisible(true);
    setPfCrossFormVisible(false);
    pfSetCrossArmStatus('Click a river edge to drop a crossing.');
    window.addEventListener('mousemove', onCrossingArmedMousemove);
  }
  function pfCancelCrossing(){
    state.pfCrossingArmed = false;
    state.pfCrossingFormCtx = null;
    pfClearCrossingHover();
    window.removeEventListener('mousemove', onCrossingArmedMousemove);
    setPfCrossArmVisible(false);
    setPfCrossFormVisible(false);
  }
  function onPfCrossArmCancel(){
    pfCancelCrossing();
  }
  function pfOpenCrossingForm(ctx){
    state.pfCrossingArmed = false;
    state.pfCrossingFormCtx = ctx;
    pfClearCrossingHover();
    window.removeEventListener('mousemove', onCrossingArmedMousemove);
    setPfCrossArmVisible(false);
    setPfCrossFormVisible(true);
    const p = pfPanel(); if (!p) return;
    p.querySelector('#he-pf-cross-form-title').textContent = ctx.isEdit ? 'Edit Crossing' : 'New Crossing';
    const where = `${hexIdStr(ctx.hexA.col, ctx.hexA.row)}↔${hexIdStr(ctx.hexB.col, ctx.hexB.row)}`;
    const river = ctx.riverName ? ` over ${ctx.riverName}` : '';
    p.querySelector('#he-pf-cross-form-loc').textContent = `${where}${river}`;
    p.querySelector('#he-pf-cross-form-kind').value = ctx.kind || 'bridge';
    p.querySelector('#he-pf-cross-form-name').value = ctx.name || '';
    p.querySelector('#he-pf-cross-form-notes').value = ctx.notes || '';
    setTimeout(() => p.querySelector('#he-pf-cross-form-name').focus(), 0);
  }
  function onPfCrossFormCancel(){
    pfCancelCrossing();
  }
  function onPfCrossFormSave(){
    const ctx = state.pfCrossingFormCtx;
    if (!ctx){ pfCancelCrossing(); return; }
    const p = pfPanel();
    const kind = p.querySelector('#he-pf-cross-form-kind').value;
    const name = (p.querySelector('#he-pf-cross-form-name').value || '').trim();
    const notes = (p.querySelector('#he-pf-cross-form-notes').value || '').trim();
    try {
      GCCPaths.saveCrossing(ctx.hexA.col, ctx.hexA.row, ctx.hexB.col, ctx.hexB.row, kind, name, notes);
    } catch (e){
      showToast(`Save failed: ${e.message}`);
      return;
    }
    // Re-derive the canonical key under owner hex so the dropdown selects this row.
    const owner = GCCPaths.ownerHex(ctx.hexA.col, ctx.hexA.row, ctx.hexB.col, ctx.hexB.row);
    const ownerIsA = (owner.col === ctx.hexA.col && owner.row === ctx.hexA.row);
    const nbCol = ownerIsA ? ctx.hexB.col : ctx.hexA.col;
    const nbRow = ownerIsA ? ctx.hexB.row : ctx.hexA.row;
    const e = GCCPaths.edgeBetween(owner.col, owner.row, nbCol, nbRow);
    state.pfCrossingSelected = `${owner.col}-${owner.row}-${e}`;
    pfCancelCrossing();
    refreshPfCrossSelect();
    refreshPfStats();
    showToast(ctx.isEdit ? 'Crossing updated' : `Saved ${kind}${name ? ` "${name}"` : ''}`);
  }

  // ── Bulk actions ───────────────────────────────────────────────────────
  // Export: two drop-in data files with this browser's edits baked in — gcc-world-roads.js (every road and trail) and
  // gcc-world-rivers.js (every river and crossing). Copy both over the files in gcc\, commit, then Reset here.
  function onPfExport(){
    if (typeof GCCPaths === 'undefined') return;
    const stamp = new Date().toISOString().slice(0, 10);
    const roads = GCCPaths.allRoadNames().map(n => ({ name: n, kind: (GCCPaths.getRoadInfo(n) || {}).kind || 'road',
      chain: (GCCPaths.getRoadChain(n) || []).map(h => [h.col, h.row]) })).filter(r => r.chain.length > 1);
    const rivers = GCCPaths.allRiverNames().map(n => { const i = GCCPaths.getRiverInfo(n) || {};
      return { name: n, type: i.type || 'river', current: i.current || 2, chain: (GCCPaths.getRiverChain(n) || []).map(h => [h.col, h.row]) }; });
    const crossings = {};
    GCCPaths.allCrossings().forEach(c => { crossings[c.key] = { kind: c.kind, name: c.name || '', notes: c.notes || '' }; });
    downloadText('gcc-world-roads.js', `// gcc-world-roads.js — exported from the Hex Editor on ${stamp} (the generated network plus the GM's edits).\n` +
      `// ${roads.filter(r => r.kind === 'road').length} roads, ${roads.filter(r => r.kind !== 'road').length} trails. Loaded by gcc-paths.js as its base roads.\n` +
      `window.GCC_WORLD_ROADS = ${JSON.stringify({ version: 'gm-' + stamp, roads })};\n`);
    setTimeout(() => downloadText('gcc-world-rivers.js', `// gcc-world-rivers.js — exported from the Hex Editor on ${stamp}: every river (chain upstream to downstream) and\n` +
      `// crossing (key = ownerCol-ownerRow-edge). Loaded by gcc-paths.js as its base rivers and crossings.\n` +
      `window.GCC_WORLD_RIVERS = ${JSON.stringify({ version: 'gm-' + stamp, rivers, crossings })};\n`), 400);
    showToast('Downloaded gcc-world-roads.js and gcc-world-rivers.js — copy both into gcc\\, then Reset here');
    const data = GCCPaths.exportOverrides();
    const blob = JSON.stringify(data, null, 2);
    console.log('── gcc-paths.js overrides ──');
    console.log(blob);
    if (navigator.clipboard) navigator.clipboard.writeText(blob).then(
      () => showToast('Path overrides copied to clipboard (also in console)'),
      () => showToast('Path overrides printed to console')
    );
    else showToast('Path overrides printed to console');
  }
  function onPfReset(){
    if (typeof GCCPaths === 'undefined') return;
    const data = GCCPaths.exportOverrides();
    const crossKeys = data.crossings ? Object.keys(data.crossings) : [];
    const roadOver  = data.roads ? Object.keys(data.roads).length : 0;
    const roadDel   = data.deletedRoads ? data.deletedRoads.length : 0;
    const n = Object.keys(data.rivers).length + data.deletedRivers.length
            + crossKeys.length + roadOver + roadDel;
    if (n === 0){ showToast('No path overrides to clear'); return; }
    if (!confirm(`Clear ${n} path override${n===1?'':'s'}? Base rivers will be restored.`)) return;
    GCCPaths.clearOverrides();
    state.pfSelected = null;
    state.pfRoadSelected = null;
    state.pfCrossingSelected = null;
    pfCancelTrace();
    pfCancelCrossing();
    refreshPfSelect();
    refreshPfRoadSelect();
    refreshPfStats();
    if (state.pfMode === 'crossing') refreshPfCrossSelect();
    showToast('Path overrides cleared');
  }

  // ── Server bar (gcc-map-layers.js): draft autosave status, Publish, Discard draft ──
  function wireServerBar(p){
    const line = p.querySelector('#he-srv-line'), pubBtn = p.querySelector('#he-srv-publish'), disBtn = p.querySelector('#he-srv-discard');
    if (!window.GCCMapLayers){ line.textContent = 'Saved in this browser only (server sync not loaded).'; pubBtn.style.display = disBtn.style.display = 'none'; return; }
    const t = ms => ms ? new Date(ms).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';
    GCCMapLayers.onChange(st => {
      const u = p.querySelector('#he-undo'), r = p.querySelector('#he-redo');
      if (u){ u.disabled = !st.undoLabel || !!state.pfTrace; u.title = st.undoLabel ? `Undo ${st.undoLabel} (Ctrl+Z)` : 'Nothing to undo'; }
      if (r){ r.disabled = !st.redoLabel || !!state.pfTrace; r.title = st.redoLabel ? `Redo ${st.redoLabel} (Ctrl+Y)` : 'Nothing to redo'; }
      if (!st.signedIn){ line.innerHTML = 'Not signed in — edits are saved in this browser only. <b>Sign in</b> (top right) to publish them.'; pubBtn.disabled = disBtn.disabled = true; pubBtn.title = 'Sign in as a GM to publish'; return; }
      if (!st.isGM){ line.textContent = 'Signed in, but not as a GM: edits stay in this browser.'; pubBtn.disabled = disBtn.disabled = true; pubBtn.title = 'Only a GM can publish'; return; }
      pubBtn.title = 'Make these edits live on every player\'s map';
      const d = { pending: 'Saving draft…', saved: 'Draft saved ' + t(st.savedAt), failed: 'Draft NOT saved — check your connection', none: 'No draft yet' }[st.draft] || '';
      const layers = st.unpublished.slice();
      if (st.subhexDirty) layers.push(`subhex (${st.subhexDirty})`);
      else if (st.subhexNotSent) layers.push('subhex (not yet sent to players)');
      else if (st.subhexStale) layers.push('subhex (changes not yet sent to players)');
      const un = layers.length ? 'Unpublished: ' + layers.join(', ') + (st.undoCount ? ` · ${st.undoCount} change${st.undoCount === 1 ? '' : 's'} this session` : '') : 'Nothing unpublished';
      line.innerHTML = d + ' · ' + un + '<br><span class="he-srv-sub">Last published ' + t(st.publishedAt)
        + (st.subhexDirty ? ' · subhex edits stay in this browser until you publish' : '')
        + (st.subhexForPlayers && st.subhexForPlayers.counts ? ` · players' subhex copy: ${st.subhexForPlayers.counts.cells} cells, ${st.subhexForPlayers.counts.paths} paths` : '') + '</span>';
      pubBtn.disabled = !layers.length;
      disBtn.disabled = !st.unpublished.length;
      disBtn.title = st.subhexDirty ? 'Discards Hex Editor edits only — subhex edits are undone with Undo' : '';
      line.classList.toggle('warn', st.draft === 'failed');
    });
    pubBtn.onclick = async () => {
      const st = GCCMapLayers.getStatus();
      const what = st.unpublished.slice(); if (st.subhexDirty) what.push(`${st.subhexDirty} subhex change${st.subhexDirty === 1 ? '' : 's'}`); else if (st.subhexNotSent || st.subhexStale) what.push('the subhex layer');
      if (!confirm('Publish your edits (' + what.join(', ') + ') to every player\'s map?')) return;
      pubBtn.disabled = true;
      try { const r = await GCCMapLayers.publish(); showToast(r.ok ? 'Map edits published' + (r.subhex ? ' (with subhex)' : '') : r.reason); }
      catch (e){ console.error(e); showToast('Publish failed. Check the draft status and retry.'); }
      finally {const now=GCCMapLayers.getStatus();pubBtn.disabled=!(now.signedIn && now.isGM && (now.unpublished.length || now.subhexDirty || now.subhexNotSent || now.subhexStale));}
      refreshAfterServer();
    };
    disBtn.onclick = async () => {
      if (!confirm('Discard unpublished world edits and clear Undo history? Local 3-mile edits will remain. Use Undo first for moves that affect both scales.')) return;
      await GCCMapLayers.discardDraft(); refreshAfterServer(); showToast('World draft discarded. Local edits retained.');
    };
    window.addEventListener('gcc-map-layers-changed', refreshAfterServer);
  }
  // ── Scale: 30-mile tools or subhex tools (gcc-subhex-edit.js) ──
  function subhexOnMap(){ return document.body.classList.contains('subhex-on'); }
  function syncScale(){
    const p = state.panelEl; if (!p) return;
    const sub = state.active && subhexOnMap() && !!window.GCCSubhexEdit;
    if (!state.active || sub === p.classList.contains('he-subhex')) return;
    clearSelection();
    finishStroke();
    if (tool==='paint'){
      if (sub){
        if (!GCCSubhexEdit.useTerrain(state.paintTerrain)) tool='inspect';
      } else {
        const t=GCCSubhexEdit.terrain();
        if ([...p.querySelectorAll('.he-swatch')].some(b=>b.dataset.terrain===t)) setPaintTerrain(t);
        else tool='inspect';
      }
      if (tool==='inspect') showToast('That terrain is unavailable at this scale. Select a new brush.');
    }
    p.classList.toggle('he-subhex', sub);
    if (sub){
      // leave the 30-mile tool cleanly: no trace, no region paint over the cells
      pfDisarm();
      ['landmarks', 'paint', 'outline', 'draw'].forEach(t => document.body.classList.remove('he-tab-' + t));
      setActiveTab('inspect');
      window.GCC_PATH_SELECTED = null;
      if (!state.subMounted){ GCCSubhexEdit.mount(p.querySelector('#he-sub')); state.subMounted = true; }
      GCCSubhexEdit.setOn(true);
    } else {
      if (window.GCCSubhexEdit) GCCSubhexEdit.setOn(false);
    }
    const def=tools.find(t=>t[0]===tool);
    chooseTool(sub || def[2] ? tool : 'inspect');
  }
  window.addEventListener('gcc-subhex-shown', () => syncScale());

  function refreshAfterServer(){
    if(state.activeTab==="unified" && state.panelEl) worldPaths();
    if (!state.panelEl) return;
    try { updatePaintStats(); refreshSelect(); refreshPfSelect(); refreshPfRoadSelect(); refreshPfStats(); if (typeof refreshRegionSelect === 'function') refreshRegionSelect(); } catch (e) {}
  }

  // ── Enter / exit mode ────────────────────────────────────────────────────
  function enter(){
    if (state.active) return;
    if (typeof GCCLandmarks === 'undefined'){
      (typeof showToast === 'function' ? showToast : alert)('gcc-landmarks.js not loaded');
      return;
    }
    state.active = true;
    document.body.classList.add('he-editing');
    if (!state.panelEl) buildPanel();
    else {
      state.panelEl.style.display = 'flex';
      // Re-clamp position into viewport in case browser was resized while
      // the panel was hidden (restore() clamps via place()).
      if (state.heDrag) state.heDrag.restore();
    }
    fitPanel();
    refreshSelect();
    const wrap = document.getElementById('map-wrap');
    if (wrap){
      wrap.addEventListener('click', onMapClick, true);
      // Paint drag: mousedown must be capture-phase on the wrap to beat the
      // map's bubble-phase pan-arming handler. mousemove/mouseup live on
      // window so we catch the drag even if the cursor leaves the wrap.
      wrap.addEventListener('mousedown', onPaintMousedown, true);
      wrap.addEventListener('mousedown', onOutlineMousedown, true);
      wrap.addEventListener('mousedown', onPathsMousedown, true);
      window.addEventListener('mousemove', onPathsMousemove);
      window.addEventListener('mouseup', onPathsMouseup);
      window.addEventListener('mousemove', onPaintMousemove);
      window.addEventListener('mousemove', onOutlineMousemove);
      window.addEventListener('mouseup', onPaintMouseup);
      window.addEventListener('mouseup', onOutlineMouseup);
    }
    document.addEventListener('keydown', onKey, true);
    const btn = document.getElementById('btn-hex-edit');
    if (btn) btn.classList.add('active');
    tool='inspect';
    syncScale();
    chooseTool('inspect');
    try { if (window.GCCSubhexEdit && GCCSubhexEdit.reconcileLandmarks && GCCSubhexEdit.reconcileLandmarks().length){ refreshSelect(); redrawOverlay(); } } catch(e){ console.warn('[hex-edit] landmark reconcile failed', e); }
    LOG('entered, activeTab=', state.activeTab);
  }

  function exit(){
    pendingTrace=null;
    finishStroke();
    clearSelection();
    if (window.GCCSubhexEdit) GCCSubhexEdit.setOn(false);
    if (state.panelEl) state.panelEl.classList.remove('he-subhex');
    ['landmarks', 'paint', 'outline', 'draw'].forEach(t => document.body.classList.remove('he-tab-' + t));
    window.GCC_PATH_SELECTED = null;
    document.querySelectorAll('#path-overlay .path-selected').forEach(el => el.classList.remove('path-selected'));
    if (!state.active) return;
    state.active = false;
    document.body.classList.remove('he-editing');
    document.body.classList.remove('he-painting');
    state.paintDragging = false;
    state.lastPaintKey = null;
    state.rgDragging = false;
    state.rgLastKey = null;
    if (state.activeTab === 'outline'){
      restoreTerrainOverlay();
      clearTraceOverlay();
    }
    if (state.activeTab === 'draw'){
      pfCancelTrace();
      pfCancelCrossing();
      setPfFormVisible(false);
      setPfMetaFormVisible(false);
      setPfRoadFormVisible(false);
      setPfRoadMetaFormVisible(false);
    }
    document.body.classList.remove('he-pathing');
    if (state.panelEl) state.panelEl.style.display = 'none';
    const wrap = document.getElementById('map-wrap');
    if (wrap){
      wrap.removeEventListener('click', onMapClick, true);
      wrap.removeEventListener('mousedown', onPaintMousedown, true);
      wrap.removeEventListener('mousedown', onOutlineMousedown, true);
      wrap.removeEventListener('mousedown', onPathsMousedown, true);
    }
    window.removeEventListener('mousemove', onPathsMousemove);
    window.removeEventListener('mouseup', onPathsMouseup);
    state.pfDrag = null; pfDisarm();
    window.removeEventListener('mousemove', onPaintMousemove);
    window.removeEventListener('mousemove', onOutlineMousemove);
    window.removeEventListener('mouseup', onPaintMouseup);
    window.removeEventListener('mouseup', onOutlineMouseup);
    document.removeEventListener('keydown', onKey, true);
    const btn = document.getElementById('btn-hex-edit');
    if (btn) btn.classList.remove('active');
  }

  function toggle(){ state.active ? exit() : enter(); }

  function onKey(e){
    if(state.sampling && e.key==='Escape'){setPaintTerrain(state.paintTerrain);e.preventDefault();return;}
    if (e.key === 'Escape'){
      if (state.pfArmed){ pfDisarm(); pfSetStatus('Cancelled.'); e.preventDefault(); return; }
      exit(); return;
    }
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = (e.key || '').toLowerCase();
    if (k !== 'z' && k !== 'y') return;
    const t = e.target, tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;   // let fields undo their own typing
    e.preventDefault(); e.stopPropagation();
    const redo = k === 'y' || e.shiftKey;
    // While tracing, Ctrl+Z steps back through the trace itself.
    if (!redo && state.activeTab === 'draw' && state.pfTrace){ onPfUndo(); return; }
    if (!redo && state.activeTab === 'outline' && state.rgMode === 'trace' && state.rgTrace.length){ onRgTraceUndo(); return; }
    histStep(redo ? 'redo' : 'undo');
  }

  // ── React to subhex changes (Slice 5) ────────────────────────────────────
  // If the GM authors a subhex path or lake while the hex-editor is
  // open, the banners and disabled states should update without
  // requiring the user to re-select. Listen for gcc-subhex-changed
  // (fired by GCCSubhexData / GCCSubhexPaths on every write) and
  // refresh whichever paths-mode panel is currently visible.
  if (typeof window !== 'undefined' && window.addEventListener){
    window.addEventListener('gcc-subhex-changed', () => {
      if (!state.panelEl) return;     // editor closed
      try { refreshPfActions(); } catch(e){}
      try { refreshPfRoadActions(); } catch(e){}
      try { refreshPfCrossActions(); } catch(e){}
    });
  }

  // ── Wire toolbar button after DOM ready ──────────────────────────────────
  function wire(){
    const btn = document.getElementById('btn-hex-edit');
    if (btn){ btn.addEventListener('click', toggle); LOG('✓ #btn-hex-edit wired'); }
    else { LOG('✗ #btn-hex-edit not found — toolbar button missing?'); }
  }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', wire);
  else wire();

  window.GCCHexEdit = { enter, exit, toggle, setActiveTab(id){
    const def=tools.find(t=>t[2]===id);
    if (state.active && def) chooseTool(def[0]);
  }, isActive: () => state.active, syncScale, chooseTool };
})();
