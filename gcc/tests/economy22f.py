"""Run against the offline host and inject storage failures at commit."""
import asyncio
from lib import SETUP,fresh,FIGHTER,async_playwright
async def check(p):
    b,q,errors=await fresh(p,FIGHTER)
    try:
        q.on('console',lambda m:print(m.text[:170]) if 'Payment cancelled' in m.text else None)
        await q.evaluate("""()=>{
          CUR.levelReady='4';CUR.levelTrained='3';setPurse(CUR,{gp:10000});
          CUR.questLog={active:{'barn-rats':{step:1}},done:{}};
          saveChar(CUR);saveRet();
          window.row=trainingRows(CUR)[0];
          window.state=()=>JSON.stringify([gpText(CUR),CUR.items,CUR.questLog,CUR.level,CUR.hpMax,CUR.xpTotal,nowAbs(),localStorage.getItem(CHARS_KEY),localStorage.getItem(retKey(CUR))]);
          window.fail=(fn,key=CHARS_KEY)=>{
            const put=Storage.prototype.setItem,prior=state();
            Storage.prototype.setItem=function(k,v){if(k===key)throw Error('Quota test');return put.call(this,k,v)};
            try{fn()}finally{Storage.prototype.setItem=put}
            return prior===state()&&!localStorage.getItem('gcc-scene-payment-v1');
          };
        }""")
        for op in ['trainOne(row)','ADNDQuests.handIn("barn-rats",0)','SceneEconomy.run(()=>purchase({id:"rope",category:"supply",name:"Rope",cost:1}))']:
            assert await q.evaluate('fail(()=>'+op+')'),op
        assert await q.evaluate("""()=>{
          trainOne(row);const once=state();trainOne(row);
          return once===state()&&+CUR.level===4&&+gpText(CUR)===5500;
        }""")
        print('PASS training rollback, clock and duplicate confirmation')
        assert await q.evaluate("""()=>{
          const x=+CUR.xpTotal||0,n=CUR.items.length;
          if(!ADNDQuests.handIn('barn-rats',0))return false;
          const once=state();ADNDQuests.handIn('barn-rats',0);
          return once===state()&&+gpText(CUR)===5505&&CUR.xpTotal>x&&CUR.items.length>n;
        }""")
        print('PASS quest gold, XP, items and repeat claim')
        assert await q.evaluate("""()=>{
          const shop=PLACES.find(p=>p.id==='trader');
          openPlaceWin(shop);
          const button=win.querySelector('[data-buy]:not([disabled])');
          const was=+gpText(CUR);button.click();const once=state();button.click();
          return once===state()&&+gpText(CUR)<was;
        }""")
        print('PASS shop and stale click')
        assert await q.evaluate("""()=>{
          CUR.pendingCoins={gp:100};saveChar(CUR);
          if(!fail(bankTreasure)||pendingValue()!==100)return false;
          bankTreasure();const xp=CUR.xpTotal;bankTreasure();
          return !pendingValue()&&xp===CUR.xpTotal;
        }""")
        print('PASS treasure XP rollback and repeat settlement')
        assert await q.evaluate("""()=>{
          const k=retKey(CUR),before=localStorage.getItem(k);
          const j={id:CUR._id,ret:k,token:'incomplete',undo:[[k,before]]};
          localStorage.setItem('gcc-scene-payment-v1',JSON.stringify(j));
          localStorage.setItem(k,'{}');SceneEconomy.recover();
          if(localStorage.getItem(k)!==before)return false;
          j.token=CUR._payment;j.undo=[[k,null]];
          localStorage.setItem('gcc-scene-payment-v1',JSON.stringify(j));
          SceneEconomy.recover();return localStorage.getItem(k)===before;
        }""")
        print('PASS interrupted save before and after receipt')
        assert await q.evaluate("""()=>{
          const coins={cp:0,sp:0,ep:0,gp:17,pp:0},c={id:'test',name:'Chest',kind:'body',items:[],coins};
          LOOT.push(c);saveLoot();lootWin(c);
          const was=+gpText(CUR);
          if(!fail(()=>$('loot-take').click())||c.coins.gp!==17)return false;
          $('loot-take').click();
          return c.coins.gp===0&&+gpText(CUR)===was+17;
        }""")
        print('PASS loot rollback and retry')
        assert await q.evaluate("""()=>{
          const item={...mountDef('hippogriff'),id:'hippogriff',mount:true,cost:20};
          const n=RET.mounts.length,before=+gpText(CUR);
          if(!fail(()=>SceneEconomy.run(()=>purchase(item)))||RET.mounts.length!==n)return false;
          if(!fail(()=>SceneEconomy.run(()=>purchase(item)),retKey(CUR)))return false;
          SceneEconomy.run(()=>purchase(item));
          return RET.mounts.length===n+1&&lj(retKey(CUR)).mounts.length===n+1&&+gpText(CUR)===before-20;
        }""")
        print('PASS mount purchase and both failure points')
        await q.evaluate(SETUP,dict(pc=3,w=0))
        assert await q.evaluate("""()=>{
          CB.foes.forEach(f=>{f.dead=true;f.hp=0;f.xpPaid=false});
          saveFoes();
          if(!fail(endCheck)||!$('retry-xp')||CB.foes.some(f=>f.xpPaid))return false;
          const before=+CUR.xpTotal;
          $('retry-xp').click();
          const xp=+CUR.xpTotal;
          payOvercome();
          return !CB&&xp>before&&xp===+CUR.xpTotal;
        }""")
        print('PASS interrupted victory and XP retry')
        assert await q.evaluate("""()=>{
          const all=allChars();all.find(c=>c._id===CUR._id)._payment='other';
          localStorage.setItem(CHARS_KEY,JSON.stringify(all));
          const before=state();
          SceneEconomy.run(()=>purchase({name:'Sack',cost:10,category:'supply'}));saveChar(CUR);
          return before===state();
        }""")
        print('PASS stale character blocked')
        assert not errors,errors
    finally:await b.close()
async def main():
    async with async_playwright() as p:await check(p)
if __name__=='__main__':asyncio.run(main())
