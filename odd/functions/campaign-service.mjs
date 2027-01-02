// ---------------------------------------------------------------------------
// odd/functions/campaign-service.mjs — slice 5, pass 3 (Oct 2026): the game.
//
// An OD&D game as Roll20 and Foundry do it (approved mockups, 8 Oct 2026):
// one permanent join link per campaign, one game URL, roles (Creator,
// co-referee, player), who's here now, and the active battle registry.
//
// oddCampaigns/{cid}:
//   refereeUid      the Creator (made the game; one only)
//   referees[]      co-referees the Creator has named
//   members[]       everyone in the game, the Creator included
//   people{uid}     { name, color, role: creator | referee | player, character }
//                   character: his assigned character (Foundry's User Configuration,
//                   pass 4): a roster character he owns, or null
//   joinCode        the secret part of the join link; reset on removal
//   mine (no cid)   the GCC campaigns of system 'odd' this account owns or plays in
//   day             the campaign day, from 1; op advance (referee) adds 1..30 days
//   invited[]       emails invited by name: such a person joins without the code
//                   (so does anyone on the GCC campaign's own roster, campaigns/{cid}/players/{uid}:
//                   "Launch game" on GCC takes its players straight in, pass 5)
//   live            first active battle, or null
//   parallel        remaining active encounters with their player UIDs
//   name, system, createdAt
// oddCampaigns/{cid}/presence/{uid}: { seen } (a page says "here" every
// couple of minutes; "online" is seen in the last three).
//
// Every write is here; browsers write nothing (firestore.rules).
// ---------------------------------------------------------------------------

const ID = /^[A-Za-z0-9_-]{1,80}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const campaignPaths = (cid) => ({
  campaign: `oddCampaigns/${cid}`,
  gcc: `campaigns/${cid}`,
  gccPlayer: (uid) => `campaigns/${cid}/players/${uid}`,
  presence: (uid) => `oddCampaigns/${cid}/presence/${uid}`,
  fight: (fid) => `oddCampaigns/${cid}/fights/${fid}`
});

/**
 * The campaign day (v1.565.00, Book III: a week of actual time is a week of game time). The game keeps a clock
 * {day, at}: that day at that moment, and a day more for every day of actual time since. A game from before the clock
 * stands on its stored day until the referee next opens it, which starts the clock.
 */
export const DAY_MS = 86400000;
export const campaignDay = (camp, nowMs) => (camp?.clock ? camp.clock.day + Math.max(0, Math.floor((nowMs - camp.clock.at) / DAY_MS)) : camp?.day ?? 1);
/** The referee of a game: its Creator or a co-referee. */
export const isReferee = (camp, uid) => !!camp && !!uid && (camp.refereeUid === uid || (camp.referees ?? []).includes(uid));

