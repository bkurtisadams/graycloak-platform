const assert=require('node:assert/strict');
const {snapshot}=require('../adnd-access.js');
const sheet={characterName:'Val',portrait:'javascript:invalid',hpCurrent:17,hpMax:20,
  characterClass:'Magic-User',str:13,actorType:'pc',ownerUid:'private',gmNotes:'private',
  items:[{name:'private'}],spells:[{name:'private'}],wis:{secret:'private'}};
const b={actor:{type:'pc'},record:sheet,sheet};
const brief={name:'Val',level:'limited',type:'pc'};
assert.deepEqual(snapshot(b,'Val','limited'),brief);
assert.deepEqual(snapshot(b,'Val','observer'),{...brief,level:'observer',
  stats:{HP:17,Maximum:20,Class:'Magic-User',STR:13}});
const mount={actor:{type:'creature'},sheet:{hpMax:20},record:{hp:0,notes:'private'}};
assert.deepEqual(snapshot(mount,'Comet','observer').stats,{HP:0,Maximum:20});
console.log('Actor read-only projections passed');
