import { addBattle, isLive } from "./campaign-service.mjs";
import { divide, creditShare, describeCut } from "./contracts.mjs";
import { chase, disposition, negotiate, passageTerms } from "./meeting.mjs";
import { restoreDefenders } from "./aftermath.mjs";
// odd/functions/delve-service.mjs — pass 18 (Nov 2026): exploring the dungeon levels, the players' side.
//
// oddCampaigns/{cid}/delves/{lid}   the players' map of a level and what play has changed on it: seen (a row of 0/1
//   per row of the sheet), found (secret doors found), passed (secret doors an elf has had his passing chance at),
//   sprung (traps sprung), noise (doors a failed forcing has warned), cleared (rooms whose monsters are dealt with),
//   numbers/residents/roomRevs (home room populations), roam (independent patrols by contact square).
// A character underground carries under {lid, x, y, turn, spent, sinceRest, rested, fled, viaDoor, trail, listened,
//   checks}, doing "dungeon", and encounter {...} while a meeting waits. The members of a party carry the same under.
// Ops through oddWorld (the party's leader's player, or the referee, as on the kingdom map):
//   delve        {lid}                  the level as this viewer knows it and the parties on it
//   delveEnter   {lid, id}              the party at the ruin goes down the stairs (the level must be open)
//   delveMove    {lid, id, to}          walk over known squares within the turn's feet; a trap, a secret door an elf
//                                       senses, or a room's monsters stop the walk
//   delveMarch   {id, order}            the leader's player or the referee: the marching order, front rank first
//   delveDoor    {lid, id, at, act}     listen at, or force, a door beside the party: a quarter turn each, opened or not
//   delveSearch  {lid, id}              a whole turn searching the walls touching the party's square
//   delveRest    {lid, id}              a whole turn motionless
//   delveEnd     {lid, id}              the turn ends: the wandering-monster check
//   delveLeave   {lid, id}              up the stairs and out
//   delveParty   {lid, ids, with?}      split or join underground, as on the kingdom map; delveLead {lid, id}
//   delveEvade | delveParley | delveStand {lid, id}   the party's answer to a meeting
// Only the referee: delveAdjust {lid, id, number}; delveResolve {lid, id, cleared?}.
// Rulings (Kurt, Nov 2026): rate × 20 feet a turn at the slowest member's rate, doubled in flight; the game maps for
// the players; dark parties can retrace mapped ground; the leader's player walks the party and the referee may.
// Pass 19 (Kurt: always, and the referee can step in): a meeting that comes to blows is opened by the game itself as
// the campaign's live fight, on that part of the level (delve.fightSetup), the monsters run by the game. A stand,
// a flight that is caught, and a hostile reaction all open it. Unknown custom records still need the referee.
// Traps: the spring roll is made and the trap's text told; its harm is the referee's to apply. One-way doors open
// from either side for now (the level doesn't record which way they face).

export const delvePath = (cid, lid) => `oddCampaigns/${cid}/delves/${lid}`;
const ID = /^[A-Za-z0-9_-]{1,80}$/;
const TRAIL = 60;
const U_WEEK = 7;
/**
 * The marching order (v1.568.00): the party's members by the place each was given (`march`), those never placed after
 * them as the party lists them. Three walk abreast in a ten-foot passage, so the first three are the front rank.
 */
export const ABREAST = 3;
export const widthOf=pt=>[1,2,3].includes(pt.leader.abreast)?pt.leader.abreast:ABREAST;
export const marching = (members) => members.map((m, i) => [m, i]).sort((a, b) => (a[0].march ?? 1e6) - (b[0].march ?? 1e6) || a[1] - b[1]).map(([m]) => m);

