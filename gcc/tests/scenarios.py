import re
from lib import *

REG = []
def scenario(f):
    REG.append(f)
    return f

SP = dict(FIGHTER, tag='sp', profs=['Spear', 'Long Sword'], weapons=['Spear', 'Long Sword'])
SW = dict(FIGHTER, tag='sw', profs=['Long Sword'], weapons=['Long Sword'])
SD = dict(FIGHTER, tag='sd', profs=['Long Sword', 'Dagger'], weapons=['Long Sword', 'Dagger'])
AL_SWORD = "()=>{AL.melee={id:'long_sword',name:'Long sword',dmg:'1d8'};}"

def attacked(log, who):
    return [x for x in log if re.search(who + r' attacks', x)]


@scenario
async def spear_strikes_past_a_friend(p):
    """A spear strikes past an ally standing between wielder and foe (1.6.10.5)."""
    b, pg, errs = await fresh(p, SP)
    await scene(pg, {'pc': 2, 'w': 0, 'ally': 1, 'stay': True})
    r = await pg.evaluate("()=>({mode:attackMode(F0),reach:canReach(ME0,F0)})")
    assert r['mode'] == 'strike' and r['reach'], r
    await pg.evaluate("()=>{FEED.log=[];pcAttack(F0)}")
    await pg.wait_for_timeout(400)
    assert attacked(await pg.evaluate(LOG), 'Grunk'), 'no attack was made'
    await b.close(); return errs


@scenario
async def sword_behind_a_friend_steps_round(p):
    """A short weapon behind an ally steps to a clear square (within 10 ft) and strikes."""
    b, pg, errs = await fresh(p, SP)
    await scene(pg, {'pc': 2, 'w': 1, 'ally': 1, 'stay': True})
    r = await pg.evaluate("()=>({mode:attackMode(F0),reach:canReach(ME0,F0)})")
    assert r['mode'] == 'shift' and not r['reach'], r
    await pg.evaluate("()=>{FEED.log=[];pcAttack(F0)}")
    await pg.wait_for_timeout(1500)
    r = await pg.evaluate("()=>({reach:canReach(ME0,F0),moved:CB.moved})")
    assert r['reach'], r
    assert attacked(await pg.evaluate(LOG), 'Grunk'), 'no attack after the step'
    await b.close(); return errs


@scenario
async def self_run_companion_steps_round(p):
    """A companion with a short weapon behind the PC steps round to reach the foe."""
    b, pg, errs = await fresh(p, SP)
    await scene(pg, {'pc': 1, 'w': 1, 'ally': 2})
    await pg.evaluate(AL_SWORD)
    await pg.evaluate("()=>{FEED.log=[];pcAttack(F0)}")
    await pg.wait_for_timeout(2500)
    assert await pg.evaluate("()=>canReach(AL,F0)"), 'companion never got to the foe'
    await b.close(); return errs


@scenario
async def hover_t_marks_and_never_attacks(p):
    """Hover + T marks a foe; no blow, no turn change."""
    b, pg, errs = await fresh(p, SP)
    await scene(pg, {'pc': 1, 'w': 1})
    r = await pg.evaluate("""()=>{F1.x=stepX(0);F1.y=F0.y+3*(2/3);draw();const hp0=F1.hp;HOVER=[F1.x,F1.y];
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'t'}));return {marked:CB.target===F1,hpSame:F1.hp===hp0,phase:CB.phase};}""")
    assert r == {'marked': True, 'hpSame': True, 'phase': 'pc'}, r
    await b.close(); return errs


