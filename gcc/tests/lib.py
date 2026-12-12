import os, mimetypes, re
from playwright.async_api import async_playwright

GCC = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
STRIP = re.compile(r'<[^>]+>')

MK = """(o)=>{const c={_id:'add_test_'+o.tag,_system:'add1e',characterName:o.name,race:'human',characterClass:o.cls,level:String(o.lvl),alignment:'Neutral',moveBase:'12"',hpMax:200,hpCurrent:200,
 str:16,int:10,wis:10,dex:10,con:10,cha:10,ac:2,acBase:10,acDexAdj:0,proficiencies:o.profs,specWeapon:o.spec,items:[{name:'Arrows',qty:60,weight:0.1,notes:'ammo'},{name:'Light Crossbow Bolts',qty:60,weight:0.1},{name:'Heavy Crossbow Bolts',qty:60,weight:0.1}],weapons:o.weapons.map(n=>({name:n})),savePPD:5,wealthGP:100};
 if(o.dbl)c.specDouble=true;saveChar(c);return c._id;}"""

SETUP = """async(o)=>{await loadScene('moathouse');const g=ENC.groups[0],fs=FOES.filter(f=>f.gid===g.id);fs.forEach(f=>{f.hp=f.hpMax=99;f.dead=false;});
  const f0=fs[0];window.F0=f0;window.F1=fs[1];window.stepX=d=>f0.x+d*(2/3);
  tok.x=stepX(o.pc);tok.y=f0.y;fs.slice(1).forEach((f,i)=>{f.x=f0.x-20-i;});visCache=null;localStorage.setItem(GM_KEY,'1');sj(gmKey(),{seeAll:true,invuln:true});
  CUR.wieldIdx=o.w;g._resume=true;startCombat(g,f0);
  if(o.ally!=null){const al={kind:'soldier',type:Object.keys(R9.SOLDIERS)[0],id:'zz',name:'Al',hp:60,hpMax:60,ac:5,move:90,x:stepX(o.ally),y:f0.y+(o.ay||0)*(2/3),stay:!!o.stay};defM(al);CB.allies.push(al);window.AL=al;}
  return CB.phase;}"""

LOG = "()=>FEED.log.map(x=>x.replace(/<[^>]+>/g,' ').replace(/\\s+/g,' ').slice(0,120))"
TOAST = "()=>document.getElementById('toast').textContent"
BAR = "()=>({atk:(document.querySelector('[data-cact=attack]')||{}).innerText,close:!!document.querySelector('[data-cact=close]'),end:(document.querySelector('[data-cact=end]')||{}).innerText})"

FIGHTER = {'tag': 'f', 'name': 'Grunk', 'cls': 'Fighter', 'lvl': 3, 'profs': ['Long Sword', 'Spear', 'Dagger'],
           'spec': '', 'weapons': ['Long Sword', 'Spear', 'Dagger']}


async def open_game(p):
    b = await p.chromium.launch()
    pg = await b.new_page(viewport={'width': 1400, 'height': 950})
    errs = []
    pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))

    async def handle(route):
        url = route.request.url
        if url.startswith('http://game.local/'):
            path = os.path.join(GCC, url[len('http://game.local/'):].split('?')[0])
            if os.path.isfile(path):
                ct = mimetypes.guess_type(path)[0] or 'application/octet-stream'
                if path.endswith('.js') or path.endswith('.mjs'):
                    ct = 'text/javascript'
                await route.fulfill(status=200, body=open(path, 'rb').read(), content_type=ct)
            else:
                await route.fulfill(status=404, body=b'')
        else:
            await route.abort()
    await pg.route('**/*', handle)
    await pg.goto('http://game.local/adnd-game.html', wait_until='domcontentloaded')
    await pg.wait_for_timeout(2500)
    return b, pg, errs


async def fresh(p, cfg):
    b, pg, errs = await open_game(p)
    cid = await pg.evaluate(MK, cfg)
    await pg.evaluate("(id)=>enterWorld(id)", cid)
    await pg.wait_for_timeout(1500)
    return b, pg, errs


async def to_pc(pg):
    for _ in range(80):
        st = await pg.evaluate("()=>CB?CB.phase:null")
        if st == 'pc':
            return True
        if st == 'declare':
            await pg.evaluate("()=>{if(!window.__d||window.__d!==CB.round){window.__d=CB.round;declDone();}}")
        await pg.wait_for_timeout(150)
    return False


async def scene(pg, o):
    await pg.evaluate(SETUP, o)
    assert await to_pc(pg), 'never reached the player turn'


async def screen_pos(pg, expr):
    return await pg.evaluate("()=>{const r=cv.getBoundingClientRect(),o=" + expr + ",a=w2s(o.x,o.y);return [r.left+a[0],r.top+a[1]];}")


async def fight(pg, rounds, weapon_idx=0, foe_hp=400):
    await pg.evaluate("""async(o)=>{await loadScene('moathouse');const g=ENC.groups[0],fs=FOES.filter(f=>f.gid===g.id);fs.forEach(f=>{f.hp=f.hpMax=o.hp;f.dead=false;});
      const f0=fs[0];tok.x=f0.x+(o.far?o.far:0.34);tok.y=f0.y;fs.slice(1).forEach((f,i)=>{f.x=f0.x+20+i;});CUR.wieldIdx=o.w;FEED.log=[];g._resume=true;window.__f0=f0;visCache=null;localStorage.setItem(GM_KEY,'1');sj(gmKey(),{seeAll:true,see:true,sight:true});startCombat(g,f0);}""",
                      {'hp': foe_hp, 'w': weapon_idx, 'far': 3 if weapon_idx == 1 else 0})
    done = set()
    for _ in range(400):
        st = await pg.evaluate("()=>CB?{ph:CB.phase,rd:CB.round}:null")
        if not st or st['rd'] > rounds:
            break
        if st['ph'] == 'declare' and st['rd'] not in done:
            done.add(st['rd'])
            await pg.evaluate("()=>declDone()")
        elif st['ph'] == 'pc':
            await pg.evaluate("()=>{if(!CB)return;if(CB.heroicOnly){pcWait();return;}pcAttack(window.__f0);if(CB&&CB.phase==='pc'){window.__t=(window.__t||0)+1;if(window.__t>3){window.__t=0;afterPlayer();}}else window.__t=0;}")
        await pg.wait_for_timeout(120)
    log = await pg.evaluate("()=>FEED.log.slice()")
    await pg.evaluate("()=>{if(CB)endCombat();}")
    return [re.sub(r'\s+', ' ', STRIP.sub(' ', x).replace('&nbsp;', ' ')) for x in log]
