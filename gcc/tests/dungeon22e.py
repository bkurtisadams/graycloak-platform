"""Offline host test for dungeon camping and interrupted recovery."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def check(p):
    b,q,errors=await fresh(p,FIGHTER)
    try:
        q.set_default_timeout(9000)
        await q.evaluate("""async()=>{
          await loadScene('moathouse');tok.x=FOES[0].x;tok.y=FOES[0].y;
          FOES.forEach(f=>f.dead=true);saveFoes();buildSegs();savePos();
          CUR.hpCurrent=1;CUR.restStreak=0;
          CUR.spells=[{name:'Sleep',level:1,qty:1,cast:1,memorized:true}];
          window.bookKey=ADNDWhere.scoped('gh-field-book',CUR._id);
          GHSave.setItem(bookKey,JSON.stringify({track:true,food:3,water:4,notes:'keep'}));
          window.begin=nowAbs();openWin('rest');
        }""")
        assert await q.get_by_text('Dungeon camp').count()
        result=await q.evaluate("""()=>{
          const old=Math.random;Math.random=()=>.85;
          try{$('rest-day').click()}finally{Math.random=old}
          return [nowAbs()-begin,curHp(),CUR.spells[0].cast,JSON.parse(GHSave.getItem(bookKey))];
        }""")
        assert result==[1455,2,0,dict(track=True,food=2,water=3,notes='keep')],(result,errors)
        result=await q.evaluate("""()=>{
          const ch={characterName:'Hal',characterClass:'Fighter',con:10,hpCurrent:3,hpMax:15,spells:[{name:'Sleep',level:1,cast:1,memorized:true,qty:1}]};
          RET.members.push({id:'hal',name:'Hal',kind:'henchman',ch,x:tok.x,y:tok.y});
          CUR.spells[0].cast=1;
          addMinutes(CUR,(1500-getClock(CUR).min)%1440);
          openWin('rest');
          const watch=$('rest-watch')?.checked;
          const old=Math.random;Math.random=()=>.85;
          try{$('rest-night').click()}finally{Math.random=old}
          RET.members.pop();
          return [watch,CUR.spells[0].cast,ch.spells[0].cast,getClock(CUR).min];
        }""")
        assert result==[True,1,0,435],(result,errors)
        result=await q.evaluate("""()=>{
          CUR.spells[0].cast=1;openWin('rest');const t=nowAbs();
          const old=Math.random;let first=true;Math.random=()=>{if(first){first=false;return 0}return .7};
          try{$('rest-week').click()}finally{Math.random=old}
          return [!!CB,nowAbs()-t===30-t%30+CB.round,curHp(),CUR.restStreak,CUR.spells[0].cast,JSON.parse(GHSave.getItem(bookKey)).food];
        }""")
        assert result==[True,True,2,0,1,1],(result,errors)
        await q.reload(wait_until='domcontentloaded')
        await q.wait_for_function('!!window.GraycloakOSRIC3&&!!CB?.group?.placed')
        assert not errors,errors
        print('PASS dungeon day, supplies, interrupted week, combat reload')
    finally:
        await b.close()

async def main():
    async with async_playwright() as p:await check(p)
if __name__=='__main__':asyncio.run(main())
