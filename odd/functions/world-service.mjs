import {editSite,validName} from "./sites.mjs";
import { rosterScope } from "./read-scope.mjs";
import { addBattle, isLive, occupiedCharacters } from "./campaign-service.mjs";
import { disposition, negotiate, passageTerms } from "./meeting.mjs";
import { nearby, bodyRows, transferPack } from "./aftermath.mjs";
// odd/functions/world-service.mjs — pass 7 (Oct 2026): the map. oddWorld.
//
// Book III's wilderness, the home village, and the players' blank hex sheet.
// oddCampaigns/{cid}/world/map     the referee's map: hexes keyed "q,r" (seeded from the Westmark key); the referee reads it
// oddCampaigns/{cid}/world/known   the players' map: what they have seen or heard, keyed "q,r" (rumoured: true until walked)
// oddCampaigns/{cid}/world/rumours the referee's per-settlement rumour lists {place: [{text, truth, reveals?, told?}]}
// A character carries hex {q,r}, where (a place name, or the terrain), doing (town | road | rest | encounter | dead),
// day (his own clock, Book III's per-player time record), daysWalked, and encounter {type, kind, terrain} while one waits on the referee.
// Pass 17 (Nov 2026), parties (Kurt: the Fellowship, one company that splits and joins at any time): a character also
// carries party (his leader's id; none: he walks alone) and dayMoved (the factors he has spent today). A party is the living
// in one hex under one leader; the leader's player (or the referee) walks it, and any player takes his own out of it.
// Ops (a member, for characters he owns or the party he leads; the referee for any):
//   map                    the known map (the referee: the whole map), the places, the home, the parties he may know of
//   parties                the parties alone (every op below returns them too)
//   party  {ids, with?}    these leave their parties and travel together: into the party of `with`, or as a new one led by the first
//   lead   {id}            the leader's player hands the lead to a member
//   move   {id, path|to|dir}  the party walks hex to hex within the day's factors (3 on foot; the first hex is always entered).
//                          The first step of a day off a track rolls for lost (a lost party walks its whole day where the die sends it);
//                          walked hexes become known; ending on a village enters it and learns its ring. {ids} of several
//                          not yet a party forms them first.
//   camp   {id}            after walking: the day ends (the one wandering-monster check, daysWalked + 1). Without walking:
//                          a day's rest on the road (two checks); clears daysWalked
//   rest   {id, days}      complete rest at an inn: hp back (none day 1, one every other day after); his clock moves on
//   rumour {id}            the rounds of the taverns (10-60 gp + 1-10 gp): one rumour, marked on the known map if it names a hex
//   shop   {id, buy|sell}  the market: buy at cost, sell at half (finished characters, in a village with a market)
//   stow   {id, item|gp}   at an inn: one of an item, or gold, into the strongbox the innkeeper keeps for him there (v1.573.00)
//   fetch  {id, item|gp}   and out of it again; what is in a strongbox is not carried, and is his estate if he dies
//   heir   {id, name, relation}  the relative who inherits his estate (Book I, Relatives): named, changed, or with no name unnamed
//   give   {id, to, item|gp}  hand one of an item, or gold, to a character standing with him: in the same village, or of
//                          his party on the road (v1.569.00). What he may not use, he may not be handed (as at the shop).
//   march  {id, order}     the marching order of characters standing together, front rank first (v1.570.00): each his own
//                          player's, or the referee's, to place. It goes with them onto the road and underground.
//   spots  {id, spots}     the company's tokens moved together on the settlement's map, all or none (v1.571.00)
//   spot   {id, x, y}        where his token stands on the settlement's map (dragged in the town scene).
//   enter  {id, place}     into the village he stands in (where = place, doing = town) or out onto the road (doing = road);
//                          the whole party if he leads it
//   evade   {id}           the party's leader: Book III's evasion table (party size vs their share of their possible number, surprise, woods, speed), then pursuit
//   parley  {id}           the reaction roll (2d6, the monster's mind); the referee puts words to it
//   stand   {id}           the party stands; the referee opens the fight
// Only the referee:
//   adjust  {id, number}   the referee's option on No. Appearing (Book II: increase or decrease according to the party concerned)
//   resolve {id}           an encounter dealt with (a fight opened or the party let go): doing back to road
//   rumours {place, list}  set a settlement's rumour list
//   paint {q, r, t?, track?, ford?, place?, kind?}  edit the referee's key in place; a hex the players know is updated too (pass 10)
// Dungeon levels (pass 16): the ops whose names start "dungeon" go to dungeon-service.mjs; the referee's map lists the levels.
// Rulings (Kurt, Oct 2026): a lone character walks as a party of one; the players start knowing the home village and its ring.

import { isReferee, campaignDay } from "./campaign-service.mjs";
import { createDungeonOps, DUNGEONS as initialLevels, dungeonPath } from "./dungeon-service.mjs";
import { delvePath, createDelveOps, marching, widthOf } from "./delve-service.mjs";

import { account, ledger, validWage, DEFAULT_WAGE, newContract, MONTH } from "./contracts.mjs";
import { makeBoard, boardView, makeRetainer } from "./recruitment.mjs";
import { companyView, limitOf, overLimit } from "./company.mjs";
const ID = /^[A-Za-z0-9_-]{1,80}$/;

export const worldPaths = (cid) => ({
  campaign: `oddCampaigns/${cid}`,
  characters: `oddCampaigns/${cid}/characters`,
  character: (id) => `oddCampaigns/${cid}/characters/${id}`,
  reports: `oddCampaigns/${cid}/world/encounterReports`,
  map: `oddCampaigns/${cid}/world/map`,
  known: `oddCampaigns/${cid}/world/known`,
  rumours: `oddCampaigns/${cid}/world/rumours`,
  loyalty: `oddCampaigns/${cid}/world/loyalty`, // the referee's: no player's page can read under world/
  chat: (who, id) => `oddCampaigns/${cid}/chat/${who}/entries/${id}`,
});

