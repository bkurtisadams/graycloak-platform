// Run with node --test gcc/test-campaign-ships.mjs. No credentials required.
import test from 'node:test';
import assert from 'node:assert/strict';
import './gcc-campaign-ships.js';
const {repository,writer}=globalThis.GCCFleet;
function fixture(){
  const rows=new Map();
  const ref=path=>({
    path,doc:id=>ref(path+'/'+id),collection:id=>ref(path+'/'+id),
    get:async()=>({docs:[...rows].filter(([k])=>k.startsWith(path+'/') && !k.slice(path.length+1).includes('/'))
      .map(([,value])=>({data:()=>value}))})
  });
  const db={collection:ref,async runTransaction(fn){
    const edits=new Map();
    const result=await fn({
      get:async r=>({exists:rows.has(r.path),data:()=>rows.get(r.path)}),
      set:(r,data)=>edits.set(r.path,structuredClone(data))
    });
    edits.forEach((v,k)=>rows.set(k,v));
    return result;
  }};
  return {rows,repo:(campaign='a',current=()=>true)=>repository(db,campaign,'gm',()=>1,current)};
}
const vessel=()=>({revision:0,ownerIds:['val','kris'],asset:{type:'ship',id:'ship1',name:'Surprise'},
  setup:{capt:'Captain',complement:10},routeLegs:[{from:'Verbobonc',to:'Dyvers'}],
  voyage:{assetId:'ship1',hullCurrent:19,pendingEncounter:{name:'Pirates'},log:['day one']}});
test('registry excludes GM checkpoint, and ship survives a new session',async()=>{
  const {repo}=fixture(),data=vessel();
  data.revision=await repo().write(data);
  assert.deepEqual(await repo().read('ship1'),data);
  assert.deepEqual(await repo().list(),[{version:1,shipId:'ship1',name:'Surprise',card:{port:'Underway',captain:'Captain',vessel:'',speed:'',hull:'Unknown',crew:'10 / 10',status:'Encounter'},ownerIds:['val','kris'],revision:1,campaignId:'a',updatedAt:1}]);
  assert.deepEqual(await repo('b').list(),[]);
  assert.equal(await repo('b').write(vessel()),1);
});
test('duplicates and stale saves leave both records intact',async()=>{
  const store=fixture().repo();
  await store.write(vessel());
  await assert.rejects(store.write(vessel()),{code:'ship-conflict'});
  const old=await store.read('ship1');
  await store.write({...old,ownerIds:[],voyage:null});
  await assert.rejects(store.write(old),{code:'ship-conflict'});
  assert.deepEqual(await store.read('ship1'),{...old,ownerIds:[],revision:2,voyage:null});
});
test('reject mismatched identities, changed account, invalid keys and large payloads',async()=>{
  const {repo}=fixture();
  await assert.rejects(repo().read('a/b'),/Choose/);
  await assert.rejects(repo('a',()=>false).write(vessel()),/changed/);
  await assert.rejects(repo().write({...vessel(),voyage:{assetId:'other'}}),/identity/);
  await assert.rejects(repo().write({...vessel(),note:'é'.repeat(450000)}),/large/);
  assert.deepEqual(await repo().list(),[]);
});
test('refuse a partial checkpoint',async()=>{
  const {repo,rows}=fixture();
  await repo().write(vessel());
  rows.get('campaigns/a/ships/ship1/private/current').revision++;
  await assert.rejects(repo().read('ship1'),/Incomplete/);
});
test('snapshots coalesce, and writes arriving in flight use the new revision',async()=>{
  const calls=[],w=writer({async write(d){
    calls.push(d);
    if(calls.length===1) w.push({value:3});
    return d.revision+1;
  }},5,()=>{});
  const data={value:1};
  w.push(data);data.value=2;w.push(data);data.value=99;
  assert.equal(await w.flush(),true);
  assert.deepEqual(calls,[{value:2,revision:5},{value:3,revision:6}]);
  assert.equal(w.pending,false);
});
test('retry transient failures but never rebase a conflict',async()=>{
  for(const code of ['offline','ship-conflict']){
    let calls=0;
    const w=writer({async write(){if(!calls++) throw Object.assign(Error(code),{code});return 2;}},1,()=>{});
    assert.equal(await w.push(vessel()),false);
    assert.equal(await w.retry(),code==='offline');
    assert.equal(calls,code==='offline'?2:1);
  }
});
test('campaign ownership includes reserve PCs and excludes henchmen and NPCs',()=>{
  const owners=GCCFleet.candidates([{_id:'v',name:'Val',reserve:true},{_ref:{_id:'k',name:'Kris'}},
    {_id:'npc',role:'npc'},{_id:'h',henchmanOf:'v'}],[{charId:'k',name:'Unnamed'},{charId:'npc',name:'Captain'}]);
  assert.deepEqual(owners,[{charId:'k',name:'Kris'},{charId:'v',name:'Val'}]);
});
test('sheet projects condition and status without exposing encounter details',()=>{
  const d=vessel();
  d.voyage.hullMax=21;
  d.voyage.crewRequired=10;
  d.voyage.crewAboard=8;
  const card=GCCFleet.card(d);
  assert.equal(card.hull,'19 / 21');
  assert.equal(card.crew,'8 / 10');
  assert.equal(card.status,'Encounter');
  assert.doesNotMatch(JSON.stringify(card),/Pirates|day one|log|ownerIds/);
  d.voyage.shipSank=true;
  assert.equal(GCCFleet.card(d).status,'Lost');
});
test('fresh merchant ship starts in Verbobonc without an inherited itinerary',async()=>{
  const mod=await import('./gcc-seafaring.js'); if(mod.default) globalThis.GCCSeafaring=mod.default;
  await import('./adnd-ships.js');
  const d=GCCShips.fresh('asset_surprise','Surprise','merchantman','Verbobonc','Captain',10,['val','kris']);
  assert.equal(d.voyage,null);
  assert.deepEqual(d.routeLegs,[]);
  assert.equal(d.asset.linkedVentureId,'venture_surprise');
  assert.equal(GCCFleet.card(d).port,'Verbobonc');
  assert.equal(GCCFleet.card(d).hull,'34 / 34');
  const db=fixture().repo();
  await db.write(d);
  assert.deepEqual((await db.read(d.asset.id)).ownerIds,['val','kris']);
});
