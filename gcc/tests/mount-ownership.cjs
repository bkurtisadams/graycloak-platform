const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const read=f=>fs.readFileSync(__dirname+'/../'+f,'utf8');
async function verify(file){
  const pc={_id:'kris'},m={id:'hip',name:'Storm',hp:20};
  const member={kind:'henchman',id:'mel',ch:{_id:'sheet-mel'}};
  let stored={members:[member],mounts:[{...m}],cargo:['Chest']};
  const alert={},owner={value:'mel'},noop=()=>{};
  const form={querySelector:q=>q.includes('alert')?alert:q.includes('owner')?owner:
    q.includes('hp')?null:{value:q.includes('name')?'Storm':''}};
  const ctx={window:{dispatchEvent:noop},CustomEvent:class{},win:{querySelectorAll:()=>[],querySelector:()=>form},
    retKey:()=> 'company',localStorage:{getItem:()=>JSON.stringify(stored),setItem:(k,v)=>stored=JSON.parse(v)},
    henchLocked:()=>false,hud:noop,draw:noop,charWin:noop};
  vm.createContext(ctx);
  vm.runInContext(read('adnd-relationships.js').replace('return {open,','return {change,open,'),ctx);
  const rel=ctx.ADNDRelationships=ctx.window.ADNDRelationships;
  const src=read(file);
  vm.runInContext(src.slice(src.indexOf('function bindMount('),src.indexOf('function whoSheet(')),ctx);
  const save=()=>{ctx.bindMount(pc,{m,id:m.id});form.onsubmit({preventDefault:noop})};
  assert.equal(rel.ownedMounts(stored,'kris','kris').length,1);
  save();
  assert.equal(m.ownerId,'mel');
  assert.equal(rel.ownedMounts(stored,'kris','kris').length,0);
  assert.equal(rel.ownedMounts(stored,'kris','mel').length,1);
  const release=()=>rel.change({entries:[{_id:'mel',henchmanOf:'kris'}],b:{verify:noop,read:()=>stored}},'mel','');
  await assert.rejects(release(),/Storm/);
  owner.value='kris';save();
  assert.equal(stored.mounts[0].ownerId,'kris');
  stored.members=[];owner.value='mel';save();
  assert.match(alert.textContent,/unavailable/);
  assert.equal(stored.mounts[0].ownerId,'kris');
  assert.deepEqual(stored.cargo,['Chest']);
  assert.equal(stored.mounts[0].hp,20);
  stored.members=[member];stored.mounts[0].ownerId='sheet-mel';
  await assert.rejects(release(),/Storm/);
  save();assert.match(alert.textContent,/Mount changed/);
  console.log(file,'ownership checks passed');
}
Promise.all(['adnd-charwin.js','adnd-sheet-runtime.js'].map(verify)).catch(e=>{console.error(e);process.exitCode=1});