@scenario
async def click_foe_marks_only(p):
    """A click on a foe marks it; Esc clears; key 1 then attacks the mark."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 1, 'w': 0, 'ally': 1, 'ay': 2, 'stay': True})
    await pg.evaluate("()=>{F1.x=stepX(1);F1.y=F0.y-2*(2/3);FEED.log=[];CB.target=null;CB.tg={};barState();draw();}")
    names = await pg.evaluate("()=>CB.foes.map(f=>f.name)")
    assert any(re.search(r'#1$', n) for n in names) and any(re.search(r'#2$', n) for n in names), names
    x, y = await screen_pos(pg, "F1"); hp = await pg.evaluate("()=>F1.hp")
    await pg.mouse.click(x, y); await pg.wait_for_timeout(300)
    r = await pg.evaluate("(hp)=>({marked:CB.target===F1,hpSame:F1.hp===hp,phase:CB.phase})", hp)
    assert r == {'marked': True, 'hpSame': True, 'phase': 'pc'}, r
    x, y = await screen_pos(pg, "AL"); await pg.mouse.click(x, y); await pg.wait_for_timeout(300)
    r = await pg.evaluate("()=>({phase:CB.phase,actor:actorNow()===ME0})")
    assert r == {'phase': 'pc', 'actor': True}, r
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
    assert await pg.evaluate("()=>CB.target===null"), 'Esc did not clear the mark'
    x, y = await screen_pos(pg, "F0"); await pg.mouse.click(x, y); await pg.wait_for_timeout(200)
    await pg.keyboard.press('1'); await pg.wait_for_timeout(600)
    assert attacked(await pg.evaluate(LOG), 'Grunk'), 'key 1 did not attack the mark'
    await b.close(); return errs


@scenario
async def named_target_binds_the_attack(p):
    """A declared target is THE target: another foe is never struck instead."""
    b, pg, errs = await fresh(p, SD)
    await scene(pg, {'pc': 1, 'w': 0})
    r = await pg.evaluate("""()=>{F1.x=stepX(1);F1.y=F0.y+2*(2/3);CB.decl[fk(ME0)]={k:'attack',tgt:F0};const o={bound:boundTgt(ME0)===F0};
      const hp=F1.hp;pcAttack(F1);o.f1Untouched=F1.hp===hp;markFoe(F1);o.markKept=CB.target===F0;return o;}""")
    assert r == {'bound': True, 'f1Untouched': True, 'markKept': True}, r
    await b.close(); return errs


@scenario
async def dropping_a_token_on_a_foe_does_not_attack(p):
    b, pg, errs = await fresh(p, SD)
    await scene(pg, {'pc': 1, 'w': 0})
    await pg.evaluate("()=>{F1.x=stepX(1);F1.y=F0.y+2*(2/3);CB.decl[fk(ME0)]={k:'attack',tgt:F0};}")
    a = await screen_pos(pg, "{x:tok.x,y:tok.y}"); t = await screen_pos(pg, "F0")
    hp, cell = await pg.evaluate("()=>[F0.hp,String(cellOf(ME0))]")
    await pg.mouse.move(*a); await pg.mouse.down(); await pg.mouse.move(t[0] - 3, t[1] - 3); await pg.mouse.move(*t); await pg.mouse.up()
    await pg.wait_for_timeout(500)
    r = await pg.evaluate("(o)=>({hpSame:F0.hp===o[0],cellSame:String(cellOf(ME0))===o[1],phase:CB.phase})", [hp, cell])
    assert r == {'hpSame': True, 'cellSame': True, 'phase': 'pc'}, r
    await b.close(); return errs


@scenario
async def drag_moves_the_token_one_square(p):
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 1, 'w': 0})
    a = await screen_pos(pg, "{x:tok.x,y:tok.y}"); t = await screen_pos(pg, "{x:tok.x,y:tok.y+(2/3)}")
    before = await pg.evaluate("()=>String(cellOf(ME0))")
    await pg.mouse.move(*a); await pg.mouse.down(); await pg.mouse.move((a[0] + t[0]) / 2, (a[1] + t[1]) / 2 + 4); await pg.mouse.move(*t)
    await pg.mouse.up(); await pg.wait_for_timeout(900)
    assert await pg.evaluate("(b)=>String(cellOf(ME0))!==b", before), 'token did not move'
    await b.close(); return errs


@scenario
async def shift_up_to_10ft_then_attack(p):
    """Shift 10 ft (three squares) and still attack; shifting further ends the turn (1.6.2)."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 3, 'w': 0})
    await pg.evaluate("()=>{tok.y=F0.y+3*(2/3);}")
    await pg.evaluate("()=>{FEED.log=[];combatMoveTo(tok.x,tok.y-3*(2/3))}"); await pg.wait_for_timeout(1000)
    await pg.evaluate("()=>pcAttack(F0)"); await pg.wait_for_timeout(500)
    assert attacked(await pg.evaluate(LOG), 'Grunk'), 'attack after a 10 ft shift was refused'
    await b.close()
    b, pg, errs2 = await fresh(p, SW)
    await scene(pg, {'pc': 3, 'w': 0})
    await pg.evaluate("()=>{tok.y=F0.y+3*(2/3);FEED.log=[];combatMoveTo(tok.x,tok.y-2*(2/3))}"); await pg.wait_for_timeout(900)
    await pg.evaluate("()=>combatMoveTo(tok.x,tok.y-2*(2/3))"); await pg.wait_for_timeout(1200)
    assert not attacked(await pg.evaluate(LOG), 'Grunk'), 'moving over 10 ft still allowed an attack'
    await b.close(); return errs + errs2


