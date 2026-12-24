// gcc-voyage.js v0.34.6 — Voyage V20, owned sloops and sailing watches
// Stop at scheduled ports, preserve linked vessels, and pause for table combat.
// v0.15.0: storm-day pipeline to Seafaring RAW.
//   - Ship Sailing is its own Setup skill (was the Nav Skill roll).
//   - Storm/hurricane days: d6 storm Force, Ship Sailing at −1 (Force 5)
//     or −2 (Force 6); a failure costs 1 hull (2 in a hurricane). Gales
//     carry no Ship Sailing check or hull loss.
//   - Storm drift d10×10 mi every storm/hurricane day, not only on a
//     failed check (gcc-weather v0.2.3 drops the 2d10×10 hurricane drift
//     and drives the ship at double movement in a hurricane).
//   - Wind Damage Table rolls every gale/storm/hurricane day at the Setup
//     exposure: RAW (every 6-hour watch), one watch, or reduced (house,
//     ¼ watch — the default). Resolved even when engaged or dead in the
//     water.
//   - Waterspout: 5% strike; a strike is four Ship Sailing checks at
//     double severity (2 hull each failure) and 3d6 to those on deck.
//   Not yet: −2 per 1,000 mi without maintenance (no maintenance model).
// v0.14.1: Seafaring audit bug fixes.
//   - Port-call customs: the rolled 2d10% rate is what sales are charged
//     (exposed as customsRatePct for gcc-voyage-cargo v0.2.2).
//   - Squalls no longer always count as storm hazards; the hazard tier
//     keys on wind speed (weather hazardLevel), matching gcc-weather v0.2.1.
//   - Sailing speed in non-hazard wind uses the Seafaring optional wind
//     rule (no sail under 5 mph, −4 mi/day per 10 mph under 20, +8 per 10
//     over 30) times the weather's precipitation multiplier, plus wet
//     sails. Gale/storm/hurricane keep the weather force multipliers.
//   - Small Sailing Ship 50 mi/day (was 30); Cog 35 (was 36).
//   - Lake (fresh water) gets three encounter checks a day, like rivers.
//   - Wind Damage Table comment corrected: the ÷4 is a house reduction,
//     not one watch of RAW exposure.
// v0.14.0: port call flow + HUD + newest-first feed.
//   - Feed is newest-first: today's card renders directly under the HUD,
//     no scrolling to see the day's results. Pill/auto-scroll machinery
//     removed (last 30 days shown; full history archives with the voyage).
//   - Status strip becomes a HUD: hull / hold (loads + value at cost from
//     the cargo manifest) / purse (linked Finance account balance when
//     resolvable, with queued dues shown against it), plus crew quality,
//     ship quality, and next-port line.
//   - Port call card (Seafaring Trade Summary as a checklist) appears on
//     every arrival: ① Harbor fees — entrance d10+10 gp, berth 1 gp/hull/
//     day (80% available, else 5 gp/day at anchor), pilot 1 gp/hull for
//     large ships — rolled on arrival, queued to the Voyage Ledger with
//     one click (backlog #2 lands here). ② Customs — hold appraised at
//     cost, 2d10% rate; Declare, or Smuggle: d20 vs Smuggling skill
//     (Setup input) minus port-size modifier; success waives customs at
//     this port for the whole call (gcc-voyage-cargo v0.2.1 consults
//     GCCVoyage.customsStatus), failure posts a fine at 10x the customs
//     due, per the Smuggling proficiency. ③ Trade / ④ Repairs — live
//     state (merchants in port, damaged HP + gp) with jump buttons.
//     ⑤ Depart — Advance 1 Day (End Voyage at the final port).
//   - v.portCall is created on stopover/final arrival and by Make Port;
//     it clears on the first sailed day after departure.
//   RAW gaps deferred to v0.15 (port-days subsystem): repair day costs,
//   resupply, wages, shore leave.
// v0.13.0: helm redesign — needed info always visible, results always seen.
//   During an active voyage the Voyage tab becomes a helm:
//   - Sticky status strip (day/date, hull bar, effective speed with
//     condition note, weather line, LEAKING/MAST badges) plus a port
//     progress strip with the ship's position along the route and the
//     next port's ETA.
//   - Alert banner: critical events (capsize, sank, mast, sprung beams,
//     dead in water, arrivals, made port) push v.alerts[]; the newest
//     unacknowledged one pins under the strip until dismissed — a +7 run
//     can no longer scroll a mast snap past unseen.
//   - Event feed: the live log renders as day cards in the play surface
//     (newest at bottom, severity-colored borders, port cards carry
//     Ledger/Market jump buttons that scroll to the finance/cargo cards
//     below). Auto-scrolls unless the user scrolled up, in which case a
//     "new events" pill appears. Feed appends incrementally; scroll
//     position survives re-renders.
//   - Panel-level helm footer (visible on the Voyage tab): Advance 1 Day,
//     +7, Make Port, End, and a persistent settlement chip showing
//     unposted item count and gp.
//   - Log tab renamed Archive (past voyages only; the live log lives in
//     the helm). Depart auto-switches to the helm.
//   - Day events of type port/damage/encounter dispatch a
//     'gcc:voyage:feed' CustomEvent and probe GCCTableFeed.postText so
//     the shared table feed can mirror voyage results (feed-side hookup
//     is a one-liner when gcc-table-feed.js is next in scope).
//   - Panel header shows the module version (platform versioning via
//     gcc-version.js manifest, generated by cache-stamp.mjs v1.1.0).
//   Finance and cargo modules are untouched: their cards still mount
//   after #ve-voyage-body and now sit naturally below the feed.
// v0.12.1: RAW encounter ranges. Surface vessels are now sighted at
//   maximum visibility (clear 1d9 mi from the crow's nest, cloudy 1d3,
//   gale 1d2, hurricane/fog 1, heavy fog 2d4×50 yds); only creatures that
//   can approach submerged appear close (6d4×10 yds). Was a flat
//   d6×10 yds — boarding range — for everything, which skipped the whole
//   sighting/evasion game. checkEncounter now takes weather; encounter
//   objects carry a vessel flag reused by the drive-off branch.
// v0.12.0: Seafaring RAW compliance pass + encounter agency.
//   - Hull damage slows the ship (RAW: each full 10% of hull damage is
//     −10% speed). At ≥75% damage the ship is dead in the water: no
//     progress, and the crew spends each day on makeshift repairs
//     (+1d3 hull HP/day) until she can make way again.
//   - Wind Damage Table (gale/storm/hurricane: capsize, broken mast,
//     sprung beams, torn rigging, man overboard). RAW checks every six
//     hours; here the table fires only on the watch where the captain
//     loses control (the failed Ship Sailing check), at RAW ÷ 4 — one
//     six-hour watch of exposure. Broken mast halves sailing and sprung
//     beams leak 1 hull HP/day; both persist until their pending repair
//     item is posted in the Voyage Ledger. Torn rigging is d6 hull
//     (reading the doc's flat 6 as a d6; spare sails bent on by morning).
//   - Ship quality (Setup tab): Unseaworthy (75% speed, extra hull damage
//     every gale/storm/hurricane day: 1d2/1d3/1d6), Average, Good (−10
//     points on wind-damage rows), Excellent (+10% speed, −30 points,
//     capsize fixed at 5% storm / 15% hurricane).
//   - Wind-speed sailing modifiers halved to the RAW optional-rule scale
//     (−4 mi/day per 10 mph under 20, +8 over 30; was −8/+16).
//   - Hostile encounters prompt a choice (GCCDialog.choose): Evade
//     (evasion table), Stand and fight (GM adjudicates, day spent
//     engaged), or Drive off (75% vs monsters, 50% vs crewed vessels;
//     failure forces evasion at −20). No dialog available → auto-evade
//     (the old behavior).
//   - Templates: longship 45 mi/day (RAW), dromond corrected to RAW
//     Large Galley 50/30 with hull in the 4–16 band.
//   - Voyage tab shows effective speed (quality, mast, hull damage) and
//     a LEAKING flag; +7 Days halts on port arrival so settlement isn't
//     skipped; Clear route confirms when an itinerary exists.
// v0.11.0: end-of-voyage settlement safety + Make Port (divert) + archive.
//   - endVoyage no longer silently discards unposted settlement items: the
//     confirm names the pending count and total gp, and the whole voyage
//     (summary, condensed log, settlement, legs) is archived to
//     localStorage gcc.voyage.archive.v1 (last 10) before state is nulled.
//   - startVoyage now also confirms when replacing a FINISHED voyage that
//     still has unposted settlement items (previously only unfinished
//     voyages triggered the confirm — arriving, then starting a new voyage,
//     silently ate the arrival settlement). Any replaced voyage is archived
//     with endReason 'replaced'.
//   - Make Port (divert): a voyage underway can now end early at the last
//     visited port instead of running to completion or being discarded.
//     The ship comes about and returns (return leg charged at dailySail,
//     min 1 day when mid-leg), the voyage finishes at that port
//     (v.endedAtPort), remaining legs are abandoned but kept for the
//     record, and pending settlement items survive so the Voyage Ledger
//     can post repairs/fees at that port before End Voyage archives.
//   - Confirms route through GCCDialog.confirm (title, message,
//     {okText, danger}) with a window.confirm fallback, per the GCC
//     dialog unification.
//   - Log tab lists archived past voyages below the current log; renderLog
//     is defensive about synthetic entries without full weather/speedInfo.
// v0.10.2: Route-tab Clear now actually clears the drawn route. The route
//   overlay sourced its legs from state.voyage whenever ANY voyage object
//   existed — including finished voyages, which persist in localStorage
//   until End Voyage — so clearing the planner left the old course on the
//   map. Only an unfinished voyage owns the route line now (overlayVoyage);
//   a finished voyage keeps its ship marker and trail as a record, but the
//   route reverts to the planner. Clearing while a voyage is actively
//   underway says so instead of appearing to fail.
// v0.10.1 — 2026-07-09
// v0.10.1: river-aware pathfinding. findWaterPath's A* only traversed
//   painted 'water' terrain, but rivers are GCCPaths segment data (entry/
//   exit edges per hex), so river legs ignored the actual river course and
//   wandered through stray water paint (Verbobonc → Dyvers cut overland
//   instead of following the Velverdyva). A step is now navigable when the
//   target hex is painted water OR GCCPaths.edgeRiverDirection reports a
//   river on the shared edge — boats follow river chains hex by hex.
// v0.10.0 — 2026-07-09
// v0.10.0: dedicated Route tab + sailing-plan timeline.
//   - Tabs are now Setup | Route | Voyage | Log. Setup keeps captain, ship,
//     crew, and departure date; the route builder, itinerary, and Port setup
//     move to Route. Both tabs read cleanly at the 500px default width.
//   - The itinerary renders as a vertical timeline: ports as nodes (⚓ start,
//     ◉ stopover, 🏁 destination — click a port name to center the map),
//     legs as rail segments carrying the editable distance, water type,
//     measured/estimated/manual badge, hex count, and ~days at the current
//     ship speed. Stops show cumulative miles and a projected arrival date
//     computed from the Setup tab's departure date on the Greyhawk calendar.
//   - Position header's Route button opens the Route tab.
// v0.9.0 — 2026-07-09
// v0.9.0: landmark-driven ports + path-measured route builder.
//   - Port roster = landmarks tagged isPort:true (the trading-seaport tag
//     gcc-landmarks.js reserved for this sim) ∪ legacy canonical names that
//     resolve as landmarks ∪ custom map-click placed ports. The hard-coded
//     11-port PORTS object and its hand-guessed connection graph are gone.
//   - Port setup can promote any onWater landmark to a trading seaport
//     (GCCLandmarks.setOverride isPort:true), demote seaports, and add
//     custom named ports by clicking a map hex.
//   - Route Builder replaces Plan Route: any port to any port, distance
//     measured along the A* water path at 30 mi/hex (Darlene scale). No
//     path yet → straight-line estimate. Every leg's distance is editable
//     in the itinerary; edited legs are marked manual and never recomputed.
//   - Legs chain from the itinerary end (start select locks while legs
//     exist). Legacy saved legs keep their old distances as manual.
// v0.8.1: default panel width 500px (was 1080px); min-width 420px. The
//   setup two-column and position-card wide layouts still engage via
//   container query when the user resizes wider. Pairs with
//   gcc-voyage-cargo.js v0.2.0 (stacked lot cards replace wide tables).
// v0.8.0: weather continuity + click-to-place ports.
//   - Daily weather now passes the previous day into GCCWeather
//     (ctx.previous), enabling Dragon #68 multi-day events: a gale rolled
//     for 1d3 days actually runs 1d3 days, monsoons run 1d6+6, and
//     expired events persist on their chanceContinue percentage
//     (intensifying 10% / easing 10% of continued days).
//   - Ports without a landmark can be placed by clicking the Darlene map:
//     Setup → Port setup → Place, then click a hex. Placed hexes live in
//     localStorage (gcc.voyage.portHexes.v1); a real landmark added later
//     always takes precedence. Placing a port immediately re-pathfinds any
//     planned legs that touch it so the water route shows on the map.
// v0.7.0: dialog + sim fixes.
//   - Fix voyage overlay vanishing after hex edits: buildHexGrid() wipes
//     #hex-svg (svg.innerHTML=''), orphaning #voyage-overlay. ensureOverlay
//     now checks isConnected, and rebuildGrid is patched to re-render
//     ship/route/trail after a grid rebuild.
//   - Dialog: default top now clears the fixed gcc-bar + topbar chrome
//     (was top:64px, under the toolbar). Panel width/height persist across
//     refresh (gh-voyage-size). Setup pane is two-column via container
//     queries; position header card also stacks by panel width, not viewport.
//   - Depart now confirms before replacing an active voyage.
//   - Oared ships (dailyOar on templates) row when becalmed instead of
//     sitting dead (OD&D/1e: sail impossible under 5 mph wind; oars fine).
//   - Encounters: RAW-aligned daily odds (DMG: 1-in-20 per check; 2 checks
//     coastal/lake, 1 deep water, 3 fresh water), explicit hostile flags
//     (keyword sniffing mis-tagged 'Bandit raft', 'Giant shark'), an
//     evasion roll per the Seafaring evasion table before hostile damage,
//     and encounters now also occur while becalmed.
//   - Storm drift is applied: failed Ship Sailing in gale/storm/hurricane
//     now costs voyageEffects.stormDriftMiles of leg progress (was
//     informational text only).
//   - Repair rate 50 → 100 gp/hull (Seafaring: trained port repair
//     100 gp/day/point; 50 gp is the self-repair materials rate).
// v0.6.1: widen/resizable voyage dialog and add a persistent ship
//   position header with map-centering controls.
// v0.6.0: persist active voyage state, add canonical voyage location,
//   and improve itinerary planning with route helper text + auto-plan.
// v0.5.0: add voyage settlement/pending finance actions for explicit
//   repair and arrival accounting via gcc-voyage-finance.js.
// v0.4.0: consume GCCWeather for AD&D / World of Greyhawk daily voyage
//   weather: Greyhawk months, wind force, precipitation, fog, gale/storm
//   hazards, navigation penalties, and log details.
// v0.3.1: demote missing optional ports to diagnostics and add
//   a high-contrast route halo so planned voyages remain visible over water.
// v0.3.0: river current direction modifier per DMG p.49.
// On river legs (leg.waterType === 'river'), each day's navMiles is
// adjusted by C×8 in the direction of travel:
//   downstream → +C×8 mi/day (sometimes ×2 or ×4 if hazards)
//   upstream   → -C×8 mi/day
//   crossing   → no change
// where C is the river's current converted to mph via
// GCCPaths.currentMphFromTier (1=0.5, 2=1, 3=2 mph).
//
// Implementation reads the day's river edge from leg.path: the
// segment from the current path index to index+1. If neither end of
// that segment has a river chain that points the right way (e.g. ship
// has overshot or rounded out), no modifier is applied. Per-day
// adjustment is also surfaced as an event so the player sees why
// they're moving fast/slow.
//
// Per docs/rules/movement.md: this only fires on water travel.
// Land parties walking alongside a river get nothing — their speed
// is purely terrain-driven (with road bonus where applicable).
//
// v0.2.0 — 2026-04-22
// Voyage Simulator plugin for greyhawk-map.html. Replaces the standalone
// voyage-map.html (Leaflet-based, separate hex grid, no GCC integration).
// Ports reference GCCLandmarks by name — hex positions resolve at runtime
// through darleneToInternal, so the ship rides the same canonical SVG grid
// as the rest of the map and inherits touch/drag/zoom/alignment for free.
//
// Requires globals from greyhawk-map.html:
//   hexCenterDisplay, mapToStage, darleneToInternal, showToast, makeDraggable,
//   GRID_COLS, GRID_ROWS
// Requires gcc-landmarks.js:
//   GCCLandmarks.getByName(name) → { id, name, kind, ... }
// Requires gcc-terrain.js:
//   GCCTerrain.get(col, row) → terrain key or null (used for water routing)
//
// v0.2.0: ship now follows water. Each route leg is pathfound through water
//   hexes (A* on flat-top odd-q offset grid) at add-time and again at
//   startVoyage (to pick up hexes painted since). Ship interpolates along
//   the hex sequence rather than port-to-port straight line. Unpathable
//   legs still render as a dashed red fallback line with a warning toast.
// v0.1.0: initial port — setup/voyage/log tabs, per-leg route planning,
//   per-day weather/encounters/navigation/hull damage, ship marker + route
//   polyline overlays on map-stage. Port economy (cargo/ledger) stubbed
//   for a later pass; the engine functions are present but not wired.