export function createCampaignService({ palette, refereeColour, store, now = () => Date.now(), newCode = () => Math.random().toString(36).slice(2, 10).toUpperCase() }) {
  const refuse = (code, error) => ({ ok: false, code, error });
  const clean = (o) => JSON.parse(JSON.stringify(o));
  const freeColour = (people, except) => palette.find((c) => !Object.entries(people ?? {}).some(([u, p]) => u !== except && p?.color === c)) ?? palette[0];
  /** What the caller gets back: the game as he may see it (the join code only for referees). */
  const summary = (camp, uid) => ({
    name: camp.name ?? null, day: campaignDay(camp, now()), clock: camp.clock ?? null, refereeUid: camp.refereeUid, referees: camp.referees ?? [], members: camp.members ?? [], people: camp.people ?? {},
    live: camp.live ?? null, parallel: camp.parallel ?? [], invited: isReferee(camp, uid) ? camp.invited ?? [] : undefined, joinCode: isReferee(camp, uid) ? camp.joinCode : undefined,
    you: { uid, referee: isReferee(camp, uid), creator: camp.refereeUid === uid }
  });

  async function handle({ uid, email, name, data }) {
    if (!uid) return refuse('auth', 'sign in first');
    const { op, cid } = data ?? {};
    // the games this account may enter: his OD&D campaigns on GCC (odd/index.html with no game named lists them)
    if (op === 'mine') return { ok: true, games: store.myGccCampaigns ? await store.myGccCampaigns(uid) : [] };
    if (typeof cid!=="string" || !ID.test(cid)) return refuse('bad-request', 'no such game');
    const p = campaignPaths(cid);
    const myEmail = String(email ?? '').toLowerCase();
    return store.run(async (tx) => {
      const camp = await tx.get(p.campaign);
      if (op==="history" || op==="archiveFight") {
        const referee=isReferee(camp,uid);
        if (!referee && !camp?.members?.includes(uid)) return refuse("forbidden","Join this campaign first.");
        if (op==="archiveFight") {
          if (!referee) return refuse("forbidden","Only a referee can archive battles.");
          const {fid,archived}=data;
          if (typeof fid!=="string" || !ID.test(fid) || typeof archived!=="boolean")
            return refuse("bad-request","Choose a battle and an archive action.");
          const path=p.fight(fid), h=await tx.get(path);
          if (!h) return refuse("not-found","Battle no longer available.");
          if (!h.settled || isLive(camp,fid)) return refuse("unsettled","Settle the fight first.");
          if (archived !== (h.archivedAt!=null)) {
            if (archived) h.archivedAt=now();
            else delete h.archivedAt;
            tx.set(path,h);
          }
          return {ok:true};
        }
        const archived=data.archived===true, cursor=data.cursor;
        const byId=typeof cursor?.id==="string" && ID.test(cursor.id);
        const legacy=!referee && cursor?.id==null && Number.isInteger(cursor?.skip) &&
          cursor.skip>=0 && cursor.skip<=1000;
        if (cursor!=null && (!Number.isSafeInteger(cursor.time) || (!byId && !legacy) ||
            (cursor.archived!=null && cursor.archived!==archived)))
          return refuse("bad-request","Invalid battle cursor.");
        const field=archived?"archivedAt":"createdAt", size=20;
        const participant=referee?null:uid;
        const visible=h=>(h.archivedAt!=null)===archived &&
          (referee || (Array.isArray(h.players) && h.players.includes(uid)));
        const page=[];
        let after=cursor, next=null, skipped=cursor?.skip??0;
        // Continue past archived headers, but bound work even for old campaigns
        // with long archive runs. A continuation never names another party.
        for(let batchNo=0;batchNo<5;batchNo++) {
          const batch=await tx.fightPage(p.campaign+"/fights",field,after,size+1,participant);
          let consumed=0;
          for(const h of batch.slice(0,size)) {
            consumed++;
            if(visible(h)) page.push(h);
            if(page.length===size) break;
          }
          if(batch.length===consumed) {next=null;break;}
          const last=batch[consumed-1];
          if(referee || last.players?.includes(uid)) {
            next={time:last[field],id:last.fid,archived};
          } else {
            const time=batch[consumed][field];
            const ties=batch.slice(0,consumed).filter(h=>h[field]===time).length;
            skipped=(after?.time===time?skipped:0)+ties;
            next={time,skip:skipped,archived};
          }
          if(page.length===size) break;
          // Internal cursor can use any header. Only next leaves the server.
          after={time:last[field],id:last.fid};
        }
        const rows=page.map(h=>{
          const s=h.settled;
          return {fid:h.fid,title:h.title||h.fid,createdAt:h.createdAt??0,phase:h.phase??"setup",
            round:h.round??0,waitingOn:h.waitingOn??[],archivedAt:h.archivedAt??null,
            settled:!s?null:{result:s.result||"Settled",day:s.day??null,at:s.at??null,note:s.note??"",
              awards:(s.awards??[]).map(a=>({name:a.name??"Unknown",hp:a.hp??0,maxHp:a.maxHp??0,
                dead:!!a.dead,xp:a.xp??0,lost:a.lost??0,level:a.level??null}))}};
        });
        return {ok:true,rows,next,referee};
      }
      const gcc = await tx.get(p.gcc);
      // on the GCC campaign's roster already (gcc-invite.js writes campaigns/{cid}/players/{uid})
      const gccPlayer = await tx.get(p.gccPlayer(uid));
      const write = (c) => { tx.set(p.campaign, clean(c)); return { ok: true, game: summary(c, uid) }; };

      // The referee opens the game (the first time also makes it): its Creator is the GCC campaign's owner, if there is one.
      if (op === 'open') {
        if (camp) {
          if (!isReferee(camp, uid)) return camp.members?.includes(uid) ? { ok: true, game: summary(camp, uid) } : refuse('forbidden', 'you are not in this game');
          if (camp.joinCode && camp.members && camp.people?.[uid]) return camp.clock ? { ok: true, game: summary(camp, uid) } : write({ ...camp, clock: { day: camp.day ?? 1, at: now() } });
          // an odd campaign from before pass 3 (fights only): give it the game's fields
          return write({ ...camp, referees: camp.referees ?? [], members: [...new Set([...(camp.members ?? []), camp.refereeUid])], people: { ...(camp.people ?? {}), [camp.refereeUid]: camp.people?.[camp.refereeUid] ?? { name: String(name || 'Referee').slice(0, 60), color: refereeColour, role: 'creator' } }, joinCode: camp.joinCode ?? newCode(), invited: camp.invited ?? [], live: camp.live ?? null, name: camp.name ?? gcc?.name ?? null });
        }
        if (gcc && gcc.ownerUid !== uid) return refuse('forbidden', "only the campaign's owner on GCC starts its game");
        return write({ refereeUid: uid, referees: [], members: [uid], people: { [uid]: { name: String(name || 'Referee').slice(0, 60), color: refereeColour, role: 'creator' } }, joinCode: newCode(), invited: [], live: null, name: String(data.name ?? gcc?.name ?? 'OD&D game').slice(0, 120), system: 'odd', createdAt: now(), day: 1, clock: { day: 1, at: now() } });
      }
      if (!camp) return refuse('not-found', "this game hasn't been started yet: the referee opens it first");
      const member = (camp.members ?? []).includes(uid), ref = isReferee(camp, uid), creator = camp.refereeUid === uid;

      // Following the join link, the game URL by someone invited by email, or "Launch game" on GCC by a player of that campaign.
      if (op === 'join') {
        if (member) return { ok: true, game: summary(camp, uid) };
        const byCode = data.code && String(data.code).toUpperCase() === camp.joinCode;
        const byEmail = myEmail && (camp.invited ?? []).includes(myEmail);
        const byGcc = !!gccPlayer;
        if (!byCode && !byEmail && !byGcc) return refuse('forbidden', data.code ? 'that join link is out of date: ask the referee for the new one' : 'you are not in this game');
        const people = { ...(camp.people ?? {}) };
        people[uid] = { name: String(name || gccPlayer?.displayName || myEmail || 'Player').slice(0, 60), color: freeColour(people, uid), role: 'player' };
        return { ...write({ ...camp, members: [...(camp.members ?? []), uid], people, invited: (camp.invited ?? []).filter((e) => e !== myEmail) }), joined: true };
      }
      if (!member) return refuse('forbidden', 'you are not in this game');

      if (op === 'profile') {
        // his own profile; a referee may also set anyone's (Foundry: the GM configures any user)
        const who = data.uid && data.uid !== uid ? data.uid : uid;
        if (who !== uid && !ref) return refuse('forbidden', 'only the referee changes another player');
        if (!(camp.members ?? []).includes(who)) return refuse('bad-request', 'not in this game');
        let assigned, assignedName = null;
        if ('character' in data) {
          if (data.character == null || data.character === '') assigned = null;
          else {
            if (!ID.test(String(data.character))) return refuse('bad-request', 'no such character');
            const ch = await tx.get(`oddCampaigns/${cid}/characters/${data.character}`);
            if (!ch) return refuse('not-found', 'no such character');
            // Foundry: a user's character is one he owns (ownership level Owner, 3)
            const lvl = ch.ownership ? (Number.isInteger(ch.ownership[who]) ? ch.ownership[who] : ch.ownership.default ?? 0) : ch.owner === who ? 3 : 0;
            if (lvl < 3) return refuse('bad-request', 'he can only be given a character he owns');
            if (ch.status === 'draft') return refuse('bad-request', 'that character is not finished yet');
            assigned = data.character; assignedName = ch.name ?? null;
          }
        }
        const people = { ...camp.people }, me = { ...(people[who] ?? { role: isReferee(camp, who) ? 'referee' : 'player' }) };
        // the name goes with it, so the players list can show it to players who can't see the character
        if (assigned !== undefined) { me.character = assigned; me.characterName = assignedName; }
        if (data.name != null) { const n = String(data.name).trim().slice(0, 60); if (!n) return refuse('bad-request', 'a name, please'); me.name = n; }
        if (data.color != null) {
          const c = String(data.color).toLowerCase();
          if (!palette.includes(c) && !(isReferee(camp, who) && c === refereeColour)) return refuse('bad-request', 'pick one of the colours offered');
          if (Object.entries(people).some(([u, q]) => u !== who && q?.color === c)) return refuse('bad-request', 'someone else has that colour');
          me.color = c;
        }
        people[who] = me;
        return write({ ...camp, people });
      }
      if (op === 'here') { tx.set(p.presence(uid), { seen: now() }); return { ok: true }; }

      if (!ref) return refuse('forbidden', 'only the referee does that');
      if (op === 'invite') {
        const emails = [].concat(data.emails ?? []).map((e) => String(e).trim().toLowerCase()).filter(Boolean);
        const bad = emails.find((e) => !EMAIL.test(e)); if (bad) return refuse('bad-request', `"${bad}" is not an email address`);
        return write({ ...camp, invited: [...new Set([...(camp.invited ?? []), ...emails])].slice(0, 50) });
      }
      if (op === 'uninvite') return write({ ...camp, invited: (camp.invited ?? []).filter((e) => e !== String(data.email ?? '').toLowerCase()) });
      if (op === 'live') {
        const target=data.fid!=null && ID.test(data.fid) && await tx.get(p.fight(data.fid));
        if (data.fid != null) {
          if (!target) return refuse('not-found', 'no such fight');
          if (target.settled) return refuse('settled', 'That fight has already been settled.');
        }
        if (isLive(camp,data.fid)) return {ok:true,game:summary(camp,uid)};
        if (camp.live?.fid && camp.live.fid !== data.fid) {
          const active = await tx.get(p.fight(camp.live.fid));
          if (active && !active.settled) return refuse('live', 'End the current fight before opening another.');
        }
        return write({ ...camp, parallel:[], live: target ? { fid: data.fid, at: now(),players:target.players??[] } : null });
      }

      if (!creator) return refuse('forbidden', 'only the Creator does that');
      // the campaign day runs by the calendar; the referee may also put it on by hand (the clock is moved on with it)
      if (op === 'advance') {
        if (!isReferee(camp, uid)) return refuse('forbidden', 'only the referee advances the day');
        const days = Math.min(30, Math.max(1, Math.trunc(Number(data.days ?? 1)) || 1));
        const at = now(), current = campaignDay(camp, at);
        if (data.expectedDay != null && current !== data.expectedDay)
          return refuse('stale', 'The campaign day changed. Refresh before advancing again.');
        const day = current + days;
        return write({ ...camp, day, clock: { day, at } });
      }
      if (op === 'reset') return write({ ...camp, joinCode: newCode() });
      if (op === 'role') {
        if (!(camp.members ?? []).includes(data.uid) || data.uid === camp.refereeUid) return refuse('bad-request', 'not a player in this game');
        const referees = data.referee ? [...new Set([...(camp.referees ?? []), data.uid])] : (camp.referees ?? []).filter((u) => u !== data.uid);
        const people = { ...camp.people, [data.uid]: { ...camp.people[data.uid], role: data.referee ? 'referee' : 'player' } };
        return write({ ...camp, referees, people });
      }
      if (op === 'remove') {
        if (activeBattles(camp).some(b=>b.players?.includes(data.uid)))
          return refuse("live","Finish or cancel this player's battles before removal.");
        if (!(camp.members ?? []).includes(data.uid) || data.uid === camp.refereeUid) return refuse('bad-request', 'not a player in this game');
        const people = { ...camp.people }; delete people[data.uid];
        // removing someone resets the link, as on Roll20, so his old link stops working
        return write({ ...camp, members: camp.members.filter((u) => u !== data.uid), referees: (camp.referees ?? []).filter((u) => u !== data.uid), people, joinCode: newCode() });
      }
      return refuse('bad-request', `unknown request ${op}`);
    });
  }
  return { handle };
}

