"""Reload the real host page with offline fixtures."""
import asyncio
from lib import FIGHTER, SETUP, fresh, async_playwright

async def check(p,road=False):
    b,q,errors=await fresh(p,FIGHTER)
    try:
        q.set_default_timeout(14000)
        q.on('console',lambda m:print(m.text[:160]) if m.type=='warning' else None)
        if road:
            await q.evaluate("""async()=>{
              ADNDWhere.setWorld(CUR._id,54,49,'N4-96',undefined,'-158,68');
              GHSave.setItem(ADNDRoad.KEY,JSON.stringify({
                monster:'Orc',osricId:'orc',number:1,numberSource:'table',stagedAt:123456,
                terrain:'plains',place:'Road',encounterId:'fight',surprise:{partyRoll:5,monsterRoll:5},
                distance:{roll:6,yards:60,close:false}}));
              history.replaceState(null,'',ADNDWhere.link('adnd-game.html?enter=1&road=1',CUR._id));
              await ADNDRoad.begin(CUR._id,true);
              if(!CB)document.querySelector('[data-rc=fight]').click()
              if(!CB)document.querySelector('[data-rc=attack-now]').click()
            }""")
        else:
            await q.evaluate(SETUP,dict(pc=3,w=0))
            await q.evaluate("savePos()")
        async def reload(phase):
            await q.reload(wait_until='domcontentloaded')
            await q.wait_for_function("phase=>!!window.GraycloakOSRIC3&&CB?.phase===phase",arg=phase)
        await q.evaluate("""()=>{
          if(SC==='road'){tok.x=CB.foes[0].x+1;tok.y=CB.foes[0].y}CB.round=5; CB.pchecks=1;CB.target=CB.foes[0];CB.target.hp=17;
          CB.decl.pc={k:'parry'};CB.target.fx=[{k:'blind',n:3}];
          CombatSave.save();
        }""")
        await reload('declare')
        vals=await q.evaluate("()=>[CB.round,CB.pchecks,CB.target===FOES.find(f=>f===CB.target),CB.target.hp,declOf(ME0)?.k,CB.target.fx?.[0].k]")
        assert vals==[5,1,True,17,'parry','blind'],vals
        print('PASS declarations',road)
        await q.evaluate("""()=>{const old=Math.random;Math.random=()=>.01;CB.decl.pc={k:'attack'};declDone();Math.random=old}""")
        await q.wait_for_function("CB?.phase==='pc'")
        before=await q.evaluate("""()=>{
          CB.moved=1;CB.acted.add(CB.foes[0]);CB.pcNoAtk.add(CB.foes[0]);
          CUR.spells=[{name:'Magic Missile',L:1,level:1,qty:1,cast:1,memorized:true}];saveChar(CUR);
          CB.pending=[{w:ME0,e:CUR.spells[0],I:{name:'Magic Missile',L:1},round:5,done:9,tgt:CB.foes[0]}];
          CombatSave.save();return [CB.oi,CB.seg,CB.init,CB.order.length,tok.x,tok.y]
        }""")
        await reload('pc')
        after=await q.evaluate("()=>[CB.oi,CB.seg,CB.init,CB.order.length,tok.x,tok.y]")
        assert before==after,(before,after)
        assert await q.evaluate("""()=>CB.moved===1&&CB.pending[0].w===ME0&&CB.pending[0].e===CUR.spells[0]&&
          CB.pending[0].tgt===CB.foes[0]&&CB.acted.has(CB.foes[0])&&CB.pcNoAtk.has(CB.foes[0])&&CB.segOf.has(ME0)""")
        await q.evaluate("()=>{afterPlayer()}")
        await q.reload(wait_until='domcontentloaded')
        await q.wait_for_function("CB?.round===6&&CB.phase==='declare'")
        assert await q.evaluate("()=>CB.foes[0].hp>=12&&CB.foes[0].hp<=15&&!CB.pending.length&&CUR.spells[0].cast===1")
        await q.evaluate('endCombat()')
        assert await q.evaluate("()=>!GHSave.getItem(ADNDWhere.scoped('gcc-combat-v1',CUR._id))")
        print('PASS turn, spell references, continuation and cleanup',road)
    finally:
        await b.close()
        assert not errors,errors

async def hench(p):
    from scenarios import HENCH
    b,q,errors=await fresh(p,FIGHTER)
    try:
        q.set_default_timeout(16000)
        await q.evaluate(SETUP,dict(pc=3,w=0))
        await q.evaluate(HENCH,dict(lvl=2))
        await q.evaluate("""()=>{
          tok.x=F0.x+1;RET.members.push(HN);RET.autoHench=false;saveRet();savePos();
          CB.declL.push(HN);CB.decl.hz={k:'attack'};
          const old=Math.random;Math.random=()=>.01;declDone();Math.random=old;
          if(CB.phase==='pc')afterPlayer();
        }""")
        await q.wait_for_function("CB?.phase==='hench'")
        await q.evaluate("()=>{HT().moved=2;HT().a.ch.hpCurrent=77;CombatSave.save()}")
        await q.reload(wait_until='domcontentloaded')
        await q.wait_for_function("CB?.phase==='hench'")
        assert await q.evaluate("()=>HT().a===RET.members[0]&&CB.allies.includes(HT().a)&&HT().moved===2&&HT().a.ch.hpCurrent===77")
        await q.evaluate('henchEnd()')
        await q.wait_for_function("CB?.round===2")
        assert not errors,errors
        print('PASS commanded henchman')
    finally:
        await b.close()

async def enemy(p):
    b,q,errors=await fresh(p,FIGHTER)
    try:
        q.set_default_timeout(20000)
        await q.evaluate(SETUP,dict(pc=3,w=0))
        await q.evaluate("""()=>{
          savePos();
          const fs=CB.foes.slice(0,2);
          if(fs.length!==2)throw Error('Two foes required');
          CB.order=[{seg:1,foes:fs},{seg:5,pc:true}];CB.init={side:5,pcSeg:5,foeSeg:1};
          CB.phase='foes';CB.went=new Set();CB.segOf=new Map([[ME0,5]]);
          CB.foes.forEach(f=>f.plan={k:'attack',tgt:ME0});
          const timer=window.setTimeout;
          window.setTimeout=(fn,ms,...args)=>timer(fn,ms===420?30000:ms,...args);
          runOrder(0);
        }""")
        assert await q.evaluate('CB.acted.size===1')
        await q.reload(wait_until='domcontentloaded')
        await q.wait_for_function("CB?.phase==='pc'")
        assert await q.evaluate("CB.round===1&&CB.seg===5&&CB.acted.size===2&&CB.order[0].foes.every(f=>CB.acted.has(f))")
        assert not errors,errors
        print('PASS reload between enemy actions')
    finally:
        await b.close()

async def main():
    async with async_playwright() as p:
        await enemy(p)
        await hench(p)
        await check(p)
        await check(p,True)

if __name__=='__main__':asyncio.run(main())
