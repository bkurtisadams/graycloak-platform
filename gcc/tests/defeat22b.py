"""Offline defeat, fatal encounter and company persistence checks."""
from lib import FIGHTER, SETUP, fresh, async_playwright
import asyncio

async def check(p,mode):
    b,q,errors=await fresh(p,FIGHTER)
    try:
        q.set_default_timeout(20000)
        if mode in ('road','road-review'):
            assert await q.evaluate("""async()=>{
              ADNDWhere.setWorld(CUR._id,54,49,'N4-96',undefined,'-158,68');
              GHSave.setItem(ADNDRoad.KEY,JSON.stringify({
                monster:'Orc',osricId:'orc',number:1,numberSource:'table',stagedAt:123456,
                terrain:'plains',place:'Road',encounterId:'fall',surprise:{partyRoll:5,monsterRoll:5},
                distance:{roll:6,yards:60,close:false}}));
              await ADNDRoad.begin(CUR._id,true);
              const g=ENC.groups[0];g.preset={sur:{pc:0,foe:0,base:0}};startCombat(g,null,true);return !!CB;
            }""")
            if mode=='road-review':
                await q.evaluate("""()=>{
                  window.startDown=nowAbs();
                  setHp(-2);endCheck();
                }""")
                await q.wait_for_selector('#rescue-check')
                await q.wait_for_timeout(500)
                assert await q.evaluate("""()=>SC==='road'&&curHp()===-2&&nowAbs()===startDown&&
                  !CUR.bound&&!CB&&!!CUR.pendingRescue&&!!ADNDRoad.pending(CUR._id)&&
                  !GHSave.getItem(ADNDRoad.RES)&&ADNDWhere.get(CUR._id).hex==='N4-96'""")
                assert not errors,errors
                print('PASS road paused without emitting inn arrival')
                return
        elif mode!='trap':
            await q.evaluate(SETUP,dict(pc=2,w=0))
        await q.evaluate("""mode=>{
          localStorage.setItem(GM_KEY,'1');
          const add=(id,hp,extra={})=>{
            const ch={...CUR,_id:id,characterName:id,hpCurrent:hp,items:[{_id:'ring',name:'Silver ring'}]};
            const m={id,name:id,kind:'henchman',ch,...extra};defM(m);RET.members.push(m);
            if(CB&&!m.reserve)CB.allies.push(m);
          };
          add('Nikki',31);add('Reserve',18,{reserve:true});
          if(CB){add('Lost',-10,{dead:true});add('Fled',12,{routing:true});add('Down',-2,{ko:true});}
          RET.mounts=[{id:'pony',type:'palfrey',name:'Star',hp:20,hpMax:20}];
          CUR.items.push({_id:'pack',name:'Backpack',away:{hold:'Nikki'}},{_id:'gem',name:'Ruby',in:'pack'});
          saveRet();CUR.hpCurrent=-10;
          if(mode==='clear')CB.foes.forEach(f=>f.surrendered=true);
          if(CB)endCheck();else pcDown('trap');
        }""",mode)
        await q.wait_for_selector('#defeat-summary')
        result=await q.evaluate("""()=>{
          const c=roster().find(c=>c._id==='add_test_f'),r=lj(retKey(c));
          return [c.lastDefeat,r.members.map(m=>m.id),r.mounts[0].name,
            r.members[0].ch.items[0].name,c.items.filter(i=>i._id==='pack').map(i=>i.away?.hold),
            c.items.filter(i=>i._id==='gem').map(i=>i.in),r.casualties?.[0]?.member.id]
        }""")
        report,ids,mount,ring,pack,gem,dead=result
        assert report['recovered']==(mode not in ('hostile','road')),result
        assert ids==(['Nikki','Reserve'] if mode=='trap' else ['Nikki','Reserve','Fled','Down']),result
        assert (mount,ring,pack,gem)==('Star','Silver ring',['Nikki'],['pack']),result
        if mode!='trap':
            assert dead=='Lost' and [m['fate'] for m in report['company'][1:]]==['Dead','Retreated','Unconscious'],result
        if mode=='road':
            assert await q.evaluate("()=>JSON.parse(GHSave.getItem(ADNDRoad.RES)).dead===true")
            assert report['hex']=='N4-96',report
            assert await q.evaluate("()=>JSON.parse(GHSave.getItem(ADNDRoad.RES)).outcome")=='fell'
        await q.reload(wait_until='domcontentloaded')
        await q.wait_for_selector('#defeat-summary')
        if mode in ('hostile','road'):
            q.once('dialog',lambda d:d.dismiss())
            await q.click('#lb-raise')
            assert await q.locator('#lb-raise').count()
            q.once('dialog',lambda d:d.accept())
        await q.click('#lb-raise')
        await q.wait_for_selector('#lb-enter')
        assert await q.evaluate("()=>ADNDWhere.get('add_test_f').scene")== 'hommlet'
        await q.click('#lb-enter')
        await q.wait_for_function("SC==='hommlet'&&CUR?.hpCurrent>0&&document.querySelector('#world.on')!==null")
        assert await q.evaluate("()=>RET.members.some(m=>m.id==='Nikki'&&m.ch.items[0].name==='Silver ring')")
        assert not errors,errors
        print('PASS',mode)
    finally:
        await b.close()

async def main():
    async with async_playwright() as p:
        for mode in ['road-review','road','hostile','clear','trap']:
            await check(p,mode)

if __name__=='__main__':asyncio.run(main())
