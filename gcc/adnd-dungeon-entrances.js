// PT9.1. Private GM placement records, independent of RD2 expedition leases.
// The game scene does not load the world renderer. Work in integer grid units
// equivalent to GCCSubhexData.ownerOf, including its lower-column/row tie break.
window.DungeonEntrances=(()=>{
  'use strict';
  function cell({Q,R}={}){
    if(!Number.isSafeInteger(Q)||!Number.isSafeInteger(R))throw Error('Expected integer subhex coordinates.');
    const x=700+Q,y=1000+2*R+Q;
    if(x>=-6&&x<=1456&&y>=-10&&y<=1940){
      for(let col=Math.max(0,Math.ceil((x-6)/10));col<=Math.min(145,(x+6)/10);col++){
        const dx=x-10*col,offset=y-10*(col%2);
        const row=Math.max(0,Math.ceil((offset-10)/20)),dy=offset-20*row;
        if(Math.abs(dy)>10||3*Math.abs(dx)+Math.abs(dy)>20)continue;
        if(row<=96)return {Q,R,col,row};
        break;
      }
    }
    throw Error('Entrance outside the Greyhawk map.');
  }
  function details(value){
    if(value===undefined)return {};
    const {label,kind,notes}=value||{};
    if(typeof label!=='string'||label.length>60||typeof notes!=='string'||notes.length>1000||
      !['dungeon','cave','ruin','mine','tomb','tower'].includes(kind))throw Error('Invalid entrance details.');
    return {details:{label:label.trim(),kind,notes:notes.trim()}};
  }
  function record(site,rev,location,info){
    return {site,revision:rev,cell:location,...details(info)};
  }
  function read(doc){
    if(!doc.exists)return record(doc.id,0,null);
    const d=doc.data();
    if(d.version!==1||!Number.isSafeInteger(d.revision)||d.revision<1)throw Error('Unsupported entrance record.');
    const c=d.cell===null?null:cell(d.cell);
    if(c&&(c.col!==d.cell.col||c.row!==d.cell.row))throw Error('Inconsistent entrance coordinates.');
    return record(doc.id,d.revision,c,d.details);
  }
  async function context(){
    const campaign=ADNDWhere.camp(),uid=ADNDParty.me();
    if(!campaign||!uid||!await ADNDParty.ready())throw Error('Sign in to a campaign first.');
    const db=firebase.firestore(),root=db.collection('campaigns').doc(campaign);
    return {db,uid,sites:root.collection('randomDungeons'),entries:root.collection('dungeonEntrances')};
  }
  function validSite(site){
    if(typeof site!=='string'||!site.startsWith('site-')||site.length<=5||site.includes('/'))throw Error('Invalid campaign dungeon ID.');
    return site;
  }
  async function get(site){
    const {entries}=await context();
    return read(await entries.doc(validSite(site)).get({source:'server'}));
  }
  async function list(){
    const {entries}=await context();
    return (await entries.get({source:'server'})).docs.map(read);
  }
  function write(tx,ref,uid,location,revision,info){
    if(ADNDParty.me()!==uid||ADNDWhere.camp()!==ref.parent.parent.id)throw Error('Campaign account changed.');
    tx.set(ref,{version:1,revision,cell:location,...details(info),updatedBy:uid,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});
    return record(ref.id,revision,location,info);
  }
  // Called inside the transaction that creates the named dungeon.
  function createIn(tx,siteRef,uid,point){
    const ref=siteRef.parent.parent.collection('dungeonEntrances').doc(siteRef.id);
    return write(tx,ref,uid,cell(point),1,point.details);
  }
  async function change(site,location,expected,info){
    const {db,uid,sites,entries}=await context();
    const ref=entries.doc(validSite(site));
    return db.runTransaction(async tx=>{
      if(!(await tx.get(sites.doc(site))).exists)throw Error('Campaign dungeon not found.');
      const old=read(await tx.get(ref));
      if(old.revision!==expected)throw Error('Entrance changed. Refresh before editing.');
      if(location===null&&!old.cell)return old;
      return write(tx,ref,uid,location,expected+1,info===undefined?old.details:info);
    });
  }
  return {cell,get,list,createIn,
    place:(site,point,expected=0)=>change(site,cell(point),expected,point.details),
    clear:(site,expected)=>change(site,null,expected)};
})();