(function(){
  if (typeof window === 'undefined') return;
  const LOG = (...a) => console.log('[voyage]', ...a);
  LOG('gcc-voyage.js v0.34.6 loaded');

  // ── DATA ──────────────────────────────────────────────────────────────────
  const { SHIP_TEMPLATES, CREW_QUALITY_MOD, SHIP_QUALITY, WIND_EXPOSURE,
    REPAIR_GP_PER_HULL, estimateRepairCost, shipConditionMods, checkLoss, hexDistance } = GCCSeafaring;
  const rules = GCCSeafaring.createRules();
  const stores=window.GCCShipStores;
  const mmo=window.GCCVoyageMMO;
  function profile(v){
    const p=state.panelEl;
    return mmo.profile(v?.shipId||p?.querySelector('#ve-ship')?.value||'cog',
      v?.dailySail||p?.querySelector('#ve-speed')?.value,
      v?.crewAboard??window.GCCFleet?.active?.asset?.voyageCondition?.crewAboard??p?.querySelector('#ve-complement')?.value);
  }
  function passage(leg,v){return mmo.passage(leg,profile(v));}
  function planningCondition(v){
    if(v)return shipConditionMods(v);
    const p=state.panelEl,asset=window.GCCFleet?.active?.asset;
    const prior=asset?.voyageCondition||{};
    const hullMax=prior.hullMax||Number(p?.querySelector('#ve-hull')?.value);
    return shipConditionMods({...prior,shipId:p?.querySelector('#ve-ship')?.value,hullMax,
      hullCurrent:prior.hullCurrent??Math.max(1,Math.round(hullMax*(asset?.conditionPct??100)/100)),
      quality:p?.querySelector('#ve-quality')?.value||'average'});
  }
  function forecast(leg,v=state.voyage,at=0){
    if(!mmo)return {days:estimateDaysForDistance(leg.distance-at),reaches:[]};
    const condition=planningCondition(v);
    try{return {...passage(leg,v).forecast(at,condition.multiplier),note:condition.note};}
    catch{return {days:null,reaches:[],note:'Check route and ship type.'};}
  }
  function daysFor(leg,v,at=0){return forecast(leg,v,at).days;}
  const rateText=n=>String(Number(n.toFixed(2)));
  function rateDetails(leg,v,at=0){
    if(!mmo)return '';
    const f=forecast(leg,v,at);
    if(f.days==null)return '<div class="ve-help">ETA unavailable · '+esc(f.note||'Check ship condition.')+'</div>';
    if(!f.reaches.length)return '';
    const rows=f.reaches.map(r=>{
      const current=r.delta?' '+(r.delta>0?'+':'−')+' '+Math.abs(r.delta)+' current':'';
      const adjusted=r.base!==r.adjusted?' → '+rateText(r.adjusted)+' adjusted':'';
      return `<div>${esc(r.riverName||r.water)} · ${rateText(r.miles)} mi · ${rateText(r.base)} base${adjusted}${current} = <b>${rateText(r.rate)} mi/day</b></div>`;
    }).join('');
    return `<details class="ve-help"><summary style="cursor:pointer">Fair-weather rates · ${rateText(f.reaches[0].rate)} mi/day on first stretch</summary>
      <div>${leg.distanceSource==='manual'?'Manual distance':leg.distance===(leg.path.length-1)*30?(leg.path.length-1)+' crossings × 30 mi':'Saved distance'} · ${leg.distance} mi total</div>
      ${esc(f.note||'')}${rows}
      <div>Each stretch uses part of a sailing day. Round up at each port. Weather, navigation and encounters can change arrival.</div></details>`;
  }
  function minuteInput(){
    const raw=state.panelEl?.querySelector('#ve-stime')?.value||'08:00';
    const [h,m]=raw.split(':').map(Number);
    return h*60+m;
  }
  function weatherLine(h,c,minute){
    if(!mmo||!h)return '';
    try{
      const w=mmo.observe(h,c,minute);
      return w.hex+' · '+w.region+' · '+formatDate(c)+' · '+GHTime.format(minute)+' · '+w.summary;
    }catch{return 'MMO weather unavailable. Check the date and map.';}
  }

  const MONTHS = (window.GCCWeather && Array.isArray(window.GCCWeather.MONTHS))
    ? window.GCCWeather.MONTHS
    : [
      "Needfest","Fireseek","Readying","Coldeven","Growfest",
      "Planting","Flocktime","Wealsun","Richfest",
      "Reaping","Goodmonth","Harvester","Brewfest",
      "Patchwall","Ready'reat","Sunsebb"
    ];

  // ── PORT RESOLUTION ───────────────────────────────────────────────────────
  // Ports are landmark-driven (gcc-landmarks.js reserved isPort for exactly
  // this). The port roster is the union of:
  //   1. landmarks tagged isPort:true (the "trading seaport" tag)
  //   2. the legacy canonical port names, when they resolve as landmarks
  //      (compat shim — none of the base landmarks carry isPort yet)
  //   3. custom ports placed by map click (gcc.voyage.portHexes.v1)
  // The old hand-maintained connection graph is gone: leg distances derive
  // from A* water paths at MILES_PER_HEX, with a manual override per leg.
  const MILES_PER_HEX = 30;   // Darlene World of Greyhawk map scale

  const portDefaultWater=GCCPorts.water;

  // onWater landmarks not yet tagged isPort — candidates for promotion.
  function promotablePortLandmarks(){
    if (typeof GCCLandmarks === 'undefined' || typeof GCCLandmarks.all !== 'function') return [];
    try {
      return GCCLandmarks.all()
        .filter(([id, e]) => e && e.onWater === true && e.isPort !== true && e.name)
        .map(([id, e]) => ({ id, name:e.name, kind:e.kind || 'feature' }))
        .sort((a, b) => a.name.localeCompare(b.name));
    } catch (err){ return []; }
  }

  function ports(){return GCCPorts.list(portHexOverrides);}
  function portNames(){return ports().map(p=>p.name);}

  const WATER_TYPES = [
    { id:'coastal',   label:'Coastal'    },
    { id:'openWater', label:'Open Water' },
    { id:'lake',      label:'Lake'       },
    { id:'river',     label:'River'      },
  ];

  // ── STATE ─────────────────────────────────────────────────────────────────
  const state = {
    active: false,
    activeTab: 'setup',
    panelEl: null,
    veDrag: null,
    voyage: null,          // current voyage state (see buildVoyageState)
    routeLegs: [],         // [{ from, to, waterType, distance }]
    overlayG: null,        // SVG <g> that holds ship marker + route line + trail
    placingPort: null,     // port name currently being placed via map click
  };

  // ── SMALL HELPERS ─────────────────────────────────────────────────────────
  const rollD  = s => Math.floor(Math.random()*s)+1;
  const rollDN = (n,s) => { let t=0; for(let i=0;i<n;i++) t+=rollD(s); return t; };
  const uid = (prefix='id') => `${prefix}_${Math.random().toString(36).slice(2,8)}_${Date.now().toString(36)}`;

  const VOYAGE_VERSION = '0.34.6';
  const VOYAGE_STORAGE_KEY = 'gcc.voyage.state.v1';
  // Completed/discarded voyages: summary + condensed log + settlement.
  // Written by archiveVoyage() before state.voyage is nulled or replaced.
  const VOYAGE_ARCHIVE_KEY = 'gcc.voyage.archive.v1';
  const VOYAGE_ARCHIVE_MAX = 10;
  const PORT_HEX_KEY=GCCPorts.key;
  let portHexOverrides=GCCPorts.placements();
  function savePortHexOverrides(){
    try { localStorage.setItem(PORT_HEX_KEY, JSON.stringify(portHexOverrides)); }
    catch (err){ LOG('could not save port hex overrides', err); }
  }
  function portOverrideHex(name){
    const h = portHexOverrides[name];
    return (h && Number.isFinite(h.col) && Number.isFinite(h.row)) ? { col:h.col, row:h.row } : null;
  }
  function portFromLandmark(name){
    if (typeof GCCLandmarks === 'undefined' || typeof darleneToInternal !== 'function') return null;
    const lm = GCCLandmarks.getByName(name);
    if (!lm || !lm.id) return null;
    return darleneToInternal(lm.id);  // { col, row } or null
  }

  function portHex(name){
    return portFromLandmark(name) || portOverrideHex(name);
  }
  function portAvailable(name){ return !!portHex(name); }
  // 'seaport' (isPort landmark) | 'landmark' (legacy name match) | 'placed' | null
  function portSource(name){
    if (portFromLandmark(name)){
      const lm = GCCLandmarks.getByName(name);
      return (lm && lm.isPort === true) ? 'seaport' : 'landmark';
    }
    if (portOverrideHex(name)) return 'placed';
    return null;
  }

  // Promote/demote the isPort trading-seaport tag on a landmark.
  function setLandmarkPortFlag(name, hexId, kind, flag){
    if (typeof GCCLandmarks === 'undefined' || typeof GCCLandmarks.setOverride !== 'function') return false;
    try { return GCCLandmarks.setOverride({ name, id:hexId, kind:kind || 'feature', isPort:!!flag }); }
    catch (err){ LOG('setOverride failed', err); return false; }
  }

  function isWaterHex(col, row){
    if (typeof GCCTerrain === 'undefined') return false;
    return /^water(?:_|$)/.test(GCCTerrain.get(col, row));
  }
  function riverEdge(a,b){
    try { return !!window.GCCPaths?.edgeRiverDirection?.(a.col,a.row,b.col,b.row); }
    catch { return false; }
  }
  function inGrid(col, row){
    const gc = (typeof GRID_COLS !== 'undefined') ? GRID_COLS : 146;
    const gr = (typeof GRID_ROWS !== 'undefined') ? GRID_ROWS : 97;
    return col >= 0 && row >= 0 && col < gc && row < gr;
  }
  function findWaterPath(start, goal, opts){
    if(mmo){
      const model=profile(opts?.voyage), path=mmo.route(start,goal,model);
      // A land-side port can be an endpoint without being a canal.
      // Retry offshore when the coarse planner cut through a dry port.
      if(path?.length>2 && window.GCCVoyageMap && window.GCCSubhexData &&
          path.slice(1,-1).some(h=>waterTypeAtHex(h.col,h.row)==='port') &&
          !window.GCCVoyageMap.trace(path)){
        const offshore=GCCSeafaring.shipRoute(start,goal,model.vessel,{
          inGrid,riverAt:window.GCCPaths?.edgeRiverCurrentMph,
          waterAt(c,r){
            const water=waterTypeAtHex(c,r);
            return water==='port'?null:water;
          }
        });
        if(offshore && offshore.slice(1).every((_,i)=>shipStepAt(offshore,i+1,model.vessel).miles)
          && window.GCCVoyageMap.trace(offshore))return offshore;
      }
      return path;
    }
    return GCCSeafaring.voyageRoute(start, goal, {inGrid, isWater:isWaterHex, riverEdge, maxIter:opts?.maxIter});
  }

  // ── PORT PLACEMENT (click a map hex to locate a missing port) ────────────
  // Uses greyhawk-map globals screenToMap/mapToHex. A capture-phase listener
  // on #map-wrap beats the map's own onHexClick; a mousedown tracker filters
  // out pan-drags (the map's internal didDrag flag isn't reachable from here).
  let _placeClickHandler = null;
  let _placeDownHandler = null;
  let _placeDownAt = null;

  function beginPortPlacement(name){
    name = String(name || '').trim();
    if (!name) return;
    cancelPortPlacement(true);
    const wrap = document.getElementById('map-wrap');
    if (!wrap || typeof screenToMap !== 'function' || typeof mapToHex !== 'function'){
      setStatus('Map hex picking is unavailable on this page.', 'err');
      return;
    }
    state.placingPort = name;
    document.body.classList.add('ve-placing-port');
    _placeDownHandler = e => { _placeDownAt = { x:e.clientX, y:e.clientY }; };
    _placeClickHandler = e => {
      if (!state.placingPort) return;
      if (_placeDownAt && (Math.abs(e.clientX - _placeDownAt.x) > 4 || Math.abs(e.clientY - _placeDownAt.y) > 4)) return; // pan, not a pick
      const m = screenToMap(e.clientX, e.clientY);
      const hit = mapToHex(m.x, m.y);
      if (!hit) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      completePortPlacement(hit.col, hit.row);
    };
    wrap.addEventListener('mousedown', _placeDownHandler, true);
    wrap.addEventListener('click', _placeClickHandler, true);
    setStatus(`Click a map hex to place ${name}. Drag the panel aside if it covers the spot. Esc cancels.`, 'warn');
    if (typeof showToast === 'function') showToast(`Placing port: ${name} — click a map hex`);
  }

  function cancelPortPlacement(silent){
    const wrap = document.getElementById('map-wrap');
    if (wrap){
      if (_placeClickHandler) wrap.removeEventListener('click', _placeClickHandler, true);
      if (_placeDownHandler) wrap.removeEventListener('mousedown', _placeDownHandler, true);
    }
    _placeClickHandler = null; _placeDownHandler = null; _placeDownAt = null;
    document.body.classList.remove('ve-placing-port');
    if (!state.placingPort) return;
    state.placingPort = null;
    if (!silent) setStatus('Port placement cancelled.');
  }

  function completePortPlacement(col, row){
    const name = state.placingPort;
    cancelPortPlacement(true);
    if (!name) return;
    portHexOverrides[name] = { col, row, placedAt: new Date().toISOString() };
    savePortHexOverrides();
    // Re-path planned legs that touch this port so the water route shows
    // immediately (this was the "click hexes to show the path" ask).
    state.routeLegs.forEach(leg => {
      if (leg.from === name || leg.to === name){
        const fh = portHex(leg.from), th = portHex(leg.to);
        leg.path = (fh && th) ? findWaterPath(fh, th) : null;
      }
    });
    renderSetupPane();
    renderRouteOverlay();
    renderPositionHeader();
    emitVoyageChanged('port-placed');
    const lbl = hexLabel({ col, row });
    const water = isWaterHex(col, row);
    setStatus(`Placed ${name} at ${lbl}.${water ? '' : ' Note: hex is not painted water — the port can launch/arrive on land, but it needs adjacent water hexes to path.'}`);
    if (typeof showToast === 'function') showToast(`${name} placed at ${lbl}`);
  }

  function clearPortPlacement(name){
    if (!portHexOverrides[name]) return;
    delete portHexOverrides[name];
    savePortHexOverrides();
    state.routeLegs.forEach(leg => {
      if (leg.from === name || leg.to === name) leg.path = null;
    });
    renderSetupPane();
    renderRouteOverlay();
    setStatus(`Cleared placed hex for ${name}.`);
  }

  function esc(s){ return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

  // ── SIMULATION ENGINE ───────────────────────────────────────────────────
  function generateWeather(ctx){
    if (window.GCCWeather && typeof window.GCCWeather.generateDailyWeather === 'function'){
      return window.GCCWeather.generateDailyWeather(ctx || {});
    }
    // Fallback only if gcc-weather.js is missing. Keeps gale/storm reachable.
    const windSpeed = rollDN(3,20);
    const dirs = ['North','South','East','West','Northwest','Northeast','Southwest','Southeast'];
    const dir = dirs[rollD(8)-1];
    const skyRoll = rollD(100);
    const sky = skyRoll<=20 ? 'Clear' : skyRoll<=50 ? 'Partly Cloudy' : 'Cloudy';
    const force = windSpeed <= 1 ? 'Calm' : windSpeed <= 7 ? 'Light Wind' : windSpeed <= 18 ? 'Moderate Wind'
      : windSpeed <= 31 ? 'Strong Wind' : windSpeed <= 54 ? 'Gale' : windSpeed <= 72 ? 'Storm' : 'Hurricane';
    const precip = windSpeed>=55 ? 'Rain Storm' : windSpeed>=32 ? 'Gale' : rollD(100)<=40 ? 'Rain' : 'None';
    return {
      source:'fallback',
      wind:{ speed:windSpeed, direction:dir, force, forceKey:force.toLowerCase().split(' ')[0] },
      sky,
      precipitation:{ key:precip.toLowerCase().replace(/\s+/g,'-'), type:precip, duration:precip!=='None' ? rollD(12) : 0, durationUnit:'hours' },
      temperature:{ high:65+rollD(20)-10, low:45+rollD(10), current:55 },
      voyageEffects:{ movementMultiplier: windSpeed<=1 ? 0 : windSpeed<=7 ? 0.75 : windSpeed>=73 ? 2 : windSpeed>=55 ? 0.5 : windSpeed>=32 ? 0.75 : 1, navigationPenalty: windSpeed>=55 ? 4 : windSpeed>=32 ? 2 : 0, hazardLevel: windSpeed>=73 ? 'hurricane' : windSpeed>=55 ? 'storm' : windSpeed>=32 ? 'gale' : null, speedNote:'' }
    };
  }
  // Hostile contact: RAW gives the crew options (evade, fight, flaming
  // oil 75% vs unintelligent monsters, food 50%). Returns 0 evade /
  // 1 fight / 2 drive off. No dialog available → 0 (the old auto-evade).
  async function promptEncounterAction(enc){
    if (!window.GCCDialog?.choose) return 0;
    try {
      const idx = await window.GCCDialog.choose(`${enc.name}!`, [
        { label:'Evade', desc:'Run for it — Seafaring evasion table (weather, open water, and hull damage all apply).' },
        { label:'Stand and fight', desc:'Beat to quarters. The GM adjudicates the battle at the table; the day is spent engaged.' },
        { label:'Drive off / distract', desc:'Flaming oil, jettisoned stores, or bluster — 75% vs monsters, 50% vs crewed vessels. Failure lets them close (evasion at −20).' },
      ], { intro:`Hostile contact sighted at ${enc.distance}.`, cancelable:false });
      return idx == null ? 0 : idx;
    } catch (err){ LOG('encounter dialog unavailable; auto-evading', err); return 0; }
  }

  function calendarAdvance(cal, days=1){
    if(mmo)return mmo.advance(cal,days);
    const DPM = (window.GCCWeather && window.GCCWeather.MONTH_LENGTHS)
      ? window.GCCWeather.MONTH_LENGTHS
      : { Needfest:7, Growfest:7, Richfest:7, Brewfest:7 };
    let { day, month, year } = cal;
    for (let i=0;i<days;i++){
      const dpm = DPM[MONTHS[month]] || 28;
      day++;
      if (day>dpm){ day=1; month++; }
      if (month>=MONTHS.length){ month=0; year++; }
    }
    return { day, month, year };
  }
  function formatDate(cal){ return `${cal.day} ${MONTHS[cal.month]} ${cal.year} CY`; }

  function saveVoyageState(){
    if (window.GCCFleet?.active){ window.GCCFleet.save(); return; }
    try {
      const payload = {
        version: 1,
        savedAt: new Date().toISOString(),
        routeLegs: state.routeLegs || [],
        voyage: state.voyage || null,
      };
      localStorage.setItem(VOYAGE_STORAGE_KEY, JSON.stringify(payload));
    } catch (err){ LOG('could not save voyage state', err); }
  }

  function loadVoyageState(){
    if (window.GCCFleet?.active) return false;
    try {
      const raw = localStorage.getItem(VOYAGE_STORAGE_KEY);
      if (!raw) return false;
      const payload = JSON.parse(raw);
      if (Array.isArray(payload?.routeLegs)) state.routeLegs = payload.routeLegs;
      // Legs saved before v0.9.0 carry connection-graph distances with no
      // distanceSource — mark them manual so re-pathing never clobbers them.
      state.routeLegs.forEach(l => { if (l && !l.distanceSource) l.distanceSource = 'manual'; });
      if (payload?.voyage && Array.isArray(payload.voyage.legs)){
        state.voyage = payload.voyage;
        const v = state.voyage;
        if (v.assetId == null && v.finance?.assetId){
          v.assetId = v.finance.assetId;
          v.ventureId = v.finance.ventureId;
        }
        if (v.shipSank || v.hullCurrent === 0) checkLoss(v, []);
        v.crewLost ??= 0;
        if (!v.shipSank && v.portCall && !v.portCall.departed && v.milesOnLeg > 0){
          v.distanceCovered = Math.max(0, v.distanceCovered - v.milesOnLeg);
          v.milesOnLeg = 0;
        }
        normalizeVoyageState(state.voyage);
      }
      return true;
    } catch (err){ LOG('could not load voyage state', err); return false; }
  }

  function clearSavedVoyageState(){
    if (window.GCCFleet?.active) return;
    try { localStorage.removeItem(VOYAGE_STORAGE_KEY); } catch (err){ /* ignore */ }
  }

  // Unified confirm: GCCDialog.confirm(title, message, {okText, danger})
  // per the GCC dialog unification, falling back to window.confirm when
  // gcc-dialog.js isn't loaded (or throws). Always returns a boolean.
  async function confirmDialog(title, message, opts = {}){
    try {
      if (window.GCCDialog?.confirm){
        return !!(await window.GCCDialog.confirm(title, message, opts));
      }
    } catch (err){ LOG('GCCDialog.confirm unavailable, using window.confirm', err); }
    return window.confirm(`${title}\n\n${String(message).replace(/<[^>]*>/g, '')}`);
  }

  // ── VOYAGE ARCHIVE ────────────────────────────────────────────────────────
  // Full day entries carry whole weather objects; a long voyage would blow
  // the localStorage budget archived verbatim. Keep what a GM re-reads:
  // day, date, miles, running total, events, where the ship was.
  function condenseLogEntry(e){
    if (!e) return null;
    const w = e.weather || {};
    return {
      day: e.day, date: e.date, miles: e.miles, distTotal: e.distTotal,
      weather: `${w.wind?.force || ''} ${w.wind?.speed ?? ''} mph ${w.wind?.direction || ''} · ${w.sky || ''} · ${w.precipitation?.type || ''}`.trim(),
      note: e.speedInfo?.note || '',
      events: (e.events || []).map(x => ({ type: x.type, text: x.text })),
      location: e.location?.label || ''
    };
  }

  function getArchivedVoyages(){
    try {
      const raw = localStorage.getItem(VOYAGE_ARCHIVE_KEY + (window.GCCFleet?.scope() || ''));
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (err){ LOG('could not read voyage archive', err); return []; }
  }

  // endReason: 'ended' (End Voyage), 'replaced' (Depart over it).
  // Newest first, capped at VOYAGE_ARCHIVE_MAX. Pending settlement items
  // are preserved verbatim — they are the data endVoyage used to eat.
  function passageAccounts(v){
    if(!window.GCCFleet?.active)return [];
    const rows=window.GCCVoyageCargo?.contractReport?.(v)||[];
    const tx=window.GCCFinance?.getState?.().transactions||[];
    const posted=tx.filter(t=>v.finance?.voyageId&&t.meta?.voyageId===v.finance.voyageId);
    let income=0,expenses=0,fares=0,commissions=0,duties=0;
    for(const c of v.contractLog||[]){
      if(c.kind==='consignment'){commissions+=c.commissionGp;duties+=c.customsGp;}
      else fares+=c.netGp;
    }
    income=fares+commissions;
    expenses=duties;
    if(v.contractLog?.length)rows.unshift('Passenger & charter fares '+fares+' gp · commissions '+commissions+' gp · consignment customs '+duties+' gp');
    for(const t of posted){
      if(['capital','distribution','passage','charter','consignment'].includes(t.category))continue;
      if(t.amountGp>0)income+=t.amountGp;else expenses-=t.amountGp;
      rows.push(t.gameDate+' · '+t.memo+' · '+t.amountGp+' gp');
    }
    return ['Posted during voyage · receipts '+income+' gp · expenses '+expenses+' gp · net '+(income-expenses)+' gp',...rows];
  }
  function archiveVoyage(v = state.voyage, endReason = 'ended', division=null){
    if (!v) return null;
    try {
      normalizeVoyageState(v, false);
      const record = {
        accounts:[...passageAccounts(v),...(division?['Division of profits',...division.lines]:[])],
        id: uid('varc'),
        archivedAt: new Date().toISOString(),
        endReason,
        recovery: v.recovery||null,
        summary: getVoyageSummary(v),
        captain: v.captain || '',
        shipType: v.shipType || '',
        startDate: v.startDate || '',
        endDate: v.currentDate || dateObjToText(v.calendar),
        endedAtPort: v.endedAtPort || '',
        legs: (v.legs || []).map(l => ({ from: l.from, to: l.to, distance: l.distance, waterType: l.waterType, distanceSource: l.distanceSource })),
        settlement: {
          pending: (v.settlement?.pending || []).map(a => ({ ...a })),
          posted: (v.settlement?.posted || []).map(a => ({ ...a })),
          notes: (v.settlement?.notes || []).map(n => ({ ...n }))
        },
        log: (v.log || []).map(condenseLogEntry).filter(Boolean)
      };
      const arr = getArchivedVoyages();
      arr.unshift(record);
      localStorage.setItem(VOYAGE_ARCHIVE_KEY + (window.GCCFleet?.scope() || ''), JSON.stringify(arr.slice(0, VOYAGE_ARCHIVE_MAX)));
      return record;
    } catch (err){ LOG('could not archive voyage', err); return null; }
  }

  function milesText(value){
    return Number(value||0).toLocaleString('en-US',{maximumFractionDigits:2});
  }
  function pendingText(items,compact=false){
    let income=0,expense=0;
    for(const item of items){
      const gp=Math.max(0,Number(item.amountGp)||0);
      if(item.direction==='income')income+=gp;else expense+=gp;
    }
    if(!income&&!compact)return expense+' gp';
    return [income?'+'+income+' gp income':'',expense?'−'+expense+' gp due':''].filter(Boolean).join(' · ')||'0 gp';
  }
  function unpostedSettlementItems(v = state.voyage){
    return (ensureSettlement(v)?.pending || []).filter(a => a.status === 'pending');
  }

  // ── ALERTS + FEED MIRROR ──────────────────────────────────────────────────
  // Critical events pin a banner in the helm until dismissed. Capped;
  // suppresses repeat unacked alerts of the same kind (dead-in-water days).
  function pushAlert(v, kind, text){
    if (!v) return;
    if (!Array.isArray(v.alerts)) v.alerts = [];
    if(kind==='arrival')for(const a of v.alerts)if(a.kind==='arrival')a.ack=true;
    if (v.alerts.some(a => !a.ack && a.kind === kind)) return;
    v.alerts.push({ id:uid('al'), kind, text, day:v.dayNumber, date:v.currentDate || dateObjToText(v.calendar), ack:false });
    if (v.alerts.length > 10) v.alerts = v.alerts.slice(-10);
  }
  const ALERT_EVENT_MATCHERS = [
    { kind:'capsize',   re:/CAPSIZES/ },
    { kind:'sank',      re:/Ship sank/ },
    { kind:'mast',      re:/mast snaps/ },
    { kind:'leak',      re:/beams take on water|she is LEAKING/i },
    { kind:'dead',      re:/Dead in the water/ },
    { kind:'arrival',   re:/^Arrived at |Voyage complete!/ },
    { kind:'madeport',  re:/Made port at |Came about and returned/ },
  ];
  function harvestAlerts(v, events){
    for (const e of events){
      const m = ALERT_EVENT_MATCHERS.find(x => x.re.test(e.text));
      if (m) pushAlert(v, m.kind, e.text);
    }
  }
  // Mirror notable day events to the shared table feed when present.
  // gcc-table-feed.js isn't in scope this session; the CustomEvent is the
  // stable contract, and postText is probed in case it exists by then.
  function mirrorToTableFeed(v, events){
    const notable = events.filter(e => ['port','damage','encounter'].includes(e.type));
    for (const e of notable){
      try {
        document.dispatchEvent(new CustomEvent('gcc:voyage:feed', { detail:{ text:e.text, kind:e.type, day:v.dayNumber, date:v.currentDate } }));
        window.GCCTableFeed?.postText?.(`⚓ Day ${v.dayNumber}: ${e.text}`);
      } catch (err){ /* feed is best-effort */ }
    }
  }

  // ── PORT CALL (Seafaring Trade Summary) ──────────────────────────────────
  // Rolled once per arrival. Fees per RAW: entrance d10+10 gp; berth 80%
  // available at 1 gp/hull/day else 5 gp/day at anchor (first day charged
  // here; extended stays are the v0.15 port-days subsystem); pilot/towage
  // 1 gp/hull for large ships (hull 20+).
  function holdAppraisal(){
    try {
      const m = window.GCCVoyageCargo?.getCurrentManifest?.();
      if (!m) return { loads:0, capacity:0, valueGp:0 };
      const lots = m.cargo || [];
      const {reserved=0,aboard=0}=window.GCCVoyageCargo?.occupancy?.(m)||{};
      const loads = reserved+lots.reduce((s,l) => s + Number(l.loads || 0), 0);
      const valueGp = (m.contracts||[]).reduce((n,c)=>n+(window.GCCVoyageCargo.cargoTypes[c.cargoId]?.baseGp||0)*c.loads,0)+lots.reduce((s,l) => s + Number(l.loads || 0) * Number(l.purchaseUnitGp || l.unitGp || 0), 0);
      return { loads, taxable:loads-(m.contracts||[]).filter(c=>c.kind==='charter').reduce((n,c)=>n+c.loads,0), passengers:aboard, capacity: Number(m.holdCapacityLoads ?? m.holdLoads ?? 0), valueGp: Math.round(valueGp) };
    } catch (err){ return { loads:0, capacity:0, valueGp:0 }; }
  }
  function customsAppraisal(){
    const hold=holdAppraisal();
    return {...hold,loads:hold.taxable??hold.loads};
  }
  // Consulted by gcc-voyage-cargo v0.2.1 before charging per-sale customs.
  function customsStatus(port){
    const pc = state.voyage?.portCall;
    if (!pc || pc.departed || pc.port !== port) return 'none';
    return pc.customs.state;
  }
  function customsRatePct(port){
    const pc = state.voyage?.portCall;
    if (!pc || pc.departed || pc.port !== port) return null;
    const r = Number(pc.customs?.ratePct);
    return Number.isFinite(r) ? r : null;
  }
  function queuePortFees(){
    const v = state.voyage, pc = v?.portCall;
    if (!pc || pc.fees.queued) return;
    const f = pc.fees;
    addPendingFinanceAction({ category:'port_fee', direction:'expense', amountGp:f.entrance, eventType:'port_entrance', memo:`Port entrance fee — ${pc.port}.`, day:v.dayNumber, date:pc.date, port:pc.port }, v);
    addPendingFinanceAction({ category:'port_fee', direction:'expense', amountGp:f.moorage, eventType:'moorage', memo:`Moorage (${f.moorageNote}) — ${pc.port}.`, day:v.dayNumber, date:pc.date, port:pc.port }, v);
    if (f.pilot > 0) addPendingFinanceAction({ category:'port_fee', direction:'expense', amountGp:f.pilot, eventType:'pilotage', memo:`Pilot/towage (1 gp/hull) — ${pc.port}.`, day:v.dayNumber, date:pc.date, port:pc.port }, v);
    f.queued = true;
    saveVoyageState();
    renderVoyagePane();
    setStatus(`Harbor fees queued to the Treasury — ${f.entrance + f.moorage + f.pilot} gp.`);
  }
  function attemptSmuggle(){
    const v = state.voyage, pc = v?.portCall;
    if (!pc || pc.customs.state !== 'due') return;
    const sizeMod = Number(window.GCCVoyageCargo?.markets?.[pc.port]?.sizeMod || 0);
    const officer=window.GCCOfficers?.duty(v)?.smuggler;
    const target = (officer?GCCOfficers.score(officer,'smuggling'):Number(v.smuggleSkill || 4)) - Math.max(0, sizeMod);
    const roll = rollD(20);
    if(officer)v.log.at(-1)?.events.push({type:'officer',text:officer.name+' · Smuggling d20 '+roll+' vs '+target});
    if (roll <= target){
      pc.customs.state = 'waived';
      pushAlert(v, 'smuggle', `Cargo slipped past the ${pc.port} customs house (${roll} ≤ ${target}).`);
    } else {
      pc.customs.state = 'caught';
      const due = Math.round(pc.customs.apprGp * pc.customs.ratePct / 100);
      const fine = due * 10;
      addPendingFinanceAction({ category:'fine', direction:'expense', amountGp:fine, eventType:'smuggling_fine', memo:`Smuggling fine (10× customs of ${due} gp) — caught at ${pc.port}.`, day:v.dayNumber, date:pc.date, port:pc.port }, v);
      pushAlert(v, 'smuggle', `CAUGHT smuggling at ${pc.port} (${roll} > ${target}) — fined ${fine} gp (10× customs).`);
    }
    saveVoyageState();
    renderVoyagePane();
    window.GCCVoyageCargo?.render?.();
  }
  function declareCustoms(){
    const v = state.voyage, pc = v?.portCall;
    if (!pc || pc.customs.state !== 'due') return;
    pc.customs.state = 'declared';
    saveVoyageState();
    renderVoyagePane();
    setStatus(`Cargo declared — customs of ~${pc.customs.ratePct}% will be charged on sales at ${pc.port}.`);
  }

  function dateObjToText(cal){ return cal ? formatDate(cal) : ''; }

  function cloneHex(h){
    return h ? { col:Number(h.col || 0), row:Number(h.row || 0) } : null;
  }

  function currentLeg(v=state.voyage){
    return v?.legs?.[v.currentLegIdx] || null;
  }

  function currentLegProgress(v=state.voyage){
    const leg = currentLeg(v);
    if (!leg) return { leg:null, pct:0, milesOnLeg:0, milesRemainingOnLeg:0 };
    const milesOnLeg = Math.max(0, Math.min(Number(v.milesOnLeg || 0), Number(leg.distance || 0)));
    const dist = Math.max(1, Number(leg.distance || 0));
    return {
      leg,
      pct: Math.max(0, Math.min(1, milesOnLeg / dist)),
      milesOnLeg: Math.round(milesOnLeg),
      milesRemainingOnLeg: Math.max(0, Math.round(Number(leg.distance || 0) - milesOnLeg)),
    };
  }

  function buildVoyageLocation(v=state.voyage){
    if (!v?.legs?.length) return null;
    const pos = cloneHex(shipHexPosition());
    const base = {
      date: dateObjToText(v.calendar),
      voyageDay: Number(v.dayNumber || 0),
      currentLegIdx: Number(v.currentLegIdx || 0),
      currentHex: pos,
      route: voyageRouteLabel(v),
    };
    if (v.shipSank){
      const p = currentLegProgress(v);
      return { ...base, mode:'sunk', label:`Sunk: ${p.leg ? `${p.leg.from} → ${p.leg.to}` : voyageRouteLabel(v)}`, lastPort:p.leg?.from || '', nextPort:p.leg?.to || '', port:'', milesOnLeg:p.milesOnLeg, milesRemainingOnLeg:p.milesRemainingOnLeg };
    }
    if (v.finished || v.currentLegIdx >= v.legs.length){
      const dest = v.endedAtPort || v.legs[v.legs.length - 1]?.to || '';
      const diverted = !!v.returning || !!(v.endedAtPort && v.endedAtPort !== v.legs[v.legs.length - 1]?.to);
      return { ...base, mode:'arrived', diverted, label:dest ? `${diverted ? 'Made port' : 'Arrived'}: ${dest}` : 'Arrived', port:dest, lastPort:dest, nextPort:'', milesOnLeg:0, milesRemainingOnLeg:0 };
    }
    const p = currentLegProgress(v);
    const leg = p.leg || v.legs[0];
    if (v.dayNumber === 0 && v.currentLegIdx === 0 && Number(v.milesOnLeg || 0) === 0){
      return { ...base, mode:'in_port', label:leg.from || 'In port', port:leg.from || '', lastPort:leg.from || '', nextPort:leg.to || '', milesOnLeg:0, milesRemainingOnLeg:Number(leg.distance || 0) };
    }
    const exactPort = (Number(v.milesOnLeg || 0) === 0 && v.currentLegIdx > 0) ? v.legs[v.currentLegIdx - 1]?.to : '';
    if (exactPort && !v.portCall?.departed && !v._forceUnderwayLocation){
      return { ...base, mode:'in_port', label:exactPort, port:exactPort, lastPort:exactPort, nextPort:leg.to || '', milesOnLeg:0, milesRemainingOnLeg:Number(leg.distance || 0) };
    }
    const water = leg.waterType ? ` · ${leg.waterType}` : '';
    return {
      ...base,
      mode:'underway',
      label:v.returning?'Returning to '+leg.to:`Underway: ${leg.from} → ${leg.to}`,
      port:'',
      lastPort:v.returning?leg.to:leg.from || '',
      nextPort:leg.to || '',
      milesOnLeg:p.milesOnLeg,
      milesRemainingOnLeg:p.milesRemainingOnLeg,
      progressPct: Math.round(p.pct * 100),
      waterType: leg.waterType || '',
      note:`${p.milesOnLeg}/${leg.distance || 0} mi${water}`,
    };
  }

  function updateVoyageLocation(reason='location'){
    if (!state.voyage) return null;
    normalizeVoyageState(state.voyage, false);
    state.voyage.location = buildVoyageLocation(state.voyage);
    state.voyage.currentDate = dateObjToText(state.voyage.calendar);
    state.voyage.updatedAt = new Date().toISOString();
    if (state.voyage.finished && !state.voyage.shipSank && !state.voyage.arrivalDate) state.voyage.arrivalDate = state.voyage.currentDate;
    return state.voyage.location;
  }

  function normalizeVoyageState(v=state.voyage, updateLocation=true){
    if (!v) return null;
    if(v.shipSank)retireRepairs(v);
    v.legs = Array.isArray(v.legs) ? v.legs : [];
    v.log = Array.isArray(v.log) ? v.log : [];
    v.hexTrail = Array.isArray(v.hexTrail) ? v.hexTrail : [];
    v.calendar = v.calendar || { day:1, month:0, year:576 };
    v.startCalendar = v.startCalendar || { ...v.calendar };
    v.startDate = v.startDate || dateObjToText(v.startCalendar);
    v.currentDate = dateObjToText(v.calendar);
    v.hullDamageTaken = Number(v.hullDamageTaken || 0);
    v.quality = SHIP_QUALITY[v.quality] ? v.quality : 'average';
    v.brokenMast = !!v.brokenMast;
    v.leaking = !!v.leaking;
    if (!Array.isArray(v.alerts)) v.alerts = [];
    ensureSettlement(v);
    if (updateLocation) updateVoyageLocation('normalize');
    return v;
  }

  function voyageCurrentLocation(v=state.voyage){
    if (!v) return null;
    return v.location || buildVoyageLocation(v);
  }

  function voyageCurrentLocationLabel(v=state.voyage){
    const loc = voyageCurrentLocation(v);
    return loc?.label || voyageCurrentPort(v) || '';
  }

  function retireRepairs(v){
    for(const a of v.settlement?.pending||[]){
      if(a.category==='repair'&&a.status==='pending')a.status='superseded';
    }
  }

  function emitVoyageChanged(reason='changed'){
    if(state.voyage?.shipSank)retireRepairs(state.voyage);
    if (state.voyage){
      updateVoyageLocation(reason);
      if (state.voyage.assetId){
        try { window.GCCFinance?.recordVessel?.(state.voyage); }
        catch (err){ setStatus('Ship condition could not be saved. Check browser storage.', 'err'); LOG(err); }
      }
    }
    renderPositionHeader();
    saveVoyageState();
    try {
      document.dispatchEvent(new CustomEvent('gcc:voyage:changed', { detail:{ reason, voyage:state.voyage } }));
    } catch (err){ /* CustomEvent unavailable in very old browsers */ }
  }

  function ensureSettlement(v=state.voyage){
    if (!v) return null;
    v.settlement = v.settlement || {};
    v.settlement.pending = Array.isArray(v.settlement.pending) ? v.settlement.pending : [];
    v.settlement.posted = Array.isArray(v.settlement.posted) ? v.settlement.posted : [];
    v.settlement.notes = Array.isArray(v.settlement.notes) ? v.settlement.notes : [];
    v.settlement.repairGpPerHull = Number(v.settlement.repairGpPerHull || REPAIR_GP_PER_HULL);
    return v.settlement;
  }

  function voyageCurrentPort(v=state.voyage){
    if (!v?.legs?.length) return '';
    const loc = v.location || buildVoyageLocation(v);
    if (loc?.mode === 'sunk') return '';
    if (loc?.port) return loc.port;
    if (loc?.mode === 'underway') return loc.label || '';
    if (v.finished || v.currentLegIdx >= v.legs.length) return v.legs[v.legs.length - 1]?.to || '';
    if (v.currentLegIdx > 0 && Number(v.milesOnLeg || 0) === 0) return v.legs[v.currentLegIdx - 1]?.to || '';
    const leg = v.legs[v.currentLegIdx] || v.legs[0];
    return leg?.from || '';
  }

  function voyageRouteLabel(v=state.voyage){
    if (!v?.legs?.length) return '';
    if(v.returning)return 'Return to '+v.legs.at(-1).to;
    const start = v.legs[0]?.from || '';
    const end = v.legs[v.legs.length - 1]?.to || '';
    return start && end ? `${start} → ${end}` : '';
  }

  function addPendingFinanceAction(data={}, v=state.voyage, batch=false){
    const s = ensureSettlement(v);
    if (!s) return null;
    const category = data.category || 'repair';
    const hullDamage = Number(data.hullDamage || 0);
    const action = {
      id: data.id || (window.crypto?.randomUUID?.() ?? uid('vfp')),
      status: 'pending',
      createdAt: new Date().toISOString(),
      day: data.day || v.dayNumber || 0,
      date: data.date || (v.calendar ? formatDate(v.calendar) : ''),
      port: data.port || voyageCurrentLocationLabel(v),
      location: data.location || voyageCurrentLocationLabel(v),
      route: data.route || voyageRouteLabel(v),
      category,
      direction: data.direction || (['cargo_sale','charter','voyage_profit','trade_profit'].includes(category) ? 'income' : 'expense'),
      amountGp: Number(data.amountGp ?? (category === 'repair' ? estimateRepairCost(hullDamage, v) : 0)),
      memo: data.memo || 'Voyage settlement item.',
      eventType: data.eventType || category,
      hullDamage,
      restoreHullAllowed: !!(data.restoreHullAllowed ?? (category === 'repair' && hullDamage > 0)),
      meta: Object.assign({ location: voyageCurrentLocation(v) }, data.meta && typeof data.meta === 'object' ? data.meta : {})
    };
    s.pending.unshift(action);
    if (!advancing && !batch) emitVoyageChanged('pending-finance-added');
    return action;
  }

  function markPendingFinancePosted(id, txnId='', opts={}){
    const v = state.voyage;
    const s = ensureSettlement(v);
    if (!s) return null;
    const action = s.pending.find(a => a.id === id);
    if (!action || action.status !== 'pending' || (v.shipSank && action.category === 'repair')) return null;
    if (advancing || window.GCCFleet?.blocked() || v.pendingEncounter) return null;
    if (action.category==='repair' && window.GCCFleet?.active && !v.location?.port) return null;
    if (action.eventType==='crew_pay') v.stores.earned %= 30;
    action.status = 'posted';
    action.postedAt = new Date().toISOString();
    action.transactionId = txnId || action.transactionId || '';
    if (opts.repairHull && action.restoreHullAllowed && action.hullDamage > 0 && v){
      const before = Number(v.hullCurrent || 0);
      v.hullCurrent = Math.min(Number(v.hullMax || before), before + Number(action.hullDamage || 0));
      action.repairApplied = true;
      action.repairedHp = v.hullCurrent - before;
    }
    // Posting the mast/beam repair item clears its persistent penalty.
    if (action.meta?.brokenMast && v && v.brokenMast){
      v.brokenMast = false;
      action.mastReplaced = true;
    }
    if (action.meta?.leaking && v && v.leaking){
      v.leaking = false;
      action.leakRepaired = true;
    }
    s.posted.unshift({ ...action });
    emitVoyageChanged('pending-finance-posted');
    renderVoyagePane();
    return action;
  }

  function dismissPendingFinanceAction(id){
    const s = ensureSettlement(state.voyage);
    if (!s) return false;
    const action = s.pending.find(a => a.id === id);
    if (action?.status!=='pending' || action.eventType==='crew_pay' || state.voyage?.pendingEncounter || advancing) return false;
    action.status = 'dismissed';
    action.dismissedAt = new Date().toISOString();
    emitVoyageChanged('pending-finance-dismissed');
    renderVoyagePane();
    return true;
  }

  function getVoyageSummary(v=state.voyage){
    if (!v) return null;
    const s = ensureSettlement(v);
    const pending = s.pending.filter(a => a.status === 'pending');
    const posted = s.pending.filter(a => a.status === 'posted');
    const currentHullLoss = Math.max(0, Number(v.hullMax || 0) - Number(v.hullCurrent || 0));
    const totalHullDamage = Number(v.hullDamageTaken || 0);
    const pendingRepairGp = pending
      .filter(a => a.category === 'repair')
      .reduce((sum,a) => sum + Math.max(0, Number(a.amountGp || 0)), 0);
    const weatherDelayDays = (v.log || []).filter(e => e?.speedInfo?.becalmed || Number(e?.speedInfo?.speed || e?.miles || 0) === 0).length;
    const stormDays = (v.log || []).filter(e => ['gale','storm','hurricane'].includes(String(e?.weather?.voyageEffects?.hazardLevel || '').toLowerCase())).length;
    return {
      voyageId: v.finance?.voyageId || '',
      route: voyageRouteLabel(v),
      origin: v.legs?.[0]?.from || '',
      destination: v.legs?.[v.legs.length - 1]?.to || '',
      endedAtPort: v.endedAtPort || '',
      currentPort: voyageCurrentLocationLabel(v),
      currentLocation: voyageCurrentLocation(v),
      startDate: v.startDate || '',
      currentDate: v.currentDate || dateObjToText(v.calendar),
      arrivalDate: v.arrivalDate || '',
      days: v.dayNumber || 0,
      distanceCovered: v.distanceCovered || 0,
      totalDistance: v.totalDistance || 0,
      finished: !!v.finished,
      shipSank: !!v.shipSank,
      stores:v.stores && {...v.stores}, crewLost: v.crewLost || 0, crewAboard:v.crewAboard, crewRequired:v.crewRequired,
      quality: v.quality || 'average',
      brokenMast: !!v.brokenMast,
      leaking: !!v.leaking,
      hullCurrent: v.hullCurrent || 0,
      hullMax: v.hullMax || 0,
      currentHullLoss,
      totalHullDamage,
      pendingRepairGp,
      pendingCount: pending.length,
      postedCount: posted.length,
      weatherDelayDays,
      stormDays,
      repairGpPerHull: s.repairGpPerHull
    };
  }

  function shipHexPosition(){
    const v = state.voyage; if (!v) return null;
    // A diverted voyage (Make Port) finished at endedAtPort, not at the
    // planned destination — the legs array is kept for the record.
    if (v.finished && v.endedAtPort){
      const h = portHex(v.endedAtPort);
      if (h) return { ...h };
    }
    const leg = v.legs[v.currentLegIdx];
    if (!leg){
      const last = v.legs[v.legs.length-1];
      return last ? portHex(last.to) : null;
    }
    const progress = leg.distance>0 ? v.milesOnLeg/leg.distance : 0;
    // If the leg has a pathfound water route, interpolate along it by
    // hex-count so the ship follows coastlines/rivers. Otherwise fall back
    // to straight-line port-to-port interpolation.
    if (leg.path && leg.path.length > 1){
      if(mmo&&leg.span){
        const i=mmo.edgeIndex(leg,v.milesOnLeg);
        const partial=leg.distance<leg.span*(leg.path.length-1)-1e-9;
        return {...leg.path[i+(partial&&!v.milesOnLeg?1:0)]};
      }
      const idx = Math.min(leg.path.length - 1, Math.max(0, Math.floor(progress * (leg.path.length - 1))));
      return { ...leg.path[idx] };
    }
    const from = portHex(leg.from), to = portHex(leg.to);
    if (!from || !to) return null;
    return {
      col: Math.round(from.col + (to.col-from.col)*progress),
      row: Math.round(from.row + (to.row-from.row)*progress)
    };
  }

  let advancing = false, sailing = null;
  function blocked(){
    if (window.GCCFleet?.blocked()) return true;
    if(state.voyage?.recovery&&state.voyage.recovery.phase!=='closed'){
      setStatus('Record survivors before ending the voyage.', 'warn');
      return true;
    }
    if (!advancing && !state.voyage?.pendingEncounter) return false;
    setStatus(advancing ? 'Day in progress.' : 'Resolve the encounter first.', 'warn');
    return true;
  }

  async function simulateOneDay(run=null,selection){
    if (run!==sailing || blocked()) return null;
    advancing = true;
    try {
      const day = await runDay(selection);
      if (window.GCCFleet?.active && await window.GCCFleet.flush()===false){
        setStatus('Stopped. The last day has not been saved. Check Ship Settings before continuing.', 'warn');
        return null;
      }
      return day;
    }
    catch (error){
      LOG('voyage day failed', error);
      setStatus('Unable to advance voyage: ' + error.message, 'err');
      return null;
    }
    finally { advancing = false; }
  }

  async function runDay(selection){
    if(selection && !window.GCCFleet?.canTestEncounters)throw Error('Only the campaign GM can select an encounter.');
    const v = state.voyage;
    if (!v || v.finished || v.shipSank) return null;
    if(window.GCCVoyageCargo?.contractsDue?.(v.location?.port)){
      setStatus('Settle arriving contracts in Market before sailing.', 'warn');return null;
    }
    if (checkLoss(v, [])){ emitVoyageChanged('lost'); return null; }
    const leg = v.legs[v.currentLegIdx];
    if (!(leg?.path?.length >= 2)){
      const path = leg && findWaterPath(portHex(leg.from), portHex(leg.to),{voyage:v});
      if (!path || path.length < 2){
        setStatus('No water route. Check the port and river links.', 'warn');
        return null;
      }
      leg.path = path;
    }
    if (GCCSeafaring.shortCrew(v)){
      setStatus('Less than half crew. Restore the complement before sailing.', 'warn');
      return null;
    }
    if (stores?.shortage(v)){
      setStatus('Too few rations. Open Crew & stores to resupply.', 'warn');
      return null;
    }
    // Stage the day until weather and encounter decisions succeed. A failed
    // provider must not depart a port or consume a second calendar day.
    const calendar = calendarAdvance(v.calendar, 1);
    const dateStr = formatDate(calendar);
    const draft = { ...v, calendar, currentDate:dateStr, dayNumber:v.dayNumber+1,
      portCall:v.portCall ? { ...v.portCall, departed:true } : v.portCall,
      _forceUnderwayLocation:true };
    const waterType = leg.waterType || 'coastal';
    const travel=mmo ? passage(leg,v).at(v.milesOnLeg) : null;
    const weather = mmo ? mmo.sailingWeather(travel.hex,v.calendar,v.minute??480) : generateWeather({
      day: calendar.day,
      month: calendar.month,
      monthName: MONTHS[calendar.month],
      year: calendar.year,
      waterType,
      shipId: v.shipId,
      shipType: v.shipType,
      captain: v.captain,
      previous: v.lastWeather || null,   // enables Dragon #68 day-to-day continuity
    });
    const result = await rules.sailDay(draft, {
      weather, travel, selection, persistent:!!window.GCCFleet?.active, chooseEncounter:promptEncounterAction,
      weatherText:travel ? weather.hex+' · '+weather.region+' · '+formatDate(v.calendar)+' · '+GHTime.format(weather.at)+' · '+weather.summary : weather.source === 'GCCWeather' ? window.GCCWeather?.describeWeather?.(weather) : '',
      riverAt:(...edge) => window.GCCPaths?.edgeRiverCurrentMph?.(...edge),
      appraisal:customsAppraisal()
    });
    if (!result || state.voyage !== v) return null;
    const { speedInfo, events, miles:milesThisDay, repairs, arrival } = result;
    if(v.stores){
      draft.stores=stores.charge(v);
      const left=stores.days(draft);
      events.push({type:'crew',text:v.crewAboard+' rations consumed · '+left+' full days left · '+Math.floor(draft.stores.earned/30)+' gp due.'});
    }
    const departure = buildVoyageLocation({ ...v, dayNumber:draft.dayNumber, calendar, _forceUnderwayLocation:true });
    Object.assign(v, draft);
    for (const item of repairs) addPendingFinanceAction({ ...item, port:departure?.label, location:departure?.label,
      meta:{ ...item.meta, location:departure } }, v);
    if (arrival && v.returning) v.endedAtPort=leg.to;
    if (arrival) ensureSettlement(v).notes.push(arrival);
    updateVoyageLocation('day-end');
    if(v.stores)stores.payroll(v,item=>addPendingFinanceAction(item,v,true));
    if(window.GCCFleet?.active)stores?.reconcile(v,item=>addPendingFinanceAction(item,v,true),estimateRepairCost);
    const pos = shipHexPosition();
    if (pos) v.hexTrail.push(pos);
    const entry = { day:v.dayNumber, date:dateStr, weather, speedInfo, miles:milesThisDay,
                    distTotal:v.distanceCovered, events, hexPos:pos, location: voyageCurrentLocation(v) };
    v.log.push(entry);
    harvestAlerts(v, events);
    mirrorToTableFeed(v, events);
    emitVoyageChanged('day-advanced');
    return entry;
  }

  // ── UI: STYLES ────────────────────────────────────────────────────────────
  function ensureStyles(){
    if (document.getElementById('ve-styles')) return;
    const s = document.createElement('style');
    s.id = 've-styles';
    s.textContent = `
      #voyage-panel {
        /* Default top must clear the fixed gcc-bar (~44px) + #topbar (46px);
           top:64px put the drag header under the toolbar. */
        position:fixed; top:calc(var(--gcc-bar-h, 44px) + 56px); right:24px;
        width:min(500px, calc(100vw - 48px));
        height:min(760px, calc(100vh - var(--gcc-bar-h, 44px) - 80px));
        min-width:420px; min-height:420px; z-index:2000;
        background:rgba(20,14,6,.96); border:1px solid #c8941a; border-radius:10px;
        font-family:'Cinzel',serif; color:#f4e4b8; box-shadow:0 4px 20px rgba(0,0,0,.6);
        max-width:calc(100vw - 24px); max-height:calc(100vh - 24px); display:flex; flex-direction:column;
        overflow:hidden; resize:both;
        container-type:inline-size; container-name:voyage-panel;
      }
      #voyage-panel::after {
        content:''; position:absolute; right:3px; bottom:3px; width:16px; height:16px;
        background:linear-gradient(135deg, transparent 0 45%, rgba(200,148,26,.45) 46% 52%, transparent 53% 62%, rgba(200,148,26,.6) 63% 70%, transparent 71%);
        pointer-events:none; opacity:.9;
      }
      #voyage-panel .ve-hdr {
        display:flex; justify-content:space-between; align-items:center;
        padding:8px 10px; background:rgba(200,148,26,.18); border-bottom:1px solid #8b6e45;
        font-size:13px; font-weight:600; letter-spacing:.05em;
        cursor:grab; user-select:none; flex-shrink:0;
      }
      #voyage-panel .ve-hdr.dragging { cursor:grabbing; }
      #voyage-panel .ve-close {
        background:none; border:none; color:#c8a96e; font-size:14px; cursor:pointer; padding:0 4px;
      }
      #voyage-panel .ve-close:hover { color:#e8b840; }
      #voyage-panel .ve-tabs {
        display:flex; border-bottom:1px solid #8b6e45; background:rgba(0,0,0,.25); flex-shrink:0;
      }
      #voyage-panel .ve-position-dock {
        flex-shrink:0; padding:10px; border-bottom:1px solid rgba(139,110,69,.65);
        background:linear-gradient(180deg, rgba(28,18,7,.96), rgba(18,12,3,.96));
      }
      /* Stacked by default; widen to three columns when the PANEL (not the
         viewport) is wide enough — the panel is user-resizable. */
      #voyage-panel .ve-position-card {
        display:grid; grid-template-columns:1fr;
        gap:10px; align-items:center; padding:9px 10px; border:1px solid rgba(200,148,26,.38);
        border-radius:10px; background:rgba(0,0,0,.22); box-shadow:inset 0 0 0 1px rgba(255,232,170,.04);
      }
      @container voyage-panel (min-width: 700px){
        #voyage-panel .ve-position-card { grid-template-columns:minmax(200px,1.2fr) minmax(260px,2fr) auto; }
        #voyage-panel .ve-position-card.idle { grid-template-columns:1fr auto; }
      }
      #voyage-panel .ve-position-title { min-width:0; }
      #voyage-panel .ve-position-ship {
        font-size:14px; color:#f4e4b8; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
      }
      #voyage-panel .ve-position-route {
        margin-top:2px; color:#e8b840; font-family:Georgia,serif; font-size:12px; line-height:1.25;
      }
      #voyage-panel .ve-position-meta {
        display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:6px; min-width:0;
      }
      #voyage-panel .ve-position-chip {
        background:#0d0600; border:1px solid #4a3518; border-radius:8px; padding:5px 7px;
        font-family:Georgia,serif; min-width:0;
      }
      #voyage-panel .ve-position-chip b {
        display:block; color:#f4e4b8; font-size:12px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;
      }
      #voyage-panel .ve-position-chip span {
        display:block; color:#c8a96e; text-transform:uppercase; letter-spacing:.08em; font-size:8px; margin-top:1px;
      }
      #voyage-panel .ve-position-actions { display:flex; gap:6px; align-items:center; justify-content:flex-end; }
      #voyage-panel .ve-position-actions .ve-btn { width:auto; margin:0; white-space:nowrap; padding:5px 8px; font-size:9px; }
      #voyage-panel .ve-progress-track {
        grid-column:1 / -1; height:5px; background:#0d0600; border:1px solid #4a3518; border-radius:999px; overflow:hidden;
      }
      #voyage-panel .ve-progress-fill { height:100%; background:linear-gradient(90deg,#9c5b18,#e8b840); width:0%; }
      @media (max-width:760px){
        #voyage-panel { left:12px; right:12px; width:auto; min-width:0; }
      }
      @container voyage-panel (max-width: 699px){
        #voyage-panel .ve-position-meta { grid-template-columns:1fr 1fr; }
        #voyage-panel .ve-position-actions { justify-content:flex-start; flex-wrap:wrap; }
      }
      #voyage-panel .ve-tab {
        flex:1; padding:7px 4px; background:none; border:none; color:#8b6e45;
        font-family:'Cinzel',serif; font-size:10px; letter-spacing:.08em; cursor:pointer;
        text-transform:uppercase; border-bottom:2px solid transparent; transition:all .12s;
      }
      #voyage-panel .ve-tab:hover { color:#c8a96e; background:rgba(200,148,26,.06); }
      #voyage-panel .ve-tab.active {
        color:#e8b840; border-bottom-color:#c8941a; background:rgba(200,148,26,.1);
      }
      #voyage-panel .ve-pane { display:none; padding:10px; overflow-y:auto; flex:1; min-height:0; }
      #voyage-panel .ve-ver { font-size:9px; color:#8b6e45; font-weight:400; letter-spacing:0; margin-left:4px; }
      #voyage-panel #ve-pane-voyage.helm { padding:0; scroll-behavior:smooth; }
      #voyage-panel .ve-strip {
        position:sticky; top:0; z-index:5; background:rgba(26,18,8,.98);
        border-bottom:1px solid #8b6e45; padding:8px 12px 6px;
      }
      #voyage-panel .ve-strip-row { display:flex; justify-content:space-between; align-items:baseline; gap:8px; font-size:11px; }
      #voyage-panel .ve-strip .day { font-family:'Cinzel',serif; color:#e8b840; font-size:12px; letter-spacing:.04em; }
      #voyage-panel .ve-strip .wx { color:#c8a96e; font-family:Georgia,serif; text-align:right; }
      #voyage-panel .ve-hullbar { flex:1; height:8px; background:rgba(0,0,0,.5); border:1px solid #4a3518; border-radius:4px; overflow:hidden; }
      #voyage-panel .ve-hullbar > div { height:100%; }
      #voyage-panel .ve-badge { font-size:9px; font-weight:700; letter-spacing:.06em; padding:1px 6px; border-radius:3px; background:rgba(255,153,68,.15); color:#ff9944; border:1px solid rgba(255,153,68,.4); }
      #voyage-panel .ve-badge.red { background:rgba(255,85,68,.15); color:#ff5544; border-color:rgba(255,85,68,.4); }
      #voyage-panel .ve-portstrip { position:relative; height:14px; margin:8px 2px 0; }
      #voyage-panel .ve-portstrip .track { position:absolute; top:6px; left:0; right:0; height:2px; background:#4a3518; }
      #voyage-panel .ve-portstrip .fill { position:absolute; top:6px; left:0; height:2px; background:#77cc88; }
      #voyage-panel .ve-portstrip .node { position:absolute; top:3px; width:8px; height:8px; border-radius:50%; border:1.5px solid #8b6e45; background:#1a1208; transform:translateX(-50%); }
      #voyage-panel .ve-portstrip .node.done { background:#77cc88; border-color:#77cc88; }
      #voyage-panel .ve-portstrip .shipglyph { position:absolute; top:-2px; transform:translateX(-50%); font-size:12px; line-height:1; }
      #voyage-panel .ve-portstrip-lbls { display:flex; justify-content:space-between; font-size:9px; color:#8b6e45; font-family:Georgia,serif; margin-top:2px; }
      #voyage-panel .ve-banner {
        position:sticky; top:0; z-index:6; display:flex; align-items:center; gap:8px;
        background:rgba(120,20,10,.55); border-bottom:1px solid #ff5544;
        padding:6px 12px; font-size:11px; color:#ffd0c8; font-family:Georgia,serif;
      }
      #voyage-panel .ve-banner.gold { background:rgba(200,148,26,.25); border-bottom-color:#c8941a; color:#f4e4b8; }
      #voyage-panel .ve-banner button { flex-shrink:0; }
      #voyage-panel .ve-feed { padding:8px 12px 4px; }
      #voyage-panel .ve-daycard {
        border:1px solid #4a3518; border-radius:6px; background:rgba(0,0,0,.28);
        padding:6px 10px; margin-bottom:8px; font-family:Georgia,serif; font-size:11px;
      }
      #voyage-panel .ve-daycard.old { opacity:.72; }
      #voyage-panel .ve-daycard.sev-damage { border-color:#a33a2e; }
      #voyage-panel .ve-daycard.sev-encounter { border-color:#b8862a; }
      #voyage-panel .ve-daycard.sev-port { border-color:#c8941a; background:rgba(200,148,26,.08); }
      #voyage-panel .ve-daycard .dc-hdr { display:flex; justify-content:space-between; color:#8b6e45; font-size:10px; }
      #voyage-panel .ve-daycard .dc-hdr b { color:#c8a96e; font-weight:600; }
      #voyage-panel .ve-daycard .dc-wx { color:#a08658; margin-top:2px; }
      #voyage-panel .ve-daycard .dc-evt { margin-top:3px; color:#d8c8a0; }
      #voyage-panel .ve-daycard .dc-evt.damage, #voyage-panel .ve-daycard .dc-evt.crew { color:#ff8a7a; }
      #voyage-panel .ve-daycard .dc-evt.encounter { color:#e8b055; }
      #voyage-panel .ve-daycard .dc-evt.port { color:#f0d488; }
      #voyage-panel .ve-daycard .dc-evt.navigation, #voyage-panel .ve-daycard .dc-evt.current { color:#9db8c8; }
      #voyage-panel .ve-daycard .dc-actions { margin-top:5px; display:flex; gap:6px; }
      #voyage-panel .ve-newpill {
        position:sticky; bottom:6px; z-index:5; display:block; margin:0 auto; width:fit-content;
        background:#c8941a; color:#1a1208; font-size:10px; font-weight:700; padding:3px 12px;
        border:none; border-radius:10px; cursor:pointer; font-family:'Cinzel',serif;
      }
      #voyage-panel #ve-helm-footer {
        flex-shrink:0; max-height:45%; overflow:auto; border-top:1px solid #8b6e45; background:rgba(26,18,8,.98); padding:8px 12px;
      }
      #voyage-panel #ve-helm-footer .btnrow { display:flex; gap:6px; flex-wrap:wrap; align-items:center; }
      #voyage-panel #vh-result .ve-select { flex:1; min-width:120px; width:auto; }
      #voyage-panel #vh-result label { font:12px Georgia,serif; }
      #voyage-panel #ve-helm-footer .btnrow .ve-btn { margin:0; }
      #voyage-panel #ve-helm-footer .btnrow #vh-advance { flex:2; }
      #voyage-panel #ve-helm-footer .btnrow button:not(#vh-advance) { flex:1; }
      #voyage-panel .ve-chip {
        display:inline-flex; align-items:center; gap:4px; margin-top:6px; font-size:10px; font-family:Georgia,serif;
        background:rgba(255,153,68,.12); color:#ff9944; border:1px solid rgba(255,153,68,.35);
        padding:2px 10px; border-radius:10px; cursor:pointer;
      }
      #voyage-panel .ve-hud { display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px; margin-top:6px; }
      #voyage-panel .ve-hud .tile { background:rgba(0,0,0,.3); border:1px solid #4a3518; border-radius:5px; padding:4px 7px; }
      #voyage-panel .ve-hud .tile .k { font-size:9px; color:#8b6e45; font-family:Georgia,serif; }
      #voyage-panel .ve-hud .tile .v { font-size:11px; color:#f4e4b8; font-family:Georgia,serif; }
      #voyage-panel .ve-hud .tile .v small { color:#c8a96e; font-size:9px; }
      #voyage-panel .ve-portcall { border:1px solid #c8941a; border-radius:8px; margin:8px 12px 0; overflow:hidden; font-family:Georgia,serif; font-size:11px; }
      #voyage-panel .ve-portcall .pc-hdr { background:rgba(200,148,26,.18); padding:6px 10px; display:flex; justify-content:space-between; color:#e8b840; font-family:'Cinzel',serif; font-size:11px; letter-spacing:.04em; }
      #voyage-panel .ve-portcall .pc-row { display:flex; align-items:center; gap:8px; padding:6px 10px; border-top:1px solid #4a3518; color:#d8c8a0; }
      #voyage-panel .ve-portcall .pc-row.done { color:#8b9e7a; }
      #voyage-panel .ve-portcall .pc-row .st { width:14px; text-align:center; flex-shrink:0; }
      #voyage-panel .ve-portcall .pc-row .tx { flex:1; }
      #voyage-panel .ve-portcall .pc-row .ve-btn { margin:0; font-size:9px; padding:2px 8px; }
      #voyage-panel .ve-flash { animation:veFlash 1.2s ease-out 2; }
      @keyframes veFlash { 0%,100% { box-shadow:none; } 40% { box-shadow:0 0 0 2px #e8b840; } }
      #voyage-panel .ve-pane.active { display:block; }
      #voyage-panel .ve-pane::-webkit-scrollbar { width:4px; }
      #voyage-panel .ve-pane::-webkit-scrollbar-thumb { background:#5a3a0a; border-radius:2px; }
      #voyage-panel .ve-lbl {
        display:block; font-size:9px; letter-spacing:.12em; text-transform:uppercase;
        color:#c8941a; margin:8px 0 3px; font-family:'Cinzel',serif;
      }
      #voyage-panel .ve-lbl:first-child { margin-top:0; }
      #voyage-panel .ve-input, #voyage-panel .ve-select {
        width:100%; background:#0d0600; border:1px solid #5a3a0a; color:#f4e4b8;
        padding:5px 7px; font-size:12px; border-radius:2px; outline:none; font-family:Georgia,serif;
      }
      #voyage-panel .ve-input:focus, #voyage-panel .ve-select:focus { border-color:#c8941a; }
      #voyage-panel .ve-row { display:flex; gap:6px; }
      #voyage-panel .ve-row > * { flex:1; min-width:0; }
      #voyage-panel .ve-btn {
        width:100%; padding:6px; margin-top:6px; background:rgba(200,148,26,.1);
        border:1px solid #5a3a0a; color:#f4e4b8; font-family:'Cinzel',serif;
        font-size:11px; letter-spacing:.05em; cursor:pointer; border-radius:2px; transition:all .14s;
      }
      #voyage-panel .ve-btn:hover { background:rgba(200,148,26,.25); border-color:#c8941a; color:#e8b840; }
      #voyage-panel .ve-btn.primary { border-color:#883311; color:#ff8855; background:rgba(180,50,20,.12); }
      #voyage-panel .ve-btn.primary:hover { background:rgba(180,50,20,.28); border-color:#cc4422; }
      #voyage-panel .ve-btn.danger { border-color:#661111; color:#ff5544; }
      #voyage-panel .ve-btn:disabled { opacity:.4; cursor:not-allowed; }
      #voyage-panel .ve-status {
        font-size:10px; color:#c8a96e; padding:6px 8px; margin-top:8px;
        background:rgba(0,0,0,.3); border-left:2px solid #5a3a0a; font-family:Georgia,serif;
        line-height:1.4;
      }
      #voyage-panel .ve-help {
        font-size:10px; color:#c8a96e; padding:7px 8px; margin:4px 0 8px;
        background:rgba(200,148,26,.07); border:1px solid rgba(200,148,26,.18);
        border-radius:6px; font-family:Georgia,serif; line-height:1.35;
      }
      #voyage-panel .ve-advanced-route {
        margin-top:8px; padding:6px 8px; border:1px solid rgba(200,148,26,.18);
        border-radius:6px; background:rgba(0,0,0,.18); color:#c8a96e; font-size:10px;
      }
      #voyage-panel .ve-advanced-route summary { cursor:pointer; color:#d9b76f; }
      #voyage-panel .ve-route-summary {
        padding:5px 6px; margin-bottom:4px; color:#e8b840; background:rgba(200,148,26,.08);
        border-bottom:1px solid rgba(200,148,26,.18); font-size:10px;
      }
      #voyage-panel .ve-legs {
        margin:6px 0; font-size:11px; font-family:Georgia,serif;
        max-height:260px; overflow-y:auto;
      }
      /* Sailing-plan timeline */
      #voyage-panel .ve-tl-stop {
        display:flex; align-items:baseline; gap:7px; padding:2px 0;
      }
      #voyage-panel .ve-tl-node { flex:0 0 16px; text-align:center; font-size:11px; }
      #voyage-panel .ve-tl-port {
        color:#f4e4b8; font-family:'Cinzel',serif; font-size:11px; letter-spacing:.03em;
        cursor:pointer; text-decoration:underline dotted rgba(200,148,26,.45);
      }
      #voyage-panel .ve-tl-port:hover { color:#e8b840; }
      #voyage-panel .ve-tl-meta { color:#8b6e45; font-size:9px; margin-left:auto; white-space:nowrap; }
      #voyage-panel .ve-tl-leg { display:flex; gap:7px; align-items:stretch; }
      #voyage-panel .ve-tl-rail {
        flex:0 0 16px; position:relative;
      }
      #voyage-panel .ve-tl-rail::before {
        content:''; position:absolute; top:0; bottom:0; left:50%;
        border-left:2px dotted #5a3a0a;
      }
      #voyage-panel .ve-tl-leg-body { flex:1; min-width:0; padding:3px 0 5px; }
      #voyage-panel .ve-tl-leg-line { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
      #voyage-panel .ve-tl-water { color:#c8a96e; font-size:9px; }
      #voyage-panel .ve-tl-days { color:#c8a96e; font-size:9px; }
      #voyage-panel .ve-tl-warn { display:block; color:#ff9944; font-size:9px; font-style:italic; margin-top:2px; }
      #voyage-panel .ve-tl-path { display:block; color:#5f7d8f; font-size:9px; margin-top:2px; }
      #voyage-panel .ve-leg-x {
        background:none; border:none; color:#aa4422; cursor:pointer; font-size:14px;
        padding:0 3px; line-height:1; margin-left:auto;
      }
      #voyage-panel .ve-leg-x:hover { color:#ff6644; }
      #voyage-panel .ve-leg-dist {
        width:58px; min-width:58px; flex:0 0 auto; padding:3px 5px; font-size:10px; text-align:right;
      }
      #voyage-panel .ve-leg-mi { color:#8b6e45; font-size:9px; flex:0 0 auto; }
      #voyage-panel .ve-dist-badge { text-transform:uppercase; letter-spacing:.06em; font-size:8px; }
      #voyage-panel .ve-dist-badge.measured  { color:#77cc88; }
      #voyage-panel .ve-dist-badge.estimated { color:#ff9944; }
      #voyage-panel .ve-dist-badge.manual    { color:#88ccee; }
      #voyage-panel .ve-port-add {
        display:flex; gap:6px; align-items:center; margin-top:7px; font-style:normal;
      }
      #voyage-panel .ve-port-add .ve-select,
      #voyage-panel .ve-port-add .ve-input { flex:1; min-width:0; }
      #voyage-panel .ve-port-add .ve-mini { flex:0 0 auto; white-space:nowrap; }
      #voyage-panel .ve-log {
        font-size:11px; font-family:Georgia,serif; line-height:1.4;
      }
      #voyage-panel .ve-log-day {
        border-top:1px solid #5a3a0a; padding:6px 0; margin-top:6px;
      }
      #voyage-panel .ve-log-day:first-child { border-top:0; margin-top:0; }
      #voyage-panel .ve-log-hdr { color:#e8b840; font-family:'Cinzel',serif; font-size:11px; letter-spacing:.04em; }
      #voyage-panel .ve-log-sub { color:#c8a96e; font-size:10px; margin-top:2px; }
      #voyage-panel .ve-log-evt { color:#f4e4b8; margin-top:3px; padding-left:8px; }
      #voyage-panel .ve-log-evt.damage { color:#ff7755; }
      #voyage-panel .ve-log-evt.port   { color:#55cc88; }
      #voyage-panel .ve-warn { color:#ff9944; font-size:10px; font-style:italic; margin-top:4px; }
      #voyage-panel .ve-diagnostic {
        margin-top:8px; padding:6px 8px; border:1px solid rgba(200,148,26,.22);
        border-radius:8px; background:rgba(18,12,3,.38); color:#c8a96e; font-size:10px;
      }
      #voyage-panel .ve-diagnostic summary {
        cursor:pointer; color:#d9b76f; font-family:'Cinzel',serif; letter-spacing:.04em;
      }
      #voyage-panel .ve-diagnostic div { margin-top:5px; line-height:1.35; font-style:italic; }
      #voyage-panel .ve-port-help { font-style:italic; margin-bottom:4px; }
      #voyage-panel .ve-port-row {
        display:flex; align-items:center; gap:8px; padding:3px 2px; font-style:normal;
        border-bottom:1px solid rgba(200,148,26,.1);
      }
      #voyage-panel .ve-port-row:last-child { border-bottom:0; }
      #voyage-panel .ve-port-name { flex:1; min-width:0; color:#f4e4b8; font-family:Georgia,serif; font-size:11px; }
      #voyage-panel .ve-port-status { color:#c8a96e; font-size:10px; white-space:nowrap; }
      #voyage-panel .ve-port-status.landmark { color:#77cc88; }
      #voyage-panel .ve-port-status.placed { color:#88ccee; }
      #voyage-panel .ve-port-status.missing { color:#ff9944; }
      #voyage-panel .ve-port-btns { display:flex; gap:4px; }
      #voyage-panel .ve-mini {
        background:rgba(200,148,26,.1); border:1px solid #5a3a0a; color:#f4e4b8;
        font-family:'Cinzel',serif; font-size:9px; letter-spacing:.04em;
        padding:2px 7px; cursor:pointer; border-radius:2px;
      }
      #voyage-panel .ve-mini:hover { background:rgba(200,148,26,.25); border-color:#c8941a; color:#e8b840; }
      #voyage-panel .ve-mini.danger { border-color:#661111; color:#ff5544; }
      body.ve-placing-port #map-wrap { cursor:crosshair !important; }

      /* Toolbar button */
      #btn-voyage.active { background:rgba(100,180,220,.22); color:#aaddff; border-color:#4488aa; }

      /* Map overlays */
      #voyage-overlay { pointer-events:none; }
      #voyage-overlay polyline {fill:none;stroke-linecap:round;stroke-linejoin:round}
      #voyage-overlay .voyage-route-halo,#voyage-overlay .voyage-route {
        stroke-dasharray:calc(10px * var(--voy-unit)) calc(7px * var(--voy-unit));
        stroke:#fff6d3;stroke-width:calc(5px * var(--voy-unit));
      }
      #voyage-overlay .voyage-route {stroke:#1253a0;stroke-width:calc(3px * var(--voy-unit))}
      #voyage-overlay .voyage-trail {stroke:#5087a4;stroke-width:calc(3px * var(--voy-unit))}
      #voyage-overlay .voyage-arrow {fill:#09376f;stroke:#fff6d3;stroke-width:1.3}
      #voyage-overlay .voyage-ship {fill:#ffd686;stroke:#282015;stroke-width:1.6;stroke-linejoin:round}
      #ve-chart-warning:not(:empty){padding:6px;color:#ffc273}
      /* Ship management */
      #voyage-panel[data-view] :is(.ve-strip-row,.day,.ve-hud .k,.ve-hud .v,.ve-hud small,.ve-banner,.ve-portcall,.pc-hdr,.ve-daycard,.ve-portstrip-lbls,.ve-feed,.ve-log-day,.ve-tl-stop,.ve-tl-leg,.ve-tl-meta,.ve-log-day div,.ve-feed div,.ve-legs div) {font:14px/1.4 system-ui!important}
      #voyage-panel[data-view] :is(.ve-hud .k,.ve-strip-row>span:first-child,.ve-portstrip-lbls,.ve-feed>div,.ve-legs>div) {color:#e3c487!important}
      #voyage-panel[data-view] :is(.ve-strip,.ve-banner) {position:static}
      #voyage-panel[data-view] :is(.ve-banner,.pc-row) {flex-wrap:wrap}
      #voyage-panel[data-view] :is(.ve-banner,.pc-row) .ve-btn {width:auto;font-size:14px!important}
      #voyage-panel[data-view] :is(.ve-banner>span,.pc-row .tx) {min-width:145px}
      #voyage-panel[data-view] .vc-lot-act .vc-qty {width:66px}
      #voyage-panel[data-view] .vc-lot-act {margin-left:0}
      #voyage-panel[data-view] .vc-lot-main {flex-basis:224px}
      #voyage-panel[data-view] .vc-lot {padding:10px 0}
      #voyage-panel[data-view] .vc-lot-title {flex-wrap:wrap}
      #voyage-panel[data-view] .ship-stats span:first-child {flex:none}
      #voyage-panel[data-view] .vf-pending-controls {display:flex;flex-wrap:wrap;gap:6px}
      #voyage-panel[data-view] .vf-pending-controls > * {flex:1 1 90px}
      #voyage-panel[data-view] .vf-pending-controls button {margin:0}
      #voyage-panel[data-view] #ve-pane-voyage {scroll-behavior:auto}
      #voyage-panel[data-view] #ve-helm-footer .btnrow button {min-width:78px}
      #voyage-panel[data-view] .ve-hud {grid-template-columns:repeat(3,minmax(0,1fr))}
      #voyage-panel[data-view] .ve-hud small {display:block}
      #voyage-panel[data-view] .ve-strip-row {flex-wrap:wrap}
      #voyage-panel[data-view] .ve-portstrip-lbls {gap:6px}
      #voyage-panel[data-view] .ve-portstrip-lbls span {white-space:normal}
      #voyage-panel[data-view] .ve-strip .ve-help {margin-bottom:0}
      #voyage-panel[data-view] [data-vf-form] label {display:block}
      #voyage-panel[data-view] .ve-input,#voyage-panel[data-view] .ve-select {line-height:1.25}
      /* Each view shares the campaign lock on the voyage pane. */
      #voyage-panel:not([data-view="voyage"]) #ve-voyage-body,
      #voyage-panel:not([data-view="market"]) #gcc-voyage-cargo-card,
      #voyage-panel:not([data-view="treasury"]) :is(#gcc-voyage-finance-voyage,#gcc-voyage-finance-settlement),
      #voyage-panel [hidden], #voyage-panel #vs-status:empty {display:none!important}
      #voyage-panel[data-view] {font:14px/1.4 system-ui,sans-serif;overflow-wrap:anywhere;background:#19130d}
      #voyage-panel .ve-tabs {display:grid;grid-template-columns:repeat(4,1fr)}
      #voyage-panel .ve-tabs .ve-tab {font:600 14px system-ui;letter-spacing:0;text-transform:none;padding:10px 1px;color:#e0cfaa}
      #voyage-panel .ve-nav-more {position:relative}
      #voyage-panel .ve-nav-more summary {text-align:center;cursor:pointer;font-weight:600;padding:10px 0;color:#ebd6af}
      #voyage-panel .ve-nav-more div {position:absolute;right:2px;top:100%;z-index:50;background:#281e12;border:1px solid #98713a;box-shadow:0 6px 16px #0009;width:168px}
      #voyage-panel .ve-nav-more button {display:block;width:100%}
      #voyage-panel .ve-nav-more:has(.active) summary {color:#ffd579;background:#49351b}
      #voyage-panel[data-view] .ve-strip {position:static}
      #voyage-panel .ve-brief {background:#302416;border-left:3px solid #d5a34a;padding:10px 12px;margin:8px 0;line-height:1.5}
      #voyage-panel .ve-brief strong {color:#ffdb8d;font-size:16px}
      #voyage-panel .ve-brief progress {width:100%;height:10px;accent-color:#dca94e}
      #voyage-panel .ve-secondary {color:#dbc395;margin:6px 0}
      #voyage-panel .ve-secondary summary {cursor:pointer;padding:6px 0}
      #voyage-panel #ve-helm-footer .btnrow #vh-until {flex:2}
      #voyage-panel .ve-tabs .ve-tab.active {background:#49351b;color:#ffdb82;border-bottom:3px solid #edb74f}
      #voyage-panel :is(button,input,select,summary):focus-visible {outline:2px solid #ffde85;outline-offset:-2px}
      #voyage-panel .ve-hdr {font: bold 17px Georgia,serif}
      #voyage-panel .ve-ver {font-size:12px;color:#d8bf94}
      #voyage-panel #ve-feedback:not(:empty) {padding:8px 12px;color:#fff2cc;background:#42351d;border-left:4px solid #eeb851;max-height:15vh;overflow:auto}
      #voyage-panel .ship-line,#voyage-panel .prep-step {display:flex;align-items:center;gap:8px;justify-content:space-between;flex-wrap:wrap}
      #voyage-panel .ship-line :is(b,strong),#voyage-panel h3 {font:bold 18px Georgia,serif;color:#ffda88}
      #voyage-panel h3 {margin:12px 0}
      #voyage-panel .prep-step {padding:10px 0;border-bottom:1px solid #534125}
      #voyage-panel .prep-step span:first-child {flex:1;min-width:90px}
      #voyage-panel .prep-step button {min-width:128px}
      #voyage-panel .ship-line button,#voyage-panel .prep-step button {width:auto;margin:0}
      #voyage-panel[data-view] .ve-btn,#voyage-panel[data-view] .ve-close {font:600 14px/1.25 system-ui;letter-spacing:0;min-height:36px;padding:6px 10px}
      #voyage-panel[data-view] button:disabled {opacity:.7;cursor:not-allowed}
      #voyage-panel[data-view] .ve-btn.primary:enabled {background:#edbd62;color:#251703;border-color:#ffdb96}
      #voyage-panel[data-view] .ve-btn.primary:enabled:hover {background:#ffdb96}
      #voyage-panel[data-view] :is(.ve-input,.ve-select) {font:16px system-ui;min-height:38px;max-width:100%;box-sizing:border-box}
      #voyage-panel[data-view] :is(.ve-help,.ve-lbl,.ve-status,.vf-muted,.vc-muted,.vc-warning,.vc-lot-meta,.vc-lot-sub,.vc-section summary,.vc-lot-title b,.vc-lot-price,.vc-profit,.vc-loss,.ve-log-sub,.ve-legs,.vf-pending,#vs-status) {font:14px/1.4 system-ui!important;text-transform:none;letter-spacing:0}
      #voyage-panel[data-view] :is(.ve-help,.ve-lbl,.vf-muted,.vc-muted,.vc-lot-meta,.vc-lot-sub) {color:#e2cda7}
      #voyage-panel[data-view] :is(.vc-card,.vf-card) {font:14px/1.4 system-ui;margin:8px;padding:12px}
      #voyage-panel[data-view] .vc-section summary {padding:8px 0;color:#ffde93;font-weight:bold!important}
      #voyage-panel .money-fields {display:grid;grid-template-columns:1.25fr 1fr;gap:8px;margin-bottom:8px}
      #voyage-panel .money-fields label {min-width:0}
      #voyage-panel [data-preview] {margin-top:8px;color:#ffda88}
      #voyage-panel .vc-lot-act {max-width:100%;flex-wrap:wrap}
      #voyage-panel[data-view] .vc-lot-act button {white-space:normal}
      @container voyage-panel (max-width:480px){
        #voyage-panel .ve-tabs {grid-template-columns:repeat(4,1fr)}
        #voyage-panel .ve-row {flex-wrap:wrap}
        #voyage-panel .ve-row > * {flex-basis:115px}
        #voyage-panel .ship-line {gap:5px}
        #voyage-panel[data-view] .ve-btn {min-height:40px}
        #voyage-panel[data-view] :is(.vc-card,.vf-card) {padding:8px;margin:3px}
      }
      #voyage-overlay .voyage-port {
        fill:#44aadd; stroke:#1a0f03; stroke-width:.5;
      }
    `;
    document.head.appendChild(s);
  }

  // ── UI: PANEL CONSTRUCTION ────────────────────────────────────────────────
  function buildPanel(){
    const p = document.createElement('div');
    p.id = 'voyage-panel';
    p.innerHTML = `
      <div class="ve-hdr">
        <span>⚓ <span id="ve-title">Voyage Simulator</span> <span class="ve-ver">v${VOYAGE_VERSION}</span></span>
        <button class="ve-close" title="Exit (Esc)">✕</button>
      </div>
      <div class="ve-tabs">
        <button class="ve-tab" data-tab="voyage">Voyage</button>
        <button class="ve-tab" data-tab="route">Route</button>
        <button class="ve-tab" data-tab="market">Market</button>
        <details class="ve-nav-more"><summary>More</summary><div>
        <button class="ve-tab" data-tab="treasury">Ship Accounts</button>
        <button class="ve-tab" data-tab="log">Log</button>
        <button class="ve-tab active" data-tab="setup">Ship Settings</button></div></details>
      </div>
      <div id="vs-status" role="status" style="font:12px Georgia,serif;color:#ebca81;padding:3px 12px;overflow-wrap:anywhere"></div>
      <div class="ve-position-dock" id="ve-position-dock"></div>
      <div id="ve-feedback" role="status" aria-live="polite"></div>
      <div class="ve-pane active" id="ve-pane-setup">${setupPaneHTML()}</div>
      <div class="ve-pane" id="ve-pane-route">${routePaneHTML()}</div>
      <div class="ve-pane" id="ve-pane-voyage">${voyagePaneHTML()}</div>
      <div class="ve-pane" id="ve-pane-log"><div class="ve-log" id="ve-log"></div></div>
      <div id="ve-helm-footer" style="display:none"></div>
    `;
    document.body.appendChild(p);
    state.panelEl = p;

    // Drag
    if (typeof window.makeDraggable === 'function'){
      const hdr = p.querySelector('.ve-hdr');
      state.veDrag = window.makeDraggable(p, hdr, 'gh-voyage-pos');
      state.veDrag.restore();
    }

    // Size persistence: makeDraggable only saves x/y, so a resized panel
    // snapped back to defaults on refresh. Restore, then track via
    // ResizeObserver (debounced) under gh-voyage-size.
    try {
      const SZ = 'gh-voyage-size';
      const sz = JSON.parse(localStorage.getItem(SZ) || 'null');
      if (sz && sz.w >= 420 && sz.h >= 420){
        p.style.width  = Math.min(sz.w, window.innerWidth  - 24) + 'px';
        p.style.height = Math.min(sz.h, window.innerHeight - 24) + 'px';
      }
      if (typeof ResizeObserver === 'function'){
        let szT = null;
        new ResizeObserver(() => {
          clearTimeout(szT);
          szT = setTimeout(() => {
            try { localStorage.setItem(SZ, JSON.stringify({ w:p.offsetWidth, h:p.offsetHeight })); }
            catch (err){ /* ignore */ }
          }, 250);
        }).observe(p);
      }
    } catch (err){ /* ignore */ }

    p.querySelector('.ve-close').onclick = exit;
    p.querySelectorAll('.ve-tab').forEach(t =>
      t.onclick = () => setActiveTab(t.dataset.tab));
    p.querySelector('#ve-position-dock')?.addEventListener('click', e => {
      const action = e.target?.closest?.('[data-ve-pos-action]')?.dataset?.vePosAction;
      if (action === 'center') centerMapOnShip();
      if (action === 'route') setActiveTab('route');
      if (action === 'log') setActiveTab('log');
    });

    wireSetupPane();
    wireRoutePane();
    renderPositionHeader();
    wireVoyagePane();
    p.addEventListener('click',e=>{
      if(!e.target.closest('.ve-nav-more'))p.querySelector('.ve-nav-more').open=false;
      if(e.target.closest('#ve-depart'))return startVoyage();
      const tab=e.target.closest('[data-go]')?.dataset.go;
      if(tab)setActiveTab(tab);
    });
    document.addEventListener('gcc:finance:changed',()=>queueMicrotask(refreshShip));
    setActiveTab(window.GCCFleet?.active||state.voyage?'voyage':'setup');
  }

  // Setup tab: captain, ship, crew, and departure date only.
  function setupPaneHTML(){
    const shipOpts = SHIP_TEMPLATES.map(s =>
      `<option value="${s.id}">${esc(s.name)} (rating ${s.dailySail}, ${s.hull} HP)</option>`).join('');
    const monthOpts = MONTHS.map((m,i) => `<option value="${i}">${esc(m)}</option>`).join('');

    return `
      ${window.GCCFleet?.html() || ''}
      <div id="ve-sailing-options">
      <div class="ve-help">Manage officers in Ships. Enabled rosters supply proficiency checks. Manual Sailing and Piloting targets are fallbacks.</div>
      <label class="ve-lbl">Captain Name</label>
      <input class="ve-input" id="ve-capt" type="text" value="Captain" maxlength="40">

      <label class="ve-lbl">Ship</label>
      <select class="ve-select" id="ve-ship">${shipOpts}</select>
      ${mmo?'<div class="ve-help" id="ve-mmo-rate"></div>':''}

      <div class="ve-row">
        <div>
          <label class="ve-lbl">Sail rating</label>
          <input class="ve-input" id="ve-speed" type="number" min="1" max="120" value="35">
        </div>
        <div>
          <label class="ve-lbl">Hull HP</label>
          <input class="ve-input" id="ve-hull" type="number" min="1" max="80" value="21">
        </div>
      </div>

      <div class="ve-row">
        <div>
          <label class="ve-lbl">Full crew (optional)<input class="ve-input" id="ve-complement" type="number" min="1" step="1" placeholder="Track losses only"></label>
          <label class="ve-lbl">Crew Quality</label>
          <select class="ve-select" id="ve-crew">
            <option value="green">Green (−2)</option>
            <option value="average" selected>Average (0)</option>
            <option value="experienced">Experienced (+1)</option>
            <option value="veteran">Veteran (+2)</option>
          </select>
        </div>
        <div>
          <label class="ve-lbl">Ship Quality</label>
          <select class="ve-select" id="ve-quality" title="Seafaring ship quality: speed and Wind Damage Table modifiers">
            <option value="unseaworthy">Unseaworthy (75% speed, frail)</option>
            <option value="average" selected>Average</option>
            <option value="good">Good (−10% wind damage)</option>
            <option value="excellent">Excellent (+10% spd, −30% dmg)</option>
          </select>
        </div>
        <div>
          <label class="ve-lbl">Nav Skill</label>
          <input class="ve-input" id="ve-nav" type="number" min="1" max="20" value="12">
        </div>
        <div>
          <label class="ve-lbl">Ship Sailing</label>
          <input class="ve-input" id="ve-sail" type="number" min="1" max="20" value="12" title="Ship (Sailing) proficiency target on d20 — storm and waterspout checks.">
        </div>
        <div>
          <label class="ve-lbl">Smuggling</label>
          <input class="ve-input" id="ve-smuggle" type="number" min="1" max="20" value="4" title="Smuggling proficiency target on d20, minus port size. 4 = no proficiency.">
        </div>
      </div>

      <div class="ve-row">
        <div>
          <label class="ve-lbl">Start Day</label>
          <input class="ve-input" id="ve-sday" type="number" min="1" max="28" value="1">
        </div>
        <div>
          <label class="ve-lbl">Month</label>
          <select class="ve-select" id="ve-smonth">${monthOpts}</select>
        </div>
        <div>
          <label class="ve-lbl">Year CY</label>
          <input class="ve-input" id="ve-syear" type="number" min="1" max="999" value="576">
        </div>
      </div>

      ${mmo?`<label class="ve-lbl">Departure time<input type="time" class="ve-input" id="ve-stime" value="08:00"></label>
      <label id="ve-schedule-wrap"><input type="checkbox" id="ve-schedule"> Schedule a later departure</label>
      <button class="ve-btn" id="ve-clock">Use earliest departure</button>
      <div class="ve-help" id="ve-clock-note">The ship keeps its own clock. Sailing never advances the party.</div>`:''}
      <label class="ve-lbl">Wind Damage Exposure</label>
      <select class="ve-select" id="ve-windexp" title="Wind Damage Table rolls per gale/storm/hurricane day">${Object.entries(WIND_EXPOSURE).map(([k,e]) => `<option value="${k}"${k==='reduced'?' selected':''}>${esc(e.label)}</option>`).join('')}</select>

      <div class="ve-status">Configure captain, ship, crew, and departure date here. Plan the itinerary on the Route tab.</div></div>
    `;
  }

  // Route tab: route builder, itinerary timeline, port setup.
  function routePaneHTML(){
    const allPorts = portNames();
    const availablePorts = allPorts.filter(portAvailable);
    const missingPorts   = allPorts.filter(n => !portAvailable(n));
    const portOpts = availablePorts.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
    const waterOpts = WATER_TYPES.map(w => `<option value="${w.id}">${esc(w.label)}</option>`).join('');

    return `
      <div class="ve-help">Pick a port and add it to your route. Add more stops or prepare to sail.</div>

      <div class="ve-row">
        <div>
          <label class="ve-lbl" id="ve-from-lbl">Start Port</label>
          <select class="ve-select" id="ve-from">${portOpts}</select>
        </div>
        <div>
          <label class="ve-lbl">Next Stop</label>
          <select class="ve-select" id="ve-to"></select>
        </div>
      </div>
      <div class="ve-row">
        <div>
          <label class="ve-lbl">Water Type for This Leg</label>
          <select class="ve-select" id="ve-water">${waterOpts}</select>
        </div>
        <div>
          <label class="ve-lbl">&nbsp;</label>
          <button class="ve-btn primary" id="ve-addleg" style="margin-top:0">Add Destination</button>
        </div>
      </div>

      <div id="ve-chart-warning" role="status"></div>
      <div class="ve-help" id="ve-preview" role="status"></div>
      <label class="ve-lbl">Sailing Plan</label>
      <div class="ve-legs" id="ve-legs"></div>
      <div class="ve-row">
        <button class="ve-btn danger" id="ve-clearroute">Clear route</button>
        <button class="ve-btn primary" id="ve-start">Depart</button>
      </div>

      ${(() => {
        const rows = allPorts.map(n => {
          const src = portSource(n);
          const status = src === 'seaport' ? '⚓ seaport'
            : src === 'landmark' ? '✓ landmark'
            : src === 'placed' ? `📍 ${esc(hexLabel(portOverrideHex(n)))}`
            : '— not placed';
          const btns = src === 'seaport'
            ? `<button class="ve-mini danger" data-demote-port="${esc(n)}" title="Remove the trading-seaport tag">Demote</button>`
            : src === 'landmark' ? ''
            : src === 'placed'
              ? `<button class="ve-mini" data-place-port="${esc(n)}">Re-place</button><button class="ve-mini danger" data-clear-port="${esc(n)}" title="Clear placed hex">✕</button>`
              : `<button class="ve-mini" data-place-port="${esc(n)}">Place</button>`;
          return `<div class="ve-port-row"><span class="ve-port-name">${esc(n)}</span><span class="ve-port-status ${src || 'missing'}">${status}</span><span class="ve-port-btns">${btns}</span></div>`;
        }).join('');
        const promotable = promotablePortLandmarks();
        const promoteOpts = promotable.map(p =>
          `<option value="${esc(p.name)}" data-hexid="${esc(p.id)}" data-kind="${esc(p.kind)}">${esc(p.name)} (${esc(p.kind)})</option>`).join('');
        const located = allPorts.length - missingPorts.length;
        return `<details class="ve-diagnostic" ${missingPorts.length ? 'open' : ''}>
          <summary>Port setup: ${located} port${located === 1 ? '' : 's'} located${missingPorts.length ? ` · ${missingPorts.length} missing` : ''}</summary>
          <div class="ve-port-help">Ports are landmarks tagged as trading seaports (⚓). Promote any water-adjacent landmark below, or add a custom port by name and click its hex on the Darlene map. Placed hexes are stored locally; a matching landmark always takes precedence.</div>
          ${rows || '<div class="ve-port-help">No ports yet — promote a landmark or place one below.</div>'}
          ${promotable.length ? `
            <div class="ve-port-add">
              <select class="ve-select" id="ve-promote-sel">${promoteOpts}</select>
              <button class="ve-mini" id="ve-promote-btn" title="Tag this landmark as a trading seaport">Make Port</button>
            </div>` : ''}
          <div class="ve-port-add">
            <input class="ve-input" id="ve-newport-name" type="text" maxlength="40" placeholder="New port name…">
            <button class="ve-mini" id="ve-newport-btn" title="Place a custom port by clicking a map hex">Place on Map</button>
          </div>
        </details>`;
      })()}

      <div class="ve-status" id="ve-status" hidden>Build the sailing plan, then Depart. Routes and active voyages persist after refresh.</div>
    `;
  }

  function hexLabel(pos){
    if (!pos) return '—';
    try { if (typeof hexIdStr === 'function') return hexIdStr(pos.col, pos.row); }
    catch (err){ /* ignore */ }
    return `${pos.col}, ${pos.row}`;
  }

  function remainingVoyageMiles(v=state.voyage){
    if (!v?.legs?.length) return 0;
    if (v.finished || v.shipSank) return 0;
    const p = currentLegProgress(v);
    const future = v.legs.slice(Number(v.currentLegIdx || 0) + 1)
      .reduce((sum, l) => sum + Number(l.distance || 0), 0);
    return Math.max(0, Math.round(Number(p.milesRemainingOnLeg || 0) + future));
  }

  function linkedShipName(v=state.voyage){
    try {
      const link = window.GCCVoyageFinance?.getLink?.() || {};
      const fs = window.GCCFinance?.getState?.();
      const asset = fs?.assets?.find?.(a => a.id === link.assetId);
      if (asset?.name) return asset.name;
    } catch (err){ /* ignore */ }
    return v?.shipType || 'Ship';
  }

  function shipLost(){
    const asset=window.GCCFleet?.active?.asset;
    return !!(state.voyage?.shipSank||asset?.voyageCondition?.shipSank||asset?.conditionPct===0);
  }
  function positionHeaderHTML(){
    const v = state.voyage;
    if(!v&&shipLost())return '<div class="ve-position-card sunk"><b>'+esc(GCCFleet.active.asset.name)+' · Lost at sea</b></div>';
    if (!v){
      const planned = state.routeLegs?.length ? voyageRouteLabel({ legs:state.routeLegs }) : '';
      const start = state.panelEl?.querySelector('#ve-from')?.value || '';
      const startHex = start ? portHex(start) : null;
      return `<div class="ve-position-card idle">
        <div class="ve-position-title">
          <div class="ve-position-ship">⚓ No active voyage</div>
          <div class="ve-position-route">${planned ? `Planned route: ${esc(planned)}` : (start ? `Current planner port: ${esc(start)}` : 'Plan an itinerary on the Setup tab.')}</div>
        </div>
        <div class="ve-position-actions">
          <button class="ve-btn" data-ve-pos-action="route">Route Planner</button>
          <button class="ve-btn" data-ve-pos-action="center" ${startHex ? '' : 'disabled'}>Center Map</button>
        </div>
      </div>`;
    }
    updateVoyageLocation('position-header');
    const loc = voyageCurrentLocation(v) || {};
    const leg = currentLeg(v);
    const pos = loc.currentHex || shipHexPosition();
    const remaining = remainingVoyageMiles(v);
    const eta = (!v.finished && !v.shipSank && Number(v.dailySail || 0) > 0)
      ? v.legs.slice(v.currentLegIdx).reduce((n,l,i)=>{
          const days=daysFor(l,v,i?0:v.milesOnLeg);
          return n==null||days==null?null:n+days;
        },0)
      : 0;
    const total = Math.max(1, Number(v.totalDistance || 0));
    const pct = v.finished && !v.shipSank ? 100 : Math.max(0, Math.min(100, Math.round(Number(v.distanceCovered || 0) / total * 100)));
    const status = v.shipSank ? 'Sunk' : v.finished ? 'Arrived' : loc.mode === 'underway' ? 'Underway' : 'Docked';
    const legMeta = leg ? `${Math.round(Number(v.milesOnLeg || 0))}/${Number(leg.distance || 0)} mi` : '—';
    return `<div class="ve-position-card ${esc(loc.mode || '')}">
      <div class="ve-position-title">
        <div class="ve-position-ship">${loc.mode === 'underway' ? '🚢' : loc.mode === 'arrived' ? '⚓' : loc.mode === 'sunk' ? '☠' : '⚓'} ${esc(linkedShipName(v))}</div>
        <div class="ve-position-route">${esc(loc.label || voyageRouteLabel(v) || 'At sea')}</div>
      </div>
      <div class="ve-position-meta">
        <div class="ve-position-chip"><b>${esc(status)}</b><span>Status</span></div>
        <div class="ve-position-chip"><b>${esc(v.currentDate || formatDate(v.calendar))}</b><span>Date</span></div>
        <div class="ve-position-chip"><b>${esc(hexLabel(pos))}</b><span>Current Hex</span></div>
        <div class="ve-position-chip"><b>${esc(legMeta)}</b><span>Current Leg</span></div>
        <div class="ve-position-chip"><b>${remaining} mi</b><span>Remaining</span></div>
        <div class="ve-position-chip"><b>${eta ? `${eta} day${eta === 1 ? '' : 's'}` : '—'}</b><span>ETA</span></div>
      </div>
      <div class="ve-position-actions">
        <button class="ve-btn" data-ve-pos-action="center" ${pos ? '' : 'disabled'}>Center Map on Ship</button>
        ${v.shipSank?'':'<button class="ve-btn" data-ve-pos-action="route">Show Route</button>'}
        <button class="ve-btn" data-ve-pos-action="log">Open Log</button>
      </div>
      <div class="ve-progress-track"><div class="ve-progress-fill" style="width:${pct}%"></div></div>
    </div>`;
  }

  function notice(text){
    const node=state.panelEl?.querySelector('#ve-feedback');
    if(node && node.textContent!==text)node.textContent=text;
  }

  function refreshShip(){
    if(!state.panelEl || !window.GCCFleet?.active)return;
    renderPositionHeader();
    if(!state.voyage && state.activeTab==='voyage')renderVoyagePane();
  }

  function preparation(){
    const ship=GCCFleet.active, a=ship.asset, hold=holdAppraisal();
    const balance=window.GCCFinance?.getBalance('venture',a.linkedVentureId)||0;
    const route=state.routeLegs.map(l=>l.to).join(' → ');
    const crew=a.voyageCondition?.crewRequired?a.voyageCondition.crewAboard:(ship.setup?.complement||state.panelEl.querySelector('#ve-complement')?.value);
    const captain=ship.setup?.capt||a.captain||state.panelEl.querySelector('#ve-capt')?.value;
    const row=(done,label,tab,action)=>`<div class="prep-step"><span>${done?'✓':'○'} &nbsp;${esc(label)}</span><button class="ve-btn" data-go="${tab}">${action}</button></div>`;
    const totals=routeTotals();
    const when=mmo?formatDate(plannedStartCalendar())+' · '+GHTime.format(minuteInput()):'';
    return `<div class="ve-brief">
      <strong>${route?esc(a.location+' → '+route):'In port · '+esc(a.location)}</strong><br>
      ${route?totals.miles+' mi · '+(totals.days==null?'ETA unavailable':totals.days+' sailing days in fair weather')+'<br>Departure · '+esc(when):'Choose where the ship will sail next.'}
      <div>${route?'<button class="ve-btn primary" id="ve-depart">Depart</button> <button class="ve-btn" data-go="route">Edit route</button>':'<button class="ve-btn primary" data-go="route">Plan Voyage</button>'}</div>
      </div>
      ${ship.setup?.ship==='sloop'?'<div class="prep-step">Sloop · '+GCCSeafaring.sloopWatch(crew).label+' · '+GCCSeafaring.sloopWatch(crew).base+' mi/day before weather and current</div>':''}
      <div class="prep-step ship-stats"><span>Hull <b>${esc(String(a.conditionPct??'—'))}%</b></span><span>Crew <b>${esc(String(crew||'Unspecified'))}</b></span><span>Cargo <b>${hold.loads} / ${hold.capacity} loads</b></span></div>
      ${ship.roster?.enabled?'<details class="ve-help"><summary>Officer checks · command review</summary><div style="white-space:pre-line">'+esc(GCCOfficers.commandText(ship.roster,ship.setup.ship,crew))+'</div></details>':''}
      ${row(true,'Captain · '+(captain||'Unassigned'),'setup','Ship Settings')}
      <h3>Optional before departure</h3>
      ${row(balance>0,balance?'Treasury funded':'Empty treasury','treasury',balance?'Ship Accounts':'Fund ship')}
      ${row(hold.loads>0,(hold.loads?'Cargo aboard':'Empty hold')+(hold.passengers?' · '+hold.passengers+' passengers':''),'market',route?'Cargo & contracts':hold.loads?'Manage cargo':'Buy cargo')}`;
  }

  function renderPositionHeader(){
    const dock = state.panelEl?.querySelector('#ve-position-dock');
    if (!dock) return;
    const route=state.panelEl.querySelector('[data-tab="route"]');
    if(route)route.disabled=shipLost();
    const extra=state.panelEl.querySelector('.ve-nav-more summary');
    if(extra)extra.textContent=({setup:'Settings',treasury:'Accounts',log:'Log'})[state.activeTab]||'More';
    const settings=state.panelEl.querySelector('#ve-sailing-options');
    if(settings)settings.hidden=shipLost()&&!!window.GCCFleet?.active;
    const a=window.GCCFleet?.active?.asset;
    const title=state.panelEl.querySelector('#ve-title');
    if(title)title.textContent=a?'Voyage':'Voyage Simulator';
    if(!a){dock.innerHTML=positionHeaderHTML();return;}
    const v=state.voyage;
    if(v)updateVoyageLocation('position-header');
    const loc=v && voyageCurrentLocation(v);
    const where=shipLost()?'Lost at sea':loc?.mode==='underway'?loc.label||'Underway':'In port · '+(loc?.port||a.location);
    const balance=window.GCCFinance?.getBalance?.('venture',a.linkedVentureId);
    dock.innerHTML=`<div class="ship-line"><div><b>${esc(a.name)}</b> · ${esc(where)}</div><strong>${balance?.toLocaleString()??'—'} gp</strong>
      ${shipLost()?'':'<button class="ve-btn" data-ve-pos-action="center">Center map</button>'}</div>`;
  }

  function centerMapOnShip(){
    const v = state.voyage;
    const pos = v ? (voyageCurrentLocation(v)?.currentHex || shipHexPosition()) : portHex(window.GCCFleet?.active?.asset.location || state.panelEl?.querySelector('#ve-from')?.value || '');
    if (!pos){ setStatus('No ship position is available to center on yet.', 'warn'); return; }
    if (typeof centerOnHex === 'function'){
      if(displayPoint && typeof centerOnStagePoint==='function')centerOnStagePoint(displayPoint);
      else centerOnHex(pos.col, pos.row);
      renderRouteOverlay();
      setStatus(`Centered map on ${v ? 'ship' : 'planner port'} at ${hexLabel(pos)}.`);
    } else {
      setStatus('Map centering helper is unavailable on this page.', 'warn');
    }
  }

  function voyagePaneHTML(){
    return `
      <div id="ve-voyage-body">
        <div class="ve-status">No active voyage. Build a sailing plan on the Route tab.</div>
      </div>
    `;
  }

  function setClockFields(c){
    const p=state.panelEl;
    for(const key of ['day','month','year','time']){
      const input=p.querySelector('#ve-s'+key);
      if(input)input.value=c[key];
    }
  }

  function syncDeparture(){
    const p=state.panelEl;
    const schedule=p?.querySelector('#ve-schedule');
    if(!mmo||!schedule)return;
    const ship=window.GCCFleet?.active, v=state.voyage;
    const note=p.querySelector('#ve-clock-note');
    p.querySelector('#ve-schedule-wrap').hidden=!ship;
    schedule.disabled=!!v;
    p.querySelector('#ve-clock').disabled=!!v;
    for(const id of ['sday','smonth','syear','stime']){
      p.querySelector('#ve-'+id).disabled=!!v||!!ship&&!schedule.checked;
    }
    if(v){
      setClockFields({...v.calendar,time:mmo.timeValue(v.minute??480)});
      note.textContent='Ship time · '+formatDate(v.calendar)+' · '+GHTime.format(v.minute??480)+'. The party clock stays separate.';
      return;
    }
    if(!ship){note.textContent='Local voyage · choose a date or copy the MMO clock.';return;}
    try{
      const earliest=mmo.sessionTime(ship);
      if(!schedule.checked)setClockFields(earliest);
      note.textContent=(ship.availableAt>mmo.portTime()?'Ship available':'Campaign time')+' · '+
        formatDate(earliest)+' · '+GHTime.format(mmo.portTime(ship)%1440)+
        (schedule.checked?' · Choose this time or later.':' · Sailing leaves the party clock unchanged.');
    }catch(e){note.textContent=e.message;}
  }

  function refreshTravel(){
    if(!mmo||!state.panelEl)return;
    syncDeparture();
    const p=state.panelEl,info=p.querySelector('#ve-mmo-rate');
    if(info){
      const model=profile();
      p.querySelector('#ve-speed').readOnly=!!model.watch;
      info.textContent=model.watch?model.watch.label+' · '+model.watch.hours+' h · '+model.watch.base+' mi/day before weather and current. 5 mph normal, 7 maximum. Includes 15% passage allowance. Two watches need 20 sailors.':'MMO class · '+GCCSeafaring.SHIP_VESSELS[model.vessel].label+
        '. Each hex uses its water and current. Editing sail rating scales the base rates ('+Math.round(model.scale*100)+'%).';
    }
    const day=p.querySelector('#ve-sday');
    if(day)day.max=GCCWeather.monthLength(Number(p.querySelector('#ve-smonth').value));
    previewLeg();
    renderLegsUI();
  }
  function wireSetupPane(){
    window.GCCFleet?.mount();
    const p = state.panelEl;
    const shipSel  = p.querySelector('#ve-ship');
    const speedInp = p.querySelector('#ve-speed');
    const hullInp  = p.querySelector('#ve-hull');
    if (shipSel) shipSel.onchange = () => {
      const s = SHIP_TEMPLATES.find(x => x.id === shipSel.value);
      if(s?.id==='sloop'&&!p.querySelector('#ve-complement').value)p.querySelector('#ve-complement').value=20;
      if (s){ speedInp.value = s.dailySail; hullInp.value = s.hull; }
      if(mmo){
        for(const leg of state.routeLegs){
          const next=makeLeg(leg.from,leg.to,leg.waterType);
          leg.path=next?.path||null;
          if(next&&leg.distanceSource!=='manual')Object.assign(leg,next);
        }
        refreshTravel(); renderRouteOverlay();
      }
    };
    const clock=p.querySelector('#ve-clock');
    const schedule=p.querySelector('#ve-schedule');
    if(schedule)schedule.onchange=refreshTravel;
    if(clock)clock.onclick=()=>{
      if(state.voyage)return;
      try{
        schedule.checked=false;
        setClockFields(mmo.sessionTime(window.GCCFleet?.active));
        refreshTravel();
      }catch(e){p.querySelector('#ve-clock-note').textContent=e.message;}
    };
    if(mmo){
      for(const id of ['sday','smonth','syear','stime','quality','complement','hull'])p.querySelector('#ve-'+id).onchange=refreshTravel;
      refreshTravel();
    }
    if (speedInp) speedInp.oninput = mmo?refreshTravel:renderLegsUI;   // route ETAs track ship speed
  }

  function wireRoutePane(){
    const p = state.panelEl;
    const fromSel  = p.querySelector('#ve-from');
    const waterSel = p.querySelector('#ve-water');
    if (!fromSel) return;

    const refreshDest = () => {
      // While an itinerary exists, legs chain from its end — lock the
      // start select to that port so routes can't go disjoint.
      const chained = state.routeLegs.length > 0;
      if (chained){
        const end = state.routeLegs[state.routeLegs.length - 1].to;
        if ([...fromSel.options].some(o => o.value === end)) fromSel.value = end;
        fromSel.disabled = true;
        const lbl = p.querySelector('#ve-from-lbl');
        if (lbl) lbl.textContent = 'Continues From';
      } else {
        const home=window.GCCFleet?.active?.asset?.location;
        fromSel.disabled = !!home;
        if(home)fromSel.value=home;
        const lbl = p.querySelector('#ve-from-lbl');
        if (lbl) lbl.textContent = 'Start Port';
      }
      const from = fromSel.value;
      const toSel = p.querySelector('#ve-to');
      const prev = toSel.value;
      const dests = availablePortNames().filter(n => n !== from);
      toSel.innerHTML = dests.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
      if ([...toSel.options].some(o => o.value === prev)) toSel.value = prev;
      waterSel.value = portDefaultWater(from);
      previewLeg();
    };
    p.querySelector('#ve-to').onchange=previewLeg;
    fromSel.onchange = () => { refreshDest(); renderPositionHeader(); };
    refreshDest();

    p.querySelector('#ve-addleg').onclick = addLeg;
    p.querySelector('#ve-clearroute').onclick = clearRoute;
    p.querySelector('#ve-start').onclick = ()=>window.GCCFleet?.active?setActiveTab('voyage'):startVoyage();

    p.querySelectorAll('[data-place-port]').forEach(b =>
      b.onclick = () => beginPortPlacement(b.dataset.placePort));
    p.querySelectorAll('[data-clear-port]').forEach(b =>
      b.onclick = () => clearPortPlacement(b.dataset.clearPort));
    p.querySelectorAll('[data-demote-port]').forEach(b =>
      b.onclick = () => {
        const name = b.dataset.demotePort;
        const lm = (typeof GCCLandmarks !== 'undefined') ? GCCLandmarks.getByName(name) : null;
        const hexId = lm?.id || ((typeof GCCLandmarks !== 'undefined' && GCCLandmarks.all().find(([id, e]) => e?.name === name)) || [])[0];
        if (!hexId){ setStatus(`Could not resolve a hex id for ${name}.`, 'err'); return; }
        if (setLandmarkPortFlag(name, hexId, lm?.kind, false)){
          renderSetupPane();
          setStatus(`${name} is no longer tagged as a trading seaport.`);
        }
      });
    const promoteBtn = p.querySelector('#ve-promote-btn');
    if (promoteBtn) promoteBtn.onclick = () => {
      const sel = p.querySelector('#ve-promote-sel');
      const opt = sel?.selectedOptions?.[0];
      if (!opt) return;
      if (setLandmarkPortFlag(opt.value, opt.dataset.hexid, opt.dataset.kind, true)){
        renderSetupPane();
        setStatus(`${opt.value} tagged as a trading seaport and added to the port list.`);
        if (typeof showToast === 'function') showToast(`⚓ ${opt.value} is now a port`);
      } else {
        setStatus('Could not tag that landmark — GCCLandmarks.setOverride unavailable.', 'err');
      }
    };
    const newPortBtn = p.querySelector('#ve-newport-btn');
    if (newPortBtn) newPortBtn.onclick = () => {
      const name = (p.querySelector('#ve-newport-name')?.value || '').trim();
      if (!name){ setStatus('Enter a name for the new port first.', 'warn'); return; }
      if (portAvailable(name)){ setStatus(`${name} already exists — use Re-place on its row instead.`, 'warn'); return; }
      beginPortPlacement(name);
    };

    renderLegsUI();
  }

  // Rebuild the setup + route panes (port lists change when a port is
  // placed/cleared/promoted) while preserving whatever the user typed.
  function renderSetupPane(){
    const p = state.panelEl;
    const setupPane = p?.querySelector('#ve-pane-setup');
    const routePane = p?.querySelector('#ve-pane-route');
    if (!setupPane || !routePane) return;
    const keep = {};
    ['ve-capt','ve-ship','ve-speed','ve-hull','ve-complement','ve-crew','ve-quality','ve-nav','ve-sail','ve-windexp','ve-smuggle',
     've-sday','ve-smonth','ve-syear','ve-stime','ve-from','ve-to','ve-water','ve-newport-name']
      .forEach(id => { const el = p.querySelector('#'+id); if (el) keep[id] = el.value; });
    const scheduled=p.querySelector('#ve-schedule')?.checked;
    setupPane.innerHTML = setupPaneHTML();
    routePane.innerHTML = routePaneHTML();
    wireSetupPane();
    wireRoutePane();
    if(mmo)p.querySelector('#ve-schedule').checked=!!scheduled;
    Object.entries(keep).forEach(([id, val]) => {
      const el = p.querySelector('#'+id);
      if (!el) return;
      if (el.tagName === 'SELECT'){
        if ([...el.options].some(o => o.value === val)) el.value = val;
      } else el.value = val;
    });
    syncDeparture();
    p.querySelector('#ve-from')?.dispatchEvent(new Event('change'));
  }

  function wireVoyagePane(){ /* wired per-render via onclick handlers */ }

  // ── UI: TABS ──────────────────────────────────────────────────────────────
  function setActiveTab(tab){
    if(tab==='route'&&shipLost())tab='voyage';
    const menu=state.panelEl?.querySelector('.ve-nav-more');
    if(menu)menu.open=false;
    if(tab!=='voyage' && sailing)sailing.stop=true;
    const changed=state.activeTab!==tab;
    if(changed)notice('');
    state.activeTab = tab;
    if(tab==='route'||tab==='setup'||tab==='voyage')syncDeparture();
    renderPositionHeader();
    const p = state.panelEl;
    p.querySelectorAll('.ve-tab').forEach(t => t.classList.toggle('active', t.dataset.tab===tab));
    p.querySelectorAll('.ve-pane').forEach(el => el.classList.remove('active'));
    // Keep all three views inside the same campaign save/conflict lock.
    const shared=['market','treasury','voyage'].includes(tab);
    const pane=p.querySelector('#ve-pane-'+(shared?'voyage':tab));
    p.dataset.view=tab;
    pane?.classList.add('active');
    if(changed && pane)pane.scrollTop=0;
    if(tab==='voyage' && window.GCCFleet?.active && (state.voyage?.pendingEncounter||state.voyage?.recovery))notice('Resolve the encounter or recovery below before continuing.');
    p.querySelectorAll('.ve-tab').forEach(t=>t.setAttribute('aria-pressed',String(t.dataset.tab===tab)));
    if(tab==='market'){
      if(window.GCCVoyageCargo)window.GCCVoyageCargo.render();
      else notice('Market unavailable. Reload the map to load the cargo module.');
    }
    if(tab==='treasury'){
      if(window.GCCVoyageFinance)window.GCCVoyageFinance.render();
      else notice('Treasury unavailable. Reload the map to load Finance.');
    }
    if(tab==='route' && state.voyage && window.GCCFleet?.active)notice('Current itinerary · Return to Voyage for sailing controls.');
    if (tab==='route'){renderLegsUI();previewLeg();}   // ETAs track ship speed edits on Setup
    if (tab==='log') renderLog();
    if (tab==='voyage') renderVoyagePane();
    renderHelmFooter();
  }

  // ── ROUTE PLANNING HELPERS ─────────────────────────────────────────────────
  function waterTypeLabel(id){ return WATER_TYPES.find(w => w.id === id)?.label || id || 'Water'; }

  function estimateDaysForDistance(distance){
    const speed = Math.max(1, Number(state.panelEl?.querySelector('#ve-speed')?.value || state.voyage?.dailySail || 36));
    return Math.max(1, Math.ceil(Number(distance || 0) / speed));
  }

  function routeTotals(legs=state.routeLegs){
    const miles = legs.reduce((sum,l) => sum + Number(l.distance || 0), 0);
    const times=legs.map(l=>daysFor(l));
    return {miles,days:times.includes(null)?null:times.reduce((a,b)=>a+b,0)};
  }

  function availablePortNames(){ return portNames().filter(portAvailable); }

  // Build a leg between any two located ports. Distance sources:
  //   'path'     — measured along the A* water route (hexes × 30 mi)
  //   'estimate' — straight-line hex distance × 30 mi (no water path yet)
  //   'manual'   — user typed a distance; never recomputed
  function makeLeg(from, to, waterType){
    const fromHex = portHex(from), toHex = portHex(to);
    if (!fromHex || !toHex) return null;
    const path = findWaterPath(fromHex, toHex);
    let distance, distanceSource;
    if (path && path.length > 1){
      distance = (path.length - 1) * MILES_PER_HEX;
      distanceSource = 'path';
    } else {
      distance = Math.max(MILES_PER_HEX, Math.round(hexDistance(fromHex, toHex) * MILES_PER_HEX));
      distanceSource = 'estimate';
    }
    return { from, to, waterType: waterType || portDefaultWater(from), distance, distanceSource, path };
  }

  function distanceBadge(leg){
    if (leg.distanceSource === 'manual') return 'manual';
    if (leg.path && leg.path.length > 1) return 'measured';
    return 'estimated';
  }

  // ── UI: SAILING PLAN TIMELINE ─────────────────────────────────────────────
  // Ports render as nodes on a vertical rail; each connecting leg carries its
  // editable distance, water type, source badge, and estimated days. Stops
  // show cumulative mileage and a projected calendar date from the Setup
  // tab's departure date at the current ship speed.
  function plannedStartCalendar(){
    const p = state.panelEl;
    return {
      day:   parseInt(p?.querySelector('#ve-sday')?.value, 10)   || 1,
      month: parseInt(p?.querySelector('#ve-smonth')?.value, 10) || 0,
      year:  parseInt(p?.querySelector('#ve-syear')?.value, 10)  || 576,
    };
  }

  function renderLegsUI(){
    const list = state.panelEl.querySelector('#ve-legs');
    if (!list) return;
    const locked=!!(window.GCCFleet?.active&&state.voyage);
    const routePane=state.panelEl.querySelector('#ve-pane-route');
    if(routePane?.querySelectorAll){
      for(const node of routePane.querySelectorAll(':scope > .ve-row,#ve-preview,:scope > .ve-help:first-child'))node.hidden=locked;
    }
    const prepare=state.panelEl.querySelector('#ve-start');
    if(prepare)prepare.textContent=window.GCCFleet?.active?'Prepare to Sail':'Depart';
    for(const id of ['ve-start','ve-clearroute']){
      const button=state.panelEl.querySelector('#'+id);
      if(button)button.disabled=!state.routeLegs.length || !!(id==='ve-start' && window.GCCFleet?.active && state.voyage);
    }
    if (!state.routeLegs.length){
      list.innerHTML = '<div style="color:#8b6e45;font-style:italic;font-size:11px;padding:6px">No sailing plan yet. Pick a start port and next stop, then Add Destination. Add more legs to chain stopovers.</div>';
      return;
    }
    const startCal = state.voyage?.startCalendar||plannedStartCalendar();
    const totals = routeTotals();

    let cumMiles = 0, cumDays = 0;
    const stopHtml = (name, icon, meta) => `
      <div class="ve-tl-stop">
        <span class="ve-tl-node">${icon}</span>
        <span class="ve-tl-port" data-center-port="${esc(name)}" title="Center map on ${esc(name)}">${esc(name)}</span>
        <span class="ve-tl-meta">${meta}</span>
      </div>`;

    let html = `<div class="ve-route-summary">${state.routeLegs.length} leg${state.routeLegs.length===1?'':'s'} · ${totals.miles} mi · ${totals.days==null?'ETA unavailable':'~'+totals.days+' sailing days · fair weather'}</div>`;
    html += stopHtml(state.routeLegs[0].from, '⚓', `depart ${esc(formatDate(startCal))}${mmo?' · '+esc(GHTime.format(state.voyage?.minute??minuteInput())):''}`);

    state.routeLegs.forEach((leg, i) => {
      const badge = distanceBadge(leg);
      const legDays = daysFor(leg);
      const noPath = !(leg.path && leg.path.length > 1);
      cumMiles += Number(leg.distance || 0);
      cumDays = cumDays==null||legDays==null?null:cumDays+legDays;
      html += `
        <div class="ve-tl-leg">
          <span class="ve-tl-rail"></span>
          <span class="ve-tl-leg-body">
            <span class="ve-tl-leg-line">
              <input class="ve-input ve-leg-dist" data-i="${i}" type="number" min="1" value="${Number(leg.distance || 0)}" title="Leg distance in miles — edit to override">
              <span class="ve-leg-mi">mi</span>
              <span class="ve-dist-badge ${badge}">${badge}</span>
              <span class="ve-tl-water">${esc(waterTypeLabel(leg.waterType))}</span>
              <span class="ve-tl-days">${legDays==null?'ETA unavailable':'~'+legDays+' days'}</span>
              <button class="ve-leg-x" data-i="${i}" title="Remove leg">✕</button>
            </span>
            ${noPath ? `<span class="ve-tl-warn">⚠ no water path — connect the ports before sailing</span>` : `<span class="ve-tl-path">${leg.path.length} water hexes</span>${rateDetails(leg)}`}
          </span>
        </div>`;
      const isLast = i === state.routeLegs.length - 1;
      const eta = cumDays==null?null:calendarAdvance(startCal,cumDays);
      html += stopHtml(leg.to, isLast ? '🏁' : '◉',
        `${cumMiles} mi · ${eta?'arrive ≈ '+esc(formatDate(eta)):'ETA unavailable'}`);
    });
    list.innerHTML = html;

    if(locked)list.querySelectorAll('.ve-leg-x,.ve-leg-dist').forEach(n=>{n.disabled=true;});
    list.querySelectorAll('.ve-leg-x').forEach(b =>
      b.onclick = () => removeLeg(parseInt(b.dataset.i,10)));
    list.querySelectorAll('[data-center-port]').forEach(el =>
      el.onclick = () => {
        const h = portHex(el.dataset.centerPort);
        const name=el.dataset.centerPort;
        const leg=state.routeLegs.find(l=>l.from===name||l.to===name);
        const pts=leg && chart(leg)?.pts;
        if(pts && typeof centerOnStagePoint==='function')centerOnStagePoint(leg.from===name?pts[0]:pts.at(-1));
        else if (h && typeof centerOnHex === 'function')centerOnHex(h.col,h.row);
      });
    list.querySelectorAll('.ve-leg-dist').forEach(inp =>
      inp.onchange = () => {
        const i = parseInt(inp.dataset.i, 10);
        const leg = state.routeLegs[i];
        if (!leg) return;
        const v = Math.max(1, Math.round(Number(inp.value) || 0));
        if (v === leg.distance) return;
        leg.distance = v;
        leg.distanceSource = 'manual';
        renderLegsUI();
        emitVoyageChanged('route-leg-distance');
        setStatus(`Leg ${i+1} distance set to ${v} mi (manual — won't be recomputed).`);
      });
  }

  function setStatus(msg, cls=''){
    const el = state.panelEl?.querySelector('#ve-status');
    if(state.panelEl)notice(msg);
    if (el){ el.textContent = msg; el.style.color = cls==='warn' ? '#ff9944' : cls==='err' ? '#ff5544' : '#c8a96e'; }
  }

  // ── ACTIONS: ROUTE ────────────────────────────────────────────────────────
  function previewLeg(){
    const p=state.panelEl, out=p?.querySelector('#ve-preview');
    if(!out)return;
    const from=p.querySelector('#ve-from').value,to=p.querySelector('#ve-to').value;
    const leg=from&&to&&makeLeg(from,to);
    out.textContent=!from?'Current port is missing. Check Port setup.':!to?'Choose another mapped port.':
      leg?.distanceSource==='path' ? from+' → '+to+' · '+leg.distance+' mi by water' :
      'No connected water route. Check river links or port placement before departure.';
    if(mmo&&leg?.distanceSource==='path'){
      const days=daysFor(leg);
      out.textContent+=days==null?' · ETA unavailable':' · ~'+days+' days in fair weather';
      if(!state.routeLegs.length)out.textContent+=' · '+weatherLine(leg.path[0],plannedStartCalendar(),minuteInput());
    }
  }
  // A ship link may preselect the next stop. No itinerary or clock changes until confirmed.
  function planStop(to){
    if(shipLost())return setStatus('This vessel was lost. Select another ship.', 'warn');
    const p=state.panelEl;
    if(!p||!window.GCCFleet?.active||state.voyage)return;
    setActiveTab('route');
    p.querySelector('#ve-from').dispatchEvent(new Event('change'));
    const target=p.querySelector('#ve-to');
    target.value=to;
    previewLeg();
    setStatus(target.value?'Review the route and choose Add Destination.':'Stop unavailable. Review the current itinerary and port list.',target.value?'':'warn');
  }

  function addLeg(){
    if(shipLost())return setStatus('This vessel was lost. Select another ship.', 'warn');
    const p = state.panelEl;
    // Legs always chain from the itinerary end when one exists.
    const from = state.routeLegs.length
      ? state.routeLegs[state.routeLegs.length - 1].to
      : p.querySelector('#ve-from').value;
    const to   = p.querySelector('#ve-to').value;
    const waterType = p.querySelector('#ve-water').value;
    if (!from || !to || from===to){ setStatus('Pick different origin and destination.', 'warn'); return; }
    const leg = makeLeg(from, to, waterType);
    if (!leg){ setStatus('One of those ports has no hex yet — locate it in Port setup first.', 'err'); return; }
    state.routeLegs.push(leg);
    p.querySelector('#ve-from').dispatchEvent(new Event('change'));  // re-lock chaining
    renderLegsUI();
    renderRouteOverlay();
    emitVoyageChanged('route-leg-added');
    if (leg.path && leg.path.length > 1){
      setStatus(`Added leg: ${from} → ${to} — ${leg.distance} mi measured along ${leg.path.length} water hexes.`);
    } else {
      setStatus(`Added leg: ${from} → ${to} — no water path; using a ${leg.distance} mi straight-line estimate. Connect the ports with water or a river before sailing.`, 'warn');
    }
  }

  function removeLeg(i){
    state.routeLegs.splice(i,1);
    state.panelEl?.querySelector('#ve-from')?.dispatchEvent(new Event('change'));
    renderLegsUI();
    renderRouteOverlay();
    emitVoyageChanged('route-leg-removed');
  }

  async function clearRoute(){
    if (state.routeLegs.length){
      const manual = state.routeLegs.filter(l => l.distanceSource === 'manual').length;
      const msg = `Discard the planned ${state.routeLegs.length}-leg itinerary?${manual ? ` ${manual} leg${manual===1?' has a':'s have'} manually edited distance${manual===1?'':'s'} that cannot be recovered.` : ''}`;
      if (!(await confirmDialog('Clear route', msg, { okText:'Clear Route', danger:true }))) return;
    }
    state.routeLegs = [];
    state.panelEl?.querySelector('#ve-from')?.dispatchEvent(new Event('change'));
    renderLegsUI();
    renderRouteOverlay();
    if (state.voyage && !state.voyage.finished){
      setStatus('Planned route cleared. The active voyage\u2019s course stays on the map until it ends (End voyage on Voyage).');
    } else {
      setStatus('Route cleared.');
    }
    emitVoyageChanged('route-cleared');
  }

  // ── ACTIONS: VOYAGE ──────────────────────────────────────────────────────
  async function startVoyage(){
    if(sailing)return;
    if(shipLost())return setStatus('This vessel was lost. Select another ship.', 'warn');
    if (blocked()) return;
    if (window.GCCFleet?.active && state.voyage) return setStatus('End the current campaign voyage first.', 'warn');
    if (!state.routeLegs.length){ setStatus('Plan an itinerary or add at least one stop first.', 'warn'); return; }
    if(window.GCCFleet?.active && window.GCCVoyageCargo?.getCurrentManifest?.().contracts?.some(c=>!state.routeLegs.some(l=>l.to===c.to)))
      return setStatus('Include all booked destinations or cancel new bookings in Market.', 'warn');
    if (state.voyage){
      const pending = unpostedSettlementItems(state.voyage);
      const pendingLabel = pendingText(pending);
      const pendTxt = pending.length
        ? ` It has ${pending.length} unposted settlement item${pending.length===1?'':'s'} (${pendingLabel}) — post them in Ship Accounts first, or they are archived unposted.`
        : '';
      if (!state.voyage.finished){
        if (!(await confirmDialog('Replace active voyage',
          `A voyage is already underway (${voyageRouteLabel(state.voyage)}). Starting a new one archives it as-is.${pendTxt}`,
          { okText:'Start New Voyage', danger:true }))) return;
      } else if (pending.length){
        // Finished voyage still holding unposted arrival settlement —
        // previously this was stomped with no confirm at all.
        if (!(await confirmDialog('Unsettled voyage',
          `The completed voyage (${voyageRouteLabel(state.voyage)}) still has unposted settlement.${pendTxt}`,
          { okText:'Start Anyway', danger:true }))) return;
      }
    }
    const p = state.panelEl;
    const shipId = p.querySelector('#ve-ship').value;
    const shipTpl = SHIP_TEMPLATES.find(s => s.id===shipId) || SHIP_TEMPLATES[0];
    const hullMax   = parseInt(p.querySelector('#ve-hull').value,10)  || shipTpl.hull;
    const dailySail = shipId==='sloop'?102:Number(p.querySelector('#ve-speed').value);
    if(!Number.isInteger(dailySail)||dailySail<1||dailySail>120)return setStatus('Set a whole sail rating from 1 to 120 in More → Ship Settings.', 'warn');
    const crew      = p.querySelector('#ve-crew').value || 'average';
    const quality   = SHIP_QUALITY[p.querySelector('#ve-quality')?.value] ? p.querySelector('#ve-quality').value : 'average';
    const navSkill  = parseInt(p.querySelector('#ve-nav').value,10)   || 12;
    const smuggleSkill = parseInt(p.querySelector('#ve-smuggle')?.value,10) || 4;
    const sailSkill = parseInt(p.querySelector('#ve-sail')?.value,10) || 12;
    const windExposure = WIND_EXPOSURE[p.querySelector('#ve-windexp')?.value] ? p.querySelector('#ve-windexp').value : 'reduced';
    syncDeparture();
    const sd = Number(p.querySelector('#ve-sday')?.value??1);
    const sm = parseInt(p.querySelector('#ve-smonth').value,10)  || 0;
    const sy = Number(p.querySelector('#ve-syear')?.value??576);

    if(mmo){
      if(!Number.isInteger(sy)||sy<1||sy>999||!p.querySelector('#ve-stime').value)
        return setStatus('Enter a valid year and departure time in More → Ship Settings.', 'warn');
      let departure;
      try{departure=mmo.stamp({day:sd,month:sm,year:sy},minuteInput());}
      catch{return setStatus('Invalid Greyhawk date. Festival weeks have seven days.', 'warn');}
      if(window.GCCFleet?.active){
        try{
          if(departure<mmo.portTime(GCCFleet.active))return setStatus('That departure is in the past. Choose the earliest departure in More → Ship Settings.', 'warn');
        }catch(e){return setStatus(e.message,'warn');}
      }
    }
    const legs = state.routeLegs.map(l => ({ ...l }));
    let cum = 0;
    for (const [i,leg] of legs.entries()){
      const path = findWaterPath(portHex(leg.from), portHex(leg.to));
      if (!path || path.length < 2 || (i && legs[i-1].to !== leg.from)){
        return setStatus(`No connected water route from ${leg.from} to ${leg.to}. Check port placement and water or river links.`, 'warn');
      }
      leg.path = path;
      if (leg.distanceSource !== 'manual'){
        leg.distance = (path.length - 1) * MILES_PER_HEX;
        leg.distanceSource = 'path';
      }
      leg.distance = Number(leg.distance);
      if (!Number.isFinite(leg.distance) || leg.distance <= 0) return setStatus('Invalid leg distance.', 'warn');
      leg.cumDist = cum += leg.distance;
    }
    const link = window.GCCVoyageFinance?.departureLink?.() || window.GCCVoyageFinance?.getLink?.() || {};
    const asset = window.GCCFinance?.getState?.().assets?.find(a => a.id === link.assetId && a.type === 'ship');
    const fleet = window.GCCFleet?.active;
    if (fleet && (!asset || asset.id!==fleet.asset.id || (asset.location && asset.location!==legs[0].from))){
      return setStatus('Start this campaign ship at its current port, '+fleet.asset.location+'.', 'warn');
    }
    const prior = asset?.voyageCondition;
    if (prior?.shipSank || asset?.conditionPct === 0) return setStatus('This vessel was lost. Select another ship.', 'warn');
    const required = Number(p.querySelector('#ve-complement')?.value || 0);
    if(fleet && (shipId==='sloop'||fleet.setup.ship==='sloop') && fleet.setup.ship!==shipId)
      return setStatus('Use Ships to register or convert a sloop before departing.', 'warn');
    if(shipId==='sloop' && !(prior?.crewRequired?prior.crewAboard:required))return setStatus('Assign sailors before departure. A full watch needs 10.', 'warn');
    if (!Number.isInteger(required) || required < 0 || hullMax < 1 || dailySail < 1) return setStatus('Check crew, hull and sailing speed.', 'warn');
    if (state.voyage && !archiveVoyage(state.voyage, 'replaced')) return setStatus('Archive failed. Voyage retained.', 'err');
    state.routeLegs = legs.map(l => ({ ...l }));
    const startCalendar = { day:sd, month:sm, year:sy };
    state.voyage = {
      ...(fleet?{finance:{voyageId:uid('voyage')}}:{}),
      captain: p.querySelector('#ve-capt').value || 'Captain',
      shipId,
      unservicedMiles:fleet?.unservicedMiles||0,
      shipType: shipTpl.name,
      ...(fleet?.roster?{roster:structuredClone(fleet.roster)}:{}),
      assetId:asset?.id || '', ventureId:asset?.linkedVentureId || link.ventureId || '',
      hullMax:prior?.hullMax ?? hullMax,
      hullCurrent:prior?.hullCurrent ?? Math.max(1, Math.round(hullMax * (asset?.conditionPct ?? 100) / 100)),
      crewRequired:prior?.crewRequired || required,
      crewAboard:prior?.crewRequired ? prior.crewAboard : required,
      crewLost:prior?.crewLost || 0,
      ...(prior?.stores?{stores:{...prior.stores}}:{}),
      dailySail,
      dailyOar: Number(shipTpl.dailyOar || 0),
      crewQuality: crew,
      crewMod: CREW_QUALITY_MOD[crew] ?? 0,
      quality,
      brokenMast: !!prior?.brokenMast,
      leaking: !!prior?.leaking,
      alerts: [],
      navSkill,
      sailSkill,
      windExposure,
      smuggleSkill,
      minute:minuteInput(),
      calendar: { ...startCalendar },
      startCalendar,
      startDate: formatDate(startCalendar),
      currentDate: formatDate(startCalendar),
      arrivalDate: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      legs,
      totalDistance: cum,
      distanceCovered: 0,
      currentLegIdx: 0,
      milesOnLeg: 0,
      dayNumber: 0,
      finished: false,
      shipSank: false,
      endedAtPort: '',
      log: [],
      hexTrail: [],
      hullDamageTaken: 0,
      settlement: { pending:[], posted:[], notes:[], repairGpPerHull:REPAIR_GP_PER_HULL },
    };
    updateVoyageLocation('voyage-started');
    const v = state.voyage;
    if(v.stores)stores.payroll(v,item=>addPendingFinanceAction(item,v,true));
    if (v.hullCurrent < v.hullMax) addPendingFinanceAction({ hullDamage:v.hullMax-v.hullCurrent, memo:'Outstanding hull repairs' });
    if (v.brokenMast) addPendingFinanceAction({ amountGp:300, memo:'Replace broken mast', meta:{ brokenMast:true } });
    if (v.leaking) addPendingFinanceAction({ amountGp:200, memo:'Repair leaking beams', meta:{ leaking:true } });
    setStatus(`Voyage started — ${state.voyage.shipType} sailing ${legs[0].from} → ${legs[legs.length-1].to}.`);
    setActiveTab('voyage');
    renderRouteOverlay();
    if (window.GCCFleet?.active) window.GCCFleet.captureSetup();
    emitVoyageChanged('voyage-started');
  }

  // Each completed day is saved before deciding whether to start another.
  function stopReason(v,entry){
    const event=kind=>entry.events.find(e=>e.type===kind)?.text;
    if(v.shipSank||v.recovery)return 'Ship lost. Review survivor recovery.';
    if(v.pendingEncounter)return (v.pendingEncounter.kind?'Event · ':'Contact · ')+v.pendingEncounter.name+'. Choose a response below.';
    if(v.finished||event('port')||(v.portCall&&!v.portCall.departed))
      return 'Arrived at '+(v.portCall?.port||v.endedAtPort||'port')+'. Review the port call.';
    if(event('encounter'))return event('encounter');
    if(event('damage'))return event('damage');
    if(entry.weather?.voyageEffects?.hazardLevel||entry.weather?.precipitation?.key==='waterspout')return 'Dangerous weather · '+(entry.weather.summary||entry.weather.voyageEffects?.hazardLevel||"waterspout");
    if(GCCSeafaring.shortCrew(v))return 'Too few crew to continue.';
    if(stores?.shortage(v))return 'Supplies depleted. Open Crew & stores.';
    return '';
  }

  async function sailUntilEvent(){
    const v=state.voyage,ship=window.GCCFleet?.active;
    if(sailing||!v||v.finished||v.shipSank||blocked())return;
    const run=sailing={stop:false};
    const same=()=>v===state.voyage && ship===window.GCCFleet?.active;
    let message='';
    notice('');
    try{
      renderHelmFooter();
      while(same() && !run.stop && state.active && state.activeTab==='voyage'){
        if(window.GCCFleet?.blocked())break;
        const entry=await simulateOneDay(run);
        if(!entry||!same())break;
        message=stopReason(v,entry);
        if(message||run.stop)break;
        renderRouteOverlay();
        renderVoyagePane();
        // Yield between days, including in the local simulator.
        await new Promise(resolve=>setTimeout(resolve,300));
      }
    }catch(error){message='Sailing stopped. '+error.message;}
    finally{
      sailing=null;
      if(same()){
        renderRouteOverlay();
        renderVoyagePane();
        if(state.activeTab==='voyage'){
          if(message||run.stop)notice(message||'Sailing paused after day '+v.dayNumber+'.');
          state.panelEl?.querySelector('#ve-pane-voyage')?.scrollTo?.(0,0);
        }
      }
    }
  }

  async function advanceDay(selection){
    if(sailing||advancing)return;
    notice('');
    const entry = await simulateOneDay(null,typeof selection==='string'?selection:undefined);
    if (!entry){if(selection && typeof selection==='string')renderVoyagePane();return;}
    notice(stopReason(state.voyage,entry));
    renderRouteOverlay();
    renderVoyagePane();
    if(state.activeTab==='voyage')state.panelEl?.querySelector('#ve-pane-voyage')?.scrollTo?.(0,0);
  }

  async function advanceMany(n){
    for (let i=0;i<n && state.voyage && !state.voyage.finished; i++){
      const entry = await simulateOneDay();
      if (!entry || !state.voyage || state.voyage.pendingEncounter || state.voyage.shipSank) break;
      // Halt on port arrival — fees, customs, merchants, and settlement all
      // fire per port; sailing through a stopover skips the economic beat.
      const portEvt = entry.events.find(e => e.type === 'port');
      if (portEvt){
        notice('');
        break;
      }
    }
    renderRouteOverlay();
    renderVoyagePane();
    if(state.activeTab==='voyage')state.panelEl?.querySelector('#ve-pane-voyage')?.scrollTo?.(0,0);
  }

  async function endVoyage(){
    if (blocked()) return;
    if (!state.voyage) return;
    if(!state.voyage.shipSank && window.GCCVoyageCargo?.contractsDue?.(state.voyage.location?.port))
      return setStatus('Settle arriving contracts in Market before completing this voyage.', 'warn');
    const pending = unpostedSettlementItems(state.voyage);
    const pendingLabel = pendingText(pending);
    if (window.GCCFleet?.active && !state.voyage.shipSank && state.voyage.location?.mode==='underway'){
      setStatus('Make port before ending a campaign voyage.', 'warn');
      return;
    }
    const campaignShip=!!window.GCCFleet?.active;
    const plan=state.voyage.shipSank?'The vessel remains lost.':campaignShip?'The next route starts at the arrival port.':'The planned itinerary remains.';
    const vPayNote=state.voyage.stores?.earned && state.voyage.assetId?'Unpaid crew wages carry forward. ':'';
    const msg = pending.length
      ? `${pending.length} settlement item${pending.length===1?'':'s'} (${pendingLabel}) are still unposted — post them from Ship Accounts first or archive them unposted. The voyage log and settlement are saved to the archive. ${vPayNote}${plan}`
      : 'The voyage log and settlement are saved to the archive. '+plan;
    const finishLabel=state.voyage.finished?'Complete Voyage':'End Voyage';
    const closing=state.voyage,shipAtClose=window.GCCFleet?.active;
    const division=campaignShip?GCCShipEconomy.division(shipAtClose,closing,GCCFinance.getState()):null;
    const readers=Object.values({...shipAtClose?.journalReaders,...shipAtClose?.operators});
    const unpaidAccess=division?.shares.filter(x=>x.role==='Owner'&&x.cp>0&&!readers.includes(x.pc)).map(x=>x.name)||[];
    const accessNote=unpaidAccess.length?'\nNo journal access for '+unpaidAccess.join(', ')+'. Cancel and grant access before closing or handle these payments manually.':'';
    const summary=division?'\n\n'+division.lines.join('\n')+(division.debit?
      '\nRecord '+division.debit+' gp paid from the ship. Owners collect their dividends in Journal.'+accessNote:
      division.profit>0?'\nCancel to resolve these items, or close without paying shares.':''):'';
    const action=division?.debit?'Divide & complete':division?.profit>0?'Close without shares':finishLabel;
    if (!(await confirmDialog(finishLabel, msg+esc(summary).replaceAll('\n','<br>'), { okText:action, danger: pending.length > 0 }))) return;
    if(state.voyage!==closing||blocked()||shipAtClose!==window.GCCFleet?.active)return;
    let commit;
    try{
      if(division&&JSON.stringify(division)!==JSON.stringify(GCCShipEconomy.division(shipAtClose,closing,GCCFinance.getState())))
        throw Error('The treasury changed. Review the new amounts.');
      if(division?.debit)commit=GCCFinance.prepareShares(shipAtClose,closing,division);
    }catch(e){return setStatus(e.message,'warn');}
    const record=archiveVoyage(state.voyage, 'ended',division);
    if (!record) return setStatus('Archive failed. Voyage retained.', 'err');
    commit?.();
    if(mmo && campaignShip){
      // Share a captain’s log, never the raw checkpoint or encounter state.
      const ship=GCCFleet.active;
      ship.tradeMiles=(ship.tradeMiles||0)+(state.voyage.distanceCovered||0);
      ship.unservicedMiles=state.voyage.unservicedMiles||0;
      ship.lastReport={accounts:record.accounts,id:record.id,captain:record.captain,start:record.startDate,end:record.endDate,
        route:[record.legs[0]?.from,...record.legs.map(l=>l.to)].filter(Boolean).slice(0,30).join(' → ').slice(0,800),
        port:record.endedAtPort||record.summary.currentPort,days:record.summary.days,
        miles:record.summary.distanceCovered,hull:state.voyage.hullCurrent,maximum:state.voyage.hullMax,
        balance:ship.economy?.treasuryGp??0,posted:record.settlement.posted.length,pending:pending.length};
      // Only the net owner payouts actually debited at close become collectible.
      const dividends=Object.fromEntries((division?.debit ? division.shares : [])
        .filter(x=>x.role==='Owner' && x.cp>0).map(x=>[x.pc,x.cp]));
      ship.pendingJournal={...ship.lastReport,ship:ship.asset.name,dividends,
        crew:state.voyage.crewAboard??null,lost:!!state.voyage.shipSank,
        log:record.log.map(d=>({day:d.day,date:d.date,miles:d.miles,weather:d.weather,location:d.location,
          events:d.events.filter(e=>!['watch','table','officer'].includes(e.type)).map(e=>e.text).filter(Boolean)}))};
      GCCFleet.active.availableAt=mmo.stamp(state.voyage.calendar,state.voyage.minute??480);
      state.panelEl.querySelector('#ve-schedule').checked=false;
      delete GCCFleet.active.setup.scheduled;
    }
    state.voyage = null;
    if(campaignShip){
      syncDeparture();
      state.routeLegs=[];
      state.panelEl?.querySelector('#ve-from')?.dispatchEvent(new Event('change'));
      renderLegsUI();
    }
    saveVoyageState();
    if(commit)GCCFinance.saveState();
    clearVoyageOverlays();
    renderRouteOverlay();
    renderVoyagePane();
    renderLog();
    if(campaignShip && !await GCCFleet.flush()){
      setStatus('Local archive saved. Private journal delivery failed. Check ship sync and Firestore rules.', 'err');
      return;
    }
    setStatus(pending.length
      ? `Voyage ended and archived — ${pending.length} settlement item${pending.length===1?'':'s'} archived unposted.`
      : campaignShip?'Voyage archived. Private captain’s report saved.':'Voyage ended and archived.');
  }

  // Divert: end the voyage early at the last visited port instead of the
  // planned destination. Mid-leg, the ship comes about and sails back
  // (charged at dailySail, min 1 day). Remaining legs are abandoned but
  // kept on the voyage for the record; pending settlement items survive so
  // the Treasury can post repairs/fees at that port before End Voyage.
  async function makePortEarly(){
    if (blocked()) return;
    const v = state.voyage;
    if (!v || v.finished || v.shipSank) return;
    const inPortMidRoute = Number(v.milesOnLeg || 0) === 0 && v.currentLegIdx > 0;
    const leg = v.legs[v.currentLegIdx];
    if (!leg && !inPortMidRoute) return;
    const port = inPortMidRoute ? (v.legs[v.currentLegIdx - 1]?.to || '') : (leg?.from || '');
    if (!port){ setStatus('No port to make for — the ship has no last visited port.', 'warn'); return; }
    const returnMiles = inPortMidRoute ? 0 : Number(v.milesOnLeg || 0);
    const cond = shipConditionMods(v);
    if (returnMiles > 0 && GCCSeafaring.shortCrew(v)){
      setStatus('Too few crew to sail back. Resolve rescue at the table.', 'warn');
      return;
    }
    if (returnMiles > 0 && cond.deadInWater){
      setStatus('The ship is dead in the water — makeshift repairs must bring the hull above 25% before she can make way back to port.', 'warn');
      return;
    }
    if(mmo && returnMiles>0){
      if(v.returning)return setStatus('Already returning to port.', 'warn');
      const course=mmo.returnCourse(v);
      if(!course)return setStatus('Unable to trace the return course.', 'warn');
      let days;
      try{days=passage(course.back,v).estimate(0,cond.multiplier);}
      catch(e){return setStatus(e.message,'warn');}
      if(!await confirmDialog('Return to port',`Turn back toward ${port} (${returnMiles} mi, about ${days} days in fair weather)? This replaces the remaining itinerary. Advance each day as usual for weather and encounters.`,{okText:'Turn back'}))return;
      if(state.voyage!==v || blocked() || v.milesOnLeg!==returnMiles)return;
      v.legs.splice(v.currentLegIdx,Infinity,course.out,course.back);
      v.currentLegIdx++;v.milesOnLeg=0;v.totalDistance=course.back.cumDist;
      v.returning=true;v._forceUnderwayLocation=true;
      ensureSettlement(v).notes.push({type:'return',day:v.dayNumber,date:v.currentDate,text:'Returning to '+port});
      emitVoyageChanged('return-course');
      renderRouteOverlay();renderVoyagePane();
      return;
    }
    const effSpeed = Math.max(1, Math.round(Number(v.dailySail || 1) * (cond.multiplier || 1)));
    const returnDays = returnMiles > 0 ? Math.max(1, Math.round(returnMiles / effSpeed)) : 0;
    const finalDest = v.legs[v.legs.length - 1]?.to || '';
    const msg = returnMiles > 0
      ? `Come about and return ${returnMiles} mi to ${port} (~${returnDays} day${returnDays===1?'':'s'})? The remaining route to ${finalDest} is abandoned. Pending settlement items are kept and can be posted at ${port}.`
      : `End the voyage here at ${port}? The remaining route to ${finalDest} is abandoned. Pending settlement items are kept and can be posted at ${port}.`;
    if (!(await confirmDialog('Make port early', msg, { okText:'Make Port' }))) return;

    if (returnDays > 0){
      v.dayNumber = Number(v.dayNumber || 0) + returnDays;
      v.calendar = calendarAdvance(v.calendar, returnDays);
    }
    v.currentDate = formatDate(v.calendar);
    const dateStr = v.currentDate;
    v.distanceCovered = Math.max(0, Number(v.distanceCovered || 0) - returnMiles);
    v.totalDistance = v.distanceCovered; // progress reads 100% at the diverted port
    v.milesOnLeg = 0;
    v.endedAtPort = port;
    v.finished = true;
    rules.beginPortCall(v, port, { final:true }, customsAppraisal());
    v._forceUnderwayLocation = false;
    v.arrivalDate = dateStr;

    const s = ensureSettlement(v);
    s.notes.push({ day:v.dayNumber, date:dateStr, type:'arrival', text:`Made port early at ${port} — remaining route to ${finalDest} abandoned. Review settlement before ending the voyage.` });

    const pos = shipHexPosition();
    if (pos) v.hexTrail.push(pos);
    // Synthetic day entry — fully shaped so renderLog and the pane's
    // "Last:" line can dereference weather/speedInfo like a sailed day.
    v.log.push({
      day: v.dayNumber, date: dateStr,
      weather: { wind:{ force:'—', speed:0, direction:'' }, sky:'—', precipitation:{ type:'—' } },
      speedInfo: { speed:0, note: returnMiles > 0 ? `Came about — returned ${returnMiles} mi to ${port}.` : `Made port at ${port}.` },
      miles: 0, distTotal: v.distanceCovered,
      events: [{ type:'port', text: returnMiles > 0
        ? `Came about and returned to ${port} (${returnMiles} mi, ${returnDays} day${returnDays===1?'':'s'}). Voyage ends here — review Voyage Settlement before End Voyage.`
        : `Made port at ${port}. Voyage ends here — review Voyage Settlement before End Voyage.` }],
      hexPos: pos, location: null
    });
    updateVoyageLocation('made-port');
    v.log[v.log.length - 1].location = voyageCurrentLocation(v);
    harvestAlerts(v, v.log[v.log.length - 1].events);
    mirrorToTableFeed(v, v.log[v.log.length - 1].events);
    emitVoyageChanged('made-port');
    renderRouteOverlay();
    renderVoyagePane();
    renderLog();
    setStatus(`Made port at ${port}. Post settlement in Ship Accounts, then Complete Voyage to archive.`);
  }

  // ── UI: VOYAGE PANE RENDER ────────────────────────────────────────────────
  function renderVoyagePane(){
    renderPositionHeader();
    const pane = state.panelEl?.querySelector('#ve-pane-voyage');
    const body = state.panelEl?.querySelector('#ve-voyage-body');
    if (!body) return;
    const v = state.voyage;
    if (!v){
      pane?.classList.remove('helm');
      body.innerHTML = shipLost()
        ? '<div class="ve-status">'+esc(GCCFleet.active.survivorReport||'Lost at sea. Review the ledger or archive.')+'</div>'
        : window.GCCFleet?.active
        ? preparation()
        : '<div class="ve-status">No active voyage. Build a sailing plan on the Route tab.</div>';
      state.feedKey = null;
      renderHelmFooter();
      return;
    }
    updateVoyageLocation('render');
    pane?.classList.add('helm');

    // Scaffold once per voyage; strip/banner update in place, feed appends.
    const key = v.createdAt || 'v';
    if (state.feedKey !== key || !body.querySelector('.ve-feed')){
      body.innerHTML = '<div class="ve-strip" id="ve-strip"></div><div id="ve-banner-slot"></div><div id="ve-portcall-slot"></div><div class="ve-feed" id="ve-feed"></div>';
      state.feedKey = key;
    }
    renderHelmStrip(v);
    renderHelmBanner(v);
    renderPortCall(v);
    renderHelmFeed(v);
    renderHelmFooter();
  }


  function renderHelmStrip(v){
    const el = state.panelEl?.querySelector('#ve-strip');
    if (!el) return;
    const hullPct = Math.max(0, Math.round((v.hullCurrent/v.hullMax)*100));
    const hullCol = hullPct<25 ? '#ff5544' : hullPct<50 ? '#ff9944' : '#77cc88';
    const cond = shipConditionMods(v);
    const inPort = v.portCall && !v.portCall.departed;
    const last = v.log[v.log.length-1];
    const w = last?.weather?.wind || {};
    const wx = inPort ? `⚓ ${v.finished ? (v.endedAtPort && v.endedAtPort !== v.legs[v.legs.length-1]?.to ? 'Made port' : 'Docked') : 'Docked'} — ${esc(v.portCall.port)}`
      : last ? `${esc(w.force || '')} ${w.speed ?? ''} mph ${esc(w.direction || '')}` : 'Not yet underway';
    const statusLine = v.shipSank ? '<b style="color:#ff5544">☠ SHIP SANK</b>' : `Day ${v.dayNumber} · ${esc(formatDate(v.calendar))}`;
    const badges = [
      !v.shipSank&&cond.deadInWater ? '<span class="ve-badge red">DEAD IN THE WATER</span>' : '',
      v.brokenMast ? '<span class="ve-badge">MAST</span>' : '',
      v.leaking ? '<span class="ve-badge">LEAKING</span>' : '',
    ].filter(Boolean).join(' ');
    const hold = holdAppraisal();
    const pending = unpostedSettlementItems(v);
    const pendingLabel = pendingText(pending,true);
    let purse = '—';
    try {
      const account = window.GCCVoyageFinance?.getLink?.()?.account;
      const bal = account ? window.GCCFinance?.getBalance?.(...account.split(':')) : null;
      if (Number.isFinite(bal)) purse = `${Math.round(bal).toLocaleString()} gp`;
    } catch (err){ /* finance absent */ }
    const nextLeg = !v.finished ? v.legs[v.currentLegIdx] : null;
    if(window.GCCFleet?.active && !v.shipSank){
      const leg=nextLeg;
      const info=leg?forecast(leg,v,v.milesOnLeg):null;
      const reach=info?.reaches[0];
      let weather='';
      try{weather=mmo.observe(shipHexPosition(),v.calendar,v.minute??480).summary;}catch{}
      const title=inPort?'Docked · '+v.portCall.port:leg?leg.from+' → '+leg.to:'Arrived';
      const summary=last?.events?.slice().reverse().find(e=>['encounter','damage','navigation','port'].includes(e.type));
      el.innerHTML=`
        <div class="ve-strip-row"><b>${esc(title)}</b><span>${statusLine}</span></div>
        ${leg&&!inPort?`<div class="ve-brief">
          <strong>${rateText(v.milesOnLeg)} of ${leg.distance} mi</strong> · ${info.days==null?'ETA unavailable':'Est. '+esc(formatDate(calendarAdvance(v.calendar,info.days)))}
          <progress aria-label="Distance to next port" max="${leg.distance}" value="${v.milesOnLeg}"></progress>
          <div>${reach?esc(reach.riverName||waterTypeLabel(reach.water))+' · '+rateText(reach.rate)+' mi/day in fair weather':''}</div>
          ${esc(weather)}
        </div>`:''}
        ${v.shipId==='sloop'?'<div>'+GCCSeafaring.sloopWatch(v.crewAboard).label+' · '+GCCSeafaring.sloopWatch(v.crewAboard).hours+' sailing hours</div>':''}
        <div>Hull <b style="color:${hullCol}">${v.hullCurrent}/${v.hullMax}</b> · Crew ${v.crewRequired?v.crewAboard+'/'+v.crewRequired:'untracked'}${v.stores?' · Supplies '+stores.days(v)+' days':''} · Cargo ${hold.loads}/${hold.capacity||'—'}${hold.passengers?' · Passengers '+hold.passengers:''}</div>
        ${badges}
        ${watchLine(last)}
        ${!inPort&&last?`<div class="ve-secondary"><b>Captain’s report</b> · ${rateText(last.miles||0)} mi today. ${esc(summary?.text||'')}</div>`:''}
        ${leg&&!inPort?rateDetails(leg,v,v.milesOnLeg):''}
        ${!last?'<div class="ve-secondary">Encounter on a d20 roll of 1. River and lake days have three checks, coastal days two and open water one.<br>Sail Until Event pauses for encounters, dangerous weather, damage, supply problems or arrival.</div>':''}`;
      return;
    }
    el.innerHTML = `
      <div class="ve-strip-row"><span class="day">${statusLine}</span><span class="wx">${wx}</span></div>
      <div class="ve-hud">
        <div class="tile"><div class="k">Hull</div><div class="v" style="color:${hullCol}">${v.hullCurrent}/${v.hullMax}${cond.multiplier < 1 && !cond.deadInWater ? ` <small>−${Math.round((1-cond.multiplier)*100)}% spd</small>` : ''}</div></div>
        <div class="tile"><div class="k">Hold</div><div class="v">${hold.loads}/${hold.capacity || '—'} <small>${hold.valueGp.toLocaleString()} gp</small></div></div>
        <div class="tile"><div class="k">Purse</div><div class="v">${purse}${pending.length ? ` <small style="color:#ff9944">${pendingLabel}</small>` : ''}</div></div>
      </div>
      <div class="ve-strip-row" style="margin-top:5px">
        <span style="color:#8b6e45;font-family:Georgia,serif">Crew ${v.crewRequired ? v.crewAboard + "/" + v.crewRequired : (v.crewLost || 0) + " lost"} · ${esc(v.crewQuality)} · ${esc((SHIP_QUALITY[v.quality]||SHIP_QUALITY.average).label.toLowerCase())} ship · ${v.shipSank?'lost':cond.deadInWater ? '<span style="color:#ff5544">no way on</span>' : 'rating '+v.dailySail}</span>
        <span>${badges}</span>
      </div>
      ${mmo&&!v.shipSank?'<div class="ve-help">Ship weather · '+esc(weatherLine(shipHexPosition(),v.calendar,v.minute??480))+'</div>':''}
      ${nextLeg && !inPort ? portStripHTML(v) : ''}
      ${nextLeg && !v.shipSank ? rateDetails(nextLeg,v,v.milesOnLeg) : ''}
    `;
  }

  // Port progress strip: node dots at leg boundaries, fill to the ship's
  // cumulative position, ship glyph, ETA to the next port at effective speed.
  function portStripHTML(v){
    const total = Math.max(1, Number(v.totalDistance || 0));
    const covered = Math.min(total, Math.max(0, Number(v.distanceCovered || 0)));
    const pct = d => Math.min(100, Math.max(0, (d/total)*100));
    let nodes = `<span class="node ${covered>0||v.finished?'done':''}" style="left:0%"></span>`;
    for (const leg of v.legs){
      nodes += `<span class="node ${covered >= leg.cumDist - 0.5 ? 'done' : ''}" style="left:${pct(leg.cumDist)}%"></span>`;
    }
    const shipPct = v.finished && !v.shipSank ? 100 : pct(covered);
    const leg = v.legs[v.currentLegIdx];
    let mid = '';
    if (!v.finished && leg){
      const cond = shipConditionMods(v);
      const etaDays = cond.deadInWater ? null : daysFor(leg,v,v.milesOnLeg);
      const eta = etaDays == null ? 'ETA —' : `ETA ${esc(formatDate(calendarAdvance(v.calendar, etaDays)))}`;
      mid = `${esc(leg.to)} · ${Math.round(v.milesOnLeg)}/${leg.distance} mi · ${eta}`;
    } else if (v.finished){
      mid = v.shipSank ? 'lost at sea' : v.endedAtPort && v.endedAtPort !== v.legs[v.legs.length-1]?.to ? `made port: ${esc(v.endedAtPort)}` : 'arrived';
    }
    return `
      <div class="ve-portstrip">
        <div class="track"></div><div class="fill" style="width:${shipPct}%"></div>
        ${nodes}
        <span class="shipglyph">⛵</span>
        <style>#voyage-panel .ve-portstrip .shipglyph{left:${shipPct}%}</style>
      </div>
      <div class="ve-portstrip-lbls">
        <span>${esc(v.legs[0]?.from || '')}</span>
        <span style="color:#c8a96e">${mid}</span>
        <span>${esc(v.legs[v.legs.length-1]?.to || '')}</span>
      </div>`;
  }

  function renderHelmBanner(v){
    const slot = state.panelEl?.querySelector('#ve-banner-slot');
    if (!slot) return;
    const alert = (v.alerts || []).filter(a => !a.ack && (a.kind!=='arrival' ||
      (a.day===v.dayNumber && v.portCall && !v.portCall.departed))).pop();
    if (!alert){ slot.innerHTML = ''; return; }
    const gold = ['arrival','madeport'].includes(alert.kind);
    const jump = ['mast','leak','arrival','madeport'].includes(alert.kind)
      ? `<button class="ve-btn" style="font-size:9px;padding:2px 8px" data-ve-jump="ledger">Ship Accounts</button>` : '';
    slot.innerHTML = `
      <div class="ve-banner ${gold?'gold':''}">
        <span style="flex:1">${gold?'⚓':'⚠'} ${esc(alert.text)}</span>
        ${jump}
        <button class="ve-btn" style="font-size:9px;padding:2px 8px" aria-label="Dismiss alert" data-ve-ack="${esc(alert.id)}">✕</button>
      </div>`;
    slot.querySelector('[data-ve-ack]')?.addEventListener('click', e => {
      const a = (v.alerts || []).find(x => x.id === e.target.dataset.veAck);
      if (a) a.ack = true;
      saveVoyageState();
      renderHelmBanner(v);
    });
    slot.querySelector('[data-ve-jump]')?.addEventListener('click', () => jumpToCard('ledger'));
  }

  function openTrade(){
    enter();
    setActiveTab('voyage');
    window.GCCVoyageFinance?.render();
    window.GCCVoyageCargo?.render();
    jumpToCard(shipLost()?'ledger':'market');
  }
  function jumpToCard(which){
    setActiveTab(which==='market'?'market':'treasury');
    if(which==='ledger')state.panelEl.querySelector('#gcc-voyage-finance-settlement')?.scrollIntoView({block:'nearest'});
  }

  function renderPortCall(v){
    const slot = state.panelEl?.querySelector('#ve-portcall-slot');
    if (!slot) return;
    const pc = v.portCall;
    if (!pc || pc.departed){ slot.innerHTML = ''; return; }
    const f = pc.fees, c = pc.customs;
    const feesTotal = f.entrance + f.moorage + f.pilot;
    const row = (done, text, btnHtml='') =>
      `<div class="pc-row ${done?'done':''}"><span class="st">${done?'✓':'○'}</span><span class="tx">${text}</span>${btnHtml}</div>`;
    const customsDue = Math.round(c.apprGp * c.ratePct / 100);
    let customsRow;
    if (c.state === 'none') customsRow = row(true, 'Customs — hold is empty, nothing to declare');
    else if (c.state === 'declared') customsRow = row(true, `Customs — declared; ~${c.ratePct}% charged on sales here`);
    else if (c.state === 'waived') customsRow = row(true, `Customs — <span style="color:#77cc88">slipped past the customs house</span>`);
    else if (c.state === 'caught') customsRow = row(true, `Customs — <span style="color:#ff5544">caught smuggling; fine queued</span>`);
    else customsRow = row(false, `Customs — ${c.loads} loads appraised ${c.apprGp.toLocaleString()} gp · ${c.ratePct}% (${customsDue} gp)`,
      `<button class="ve-btn" data-pc="declare">Declare</button><button class="ve-btn" data-pc="smuggle" title="d20 ≤ Smuggling skill − port size. Caught = fine at 10× customs.">Smuggle</button>`);
    const dmg = Math.max(0, Number(v.hullMax||0) - Number(v.hullCurrent||0));
    const repairItems = unpostedSettlementItems(v).filter(a => a.category === 'repair');
    const repairGp = repairItems.reduce((s,a) => s + Number(a.amountGp||0), 0);
    const merchants = Math.max(1, rollAlwaysSame(pc.port) );
    slot.innerHTML = `
      <div class="ve-portcall">
        <div class="pc-hdr"><span>⚓ Port call — ${esc(pc.port)}</span><span>${pc.final ? 'journey\'s end' : 'stopover'}</span></div>
        ${v.roster?.enabled?row(!v.unservicedMiles,'Maintenance · '+milesText(v.unservicedMiles)+' mi since service',v.unservicedMiles?'<button class="ve-btn" data-pc="service">Log service</button>':''):''}
        ${row(f.queued, `Harbor fees — entrance ${f.entrance} gp · ${f.moorageNote}${f.pilot ? ` · pilot ${f.pilot} gp` : ''}`,
          f.queued ? `<span style="color:#8b9e7a">queued ${feesTotal} gp</span>` : `<button class="ve-btn" data-pc="fees">Queue ${feesTotal} gp</button>`)}
        ${customsRow}
        ${row(false, `${window.GCCVoyageCargo?.contractsDue?.(pc.port)?'Contracts due · settle at':'Trade — market open at'} ${esc(pc.port)}`, `<button class="ve-btn" data-pc="market">Open market</button>`)}
        ${dmg > 0 || repairItems.length
          ? row(false, `Repairs — ${dmg} HP damaged${repairItems.length ? ` · ${repairItems.length} repair item${repairItems.length===1?'':'s'} (${repairGp} gp) unposted` : ''}`, `<button class="ve-btn" data-pc="ledger">Ship Accounts</button>`)
          : row(true, 'Repairs — hull sound')}
        <div class="ve-secondary">${pc.final?'Review Ship Accounts before completing the voyage.':'Continue sailing when ready or finish here.'}</div>
      </div>`;
    slot.querySelectorAll('[data-pc]').forEach(b => b.addEventListener('click', () => {
      const a = b.dataset.pc;
      if(a==='service'){
        v.unservicedMiles=0;
        v.log.at(-1)?.events.push({type:'officer',text:'Routine maintenance recorded at '+pc.port+'. Hull repairs are separate.'});
        saveVoyageState();renderVoyagePane();
      }else if (a === 'fees') queuePortFees();
      else if (a === 'declare') declareCustoms();
      else if (a === 'smuggle') attemptSmuggle();
      else if (a === 'market') jumpToCard('market');
      else if (a === 'ledger') jumpToCard('ledger');

    }));
  }
  // Deterministic per-port merchant count for the Trade row (full weekly
  // merchant refresh is the speculation-loop slice).
  function rollAlwaysSame(port){
    let h = 0; const s = String(port);
    for (let i=0;i<s.length;i++) h = (h*31 + s.charCodeAt(i)) >>> 0;
    return 2 + (h % 5);
  }

  function watchLine(entry){
    const checks=entry?.events?.filter(x=>x.type==='watch')||[];
    if(!checks.length)return '';
    const end=checks.at(-1);
    const label=end.roll==null?'GM selection · no d20 rolled':
      `${checks.length}/${end.checks} watches · d20 ${checks.map(x=>x.roll).join(' / ')} · ${end.roll===1?'Encounter':'Clear'}`;
    return `<div class="ve-brief" title="Each watch has a 1 in 20 chance. Stop on the first 1.">Checks · ${esc(end.area||waterTypeLabel(end.waterType))}<br>${esc(label)}</div>`;
  }

  function dayCardHTML(e, isLatest){
    const types = (e.events || []).map(x => x.type);
    const sev = types.includes('damage') || types.includes('crew') ? 'sev-damage'
      : types.includes('port') ? 'sev-port'
      : types.includes('encounter') ? 'sev-encounter' : '';
    const w = e.weather || {}, wind = w.wind || {}, precip = w.precipitation || {};
    const evts = (e.events || []).map(x => `<div class="dc-evt ${esc(x.type)}">${esc(x.text)}</div>`).join('');
    const actions = types.includes('port')
      ? `<div class="dc-actions"><button class="ve-btn" style="font-size:9px;padding:2px 8px" data-ve-jump="ledger">Ship Accounts</button><button class="ve-btn" style="font-size:9px;padding:2px 8px" data-ve-jump="market">Market</button></div>` : '';
    return `<div class="ve-daycard ${sev} ${isLatest?'':'old'}" data-day="${e.day}">
      <div class="dc-hdr"><b>Day ${e.day} · ${esc(e.date)}</b><span>${milesText(e.miles)} mi · ${milesText(e.distTotal)} total</span></div>
      <div class="dc-wx">${esc(wind.force || 'Wind')} ${wind.speed ?? 0} mph ${esc(wind.direction || '')} · ${esc(w.sky || '')} · ${esc(precip.type || '')}${e.speedInfo?.note ? ` — ${esc(e.speedInfo.note)}` : ''}</div>
      ${evts}${actions}
    </div>`;
  }

  function renderHelmFeed(v){
    const feed = state.panelEl?.querySelector('#ve-feed');
    if (!feed) return;
    const log = v.log || [];
    if (!log.length){
      if(window.GCCFleet?.active){feed.innerHTML='';return;}
      feed.innerHTML = '<div style="color:#8b6e45;font-style:italic;font-size:11px;font-family:Georgia,serif">Not yet underway — Sail 1 Day to begin the log.</div>';
      return;
    }
    // Newest first: today's card sits directly under the HUD, no scrolling.
    const MAX_DAYS = 30;
    const shown = log.slice(-MAX_DAYS).reverse();
    feed.innerHTML = shown.map((e, i) => dayCardHTML(e, i === 0)).join('')
      + (log.length > MAX_DAYS ? `<div style="color:#8b6e45;font-size:10px;font-family:Georgia,serif;text-align:center;padding:4px">… ${log.length - MAX_DAYS} earlier day${log.length - MAX_DAYS === 1 ? '' : 's'} (full log archives with the voyage)</div>` : '');
    if(window.GCCFleet?.active){
      feed.innerHTML=`<details class="ve-secondary" ${state.showDailyLog?'open':''}><summary>Daily log · ${shown.length} entries</summary>${feed.innerHTML}</details>`;
      feed.querySelector('details').ontoggle=e=>{if(e.target.isConnected)state.showDailyLog=e.target.open;};
    }
    if (!feed.__jumpWired){
      feed.__jumpWired = true;
      feed.addEventListener('click', e => {
        const j = e.target?.closest?.('[data-ve-jump]')?.dataset?.veJump;
        if (j) jumpToCard(j);
      });
    }
  }

  // A contact occupies the current log entry. Save each decision before
  // accepting the next one, including after a page reload or a GM switch.
  async function contactAction(action,expected){
    const v=state.voyage,c=v?.pendingEncounter;
    if(!c?.phase || expected!==c || advancing || window.GCCFleet?.blocked())return false;
    advancing=true;
    const footer=state.panelEl?.querySelector('#ve-helm-footer');
    if(footer)footer.inert=true;
    try{
      if(window.GCCFleet?.active && !await GCCFleet.flush())return false;
      if(v!==state.voyage || c!==v.pendingEncounter || window.GCCFleet?.blocked())return false;
      const entry=v.log.at(-1),leg=v.legs[v.currentLegIdx];
      if(entry?.day!==c.day||!leg)throw Error('The saved encounter does not match the current day.');
      const draft={...v};
      const result=rules.respond(draft,action,{
        travel:mmo?passage(leg,v).at(v.milesOnLeg):null,
        riverAt:(...edge)=>window.GCCPaths?.edgeRiverCurrentMph?.(...edge),
        appraisal:customsAppraisal()
      });
      if(!result)return false;
      Object.assign(v,draft);
      if(result.arrival){
        if(v.returning)v.endedAtPort=leg.to;
        ensureSettlement(v).notes.push(result.arrival);
      }
      updateVoyageLocation('contact');
      const pos=shipHexPosition();
      if(pos && result.miles)v.hexTrail.push(pos);
      Object.assign(entry,{miles:result.miles,speedInfo:result.speedInfo,
        distTotal:v.distanceCovered,location:v.location,hexPos:pos});
      entry.events.push(...result.events);
      harvestAlerts(v,result.events);
      emitVoyageChanged('contact');
      if(window.GCCFleet?.active && !await GCCFleet.flush())return false;
      mirrorToTableFeed(v,result.events);
      notice(v.pendingEncounter?'':result.events.filter(e=>e.type==='encounter').at(-1)?.text||'Encounter resolved.');
      return true;
    }catch(err){
      setStatus('Encounter paused. '+err.message,'err');
      return false;
    }finally{
      advancing=false;
      if(footer)footer.inert=false;
      if(state.voyage===v){renderVoyagePane();renderRouteOverlay();}
    }
  }

  function decisionHTML(v){
    const c=v.pendingEncounter;
    const phase={event:'Event',sighted:'Sighted',pursued:'Under pursuit',chasing:'Pursuing',alongside:'Close contact',truce:'Truce'}[c.phase];
    const profile=c.greyhawk?.profile;
    const stats=profile?[profile.name,profile.number!=null?(profile.number+' '+(c.vessel?'people':'encountered')):null,
      profile.ac!=null?'AC '+profile.ac:null,profile.hd?'HD '+profile.hd:profile.hp?'HP '+profile.hp:null,profile.damage?'Damage '+profile.damage:null,
      profile.page?'p. '+profile.page:null].filter(Boolean).join(' · '):'';
    const details=[c.attitude,c.greyhawk?.area||waterTypeLabel(c.waterType),c.hex,c.kind?c.distance:rules.contactRange(c),
      c.turn?'Chase '+c.turn+'/3':c.forced?'GM selection':'Watch '+c.watch+'/'+c.checks];
    const help={
      obstruction:'Take the cautious route for half progress or roll d20 against '+c.target+'. Failure costs all progress today.',
      discovery:'Charting records the location in the log. '+(rules.contactOptions(v).some(([k])=>k==='salvage')?'Salvage adds one day of rations.':'Sailing past costs no time.'),
      rescue:'Give aid for half a day and record the rescue, or continue without delay.'
    };
    const last=v.log.at(-1)?.events.filter(e=>e.type==='encounter').at(-1);
    return `<b>${esc(phase)} · ${esc(c.name)}</b>
      <div style="font:14px/1.4 system-ui;margin:4px 0;color:#e6c88e">${esc(details.filter(Boolean).join(' · '))}
      ${last && (c.turn||c.hailed||c.driven)?'<br>'+esc(last.text):''}</div>
      ${c.greyhawk?`<details class="ve-secondary"><summary>${stats?'OSRIC · '+esc(stats):'Encounter table'}</summary>${esc(c.greyhawk.trace)}${c.vessel&&profile?'<br>Wilderness numbers describe the whole group. Naval combat uses ship complements.':''}</details>`:''}
      <div style="font:14px/1.4 system-ui;margin-bottom:6px">${esc(help[c.kind]||'Each chase exchange costs 10% of the day, up to three. Battle uses the day.')}</div>
      <div class="btnrow">${rules.contactOptions(v).map(([key,label])=>
        '<button class="ve-btn" data-contact="'+key+'">'+esc(label)+'</button>').join('')}</div>`;
  }
  function contactPanel(f,v){
    const c=v.pendingEncounter;
    f.innerHTML=decisionHTML(v);
    f.querySelectorAll('[data-contact]').forEach(b=>b.onclick=()=>contactAction(b.dataset.contact,c));
    f.scrollTop=0;
  }

  async function openRecovery(v){
    const fleet=window.GCCFleet,ship=fleet?.active;
    const current=()=>v===state.voyage&&v.shipSank&&ship===fleet?.active&&!advancing&&!fleet?.blocked();
    const flush=async()=>{
      if(!current()||(ship&&!await fleet.flush())||!current())
        throw Error('Check the ship save in Ship Settings and reopen recovery.');
    };
    try{
      const recovery=await import('./gcc-shipwreck.js?v=d2fb0595');
      await flush();
      if(document.getElementById('wreck'))return;
      const roster=Array.from(state.panelEl.querySelectorAll('#vs-owners input')).map(input=>({
        ...fleet?.deckPC?.(input.value),charId:input.value,name:input.parentElement.textContent.trim()
      }));
      recovery.open({v,roster,async commit(previous,next,apply){
        await flush();
        if(v.recovery!==previous)throw Error('Stale wreck. Reopen recovery.');
        if(apply){
          const text=recovery.apply(v,previous);
          ensureSettlement(v).notes.push({day:v.dayNumber,text});
          if(ship)ship.survivorReport=text;
          emitVoyageChanged('survivors-recorded');
        }else{
          v.recovery=next;
          saveVoyageState();
        }
        renderVoyagePane();
        await flush();
      }});
    }catch(err){setStatus(err.message,'warn');}
  }

  async function openNaval(v){
    const c=v.pendingEncounter, fleet=window.GCCFleet,ship=fleet?.active;
    const current=()=>state.voyage===v && v.pendingEncounter===c && ship===fleet?.active && !advancing && !fleet?.blocked();
    if(!c || !current() || document.getElementById('naval'))return;
    const requireCurrent=async()=>{
      if(!current() || (ship && !await fleet.flush()) || !current())
        throw Error('Ship changed or unsaved. Close the board and check Ship Settings.');
    };
    const flush=async()=>{
      if(ship && !await fleet.flush())throw Error('Unsaved. Close the board and check Ship Settings to retry or reload.');
    };
    try{
      const board=await import('./gcc-naval-board.js?v=2793ab26');
      await requireCurrent();
      if(document.getElementById('naval'))return;
      const roster=Array.from(state.panelEl.querySelectorAll('#vs-owners input')).map(input=>({
        ...fleet?.deckPC?.(input.value),charId:input.value,name:input.parentElement.textContent.trim()
      }));
      board.open({voyage:v,name:ship?.asset.name||v.shipType,roster,
        async commit(next){
          await requireCurrent();
          c.naval=next;
          saveVoyageState();
          renderHelmFooter();
          await flush();
        },
        async finish(result,loot){
          await requireCurrent();
          if(!c.naval?.outcome||!Number.isSafeInteger(loot)||loot<0||loot>1000000)throw Error('Check the battle result.');
          if(!resolveEncounter(result.outcome,result.damage,result.losses,{...result,loot}))
            throw Error('Could not reconcile this battle.');
          await flush();
        }
      });
    }catch(error){
      const message=state.panelEl?.querySelector('#vh-naval-status');
      if(message)message.textContent=error.message;
    }
  }


  function resolveEncounter(outcome, damage=0, losses=0, tactical=null){
    const v=state.voyage;
    if(advancing || window.GCCFleet?.blocked() || !v?.pendingEncounter)return false;
    const battle=v.pendingEncounter.naval;
    if(battle && (!tactical || !battle.outcome || battle.outcome!==outcome))return false;
    const result = GCCSeafaring.resolveBattle(v, outcome, damage, losses);
    if (!result) return false;
    v.log[v.log.length-1].events.push(...result.events);
    if (result.repair) addPendingFinanceAction(result.repair,v,true);
    if(tactical){
      const entry=v.log.at(-1);
      window.GCCFleet?.recordHealth?.(window.GCCFleet.active,battle.heroes);
      if(battle.deckStarted){
        for(const h of battle.heroes)if(h.hp<h.startHp)entry.events.push({
          type:'damage',text:h.name+' · boarding wounds · '+h.startHp+' → '+h.hp+' HP. Update the character sheet.'
        });
      }
      entry.naval={rounds:tactical.rounds,log:battle.log,heroes:battle.heroes,captives:tactical.captives,prizes:tactical.prizes};
      entry.events.push({type:'encounter',text:'Naval combat · '+tactical.rounds+' rounds · '+losses+' crew lost.'+
        (tactical.prizes.length?' Prizes: '+tactical.prizes.join(', ')+'.':'')});
      if(!v.shipSank){
        v.brokenMast=tactical.mast;
        v.leaking=tactical.leak;
        if(!v.leaking)for(const a of ensureSettlement(v).pending){
          if(a.status==='pending'&&a.meta?.leaking)a.status='superseded';
        }
        stores?.reconcile(v,item=>addPendingFinanceAction(item,v,true),estimateRepairCost);
        if(outcome==='Won'&&tactical.loot)addPendingFinanceAction({category:'charter',direction:'income',
          amountGp:tactical.loot,memo:'Naval prizes and salvage',eventType:'naval_prizes'},v,true);
      }
    }
    emitVoyageChanged('battle-resolved');
    v.log[v.log.length-1].location = v.location;
    saveVoyageState();
    renderVoyagePane();
    renderRouteOverlay();
    return true;
  }

  function encounterTools(v){
    const fleet=window.GCCFleet,ship=fleet?.active;
    const valid=()=>fleet?.canTestEncounters && fleet.active===ship && state.voyage===v &&
      !sailing&&!advancing&&!v.pendingEncounter&&!v.finished&&!v.shipSank&&!fleet.blocked();
    if(!valid())return;
    const day=v.dayNumber;
    const reach=passage(v.legs[v.currentLegIdx],v).at(v.milesOnLeg);
    const current=reach.waterType;
    const areaFor=w=>w===current?reach:w==='lake'?{lakeName:'Nyr Dyv'}:w==='river'?{riverName:'Velverdyva'}:{};
    const d=document.createElement('dialog');
    d.id='vh-tests';
    d.style.cssText='width:min(390px,85vw);max-height:80vh;overflow:auto;background:#20170e;color:#f4e4b8;border:1px solid #ad833d;border-radius:8px;font:15px/1.4 system-ui;';
    d.innerHTML=`<style>#vh-tests :is(button,select){background:#362816;color:#ffdf99;border:1px solid #926e40;border-radius:5px;min-height:38px;padding:6px;font:inherit;cursor:pointer;margin:4px 2px;max-width:100%}#vh-tests select{width:97%}#vh-tests button:disabled{opacity:.45;cursor:default}</style>
      <button style="float:right" id="vt-close">Close</button><h3>GM encounter tools</h3>
      <label>Water<select id="vt-water">${['river','lake','coastal','openWater'].map(k=>`<option value="${k}">${esc(waterTypeLabel(k))}</option>`).join('')}</select></label>
      <div id="vt-area"></div><label>Encounter<select id="vt-choice"></select></label>
      <p>Practice with a sample ship in fair weather. Choices and rolls stay here. Practice ends when battle begins.</p>
      <button id="vt-practice">Run practice</button>
      <div role="status" id="vt-result"></div>
      <hr><b>Campaign voyage · ${esc(waterTypeLabel(current))}</b>
      <p>Only encounters for the current water can replace the next day’s checks. This advances and saves the real voyage.</p>
      <button id="vt-live">Use on next sailing day…</button>`;
    const get=id=>d.querySelector('#vt-'+id);
    const water=get('water'),choice=get('choice'),output=get('result');
    water.value=current;
    function populate(){
      const area=areaFor(water.value);
      get('area').textContent=window.GCCVoyageEncounters?.context(water.value,area).area||'';
      choice.replaceChildren(...rules.encounters(water.value,area).map(n=>new Option(n,n)));
      output.replaceChildren();
      get('live').disabled=water.value!==current||!!stores?.shortage(v)||!!(GCCSeafaring.shortCrew(v));
    }
    populate();
    water.onchange=populate;
    choice.onchange=()=>output.replaceChildren();
    get('practice').onclick=async()=>{
      if(!valid())return d.close();
      const sample={legs:[{distance:1000,waterType:water.value}],currentLegIdx:0,milesOnLeg:0,
        totalDistance:1000,distanceCovered:0,dayNumber:1,currentDate:'Practice',hullMax:34,hullCurrent:34,
        crewAboard:20,crewRequired:20,stores:{rations:200},navSkill:12,crewMod:0,dailySail:35,log:[{events:[]}]};
      const result=await rules.sailDay(sample,{persistent:true,selection:choice.value,encounterArea:areaFor(water.value),weather:{wind:{speed:25},sky:'Clear',hex:'Practice'}});
      function show(turn){
        sample.log[0].events.push(...turn.events);
        if(sample.pendingEncounter?.phase==='battle'){output.textContent='Battle joined. Practice complete.';return;}
        if(!sample.pendingEncounter){
          output.textContent=turn.events.map(e=>e.text).join(' ')+' Progress · '+turn.miles+' mi.';
          return;
        }
        output.innerHTML=decisionHTML(sample);
        output.querySelectorAll('[data-contact]').forEach(b=>b.onclick=()=>show(rules.respond(sample,b.dataset.contact)));
      }
      show(result);
    };
    get('live').onclick=async()=>{
      const name=choice.value;
      if(!valid()||water.value!==current||!rules.encounters(current,reach).includes(name))return;
      d.close();
      if(!await confirmDialog('Advance the campaign ship?',name+' replaces the next encounter roll. This spends a sailing day, including provisions, wages and weather. The result is saved.',{danger:true,okText:'Sail 1 Day'}))return;
      if(valid()&&v.dayNumber===day&&state.active&&state.activeTab==='voyage')await advanceDay(name);
    };
    get('close').onclick=()=>d.close();
    d.onclose=()=>d.remove();
    document.body.appendChild(d);
    d.showModal();
  }

  function crewDialog(v){
    if(blocked()||v!==state.voyage||v.shipSank)return;
    const d=document.createElement('dialog');
    d.id='vh-stores';
    d.style.cssText='width:min(355px,85vw);max-height:80vh;overflow:auto;background:#20170e;color:#f4e4b8;border:1px solid #ad833d;border-radius:8px;font:15px/1.4 Georgia,serif;';
    const port=v.location?.port;
    const field=(name,label,value,min=0)=>`<label class="ve-lbl">${label}<input class="ve-input" name="${name}" type="number" required min="${min}" step="1" value="${value}"></label>`;
    const due=v.stores?.earned||0;
    d.innerHTML=`<form>
      <b>Crew &amp; stores · ${esc(port||'At sea')}</b>
      <p>${v.crewRequired?v.crewAboard+' / '+v.crewRequired+' aboard · ':''}${v.crewLost||0} lost overall<br>
      ${v.stores?v.stores.rations+' rations · '+stores.days(v)+' full days left':'Save to start tracking from today.'}<br>
      Pay due · ${Math.floor(due/30)} gp${due%30?' + '+due%30+'/30 gp':''}</p>
      ${v.crewRequired?'':field('required','Full crew before losses',Math.max(1,v.crewLost||0),1)}
      ${field('hire',port?'Hire replacements':'Rescued or transferred hands',0)}
      ${field('load','Add rations · one per hand per sailing day',0)}
      ${field('cost','Total new costs in gp · 0 if already paid',0)}
      ${field('rate','Pay per hand in gp per 30 days',v.stores?.rate??0)}
      <p>Count everyone on the payroll, including the captain. Post costs and whole gp of pay in Ship Accounts. Fractions carry forward.</p>
      ${port?'':'<label><input name="rescue" type="checkbox" required> I confirmed supplies or a rescue at the table.</label>'}
      <div role="alert" style="color:#ff995a"></div>
      <div class="ve-row"><button type="button" class="ve-btn">Cancel</button><button class="ve-btn primary">Save</button></div>
    </form>`;
    state.panelEl.append(d);
    d.onclose=()=>d.remove();
    d.querySelector('button').onclick=()=>d.close();
    d.querySelector('form').onsubmit=e=>{
      e.preventDefault();
      if(v!==state.voyage||blocked())return d.close();
      const data=new FormData(e.target);
      const args=Object.fromEntries(['required','load','hire','rate','cost'].map(k=>[k,Number(data.get(k))]));
      args.rescue=data.has('rescue');
      try{Object.assign(v,stores.change(v,args));}
      catch(err){d.querySelector('[role=alert]').textContent=err.message;return;}
      const memo=`${port||'Transfer at sea'} · +${args.hire} hands, +${args.load} rations · ${args.cost} gp`;
      ensureSettlement(v).notes.push({day:v.dayNumber,text:memo});
      if(args.cost)addPendingFinanceAction({category:args.load?'resupply':'wages',amountGp:args.cost,memo},v,true);
      stores.reconcile(v,item=>addPendingFinanceAction(item,v,true),estimateRepairCost);
      d.close();
      emitVoyageChanged('crew-stores');
      renderVoyagePane();
    };
    d.showModal();
  }

  function renderHelmFooter(){
    const f = state.panelEl?.querySelector('#ve-helm-footer');
    if (!f) return;
    const v = state.voyage;
    const onVoyageTab = state.activeTab === 'voyage';
    if (!v || !onVoyageTab){ f.style.display = 'none'; return; }
    f.style.display = 'block';
    if(sailing){
      f.innerHTML=`<div class="btnrow"><span>Sailing · Day ${v.dayNumber}</span><button class="ve-btn" id="vh-pause">Pause sailing</button></div>`;
      f.querySelector('#vh-pause').onclick=e=>{
        sailing.stop=true;
        e.currentTarget.disabled=true;
        e.currentTarget.textContent='Pausing…';
      };
      return;
    }
    if(v.recovery){
      const done=v.recovery.phase==='closed';
      const label=done?'Survivor report':v.recovery.phase==='setup'?'Recover survivors':v.recovery.phase==='report'?'Record survivors':'Resume recovery · R'+v.recovery.round;
      f.innerHTML='<div class="btnrow"><button class="ve-btn primary" id="vh-wreck">'+label+'</button>'+
        (done?'<button class="ve-btn danger" id="vh-end">End voyage</button>':'')+'</div>';
      f.querySelector('#vh-wreck').onclick=()=>openRecovery(v);
      f.querySelector('#vh-end')?.addEventListener('click',endVoyage);
      return;
    }
    if (v.pendingEncounter?.phase && v.pendingEncounter.phase!=='battle')return contactPanel(f,v);
    if (v.pendingEncounter){
      const battle=v.pendingEncounter.naval;
      f.innerHTML = `<b>Battle · ${esc(v.pendingEncounter.name)}</b>
        <button class="ve-btn primary" id="vh-naval">${battle?(battle.outcome?'Review '+esc(battle.outcome):'Resume naval combat · Round '+battle.round):'Open naval combat'}</button>
        <div id="vh-naval-status" role="status"></div>`;
      f.querySelector('#vh-naval').onclick=()=>openNaval(v);
      if(battle)return;
      f.insertAdjacentHTML('beforeend',`<details><summary style="cursor:pointer;margin-top:6px">Record a tabletop result</summary>
        <form id="vh-result"><div class="btnrow">
        <select class="ve-select" name="outcome" required><option value="">Table result…</option>
        <option>Won</option><option>Escaped</option><option>Surrendered</option><option>Ship lost</option></select>
        <label>Hull damage <input style="width:4em" type="number" min="0" name="damage" value="0" required></label>
        <label>Crew lost <input style="width:4em" type="number" min="0" ${v.crewRequired ? 'max="'+v.crewAboard+'"' : ''} name="losses" value="0" required></label>
        <button class="ve-btn primary">Record result</button></div></form></details>`);
      f.querySelector('form').onsubmit = e => {
        e.preventDefault();
        const fields = e.currentTarget.elements;
        resolveEncounter(fields.outcome.value, fields.damage.valueAsNumber, fields.losses.valueAsNumber);
      };
      return;
    }
    const pending = unpostedSettlementItems(v);
    const pendingLabel = pendingText(pending,true);
    const tracking=!!stores && (!!window.GCCFleet?.active || !!v.stores);
    const short=stores?.shortage(v);
    const underway=window.GCCFleet?.active && v.location?.mode==='underway';
    const home=v.legs[v.currentLegIdx]?.from;
    const stopover=v.portCall&&!v.portCall.departed&&!v.finished;
    const canTurn=!v.finished&&!v.shipSank&&!v.returning&&(v.milesOnLeg>0||stopover);
    const lowCrew=GCCSeafaring.shortCrew(v);
    const disabled=short||lowCrew?'disabled':'';
    f.innerHTML = `
      ${short||lowCrew?'<div class="ve-secondary">'+(short?'Resupply required':'Too few crew to sail')+'</div>':''}
      <div class="btnrow">
        ${!v.finished&&!v.shipSank?`<button class="ve-btn" id="vh-advance" ${disabled}>${stopover?'Depart · 1 Day':'Sail 1 Day'}</button>
        <button class="ve-btn primary" id="vh-until" ${disabled}>Sail Until Event</button>`:''}
        ${v.finished||v.shipSank?'<button class="ve-btn primary" id="vh-end">Complete Voyage</button>':''}
      </div>
      <div class="btnrow">
        ${!v.shipSank && tracking ? '<button class="ve-btn" id="vh-staff">Crew &amp; stores</button>' : ''}
        ${!tracking && !v.shipSank && (v.crewLost || v.crewAboard < v.crewRequired) ? '<button class="ve-btn" id="vh-crew">Restore crew</button>' : ''}
        ${window.GCCFleet?.canTestEncounters&&!v.finished&&!v.shipSank&&mmo?'<button class="ve-btn" id="vh-gm">GM encounters</button>':''}
        ${canTurn?`<button class="ve-btn" id="vh-makeport">${stopover?'Finish here':'Turn back to '+esc(home||'port')}</button>`:''}
        ${!underway&&!v.finished&&!v.shipSank&&!stopover?'<button class="ve-btn" id="vh-end">'+(v.dayNumber?'End voyage':'Cancel departure')+'</button>':''}
        ${pending.length?`<button class="ve-btn ve-chip" data-ve-jump="ledger">Accounts · ${pending.length} pending · ${pendingLabel}</button>`:''}
      </div>`;
    f.querySelector('#vh-advance')?.addEventListener('click', advanceDay);
    f.querySelector('#vh-gm')?.addEventListener('click',()=>encounterTools(v));
    f.querySelector('#vh-until')?.addEventListener('click', sailUntilEvent);
    f.querySelector('#vh-makeport')?.addEventListener('click', makePortEarly);
    f.querySelector('#vh-staff')?.addEventListener('click',()=>crewDialog(v));
    f.querySelector('#vh-crew')?.addEventListener('click', async () => {
      if (await confirmDialog('Restore crew', 'Confirm that the missing crew have been replaced or rescued at the table.') && v === state.voyage && !blocked()){
        v.crewAboard = v.crewRequired || 0;
        v.crewLost = 0;
        emitVoyageChanged('crew-restored');
        renderVoyagePane();
      }
    });
    f.querySelector('#vh-end')?.addEventListener('click', endVoyage);
    const chip=f.querySelector('.ve-chip');
    chip?.addEventListener('click', () => jumpToCard('ledger'));
    chip?.addEventListener('keydown',e=>{
      if(e.key==='Enter'||e.key===' '){e.preventDefault();chip.click();}
    });
  }

  // ── UI: ARCHIVE PANE RENDER ───────────────────────────────────────────────
  // The live day-by-day log now renders in the helm feed on the Voyage tab;
  // this pane holds completed/discarded voyages only.
  function archiveWatches(record){
    const rows=(record.log||[]).map(day=>{
      const entries=(day.events||[]).filter(e=>['watch','table','encounter','officer'].includes(e.type));
      return entries.length?`<p><b>Day ${esc(day.day)} · ${esc(day.date)}</b><br>${entries.map(e=>esc(e.text)).join('<br>')}</p>`:'';
    }).join('');
    return rows?`<details class="ve-secondary"><summary>Checks & encounters</summary>${rows}</details>`:'';
  }
  function renderLog(){
    const el = state.panelEl?.querySelector('#ve-log');
    if (!el) return;
    const archive = getArchivedVoyages();
    const past = archive.length ? archive.map(r => {
        const sum = r.summary || {};
        const pendingN = (r.settlement?.pending || []).filter(a => a.status === 'pending').length;
        const dest = r.endedAtPort && r.endedAtPort !== sum.destination ? `${esc(sum.origin || '')} → ${esc(r.endedAtPort)} <span style="color:#c8a96e">(diverted; planned ${esc(sum.destination || '')})</span>` : esc(sum.route || '');
        return `<div class="ve-log-day">
          <div class="ve-log-sub" style="color:#e8b840">${dest || 'Voyage'}${r.endReason === 'replaced' ? ' · <span style="color:#ff9944">replaced</span>' : ''}${sum.shipSank ? ' · <span style="color:#ff5544">sank</span>' : ''}</div>
          <div class="ve-log-sub">${esc(r.startDate || '')} → ${esc(r.endDate || '')} · ${sum.days || 0} days · ${milesText(sum.distanceCovered)} mi · ${esc(r.shipType || '')} (${esc(r.captain || '')})</div>
          ${r.accounts?.length?'<details class="ve-secondary"><summary>Captain’s accounts & contracts</summary>'+r.accounts.map(line=>'<p>'+esc(line)+'</p>').join('')+'</details>':''}
          ${archiveWatches(r)}
          <div class="ve-log-sub">Settlement: ${(r.settlement?.posted || []).length} posted${pendingN ? ` · <span style="color:#ff9944">${pendingN} unposted</span>` : ''}</div>
        </div>`;
      }).join('')
      : '<div style="color:#8b6e45;font-style:italic;font-size:11px">No archived voyages yet. Completed and replaced voyages are stored here; the live log is on Voyage.</div>';
    el.innerHTML = `<div class="ve-log-hdr">Past Voyages (${archive.length})</div>` + past;
  }

  // ── MAP OVERLAYS ──────────────────────────────────────────────────────────
  function ensureOverlay(){
    // buildHexGrid() does svg.innerHTML='' — a hex edit (rebuildGrid) leaves
    // state.overlayG pointing at a detached node and the ship silently
    // disappears. Recreate whenever the group is no longer in the document.
    if (state.overlayG && state.overlayG.isConnected) return state.overlayG;
    state.overlayG = null;
    const svg = document.getElementById('hex-svg');
    if (!svg) return null;
    const ns = 'http://www.w3.org/2000/svg';
    const g = document.createElementNS(ns, 'g');
    g.id = 'voyage-overlay';
    svg.appendChild(g);
    state.overlayG = g;
    return g;
  }

  function clearVoyageOverlays(){
    displayPoint=null;
    if (state.overlayG){ state.overlayG.remove(); state.overlayG = null; }
  }

  // V15. Everything uses stage coordinates. Only symbol sizes and dashes
  // depend on zoom, so panning never rebuilds the water graph.
  let displayPoint=null, zoom=1;
  function mapZoom(value){
    if(!(value>0))return;
    const g=state.overlayG;
    if(!g || (value===zoom && g.querySelector('[data-symbol][transform]')))return;
    zoom=value;
    g.style.setProperty('--voy-unit',String(1/zoom));
    for(const mark of g.querySelectorAll('[data-symbol]')){
      mark.setAttribute('transform',mark.dataset.symbol+' scale('+(1/zoom)+')');
    }
  }
  function mapChanged(){
    window.GCCVoyageMap?.reset();
    refreshOverlays();
  }
  // The travel planner validates navigable edges. A drawing can be
  // incomplete even for an approved river, lake and harbor passage.
  function chart(leg){
    return leg.path?.length>1 ? window.GCCVoyageMap?.trace(leg.path) : null;
  }
  function renderRouteOverlay(){
    displayPoint=null;
    const v=state.voyage, legs=v?.legs||state.routeLegs;
    if(!legs?.length){
      clearVoyageOverlays();
      const warning=state.panelEl?.querySelector('#ve-chart-warning');
      if(warning)warning.textContent='';
      return;
    }
    const g=ensureOverlay();
    if(!g)return;
    g.replaceChildren();
    const api=window.GCCVoyageMap;
    const marks=[];
    function draw(tag,cls,attrs){
      const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
      el.setAttribute('class','voyage-'+cls);
      for(const [k,val] of Object.entries(attrs))el.setAttribute(k,val);
      g.appendChild(el);
      return el;
    }
    function mark(p,cls,d,angle=0){
      const el=draw('path',cls,{d});
      el.dataset.symbol='translate('+p.x+' '+p.y+') rotate('+angle+')';
    }
    function line(points,cls){
      if(points.length<2)return;
      const coords=points.map(p=>p.x.toFixed(3)+','+p.y.toFixed(3)).join(' ');
      if(cls==='route')draw('polyline','route-halo',{points:coords});
      draw('polyline',cls,{points:coords});
    }
    const uncharted=[];
    for(const [i,leg] of legs.entries()){
      const route=chart(leg);
      if(!route){
        if(leg.path?.length>1){
          uncharted.push(leg.from+' → '+leg.to);
          if(v && (i===v.currentLegIdx || (v.finished && i===legs.length-1))){
            const hex=shipHexPosition();
            if(hex){
              const pos=hexCenterDisplay(hex.col,hex.row);
              displayPoint=mapToStage(pos.x,pos.y);
            }
          }
        }
        continue;
      }
      const {pts,length}=route;
      const current=v && i===v.currentLegIdx;
      const done=v && (i<v.currentLegIdx || (v.finished&&!v.shipSank && !v.endedAtPort));
      const start=leg.span?api.position(route,leg,0):0;
      const end=leg.to==='Turnaround' && legs[i+1]?.span
        ? api.position(route,{distance:legs[i+1].span*(leg.path.length-1)},leg.distance):length;
      const t=done?end:current?Math.min(end,api.position(route,leg,v.milesOnLeg)):start;
      const p=api.at(route,t);
      if(t>start)line([api.at(route,start),...pts.filter(q=>q.at>start&&q.at<t),p],'trail');
      if(t<end && !v?.finished){
        line([p,...pts.filter(q=>q.at>t&&q.at<end),api.at(route,end)],'route');
        const mid=(t+end)/2, a=api.at(route,mid), b=api.at(route,Math.min(end,mid+.6));
        if(end-t>10)mark(a,'arrow','M-6 -5 L5 0 L-6 5 L-3 0 Z',Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI);
      }
      if(leg.from!=='Turnaround')marks.push([leg.from,pts[0]]);
      if(leg.to!=='Turnaround')marks.push([leg.to,pts.at(-1)]);
      if(current || (!v && !i) || (done && i===legs.length-1))displayPoint=p;
    }
    const seen=new Set();
    for(const [name,p] of marks){
      if(seen.has(name))continue;
      seen.add(name);
      mark(p,'port','M0 -6 A6 6 0 1 0 0 6 A6 6 0 1 0 0 -6');
      if(v?.endedAtPort===name || (!v?.finished && v?.portCall && !v.portCall.departed && v.portCall.port===name))displayPoint=p;
    }
    if(displayPoint && v && !v.shipSank){
      mark(displayPoint,'ship','M-10 3 L10 3 L6 9 H-6 Z M0 1 V-12 L-8 1 Z M2 -9 L8 1 H2 Z');
    }
    const warning=state.panelEl?.querySelector('#ve-chart-warning');
    if(warning)warning.textContent=uncharted.length
      ? 'Detailed map line unavailable for '+uncharted.join(', ')+'. Sailing uses the MMO water route. Ship position is approximate on this section.':'';
    mapZoom(g.getScreenCTM?.()?.a||zoom);
  }

  // ── LIFECYCLE ─────────────────────────────────────────────────────────────
  let localSetup;
  function restoreShip(data){
    if(sailing)sailing.stop=true;
    document.getElementById('vh-tests')?.close();
    document.getElementById('wreck')?.close();
    document.getElementById('naval')?.close();
    if (data && !localSetup) localSetup=Object.fromEntries([...state.panelEl.querySelectorAll('#ve-pane-setup [id^="ve-"]')]
      .filter(n=>n.matches('input,select')).map(n=>[n.id,n.value]));
    state.voyage=data?.voyage||null;
    if(mmo){
      state.panelEl.querySelector('#ve-schedule').checked=!!data?.setup?.scheduled;
      syncDeparture();
    }
    state.routeLegs=data?.routeLegs||[];
    if (!data){
      loadVoyageState();
      for (const [id,value] of Object.entries(localSetup||{})){
        const input=state.panelEl.querySelector('#'+id);
        if (input) input.value=value;
      }
      localSetup=null;
    }
    if (state.voyage) normalizeVoyageState(state.voyage);
    clearVoyageOverlays();
    renderRouteOverlay();

    renderLegsUI();
    renderVoyagePane();
    renderLog();
    notice('');
    setActiveTab(data || state.voyage ? 'voyage' : 'setup');
    document.dispatchEvent(new CustomEvent('gcc:voyage:changed',{detail:{reason:'ship-loaded',voyage:state.voyage}}));
  }

  function enter(){
    if (state.active) return;
    state.active = true;
    ensureStyles();
    if (!state._loaded){ loadVoyageState(); state._loaded = true; }
    if (!state.panelEl) buildPanel();
    else {
      state.panelEl.style.display = 'flex';
      if (state.veDrag) state.veDrag.restore();
    }
    renderRouteOverlay();
    if (state.panelEl){ syncDeparture(); renderLegsUI(); renderVoyagePane(); }
    if (state.voyage){
      updateVoyageLocation('enter');
      if (state.voyage.pendingEncounter||state.voyage.recovery||shipLost()) setActiveTab('voyage');
    }
    document.addEventListener('keydown', onKey, true);
    const btn = document.getElementById('btn-voyage');
    if (btn) btn.classList.add('active');
    LOG('entered');
  }

  function exit(){
    if(sailing)sailing.stop=true;
    if (!state.active) return;
    cancelPortPlacement(true);
    state.active = false;
    if (state.panelEl) state.panelEl.style.display = 'none';
    document.removeEventListener('keydown', onKey, true);
    const btn = document.getElementById('btn-voyage');
    if (btn) btn.classList.remove('active');
  }

  function toggle(){ state.active ? exit() : enter(); }

  function onKey(e){
    if (e.key === 'Escape' && state.active && !document.getElementById('naval') && !document.getElementById('wreck')){
      if (state.placingPort) cancelPortPlacement();
      else exit();
      e.stopPropagation();
    }
  }

  // Re-render every voyage overlay (route, ship, trail) — used after the hex
  // grid is rebuilt, which wipes #hex-svg and everything in it.
  function refreshOverlays(){
    if (state.overlayG && !state.overlayG.isConnected) state.overlayG = null;
    if (!state.routeLegs.length && !state.voyage) return;
    renderRouteOverlay();

  }

  // ── BOOT ──────────────────────────────────────────────────────────────────
  function wire(){
    const btn = document.getElementById('btn-voyage');
    if (btn){ btn.addEventListener('click', toggle); LOG('✓ #btn-voyage wired'); }
    else LOG('✗ #btn-voyage not found — add to toolbar');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();

  window.GCCVoyage = {
    mapChanged, mapZoom, notice, setActiveTab, refreshShip, openTrade, refreshAccounts(){if(state.voyage&&state.panelEl)renderHelmStrip(state.voyage);},
    enter, exit, toggle, state, restoreShip, availablePortNames, ports, planStop, refreshTravel,
    get advancing(){ return advancing; },
    startVoyage, advanceMany, resolveEncounter,
    advanceOneDay: simulateOneDay, // async as of v0.12.0 (encounter dialogs)
    getSummary: () => getVoyageSummary(),
    getPendingFinanceActions: () => (ensureSettlement(state.voyage)?.pending || []).map(a => ({ ...a })),
    addPendingFinanceAction: data => addPendingFinanceAction(data),
    markPendingFinancePosted,
    dismissPendingFinanceAction,
    estimateRepairCost: hp => estimateRepairCost(hp),
    currentPort: () => voyageCurrentPort(),
    currentLocation: () => voyageCurrentLocation(),
    currentLocationLabel: () => voyageCurrentLocationLabel(),
    saveState: saveVoyageState,
    loadState: loadVoyageState,
    clearSavedState: clearSavedVoyageState,
    routeLabel: () => voyageRouteLabel(),
    makePortEarly,
    endVoyage,
    getArchivedVoyages,
    customsStatus,
    customsRatePct,
    archiveVoyage: (reason='ended') => archiveVoyage(state.voyage, reason)
  };
})();
