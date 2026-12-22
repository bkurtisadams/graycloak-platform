// node --test gcc/test-ports.mjs — no account or external services needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
function world(map){
  const ctx={localStorage:{getItem:()=>null,setItem(){}},console:{log(){},warn(){},error(){}},GRID_COLS:146,GRID_ROWS:97};
  ctx.window=ctx;
  vm.createContext(ctx);
  const files=['landmarks','ports'];
  if(map){
    const inverse=read('greyhawk-map.html').match(/function darleneToInternal\(label\)\{[^]*?\n\}/)[0];
    vm.runInContext(inverse,ctx);
    files.push('terrain','world-rivers','world-roads','paths','seafaring');
  }
  for(const f of files)vm.runInContext(read('gcc-'+f+'.js'),ctx);
  return ctx;
}
const map=world(true),scene=world(false);
const find=(name,rows=map.GCCPorts.list())=>rows.find(p=>p.name===name);
test('game and map agree on named ports and omit unlocated markets',()=>{
  assert.equal(JSON.stringify(scene.GCCPorts.list()),JSON.stringify(map.GCCPorts.list()));
  assert.equal(find('Verbobonc').hex,'P4-95');
  assert.equal(find('Dyvers').market.rank,'Major Port');
  assert.equal(find('City of Greyhawk').market.customsPct,8);
  assert.equal(find('Nessermouth'),undefined);
});
test('placed ports respect bounds, landmark priority and map labels',()=>{
  const rows=scene.GCCPorts.list({Dyvers:{col:9,row:5},Landing:{col:52,row:47},Invalid:{col:146,row:12}});
  assert.equal(find('Dyvers',rows).hex,'H4-89');
  assert.equal(find('Landing',rows).hex,'P4-95');
  assert.equal(find('Landing',rows).market,null);
  assert.equal(find('Invalid',rows),undefined);
});
test('promoted landmarks appear without inventing trade prices',()=>{
  const site={name:'Test Wharf',isPort:true,id:'D4-86'};
  const rows=scene.GCCPorts.list({}, {all:()=>[[site.id,site]],getByName:n=>n===site.name?site:null});
  assert.equal(rows.length,1);
  assert.equal(rows[0].market,null);
});
test('campaign circuit connects across the shipped rivers and terrain',()=>{
  const h=n=>map.darleneToInternal(find(n).hex);
  const names=['Verbobonc','Dyvers','City of Greyhawk'];
  for(let i=1;i<names.length;i++){
    const start=h(names[i-1]),end=h(names[i]);
    const path=map.GCCSeafaring.voyageRoute(start,end,{
      inGrid:(c,r)=>c>=0&&c<146&&r>=0&&r<97,
      isWater:(c,r)=>/^water(?:_|$)/.test(map.GCCTerrain.get(c,r)),
      riverEdge:(a,b)=>!!map.GCCPaths.edgeRiverDirection(a.col,a.row,b.col,b.row)
    });
    assert.ok(path?.length>1);
    assert.deepEqual(path[0],start);
    assert.deepEqual(path.at(-1),end);
  }
});
test('both hosts load port dependencies before the consumers',()=>{
  for(const page of ['adnd-game.html','greyhawk-map.html']){
    const html=read(page),pos=name=>html.indexOf('src="'+name+'.js?');
    assert.ok(pos('gcc-landmarks')>=0 && pos('gcc-landmarks')<pos('gcc-ports'));
    assert.ok(pos('gcc-ports')<pos('adnd-ships'));
    if(page==='greyhawk-map.html')for(const s of ['gcc-voyage','gcc-voyage-cargo'])assert.ok(pos('gcc-ports')<pos(s));
  }
});
