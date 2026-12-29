const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
global.window=global;
for(const file of ['vendor/gc-map-tools/foundry-shim','vendor/gc-map-tools/dungeon-data','osric-dungeon-data','vendor/gc-map-tools/dungeon-generator','adnd-bestiary','osric-dungeon']){
  vm.runInThisContext(fs.readFileSync(__dirname+'/../'+file+'.js','utf8'),{filename:file});
}
(async()=>{
  const random=Math.random;
  let floors=0,rooms=0;
  for(const [size,p] of Object.entries(OSRICDungeon.sizes)){
    assert.throws(()=>OSRICDungeon.plan('bad',size,p.rooms[0]-1));
    assert.throws(()=>OSRICDungeon.plan('bad',size,undefined,p.depth[1]+1));
    for(let i=0;i<22;i++){
      const seed='RD1-'+i, plan=OSRICDungeon.plan(seed,size,p.rooms[i],p.depth[i]);
      const gen=new OSRICDungeon(), replay=new OSRICDungeon();
      assert(plan.targets.length>=p.depth[0] && plan.targets.length<=p.depth[1]);
      for(const [index,count] of plan.targets.entries()){
        const l=index+1;
        assert(count>=p.rooms[0] && count<=p.rooms[1]);
        if(i<2) assert.equal(count,p.rooms[i]);
        const pieces=await gen.generatePlanned(l,seed,plan);
        assert.equal(Math.random,random);
        if(i<3) assert.deepEqual(await replay.generatePlanned(l,seed,JSON.parse(JSON.stringify(plan))),pieces);
        assert.equal(pieces.filter(x=>x.stock).length,count);
        assert.equal(pieces.filter(x=>x.label==='Down 1 level').length,Number(l<plan.targets.length));
        if(l>1){
          const down=gen._levels[l-1].pieces.find(x=>x.label==='Down 1 level');
          const up=pieces.find(x=>x.label==='Up 1 level');
          assert.deepEqual([down.gx,down.gy],[up.gx,up.gy]);
        }
        floors++;rooms+=count;
      }
      if(i===0){
        const l=plan.targets.length;
        const corridor=gen._pieces.find(x=>x.item.type==='passage');
        const pos=corridor.gx;
        corridor.gx=-1;
        assert.throws(()=>gen.checkPlan(l,plan),/bounds/);
        corridor.gx=pos;
        const pieces=gen._lv.pieces;
        gen._lv.pieces=pieces.filter(x=>x.item.type!=='passage');
        assert.throws(()=>gen.checkPlan(l,plan),/unreachable floor/);
        gen._lv.pieces=pieces.slice(1);
        assert.throws(()=>gen.checkPlan(l,plan),/room target/);
        if(l>1){
          gen._lv.pieces=pieces.filter(x=>x.item.type!=='stairs');
          assert.throws(()=>gen.checkPlan(l,plan),/stairs/);
        }
      }
    }
  }
  console.log('Passed',floors,'levels and',rooms,'rooms');
})();