/** The platform build this server code last changed in; the page names the oldest server it can work with and says so when this one is older. */
export const SERVER_BUILD = "v1.1040.06";
export function createWorldService({ rules, store, now = () => Date.now(), rollDie = (n) => 1 + Math.floor(Math.random() * n), fights = null }) {
  const { roster, wilderness: W, westmark: WM, parties: P, menAtArms: M, retainers: RT } = rules;
  const PLACES = WM?.PLACES ?? W.WESTMARK.places;
  const refuse = (code, error) => ({ ok: false, code, error });
  const clean = (o) => JSON.parse(JSON.stringify(o));
  const d6 = () => rollDie(6);
  const owns = (ch, uid) => roster.levelOf(ch, uid) >= roster.OWNERSHIP.OWNER;
  const hexOf = (ch) => ch.hex ?? { q: PLACES[W.WESTMARK.home].q, r: PLACES[W.WESTMARK.home].r };
  const placeAt = (map, h) => map[W.key(h.q, h.r)]?.place ?? null;
  const initialPlaces=PLACES;
  /** The monster record behind an encounter's kind ("Goblins" -> goblin; "Scorpions" -> the giant scorpion, W.KIND_RECORDS), or null for men and the rest. */
  const monsterOf = (kind,key=null)=>W.wildernessRecord(rules.MONSTERS,kind,rollDie,key);
  /** The meeting (pass 9): how many (Book II No. Appearing; the referee's option adjusts it), surprise, the distance, their speed against the party's. */
  function meeting(enc, chars, terrain,settings,report) {
    const surpriseDice=[d6(),d6()];
    report.surpriseDice=surpriseDice;
    const surprise = W.surpriseOf(...surpriseDice);
    const yards = W.sightingYards(rollDie, surprise === "monsters");
    const partyMove = Math.min(...chars.map(({ ch }) => roster.sheetFor(ch).move ?? 12));
    // a titled man (Lord, Wizard, Patriarch...): his band is rolled now, Book III's way, and rides into the fight as it is
    if (W.LEADERS[enc.kind]) {
      const band = W.leaderParty(enc.kind, { roll: rollDie, hitDiceFor: rules.hitDiceFor, nameFor: (style) => rules.generateMedievalName({ style, culture: "generic" }) });
      const speed = W.speedCompare(partyMove, band.mounted ? 18 : 12);
      return { ...enc, terrain, canTalk:true, monsterMove:band.mounted ? 18 : 12, number: band.number, max: band.max, dice: "2d6 men", monsterKey: null, band: { kind: band.kind, mounted: band.mounted, disposition: band.disposition, alignment: band.alignment, leader: band.leader, men: band.men }, surprise, yards, speed, partyMove, choice: null, outcome: null, log: [] };
    }
    const m = monsterOf(enc.kind);
    const quantityDice=[];
    const raw=m ? W.outdoorNumber(enc.kind,m,n=>{
      const face=rollDie(n); quantityDice.push("d"+n+"="+face);return face;
    }) : null;
    const na=W.scaleOutdoor(raw,settings.percent);
    if(raw) Object.assign(report,{quantityDice,raw:raw.n,rawMax:raw.max,percent:settings.percent});
    const monsterMove=(enc.type==="flyer" && m?.move?.fly) || m?.move?.ground || null;
    const speed = monsterMove ? W.speedCompare(partyMove,monsterMove) : "even";
    return { ...enc, terrain, species:m?.name??null, canTalk:rules.talksAtAll(m?.mind?.intelligence), monsterMove, ...(m?.key==="hydra"?{heads:W.hydraHeads(enc.kind,rollDie)}:{}), number: na ? na.n : null, max: na ? na.max : null, dice: na ? na.dice : null, monsterKey: m?.key ?? null, surprise, yards, speed, partyMove, choice: null, outcome: null, log: [] };
  }

  /**
   * A line in the lobby chat for the referee and the named readers (or every player). extra.kind sorts it for the
   * chat's chips (v1.563.00): "travel" (the Journal), "meeting", "event", "party", "ruling" (the referee's own).
   * extra.id and extra.at rewrite a line already written (a day's walk is one line, added to as the party goes on).
   */
  function log(tx, p, camp, text, readers = null, extra = {}) {
    const all = (camp.members ?? []).filter((u) => !isReferee(camp, u));
    const to = readers ? ["referee", ...readers] : ["referee", ...all];
    const at = extra.at ?? now(), id = extra.id ?? `${String(at).padStart(14, "0")}-world-${Math.floor(Math.random() * 1e6)}`;
    const entry = clean({ uid: "world", person: W.WESTMARK.name, color: null, as: null, side: null, to: readers ? "referee" : "all", toName: readers ? null : null, text, kind: "event", ...extra, id, at });
    for (const r of [...new Set(to)]) tx.set(p.chat(r, id), entry);
    return { id, at };
  }
  /**
   * A character's own day (Book III, Time: a record of each player). Actual time is counted off for those in town or
   * underground, so the campaign day carries them on; one out in the wilderness keeps his own count of days.
   */
  const dayOf = (ch, campDay) => (ch.day == null ? campDay : !ch.under && (ch.doing === "road" || ch.doing === "encounter") ? ch.day : Math.max(ch.day, campDay));
  /**
   * Kurt (25 Nov 2026), on Book III's reconciling of time: when characters trade, join a party or otherwise meet, whoever
   * is behind is moved up to the other's day. Nobody acts in another's past, and nothing is refused.
   */
  const dayTogether = (list, campDay) => Math.max(...list.map((c) => dayOf(c, campDay)));
  const ownersOf = (list) => [...new Set(list.map((c) => c.owner).filter(Boolean))];
  const sOf = (list) => (list.length === 1 ? "s" : "");

  async function loadMaps(tx, p) {
    let map = await tx.get(p.map), known = await tx.get(p.known);
    let seeded = false;
    if (!map) { map = { hexes: layOut({}), seededAt: now(), laidOut: true, painted: {} }; seeded = true; }
    if (!known) { known = { hexes: startingKnowledge(map.hexes) }; seeded = true; }
    return { map, known, seeded };
  }
  /** The kingdom from the generator (pass 14), the referee's painting on top; the old radius-5 key if the generator isn't there. */
  const layOut = (painted) => (WM ? WM.generateWestmark({ seed: 1, overrides: painted ?? {} }).hexes : W.fullMap());
  /** What the players know at the start: the home village and its ring of six, from the map as laid out. */
  const knownOf = (h, rumoured = false, far = false) => ({ t: h.t, ...(h.place && !(far && h.hidden) ? { place: h.place } : {}), ...(h.ford ? { ford: true } : {}), ...(h.track ? { track: true } : {}), ...(rumoured ? { rumoured: true } : {}), ...(far ? { far: true } : {}) });
  const startingKnowledge = (hexes) => { const home = PLACES[W.WESTMARK.home], out = {}; for (const h of [home, ...W.ring(home)]) { const k = W.key(h.q, h.r); if (hexes[k]) out[k] = knownOf(hexes[k]); } return out; };
  // Kurt (6 Dec 2026): a party sees its own hex and the six around it; a place the referee marks hidden shows only from its own hex or a rumour
  const learn = (known, map, h, { rumoured = false, far = false } = {}) => {
    const k = W.key(h.q, h.r), real = map.hexes[k]; if (!real) return;
    const cur = known.hexes[k];
    if (cur && (far || (!cur.rumoured && !cur.far))) return;
    known.hexes[k] = knownOf(real, rumoured, far);
  };
  const learnRing = (known, map, h) => { learn(known, map, h); for (const n of W.ring(h)) learn(known, map, n, { far: true }); };

  async function handle({ uid, data }) {
    const { op, cid } = data ?? {};
    if (!ID.test(cid ?? "")) return refuse("bad-request", "no such game");
    const p = worldPaths(cid);
    const busy=new Error("Finish the active battle before changing its participants.");
    try { return await store.run(async (tx) => {
      const stored = await tx.get(p.campaign);
      if (!stored) return refuse("not-found", "no such game");
      const camp = { ...stored, day: campaignDay(stored, now()) }; // the campaign day by the calendar (v1.565.00)
      const ref = isReferee(camp, uid);
      if (!ref && !(camp.members ?? []).includes(uid)) return refuse("forbidden", "you are not in this game");
      const catalogPath=p.campaign+"/world/sites";
      const savedBook=await tx.get(catalogPath);
      const book=savedBook??clean({revision:0,places:initialPlaces,levels:initialLevels});
      const PLACES=book.places,DUNGEONS=book.levels;
      const placeInfo=name=>Object.hasOwn(PLACES,name)?PLACES[name]:null;
      const dungeons = rules.dungeonGen ? createDungeonOps({ rules, now, rollDie, levels:DUNGEONS }) : null;
      const delves = rules.dungeonGen && rules.delve ? createDelveOps({ rules, now, rollDie, DUNGEONS, dungeonPath, firstDescent:dungeons.firstDescent, placeKey: (name) => W.key(PLACES[name].q, PLACES[name].r), hexKey: (ch) => { const h = ch.hex ?? PLACES[W.WESTMARK.home]; return W.key(h.q, h.r); }, openFightIn: fights?.openIn ?? null, isReferee }) : null;
      if(op==="siteSave"&&!ref)return refuse("forbidden","Only referees edit places.");
      // A manual board may include a PC on either side and has no
      // exploration encounter link. Abort the entire transaction on overlap,
      // including indirect party movement, trades and companion writes.
      const readsOnly=["siteSave","map","parties","delve","fallen","companyRead","encounterDesk"].includes(op)
        || String(op).startsWith("dungeon");
      const locked=readsOnly?new Set():await occupiedCharacters(tx,cid,camp,true);
      if(camp.live || locked.size){
        const original=tx;
        tx={...original,observeCharacter(ch){
          if(isLive(camp,ch.encounter?.fid))locked.add(ch.id);
        },set(path,value){
          if(path.startsWith(p.characters+"/") && locked.has(path.slice(p.characters.length+1))) throw busy;
          original.set(path,value);
        }};
      }
      const settings={revision:0,shift:0,percent:100,faces:1,regional:false,...stored.encounterRules,
        mode:stored.dungeonMode??"referee"};
      if(op==="encounterDesk" || op==="encounterSave"){
        if(!ref) return refuse("forbidden","Only referees can review encounter generation.");
        const scope=data.scope??"wild";
        if(typeof scope!=="string" || (scope!=="wild" && !Object.hasOwn(DUNGEONS,scope)))
          return refuse("bad-request","Unknown report area.");
        const source=await tx.get(scope==="wild"?p.reports:delvePath(cid,scope));
        if(op==="encounterSave"){
          const {revision,previous,shift,percent,faces,regional,mode}=data;
          if(revision!==settings.revision || previous!==settings.mode)
            return refuse("stale","Another referee changed the settings. Reload before saving.");
          if(![-1,0,1].includes(shift)||![25,50,100,150].includes(percent)||![0,1,2,3].includes(faces)||
             typeof regional!=="boolean"||typeof mode!=="string"||!Object.hasOwn(rules.delve.ENCOUNTER_MODES,mode))
            return refuse("bad-request","Invalid encounter settings.");
          const encounterRules={revision:revision+1,shift,percent,faces,regional};
          tx.set(p.campaign,{...stored,dungeonMode:mode,encounterRules});
          Object.assign(settings,encounterRules,{mode});
        }
        return {ok:true,settings,scope,reports:source?.generation??[],
          areas:{wild:"Wilderness",...Object.fromEntries(Object.entries(DUNGEONS).map(([k,v])=>[k,v.name]))}};
      }
      if (String(op ?? "").startsWith("delve")) return delves ? delves.handle(tx, { op, data, cid, uid, ref, camp, stored, p, log }) : refuse("bad-request", "exploring isn't deployed");
      if (String(op ?? "").startsWith("dungeon")) {
        if(!dungeons)return refuse("bad-request","the dungeon levels aren't deployed");
        const result=await dungeons.handle(tx,{op,data,cid,ref});
        if(result.ok&&op==="dungeonOpen")tx.set(p.campaign,{...stored,atlasVersion:(stored.atlasVersion??0)+1});
        return result;
      }
      if(op==="companyLimit"){
        if(!ref)return refuse("forbidden","Only the referee sets the company limit.");
        if(!Number.isInteger(data.limit)||data.limit<1||data.limit>12)return refuse("bad-request","Choose a limit from 1 to 12.");
        tx.set(p.campaign,{...stored,companyLimit:data.limit});
        return {ok:true};
      }
      const all = await rosterScope(tx,p,{op,data,uid,ref,owns,home:{...PLACES[W.WESTMARK.home],name:W.WESTMARK.home}});
      const byId = (id) => all.find((c) => c.id === id) ?? null;
      // Full sheets are for the atlas and referee editing. Other commands
      // project the existing map documents, preserving old campaigns in place.
      const atlas=["map","paint","layout","siteSave"].includes(op)||(op==="gm"&&data.set?.place);
      const terrain=["move","camp","evade","enter","companyRest","resupply","rest","rumour",
        "seek","offer","recruits","recruit","notice","hire","dismiss","stow","fetch","shop"];
      const discover=["move","evade","rumour"].includes(op);
      let map={hexes:{}},known={hexes:{}},seeded=false,full=false;
      const loaded=new Set(),before=new Map();
      async function complete(){
        ({map,known,seeded}=await loadMaps(tx,p));
        full=true;
      }
      async function region(cells){
        if(full)return;
        const keys=[...new Set(cells.map(h=>W.key(h.q,h.r)))].filter(k=>!loaded.has(k));
        if(!keys.length)return;
        if(!tx.hexFields)return complete();
        const [real,seen]=await Promise.all([tx.hexFields(p.map,keys),discover?tx.hexFields(p.known,keys):{}]);
        if(real==null||seen==null)return complete(); // first use or partially seeded world
        Object.assign(map.hexes,real);
        Object.assign(known.hexes,seen);
        for(const k of keys){loaded.add(k);before.set(k,JSON.stringify(seen[k]));}
      }
      if(atlas)await complete();
      else if(terrain.includes(op)){
        const first=["move","camp","evade","companyRest"].includes(op)&&Array.isArray(data.ids)
          ?data.ids.find(id=>ID.test(id??"")):data.id;
        const anchor=byId(first);
        if(anchor){
          const start=hexOf(anchor),cells=[start];
          if(op==="move"){
            // All legal routes, including a lost march, plus the visibility ring.
            const radius=W.allowanceOf("foot")+1;
            for(let q=-radius;q<=radius;q++)for(let r=-radius;r<=radius;r++){
              const h={q:start.q+q,r:start.r+r};
              if(W.distance(start,h)<=radius)cells.push(h);
            }
            if(Number.isInteger(data.to?.q)&&Number.isInteger(data.to?.r))cells.push(data.to);
          }
          await region(cells);
        }
      }else if(op==="gm"&&Number.isInteger(data.set?.hex?.q)&&Number.isInteger(data.set.hex.r))await region([data.set.hex]);
      if(atlas&&!savedBook){
        for(const [key,h] of Object.entries(map.hexes))if(h.place&&validName(h.place)&&!PLACES[h.place])
          PLACES[h.place]={...W.parse(key),kind:h.kind||"village",hidden:!!h.hidden,desc:""};
      }
      if(op==="siteSave"){
        const result=editSite(book,map,data);
        if(!result.ok)return result;
        const k=result.key,cur=known.hexes[k];
        if(cur)known.hexes[k]=knownOf(map.hexes[k],!!cur.rumoured,!!cur.far);
        tx.set(catalogPath,clean(book));
        tx.set(p.campaign,{...stored,atlasVersion:(stored.atlasVersion??0)+1});
        tx.set(p.map,clean(map));tx.set(p.known,clean(known));
        return result;
      }
      const save=()=>{
        if(full){
          if(seeded)tx.set(p.map,clean(map));
          tx.set(p.known,clean(known));
          return;
        }
        const changes=Object.fromEntries(Object.entries(known.hexes).filter(([k,v])=>before.get(k)!==JSON.stringify(v)));
        if(Object.keys(changes).length)tx.mergeHexes(p.known,clean(changes));
      };
      const knowledge=()=>discover?{discovered:known.hexes}:{};
      if (["fallen","recoverPack","battleIdentify","unpackGear"].includes(op)) {
        const ch = byId(data.id);
        if (!ch || (!ref && !owns(ch,uid))) return refuse("forbidden","Choose a character you control.");
        if (ch.status!=="ready" || ch.doing==="dead" || !(ch.hp>0) || ch.encounter)
          return refuse("bad-request","A living carrier outside an encounter is required.");
        if (op==="battleIdentify" || op==="unpackGear") {
          const item = (ch.valuables ?? []).find(v=>v.id===data.item && v.id);
          if (!item) return refuse("stale","That item is no longer here.");
          let next;
          if (op==="battleIdentify") {
            if (!ref || !item.origin || item.identified) return refuse("forbidden","Only a referee can reveal an unidentified find.");
            const {fid,figure,index,remains} = item.origin;
            const stored = await tx.get("oddCampaigns/"+cid+"/fights/"+fid+"/server/state");
            const f = stored?.figures?.find(x=>x.id===figure);
            const original = (remains ? f?.remains : f?.inv)?.items?.[index];
            if (!original) return refuse("not-found","The archived fight item is unavailable.");
            next={...ch,valuables:ch.valuables.map(v=>v===item ? {...v,name:original.name,identified:true,details:original} : v)};
          } else {
            if (item.kind!=="gear" || !item.key || roster.gearProblem(ch.cls,item.key)) return refuse("bad-request","This class cannot equip that item.");
            const e = roster.SHOP.find(x=>x.key===item.key);
            if (e.type==="armor" && ch.items.some(i=>roster.SHOP.some(x=>x.key===i.key && x.type==="armor" && x.system.slot===e.system.slot)))
              return refuse("bad-request","Store or sell the armour occupying this slot first.");
            next={...ch,items:[...ch.items,{key:item.key,qty:item.qty ?? 1}],valuables:ch.valuables.filter(v=>v!==item)};
          }
          tx.set(p.character(ch.id),clean({...next,updatedAt:now()}));
          return {ok:true,character:next};
        }
        const eligible = body => body.doing==="dead" && body.hp<=0 && nearby(ch,body) &&
          (ref || owns(body,uid) || body.lastBattle?.companions?.includes(ch.id));
        if (op==="fallen") return {ok:true,bodies:all.filter(eligible).map(c=>({
          id:c.id,name:c.name,revision:c.bodyRevision ?? 0,rows:bodyRows(rules,c)
        })).filter(b=>b.rows.length)};
        const body=byId(data.body);
        if (!body || !eligible(body)) return refuse("forbidden","You must be at a fallen companion’s location.");
        if (data.revision!==(body.bodyRevision ?? 0)) return refuse("stale","The pack changed. Inspect it again.");
        const result=transferPack(rules,body,ch,data.picks);
        if (result.error) return refuse("bad-request",result.error);
        tx.set(p.character(ch.id),clean({...result.to,updatedAt:now()}));
        tx.set(p.character(body.id),clean({...result.from,updatedAt:now()}));
        const text = ch.name+" recovered "+result.description+" from "+body.name+".";
        log(tx,p,camp,text,[ch.owner,body.owner].filter(Boolean),{kind:"fight"});
        return {ok:true,text,character:result.to};
      }
      const hk = (ch) => { const h = hexOf(ch); return W.key(h.q, h.r); };
      const above = () => all.filter((c) => !c.under); // a party underground is off the kingdom map until it climbs out (pass 18)
      const overloaded = members => members.find(c => roster.sheetFor(c).move === 0);
      const chaseCost = members => members.some(c => c.restOwed === 0.5) ? W.allowanceOf("foot") / 2 : 0;
      const partyHolding = (id) => P.partyOf(above(), id, hk);
      const membership = pt => JSON.stringify([pt.id, pt.hex, widthOf(pt), marching(pt.members).map(m => [m.id, m.doing, m.under?.turn, m.under?.spent])]);
      /** The parties this viewer may know of: his own and those he can see, and any standing in a hex with one of his. */
      const summary = () => {
        const list = P.partiesOf(above(), hk), mine = new Set(above().filter((c) => owns(c, uid)).map(hk)), allowance = W.allowanceOf("foot");
        return list.filter((pt) => ref || mine.has(pt.hex) || pt.members.some((m) => roster.levelOf(m, uid) >= roster.OWNERSHIP.LIMITED)).map((pt) => {
          const within = ref || pt.members.some((m) => owns(m, uid)), spent = Math.min(allowance, P.daySpent(pt)), { q, r } = W.parse(pt.hex);
          const burden = overloaded(pt.members), restCost = chaseCost(pt.members);
          return clean({ encounterShift:settings.shift, id: pt.id, abreast:widthOf(pt), order:marching(pt.members).map(m=>m.id), membership: membership(pt), hex: { q, r }, spent, allowance, restCost, overloaded: burden?.name ?? null, overloadedId: burden?.id ?? null,
            // Old expeditions have no exit marker. Treat them as returning at a ruin until the next march.
            outsideDungeon: pt.members.find(m=>m.doing==="road" && m.where && (m.outsideDungeon===m.where ||
              (m.outsideDungeon===undefined && m.expedition && placeInfo(m.where)?.kind==="ruin")))?.where ?? null,
            left: burden ? 0 : Math.max(0, allowance - spent - restCost), day: Math.max(...pt.members.map((m) => dayOf(m, camp.day ?? 1))),
            mustRest: pt.members.some((m) => W.mustRest(m.daysWalked ?? 0)) || pt.members.some((m) => (m.restOwed ?? 0) >= 1), encounter: pt.members.some((m) => m.doing === "encounter"),
            walks: P.mayWalk(pt, uid, { referee: ref, owns }),
            members: pt.members.map((m) => ({ id: m.id, name: m.name ?? "", owner: m.owner ?? null, cls: m.cls ?? null, level: m.level ?? 1, doing: m.doing ?? null, where: m.where ?? null, mine: ref || owns(m, uid), ...(within || roster.levelOf(m, uid) >= roster.OWNERSHIP.OBSERVER ? { hp: m.hp ?? 0, maxHp: m.maxHp ?? 0 } : {}) })) });
        });
      };

      if (op === "map") {
        const rumours = ref ? (await tx.get(p.rumours)) ?? {} : undefined;
        const loyalty = ref ? ((await tx.get(p.loyalty)) ?? {}).of ?? {} : undefined;
        const every = dungeons ? await dungeons.summary(tx, cid) : undefined;
        const levels = !every ? undefined : ref ? every : Object.fromEntries(Object.entries(every).filter(([, d]) => d.status === "open")); // the players hear of a level once it is open
        if(!savedBook)tx.set(catalogPath,clean(book));
        if (seeded) save();
        const places = { ...PLACES };
        for (const [k, h] of Object.entries(map.hexes)) if (h.place && !places[h.place]) { const { q, r } = W.parse(k); places[h.place] = { q, r, kind: h.kind ?? "village", desc: "" }; }
        if(!ref){
          const found=new Set(Object.values(known.hexes).map(h=>h.place));
          for(const [name,pl] of Object.entries(places))if(pl.hidden&&!found.has(name))delete places[name];
          for(const [id,d] of Object.entries(levels??{}))if(!places[d.place])delete levels[id];
        }
        return { ok: true, ...(ref?{siteRevision:book.revision}:{}), home: W.WESTMARK.home, places, hexes: ref ? map.hexes : known.hexes, full: ref, laidOut: !!map.laidOut, ...(ref ? { known: known.hexes } : {}), ...(ref ? { loyalty } : {}), ...(ref ? { rumours, defaults: { [W.WESTMARK.home]: W.WESTMARK.rumours } } : {}), ...(levels ? { dungeons: levels } : {}), parties: summary(), server: { build: SERVER_BUILD, rules: rules.fightStore?.RULES_VERSION ?? null } };
      }

      if (op === "rumours") {
        if (!ref) return refuse("forbidden", "only the referee writes the rumours");
        const place = String(data.place ?? ""); if (!placeInfo(place)) return refuse("bad-request", "no such place");
        const list = (Array.isArray(data.list) ? data.list : []).slice(0, 50).map((r) => clean({ text: String(r.text ?? "").slice(0, 400), truth: !!r.truth, ...(r.reveals && Number.isInteger(r.reveals.q) && Number.isInteger(r.reveals.r) ? { reveals: { q: r.reveals.q, r: r.reveals.r } } : {}) }));
        const cur = (await tx.get(p.rumours)) ?? {};
        tx.set(p.rumours, clean({ ...cur, [place]: list }));
        return { ok: true, count: list.length };
      }

      if (op === "paint") {
        if (!ref) return refuse("forbidden", "only the referee paints the map");
        const list = Array.isArray(data.hexes) ? data.hexes.slice(0, 600) : [{ q: data.q, r: data.r }];
        if (!list.length) return refuse("bad-request", "which hex?");
        if (data.t != null && !W.TERRAIN[data.t]) return refuse("bad-request", "no such terrain");
        map.painted ??= {};
        let last = null;
        for (const at of list) {
          const q = Math.trunc(Number(at.q)), r = Math.trunc(Number(at.r)); if (!Number.isInteger(q) || !Number.isInteger(r) || Math.abs(q) > 60 || Math.abs(r) > 60) return refuse("bad-request", "which hex?");
          const k = W.key(q, r), cur = map.hexes[k] ?? { t: "clear" }, next = { ...cur }, patch = { ...(map.painted[k] ?? {}) };
          if (data.t != null) { next.t = data.t; patch.t = data.t; }
          if (data.track != null) { next.track = !!data.track; patch.track = !!data.track; }
          if (data.ford != null) { next.ford = !!data.ford; patch.ford = !!data.ford; }
          if (data.hidden != null) { next.hidden = !!data.hidden; patch.hidden = !!data.hidden; }
          if (data.place !== undefined) { if (data.place) { next.place = String(data.place).slice(0, 40); next.kind = ["village", "town", "ruin", "castle", "city", "abbey"].includes(data.kind) ? data.kind : "village"; } else { delete next.place; delete next.kind; } patch.place = next.place ?? ""; patch.kind = next.kind ?? ""; }
          if (!next.track) delete next.track; if (!next.ford) delete next.ford; if (!next.hidden || !next.place) delete next.hidden;
          if(cur.place!==next.place && cur.place && PLACES[cur.place])return refuse("bad-request","Saved places keep their map hex.");
          if(next.place && (data.place!==undefined||data.hidden!=null)){
            const prev=PLACES[next.place];
            if(!validName(next.place)|| (prev&&(prev.q!==q||prev.r!==r)))return refuse("bad-request","Choose a unique place name.");
            if(prev)next.kind=patch.kind=prev.kind;
            PLACES[next.place]={...prev,q,r,kind:next.kind??"village",hidden:!!next.hidden};
          }
          map.hexes[k] = next; map.painted[k] = patch; last = next;
          if (known.hexes[k]) known.hexes[k] = knownOf(next, !!known.hexes[k].rumoured, !!known.hexes[k].far);
        }
        book.revision++;tx.set(catalogPath,clean(book));
        map.paintedAt = now();
        tx.set(p.map, clean(map)); tx.set(p.known, clean(known));
        return { ok: true, hex: last, count: list.length };
      }
      if (op === "layout") {
        // the referee lays the kingdom out over an old radius-5 map (or again): the generator's sheet, his painting kept, the players' known hexes refreshed
        if (!ref) return refuse("forbidden", "only the referee lays out the map");
        if (!WM) return refuse("bad-request", "the generator isn't deployed");
        book.revision++;tx.set(catalogPath,clean(book));
        map.hexes = layOut(map.painted ?? {}); map.laidOut = true; map.laidOutAt = now();
        for (const k of Object.keys(known.hexes)) { if (map.hexes[k]) known.hexes[k] = knownOf(map.hexes[k], !!known.hexes[k].rumoured, !!known.hexes[k].far); else delete known.hexes[k]; }
        tx.set(p.map, clean(map)); tx.set(p.known, clean(known));
        return { ok: true, hexes: Object.keys(map.hexes).length };
      }
      if (op === "parties") return { ok: true, parties: summary() };

      const done = (out) => ({ ...out, parties: summary(), partialParties:true, ...knowledge() });

      // Kurt (6 Dec 2026): the referee's hand on a character: abilities, hit points, experience, coin, gear, alive or dead, where he stands
      if (op === "gm") {
        if (!ref) return refuse("forbidden", "only the referee does that");
        const put = (id, c) => { const next = clean({ ...c, updatedAt: now() }); tx.set(p.character(id), next); const i = all.findIndex((x) => x.id === id); if (i >= 0) all[i] = next; };
        const ch0 = byId(data.id); if (!ch0) return refuse("not-found", "no such character");
        const set = data.set ?? {}, said = [], int = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.trunc(Number(v)) || 0));
        let ch = { ...ch0 };
        if (set.abilities && typeof set.abilities === "object") {
          const ab = { ...(ch.abilities ?? {}) };
          for (const k of roster.ABILITIES) if (set.abilities[k] != null) { const v = int(set.abilities[k], 3, 18); if (v !== ab[k]) { said.push(`${k.toUpperCase()} ${ab[k] ?? "?"}\u2192${v}`); ab[k] = v; } }
          ch.abilities = ab;
        }
        if (set.maxHp != null) { const v = int(set.maxHp, 1, 999); if (v !== ch.maxHp) { said.push(`max hp ${ch.maxHp}\u2192${v}`); ch.maxHp = v; } }
        if (set.hp != null) { const v = int(set.hp, 0, ch.maxHp ?? 999); if (v !== ch.hp) { said.push(`hp ${ch.hp}\u2192${v}`); ch.hp = v; } }
        if (set.xp != null) { const v = int(set.xp, 0, 99999999); if (v !== ch.xp) { said.push(`xp ${ch.xp ?? 0}\u2192${v}`); ch.xp = v; ch.level = rules.levelForXp(ch.cls, v); } }
        else if (set.level != null) { const v = int(set.level, 1, 36); if (v !== ch.level) { said.push(`level ${ch.level}\u2192${v}`); ch.level = v; const lo = rules.xpThreshold(ch.cls, v), hi = rules.xpThreshold(ch.cls, v + 1) - 1; if ((ch.xp ?? 0) < lo || (ch.xp ?? 0) > hi) ch.xp = lo; } }
        if (set.coins && typeof set.coins === "object") {
          const c = { ...(ch.coins ?? {}) };
          for (const k of ["gp", "sp", "cp"]) if (set.coins[k] != null) { const v = int(set.coins[k], 0, 99999999); if (v !== (c[k] ?? 0)) { said.push(`${v} ${k} (was ${c[k] ?? 0})`); c[k] = v; } }
          ch.coins = c;
        }
        if (set.give) {
          const e = roster.SHOP.find((x) => x.key === String(set.give.key ?? "")); if (!e) return refuse("bad-request", "no such item");
          const qty = int(set.give.qty ?? 1, 1, 999), items = [...(ch.items ?? [])], at = items.findIndex((it) => it.key === e.key && it.units == null);
          if (at >= 0) items[at] = { ...items[at], qty: (items[at].qty ?? 1) + qty }; else items.push({ key: e.key, qty });
          ch.items = items; said.push(`given ${qty > 1 ? `${qty} \u00d7 ` : ""}${e.name}`);
        }
        if (set.take != null) {
          const items = [...(ch.items ?? [])], i = Math.trunc(Number(set.take)); if (!items[i]) return refuse("bad-request", "no such item");
          const e = roster.SHOP.find((x) => x.key === items[i].key); items.splice(i, 1); ch.items = items;
          if (ch.ready?.weapon && !items.some((it) => it.key === ch.ready.weapon)) ch.ready = { ...ch.ready, weapon: null };
          if (ch.ready?.missile && !items.some((it) => it.key === ch.ready.missile)) ch.ready = { ...ch.ready, missile: null };
          said.push(`took ${e?.name ?? "an item"}`);
        }
        // where he stands: a settlement (in town), a hex (on the road), the whole party with him unless he is taken out of it
        const placeHex = (name) => { const pl = PLACES[name]; if (pl) return { q: pl.q, r: pl.r }; const k = Object.keys(map.hexes).find((kk) => map.hexes[kk].place === name); return k ? W.parse(k) : null; };
        let to = null;
        if (set.place) { const h = placeHex(String(set.place)); if (!h) return refuse("bad-request", "no such place"); to = { hex: h, where: String(set.place), doing: ["village", "town", "city", "abbey"].includes(placeInfo(String(set.place))?.kind) ? "town" : "road" }; }
        else if (set.hex && Number.isInteger(set.hex.q) && Number.isInteger(set.hex.r)) { const t = map.hexes[W.key(set.hex.q, set.hex.r)]; if (!t) return refuse("bad-request", "that hex isn't on the map"); to = { hex: { q: set.hex.q, r: set.hex.r }, where: t.place ?? W.TERRAIN[t.t]?.label ?? t.t, doing: t.place && ["village", "town", "city", "abbey"].includes(placeInfo(t.place)?.kind) ? "town" : "road" }; }
        const alive = set.alive == null ? null : !!set.alive;
        if (alive === false && ch.doing !== "dead") { ch = { ...ch, hp: 0, doing: "dead", diedIn: "the referee's ruling", death: { at: now(), day: set.day != null ? int(set.day,1,99999) : ch.day ?? camp.day ?? 1, where: ch.where ?? null, turn: ch.under?.turn ?? null }, encounter: null }; said.push("dead"); }
        if (alive === true && (ch.doing === "dead" || (ch.hp ?? 0) <= 0)) { const { diedIn, death, ...rest } = ch; ch = { ...rest, hp: Math.max(1, set.hp != null ? int(set.hp, 1, rest.maxHp ?? 1) : rest.maxHp ?? 1), doing: rest.under ? "dungeon" : rest.where && ["village", "town", "city", "abbey"].includes(placeInfo(rest.where)?.kind) && !rest.hex ? "town" : rest.doing === "dead" ? "town" : rest.doing }; said.push("alive again"); }
        if (set.clearEncounter && ch.encounter) { ch = { ...ch, encounter: null, doing: ch.doing === "encounter" ? "road" : ch.doing }; said.push("encounter cleared"); }
        if (set.day != null) { const v = int(set.day, 1, 99999); if (v !== ch.day) { said.push(`day ${ch.day ?? "?"}\u2192${v}`); ch.day = v; } }
        const band = to ? (set.alone ? [ch0] : ch0.under ? all.filter((c) => c.under && c.party === ch0.party) : (partyHolding(ch0.id)?.members ?? [ch0])) : [ch0];
        if (to) said.push(`${set.alone || band.length === 1 ? "" : "with his party "}to ${to.where}`);
        if (!said.length) return refuse("bad-request", "nothing to change");
        for (const m of band) {
          const base = m.id === ch0.id ? ch : m;
          const moved = to ? { ...base, hex: to.hex, where: to.where, doing: base.doing === "dead" ? "dead" : to.doing, under: null, encounter: null, trek: null, dayMoved: 0, restOwed: 0, ...(set.alone ? { party: base.id } : {}) } : base;
          put(m.id, moved);
        }
        log(tx, p, camp, `The referee changed ${ch0.name}: ${said.join(", ")}.`, [], { kind: "ruling" });
        return done({ ok: true, character: byId(ch0.id), changed: said });
      }

      // Company writes and party changes share this transaction. A stale
      // window cannot silently overwrite a roster saved on another device.
      let company=null;
      if (["companyRead","companySave","companyForget"].includes(op)) {
        const path=p.campaign+"/companies/"+encodeURIComponent(uid);
        const saved=await tx.get(path);
        const view=companyView({uid,all,owns,partyHolding,camp,saved});
        if(op==="companyRead")return {ok:true,company:{...view,contracts:ledger(all,uid,owns,camp.day??1,hk)}};
        if(data.stamp!==view.stamp)return refuse("stale","The roster changed. Reopen Company to review it.");
        const revision=(saved?.revision??0)+1;
        if(op==="companyForget"){
          tx.set(path,{revision,ids:[],name:""});
          return {ok:true};
        }
        const name=typeof data.name==="string"?data.name.trim().replace(/\s+/g," "):"";
        if(!name || name.length>48)return refuse("bad-request","Use a company name of 1 to 48 characters.");
        const selected=data.ids;
        if(!Array.isArray(selected)||!selected.length||selected.length>view.limit||new Set(selected).size!==selected.length)
          return refuse("bad-request","Choose 1 to "+view.limit+" different adventurers.");
        const abreast=data.abreast??view.abreast;
        if(![1,2,3].includes(abreast))return refuse("bad-request","Choose one to three abreast.");
        const order=data.order;
        if(order!==undefined && (!Array.isArray(order)||order.length!==selected.length||
            new Set(order).size!==selected.length||order.some(id=>!selected.includes(id))))
          return refuse("bad-request","Marching order must include each selected adventurer once.");
        const followers=[];
        for(const id of selected){
          const member=view.members.find(m=>m.id===id);
          if(!member)return refuse("forbidden","Choose your own living adventurers.");
          if(!member.available || member.where!==view.members.find(m=>m.id===selected[0]).where)
            return refuse("bad-request","Gather the selected adventurers in the same settlement.");
          for(const m of partyHolding(id).members){
            if(m.retainer && selected.includes(m.retainer.of) && owns(m,uid))followers.push(m.id);
            else if(m.owner!==uid && !m.retainer)return refuse("bad-request","Leave the multiplayer party before assembling your company.");
          }
        }
        company={path,record:{revision,name,abreast,ids:selected,...(order?{order}:{})},movers:[...new Set([...selected,...followers])]};
      }
      // the characters this op is about
      const many = ["companyRest", "move", "camp", "evade", "stand", "party"].includes(op);
      const ids = company ? company.movers : many && Array.isArray(data.ids) ? [...new Set(data.ids.filter((x) => ID.test(x ?? "")))].slice(0, op==="companyRest" ? all.length : 12) : ID.test(data.id ?? "") ? [data.id] : [];
      if (!ids.length) return refuse("bad-request", "which character?");
      const own = ["companyRest", "resupply", "rest", "rumour", "shop", "give", "party", "stow", "fetch", "heir", "notice", "hire", "dismiss", "seek", "offer", "recruits", "recruit", "release"].includes(op);
      for (const id of ids) {
        const ch = byId(id); if (!ch) return refuse("not-found", "no such character");
        if (own && !ref && !owns(ch, uid)) return refuse("forbidden", "not your character");
        if (ch.status !== "ready") return refuse("bad-request", `${ch.name || "he"} isn't finished`);
        if (ch.under) return refuse("bad-request", `${ch.name || "he"} is underground`);
      }
      // Verify source and destination before changing any character.
      if (data.groups && [...ids, ...(data.with ? [data.with] : [])].some(id => {
        const group = partyHolding(id);
        return !group || data.groups[id] !== membership(group);
      })) return refuse("stale", "Party or location changed. Review the party and try again.");
      const day0 = camp.day ?? 1;
      const loyalty = op === "recruit" || op === "offer" || op === "release" ? (await tx.get(p.loyalty)) ?? { of: {} } : null; // read before anything is written
      const put = (id, ch) => { const next = clean({ ...ch, updatedAt: now() }); tx.set(p.character(id), next); const i = all.findIndex((c) => c.id === id); if (i >= 0) all[i] = next; else all.push(next); };
      /**
       * Pay day (Book III, Men-at-Arms: so much a month): each month that has come due by `day` is paid from his gold;
       * the month he cannot pay, the men leave his service. Returns him as he is after it, and tells his player.
       */
      const afterPay = (ch, day) => { const s = M && ch.troops ? M.settlePay(ch.troops, ch.coins?.gp ?? 0, day) : null; return s && (s.paid || s.left) ? { ...ch, troops: s.troops, coins: { ...ch.coins, gp: s.gp } } : ch; };
      const recoverSpells = ch => ch.spellsSpent ? { remembered: ch.spellsSpent, spellsSpent: null } : {};
      const innRest = (ch, days, start) => {
        const { healed, ...clock } = W.innRecovery(ch, start, days);
        return { healed, recovery: { ...clock, ...recoverSpells(ch), expeditionLevel: null,
          restOwed: Math.max(0, (ch.restOwed ?? 0) - days) } };
      };
      const pay = (ch, day) => {
        if (!M || !ch.troops) return ch;
        const s = M.settlePay(ch.troops, ch.coins?.gp ?? 0, day); if (!s.paid && !s.left) return ch;
        log(tx, p, camp, `Day ${day}. ${s.left ? `${ch.name} could not pay his men-at-arms (${M.describe(ch.troops)}; ${M.monthlyPay(ch.troops)} gp a month) and they left his service.` : `${ch.name} paid his men-at-arms ${s.paid} gp${s.months > 1 ? ` for ${s.months} months` : ""}; they are paid to day ${s.troops.paidTo}.`}`, ch.owner ? [ch.owner] : null, { kind: "event" });
        return { ...ch, troops: s.troops, coins: { ...ch.coins, gp: s.gp } };
      };
      const nameList = (list) => list.map((c) => c.name).join(", ");
      const leaderSays = "the party's leader walks it; take your own out of the party to go your own way";

      if (op === "party" || company) {
        if(company && data.with!=null)return refuse("bad-request","Assemble a separate company.");
        const movers = ids.map(byId), target = data.with != null && ID.test(data.with) ? partyHolding(data.with) : null;
        if (data.with != null && !target) return refuse("not-found", "no such party");
        if (movers.some(c => partyHolding(c.id)?.members.some(m => m.doing === "encounter")) || target?.members.some((c) => c.doing === "encounter")) return refuse("bad-request", "an encounter waits on the referee: the party stays as it is until it's settled");
        if ([...movers, ...(target?.members ?? [])].some(m => m.doing !== movers[0].doing))
          return refuse("bad-request", "Meet in town or on the road before joining.");
        if(overLimit(camp,[...movers,...(target?.members??[])]))return refuse("full","Each player may field up to "+limitOf(camp)+" adventurers in a party.");
        const g = P.regroup(above(), ids, target ? target.id : null, hk);
        if (!g.ok) return refuse("bad-request", g.error);
        if(company)tx.set(company.path,company.record);
        // Each owner subscribes to their own characters. Notify the remaining
        // members too, even when their leader and position did not change.
        const affected = new Set([...ids, ...(target ? [target.id] : [])]
          .flatMap(id => partyHolding(id)?.members.map(m => m.id) ?? []));
        for (const id of affected) if (!Object.hasOwn(g.set,id)) put(id,byId(id));
        for (const [id, pid] of Object.entries(g.set)) put(id, { ...byId(id), party: pid });
        if(company){
          const order=[...(company.record.order??company.record.ids),...ids.filter(id=>!company.record.ids.includes(id))];
          order.forEach((id,march)=>put(id,{...byId(id),march,abreast:company.record.abreast}));
        }
        const now2 = partyHolding(ids[0]), met = dayTogether(now2.members, day0);
        for (const m of now2.members) if ((m.day ?? null) !== met) put(m.id, { ...byId(m.id), day: met }); // they travel together from the later one's day
        log(tx, p, camp, company ? `${company.record.name} assembled under ${movers[0].name}. ${nameList(movers)}.` : target ? `${nameList(movers)} joined ${now2.leader.name}'s party.` : movers.length === 1 ? `${movers[0].name} went his own way.` : `${nameList(movers)} set off as a party of their own, ${movers[0].name} leading.`, null, { kind: "party", journalDay: met });
        return done({ ok: true, party: g.party });
      }

      const party = partyHolding(ids[0]);
      if (op === "lead") {
        if (!party) return refuse("bad-request", "he isn't travelling");
        if (party.members.some(m => m.doing === "encounter")) return refuse("bad-request", "Resolve the encounter before changing leaders.");
        if (!ref && !owns(party.leader, uid)) return refuse("forbidden", "only the leader's player hands the lead on");
        // Freeze the effective order before changing the leader-first service list.
        const g = P.lead(above(), ids[0], hk);
        marching(party.members).forEach((m,march)=>put(m.id,{...byId(m.id),party:g.party,march,abreast:widthOf(party)}));
        log(tx, p, camp, `${byId(ids[0]).name} leads the party now.`, null, { kind: "party", journalDay: dayTogether(party.members, day0) });
        return done({ ok: true, party: g.party });
      }

      if(op==="formation"){
        const pt=partyHolding(ids[0]);
        if(!pt || !P.mayWalk(pt,uid,{referee:ref,owns}))return refuse("forbidden","Only the leader or referee sets the formation.");
        if(pt.members.some(m=>m.encounter || m.doing==="encounter"))return refuse("bad-request","Resolve the encounter first.");
        if(data.membership!==membership(pt))return refuse("stale","Review the current party and formation.");
        const {order,abreast}=data;
        if(![1,2,3].includes(abreast) || !Array.isArray(order) || order.length!==pt.members.length || !pt.members.every(m=>order.includes(m.id)))
          return refuse("bad-request","Choose one to three abreast and place each member once.");
        order.forEach((id,march)=>put(id,{...byId(id),march,abreast}));
        return done({ok:true});
      }
      if (op === "march") {
        const first = byId(ids[0]), order = [...new Set((Array.isArray(data.order) ? data.order : []).filter((x) => ID.test(x ?? "")))].slice(0, 24);
        if (!order.length) return refuse("bad-request", "which order?");
        for (const id of order) {
          const ch = byId(id);
          if(ch?.encounter || ch?.doing==="encounter")return refuse("bad-request","Resolve the encounter first.");
          if (!ch || !P.travels(ch) || ch.under || hk(ch) !== hk(first)) return refuse("bad-request", "they aren't standing together");
          if (!ref && !owns(ch, uid)) return refuse("forbidden", "not your character");
        }
        order.forEach((id, i) => put(id, { ...byId(id), march: i }));
        return done({ ok: true, order });
      }
      if (op === "spots") { // the company walks: every token placed in the one transaction, or none
        const first = byId(ids[0]), list = (Array.isArray(data.spots) ? data.spots : []).slice(0, 24), n = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v)) || 0));
        if (!list.length) return refuse("bad-request", "who walks where?");
        for (const s of list) {
          const ch = ID.test(s?.id ?? "") ? byId(s.id) : null;
          if (!ch || ch.doing !== "town" || ch.under || hk(ch) !== hk(first)) return refuse("bad-request", "they aren't together in a settlement");
          if (!ref && !owns(ch, uid)) return refuse("forbidden", "not your character");
        }
        for (const s of list) put(s.id, { ...byId(s.id), spot: { x: n(s.x, 860), y: n(s.y, 680) } });
        return done({ ok: true });
      }
      if (op === "spot") { // where his token stands on the settlement's map (a drag in the town scene)
        const one = byId(ids[0]);
        if (!ref && !owns(one, uid)) return refuse("forbidden", "not your character");
        if (one.doing !== "town") return refuse("bad-request", "he isn't in a settlement");
        const n = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v)) || 0));
        put(one.id, { ...one, spot: { x: n(data.x, 860), y: n(data.y, 680) } });
        return done({ ok: true });
      }
      if (op === "enter") {
        const one = byId(ids[0]);
        if (one.doing === "dead") return refuse("bad-request", "he is dead");
        if (!ref && !owns(one, uid) && !(party && P.mayWalk(party, uid, { referee: ref, owns }))) return refuse("forbidden", "not your character");
        if (!party) return refuse("bad-request", "No active party.");
        const solo = data.alone === true || !P.mayWalk(party, uid, {referee:ref, owns});
        if (solo && !ref && !owns(one, uid)) return refuse("forbidden", "not your character");
        let who = party.members;
        if (who.some((c) => c.doing === "encounter")) return refuse("bad-request", "an encounter waits on the referee");
        const h = hexOf(one), place = placeAt(map.hexes, h);
        if (data.place !== "road" && (!place || !placeInfo(place))) return refuse("bad-request", "no village here");
        // A personal scene change must also end automatic following, including for older clients.
        if (solo && party.members.length > 1) {
          const split = P.regroup(above(), [one.id], null, hk);
          if (!split.ok) return refuse("bad-request", split.error);
          for (const m of party.members) put(m.id, { ...m, party: split.set[m.id] ?? P.partyIdOf(m) });
          who = [byId(one.id)];
          log(tx, p, camp, one.name + " left the party to travel independently.", null, { kind: "party", journalDay: dayOf(one, day0) });
        }
        for (const ch of who) put(ch.id, data.place === "road" ? { ...ch, hex: h, where: place ?? W.TERRAIN[map.hexes[W.key(h.q, h.r)]?.t ?? "clear"].label, doing: "road" } : { ...ch, hex: h, where: place, doing: "town" });
        return done({ ok: true });
      }

      if(op==="companyRest" || op==="resupply"){
        const first=byId(ids[0]), group=partyHolding(first.id), place=placeAt(map.hexes,hexOf(first));
        const resting=op==="companyRest", info=place && placeInfo(place);
        if(!info || data.place!==place || !(resting?info.inn:info.market) ||
           (resting && (!Array.isArray(data.ids)||data.ids.length!==ids.length)))
          return refuse("bad-request","Check the settlement and selected characters.");
        const selected=ids.map(byId);
        if(selected.some((c,i)=>c.doing!=="town" || !(c.hp>0) || !group?.members.some(m=>m.id===c.id) ||
          placeAt(map.hexes,hexOf(c))!==place || (data.expected?.[i]!==roster.townSnapshot(c) && !(resting && data.expected?.[i]===roster.restSnapshot(c)))))
          return refuse("stale","Company changed. Reopen headquarters to review.");
        if(!resting){
          const quote=roster.resupply(first,data.keys);
          if(!quote.ok)return refuse("bad-request",quote.error);
          put(first.id,quote.ch);
          const text=first.name+" bought "+data.keys.map(k=>roster.supplies.find(e=>e.key===k).name).join(", ")+" for "+quote.cost+" gp.";
          log(tx,p,camp,text,first.owner?[first.owner]:null);
          return done({ok:true,text,character:byId(first.id)});
        }
        const days=data.days;
        if(!Number.isInteger(days)||days<1||days>60)return refuse("bad-request","Choose 1–60 whole days.");
        const results=selected.map(ch=>{
          const start=Math.max(ch.day??day0,day0),day=start+days;
          const {healed,recovery}=innRest(ch,days,start);
          put(ch.id,{...pay(ch,day),day,daysWalked:0,dayMoved:0,...recovery,hp:ch.hp+healed,expedition:null});
          return ch.name+" +"+healed+" HP (day "+day+")";
        });
        const text="Rested at "+info.inn+" for "+days+" day"+(days===1?"":"s")+". "+results.join(", ")+".";
        log(tx,p,camp,text,null,{kind:"travel"});
        return done({ok:true,text,characters:ids.map(byId)});
      }

      if (op === "rest") {
        const ch = byId(ids[0]), id = ch.id; const h = hexOf(ch), place = placeAt(map.hexes, h);
        if (!place || !placeInfo(place)?.inn) return refuse("bad-request", "no inn here: rest on the road with Camp");
        if (ch.doing === "dead") return refuse("bad-request", "he is dead");
        if (ch.doing !== "town") return refuse("bad-request", "Enter town before resting at the inn.");
        const days = Math.min(60, Math.max(1, Math.trunc(Number(data.days ?? 1)) || 1));
        const { healed, recovery } = innRest(ch, days, Math.max(ch.day ?? day0, day0));
        const day = Math.max(ch.day ?? day0, day0) + days;
        put(id, { ...pay(ch, day), hex: h, where: place, doing: "town", day, daysWalked: 0, dayMoved: 0, ...recovery, hp: (ch.hp ?? 0) + healed, expedition: null }); // rested in town: the next descent is a new expedition
        log(tx, p, camp, `Day ${day}. ${ch.name} rested ${days} day${days === 1 ? "" : "s"} at ${placeInfo(place).inn}${healed ? ` and healed ${healed} hit point${healed === 1 ? "" : "s"}` : ""}.`, null, { kind: "travel" });
        return done({ ok: true, healed, day });
      }

      if (op === "rumour") {
        const ch = byId(ids[0]), id = ch.id; const h = hexOf(ch), place = placeAt(map.hexes, h);
        if (!place || !placeInfo(place)?.inn) return refuse("bad-request", "no tavern here");
        const cost = W.rumourCost(d6(), rollDie(10));
        if ((ch.coins?.gp ?? 0) < cost) return refuse("bad-request", `the rounds would cost ${cost} gp; he has ${ch.coins?.gp ?? 0}`);
        const lists = (await tx.get(p.rumours)) ?? {};
        const list = lists[place]?.length ? lists[place] : place === W.WESTMARK.home ? W.WESTMARK.rumours : [];
        if (!list.length) return refuse("bad-request", "nobody here has anything to say tonight");
        const heard = ch.heard ?? [];
        const fresh = list.map((r, i) => i).filter((i) => !heard.includes(`${place}:${i}`));
        const pick = (fresh.length ? fresh : list.map((r, i) => i))[rollDie(fresh.length || list.length) - 1];
        const r = list[pick];
        if (r.reveals) { await region([r.reveals]); learn(known, map, r.reveals, { rumoured: true }); if (!r.truth && known.hexes[W.key(r.reveals.q, r.reveals.r)]) known.hexes[W.key(r.reveals.q, r.reveals.r)].rumoured = true; }
        put(id, { ...ch, hex: h, coins: { ...ch.coins, gp: ch.coins.gp - cost }, heard: [...heard, `${place}:${pick}`].slice(-100) });
        save();
        log(tx, p, camp, `${ch.name} bought a round at ${placeInfo(place).inn} (${cost} gp) and heard: "${r.text}"`, [ch.owner], { rumour: { truth: r.truth } });
        return { ok: true, cost, text: r.text, ...knowledge() };
      }

      if (op === "heir") {
        const ch = byId(ids[0]), text = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max), name = text(data.name, 40), relation = text(data.relation, 40);
        put(ch.id, { ...ch, heir: name ? { name, relation: relation || "relative" } : null });
        return { ok: true, character: { id: ch.id, ...byId(ch.id) } };
      }
      /*
       * Retainers (Book I, Non-Player Characters; v1.577.00). seek: he advertises at the inn for one of a class.
       * offer: gold and terms put to the one who came forward, on Book I's two dice. release: a retainer is let go.
       * Loyalty is rolled when he enters service and kept in world/loyalty, where only the referee's requests reach.
       */
      if (["seek","offer","recruits","recruit"].includes(op)) {
        if (!RT) return refuse("bad-request", "retainers aren't deployed");
        const ch0 = byId(ids[0]), h = hexOf(ch0), place = placeAt(map.hexes, h), info = placeInfo(place);
        if (ch0.doing === "dead") return refuse("bad-request", "he is dead");
        if (ch0.retainer) return refuse("bad-request", `${ch0.name} is in service himself`);
        if (!info?.inn || ch0.doing !== "town") return refuse("bad-request", "retainers are sought at an inn");
        const serving = all.filter((c) => c.retainer?.of === ch0.id && c.doing !== "dead"), most = RT.hirelingsFor(ch0.abilities?.cha).max;
        const today = dayOf(ch0, day0), label = (cls) => roster.CLASS_LABEL[cls] ?? cls;
        let board,path,entry;
        if(op==="recruits" || op==="recruit"){
          if(!ch0.owner || ch0.hp<=0 || ch0.encounter || !RT.SEEK_CHANCE[info.kind])
            return refuse("bad-request","Choose a living adventurer at a settlement inn.");
          const week=Math.floor((day0-1)/7)+1;
          path=p.campaign+"/recruitment/"+encodeURIComponent(place);
          board=await tx.get(path);
          if(op==="recruits"){
            if(board?.week!==week){
              board=makeBoard({place,kind:info.kind,week,roster,RT,d6,rollDie});
              tx.set(path,clean(board));
            }
            return {ok:true,...boardView(board,ch0.id,roster,RT),inn:info.inn,kept:serving.length,limit:most,
              gold:afterPay(ch0,today).coins?.gp??0,hirer:ch0.name};
          }
          entry=board?.week===week && board.entries.find(e=>e.id===data.candidate);
          if(!entry || entry.taken)return refuse("stale","This candidate is no longer available. Refresh the list.");
          if(entry.offers[ch0.id]===-1)return refuse("bad-request","This candidate already declined your service.");
          if(!Number.isSafeInteger(data.gp)||!Object.hasOwn(RT.TERMS,data.terms))return refuse("bad-request","Choose a whole gold amount and valid terms.");
        }
        if (serving.length >= most) return refuse("bad-request", `Charisma ${ch0.abilities?.cha}: he may keep ${most} and has ${serving.length}`);
        if (op === "seek") {
          const cls = String(data.cls ?? ""), method = String(data.method ?? ""), way = RT.SEEK[method];
          if (!RT.RETAINER_CLASSES.includes(cls)) return refuse("bad-request", "one of which class?");
          if (!way) return refuse("bad-request", "seek him how?");
          if (!RT.seekChance(info.kind, method)) return refuse("bad-request", `nobody is to be found that way in ${place}`);
          const start = Math.max(ch0.day ?? day0, day0), want = way.daily ? Math.max(1, Math.min(RT.SEEK_MAX_DAYS, Math.trunc(Number(data.days)) || 1)) : way.days;
          const purse = afterPay(ch0, start + want).coins?.gp ?? 0; // what he can count on if his men's pay falls due in the meantime
          const r = RT.seek(info.kind, method, { days: want, gp: purse, roll: rollDie });
          if (!r.days) return refuse("bad-request", way.daily ? `he hasn't the gold for a day of it; he has ${purse} gp` : `the notices cost ${way.cost} gp; he has ${purse}`);
          const day = start + r.days, ch = pay(ch0, day), gp = (ch.coins?.gp ?? 0) - r.spent;
          const { healed, recovery } = innRest(ch, r.days, start);
          const applicant = r.found ? { place, day, cls, name: rules.generateMedievalName?.({ style: "commoner", culture: "generic" }) || `a ${label(cls)}`, last: 0 } : null;
          put(ch.id, { ...ch, coins: { ...ch.coins, gp }, hex: h, where: place, doing: "town", day, daysWalked: 0, dayMoved: 0, ...recovery, hp: (ch.hp ?? 0) + healed, expedition: null, applicant });
          log(tx, p, camp, `Day ${day}. ${ch.name} sought a ${label(cls)} at ${info.inn} (${way.name.toLowerCase()}, ${r.days} day${r.days === 1 ? "" : "s"}, ${r.spent} gp). ${applicant ? `${applicant.name} came forward and waits on an offer.` : `Nobody came forward${r.short ? "; his gold ran short" : ""}.`}`, ch.owner ? [ch.owner] : null, { kind: "travel" });
          return done({ ok: true, character: { id: ch.id, ...byId(ch.id) }, found: !!applicant, name: applicant?.name ?? null, days: r.days, spent: r.spent, day });
        }
        const ap = entry ? {name:entry.pc.name,cls:entry.pc.cls,place,day:today,last:entry.offers[ch0.id]??0} : ch0.applicant, live = ap && ap.place === place && today <= ap.day + RT.SEEK_MAX_DAYS;
        if (!live) return refuse("bad-request", "nobody waits on his offer here: seek one first");
        const gp = Math.trunc(Number(data.gp)), terms = Object.hasOwn(RT.TERMS,data.terms) ? data.terms : "wages", has = afterPay(ch0, today).coins?.gp ?? 0;
        if (!(gp >= RT.MIN_OFFER)) return refuse("bad-request", `no man is tempted into service for less than ${RT.MIN_OFFER} gp (Book I)`);
        if (gp <= (ap.last ?? 0)) return refuse("bad-request", `he was uncertain at ${ap.last} gp: offer more`);
        if (gp > has) return refuse("bad-request", `he has ${has} gp`);
        const rate=data.rate??DEFAULT_WAGE;
        if(!validWage(rate))return refuse("bad-request","Monthly wages must be 1 to 999 whole gp.");
        const o = RT.makeOffer(d6(), d6(), gp, ch0.abilities?.cha);
        const dice = `2d6 [${o.dice.join(",")}]${o.offer ? ` +${o.offer} for the offer` : ""}${o.charisma ? ` ${o.charisma > 0 ? "+" : "−"}${Math.abs(o.charisma)} for Charisma` : ""} = ${o.total}`;
        const said = `Day ${today}. ${ch0.name} offered ${ap.name}, a ${label(ap.cls)}, ${gp} gp (${RT.TERMS[terms]}, ${rate} gp per 30 days): ${dice}.`;
        const mine = ch0.owner ? [ch0.owner] : null;
        if (!o.accepts) {
          if(entry){
            entry.offers[ch0.id]=o.open?gp:-1;
            tx.set(path,clean(board));
            put(ch0.id,pay(ch0,today));
          }else put(ch0.id, { ...pay(ch0, today), applicant: o.open ? { ...ap, last: gp } : null });
          log(tx, p, camp, `${said} ${o.open ? "He is uncertain: a better offer may sway him." : o.key === "Attack" ? "He takes it as an insult, and it nearly comes to blows; he is gone." : "He refuses, and is gone."}`, mine, { kind: "event" });
          return { ok: true, character: { id: ch0.id, ...byId(ch0.id) }, result: o.key, total: o.total, accepted: false, open: o.open };
        }
        const fin=entry?{ok:true,ch:entry.pc}:makeRetainer(roster,RT,d6,ap,ch0.alignment??"neutral");
        if(!fin.ok)return refuse("bad-request",fin.error);
        if(entry){entry.taken=true;tx.set(path,clean(board));}
        const rid = entry ? `ret-${h.q}-${h.r}-${board.week}-${board.entries.indexOf(entry)}` : `ret-${now().toString(36)}-${rollDie(1000000).toString(36)}`, owner = ch0.owner ?? null;
        const loyal = RT.rollLoyalty([d6(), d6(), d6()], ch0.abilities?.cha, o.loyaltyBonus);
        const ch = pay(ch0, today), band = partyHolding(ch.id);
        const ret = roster.withAccess({ ...fin.ch, id: rid, contract:newContract(rate,today), owner, ownership: { default: roster.OWNERSHIP.NONE, ...(owner ? { [owner]: roster.OWNERSHIP.OWNER } : {}) }, folder: ch.folder ?? null, createdAt: now(),
          hex: h, where: place, doing: "town", day: today, party: band?.id ?? ch.id, march: 99, ...(ch.spot ? { spot: ch.spot } : {}), retainer: { of: ch.id, ofName: ch.name, terms, offer: gp, since: today, place } }, camp.members ?? []);
        put(rid, ret);
        put(ch.id, { ...ch, party: band?.id ?? ch.id, coins: { ...ch.coins, gp: (ch.coins?.gp ?? 0) - gp }, applicant: entry ? ch.applicant??null : null, hirelings: [...(ch.hirelings ?? []).filter((x) => x.id !== rid), { id: rid, name: ret.name }] });
        tx.set(p.loyalty, clean({ of: { ...(loyalty.of ?? {}), [rid]: { score: loyal.score, dice: loyal.dice, charisma: loyal.charisma, bonus: loyal.bonus, hirer: ch.id, day: today } } }));
        log(tx, p, camp, `${said} ${o.key === "Enthusiast" ? "He is eager for it, and" : "He accepts, and"} enters ${ch.name}'s service.`, mine, { kind: "party" });
        log(tx, p, camp, `${ret.name}'s loyalty to ${ch.name}: 3d6 [${loyal.dice.join(",")}]${loyal.charisma ? ` ${loyal.charisma > 0 ? "+" : "−"}${Math.abs(loyal.charisma)} Charisma` : ""}${loyal.bonus ? ` +${loyal.bonus} enthusiast` : ""} = ${loyal.score}: ${loyal.morale.deserts ? "he will desert at the first opportunity" : loyal.morale.neverChecks ? "he need never check morale" : loyal.morale.mod ? `${loyal.morale.mod > 0 ? "+" : "−"}${Math.abs(loyal.morale.mod)} on his morale dice` : "average, nothing on his morale dice"}. The players are not told.`, [], { kind: "ruling" });
        return done({ ok: true, character: { id: ch.id, ...byId(ch.id) }, retainer: { id: rid, ...byId(rid) }, result: o.key, total: o.total, accepted: true });
      }
      if(op==="contractStart"||op==="contractPay"){
        const r=byId(ids[0]),m=byId(r.retainer?.of);
        if(!m||!owns(m,uid)||!owns(r,uid))return refuse("forbidden","Only the employer’s player may settle this contract.");
        if(r.hp<=0||m.hp<=0||m.under||m.encounter||r.encounter||!["town","road"].includes(m.doing)||r.doing!==m.doing||hk(m)!==hk(r))
          return refuse("bad-request","Meet above ground outside combat to settle wages.");
        const {day,months,due}=account(r,m,day0);
        let contract,text;
        if(op==="contractStart"){
          if(r.contract||!validWage(data.rate))return refuse("bad-request","Choose a new contract rate from 1 to 999 gp.");
          contract=newContract(data.rate,day);
          text=`${m.name} and ${r.name} agreed to ${data.rate} gp every 30 days, starting day ${day}.`;
        }else{
          if(!due||data.due!==due||data.paidThrough!==r.contract.paidThrough)return refuse("stale","Wages changed. Reopen My company.");
          if((m.coins?.gp??0)<due)return refuse("bad-request","Insufficient gold. The unpaid balance carries forward.");
          contract={...r.contract,paidThrough:r.contract.paidThrough+months*MONTH,paid:r.contract.paid+due};
          put(m.id,{...m,coins:{...m.coins,gp:m.coins.gp-due}});
          text=`${m.name} paid ${r.name} ${due} gp in wages through day ${contract.paidThrough}.`;
        }
        put(r.id,{...r,contract,coins:{...r.coins,gp:(r.coins?.gp??0)+due}});
        log(tx,p,camp,text,[m.owner],{kind:"party",journalDay:day});
        return done({ok:true,contract,paid:due});
      }
      if (op === "release") {
        const r0 = byId(ids[0]), master = r0.retainer ? byId(r0.retainer.of) : null;
        if (!r0.retainer) return refuse("bad-request", `${r0.name} is nobody's retainer`);
        if(master && master.doing!=="dead" && r0.doing!=="dead" && account(r0,master,day0).due)
          return refuse("bad-request","Settle unpaid wages in My company before release.");
        const today = dayOf(r0, day0), g = P.regroup(above(), [r0.id], null, hk);
        const freed = roster.setOwnership({ ...r0, retainer: null, contract:null, served: { contract:r0.contract??null,terms:r0.retainer.terms, of: r0.retainer.of, ofName: r0.retainer.ofName ?? master?.name ?? "", until: today } }, { default: roster.OWNERSHIP.NONE }, camp.members ?? []);
        if (!freed.ok) return refuse("bad-request", freed.error);
        if (g.ok) for (const [id, pid] of Object.entries(g.set)) if (id !== r0.id) put(id, { ...byId(id), party: pid });
        put(r0.id, { ...freed.ch, party: r0.id });
        if (master) put(master.id, { ...byId(master.id), hirelings: (byId(master.id).hirelings ?? []).filter((x) => x.id !== r0.id) });
        const of = { ...(loyalty.of ?? {}) }; delete of[r0.id]; tx.set(p.loyalty, clean({ of }));
        log(tx, p, camp, `Day ${today}. ${master?.name ?? "His master"} released ${r0.name} from his service.`, master?.owner ? [master.owner] : null, { kind: "party" });
        return done({ ok: true, released: r0.id });
      }

      /*
       * Men-at-arms (Book III; v1.574.00). notice: a week of notices at the inn, 100-600 gp, each type sought rolled for
       * by itself. hire: men who answered are taken into service, a month's pay down. dismiss: men are let go.
       */
      if (op === "notice" || op === "hire" || op === "dismiss") {
        if (!M) return refuse("bad-request", "hiring isn't deployed");
        const ch0 = byId(ids[0]), h = hexOf(ch0), place = placeAt(map.hexes, h), info = placeInfo(place);
        if (ch0.doing === "dead") return refuse("bad-request", "he is dead");
        const today = dayOf(ch0, day0), type = String(data.type ?? ""), n = Math.trunc(Number(data.n ?? 1));
        if (op === "dismiss") {
          const has = M.menOf(ch0.troops)[type] ?? 0;
          if (!has || !(n >= 1)) return refuse("bad-request", "dismiss whom?");
          const ch = pay(ch0, today), gone = Math.min(n, M.menOf(ch.troops)[type] ?? 0);
          if (gone) log(tx, p, camp, `Day ${today}. ${ch.name} let ${gone} ${gone === 1 ? M.TROOPS[type].one : M.TROOPS[type].name} go.`, ch.owner ? [ch.owner] : null, { kind: "travel" });
          put(ch.id, { ...ch, troops: M.dismiss(ch.troops, type, n) });
          return { ok: true, character: { id: ch.id, ...byId(ch.id) } };
        }
        if (!info?.inn || ch0.doing !== "town") return refuse("bad-request", "notices are posted at an inn");
        const offered = M.offeredAt(info);
        if (op === "notice") {
          const spend = M.noticeSpend(data.gp), types = [...new Set((Array.isArray(data.types) ? data.types : []).map(String))].filter((k) => offered.includes(k));
          if (!types.length) return refuse("bad-request", offered.length ? "which men is he looking for?" : `no men-at-arms are to be had in ${place}`);
          const day = Math.max(ch0.day ?? day0, day0) + M.NOTICE.days, gp = afterPay(ch0, day).coins?.gp ?? 0;
          if (gp < spend) return refuse("bad-request", `a week of notices at that rate costs ${spend} gp; he has ${gp}${gp < (ch0.coins?.gp ?? 0) ? " once his men are paid" : ""}`);
          const ch = pay(ch0, day);
          const found = {}, rolls = {};
          for (const k of types) { const a = M.answer(info.kind, spend, rollDie); rolls[k] = { pct: a.pct, chance: a.chance }; if (a.n) found[k] = a.n; }
          const { healed, recovery } = innRest(ch, M.NOTICE.days, day - M.NOTICE.days);
          const came = M.describe({ men: found }), none = types.filter((k) => !found[k]).map((k) => M.TROOPS[k].name);
          put(ch.id, { ...ch, coins: { ...ch.coins, gp: gp - spend }, hex: h, where: place, doing: "town", day, daysWalked: 0, dayMoved: 0, ...recovery, hp: (ch.hp ?? 0) + healed, expedition: null, notice: { place, day, spend, found, rolls } });
          log(tx, p, camp, `Day ${day}. ${ch.name} posted notices at ${info.inn} for a week (${spend} gp). ${came ? `${came} answered` : "Nobody answered"}${came && none.length ? `; no ${none.join(" or ")}` : ""}.${healed ? ` He healed ${healed} hit point${healed === 1 ? "" : "s"} in the week.` : ""}`, ch.owner ? [ch.owner] : null, { kind: "travel" });
          return done({ ok: true, character: { id: ch.id, ...byId(ch.id) }, found, day });
        }
        const note = ch0.notice, waiting = note && note.place === place && today <= note.day + M.NOTICE.days ? note.found?.[type] ?? 0 : 0;
        if (!M.TROOPS[type] || !(n >= 1)) return refuse("bad-request", "hire whom?");
        if (n > waiting) return refuse("bad-request", waiting ? `only ${waiting} ${M.TROOPS[type].name} answered his notices` : `no ${M.TROOPS[type].name} are waiting on him here: post notices first`);
        const dry = afterPay(ch0, today), gp = dry.coins?.gp ?? 0, cost = M.hireCost(dry.troops, type, n, today);
        if (M.countOf(dry.troops) + n > M.ARMORER_CAP) return refuse("bad-request", `he needs an Armorer to keep more than ${M.ARMORER_CAP} fighters (Book III)`);
        if (gp < cost) return refuse("bad-request", `their pay to the next pay day is ${cost} gp; he has ${gp}`);
        const ch = pay(ch0, today), troops = M.hire(ch.troops, type, n, today), found = { ...note.found, [type]: waiting - n }; if (!found[type]) delete found[type];
        put(ch.id, { ...ch, coins: { ...ch.coins, gp: gp - cost }, troops, notice: { ...note, found } });
        log(tx, p, camp, `Day ${today}. ${ch.name} took ${n} ${n === 1 ? M.TROOPS[type].one : M.TROOPS[type].name} into service at ${M.TROOPS[type].pay} gp a month each (${cost} gp down; paid to day ${troops.paidTo}).`, ch.owner ? [ch.owner] : null, { kind: "travel" });
        return { ok: true, character: { id: ch.id, ...byId(ch.id) }, cost };
      }
      if (op === "stow" || op === "fetch") {
        const ch = byId(ids[0]), h = hexOf(ch), place = placeAt(map.hexes, h);
        if (!place || !placeInfo(place)?.inn || ch.doing !== "town") return refuse("bad-request", "there is no inn here to keep a strongbox");
        const boxes = { ...(ch.strongbox ?? {}) }, box = { gp: boxes[place]?.gp ?? 0, items: (boxes[place]?.items ?? []).map((i) => ({ ...i })) }, has = ch.coins?.gp ?? 0;
        let next = ch, what;
        if (data.gp != null) {
          const gp = Math.trunc(Number(data.gp)), from = op === "stow" ? has : box.gp;
          if (!(gp >= 1)) return refuse("bad-request", "how much gold?");
          if (gp > from) return refuse("bad-request", op === "stow" ? `he has ${has} gp` : `there are ${box.gp} gp in the strongbox`);
          box.gp += op === "stow" ? gp : -gp; next = { ...ch, coins: { ...ch.coins, gp: has + (op === "stow" ? -gp : gp) } }; what = `${gp} gp`;
        } else if (op === "stow") {
          const index = Number(data.item), it = ch.items?.[index], e = it ? roster.SHOP.find((x) => x.key === it.key) ?? null : null;
          if (!e) return refuse("bad-request", "put what in?");
          const out = roster.sell(ch, index, { town: true }); if (!out.ok) return refuse("bad-request", out.error); // the shop's own way of taking one of a thing from his pack (and his hand)
          next = { ...out.ch, coins: { ...out.ch.coins, gp: has } };
          const same = box.items.find((i) => i.key === it.key && i.units === it.units); if (same) same.qty = (same.qty ?? 1) + 1; else box.items.push({ ...it, qty: 1 });
          what = e.name;
        } else {
          const index = Number(data.item), it = box.items[index], e = it ? roster.SHOP.find((x) => x.key === it.key) ?? null : null;
          if (!e) return refuse("bad-request", "take what out?");
          const into = roster.buy({ ...ch, coins: { ...ch.coins, gp: has + e.cost } }, it.key, { town: true, units: it.units }); // as if bought, less the price: what he may not carry twice stays in the box
          if (!into.ok) return refuse("bad-request", into.error);
          next = { ...into.ch, coins: { ...into.ch.coins, gp: has } };
          if ((it.qty ?? 1) > 1) it.qty -= 1; else box.items.splice(index, 1);
          what = e.name;
        }
        if (box.gp > 0 || box.items.length) boxes[place] = box; else delete boxes[place];
        put(ch.id, { ...next, strongbox: boxes });
        return { ok: true, character: { id: ch.id, ...byId(ch.id) }, what };
      }
      if (op === "give") {
        const ch = byId(ids[0]), to = ID.test(data.to ?? "") ? byId(data.to) : null;
        if (!to || to.id === ch.id || !P.travels(to) || to.status !== "ready") return refuse("bad-request", "give it to whom?");
        const both = (a, b) => !b.under && hk(a) === hk(b) && (a.doing === "town" ? b.doing === "town" : P.partyIdOf(a) === P.partyIdOf(b));
        if (!P.travels(ch) || !both(ch, to)) return refuse("bad-request", `${to.name} isn't with him`);
        let giver, taker, what;
        if (data.gp != null) {
          const gp = Math.trunc(Number(data.gp)), has = ch.coins?.gp ?? 0;
          if (!(gp >= 1)) return refuse("bad-request", "how much gold?");
          if (gp > has) return refuse("bad-request", `he has ${has} gp`);
          giver = { ...ch, coins: { ...ch.coins, gp: has - gp } }; taker = { ...to, coins: { ...to.coins, gp: (to.coins?.gp ?? 0) + gp } }; what = `${gp} gp`;
        } else {
          const index = Number(data.item), it = ch.items?.[index], e = it ? roster.SHOP.find((x) => x.key === it.key) ?? null : null;
          if (!e) return refuse("bad-request", "give what?");
          // the shop's own rules move the thing: one of it leaves his pack (and his hand, if it was his readied weapon), and the
          // other takes it as if bought, less the price, so what his class may not use or carry twice he is not handed
          const out = roster.sell(ch, index, { town: true }), into = roster.buy({ ...to, coins: { ...to.coins, gp: (to.coins?.gp ?? 0) + e.cost } }, it.key, { town: true, units: it.units });
          if (!out.ok) return refuse("bad-request", out.error);
          if (!into.ok) return refuse("bad-request", `${to.name}: ${into.error}`);
          giver = { ...out.ch, coins: { ...out.ch.coins, gp: ch.coins?.gp ?? 0 } }; taker = { ...into.ch, coins: { ...into.ch.coins, gp: to.coins?.gp ?? 0 } }; what = e.name;
        }
        const met = dayTogether([ch, to], day0); giver = { ...giver, day: met }; taker = { ...taker, day: met }; // they met to do it: the one behind is moved up
        put(ch.id, giver); put(to.id, taker);
        if ((ch.owner ?? null) !== (to.owner ?? null)) log(tx, p, camp, `${ch.name} gave ${to.name} ${what}.`, null, { kind: "party", journalDay: met });
        return { ok: true, character: { id: ch.id, ...giver }, other: { id: to.id, ...taker }, gave: what };
      }

      if (op === "shop") {
        const ch = byId(ids[0]), id = ch.id; const h = hexOf(ch), place = placeAt(map.hexes, h);
        if (!place || !placeInfo(place)?.market) return refuse("bad-request", "no market here");
        if (data.valuable != null) {
          if (ch.doing!=="town" || ch.hp<=0) return refuse("bad-request","Visit the market in town first.");
          const item = (ch.valuables ?? []).find(i=>i.id===data.valuable);
          if (!item || !["gem","jewelry"].includes(item.kind) || !(item.valueGp>0)) return refuse("bad-request","That valuable cannot be sold.");
          const gp = (ch.coins?.gp ?? 0)+item.valueGp;
          const next = {...ch,coins:{...ch.coins,gp},valuables:ch.valuables.filter(i=>i!==item)};
          const deposit = roster.sheetFor(next).move===0;
          if (deposit) {
            if (!placeInfo(place)?.inn) return refuse("bad-request","These proceeds need a market with an inn strongbox.");
            const box = ch.strongbox?.[place] ?? {gp:0,items:[]};
            next.coins = ch.coins;
            next.strongbox = {...ch.strongbox,[place]:{...box,gp:(box.gp ?? 0)+item.valueGp}};
          }
          put(id,next);
          const text = ch.name+" sold "+item.name+" at "+place+". "+item.valueGp+" gp "+(deposit ? "went into the inn strongbox." : "added to the purse.");
          log(tx,p,camp,text,ch.owner ? [ch.owner] : null);
          return done({ok:true,character:byId(id),text});
        }
        const r = data.buy != null ? roster.buy(ch, String(data.buy), { town: true }) : data.sell != null ? roster.sell(ch, Number(data.sell), { town: true }) : null;
        if (!r) return refuse("bad-request", "buy or sell what?");
        if (!r.ok) return refuse("bad-request", r.error);
        put(id, { ...r.ch, hex: h, where: place, doing: "town" });
        return { ok: true, character: { id, ...r.ch } };
      }

      if (!party) return refuse("bad-request", `${byId(ids[0]).name || "he"} isn't travelling`);
      const walks = P.mayWalk(party, uid, { referee: ref, owns });

      // the encounter prompt (pass 9, approved board 11): the party's choice, the dice, the referee's say
      if (op === "evade" || op === "stand" || op === "parley" || op === "adjust" || op === "resolve") {
        const met = party.members.filter((c) => c.doing === "encounter");
        if(camp.live?.fid && met.some(c=>isLive(camp,c.encounter?.fid)))
          return refuse("bad-request","The fight is on already. Settle or cancel it first.");
        const enc0 = met[0]?.encounter;
        if (!enc0) return refuse("bad-request", "no encounter waits");
        if (op === "resolve" || op === "adjust") {
          if (!ref) return refuse("forbidden", "Only the referee can change this encounter.");
          const limit = enc0.band ? 13 : 5000;
          const number = op === "resolve" ? 0 : data.number;
          if (!Number.isInteger(number) || number < 0 || number > limit)
            return refuse("bad-request", `Enter a whole number from 0 to ${limit}.`);
          if (!number) {
            for (const ch of met) put(ch.id, { ...ch, doing:"road", encounter:null });
            log(tx,p,camp,`The referee let ${nameList(met)} go on. Encounter dismissed (${enc0.kind}).`,[],{kind:"ruling",journalDay:enc0.day ?? dayTogether(met,day0)});
            return done({ok:true,number:0,outcome:"dismissed"});
          }
        }
        const journalDay = enc0.day ?? dayTogether(met, day0);
        const names = nameList(met);
        const h0 = hexOf(met[0]), terrain = enc0.terrain ?? "clear";
        const every = (patch) => { for (const ch of met) put(ch.id, { ...ch, ...patch(ch) }); };
        // Kurt (22 Nov 2026): the game runs a meeting's fight itself; outdoors too (6 Dec 2026). An open field, 1" = 10 yards,
        // three cells to the inch; the party on the west, the band the sighting distance east. Returns { fid, why, crowd }.
        const toBlows = (enc, location=hexOf(met[0]), place=met[0].where) => {
          const FW = rules.delve?.FIGHT_W ?? 54, FH = rules.delve?.FIGHT_H ?? 30, MAXB = rules.reserves.FRONT;
          const fighters = marching(met).filter((c) => (c.hp ?? 1) > 0), m = enc.band ? null : monsterOf(enc.kind, enc.monsterKey);
          // a meeting from before its kind had a record (no number rolled): Book II's No. Appearing now
          const na = m && enc.number == null ? W.outdoorNumber(enc.kind,m,rollDie) : null;
          const heads=m?.key==="hydra" ? enc.heads??W.hydraHeads(enc.kind,rollDie) : null;
          const got = m ? { monsterKey: m.key, ...(heads?{heads}:{}), ...(na ? { number: na.n, max: na.max, dice: na.dice } : {}) } : {};
          const rolled = Math.max(0, Math.trunc(Number(na ? na.n : enc.number)) || 0), n = Math.min(MAXB, rolled);
          const why = !fights?.openIn ? "the fight service isn't there" : !fighters.length ? "no one in the party can fight" : enc.band ? "" : !m ? `${enc.kind} have no fighting statistics yet` : !n ? "none of them came" : "";
          if (why) return { fid: null, why, crowd: "", got };
          const walls = Array.from({ length: FH }, (_, y) => Array.from({ length: FW }, (_, x) => x === 0 || y === 0 || x === FW - 1 || y === FH - 1));
          const taken = new Set(), ROWS = [14, 13, 15, 12, 16, 11, 17, 10, 18, 9, 19, 8, 20, 7, 21, 6, 22, 5, 23, 4, 24, 3, 25, 2, 26, 1, 27];
          const fits = (x, y, size) => { for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const cx = x + i, cy = y + j; if (cx < 1 || cy < 1 || cx > FW - 2 || cy > FH - 2 || taken.has(`${cx},${cy}`)) return false; } return true; };
          const stand = (size, cols, facing) => { for (const x of cols) for (const y of ROWS) { if (!fits(x, y, size)) continue; for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) taken.add(`${x + i},${y + j}`); return { x, y, facing }; } return null; };
          const men = M ? fighters.flatMap((c) => M.soldiersOf(c.troops).map((rec) => ({ rec, by: c }))) : [];
          const figures = []; let id = 1;
          const westCols = Array.from({ length: FW - 2 }, (_, i) => i + 1);
          // Face east, leaving room behind the front for each successive rank.
          const width=widthOf(party), ranks=Math.ceil((fighters.length+men.length)/width);
          const deploy=i=>{
            const rank=Math.floor(i/width), count=Math.min(width,fighters.length+men.length-rank*width);
            const x=Math.min(FW-5,ranks)-rank, y=14+(count===2?(i%width?1:-1):i%width-Math.floor(count/2));
            if(!fits(x,y,1))return stand(1,westCols,0);
            taken.add(x+","+y);
            return {x,y,facing:0};
          };
          fighters.forEach((c,i) => { const at = deploy(i), f = roster.toFigure(c, { id: id++, side: "A" }); figures.push({ ...f, ...(at ? { ...at, placed: true } : { placed: false }) }); });
          men.forEach(({ rec, by },i) => { const at = deploy(fighters.length+i), f = roster.toFigure(rec, { id: id++, side: "A" }); figures.push({ ...f, hpSet: false, hiredBy: by.id, troop: rec.troop, ...(at ? { ...at, placed: true } : { placed: false }) }); });
          const front = Math.max(1, ...figures.filter((f) => f.placed).map((f) => f.x)), gap = Math.max(3, Math.round(((enc.yards ?? 100) / 10) * 3));
          const startX = Math.min(FW - 2 - (m?.size ?? 1) + 1, front + gap), eastCols = Array.from({ length: FW - 1 - startX }, (_, i) => startX + i);
          let stood = 0;
          if (enc.band) for (const npc of [enc.band.leader, ...(enc.band.men ?? [])].slice(0, MAXB)) { const at = stand(1, eastCols, 4); if (!at) continue; const f = roster.toFigure(npc, { id: id++, side: "B" }); figures.push({ ...f, charId: null, npc: true, ...at, placed: true }); stood++; }
          else for (let i = 0; i < n; i++) { const at = stand(m.size ?? 1, eastCols, 4); if (!at) break; figures.push({ id: id++, side: "B", kind: "monster", monsterKey: m.key, ...(heads?{heads,hp:heads*6,maxHp:heads*6,hpSet:true}:{}), name: heads?`${heads}-headed Hydra ${i+1}`:`${m.name} ${i + 1}`, ac: m.ac, size: m.size ?? 1, stance: "attack", target: null, action: "melee", ...at, placed: true }); stood++; }
          if (!stood) return { fid: null, why: "there is no room to stand them on the field", crowd: "", got };
          const total = enc.band ? 1 + (enc.band.men?.length ?? 0) : rolled;
          const crowd = stood < total ? ` ${stood} of the ${total} ${enc.kind} come at the party; ${total-stood} wait in reserve and reinforce before initiative as space opens.` : "";
          const ownerOf = new Map(fighters.map((c) => [c.id, c.owner]));
          const control = Object.fromEntries(figures.map((f) => { if (f.side === "B") return [f.id, "game"]; const owner = ownerOf.get(f.charId ?? f.hiredBy) ?? fighters[0].owner; return [f.id, owner && !isReferee(camp, owner) ? owner : "referee"]; }));
          const fid = `wild-${now().toString(36)}-${rollDie(1000000).toString(36)}`;
          const r = fights.openIn(tx, { cid, fid, title: `${enc.kind} \u00b7 day ${enc.day ?? camp.day ?? 1} \u00b7 ${place ?? "the road"}`, uid, camp, control, extra: { wild: { hex: location, number:total } },
            state: { figures, nextId: id, phase: "setup", round: 0, step: "init", firstSide: null, contacts: new Map(), winner: null, width: FW, height: FH, walls, chests: [], outdoors: true } });
          if (!r.ok) return { fid: null, why: r.error ?? "the fight couldn't be opened", crowd: "", got };
          tx.set(p.campaign, clean(addBattle(stored,fid,now(),control,uid,"wilderness")));
          return { fid, why: "", crowd, got };
        };
        const fightLine = (b) => (b.fid ? `The fight is on.${b.crowd}` : `The referee opens the fight (${b.why}).`);
        if (op === "adjust") {
          const number = data.number;
          const adjusted = {...enc0,number,adjusted:true,rolledNumber:enc0.rolledNumber ?? enc0.number ?? null};
          if (enc0.band) adjusted.band = W.leaderParty(enc0.kind,{
            existing:enc0.band,total:number,roll:rollDie,hitDiceFor:rules.hitDiceFor,
            nameFor:style=>rules.generateMedievalName({style,culture:"generic"})
          });
          adjusted.terms = passageTerms(adjusted,party.leader,now());
          every(()=>({encounter:adjusted}));
          log(tx, p, camp, `The referee makes it ${number} ${enc0.kind}.`, [], { kind: "ruling" });
          return done({ ok: true, number });
        }
        if (!walks) return refuse("forbidden", "the party's leader answers for it");
        const unopened = !isLive(camp,enc0.fid); // a fight that couldn't be opened, or one from before the game opened them, may be stood again
        if (enc0.choice && !ref && !(op === "stand" && unopened && ["stand", "attacked", "caught", "parley"].includes(enc0.outcome))) return refuse("bad-request", `the party already chose to ${enc0.choice}: the referee has it`);
        if (op === "stand" && !unopened) return refuse("bad-request", "the fight is on already");
        if (op === "parley" && data.offer != null) {
          if (!met.some(c=>c.id===party.leader.id)) return refuse("bad-request","The leader is not in this encounter.");
          const deal = negotiate(enc0,party.leader,data.offer);
          if (deal.error) return refuse("bad-request",deal.error);
          every(ch=>({...deal.patch(ch),doing:"road"}));
          log(tx,p,camp,deal.text,null,{kind:"meeting", journalDay});
          return done({ok:true,outcome:"friendly",reaction:"positive",text:deal.text});
        }
        if (op === "parley" && enc0.parleyed) return refuse("bad-request", "the party has hailed them already: run, or stand");
        if (op === "stand") {
          const b = toBlows(enc0);
          every((ch) => ({ encounter: { ...ch.encounter, ...b.got, choice: "stand", outcome: "stand", fid: b.fid, waits: b.fid ? null : b.why } }));
          if (b.fid || enc0.choice !== "stand" || enc0.waits !== b.why) log(tx, p, camp, `${names} stand${sOf(met)} to meet the ${enc0.kind}. ${fightLine(b)}`, null, { kind: "meeting", journalDay });
          return done({ ok: true, outcome: "stand", fid: b.fid });
        }
        if (op === "parley") {
          const m = monsterOf(enc0.kind, enc0.monsterKey);
          const r = rules.encounterReaction(disposition(enc0,enc0.band ? "intelligent" : m?.mind?.intelligence ?? "unknown"), () => (rollDie(6) - 0.5) / 6);
          const text = r.rolled ? `2d6 = ${r.dice.join("+")}${r.mods?.total ? ` ${r.mods.total > 0 ? "+" : ""}${r.mods.total}` : ""} = ${r.total}: ${r.result}` : `no roll: ${r.why}`;
          const reaction = { result: r.result, total: r.total ?? null, dice: r.dice ?? null, why: r.why ?? null }, ER = rules.EncounterReaction ?? {};
          // the game reads the dice itself, as underground: hostile, they attack; friendly, they let the party go on; between, run or stand
          if (r.result === ER.NEGATIVE) {
            const b = toBlows(enc0);
            every((ch) => ({ encounter: { ...ch.encounter, ...b.got, choice: "parley", outcome: b.fid ? "attacked" : "parley", reaction, fid: b.fid, waits: b.fid ? null : b.why } }));
            log(tx, p, camp, `${names} hail${sOf(met)} the ${enc0.kind}. Reaction ${text}. They attack: ${fightLine(b)}`, null, { kind: "meeting", journalDay });
            return done({ ok: true, outcome: b.fid ? "attacked" : "parley", reaction: r.result, text: `${text}. They attack.`, fid: b.fid });
          }
          if (r.result === ER.POSITIVE) {
            every((ch) => ({ doing: "road", encounter: null, lastEncounter: { ...ch.encounter, choice: "parley", outcome: "friendly", reaction } }));
            log(tx, p, camp, `${names} hail${sOf(met)} the ${enc0.kind}. Reaction ${text}. They let the party go on.`, null, { kind: "meeting", journalDay });
            return done({ ok: true, outcome: "friendly", reaction: r.result, text: `${text}. They let the party go on.` });
          }
          const terms = passageTerms({...enc0,parleyed:true,reaction},party.leader,now());
          every((ch) => ({ encounter: { ...ch.encounter, parleyed: true, reaction, terms } }));
          log(tx, p, camp, `${names} hail${sOf(met)} the ${enc0.kind}. Reaction ${text}. They stand wary.${terms ? " They will accept "+terms.gp+" gp for passage." : ""}`, null, { kind: "meeting", journalDay });
          return done({ ok: true, outcome: "wary", reaction: r.result, text: `${text}. They stand wary.` });
        }
        // evade: Book III's table, then pursuit if it fails
        const woods = terrain === "woods";
        const ev = W.evasionChance({ partySize: met.length, metRatio: enc0.number && enc0.max ? enc0.number / enc0.max : null, surprise: enc0.surprise, woods, speed: enc0.speed ?? "even" });
        const roll = rollDie(100), slipped = roll <= ev.chance;
        const log2 = [`Evade: ${ev.notes.join("; ")} = ${ev.chance}%; rolled ${roll}: ${slipped ? "slipped away" : "they come after you"}.`];
        if (slipped) {
          every((ch) => ({ doing: "road", encounter: null, lastEncounter: { ...ch.encounter, choice: "evade", outcome: "evaded" } }));
          log(tx, p, camp, `${names} evaded the ${enc0.kind}. ${log2[0]}`, null, { kind: "meeting", journalDay });
          return done({ ok: true, outcome: "evaded", chance: ev.chance, roll });
        }
        let at = { ...h0 }, restOwed = 0, caught = false, steps = 0;
        // Only initial evasion uses the double-speed threshold (Book III p.20).
        const monsterMove = enc0.monsterMove ?? (enc0.band ? (enc0.band.mounted ? 18 : 12)
          : monsterOf(enc0.kind,enc0.monsterKey)?.move?.ground);
        const faster = monsterMove != null && enc0.partyMove != null ? monsterMove > enc0.partyMove : enc0.speed==="slower";
        for (let i = 0; i < 64; i++) {
          const dirD6=d6(), direction=W.lostDirection(dirD6);
          const next=W.neighbour(at,direction);
          await region([next,...W.ring(next)]);
          const nh=map.hexes[W.key(next.q,next.r)];
          if (!nh) { log2.push("Map edge. No hex travelled."); break; }
          const st=W.pursuitStep({faster, woodsOrSwamp:["woods","swamp"].includes(nh.t),dirD6,catchD100:rollDie(100),onD6:d6()});
          at=next; learnRing(known,map,next);
          restOwed+=st.restOwed; steps++;
          log2.push(`Pursuit ${steps}: ${st.direction}, ${st.chance ? "catch chance "+st.chance+"%" : "no speed advantage"} — ${st.caught ? "caught!" : st.continues ? "they keep on" : "they give up"}.`);
          if (st.caught) { caught = true; break; }
          if (!st.continues) break;
        }
        const endHex = map.hexes[W.key(at.q, at.r)], where = endHex?.place ?? W.TERRAIN[endHex?.t ?? terrain].label;
        const b = caught ? toBlows({ ...enc0, yards: 10 },at,where) : null;
        if (caught) every((ch) => ({ outsideDungeon:null, hex: at, where, restOwed: (ch.restOwed ?? 0) + restOwed, encounter: { ...ch.encounter, ...b.got, choice: "evade", outcome: "caught", terrain: endHex?.t ?? terrain, yards: 10, log: log2, fid: b.fid, waits: b.fid ? null : b.why } }));
        else every((ch) => ({ outsideDungeon:null, hex: at, where, doing: "road", restOwed: (ch.restOwed ?? 0) + restOwed, encounter: null, lastEncounter: { ...ch.encounter, choice: "evade", outcome: "escaped", log: log2 } }));
        save();
        log(tx, p, camp, `${names} ran from the ${enc0.kind}. ${log2.join(" ")}${caught ? ` ${fightLine(b)}` : ` Half a day's rest owed for each hex run (${restOwed}).`}`, null, { kind: "meeting", journalDay });
        return done({ ok: true, outcome: caught ? "caught" : "escaped", chance: ev.chance, roll, end: at, restOwed, log: log2, fid: b?.fid ?? null });
      }

      if (op === "move" || op === "camp") {
        // several named who aren't yet one party set off as one (each his own player's, or the referee's say)
        let band = party;
        if (ids.length > 1 && !ids.every((id) => band.members.some((m) => m.id === id))) {
          if (!ref && ids.some((id) => !owns(byId(id), uid))) return refuse("forbidden", "not your character");
          if(overLimit(camp,ids.map(byId)))return refuse("full","Each player may field up to "+limitOf(camp)+" adventurers in a party.");
          // A combined travel request may form a new band, never silently split an existing one.
          if (ids.some(id => partyHolding(id)?.members.some(m => !ids.includes(m.id))))
            return refuse("bad-request", "Leave your current party before forming another travel group.");
          const g = P.regroup(above(), ids, null, hk);
          if (!g.ok) return refuse("bad-request", "the party must start in one hex");
          for (const [id, pid] of Object.entries(g.set)) { const i = all.findIndex((c) => c.id === id); all[i] = { ...all[i], party: pid }; }
          band = partyHolding(ids[0]);
        } else if (!walks) return refuse("forbidden", leaderSays);
        const members = band.members, names = nameList(members);
        const waiting = members.find((c) => c.doing === "encounter");
        if (waiting) return refuse("bad-request", `${waiting.name} has an encounter waiting on the referee`);
        const h0 = hexOf(band.leader), startHex = map.hexes[W.key(h0.q, h0.r)], terrain0 = startHex?.t ?? "clear";
        const spent0 = P.daySpent(band), today = Math.max(...members.map((c) => dayOf(c, day0)));
        // Reject a second tab's obsolete route or camp before spending time or rolling dice.
        if (data.expected) {
          const e=data.expected, current=members.map(m=>m.id).sort();
          if (e.id!==band.id || e.from!==W.key(h0.q,h0.r) || e.day!==today ||
              e.spent!==spent0 || e.rest!==chaseCost(members) ||
              !Array.isArray(e.members) || current.length!==e.members.length ||
              current.some((id,i)=>id!==e.members[i]) || members.some(m=>m.doing!=="road"))
            return refuse("stale","The party or travel day changed. Choose a route again.");
        }
        const asCh = members.map((ch) => ({ id: ch.id, ch }));

        if (op === "camp") {
          // The same transaction commits the check and the party's day. The
          // private log is read only on camp and referee report requests.
          const history=await tx.get(p.reports);
          const generate=(day,attempts)=>{
            const report={day,party:names,site:W.key(h0.q,h0.r),terrain:terrain0,
              source:attempts===2?"Rest":"March",checks:[],threshold:W.encounterThreshold(terrain0,settings.shift)};
            let enc=null;
            for(let i=0;i<attempts&&!enc;i++){
              const face=d6();
              report.checks.push(face);
              if(W.hasEncounter(terrain0,face,settings.shift)){
                report.tableDice=[];
                enc=W.wanderingMonster(terrain0,n=>{
                  const v=rollDie(n);report.tableDice.push("d"+n+"="+v);return v;
                },{optionalAnimals:settings.regional});
                report.regional=settings.regional;
              }
            }
            const met=enc?meeting({...enc,day},asCh,terrain0,settings,report):null;
            if(met) Object.assign(report,{kind:met.kind,species:met.species,type:met.type,number:met.number,
              max:met.max,dice:met.dice,surprise:met.surprise,range:met.yards+" yd",heads:met.heads});
            tx.set(p.reports,clean({generation:[report,...(history?.generation??[])].slice(0,40)}));
            return {enc,met};
          };
          if (spent0 > 0) {
            // the day's march ends here: the day's one check for wandering monsters, by the terrain the party stops on
            const {enc,met}=generate(today,1);
            for (const ch of members) put(ch.id, { ...pay(ch, today), party: band.id, hex: h0, day: today, dayMoved: 0, daysWalked: (ch.daysWalked ?? 0) + 1, doing: enc ? "encounter" : ch.doing, encounter: met });
            log(tx, p, camp, `Day ${today}. ${names} made camp in the ${W.TERRAIN[terrain0].label}.${met ? ` At the day's end: ${met.band ? `${met.band.leader.name}, a ${met.kind}, with ${met.band.men.length} men${met.band.mounted ? ", mounted" : ""}` : `${met.kind} (${met.type})${met.number ? `, about ${met.number}` : ""}`}, ${met.yards} yards off${met.surprise === "monsters" ? ", and they have the drop on you" : met.surprise === "party" ? ", unaware of you" : ""}. Evade, parley or stand.` : " A quiet night."}`, null, { kind: met ? "meeting" : "travel" });
            return done({ ok: true, day: today, encounter: enc, rested: false });
          }
          // a day at rest on the road: two dice for wandering monsters
          const day = today + 1;
          const {enc,met}=generate(day,2);
          for (const ch of members) put(ch.id, { ...pay(ch, day), party: band.id, hex: h0, day, dayMoved: 0, daysWalked: 0, restDays: 0, ...recoverSpells(ch), restOwed: Math.max(0, (ch.restOwed ?? 0) - 1), doing: enc ? "encounter" : ch.doing === "town" ? "town" : "road", encounter: met });
          log(tx, p, camp, `Day ${day}. ${names} rested a day in the ${W.TERRAIN[terrain0].label}${enc ? ` and were found by ${enc.kind} (${enc.type}).` : ". Nothing came."}`, null, { kind: enc ? "meeting" : "travel" });
          return done({ ok: true, day, encounter: enc, rested: true });
        }

        const hexAt = (h) => map.hexes[W.key(h.q, h.r)] ?? null;
        const burden = overloaded(members);
        if (burden) return refuse("bad-request", burden.name + " is overloaded. Reduce the load before marching.");
        const allowance = W.allowanceOf("foot");
        const marchSpent = spent0 + chaseCost(members);
        if (members.some(c => c.restOwed >= 1)) return refuse("bad-request", "rest owed from the chase (half a day a hex): Camp a day first");
        const line = (from, dir) => { const out = []; let at = from; for (let i = 0; i < allowance; i++) { at = W.neighbour(at, dir); out.push(at); } return out; };
        let path = null, lost = false, day = today, heading = null;
        if (spent0 === 0) {
          if (members.some((c) => W.mustRest(c.daysWalked ?? 0))) return refuse("bad-request", "six days on the move: the party must rest a full day first (Camp, or an inn)");
        } else if (spent0 >= allowance) return refuse("bad-request", "the day's march is done: make camp");
        const dir = typeof data.dir === "string" && W.DIRS[data.dir] ? data.dir : null;
        const to = data.to && Number.isInteger(data.to.q) && Number.isInteger(data.to.r) ? { q: data.to.q, r: data.to.r } : null;
        if (Array.isArray(data.path) && data.path.length) path = data.path.slice(0, 24).map((s) => (s && Number.isInteger(s.q) && Number.isInteger(s.r) ? { q: s.q, r: s.r } : null));
        else if (dir) { path = line(h0, dir); heading = dir; }
        else if (to) {
          if (!ref && !known.hexes[W.key(to.q, to.r)]) return refuse("bad-request", "nobody knows the way there yet: walk toward it a hex at a time");
          path = W.reach({ from: h0, spent: marchSpent, hexAt }).hexes[W.key(to.q, to.r)]?.path ?? null;
          if (!path) { path = []; let at = h0; while (W.distance(at, to) > 0 && path.length < allowance) { at = W.neighbour(at, W.toward(at, to)); path.push(at); } }
        }
        if (!path?.length) return refuse("bad-request", "which way?");
        if (spent0 === 0) {
          // The day’s lost roll uses the starting terrain. A mapped track keeps the party oriented.
          day = today + 1;
          lost = !startHex?.track && W.isLost(terrain0, d6());
          if (lost) { heading = W.lostDirection(d6()); path = line(h0, heading); }
        }
        const walk = W.walkPath({ from: h0, path, spent: marchSpent, hexAt });
        if (!walk.path.length) return refuse("bad-request", walk.reason === "unmapped" ? "the referee hasn't mapped that far" : walk.reason === "water" ? "the sea: no crossing on foot" : walk.reason === "spent" ? "not enough of the day left for that hex: make camp" : "no way there from here");
        for (const step of walk.path) learnRing(known, map, step);
        const end = walk.end, endHex = hexAt(end), endPlace = endHex?.place ?? null, village = !!endPlace && ["village","town","city"].includes(placeInfo(endPlace)?.kind);
        const where = endPlace ?? W.TERRAIN[endHex?.t ?? "clear"].label;
        const spent = lost ? Math.max(walk.spent, allowance) : walk.spent;
        // the day's walk is one line in the Journal, added to as the party goes on (the action bar counts the day's march)
        const trek0 = spent0 > 0 && band.leader.trek?.day === day && band.leader.trek.party === band.id ? band.leader.trek : null;
        const legs = [...(trek0?.legs ?? []), ...walk.path.map((s) => s.t)].slice(-24), astray = !!trek0?.lost || lost;
        const wrote = log(tx, p, camp, `Day ${day}. ${names} ${astray ? "lost their way and " : ""}walked ${trek0 ? "on" : heading ?? "on"} (${legs.join(", ")})${endPlace ? ` and reached ${endPlace}` : ""}.`, null,
          { kind: "travel", ...(trek0 ? { id: trek0.id, at: trek0.at } : {}), ...(endPlace ? { arrive: endPlace, owners: ownersOf(members) } : {}) });
        const trek = { id: wrote.id, at: wrote.at, day, party: band.id, legs, lost: astray };
        for (const ch of members) put(ch.id, { ...pay(ch, day), party: band.id, outsideDungeon:null, hex: { q: end.q, r: end.r }, where, doing: village ? "town" : "road", day, dayMoved: spent, restDays: 0, restOwed: 0, encounter: null, trek });
        save();
        return done({ ok: true, day, lost, path: walk.path, end, reason: walk.reason, place: endPlace, spent, allowance, left: Math.max(0, allowance - spent), party: band.id });
      }

      return refuse("bad-request", `unknown op ${op}`);
    }); } catch(error) {
      if(error===busy)return refuse("live",busy.message);
      throw error;
    }
  }

  return { handle };
}
