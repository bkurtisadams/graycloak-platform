import { matching } from "./read-scope.mjs";
import { battleShares, creditShare, denominations, describeCut } from "./contracts.mjs";
import { battlePack, drainedRecord, defendRoom } from "./aftermath.mjs";
// ---------------------------------------------------------------------------
// odd/functions/fight-service.mjs — slice 5, step 2 (Oct 2026); opening rolls on the server, pass 2
//
// The server side of an online fight, with no Firebase in it: the rules
// package and the store are handed in, so tests run it on a memory store and
// index.js runs it on Firestore. Every call is one transaction.
//
//   oddCampaigns/{cid}                                  refereeUid
//   oddCampaigns/{cid}/fights/{fid}                     header: rev, step, waitingOn, players
//   oddCampaigns/{cid}/fights/{fid}/server/state        the whole fight with its dice (server only)
//   oddCampaigns/{cid}/fights/{fid}/views/{who}         what "referee" or a player uid sees
//   oddCampaigns/{cid}/fights/{fid}/feeds/{who}/entries/{rev}   that viewer's log for one action
//   oddCampaigns/{cid}/fights/{fid}/actions/{rev}       every accepted action (server only)
//
// A client sends the rev it last saw; an older rev is refused as stale, so
// two players' moves can't cross. A refused action writes nothing.
// ---------------------------------------------------------------------------

import { isReferee, isLive, closeBattle, addBattle, occupiedCharacters } from "./campaign-service.mjs";

const ID = /^[A-Za-z0-9_-]{1,64}$/;
// Player colours live in the rules package (fightView.PLAYER_COLOURS), so a player's page offers the same palette.
const pad = (n) => String(n).padStart(8, "0");
const clean = (v) => JSON.parse(JSON.stringify(v));

export function fightPaths(cid, fid) {
  const fight = `oddCampaigns/${cid}/fights/${fid}`;
  return {
    campaign: `oddCampaigns/${cid}`,
    gcc: `campaigns/${cid}`, // the GCC campaign of the same id (pass 3): its owner is the referee, its players the roster
    gccPlayers: `campaigns/${cid}/players`,
    fight,
    state: `${fight}/server/state`,
    initial: `${fight}/server/initial`,
    actions: `${fight}/actions`,
    view: (who) => `${fight}/views/${who}`,
    feed: (who, rev) => `${fight}/feeds/${who}/entries/${pad(rev)}`,
    chat: (who, id) => `${fight}/chat/${who}/entries/${id}`,
    action: (rev) => `${fight}/actions/${pad(rev)}`
  };
}