@scenario
async def fleeing_behind_a_friend_draws_no_blow(p):
    """Only foes that can reach you get the +4 blow when you flee."""
    b, pg, errs = await fresh(p, SD)
    await scene(pg, {'pc': 2, 'w': 0, 'ally': 1, 'stay': True})
    await pg.evaluate(AL_SWORD)
    await pg.evaluate("()=>{CB.decl[fk(ME0)]={k:'flee'};FEED.log=[];}")
    r = await pg.evaluate("()=>({melee:inMelee(F0,ME0),reach:canReach(F0,ME0)})")
    assert r['reach'] is False, r
    await pg.evaluate("()=>pcFlee()"); await pg.wait_for_timeout(900)
    log = await pg.evaluate(LOG)
    assert not [x for x in log if re.search(r'strikes|bites at', x)], log
    await b.close(); return errs


@scenario
async def throw_then_move(p):
    """Hurling a missile weapon is not melee; the thrower may still move."""
    b, pg, errs = await fresh(p, SD)
    await scene(pg, {'pc': 6, 'w': 1})
    await pg.evaluate("()=>{CB.decl[fk(ME0)]={k:'missile'};FEED.log=[];pcAttack(F0);}"); await pg.wait_for_timeout(500)
    await pg.evaluate("()=>combatMoveTo(tok.x-2*(2/3),tok.y)"); await pg.wait_for_timeout(900)
    assert await pg.evaluate("()=>CB.threw && CB.moved>0"), 'could not move after a throw'
    await b.close(); return errs


