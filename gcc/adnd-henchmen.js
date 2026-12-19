// adnd-henchmen.js v0.1.0 — 2026-12-07
// Campaign henchmen for the AD&D/OSRIC game (Firestore rules v30).
//   campaigns/{c}/henchmen/{charId}  { of: master PC id, uid: the master's player, name, sheet: full character sheet, rev, updatedAt, by }
// The GM marks a roster character as a PC's henchman on the campaign page, which publishes its full sheet here.
// The master's game takes the henchman into his company and writes back the sheet after play; the GM's campaign page
// pulls the newer copy into his own character list.

const ADNDHenchmen = (function(){
  'use strict';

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
    if (!d) throw new Error('henchmen: no database');
    if (!uid) throw new Error('henchmen: not signed in');
    return { d, uid };
  }
  const col = (d, c) => d.collection('campaigns').doc(c).collection('henchmen');
  const exists = s => !!(s && (typeof s.exists === 'function' ? s.exists() : s.exists));

  // The parts of a character sheet the game plays from; portraits and other large fields stay home.
  const DROP = ['portrait', 'portraitData', '_image'];
  function sheetOf(ch){
    const out = JSON.parse(JSON.stringify(ch || {}));
    DROP.forEach(k => { delete out[k]; });
    return out;
  }

  // 'Fighter/Magic-User' → ['fighter', 'magic-user'] (the game's class ids).
  function classesOf(ch){
    return String((ch && ch.characterClass) || 'fighter').split('/').map(x => x.trim().toLowerCase().replace(/\s+/g, '-')).filter(Boolean);
  }

  // Whose player a PC is: the player the campaign assigned it to, else the campaign's GM.
  async function playerOf(campId, charId){
    const { d } = need();
    const [c, ps] = await Promise.all([d.collection('campaigns').doc(campId).get(), d.collection('campaigns').doc(campId).collection('players').where('charId', '==', String(charId)).get()]);
    let uid = null; ps.forEach(x => {
      if(uid&&uid!==x.id)throw Error('Multiple players assigned. Check relationships.');
      uid=x.id;
    });
    return uid || (exists(c) ? c.data().ownerUid || null : null);
  }

  // GM: publish (or refresh) a henchman's sheet for the PC it serves.
  async function hasPlayer(campId,id){
    const {d}=need();
    const result=await d.collection('campaigns').doc(campId).collection('players').where('charId','==',String(id)).get();
    let found=false;result.forEach(()=>{found=true});return found;
  }
  async function publish(campId, ch, masterId){
    const { d, uid } = need();
    const id = String(ch._id);
    const ref = col(d, campId).doc(id);
    const [cur, puid] = await Promise.all([ref.get(), playerOf(campId, masterId)]);
    const rev = (exists(cur) ? Number(cur.data().rev) || 0 : 0) + 1;
    await ref.set({ of: String(masterId), uid: puid || uid, name: ch.characterName || ch.name || 'Henchman', sheet: sheetOf(ch), rev, updatedAt: Date.now(), by: uid });
    return rev;
  }

  async function unpublish(campId, charId){
    const { d } = need();
    await col(d, campId).doc(String(charId)).delete();
  }

  async function get(campId, charId){
    const { d } = need();
    const s = await col(d, campId).doc(String(charId)).get();
    return exists(s) ? Object.assign({ id: s.id }, s.data()) : null;
  }

  async function forMaster(campId, masterId){
    const { d } = need();
    const qs = await col(d, campId).where('of', '==', String(masterId)).get();
    const out = []; qs.forEach(x => out.push(Object.assign({ id: x.id }, x.data()))); return out;
  }

  async function all(campId){
    const { d } = need();
    const qs = await col(d, campId).get();
    const out = []; qs.forEach(x => out.push(Object.assign({ id: x.id }, x.data()))); return out;
  }

  // Compare the exact revision before replacing or removing a shared sheet.
  async function replace(camp,id,prior,next){
    const {d}=need(),ref=col(d,camp).doc(String(id));
    return d.runTransaction(async tx=>{
      const snap=await tx.get(ref),live=exists(snap)?snap.data():null;
      if(!!live!==!!prior||live&&['of','rev','updatedAt'].some(k=>live[k]!==prior[k]))
        throw Error('The shared sheet changed. Refresh before trying again.');
      if(next){const data={...next};delete data.id;tx.set(ref,data)}
      else if(live)tx.delete(ref);
    });
  }
  async function transition(camp,id,prior,to,ch){
    const {uid}=need();
    const next=to?{of:String(to),uid:await playerOf(camp,to)||uid,name:ch.characterName||ch.name||'Henchman',
      sheet:sheetOf(ch),rev:(+prior?.rev||0)+1,updatedAt:Date.now(),by:uid}:null;
    await replace(camp,id,prior,next);
    return next;
  }

  // The master's player: write back the sheet after play.
  async function writeBack(campId, charId, ch, rev, master){
    const { d, uid } = need();
    const ref=col(d,campId).doc(String(charId));
    if(master)return d.runTransaction(async tx=>{
      const snap=await tx.get(ref);
      if(!exists(snap)||snap.data().of!==String(master)||Number(snap.data().rev)+1!==Number(rev))
        throw Error('Stale company or sheet revision.');
      tx.update(ref,{sheet:sheetOf(ch),rev:Number(rev),updatedAt:Date.now(),by:uid});
    });
    await ref.update({ sheet: sheetOf(ch), rev: Number(rev), updatedAt: Date.now(), by: uid });
  }

  // Which roster characters are henchmen, from campaign records: { charId: masterId }.
  function henchmenIn(campaigns){
    const out = {};
    (campaigns || []).forEach(c => (c && c.characters || []).forEach(r => { if (r && (r.henchman||r.henchmanOf||r.pendingService) && r._id) out[String(r._id)] = String(r.henchmanOf||'unresolved'); }));
    return out;
  }

  return { replace, transition, useDb, sheetOf, classesOf, playerOf, hasPlayer, publish, unpublish, get, forMaster, all, writeBack, henchmenIn };
})();
if (typeof window !== 'undefined') window.ADNDHenchmen = ADNDHenchmen;
if (typeof module !== 'undefined' && module.exports) module.exports = ADNDHenchmen;