// The first entry retains the legacy live field. Every other entry is equally
// active. Only the transaction opening or closing an encounter edits this list.
export function activeBattles(camp) {
  return camp?.live ? [camp.live, ...(camp.parallel ?? [])] : [];
}
export function isLive(camp, fid) {
  return !!fid && activeBattles(camp).some(b => b.fid === fid);
}
export function addBattle(camp, fid, at, control, ownerUid, source) {
  const players = [...new Set(Object.values(control))].filter(id => id !== "referee" && id !== "game");
  const [live,...parallel] = [...activeBattles(camp), {fid, at, players, ownerUid, source, encounter:true}];
  return {...camp,live,parallel};
}
export function closeBattle(camp, fid) {
  const [live=null,...parallel] = activeBattles(camp).filter(b => b.fid !== fid);
  return {...camp,live,parallel};
}

// Character bindings stay under the server-only fight path. M1 and earlier
// boards have no participation document, so read their opening figures.
export async function occupiedCharacters(tx,cid,camp,manualOnly=false) {
  const ids=new Set();
  for(const b of activeBattles(camp)) {
    if(manualOnly && b.encounter && b.source!=="manual") continue;
    const path="oddCampaigns/"+cid+"/fights/"+b.fid+"/server/";
    const membership=await tx.get(path+"participation");
    const rows=membership?.participants ?? (await tx.get(path+"state"))?.figures ?? [];
    for(const row of rows) if(row.charId) ids.add(row.charId);
  }
  return ids;
}
