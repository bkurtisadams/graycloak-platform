// Mock the Firestore compat transaction boundary, without a live account.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(__dirname+'/../adnd-compendium.js','utf8');
const docs=new Map();
function ref(path=''){
  return {path,collection:k=>ref(path+'/'+k),doc:k=>ref(path+'/'+k),
    get:async()=>({docs:[...docs].filter(([k])=>k.startsWith(path+'/')).map(([k,v])=>({id:k.split('/').pop(),data:()=>structuredClone(v)}))})};
}
const db={...ref(),runTransaction:fn=>fn({
 get:async r=>({exists:docs.has(r.path),data:()=>docs.get(r.path)}),
 set:(r,v)=>docs.set(r.path,structuredClone(v)),delete:r=>docs.delete(r.path)
})};
const firebase={firestore:()=>db},window={firebase};
let uid='a',camp='one';
vm.runInNewContext(source.replace('return {mount,catalog,make,','return {scope,copy,mount,catalog,make,'),
 {window,firebase,GCCSession:{campaign:()=>camp},GCCAuth:{getUser:()=>({uid})}});
const {scope,repository,copy}=window.GCCCompendium;
(async()=>{
 const store=repository(scope());
 const original={_id:'actor-item',name:'Wand',itemRules:{until:999,combat:{charges:3}}};
 const first={id:'x',rev:1,row:copy(original),folder:'Vault'};
 await store.write('x',0,first);
 assert.equal(first.row._id,undefined);assert.equal(first.row.itemRules.until,undefined);
 assert.equal(original.itemRules.until,999);
 const creatures=repository(window.GCCCompendium.creatureScope());
 assert.equal((await creatures.list()).length,0);
 await creatures.write('x',0,{id:'x',rev:1,block:{name:'Orc'}});
 assert.equal((await creatures.list())[0].block.name,'Orc');
 const grant=copy(first.row);grant.itemRules.combat.charges--;
 assert.equal((await store.list())[0].row.itemRules.combat.charges,3);
 await store.write('x',1,{...first,rev:2});
 await assert.rejects(store.write('x',1,null),/changed elsewhere/);
 camp='two';assert.equal((await repository(scope()).list()).length,0);
 camp='one';uid='b';assert.equal((await repository(scope()).list()).length,0);
 await store.write('x',2,null);assert.equal((await store.list()).length,0);
 console.log('PASS mocked private Firestore paths, revision conflicts, isolated copies and deletion');
})().catch(e=>{console.error(e);process.exitCode=1});
