// adnd-party.js v0.4.1 — 2026-12-10
// v0.4.1: myPlayer() also reports a character waiting for the GM's approval and one the GM declined; requestJoin() asks,
//         withdrawJoin() takes the request back.
// v0.4.0: myPlayer() reads the signed-in player's own place in a campaign (member or not, the character joined with);
//         joinWith() joins the campaign with a character, as the campaign page's Join with character does.
// v0.3.2: a member's mounts are listed among his followers, one by one.
// v0.3.1: setCard keeps the player the card already names (a GM refreshing a member's card no longer claims it).
// v0.3.0: the campaign roster for invitations, a party's open invitations, clearing ready flags (leader), days rested.
// v0.2.2: ready() also polls for the Firestore SDK (another script may have started loading it) and gives up after 15 s.
// v0.2.1: campaignOf() finds a character's campaign from the campaign rosters (AD&D characters rarely carry _campaign).
// v0.2.0: party log (journal + chat), ready / wait / last seen on cards, the leader's plan, follower rows, Greyhawk dates.
// AD&D/OSRIC travelling parties (Firestore rules v28).
//   campaigns/{c}/parties/{p}            leader, roster (join order), members {charId: uid}, at, clock {abs}, journey
//   campaigns/{c}/parties/{p}/cards/{id} each member's card: name, hp, move (inches), followers [{name, kind, move, hp}]
//   campaigns/{c}/parties/{p}/invites/{id} the leader's invitation, naming the player who may bring that PC
//   campaigns/{c}/parties/{p}/log/{id}   journal notes and party chat
//   campaigns/{c}/partyMembers/{id}      one seat per PC, so no PC is in two parties
// The leader's browser drives travel; members' pages follow the party document.

