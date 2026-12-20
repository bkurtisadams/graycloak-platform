"""Run with Playwright from gcc/tests. Use real scene actors and a controlled doorway."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  try:
   q.set_default_timeout(30000)
   values=await q.evaluate("""async()=>{
     await loadScene('moathouse');buildSegs();
     let blocked=0,leaks=0;
     for(const [x,y,X,Y,kind] of S.walls){
       const dx=X-x,dy=Y-y,n=Math.hypot(dx,dy);if(!n||kind==='fence')continue;
       tok.x=(x+X)/2-.6*dy/n;tok.y=(y+Y)/2+.6*dx/n;visCache=null;
       const u=tok.x+1.2*dy/n,v=tok.y-1.2*dx/n;
       if(!inLOS(u,v)){blocked++;if(canSee(u,v))leaks++}
     }
     const f=FOES[0],g=grp(f.gid);FOES=[f];
     const x=30*G,y=cc(30);
     const d={id:1,x1:x,y1:y-1,x2:x,y2:y+1,kind:'door',closed:true};
     S={...S,dark:true,lights:[],stairs:[],doors:[d],walls:[[x,-1,x,y-1],[x,y+1,x,S.rows+1]]};
     window.resetDoor=()=>{
       tok.x=cc(29);tok.y=y;cam.x=x;cam.y=y;follow=false;
       Object.assign(f,{x:cc(31),y,hp:20,dead:false,fled:false,routing:false,surrendered:false});
       g.aggro=12;g.placed=true;g.preset={sur:{pc:0,foe:0,base:0}};
       doorState[1]=true;buildSegs();draw();
     };
     resetDoor();window.testF=f;window.testD=d;
     return [blocked,leaks,canSee(f.x,y),!!foeAt(f.x,y),!!noticedBy()];
   }""")
   print('Wall count, leaks, visible, selectable, alerted',values)
   assert values[0]>0 and values[1:]==[0,False,False,False],values
   await q.click('[data-act=attack]')
   assert await q.evaluate('!CB')
   assert await q.evaluate("""()=>{
     const f=testF,d=testD;
     d.locked=true;toggleDoor(d);d.locked=false;
     if(!doorState[1]||CB)return false;
     d.secret=true;toggleDoor(d);d.secret=false;
     if(!doorState[1]||CB)return false;
     torchLit=true;
     const blocked=!inMyLight(f.x,f.y);torchLit=false;
     CUR.familiar={kind:'cat',hp:4};SCOUT={x:tok.x,y:tok.y,seen:new Map(),heard:new Map(),doors:new Set(),rooms:[]};
     scoutLook();const safe=!SCOUT.seen.size&&!scoutDanger();
     SCOUT=null;delete CUR.familiar;
     return blocked&&safe;
   }""")
   print('PASS locked, secret, light and scout')
   for mode in ['open','click','walk']:
    if mode=='open':await q.click('[data-act=open]')
    if mode=='click':
     x,y=await q.evaluate("w2s(...doorMid(testD))")
     await q.locator('#cv').click(position=dict(x=x,y=y))
    if mode=='walk':assert await q.evaluate('walkTo(cc(32),cc(30))')
    if mode=='walk':print('Auto path',await q.evaluate('[path.length,!!CB,doorState[1]]'))
    await q.wait_for_function('!!CB',timeout=4000)
    await q.wait_for_timeout(250)
    assert await q.evaluate('CB.foes.includes(testF)&&!doorState[1]&&canSee(testF.x,testF.y)&&!path.length&&ci(tok.x)===29')
    await q.evaluate("()=>{endCombat();resetDoor()}")
    print('PASS',mode,await q.inner_text('#leave-btn'))
   assert 'moathouse' in (await q.inner_text('#leave-btn')).lower()
   assert not errors,errors
  finally:await b.close()
asyncio.run(main())
