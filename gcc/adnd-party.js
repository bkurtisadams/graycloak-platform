// adnd-party.js v0.1.0 — 2026-12-07
// AD&D/OSRIC travelling parties (Firestore rules v27).
//   campaigns/{c}/parties/{p}            leader, roster (join order), members {charId: uid}, at, clock {abs}, journey
//   campaigns/{c}/parties/{p}/cards/{id} each member's card: name, hp, move (inches), followers [{name, kind, move, hp}]
//   campaigns/{c}/parties/{p}/invites/{id} the leader's invitation, naming the player who may bring that PC
//   campaigns/{c}/partyMembers/{id}      one seat per PC, so no PC is in two parties
// The leader's browser drives travel; members' pages follow the party document.

const ADNDParty = (function(){
  'use strict';

  const TERRAIN_MILES_PER_FT = { normal: .20, rugged: .15, 'very-rugged': .10 };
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

  const isLeader = (party, uid) => !!(party && party.members && party.members[party.leader] === uid);
  const travelling = party => !!(party && party.journey);

  // ── reads ──
  async function seatOf(campId, charId){
    const { d } = need();
    const s = await seatRef(d, campId, charId).get();
    return exists(s) ? (s.data().partyId || null) : null;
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
    const emit = () => cb({ id: partyId, party, cards, gone });
    const u1 = partyRef(d, campId, partyId).onSnapshot(s => { gone = !exists(s); party = gone ? null : s.data(); emit(); });
    const u2 = partyRef(d, campId, partyId).collection('cards').onSnapshot(qs => {
      cards = {}; qs.forEach(x => { cards[x.id] = x.data(); }); emit();
    });
    return () => { u1(); u2(); };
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
    const keep = ['name', 'race', 'cls', 'level', 'hp', 'hpMax', 'ac', 'move', 'followers', 'status'];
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
    await cardRef(d, campId, partyId, charId).set(cardData(card, ownerUid || uid));
  }

  // Leader only: where the party is, its date (forward only) and the journey (null when none).
  async function move(campId, partyId, change = {}){
    const { d } = need();
    const pRef = partyRef(d, campId, partyId);
    const next = {};
    if (change.at !== undefined) next.at = change.at;
    if (change.journey !== undefined) next.journey = change.journey;
    if (change.clockAbs !== undefined) next.clock = { abs: Number(change.clockAbs) };
    if (Object.keys(next).length) await pRef.update(next);
  }

  return {
    useDb, me,
    pace, milesPerDay, without, laterAbs, isLeader, travelling,
    seatOf, load, watch, invitesFor,
    form, invite, decline, join, leave, passLead, setCard, move,
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = ADNDParty;
