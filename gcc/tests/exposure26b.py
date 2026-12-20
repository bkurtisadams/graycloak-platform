"""Offline Chromium, run from gcc/tests. Exercise actual blast callers and persistence."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  try:
   result=await q.evaluate("""()=>{
    const paper=(_id,extra={})=>({_id,name:'Scroll',qty:1,weight:1,...extra});
    const hal={id:'hal',name:'Hal',kind:'henchman',x:tok.x,y:tok.y,ch:{characterName:'Hal',characterClass:'Fighter',level:2,hpMax:12,hpCurrent:12,items:[paper('personal')],weapons:[]}};
    RET.members.push(hal);
    RET.mounts.push({id:'horse',type:'hippogriff',name:'Wings'});
    CUR.items.push(paper('mine'),paper('stored',{away:{name:'Inn'}}),
      paper('pack',{name:'Backpack',cap:30,away:{hold:'horse',name:'Wings'}}),
      paper('inside',{in:'pack'}),paper('duty',{away:{hold:'hal',name:'Hal'}}),
      paper('bag',{name:'Box of Holding',magic:true,cap:3000,fixW:3}),
      paper('child',{in:'bag'}),paper('case',{name:'Backpack',cap:30,away:{hold:'hal',name:'Hal'}}),
      paper('steel',{in:'case',name:'Iron key'}));
    gearSetup(CUR);CUR.inventoryVersion=1;saveRet();saveChar(CUR);
    const before=JSON.stringify(CUR),random=Math.random;
    try{
      Math.random=()=>{throw Error('preview rolled')};
      const preview=itemSavePreview(CUR,'magicfire');
      if(before!==JSON.stringify(CUR)||!Object.isFrozen(preview))throw Error('preview mutated inventory');
      const ids=preview.map(x=>CUR.items[x.index]._id);
      if(!ids.includes('child')||ids.includes('inside')||ids.includes('stored')||ids.includes('duty'))throw Error('wrong preview');
      if(preview.find(x=>CUR.items[x.index]._id==='bag').need!==5)throw Error('magic bonus');
      Math.random=()=>.99;
      blastParty(ME0,2,'fire','Test');
      if(!rowById(CUR,'mine'))throw Error('lost gear on success');
      Math.random=()=>.12;
      blastParty(ME0,2,'fire','Test');
      if(rowById(CUR,'mine')||rowById(CUR,'child')||!rowById(CUR,'duty')||!hal.ch.items.length)throw Error('PC scope');
      blastParty(hal,2,'fire','Test');
      if(hal.ch.items.length||rowById(CUR,'duty')||rowById(CUR,'case')||rowById(CUR,'steel')?.away?.hold!=='hal')throw Error('companion scope');
      if(!rowById(CUR,'stored')||rowById(CUR,'inside')?.in!=='pack')throw Error('remote loss');
      savePos();
      return 'PASS PC save, fire, magical bonus, henchman, spill, mount, inn';
    }finally{Math.random=random}
   }""")
   print(result)
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S&&RET")
   assert await q.evaluate("""()=>rowById(CUR,'stored')&&rowById(CUR,'inside')?.in==='pack'&&
     rowById(CUR,'steel')?.away?.hold==='hal'&&!rowById(CUR,'mine')&&!rowById(CUR,'duty')&&
     RET.members.find(x=>x.id==='hal').ch.items.length===0""")
   assert not errors,errors
   print('PASS reload')
  finally:await b.close()
asyncio.run(main())
