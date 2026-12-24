// Shared seafaring rules. Classic browser script or headless Node module.
// Hosts own campaign time, geography, persistence, user decisions and logs.
(function(root){
  'use strict';
  // ── DMG WATER TRAVEL ─────────────────────────────────────────────────────────
  // DMG 1e (p.55) MOVEMENT AFLOAT tables, miles/day. Two propulsions per
  // vessel × five water types. `null` means the vessel cannot use that
  // water type (DMG "—"). Where DMG gave a range (e.g. small galley sail
  // lake = 70-80) we use the midpoint; the per-day table already factors
  // in typical sailing windows. The DMG 5–20% storm/wind reduction
  // rule is GM-applied flavor for now (Phase 2 polish).
  //
  // Vessel naming: per-day "boat, small" = per-hour "Rowboat" → small_boat.
  // Per-day "barge" was a single entry; per-hour split into small/large.
  // We carry both barges as distinct vessels; the per-day rate matches.
  const SHIP_VESSELS = {
    raft:           { label: 'Raft' },
    small_boat:     { label: 'Small Boat / Rowboat' },
    barge_small:    { label: 'Barge, small' },
    barge_large:    { label: 'Barge, large' },
    galley_small:   { label: 'Galley, small' },
    galley_large:   { label: 'Galley, large' },
    merchant_small: { label: 'Merchant, small' },
    merchant_large: { label: 'Merchant, large' },
    warship:        { label: 'Warship' },
  };
  // Per-day mi/day. Rows: vessel. Columns: water type. Values for each
  // propulsion. null = "—" (unable). Order: lake, marsh, river, sea, stream.
  const SHIP_RATES = {
    oared: {
      raft:           { lake: 15, marsh:  5, river: 15, sea: null, stream: 10 },
      small_boat:     { lake: 30, marsh: 15, river: 35, sea: null, stream: 25 },
      barge_small:    { lake: 20, marsh:  5, river: 20, sea: null, stream: null },
      barge_large:    { lake: 20, marsh:  5, river: 20, sea: null, stream: null },
      galley_small:   { lake: 40, marsh:  5, river: 40, sea:   30, stream: null },
      galley_large:   { lake: 30, marsh: null, river: 30, sea: 30, stream: null },
      merchant_small: { lake: 10, marsh: null, river: 15, sea: 20, stream: null },
      merchant_large: { lake: 10, marsh: null, river: 10, sea: 15, stream: null },
      warship:        { lake: 10, marsh: null, river: 10, sea: 20, stream: null },
    },
    sailed: {
      raft:           { lake: 30, marsh: 10, river: 30, sea: null, stream: 15 },
      small_boat:     { lake: 80, marsh: 20, river: 60, sea: null, stream: 40 },
      barge_small:    { lake: 50, marsh: 10, river: 40, sea: null, stream: null },
      barge_large:    { lake: 50, marsh: 10, river: 40, sea: null, stream: null },
      galley_small:   { lake: 75, marsh: null, river: 60, sea: 50, stream: null }, // 70–80 mid
      galley_large:   { lake: 55, marsh: null, river: 50, sea: 50, stream: null }, // 50–60 mid
      merchant_small: { lake: 55, marsh: null, river: 50, sea: 50, stream: null }, // 50–60 mid
      merchant_large: { lake: 30, marsh: null, river: 35, sea: 35, stream: null }, // 25–35 mid
      warship:        { lake: 45, marsh: null, river: 40, sea: 50, stream: null }, // 40–50 mid
    },
  };
  // Per-hour speeds (mph) for tactical / voyage-sim use. Not consulted by
  // the journey planner v1 — baked here so the data is together. Per the
  // DMG: max-sail assumes Strong Breeze; max-oar is short-burst (10–20 min).
  // Raft has no per-hour DMG entry; voyage sim falls back to the per-day
  // rate / 12 if it ever needs hourly raft speeds.
  const SHIP_HOURLY_MPH = {
    small_boat:     { sailNorm: 2,   sailMax: 3, oarNorm: 1,    oarMax: 2 },
    barge_small:    { sailNorm: 2,   sailMax: 3, oarNorm: 1,    oarMax: 1 },
    barge_large:    { sailNorm: 1,   sailMax: 2, oarNorm: 0.5,  oarMax: 1 },
    galley_small:   { sailNorm: 6,   sailMax: 9, oarNorm: 5,    oarMax: 8 },
    galley_large:   { sailNorm: 4,   sailMax: 7, oarNorm: 4,    oarMax: 8 },
    merchant_small: { sailNorm: 5,   sailMax: 7, oarNorm: 0.5,  oarMax: 1 },
    merchant_large: { sailNorm: 3,   sailMax: 5, oarNorm: 0.25, oarMax: 0.5 },
    warship:        { sailNorm: 4,   sailMax: 6, oarNorm: 0.5,  oarMax: 1 },
  };
  // Default propulsion: prefer sailed where the vessel supports it on
  // that water type, fall back to oared if no sailed rate exists. Returns
  // either 'sailed' or 'oared', or null if neither propulsion works.
  function shipDefaultPropulsion(vessel, waterType){
    if (!vessel || !waterType) return null;
    if (SHIP_RATES.sailed[vessel]?.[waterType] != null) return 'sailed';
    if (SHIP_RATES.oared [vessel]?.[waterType] != null) return 'oared';
    return null;
  }
  // mi/day for vessel × water type × propulsion. Pass propulsion='auto'
  // (default) to apply the sailed-first/oared-fallback rule. Returns null
  // if the vessel cannot use that water type with that propulsion.
  function shipMilesPerDay(vessel, waterType, propulsion){
    if (!vessel || !waterType) return null;
    const prop = (propulsion === 'auto' || !propulsion)
      ? shipDefaultPropulsion(vessel, waterType)
      : propulsion;
    if (!prop) return null;
    const v = SHIP_RATES[prop]?.[vessel]?.[waterType];
    return (v == null) ? null : v;
  }
  // Ship templates: dailySail in miles-per-10-hour-sailing-day, hull in HP.
  // dailyOar: miles-per-day rowed (Seafaring ship table, rowed column).
  // 0 = no meaningful oar power; ship is dead in the water when becalmed.
  // Surprise's two watches are a campaign rule. Use the historical 15%
  // passage allowance once, before wind, damage and mapped currents.
  function sloopWatch(crew){
    const n=Number(crew)||0,rate=SHIP_HOURLY_MPH.merchant_small;
    const hours=n>=20?24:n>=10?12:n>=5?6:n>0?2:0;
    return {hours,base:Math.round(hours*rate.sailNorm*.85),limit:hours*rate.sailMax,
      oar:Math.min(hours,8)*rate.oarNorm,
      label:hours===24?'Day and night':hours===12?'Day watch':hours===6?'Short watch':hours?'Emergency only':'Adrift'};
  }
  function shortCrew(v){
    return v.shipId==='sloop'?!(v.crewAboard>0):!!(v.crewRequired && v.crewAboard * 2 < v.crewRequired);
  }
  const SHIP_TEMPLATES = [
    { id:'cog',           name:'Cog',                   dailySail:35, dailyOar:15, hull:21 },
    { id:'caravel',       name:'Caravel',               dailySail:48, dailyOar:0,  hull:18 },
    { id:'sailing_ship',  name:'Sailing Ship, Small',   dailySail:50, dailyOar:20, hull:25 },
    { id:'galley_large',  name:'Large Galley',          dailySail:50, dailyOar:30, hull:10 },
    { id:'galley_war',    name:'War Galley',            dailySail:36, dailyOar:12, hull:18 },
    { id:'sailing_boat',  name:'Sailing Boat (Fishing)',dailySail:60, dailyOar:10, hull:14 },
    { id:'keelboat',      name:'Keelboat',              dailySail:20, dailyOar:10, hull:9  },
    { id:'longship',      name:'Longship',              dailySail:45, dailyOar:18, hull:7  },
    { id:'merchantman',   name:'Merchantman',           dailySail:24, dailyOar:0,  hull:34 },
    { id:'dromond',       name:'Dromond (Large Galley)',dailySail:50, dailyOar:30, hull:16 },
    { id:'rowboat',       name:'Rowboat / Skiff',       dailySail:18, dailyOar:9,  hull:3  },
    { id:'sloop',         name:'Sloop (former pirate)', dailySail:102, dailyOar:4, hull:24 },
    { id:'outrigger',     name:'Outrigger',             dailySail:24, dailyOar:18, hull:6  },
  ];

  const CREW_QUALITY_MOD = { green:-2, average:0, experienced:1, veteran:2 };

  // Seafaring ship quality (DRMG 107). speedMult applies to daily speed;
  // windDmgMod shifts every Wind Damage Table row in percentage points;
  // capsizeOverride replaces the capsize row outright (Excellent);
  // hazardHullDice is the Unseaworthy per-hazard-day structural damage.
  const SHIP_QUALITY = {
    unseaworthy: { label:'Unseaworthy', speedMult:0.75, windDmgMod:0,   capsizeOverride:null, hazardHullDice:{ gale:[1,2], storm:[1,3], hurricane:[1,6] } },
    average:     { label:'Average',     speedMult:1,    windDmgMod:0,   capsizeOverride:null },
    good:        { label:'Good',        speedMult:1,    windDmgMod:-10, capsizeOverride:null },
    excellent:   { label:'Excellent',   speedMult:1.1,  windDmgMod:-30, capsizeOverride:{ storm:5, hurricane:15 } },
  };

  // Seafaring/DMG Wind Damage Table (base %, before quality modifiers).
  // RAW checks every 6 hours of gale or worse. WIND_EXPOSURE sets how many
  // rolls a hazard day gets and at what fraction of the table.
  const WIND_DAMAGE_TABLE = {
    gale:      { capsize:1,  mast:5,  beams:10, sail:20, overboard:10 },
    storm:     { capsize:20, mast:25, beams:35, sail:45, overboard:50 },
    hurricane: { capsize:40, mast:45, beams:50, sail:65, overboard:70 },
  };
  const WIND_EXPOSURE = {
    raw:     { label:'RAW — every 6-hour watch', rolls:4, scale:1 },
    watch:   { label:'One watch per day',        rolls:1, scale:1 },
    reduced: { label:'Reduced (house, ¼ watch)', rolls:1, scale:0.25 },
  };

  // ── HEX GEOMETRY + WATER PATHFINDING ──────────────────────────────────────
  // Flat-top hex grid in odd-q offset (odd columns shifted DOWN — matches
  // greyhawk-map.html hexCenter: y += rowStep*0.5 when col is odd).
  // Neighbor deltas [NW, N, NE, SE, S, SW] depend on column parity.
  const HEX_NB_EVEN = [[-1,-1],[0,-1],[1,-1],[1,0],[0,1],[-1,0]];
  const HEX_NB_ODD  = [[-1, 0],[0,-1],[1, 0],[1,1],[0,1],[-1,1]];
  function hexNeighbors(col, row){
    const deltas = (col & 1) ? HEX_NB_ODD : HEX_NB_EVEN;
    return deltas.map(([dc,dr]) => ({ col:col+dc, row:row+dr }));
  }
  // Axial conversion for admissible A* heuristic.
  function hexDistance(a, b){
    const aq = a.col, ar = a.row - ((a.col - (a.col & 1)) >> 1);
    const bq = b.col, br = b.row - ((b.col - (b.col & 1)) >> 1);
    const dq = aq - bq, dr = ar - br;
    return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
  }
  // Both clients use flat-top odd-q A*. The host supplies bounds and an
  // edge policy, including whether a destination is a legal landing.
  function findPath(start, goal, {inGrid, canStep, maxIter=10000}){
    if (!start || !goal || !inGrid(start.col,start.row) || !inGrid(goal.col,goal.row)) return null;
    const startKey = `${start.col}-${start.row}`;
    const goalKey  = `${goal.col}-${goal.row}`;
    if (startKey === goalKey) return [{ col:start.col, row:start.row }];
    const open = new Map();   // key → node {col,row,f}
    const closed = new Set();
    const came = new Map();
    const gScore = new Map();
    open.set(startKey, { col:start.col, row:start.row, f: hexDistance(start, goal) });
    gScore.set(startKey, 0);
    let iter = 0;
    while (open.size && iter++ < maxIter){
      // Pick node with lowest f (linear scan — trivially fast for this grid).
      let bestKey = null, bestNode = null, bestF = Infinity;
      for (const [k, v] of open){
        if (v.f < bestF){ bestF = v.f; bestKey = k; bestNode = v; }
      }
      if (bestKey === goalKey){
        const path = [];
        let k = bestKey;
        while (k){
          const [c, r] = k.split('-').map(Number);
          path.unshift({ col:c, row:r });
          k = came.get(k);
        }
        return path;
      }
      open.delete(bestKey);
      closed.add(bestKey);
      for (const nb of hexNeighbors(bestNode.col, bestNode.row)){
        if (!inGrid(nb.col, nb.row)) continue;
        const nbKey = `${nb.col}-${nb.row}`;
        if (closed.has(nbKey)) continue;
        if (!canStep(bestNode, nb, nbKey === goalKey, bestKey === startKey)) continue;
        const tentativeG = (gScore.get(bestKey) || 0) + 1;
        if (tentativeG < (gScore.get(nbKey) ?? Infinity)){
          came.set(nbKey, bestKey);
          gScore.set(nbKey, tentativeG);
          const f = tentativeG + hexDistance(nb, goal);
          open.set(nbKey, { col:nb.col, row:nb.row, f });
        }
      }
    }
    return null;
  }


  // Signed current from GCCPaths.edgeRiverCurrentMph, expressed per 8 hours.
  function currentMiles(info){
    return Number.isFinite(info?.mph) ? info.mph * 8 : 0;
  }

  // Two adjacent river hexes may be opposite sides of a bend. Only a
  // mapped connection joins them. Crossings with zero current still count.
  function riverGap(a,b,waterAt,riverAt){
    if (!riverAt) return false;
    const channel = h => ['river','stream'].includes(waterAt(h.col,h.row));
    return channel(b) && channel(a) && !riverAt(a.col,a.row,b.col,b.row);
  }

  // Both the MMO preview and its execution timeline must price the same
  // hex. A land-side port inherits the approach water, or the first water
  // beyond it when departing a chain of ports. Keep the planner's 1 mi/day
  // minimum for opposed currents. A voyage day can instead make no progress.
  function shipStep(route, index, vessel, waterAt, riverAt){
    const a = route[index-1], b = route[index];
    if (riverGap(a,b,waterAt,riverAt)) return { water:null, base:null, delta:0, miles:null };
    const classify = h => waterAt(h.col, h.row);
    let water = classify(b);
    if (water === 'port'){
      water = classify(a);
      for (let j=index+1; (!water || water === 'port') && j<route.length; j++) water = classify(route[j]);
      if (!water || water === 'port') water = 'lake';
    }
    const base = shipMilesPerDay(vessel, water, 'auto');
    const river = base && (water === 'river' || water === 'stream')
      ? riverAt?.(a.col, a.row, b.col, b.row) : null;
    const delta = currentMiles(river);
    return { water, base, delta, riverName:river?.riverName, miles:base == null ? null : Math.max(1, base + delta) };
  }

  function shipRoute(start, goal, vessel, {inGrid, waterAt, riverAt, maxIter}){
    if (!SHIP_VESSELS[vessel]) return null;
    return findPath(start, goal, {inGrid, maxIter, canStep(a,b,atGoal){
      if (riverGap(a,b,waterAt,riverAt)) return false;
      const water = waterAt(b.col,b.row);
      // The planner prices land-side endpoints using adjacent water.
      return atGoal || water === 'port' || !!shipDefaultPropulsion(vessel, water);
    }});
  }

  function voyageRoute(start, goal, {inGrid, isWater, riverEdge, maxIter}){
    return findPath(start, goal, {inGrid, maxIter, canStep(a,b,atGoal,fromStart){
      return isWater(b.col,b.row) || riverEdge(a,b) ||
        (atGoal && (!fromStart || isWater(a.col,a.row)));
    }});
  }

  const REPAIR_GP_PER_HULL = 100;
  function estimateRepairCost(damage=0, vessel){
    const rate = Number(vessel?.settlement?.repairGpPerHull || REPAIR_GP_PER_HULL);
    return Math.max(0, Math.round(Number(damage || 0) * rate));
  }

  // RAW: each full 10% of hull damage slows the ship 10%; at 75% damage
  // she is dead in the water. Quality speed multiplier and a broken mast
  // (sail halved) stack in. Returns the combined daily-speed multiplier.
  function shipConditionMods(v){
    if (!v) return { multiplier:1, deadInWater:false, note:'' };
    const bits = [];
    let mult = 1;
    const q = SHIP_QUALITY[v.quality] || SHIP_QUALITY.average;
    if (q.speedMult !== 1){
      mult *= q.speedMult;
      bits.push(`${q.label.toLowerCase()} ${q.speedMult > 1 ? '+' : ''}${Math.round((q.speedMult - 1) * 100)}%`);
    }
    if (v.brokenMast){ mult *= 0.5; bits.push('broken mast −50%'); }
    const dmgPct = v.hullMax ? Math.max(0, 1 - Number(v.hullCurrent || 0) / Number(v.hullMax)) : 0;
    if (dmgPct >= 0.75) return { multiplier:0, deadInWater:true, note:'Dead in the water.', dmgPct };
    if (v.shipId!=='sloop' && v.crewRequired && v.crewAboard < v.crewRequired){
      mult *= v.crewAboard * 2 < v.crewRequired ? 0 : 2/3;
      bits.push(mult ? 'skeleton crew' : 'insufficient crew');
    }
    const steps = v.hullMax ? Math.floor(10 * Math.max(0, v.hullMax - v.hullCurrent) / v.hullMax) : 0;
    if (steps > 0){ mult *= (1 - steps / 10); bits.push(`hull damage −${steps * 10}%`); }
    return { multiplier:mult, deadInWater:false, note: bits.length ? `(${bits.join(', ')})` : '', dmgPct };
  }

  function loseCrew(v, count, events, reason){
    const lost = v.crewRequired ? Math.min(count, v.crewAboard) : count;
    if (!lost) return;
    if (v.crewRequired) v.crewAboard -= lost;
    v.crewLost = (v.crewLost || 0) + lost;
    events.push({ type:'crew', text:`${reason} — ${lost} crew lost.` });
  }

  function checkLoss(v, events, capsize=false){
    if (!capsize && !v.shipSank && v.hullCurrent > 0) return false;
    if (!v.shipSank && !v.recovery){
      const b=v.pendingEncounter?.naval;
      v.recovery={phase:'setup',capsize,heroes:b?.heroes||[],hands:b?.units?.[0]?.crew??null};
    }
    if (!v.shipSank&&!capsize) events.push({ type:'damage', text:'Hull destroyed. Abandon ship! Open survivor recovery.' });
    v.shipSank = v.finished = true;
    v.hullCurrent = 0;
    v._forceUnderwayLocation = false;
    v.arrivalDate = '';
    v.portCall = null;
    v.pendingEncounter = null;
    return true;
  }

  function resolveBattle(v, outcome, damage=0, losses=0){
    if (!v?.pendingEncounter || (v.pendingEncounter.phase && v.pendingEncounter.phase!=='battle') || !['Won','Escaped','Surrendered','Ship lost'].includes(outcome)) return false;
    if (![damage,losses].every(n => Number.isSafeInteger(n) && n >= 0) ||
        (v.crewRequired && losses > v.crewAboard)) return false;
    const events = [];
    events.push({ type:'encounter', text:`${v.pendingEncounter.name} — ${outcome}. Hull damage: ${damage}.` });
    loseCrew(v, losses, events, 'Battle');
    v.hullCurrent = Math.max(0, v.hullCurrent - damage);
    v.hullDamageTaken = (v.hullDamageTaken || 0) + damage;
    if (outcome === 'Ship lost') v.hullCurrent = 0;
    const repair = !checkLoss(v, events) && damage ? { hullDamage:damage, memo:'Repair battle damage' } : null;
    v.pendingEncounter = null;
    return { events, repair };
  }

  // A separate random source per instance lets replays and test runs share
  // the production rules without changing the caller's global Math.random.
  function createRules(random = () => Math.random()){
    const rollD = sides => 1 + Math.floor(random() * sides);
    const rollDN = (n,sides) => { let total=0; while(n-- > 0) total += rollD(sides); return total; };
    // One pass over the Wind Damage Table for each selected watch.
    // Rolls capsize first (and stops there); mast and beams
    // set persistent flags cleared by posting their Voyage Ledger repair
    // item; torn rigging is d6 hull with spares bent on by morning.
    function rollWindDamage(repairs, v, hazardLevel, dateStr, events){
      const exp = WIND_EXPOSURE[v.windExposure] || WIND_EXPOSURE.reduced;
      for (let i = 0; i < exp.rolls && !v.shipSank; i++) rollWindDamageOnce(repairs, v, hazardLevel, dateStr, events, exp.scale);
    }
    function rollWindDamageOnce(repairs, v, hazardLevel, dateStr, events, scale){
      const row = WIND_DAMAGE_TABLE[hazardLevel];
      if (!row) return;
      const q = SHIP_QUALITY[v.quality] || SHIP_QUALITY.average;
      const pilot=root.GCCOfficers?.duty(v)?.pilot;
      const pct = key => {
        let base = row[key];
        if (key === 'capsize' && q.capsizeOverride && q.capsizeOverride[hazardLevel] != null) base = q.capsizeOverride[hazardLevel];
        else base = Math.max(0, base + q.windDmgMod);
        if(key==='capsize'&&pilot){
          const reduced=Math.max(0,base-10);
          events.push({type:'officer',text:pilot.name+' · Piloting reduces capsize risk from '+base+'% to '+reduced+'% before exposure.'});
          base=reduced;
        }
        return base * scale;
      };
      const hit = key => (random() * 100) < pct(key);
      if (hit('capsize')){
        checkLoss(v,events,true);
        events.push({ type:'damage', text:`☠ The ship CAPSIZES in the ${hazardLevel}! She goes down at once — all hands Save vs. Death or be trapped in the wreck.` });
        return;
      }
      if (hit('mast') && !v.brokenMast){
        v.brokenMast = true;
        repairs.push({
          category:'repair', direction:'expense', amountGp:300, hullDamage:0,
          restoreHullAllowed:false, eventType:'broken_mast',
          memo:`Step a new mast — snapped in the ${hazardLevel} on ${dateStr}.`,
          day:v.dayNumber, date:dateStr, meta:{ brokenMast:true, hazardLevel }
        });
        events.push({ type:'damage', text:'CRACK — the mast snaps! Sailing speed halved until a new mast is stepped in port (see Voyage Ledger).' });
      }
      if (hit('beams') && !v.leaking){
        v.leaking = true;
        repairs.push({
          category:'repair', direction:'expense', amountGp:200, hullDamage:0,
          restoreHullAllowed:false, eventType:'sprung_beams',
          memo:`Refit beams sprung in the ${hazardLevel} on ${dateStr}.`,
          day:v.dayNumber, date:dateStr, meta:{ leaking:true, hazardLevel }
        });
        events.push({ type:'damage', text:'Beams spring below the waterline — she is LEAKING (1 hull HP/day until repaired in port; see Voyage Ledger).' });
      }
      if (hit('sail')){
        const dmg = rollD(6);
        v.hullCurrent -= dmg;
        v.hullDamageTaken = Number(v.hullDamageTaken || 0) + dmg;
        const repairGp = estimateRepairCost(dmg, v);
        repairs.push({
          category:'repair', direction:'expense', amountGp:repairGp, hullDamage:dmg,
          eventType:'torn_rigging',
          memo:`Repair rigging torn away in the ${hazardLevel} on ${dateStr}.`,
          day:v.dayNumber, date:dateStr, meta:{ tornSail:true, hazardLevel }
        });
        events.push({ type:'damage', text:`Sails and rigging tear away — hull −${dmg} HP. The crew bends on spares by morning.` });
      }
      if (!checkLoss(v, events) && hit('overboard')){
        loseCrew(v, 1, events, 'Man overboard!');
      }
    }

    // Seafaring optional wind rule (non-hazard wind): no sail under 5 mph,
    // −1" (4 mi/day) per 10 mph under 20, +2" (8 mi/day) per 10 mph over 30.
    // Gale/storm/hurricane days keep the weather module's force multipliers.
    function passageSpeed(base,weather,duty,wetRoll){
      // The DMG maximum assumes a strong breeze. Keep the same wet-sail roll
      // when crossing a hex, and apply the passage allowance only once.
      const fast=duty && weather.wind?.forceKey==='strong' && !weather.voyageEffects?.hazardLevel;
      const result=calculateSailingSpeed(fast?Math.round(duty.limit*.85):base,weather,wetRoll);
      if(fast)result.note='Strong breeze · 7 mph before passage allowance. '+result.note;
      return result;
    }
    function calculateSailingSpeed(baseSpeed, weather, wetRoll){
      const w = Number(weather?.wind?.speed || 0);
      const fx = weather?.voyageEffects;
      const hasPrecipMult = fx && Number.isFinite(fx.precipMultiplier);
      if (fx && Number.isFinite(fx.movementMultiplier) && (fx.hazardLevel || !hasPrecipMult)){
        const mult = fx.movementMultiplier;
        const bonus = Number(fx.bonusMiles || 0);
        const speed = Math.max(0, Math.round((baseSpeed * mult) + bonus));
        const force = weather.wind?.force || 'Wind';
        const bits = [`${force} (${w} mph).`];
        if (mult === 0) bits.push('No planned-course progress.');
        else if (mult !== 1) bits.push(`${Math.round(mult * 100)}% planned-course progress.`);
        else bits.push('Normal planned-course progress.');
        if (fx.speedNote) bits.push(fx.speedNote);
        return { speed, note:bits.join(' '), becalmed:mult === 0 };
      }

      const precipKey = String(weather?.precipitation?.key || '').toLowerCase();
      const precipType = weather?.precipitation?.type || '';
      if (w < 5 || precipKey === 'becalmed') return { speed:0, note:`Becalmed — wind too light (${w} mph).`, becalmed:true };
      let speed = baseSpeed, note = '';
      if (w < 20){
        const penalty = Math.floor((20-w)/10)*4;
        speed = Math.max(1, baseSpeed-penalty);
        note = penalty ? `Light winds (${w} mph). −${penalty} mi/day.` : `Moderate winds (${w} mph).`;
      } else if (w <= 30){
        note = `Good sailing winds (${w} mph).`;
      } else {
        const bonus = Math.floor((w-30)/10)*8;
        speed += bonus;
        note = `Strong winds (${w} mph). +${bonus} mi/day.`;
      }
      const pm = hasPrecipMult ? fx.precipMultiplier : 1;
      if (pm !== 1){
        speed = Math.max(1, Math.round(speed * pm));
        note += ` ${precipType} — ${Math.round(pm * 100)}% speed.`;
      }
      let wetPct=0;
      const wet = ['rain','rain-storm','squall','drizzle','rainstorm-light','rainstorm-heavy','hailstorm'];
      if (wet.includes(precipKey) || ['Rain','Rain Storm'].includes(precipType)){
        wetPct = wetRoll ?? (Math.floor(random()*6)+5);
        const bonus = Math.floor(speed*wetPct/100);
        speed += bonus;
        if (bonus) note += ` Wet sails +${bonus} mi.`;
      }
      return { speed, note, becalmed:false, wetPct };
    }
    // DMG p.47/Seafaring: encounters occur 1-in-20 per check. Salt water gets
    // two checks/day in coastal/shallow water, one in deep water; fresh water
    // (lake, river) gets three checks/day. Approximated as a single d20 per day against a
    // per-check-count threshold.
      const ENC = {
        coastal:[
          { n:'Pirate vessel (1d4+1 ships)', h:true }, { n:'Merchant convoy (2d6 ships)' },
          { n:'Fishing fleet' }, { n:'Naval patrol' }, { n:'Sea serpent', h:true },
          { n:'Giant shark', h:true }, { n:'Stranded sailors' }, { n:'Wreck (salvageable)' },
          { n:'Storm-damaged vessel needing aid' }, { n:'Smugglers' },
        ],
        openWater:[
          { n:'Pirate squadron', h:true }, { n:'Merchant vessel' }, { n:'Sea dragon', h:true },
          { n:'School of sea horses' }, { n:'Giant squid', h:true }, { n:'Whale pod' },
          { n:'Floating wreckage' }, { n:'Ghost ship', h:true }, { n:'Sea elves' },
          { n:'Merfolk delegation' },
        ],
        lake:[
          { n:'Fishermen' }, { n:'River traders' }, { n:'Lake monster', h:true },
          { n:'Bandit raft', h:true }, { n:'Elvish vessel' }, { n:'Dwarven barge' },
          { n:'Sunken ruins visible' }, { n:'Fog bank (navigation hazard)' },
          { n:'Water weird', h:true }, { n:'Lake hermit' },
        ],
        river:[
          { n:'River pirates', h:true }, { n:'Ferry barge' }, { n:'Crocodiles', h:true },
          { n:'Giant catfish' }, { n:'Bandits on shore', h:true }, { n:'Sunken barge (obstacle)' },
          { n:'River toll collectors' }, { n:'Nixies' }, { n:'River troll', h:true },
          { n:'Log jam' },
        ],
      };
    function encounters(water,travel){
      const list=(ENC[water]||ENC.coastal).map(item=>item.n);
      const tables=root.GCCVoyageEncounters;
      return tables?[...new Set([...tables.choices(tables.context(water,travel)),...list])]:list;
    }
    function checkEncounter(waterType, weather,perWatch,selection){
      const thresholds = { coastal:2, openWater:1, lake:3, river:3 };
      const threshold = perWatch ?? (thresholds[waterType] || 2);
      if (!selection && rollD(20) > threshold) return null;
      const list = ENC[waterType] || ENC.coastal;
      const enc = selection?.info?selection:selection?list.find(item=>item.n===selection):list[Math.floor(random()*list.length)];
      if(!enc)throw Error('Choose an encounter for this water type.');
      // RAW encounter range: surface vessels are first spotted at maximum
      // visibility (crow's nest: clear 9 mi, cloudy 3, gale 2, hurricane 1,
      // fog 1 or less, heavy fog ¼ mi) — hours of sea room, which is what
      // makes evasion meaningful. Only creatures that can approach submerged
      // appear close: 6d4" = 60–240 yds. (Was a flat d6×10 yds — boarding
      // range — for everything.)
      const vessel = enc.regional || /pirate|vessel|squadron|ship|smuggler|bandit|patrol|raft|convoy|fleet|traders|barge|ferry|fishermen/i.test(enc.n);
      let distance;
      if (vessel || (perWatch && /stranded|sailors|toll|hermit|wreck/i.test(enc.n))){
        const w = Number(weather?.wind?.speed || 0);
        const p = String(weather?.precipitation?.key || '');
        const maxVis = p === 'heavy-fog' ? 0.25
          : (p === 'fog' || w >= 73) ? 1
          : (w >= 32) ? 2
          : String(weather?.sky || '').toLowerCase().includes('clear') ? 9
          : 3;
        distance = maxVis <= 0.25 ? `${rollDN(2,4)*50} yds`
          : `${Math.max(1, rollD(Math.round(maxVis)))} mi`;
      } else {
        distance = `${rollDN(6,4)*10} yds`;
      }
      return { name:enc.n, hostile:!!enc.h, distance, vessel, ...(enc.info?{greyhawk:enc.info}:{}) };
    }

    // Seafaring evasion table (abridged): base 80%, open water −50%,
    // gale +20%, storm +30%, fog +50%; damaged ship −hull-damage%.
    function evasionChance(waterType, weather, v, penalty = 0){
      let chance = 80;
      if (waterType === 'openWater') chance -= 50;
      const w = Number(weather?.wind?.speed || 0);
      const p = String(weather?.precipitation?.key || '');
      if (p === 'fog' || p === 'heavy-fog') chance += 50;
      else if (w >= 55) chance += 30;
      else if (w >= 32) chance += 20;
      const dmgPct = v?.hullMax ? Math.round((1 - v.hullCurrent / v.hullMax) * 100) : 0;
      chance -= Math.max(0, dmgPct);
      chance -= Math.max(0, penalty);
      return Math.max(5, Math.min(95, chance));
    }
    function rollEvasion(waterType, weather, v, penalty = 0){
      const chance=evasionChance(waterType,weather,v,penalty);
      const roll = rollD(100);
      return { success: roll <= chance, roll, chance };
    }

    // Campaign contacts use independent watches. Pause at the first actionable
    // sighting. The standalone simulator keeps its original encounter dialog.
    function watch(waterType,weather,events=[],selection,travel){
      const tables=root.GCCVoyageEncounters;
      const ctx=tables?.context(waterType,travel);
      const count={lake:3,river:3,coastal:2,openWater:1}[waterType]||2;
      for(let i=1;i<=count;i++){
        const roll=selection?null:rollD(20);
        const hit=selection||roll===1;
        events.push({type:'watch',watch:i,checks:count,roll,waterType,area:ctx?.area||'',
          text:(selection?'GM selection':`Watch ${i}/${count} · d20 ${roll}`)+(hit?' · encounter':' · clear')});
        if(!hit)continue;
        const table=ENC[waterType]||ENC.coastal;
        const choice=ctx?tables.pick(ctx,table,selection,rollD):selection||table[Math.floor(random()*table.length)].n;
        if(ctx)events.push({type:'table',text:choice.info.trace});
        const contact=checkEncounter(waterType,weather,1,choice);
        if(contact)return {...contact,watch:i,checks:count,forced:!!selection};
      }
      return null;
    }

    // V9 campaign conventions. A hostile table entry keeps its intent. Other
    // parties react on 2d6. The GM handles any negotiations and actual combat.
    // Campaign event costs are fractions of the remaining sailing day.
    function eventKind(name){
      if(/fog bank|sunken barge|log jam/i.test(name))return 'obstruction';
      if(/wreck|sunken ruins/i.test(name))return 'discovery';
      if(/stranded sailors|needing aid/i.test(name))return 'rescue';
      return '';
    }
    function sighting(enc,v,waterType,speedInfo){
      const kind=eventKind(enc.name);
      const helm=root.GCCOfficers?.helm(v);
      if(kind)return {...enc,kind,day:v.dayNumber,date:v.currentDate,waterType,phase:'event',
        hex:v.lastWeather?.hex||'',speedInfo:{...speedInfo},turn:0,
        pilotName:helm?.bonus?helm.name:null,target:Math.min(helm?.bonus?20:19,Math.max(1,helm?.target??(Number(v.navSkill||12)+Number(v.crewMod||0))))};
      const vessel=enc.vessel&&!/on shore/i.test(enc.name);
      const people=vessel||/elves|merfolk|hermit|sailors|toll|nixie|bandits|triton|merman|locathah|sahuagin/i.test(enc.name);
      const reaction=rollDN(2,6);
      const hostile=enc.hostile || (reaction<=3 && !/stranded|needing aid/i.test(enc.name));
      const attitude=hostile?'Hostile':reaction>=10?'Friendly':reaction<=6?'Wary':'Neutral';
      const count=enc.greyhawk?.ships||(enc.name.includes('1d4+1')?rollD(4)+1:enc.name.includes('2d6')?rollDN(2,6):null);
      const name=enc.name.replace(/ \(.*ships\)$/,'')+(count?' · '+count+(enc.greyhawk?.ships?'':' ships'):'');
      const range=parseFloat(enc.distance)*(enc.distance.endsWith('mi')?1760:1);
      return {...enc,name,vessel,people,reaction,attitude,hostile,count,range,day:v.dayNumber,
        date:v.currentDate,waterType,phase:'sighted',turn:0,speedInfo:{...speedInfo},
        hex:v.lastWeather?.hex||'',hailed:false,driven:false};
    }

    function contactRange(c){
      return c.range>=1760 ? Number((c.range/1760).toFixed(1))+' mi' : Math.round(c.range).toLocaleString('en-US')+' yd';
    }
    function contactOptions(v){
      const c=v.pendingEncounter;
      if(!c?.phase || c.phase==='battle'||v.shipSank)return [];
      if(c.phase==='event'){
        if(c.kind==='obstruction')return [['detour','Take care · lose ½ day'],['pilot','Pilot through · '+c.target*5+'%']];
        if(c.kind==='rescue')return [['aid','Give aid · lose ½ day'],['ignore','Sail past']];
        const options=[['mark','Chart site · lose ¼ day'],['ignore','Sail past']];
        if(v.stores&&v.crewAboard>0&&/wreck/i.test(c.name))options.unshift(['salvage','Recover supplies · lose ½ day']);
        return options;
      }
      const actions=[];
      if(c.people && !c.hailed)actions.push(['hail',c.range>300?'Signal':'Hail']);
      if(c.hostile){
        if(c.speedInfo.speed>0){
          const odds=evasionChance(c.waterType,v.lastWeather,v,c.driven?20:0);
          actions.push(['evade',(c.phase==='pursued'?'Keep fleeing':'Evade')+' · '+odds+'%']);
        }
        if(!c.driven)actions.push(['deter','Drive off · '+(c.vessel?50:75)+'%']);
        actions.push(['fight','Stand & fight']);
      }else{
        if(c.phase!=='alongside')actions.push(['pass',c.phase==='chasing'?'Break off':'Pass by']);
        if(c.phase!=='alongside' && c.speedInfo.speed>0 && c.turn<3)
          actions.push(['pursue',c.phase==='chasing'?'Keep pursuing':'Approach']);
        if(c.phase==='alongside')actions.push(['part','Part peacefully'],['fight','Engage']);
      }
      return actions;
    }

    // A chase costs one tenth of the sailing day per exchange. Sighting
    // range grants sea room. At most three exchanges before contact or escape.
    function respond(v,action,context={}){
      const old=v.pendingEncounter;
      if(!contactOptions(v).some(([id])=>id===action))return null;
      const c={...old},events=[];
      const note=text=>events.push({type:'encounter',text});
      if(c.phase==='event'){
        let time=1;
        const site=c.name+(c.hex?' at '+c.hex:'');
        if(action==='pilot'){
          const roll=rollD(20);
          time=roll<=c.target?1:0;
          note((c.pilotName?c.pilotName+' · ':'')+site+' · Piloting d20 '+roll+' vs '+c.target+'. '+(time?'Clear passage.':'No progress today.'));
        }else if(action==='ignore')note('Sailed past '+site+'.');
        else if(action==='detour'){time=.5;note('Cautious passage through '+site+' took half the day.');}
        else if(action==='mark'){time=.75;note('Charted '+site+' in the ship’s log. Survey took a quarter day.');}
        else if(action==='aid'){time=.5;note('Spent half a day giving aid · '+site+'.');}
        else if(action==='salvage'){
          time=.5;
          v.stores={...v.stores,rations:v.stores.rations+v.crewAboard};
          note('Spent half a day salvaging '+site+'. Recovered '+v.crewAboard+' rations.');
        }
        v.pendingEncounter=null;
        return finishPassage(v,{...context,events,weather:v.lastWeather,waterType:c.waterType,
          speedInfo:{...c.speedInfo,held:!time||!!c.speedInfo.held,dayFraction:time}});
      }
      const range=()=>contactRange(c);
      let clear=false;
      if(action==='pass'||action==='part'){
        clear=true;
        note(action==='part'?'Talks concluded. Both parties depart.':c.phase==='chasing'?'Pursuit abandoned.':'Passed without incident.');
      }else if(action==='fight'){
        c.phase='battle';
      }else if(action==='hail'){
        c.hailed=true;
        const roll=rollDN(2,6);
        note((c.range>300?'Signals':'Hail')+' · 2d6 = '+roll+'.');
        if(c.hostile && roll>=10){
          c.hostile=false;c.attitude='Wary';c.phase='truce';
          note('They agree to a truce and offer to parley.');
        }else if(c.hostile){
          note('They refuse terms and threaten to attack.');
        }else if(roll<=3){
          c.hostile=true;c.attitude='Hostile';c.phase='sighted';
          note('They answer with threats and move to attack.');
        }else if(c.attitude==='Wary'&&roll<7){
          c.phase='sighted';note('They refuse contact and turn away.');
        }else{
          c.phase='alongside';c.range=Math.min(100,c.range);
          note('They agree to talk. Resolve any terms at the table.');
        }
      }else if(action==='deter'){
        c.driven=true;
        const target=c.vessel?50:75,roll=rollD(100);
        clear=roll<=target;
        note('Drive off · '+roll+' vs '+target+'% · '+(clear?'they withdraw.':'they press the attack. Evasion −20.'));
        if(!clear && !c.speedInfo.speed)c.phase='battle';
      }else{
        c.turn++;
        if(action==='evade'){
          const ev=rollEvasion(c.waterType,v.lastWeather,v,c.driven?20:0);
          clear=ev.success;
          note('Evasion · '+ev.roll+' vs '+ev.chance+'% · '+(clear?'escaped.':'they give chase.'));
          if(!clear){
            c.range=Math.max(0,c.range-1760*rollD(3));
            c.phase=c.range<=100||c.turn>=3?'battle':'pursued';
            if(c.phase==='pursued')note('Pursuit · '+range()+' remaining.');
          }
        }else{
          const gain=Math.round(1760*c.speedInfo.speed/10*rollD(6)/6);
          c.range=Math.max(0,c.range-gain);
          if(c.range<=100){
            c.phase='alongside';
            note(c.people?'You close within hailing distance. Resolve any exchange at the table.':'The creatures are close enough to observe.');
          }else if(c.turn>=3){
            note('They slip away.');clear=true;
          }else{
            c.phase='chasing';
            note('Closing · '+range()+' remaining.');
          }
        }
      }
      const speedInfo={speed:0,held:true,note:'Contact pending.'};
      if(clear){
        const speed={...c.speedInfo};
        if(c.turn){
          speed.speed=Math.round(speed.speed*(10-c.turn)/10);
          speed.note+=' Chase cost '+c.turn*10+'% of the sailing day.';
        }
        v.pendingEncounter=null;
        return finishPassage(v,{...context,speedInfo:speed,events,weather:v.lastWeather,waterType:c.waterType});
      }
      if(c.phase==='battle'){
        note(c.name+' — battle joined. Record the result before sailing.');
        speedInfo.note='Engaged — no progress.';
      }
      v.pendingEncounter=c;
      return {speedInfo,events,miles:0,arrival:null};
    }

    function applyEncounterDamage(repairs, enc, v, dateStr, waterType, ev, events){
      const crewLoss = rollD(3)-1, hullDmg = rollD(4);
      v.hullCurrent -= hullDmg;
      v.hullDamageTaken = Number(v.hullDamageTaken || 0) + hullDmg;
      const repairGp = estimateRepairCost(hullDmg, v);
      repairs.push({
        category:'repair',
        direction:'expense',
        amountGp:repairGp,
        hullDamage:hullDmg,
        eventType:'encounter_damage',
        memo:`Repair ${hullDmg} hull HP after ${enc.name} on ${dateStr}.`,
        day:v.dayNumber,
        date:dateStr,
        meta:{ encounter:enc.name, encounterDistance:enc.distance, waterType, evasionRoll:ev?.roll, evasionChance:ev?.chance }
      });
      loseCrew(v, crewLoss, events, enc.name);
      events.push({ type:'encounter', text:`${enc.name} — evasion failed (${ev.roll} > ${ev.chance}%). Hull −${hullDmg} HP. Pending repair estimate: ${repairGp} gp.` });
    }

    function rollNavigationCheck(navSkill, crewMod, weather, waterType){
      const mustCheck = waterType === 'openWater' || Number(weather?.voyageEffects?.navigationPenalty || 0) > 0;
      if (!mustCheck) return null;
      const roll = rollD(20);
      const hazardMod = Number(weather?.voyageEffects?.navigationPenalty || 0)
        || (weather.wind.speed>=50 ? 5 : weather.wind.speed>=30 ? 2 : 0);
      const target = navSkill + crewMod - hazardMod;
      if (roll <= target) return null;
      const lostPct = Math.min(50, (roll-target)*5);
      return { failed:true, roll, target, lostPct, hazardMod };
    }
    function assessFogHazard(weather){
      const p = weather?.precipitation?.key || weather?.precipitation?.type || '';
      const sky = String(weather?.sky || '').toLowerCase();
      if (sky.includes('fog') || p === 'fog' || p === 'heavy-fog')
        return { type:'Minor', mod:p === 'heavy-fog' ? 4 : 3, desc:p === 'heavy-fog' ? 'Heavy Fog' : 'Fog' };
      return null;
    }

    function sailSkillOf(v){
      const n = Number(v.sailSkill);
      return Number.isFinite(n) && n > 0 ? n : Number(v.navSkill || 12);
    }
    function applyStormHull(repairs, v, dmg, desc, dateStr, weather, waterType){
      v.hullCurrent -= dmg;
      v.hullDamageTaken = Number(v.hullDamageTaken || 0) + dmg;
      const repairGp = estimateRepairCost(dmg, v);
      repairs.push({
        category:'repair', direction:'expense', amountGp:repairGp, hullDamage:dmg,
        eventType:'weather_damage',
        memo:`Repair ${dmg} hull HP after ${desc} on ${dateStr}.`,
        day:v.dayNumber, date:dateStr,
        meta:{ weatherHazard:desc, windForce:weather.wind?.force || '', windSpeed:weather.wind?.speed || 0, waterType }
      });
      return repairGp;
    }

    // Seafaring Storm: d6 Force; Ship Sailing −1 at Force 5, −2 at Force 6;
    // failure costs 1 hull (hurricane: storm damage doubled). Drift d10×10 mi
    // every storm day. Gales: Wind Damage Table only. Waterspout: 5% strike.
    function resolveHazardDay(repairs, v, weather, dateStr, events, waterType){
      const lvl = weather?.voyageEffects?.hazardLevel;
      const p = String(weather?.precipitation?.key || '');
      const sailor=root.GCCOfficers?.duty(v)?.sailor;
      const skill = sailor?root.GCCOfficers.score(sailor,'sailing'):sailSkillOf(v);
      if(sailor&&(p==='waterspout'||lvl==='storm'||lvl==='hurricane'))
        events.push({type:'officer',text:sailor.name+' · Ship Sailing INT '+sailor.int+' +1 = '+skill});

      if (p === 'waterspout'){
        if (rollD(100) <= 5){
          let total = 0;
          const rolls = [];
          for (let i = 0; i < 4; i++){
            const r = rollD(20);
            rolls.push(r);
            if (r > skill) total += 2;
          }
          events.push({ type:'damage', text:`A waterspout strikes the ship! Ship Sailing ${rolls.join(', ')} vs ${skill}. Everyone on deck takes 3d6 damage and is flung 1d10" away.` });
          if (total > 0){
            const gp = applyStormHull(repairs, v, total, 'Waterspout', dateStr, weather, waterType);
            events.push({ type:'damage', text:`Waterspout damage: hull −${total} HP (${v.hullCurrent}/${v.hullMax}). Pending repair estimate: ${gp} gp.` });
          }
        } else {
          events.push({ type:'weather', text:'A waterspout dances across the water but misses the ship.' });
        }
      }

      if (checkLoss(v, events) || !lvl) return null;
      if (lvl === 'storm' || lvl === 'hurricane'){
        const force = rollD(6);
        const pen = force === 6 ? 2 : force === 5 ? 1 : 0;
        const maintenance=v.roster?.enabled?2*Math.floor((v.unservicedMiles||0)/1000):0;
        const target = skill - pen - maintenance;
        if(maintenance)events.push({type:'officer',text:'Maintenance overdue · Ship Sailing −'+maintenance});
        const roll = rollD(20);
        const desc = lvl === 'hurricane' ? 'Hurricane' : 'Storm';
        if (roll > target){
          const dmg = lvl === 'hurricane' ? 2 : 1;
          const gp = applyStormHull(repairs, v, dmg, desc, dateStr, weather, waterType);
          events.push({ type:'damage', text:`${desc} (Force ${force})! Ship Sailing failed (${roll} > ${target}). Hull −${dmg} HP (${v.hullCurrent}/${v.hullMax}). Pending repair estimate: ${gp} gp.` });
        } else {
          events.push({ type:'weather', text:`${desc} (Force ${force}): the captain sails her through (${roll} ≤ ${target}).` });
        }
        if (checkLoss(v, events)) return lvl;
        const drift = Number(weather?.voyageEffects?.stormDriftMiles || 0);
        if (drift > 0){
          const setback = Math.min(v.milesOnLeg, drift);
          v.milesOnLeg -= setback;
          v.distanceCovered = Math.max(0, v.distanceCovered - setback);
          events.push({ type:'navigation', text:`Blown ${drift} mi off course by the ${desc.toLowerCase()}.` });
        }
      } else if (lvl === 'gale'){
        events.push({ type:'weather', text:'Gale force winds — all hands to the rigging.' });
      }
      rollWindDamage(repairs, v, lvl, dateStr, events);
      return lvl;
    }
    function beginPortCall(v, port, opts = {}, appr = {loads:0, valueGp:0}){
      const hull = Number(v.hullMax || 0);
      const berthAvailable = rollD(100) <= 80;
      const largeShip = hull >= 20;
      v.portCall = {
        port, day: v.dayNumber, date: v.currentDate,
        final: !!opts.final, departed: false,
        fees: {
          entrance: rollD(10) + 10,
          berthAvailable,
          moorage: berthAvailable ? hull : 5,
          moorageNote: berthAvailable ? `berth, 1 gp/hull/day (${hull} gp)` : 'no berth — at anchor, 5 gp/day',
          pilot: largeShip ? hull : 0,
          queued: false
        },
        customs: {
          state: appr.loads > 0 ? 'due' : 'none',   // due|none|declared|waived|caught
          apprGp: appr.valueGp, loads: appr.loads,
          ratePct: rollDN(2,10)
        }
      };
    }
    function currentLegRiverModifier(v, riverAt){
      if (!riverAt) return null;
      const leg = v.legs[v.currentLegIdx];
      if (!leg || leg.waterType !== 'river') return null;
      if (!leg.path || leg.path.length < 2) return null;
      // Use the next edge at the current position along the leg.
      const progress = leg.distance > 0 ? v.milesOnLeg / leg.distance : 0;
      const idx = Math.min(leg.path.length - 2, Math.max(0, Math.floor(progress * (leg.path.length - 1))));
      const a = leg.path[idx];
      const b = leg.path[idx + 1];
      if (!a || !b) return null;
      const info = riverAt(a.col, a.row, b.col, b.row);
      if (!info) return null;
      return {
        miles: currentMiles(info),             // DMG: C × 8 mi/day
        direction: info.direction,
        riverName: info.riverName,
        current: info.current,
        tier: info.tier,
      };
    }
    // Resolve one day on the caller's draft. No state is retained between
    // calls. The host supplies the date and observed weather and commits
    // the returned events and repair estimates only after a successful step.
    async function sailDay(v, { weather, weatherText, riverAt, travel, appraisal, persistent=false, selection, encounterArea=travel, chooseEncounter=()=>1 }){
      if (v.finished || v.shipSank || v.pendingEncounter || v.hullCurrent <= 0 ||
          shortCrew(v)) return null;
      const leg = v.legs[v.currentLegIdx];
      if (!leg || !(leg.distance > 0) || !weather?.wind) throw new Error('Invalid sailing leg or weather');
      v.hullDamageTaken ??= 0;
      const waterType = travel?.waterType || leg.waterType || 'coastal';
      const dateStr = v.currentDate;
      const repairs = [];

      v.lastWeather = weather;
      const duty=v.shipId==='sloop'?sloopWatch(v.crewAboard):null;
      let speedInfo = passageSpeed(duty?.base ?? travel?.base ?? v.dailySail, weather,duty);
      const events = [];
      // Becalmed sail power, but the ship has oars → row instead. Only when
      // there's no active weather hazard (rowing through a gale is not a plan).
      const oar = Number(travel?.oar ?? v.dailyOar ?? 0);
      if (speedInfo.becalmed && oar > 0 && !weather?.voyageEffects?.hazardLevel){
        speedInfo = { speed:oar, note:`Becalmed — crew rows ${oar} mi/day.`, becalmed:false, rowed:true };
        events.push({ type:'weather', text:'Becalmed; the crew takes to the oars.' });
      }
      if (weatherText){
        events.push({ type:'weather', text: weatherText });
      }


      // Encounters are checked whether or not the ship makes way — a becalmed
      // ship is still on the water (DMG daily encounter checks).
      let engaged = false;
      const enc = persistent?watch(waterType,weather,events,selection,encounterArea):checkEncounter(waterType,weather);
      if (enc&&!persistent){
        if (enc.hostile){
          const choice = await chooseEncounter(enc);
          if (choice === 1){
            engaged = true;
            v.pendingEncounter = { ...enc, day:v.dayNumber, date:dateStr, waterType };
            events.push({ type:'encounter', text:`${enc.name} at ${enc.distance} — the crew beats to quarters. Resolve the battle at the table; the day is spent engaged (no progress).` });
          } else {
            let evPenalty = 0;
            let mustEvade = true;
            if (choice === 2){
              const crewed = !!enc.vessel;
              const pct = crewed ? 50 : 75;
              const roll = rollD(100);
              if (roll <= pct){
                mustEvade = false;
                events.push({ type:'encounter', text:`${enc.name} at ${enc.distance} — driven off (${roll} ≤ ${pct}%).` });
              } else {
                evPenalty = 20;
                events.push({ type:'encounter', text:`${enc.name} not deterred (${roll} > ${pct}%) — they close while the crew scrambles.` });
              }
            }
            if (mustEvade){
              const ev = rollEvasion(waterType, weather, v, evPenalty);
              if (ev.success){
                events.push({ type:'encounter', text:`${enc.name} sighted at ${enc.distance} — evaded (${ev.roll} ≤ ${ev.chance}%).` });
              } else {
                applyEncounterDamage(repairs, enc, v, dateStr, waterType, ev, events);
              }
            }
          }
        } else {
          events.push({ type:'encounter', text:`${enc.name} at ${enc.distance}.` });
        }
      }

      // Finish damage before granting movement or a port call. Zero hull is terminal.
      if (!checkLoss(v, events)) resolveHazardDay(repairs, v, weather, dateStr, events, waterType);
      if (!checkLoss(v, events)){
        const hazard = weather?.voyageEffects?.hazardLevel;
        const dice = SHIP_QUALITY[v.quality]?.hazardHullDice?.[hazard];
        if (v.leaking){
          v.hullCurrent--;
          v.hullDamageTaken++;
          events.push({ type:'damage', text:`Leaking — hull −1 HP (${v.hullCurrent}/${v.hullMax}).` });
        }
        if (dice && !checkLoss(v, events)){
          const damage = rollDN(...dice);
          v.hullCurrent -= damage;
          v.hullDamageTaken = (v.hullDamageTaken || 0) + damage;
          events.push({ type:'damage', text:`Unseaworthy hull in ${hazard} — hull −${damage} HP.` });
        }
      }
      const cond = shipConditionMods(v);
      if (checkLoss(v, events) || engaged){
        speedInfo = { speed:0, note:v.shipSank ? 'Lost at sea.' : 'Engaged — no progress.', held:true };
      } else if (cond.deadInWater){
        const fixed = Math.min(rollD(3), v.hullMax - v.hullCurrent);
        v.hullCurrent += fixed;
        events.push({ type:'damage', text:`Dead in the water — makeshift repairs (+${fixed} hull HP).` });
        speedInfo = { speed:0, note:'Makeshift repairs underway.', held:true };
      } else if (!speedInfo.becalmed && cond.multiplier !== 1){
        speedInfo = { ...speedInfo, speed:Math.round(speedInfo.speed * cond.multiplier), note:`${speedInfo.note} ${cond.note}`, held:!cond.multiplier };
      }

      if(duty){
        speedInfo.speed=Math.min(speedInfo.speed,duty.limit);
        speedInfo.note+=' '+duty.label+' · '+duty.hours+' h · '+v.crewAboard+' sailors.';
      }
      if(enc && persistent && !v.shipSank){
        const c=sighting(enc,v,waterType,speedInfo);
        if(c){
          v.pendingEncounter=c;
          events.push({type:'encounter',text:(c.forced?'GM selection':'Check '+c.watch+'/'+c.checks)+' · '+c.name+' at '+c.distance+(c.kind?'.':' · '+c.attitude+' (reaction '+c.reaction+').')});
          return {speedInfo:{speed:0,held:true,note:'Contact pending.'},events,repairs,arrival:null,miles:0};
        }
        events.push({type:'encounter',text:enc.name+' at '+enc.distance+'.'});
      }
      return finishPassage(v,{weather,waterType,speedInfo,events,repairs,travel,riverAt,appraisal});
    }

    // Resume only the movement step. Weather, hazards, food and wages were
    // committed when the sighting was saved, even if the GM has since reloaded.
    function finishPassage(v,{weather,waterType,speedInfo,events,repairs=[],travel,riverAt,appraisal}){
      const duty=v.shipId==="sloop"?sloopWatch(v.crewAboard):null;
      const leg=v.legs[v.currentLegIdx],dateStr=v.currentDate;
      let milesThisDay=0,arrival=null;
      if (speedInfo.becalmed){
        events.push({ type:'becalmed', text:'Becalmed — no progress.' });
      } else if (speedInfo.held){
        // engaged or dead in the water — events already logged above
      } else {
        // Navigation
        const check=root.GCCOfficers?.navigation(v,weather,travel);
        let nav;
        if(check){
          const roll=rollD(20),miss=Math.max(0,roll-check.target);
          events.push({type:'officer',text:check.detail+' · d20 '+roll+' vs '+check.target+(miss?' · off course':' · on course')});
          if(miss)nav={roll,target:check.target,lostPct:Math.min(100,miss*5)};
        }else nav=rollNavigationCheck(v.navSkill, v.crewMod, weather, waterType);
        let navMiles = speedInfo.speed;
        if (nav){
          const lost = Math.floor(navMiles*nav.lostPct/100);
          navMiles = Math.max(0, navMiles-lost);
          events.push({ type:'navigation', text:`Navigation error — lost ${lost} mi (rolled ${nav.roll}, needed ≤${nav.target}).` });
        }
        // Fog: piloting hazard; losing the check gropes away a quarter of the day.
        const hz = assessFogHazard(weather);
        if (hz){
          const helm=root.GCCOfficers?.helm(v);
          const pilot = rollD(20), target = (helm?.target??(v.navSkill+v.crewMod)) - hz.mod;
          if(helm?.bonus)events.push({type:'officer',text:helm.name+' · Piloting '+helm.target+' − '+hz.mod+' for fog'});
          if (pilot > target){
            const lost = Math.floor(navMiles * 0.25);
            navMiles = Math.max(0, navMiles - lost);
            events.push({ type:'navigation', text:`${hz.desc}: the ship gropes through it (${pilot} > ${target}) — ${lost} mi lost.` });
          } else {
            events.push({ type:'weather', text:`${hz.desc}: captain holds course (${pilot} ≤ ${target}).` });
          }
        }

        // River current modifier (DMG C×8). Applies only to river legs.
        // Adds positive mi/day downstream, negative upstream. Crossing
        // legs (river perpendicular to travel) get zero. Logs an event
        // so the player can see why progress is fast or slow.
        const riverMod = travel ? null : currentLegRiverModifier(v, riverAt);
        if(travel){
          // Reprice each water type using the same day's wind, wet sail
          // roll and condition. Apply navigation/chase losses only once.
          const condition=shipConditionMods(v).multiplier;
          const adjusted=base=>{
            const raw=speedInfo.rowed?base:passageSpeed(base,weather,duty,speedInfo.wetPct??0).speed;
            return Math.min(duty?.limit??Infinity,condition===1?raw:Math.round(raw*condition));
          };
          const first=adjusted(speedInfo.rowed?travel.oar:travel.base);
          const fraction=first>0?navMiles/first:0;
          navMiles=travel.progress(v.milesOnLeg,navMiles,speedInfo.rowed,events,base=>adjusted(base)*fraction,speedInfo.dayFraction??1);
          speedInfo.note+=` MMO ${travel.water} · ${Number(travel.base.toFixed(2))} mi/day before current and conditions.`;
        }
        if (riverMod && riverMod.miles !== 0){
          navMiles = Math.max(0, navMiles + riverMod.miles);
          const sign  = riverMod.miles > 0 ? '+' : '';
          const verb  = riverMod.direction === 'with' ? 'downstream' : 'upstream';
          const river = riverMod.riverName || 'river';
          events.push({ type:'current', text:`${river} current (${verb}) ${sign}${riverMod.miles} mi/day.` });
        }

        if(!travel)navMiles*=speedInfo.dayFraction??1;
        // One sailing day ends at the first scheduled port, even on a short leg.
        milesThisDay = Math.min(navMiles, Math.max(0, leg.distance - v.milesOnLeg));
        if(travel && leg.distance-v.milesOnLeg-milesThisDay<1e-7)milesThisDay=leg.distance-v.milesOnLeg;
        v.milesOnLeg += milesThisDay;
        v.distanceCovered = Math.min(v.totalDistance, v.distanceCovered + milesThisDay);
        if(v.roster?.enabled)v.unservicedMiles=(v.unservicedMiles||0)+milesThisDay;
        if (v.milesOnLeg >= leg.distance){
          v.currentLegIdx++;
          v.milesOnLeg = 0;
          v._forceUnderwayLocation = false;
          v.finished = v.currentLegIdx === v.legs.length;
          if (v.finished) v.arrivalDate = dateStr;
          beginPortCall(v, leg.to, { final:v.finished }, appraisal);
          const text = `Arrived at ${leg.to}. ${v.finished ? 'Voyage complete. ' : ''}Review the port call and settle charges in Treasury.`;
          arrival = { day:v.dayNumber, date:dateStr, type:'arrival', text };
          events.push({ type:'port', text });
        }
      }

      return { speedInfo, events, repairs, arrival, miles:milesThisDay };
    }

    return Object.freeze({ sailDay, encounters, watch, respond, contactOptions, contactRange, beginPortCall, calculateSailingSpeed, checkEncounter,
      rollEvasion, rollNavigationCheck, assessFogHazard });
  }

  const api = Object.freeze({
    sloopWatch, shortCrew, SHIP_VESSELS, SHIP_RATES, SHIP_HOURLY_MPH, SHIP_TEMPLATES, SHIP_QUALITY,
    CREW_QUALITY_MOD, WIND_EXPOSURE, REPAIR_GP_PER_HULL,
    shipDefaultPropulsion, shipMilesPerDay, shipConditionMods, estimateRepairCost,
    hexDistance, shipStep, shipRoute, voyageRoute, currentMiles, checkLoss, resolveBattle, createRules
  });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GCCSeafaring = api;
})(globalThis);
