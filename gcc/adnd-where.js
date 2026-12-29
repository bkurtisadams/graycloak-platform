// adnd-where.js v0.2.0 - 2026-12-09
// v0.2.0: a world record carries the 3-mile subhex the character stands on (sub: "Q,R"), when the map knows it.
// Where an AD&D game character is: one record per campaign and character, read and written by the game
// (adnd-game.html) and the world map (greyhawk-map.html), so Enter World and the map agree.
//   gcc-loc-<campaign>-<charId>  { kind:'scene', scene, fx, fy, level, t }   in Hommlet, the moathouse, the abbey…
//                                { kind:'world', col, row, hex, sub, t }         outdoors on the world map
// The campaign comes from ?campaign= (remembered for later pages); with none known the record is filed under 'none'.
// Older saves are carried over once: the game's gcc-where-/gcc-scenepos- keys, then a 'none' record.
const ADNDWhere = (function () {
  'use strict';
  const CAMP_KEY = 'gcc-adnd-camp';
  const key = (cp, id) => 'gcc-loc-' + (cp || 'none') + '-' + id;
  const read = k => { try { const v = JSON.parse((globalThis.GHSave||localStorage).getItem(k) || 'null'); return v && v.kind ? v : null; } catch (e) { return null; } };
  function initialCampaign() {
    let c = null;
    try {
      c = new URLSearchParams(location.search).get('campaign');
      if (c) localStorage.setItem(CAMP_KEY, c); else if(c===null)c = localStorage.getItem(CAMP_KEY);
    } catch (e) {}
    return c || null;
  }
  // Pin this navigation. Another tab may select a different campaign or PC.
  const campaign = initialCampaign();
  const camp = () => campaign;
  const query = new URLSearchParams(location.search);
  let pc = query.get('pc');
  if (!query.has('pc')) try { pc = localStorage.getItem('gcc-active-char'); } catch (_) {}
  function link(path, id=pc){
    const url = new URL(path, location.href);
    url.searchParams.set('pc', id || '');
    url.searchParams.set('campaign', campaign || '');
    if(query.get('personal')==='1'&&id&&String(id)===String(pc))url.searchParams.set('personal','1');
    return url.pathname + url.search + url.hash;
  }
  function scoped(base,id=pc){
    return id ? base + ':' + (campaign || 'none') + ':' + id : base;
  }
  function clockKey(id){
    const old='gcc-clock-'+id, k=campaign ? scoped('gcc-clock',id) : old;
    if(k!==old)try{
      const v=localStorage.getItem(old);
      if(v && !localStorage.getItem(k) && !localStorage.getItem(old+'-migrated')){
        localStorage.setItem(k,v);localStorage.setItem(old+'-migrated',campaign);
      }
    }catch(_){}
    return k;
  }
  function write(cp, id, r) {
    r.t = Date.now();
    try { (globalThis.GHSave||localStorage).setItem(key(cp, id), JSON.stringify(r)); } catch (e) {}
    return r;
  }
  function get(id, cp) {
    if (id == null) return null;
    id = String(id); if (cp === undefined) cp = camp();
    let r = read(key(cp, id));
    if (r) return r;
    if (cp) { r = read(key(null, id)); if (r) return write(cp, id, r); }
    let w = null; try { w = localStorage.getItem('gcc-where-' + id); } catch (e) {}
    if (w) {
      const p = read2('gcc-scenepos-' + w + '-' + id);
      return write(cp, id, Object.assign({ kind: 'scene', scene: w }, p ? { fx: p.fx, fy: p.fy, level: p.level || 0 } : {}));
    }
    return null;
  }
  function read2(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  // Only the verified leader's travel view moves this device's assembled party.
  const manifestKey=()=>JSON.stringify(['osric-travel',campaign,pc]);
  function setCompany(uid,ids){
    sessionStorage.setItem(manifestKey(),JSON.stringify({uid,ids}));
  }
  function company(id){
    if(query.get('personal')!=='1'||String(pc)!==String(id))return [];
    const group=JSON.parse(sessionStorage.getItem(manifestKey())||'null');
    const uid=typeof GCCAuth!=='undefined'&&GCCAuth.getUser()?.uid;
    return uid&&group?.uid===uid&&group.ids[0]===String(pc)?group.ids.slice(1):[];
  }
  function writeLocation(cp,id,record){
    const saved=write(cp,id,record);
    if(cp===campaign)for(const member of company(id))write(cp,member,{...record});
    return saved;
  }
  function setScene(id, scene, pos, cp, entrance) {
    if (id == null) return null;
    const campaignId=cp === undefined ? camp() : cp;
    const last=read(key(campaignId,id));
    const origin=entrance || (last?.kind==='scene' && last.scene===scene && last.entrance);
    return writeLocation(campaignId, String(id), Object.assign({ kind: 'scene', scene }, origin ? {entrance:origin} : {}, pos ? { ...(scene==='dungeon' && pos.site ? {site:pos.site}:{}), fx: pos.fx, fy: pos.fy, level: pos.level || 0 } : {}));
  }
  function setWorld(id, col, row, hex, cp, sub) {
    if (id == null) return null;
    const r = { kind: 'world', col: col == null ? null : col, row: row == null ? null : row, hex: hex || null };
    if (sub) r.sub = String(sub);
    return writeLocation(cp === undefined ? camp() : cp, String(id), r);
  }
  // Only hand off after the canonical location was actually persisted.
  function saved(id,record){
    return JSON.stringify(read(key(campaign,id)))===JSON.stringify(record);
  }
  function arrive(id,scene,entrance){
    if(!id||!scene||!saved(id,setScene(id,scene,null,undefined,entrance)))return false;
    try{
      localStorage.removeItem('gcc-scenepos-'+scene+'-'+id);
      localStorage.setItem('gcc-where-'+id,scene);
      localStorage.setItem('gcc-active-char',id);
    }catch{}
    window.GCCSidebar?.handoff('scene');
    return true;
  }
  return { setCompany, company, arrive, saved, pc, link, scoped, clockKey, camp, get, setScene, setWorld, key };
})();