import { overLimit, limitOf } from "./company.mjs";
import { sealed, ring, ossuaryCard } from "./ossuary.mjs";
import { flooded, searchWarrens, warrensCard } from "./warrens.mjs";
import { muster, payrollLocked, roomCard } from "./barracks.mjs";
export function createDelveOps({ rules, now, rollDie, DUNGEONS, dungeonPath, firstDescent, placeKey, hexKey, openFightIn = null, isReferee = () => false }) {
  const D = rules.delve, U = rules.underworld, P = rules.parties, roster = rules.roster, M = rules.menAtArms ?? null, W = rules.wilderness ?? {};
  const refuse = (code, error) => ({ ok: false, code, error });
  const clean = (o) => JSON.parse(JSON.stringify(o));
  const d6 = () => rollDie(6), rng = () => (rollDie(1000000) - 1) / 1000000;
  const owns = (ch, uid) => roster.levelOf(ch, uid) >= roster.OWNERSHIP.OWNER;
  const names = (list) => list.map((c) => c.name).join(", ");
  // a row that names several kinds (Lizards: giant or subterranean) and carries no pick yet (an older level's stock, an older meeting) is diced for here
  const rowOf = (name) => { for (const t of Object.values(rules.underworld.MONSTER_LEVEL_TABLES ?? {})) { const r = (t.rows ?? []).find((x) => x.name.toLowerCase() === String(name ?? "").toLowerCase()); if (r) return r; } return null; };
  const monsterOf = (m) => {
    const byKey = (k) => (k ? rules.MONSTERS.find((x) => x.key === k) : null) ?? null, name = String(m?.name ?? "").toLowerCase();
    const row = byKey(m?.key) ? null : rowOf(name);
    return byKey(m?.key) ?? rules.MONSTERS.find((x) => `${x.name}s`.toLowerCase() === name) ?? byKey(row?.key) ?? (row?.options ? byKey(row.options[rollDie(row.options.length) - 1]) : null);
  };
  // a man met by his Book I title (Warriors, Swashbucklers, Evil Priests...): the table's row says his class and level
  const npcOf = (m) => (m?.npc?.cls ? m.npc : monsterOf(m) ? null : rowOf(m?.name ?? m?.kind)?.npc ?? null);
  const oneOf = (plural) => String(plural ?? "").replace(/ies$/, "y").replace(/men$/, "man").replace(/s$/, "");
  const cellKey = (ch) => `${ch.under.lid}:${ch.under.x},${ch.under.y}`;
  const blank = () => ({ seen: null, found: [], passed: [], sprung: [], noise: [], cleared: {}, numbers: {}, peace: {} });
  const stateOf = (pt) => ({ turn: 1, spent: 0, sinceRest: 0, rested: 0, fled: false, viaDoor: false, trail: [], listened: [], checks: [], ...pt.leader.under });

  async function handle(tx, { op, data, cid, uid, ref, camp, stored, p, log }) {
    const lid = String(data.lid ?? ""), info = Object.hasOwn(DUNGEONS,lid) && DUNGEONS[lid]; if (!info) return refuse("bad-request", "no such level");
    const L = await tx.get(dungeonPath(cid, lid));
    const doc = { ...blank(), ...((await tx.get(delvePath(cid, lid))) ?? {}) };
    // Convert old permanent door warnings on the next saved action.
    for(const site of doc.noise)D.soundAlarm(doc,site,"Battering a door");
    doc.noise=[];
    const all = ((await tx.list(p.characters)) ?? []).filter((c) => c && ID.test(c.id ?? ""));
    if (!L || (L.status !== "open" && !ref)) return refuse("not-found", "that level isn't open yet");
    const faces=stored.encounterRules?.faces??1;
    let mode=Object.hasOwn(D.ENCOUNTER_MODES,camp.dungeonMode) ? camp.dungeonMode : "referee";
    doc.seen ??= D.blankSeen(L);
    for (const c of all) if (c.roomSettled?.lid === lid) doc.cleared[c.roomSettled.room] = true; // a fight settled in a room: its monsters are dealt with
    const found = new Set(doc.found);
    const below = () => all.filter((c) => c.under?.lid === lid);
    const partyOf = (id) => P.partyOf(below(), id, cellKey);
    const membership = pt => JSON.stringify([pt.id, pt.hex, pt.members.map(m => [m.id, m.doing, m.under?.turn, m.under?.spent])]);
    const byId = (id) => all.find((c) => c.id === id) ?? null;
    const put = (id, ch) => { const next = clean({ ...ch, updatedAt: now() }); tx.set(p.character(id), next); const i = all.findIndex((c) => c.id === id); if (i >= 0) all[i] = next; };
    const save = () => tx.set(delvePath(cid, lid), clean({ ...doc, found: [...found], updatedAt: now() }));
    const darkParty = pt => !camp.ambientLight && !pt.members.some(m=>m.delveLight?.remaining>0);
    const landingOnly = (rows,x,y) => rows.map((row,i)=>i===y ? row.slice(0,x)+"1"+row.slice(x+1) : row);
    const rateOf = (pt) => D.partyRate(pt.members.map((m) => roster.sheetFor(m).move ?? 12));
    // Fuel belongs to its bearer. Regrouping and changing leaders never copy it.
    const setParty = (pt, st, extra = () => ({})) => {
      const elapsed = st.turn - stateOf(pt).turn;
      for (const m of pt.members) {
        const next = { ...m, under: { ...st, lid }, ...extra(m) };
        if (elapsed > 0 && m.delveLight) {
          const remaining = m.delveLight.remaining - elapsed;
          if (remaining<=0) say(m.name+"’s "+(m.delveLight.source??"light")+" goes out.",owners(pt.members),"travel");
          next.delveLight = remaining > 0 ? {...m.delveLight,remaining} : null;
        }
        put(m.id,next);
      }
    };
    const supplies = m => {
      const sheet = roster.sheetFor(m);
      const count = (key,size=1) => m.items.reduce((n,i)=>n+(i.key===key?i.qty*(i.units??size):0),0);
      return {move:sheet.move,pack:{load:sheet.load,headroom:sheet.enc.headroom,over:sheet.enc.over,light:m.delveLight??null,
        torches:count("torches",6),oil:count("oil"),lanterns:count("lantern"),
        spikes:count("spikes",12),rope:count("rope"),food:count("rations")+count("ironration"),
        ammo:sheet.arrows,launcher:sheet.missile}};
    };
    // Kurt (25 Nov 2026), by Book III's "what portion of a turn": a try at forcing a door, or listening at one, is a quarter turn
    const quarterOf = (turnFeet) => Math.max(D.SQUARE_FEET, Math.ceil(turnFeet / 4));
    let journalDay;
    const say = (text, readers = null, kind = "event", extra = {}) => log(tx, p, camp, text, readers, { kind, journalDay, journalDungeon: true, ...extra });
    const owners = (list) => [...new Set(list.map((c) => c.owner).filter(Boolean))];

    // Only expose discovered stock to a party standing in that room.
    const roomHere = st => D.cellAt(L,st.x,st.y)==="r" ? D.roomAt(L,st.x,st.y)?.id : null;
    const accessible = room => room && (!L.stock?.[room]?.monster || doc.cleared[room]);
    const locked = room => (L.ossuary && sealed(room,doc)) || (L.barracks && payrollLocked(room,doc.seals)) || (L.warrens && flooded(room,doc));
    const cache = st => {
      const room = roomHere(st), t = L.stock?.[room]?.treasure;
      if (!accessible(room) || !t?.revision || locked(room)) return null;
      return { room, revision:t.revision, ...rules.recovery.inspect(t) };
    };
    const sequence = () => (doc.nextRecovery = (doc.nextRecovery ?? 0)+1);
    const writeStock = (room, t) => {
      L.stock[room].treasure = t;
      // Undoing an unrelated map edit must never replenish a claimed cache.
      for (const snap of L.undo ?? []) if (snap.stock?.[room]) snap.stock[room].treasure = t;
      tx.set(dungeonPath(cid,lid),clean({...L, updatedAt:now()}));
    };
    const preview = (member,credit) => {
      const { gained, level, up, limited } = rules.recovery.forecast(member,Math.floor(credit+1e-8),member.hp);
      return { gained, level, up, limited };
    };
    const recoveryView = (pt,st) => {
      const stock = cache(st), summary = rules.recovery.tally(pt.members);
      if (!stock && !summary.bags.length) return {};
      return { stock, haulValue:summary.value, carriers:pt.members.map(c=>({
        projected:preview(c,summary.credit.get(c.id)),
        id:c.id,name:c.name,load:roster.sheetFor(c).load,
        hauled:(c.haul ?? []).reduce((n,b)=>n+rules.inventoryWeight(b),0)
      })) };
    };

    /** The level and its parties as this viewer may know them. */
    const view = () => {
      const field=D.hearing(L,doc);
      const mineHere = below().some((c) => owns(c, uid));
      const parties = P.partiesOf(below(), cellKey).map((pt) => {
        const st = stateOf(pt), rate = rateOf(pt), feet = D.turnFeet(rate), within = ref || pt.members.some((m) => owns(m, uid));
        const rest = rules.restDue({ turnsSinceRest: st.sinceRest, fledOrPursuedSinceRest: st.fled }), enc = pt.leader.encounter?.underground ? pt.leader.encounter : null;
        const dark=darkParty(pt);
        const room = within && !dark && (L.barracks || L.warrens || L.ossuary) ? roomHere(st) : null;
        return clean({ ...(room && L.ossuary ? {ossuary:ossuaryCard(room,doc,L.stock?.[room]?.treasure)} : {}),
          ...(room && L.warrens ? {warrens:warrensCard(room,doc,L.stock?.[room]?.treasure)} : {}), ...(room && L.barracks ? {barracks:roomCard(room,doc.seals,L.stock?.[room]?.treasure)} : {}), ...(within && !dark ? recoveryView(pt,st) : {}), dark, stepCost:dark?20:10, id: pt.id, membership: membership(pt), at: { x: st.x, y: st.y }, day: Math.max(...pt.members.map((m) => Math.max(m.day ?? 1, camp.day ?? 1))), turn: st.turn, rate, feet, spent: st.spent, left: Math.max(0, feet - st.spent), quarter: quarterOf(feet), sinceRest: st.sinceRest,
          ...(within && field.has(D.key(st.x,st.y))?{noiseNearby:true}:{}),
          checkFaces:faces,restDue: rest.due, restTurns: rest.restTurns - (st.rested ?? 0), restIn: Math.max(0, 5 - st.sinceRest), walks: P.mayWalk(pt, uid, { referee: ref, owns }),
          level:info.level, nextLevel:DUNGEONS[info.below]?.level ?? null,
          canBacktrack: within && st.trail.some(([x,y])=>x!==st.x || y!==st.y),
          stairs: D.stairsAt(L, st.x, st.y)?.dir ?? null, onDoor: D.DOOR.has(D.cellAt(L, st.x, st.y)),
          doors: D.doorsBeside(L, st.x, st.y).filter(c=>!dark || D.isSeen(doc.seen,c.x,c.y)).map((c) => ({ ...c, side: D.sideOf({ x: st.x, y: st.y }, c), listened: st.listened.includes(`${c.x},${c.y}@${st.turn}`) })),
          meeting: enc ? (within ? enc : { kind: enc.kind }) : null, ...(ref ? { checks: st.checks } : {}),
          abreast:widthOf(pt), trail: (st.trail ?? []).slice(-12), leader: pt.leader.id,
          members: marching(pt.members).map((m, i) => ({ id: m.id, name: m.name ?? "", rank: Math.floor(i / widthOf(pt)), owner: m.owner ?? null, cls: m.cls ?? null, level: m.level ?? 1, mine: ref || owns(m, uid), ...(within ? supplies(m) : {}), ...(within || roster.levelOf(m, uid) >= roster.OWNERSHIP.OBSERVER ? { hp: m.hp ?? 0, maxHp: m.maxHp ?? 0 } : {}) })) });
      });

      const roomAlert=id=>{
        if(doc.cleared[id] || doc.peace?.[id])return null;
        const room=L.rooms.find(r=>r.id===id);
        for(const [site,a] of field){
          const [x,y]=site.split(",").map(Number);
          if(room && D.roomAt(L,x,y)===room)return a.reason;
        }
        return null;
      };
      const shown = (c) => ref || D.isSeen(doc.seen, c.x, c.y);
      return clean({ lid, name: L.name, level: L.level, status: L.status, width: L.width, height: L.height, full: ref,
        cells: ref || mineHere ? (ref ? L.cells : D.maskedCells(L, doc.seen, found)) : null, ...(ref ? { seen: doc.seen, dungeonMode:mode,
          patrolTurn:doc.patrolTurn??0,alarms:doc.alarms??[],
          populations:[
            ...Object.entries(L.stock??{}).filter(([,v])=>v?.monster).map(([id,v])=>({
              site:id,alert:roomAlert(id),kind:v.monster.name,number:doc.cleared[id]?0:doc.numbers[id]??null,
              status:doc.cleared[id]?"Cleared":doc.peace?.[id]?"Peace":"Room occupants"})),
            ...Object.entries(doc.roam??{}).map(([site,b])=>({site,kind:b.kind,number:b.number,status:"Patrol",alert:field.get(site)?.reason,previous:b.previous,wounded:b.wounds?.length??0}))
          ] } : {}),
        stairs: (L.stairs ?? []).filter(shown), sprung: doc.sprung.filter(shown), found: [...found].map((k) => { const [x, y] = k.split(",").map(Number); return { x, y }; }), parties });
    };
    const done = (out = {}) => ({ ok: true, ...out, delve: view() });

    if (op === "delve") return done();
    if (op === "delveMode") {
      if(!ref) return refuse("forbidden","Only the referee sets dungeon encounter sizes.");
      if(typeof data.mode!=="string" || !Object.hasOwn(D.ENCOUNTER_MODES,data.mode))
        return refuse("bad-request","Choose a dungeon encounter mode.");
      if(data.previous!==mode) return refuse("stale","Another referee changed the encounter mode.");
      mode=data.mode;
      tx.set(p.campaign,{...stored,dungeonMode:mode});
      return done({text:D.ENCOUNTER_MODES[mode]+" applies to new groups on all dungeon levels."});
    }
    if (op === "delveIdentify") {
      if (!ref) return refuse("forbidden","Only the referee identifies items.");
      const ch = byId(data.id), original = doc.relics?.[data.item];
      const it = ch?.valuables?.find(i=>i.id===data.item && i.lid===lid && i.kind==="magic");
      if (!it || !original || it.identified) return refuse("bad-request","That item is no longer unidentified.");
      const valuables = ch.valuables.map(i=>i===it ? {...i, name:original.name, identified:true, details:original} : i);
      put(ch.id,{...ch,valuables});
      say(ch.name+" identifies "+original.name+".",owners([ch]));
      return {ok:true,character:byId(ch.id)};
    }

    /* ---------- going down ---------- */
    if (op === "delveEnter") {
      if(info.above)return refuse("bad-request","Enter Fosscraig through Level 1.");
      if (L.status !== "open") return refuse("bad-request", "the level isn't open to the players yet");
      const above = all.filter((c) => !c.under), pt = P.partyOf(above, String(data.id ?? ""), hexKey);
      if (!pt) return refuse("not-found", "no such party on the map");
      if (!P.mayWalk(pt, uid, { referee: ref, owns })) return refuse("forbidden", "the party's leader takes it down");
      if (pt.hex !== placeKey(info.place)) return refuse("bad-request", `the stairs are at ${info.place}`);
      if (pt.members.some((m) => m.doing === "encounter")) return refuse("bad-request", "an encounter waits on the referee");
      const burden = pt.members.find(m => roster.sheetFor(m).move === 0);
      if (burden) return refuse("bad-request", burden.name + " is overloaded. Reduce the load before descending.");
      const at = D.entrance(L); if (!at) return refuse("bad-request", "the level has no stairs up");
      doc.seen = camp.ambientLight ? D.reveal(L, doc.seen, at.x, at.y, found) : landingOnly(doc.seen,at.x,at.y);
      const st = { lid, x: at.x, y: at.y, turn: 1, spent: 0, sinceRest: 0, rested: 0, fled: false, viaDoor: false, trail: [[at.x, at.y]], listened: [], checks: [] };
      // Book III, Time: a dungeon expedition is a week (the preparations and a day's descent). Kurt (25 Nov 2026): charged
      // on going down, and the one week covers every descent until the character next rests in town.
      const d0 = camp.day ?? 1, fresh = pt.members.filter((m) => !m.expedition), dayAfter = (m) => (m.day ?? d0) + (m.expedition ? 0 : U_WEEK);
      const told = fresh.length ? ` The expedition takes a week${fresh.length < pt.members.length ? ` (${names(fresh)})` : ""}: it is day ${Math.max(...pt.members.map(dayAfter))}.` : "";
      for (const m of pt.members) put(m.id, { ...m, delveLight:null, restDays: 0, under: st, doing: "dungeon", where: L.name, encounter: null, day: dayAfter(m), expedition: true,
        activeDescent:rules.recovery.beginDescent(m,info.place,dayAfter(m),info.level,pt.members.map(x=>x.name)) });
      save(); say(`${names(pt.members)} went down the stairs into ${L.name}.${told}`, null, "travel", { journalDay: Math.max(d0, ...pt.members.map(dayAfter)), arrive: L.name, owners: owners(pt.members) });
      return done();
    }

    const many = op === "delveParty";
    const ids = many && Array.isArray(data.ids) ? [...new Set(data.ids.filter((x) => ID.test(x ?? "")))].slice(0, 12) : ID.test(data.id ?? "") ? [data.id] : [];
    if (!ids.length) return refuse("bad-request", "which character?");
    for (const id of ids) { const ch = byId(id); if (!ch) return refuse("not-found", "no such character"); if (ch.under?.lid !== lid) return refuse("bad-request", `${ch.name || "he"} isn't on this level`); }

    // Verify source and destination before changing any character.
    if (data.groups && [...ids, ...(data.with ? [data.with] : [])].some(id => {
      const group = partyOf(id);
      return !group || data.groups[id] !== membership(group);
    })) return refuse("stale", "Party or location changed. Review the party and try again.");
    if (op === "delveParty") {
      if (!ref && ids.some((id) => !owns(byId(id), uid))) return refuse("forbidden", "not your character");
      const target = data.with != null && ID.test(data.with) ? partyOf(data.with) : null;
      if (data.with != null && !target) return refuse("not-found", "no such party");
      if (ids.some(id => partyOf(id)?.members.some(m => m.encounter)) || target?.members.some((m) => m.encounter)) return refuse("bad-request", "a meeting waits: the party stays as it is until it's settled");
      if(overLimit(camp,[...ids.map(byId),...(target?.members??[])]))return refuse("full","Each player may field up to "+limitOf(camp)+" adventurers in a party.");
      const g = P.regroup(below(), ids, target ? target.id : null, cellKey);
      if (!g.ok) return refuse("bad-request", g.error.replace("hex", "square"));
      const st = target ? stateOf(target) : null;
      const joined = target ? [...target.members, ...ids.map(byId)] : ids.map(byId), met = Math.max(...joined.map((m) => Math.max(m.day ?? 1, camp.day ?? 1)));
      // Each owner subscribes to their own characters. Notify the remaining
      // members too, even when their leader and position did not change.
      const affected = new Set([...ids, ...(target ? [target.id] : [])]
        .flatMap(id => partyOf(id)?.members.map(m => m.id) ?? []));
      for (const id of affected) if (!Object.hasOwn(g.set,id)) put(id,byId(id));
      for (const [id, pid] of Object.entries(g.set)) put(id, { ...byId(id), party: pid, ...(st && ids.includes(id) ? { under: { ...st, lid } } : {}) });
      for (const m of joined) if ((byId(m.id).day ?? null) !== met) put(m.id, { ...byId(m.id), day: met }); // meeting below: whoever is behind is moved up to the later day
      journalDay = met;
      say(target ? `${names(ids.map(byId))} joined ${target.leader.name}'s party.` : `${names(ids.map(byId))} went ${ids.length === 1 ? "his" : "their"} own way underground.`, null, "party");
      return done({ party: g.party });
    }

    const pt = partyOf(ids[0]); if (!pt) return refuse("bad-request", "he isn't exploring");
    journalDay = Math.max(camp.day ?? 1, ...pt.members.map(m => m.day ?? 1));
    const walks = P.mayWalk(pt, uid, { referee: ref, owns });
    const st = stateOf(pt), at = { x: st.x, y: st.y }, rate = rateOf(pt), feet = D.turnFeet(rate);
    const enc = pt.leader.encounter?.underground ? pt.leader.encounter : null;
    const dark=darkParty(pt), stepCost=dark?20:D.SQUARE_FEET;
    const who = names(pt.members), solo = pt.members.length === 1 ? "s" : "";

    // New pages include what the caller saw. Reject stale commands within
    // the same transaction, even when two tabs both believed they could act.
    if ((walks || op==="delveLight") && data.expected) {
      const a=data.expected, order=marching(pt.members).map(m=>m.id);
      if ((a.dark!=null && a.dark!==dark) || (a.abreast!=null && a.abreast!==widthOf(pt)) || pt.id!==a.id || pt.leader.id!==a.leader || at.x!==a.x || at.y!==a.y || st.turn!==a.turn ||
          st.spent!==a.spent || feet!==a.feet || !Array.isArray(a.order) ||
          order.length!==a.order.length || order.some((id,i)=>a.order[i]!==id))
        return refuse("stale","Party position, order or turn changed. Check the updated map.");
    }
    if (op==="delveLight") {
      const bearer = byId(ids[0]);
      if (!ref && !owns(bearer,uid)) return refuse("forbidden","Choose your own character.");
      if (data.source==="pass") {
        const target=pt.members.find(m=>m.id===data.target);
        if (!target || target.id===bearer.id || (!ref && !owns(target,uid)))
          return refuse("forbidden","Choose another character you control in this party.");
        if (!data.expected || enc || target.delveLight || bearer.delveLight?.source!=="torch" ||
            data.started!==bearer.delveLight.started)
          return refuse("stale","Check the current torch bearer first.");
        setParty(pt,st,m=>m.id===bearer.id?{delveLight:null}:m.id===target.id?{delveLight:bearer.delveLight}:{});
        const text=bearer.name+" passes the burning torch to "+target.name+".";
        say(text,owners(pt.members),"travel");
        return done({text});
      }
      if (data.source==="extinguish") {
        if (!data.expected || enc || !bearer.delveLight || data.started!==bearer.delveLight.started)
          return refuse("stale","Check the current light first.");
        setParty(pt,st,m=>m.id===bearer.id?{delveLight:null}:{});
        const text=bearer.name+" puts out the "+bearer.delveLight.source+".";
        say(text,owners(pt.members),"travel");
        return done({text});
      }
      if (!data.expected || enc || pt.members.some(m=>m.delveLight))
        return refuse("stale","Check the party and its current light first.");
      const pack = supplies(bearer).pack;
      const torch = data.source==="torch";
      if (!torch && (data.source!=="lantern" || !pack.lanterns))
        return refuse("bad-request","A lantern and oil must be in the same pack.");
      const key = torch ? "torches" : "oil";
      const items = bearer.items.slice();
      const i = items.findIndex(it=>it.key===key && it.units>0);
      const index = i>=0 ? i : items.findIndex(it=>it.key===key && it.units==null);
      if (index<0) return refuse("bad-request",torch?"No torches left.":"No oil left.");
      const [it] = items.splice(index,1);
      if (it.qty>1) items.push({...it,qty:it.qty-1});
      const units = (it.units??(torch?6:1))-1;
      if (units>0) items.push({...it,qty:1,units});
      const remaining = torch?6:24;
      // Notify every owner through their own character subscription.
      setParty(pt,st,m=>m.id===bearer.id?{items,delveLight:{source:data.source,remaining,started:now()}}:{});
      doc.seen=D.reveal(L,doc.seen,at.x,at.y,found);
      save();
      const text = bearer.name+" lights a "+data.source+" for "+remaining+" turns.";
      say(text,owners(pt.members),"travel");
      return done({text});
    }
    if (enc && (op==="delveMarch" || op==="delveLead")) return refuse("bad-request","Answer the encounter first.");
    if (op === "delveMarch") {
      if (!walks) return refuse("forbidden", "the party's leader sets the marching order");
      if(camp.live?.fid && pt.members.some(m=>isLive(camp,m.encounter?.fid)))return refuse("bad-request","Finish the fight first.");
      if(data.abreast!==undefined && ![1,2,3].includes(data.abreast))return refuse("bad-request","Choose one to three abreast.");
      const mine = new Set(pt.members.map((m) => m.id)), asked = [...new Set((Array.isArray(data.order) ? data.order : []).map(String))].filter((id) => mine.has(id));
      if(data.abreast!==undefined && (asked.length!==mine.size || data.order?.length!==mine.size))return refuse("stale","Review the current party order.");
      if (!asked.length) return refuse("bad-request", "which order?");
      const order = [...asked, ...marching(pt.members).map((m) => m.id).filter((id) => !asked.includes(id))];
      order.forEach((id, i) => put(id, { ...byId(id), march: i, abreast:data.abreast??widthOf(pt) }));
      return done({ order });
    }

    if (op === "delveLead") {
      if (!ref && !owns(pt.leader, uid)) return refuse("forbidden", "only the leader's player hands the lead on");
      // Freeze the effective order before changing the leader-first service list.
        const g = P.lead(below(), ids[0], cellKey);
        marching(pt.members).forEach((m,march)=>put(m.id,{...byId(m.id),party:g.party,march,abreast:widthOf(pt)}));
      say(`${byId(ids[0]).name} leads the party now.`, null, "party");
      return done({ party: g.party });
    }

    // Preserve rolls from the tables. Older meetings only stored the range
    // in the title, so use its lower bound until a new encounter is rolled.
    const headsOf = monster => {
      const range=rowOf(monster.name ?? monster.kind)?.heads ?? [5,12];
      return Number.isInteger(monster.heads) && monster.heads>=range[0] && monster.heads<=range[1]
        ? monster.heads : range[0]===5 ? 6 : range[0];
    };
    // Book III, p.11. Roll once when the group is encountered. The roster
    // stays in deployment order so casualties and reserves keep their roles.
    const escort = (monster,man) => {
      const row=rowOf(monster.name);
      if(!man || !row?.retinue) return null;
      const wizard=man.cls==="magic-user";
      const apprentices=rollDie(4), guards=d6();
      return [
        {...man,name:wizard?"Wizard":"Evil High Priest",role:"leader"},
        ...Array.from({length:guards},(_,i)=>({cls:"fighter",level:3+rollDie(3),role:"guard",name:"Bodyguard "+(i+1)})),
        ...Array.from({length:apprentices},(_,i)=>({
          ...rowOf(wizard?"Enchanters":"Evil Priests").npc,role:"apprentice",
          name:(wizard?"Enchanter ":"Evil Priest ")+(i+1)
        }))
      ];
    };
    const prepare = (spec) => {
      const slots=rules.slotsFor(spec.cls,spec.level);
      const picks=spec.cls==="cleric" ? [["protectionEvil"],["holdPerson"]]
        : [["sleep","protectionEvil"],[],["fireBall","holdPerson","lightningBolt"]];
      return picks.flatMap((list,i)=>list.length ? Array.from({length:slots[i]??0},(_,j)=>list[j%list.length]) : []);
    };
    const groupName = (kind,band) => band ? oneOf(kind)+"’s "+(band.some(x=>x.role==="leader")?"company":"surviving escort") : kind;
    /** A meeting: who is surprised, how far off, how many. */
    const record=(state,details)=>{
      const report={day:pt.leader.day??camp.day??1,turn:state.turn,party:names(pt.members),
        site:D.key(state.x,state.y),...details};
      doc.generation=[report,...(doc.generation??[])].slice(0,40);
    };
    const meet = (state, monster, source, room = null) => {
      const key=room?.id??null;
      if(key && doc.residents?.[key]?.name===monster.name) monster=doc.residents[key];
      const m=monsterOf(monster);
      // Stock by floor area, independent of the size of the first visiting party.
      const area=room && (room.area??room.w*room.h*100);
      const partySize=room ? (area<=400?1:area<=900?4:7) : pt.members.length;
      const man = npcOf(monster);
      // A room belongs to the shared level. Never scale survivors or reroll
      // an established population when a different party enters.
      const saved=key ? doc.numbers[key] : null;
      const band=source==="returning" ? monster.escort : key && doc.escorts?.[key] ||
        (saved==null ? escort(monster,man) : null);
      if(key && band) (doc.escorts??={})[key]=band;
      const quantityDice=[];
      const number = band?.length ?? (source==="returning" ? monster.number : saved ?? (man ? 1 : D.dungeonNumber({
        key:m?.key ?? monster.key ?? (monster.name==="Thouls" ? "thoul" : null),
        table:monster.table, depth:L.level, mode, hd:m?.hd?.count ?? 1, partySize
      },n=>{const v=rollDie(n);quantityDice.push("d"+n+"="+v);return v;})));
      const existing=saved!=null || source==="returning";
      if (key) {
        doc.numbers[key] = number;
        (doc.residents??={})[key]=clean({...monster,key:m?.key??monster.key});
      }
      // Kurt (25 Nov 2026), Book III's "this will disallow them rapid reaction": those who forced the door get nothing from
      // surprise. What is behind it can still be surprised (coming through a door), and the rest of the party gains by it;
      // with every member at the door, nobody does.
      // End-of-turn meetings see the same remaining fuel as setParty.
      const elapsed=Math.max(0,state.turn-st.turn);
      const lit=pt.members.some(m=>(m.delveLight?.remaining??0)>elapsed);
      const throughDoor=source!=="wandering" && !!state.viaDoor;

      const alarm=D.hearing(L,doc).get(D.key(state.x,state.y));
      const noisy=!!alarm;
      const partyD6=d6(), monstersD6=d6();
      const rolled=U.surpriseUnderground({partyD6,monstersD6,partyLit:lit,throughDoor,monstersAware:noisy});
      const forcers=throughDoor ? (state.forcers??[]).filter(id=>pt.members.some(c=>c.id===id)) : [];
      const wasted=rolled==="monsters" && forcers.length>=pt.members.length;
      const surprise=wasted ? null : rolled;
      const sight=U.sightingFeet(rng,!!surprise);
      // A moving patrol approached from a real square. Do not reveal an
      // unmapped route or randomly put this band down another passage.
      let approach=null;
      if(source==="returning" && monster.arrivingFrom){
        const from=D.approaches(L,state,10,doc.seen,found).find(p=>D.key(p.x,p.y)===monster.arrivingFrom);
        const back=state.trail.at(-2);
        if(from)approach={...from,rear:!!back && D.key(...back)===monster.arrivingFrom};
      }else if(!room)approach=D.rollApproach(L,state,sight,doc.seen,found,state.trail,rollDie);
      const feetOff=room ? Math.min(sight,Math.max(room.w,room.h)*10) : approach?.feet??10;
      const detection={lit,noisy,alerted:!!alarm,throughDoor,partyD6,monstersD6,wasted,sight};
      const e = clean({ underground: true, lid, type: source, canTalk:rules.talksAtAll(m?.mind?.intelligence ?? (man ? "intelligent" : "unknown")), kind: monster.name, ...(band?{escort:band}:{}), ...(m?.key==="hydra"?{heads:headsOf(monster)}:{}), monsterKey: m?.key ?? monster.key ?? null, number, max: number, approach, detection, feet: feetOff, yards: null, surprise,
        forcers: forcers.length ? forcers : null, room: key, roomRev:key?doc.roomRevs?.[key]??null:null, turn: state.turn, monsterMove: m?.move?.ground ?? (man && man.cls !== "magic-user" ? 6 : 12), partyMove: rate, where: L.name, day: camp.day ?? 1, choice: null, outcome: null, log: [] });
      record(state,{source:room?"Room "+key:existing?"Returning patrol":"New patrol",kind:e.kind,
        species:m?.name,number,heads:e.heads,type:monster.table?"Table "+monster.table:null,
        dice:existing?"Saved population":band?"Fixed roster":quantityDice.join(", ")||"Single",
        mode:existing?null:mode,range:feetOff+" ft",surprise,surpriseDice:[partyD6,monstersD6],
        light:lit,approach:approach?.direction,noise:noisy,wasted});
      say(`${L.name}, turn ${state.turn}: ${who} ${source === "room" ? "came upon" : "met wandering"} ${groupName(monster.name,band)} (${number}) at ${feetOff} feet${approach?" from the "+approach.direction+(approach.rear?" (rear)":""):""}. ${lit?"Light burning.":"No active light."}${alarm?.reason==="Battering a door"?" The failed door attempt warned them.":alarm?" They are already on alert.":""} ${surprise === "party" ? "The party is surprised." : surprise === "monsters" ? "The party surprised them." : wasted ? "They were surprised, but the party was at the door and could not use it." : "Neither side is surprised."}`, null, "meeting");
      return e;
    };
    /** The meeting comes to blows: the game opens the fight on this part of the level. Returns its id, or null where it can't (no stats). */
    let why = "";
    const waits = () => `The referee opens the fight (${why}).`;
    // some of them with no room to stand (a small room, a narrow passage): the fight opens with those that fit, and says so
    let crowd = "";
    const toBlows = (state, e) => {
      const m = monsterOf({ key: e.monsterKey, name: e.kind }), n = Math.max(0, Math.min(rules.reserves.FRONT, Math.trunc(Number(e.number)) || 0));
      const fighters = marching(pt.members).filter((c) => (c.hp ?? 1) > 0);
      // v1.581.00: a man of a class and level fights as a character of that class; casters also use their prepared combat spells
      const man = m ? null : npcOf({ name: e.kind });
      const specs=man ? e.escort ?? Array.from({length:e.number},(_,i)=>({...man,name:e.number>1 ? oneOf(e.kind)+" "+(i+1) : oneOf(e.kind)})) : [];
      const men2=specs.map(spec=>W.classedNpc(spec,{roll:rollDie,hitDiceFor:rules.hitDiceFor,name:spec.name}));
      why = !openFightIn ? "the fight service isn't there" : camp.live && !camp.live.encounter ? "A referee or legacy battle is open" : !m && !men2.length ? `${e.kind} have no fighting statistics yet` : !n ? "none of them came" : !fighters.length ? "no one in the party can fight" : "";
      if (why) return null;
      // his hired men (v1.575.00) stand behind the characters, each a normal man in his type's kit, moved by his master's player
      const men = M ? fighters.flatMap((c) => M.soldiersOf(c.troops).map((rec) => ({ rec, by: c }))) : [];
      // Preserve legacy room openings until the party explicitly sets a formation.
      const layout = size => D.fightSetup(L, { approach:e.approach, abreast:pt.leader.abreast, at: { x: state.x, y: state.y }, trail: (state.trail ?? []).map(([x, y]) => ({ x, y })), feet: e.feet ?? 60, room: e.room && !e.pursuit ? (L.rooms ?? []).find((r) => r.id === e.room) ?? null : null, found, seen: doc.seen, party: [...fighters, ...men].map(() => 1), monsters: Array(n).fill(size) });
      let footprint=m?.size ?? 1, lay=layout(footprint);
      // A worm can extend lengthwise down a 10-foot passage. Keep the
      // full footprint wherever possible and never place it through walls.
      if(m?.key==="purple-worm" && !lay.monsters.some(Boolean)){
        footprint=D.CELLS_PER_SQUARE;
        lay=layout(footprint);
      }
      if(e.escort){
        // Assign guards the closest legal cells without changing roster
        // indices, which also link the survivors to their saved wounds.
        const distance=p=>Math.min(...lay.party.filter(Boolean).map(a=>Math.hypot(a.x-p.x,a.y-p.y)));
        const cells=lay.monsters.filter(Boolean).sort((a,b)=>distance(a)-distance(b));
        const placed=specs.slice(0,cells.length);
        lay.monsters=placed.map(spec=>spec.role==="guard" ? cells.shift() : cells.pop());
      }
      const figures = []; let id = 1;
      fighters.forEach((c, i) => { const at = lay.party[i], f = roster.toFigure(c, { id: id++, side: "A" }); figures.push({ ...f, ...(at ? { x: at.x, y: at.y, facing: at.facing, placed: true } : { placed: false }) }); });
      men.forEach(({ rec, by }, i) => { const at = lay.party[fighters.length + i], f = roster.toFigure(rec, { id: id++, side: "A" }); figures.push({ ...f, hpSet: false, hiredBy: by.id, troop: rec.troop, ...(at ? { x: at.x, y: at.y, facing: at.facing, placed: true } : { placed: false }) }); });
      if (!m) lay.monsters.forEach((at, i) => { if (at) { const f = roster.toFigure(men2[i], { id: id++, side: "B" }); figures.push({ ...f, charId: null, npc: true, magic: men2[i].magic,
        ...(specs[i].role ? {escortRole:specs[i].role} : {}),
        ...(specs[i].cls==="fighter" ? {} : {hostileCaster:true,remembered:prepare(specs[i])}), x: at.x, y: at.y, facing: at.facing, placed: true }); } });
      else lay.monsters.forEach((at, i) => {
        if(!at) return;
        const heads=m.key==="hydra" ? headsOf(e) : null;
        figures.push({ id: id++, side: "B", kind: "monster", monsterKey: m.key, name: heads ? heads+"-headed Hydra "+(i+1) : `${m.name} ${i + 1}`,
          ...(heads ? {heads,hp:heads*6,maxHp:heads*6,hpSet:true} : {}), ac: m.ac, size: footprint, stance: "attack", target: null, action: "melee", x: at.x, y: at.y, facing: at.facing, placed: true }); });
      if (!figures.some((f) => f.side === "B") || !figures.some((f) => f.side === "A" && f.placed)) { why = "there is no room to stand them on the map here"; return null; }
      restoreDefenders(doc,e.room,figures);
      if(e.returning){
        const old=doc.roam?.[e.returning];
        if(!old || old.fid!==e.bandId){why="the band has moved on";return null;}
        restoreDefenders({wounds:{band:old.wounds}},"band",figures);
      }
      const stood = figures.filter((f) => f.side === "B").length, left = fighters.filter((_, i) => !lay.party[i]).map((c) => c.name), back = men.filter((_, i) => !lay.party[fighters.length + i]).length;
      const waitingRanks=men2.slice(stood).map((rec,i)=>({
        ...roster.toFigure(rec,{id:0,side:"B"}),charId:null,npc:true,magic:rec.magic,
        ...(specs[i+stood].role?{escortRole:specs[i+stood].role}:{}),
        ...(specs[i+stood].cls==="fighter"?{}:{hostileCaster:true,remembered:prepare(specs[i+stood])})
      }));
      const reserveWounds=(e.room?doc.wounds?.[e.room]:doc.roam?.[e.returning]?.wounds)?.slice(stood)??[];
      crowd = `${stood < e.number ? ` Only ${stood} of the ${e.number} in the ${groupName(e.kind,e.escort)} have room to come at the party; ${e.number - stood} wait in reserve to reinforce as space opens.` : ""}${left.length ? ` ${left.join(", ")} had no room to stand and must be placed.` : ""}${back ? ` ${back} of the ${men.length} men-at-arms had no room to stand and wait to be placed.` : ""}`;
      if(e.detection && e.surprise && !e.parleyed && !e.choice){
        const side=e.surprise==="party"?"B":"A";
        const blocked=figures.filter(f=>f.side==="A" && e.forcers?.includes(f.charId)).map(f=>f.id);
        lay.terrain.opening={side,blocked};
      }
      if(e.approach) lay.terrain.approach=e.approach;
      const ownerByCharacter = new Map(fighters.map((c) => [c.id, c.owner]));
      const control = Object.fromEntries(figures.map((f) => {
        if (f.side === "B") return [f.id, "game"];
        const owner = ownerByCharacter.get(f.charId ?? f.hiredBy) ?? fighters[0].owner;
        return [f.id, owner && !isReferee(camp, owner) ? owner : "referee"];
      }));
      const fid = `delve-${now().toString(36)}-${rollDie(1000000).toString(36)}`;
      const r = openFightIn(tx, { cid, fid, title: `${groupName(e.kind,e.escort)} \u00b7 ${L.name} \u00b7 turn ${state.turn}`, uid, camp, control, extra: { delve: { lid, ...(!e.room || e.number>stood || e.number>=20 ? {number:e.number}:{}), ...(e.escort?{escort:e.escort}:{}), room: e.room ?? null, ...(e.room?{}:{origin:D.key(state.x,state.y),
          returning:e.returning??null, kind:e.kind, monsterKey:m?.key??e.monsterKey??null, ...(m?.key==="hydra"?{heads:headsOf(e)}:{}) }) } },
        state: { figures, ...(waitingRanks.length?{waitingRanks}:{}), ...(reserveWounds.length?{reserveWounds}:{}), nextId: id, phase: "setup", round: 0, step: "init", firstSide: null, contacts: new Map(), winner: null, width: D.FIGHT_W, height: D.FIGHT_H, walls: lay.walls, terrain: lay.terrain, chests: [] } });
      if (!r.ok) { why = r.error ?? "the fight couldn't be opened"; return null; }
      tx.set(`oddCampaigns/${cid}`, clean(addBattle(stored,fid,now(),control)));
      const armed = figures.filter((f) => f.npc && f.magic?.length);
      if (armed.length) say(`${armed.map((f) => `${f.name} (${roster.CLASS_LABEL?.[f.cls] ?? f.cls} ${f.level}) has magic: ${f.magic.join(", ")}`).join("; ")}. Book II's 5% a level; which item, and what it does in the fight, is the referee's to apply.`, [], "ruling");
      return fid;
    };
    // A meeting pins a patrol to its current contact square.
    // Its token changes on settlement, invalidating other pending meetings.
    const token=()=> "patrol-"+(doc.patrolSerial=(doc.patrolSerial??0)+1);
    const patrol=(state,onTurn=false,arrived=false)=>{
      const returning=D.key(state.x,state.y), old=doc.roam?.[returning];
      if(old?.number>0) return {...meet(onTurn?{...state,viaDoor:false}:state,{...old,name:old.kind,key:old.monsterKey,arrivingFrom:arrived?old.previous:null},"returning"),
        returning,bandId:old.fid};
      const trace=[];
      const e=meet(state,U.rollDungeonMonster(L.level,rng,trace),"wandering");
      doc.generation[0].tableDice=trace;
      const bandId=token();
      (doc.roam??={})[returning]=clean({fid:bandId,kind:e.kind,monsterKey:e.monsterKey,
        heads:e.heads,escort:e.escort,number:e.number,wounds:[]});
      return {...e,returning,bandId};
    };
    /** The turn ends: the count toward rest, the wandering-monster check on a d6. */
    const endTurn = (state, { resting = false } = {}) => {
      const roll = d6(), next = { ...state, turn: state.turn + 1, spent: 0, sinceRest: resting ? state.sinceRest : state.sinceRest + 1, checks: [...(state.checks ?? []), { turn: state.turn, roll }].slice(-6) };
      const arrived=D.advancePatrols(L,doc,below(),next,faces>0);
      const e = arrived || U.wanderingDue(roll,faces) ? patrol(next,true,arrived) : null;
      if(arrived)doc.generation[0].source="Alerted patrol";
      const check={turn:state.turn,checks:[roll],threshold:7-faces,action:op.slice(5)};
      if(e) Object.assign(doc.generation[0],check);
      else record(next,{source:"Patrol check",...check});
      return { state: next, roll, enc: e };
    };

    /* ---------- a meeting's answer ---------- */
    if (["delveEvade", "delveParley", "delveStand", "delveAdjust", "delveResolve"].includes(op)) {
      if (!enc) return refuse("bad-request", "no meeting waits");
      const every = (patch) => setParty(pt, st, (m) => patch(m));
      if(!walks && !ref) return refuse("forbidden","Only the leader can answer.");
      if(!ref && ["delveAdjust","delveResolve"].includes(op)) return refuse("forbidden","Only the referee can change the population.");
      const old=doc.roam?.[enc.returning];
      if(camp.live?.fid && all.some(({encounter:m})=>isLive(camp,m?.fid) && m.lid===lid &&
          (enc.room ? m.room===enc.room : enc.returning && m.returning===enc.returning)))
        return refuse("bad-request","the fight is on already");
      const gone=enc.room ? doc.cleared[enc.room] || doc.peace?.[enc.room] : enc.returning && !old;
      const changed=enc.room ? (enc.roomRev??null)!==(doc.roomRevs?.[enc.room]??null)
        : enc.returning && old?.fid!==enc.bandId;
      if(gone || changed){
        const room=enc.room && L.rooms.find(r=>r.id===enc.room);
        const fresh=gone ? null : room ? meet(st,L.stock[room.id].monster,"room",room) : patrol(st);
        every(()=>({encounter:fresh}));
        save();
        say(gone?"The opposition has moved on or been dealt with.":"The opposition has changed. Choose again.");
        return done({refreshed:true});
      }
      const disperse=()=>{ if(enc.returning) delete doc.roam[enc.returning]; };
      const makePeace=()=>{
        if(enc.room) (doc.peace??={})[enc.room]=true;
        else disperse();
        save();
      };
      if (op === "delveAdjust") {
        if(enc.escort) return refuse("bad-request","This escort has a fixed roster.");
        const number = data.number;
        if (!Number.isInteger(number) || number<0 || number>500)
          return refuse("bad-request","Enter a whole number from 0 to 500.");
        if (enc.room) doc.numbers[enc.room] = number;
        const adjusted = { ...enc, number, adjusted: true };
        if(enc.room){
          adjusted.roomRev=(doc.roomRevs??={})[enc.room]=token();
          if(doc.wounds?.[enc.room]) doc.wounds[enc.room]=doc.wounds[enc.room].slice(0,number);
          if(!number) doc.cleared[enc.room]=true;
        } else if(old){
          adjusted.bandId=old.fid=token();
          old.number=number;
          old.wounds=(old.wounds??[]).slice(0,number);
          if(!number) disperse();
        }
        adjusted.terms = passageTerms(adjusted,pt.leader,now());
        every(() => ({ encounter: number?adjusted:null })); save();
        say(`The referee makes it ${number} ${groupName(enc.kind,enc.escort)}.`, [], "ruling");
        return done({ number });
      }
      if (op === "delveResolve") {
        disperse();
        if (enc.room && data.cleared) {
          doc.cleared[enc.room]=true;
          doc.numbers[enc.room]=0;
          if(doc.wounds) delete doc.wounds[enc.room];
          if(doc.escorts) delete doc.escorts[enc.room];
        }
        every(() => ({ encounter: null, lastEncounter: { ...enc, outcome: enc.outcome ?? "passed" } })); save();
        say(data.cleared ? `The ${groupName(enc.kind,enc.escort)} are dealt with.` : `The referee let ${who} go on.`, [], "ruling");
        return done();
      }
      if (!walks) return refuse("forbidden", "the party's leader answers for it");
      // a meeting already come to blows with no fight open (one from before the game opened them itself, or one it couldn't open) may be stood again
      const noFight = op === "delveStand" && (!isLive(camp,enc.fid));
      if (enc.choice && !ref && !noFight) return refuse("bad-request", `the party already chose to ${enc.choice}`);
      if (op === "delveStand" && isLive(camp,enc.fid)) return refuse("bad-request", "the fight is on already");
      if (op === "delveParley" && data.offer != null) {
        const deal = negotiate(enc,pt.leader,data.offer);
        if (deal.error) return refuse("bad-request",deal.error);
        makePeace();
        every(deal.patch);
        say(deal.text,null,"meeting");
        return done({outcome:"friendly",reaction:"positive",text:deal.text});
      }
      if (op === "delveParley" && enc.parleyed) return refuse("bad-request", "the party has hailed them already");
      if (op === "delveStand") {
        const fid = toBlows(st, enc);
        every(() => ({ encounter: { ...enc, choice: "stand", outcome: "stand", fid, waits: fid ? null : why } }));
        // stood again with the fight still unopened for the same reason: nothing new to tell
        if (fid || enc.choice !== "stand" || enc.waits !== why) say(`${who} stand${solo} to meet the ${groupName(enc.kind,enc.escort)}. ${fid ? `The fight is on.${crowd}` : waits()}`, null, "meeting");
        return done({ outcome: "stand", fid, text: fid ? "The fight is on." : waits() });
      }
      if (op === "delveParley") {
        const m = monsterOf({ key: enc.monsterKey, name: enc.kind });
        const r = rules.encounterReaction(disposition(enc, m?.mind?.intelligence ?? (npcOf({ name: enc.kind }) ? "intelligent" : "unknown")), () => (rollDie(6) - 0.5) / 6);
        const text = r.rolled ? `2d6 = ${r.dice.join("+")}${r.mods?.total ? ` ${r.mods.total > 0 ? "+" : ""}${r.mods.total}` : ""} = ${r.total}: ${r.result}` : `no roll: ${r.why}`;
        const reaction = { result: r.result, total: r.total ?? null, dice: r.dice ?? null, why: r.why ?? null }, ER = rules.EncounterReaction ?? {};
        // the game reads the dice itself (Kurt: always): hostile, it is a fight; friendly, they let the party be; between, the party may negotiate, run or stand
        if (r.result === ER.NEGATIVE) {
          const fid = toBlows(st, {...enc,parleyed:true});
          every(() => ({ encounter: { ...enc, choice: "parley", outcome: fid ? "attacked" : "parley", reaction, fid } }));
          say(`${who} hail${solo} the ${groupName(enc.kind,enc.escort)}. Reaction ${text}. ${fid ? `They attack: the fight is on.${crowd}` : waits()}`, null, "meeting");
          return done({ outcome: fid ? "attacked" : "parley", reaction: r.result, text: `${text}. They attack.`, fid });
        }
        if (r.result === ER.POSITIVE) {
          makePeace();
          every(() => ({ encounter: null, lastEncounter: { ...enc, choice: "parley", outcome: "friendly", reaction } }));
          say(`${who} hail${solo} the ${groupName(enc.kind,enc.escort)}. Reaction ${text}. They let the party be.`, null, "meeting");
          return done({ outcome: "friendly", reaction: r.result, text: `${text}. They let the party be.` });
        }
        const wary = { ...enc, parleyed: true, reaction };
        wary.terms = passageTerms(wary,pt.leader,now());
        every(() => ({ encounter: wary }));
        say(`${who} hail${solo} the ${groupName(enc.kind,enc.escort)}. Reaction ${text}. They stand wary.${wary.terms ? " They will accept "+wary.terms.gp+" gp for passage." : ""}`, null, "meeting");
        return done({ outcome: "wary", reaction: r.result, text: `${text}. They stand wary.` });
      }
      // evade: Book III, Avoiding Monsters
      if (!U.mayAvoid({ monstersSurprisedParty: enc.surprise === "party", feet: enc.feet ?? Infinity, monstersSurprised: enc.surprise === "monsters" })) {
        const fid = toBlows(st, enc);
        every(() => ({ encounter: { ...enc, choice: "evade", outcome: "caught", fid, log: [`Surprised within ${U.NO_AVOID_FEET} feet: no getting away.`] } }));
        say(`${who} ${solo ? "was" : "were"} surprised within ${U.NO_AVOID_FEET} feet of the ${groupName(enc.kind,enc.escort)}: there is no getting away. ${fid ? `The fight is on.${crowd}` : waits()}`, null, "meeting");
        return done({ outcome: "caught", fid });
      }
      const stairRun=data.viaStairs===true;
      if(stairRun && D.stairsAt(L,at.x,at.y)?.dir!=="up")return refuse("stale","The party is no longer at the stairs up.");
      if(stairRun && !rate)return refuse("bad-request","The party cannot move with this load.");
      const trail=st.trail.map(([x,y])=>({x,y}));
      const flight=D.flightRoute(L,trail,at,D.turnFeet(rate,{flight:true})/D.SQUARE_FEET);
      const landing=flight.route.findIndex(c=>D.stairsAt(L,c.x,c.y)?.dir==="up");
      const route=stairRun ? [] : landing<0 ? flight.route : flight.route.slice(0,landing+1);
      const f=chase(route,at,enc,rate,D,U,L,d6);
      const {caught,lines}=f;
      const cut=trail.length-f.route.length-(trail.at(-1)?.x===at.x && trail.at(-1)?.y===at.y ? 1 : 0);
      const next = { ...st, x: f.end.x, y: f.end.y, turn: st.turn + 1, spent: 0, sinceRest: st.sinceRest + 1, fled: true, rested: 0, viaDoor: false, trail: [...st.trail.slice(0, Math.max(0, cut)), [f.end.x, f.end.y]].slice(-TRAIL) };
      // A pursuit ends on a different square. The pursuers come along
      // the chase path and neither side gets a second surprise opportunity.
      const behind=f.route.length>1 ? f.route.at(-2) : at;
      const approach=f.route.length ? D.approaches(L,next,10,doc.seen,found).find(c=>c.x===behind.x && c.y===behind.y)??null : enc.approach??null;
      const caughtMeeting={...enc,feet:10,pursuit:true,approach,surprise:null,choice:"evade",outcome:"caught"};
      const fid = caught ? toBlows(next,caughtMeeting) : null;
      setParty(pt, next, () => (caught ? { encounter: { ...caughtMeeting, fid, log: lines } } : { encounter: null, lastEncounter: { ...enc, choice: "evade", outcome: "escaped", log: lines } }));
      D.soundAlarm(doc,D.key(at.x,at.y),"Pursuit");
      save();
      say(`${who} ran from the ${groupName(enc.kind,enc.escort)}${f.route.length ? ", "+f.route.length*10+" feet back the way they came" : stairRun ? " at the stairs" : ""}. ${lines.join(" ")}${caught ? (fid ? ` Caught: the fight is on.${crowd}` : ` Caught. ${waits()}`) : " They got away; the next rest is doubled."}`, null, "meeting");
      return done({ outcome: caught ? "caught" : "escaped", log: lines, fid });
    }

    if (!walks) return refuse("forbidden", "the party's leader walks it; take your own out of the party to go your own way");
    if (enc) return refuse("bad-request", `the ${groupName(enc.kind,enc.escort)} must be answered first`);
    const rest = rules.restDue({ turnsSinceRest: st.sinceRest, fledOrPursuedSinceRest: st.fled });

    if (dark && (["delveSearch","delveTake"].includes(op) || (op==="delveStairs" && data.dir==="down")))
      return refuse("bad-request","Light a torch or lantern in Supplies first.");
    if (op === "delveTake") {
      if (rest.due || st.spent>0) return refuse("bad-request","Loading takes a full turn. Finish movement and any required rest first.");
      const stock = cache(st);
      if (!stock || data.room!==stock.room || data.revision!==stock.revision)
        return refuse("stale","The treasure changed. Check the room again.");
      const room = stock.room, t = L.stock[room].treasure;
      const source = {id:lid+"-"+t.revision,lid,room,opposition:doc.opposition?.[room] ?? L.level};
      const result = rules.recovery.pack(t,data,pt.members,source);
      if (result.error) return refuse("bad-request",result.error);
      const {bags,rest:remaining,secrets} = result;
      const empty = !remaining.gp && !remaining.sp && !remaining.gems.length && !remaining.jewelry.length && !remaining.magic.length;
      writeStock(room,empty ? null : {...remaining,revision:sequence()});
      doc.relics = {...doc.relics,...secrets};
      const end = endTurn(st);
      const loads = [];
      setParty(pt,end.state,m=>{
        const bag=bags.get(m.id);
        if (bag) loads.push(m.name+" took "+[bag.coins.gp && bag.coins.gp+" gp",bag.coins.sp && bag.coins.sp+" sp",...bag.items.map(i=>i.name)].filter(Boolean).join(", "));
        return {...(bag ? {haul:[...(m.haul ?? []),bag]} : {}), ...(end.enc ? {encounter:end.enc} : {})};
      });
      save();
      const text=loads.join(". ")+". "+(empty ? "Nothing remains." : "Treasure remains here.");
      say(L.name+", turn "+st.turn+" · "+text,owners(pt.members));
      if (Object.keys(secrets).length) say("Referee only · "+Object.entries(secrets).map(([k,i])=>k+" = "+i.name).join(", "),[],"ruling");
      return done({text,wandering:!!end.enc});
    }

    if (op === "delveStairs") {
      const stair=D.stairsAt(L,at.x,at.y);
      if(!stair || stair.dir!==data.dir)return refuse("stale","Check the party’s stair position.");
      const down=stair.dir==="down", target=down?info.below:info.above;
      if(!target)return refuse("bad-request",down?"No deeper level.":"Use Climb out to return to the ruin.");
      if(L.status!=="open")return refuse("bad-request","Open the level before taking the stairs.");
      if(rest.due)return refuse("bad-request","Rest before changing levels.");
      if(feet-st.spent<D.SQUARE_FEET)return refuse("bad-request","End the turn before taking the stairs.");
      if(pt.members.some(m=>m.encounter || roster.sheetFor(m).move===0))
        return refuse("bad-request","Resolve encounters and reduce overloaded packs first.");

      // Read both destination records before any writes. Firestore retries a
      // concurrent first visit against the winner's map instead of replacing it.
      const mapPath=dungeonPath(cid,target), exploration=delvePath(cid,target);
      const existing=await tx.get(mapPath), previous=await tx.get(exploration);
      if(!existing && (!down || previous))return refuse("not-found","The referee must restore the missing level.");
      const dest=existing ?? firstDescent(target);
      if(dest.status!=="open")return refuse("bad-request","The referee has not opened this level yet.");
      const returns={...st.returns};
      let landing=D.entrance(dest);
      if(down)returns[lid]={x:at.x,y:at.y};
      else {
        // Multiple descents share the lower landing. Keep each party's route.
        const back=returns[target];
        const original=back && D.stairsAt(dest,back.x,back.y);
        if(original?.dir==="down" && D.cellAt(dest,back.x,back.y)!=="#")landing=original;
        delete returns[target];
      }
      if(!landing || D.cellAt(dest,landing.x,landing.y)==="#")
        return refuse("bad-request","The referee must clear the landing.");
      const {x,y}=landing;
      const explored={...blank(),...previous};
      explored.seen=dark ? landingOnly(explored.seen??D.blankSeen(dest),x,y) : D.reveal(dest,explored.seen??D.blankSeen(dest),x,y,new Set(explored.found));
      const next={...st,lid:target,x,y,returns,spent:st.spent+D.SQUARE_FEET,
        trail:[[x,y]],listened:[],viaDoor:false,forced:null,forcers:null};
      if(!existing)tx.set(mapPath,clean(dest));
      save();
      tx.set(exploration,clean({...explored,updatedAt:now()}));
      for(const m of pt.members)put(m.id,{...m,where:dest.name,under:next,
        ...(m.activeDescent?{activeDescent:{...m.activeDescent,depth:Math.max(m.activeDescent.depth,DUNGEONS[target].level)}}:{})});
      const text=who+" "+(down?"descended":"ascended")+" from "+L.name+" to "+dest.name+".";
      say(text,null,"travel");
      return {ok:true,lid:target,text};
    }

    if (op === "delveLeave") {
      if(info.above)return refuse("bad-request","Return to Level 1 before climbing out.");
      const s = D.stairsAt(L, at.x, at.y);
      if (!s) return refuse("bad-request", "the party isn't on the stairs");
      if (s.dir !== "up") return refuse("bad-request", "Use Stairs down to reach the next level.");
      const {value,bags,credit} = rules.recovery.tally(pt.members);
      const pool={gp:0,sp:0};
      for(const bag of bags)for(const k of ["gp","sp"])pool[k]+=bag.coins[k]??0;
      const shares=divide(pt.members,pool);
      const awards = [];
      for (const m of pt.members) {
        const day = Math.max(m.day ?? 1,camp.day ?? 1);
        const next = {...m,under:null,delveLight:null,doing:"road",where:info.place,outsideDungeon:info.place,day};
        if (bags.length) {
          const coins = {...m.coins}, valuables = [...(m.valuables ?? [])];
          const cut=shares?.get(m.id);
          if(cut){
            for(const k of ["gp","sp"])coins[k]=(coins[k]??0)+cut[k];
            creditShare(next,cut);
          }
          for (const b of m.haul ?? []) {
            if(!cut)for (const k of ["gp","sp"]) coins[k]=(coins[k] ?? 0)+b.coins[k];
            valuables.push(...b.items);
          }
          const award = rules.recovery.advance(m,Math.floor(credit.get(m.id)+1e-8),m.hp,d6);
          const receipt = {day,lid,value,...(cut?{coinShare:cut}:{}),gained:award.gained,level:award.fields.level,up:award.up,
            increase:award.increase,limited:award.limited,sources:[...new Set(bags.map(b=>b.id))]};
          awards.push({...receipt,id:m.id,name:m.name});
          Object.assign(next,award.fields,{coins,valuables,haul:[],lastRecovery:receipt});
        }
        // Legacy saves may start below ground with no entry snapshot.
        const trip=m.activeDescent??{place:info.place,partial:true};
        rules.recovery.recordDescent(m,next,trip,{day,turns:st.turn-1,value,pool,
          award:bags.length?next.lastRecovery:null,returning:pt.members.map(x=>x.name)});
        put(m.id,next);
      }
      const text = awards.length ? "Recovered "+value+" gp in value. "+awards.map(a=>a.name+" +"+a.gained+" XP"+(a.coinShare?" · "+describeCut(a.coinShare):"")+
        (a.limited ? " (expedition cap)" : "")+(a.up ? ", level "+a.level+" (+"+a.increase+" HP)" : "")).join(" · ") : "";
      say(`${who} climbed out of ${L.name} after ${st.turn - 1} turns below. ${text}`, null, "travel", { arrive: info.place, owners: owners(pt.members) });
      return done({left:true,awards,text});
    }

    if (op === "delveMove") {
      if (!feet) return refuse("bad-request", "The party is overloaded. Reduce the load before moving.");
      if (rest.due) return refuse("bad-request", `the party must rest ${rest.restTurns - (st.rested ?? 0) > 1 ? "two turns" : "a turn"} before it goes on`);
      const to = { x: Math.trunc(Number(data.to?.x)), y: Math.trunc(Number(data.to?.y)) };
      const path = D.pathTo(L, doc.seen, found, at, to);
      if (data.route && (!path || !Array.isArray(data.route) || path.length!==data.route.length ||
          path.some((c,i)=>c.x!==data.route[i]?.x || c.y!==data.route[i]?.y) ||
          path.length*stepCost>feet-st.spent))
        return refuse("stale","That route has changed. Select a destination again.");
      if (!path || !path.length) return refuse("bad-request", "the party can't walk there from here");
      if (feet - st.spent < stepCost) return refuse("bad-request", "no movement left this turn: end the turn");
      const next = { ...st }, events = []; let met = null, here = at;
      for (const c of path) {
        if (feet - next.spent < stepCost) break;
        next.viaDoor = D.DOOR.has(D.cellAt(L, here.x, here.y));
        next.forcers = next.viaDoor && st.forced === D.key(here.x, here.y) ? st.forcers ?? [] : null; next.forced = null; // those who forced this door, for the meeting beyond it
        next.x = c.x; next.y = c.y; next.spent += stepCost; next.trail = [...next.trail, [c.x, c.y]].slice(-TRAIL); here = c;
        if (!dark) doc.seen = D.reveal(L, doc.seen, c.x, c.y, found);
        let stop = false;
        if (!dark) for (const s of D.secretsBeside(L, c.x, c.y, found)) {
          const k = D.key(s.x, s.y); if (doc.passed.includes(k)) continue;
          doc.passed.push(k);
          const elf = pt.members.find((m) => String(m.race ?? "").toLowerCase() === "elf");
          if (elf && U.secretDoorFound("elf", d6(), { passing: true })) { found.add(k); doc.seen = D.reveal(L, doc.seen, c.x, c.y, found); events.push(`${elf.name} senses a secret door to the ${D.sideOf(c, s)}.`); stop = true; }
        }
        const t = D.trapAt(L, c.x, c.y);
        if (t && !doc.sprung.some((s) => s.x === t.x && s.y === t.y) && U.trapSprings(d6())) { D.soundAlarm(doc,D.key(c.x,c.y),"Trap"); doc.sprung.push({ x: t.x, y: t.y, text: t.text, turn: next.turn }); events.push(`A trap springs: ${t.text}.`); stop = true; }
        const room = D.cellAt(L, c.x, c.y) === "r" ? D.roomAt(L, c.x, c.y) : null, mon = room ? L.stock?.[room.id]?.monster : null;
        if (mon && !doc.cleared[room.id] && !doc.peace?.[room.id]) { met = meet(next, mon, "room", room); stop = true; }
        const location=D.key(c.x,c.y), band=doc.roam?.[location];
        if(!met && band?.number>0) {
          met=patrol(next);
          stop=true;
        }
        if (stop) break;
      }
      setParty(pt, next, () => (met ? { encounter: met } : {})); save();
      if (events.length) say(`${L.name}, turn ${next.turn}: ${events.join(" ")}`);
      return done({ events, moved: next.spent - st.spent });
    }

    if (op === "delveDoor") {
      if (rest.due) return refuse("bad-request","The party must rest before listening or forcing a door.");
      const door = D.doorsBeside(L, at.x, at.y).find((c) => c.x === Math.trunc(Number(data.at?.x)) && c.y === Math.trunc(Number(data.at?.y)));
      if (!door || (dark && !D.isSeen(doc.seen,door.x,door.y))) return refuse("bad-request", "no door there beside the party");
      const side = D.sideOf(at, door), k = D.key(door.x, door.y), { room } = D.beyondDoor(L, door, at);
      const mon = room && !doc.cleared[room.id] ? L.stock?.[room.id]?.monster : null, m = mon ? monsterOf(mon) : null;
      const quarter = quarterOf(feet), short = "not enough of the turn left for that (a quarter turn): end the turn";
      if (data.act === "listen") {
        const tag = `${k}@${st.turn}`;
        if (st.listened.includes(tag)) return refuse("bad-request", "the party has listened at this door this turn");
        if (feet - st.spent < quarter) return refuse("bad-request", short);
        const heard = pt.members.filter((c) => U.noiseHeard(c.race, d6(), { undead: m?.folder === "undead" }) && mon);
        setParty(pt, { ...st, spent: st.spent + quarter, listened: [...st.listened, tag].slice(-12) });
        const text = heard.length ? `${names(heard)} hear${heard.length === 1 ? "s" : ""} something moving beyond the ${side} door.` : `Nothing is heard at the ${side} door.`;
        say(`${L.name}, turn ${st.turn}: ${text}`, [...new Set(pt.members.map((c) => c.owner).filter(Boolean))]);
        return done({ heard: heard.length > 0, text });
      }
      if (data.act !== "force") return refuse("bad-request", "listen, or force it?");
      if (feet - st.spent < quarter) return refuse("bad-request", short);
      const forcers = marching(pt.members).slice(0, Math.min(widthOf(pt),U.MAX_DOOR_FORCERS)), rolls = forcers.map((c) => ({ name: c.name, roll: d6(), small: String(c.race ?? "").toLowerCase() === "halfling" }));
      const open = rolls.some((r) => U.doorForced(r.roll, { small: r.small })), dice = rolls.map((r) => `${r.name} ${r.roll}`).join(", ");
      if (!open) {
        D.soundAlarm(doc,k,"Battering a door");

        setParty(pt, { ...st, spent: st.spent + quarter });
        save(); const text = `The ${side} door holds (${dice}).`;
        say(`${L.name}, turn ${st.turn}: ${text}`);
        return done({ open: false, text });
      }
      if (!dark) doc.seen = D.reveal(L, doc.seen, door.x, door.y, found);
      if (!dark && room) { const far = D.beyondDoor(L, door, at).far; doc.seen = D.reveal(L, doc.seen, far.x, far.y, found); } // the door open, the room beyond is seen
      setParty(pt, { ...st, x: door.x, y: door.y, spent: st.spent + quarter, viaDoor: true, forced: k, forcers: forcers.map((c) => c.id), trail: [...st.trail, [door.x, door.y]].slice(-TRAIL) }); save();
      const text = `The ${side} door gives (${dice}).`;
      say(`${L.name}, turn ${st.turn}: ${text}`);
      return done({ open: true, text });
    }

    if (op === "delveSearch" || op === "delveRest" || op === "delveEnd") {
      const whole = op !== "delveEnd";
      if (whole && st.spent > 0) return refuse("bad-request", `${op === "delveRest" ? "a rest" : "a search"} takes the whole turn: end this one first`);
      const events = []; let state = { ...st };
      if (op === "delveSearch") {
        if (rest.due) return refuse("bad-request", "the party must rest before it goes on");
        const hits = D.secretsBeside(L, at.x, at.y, found).filter(() => pt.members.some((c) => U.secretDoorFound(c.race, d6())));
        for (const s of hits) { found.add(D.key(s.x, s.y)); events.push(`A secret door, to the ${D.sideOf(at, s)}.`); }
        if (hits.length) doc.seen = D.reveal(L, doc.seen, at.x, at.y, found);
        const room = roomHere(st), t = L.stock?.[room]?.treasure;
        if (L.barracks && accessible(room)) muster(doc,room,events);
        if (L.ossuary && accessible(room)) ring(room,doc,events);
        if (L.warrens && accessible(room)) searchWarrens(room,doc,L,found,D,events);
        if (accessible(room) && t && !locked(room)) {
          if (!t.revision) writeStock(room,{...t,revision:sequence()});
          events.push("Treasure found. Choose what to carry.");
        }
        if (!events.length) events.push("The search finds nothing.");
      }
      if (op === "delveRest") {
        const rested = (st.rested ?? 0) + 1, enough = rested >= rest.restTurns;
        state = { ...state, rested: enough ? 0 : rested, sinceRest: enough ? 0 : st.sinceRest, fled: enough ? false : st.fled };
        events.push(enough ? "The party rests a turn." : "The party rests; one more turn after its flight.");
      }
      const end = endTurn(state, { resting: op === "delveRest" });
      setParty(pt, end.state, () => (end.enc ? { encounter: end.enc } : {})); save();
      if (events.length) say(`${L.name}, turn ${st.turn}: ${events.join(" ")}`, null, op === "delveRest" || events[0] === "The search finds nothing." ? "travel" : "event");
      return done({ events, wandering: !!end.enc });
    }
    return refuse("bad-request", "no such op underground");
  }
  return { handle };
}