@scenario
async def charge_and_close_in_controls(p):
    """Mark a distant foe: the button names the charge and its roll, Close in moves without attacking."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 6, 'w': 0})
    await pg.wait_for_timeout(2000)   # let any step the foe is taking finish
    await pg.evaluate("()=>{F0.x=16.5;F0.y=31.5;tok.x=F0.x+6*(2/3);tok.y=F0.y;visCache=null;draw();FEED.log=[];markFoe(F0);}")   # the foe may have moved at the start of the fight
    bar = await pg.evaluate(BAR)
    assert bar['atk'] and 'Charge' in bar['atk'] and 'needs' in bar['atk'] and bar['close'], bar
    a = await screen_pos(pg, "{x:tok.x,y:tok.y}"); t = await screen_pos(pg, "{x:F0.x+1*(2/3),y:F0.y+1*(2/3)}")
    await pg.mouse.move(*a); await pg.mouse.down(); await pg.mouse.move((a[0] + t[0]) / 2, a[1] + 3); await pg.mouse.move(*t); await pg.wait_for_timeout(200)
    lab = await pg.evaluate("()=>TDRAG&&TDRAG.plan&&TDRAG.plan.label")
    assert lab and 'ft' in lab, lab
    await pg.mouse.move(*a); await pg.mouse.up(); await pg.wait_for_timeout(300)
    assert await pg.evaluate("()=>CB.moved")==0 and await pg.evaluate("()=>CB.phase")=='pc', 'cancelled drag moved the token'
    before = await pg.evaluate("()=>String(cellOf(ME0))")
    await pg.click('[data-cact="close"]'); await pg.wait_for_timeout(1500)
    assert await pg.evaluate("(b)=>String(cellOf(ME0))!==b", before), 'Close in did not move'
    assert not attacked(await pg.evaluate(LOG), 'Grunk'), 'Close in attacked'
    await b.close(); return errs


SPEC_CASES = [
 ('L1 sword spec, sword (3/2)', {'lvl': 1, 'spec': 'Long Sword'}, 0, {1: 2, 2: 1, 3: 2}),
 ('L7 sword spec (2/1)', {'lvl': 7, 'spec': 'Long Sword'}, 0, {1: 2, 2: 2}),
 ('L13 sword spec, dagger in hand (2/1, no bonus)', {'lvl': 13, 'spec': 'Long Sword'}, 2, {1: 2, 2: 2}),
]

@scenario
async def weapon_specialisation_attack_rates(p):
    """Attacks per round follow Table 1.3.13a."""
    b, pg, errs = await open_game(p)
    base = {'cls': 'Fighter', 'lvl': 1, 'profs': ['Long Sword', 'Long Bow', 'Dagger', 'Light Crossbow', 'Heavy Crossbow'],
            'spec': '', 'weapons': ['Long Sword', 'Long Bow', 'Dagger']}
    for n, (title, o, w, want) in enumerate(SPEC_CASES):
        cid = await pg.evaluate(MK, dict(base, tag='s%d' % n, name='S%d' % n, **o))
        await pg.evaluate("(id)=>enterWorld(id)", cid); await pg.wait_for_timeout(1500)
        out = await fight(pg, max(want), w)
        cnt = {}; rd = 0
        for x in out:
            m = re.search(r'Round (\d+) —', x)
            if m: rd = int(m.group(1)); cnt[rd] = 0
            if re.search(r'(attacks|shoots at) Giant frog', x): cnt[rd] = cnt.get(rd, 0) + 1
        for r, n_ in want.items():
            assert cnt.get(r) == n_, (title, cnt, want)
    await b.close(); return errs


CHARGE = "()=>{const c=cellOf(ME0);FEED.log=[];Math.random=()=>0.99;F0.hp=F0.hpMax=999;foeChargeTo(F0,ME0,[c[0]+1,c[1]]);}"
DOUBLES = "()=>FEED.log.join(' ').includes('× 2')"


@scenario
async def set_weapon_strikes_first_for_double(p):
    """A spear set against a charge strikes the charger first and doubles damage (1.6.2.10)."""
    b, pg, errs = await fresh(p, SP)
    await scene(pg, {'pc': 6, 'w': 0})
    await pg.evaluate("()=>{CB.decl[fk(ME0)]={k:'set'};}")
    await pg.evaluate(CHARGE); await pg.wait_for_timeout(300)
    log = await pg.evaluate(LOG)
    assert any('set against the charge' in x for x in log), log
    assert await pg.evaluate(DOUBLES), 'a set weapon that hit did not double damage'
    await b.close(); return errs


@scenario
async def longer_weapon_strikes_first_without_double(p):
    """A longer weapon strikes first against a charge, with no extra damage (1.6.2.1)."""
    b, pg, errs = await fresh(p, SP)
    await scene(pg, {'pc': 6, 'w': 0})
    await pg.evaluate("()=>{CB.decl[fk(ME0)]={k:'attack',tgt:F0};}")
    await pg.evaluate(CHARGE); await pg.wait_for_timeout(300)
    log = await pg.evaluate(LOG)
    assert any('is longer' in x and 'strike first' in x for x in log), log
    assert any('Damage' in x for x in log), 'the first strike never hit, so the test proves nothing'
    assert not await pg.evaluate(DOUBLES), 'a longer weapon doubled damage'
    await b.close(); return errs


@scenario
async def every_scene_loads_from_the_registry(p):
    """Hommlet, the moathouse and the abbey load, with their levels and places."""
    b, pg, errs = await fresh(p, SW)
    assert await pg.evaluate("()=>Object.keys(SCENES)") == ['hommlet', 'moathouse', 'abbey']
    want = {'hommlet': None, 'moathouse': '1st-floor', 'abbey': 'abbey'}
    for sc, lv in want.items():
        r = await pg.evaluate("async(s)=>{await loadScene(s);return {SC,LV,places:PLACES.length,name:SCENES[s].name}}", sc)
        assert r['SC'] == sc and r['LV'] == lv and r['places'] > 0, r
    await b.close(); return errs


@scenario
async def world_map_shows_the_same_sites(p):
    """The world map's playable sites sit on the same subhexes as before the registry."""
    b, pg, errs = await open_game(p)
    await pg.goto('http://game.local/greyhawk-map.html', wait_until='domcontentloaded')
    await pg.wait_for_timeout(4000)
    r = await pg.evaluate("()=>GH_SITES.map(s=>{const c=siteCell(s);return [s.scene,s.name,c&&c.Q,c&&c.R]})")
    assert r == [['hommlet', 'Hommlet', -160, 70], ['moathouse', 'the Moathouse', -159, 69], ['abbey', 'the Abbey', -140, 60]], r
    await b.close(); return errs


