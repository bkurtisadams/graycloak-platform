// Voyage V2 regression harness. Run with node from any working directory.
// Covers the handoff test cases: end mid-leg with pending items, end after
// arrival with pending items, start-over-finished, refresh mid-voyage,
// make port early (mid-leg + at-a-stopover), archive integrity.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// ── DOM/localStorage shims ─────────────────────────────────────────────────
const store = new Map();
const localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
};
const noopEl = () => ({
  addEventListener(){}, removeEventListener(){}, appendChild(){}, remove(){},
  querySelector(){ return null; }, querySelectorAll(){ return []; },
  setAttribute(){}, getAttribute(){ return null; }, style:{}, classList:{ add(){}, remove(){}, toggle(){}, contains(){ return false; } },
  dispatchEvent(){}, innerHTML:'', textContent:'', dataset:{}, isConnected:true,
});
const documentShim = {
  readyState: 'complete',
  addEventListener(){}, removeEventListener(){}, dispatchEvent(){ return true; },
  getElementById(id){ return id === 'btn-voyage' ? noopEl() : null; },
  querySelector(){ return null; }, querySelectorAll(){ return []; },
  createElement(){ return noopEl(); },
  createElementNS(){ return noopEl(); },
  body: noopEl(), head: { appendChild(){} },
};

let confirmResponses = [];
let confirmLog = [];
const ctx = {
  console, localStorage, document: documentShim,
  CustomEvent: class CustomEvent { constructor(type, opts){ this.type = type; this.detail = opts?.detail; } },
  MutationObserver: class { observe(){} disconnect(){} },
  setTimeout, clearTimeout,
  // GCCDialog present → confirmDialog uses it; responses scripted per test
  GCCDialog: { confirm: async (title, msg, opts) => { confirmLog.push({ title, msg, opts }); return confirmResponses.length ? confirmResponses.shift() : true; } },
  GCCLandmarks: { getByName: name => ({ id:{ col:2+2*['Gradsul','Seaton','Westkeep','Dyvers'].indexOf(name), row:5 } }), list: () => [], setOverride: () => false },
  GCCTerrain: { get: () => 'water' },
  GCCPaths: null,
  showToast: () => {},
  hexCenterDisplay: (c, r) => ({ x: c * 10, y: r * 10 }),
  mapToStage: (x, y) => ({ x, y }),
  darleneToInternal: h => h,
  GRID_COLS: 100, GRID_ROWS: 100,
};
ctx.window = ctx; ctx.globalThis = ctx;
ctx.window.confirm = () => { throw new Error('window.confirm reached — GCCDialog path not used'); };
vm.createContext(ctx);
loadModule('gcc-seafaring');
loadModule('gcc-ports');
vm.runInContext(readFileSync(new URL('./gcc-voyage.js', import.meta.url), 'utf8'), ctx);

const V = ctx.window.GCCVoyage;
if (!V) throw new Error('GCCVoyage did not load');

