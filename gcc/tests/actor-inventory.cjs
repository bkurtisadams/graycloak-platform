const assert=require('node:assert/strict');
global.window={};
require('../adnd-inventories.js');
const {verify,view,pack,review}=window.ActorInventory;
const ret={members:[{id:'hen',name:'Hal',ch:{items:[{name:'Shield'}]}}],mounts:[{id:7,name:'Star'}]};
const pc={_id:'kris',_saved:1,items:[
  {_id:'gem',name:'Gem',in:'bag',magic:true,unid:true,value:2300},
  {_id:'box',name:'Case',away:{hold:'hen',name:'Hal',sc:null}},
  {_id:'bag',name:'Satchel',in:'saddle',coins:{pp:4}},
  {_id:'saddle',name:'Saddlebag',away:{hold:7,name:'Star',sc:null}},
  {_id:'axe',name:'Axe',away:{name:'Inn',sc:'hommlet'}}
]};
const before=structuredClone(pc),stored=verify(pc,ret);
assert.deepEqual(pc,before);
assert.deepEqual(stored.items,[pc.items[4]]);
assert.deepEqual(stored.actorInventories.actors.map(a=>a.items.length),[1,3]);
assert.deepEqual(pack(view(stored),ret),stored);
assert.deepEqual(pack(view(stored),{members:ret.members},stored.actorInventories),stored);
for(const [row,err] of [[{_id:'axe'},/duplicate item/],[{_id:'xy',in:'xy'},/loop/],[{_id:'xy',in:'missing'},/Missing container/],[{_id:'xy',away:{hold:'bad'}},/Unknown carrier/],[{_id:'xy',in:'bag',away:{hold:7}},/Two locations/]]){
  assert.throws(()=>verify({...pc,items:[...pc.items,row]},ret),err);
}
assert.throws(()=>verify(pc,{...ret,mounts:[{id:'hen'}]}),/duplicate companion/);
const data={chars:JSON.stringify([pc]),'gcc-retinue-kris':JSON.stringify(ret)};
const els=[];
global.document={body:{append(){}},createElement(){const node={style:{},append(){},click(){},showModal(){}};els.push(node);return node;}};
global.localStorage={getItem:k=>data[k],setItem(){throw Error('Quota exceeded')}};
global.setTimeout=fn=>fn();
review(pc,ret,'chars',()=>assert.fail('Failed migration committed'));
const button=s=>els.find(e=>e.textContent===s);
assert.equal(button('Convert inventories').disabled,true);
button('Download backup').onclick();
button('Convert inventories').onclick();
assert.match(els.find(e=>e.textContent?.includes('Quota')).textContent,/cancelled/);
assert.deepEqual(pc,before);
data.chars=JSON.stringify([{...pc,_saved:2}]);
button('Convert inventories').onclick();
assert.ok(els.some(e=>e.textContent?.includes('Character changed')));
console.log('Inventory integrity and failed migration checks passed');