export function createFightService({ rules, store, now = () => Date.now(), newSeed = () => Math.floor(Math.random() * 2 ** 31), resolveUser = async () => null, rollDie = (n) => 1 + Math.floor(Math.random() * n) }) {
  const { fightStore, fightStart, fightView, session } = rules;
  const { PLAYER_COLOURS, REFEREE_COLOUR } = fightView;
  const RULES = fightStore.RULES_VERSION;
  const refuse = (code, error, extra = {}) => ({ ok: false, code, error, ...extra });

  const playersOf = (state) => [...new Set(Object.values(state.control ?? {}))].filter((c) => c !== "referee" && c !== "game").sort();
  // the game's Creator and co-referees are its referees (pass 3)
  const whoIs = (state, camp, uid) => (isReferee(camp, uid) ? { referee: true } : playersOf(state).includes(uid) ? { uid } : null);

  // Compute options from the authoritative board. No client-supplied IDs,
  // casualty counts or elapsed rounds are accepted for this party decision.
  function aftermath(state, header) {
    if (state.force?.reserve || !header?.auto || !header.delve?.room || state.phase !== "fight" ||
        !["elect","move-A","orders"].includes(state.step)) return null;
    const { present, active, helpless } = rules.board;
    if (state.figures.some(f => (f.origSide && f.origSide !== f.side) ||
        (f.monsterKey === "troll" && f.firstHitRound != null && !f.burned))) return null;
    const live = state.figures.filter(present);
    const foes = live.filter(f => f.side === "B");
    const party = live.filter(f => f.side === "A" && active(f) && !helpless(f) && f.placed);
    if (!party.length || !foes.length || foes.some(f => !f.placed || !helpless(f) ||
        f.charId || state.control[f.id] !== "game")) return null;
    const reach = foes.every(t => party.some(f => rules.board.meleeContact(state,t,f)));
    return { caller:rules.readiness.callerOf(state,"A"), count:foes.length,
      bind:reach, dispatch:reach && foes.every(t=>t.status==="asleep" && !t.invulnerable),
      party, foes };
  }

  function applyFight(state, who, action, header) {
    const rng = fightStore.rngOf(state);
    if (action.type !== "aftermath") return session.applyAs(state,who,action,rng);
    const a = aftermath(state,header), choice = action.choice;
    if (!a || (!who.referee && who.uid !== a.caller) ||
        !["leave","bind","dispatch"].includes(choice) || (choice !== "leave" && !a[choice]))
      return refuse("refused","That decision is unavailable. Continue combat or ask the party caller.");
    const events = [];
    const run = action => {
      const r = rules.fightRunner.apply(state,action,rng);
      if (r.ok) events.push(...r.events);
      return r.ok;
    };
    const blocked = () => refuse("refused","Conditions changed. Finish the round manually.");
    if (choice === "leave") {
      // The room retains the surviving defenders and their current wounds.
      for (const f of a.foes) f.status = "withdrew";
      rules.fightRunner.checkOver(state,events);
    } else {
      // One adjacent opponent per available character per round. Dispatch
      // goes through the existing melee, morale and end-of-round rules.
      for (let n=0; n<a.count && state.phase==="fight"; n++) {
        if (state.step==="init" && !run({type:"begin-round"})) return blocked();
        if (state.step==="elect" && !run({type:"elect",side:state.init.winner,choice:"move"})) return blocked();
        for (let i=0;i<2 && state.step.startsWith("move-");i++)
          if (!run({type:"end-move",side:state.step.slice(5)})) return blocked();
        const now = aftermath(state,header);
        if (!now?.[choice] || state.step!=="orders") return blocked();
        const assigned = new Set();
        for (const f of now.party) {
          const t = now.foes.find(g=>!assigned.has(g.id) && rules.board.meleeContact(state,f,g));
          if (t) assigned.add(t.id);
          if (choice==="bind") {
            if (t) { t.status="surrendered"; t.bound=true; t.target=null; }
          } else if (!run({type:"orders",id:f.id,action:t?"melee":"hold",stance:"attack",target:t?.id ?? null})) return blocked();
        }
        if (choice==="bind") {
          rules.fightRunner.checkOver(state,events);
          if (state.phase==="fight") state.step="init";
        } else if (!run({type:"orders-end"}) || state.step!=="melee" || !run({type:"melee"})) return blocked();
      }
    }
    if (state.phase!=="over") return blocked();
    state.disposition = choice;
    return {ok:true,events};
  }

  /** Every write for a new rev: state, header, a view and a feed entry per viewer, the action record. */
  function writeFight(tx, p, state, events, { rev, uid, action, header }) {
    state.rev = rev;
    if(rev===1){
      const source=header.delve?"dungeon":header.wild?"wilderness":"manual";
      const participants=state.figures.map(f=>({
        figureId:f.id, charId:f.charId??null, side:f.side,
        controller:state.control[f.id]??"referee"
      }));
      header={...header,ownerUid:uid,source};
      tx.set(p.fight+"/server/participation",clean({ownerUid:uid,source,participants}));
    }
    const decision = aftermath(state,header);
    const options = decision ? {caller:decision.caller,count:decision.count,bind:decision.bind,dispatch:decision.dispatch} : null;
    tx.set(p.state, clean(fightStore.toStored(state)));
    tx.set(p.fight, clean({
      ...(header ?? {}), aftermath:options, disposition:state.disposition ?? null, rev, rules: RULES, phase: state.phase, round: state.round ?? 0, step: state.step ?? null,
      firstSide: state.firstSide ?? null, winner: state.winner ?? null, waitingOn: session.waitingOn(state), unready: session.unreadyIds(state),
      readyCount: session.readyCount(state), players: playersOf(state), people: state.people ?? {}, updatedAt: now()
    }));
    const viewers = [["referee", { referee: true }], ...playersOf(state).map((u) => [u, { uid: u }])];
    for (const [key, who] of viewers) {
      tx.set(p.view(key), clean({ ...fightView.viewFor(state, who), rev }));
      const seen = fightView.eventsFor(events, state, who);
      if (seen.length) tx.set(p.feed(key, rev), clean({ rev, at: now(), by: uid, events: seen }));
    }
    if (action) tx.set(p.action(rev), clean({ rev, uid, action, at: now() }));
  }

  /**
   * The referee opens a fight: data { cid, fid, title, fight (a stored fight,
   * fightStore.toStored), control { figureId: uid | "referee" | "game" },
   * players { figureId: email } }. The server seeds the dice itself and looks
   * each email up as the account that player signs in with (the referee's own
   * email means he runs that figure). An OD&D campaign is a GCC campaign of
   * the same id (pass 3): only its owner opens fights, and a player named by
   * email takes his name from the GCC roster when he is on it. An odd campaign
   * that doesn't exist yet is made with the caller as its referee.
   */
  async function create({ uid, name, data }) {
    if (!uid) return refuse("auth", "sign in first");
    const { cid, fid, title = "", fight, control = {}, players = {} } = data ?? {};
    if (!ID.test(cid ?? "") || !ID.test(fid ?? "")) return refuse("bad-request", "campaign and fight ids are letters, digits, - and _");
    if ((data?.rules ?? null) !== RULES) return refuse("rules", `the page runs rules ${data.rules ?? "unknown"}, the server ${RULES}: reload the page`);
    let state;
    try { state = fightStore.fromStored(fight); } catch (e) { return refuse("bad-request", e.message); }
    delete state.force; delete state.entry; delete state.waitingRanks; delete state.reserveWounds;
    const ids = new Set((state.figures ?? []).map((f) => String(f.id)));
    for (const [k, v] of Object.entries(control)) if (!ids.has(String(k)) || typeof v !== "string" || !v || v.length > 128) return refuse("bad-request", `control for figure ${k} is not valid`);
    state.control = { ...control };
    // Names and colours for the Players panel and the token rings.
    const people = { referee: { name: String(name || "Referee").slice(0, 60), color: REFEREE_COLOUR } };
    for (const [k, raw] of Object.entries(players ?? {})) {
      const email = String(raw ?? "").trim().toLowerCase();
      if (!email) continue;
      if (!ids.has(String(k))) return refuse("bad-request", `there is no figure ${k}`);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return refuse("bad-request", `"${raw}" is not an email address`);
      const found = await resolveUser(email);
      const who = typeof found === "string" ? { uid: found, name: email } : found;
      if (!who?.uid) return refuse("no-account", `No one has signed in as ${email} yet. The player signs in once on the player's page, then open the fight again.`);
      if (who.uid === uid) { state.control[k] = "referee"; continue; }
      state.control[k] = who.uid;
      if (!people[who.uid]) people[who.uid] = { name: String(who.name || email).slice(0, 60), color: PLAYER_COLOURS[(Object.keys(people).length - 1) % PLAYER_COLOURS.length] };
    }
    state.people = people;
    const wrong = fightStart.setupProblems(state);
    if (wrong.length) return refuse("bad-request", wrong.join("; "));
    // The server rolls every opening die (hit points, coins, languages) from its own seed: whatever the page rolled is discarded.
    const { rng, event: opened } = fightStart.openFight(state, newSeed());
    const events = [opened, { type: "round", round: state.round ?? 0 }];
    if (state.phase === "fight") events.push(...session.advance(state, rng));
    const p = fightPaths(cid, fid);
    return store.run(async (tx) => {
      const camp = await tx.get(p.campaign), gcc = await tx.get(p.gcc), existing = await tx.get(p.fight);
      if (camp && !isReferee(camp, uid)) return refuse("forbidden", "only the campaign's referee opens fights");
      // a figure given to a player by account (the game's members, pass 3): only members may be named
      for (const [k, v] of Object.entries(state.control)) {
        if (v === "referee" || v === "game" || people[v]) continue;
        if (camp?.members?.includes(v)) { if (v === uid) { state.control[k] = "referee"; continue; } people[v] = { name: String(camp.people?.[v]?.name ?? "Player").slice(0, 60), color: camp.people?.[v]?.color ?? PLAYER_COLOURS[0] }; continue; }
        // a game with members names only them; an older campaign (no members yet) takes the uid as given
        if (camp?.members) return refuse("bad-request", "a figure is given to someone who is not in this game");
        people[v] = { name: "Player", color: PLAYER_COLOURS[(Object.keys(people).length - 1) % PLAYER_COLOURS.length] };
      }
      // the game's own names and colours win over the email path's guesses
      if (camp?.people) for (const u of Object.keys(people)) if (u !== "referee" && camp.people[u]) people[u] = { name: String(camp.people[u].name).slice(0, 60), color: camp.people[u].color };
      if (camp?.people?.[uid]) people.referee = { name: String(camp.people[uid].name).slice(0, 60), color: REFEREE_COLOUR };
      if (!camp && gcc && gcc.ownerUid !== uid) return refuse("forbidden", "only the campaign's owner on GCC opens its fights");
      if (existing) return refuse("exists", `fight ${fid} already exists`);
      const bound=state.figures.filter(f=>f.charId);
      const occupied=await occupiedCharacters(tx,cid,camp);
      for(const f of bound){
        if(typeof f.charId!=="string" || !ID.test(f.charId)) return refuse("bad-request","Invalid roster character.");
        if(occupied.has(f.charId)) return refuse("live","This character already participates in a battle.");
        const ch=await tx.get("oddCampaigns/"+cid+"/characters/"+f.charId);
        if(!ch || ch.status!=="ready" || ch.doing==="dead") return refuse("bad-request","Choose a living, finished character.");
        if(isLive(camp,ch.encounter?.fid))return refuse("live","This character is already fighting.");
        occupied.add(f.charId);
      }
      // names as the GCC roster has them, where it has them (read before any write)
      if (gcc) for (const r of await tx.list(p.gccPlayers)) {
        const email = String(r.email ?? "").toLowerCase();
        for (const [k, raw] of Object.entries(players ?? {})) if (email && String(raw ?? "").trim().toLowerCase() === email) { const who = state.control[k]; if (people[who] && r.displayName) people[who].name = String(r.displayName).slice(0, 60); }
      }
      // the fight opened is the referee's manual board: only assigned players follow it
      if (!camp) tx.set(p.campaign, { refereeUid: uid, referees: [], members: [uid], people: { [uid]: { name: String(name || "Referee").slice(0, 60), color: REFEREE_COLOUR, role: "creator" } }, joinCode: Math.random().toString(36).slice(2, 10).toUpperCase(), invited: [], live: { fid, at: now(), players: playersOf(state), ownerUid:uid, source:"manual", encounter:true }, system: "odd", createdAt: now(), name: gcc ? String(gcc.name ?? "").slice(0, 120) : "OD&D game" });
      else tx.set(p.campaign, clean(addBattle(camp,fid,now(),state.control,uid,"manual")));
      writeFight(tx, p, state, events, { rev: 1, uid, header: { title: String(title).slice(0, 120), createdBy: uid, createdAt: now() } });
      // the fight as it opened: Undo replays the accepted actions from here
      tx.set(p.initial, clean(fightStore.toStored(state)));
      // players: who was put in the fight, so the page can confirm the emails took.
      return { ok: true, fid, rev: 1, players: playersOf(state) };
    });
  }

  /**
   * A fight the game opens itself (pass 19, Nov 2026: a meeting underground comes to blows), inside the caller's
   * transaction: state is a set-up fight (figures placed, walls cut), control { figureId: uid | "referee" | "game" }.
   * No one need be the referee: a side the game runs moves itself, and any player in the fight may settle it once
   * it is over (header.auto). Writes only; the caller makes it the game's live fight.
   */
  function openIn(tx, { cid, fid, title = "", state, control, camp, uid, extra = {} }) {
    if(isLive(camp,fid))return refuse("exists","Encounter changed. Retry.");
    state.control = { ...control };
    const people = { referee: { name: String(camp?.people?.[camp?.refereeUid]?.name ?? "Referee").slice(0, 60), color: REFEREE_COLOUR } };
    for (const v of Object.values(control)) if (v !== "referee" && v !== "game" && !people[v]) people[v] = { name: String(camp?.people?.[v]?.name ?? "Player").slice(0, 60), color: camp?.people?.[v]?.color ?? PLAYER_COLOURS[0] };
    state.people = people;
    const wrong = fightStart.setupProblems(state);
    if (wrong.length) return refuse("bad-request", wrong.join("; "));
    const { rng, event: opened } = fightStart.openFight(state, newSeed());
    rules.reserves.muster(state,extra.wild?.number??extra.delve?.number);
    if(extra.delve && state.terrain?.opening) rules.fightRunner.openSurprise(state);
    const events = [opened, { type: "round", round: state.round ?? 0 }, ...session.advance(state, rng)];
    const p = fightPaths(cid, fid);
    writeFight(tx, p, state, events, { rev: 1, uid, header: { title: String(title).slice(0, 120), createdBy: uid, createdAt: now(), auto: true, ...extra } });
    tx.set(p.initial, clean(fightStore.toStored(state)));
    return { ok: true, fid };
  }

  const VERB = { move: "moved", "close-on": "closed in", "group-move": "moved as a group", "split-fire": "fired in mid-move", "charge-mode": "changed charge", orders: "changed orders", "draw-weapon": "drew a weapon", ready: "marked Ready", unready: "took Ready back", "undo-move": "undid a move", gm: "GM tool", leader: "set a leader", parley: "parleyed", "offer-service": "offered service", elect: "elected", "force-next": "advanced the step", "step-back": "went back a step" };
  const describe = (state, rec) => {
    const a = rec.action ?? {}, ids = [a.id, a.pcId, ...(a.ids ?? [])].filter((x) => x != null);
    const names = ids.map((id) => state.figures.find((f) => f.id === id)?.name).filter(Boolean);
    return `${names.length ? `${names.join(", ")}: ` : ""}${VERB[a.type] ?? a.type}`;
  };

  /**
   * Undo (the referee): take back the last action not already undone. The
   * fight is rebuilt from the state it opened with by replaying every other
   * accepted action in order, with the same dice; the undone record is kept,
   * marked undone, so it never replays.
   */
  async function undo(tx, p, uid, camp, header) {
    const initial = await tx.get(p.initial);
    if (!initial) return refuse("no-undo", "this fight was opened before Undo existed; open a new fight to use it");
    const recs = (await tx.list(p.actions)).sort((a, b) => a.rev - b.rev);
    const live = recs.filter((r) => r.rev > (header.restartRev ?? 0) && !r.undone && r.action?.type !== "undo");
    const last = live.at(-1);
    if (!last) return refuse("nothing", "nothing to undo");
    const state = fightStore.fromStored(initial);
    for (const r of live.slice(0, -1)) {
      const who = r.uid === camp?.refereeUid ? { referee: true } : { uid: r.uid };
      const res = applyFight(state, who, r.action, header);
      if (!res.ok) return refuse("replay", `the fight couldn't be rebuilt (rev ${r.rev}: ${res.error})`);
    }
    const next = header.rev + 1, what = describe(state, last);
    writeFight(tx, p, state, [{ type: "undo", rev: last.rev, what }], { rev: next, uid, action: { type: "undo", undoes: last.rev }, header });
    tx.set(p.action(last.rev), clean({ ...last, undone: true, undoneAt: now() }));
    return { ok: true, rev: next, events: [{ type: "undo", rev: last.rev, what }] };
  }

  // Resolve the encounter, room occupants, packs and awards in one transaction.
  async function settle(tx, p, cid, uid, camp, header, state, fid = null) {
    if (header.settled) return refuse("settled", "this fight was settled already");
    const party = state.figures.filter((f) => f.charId && (f.origSide ?? f.side) === "A");
    if (new Set(party.map(f=>f.charId)).size !== party.length) return refuse("bad-request","Duplicate roster character in fight.");
    const chars = [];
    for (const f of party) { const ch = await tx.get(`oddCampaigns/${cid}/characters/${f.charId}`); if (ch) chars.push({ f, ch }); }
    const down = (f) => f.hp != null && f.hp <= 0;
    const monsters = state.figures.filter((f) => (f.origSide ?? f.side) === "B" && f.monsterKey && down(f)).map((f) => { const m = rules.MONSTERS.find((x) => x.key === f.monsterKey); return m ? { count: m.key==="hydra" && f.heads ? f.heads : m.hd.count, bonus: m.hd.bonus ?? 0 } : null; }).filter(Boolean)
      .concat(state.figures.filter((f) => (f.origSide ?? f.side) === "B" && f.npc && !f.monsterKey && down(f)).map((f) => ({ count: f.level ?? 1, bonus: 0 }))); // a man of a class and level counts as a monster of his level (Book I)
    // Resolve the room once with the fight. A defeat, a retreat or a reserve
    // behind a narrow doorway must not remove surviving occupants.
    const room = header.delve?.room, lid = header.delve?.lid;
    const battleNoise=doc=>{
      const at=chars.find(({ch})=>ch.under?.lid===lid)?.ch.under;
      if(doc && at)rules.delve.soundAlarm(doc,rules.delve.key(at.x,at.y),"Battle");
    };
    // Placed classed enemies are the prefix of the roster. Unplaced
    // reserves retain their original classes and levels.
    const survivingEscort=(enemies,removed)=>header.delve?.escort?.filter((_,i)=>!enemies[i] || !removed(enemies[i]));
    let cleared = false, remaining = null;
    if (room && lid) {
      const path = `oddCampaigns/${cid}/delves/${lid}`;
      const doc = await tx.get(path);
      const enemies = state.figures.filter(f => (f.origSide ?? f.side) === "B");
      const total = Math.max(doc?.numbers?.[room] ?? 0, enemies.length);
      const removed = f => down(f) || f.bound;
      const prisoners = enemies.filter(f=>f.bound).map(f=>({name:f.name,key:f.monsterKey ?? f.cls,hp:f.hp,fid}));
      const left = total - enemies.filter(removed).length;
      cleared = state.phase === "over" && total > 0 && left === 0;
      remaining = left;
      battleNoise(doc);
      if (doc && (cleared || left > 0)) tx.set(path, clean({ ...doc,
        ...(prisoners.length ? {prisoners:{...doc.prisoners,[room]:[...(doc.prisoners?.[room] ?? []),...prisoners]}} : {}),
        ...(header.delve.escort ? {escorts:{...doc.escorts,[room]:survivingEscort(enemies,removed)}} : {}),
        wounds:{...doc.wounds,[room]:defendRoom(doc,room,enemies,removed).slice(0,left)},
        opposition: { ...doc.opposition, [room]: Math.max(doc.opposition?.[room] ?? 1, rules.encounterOpposition(monsters)) },
        roomRevs:{...doc.roomRevs,[room]:fid}, cleared: { ...doc.cleared, [room]: cleared }, numbers: { ...doc.numbers, [room]: left }, updatedAt: now() }));
    }
    // Preserve the band at its last contact until exploration resumes.
    if(lid && !room && header.delve.origin){
      const path=`oddCampaigns/${cid}/delves/${lid}`, doc=await tx.get(path);
      if(doc){
        battleNoise(doc);
        const roam={...doc.roam}, h=header.delve;
        const enemies=state.figures.filter(f=>(f.origSide??f.side)==="B");
        const old=roam[h.returning];
        const removed=f=>down(f)||f.bound;
        const number=Math.max(enemies.length,h.number??0)-enemies.filter(removed).length;
        if(h.returning) delete roam[h.returning];
        remaining=number;
        if(number){
          const wounds=defendRoom({wounds:{band:old?.wounds??[]}},"band",enemies,removed);
          roam[h.returning??h.origin]={...old,fid,number,wounds,...(h.escort?{escort:survivingEscort(enemies,removed)}:{}),kind:h.kind,monsterKey:h.monsterKey,...(h.heads?{heads:h.heads}:{})};
        }
        tx.set(path,clean({...doc,roam,updatedAt:now()}));
      }
    }
    if(header.wild && state.force) remaining=state.force.reserve+state.force.stoodDown+
      state.figures.filter(f=>(f.origSide??f.side)==="B" && !down(f) && !f.bound).length;
    const forceSummary=state.force ? [
      state.force.total+" opposed", state.force.arrivals+" reinforced",
      state.force.morale && ("morale "+(state.force.morale.holds?"held":"broke")+" at "+state.force.morale.killed+" losses"),
      state.force.stoodDown && (state.force.stoodDown+(state.force.withdrawal==="rout"?" reserves routed":" reserves blocked")),
      remaining+" survivors"
    ].filter(Boolean).join(" · ") : "";
    const gpOf = (coins) => rules.coinsToGp(coins ?? {});
    const treasureValue = Math.max(0, chars.reduce((s, { f, ch }) => s + gpOf(f.remains?.coins ?? f.inv?.coins ?? ch.coins) - gpOf(ch.coins), 0));
    const survivors = chars.filter(({f})=>!down(f));
    const distribution=battleShares(survivors.filter(({f})=>!f.escapeAt&&!["fled","withdrew","surrendered"].includes(f.status))
      .map(({ch,f})=>({ch,coins:f.inv?.coins??ch.coins})));
    const successfulEscape = lid && state.winner==="escape" && survivors.some(({f})=>f.escapeAt);
    const distraction = survivors.find(({f})=>f.escapeAt && f.escapeDistraction);
    const cost = {treasure:"1 gp",food:"one ration pack",oil:"one flask of oil"}[distraction?.f.escapeDistraction];
    const explanation = cost ? distraction.ch.name+" distracted the pursuers with "+cost : "";
    const escaped = survivors.length && survivors.every(({f})=>["fled","withdrew"].includes(f.status));
    const surrendered = survivors.length && survivors.every(({f})=>f.status==="surrendered");
    const result = !survivors.length && chars.length ? "Party lost" : escaped ? "Retreat" :
      surrendered ? "Surrender" : state.phase !== "over" ? "Withdrawn" :
      state.disposition==="leave" ? "Left defenders in place" : state.disposition==="bind" ? "Prisoners bound" : state.winner === "A" && state.force?.stoodDown ? "Field held" : state.winner === "A" ? "Victory" : state.winner === "B" ? "Defeat" : "Draw";
    const settled = rules.settleEncounter({ monsters, treasureValue, members: survivors.filter(({f})=>!f.escapeAt).map(({ f, ch }) => ({ id: f.charId, level: drainedRecord(rules,ch,f).level ?? 1, fought: true, lootCut: 1, hireling: !!ch.retainer })), mode: "individual" });
    const title = header.title || "the fight", out = [], lines = [];
    // hired men who stood in the fight (v1.575.00): the dead come off their master's roll; if he fell, the rest leave his service
    const M = rules.menAtArms ?? null, stood = {};
    for (const f of state.figures) if (f.hiredBy && f.troop && f.origSide !== "B") { const t = ((stood[f.hiredBy] ??= {})[f.troop] ??= { alive: 0, fell: 0 }); if (down(f)) t.fell += 1; else t.alive += 1; }
    for (const { f, ch } of chars) {
      const m = settled.members.find((x) => x.id === f.charId);
      const current = Math.max(0, Math.trunc(Number(f.hp ?? ch.hp)) || 0);
      const base = drainedRecord(rules,ch,f);
      const lost = base === ch ? 0 : ch.level - f.level;
      const award = rules.recovery.advance(base, m?.award ?? 0, Math.min(current,base.maxHp ?? current), () => 1 + Math.floor(6 * fightStore.rngOf(state)()));
      const { gained, up: advance, fields: { level, maxHp, hp } } = award;
      const capacity = rules.slotsFor(ch.cls,level)?.[0] ?? 0;
      const spent = Array.isArray(f.remembered) && f.remembered.length < (ch.remembered?.length ?? 0);
      const prepared = (ch.spellsSpent ?? ch.remembered ?? []).slice(0,capacity);
      const available = [...(f.remembered ?? ch.remembered ?? [])];
      const remembered = prepared.filter(key=>{
        const i=available.indexOf(key);
        if (i<0) return false;
        available.splice(i,1); return true;
      });
      const spells = spent || lost ? {remembered,spellsSpent:remembered.length<prepared.length ? prepared : null} : {};
      const pack = battlePack(rules,ch,f,fid);
      const cut=distribution?.cuts.get(ch.id);
      if(cut){
        pack.coins={...pack.coins};
        for(const k of denominations)pack.coins[k]=(pack.coins[k]??0)+distribution.adjustments.get(ch.id)[k]+cut[k];
      }
      const dead = hp <= 0;
      const mine = M && ch.troops ? stood[f.charId] ?? null : null, fell = mine ? Object.values(mine).reduce((s, t) => s + t.fell, 0) : 0;
      const troops = !M || !ch.troops ? ch.troops ?? null : dead ? null : mine ? M.afterFight(ch.troops, Object.fromEntries(Object.entries(mine).map(([k, t]) => [k, t.alive]))) : ch.troops;
      const lastBattle = {fid,title,...(forceSummary?{forceSummary}:{}),result:f.escapeAt?"Retreat":result,status:f.status ?? null,day:ch.day ?? camp.day ?? 1,hp,maxHp,level,lost,xp:gained,dead,remaining,
        broken:!!f.weaponBroken,spent:Math.max(0,(ch.remembered?.length ?? 0)-(f.remembered?.length ?? 0)),
        casualties:party.filter(down).length,companions:party.map(x=>x.charId)};
      const next = { ...base, troops, ...award.fields, ...spells, ...pack, lastBattle, bodyRevision:(ch.bodyRevision ?? 0)+1, restDays: 0,
        encounter: null, ...(cleared && ch.encounter?.underground && ch.encounter.room ? { roomSettled: { lid: ch.encounter.lid, room: ch.encounter.room } } : {}), doing: dead ? "dead" : ch.doing === "encounter" ? "road" : ch.doing ?? "road", ...(dead ? { diedIn: title, death: {
          at: now(), day: lastBattle.day, where: ch.where ?? null, turn: ch.under?.turn ?? null,
          encounter: ch.encounter?.kind ?? null, fid
        } } : {}), updatedAt: now() };
      if(ch.under && ch.activeDescent){
        const t=ch.activeDescent;
        const trip={...t,fights:t.fights+1,battleXp:t.battleXp+gained,
          limited:!!(t.limited||award.limited),retreats:t.retreats+(f.escapeAt||result==="Retreat"?1:0)};
        if(dead)rules.recovery.recordDescent(ch,next,trip,{day:lastBattle.day,turns:ch.under.turn-1,fallen:true});
        else next.activeDescent=trip;
      }
      if(cut){lastBattle.coinShare=cut;creditShare(next,cut);}
      if(!dead && f.escapeAt && lid && ch.under?.lid===lid){
        const {x,y}=f.escapeAt, u=ch.under, trail=u.trail??[];
        const i=trail.findLastIndex(([a,b])=>a===x&&b===y);
        // Never invent a connection across rock when a tactical route left the old trail.
        next.under={...u,x,y,trail:i<0?[[x,y]]:trail.slice(0,i+1),spent:0,
          turn:(u.turn??1)+1,sinceRest:(u.sinceRest??0)+1,fled:true,rested:0,viaDoor:false,
          forced:null,forcers:[],listened:[]};
        lastBattle.escapeAt={x,y};
        lastBattle.escapeNote=[explanation,"Next rest takes 2 turns"].filter(Boolean).join(" · ");
        // Escaping consumes a dungeon turn just like a search or flight before combat.
        if (ch.delveLight) next.delveLight=ch.delveLight.remaining>1
          ? {...ch.delveLight,remaining:ch.delveLight.remaining-1} : null;
      }
      tx.set(`oddCampaigns/${cid}/characters/${f.charId}`, clean(next));
      out.push({ id: f.charId, name: ch.name, hp, maxHp, xp: gained, dead, lost, ...(cut?{coinShare:cut}:{}), ...(advance || lost ? { level } : {}) });
      lines.push(`${ch.name}: ${dead ? "slain" : `hp ${hp}/${maxHp}`}${!dead && ["fled","withdrew","surrendered"].includes(f.status) ? ", "+f.status : ""}${advance ? `, advanced to level ${level}` : ""}${lost ? `, lost ${lost} level(s)` : ""}${f.weaponBroken ? ", weapon broken" : ""}${lastBattle.spent ? `, ${lastBattle.spent} spell(s) spent` : ""}${gained ? `, +${gained} xp` : ""}${cut?", "+describeCut(cut):""}${fell ? `, ${fell} of his men-at-arms slain` : ""}${dead && ch.troops && M?.countOf(ch.troops) > fell ? ", and his men-at-arms leave his service" : ""}`);
    }
    tx.set(p.fight, clean({ ...header, settled: { at: now(), by: uid, awards: out, result, remaining, ...(state.force?{force:state.force}:{}),
      day:Math.max(camp.day ?? 1,...chars.map(({ch})=>ch.day ?? 1)),
      note:successfulEscape?[explanation,"Next rest takes 2 turns"].filter(Boolean).join(" · "):"" } }));
    // the lobby chat hears how it ended
    const members = (header.players ?? []).filter((u) => !isReferee(camp, u));
    const at = now(), id = `${String(at).padStart(14, "0")}-fight-${Math.floor(Math.random() * 1e6)}`;
    // a fight with no roster characters in it changed nobody: only the referee's chat hears of it
    const headline=successfulEscape ? (chars.length===survivors.length?"Successful escape":"Escape with casualties") : result;
    const escapeInfo=successfulEscape ? " · "+[explanation,"Next rest takes 2 turns"].filter(Boolean).join(", ") : "";
    const entry = clean({ id, at, uid: "world", person: "The fight", color: null, as: null, side: null, to: lines.length ? "all" : "referee", toName: null, kind: lines.length ? "fight" : "ruling", text: `Day ${Math.max(camp.day ?? 1,...chars.map(({ch})=>ch.day ?? 1))} · ${title} · ${headline} · round ${state.round ?? 0}${escapeInfo}${forceSummary?" · "+forceSummary:""}${room ? (cleared ? " · room cleared" : " · "+remaining+" defenders remain") : ""}. ${lines.join("; ") || "no roster characters in it"}.` });
    for (const r of ["referee", ...(lines.length ? members : [])]) tx.set(`oddCampaigns/${cid}/chat/${r}/entries/${id}`, entry);
    // Close only this fight in the same transaction as its rewards.
    if (isLive(camp,fid)) tx.set(p.campaign, clean(closeBattle(camp,fid)));
    return { ok: true, rev: header.rev, settled: out };
  }

  /** One action: data { cid, fid, rev, rules, action }. */
  async function act({ uid, data }) {
    if (!uid) return refuse("auth", "sign in first");
    const { cid, fid, rev, action } = data ?? {};
    if (!ID.test(cid ?? "") || !ID.test(fid ?? "")) return refuse("bad-request", "no such fight");
    if (!action || typeof action.type !== "string") return refuse("bad-request", "no action");
    if (!fightStore.sameRules(data.rules)) return refuse("rules", `the page runs rules ${data.rules ?? "unknown"}, the server ${RULES}: reload the page`);
    const p = fightPaths(cid, fid);
    return store.run(async (tx) => {
      const camp = await tx.get(p.campaign), header = await tx.get(p.fight), stored = await tx.get(p.state);
      if (!header || !stored) return refuse("not-found", "no such fight");
      if (rev !== header.rev) return refuse("stale", "the fight has moved on; showing the latest", { rev: header.rev });
      const state = fightStore.fromStored(stored);
      const who = whoIs(state, camp, uid);
      if (!who) return refuse("forbidden", "you are not in this fight");
      if (header.settled) {
        // Repair a legacy pointer without repeating rewards.
        if (action.type === "settle" && isLive(camp,fid) && (who.referee || header.auto))
          tx.set(p.campaign, clean(closeBattle(camp,fid)));
        return refuse("settled","This fight has already been settled.");
      }
      if (camp?.live?.fid && !isLive(camp,fid))
        return refuse("closed", "Another fight is live. Return to the campaign.");
      if(action.type==="restart" || action.type==="cancel"){
        if(!who.referee)return refuse("forbidden","Only a referee can restart or cancel a fight.");
        if(!isLive(camp,fid))return refuse("closed","Only the current live fight can be changed.");
        const next=header.rev+1,at=now();
        if(action.type==="restart"){
          const initial=await tx.get(p.initial);
          if(!initial)return refuse("missing","The opening snapshot is unavailable. Cancel or settle this fight instead.");
          const opening=fightStore.fromStored(initial);
          writeFight(tx,p,opening,[],{rev:next,uid,action:{type:"restart"},
            header:{...header,restartRev:next,restartedAt:at}});
          return {ok:true,rev:next};
        }
        // The live board is speculative until settlement. Remove only the
        // encounter links to this fight, never write combat inventory or XP.
        const path="oddCampaigns/"+cid+"/characters";
        const linked=await matching(tx,path,["encounter.fid","==",fid]);
        for(const ch of linked){
          tx.set(path+"/"+ch.id,clean({...ch,encounter:null,updatedAt:at,
            doing:ch.doing==="encounter"?(ch.under?"dungeon":"road"):ch.doing}));
        }
        state.phase="over";
        state.winner=null;
        state.disposition=null;
        writeFight(tx,p,state,[],{rev:next,uid,action:{type:"cancel"},
          header:{...header,cancelled:true,settled:{result:"Cancelled",at,by:uid,day:camp.day??1,
            awards:[],note:"Cancelled by the referee. No combat results applied."}}});
        tx.set(p.campaign,clean({...closeBattle(camp,fid),lastCancelledFid:fid}));
        return {ok:true,rev:next,cancelled:true};
      }
      if (action.type === "undo") return who.referee ? undo(tx, p, uid, camp, header) : refuse("forbidden", "only the referee undoes");
      if (action.type === "settle") return who.referee || (header.auto && state.phase === "over") ? settle(tx, p, cid, uid, camp, header, state, fid) : refuse("forbidden", header.auto ? "the fight isn't over yet" : "only the referee settles a fight");
      const r = applyFight(state, who, action, header);
      if (!r.ok) return refuse("refused", r.error, { rev: header.rev });
      const next = header.rev + 1;
      writeFight(tx, p, state, r.events, { rev: next, uid, action, header });
      return { ok: true, rev: next, events: clean(fightView.eventsFor(r.events, state, who)) };
    });
  }

  /**
   * The referee deletes a fight (old test fights): data { cid, fid }. The
   * header, state, views, feeds and action record all go, so it leaves every
   * player's list too. store.deleteTree removes a document and everything
   * under it.
   */
  async function remove({ uid, data }) {
    if (!uid) return refuse("auth", "sign in first");
    const { cid, fid } = data ?? {};
    if (!ID.test(cid ?? "") || !ID.test(fid ?? "")) return refuse("bad-request", "no such fight");
    const p = fightPaths(cid, fid);
    const check = await store.run(async (tx) => {
      const camp = await tx.get(p.campaign), header = await tx.get(p.fight);
      if (!header) return refuse("not-found", "no such fight");
      if (camp?.refereeUid !== uid) return refuse("forbidden", "only the campaign's referee deletes fights");
      if (!header.settled || isLive(camp,fid)) return refuse("unsettled", "End and settle the fight before deleting it.");
      return { ok: true };
    });
    if (!check.ok) return check;
    await store.deleteTree(p.fight);
    return { ok: true, fid };
  }

  /**
   * Chat (slice 5 pass 2, Oct 2026): data { cid, fid, text, to, as }.
   * to: "all", "referee" (a player to the referee alone) or a player's uid
   * (the referee to him alone). as: one of the speaker's own figures, or
   * (referee) "A"/"B" for a side; else he speaks as himself. "/roll 2d6+1"
   * is rolled here, apart from the fight's seeded dice, so nobody can fake
   * a roll and replays don't change. Each reader gets his own copy under
   * chat/{viewer}/entries, as with feeds; the fight's rev doesn't move, so
   * chatting never makes anyone's move stale.
   */
  async function chat({ uid, data }) {
    if (!uid) return refuse("auth", "sign in first");
    const { cid, fid, to = "all", as = null } = data ?? {};
    if (!ID.test(cid ?? "") || (fid != null && !ID.test(fid))) return refuse("bad-request", "no such fight");
    const text = String(data?.text ?? "").trim().slice(0, 400);
    if (!text) return refuse("bad-request", "nothing to say");
    // no fight: the game's lobby chat, read by its members (pass 3)
    const lobby = fid == null;
    const p = lobby ? { campaign: `oddCampaigns/${cid}`, chat: (who, id) => `oddCampaigns/${cid}/chat/${who}/entries/${id}` } : fightPaths(cid, fid);
    return store.run(async (tx) => {
      const camp = await tx.get(p.campaign);
      let state;
      if (lobby) {
        if (!camp) return refuse("not-found", "no such game");
        // the lobby as a fight-shaped state: every non-referee member is a "player"; no figures to speak as
        const ctl = {}; (camp.members ?? []).filter((u) => !isReferee(camp, u)).forEach((u, i) => { ctl[`m${i}`] = u; });
        const people = { referee: { name: camp.people?.[uid]?.name ?? "Referee", color: REFEREE_COLOUR } };
        for (const u of camp.members ?? []) if (!isReferee(camp, u)) people[u] = camp.people?.[u] ?? { name: "Player" };
        if (isReferee(camp, uid)) people.referee = { name: camp.people?.[uid]?.name ?? "Referee", color: REFEREE_COLOUR };
        state = { control: ctl, figures: [], people };
        if (as != null && as !== "A" && as !== "B") return refuse("bad-request", "in the lobby you speak as yourself");
      } else {
        const header = await tx.get(p.fight), stored = await tx.get(p.state);
        if (!header || !stored) return refuse("not-found", "no such fight");
        state = fightStore.fromStored(stored);
      }
      const who = whoIs(state, camp, uid);
      if (!who) return refuse("forbidden", "you are not in this fight");
      const me = who.referee ? "referee" : uid, people = state.people ?? {};
      let speaker = null, side = null;
      if (as === "A" || as === "B") { if (!who.referee) return refuse("forbidden", "only the referee speaks for a side"); speaker = `Side ${as}`; side = as; }
      else if (as != null) {
        const f = state.figures.find((x) => x.id === Number(as));
        if (!f || !(who.referee || fightView.controls(state, who, f))) return refuse("forbidden", "you can speak only as your own characters");
        speaker = f.name; side = f.side;
      }
      const players = playersOf(state);
      const readers = to === "all" ? ["referee", ...players] : to === "referee" ? ["referee", me] : who.referee && players.includes(to) ? ["referee", to] : null;
      if (!readers) return refuse("bad-request", "no one to say it to");
      let roll = null;
      const m = /^\/(roll|r)\s+(\d{0,2})d(\d{1,3})\s*([+-]\s*\d{1,3})?$/i.exec(text);
      if (/^\/(roll|r)\b/i.test(text)) {
        if (!m) return refuse("bad-request", "try /roll 2d6 or /roll 1d20+1");
        const n = Math.min(Math.max(Number(m[2] || 1), 1), 50), sides = Math.max(Number(m[3]), 2), mod = m[4] ? Number(m[4].replace(/\s/g, "")) : 0;
        const dice = Array.from({ length: n }, () => rollDie(sides));
        roll = { expr: `${n}d${sides}${mod ? (mod > 0 ? `+${mod}` : mod) : ""}`, dice, total: dice.reduce((a, b) => a + b, 0) + mod };
      }
      const at = now(), id = `${String(at).padStart(14, "0")}-${me.slice(0, 12)}-${Math.floor(Math.random() * 1e6)}`;
      const entry = clean({ id, at, uid: me, person: people[me]?.name ?? (who.referee ? "Referee" : "Player"), color: people[me]?.color ?? (who.referee ? REFEREE_COLOUR : null),
        as: speaker, side, to, toName: to === "all" ? null : to === "referee" ? "the referee" : people[to]?.name ?? "a player", ...(roll ? { roll } : { text }) });
      for (const r of [...new Set(readers)]) tx.set(p.chat(r, id), entry);
      return { ok: true, id };
    });
  }

  return { create, act, remove, chat, playersOf, openIn };
}