const ADNDParty = (function(){
  'use strict';

  const TERRAIN_MILES_PER_FT = { normal: .20, rugged: .15, 'very-rugged': .10 };
  const AWAY_MS = 3 * 60 * 1000;
  const MONTHS = [['Needfest',7],['Fireseek',28],['Readying',28],['Coldeven',28],['Growfest',7],['Planting',28],['Flocktime',28],['Wealsun',28],
    ['Richfest',7],['Reaping',28],['Goodmonth',28],['Harvester',28],['Brewfest',7],['Patchwall',28],["Ready'reat",28],['Sunsebb',28]];
  let injectedDb = null, injectedUid = null;

  function useDb(db, uid){ injectedDb = db || null; injectedUid = uid || null; }
  function db(){
    if (injectedDb) return injectedDb;
    return (typeof firebase !== 'undefined' && firebase.firestore) ? firebase.firestore() : null;
  }
  function me(){
    if (injectedUid) return injectedUid;
    const u = (typeof GCCAuth !== 'undefined' && GCCAuth.getUser) ? GCCAuth.getUser() : null;
    return u && u.uid ? u.uid : null;
  }
  const FS_URL = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js';
  let loading = null;
  // Pages load the Firestore SDK on demand; make sure it is there.
  function ready(){
    if (injectedDb || (typeof firebase !== 'undefined' && firebase.firestore)) return Promise.resolve(true);
    if (typeof document === 'undefined' || typeof firebase === 'undefined') return Promise.resolve(false);
    if (!loading) loading = new Promise(res => {
      let settled = false;
      const done = ok => { if (settled) return; settled = true; clearInterval(poll); clearTimeout(quit); res(!!ok); };
      const poll = setInterval(() => { if (firebase.firestore) done(true); }, 200);
      const quit = setTimeout(() => done(!!firebase.firestore), 15000);
      if (!document.querySelector('script[src="' + FS_URL + '"]')){
        const sc = document.createElement('script');
        sc.src = FS_URL; sc.onload = () => done(!!firebase.firestore); sc.onerror = () => done(false);
        document.head.appendChild(sc);
      }
    }).then(ok => { if (!ok) loading = null; return ok; });
    return loading;
  }

  function need(){
    const d = db(), uid = me();
    if (!d) throw new Error('party: no database');
    if (!uid) throw new Error('party: not signed in');
    return { d, uid };
  }

  const partyRef = (d, c, p) => d.collection('campaigns').doc(c).collection('parties').doc(p);
  const seatRef = (d, c, id) => d.collection('campaigns').doc(c).collection('partyMembers').doc(String(id));
  const cardRef = (d, c, p, id) => partyRef(d, c, p).collection('cards').doc(String(id));
  const inviteRef = (d, c, p, id) => partyRef(d, c, p).collection('invites').doc(String(id));
  const exists = s => !!(s && (typeof s.exists === 'function' ? s.exists() : s.exists));

  // ── rules of the march ──
  const alive = x => x && x.status !== 'dead' && !(Number.isFinite(x.hp) && x.hp <= 0);

  // OSRIC 1.5.3.2: the party moves at its slowest member's rate, followers included.
  function pace(cards){
    const list = Array.isArray(cards) ? cards : Object.values(cards || {});
    let move = null, who = [];
    const see = (m, name) => {
      if (!(Number.isFinite(m) && m > 0)) return;
      if (move === null || m < move){ move = m; who = [name]; }
      else if (m === move) who.push(name);
    };
    list.forEach(c => {
      if (!alive(c)) return;
      see(c.move, c.name);
      (c.followers || []).forEach(f => { if (alive(f)) see(f.move, f.name); });
    });
    return move === null ? null : { move, who };
  }

  function milesPerDay(move, terrain){
    return Math.max(0, move) * 10 * (TERRAIN_MILES_PER_FT[terrain] || TERRAIN_MILES_PER_FT.normal);
  }

  // The roster without the leaver; if he led, the earliest joiner leads.
  function without(party, charId){
    const id = String(charId);
    const roster = (party.roster || []).filter(x => x !== id);
    const members = Object.assign({}, party.members || {});
    delete members[id];
    const leader = party.leader === id ? (roster[0] || null) : party.leader;
    return { roster, members, leader };
  }

  // The later date wins when a PC joins.
  function laterAbs(a, b){
    const x = Number.isFinite(a) ? a : null, y = Number.isFinite(b) ? b : null;
    return x === null ? y : y === null ? x : Math.max(x, y);
  }

  // The game's clock: absolute minutes, 364-day years.
  function fromAbs(m){
    const y = Math.floor(m / (364 * 1440)); m -= y * 364 * 1440;
    const doy = Math.floor(m / 1440);
    return { year: y, doy, min: m - doy * 1440 };
  }
  function dayText(abs){
    let d = fromAbs(abs).doy;
    for (const [n, len] of MONTHS){ if (d < len) return n + ' ' + (d + 1); d -= len; }
    return '';
  }
  function dateText(abs){ return dayText(abs) + ', ' + fromAbs(abs).year + ' CY'; }
  function partOfDay(abs){
    const h = fromAbs(abs).min / 60;
    return h < 5 ? 'night' : h < 7 ? 'dawn' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 19 ? 'evening' : h < 21 ? 'dusk' : 'night';
  }

  const isAway = (card, now) => !(card && Number.isFinite(card.seen) && (now == null ? Date.now() : now) - card.seen <= AWAY_MS);
  const firstName = s => String(s || '').split(' ')[0];

  // Followers as the party frames list them: henchmen one by one, hirelings grouped by kind under the PC who hired them.
  function followerRows(cards, roster){
    const order = (roster && roster.length ? roster : Object.keys(cards || {})).filter(id => cards && cards[id]);
    const rows = [];
    order.forEach(id => {
      const c = cards[id], owner = firstName(c.name), groups = {};
      (c.followers || []).forEach(f => {
        if (f.kind === 'henchman'){ rows.push({ type: 'henchman', owner: id, name: f.name, role: f.role || '', hp: f.hp, hpMax: f.hpMax, count: 1, sub: 'Henchman of ' + owner }); return; }
        if (f.kind === 'mount'){ rows.push({ type: 'mount', owner: id, name: f.name, role: f.role || 'Mount', roleLine: f.role || 'Mount', hp: f.hp, hpMax: f.hpMax, count: 1, sub: owner + '\u2019s mount' }); return; }
        const k = f.role || f.kind || 'Hireling';
        const g = groups[k] || (groups[k] = { type: 'hireling', owner: id, role: k, names: [], hp: 0, hpMax: 0, count: 0, wage: f.wage || '' });
        g.names.push(f.name); g.count++;
        g.hp += Math.max(0, Number(f.hp) || 0); g.hpMax += Math.max(0, Number(f.hpMax) || 0);
      });
      Object.values(groups).forEach(g => {
        g.name = g.count > 1 ? g.role + ' \u00d7' + g.count : g.names[0];
        g.roleLine = g.count > 1 ? 'Hirelings' : g.role;
        g.sub = 'Hired by ' + owner + (g.wage ? ' \u00b7 ' + g.wage : '');
        rows.push(g);
      });
    });
    return rows;
  }

  const isLeader = (party, uid) => !!(party && party.members && party.members[party.leader] === uid);
  const travelling = party => !!(party && party.journey);

  // ── reads ──
  async function seatOf(campId, charId){
    const { d } = need();
    const s = await seatRef(d, campId, charId).get();
    return exists(s) ? (s.data().partyId || null) : null;
  }

  // Which campaign a character plays in: its own _campaign, the page's ?campaign=, then the campaign rosters —
  // this browser's campaign list, then the shared campaign documents (those this player owns, then AD&D campaigns).
  const onRoster = (camp, id) => Array.isArray(camp && camp.characters) && camp.characters.some(r => r && (String(r._id) === id || (r._ref && String(r._ref._id) === id)));
  async function campaignOf(pc){
    if (!pc) return null;
    const id = String(pc._id);
    if (pc._campaign) return pc._campaign;
    try { const q = new URLSearchParams(location.search).get('campaign'); if (q) return q; } catch (e) {}
    const memo = 'gcc-party-camp-' + id;
    try { const m = localStorage.getItem(memo); if (m) return m; } catch (e) {}
    const keep = c => { try { localStorage.setItem(memo, c); } catch (e) {} return c; };
    let local = [];
    try { local = (typeof GCC !== 'undefined' && GCC.load) ? (GCC.load((GCC.KEYS && GCC.KEYS.campaigns) || 'gcc-campaigns') || []) : (JSON.parse(localStorage.getItem('gcc-campaigns')) || []); } catch (e) {}
    const hit = (Array.isArray(local) ? local : []).find(c => onRoster(c, id));
    if (hit && hit.id) return keep(hit.id);
    if (!(await ready())) return null;
    const d = db(), uid = me();
    if (!d || !uid) return null;
    for (const q of [d.collection('campaigns').where('ownerUid', '==', uid), d.collection('campaigns').where('system', '==', 'add1e')]){
      try {
        const qs = await q.get();
        let found = null;
        qs.forEach(x => { if (!found && onRoster(x.data(), id)) found = x.id; });
        if (found) return keep(found);
      } catch (e) {}
    }
    return null;
  }

  // The campaign's characters and whose they are: a player's assigned character (players/{uid}.charId), else the
  // campaign owner's (rostered characters nobody was assigned).
  async function roster(campId){
    const { d } = need();
    const [c, ps] = await Promise.all([d.collection('campaigns').doc(campId).get(), d.collection('campaigns').doc(campId).collection('players').get()]);
    const camp = exists(c) ? c.data() : {};
    const byChar = Object.create(null), conflicts=new Set();
    ps.forEach(x => { const p = x.data() || {};
      if(p.charId&&byChar[p.charId])conflicts.add(String(p.charId));
      if (p.charId) byChar[String(p.charId)] = { uid: x.id, player: p.displayName || (p.email || '').split('@')[0] || '' }; });
    const out = [], seen = new Set();
    (camp.characters || []).forEach(r => {
      const id = String(r._id || (r._ref && r._ref._id) || ''); if (!id || seen.has(id)) return;
      seen.add(id);
      const actor={...r._ref,...r};
      if(conflicts.has(id)||actor.isTeam||actor.henchman||actor.henchmanOf||actor.pendingService||actor.role==='npc'||(actor.reserve??camp.playerReserve?.[byChar[id]?.uid]))return;
      const who = byChar[id] || { uid: camp.ownerUid || null, player: 'GM' };
      if (!who.uid) return;
      out.push({ charId: id, name: r.characterName || r.name || (r._ref && r._ref.name) || 'Unnamed', cls: r.characterClass || r.class || '', level: r.level || '', uid: who.uid, player: who.player });
    });
    Object.keys(byChar).forEach(id => {
      if (seen.has(id)||conflicts.has(id)||camp.playerReserve?.[byChar[id].uid]) return;
      ps.forEach(x => { if (String((x.data() || {}).charId) === id){ const p = x.data(); const sn = p.charSnapshot || {};
        if(sn.actorType==="npc"||sn.isTeam||sn.henchmanOf||sn.henchman||sn.pendingService||sn.reserve)return;
        out.push({ charId: id, name: sn.characterName || sn.name || 'Unnamed', cls: sn.characterClass || '', level: sn.level || '', uid: x.id, player: byChar[id].player }); } });
    });
    return out;
  }

  async function invitations(campId, partyId){
    const { d } = need();
    const qs = await partyRef(d, campId, partyId).collection('invites').get();
    const out = []; qs.forEach(x => out.push(Object.assign({ charId: x.id }, x.data()))); return out;
  }

  // The leader clears ready / wait when the party sets off.
  async function clearReady(campId, partyId, charId){
    const { d } = need();
    await cardRef(d, campId, partyId, charId).update({ ready: false, wait: false });
  }

  // The campaign's owner or a platform GM: they may switch to the GM map tools.
  // the signed-in player's own record in a campaign: whether he is a member, and the character he joined with
  async function myPlayer(campId){
    const { d, uid } = need();
    const x = await d.collection('campaigns').doc(campId).collection('players').doc(uid).get();
    if (!exists(x)) return { member: false, charId: null };
    const p = x.data() || {};
    return { member: true, charId: p.charId != null && p.charId !== '' ? String(p.charId) : null,
      pending: p.pending && p.pending.charId != null ? String(p.pending.charId) : null, declined: p.declined && p.declined.charId != null ? String(p.declined.charId) : null };
  }
  async function joinWith(campId, charId, listKey){
    const { d, uid } = need();
    await d.collection('campaigns').doc(campId).collection('players').doc(uid).set({ charId, listKey, charUpdated: new Date().toISOString() }, { merge: true });
  }
  // ask the GM to approve a character that was not rolled for this campaign; nothing changes until he does
  async function requestJoin(campId, charId, listKey, info){
    const { d, uid } = need();
    const F = firebase.firestore.FieldValue;
    await d.collection('campaigns').doc(campId).collection('players').doc(uid).set({ pending: { charId, listKey: listKey || '', name: (info && info.name) || '', sub: (info && info.sub) || '', at: new Date().toISOString() }, declined: F.delete() }, { merge: true });
  }
  async function withdrawJoin(campId){
    const { d, uid } = need();
    await d.collection('campaigns').doc(campId).collection('players').doc(uid).set({ pending: firebase.firestore.FieldValue.delete() }, { merge: true });
  }
  async function isCampaignGM(campId){
    const { d, uid } = need();
    const [c, g] = await Promise.all([d.collection('campaigns').doc(campId).get(), d.collection('gms').doc(uid).get()]);
    return (exists(c) && c.data().ownerUid === uid) || exists(g);
  }

  async function rescueRule(campId, enabled){
    if(!campId || !await ready()) throw Error('Campaign unavailable');
    const {d}=need();
    const ref=d.collection('campaigns').doc(campId).collection('osricRules').doc('rescue');
    if(enabled!==undefined){
      if(typeof enabled!=='boolean'||!await isCampaignGM(campId))throw Error('GM required');
      await ref.set({enabled});
    }
    // A stale offline opt-in must never trigger a rescue.
    const snap=await ref.get({source:'server'});
    if(snap.metadata?.hasPendingWrites)throw Error('Rule change pending');
    return exists(snap)&&snap.data().enabled===true;
  }

  async function load(campId, partyId){
    const { d } = need();
    const [p, cs] = await Promise.all([partyRef(d, campId, partyId).get(), partyRef(d, campId, partyId).collection('cards').get()]);
    if (!exists(p)) return null;
    const cards = {};
    cs.forEach(x => { cards[x.id] = x.data(); });
    return { id: partyId, party: p.data(), cards };
  }

  function watch(campId, partyId, cb){
    const { d } = need();
    let party = null, cards = {}, gone = false;
    const channel = globalThis.GHPartyEffects?.watch(d, partyRef(d,campId,partyId), me, () => emit(), campId);
    const emit = () => cb({ id: partyId, party, cards:channel?channel.decorate(cards):cards, gone });
    const u1 = partyRef(d, campId, partyId).onSnapshot(s => { gone = !exists(s); party = gone ? null : s.data(); channel?.update(party); emit(); });
    const u2 = partyRef(d, campId, partyId).collection('cards').onSnapshot(qs => {
      cards = {}; qs.forEach(x => { cards[x.id] = x.data(); }); emit();
    });
    return () => { channel?.stop(); u1(); u2(); };
  }

  async function invitesFor(campId, charIds){
    const { d, uid } = need();
    const ids = (charIds || []).map(String);
    const parties = await d.collection('campaigns').doc(campId).collection('parties').get();
    const out = [];
    const jobs = [];
    parties.forEach(p => ids.forEach(id => jobs.push(inviteRef(d, campId, p.id, id).get().then(s => {
      if (exists(s) && s.data().uid === uid) out.push(Object.assign({ partyId: p.id, charId: id }, s.data()));
    }))));
    await Promise.all(jobs);
    return out;
  }

  // ── writes ──
  function cardData(card, uid){
    const keep = ['name', 'race', 'cls', 'level', 'hp', 'hpMax', 'ac', 'move', 'flight', 'followers', 'status', 'player', 'ready', 'wait', 'seen', 'sheet'];
    const out = { uid };
    keep.forEach(k => { if (card && card[k] !== undefined) out[k] = card[k]; });
    return out;
  }

  async function form(campId, charId, opts = {}){
    const { d, uid } = need();
    const id = String(charId);
    const ref = d.collection('campaigns').doc(campId).collection('parties').doc();
    const doc = { documentType: 'party', campaignId: campId, leader: id, roster: [id], members: { [id]: uid }, clock: { abs: Number(opts.clockAbs) || 0 } };
    if (opts.at) doc.at = opts.at;
    const b = d.batch();
    b.set(ref, doc);
    b.set(seatRef(d, campId, id), { partyId: ref.id, uid });
    b.set(cardRef(d, campId, ref.id, id), cardData(opts.card, uid));
    await b.commit();
    return ref.id;
  }

  async function invite(campId, partyId, charId, playerUid, name){
    const { d, uid } = need();
    const data = { by: uid, uid: String(playerUid) };
    if (name) data.name = String(name);
    await inviteRef(d, campId, partyId, charId).set(data);
  }

  async function decline(campId, partyId, charId){
    const { d } = need();
    await inviteRef(d, campId, partyId, charId).delete();
  }

  async function join(campId, partyId, charId, opts = {}){
    const { d, uid } = need();
    const id = String(charId), pRef = partyRef(d, campId, partyId);
    return d.runTransaction(async t => {
      const s = await t.get(pRef);
      if (!exists(s)) throw new Error('party: gone');
      const p = s.data();
      if (travelling(p)) throw new Error('party: travelling');
      if (p.members && p.members[id]) return p;
      const abs = laterAbs(p.clock && p.clock.abs, Number(opts.clockAbs));
      const next = { roster: (p.roster || []).concat([id]), members: Object.assign({}, p.members, { [id]: uid }) };
      if (abs !== (p.clock && p.clock.abs)) next.clock = Object.assign({}, p.clock, { abs });
      t.update(pRef, next);
      t.set(seatRef(d, campId, id), { partyId, uid });
      t.set(cardRef(d, campId, partyId, id), cardData(opts.card, uid));
      t.delete(inviteRef(d, campId, partyId, id));
      return Object.assign({}, p, next);
    });
  }

  async function leave(campId, partyId, charId){
    const { d } = need();
    const id = String(charId), pRef = partyRef(d, campId, partyId);
    const pre = await pRef.get();
    const last = exists(pre) && (pre.data().roster || []).length === 1;
    const leftovers = last ? (await pRef.collection('invites').get()).docs.map(x => x.ref) : [];
    return d.runTransaction(async t => {
      const s = await t.get(pRef);
      if (!exists(s)) return null;
      const p = s.data();
      if (travelling(p)) throw new Error('party: travelling');
      const rest = without(p, id);
      if (!rest.roster.length) t.delete(pRef);
      else t.update(pRef, rest);
      t.delete(seatRef(d, campId, id));
      t.delete(cardRef(d, campId, partyId, id));
      t.delete(pRef.collection('effects').doc(id));
      if (!rest.roster.length) leftovers.forEach(r => t.delete(r));
      return rest.roster.length ? rest : null;
    });
  }

  async function passLead(campId, partyId, charId){
    const { d } = need();
    await partyRef(d, campId, partyId).update({ leader: String(charId) });
  }

  async function setCard(campId, partyId, charId, card, ownerUid){
    const { d, uid } = need();
    const ref = cardRef(d, campId, partyId, charId);
    let owner = ownerUid;
    if (!owner){ const s = await ref.get(); owner = exists(s) && s.data().uid ? s.data().uid : uid; }
    await ref.set(cardData(card, owner), { merge: true });
  }

  // Ready to go, or asking the party to wait (one clears the other).
  async function setReady(campId, partyId, charId, ready, wait){
    const { d } = need();
    await cardRef(d, campId, partyId, charId).update({ ready: !!ready, wait: !!wait, seen: Date.now() });
  }

  async function touch(campId, partyId, charId){
    const { d } = need();
    await cardRef(d, campId, partyId, charId).update({ seen: Date.now() });
  }

  // kind 'note' for the journal, 'chat' for party chat; abs is the party's date when it happened.
  async function say(campId, partyId, charId, name, text, kind, abs){
    const { d, uid } = need();
    const t = String(text || '').trim().slice(0, 500);
    if (!t) return null;
    const entry = { kind: kind === 'chat' ? 'chat' : 'note', uid, charId: String(charId), name: String(name || ''), text: t, ts: Date.now() };
    if (Number.isFinite(abs)) entry.abs = abs;
    const ref = await partyRef(d, campId, partyId).collection('log').add(entry);
    return ref.id;
  }

  function watchLog(campId, partyId, cb, limit = 200){
    const { d } = need();
    return partyRef(d, campId, partyId).collection('log').orderBy('ts').limitToLast(limit).onSnapshot(qs => {
      const out = []; qs.forEach(x => out.push(Object.assign({ id: x.id }, x.data()))); cb(out);
    });
  }

  function watchParties(campId, cb){
    const { d } = need();
    return d.collection('campaigns').doc(campId).collection('parties').onSnapshot(qs => {
      const out = []; qs.forEach(x => out.push(Object.assign({ id: x.id }, x.data()))); cb(out);
    });
  }

  // Leader only: where the party is, its date (forward only) and the journey (null when none).
  async function move(campId, partyId, change = {}){
    const { d } = need();
    const pRef = partyRef(d, campId, partyId);
    const next = {};
    if (change.at !== undefined) next.at = change.at;
    if (change.journey !== undefined) next.journey = change.journey;
    if (change.plan !== undefined) next.plan = change.plan;
    if (change.rested !== undefined) next.rested = Number(change.rested);
    if (change.clockAbs !== undefined) next['clock.abs'] = Number(change.clockAbs);
    if (change.checks !== undefined) next['clock.checks'] = change.checks;
    if (Object.keys(next).length) await pRef.update(next);
  }

  return {
    useDb, me, ready, effectDatabase:db, AWAY_MS,
    pace, milesPerDay, without, laterAbs, isLeader, travelling, isAway, followerRows,
    fromAbs, dayText, dateText, partOfDay,
    seatOf, campaignOf, isCampaignGM, rescueRule, myPlayer, joinWith, requestJoin, withdrawJoin, roster, invitations, clearReady, load, watch, watchLog, watchParties, invitesFor,
    form, invite, decline, join, leave, passLead, setCard, setReady, touch, say, move,
  };
})();

if (typeof window !== 'undefined') window.ADNDParty = ADNDParty;
if (typeof module !== 'undefined' && module.exports) module.exports = ADNDParty;
