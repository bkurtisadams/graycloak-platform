"""Offline browser regression for the shared expedition / real retinue boundary."""
import asyncio
from pathlib import Path
from lib import fresh,FIGHTER,async_playwright

async def run():
    async with async_playwright() as pw:
        browser,q,errors=await fresh(pw,FIGHTER)
        try:
            # Expose private reducer entry points in this test window only.
            source=(Path(__file__).resolve().parent.parent/'adnd-shared-dungeon.js').read_text()
            await q.evaluate(source.replace('root.SharedDungeon={',
                'root.testCompany={profile,reflect,act,create,actCompany,'))
            result=await q.evaluate("""()=>{
              const ch={_id:'hal',characterName:'Hal',characterClass:'Fighter',level:'3',hpCurrent:12,hpMax:12,
                ac:5,str:15,dex:15,weapons:[{name:'Long Bow'},{name:'Long Sword'}],
                items:[{name:'Arrows',qty:12}],wieldIdx:0};
              const m={id:'hal',name:'Hal',kind:'henchman',classes:['fighter'],ch};
              RET.members.push(m,{id:'rest',kind:'soldier',name:'Gil',type:'footman_light',hpMax:4,hp:2,recoverUntil:nowAbs()+600});
              saveRet();
              const D=testCompany,map={cols:18,rows:18,levels:[{id:'hall',walls:[],doors:[]}]};
              const enc={groups:[{id:'foes',name:'Frogs',level:'hall',aggro:3,members:[{x:10.5,y:4.5,type:'frog-giant-1',hp:100}]}]};
              const s=D.create(map,enc,{x:2.5,y:4.5,level:'hall'});
              if(D.profile(new Set(['hal'])).company.length)throw Error('benched or recovering companion joined');
              D.act(s,map,enc,'A','actor',{kind:'join',profile:D.profile()},'A');
              const h=s.heroes[0],a=h.company[0],ctx={id:h.id,uid:h.uid,camp:'test',pid:'p',site:'hall'};D.reflect(ctx,s,1);
              if(a.key!=='hal'||a.kit.shot.count!==12||a.weapon!=='Long Sword')throw Error(JSON.stringify(a));
              D.act(s,map,enc,'A','actor',{kind:'command',unit:a.id,choice:'shoot',target:'foes-0'},'A');
              s.battle={round:1,pc:1,seg:1,group:'foes',effects:[],casts:[],partyCasts:[]};
              D.actCompany(s,map);a.hp=8;
              D.reflect(ctx,s,2);D.reflect(ctx,s,2);
              const saved=lj(retKey(CUR)).members.find(x=>x.id==='hal');
              return [aHp(saved),aAmmo(saved),ammoCount('arrow'),s.log.slice(-2)];
            }""")
            assert result[:3]==[8,10,60],result
            assert not errors,errors
            print('PASS real henchman profile, bench, recovery exclusion, ranged volley and receipt replay',result)
        finally:
            await browser.close()

if __name__=='__main__':
    asyncio.run(run())
