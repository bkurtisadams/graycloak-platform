// Run with node tests/roster-16a.cjs
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const roster = require('../adnd-roster.js');
const a = {_id:'a',name:'Twin',storageKey:'gcc-add1e-chars'};
const b = {...a,_id:'b'};
const h = {...a,_id:'h',name:'Nikki',henchman:true,henchmanOf:'a',pendingService:true};
const camp = {id:'A',system:'add1e',characters:[a,b,h]};
assert.deepEqual(roster.build(camp.characters,[a,b,h],new Set(['b','h']),new Set(['a'])),camp.characters);
const check = (row,data={},docs=[],players=[]) =>
  roster.blocked(camp,row,docs,players,k=>data[k]||{});
assert.match(check(a),/henchmen/);
assert.match(check(h),/Release/);
assert.match(check(b,{a:{mounts:[{ownerId:'b'}]}}),/mount/);
assert.match(check(b,{b:{members:[{kind:'soldier'}]}}),/followers/);
assert.match(check(b,{a:{members:[{id:'b'}]}}),/follower/);
assert.match(check(b,{},[{id:'remote',of:'b'}]),/henchmen/);
assert.match(check(b,{},[{id:'b',of:'remote'}]),/Release/);
assert.match(check(b,{},[],[{charId:'b'}]),/Unassign/);
assert.equal(check(b),'');
const source = fs.readFileSync(require.resolve('../gcc-sync.js'),'utf8');
const merge = vm.runInNewContext(source.replace('    _switchAccount: switchAccount,','    mergeCampaignObject,')+';GCCSync.mergeCampaignObject',
  {document:{readyState:'loading',addEventListener(){}}});
const ids = c => Array.from(c.characters,r=>r._id).sort();
const local = {...camp,characters:[a,h]}, cloud = {...camp,characters:[b]};
assert.deepEqual(ids(merge(local,cloud)),['a','b','h']);
assert.deepEqual(ids(merge(cloud,local)),['a','b','h']);
const deletedCharacters = [{...b,deletedAt:'2026-01-01T00:00:00Z'}];
assert.deepEqual(ids(merge({...local,deletedCharacters},cloud)),['a','h']);
assert.deepEqual(ids(merge({...local,deletedCharacters},{...cloud,characters:[{...b,_updated:'2026-02-01T00:00:00Z'}]})),['a','b','h']);
assert.equal(merge({...local,system:'mp'},{...cloud,system:'mp'}).characters.length,2);
console.log('Roster guards, ID-based sync, removal, re-addition and legacy merge passed');
