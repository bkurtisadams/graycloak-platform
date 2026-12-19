const assert=require('node:assert/strict');
const {inspect,apply,eligible,role}=require('../adnd-campaign-actors.js');
const party=require('../adnd-party.js');
const val={_id:'v',name:'Val',role:'pc'},ous={_id:'o',name:'Ousseawin',role:'pc',henchman:true,extra:'keep'};
const camp={id:'A',characters:[val,ous]};
const players=[{charId:'v',uid:'owner'},{charId:'k',uid:'other',charSnapshot:{characterName:'Kris'}}];
const docs=[{id:'o',of:'v',uid:'owner'}];
const companies=[{owner:'v',members:[{campaignId:'A',kind:'henchman',id:'o',linked:true}]}];
const input={camp,players,docs,companies};
const before=JSON.stringify(input),plan=inspect(input);
assert.equal(plan.issues.length,0);
assert.equal(plan.fixes.length,2);
const characters=apply(camp.characters,plan.fixes);
assert.equal(characters[1].extra,'keep');
assert.equal(characters[1].henchmanOf,'v');
assert.equal(characters[1].role,'npc');
assert.equal(characters[2].name,'Kris');
assert.equal(inspect({...input,camp:{...camp,characters}}).fixes.length,0);
assert.equal(JSON.stringify(input),before);
assert.equal(role(ous),'npc');
assert(!eligible(ous));
assert(eligible(val));
for(const variant of [
  {docs:[{id:'o',of:'k'}]},
  {docs:[{id:'o',of:'o'}],companies:[]},
  {docs:[],companies:[]},
  {players:[...players,{charId:'o',uid:'third'}]},
  {players:[...players,{charId:'v',uid:'third'}]},
  {docs:[{id:'o',of:'v',sheet:{_id:'unknown'}}]},
  {camp:{...camp,characters:[{...val,role:'npc'},ous]}}
]){
  const report=inspect({...input,...variant});
  assert(report.issues.some(i=>i.key==='o'));
  assert(!report.fixes.some(f=>f.key==='o'));
}
assert(!inspect({...input,camp:{...camp,deletedCharacters:[{_id:'k'}]}}).fixes.some(f=>f.key==='k'));
const invitePlayers=[...players,{uid:'reserve',charId:'off'},{uid:'otherNPC',charId:'pet',charSnapshot:{actorType:'npc'}},
  {uid:'inactive',charId:'standby'},{uid:'override',charId:'back'}];
const ref={collection:()=>({get:async()=>({forEach:fn=>invitePlayers.forEach(p=>fn({id:p.uid,data:()=>p}))})}),
  get:async()=>({exists:true,data:()=>({characters:[...characters,{_id:'n',role:'npc'},{_id:'off'},{_id:'back',reserve:false}],playerReserve:{reserve:true,inactive:true,override:true},ownerUid:'gm'})})};
party.useDb({collection:()=>({doc:()=>ref})},'gm');
party.roster('A').then(rows=>{
  assert.deepEqual(rows.map(x=>x.charId),['v','k','back']);
  console.log('Campaign classification, safe repair, conflicts and independent invitations passed');
});
const vm=require('node:vm'), fs=require('node:fs');
let shared;
const db={collection:()=>({doc:()=>({set:async value=>{shared=value}})})};
const invites=vm.runInNewContext(fs.readFileSync(require.resolve('../gcc-invite.js'),'utf8')+';GCCInvite',{
  firebase:{firestore:()=>db},GCCAuth:{getUser:()=>({uid:'gm'})},console,
  localStorage:{getItem:()=>JSON.stringify([{_id:'o',characterName:'Ousseawin'}])}
});
invites.pushSharedData('A',{system:'add1e',characters:[
  {...characters[1],storageKey:'gcc-add1e-chars'},
  {_id:'other',name:'Ousseawin',storageKey:'gcc-add1e-chars'}
]}).then(()=>{
  assert(!Object.values(shared.characters[0]).includes(undefined));
  assert.equal(shared.characters[0].role,'npc');
  assert.equal(shared.characters[0].henchmanOf,'v');
  assert.equal(shared.characters[1]._id,'other');
  console.log('Shared snapshots preserve roles, employers and separate same-name actors');
});
