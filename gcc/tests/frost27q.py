"""Frost Brand lighting, extinguishing and turn consumption."""
import asyncio
from lib import fresh,FIGHTER,SETUP,async_playwright
async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  q.set_default_timeout(7000)
  try:
   await q.evaluate("()=>{localStorage.setItem(GM_KEY,'1');saveChar(CUR);savePos()}")
   await q.wait_for_function("Number.isFinite(window.GHSceneTemperature?.())")
   await q.evaluate("""()=>{
     if(!document.querySelector('#gh-sky').textContent.includes(GHSceneTemperature()+'°F'))throw Error('weather mismatch');
     localStorage.setItem(GM_KEY,'1');
     const blade=GCCCompendium.make(GCCCompendium.catalog(ADNDEquipment,[]).find(d=>d.name==='Frost Brand'));
     blade._id='brand';CUR.items.push(blade);gearSetup(CUR);deriveGear(CUR);
     CUR.wieldIdx=weaponList().findIndex(w=>w.name==='Frost Brand');
     if(!frostWielder(ME0))throw Error('missing blade');
     S.temperatureF=32;
     if(spellLights().some(l=>l.frost))throw Error('freezing threshold');
     S.temperatureF=31;
     if(!spellLights().some(l=>l.frost&&l.r===sq5(2)))throw Error('missing glow');
     const r={name:'Torch',notes:'supply',qty:1,_id:'flame',st:{lit:true,burn:50}};
     CUR.items.unshift(r);torchLit=true;
     S.lights=[{...tok,id:1,kind:'wall-of-fire',r:3},{...tok,id:2,r:3},
       {...tok,x:tok.x+sq5(2.1),kind:'fire',r:3}];
     window.beforeFrost=nowAbs();window.origRandom=Math.random;Math.random=()=>.505;
     toggleWpick(true);
   }""")
   await q.click('[data-frost]')
   await q.evaluate("""()=>{
     if(!torchLit||activeLights().length!==3||nowAbs()!==beforeFrost+1)throw Error('failed roll');
     Math.random=()=>.495;toggleWpick(true);
   }""")
   await q.click('[data-frost]')
   await q.evaluate("""()=>{
     Math.random=origRandom;
     if(torchLit||litRow(CUR)||activeLights().length!==2||activeLights()[0].id!==2)throw Error('wrong lights');
     if(!lj(doorKey())[flameKey(S.lights[0],0)])throw Error('not saved');
     if(!spellLights().some(l=>l.frost))throw Error('glow extinguished');
     CUR.wieldIdx=weaponList().findIndex(w=>w.name!=='Frost Brand');
     if(frostWielder(ME0)||spellLights().some(l=>l.frost))throw Error('unequipped glow');
   }""")
   await q.evaluate(SETUP,dict(pc=3,w=0))
   await q.evaluate("""()=>{
     CUR.wieldIdx=weaponList().findIndex(w=>w.name==='Frost Brand');
     S.lights=[{id:'combat',kind:'fire',...tok,r:3}];
     if(!otherSubs(ME0).includes('frost'))throw Error('missing action');
     setDecl(ME0,{k:'other',sub:'frost'});
     const old=Math.random,at=nowAbs();
     try {
       Math.random=()=>0;
       CB.phase='pc';CB.after=null;
       otherAct(ME0);
       if(!CB.pcDone||activeLights().length||at!==nowAbs())throw Error('combat action');
     }finally{Math.random=old}
   }""")
   assert not errors,errors
   print('PASS Frost Brand glow, radius, roll boundaries, light state and persistence')
  finally:await b.close()
asyncio.run(main())