@scenario
async def shift_click_routes_through_a_stop(p):
    """Click picks a destination; Shift-click goes on through it; Backspace takes the stop back; the stop is kept for Set out."""
    b, pg, errs = await open_game(p)
    await pg.goto('http://game.local/greyhawk-map.html', wait_until='domcontentloaded')
    await pg.wait_for_timeout(5000)
    await pg.evaluate("()=>{GHMapHost.setScale('local')}"); await pg.wait_for_timeout(2500)
    where = """(a)=>{const SD=GCCSubhexData,p=partySub(),q=SD.subhexSvgCenter(p.Q+a[0],p.R+a[1]),s=stageToScreen(mapToStage(q.x,q.y));return [s.x,s.y];}"""
    state = "()=>subhexDest?{to:[subhexDest.Q,subhexDest.R],via:(subhexDest.via||[]).map(w=>[w.Q,w.R]),cells:subhexDest.rt.cells.map(c=>[c.Q,c.R])}:null"

    async def click(d, shift):
        x, y = await pg.evaluate(where, d)
        if shift: await pg.keyboard.down('Shift')
        await pg.mouse.click(x, y)
        if shift: await pg.keyboard.up('Shift')
        await pg.wait_for_timeout(400)
    await click([3, 0], False)
    one = await pg.evaluate(state)
    assert one['via'] == [], one
    await click([3, 3], True)
    two = await pg.evaluate(state)
    assert two['via'] == [one['to']] and one['to'] in two['cells'] and len(two['cells']) > len(one['cells']), two
    await pg.keyboard.press('Backspace'); await pg.wait_for_timeout(300)
    assert (await pg.evaluate(state))['to'] == one['to']
    await click([3, 3], True)
    await pg.click('.rc-go'); await pg.wait_for_timeout(1500)
    goal = await pg.evaluate("()=>partyGoal()")
    assert goal and [goal['Q'], goal['R']] == two['to'] and goal['via'] == [], goal
    await b.close(); return errs


@scenario
async def crossings_show_on_the_3_mile_map_and_the_editor_fixes_them(p):
    """A road or trail meeting a river shows a faint '?' until it has a bridge, ford or ferry; players only see it inside the revealed area."""
    b, pg, errs = await open_game(p)
    await pg.goto('http://game.local/greyhawk-map.html', wait_until='domcontentloaded')
    await pg.wait_for_timeout(5000)
    await pg.evaluate("()=>{document.body.classList.add('gh-gm');GHMapHost.setScale('local')}"); await pg.wait_for_timeout(2500)
    await pg.evaluate("""()=>{const x=subhexCrossings()[0].at,SD=GCCSubhexData,c=SD.subhexSvgCenter(x.Q,x.R),s=mapToStage(c.x,c.y);state.zoom=Math.max(state.zoom,18);const w=document.getElementById('map-wrap');state.panX=w.clientWidth/2-s.x*state.zoom;state.panY=w.clientHeight/2-s.y*state.zoom;applyTransform();}""")
    await pg.wait_for_timeout(1000)
    shown = await pg.evaluate("()=>{drawCrossings();return document.querySelectorAll('#crossing-layer > g').length}")
    assert shown == await pg.evaluate("()=>subhexCrossings().length") and shown > 0, shown
    await pg.evaluate("()=>{document.body.classList.remove('gh-gm');GCCFog.shouldFogSubhex=()=>true;drawCrossings()}")
    assert await pg.evaluate("()=>document.querySelectorAll('#crossing-layer > g').length") == 0
    await pg.evaluate("()=>{GCCFog.shouldFogSubhex=()=>false;drawCrossings()}")
    assert await pg.evaluate("()=>document.querySelectorAll('#crossing-layer > g').length") > 0
    await pg.evaluate("()=>{document.body.classList.add('gh-gm')}")
    await pg.click('text=Edit map'); await pg.wait_for_timeout(1500)
    assert 'he-subhex' in await pg.evaluate("()=>document.getElementById('hex-edit-panel').className")
    await pg.click('[data-hs-tab=paths]'); await pg.wait_for_timeout(500)
    await pg.evaluate("()=>{document.querySelector('.hs-world').open=true}")
    await pg.click('[data-hs-world]'); await pg.wait_for_timeout(300)
    await pg.click('[data-hs-takeover]'); await pg.wait_for_timeout(1200)
    assert await pg.query_selector('.hs-notice'), 'no crossing notice on the path'
    open0 = await pg.evaluate("()=>subhexCrossings().filter(x=>x.kind==='unknown').length")
    await pg.click('[data-hs-xfix=ford]'); await pg.wait_for_timeout(1200)
    after = await pg.evaluate("()=>[subhexCrossings().filter(x=>x.kind==='unknown').length, subhexCrossings().filter(x=>x.kind==='ford').length]")
    assert after == [open0 - 1, 1], (open0, after)
    await b.close(); return errs


