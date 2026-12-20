"""Frame the Hommlet barn from outside, without using concealed rats."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def run(p):
    b,q,errors=await fresh(p,FIGHTER)
    try:
        await q.evaluate("""()=>{
          tok.x=38.5;tok.y=15.5;visCache=null;
          follow=false;Object.assign(cam,{x:37,y:15,z:.9});
          ADNDQuests.accept('barn-rats');
          const g=ENC.groups.find(g=>g.id==='barn-rats');
          g._resume=true;startCombat(g);
        }""")
        await q.wait_for_function('cam.z>1')
        await q.evaluate("""()=>{
          const room=bldgAt(38.5,12.5);
          if(!room||bldgAt(tok.x,tok.y)||!combatRoofs().has(room))throw Error('Barn roof');
          const tokens=battleTokens(PX*cam.z),vp=cv.getBoundingClientRect();
          if(tokens.length!==4)throw Error('Missing rats');
          for(const t of tokens){
            if(t.y<t.r||t.x<t.r||t.y+t.r+vp.top>=$('decl').getBoundingClientRect().top||
              t.x+t.r+vp.left>=document.querySelector('.live-tracker').getBoundingClientRect().left)throw Error('Obscured');
          }
          const before=JSON.stringify(cam),old=canSee;
          try{
            canSee=()=>false;
            if(combatRoofs().size||visibleCombatants().length!==1)throw Error('Hidden rats');
            frameEncounter();const single=JSON.stringify(cam);
            if(single===before)throw Error('Invisible rat affected framing');
          }finally{canSee=old}
          frameEncounter();
        }""")
        await q.mouse.move(330,320)
        await q.mouse.wheel(0,100)
        await q.wait_for_function('encounterView.manual')
        await q.mouse.down(button='right')
        await q.mouse.move(370,350,steps=4)
        await q.mouse.up(button='right')
        state=await q.evaluate('({...cam})')
        await q.evaluate('()=>{hud();draw()}')
        assert state==await q.evaluate('cam') and state['z']<2.4
        await q.evaluate('endCombat()')
        assert await q.evaluate('!follow&&cam.z===.9&&cam.x===37&&cam.y===15&&!encounterView')
        assert not errors,errors
        print('PASS barn framing, roof, hidden foes, pan, zoom and restoration')
    finally:await b.close()
async def main():
    async with async_playwright() as p:await run(p)
asyncio.run(main())
