const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync(require.resolve('../campaign-detail.html'),'utf8');
const fn=src.match(/function pushSharedSanitized\(cid,camp\)\{[\s\S]*?\n\}/);
assert(fn);
const camp={sessions:[{visible:false,title:'private'},{title:'public'}],
  lore:[{gmOnly:true,name:'secret'},{name:'public',gmNotes:'hidden'}]};
let result;
require('node:vm').runInNewContext(fn[0]+';pushSharedSanitized("A",camp)',{
  camp,GCCInvite:{pushSharedData:(cid,value)=>result=JSON.parse(JSON.stringify(value))}
});
assert.deepEqual(result,{sessions:[{title:'public'}],lore:[{name:'public'}]});
assert.equal(camp.sessions.length,2);
assert.equal(camp.lore[1].gmNotes,'hidden');
console.log('Shared campaign omits private sessions, lore and GM notes.');