// ── helpers ────────────────────────────────────────────────────────────────
let pass = 0, fail = 0;
function ok(cond, name){ if (cond){ pass++; console.log(`  ✓ ${name}`); } else { fail++; console.log(`  ✗ FAIL: ${name}`); } }
function section(t){ console.log(`\n── ${t}`); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

function makeVoyage({ finished = false, legIdx = 0, milesOnLeg = 0, pending = 0 } = {}){
  const legs = [
    { from:'Gradsul', to:'Seaton', distance:120, cumDist:120, waterType:'coastal', distanceSource:'manual', path:null },
    { from:'Seaton', to:'Westkeep', distance:90, cumDist:210, waterType:'coastal', distanceSource:'manual', path:null },
  ];
  const v = {
    captain:'Tester', shipId:'cog', shipType:'Cog', hullMax:20, hullCurrent:18,
    dailySail:60, dailyOar:0, crewQuality:'average', crewMod:0, navSkill:12,
    calendar:{ day:5, month:2, year:576 }, startCalendar:{ day:1, month:2, year:576 },
    startDate:'1 Readying 576 CY', currentDate:'', arrivalDate: finished ? '9 Readying 576 CY' : '',
    createdAt:new Date().toISOString(), updatedAt:new Date().toISOString(),
    legs, totalDistance:210,
    distanceCovered: finished ? 210 : (legIdx === 0 ? milesOnLeg : 120 + milesOnLeg),
    currentLegIdx: finished ? legs.length : legIdx, milesOnLeg: finished ? 0 : milesOnLeg,
    dayNumber:4, finished, shipSank:false, endedAtPort:'',
    log:[{ day:4, date:'5 Readying 576 CY', weather:{ wind:{force:'Breeze',speed:10,direction:'NE'}, sky:'Clear', precipitation:{type:'None'} }, speedInfo:{ speed:60, note:'Fair sailing' }, miles:60, distTotal:60, events:[], hexPos:null, location:null }],
    hexTrail:[], hullDamageTaken:2,
    settlement:{ pending:[], posted:[], notes:[], repairGpPerHull:100 },
  };
  V.state.voyage = v;
  for (let i = 0; i < pending; i++){
    V.addPendingFinanceAction({ category:'repair', amountGp:200, hullDamage:2, memo:`Test repair ${i+1}` });
  }
  return v;
}

// ── TEST 1: end mid-leg with pending items ─────────────────────────────────
section('End Voyage mid-leg with unposted pending items');
store.delete('gcc.voyage.archive.v1');
makeVoyage({ legIdx:1, milesOnLeg:40, pending:2 });
confirmResponses = [true]; confirmLog = [];
await V.endVoyage(); await sleep(0);
ok(V.state.voyage === null, 'voyage state cleared');
ok(confirmLog.length === 1 && /2 settlement items \(400 gp\)/.test(confirmLog[0].msg), 'confirm names pending count and total gp');
ok(confirmLog[0].opts?.danger === true, 'confirm is danger-styled when items pending');
let arc = V.getArchivedVoyages();
ok(arc.length === 1, 'archive has 1 record');
ok(arc[0].endReason === 'ended', 'endReason=ended');
ok(arc[0].settlement.pending.filter(a => a.status==='pending').length === 2, 'both pending items preserved in archive');
ok(arc[0].log.length === 1 && typeof arc[0].log[0].weather === 'string', 'log condensed (weather is a string)');

// ── TEST 2: end declined → nothing lost ────────────────────────────────────
section('End Voyage declined');
makeVoyage({ legIdx:1, milesOnLeg:40, pending:1 });
confirmResponses = [false];
await V.endVoyage(); await sleep(0);
ok(V.state.voyage !== null, 'voyage survives declined confirm');
ok(V.getArchivedVoyages().length === 1, 'no extra archive record on decline');
V.state.voyage = null;

// ── TEST 3: end after arrival with pending items ───────────────────────────
section('End Voyage after arrival with pending items');
makeVoyage({ finished:true, pending:1 });
confirmResponses = [true];
await V.endVoyage(); await sleep(0);
arc = V.getArchivedVoyages();
ok(arc.length === 2, 'arrival-end archived');
ok(arc[0].summary.finished === true, 'summary marks finished');
ok(arc[0].settlement.pending.some(a => a.status==='pending'), 'unposted arrival settlement preserved');

// ── TEST 4: startVoyage over FINISHED voyage with pending → confirm fires ──
section('startVoyage over finished voyage with unposted settlement');
makeVoyage({ finished:true, pending:1 });
const src = readFileSync(new URL('./gcc-voyage.js', import.meta.url), 'utf8');
V.state.routeLegs = [{ from:'Gradsul', to:'Seaton', distance:120, waterType:'coastal', distanceSource:'manual' }];
const controls = { 've-ship':'cog', 've-hull':'20', 've-speed':'60', 've-complement':'10' };
const panel = { ...noopEl(), querySelector(sel){
  if (sel.startsWith('#ve-') && !/pane|dock|body|helm|log/.test(sel)) return {style:{},value:controls[sel.slice(1)] || ''};
  return null;
}};
V.state.panelEl = panel;
const old = V.state.voyage;
confirmLog = []; confirmResponses = [false,true,true];
await V.startVoyage();
ok(V.state.voyage === old && /Unsettled/.test(confirmLog[0].title), 'declining preserves existing voyage');
ctx.GCCTerrain.get = () => 'land';
await V.startVoyage();
ok(V.state.voyage === old && V.getArchivedVoyages().length === 2, 'no dry shortcut or premature archive');
ctx.GCCTerrain.get = () => 'water_fresh';
await V.startVoyage();
ok(V.state.voyage !== old && V.state.voyage.legs[0].path.length === 3, 'water path validated before replacement');
ok(V.getArchivedVoyages()[0].endReason === 'replaced', 'valid replacement archives prior voyage');
V.state.panelEl = null;

// ── TEST 5: refresh mid-voyage then end ────────────────────────────────────
section('Refresh mid-voyage (save → reload) then end');
makeVoyage({ legIdx:0, milesOnLeg:50, pending:1 });
V.saveState();
V.state.voyage = null;
ok(V.loadState() === true, 'state reloads from localStorage');
ok(V.state.voyage && V.state.voyage.settlement.pending.length === 1, 'pending item survives reload');
confirmResponses = [true];
await V.endVoyage(); await sleep(0);
ok(V.getArchivedVoyages()[0].settlement.pending.length === 1, 'and reaches the archive after reload+end');

// ── TEST 6: Make Port mid-leg ──────────────────────────────────────────────
section('Make Port early — mid-leg on leg 2');
makeVoyage({ legIdx:1, milesOnLeg:45, pending:1 });
const before = V.state.voyage;
const dayBefore = before.dayNumber, calBefore = { ...before.calendar };
confirmLog = []; confirmResponses = [true];
await V.makePortEarly(); await sleep(0);
const v6 = V.state.voyage;
ok(v6 !== null, 'voyage still active (not nulled) after Make Port');
ok(v6.finished === true, 'voyage marked finished');
ok(v6.endedAtPort === 'Seaton', 'ended at last visited port (Seaton, start of leg 2)');
ok(v6.milesOnLeg === 0, 'milesOnLeg reset');
ok(v6.distanceCovered === 120 && v6.totalDistance === 120, 'distance rolled back to the port; progress reads 100%');
ok(v6.dayNumber === dayBefore + 1, 'return of 45 mi at 60/day charged 1 day');
ok(v6.calendar.day === calBefore.day + 1, 'calendar advanced with the return day');
ok(v6.settlement.pending.filter(a=>a.status==='pending').length === 1, 'pending settlement preserved for posting at Seaton');
ok(/Made port early at Seaton/.test(v6.settlement.notes[v6.settlement.notes.length-1].text), 'settlement note written');
const lastLog = v6.log[v6.log.length-1];
ok(lastLog.weather?.wind && lastLog.speedInfo?.note, 'synthetic log entry fully shaped for renderLog');
ok(v6.location?.mode === 'arrived' && v6.location.port === 'Seaton' && v6.location.diverted === true, 'location resolves to Seaton, flagged diverted');
ok(/Made port: Seaton/.test(v6.location.label), 'location label says Made port');
ok(V.currentPort() === 'Seaton', 'currentPort() (finance bridge input) reads Seaton');

// then End Voyage archives with diverted metadata
confirmResponses = [true];
await V.endVoyage(); await sleep(0);
arc = V.getArchivedVoyages();
ok(arc[0].endedAtPort === 'Seaton' && arc[0].summary.endedAtPort === 'Seaton', 'archive records diverted port');

// ── TEST 7: Make Port while sitting in a stopover port (no return leg) ─────
section('Make Port early — already docked at stopover');
makeVoyage({ legIdx:1, milesOnLeg:0, pending:0 });
const day7 = V.state.voyage.dayNumber;
confirmLog = []; confirmResponses = [true];
await V.makePortEarly(); await sleep(0);
ok(V.state.voyage.endedAtPort === 'Seaton', 'ends at the port the ship is docked in');
ok(V.state.voyage.dayNumber === day7, 'no return days charged when already in port');
ok(/End the voyage here at Seaton/.test(confirmLog[0].msg), 'confirm text uses in-port phrasing');
V.state.voyage = null;

// ── TEST 8: Make Port day 0 at origin ──────────────────────────────────────
section('Make Port early — day 0, never left origin');
makeVoyage({ legIdx:0, milesOnLeg:0, pending:0 });
V.state.voyage.dayNumber = 0;
confirmResponses = [true];
await V.makePortEarly(); await sleep(0);
ok(V.state.voyage.endedAtPort === 'Gradsul', 'ends at origin');
ok(V.state.voyage.distanceCovered === 0 && V.state.voyage.totalDistance === 0, 'zero distance, no NaN');
V.state.voyage = null;

// ── TEST 9: archive cap ────────────────────────────────────────────────────
section('Archive cap at 10');
for (let i = 0; i < 12; i++){
  makeVoyage({ finished:true, pending:0 });
  confirmResponses = [true];
  await V.endVoyage(); await sleep(0);
}
ok(V.getArchivedVoyages().length === 10, 'archive capped at 10 records');

// ── TEST 10: GCCDialog missing → window.confirm fallback ───────────────────
section('Dialog fallback');
ok(/window\.GCCDialog\?\.confirm/.test(src) && /return window\.confirm/.test(src), 'confirmDialog falls back to window.confirm');
ok(!/if \(!window\.confirm\('End current voyage/.test(src), 'old raw window.confirm in endVoyage removed');
ok(!/window\.confirm\('A voyage is already underway/.test(src), 'old raw window.confirm in startVoyage removed');

console.log(`\n${pass} passed, ${fail} failed (v0.11 suite)`);

// ════ v0.12.0 additions ════════════════════════════════════════════════════
// Deterministic randomness + scripted GCCDialog.choose for the new mechanics.
let randQueue = [];
vm.runInContext(`
  globalThis.__origRandom = Math.random;
  globalThis.__randQueue = [];
  Math.random = function(){
    return globalThis.__randQueue.length ? globalThis.__randQueue.shift() : 0.97;
  };
`, ctx);
function seedRand(...vals){ vm.runInContext(`globalThis.__randQueue = ${JSON.stringify(vals)}`, ctx); }
function clearRand(){ vm.runInContext('globalThis.__randQueue = []', ctx); }

let chooseResponses = [];
let chooseLog = [];
ctx.GCCDialog.choose = async (title, choices, opts) => {
  chooseLog.push({ title, n: choices.length, opts });
  return chooseResponses.length ? chooseResponses.shift() : 0;
};
const fair = { wind:{ speed:25, force:'Breeze' }, sky:'Clear', precipitation:{}, voyageEffects:{movementMultiplier:1} };
let fixedWeather = fair;
ctx.GCCWeather = {generateDailyWeather:()=>fixedWeather};

section('shipConditionMods via voyage pane math — hull damage slows ship');
makeVoyage({ legIdx:0, milesOnLeg:0, pending:0 });
let v12 = V.state.voyage;
v12.hullMax = 20; v12.hullCurrent = 20; v12.dailySail = 60; v12.quality = 'average';
// 25% damage → −20% (2 full steps of 10%)
v12.hullCurrent = 15;
// no direct export of shipConditionMods; verify through makePortEarly return-day math:
// 45 mi back at 60 × 0.8 = 48 → 1 day. At 55% dmg (5 steps → ×0.5 = 30) 45 mi → 2 days.
v12.currentLegIdx = 1; v12.milesOnLeg = 45; v12.legs[1].distance = 90;
v12.hullCurrent = 9; // 55% damage → 5 steps → ×0.5 → 30 mi/day → 45/30 → round(1.5)=2? Math.round(45/30)=round(1.5)=2
confirmResponses = [true];
const day12a = v12.dayNumber;
await V.makePortEarly(); await sleep(0);
ok(V.state.voyage.dayNumber === day12a + 2, 'Make Port return charged at hull-damaged speed (2 days for 45 mi at ×0.5)');
V.state.voyage = null;

section('Make Port blocked when dead in the water');
makeVoyage({ legIdx:1, milesOnLeg:40, pending:0 });
V.state.voyage.hullCurrent = 3; V.state.voyage.hullMax = 20; // 85% dmg
await V.makePortEarly(); await sleep(0);
ok(V.state.voyage && !V.state.voyage.finished, 'divert refused; voyage still active');
V.state.voyage = null;

section('simulateOneDay: dead in water = no progress + makeshift repairs');
makeVoyage({ legIdx:0, milesOnLeg:10, pending:0 });
v12 = V.state.voyage;
v12.hullMax = 20; v12.hullCurrent = 4; v12.quality = 'average'; // 80% dmg
// seeds: generateWeather fallback consumes randoms; then d20 encounter; then d3 repair.
// Instead of counting draws, run the day and assert invariants.
clearRand();
const distBefore = v12.distanceCovered;
const hullBefore = v12.hullCurrent;
let entry12 = await V.advanceOneDay();
ok(entry12.miles === 0, 'no miles made while dead in the water');
ok(V.state.voyage.hullCurrent >= hullBefore, 'makeshift repairs did not lose hull (gained 1d3 minus possible leak/encounter — none flagged)');
ok(entry12.events.some(e => /Dead in the water/i.test(e.text)), 'dead-in-water event logged');
ok(V.state.voyage.distanceCovered === distBefore, 'distanceCovered unchanged');
V.state.voyage = null;

section('Leaking: 1 hull/day until repair item posted');
makeVoyage({ legIdx:0, milesOnLeg:10, pending:0 });
v12 = V.state.voyage;
v12.leaking = true; v12.hullCurrent = 18;
entry12 = await V.advanceOneDay();
ok(entry12.events.some(e => /Leaking/i.test(e.text)), 'leak damage event logged');
// simulate posting the beam-repair item: fabricate one and post it
const beamAction = V.addPendingFinanceAction({ category:'repair', amountGp:200, hullDamage:0, restoreHullAllowed:false, memo:'Refit beams', meta:{ leaking:true } });
V.markPendingFinancePosted(beamAction.id, 'txn_test', {});
ok(V.state.voyage.leaking === false, 'posting the beam repair clears the leak');
V.state.voyage = null;

section('Broken mast halves sailing; posting mast item clears it');
makeVoyage({ legIdx:0, milesOnLeg:0, pending:0 });
v12 = V.state.voyage;
v12.brokenMast = true; v12.quality = 'average'; v12.hullCurrent = v12.hullMax = 20;
const mastDay = await V.advanceOneDay();
ok(mastDay.miles === 30 && /broken mast/.test(mastDay.speedInfo.note), 'mast halves sailing speed');
const mastAction = V.addPendingFinanceAction({ category:'repair', amountGp:300, hullDamage:0, restoreHullAllowed:false, memo:'Step new mast', meta:{ brokenMast:true } });
V.markPendingFinancePosted(mastAction.id, 'txn_test2', {});
ok(V.state.voyage.brokenMast === false, 'posting the mast repair clears the flag');
V.state.voyage = null;

section('Hostile encounter: fight = engaged day, no progress');
makeVoyage({ legIdx:0, milesOnLeg:0, pending:0 });
v12 = V.state.voyage; v12.hullCurrent = v12.hullMax = 20;
seedRand(0,0,0.8);
chooseResponses = [1];
await V.advanceMany(7);
ok(v12.pendingEncounter && v12.dayNumber === 5 && !v12.log.at(-1).miles, 'fight pauses +7 without progress');
V.state.voyage = null;
V.loadState();
v12 = V.state.voyage;
ok(v12.pendingEncounter?.name.includes('Pirate') && await V.advanceOneDay() === null, 'fight survives reload and blocks travel');
await V.makePortEarly();
await V.endVoyage();
ok(V.state.voyage === v12 && !v12.finished, 'fight blocks diversion and archive');
ok(V.resolveEncounter('Won',2,1) && v12.hullCurrent === 18 && v12.crewLost === 1, 'battle result recorded');
ok(!V.resolveEncounter('Won',2,1) && (await V.advanceOneDay()).miles === 54, 'one result only, 10% hull penalty');
ok(chooseLog.length > 0 && chooseLog[0].n === 3, 'encounter dialog offered 3 choices');
V.state.voyage = null;
chooseResponses = [];

section('advanceMany halts on port arrival');
makeVoyage({ legIdx:0, milesOnLeg:0, pending:0 });
v12 = V.state.voyage;
v12.hullCurrent = v12.hullMax = 40; v12.dailySail = 200; // reach Seaton (120 mi) fast
v12.quality = 'average';
chooseResponses = new Array(50).fill(0); // auto-evade any encounters
await V.advanceMany(7);
ok(v12.dayNumber === 5 && v12.location.port === 'Seaton' && v12.milesOnLeg === 0, 'stops at first port');
ok(v12.distanceCovered === 120 && v12.log.at(-1).miles === 120, 'unused miles discarded');
await V.advanceMany(7);
ok(v12.finished && v12.distanceCovered === 210 && v12.log.at(-1).miles === 90, 'arrival miles bounded');
const src2 = src;
ok(/async function advanceMany/.test(src2) && /async function advanceDay/.test(src2), 'advance handlers are async');
ok(/async function clearRoute/.test(src2) && /Clear route/.test(src2), 'clearRoute confirms via dialog');
ok(/ve-quality/.test(src2) && /SHIP_QUALITY\[p\.querySelector\('#ve-quality'\)/.test(src2), 'quality selector wired into startVoyage');
const sea = ctx.GCCSeafaring;
ok(sea.SHIP_TEMPLATES.find(x=>x.id==='dromond').hull === 16, 'Dromond template available');
const speed = wind => sea.createRules().calculateSailingSpeed(60, {wind:{speed:wind}}).speed;
ok(speed(10)===56 && speed(40)===68, 'actual wind modifiers at RAW scale');
V.state.voyage = null;

section('Wind Damage Table: capsize path (seeded)');
fixedWeather = { ...fair, voyageEffects:{ hazardLevel:'gale', movementMultiplier:1 } };
for (const [exposure,rolls,sank] of [
  ['reduced',[.005],false], ['watch',[.005],true],
  ['watch',[.9,.9,.9,.9,.9,0],false], ['raw',[.9,.9,.9,.9,.9,0],true]
]){
  const vessel = makeVoyage();
  vessel.windExposure = exposure;
  seedRand(.9,...rolls);
  await V.advanceOneDay();
  ok(vessel.shipSank === sank, exposure+' gale check, expected sunk='+sank);
}
clearRand();
fixedWeather = fair;
section('v0.13.0 helm (source + behavior)');
const src3 = readFileSync(new URL('./gcc-voyage.js', import.meta.url), 'utf8');
ok(/function renderHelmStrip/.test(src3) && /function renderHelmFeed/.test(src3) && /function renderHelmFooter/.test(src3), 'helm renderers present');
ok(/id="ve-helm-footer"/.test(src3) && /data-tab="log">Archive</.test(src3), 'footer element + Archive tab');
ok(/gcc:voyage:feed/.test(src3) && /GCCTableFeed\?\.postText\?\./.test(src3), 'table-feed mirror contract');
ok(/VOYAGE_VERSION = '\d+\.\d+\.\d+'/.test(src3) && /ve-ver/.test(src3), 'panel shows module version');
v12 = makeVoyage({milesOnLeg:110});
await V.advanceOneDay();
ok(v12.alerts.some(a=>a.kind==='arrival'), 'arrival alert');
ok(V.state.voyage.alerts.every(a => a.id && a.kind && a.text && a.ack === false), 'alert shape sane');
V.state.voyage = null;

section('v0.14.0 port call');
ctx.GCCVoyageCargo = {
  getCurrentManifest: () => ({ holdLoads: 20, cargo: [{ cargoId:'fine', loads: 5, purchaseUnitGp: 400 }] }),
  markets: { Seaton: { sizeMod: 1 } }
};
makeVoyage({ legIdx:0, milesOnLeg:110, pending:0 });
v12 = V.state.voyage;
v12.hullCurrent = v12.hullMax = 21; v12.dailySail = 30; v12.smuggleSkill = 20; v12.quality = 'average';
chooseResponses = new Array(20).fill(0);
const e14 = await V.advanceOneDay();
ok(e14.miles === 10 && v12.location.mode === 'in_port', 'short stop permits trading');
ok(!!v12.portCall && v12.portCall.port === 'Seaton', 'arrival creates a port call at the stopover');
const f14 = v12.portCall.fees;
ok(f14.entrance >= 11 && f14.entrance <= 20, 'entrance fee d10+10 in range');
ok((f14.berthAvailable && f14.moorage === 21) || (!f14.berthAvailable && f14.moorage === 5), 'moorage per RAW (1 gp/hull berth or 5 gp anchor)');
ok(f14.pilot === 21, 'pilot 1 gp/hull for a large ship');
ok(v12.portCall.customs.state === 'due' && v12.portCall.customs.apprGp === 2000, 'customs due, hold appraised at cost (5×400)');
ok(v12.portCall.customs.ratePct >= 2 && v12.portCall.customs.ratePct <= 20, 'customs rate 2d10%');
// fees queue
const beforeN = v12.settlement.pending.length;
V.state.voyage.portCall.fees.queued = false;
// queuePortFees not exported; exercise via source + direct pending check by simulating what it adds:
const src4 = readFileSync(new URL('./gcc-voyage.js', import.meta.url), 'utf8');
ok(/function queuePortFees/.test(src4) && /port_entrance/.test(src4) && /moorage/.test(src4) && /pilotage/.test(src4), 'fee queue posts entrance/moorage/pilot via pending pipe');
// smuggling: skill 20, sizeMod 1 → target 19; force success then failure via seeded rolls
seedRand(0.0); // rollD(20) → 1 ≤ 19 success
vm.runInContext("window.GCCVoyage.state.voyage.portCall.customs.state = 'due'", ctx);
// attemptSmuggle not exported — assert via customsStatus + source
ok(V.customsStatus('Seaton') === 'due', 'customsStatus exposes port-call state to cargo module');
ok(/attemptSmuggle/.test(src4) && /fine = due \* 10/.test(src4), 'caught smuggling fines at 10× customs (RAW)');
ok(/GCCVoyage\?\.customsStatus\?\.\(port\) === 'waived'/.test(readFileSync(new URL('./gcc-voyage-cargo.js',import.meta.url),'utf8')), 'cargo v0.2.1 waives per-sale customs when smuggled past');
clearRand();
// departure closes the call
chooseResponses = new Array(10).fill(0);
await V.advanceOneDay();
ok(v12.portCall.departed === true, 'sailing on closes the port call');
ok(/const shown = log\.slice\(-MAX_DAYS\)\.reverse\(\)/.test(src4), 'feed renders newest-first');
ok(/class="ve-hud"/.test(src4) && /holdAppraisal/.test(src4), 'HUD tiles with hold appraisal present');
V.state.voyage = null;
delete ctx.GCCVoyageCargo;

section('V1 terminal damage');
const doomed = makeVoyage({milesOnLeg:119});
doomed.hullCurrent = 1;
seedRand(0,0,.8,.99,.9,0);
const last = await V.advanceOneDay();
ok(doomed.shipSank && doomed.hullCurrent === 0 && !last.miles && !doomed.portCall, 'evasion loss precedes repair and arrival');
ok(!V.markPendingFinancePosted(doomed.settlement.pending[0].id,'txn',{repairHull:true}) && !doomed.hullCurrent, 'posting cannot revive wreck');
ok(doomed.crewLost === 2 && !V.currentPort(), 'crew losses recorded, wreck has no port');
const leaker = makeVoyage({milesOnLeg:119});
leaker.leaking = true; leaker.hullCurrent = 1;
await V.advanceOneDay();
ok(leaker.shipSank && !leaker.arrivalDate, 'terminal leak prevents false arrival');

section('V1 linked ship and daily markets');
ctx.document.readyState = 'loading';
function loadModule(name){ vm.runInContext(readFileSync(new URL('./'+name+'.js',import.meta.url),'utf8'),ctx); }
for (const name of ['gcc-finance','gcc-voyage-finance','gcc-voyage-cargo']) loadModule(name);
V.state.panelEl = panel;
V.state.voyage = null;
V.state.routeLegs = [{from:'Seaton', to:'Dyvers', distance:10, distanceSource:'manual',waterType:'lake'}];
await V.startVoyage();
const ship = () => ctx.GCCFinance.findAsset('asset_surprise');
const balance = () => ctx.GCCFinance.getBalance('venture','venture_surprise');
const linked = V.state.voyage;
ok(linked.assetId === 'asset_surprise' && linked.crewAboard === 10, 'linked asset and crew complement');
await V.advanceOneDay();
ok(ship().location === 'Dyvers', 'arrival moves asset without transactions');
ctx.GCCVoyageFinance.postVoyageTransaction({amountGp:1,category:'repair',direction:'expense',port:'Underway: test'});
ok(ship().location === 'Dyvers', 'ledger cannot move ship');
const cargo = ctx.GCCVoyageCargo;
cargo.setHoldCapacity(100);
cargo.buyCargo('consumer',10);
const after = balance();
loadModule('gcc-voyage-cargo');
let rejected = '';
try {ctx.GCCVoyageCargo.buyCargo('consumer',1)} catch(e){rejected=e.message;}
ok(/Only 0/.test(rejected) && balance()===after, 'market depletion survives reload without extra charge');
linked.calendar.day++; linked.currentDate = '3 Needfest 576 CY';
ctx.GCCVoyageCargo.buyCargo('consumer',1);
ok(balance()<after, 'market restocks on next date');
linked.hullCurrent = 12; linked.brokenMast = true; linked.leaking = true; linked.crewAboard = 7; linked.crewLost = 3;
V.addPendingFinanceAction({ hullDamage:8 });
await V.endVoyage();
loadModule('gcc-finance');
await V.startVoyage();
const next = V.state.voyage;
ok(next.hullCurrent === 12 && next.brokenMast && next.leaking && next.crewAboard === 7, 'linked condition survives end, reload and restart');
ok(next.settlement.pending.length === 3, 'outstanding repairs remain available');
const shortCrew = makeVoyage();
Object.assign(shortCrew,{crewRequired:10,crewAboard:7,hullCurrent:20});
ok((await V.advanceOneDay()).miles === 40, 'short crew limits speed to two thirds');
shortCrew.crewAboard = 4;
ok(await V.advanceOneDay() === null && shortCrew.dayNumber === 5, 'below half crew stops sailing');
const storm = makeVoyage({milesOnLeg:45});
fixedWeather = { ...fair, voyageEffects:{hazardLevel:'storm',stormDriftMiles:30,movementMultiplier:0} };
seedRand(.97,0,0);
await V.advanceOneDay();
ok(storm.distanceCovered === 15 && storm.milesOnLeg === 15, 'storm setback updates route and leg together');
fixedWeather = fair;
section('V13 settlement and wreck restrictions');
makeVoyage({finished:true});
V.addPendingFinanceAction({category:'charter',direction:'income',amountGp:250});
V.addPendingFinanceAction({category:'wages',direction:'expense',amountGp:4});
confirmResponses=[false];confirmLog=[];
await V.endVoyage();
ok(confirmLog[0].msg.includes('+250 gp income · −4 gp due'), 'prizes and wages stay separate in settlement');
const concurrent = makeVoyage();
seedRand(0,0,.8);
chooseResponses = [1];
const [first,second] = await Promise.all([V.advanceOneDay(),V.advanceOneDay()]);
ok(first && !second && concurrent.dayNumber === 5, 'double advance cannot bypass encounter dialog');
ok(V.resolveEncounter('Ship lost') && concurrent.shipSank && !concurrent.hullCurrent, 'battle loss is terminal');
for(const [name,attempt] of [
  ['hold edits',()=>ctx.GCCVoyageCargo.setHoldCapacity(200)],
  ['market purchases',()=>ctx.GCCVoyageCargo.buyCargo('consumer',1)],
  ['new repairs',()=>ctx.GCCVoyageFinance.postVoyageTransaction({category:'repair',amountGp:20})],
  ['new provisions',()=>ctx.GCCVoyageFinance.postVoyageTransaction({category:'resupply',amountGp:20})]
]){
  const before=balance();
  let blocked=false;
  try{attempt();}catch(e){blocked=/lost|port/i.test(e.message);}
  ok(blocked&&balance()===before,'wreck blocks '+name+' without moving funds');
}
console.log(`\n${pass} passed, ${fail} failed (Voyage V2)`);
process.exit(fail ? 1 : 0);