@scenario
async def dragging_an_unselected_road_takes_it_over_and_bends_it(p):
    """One press-and-drag on a road drawn from the 30-mile map takes it over and bends it; dragging an unselected subhex path picks it and bends it."""
    b, pg, errs = await open_game(p)
    await pg.goto('http://game.local/greyhawk-map.html', wait_until='domcontentloaded')
    await pg.wait_for_timeout(5000)
    await pg.evaluate("()=>{document.body.classList.add('gh-gm');GHMapHost.setScale('local')}"); await pg.wait_for_timeout(2500)
    await pg.evaluate("""()=>{const x=subhexCrossings()[0].at,SD=GCCSubhexData,c=SD.subhexSvgCenter(x.Q,x.R),s=mapToStage(c.x,c.y);state.zoom=Math.max(state.zoom,18);const w=document.getElementById('map-wrap');state.panX=(w.clientWidth-300)/2-s.x*state.zoom;state.panY=w.clientHeight/2-s.y*state.zoom;applyTransform();}""")
    await pg.wait_for_timeout(800)
    await pg.click('text=Edit map'); await pg.wait_for_timeout(1500)
    await pg.click('[data-hs-tab=paths]'); await pg.wait_for_timeout(400)
    spot = """()=>{for(const el of document.querySelectorAll('#path-overlay path.path-track, #path-overlay path.path-road')){const L=el.getTotalLength(),m=el.getScreenCTM();
      for(let f=0;f<1;f+=.01){const q=el.getPointAtLength(L*f),pt=new DOMPoint(q.x,q.y).matrixTransform(m);if(pt.x>80&&pt.x<900&&pt.y>220&&pt.y<700)return [pt.x,pt.y];}}return null}"""
    pt = await pg.evaluate(spot); assert pt, 'no road on screen'
    assert await pg.evaluate("()=>GCCSubhexPaths.listPaths().length") == 0
    async def drag(x, y):
        await pg.mouse.move(x, y); await pg.mouse.down()
        await pg.mouse.move(x + 15, y + 8, steps=3); await pg.mouse.move(x + 50, y + 110, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(600)
    await drag(*pt)
    n1 = await pg.evaluate("()=>GCCSubhexPaths.listPaths().length"); assert n1 >= 1, 'the road was not taken over'
    assert await pg.query_selector('.hs-pin'), 'the taken-over path is not selected'
    pid = await pg.evaluate("()=>GCCSubhexPaths.listPaths()[0].id")
    n0 = await pg.evaluate("(id)=>GCCSubhexPaths.getPath(id).cells.length", pid)
    # an unselected subhex path: click empty ground to deselect, then press and drag on it again
    await pg.keyboard.press('Escape')
    await pg.evaluate("()=>{document.querySelector('[data-hs-tab=lakes]').click();document.querySelector('[data-hs-tab=paths]').click()}")
    await pg.wait_for_timeout(300)
    pt = await pg.evaluate(spot)
    if pt:
        await drag(*pt)
        n1b = await pg.evaluate("(id)=>GCCSubhexPaths.getPath(id).cells.length", pid)
        assert n1b != n0 or await pg.query_selector('.hs-pin'), 'drag on an unselected subhex path did nothing'
    await b.close(); return errs


@scenario
async def snap_ends_runs_a_road_into_its_settlement(p):
    """A road that stops short of a town, village or city is carried on into that settlement's subhex by Snap ends."""
    b, pg, errs = await open_game(p)
    await pg.goto('http://game.local/greyhawk-map.html', wait_until='domcontentloaded')
    await pg.wait_for_timeout(5000)
    await pg.evaluate("()=>{document.body.classList.add('gh-gm');GHMapHost.setScale('local')}"); await pg.wait_for_timeout(2500)
    site = await pg.evaluate("""()=>{const x=subhexCrossings()[0].at;GCCSubhexData.setSubhexOverride(x.Q+20,x.R,{feature:{kind:'town',name:'Testville'}});const s=GCCSubhexData.settlementCells();return s.length?s[0]:null}""")
    assert site, 'no settlement pinned on a subhex'
    await pg.evaluate("""(s)=>{const p=GCCSubhexPaths.createPath('road','Snap test road');for(let i=9;i>=4;i--)GCCSubhexPaths.appendCell(p.id,s.Q-i,s.R);
      const c=GCCSubhexData.subhexSvgCenter(s.Q,s.R),t=mapToStage(c.x,c.y);state.zoom=Math.max(state.zoom,18);const w=document.getElementById('map-wrap');state.panX=(w.clientWidth-300)/2-t.x*state.zoom;state.panY=w.clientHeight/2-t.y*state.zoom;applyTransform();}""", site)
    await pg.wait_for_timeout(800)
    await pg.evaluate("()=>document.getElementById('btn-hex-edit').click()"); await pg.wait_for_timeout(1500)
    await pg.click('[data-hs-tab=paths]'); await pg.wait_for_timeout(400)
    await pg.click('[data-hs-path]'); await pg.wait_for_timeout(300)
    await pg.click('[data-hs-pact=snap]'); await pg.wait_for_timeout(600)
    end = await pg.evaluate("()=>{const p=GCCSubhexPaths.listPaths().find(x=>x.name==='Snap test road');return p.cells[p.cells.length-1]}")
    assert (end['Q'], end['R']) == (site['Q'], site['R']), (end, site)
    await b.close(); return errs


@scenario
async def painted_terrain_shows_while_editing_even_under_player_preview(p):
    """Painting hills on the 3-mile map changes what the GM sees, also when the player-preview fog is on."""
    b, pg, errs = await open_game(p)
    await pg.goto('http://game.local/greyhawk-map.html', wait_until='domcontentloaded')
    await pg.wait_for_timeout(5000)
    await pg.evaluate("()=>{document.body.classList.add('gh-gm');GHMapHost.setScale('local')}"); await pg.wait_for_timeout(2500)
    await pg.evaluate("""()=>{const x=subhexCrossings()[0].at,SD=GCCSubhexData,c=SD.subhexSvgCenter(x.Q,x.R),s=mapToStage(c.x,c.y);state.zoom=Math.max(state.zoom,18);const w=document.getElementById('map-wrap');state.panX=(w.clientWidth-300)/2-s.x*state.zoom;state.panY=w.clientHeight/2-s.y*state.zoom;applyTransform();}""")
    await pg.wait_for_timeout(800)
    await pg.evaluate("()=>{GCCFog.setPlayerView(false);GCCFog.setPlayerView=()=>{};GCCFog.setPreview(true);document.getElementById('btn-hex-edit').click()}"); await pg.wait_for_timeout(1500)
    await pg.click('[data-hs-tab=paint]'); await pg.click('[data-hs-terrain=hills]'); await pg.wait_for_timeout(200)
    await pg.mouse.move(450, 450); await pg.mouse.down(); await pg.mouse.move(480, 460, steps=5); await pg.mouse.up(); await pg.wait_for_timeout(1200)
    seen = await pg.evaluate("""()=>{const o=GCCSubhexData.exportOverrides();const k=Object.keys(o).find(x=>o[x].terrain==='hills');if(!k)return 'nothing painted';const [,Q,R]=k.split('_').map(Number);const a=subhexArt.find(c=>c.Q===Q&&c.R===R);return a?a.t+(a.veiled?' veiled':''):'cell not drawn'}""")
    assert seen == 'hills', seen
    await b.close(); return errs


@scenario
async def a_feature_can_be_edited_and_its_name_shows_on_the_map(p):
    """A placed town can be renamed, retyped and noted from its card, and a named feature is labelled on the 3-mile map."""
    b, pg, errs = await open_game(p)
    await pg.goto('http://game.local/greyhawk-map.html', wait_until='domcontentloaded')
    await pg.wait_for_timeout(5000)
    await pg.evaluate("()=>{document.body.classList.add('gh-gm');GHMapHost.setScale('local')}"); await pg.wait_for_timeout(2500)
    await pg.evaluate("""()=>{const x=subhexCrossings()[0].at,SD=GCCSubhexData,c=SD.subhexSvgCenter(x.Q,x.R),s=mapToStage(c.x,c.y);state.zoom=Math.max(state.zoom,18);const w=document.getElementById('map-wrap');state.panX=(w.clientWidth-300)/2-s.x*state.zoom;state.panY=w.clientHeight/2-s.y*state.zoom;applyTransform();}""")
    await pg.wait_for_timeout(800)
    await pg.evaluate("()=>{GCCFog.setPlayerView(false);GCCFog.setPlayerView=()=>{};document.getElementById('btn-hex-edit').click()}"); await pg.wait_for_timeout(1500)
    await pg.click('[data-hs-tab=features]'); await pg.click('[data-hs-feature=town]'); await pg.wait_for_timeout(200)
    await pg.mouse.click(420, 480); await pg.wait_for_timeout(800)
    cell = await pg.evaluate("()=>{const o=GCCSubhexData.exportOverrides();const k=Object.keys(o).find(x=>o[x].feature&&o[x].feature.kind==='town');return k?k.split('_').slice(1).map(Number):null}")
    assert cell, 'no town placed'
    await pg.click('[data-hs-feature=town]'); await pg.wait_for_timeout(200)
    await pg.mouse.click(420, 480); await pg.wait_for_timeout(500)
    assert await pg.query_selector('[data-hs-fkind]'), 'no feature fields on the card'
    await pg.select_option('[data-hs-fkind]', 'landmark')
    await pg.fill('[data-hs-fnm]', 'Gnome Vale'); await pg.press('[data-hs-fnm]', 'Tab'); await pg.wait_for_timeout(1200)
    f = await pg.evaluate("([q,r])=>GCCSubhexData.peekOverride(q,r).feature", cell)
    assert f['kind'] == 'landmark' and f['name'] == 'Gnome Vale', f
    shown = await pg.evaluate("()=>[...document.querySelectorAll('#subhex-layer text')].some(t=>t.textContent==='Gnome Vale')")
    assert shown, 'the name is not drawn on the map'
    await b.close(); return errs


CLERIC = {'tag': 'cl', 'name': 'Maud', 'cls': 'Cleric', 'lvl': 9, 'profs': ['Mace'], 'spec': '', 'weapons': ['Mace']}
MEM = """()=>{CUR.spells=[{name:'Cure Serious Wounds',level:4,qty:2,cast:0,memorized:true,cls:'cleric'},{name:'Cure Critical Wounds',level:5,qty:2,cast:0,memorized:true,cls:'cleric'}];
  CUR.hpCurrent=100;saveChar(CUR);return memList(CUR).map(e=>{const I=spellInfo(CUR,e);return {name:I.name,ct:I.ct,impl:!!I.impl,lv:I.lv};});}"""


@scenario
async def cure_serious_and_critical_heal(p):
    """Cure serious wounds heals 2d8+1 and cure critical wounds 3d8+3, in a fight and outside one (PG pp. 142, 149)."""
    b, pg, errs = await fresh(p, CLERIC)
    await pg.wait_for_function("()=>!!SPB", timeout=15000)
    info = await pg.evaluate(MEM)
    assert [(i['name'], i['ct'], i['impl'], i['lv']) for i in info] == [('Cure Serious Wounds', 7, True, 4), ('Cure Critical Wounds', 8, True, 5)], info
    for idx, lo, hi in ((0, 3, 17), (1, 6, 27)):
        for _ in range(12):
            r = await pg.evaluate("(i)=>{CUR.hpCurrent=100;const e=memList(CUR)[i];e.cast=0;const why=castOoc(ME0,e,spellInfo(CUR,e),ME0);return {why:why||'',hp:curHp(),cast:e.cast};}", idx)
            assert not r['why'] and r['cast'] == 1 and lo <= r['hp'] - 100 <= hi, r
    r = await pg.evaluate("()=>{CUR.hpCurrent=199;const e=memList(CUR)[1];e.cast=0;castOoc(ME0,e,spellInfo(CUR,e),ME0);return curHp();}")
    assert r == 200, r
    tend = await pg.evaluate("()=>{CUR.hpCurrent=100;memList(CUR).forEach(e=>e.cast=0);tendWin();return document.getElementById('win').innerText;}")
    assert 'Cure serious wounds' in tend and '2d8+1' in tend and 'Cure critical wounds' in tend and '3d8+3' in tend, tend[:400]
    await pg.evaluate("()=>{const c=document.querySelector('#win [data-close]');if(c)c.click();}")
    await scene(pg, {'pc': 3, 'w': 0})
    for idx, lo, hi in ((0, 3, 17), (1, 6, 27)):
        r = await pg.evaluate("(i)=>{sj(gmKey(),{seeAll:true});CUR.hpCurrent=100;const e=memList(CUR)[i];FEED.log=[];resolveSpell({w:ME0,I:spellInfo(CUR,e),tgt:ME0});return {hp:curHp(),log:FEED.log.join(' ').replace(/<[^>]+>/g,'')};}", idx)
        assert lo <= r['hp'] - 100 <= hi and 'hit points' in r['log'], r
    await b.close(); return errs
