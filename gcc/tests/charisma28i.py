"""Verify reaction bands, follower capacity, actor identity and encounter isolation."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,dict(FIGHTER,name='Kris'))
  try:
   q.set_default_timeout(5000)
   await q.evaluate("""()=>{
     const cg=ADNDChargen;
     for(let n=3;n<=19;n++){
       const profile=cg.charismaProfile(RULES,n);
       if(profile.reactionAdjustment!==cg.getChaReactionAdj(n))throw Error('CHA '+n);
     }
     const names=['Very hostile','Hostile','Unfavourable','Neutral','Favourable','Friendly','Very friendly'];
     [5,25,45,55,75,95].forEach((n,i)=>{
       if(cg.reactionBand(n)!==names[i]||cg.reactionBand(n+1)!==names[i+1])throw Error('Band '+n);
     });
     CUR.cha=18;
     const ch={_id:'hal',characterName:'Hal',characterClass:'Cleric',level:'4',cha:5,hpMax:14,hpCurrent:14,items:[],weapons:[]};
     RET.members.push({id:'hal',name:'Hal',kind:'henchman',classes:['cleric'],ch});
     saveRet();saveChar(CUR);charWin('sheet');
   }""")
   await q.click('[data-ability=cha]')
   assert 'Places open14' in await q.text_content('[data-breakdown=cha]')
   await q.evaluate("""()=>{
     const old=Math.random,road=window.ROAD;
     try{
       window.ROAD={P:{reaction:{roll:12,score:12}}};
       Math.random=()=>0.60;
       document.querySelector('[data-reaction]').click();
       if(ROAD.P.reaction.score!==12||ROAD.P.reaction.roll!==12)throw Error('Encounter changed');
     }finally{Math.random=old;window.ROAD=road}
   }""")
   text=await q.inner_text('[data-breakdown=cha] output')
   assert 'Kris' in text and '+35 CHA = 96' in text and 'Very friendly' in text,text
   await q.evaluate("ADNDWhere.setWorld(CUR._id,54,49,'N4-96','A','-158,68')")
   await q.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
   await q.wait_for_function("!!window.openTravelActor&&!!window.GraycloakOSRIC3")
   await q.evaluate("openTravelActor('add_test_f','hal','sheet')")
   await q.click('[data-ability=cha]')
   assert 'Serving now' not in await q.text_content('[data-breakdown=cha]')
   await q.click('[data-reaction]')
   text=await q.inner_text('[data-breakdown=cha] output')
   assert 'Hal' in text and '-15 CHA' in text,text
   assert not errors,errors
  finally:await b.close()
asyncio.run(main())
