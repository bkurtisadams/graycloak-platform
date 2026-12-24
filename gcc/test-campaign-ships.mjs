// Run with node --test gcc/test-campaign-ships.mjs. No credentials required.
import test from 'node:test';
import assert from 'node:assert/strict';
import './gcc-campaign-ships.js';
const {repository,writer}=globalThis.GCCFleet;
function fixture(){
  const rows=new Map();
  const ref=path=>({
    path,doc:id=>ref(path+'/'+id),collection:id=>ref(path+'/'+id),
    get:async()=>path.split('/').length%2===0?
      {exists:rows.has(path),data:()=>rows.get(path)}:({docs:[...rows].filter(([k])=>k.startsWith(path+'/') && !k.slice(path.length+1).includes('/'))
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
test('private boarding HP survives archiving and cannot heal from stale roster data',async()=>{
  const {repo}=fixture(),store=repo(),data=vessel();
  const {recordHealth,deckProfile}=GCCFleet;
  const roster={charId:'val',hp:22};
  recordHealth(data,[{id:'val',name:'Val',hp:16},{id:'kris',name:'Kris',hp:48}]);
  data.voyage=null;
  await store.write(data);
  const ship=await store.read('ship1');
  assert.equal(deckProfile(ship,roster).hp,16);
  assert.equal(deckProfile(ship,{...roster,hp:12}).hp,12);
  assert.equal(deckProfile(ship,{charId:'kris'}).hp,48);
  assert.equal(roster.hp,22);
  assert.equal(deckProfile(vessel(),roster).hp,22);
  assert.ok(!JSON.stringify(await store.list()).includes('deckHealth'));
  recordHealth(ship,[{id:'val',name:'Val',hp:0}]);
  assert.equal(deckProfile(ship,roster).hp,0);
  assert.equal(ship.deckHealth.length,2);
});
test('mixed server revisions retry without a transaction and reject persistent mismatches',async()=>{
  let reads=0;
  const ref=path=>({
    doc:id=>ref(path+'/'+id),collection:id=>ref(path+'/'+id),
    async get(options){
      assert.equal(options.source,'server');
      const priv=path.endsWith('/private/current');
      if(priv)reads++;
      const data=priv?{revision:reads===1?1:2,payload:JSON.stringify({asset:vessel().asset})}:
        {revision:2,version:1,shipId:'ship1',campaignId:'a',ownerIds:['val']};
      return {exists:true,data:()=>data};
    }
  });
  const store=repository({collection:ref},'a','gm',()=>1,()=>true);
  assert.equal((await store.read('ship1')).revision,2);
  assert.equal(reads,2);
});

test('a private report commits with the ship, excluding unrelated account grants and checkpoint data',async()=>{
  const {repo,rows}=fixture(),db=repo();
  const s={...vessel(),operators:{one:'val'},journalReaders:{two:'kris',three:'outsider'}};
  s.revision=await db.write(s);
  const route='Leukish → Dyvers';
  const report={id:'trip1',ship:'Surprise',route,dividends:{val:36625,kris:36625},log:[{date:'7 Wealsun',events:['Arrived']}]};
  Object.assign(s,{voyage:null,lastReport:{id:report.id,route},pendingJournal:report});
  s.revision=await db.write(s);
  const prefix='campaigns/a/ships/ship1',published=rows.get(prefix+'/reports/trip1');
  assert.deepEqual(published.recipients,{one:'val',two:'kris'});
  assert.deepEqual(JSON.parse(published.payload),report);
  assert.deepEqual(published.dividends,{val:36625,kris:36625});
  assert.equal(published.revision,s.revision);
  assert.ok(!JSON.stringify(rows.get(prefix)).includes('Leukish'));
  assert.equal((await db.read('ship1')).pendingJournal,undefined);
  s.revision=await db.write(s);
  assert.equal(rows.get(prefix+'/reports/trip1').revision,2);
  s.pendingJournal={...report,id:'trip2'};
  s.lastReport={id:'trip2'};
  await assert.rejects(db.write({...s,revision:1}),{code:'ship-conflict'});
  assert.equal(rows.has(prefix+'/reports/trip2'),false);
  s.revision=await db.write(s);
  assert.ok(rows.has(prefix+'/reports/trip2'));
  assert.deepEqual(JSON.parse(rows.get(prefix+'/reports/trip1').payload),report);
});
test('existing operator-only records publish to the original owner accounts',async()=>{
  const {repo,rows}=fixture(),db=repo();
  const s={...vessel(),operators:{a:'kris',b:'val'}};
  s.revision=await db.write(s);
  const next={...s,voyage:null,lastReport:{id:'r'},pendingJournal:{id:'r'}};
  await db.write(next);
  assert.deepEqual(rows.get('campaigns/a/ships/ship1/reports/r').recipients,s.operators);
  assert.deepEqual(rows.get('campaigns/a/ships/ship1/reports/r').dividends,{});
});

import vm from 'node:vm';
import {readFileSync} from 'node:fs';
test('owner journal credits only the active purse and retries use the existing receipt',async()=>{
  const pc={_id:'val',wealthGP:'4',wealthCP:1,items:[{coins:{gp:111}}]};
  let local=JSON.stringify([pc,{_id:'kris'}]),click;
  const item='users/one/lists/gcc-add1e-chars/items/val',ship='campaigns/a/ships/ship1';
  const report=ship+'/reports/trip1',receipt=ship+'/dividendAccounts/val/claims/trip1';
  const data=new Map([[item,{json:JSON.stringify(pc)}],[report,{dividends:{val:36625,kris:36625},recipients:{one:'val'}}]]);
  const listeners=new Map();
  const ref=path=>({path,collection:k=>ref(path+'/'+k),doc:k=>ref(path+'/'+k),where(){return this;},
    onSnapshot(_,fn){listeners.set(path,fn);return ()=>listeners.delete(path);}});
  const db={collection:ref,runTransaction:async fn=>fn({
    get:r=>({exists:data.has(r.path),data:()=>data.get(r.path)}),
    update:(r,v)=>data.set(r.path,v),set:(r,v)=>data.set(r.path,v)
  })};
  const firestore=Object.assign(()=>db,{FieldPath:class{},FieldValue:{serverTimestamp:()=>42}});
  const context={firebase:{firestore},CUR:{...pc},confirm:()=>true,dispatchEvent(){},CustomEvent:class{},
    localStorage:{getItem:()=>local,setItem:(_,v)=>{local=v;}},
    ADNDParty:{me:()=>'one',ready:()=>true,isCampaignGM:()=>false},GCCSession:{campaign:()=>'a',active:()=>'val'}};
  vm.runInNewContext(readFileSync(new URL('./gcc-voyage-journal.js',import.meta.url),'utf8'),context);
  const box=context.GCCVoyageJournal.mount({tab:{dataset:{},style:{},setAttribute(){}},refresh(){},notice(){},
    main:{querySelector(){},addEventListener:(_,fn)=>{click=fn;}}});
  box.sync();
  await new Promise(resolve=>setImmediate(resolve));
  function send(path,snap){listeners.get(path)({metadata:{},...snap});}
  send('campaigns/a/players/one',{data:()=>({charId:'val'})});
  send('campaigns/a/ships',{docs:[{id:'ship1',ref:ref(ship),data:()=>({ownerIds:['val','kris'],journalReaders:{one:'val'}})}]});
  send(ship+'/reportReads/one',{data:()=>({})});
  send(ship+'/dividendAccounts/val/claims',{docs:[]});
  send(ship+'/reports',{docs:['trip1','legacy'].map(id=>({id,ref:ref(ship+'/reports/'+id),
    data:()=>({...data.get(ship+'/reports/'+id),createdAt:{toMillis:()=>1},payload:'{"ship":"Surprise"}'})}))});
  assert.equal(box.html().match(/Collect to purse/g).length,1);
  const collect=()=>click({target:{closest:()=>({dataset:{collect:'ship1/trip1'}})}});
  await collect();
  await collect(); // Second click before the receipt listener catches up.
  assert.equal(data.get(receipt).amountCp,36625);
  const paid=JSON.parse(data.get(item).json);
  assert.equal(paid.wealthGP,370);
  assert.equal(paid.wealthCP,26);
  assert.equal(paid.items[0].coins.gp,111);
  assert.equal(context.CUR._dividendVersion,1);
  assert.deepEqual(JSON.parse(local),[paid,{_id:'kris'}]);
  assert.match(box.html(),/Already collected/);
  box.stop();
});
