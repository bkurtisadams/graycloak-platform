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

  // An empty offline cache is not a release. Only apply confirmed server snapshots.
  function watchCompany(camp,owner,receive,fail){
    const {d}=need();
    return col(d,camp).where('of','==',String(owner)).onSnapshot({includeMetadataChanges:true},q=>{
      if(q.metadata?.fromCache||q.metadata?.hasPendingWrites)return;
      const docs=[];
      q.forEach(x=>docs.push({...x.data(),id:x.id}));
      receive(docs);
    },fail);
  }
  function reconcile(camp,owner,company,docs,now,recover){
    const yours=m=>m.campaign&&(!m.campaignId||String(m.campaignId)===String(camp));
    const records=new Map(docs.filter(d=>String(d.of)===String(owner)).map(d=>[String(d.id),d]));
    const removed=[],added=[],updated=[];
    const signature=ch=>JSON.stringify(sheetOf(ch));
    const next=[];
    for(const m of company.members||[]){
      if(!yours(m)){next.push(m);continue}
      const id=String(m.id),d=records.get(id);
      records.delete(id);
      if(!d&&m.pendingService){next.push(m);continue}
      const dirty=m.ch&&(!m.sig||m.sig!==signature(m.ch));
      if(!d){
        if(dirty)recover(m);
        removed.push(m);continue;
      }
      if(!d.sheet||(+d.rev||0)<(+m.rev||0)){next.push(m);continue}
      if((+d.rev||0)===(+m.rev||0)&&!m.pendingService){next.push(m);continue}
      const ch={...d.sheet,_id:id};
      if(dirty&&signature(ch)!==signature(m.ch))recover(m);
      const fresh={...m,ch,rev:+d.rev||0,sig:signature(ch),name:ch.characterName||d.name||m.name,classes:classesOf(ch)};
      delete fresh.pendingService;
      next.push(fresh);updated.push(fresh);
    }
    for(const [id,d] of records){
      if(!d.sheet||next.some(m=>String(m.id)===id))continue;
      const ch={...d.sheet,_id:id};
      const m={id,kind:'henchman',campaign:true,campaignId:camp,name:ch.characterName||d.name||'Henchman',
        sex:ch.sex,race:ch.race,classes:classesOf(ch),ch,hiredAbs:now,battles:0,xp:0,rev:+d.rev||0,sig:signature(ch)};
      next.push(m);added.push(m);
    }
    return {members:next,removed,added,updated,changed:!!(removed.length||added.length||updated.length)};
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

  return { watchCompany, reconcile, replace, transition, useDb, sheetOf, classesOf, playerOf, hasPlayer, publish, unpublish, get, forMaster, all, writeBack, henchmenIn };
})();
if (typeof window !== 'undefined') window.ADNDHenchmen = ADNDHenchmen;
if (typeof module !== 'undefined' && module.exports) module.exports = ADNDHenchmen;
