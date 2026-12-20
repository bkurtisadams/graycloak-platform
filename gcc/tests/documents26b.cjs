const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const ctx={window:{},toast:msg=>ctx.warning=msg,d:()=>{throw Error('unexpected roll')}};
vm.createContext(ctx);
vm.runInContext(read('adnd-documents.js')+'\nconst ADNDDocuments=window.ADNDDocuments;\n'+read('adnd-items.js').split('const ISAVE =').map((s,i)=>i?'const ISAVE ='+s:'').join(''),ctx);
const docs=ctx.window.ADNDDocuments;
const row=(_id,data={})=>({_id,name:'Scroll',...data});
const m={id:'Hal',ch:{items:[row('same')]}},h={id:'A/B'};
ctx.RET={members:[m],mounts:[h]};
const pc={_id:'Max',items:[row('same'),row('p',{away:{hold:h.id}}),row('a',{in:'p'}),row('b',{in:'a'}),row('inn',{away:{name:'Inn'}}),row('stored',{in:'inn'}),row('token',{_nocarry:true})]};
assert.equal(docs.actor(pc,ctx.RET,h),'creature:A%2FB');
const before=JSON.stringify(pc);
const view=docs.inventory(pc,ctx.RET,m);
assert.notEqual(view[0].key,view.at(-1).key);
assert.equal(view.filter(x=>x.exposed).length,1);
assert.deepEqual(Array.from(docs.inventory(pc,ctx.RET,h).filter(x=>x.exposed),x=>x.index),[1,2,3]);
assert.deepEqual(Array.from(docs.inventory(pc,ctx.RET).filter(x=>x.exposed),x=>x.index),[0]);
assert.equal(JSON.stringify(pc),before);
for(const broken of [[row('a',{in:'b'}),row('b',{in:'a'})],[row('a',{in:'missing'})],
 [row('a',{away:{hold:'absent'}})],[row('a'),row('a')],[row('a',{in:'same',away:{name:'Inn'}})]]){
 const c={_id:'Max',items:[row('same'),...broken]},snap=JSON.stringify(c);
 ctx.warning=null;
 assert.equal(ctx.itemSaves(c,'fire',1).length,0);
 assert.match(ctx.warning,/damage paused/);
 assert.equal(JSON.stringify(c),snap);
}
assert.throws(()=>docs.inventory(pc,{members:[m],mounts:[h,{id:m.id}]},m));
const hidden={_id:'Max',items:[row('scroll',{unid:true,unidName:'A scrap',name:'Scroll of Wish'})]};
assert.equal(ctx.itemSavePreview(hidden,'fire')[0].name,'A scrap');
console.log('PASS scoped identities, nested carriers, invalid ownership, hidden labels');
