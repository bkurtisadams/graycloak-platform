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
    assert not [x for x in log if re.search(r'(strikes|bites at|bites) (you|Grunk)', x)], log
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


TIMED = "(d)=>{CB.advSeg=1;F0.x=tok.x-d*(2/3);F0.y=tok.y;F0.dead=false;F0.hp=99;const g=grp(F0.gid);if(g)g.leash=0;F0.M=Object.assign({},F0.M,{move:120});const R=foeRoute(F0,ME0,false);CB.seg=1;CB.oi=0;CB.order=[{seg:1,foes:[F0]},{seg:6,pc:true}];F0.lastCharge=-99;FEED.log=[];foeChargeTimed(F0,ME0,R,'');return {n:R.k+1,full:R.full,arr:F0.charging?F0.charging.seg:0,reach:canReach(F0,ME0),order:CB.order.map(o=>o.seg+(o.arrive?'a':o.pc?'p':'f'))};}"


@scenario
async def distant_charge_lands_when_it_arrives(p):
    """A charger moves a tenth of its doubled move a segment and strikes in the segment it arrives (1.6.1.3)."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 14, 'w': 0})
    r = await pg.evaluate(TIMED, 14)
    assert r['arr'] > 1 and not r['reach'], r
    assert r['order'] == ['1f', str(min(r['arr'], 6)) + ('a' if r['arr'] < 6 else 'p'), str(max(r['arr'], 6)) + ('p' if r['arr'] < 6 else 'a')], r
    assert any('still closing' in x for x in await pg.evaluate(LOG)), 'no closing line'
    await pg.evaluate("()=>{CB.seg=F0.charging.seg;foeArrive(F0);}")
    assert await pg.evaluate("()=>canReach(F0,ME0)"), 'the charger never arrived'
    await b.close(); return errs


@scenario
async def near_charge_strikes_at_once(p):
    """A charger already within a segment's reach strikes in its own segment."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 6, 'w': 0})
    r = await pg.evaluate(TIMED, 6)
    assert r['arr'] == 0 and r['reach'] and r['order'] == ['1f', '6p'], r
    await b.close(); return errs


@scenario
async def held_charger_loses_the_charge(p):
    """A charger stopped before it arrives (here commanded to halt) never strikes."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 14, 'w': 0})
    r = await pg.evaluate(TIMED, 14)
    assert r['arr'] > 1, r
    await pg.evaluate("()=>{F0.cmd='halt';CB.seg=F0.charging.seg;foeArrive(F0);}")
    assert not await pg.evaluate("()=>canReach(F0,ME0)"), 'a halted charger still arrived'
    assert any('charge is broken' in x for x in await pg.evaluate(LOG)), 'no broken-charge line'
    await b.close(); return errs


@scenario
async def a_closing_charger_stands_where_it_has_got_to(p):
    """Between its start and its arrival a charger moves on a tenth of its doubled move each segment (1.6.1.3)."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 6, 'w': 0})
    r = await pg.evaluate(TIMED.replace('move:120', 'move:60'), 14)
    assert r['arr'] >= 3, r
    r2 = await pg.evaluate("""(a)=>{const d0=dist(F0,ME0);advanceChargers(a-1);return {d0,d1:dist(F0,ME0),reach:canReach(F0,ME0),moved:F0.charging.moved,want:Math.floor((a-1)*F0.charging.per)};}""", r['arr'])
    assert r2['d1'] < r2['d0'] and not r2['reach'] and r2['moved'] == r2['want'], r2
    await b.close(); return errs


@scenario
async def a_charger_slain_as_it_arrives_still_strikes(p):
    """A charger killed in the very segment it arrives (a spell landing then) still lands its blow (1.6.1.3)."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 6, 'w': 0})
    r = await pg.evaluate(TIMED, 14)
    assert r['arr'] > 1, r
    await pg.evaluate("()=>{const a=F0.charging.seg;CB.seg=a;F0.hp=0;F0.dead=true;F0.diedRound=CB.round;F0.diedSeg=a;Math.random=()=>0.99;FEED.log=[];foeArrive(F0);}")
    log = await pg.evaluate(LOG)
    assert any('charge lands in the same segment' in x for x in log), log
    assert len(log) > 1, 'no blow after the arrival line'
    await b.close(); return errs


@scenario
async def a_charger_running_into_a_henchman_is_stopped(p):
    """GM ruling 14 Dec 2026: a charger running into another enemy's reach is stopped there and charges him instead."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 6, 'w': 0, 'ally': 1, 'stay': True})
    r = await pg.evaluate(TIMED.replace('move:120', 'move:60').replace("foeChargeTimed(F0,ME0,R,'')", "AL.x=tok.x-7*(2/3);AL.y=tok.y+(2/3);foeChargeTimed(F0,ME0,R,'')"), 14)
    r2 = await pg.evaluate("""()=>{CB.oi=0;let k=2;for(;k<=10;k++){advanceChargers(k);if(F0.charging&&F0.charging.contact)break;}
      const c=F0.charging;const out={k,t:c&&c.t===AL,contact:c&&c.contact,reachPc:canReach(F0,ME0)};
      CB.seg=k;FEED.log=[];Math.random=()=>0.99;foeArrive(F0);out.log=FEED.log.join(' | ').replace(/<[^>]+>/g,'');out.noAtk=CB.noAtk.has(fk(F0)+'>'+fk(AL));return out;}""")
    assert r2['t'] and r2['contact'] == r2['k'] and not r2['reachPc'], (r, r2)
    assert 'charges Al' in r2['log'] and 'free' not in r2['log'] and not r2['noAtk'], r2
    await b.close(); return errs


@scenario
async def an_interceptor_with_a_set_spear_meets_the_charge(p):
    """GM ruling 14 Dec 2026: the interceptor is the defender, so a spear he set against a charge strikes first for double."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 6, 'w': 0, 'ally': 1, 'stay': True})
    await pg.evaluate("()=>{AL.melee={id:'spear',name:'Spear',dmg:'1d6'};CB.decl=CB.decl||{};CB.decl[fk(AL)]={k:'set'};}")
    r = await pg.evaluate(TIMED.replace('move:120', 'move:60').replace("foeChargeTimed(F0,ME0,R,'')", "AL.x=tok.x-7*(2/3);AL.y=tok.y+(2/3);foeChargeTimed(F0,ME0,R,'')"), 14)
    log = await pg.evaluate("""()=>{CB.oi=0;for(let k=2;k<=10;k++){advanceChargers(k);if(F0.charging&&F0.charging.contact){CB.seg=k;break;}}
      FEED.log=[];Math.random=()=>0.99;foeArrive(F0);return FEED.log.join(' | ').replace(/<[^>]+>/g,'');}""")
    assert 'set against the charge' in log and 'double' in log, (r, log)
    await b.close(); return errs


@scenario
async def opposing_charges_meet_in_the_segment_they_close(p):
    """You and a foe charge each other: you meet where the gap closes, and its blow moves up to that segment."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 6, 'w': 0})
    await pg.evaluate("""()=>{CB.advSeg=1;F0.x=tok.x-20*(2/3);F0.y=tok.y;F0.hp=F0.hpMax=999;F0.fx=null;F0.M=Object.assign({},F0.M,{move:60});const g=grp(F0.gid);if(g)g.leash=0;
      CB.foes.forEach(f=>{if(f!==F0){f.dead=true;f.diedRound=-9;}});CB.seg=1;CB.oi=0;CB.order=[{seg:1,pc:true},{seg:1,foes:[F0]},{seg:9,foes:[]}];
      CB.moved=0;CB.lastCharge=-99;CB.after=null;CB.phase='pc';FEED.log=[];pcAttack(F0);}""")
    await pg.wait_for_timeout(1500)
    r = await pg.evaluate("""()=>{CB.oi=1;CB.seg=1;F0.lastCharge=-99;const R=foeRoute(F0,ME0,false);foeChargeTimed(F0,ME0,R,'');
      const before=CB.order.map(o=>o.seg+(o.pcArrive?'p':o.arrive?'a':''));CB.oi=1;
      let k=2;for(;k<=10;k++){advanceChargers(k);if((F0.charging&&F0.charging.contact)||(CB.pcCharge&&CB.pcCharge.contact))break;}
      const moved=contactsDue(2);return {before,k,moved,after:CB.order.map(o=>o.seg+(o.pcArrive?'p':o.arrive?'a':'')),reach:canReach(F0,ME0),
        fc:F0.charging&&F0.charging.contact,pc:CB.pcCharge&&CB.pcCharge.contact};}""")
    assert r['reach'] and r['fc'] == r['k'] and r['pc'] == r['k'], r
    arr = [x for x in r['after'] if x.endswith('a') or x.endswith('p')]
    assert all(int(x[:-1]) == r['k'] for x in arr) and len(arr) == 2, r
    await b.close(); return errs


@scenario
async def a_fleeing_foe_is_where_its_run_has_got_to(p):
    """A routed foe runs from segment 1 at a tenth of its move a segment; a shot in between finds it part way."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 12, 'w': 0})
    r = await pg.evaluate("""()=>{CB.advSeg=2;CB.seg=2;CB.oi=0;CB.order=[{seg:2,foes:[F0]}];F0.hp=F0.hpMax=999;F0.fx=null;F0.routing=true;const g=grp(F0.gid);if(g)g.leash=0;
      const x0=[F0.x,F0.y];routeAway(F0,false);const c=F0.fleeing;if(!c)return {none:true};const m2=c.moved;advanceChargers(6);const m6=c.moved;
      return {m2,m6,per:c.per,n:c.n,fled:!!F0.fled,moved:Math.hypot(F0.x-x0[0],F0.y-x0[1])>0};}""")
    assert not r.get('none') and r['m2'] == min(r['n'] - 1, int(2 * r['per'])) and r['m6'] >= r['m2'] and not r['fled'], r
    await pg.evaluate("()=>endFlights()")
    assert await pg.evaluate("()=>!F0.fleeing"), 'the flight never ended'
    await b.close(); return errs


@scenario
async def your_charge_lands_when_you_arrive(p):
    """Your own charge from afar is still closing at your segment and strikes in the segment you arrive."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 6, 'w': 0})
    r = await pg.evaluate("""()=>{F0.x=tok.x-14*(2/3);F0.y=tok.y;F0.hp=F0.hpMax=999;const g=grp(F0.gid);if(g)g.leash=0;
      CB.seg=1;CB.oi=0;CB.order=[{seg:1,pc:true},{seg:7,foes:[F0]}];CB.moved=0;CB.lastCharge=-99;CB.after=null;CB.phase='pc';FEED.log=[];
      const m=attackMode(F0);pcAttack(F0);return {m,c:!!CB.pcCharge,order:CB.order.map(o=>o.seg+(o.pcArrive?'a':o.pc?'p':'f'))};}""")
    assert r['m'] == 'charge' and r['c'], r
    assert len(r['order']) == 3 and r['order'][1].endswith('a') and int(r['order'][1][:-1]) > 1, r
    await pg.wait_for_timeout(1500)
    assert not await pg.evaluate("()=>canReach(ME0,F0)"), 'you reached the foe at your own segment'
    await pg.evaluate("()=>{CB.oi=1;FEED.log=[];pcArrive(()=>{window.__arr=1;});}")
    await pg.wait_for_timeout(2500)
    assert await pg.evaluate("()=>canReach(ME0,F0)&&window.__arr===1"), 'never arrived'
    assert any('charges' in x for x in await pg.evaluate(LOG)), await pg.evaluate(LOG)
    await b.close(); return errs


@scenario
async def henchman_charge_lands_when_he_arrives(p):
    """A henchman's charge from afar is still closing at his segment and strikes in the segment he arrives."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 30, 'w': 0, 'ally': 6})
    await pg.evaluate(AL_SWORD)
    r = await pg.evaluate("""()=>{F0.x=AL.x-14*(2/3);F0.y=AL.y;F0.hp=F0.hpMax=999;const g=grp(F0.gid);if(g)g.leash=0;AL.stay=false;
      CB.seg=1;CB.oi=0;CB.order=[{seg:1,allies:true,list:[AL]},{seg:7,foes:[F0]}];AL.lastCharge=-99;FEED.log=[];
      CB.hturn={a:AL,surprise:false,done:()=>{window.__hd=1;},moved:0};CB.phase='hench';
      const m=henchMode(AL,F0);henchAttack(F0);return {m,c:!!(CB.aCharge&&CB.aCharge.get(AL)),order:CB.order.map(o=>o.seg+(o.aArrive?'a':o.allies?'h':'f'))};}""")
    assert r['m'] == 'charge' and r['c'], r
    assert len(r['order']) == 3 and r['order'][1].endswith('a'), r
    await pg.wait_for_timeout(1500)
    assert await pg.evaluate("()=>window.__hd===1&&!canReach(AL,F0)"), 'reached the foe at his own segment'
    await pg.evaluate("()=>{CB.oi=1;FEED.log=[];allyArrive(AL,()=>{window.__arr=1;});}")
    await pg.wait_for_timeout(2500)
    assert await pg.evaluate("()=>canReach(AL,F0)&&window.__arr===1"), 'never arrived'
    assert any('charges and hits' in x or 'misses' in x or 'Al ' in x for x in await pg.evaluate(LOG)), await pg.evaluate(LOG)
    await b.close(); return errs


HENCH = """(o)=>{const H={kind:'henchman',id:'hz',name:'Hal',classes:['fighter'],ch:{characterName:'Hal',characterClass:'Fighter',level:String(o.lvl),
    hpCurrent:90,hpMax:90,ac:3,str:17,dex:12,int:10,wis:10,con:14,cha:10,weapons:[{name:'Long Sword'}],items:[]},x:F0.x+2*(2/3),y:F0.y};
  defM(H);CB.allies.push(H);window.HN=H;RET.autoHench=true;tok.x=F0.x+12;tok.y=F0.y;
  CB.foes.forEach((f,i)=>{f.hp=f.hpMax=o.hp||999;f.dead=false;f.fx=null;f.M=Object.assign({},f.M,o.M||{});if(i>=(o.n||1)){f.dead=true;f.diedRound=-9;}else{f.x=F0.x;f.y=F0.y+i*(2/3);}});
  CB.foes.filter(f=>!f.dead).forEach(f=>{f.plan={k:'attack',tgt:H};f.planRound=CB.round;});
  return {reach:CB.foes.filter(f=>!f.dead).map(f=>canReach(H,f)),rate:aMacRate(H),segs:aSegs(H)};}"""

async def run_round(pg, until_round, on_declare=None):
    for _ in range(150):
        st = await pg.evaluate("()=>CB?{ph:CB.phase,rd:CB.round}:null")
        if not st or st['rd'] > until_round:
            return
        if st['ph'] == 'declare':
            if on_declare:
                await pg.evaluate(on_declare)
            await pg.evaluate("()=>declDone()")
        elif st['ph'] == 'pc':
            await pg.evaluate("()=>afterPlayer()")
        elif st['ph'] == 'hench':
            await pg.evaluate("()=>henchEnd()")
        await pg.wait_for_timeout(120)


@scenario
async def henchman_gets_the_melee_attack_combination(p):
    """A 13th-level fighter henchman strikes in segments 1 and 10, as the PC would (1.3.4.3)."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 6, 'w': 0})
    r = await pg.evaluate(HENCH, {'lvl': 13})
    assert r['rate'] == 2 and r['segs'] == [1, 10] and r['reach'][0], r
    await pg.evaluate("()=>{FEED.log=[];afterPlayer();}")
    await run_round(pg, 1)
    await run_round(pg, 2)
    log = await pg.evaluate(LOG)
    assert any('Hal ’s next attack' in x or "Hal's next attack" in x or 'next attack' in x for x in log), log
    order = await pg.evaluate("()=>CB?CB.order.filter(o=>o.list&&o.list.includes(HN)&&!o.heroic).map(o=>o.seg+':'+(o.mac||0)):[]")
    assert order in ([], ['1:1', '10:2']), order
    await b.close(); return errs


@scenario
async def henchman_makes_a_heroic_assault(p):
    """A fighter henchman facing two or more weak foes in reach makes a heroic assault in segment 1, one blow each."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 6, 'w': 0})
    r = await pg.evaluate(HENCH, {'lvl': 3, 'n': 2, 'hp': 999, 'M': {'hp': '1d6'}})
    assert all(r['reach']), r
    await pg.evaluate("()=>{FEED.log=[];afterPlayer();}")
    await run_round(pg, 2)
    log = await pg.evaluate(LOG)
    i = next((k for k, x in enumerate(log) if 'heroic assault' in x), -1)
    assert i >= 0, log
    assert len([x for x in log[i + 1:i + 3] if 'Hal' in x]) == 2, log[i:i + 4]
    await b.close(); return errs


@scenario
async def a_commanded_henchman_heroic_assault_only_when_ordered(p):
    """GM ruling 14 Dec 2026: a henchman you command makes a heroic assault only when you declare it."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 6, 'w': 0})
    await pg.evaluate(HENCH, {'lvl': 3, 'n': 2, 'hp': 999, 'M': {'hp': '1d6'}})
    await pg.evaluate("()=>{RET.autoHench=false;FEED.log=[];afterPlayer();}")
    await run_round(pg, 2)
    log = await pg.evaluate(LOG)
    assert not any('heroic assault' in x for x in log), log
    await pg.evaluate("()=>{FEED.log=[];}")
    await run_round(pg, 3, "()=>{CB.decl[fk(HN)]={k:'heroic'};}")
    log = await pg.evaluate(LOG)
    i = next((k for k, x in enumerate(log) if 'heroic assault' in x), -1)
    assert i >= 0 and len([x for x in log[i + 1:i + 3] if 'Hal' in x]) == 2, log
    await b.close(); return errs


@scenario
async def heroic_assault_replaces_the_attack_combination(p):
    """GM ruling 14 Dec 2026: taken, a heroic assault is all the henchman's attacks that round — no segment 10 strike."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 6, 'w': 0})
    r = await pg.evaluate(HENCH, {'lvl': 13, 'n': 2, 'hp': 999, 'M': {'hp': '1d6'}})
    assert r['segs'] == [1, 10], r
    await pg.evaluate("()=>{FEED.log=[];afterPlayer();}")
    await run_round(pg, 2)
    log = await pg.evaluate(LOG)
    assert any('heroic assault' in x for x in log), log
    assert not any('next attack' in x for x in log), log
    r = await pg.evaluate("""()=>[{hd:{hitDice:1,modifier:'plus',bonus:1}},{hd:{hitDice:1}},{hd:{hitDice:1,modifier:'minus',bonus:1}},{hd:{hitDice:0}}].map(M=>heroicTarget({M}))""")
    assert r == [False, False, True, True], r
    await b.close(); return errs


@scenario
async def leader_and_losses_at_once_make_one_check(p):
    """GM ruling 14 Dec 2026: a leader falling with others in one event is one check with every modifier, counted in the two."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 6, 'w': 0})
    r = await pg.evaluate("""async()=>{const g=CB.group,fs=CB.foes.filter(f=>f.gid===g.id);fs.forEach(f=>{f.M=Object.assign({},f.M,{morale:95});f.hp=f.hpMax=99;f.dead=false;f.fx=null;});
      CB.checks={};const L=fs[0];L.leads=[g.id];const kill=f=>{f.hp=0;f.dead=true;f.diedRound=CB.round;f.diedSeg=CB.seg;};
      window.__R=Math.random;Math.random=()=>0.0;FEED.log=[];kill(L);moraleCheck(g.id);kill(fs[1]);moraleCheck(g.id);await new Promise(r=>setTimeout(r,0));
      const lines=FEED.log.map(x=>x.replace(/<[^>]+>/g,'')).filter(x=>x.startsWith('Morale'));const n1=CB.checks[g.id];
      CB.checks[g.id]=2;delete CB.checks[g.id+'-ldr'];FEED.log=[];moraleCheck(g.id);await new Promise(r=>setTimeout(r,0));Math.random=window.__R;
      return {lines,n1,after:FEED.log.length,size:fs.length};}""")
    assert len(r['lines']) == 1 and 'leader down' in r['lines'][0] and r['n1'] == 1, r
    assert r['after'] == 0, r
    await b.close(); return errs


@scenario
async def the_company_leader_check_counts_in_the_two(p):
    """GM ruling 14 Dec 2026: your fall is one of the company's two checks, combined with losses in the same moment."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 6, 'w': 0, 'ally': 2})
    r = await pg.evaluate("""async()=>{const B={kind:'soldier',type:Object.keys(R9.SOLDIERS)[0],id:'zb',name:'Bo',hp:60,hpMax:60,ac:5,move:90,x:AL.x,y:AL.y+1};defM(B);CB.allies.push(B);
      CB.pchecks=0;CB.leaderChecked=0;FEED.log=[];CUR.hpCurrent=-1;AL.hp=-1;partyMorale('leader');partyMorale('loss');await new Promise(r=>setTimeout(r,0));
      const a={n1:CB.pchecks,lines:FEED.log.filter(x=>/Morale/.test(x)).length};
      CB.pchecks=2;CB.leaderChecked=0;FEED.log=[];partyMorale('leader');await new Promise(r=>setTimeout(r,0));a.after=FEED.log.filter(x=>/Morale/.test(x)).length;
      CUR.hpCurrent=CUR.hpMax;return a;}""")
    assert r['n1'] == 1 and r['lines'] == 1 and r['after'] == 0, r
    await b.close(); return errs


@scenario
async def your_flight_is_timed_after_the_parting_blows(p):
    """GM ruling 14 Dec 2026: the parting blows land first, then your run goes a tenth of your move a segment."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 1, 'w': 0})
    r = await pg.evaluate("""()=>{CB.foes.forEach(f=>{if(f!==F0){f.dead=true;f.diedRound=-9;}});F0.hp=F0.hpMax=999;CB.decl=CB.decl||{};CB.decl[fk(ME0)]={k:'flee'};
      CB.seg=2;CB.advSeg=2;CB.oi=0;CB.order=[{seg:2,pc:true}];CB.phase='pc';CB.moved=0;CB.after=null;FEED.log=[];
      const x0=[tok.x,tok.y],dest=[ci(tok.x)+12,ci(tok.y)];pcFlee(dest);const c=CB.pcFlee;
      return {eng:engagedFoes().length,c:!!c,m2:c&&c.moved,per:c&&c.per,n:c&&c.n,log:FEED.log.map(x=>x.replace(/<[^>]+>/g,''))};}""")
    assert r['c'] and r['m2'] == min(r['n'] - 1, int(2 * r['per'])), r
    assert any('turn and run' in x for x in r['log']), r
    await pg.wait_for_timeout(1200)
    r2 = await pg.evaluate("()=>{const m=CB.pcFlee.moved;advanceChargers(6);const m6=CB.pcFlee.moved;endFlights();return {m,m6,gone:!CB.pcFlee};}")
    assert r2['m6'] > r2['m'] and r2['gone'], r2
    await b.close(); return errs


@scenario
async def a_commanded_henchman_falls_back_in_time(p):
    """GM ruling 14 Dec 2026: a fall-back to a chosen square runs a tenth of the move a segment, and is not a rout."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 8, 'w': 0})
    await pg.evaluate(HENCH, {'lvl': 3})
    r = await pg.evaluate("""()=>{RET.autoHench=false;CB.decl=CB.decl||{};CB.decl[fk(HN)]={k:'flee'};CB.seg=3;CB.advSeg=3;CB.oi=0;CB.order=[{seg:3,allies:true,list:[HN]}];
      CB.hturn={a:HN,surprise:false,done:()=>{},moved:0};CB.phase='hench';FEED.log=[];henchFallBack([ci(HN.x)+12,ci(HN.y)]);const c=HN.fleeing;
      return {c:!!c&&c.back,m:c&&c.moved,per:c&&c.per,log:FEED.log.map(x=>x.replace(/<[^>]+>/g,''))};}""")
    assert r['c'] and r['m'] == int(3 * r['per']), r
    await pg.wait_for_timeout(1200)
    r2 = await pg.evaluate("()=>{advanceChargers(10);endFlights();return {out:!!HN.out,gone:!HN.fleeing};}")
    assert r2['gone'] and not r2['out'], r2
    await b.close(); return errs


@scenario
async def henchman_mighty_blow_adds_the_margin(p):
    """An 8th-level fighter henchman adds to damage what the roll needed falls below zero (1.3.4.3)."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 6, 'w': 0})
    await pg.evaluate(HENCH, {'lvl': 17})
    r = await pg.evaluate("()=>{F0.ac=10;F0.M=Object.assign({},F0.M,{ac:10});window.__R=Math.random;Math.random=()=>0.5;FEED.log=[];allyStrike(HN,F0,{noHaste:true});Math.random=window.__R;return FEED.log.join(' ').replace(/<[^>]+>/g,'');}")
    need = await pg.evaluate("()=>matrixNeed(aStat(HN).thac0,foeAC(F0))")
    if need < 0:
        assert 'mighty blow' in r, (need, r)
    else:
        assert 'mighty blow' not in r, (need, r)
    await pg.evaluate(HENCH.replace("level:String(o.lvl)", "level:'7'"), {'lvl': 7})
    r2 = await pg.evaluate("()=>{FEED.log=[];allyStrike(HN,F0,{noHaste:true});return FEED.log.join(' ');}")
    assert 'mighty blow' not in r2, r2
    await b.close(); return errs


@scenario
async def a_faster_foe_weapon_beats_a_henchman_in_a_tie(p):
    """Tied segment: a foe's dagger (lower speed factor) strikes a two-handed swordsman before he strikes (1.6.1.3)."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 8, 'w': 0, 'ally': 1, 'stay': True})
    r = await pg.evaluate("""()=>{AL.melee={id:'two_h_sword',name:'Two-handed sword',dmg:'1d10'};
      F0.M=Object.assign({},F0.M,{attacks:[{name:'dagger',weapon:'dagger',damage:'1d4'}]});F0.hp=F0.hpMax=999;F0.fx=null;
      CB.foes.forEach(f=>{if(f!==F0){f.dead=true;f.diedRound=-9;}});F0.plan={k:'attack',tgt:AL};F0.planRound=CB.round;
      CB.acted=new Set();CB.went=new Set();CB.order=[{seg:3,allies:true,list:[AL]},{seg:3,foes:[F0]}];CB.after=null;FEED.log=[];endCheck=()=>false;
      const fast=fasterFoesFor(3,[AL]).length;runOrder(0);return {fast,reach:canReach(F0,AL),sf:[sfOf(AL),foeWeapon(F0).speedFactor]};}""")
    assert r['fast'] == 1 and r['reach'], r
    await pg.wait_for_timeout(2000)
    log = await pg.evaluate(LOG)
    i = next((k for k, x in enumerate(log) if 'faster' in x), -1)
    j = next((k for k, x in enumerate(log) if re.search(r'Al (hits|attacks)', x)), -1)
    f = next((k for k, x in enumerate(log) if 'frog' in x.lower() and k > i), -1)
    assert i >= 0 and f > i and (j < 0 or j > f), log
    await b.close(); return errs


@scenario
async def a_fallen_leader_shakes_every_band_he_leads(p):
    """A chieftain leading his own band and another: when he falls both check morale at once, each +25 (1.6.8)."""
    b, pg, errs = await fresh(p, SW)
    await scene(pg, {'pc': 6, 'w': 0})
    r = await pg.evaluate("""async()=>{const g1=CB.group,g2={id:'band2',name:'Second band',members:[]};ENC.groups.push(g2);
      const fs=CB.foes.filter(f=>f.gid===g1.id);fs.forEach(f=>{f.M=Object.assign({},f.M,{morale:60});f.hp=f.hpMax=99;f.dead=false;f.fx=null;});
      const L=fs[0];L.leads=[g1.id,'band2'];fs.slice(2).forEach(f=>{f.gid='band2';});
      const mods0=moraleMods('foe',0,1,'band2').map(m=>m[1]);
      window.__R=Math.random;Math.random=()=>0.0;FEED.log=[];L.hp=0;L.dead=true;L.diedRound=CB.round;L.diedSeg=CB.seg;moraleCheck(g1.id);await new Promise(r=>setTimeout(r,0));Math.random=window.__R;
      const log=FEED.log.map(x=>x.replace(/<[^>]+>/g,''));
      return {mods0,leaderMod:moraleMods('foe',0,1,'band2').some(m=>m[0]===25),checks:[CB.checks[g1.id]||0,CB.checks.band2||0],
        both:log.filter(x=>x.includes('leader down')).length,log};}""")
    assert 'their leader down' not in r['mods0'] and r['leaderMod'], r
    assert r['checks'] == [1, 1] and r['both'] >= 2, r
    await b.close(); return errs


@scenario
async def leaders_are_known_by_name_or_mark(p):
    """A member marked leader, or named chief, captain, sergeant and the like, leads its band; leads: [] adds more bands."""
    b, pg, errs = await fresh(p, SW)
    r = await pg.evaluate("""()=>[leadsOf({id:'a'},{type:'orc'},{name:'Orc'}),leadsOf({id:'a'},{type:'orc',leader:true},{name:'Orc'}),
      leadsOf({id:'a'},{type:'orc-chieftain'},{name:'Orc (chieftain)'}),leadsOf({id:'a'},{type:'gnoll',leads:['b','c']},{name:'Gnoll'})]""")
    assert r == [None, ['a'], ['a'], ['a', 'b', 'c']], r
    await b.close(); return errs


@scenario
async def the_level_tab_keeps_the_one_you_were_looking_at(p):
    """Opening Level while looking at a henchman shows his levels (read-only), not yours; a hireling has none."""
    b, pg, errs = await fresh(p, SW)
    r = await pg.evaluate("""()=>{const H={kind:'henchman',id:'hz',name:'Hal Brand',classes:['fighter'],ch:{characterName:'Hal Brand',characterClass:'Fighter',level:'4',
        hpCurrent:30,hpMax:30,ac:4,str:15,dex:11,int:10,wis:10,con:12,cha:9,weapons:[{name:'Long Sword'}],items:[],xpFighter:9000,levelLog:[]}};defM(H);RET.members.push(H);
      const S={kind:'soldier',type:Object.keys(R9.SOLDIERS)[0],id:'sz',name:'Sam',hp:6,hpMax:6};defM(S);RET.members.push(S);
      charWin('inv');GEAR.who='hz';charWin('level');const a={who:GEAR.who,txt:win.innerText,edit:!!win.querySelector('#lv-add,[data-lvedit]')};
      GEAR.who='sz';charWin('level');a.sam=win.innerText;GEAR.who='';charWin('level');a.me=win.innerText;closeWin();return a;}""")
    assert r['who'] == 'hz' and 'Hal Brand' in r['txt'] and 'Experience by class' in r['txt'] and not r['edit'], r
    assert 'no class levels' in r['sam'], r['sam'][:300]
    assert 'Experience by class' in r['me'], r['me'][:300]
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
    await pg.evaluate("()=>{GHMapHost.setScale('local',true)}"); await pg.wait_for_timeout(2500)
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
    await pg.evaluate("()=>{ GCCEncounters.check=()=>({occurred:false}); }")
    await pg.uncheck('[data-continuous]')
    await pg.click('.rc-go'); await pg.wait_for_function("state.journey?.status==='arrived'",timeout=15000)
    # A six-hour leg can halt before the stop. Preserve it until reached,
    # then verify it is consumed exactly once while the destination remains.
    for _ in range(6):
        goal,walked=await pg.evaluate("()=>[partyGoal(),state.journey.sub.cells.map(c=>[c.Q,c.R])]")
        assert goal and [goal['Q'],goal['R']]==two['to'],goal
        if one['to'] in walked:
            assert goal['via']==[],goal
            break
        assert [[c['Q'],c['R']] for c in goal['via']]==[one['to']],goal
        assert await pg.evaluate("()=>{const g=partyGoal();return startSubJourney(g.Q,g.R,{continuous:false})}")
        await pg.wait_for_function("state.journey?.status==='arrived'",timeout=15000)
    else:raise AssertionError('Stop never reached')
    await b.close(); return errs


@scenario
async def crossings_show_on_the_3_mile_map_and_the_editor_fixes_them(p):
    """A road or trail meeting a river shows a faint '?' until it has a bridge, ford or ferry; players only see it inside the revealed area."""
    b, pg, errs = await open_game(p)
    await pg.goto('http://game.local/greyhawk-map.html', wait_until='domcontentloaded')
    await pg.wait_for_timeout(5000)
    await pg.evaluate("()=>{document.body.classList.add('gh-gm');GHMapHost.setScale('local',true)}"); await pg.wait_for_timeout(2500)
    await pg.evaluate("""()=>{const x=subhexCrossings()[0].at,SD=GCCSubhexData,c=SD.subhexSvgCenter(x.Q,x.R),s=mapToStage(c.x,c.y);state.zoom=Math.max(state.zoom,18);const w=document.getElementById('map-wrap');state.panX=w.clientWidth/2-s.x*state.zoom;state.panY=w.clientHeight/2-s.y*state.zoom;applyTransform();}""")
    await pg.wait_for_timeout(1000)
    shown = await pg.evaluate("()=>{drawCrossings();return document.querySelectorAll('#crossing-layer > g').length}")
    assert shown == await pg.evaluate("()=>subhexCrossings().length") and shown > 0, shown
    await pg.evaluate("()=>{document.body.classList.remove('gh-gm');GCCFog.shouldFogSubhex=()=>true;drawCrossings()}")
    assert await pg.evaluate("()=>document.querySelectorAll('#crossing-layer > g').length") == 0
    await pg.evaluate("()=>{GCCFog.shouldFogSubhex=()=>false;drawCrossings()}")
    assert await pg.evaluate("()=>document.querySelectorAll('#crossing-layer > g').length") > 0
    await pg.evaluate("()=>{document.body.classList.add('gh-gm')}")
    await pg.click('#btn-gm-menu'); await pg.click('[data-gm=btn-hex-edit]'); await pg.wait_for_timeout(1500)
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
    await pg.evaluate("()=>{document.body.classList.add('gh-gm');GHMapHost.setScale('local',true)}"); await pg.wait_for_timeout(2500)
    await pg.evaluate("""()=>{const x=subhexCrossings()[0].at,SD=GCCSubhexData,c=SD.subhexSvgCenter(x.Q,x.R),s=mapToStage(c.x,c.y);state.zoom=Math.max(state.zoom,18);const w=document.getElementById('map-wrap');state.panX=(w.clientWidth-300)/2-s.x*state.zoom;state.panY=w.clientHeight/2-s.y*state.zoom;applyTransform();}""")
    await pg.wait_for_timeout(800)
    await pg.click('#btn-gm-menu'); await pg.click('[data-gm=btn-hex-edit]'); await pg.wait_for_timeout(1500)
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
    await pg.evaluate("()=>{document.body.classList.add('gh-gm');GHMapHost.setScale('local',true)}"); await pg.wait_for_timeout(2500)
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
    await pg.evaluate("()=>{document.body.classList.add('gh-gm');GHMapHost.setScale('local',true)}"); await pg.wait_for_timeout(2500)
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
    await pg.evaluate("()=>{document.body.classList.add('gh-gm');GHMapHost.setScale('local',true)}"); await pg.wait_for_timeout(2500)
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


def caster(tag, cls, lvl):
    return {'tag': tag, 'name': 'Maud', 'cls': cls, 'lvl': lvl, 'profs': ['Dagger'], 'spec': '', 'weapons': ['Dagger']}

LEARN = """(L)=>{CUR.spells=L.map(x=>({name:x[0],level:x[1],qty:3,cast:0,memorized:true,cls:x[2]}));saveChar(CUR);
  return memList(CUR).map(e=>{const I=spellInfo(CUR,e);return I.name+'|'+I.ct+'|'+(!!I.impl)+'|'+I.cls;});}"""
PERSONS = "()=>{CB.foes.forEach((f,i)=>{f.M=Object.assign({},f.M,{person:true,undead:false,size:'M'});f.hp=f.hpMax=99;f.fx=null;f.x=F0.x+(i%3)*(2/3);f.y=F0.y+Math.floor(i/3)*(2/3);});CB.zones=[];return CB.foes.length;}"
CAST = "([i,word,pt])=>{const e=memList(CUR)[i];FEED.log=[];resolveSpell({w:ME0,I:spellInfo(CUR,e),tgt:pt?{x:F0.x,y:F0.y}:F0,word:word});return FEED.log.join(' | ').replace(/<[^>]+>/g,'');}"
STATE = "()=>CB.foes.map(f=>({asleep:!!helpless(f),how:helpless(f)?helpless(f).k:'',stuck:stuck(f)?stuck(f).k:'',blind:blindMod(f),tag:foeTag(f),plan:(typeof foePlan==='function'?'':'' )}))"


@scenario
async def hold_person_holds_the_number_chosen(p):
    """Hold person: one to three (cleric) or four (magic-user) persons, save modifier by the number, held foes helpless."""
    b, pg, errs = await fresh(p, caster('hc', 'Cleric', 5))
    await pg.wait_for_function("()=>!!SPB", timeout=15000)
    info = await pg.evaluate(LEARN, [['Hold Person', 2, 'cleric']])
    assert info == ['Hold Person|5|true|cleric'], info
    await scene(pg, {'pc': 6, 'w': 0})
    n = await pg.evaluate(PERSONS)
    labels = await pg.evaluate("()=>castOptions(ME0).filter(o=>!o.turn).map(o=>o.label+' / '+o.sub)")
    assert len(labels) == 3 and 'save −2' in labels[0] and 'save even' in labels[1] and 'save +2' in labels[2] and '60 ft' in labels[0], labels
    await pg.evaluate("()=>{window.monSave=()=>99;}")
    log = await pg.evaluate(CAST, [0, '2', False])
    st = await pg.evaluate(STATE)
    held = [s for s in st if s['how'] == 'held']
    assert len(held) == min(2, n) and all(s['asleep'] and s['tag'] == 'held' for s in held), (log, st)
    assert 'held for 9 rounds' in log, log
    r = await pg.evaluate("()=>{const f=CB.foes.find(f=>fRec(f,'held'));CB.acted.delete(f);FEED.log=[];foeAct(f);const quiet=FEED.log.length;const to=fRec(f,'held').to;CB.round=to+1;foeFxTick();return {quiet,dur:to,free:!helpless(f)};}")
    assert r['quiet'] == 0 and r['free'], r
    await pg.evaluate(PERSONS)
    await pg.evaluate("()=>{window.monSave=()=>-99;}")
    log = await pg.evaluate(CAST, [0, '3', False])
    assert 'shakes off' in log and not any(s['asleep'] for s in await pg.evaluate(STATE)), log
    await pg.evaluate("()=>{window.monSave=()=>99;F0.M=Object.assign({},F0.M,{person:false});}")
    log = await pg.evaluate(CAST, [0, '1', False])
    assert 'not a person' in log, log
    await b.close(); return errs


@scenario
async def colour_spray_goes_by_hit_dice(p):
    """Colour spray: unconscious at or under the caster's level, blinded 1-2 over, stunned 3 or more over; blinded foes are -4."""
    b, pg, errs = await fresh(p, caster('ic', 'Illusionist', 3))
    await pg.wait_for_function("()=>!!SPB", timeout=15000)
    info = await pg.evaluate(LEARN, [['Color Spray', 1, 'illusionist']])
    assert info == ['Color Spray|1|true|illusionist'], info
    await scene(pg, {'pc': 3, 'w': 0})
    await pg.evaluate(PERSONS)
    r = await pg.evaluate("""()=>{const fs=CB.foes.slice(0,3),hd=[1,5,8];fs.forEach((f,i)=>{f.M=Object.assign({},f.M,{hd:{hitDice:hd[i]}});f.x=F0.x;f.y=F0.y+i*(2/3);});
      CB.foes.slice(3).forEach(f=>{f.x=F0.x-40;});tok.x=F0.x+2;tok.y=F0.y+(2/3);window.monSave=()=>99;const R=Math.random;Math.random=()=>0.99;
      const e=memList(CUR)[0];FEED.log=[];resolveSpell({w:ME0,I:spellInfo(CUR,e),tgt:fs[1]});Math.random=R;
      return {st:fs.map(f=>({how:helpless(f)?helpless(f).k:'',asleep:!!helpless(f),stuck:stuck(f)?stuck(f).k:'',blind:blindMod(f),cr:cramped(f)})),log:FEED.log.join(' | ').replace(/<[^>]+>/g,'')};}""")
    st = r['st']
    assert st[0]['how'] == 'out' and st[0]['asleep'], r
    assert st[1]['blind'] == 4 and st[1]['cr'] >= 4 and not st[1]['asleep'], r
    assert st[2]['stuck'] == 'stunned', r
    await b.close(); return errs


@scenario
async def entangle_and_stinking_cloud_stop_foes_acting(p):
    """Entangle works only outdoors and holds failed savers for a turn; stinking cloud lays failed savers out for 1d4+1 rounds."""
    b, pg, errs = await fresh(p, caster('dc', 'Druid', 3))
    await pg.wait_for_function("()=>!!SPB", timeout=15000)
    info = await pg.evaluate(LEARN, [['Entangle', 1, 'druid']])
    assert info == ['Entangle|3|true|druid'], info
    await scene(pg, {'pc': 6, 'w': 0})
    await pg.evaluate(PERSONS)
    sub = await pg.evaluate("()=>{CB.group.outdoors=false;return castOptions(ME0).filter(o=>!o.turn).map(o=>o.ok+' '+o.sub).join(';');}")
    assert 'false' in sub and 'outdoors only' in sub, sub
    sub = await pg.evaluate("()=>{CB.group.outdoors=true;return castOptions(ME0).filter(o=>!o.turn).map(o=>o.ok+' '+o.sub).join(';');}")
    assert sub.startswith('true') and '80 ft' in sub, sub
    await pg.evaluate("()=>{window.monSave=()=>99;}")
    log = await pg.evaluate(CAST, [0, None, True])
    st = await pg.evaluate(STATE)
    assert 'held fast by the plants' in log and all(s['stuck'] == 'entangled' for s in st[:3]), (log, st)
    r = await pg.evaluate("()=>{const f=CB.foes[0];CB.acted.delete(f);FEED.log=[];foeAct(f);const quiet=FEED.log.length,last=stuck(f).to;CB.round=last+1;return {quiet,free:!stuck(f),rounds:last};}")
    assert r['quiet'] == 0 and r['free'], r
    await pg.evaluate("()=>{CB.round=1;}")
    await pg.evaluate(PERSONS)
    await pg.evaluate(LEARN, [['Stinking Cloud', 2, 'magic-user']])
    log = await pg.evaluate(CAST, [0, None, True])
    st = await pg.evaluate(STATE)
    assert 'stinking cloud' in log and 'retching' in log and any(s['stuck'] == 'retching' for s in st), (log, st)
    r = await pg.evaluate("()=>({zones:CB.zones.length,to:CB.zones[0].to,round:CB.round,hit:(()=>{const f=CB.foes.find(f=>fRec(f,'retching'));return fRec(f,'retching').hit;})()})")
    assert r['zones'] == 1 and r['hit'] == 4, r
    await pg.evaluate("()=>{window.monSave=()=>-99;CB.foes.forEach(f=>fDrop(f,e=>STUCK[e.k]));cloudRound(CB.zones[0]);}")
    st = await pg.evaluate(STATE)
    assert any(s['stuck'] == 'choking' for s in st), st
    await b.close(); return errs


@scenario
async def a_declared_hold_person_goes_off_in_its_segment(p):
    """Declared before initiative with its number chosen, hold person is cast on the player's turn and resolves on its segment."""
    b, pg, errs = await fresh(p, caster('hd', 'Cleric', 5))
    await pg.wait_for_function("()=>!!SPB", timeout=15000)
    await pg.evaluate(LEARN, [['Hold Person', 2, 'cleric']])
    await scene(pg, {'pc': 6, 'w': 0})
    await pg.evaluate(PERSONS)
    await pg.evaluate("()=>{window.monSave=()=>99;FEED.log=[];afterPlayer();}")
    for _ in range(80):
        if await pg.evaluate("()=>CB&&CB.phase==='declare'&&CB.round>=2"):
            break
        await pg.wait_for_timeout(150)
    ok = await pg.evaluate("()=>{CB.foes.forEach((f,i)=>{f.x=F0.x+(i%3)*(2/3);f.y=F0.y+Math.floor(i/3)*(2/3);});tok.x=F0.x+4;tok.y=F0.y;const o=castOptions(ME0).find(o=>o.word==='3');if(!o)return 'no option';setDecl(ME0,{k:'cast',e:o.e,I:o.I,word:o.word,tgt:F0});window.__d=CB.round;declDone();return 'ok';}")
    assert ok == 'ok', ok
    assert await to_pc(pg), 'never reached the player turn'
    await pg.evaluate("()=>{castDeclared(ME0);}")
    for _ in range(100):
        log = ' | '.join(await pg.evaluate(LOG))
        if 'held' in log or 'shakes off' in log or 'spell is lost' in log:
            break
        if await pg.evaluate("()=>CB&&CB.phase==='pc'"):
            await pg.evaluate("()=>afterPlayer()")
        await pg.wait_for_timeout(150)
    assert 'begins casting Hold Person' in log and 'held for 9 rounds' in log, log
    assert await pg.evaluate("()=>CB.foes.filter(f=>fRec(f,'held')).length") == 3
    await b.close(); return errs


@scenario
async def web_goes_by_size_and_the_edge(p):
    """Web: indoors only; savers near the edge leap clear; the rest are caught by size (Small trapped, Medium 1 ft, Large 10 ft a turn)."""
    b, pg, errs = await fresh(p, caster('wc', 'Magic-User', 5))
    await pg.wait_for_function("()=>!!SPB", timeout=15000)
    info = await pg.evaluate(LEARN, [['Web', 2, 'magic-user']])
    assert info == ['Web|2|true|magic-user'], info
    await scene(pg, {'pc': 6, 'w': 0})
    await pg.evaluate(PERSONS)
    sub = await pg.evaluate("()=>{CB.group.outdoors=true;const a=castOptions(ME0).filter(o=>!o.turn).map(o=>o.ok+' '+o.sub).join(';');CB.group.outdoors=false;return a+' || '+castOptions(ME0).filter(o=>!o.turn).map(o=>o.ok+' '+o.sub).join(';');}")
    assert 'not in the open' in sub.split(' || ')[0] and sub.split(' || ')[1].startswith('true') and '25 ft' in sub, sub
    r = await pg.evaluate("""()=>{const fs=CB.foes.slice(0,3),sz=['S','M','L'];fs.forEach((f,i)=>{f.M=Object.assign({},f.M,{size:sz[i]});f.x=F0.x;f.y=F0.y;});CB.foes.slice(3).forEach(f=>{f.x=F0.x-40;});
      window.monSave=()=>99;CB.acted=new Set();const e=memList(CUR)[0];FEED.log=[];resolveSpell({w:ME0,I:spellInfo(CUR,e),tgt:{x:F0.x,y:F0.y}});
      const sk=f=>{const x=stuck(f);return x?{k:x.k,left:x.to-CB.round+1,fail:x.fail}:null;},fail=fs.map(sk);
      fs.forEach(f=>fDrop(f,e=>STUCK[e.k]));fs[1].x=F0.x+sq5(1.6);window.monSave=()=>-99;resolveSpell({w:ME0,I:spellInfo(CUR,e),tgt:{x:F0.x,y:F0.y}});
      return {fail,pass:fs.map(sk),log:FEED.log.join(' | ').replace(/<[^>]+>/g,'')};}""")
    f, pz = r['fail'], r['pass']
    assert f[0]['k'] == 'webbed' and f[0]['left'] == 100 and f[0]['fail'], r      # Small: trapped for the web's 10 turns
    assert f[1]['left'] == 100 and f[2]['left'] == 10, r                            # Medium 10 ft at 1 ft a turn; Large 10 ft at 10 ft a turn
    assert pz[1] is None and 'leaps clear' in r['log'], r                           # a saver within 5 ft of the edge
    assert pz[0]['left'] == 100 and not pz[0]['fail'] and pz[2]['left'] == 5, r     # savers at twice the speed
    q = await pg.evaluate("()=>{const f=CB.foes[0];CB.acted.delete(f);FEED.log=[];foeAct(f);return FEED.log.length;}")
    assert q == 0, q
    await b.close(); return errs


@scenario
async def hypnotism_stands_foes_aside_until_struck(p):
    """Hypnotism: up to 1d6 speaking creatures that fail the save stand aside for 1 round + 1 per level; a blow ends it."""
    b, pg, errs = await fresh(p, caster('yc', 'Illusionist', 3))
    await pg.wait_for_function("()=>!!SPB", timeout=15000)
    info = await pg.evaluate(LEARN, [['Hypnotism', 1, 'illusionist']])
    assert info == ['Hypnotism|1|true|illusionist'], info
    await scene(pg, {'pc': 3, 'w': 0})
    n = await pg.evaluate(PERSONS)
    r = await pg.evaluate("""()=>{window.monSave=()=>99;CB.acted=new Set();const R=Math.random;Math.random=()=>0.99;const e=memList(CUR)[0];FEED.log=[];resolveSpell({w:ME0,I:spellInfo(CUR,e),tgt:F0});Math.random=R;
      const hyp=CB.foes.filter(f=>fRec(f,'hypnotised')),f=hyp[0],left=fRec(f,'hypnotised').to-CB.round+1;CB.acted.delete(f);const n0=FEED.log.length;foeAct(f);const quiet=FEED.log.length===n0;
      f.hp-=1;return {n:hyp.length,left,quiet,broken:!stuck(f),log:FEED.log.join(' | ').replace(/<[^>]+>/g,'')};}""")
    assert r['n'] == min(6, n) and r['left'] == 4 and r['quiet'] and r['broken'] and 'no quarrel' in r['log'], r
    r = await pg.evaluate("()=>{CB.foes.forEach(f=>{fDrop(f,e=>STUCK[e.k]);f.M=Object.assign({},f.M,{person:false});});const e=memList(CUR)[0];FEED.log=[];resolveSpell({w:ME0,I:spellInfo(CUR,e),tgt:F0});return FEED.log.join(' ').replace(/<[^>]+>/g,'');}")
    assert 'takes no hold' in r, r
    await b.close(); return errs


FIXED = "()=>{window.__R=Math.random;Math.random=()=>0.5;}"
UNFIX = "()=>{Math.random=window.__R;}"


@scenario
async def damage_in_the_spells_own_segment_does_not_spoil_it(p):
    """GM ruling 14 Dec 2026: damage before a spell's segment loses it; damage in that segment does not, and the spell
    still goes off even if the caster is killed then."""
    b, pg, errs = await fresh(p, caster('tie', 'Magic-User', 5))
    await pg.wait_for_function("()=>!!SPB", timeout=15000)
    await pg.evaluate(LEARN, [['Fireball', 3, 'magic-user']])
    await scene(pg, {'pc': 3, 'w': 0})
    await pg.evaluate(PERSONS)
    await pg.evaluate(FIXED)
    r = await pg.evaluate("""()=>{const e=memList(CUR)[0],I=spellInfo(CUR,e),mk=d=>({w:ME0,e,I,tgt:{x:F0.x,y:F0.y},round:CB.round,done:d,lost:false});
      CB.inSurprise=false;CB.seg=4;const later=mk(5),now=mk(4);CB.pending=[later,now];disruptCast(ME0);
      const a={laterLost:later.lost,nowLost:now.lost};
      CUR.hpCurrent=-10;CB.pcDownAt={r:CB.round,s:4};window.monSave=()=>99;F0.hp=99;FEED.log=[];resolvePending(4);a.burned=99-F0.hp;
      CB.pcDownAt={r:CB.round,s:3};F0.hp=99;CB.pending=[mk(4)];resolvePending(4);a.downBefore=99-F0.hp;CUR.hpCurrent=CUR.hpMax;CB.pcDownAt=null;
      setDecl(ME0,{k:'cast',e,I:Object.assign({},I,{ct:1}),tgt:F0});CB.segOf=new Map([[ME0,4]]);disruptCast(ME0);a.oneSegLost=!!declOf(ME0).lost;
      CB.segOf=new Map([[ME0,5]]);disruptCast(ME0);a.oneSegLaterLost=!!declOf(ME0).lost;return a;}""")
    await pg.evaluate(UNFIX)
    assert r['laterLost'] and not r['nowLost'], r
    assert r['burned'] == 20 and r['downBefore'] == 0, r
    assert not r['oneSegLost'] and r['oneSegLaterLost'], r
    await b.close(); return errs


@scenario
async def a_foe_slain_by_a_spell_in_its_segment_still_strikes(p):
    """GM ruling 14 Dec 2026: a spell going off in the attacker's segment and killing it leaves its blow to land."""
    b, pg, errs = await fresh(p, caster('tie2', 'Magic-User', 5))
    await pg.wait_for_function("()=>!!SPB", timeout=15000)
    await pg.evaluate(LEARN, [['Fireball', 3, 'magic-user']])
    await scene(pg, {'pc': 2, 'w': 0})
    await pg.evaluate(FIXED)
    r = await pg.evaluate("""()=>{const e=memList(CUR)[0],I=spellInfo(CUR,e);CB.foes.forEach(f=>{if(f!==F0){f.dead=true;f.diedRound=-1;}});
      CUR.hpMax=CUR.hpCurrent=200;CUR.saveSpell=20;window.monSave=()=>99;F0.hp=1;F0.fx=null;F0.plan={k:'attack',tgt:ME0};F0.planRound=CB.round;
      return {reach:canReach(F0,ME0)};}""")
    assert r['reach'], r
    await pg.evaluate("""()=>{const e=memList(CUR)[0],I=spellInfo(CUR,e);CB.acted=new Set();CB.pending=[{w:ME0,e,I,tgt:{x:F0.x,y:F0.y},round:CB.round,done:4,lost:false}];
      CB.order=[{seg:4,foes:[F0]}];CB.after=null;FEED.log=[];endCheck=()=>false;runOrder(0);}""")
    await pg.wait_for_timeout(1500)
    log = await pg.evaluate(LOG)
    await pg.evaluate(UNFIX)
    i = next((k for k, x in enumerate(log) if 'Fireball' in x or 'fireball' in x), -1)
    assert i >= 0 and await pg.evaluate("()=>F0.dead&&F0.diedSeg===4"), log
    assert any(re.search(r'bites|claws|attacks|hits|miss', x) for x in log[i + 1:]), log
    await b.close(); return errs


@scenario
async def fireball_burns_everyone_in_the_blast(p):
    """Fireball: 1d6 a level, save for half, fills its volume, catches the caster's own side; resist fire halves it again; burns a web."""
    b, pg, errs = await fresh(p, caster('fb', 'Magic-User', 5))
    await pg.wait_for_function("()=>!!SPB", timeout=15000)
    info = await pg.evaluate(LEARN, [['Fireball', 3, 'magic-user'], ['Resist Fire', 2, 'cleric']])
    assert info == ['Fireball|3|true|magic-user', 'Resist Fire|10|true|cleric'], info
    await scene(pg, {'pc': 3, 'w': 0})
    await pg.evaluate(PERSONS)
    sub = await pg.evaluate("()=>castOptions(ME0).filter(o=>!o.turn).map(o=>o.label+' '+o.sub).join(';')")
    assert '150 ft' in sub, sub
    await pg.evaluate(FIXED)
    r = await pg.evaluate("""()=>{sj(gmKey(),{seeAll:true});CB.group.outdoors=false;CUR.hpMax=200;CUR.hpCurrent=200;CUR.saveSpell=20;CUR.dex=10;window.monSave=()=>99;fAdd(CB.foes[1],'webbed',{to:99,hit:0,fail:true,from:1});
      const e=memList(CUR)[0],I=spellInfo(CUR,e);FEED.log=[];resolveSpell({w:ME0,I,tgt:{x:F0.x,y:F0.y}});
      const a={foe:99-F0.hp,pc:200-curHp(),web:!fRec(CB.foes[1],'webbed'),log:FEED.log.join(' | ').replace(/<[^>]+>/g,'')};
      CB.foes.forEach(f=>{f.hp=99;f.dead=false;});window.monSave=()=>-99;CUR.hpCurrent=200;CUR.saveSpell=2;CUR.fx=[];resolveSpell({w:ME0,I,tgt:{x:F0.x,y:F0.y}});
      a.foeSaved=99-F0.hp;a.pcSaved=200-curHp();
      CUR.hpCurrent=200;CUR.saveSpell=20;addFx(ME0,'rfire',30);resolveSpell({w:ME0,I,tgt:{x:F0.x,y:F0.y}});a.pcResist=200-curHp();return a;}""")
    await pg.evaluate(UNFIX)
    assert r['foe'] == 20 and r['foeSaved'] == 10, r
    assert r['pc'] == 20 and r['pcSaved'] == 10 and r['pcResist'] == 10, r
    assert r['web'] and 'catches fire' in r['log'] and 'sq ft' in r['log'], r
    await b.close(); return errs


@scenario
async def lightning_bolt_runs_away_from_the_caster(p):
    """Lightning bolt strikes those in its line from the point of origin, away from the caster, and no one beside it."""
    b, pg, errs = await fresh(p, caster('lb', 'Magic-User', 5))
    await pg.wait_for_function("()=>!!SPB", timeout=15000)
    info = await pg.evaluate(LEARN, [['Lightning Bolt', 3, 'magic-user']])
    assert info == ['Lightning Bolt|3|true|magic-user'], info
    await scene(pg, {'pc': 3, 'w': 0})
    await pg.evaluate(PERSONS)
    labels = await pg.evaluate("()=>castOptions(ME0).filter(o=>!o.turn).map(o=>o.label+' / '+o.sub)")
    assert len(labels) == 2 and '5 ft × 80 ft' in labels[0] and '10 ft × 40 ft' in labels[1] and '90 ft' in labels[0], labels
    await pg.evaluate(FIXED)
    r = await pg.evaluate("""()=>{sj(gmKey(),{seeAll:true});const fs=CB.foes;fs.forEach(f=>{f.x=F0.x-60;f.hp=99;});segCache=null;
      tok.x=F0.x+3;tok.y=F0.y;fs[0].x=F0.x;fs[0].y=F0.y;fs[1].x=F0.x-2;fs[1].y=F0.y;fs[2].x=F0.x-1;fs[2].y=F0.y+3;window.monSave=()=>99;CUR.hpCurrent=200;
      const e=memList(CUR)[0],I=spellInfo(CUR,e);FEED.log=[];resolveSpell({w:ME0,I,tgt:{x:F0.x,y:F0.y},word:'bolt'});
      return {inLine:[99-fs[0].hp,99-fs[1].hp],beside:99-fs[2].hp,pc:200-curHp(),log:FEED.log.join(' | ').replace(/<[^>]+>/g,'')};}""")
    await pg.evaluate(UNFIX)
    assert r['inLine'] == [20, 20] and r['beside'] == 0 and r['pc'] == 0, r
    await b.close(); return errs


@scenario
async def effects_tab_lists_and_the_gm_edits(p):
    """The Effects tab lists spells, light and load in groups; fxOn ignores a switched-off effect; only the GM gets the controls."""
    b, pg, errs = await fresh(p, caster('fx', 'Cleric', 5))
    await pg.wait_for_function("()=>!!SPB", timeout=15000)
    txt = await pg.evaluate("()=>{localStorage.removeItem(GM_KEY);addFx(ME0,'bless',6,'Throvalsa');addFx(ME0,'rfire',40,'Maud');charWin('fx');return {t:win.innerText,btn:win.querySelectorAll('[data-fx=toggle]').length,n:effectsCount(ME0)};}")
    assert 'Effects 2' in txt['t'] and 'Bless' in txt['t'] and '+1 to hit' in txt['t'] and 'Throvalsa' in txt['t'] and 'Resist fire' in txt['t'], txt
    assert 'Temporary' in txt['t'] and 'Inactive (0)' in txt['t'] and 'Suppressed (0)' in txt['t'] and txt['btn'] == 0 and txt['n'] == 2, txt
    r = await pg.evaluate("""()=>{localStorage.setItem(GM_KEY,'1');charWin('fx');const n0=win.querySelectorAll('[data-fx=toggle]').length;
      win.querySelector('[data-fx=toggle][data-id="fx:bless"]').click();const off=!fxOn(ME0,'bless'),t1=win.innerText;
      win.querySelector('[data-fx=fold][data-id=off]').click();const t2=win.innerText;
      win.querySelector('[data-fx=del][data-id="fx:rfire"]').click();const gone=!fxOn(ME0,'rfire');
      win.querySelector('[data-fx=add]').click();document.getElementById('fx-new').value='shield';document.getElementById('fx-newmin').value='15';win.querySelector('[data-fx=addgo]').click();
      const sh=fxOn(ME0,'shield');return {n0,off,inact:/Inactive \\(1\\)/.test(t1),shown:/Bless/.test(t2),gone,shield:!!sh&&sh.src==='the GM',count:effectsCount(ME0)};}""")
    assert r == {'n0': 2, 'off': True, 'inact': True, 'shown': True, 'gone': True, 'shield': True, 'count': 1}, r
    await pg.screenshot(path='/home/claude/work/fx-tab.png')
    await b.close(); return errs


@scenario
async def spells_tab_is_a_table_and_casts_on_the_target(p):
    """The Spells tab lists one row a spell with OSRIC figures; an ally spell needs a targeted token; the name opens the card."""
    b, pg, errs = await fresh(p, caster('st', 'Cleric', 5))
    await pg.wait_for_function("()=>!!SPB", timeout=15000)
    await pg.evaluate("""()=>{CUR.spells=[['Cure Light Wounds',1,3],['Light',1,1],['Hold Person',2,1],['Slow Poison',2,1],['Augury',2,2]].map(x=>({name:x[0],level:x[1],qty:x[2],cast:x[0]==='Augury'?2:0,memorized:true,cls:'cleric'}));
      CUR.hpMax=40;CUR.hpCurrent=20;saveChar(CUR);setTgt(null);charWin('spells');}""")
    r = await pg.evaluate("""()=>{const T=win.innerText,go=[...win.querySelectorAll('[data-spgo]')];
      return {T,cure:go[0].disabled,n:go.length,pick:win.querySelectorAll('[data-spon]').length,rows:win.querySelectorAll('[data-spcard]').length};}""")
    T = r['T']
    assert 'Target: none' in T and r['cure'] and r['pick']==0 and r['rows']==2,r
    assert 'Cast time' in T and 'Ready' in T and '6″' in T and 'Available' in T,T
    assert await pg.locator('.sp-ready').first.inner_text()=='3/3'
    await pg.evaluate("()=>{setTgt('pc');charWin('spells')}")
    assert 'Maud' in await pg.inner_text('#sp-tgt')
    assert '20 / 40' in await pg.inner_text('#sp-tgt')
    await pg.click('[data-spgo="0"]')
    assert 1<=await pg.evaluate('curHp()-20')<=8
    assert await pg.locator('.sp-ready').first.inner_text()=='2/3'
    await pg.click('[data-spfold="cleric2"]')
    await pg.click('[data-spcard="2"]')
    card=await pg.inner_text('#sp-card')
    assert all(x in card for x in ['1–3 persons','Hold Person','4 rounds + 1/level','Player Guide p. 133','negates']),card
    await pg.click('#sp-card-x')
    await pg.fill('#sp-q','hold')
    assert await pg.locator('[data-spcard]').count()==1
    await pg.fill('#sp-q','')
    await pg.click('[data-spview=now]')
    assert await pg.locator('[data-spcard]').all_text_contents()==['Cure Light Wounds','Light']
    await pg.click('[data-spview=prepared]')
    await pg.locator('[data-spfold]').first.click()
    assert not await pg.locator('[data-spcard]').count()
    await b.close(); return errs


@scenario
async def foe_conditions_are_effect_records(p):
    """A spell's hold on a foe is an effect record with its source and time left, listed on the TARGET card."""
    b, pg, errs = await fresh(p, caster('fr', 'Cleric', 5))
    await pg.wait_for_function("()=>!!SPB", timeout=15000)
    await pg.evaluate(LEARN, [['Hold Person', 2, 'cleric']])
    await scene(pg, {'pc': 3, 'w': 0})
    await pg.evaluate(PERSONS)
    await pg.evaluate("()=>{window.monSave=()=>99;}")
    await pg.evaluate(CAST, [0, '1', False])
    r = await pg.evaluate("""()=>{const rec=fRec(F0,'held');CB.target=F0;renderTarget();const back=JSON.parse(JSON.stringify(F0.fx));
      return {rec:!!rec,src:rec&&rec.src,card:document.getElementById('tgt').innerText,tag:foeTag(F0),back:back[0].k};}""")
    assert r['rec'] and r['src'] == 'hold person (Maud)' and r['tag'] == 'held' and r['back'] == 'held', r
    assert 'Held' in r['card'] and 'hold person (Maud)' in r['card'] and 'until the end of round 10' in r['card'], r
    await pg.screenshot(path='/tmp/foe-fx.png')
    await b.close(); return errs


HASTE_CASES = [
 ('L1 fighter hasted (2/1)', {'lvl': 1, 'spec': ''}, {1: 2, 2: 2}),
 ('L1 sword spec hasted (3/1)', {'lvl': 1, 'spec': 'Long Sword'}, {1: 3, 2: 3}),
]

@scenario
async def haste_doubles_blows_and_movement(p):
    """Haste (PG p. 216): twice the attacks and movement; a 1/1 fighter strikes on initiative and in segment 10."""
    b, pg, errs = await open_game(p)
    base = {'cls': 'Fighter', 'profs': ['Long Sword', 'Long Bow', 'Dagger'], 'weapons': ['Long Sword', 'Long Bow', 'Dagger']}
    for n, (title, o, want) in enumerate(HASTE_CASES):
        cid = await pg.evaluate(MK, dict(base, tag='h%d' % n, name='H%d' % n, **o))
        await pg.evaluate("(id)=>enterWorld(id)", cid); await pg.wait_for_timeout(1500)
        await pg.evaluate("()=>addFx(ME0,'haste',500,'test')")
        out = await fight(pg, max(want), 0)
        cnt = {}; rd = 0
        for x in out:
            m = re.search(r'Round (\d+) —', x)
            if m: rd = int(m.group(1)); cnt[rd] = 0
            if re.search(r'attacks Giant frog', x): cnt[rd] = cnt.get(rd, 0) + 1
        for r, n_ in want.items():
            assert cnt.get(r) == n_, (title, cnt, want, out[:12])
    await scene(pg, {'pc': 3, 'w': 0})
    mv = await pg.evaluate("()=>{addFx(ME0,'haste',50,'test');const a=fullSq();CUR.fx=[];const b=fullSq();return [a,b];}")
    assert mv[0] == 2 * mv[1], mv
    await b.close(); return errs


@scenario
async def slow_and_prayer_in_a_fight(p):
    """Slow (p. 220): half move, a blow every other round, cumulative. Prayer (p. 141): +1 for your side in it, −1 for foes."""
    b, pg, errs = await fresh(p, caster('sl', 'Magic-User', 6))
    await pg.wait_for_function("()=>!!SPB", timeout=15000)
    info = await pg.evaluate(LEARN, [['Slow', 3, 'magic-user'], ['Haste', 3, 'magic-user']])
    assert info[0].startswith('Slow|') and info[0].endswith('|true|magic-user'), info
    await scene(pg, {'pc': 3, 'w': 0})
    await pg.evaluate(PERSONS)
    r = await pg.evaluate("""()=>{const mv0=fullSq2(F0);const e=memList(CUR)[0];FEED.log=[];resolveSpell({w:ME0,I:spellInfo(CUR,e),tgt:F0});
      const rec=fRec(F0,'slowed'),log=FEED.log.join(' ').replace(/<[^>]+>/g,''),r0=CB.round,off=[];for(let i=0;i<4;i++){CB.round=r0+i;off.push(slowOff(F0));}CB.round=r0;
      const mv1=fullSq2(F0);resolveSpell({w:ME0,I:spellInfo(CUR,e),tgt:F0});const n2=fRec(F0,'slowed').n,mv2=fullSq2(F0);
      CB.target=F0;renderTarget();return {mv0,mv1,mv2,n2,off,log,card:document.getElementById('tgt').innerText,cnt:CB.foes.filter(f=>fRec(f,'slowed')).length};}""")
    assert r['mv1'] == r['mv0'] // 2 and r['mv2'] == r['mv0'] // 4 and r['n2'] == 2, r
    assert r['off'] == [True, False, True, False], r
    assert 'Slowed' in r['card'] and 'slow (Maud)' in r['card'], r
    assert r['cnt'] == min(6, await pg.evaluate("()=>CB.foes.length")) or r['cnt'] >= 1, r
    h = await pg.evaluate("""()=>{CUR.age='30';const e=memList(CUR)[1];FEED.log=[];resolveSpell({w:ME0,I:spellInfo(CUR,e),tgt:ME0});
      return {on:!!fxOn(ME0,'haste'),age:CUR.age,log:FEED.log.join(' ').replace(/<[^>]+>/g,'')};}""")
    assert h['on'] and h['age'] == 32 and 'Haste' in h['log'], h
    p2 = await pg.evaluate("""()=>{CB.zones=[{k:'prayer',x:tok.x,y:tok.y,r:sq5(12),to:CB.round+3,src:'prayer (Test)'}];
      F0.x=tok.x+sq5(2);F0.y=tok.y;const th=pcToHit(F0,curWeapon());const near=prayMod(F0);F0.x=tok.x+sq5(20);const far=prayMod(F0);
      const fx=effectsOf(ME0).find(e=>e.name==='Prayer');cloudRound(CB.zones[0]);return {me:prayMod(ME0),near,far,parts:th.parts.map(x=>x[1]),fx:!!fx};}""")
    assert p2['me'] == 1 and p2['near'] == -1 and p2['far'] == 0 and 'prayer' in p2['parts'] and p2['fx'], p2
    await b.close(); return errs


@scenario
async def strength_raises_the_score_out_of_a_fight(p):
    """Strength (p. 213): a turn to cast, +1d6 (+1 for fighters); only fighters go past 18, as 18/00."""
    b, pg, errs = await fresh(p, caster('st', 'Magic-User', 3))
    await pg.wait_for_function("()=>!!SPB", timeout=15000)
    info = await pg.evaluate(LEARN, [['Strength', 2, 'magic-user']])
    assert info[0].startswith('Strength|') and info[0].endswith('|true|magic-user'), info
    r = await pg.evaluate("""()=>{CUR.str=12;CUR.strPct=0;const before=strProf();const e=memList(CUR)[0],I=spellInfo(CUR,e),t0=nowAbs();
      const why=castOoc(ME0,e,I,ME0),rec=fxOn(ME0,'str'),mins=nowAbs()-t0;
      const cases=[[16,0,false,4],[16,0,true,3],[18,50,true,1],[15,0,true,2]].map(([s,p,ftr,n])=>{CUR.fx=[{k:'str',n,until:nowAbs()+99,src:'t'}];return strEff(ME0,s,p,ftr).join('/');});
      return {why,n:rec&&rec.n,mins,cases,row:effectsOf(ME0).filter(x=>x.name==='Strength').map(x=>x.does)};}""")
    assert r['why'] == '' and 1 <= r['n'] <= 6 and r['mins'] >= 10, r
    assert r['cases'] == ['18/0', '18/100', '18/100', '17/0'], r
    await pg.evaluate("()=>{CUR.fx=[];}")
    await b.close(); return errs


@scenario
async def invisibility_and_mirror_image_guard_the_caster(p):
    """Invisibility (pp. 186, 210; 1.6.10.8): foes −4, +4 saves, ends on attacking. Mirror image (p. 212): blows go to images."""
    b, pg, errs = await fresh(p, caster('iv', 'Magic-User', 4))
    await pg.wait_for_function("()=>!!SPB", timeout=15000)
    info = await pg.evaluate(LEARN, [['Invisibility', 2, 'magic-user'], ['Mirror Image', 2, 'magic-user']])
    assert all(x.endswith('|true|magic-user') for x in info), info
    await scene(pg, {'pc': 3, 'w': 0})
    await pg.evaluate(PERSONS)
    r = await pg.evaluate("""()=>{const I0=spellInfo(CUR,memList(CUR)[0]);FEED.log=[];resolveSpell({w:ME0,I:I0,tgt:ME0});const on=!!fxOn(ME0,'invis');
      CUR.hpCurrent=CUR.hpMax=500;F0.x=tok.x+sq5(1);F0.y=tok.y;F0.M=Object.assign({},F0.M,{attacks:[{name:'strike',dmg:'1d2'}]});FEED.log=[];foeAttack(F0);const lg=FEED.log.join(' ').replace(/<[^>]+>/g,'');
      const row=effectsOf(ME0).find(e=>e.name==='Invisibility');resolvePcAttack(F0,curWeapon());const off=!fxOn(ME0,'invis');
      return {on,lg,dur:row&&row.dur,off};}""")
    assert r['on'] and '− 4 invisible' in r['lg'] and r['dur'] == 'until broken' and r['off'], r
    m = await pg.evaluate("""()=>{const I1=spellInfo(CUR,memList(CUR)[1]);resolveSpell({w:ME0,I:I1,tgt:ME0});const e=fxOn(ME0,'mirror');e.n=2;
      const keep=Math.random;Math.random=()=>0;FEED.log=[];const hp=curHp();window.monThac0=()=>-20;foeAttack(F0);Math.random=keep;
      return {n:fxOn(ME0,'mirror')?fxOn(ME0,'mirror').n:0,hp0:hp,hp1:curHp(),lg:FEED.log.join(' ').replace(/<[^>]+>/g,'')};}""")
    assert m['n'] == 1 and m['hp0'] == m['hp1'] and 'images — it breaks' in m['lg'], m
    await b.close(); return errs


@scenario
async def faerie_fire_and_dispel_magic(p):
    """Faerie fire (p. 162): +2 to hit lit foes. Dispel magic (p. 215): own spells end, others on d100 by level."""
    b, pg, errs = await fresh(p, caster('dm', 'Magic-User', 7))
    await pg.wait_for_function("()=>!!SPB", timeout=15000)
    info = await pg.evaluate(LEARN, [['Dispel Magic', 3, 'magic-user'], ['Hold Person', 3, 'magic-user']])
    assert all(x.endswith('|true|magic-user') for x in info), info
    await scene(pg, {'pc': 3, 'w': 0})
    await pg.evaluate(PERSONS)
    r = await pg.evaluate("""()=>{fAdd(F0,'lit',{to:CB.round+4,src:'faerie fire (Test)',lvl:3});const th=pcToHit(F0,curWeapon());
      CB.target=F0;renderTarget();const card=document.getElementById('tgt').innerText;
      fAdd(F0,'held',{to:CB.round+9,src:'hold person (Maud)',lvl:7});addFx(ME0,'haste',20,'Otto',{lvl:20});
      const keep=Math.random;Math.random=()=>0.99;FEED.log=[];resolveSpell({w:ME0,I:spellInfo(CUR,memList(CUR)[0]),tgt:{x:F0.x,y:F0.y}});Math.random=keep;
      return {parts:th.parts.map(x=>x[1]),card,held:!!fRec(F0,'held'),lit:!!fRec(F0,'lit'),haste:!!fxOn(ME0,'haste'),ch:[dispelChance(7,3),dispelChance(7,20),dispelChance(5,5)],
        lg:FEED.log.join(' ').replace(/<[^>]+>/g,'')};}""")
    assert 'faerie fire' in r['parts'] and 'Faerie fire' in r['card'], r
    assert not r['held'] and r['lit'] and r['ch'] == [70, 24, 50], r
    assert '(your own) ends' in r['lg'] and 'holds' in r['lg'], r
    await b.close(); return errs


@scenario
async def faerie_fire_cast_by_a_druid(p):
    """Faerie fire outlines a Medium foe a level (two Small), not a Large one; the Spells tab shows its OSRIC row."""
    b, pg, errs = await fresh(p, caster('fd', 'Druid', 2))
    await pg.wait_for_function("()=>!!SPB", timeout=15000)
    info = await pg.evaluate(LEARN, [['Faerie Fire', 1, 'druid']])
    assert info[0].endswith('|true|druid'), info
    await scene(pg, {'pc': 3, 'w': 0})
    await pg.evaluate(PERSONS)
    r = await pg.evaluate("""()=>{FEED.log=[];resolveSpell({w:ME0,I:spellInfo(CUR,memList(CUR)[0]),tgt:F0});const n=CB.foes.filter(f=>fRec(f,'lit')).length;
      CB.foes.forEach(f=>fDrop(f,'lit'));F0.M=Object.assign({},F0.M,{size:'L'});FEED.log=[];resolveSpell({w:ME0,I:spellInfo(CUR,memList(CUR)[0]),tgt:F0});
      const big=!fRec(F0,'lit'),ref=spellRef(spellInfo(CUR,memList(CUR)[0]));return {n,big,pg:ref.pg,lg:FEED.log.join(' ').replace(/<[^>]+>/g,'')};}""")
    assert r['n'] == min(2, await pg.evaluate("()=>CB.foes.length")) and r['big'] and r['pg'] == 162, r
    await b.close(); return errs


BRACERS_PC = """(o)=>{const c={_id:'add_test_br'+o.tag,_system:'add1e',characterName:'Bria',race:'human',characterClass:'Magic-User',level:'9',alignment:'Neutral',moveBase:'12"',hpMax:30,hpCurrent:30,
 str:10,int:17,wis:10,dex:18,con:10,cha:10,acBase:4,acDexAdj:-4,acMagAdj:-3,ac:-3,acShieldless:-3,armorWorn:o.armour,proficiencies:['Dagger'],
 items:[{name:o.armour,location:'equipped',qty:1,weight:10,notes:'magical'},{name:'Ring of Protection +3',location:'equipped',qty:1,weight:0,notes:'magical'},{name:'Ring of Protection +1',location:'equipped',qty:1,weight:0,notes:'magical'}],
 weapons:[{name:'Dagger'}],savePPD:10,saveSpell:8,wealthGP:100};saveChar(c);return c._id;}"""

@scenario
async def bracers_and_ring_of_protection(p):
    """Bracers of armour +6 (AC 4), a +3 ring and Dex 18 make AC −3; only the strongest ring counts; not over magic armour."""
    b, pg, errs = await open_game(p)
    out = []
    for tag, arm in (('a', 'Bracers of Armour +6'), ('b', 'Bracers of Defense AC 4')):
        cid = await pg.evaluate(BRACERS_PC, {'tag': tag, 'armour': arm})
        await pg.evaluate("(id)=>enterWorld(id)", cid); await pg.wait_for_timeout(1500)
        out.append(await pg.evaluate("()=>({ac:acNow(),sl:+CUR.acShieldless,rear:+CUR.acRear,base:+CUR.acBase,arm:CUR.armorWorn,save:ringSave(CUR),worn:CUR.items.filter(r=>isWorn(CUR,r)).map(r=>r.name)})"))
    for r in out:
        assert r['ac'] == -3 and r['sl'] == -3 and r['rear'] == 1 and r['save'] == 3 and r['arm'] == '', out
    r = await pg.evaluate("""()=>{const mk=(items,extra)=>Object.assign({acBase:10,acDexAdj:-4,acShieldAdj:0,items},extra||{});
      const ring={name:'Ring of Protection +3',worn:true};
      const a=mk([{name:'Chain mail +1',notes:'armor',worn:true},ring],{acBase:5});protAC(a);
      const s=mk([{name:'Bracers of Armour +6',worn:true},ring],{acShieldAdj:-1});protAC(s);
      const off=mk([{name:'Bracers of Armour +6',worn:false},ring]);protAC(off);
      return {magicArmour:a.ac,shield:[s.ac,s.acShieldless],off:off.ac};}""")
    assert r['magicArmour'] == 0 and r['shield'] == [2, -3] and r['off'] == 3, r
    await b.close(); return errs


@scenario
async def declarations_end_when_initiative_is_rolled(p):
    """Marking a foe while the other side acts first does not name it as your declared target (or re-roll initiative)."""
    b, pg, errs = await fresh(p, FIGHTER)
    await scene(pg, {'pc': 3, 'w': 0})
    r = await pg.evaluate("""()=>{afterPlayer();return new Promise(res=>{const t0=Date.now(),go=()=>{if(!CB||Date.now()-t0>8000)return res({to:true});
        if(CB.phase!=='declare'){setTimeout(go,50);return;}
        const x=declOf(ME0);CB.decl[fk(ME0)]={k:'attack'};const R0=CB.round;declDone();const ph=CB.phase;markFoe(F1);
        res({ph,tgt:(declOf(ME0)||{}).tgt?declOf(ME0).tgt.name:null,round:CB.round===R0});};go();});}""")
    assert r.get('ph') != 'declare' and r.get('tgt') is None and r.get('round'), r
    w = await pg.evaluate("()=>{CUR.weapons=[{name:'frost brand sword, long'}];CUR.wieldIdx=0;const w=curWeapon();return [w.dmg,w.magic];}")
    assert w == ['1d8', 3], w
    await b.close(); return errs

@scenario
async def advancement_gm_corrections(p):
    """Editing XP preserves trained levels. HP corrections follow the selected actor."""
    b, pg, errs = await fresh(p, dict(SW, name='Val', cls='Magic-User/Thief', lvl='8/8'))
    try:
        await pg.evaluate("""()=>{
          Object.assign(CUR,{race:'elf',int:18,dex:18,xpTotal:96000,xpTotal2:82000,hpCurrent:29,hpMax:39});
          hud();charWin('level');
        }""")
        assert not await pg.locator('#lv-edit').count()
        await pg.evaluate("()=>{localStorage.setItem(GM_KEY,'1');charWin('level')}")
        for xp, ready in [(140000,'9/8'),(96000,'8/8')]:
            await pg.click('#lv-edit')
            await pg.fill('#lv-xp0',str(xp))
            await pg.click('#lv-ok')
            assert await pg.evaluate("()=>[CUR.levelReady,CUR.level,CUR.xpTotal2]")==[ready,'8/8',82000]
        await pg.evaluate("""()=>{
          const H={kind:'henchman',id:'hz',name:'Hal',classes:['fighter'],ch:{characterName:'Hal',characterClass:'Fighter',
            level:'4',hpMax:30,hpCurrent:21,xpTotal:9000,items:[],weapons:[],levelLog:[{label:'Fighter 4',hp:5}]}};
          defM(H);RET.members.push(H);saveRet();GEAR.who='hz';charWin('level');
        }""")
        await pg.click('[data-lvedit]')
        await pg.fill('#lv-hp','7')
        await pg.click('#lv-ok')
        assert await pg.evaluate("""()=>{loadRet();const h=RET.members.find(m=>m.id==='hz').ch;
          return [GEAR.who,h.hpCurrent,h.hpMax,h.levelLog[0].hp,CUR.hpMax,roster().find(c=>c._id===CUR._id).xpTotal]}""")==['hz',23,32,7,39,96000]
    finally:
        await b.close()
    return errs

@scenario
async def tracker_detaches_and_follows_combat(p):
    """Pop out during declarations, advance a round and dock without changing turns."""
    b, pg, errs = await fresh(p, SW)
    try:
        await pg.evaluate(SETUP, dict(pc=2,w=0))
        await pg.wait_for_selector('#decl-go',timeout=5000)
        assert 'Commit Actions' in await pg.inner_text('#decl-go')
        assert not await pg.is_visible('[data-cact=end]')
        await pg.wait_for_selector('#here.popped')
        head = await pg.locator('#ct-round').bounding_box()
        await pg.mouse.move(head['x']+10, head['y']+10)
        await pg.mouse.down()
        await pg.mouse.move(head['x']+75, head['y']+42,steps=5)
        await pg.mouse.up()
        assert (await pg.locator('#ct-round').bounding_box())['x']>head['x']+40
        await pg.click('#decl-go')
        await pg.wait_for_selector('[data-cact=end]:enabled',timeout=8000)
        assert await pg.locator('#here.popped .act[data-trk=pc]').count()==1
        assert await pg.locator('#ct-body .act').count()==1
        await pg.click('[data-cact=end]')
        await pg.wait_for_selector('#decl-go',timeout=8000)
        assert await pg.evaluate("()=>CB.round===2 && !$('here').querySelector('.act')")
        await pg.click('#ct-switch')
        assert not await pg.locator('#here.popped').count()
        await pg.evaluate("()=>endCombat()")
        assert not await pg.locator('#ct-body').count()
    finally:
        await b.close()
    return errs

@scenario
async def travel_identity_and_clock(p):
    """An old same-hex cache and another tab cannot redirect a saved march."""
    b, pg, errs = await open_game(p)
    try:
        await pg.evaluate("""()=>{
          localStorage.setItem('gcc-active-char','one');
          ADNDWhere.setWorld('one',54,49,'N4-96','A','-160,70');
          localStorage.setItem('gh-party-sub-one','-159,69');
          localStorage.setItem('gh-party-site-one','moathouse');
          localStorage.setItem('gh-journey-active',JSON.stringify({status:'active'}));
        }""")
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A',wait_until='domcontentloaded')
        await pg.wait_for_function("location.search.includes('pc=one')&&window.GHMapHost")
        await pg.evaluate("""()=>{window.otherMap=window.open('about:blank');otherMap.localStorage.setItem('gcc-active-char','two');
          otherMap.localStorage.setItem('gcc-adnd-camp','B');otherMap.close()}""")
        result=await pg.evaluate("""()=>{
          localStorage.setItem(partySubKey(),'-159,69');
          savePartyPos(54,49);
          const saved=ADNDWhere.get('one','A');
          GHMapHost.setParty(54,49,'-159,69');
          const moved=partySub();
          GHMapHost.setParty(54,49,'-160,70');
          const start=(570*364+30)*1440+1170;
          localStorage.setItem(ADNDWhere.clockKey('one'),JSON.stringify({year:570,doy:30,min:1170}));
          const rt=subhexTravel().route(partySub(),{Q:-159,R:69},{move:12}),plan=marchPlan(rt);
          scheduleTick=()=>{};
          const ok=startSubJourney(-159,69,{move:12});
          return [saved.sub,moved,ADNDWhere.get('two','B'),activePcId(),ADNDWhere.camp(),ok,plan.arrival,plan.camps.length,state.journey.sub.endAbs, start];
        }""")
        assert result[:6]==['-160,70',{'Q':-159,'R':69},None,'one','A',True], result
        assert result[7]==1 and result[6]==result[8]>result[9]+720, result
        await pg.reload(wait_until='domcontentloaded')
        await pg.wait_for_function("state.journey?.status==='paused'")
        actual=await pg.evaluate("""()=>{
          scheduleTick=()=>{}; GCCEncounters.check=()=>({occurred:false});
          continueJourney();
          for(let i=0;i<10&&state.journey.status==='active';i++)tickJourney();
          return [activePcId(),ADNDWhere.camp(),state.journey.status,partySub(),pcClockAbs(),loadActiveJourney()];
        }""")
        assert actual==['one','A','arrived',{'Q':-159,'R':69},result[6],None], actual
        crossing=await pg.evaluate('''()=>{
          const T=subhexTravel(),r=T.route(partySub(),{Q:-160,R:70},{move:12});
          const fixture={...r,T:[0,.625],days:.625,cells:[r.cells[0],r.cells.at(-1)],crossings:[{i:1,how:'floats'}]};
          subhexTravel=()=>({...T,route:()=>fixture});
          const start=pcClockAbs(),forecast=marchPlan(fixture).arrival;
          const finish=()=>{for(let i=0;i<10&&state.journey.status==='active';i++)tickJourney()};
          startSubJourney(-160,70,{move:12,continuous:false});finish();
          const mid=[partySub(),pcClockAbs()-start];
          marchOn();finish();
          return [...mid,partySub(),pcClockAbs()-start,forecast-start];
        }''')
        assert crossing==[{'Q':-159,'R':69},360,{'Q':-160,'R':70},450,450], crossing
    finally:
        await b.close()
    return errs

@scenario
async def map_scale_and_geography(p):
    """Scale changes keep the camera, authored terrain, path joins and crossing pins."""
    b, pg, errs = await open_game(p)
    try:
        await pg.goto('http://game.local/greyhawk-map.html', wait_until='domcontentloaded')
        await pg.wait_for_timeout(4500)
        r = await pg.evaluate("""()=>{
          const SD=GCCSubhexData,T=GCCSubhexTravel, w=document.getElementById('map-wrap');
          const center=()=>stageToMap((w.clientWidth/2-state.panX)/state.zoom,(w.clientHeight/2-state.panY)/state.zoom);
          openSubhexAt(55,49);
          const a=center();
          subhexMode='on'; GHMapHost.setScale('world');
          const world=!subhexShown;
          GHMapHost.setScale('region'); GHMapHost.setScale('local');
          const b=center();
          const keys=new Set(['1,0','2,0','3,0']);
          const pin=T.crossings(keys,keys,new Set(),q=>q===3?'bridge':null)[0].at;
          const g=GCCWorldMap.buildSubhex(['water_fresh','water_deep','forest'].map((t,Q)=>({
             Q,R:0,t,x:3*Q,y:Math.sqrt(3)*Q})),2,{glyphs:false});
          const shore=g.querySelector('.subhex-shore').getAttribute('d');
          const before=GCCSubhexPaths.listPaths;
          let joined;
          try {
            GCCSubhexPaths.listPaths=()=>['road','river'].map(kind=>({kind,cells:[{Q:-161,R:70},{Q:-160,R:70},{Q:-160,R:71}]}));
            const sub=subhexDrawing();
            joined=sub.paths.every(p=>{
              const end=sub.cut([{col:55,row:49},{col:54,row:49}],p.kind)[0].at(-1), v=mapToStage(end.x,end.y);
              return p.pts.some(pt=>Math.hypot(pt.x-v.x,pt.y-v.y)<.001);
            }) && sub.paths.length===2;
          } finally { GCCSubhexPaths.listPaths=before; }
          SD.setSubhexOverride(-160,70,{terrain:'hills'});
          buildSubhexLayer();
          return [world,subhexShown,Math.hypot(a.x-b.x,a.y-b.y)<.001,pin.Q,(shore.match(/Q/g)||[]).length,joined,
             SD.getSubhex(-160,70,'forest').terrain,routeGroundAt(-160,70).w<10];
        }""")
        assert r == [True,True,True,3,10,True,'hills',True], r
    finally:
        await b.close()
    return errs

@scenario
async def trek_controls(p):
    """Pause a real walk, reload, continue once and inspect the clear check and site action."""
    b, pg, errs = await open_game(p)
    try:
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=one',wait_until='domcontentloaded')
        await pg.wait_for_function('window.GHMapHost && window.GCCEncounters')
        await pg.wait_for_timeout(3500)
        await pg.evaluate("""()=>{
          GHMapHost.setParty(54,49,'-160,70');
          localStorage.setItem(ADNDWhere.clockKey('one'),JSON.stringify({year:570,doy:30,min:480}));
          GHMapHost.setScale('local',true);
          const q=GCCSubhexData.subhexSvgCenter(-159,69),s=stageToScreen(mapToStage(q.x,q.y));
          openDestAt(s.x,s.y,false);
        }""")
        assert await pg.inner_text('#reach-card .rc-go')=='Travel Here'
        assert '3 mi' in await pg.inner_text('#reach-card .rc-facts')
        # Pause before the first 900ms tick even on a busy test host.
        await pg.evaluate("""()=>{
          document.querySelector('#reach-card .rc-go').click();
          document.querySelector('#trek-action').click();
        }""")
        assert await pg.inner_text('#trek-action')=='Resume'
        assert not await pg.is_visible('#journey-log')
        await pg.wait_for_timeout(1100)
        assert await pg.evaluate('state.journey.status')=='paused'
        await pg.reload(wait_until='domcontentloaded')
        await pg.wait_for_selector('#trek-action')
        await pg.evaluate("""()=>{window.checks=0;GCCEncounters.check=()=>{checks++;return {occurred:false,roll:8,die:12,successOn:1,ctx:{dmgTerrain:'plain'}}}}""")
        assert await pg.inner_text('#trek-action')=='Resume'
        await pg.click('#trek-action')
        await pg.wait_for_function("state.journey?.status==='arrived'",timeout=15000)
        assert await pg.evaluate('checks')==1
        assert await pg.is_visible('[data-rc=enter]')
        await pg.click('[data-rc=log]')
        assert 'd12 → 8' in await pg.inner_text('#jl-body')
        await pg.click('#jl-close')
        await pg.evaluate('''()=>{
          localStorage.setItem(ADNDWhere.clockKey('one'),JSON.stringify({year:570,doy:30,min:1200}));
          setPartyGoal({Q:-160,R:70,name:'Hommlet'});
          openPartyCard();
        }''')
        assert 'Make Camp' in await pg.inner_text('[data-rc=march]')
        await pg.click('[data-rc=march]')
        await pg.click('#gh-field[data-camp] button:not([type])')
        assert await pg.evaluate('pcClockAbs()%1440')==480
        await pg.evaluate('marchOn()')
        await pg.wait_for_function("state.journey?.status==='arrived'",timeout=15000)
        assert await pg.evaluate('partySub()')=={'Q':-160,'R':70}
        assert await pg.evaluate('pcClockAbs()%1440')==570
    finally:
        await b.close()
    return errs

@scenario
async def shared_map_editor(p):
    """Inspect safely, switch scale and brush, edit a label and undo it without leaving the inspector."""
    b, pg, errs = await open_game(p)
    pg.set_default_timeout(10000)
    try:
        await pg.goto('http://game.local/greyhawk-map.html',wait_until='domcontentloaded')
        await pg.wait_for_timeout(4200)
        await pg.evaluate("""()=>{
          document.body.classList.add('gh-gm');
          GHMapHost.setScale('world',true);
          document.getElementById('btn-hex-edit').click();
        }""")
        await pg.wait_for_function("document.querySelector('[data-he-scale=world]').ariaPressed==='true'")
        assert await pg.is_visible('[data-hs-tab=inspect][aria-pressed=true]')
        before=await pg.evaluate('GCCSubhexData.authoredCount()')
        await pg.mouse.click(510,400)
        assert 'Terrain' in await pg.inner_text('#he-pane-inspect')
        await pg.click('[data-hs-tab=paint]')
        await pg.click('[data-terrain=hills].he-swatch')
        await pg.click('[data-he-scale=local]')
        await pg.wait_for_selector('[data-hs-terrain=hills].on')
        await pg.click('[data-hs-tab=inspect]')
        await pg.mouse.click(510,400)
        await pg.wait_for_selector('[data-hs-cname]')
        assert await pg.evaluate('GCCSubhexData.authoredCount()')==before
        await pg.click('[data-hs-tab=labels]')
        await pg.mouse.click(510,400)
        original=await pg.input_value('[data-hs-cname]')
        await pg.fill('[data-hs-cname]','Fox Meadow')
        await pg.press('[data-hs-cname]','Tab')
        await pg.wait_for_function("document.querySelector('#subhex-layer').textContent.includes('Fox Meadow')")
        await pg.click('#he-undo')
        assert await pg.input_value('[data-hs-cname]')==original
        await pg.click('#he-redo')
        assert await pg.input_value('[data-hs-cname]')=='Fox Meadow'
        await pg.click('[data-hs-x]')
        await pg.click('[data-hs-label]:has-text("Fox Meadow")')
        await pg.click('[data-hs-tab=fog]')
        assert await pg.evaluate('GCCSubhexEdit.fogBrushOn()')
        await pg.click('[data-hs-tab=regions]')
        assert not await pg.evaluate('GCCSubhexEdit.fogBrushOn()')
        await pg.click('[data-he-scale=world]')
        await pg.wait_for_selector('#he-pane-outline.active')
        await pg.click('[data-hs-tab=paths]')
        await pg.click('[data-pfmode=road]')
        await pg.click('[data-pfmode=river]')
        await pg.click('#he-pf-new')
        await pg.fill('#he-pf-form-name','Alder Brook')
        await pg.click('#he-pf-form-begin')
        await pg.mouse.click(515,390)
        await pg.wait_for_selector('#he-pf-save:enabled')
        await pg.click('[data-he-scale=local]')
        await pg.wait_for_selector('#hex-edit-panel.he-subhex')
        await pg.click('[data-he-scale=world]')
        await pg.wait_for_selector('#he-pf-save:enabled')
        assert 'Alder Brook' in await pg.inner_text('#he-pf-tracehdr')
        await pg.click('#he-pf-cancel')
        panel=pg.locator('#hex-edit-panel')
        rect=await panel.bounding_box()
        await pg.mouse.move(rect['x']+35,rect['y']+14)
        await pg.mouse.down()
        await pg.mouse.move(rect['x']-65,rect['y']+34,steps=4)
        await pg.mouse.up()
        assert (await panel.bounding_box())['x'] < rect['x']-75
        await pg.click('[data-hs-tab=features]')
        await pg.wait_for_selector('#he-pane-landmarks.active')
        await pg.click('.he-collapse')
        assert not await pg.is_visible('#he-scale')
        await pg.click('[data-hs-tab=lakes]')
        await pg.wait_for_selector('[data-hs-newlake]')
        await pg.click('.he-close')
        assert not await pg.is_visible('#he-tools')
    finally:
        await b.close()
    return errs

@scenario
async def continuous_road_trip(p):
    """Select a winding road destination once. Camp, reload and finish at the previewed time."""
    b, pg, errs = await open_game(p)
    try:
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=walker',wait_until='domcontentloaded')
        await pg.wait_for_timeout(4500)
        pt=await pg.evaluate("""()=>{
          GHMapHost.setParty(54,49,'-160,70');
          localStorage.setItem(ADNDWhere.clockKey('walker'),JSON.stringify({year:570,doy:30,min:480}));
          GHMapHost.setScale('local',true);
          const p=GCCSubhexData.subhexSvgCenter(-156,60);
          const st=mapToStage(p.x,p.y), w=document.getElementById('map-wrap');
          state.panX=w.clientWidth/2-st.x*state.zoom;state.panY=w.clientHeight/2-st.y*state.zoom;
          applyTransform();buildSubhexLayer();
          scheduleTick=()=>{};GCCEncounters.check=()=>({occurred:false});
          return stageToScreen(st);
        }""")
        await pg.mouse.click(pt['x'],pt['y'])
        await pg.wait_for_selector('[data-follow-roads]')
        assert await pg.is_checked('[data-follow-roads]') and await pg.is_checked('[data-continuous]')
        plan=await pg.evaluate("""()=>{const r=subhexDest.rt,plan=marchPlan(r);
          return [r.miles,r.cells.filter(c=>!c.road).length,plan.arrival,plan.camps.length]}""")
        assert plan[1]==0 and plan[3]>0, plan
        await pg.uncheck('[data-follow-roads]')
        fast=await pg.evaluate('subhexDest.rt.miles')
        assert fast < plan[0], (fast,plan)
        await pg.check('[data-follow-roads]')
        await pg.click('#reach-card .rc-go')
        mid=await pg.evaluate("""()=>{
          for(let i=0;i<4;i++) tickJourney();
          return [state.journey.status,GHMapHost.journey().sub,partySub(),state.journey.sub.i,partyGoal()];
        }""")
        assert mid[0]=='active' and mid[1]=='-156,60' and mid[3]>0 and mid[4] is None,mid
        await pg.reload(wait_until='domcontentloaded')
        await pg.wait_for_function("state.journey?.status==='paused'")
        result=await pg.evaluate("""()=>{
          scheduleTick=()=>{}; GCCEncounters.check=()=>({occurred:false});
          continueJourney();
          for(let i=0;i<100 && state.journey.status==='active';i++) tickJourney();
          return [state.journey.status,partySub(),pcClockAbs(),loadActiveJourney(),partyGoal(),state.journey.log.filter(e=>e.slot==='night').length];
        }""")
        assert result==['arrived',{'Q':-156,'R':60},plan[2],None,None,plan[3]],(result,plan)
        print('Road vs fastest miles',plan[0],fast,'camps',plan[3])
    finally:
        await b.close()
    return errs

@scenario
async def party_road_plan(p):
    """Party picker retains the exact destination, road bends, and controls when setting off."""
    b, pg, errs = await open_game(p)
    try:
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=leader',wait_until='domcontentloaded')
        await pg.wait_for_timeout(4300)
        point=await pg.evaluate("""()=>{
          GHMapHost.setParty(54,49,'-160,70');
          GHMapHost.setScale('region',true);
          GHMapHost.pick((col,row,e)=>GHMapHost.planWalk(e,plan=>window.shared=plan));
          const q=GCCSubhexData.subhexSvgCenter(-156,60);
          return stageToScreen(mapToStage(q.x,q.y));
        }""")
        await pg.mouse.click(point['x'],point['y'])
        await pg.wait_for_function('window.shared?.walk')
        assert await pg.evaluate('shared.byRoad && shared.walk.Q===-156 && shared.walk.R===60')
        await pg.uncheck('[data-follow-roads]')
        assert not await pg.evaluate('shared.byRoad')
        await pg.check('[data-follow-roads]')
        result=await pg.evaluate("""()=>{
          const w=shared.walk, start=(570*364+30)*1440+480;
          clearSubhexDest();
          scheduleTick=()=>{};
          let n=0;
          GCCEncounters.check=()=>++n===2?{occurred:true,monster:{name:'Orc'},mmStats:{hd:1},encounterId:'party-test'}:{occurred:false};
          handOffToGame=()=>true;
          const started=GHMapHost.setOffSub(w.Q,w.R,start,12,w);
          const j=state.journey, same=shared.line===j.sub.cells.map(c=>c.Q+','+c.R).join(' ');
          for(let i=0;i<12&&j.status==='active'&&n<2;i++)tickJourney();
          const paused=j.status==='paused' && j.pauseReason==='encounter' && j.pendingEncounter?.encounterId==='party-test';
          // Simulate the applied result before resuming. A pending fight reopens on Continue.
          j.pendingEncounter=null;
          continueJourney();
          for (let i=0;i<30 && j.status==='active';i++) tickJourney();
          // Weather can change the arrival day. Verify every scheduled roll, including after resume.
          const expected=[];
          for(let day=Math.floor(start/1440);day<=Math.floor(j.sub.endAbs/1440);day++)
            for(const minute of [540,900,1380]){
              const at=day*1440+minute;
              if(at>start && at<=j.sub.endAbs)expected.push(at);
            }
          const rolls=j.log.filter(e=>e.rolled).map(e=>e.abs);
          return [started,same,paused,j.status,partySub(),n===expected.length&&JSON.stringify(rolls)===JSON.stringify(expected)?true:[n,rolls,expected]];
        }""")
        assert result==[True,True,True,'arrived',{'Q':-156,'R':60},True],result
    finally:
        await b.close()
    return errs

@scenario
async def field_book(p):
    """Camp once per night, find a clue, and keep the discoveries local to this PC."""
    b,pg,errs=await open_game(p)
    try:
        url='http://game.local/greyhawk-map.html?campaign=A&pc=wild'
        await pg.goto(url,wait_until='domcontentloaded')
        await pg.wait_for_timeout(4200)
        await pg.evaluate("""()=>{
          const owner=GCCSubhexData.ownerOf(-156,60);
          GHMapHost.setParty(owner.col,owner.row,'-156,60');
          document.body.classList.add('gh-gm');
          openPartyCard();
        }""")
        await pg.click('[data-rc=wild]',timeout=5000)
        await pg.check('#gh-field [name=track]')
        await pg.check('#gh-field [name=navigation]')
        for k,v in dict(food='3',water='2',watch0='Val',site='Lost abbey').items():
            await pg.fill('#gh-field [name='+k+']',v)
        await pg.click('#gh-field .pair:last-child button:last-child')
        r=await pg.evaluate("""()=>{
          clearSubhexDest(); GHMapHost.setParty(54,49,'-160,70');
          scheduleTick=()=>{}; GCCEncounters.check=()=>({occurred:false});
          const start=(570*364+30)*1440+480;
          startSubJourney(-156,60,{abs:start,move:12});
          const j=state.journey;
          for(let n=0;n<25&&j.status==='active';n++) tickJourney();
          GHWild.camp(j.startDate);
          const d=j.startDate;
          return [j.status,GHWild.markers().some(x=>x.at==='-156,60' && x.label==='Discovered Lost abbey'),
                  j.log.some(x=>x.message?.includes('Val')),GHWild.weather(d).summary===GHWild.weather(d).summary];
        }""")
        assert r==['arrived',True,True,True],r
        await pg.reload(wait_until='domcontentloaded')
        await pg.evaluate("GHWild.open()")
        assert await pg.input_value('#gh-field [name=food]')=='2'
        assert await pg.input_value('#gh-field [name=water]')=='1'
        assert 'Lost abbey' in await pg.inner_text('#gh-field section')
        await pg.click('#gh-field [data-pin]:has-text("Lost abbey")')
        assert await pg.evaluate("!document.querySelector('#gh-field[open]') && partySub().Q===-156")
        await pg.goto(url+'2',wait_until='domcontentloaded')
        assert await pg.evaluate('GHWild.markers().length')==0
    finally:
        await b.close()
    return errs

@scenario
async def lost_bearings(p):
    """A failed day check pauses off road. Regroup keeps the route and does not roll twice."""
    b,pg,errs=await open_game(p)
    try:
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=navigator',wait_until='domcontentloaded')
        await pg.wait_for_timeout(4000)
        result=await pg.evaluate("""()=>{
          GHMapHost.setParty(54,49,'-160,70');
          localStorage.setItem(ADNDWhere.scoped('gh-field-book'),JSON.stringify({navigation:true}));
          scheduleTick=()=>{}; GCCEncounters.check=()=>({occurred:false});
          let rolls=0;
          GCCLost.checkAndRoll=()=>{rolls++;return {rolled:true,lost:rolls===1,roll:rolls===1?1:10}};
          startSubJourney(-156,60,{abs:(570*364+30)*1440+480,move:12,preferRoads:false});
          const j=state.journey;
          tickJourney();
          const pause=[j.status,j.pauseReason,document.querySelector('#trek-action').textContent];
          document.querySelector('#trek-action').click();
          for(let i=0;i<20&&j.status==='active';i++)tickJourney();
          return [pause,j.status,partySub(),rolls,j.log.filter(x=>x.message?.startsWith('Navigation')).map(x=>x.day)];
        }""")
        assert result==[['paused','bearings','Regroup'],'arrived',{'Q':-156,'R':60},2,[0,1]],result
    finally:
        await b.close()
    return errs

@scenario
async def road_publication(p):
    """Use the actual two publishers with an in-memory Firestore substitute across page reloads."""
    b,pg,errs=await open_game(p)
    try:
        await pg.route('**/gcc-auth.js*',lambda route:route.fulfill(content_type='text/javascript',body="""
          window.GCCAuth={getUser:()=>({uid:sessionStorage.role||'gm'}),onAuthChange:f=>f({uid:sessionStorage.role||'gm'})};
          const doc=k=>({key:k,get:async()=>({exists:k==='gms/gm'||!!sessionStorage[k],data:()=>JSON.parse(sessionStorage[k])}),
            set:async v=>sessionStorage[k]=JSON.stringify(v),delete:async()=>sessionStorage.removeItem(k)});
          const mockDB={collection:c=>({doc:id=>doc(c+'/'+id)}),batch(){
            const ops=[];return {set:(ref,v)=>ops.push(()=>ref.set(v)),delete:ref=>ops.push(()=>ref.delete()),
              commit:async()=>{if(window.rejectBatch)throw Error('test rejection');for(const op of ops)await op()}};
          }};
          window.firebase={apps:[{}],firestore:()=>mockDB};
        """))
        async def load():
            await pg.goto('http://game.local/greyhawk-map.html',wait_until='domcontentloaded')
            await pg.wait_for_function("GCCMapLayers.getStatus().isGM && GCCPublish.isGM()",timeout=12000)
        await load()
        r=await pg.evaluate("""async()=>{
          const P=GCCPaths,S=GCCSubhexPaths,M=GCCMapLayers;
          const name=P.allRoadNames().find(n=>P.getRoadChain(n).length>=3);
          sessionStorage.base=name;
          P.saveRoad('Test track','track',P.getRoadChain(name));
          const p=S.createPath('trail','Test trail');
          S.appendCell(p.id,-160,70);S.appendCell(p.id,-159,69);
          sessionStorage.slug=p.id;
          const a=await M.publish();
          return [a.ok,!!sessionStorage['paths/'+p.id],!!P.getRoadChain('Test track')];
        }""")
        assert r==[True,True,True],r
        await load()
        r=await pg.evaluate("""async()=>{
          const P=GCCPaths,S=GCCSubhexPaths;
          P.deleteRoad(sessionStorage.base);P.deleteRoad('Test track');
          S.deletePath(sessionStorage.slug);
          const a=await GCCMapLayers.publish();
          return [a.ok,!!sessionStorage['paths/'+sessionStorage.slug],!!P.getRoadChain('Test track'),!!P.getRoadChain(sessionStorage.base)];
        }""")
        assert r==[True,False,False,False],r
        await load()
        assert await pg.evaluate("""()=>!GCCPaths.getRoadChain(sessionStorage.base)&&!GCCPaths.getRoadChain('Test track')&&!GCCSubhexPaths.getPath(sessionStorage.slug)""")
        r=await pg.evaluate("""async()=>{
          const P=GCCPaths,S=GCCSubhexPaths,M=GCCMapLayers;
          const name=P.allRoadNames().find(n=>P.getRoadChain(n).length>=3);
          sessionStorage.linked=name;
          const id=GHRoads.takeOver(name);
          if(!id)throw Error('Takeover failed');
          S.renamePath(id,'Renamed link');
          const a=await M.publish();
          const path=S.getPath(id);
          GHRoads.removeDetail(path,GHRoads.links(path));
          const gone=!P.getRoadChain(name)&&!S.getPath(id);
          M.undo();
          const back=!!P.getRoadChain(name)&&!!S.getPath(id);
          M.redo();
          window.rejectBatch=true;
          const fail=await M.publish();
          const pending=S.getTombstones().includes(id);
          S.applyPathsFromCloud({[id]:path});
          const blocked=!S.getPath(id);
          window.rejectBatch=false;
          const retry=await M.publish();
          const meta=JSON.parse(sessionStorage['mapSubhex/meta']);
          const data=JSON.parse(JSON.parse(sessionStorage['mapSubhex/v'+meta.version+'-0']).s);
          return [a.ok,gone,back,!fail.ok,pending,blocked,retry.ok,!P.getRoadChain(name),
            !sessionStorage['paths/'+id],!data.paths['path_'+id]];
        }""")
        assert r==[True]*10,r
        await load()
        assert await pg.evaluate("!GCCPaths.getRoadChain(sessionStorage.linked)&&!GCCSubhexPaths.findByKindName('road','Renamed link')")
        # Simulate a second GM machine holding a stale clean path plus an unsent local draft.
        await pg.evaluate("""()=>{
          localStorage.clear();
          localStorage.setItem('gcc-subhex-paths',JSON.stringify({
            path_stale:{id:'stale',kind:'trail',name:'Old',cells:[],_publishedAt:1},
            path_draft:{id:'draft',kind:'road',name:'Draft',cells:[],_dirtyAt:1}
          }));
        }""")
        await load()
        await pg.wait_for_function("localStorage.getItem('gcc-map-gm-path-version')",timeout=12000)
        assert await pg.evaluate("!GCCSubhexPaths.getPath('stale') && !!GCCSubhexPaths.getPath('draft')")
        await pg.evaluate("()=>{localStorage.clear();sessionStorage.role='player'}")
        await pg.reload(wait_until='domcontentloaded')
        await pg.wait_for_function("localStorage.getItem('gcc-subhex-bundle-version')",timeout=12000)
        assert await pg.evaluate("""()=>!GCCPaths.getRoadChain(sessionStorage.base)&&!GCCPaths.getRoadChain('Test track')
          &&!GCCPaths.getRoadChain(sessionStorage.linked)&&!GCCSubhexPaths.getPath(sessionStorage.slug)
          &&!GCCSubhexPaths.listPaths().some(p=>p.name==='Renamed link')""")
    finally:
        await b.close()
    return errs

@scenario
async def linked_editor_delete(p):
    """Deleting from either editor removes the same linked track and trail, with a single Undo."""
    b,pg,errs=await open_game(p)
    pg.set_default_timeout(12000)
    pg.on('dialog',lambda dialog:dialog.accept())
    try:
        await pg.goto('http://game.local/greyhawk-map.html',wait_until='domcontentloaded')
        await pg.wait_for_timeout(4200)
        slug=await pg.evaluate("""()=>{
          document.body.classList.add('gh-gm');
          GHMapHost.setParty(54,49,'-160,70');
          const P=GCCPaths, n='Hommlet–Nulb trail';
          if(!n)throw Error('No road at Hommlet');
          P.saveRoad('Linked track','track',P.getRoadChain(n));
          const id=GHRoads.takeOver('Linked track');
          GCCMapLayers.closeStep();
          GHMapHost.setScale('world',true);GCCHexEdit.enter();
          return id;
        }""")
        assert slug
        await pg.click('[data-hs-tab=paths]')
        await pg.click('[data-pfmode=road]')
        await pg.select_option('#he-pf-road-select','Linked track')
        await pg.click('#he-pf-road-delete')
        counts="""id=>[!!GCCPaths.getRoadChain('Linked track'),!!GCCSubhexPaths.getPath(id)]"""
        assert await pg.evaluate(counts,slug)==[False,False]
        await pg.evaluate('GCCMapLayers.undo()')
        assert await pg.evaluate(counts,slug)==[True,True]
        await pg.click('[data-he-scale=local]')
        await pg.evaluate("""id=>{
          GHMapHost.setScale('local',true);
          const c=GCCSubhexPaths.getPath(id).cells[0], q=GCCSubhexData.subhexSvgCenter(c.Q,c.R);
          const sp=mapToStage(q.x,q.y),w=document.getElementById('map-wrap');
          state.panX=w.clientWidth/2-sp.x*state.zoom;state.panY=w.clientHeight/2-sp.y*state.zoom;
          applyTransform();buildSubhexLayer();GCCHexEdit.syncScale();
        }""",slug)
        await pg.wait_for_selector('[data-he-scale=local][aria-pressed=true]')
        await pg.click('[data-hs-tab=paths]')
        await pg.click('[data-hs-path="'+slug+'"]')
        await pg.click('[data-hs-pact=delete]')
        assert await pg.evaluate(counts,slug)==[False,False]
    finally:
        await b.close()
    return errs

@scenario
async def unified_geography(p):
    """Use the actual two publishers with an in-memory Firestore substitute across page reloads."""
    b,pg,errs=await open_game(p)
    try:
        await pg.route('**/gcc-auth.js*',lambda route:route.fulfill(content_type='text/javascript',body="""
          window.GCCAuth={getUser:()=>({uid:sessionStorage.role||'gm'}),onAuthChange:f=>f({uid:sessionStorage.role||'gm'})};
          const doc=k=>({key:k,get:async()=>({exists:k==='gms/gm'||!!sessionStorage[k],data:()=>JSON.parse(sessionStorage[k])}),
            set:async v=>sessionStorage[k]=JSON.stringify(v),delete:async()=>sessionStorage.removeItem(k)});
          const mockDB={collection:c=>({doc:id=>doc(c+'/'+id)}),batch(){
            const ops=[];return {set:(ref,v)=>ops.push(()=>ref.set(v)),delete:ref=>ops.push(()=>ref.delete()),
              commit:async()=>{if(window.rejectBatch)throw Error('test rejection');for(const op of ops)await op()}};
          }};
          window.firebase={apps:[{}],firestore:()=>mockDB};
        """))
        async def load():
            await pg.goto('http://game.local/greyhawk-map.html',wait_until='domcontentloaded')
            await pg.wait_for_function("GCCMapLayers.getStatus().isGM && GCCPublish.isGM()",timeout=12000)
        await load()
        await pg.wait_for_function('GCCMapLayers.geographyReady()')
        await pg.evaluate("gmMenuAction('geo-review')")
        assert await pg.is_disabled('#geo-review button:has-text("Convert locally")')
        async with pg.expect_download() as dl:
            await pg.click('#geo-review button:has-text("Download backup")')
        import json
        backup=json.loads((await (await dl.value).path()).read_text())
        assert len(backup['roads'])==252 and len(backup['rivers'])==44
        assert await pg.is_enabled('#geo-review button:has-text("Convert locally")')
        await pg.click('#geo-review footer button')
        data=await pg.evaluate("""async()=>{
          const G=GCCGeography,D=GCCSubhexData,S=GCCSubhexPaths;
          GHMapHost.setParty(54,49,'-160,70');
          const before=S.exportPaths();
          const plan=G.preview();
          window.plan6=plan;
          const audit=Object.values(plan.paths);
          return [plan.errors,plan.report.length,audit.length,plan.report.filter(r=>r.covered).length,
                  plan.roads,plan.rivers,JSON.stringify(before)===JSON.stringify(S.exportPaths()),
                  audit.every(p=>p.cells.every((c,i)=>!i||S.isNeighbor(c,p.cells[i-1])))];
        }""")
        print('Preview',data)
        assert data[0]==[] and data[6:] == [True,True]
        result=await pg.evaluate("""async()=>{
          const G=GCCGeography,S=GCCSubhexPaths,P=GCCPaths;
          await G.apply(plan6);
          const glyphs=document.querySelectorAll('#path-overlay .path-road,#path-overlay .path-track,#path-overlay .path-river').length;
          if(glyphs!==296)throw Error('Missing world lines: '+glyphs);
          const river=S.listPaths().find(p=>p.kind==='river' && p.cells.length>20);
          const D=GCCSubhexData;
          let prev=null;
          for(const c of river.cells){
            const o=D.ownerOf(c.Q,c.R);
            if(prev&&o&&(o.col!==prev.col||o.row!==prev.row)){
              const forward=P.edgeRiverDirection(prev.col,prev.row,o.col,o.row);
              const reverse=P.edgeRiverDirection(o.col,o.row,prev.col,prev.row);
              if(forward?.direction!=='with' || reverse?.direction!=='against')throw Error('River direction lost');
              break;
            }
            prev=o;
          }
          const a=G.active && !P.allRoadNames().length && !P.allRiverNames().length;
          const rt=walkingRoute({Q:-160,R:70},{Q:-156,R:60},[],12,true);
          const n=S.listPaths().length;
          const line=subhexLines();
          const path=S.listPaths().find(p=>p.name.includes('Hommlet'));
          const at=path.cells.find(c=>S.pathsAtCell(c.Q,c.R).length===1);
          S.deletePath(path.id);
          const gone=!subhexLines().road.has(at.Q+','+at.R);
          await G.rollback();
          return [a,n,rt?.miles,gone,!G.active,P.allRoadNames().length,S.listPaths().length];
        }""")
        print('Apply',result)
        assert result[0] and result[1]==data[2] and result[3:]==[True,True,252,0],result
        result=await pg.evaluate("""async()=>{
          const S=GCCSubhexPaths,P=GCCPaths,G=GCCGeography;
          const a=P.allRiverNames().map(n=>P.getRiverChain(n)).find(c=>c.length>8);
          P.saveCrossing(a[3].col,a[3].row,a[4].col,a[4].row,'ford','Pilgrim ford','West bank');
          const p=S.createPath('road','Hand drawn');
          S.appendCell(p.id,-160,70);S.appendCell(p.id,-159,69);
          const original=JSON.stringify(p);
          const plan=G.preview();
          if(plan.errors.length)return plan.errors;
          await G.apply(plan);
          const unchanged=original===JSON.stringify(S.getPath(p.id));
          const mark=plan.marks[0];
          sessionStorage.crossing=JSON.stringify(mark);
          const f=GCCSubhexData.getCellFeature(mark.Q,mark.R);
          GCCSubhexData.setSubhexFeature(-158,68,{kind:"village",name:"Fox Hollow",description:"Mill",services:"Inn",population:"812",sceneId:"hommlet"});
          const published=await GCCMapLayers.publish();
          if(!published.ok)return [published.reason];
          const test=S.listPaths().find(x=>x.originName&&x.kind!=='river');
          sessionStorage.deleted=test.id;
          S.deletePath(test.id);
          const again=await GCCMapLayers.publish();
          sessionStorage.count=S.listPaths().length;
          return [unchanged,f.kind,f.name,again.ok,!sessionStorage['paths/'+test.id],JSON.parse(sessionStorage['mapSubhex/meta']).unified];
        }""")
        print('Publish',result)
        assert result==[True,'ford','Pilgrim ford',True,True,True],result
        await load()
        await pg.wait_for_function('GCCMapLayers.geographyReady()',timeout=20000)
        assert await pg.evaluate("GCCGeography.active && !GCCPaths.allRoadNames().length && !GCCSubhexPaths.getPath(sessionStorage.deleted)")
        await pg.evaluate("""()=>{
          document.body.classList.add('gh-gm');
          setBarScale('world'); GCCHexEdit.enter(); GCCHexEdit.chooseTool('paths');
        }""")
        await pg.wait_for_selector('[data-hs-tab=paths][aria-pressed=true]',timeout=15000)
        await pg.wait_for_selector('#he-pane-unified.active')
        await pg.select_option('#he-pane-unified select','river')
        await pg.fill('#he-pane-unified input','Selintan')
        row=pg.locator('#he-pane-unified [data-route]').first
        ident=await row.get_attribute('data-route')
        await row.click()
        assert await pg.text_content('#he-sub .hs-card-title b')=='Selintan'
        assert await pg.evaluate('GCCSubhexEdit.selectedPath()')==ident
        await pg.click('[data-he-scale=world]')
        await pg.wait_for_selector('#he-pane-unified.active')
        assert await pg.input_value('#he-pane-unified input')=='Selintan'
        await pg.click('#he-pane-unified [aria-current=true]')
        assert await pg.evaluate("subhexShown && !GHRoads.inView({minX:-1e5,minY:-1e5,maxX:1e5,maxY:1e5}).length")
        await pg.evaluate("()=>{localStorage.clear();sessionStorage.role='player'}")
        await pg.reload(wait_until='domcontentloaded')
        await pg.wait_for_function("GCCGeography.active && localStorage.getItem('gcc-subhex-bundle-version')",timeout=40000)
        assert await pg.evaluate("""()=>{
          const c=JSON.parse(sessionStorage.crossing);
          return GCCSubhexPaths.listPaths().length===+sessionStorage.count &&
            !GCCSubhexPaths.getPath(sessionStorage.deleted) && !GCCPaths.allRoadNames().length &&
            GCCSubhexData.getCellFeature(c.Q,c.R)?.name==='Pilgrim ford' &&
            siteAtCell(-158,68)?.scene==="hommlet" && GCCSubhexData.getCellFeature(-158,68)?.services==="Inn" &&
            !!GCCSubhexPaths.findByKindName('road','Hand drawn');
        }""")
    finally:
        await b.close()
    return errs

@scenario
async def geography_quota(p):
    """Reproduce v1.883 quota failure, then test conversion, reload, undo, and publish."""
    b,pg,errs=await open_game(p)
    try:
        await pg.route('**/gcc-auth.js*',lambda route:route.fulfill(content_type='text/javascript',body="""
          window.GCCAuth={getUser:()=>({uid:sessionStorage.role||'gm'}),onAuthChange:f=>f({uid:sessionStorage.role||'gm'})};
          const doc=k=>({key:k,get:async()=>({exists:k==='gms/gm'||!!sessionStorage[k],data:()=>JSON.parse(sessionStorage[k])}),
            set:async v=>sessionStorage[k]=JSON.stringify(v),delete:async()=>sessionStorage.removeItem(k)});
          const mockDB={collection:c=>({doc:id=>doc(c+'/'+id)}),batch(){
            const ops=[];return {set:(ref,v)=>ops.push(()=>ref.set(v)),delete:ref=>ops.push(()=>ref.delete()),
              commit:async()=>{if(window.rejectBatch)throw Error('test rejection');for(const op of ops)await op()}};
          }};
          window.firebase={apps:[{}],firestore:()=>mockDB};
        """))
        async def load():
            await pg.goto('http://game.local/greyhawk-map.html',wait_until='domcontentloaded')
            await pg.wait_for_function("GCCMapLayers.getStatus().isGM && GCCPublish.isGM()",timeout=12000)
        await load()
        await pg.wait_for_function('GCCMapLayers.geographyReady()')
        pg.on('dialog',lambda dialog:dialog.accept())
        full=await pg.evaluate("""()=>{
          const S=GCCSubhexPaths,p=S.createPath('trail','Keep this path');
          p.notes='a'.repeat(65000); S.appendCell(p.id,-160,70);S.appendCell(p.id,-159,69);
          sessionStorage.original=JSON.stringify(S.exportPaths());
          let size=0;
          for(let step=1024*1024;step>=1024;step/=2){
            for(;;){try{localStorage.setItem('quota-test','x'.repeat(size+step));size+=step}catch(e){break}}
          }
          localStorage.setItem('quota-test','x'.repeat(size-4096));
          try{localStorage.setItem('gcc-geography-before',sessionStorage.original);return false}
          catch(e){return e.name==='QuotaExceededError'}
        }""")
        assert full
        await pg.evaluate("gmMenuAction('geo-review')")
        await pg.click('#geo-review button:has-text("Download backup")')
        await pg.click('#geo-review button:has-text("Convert locally")')
        await pg.wait_for_function("GCCGeography.active && !document.querySelector('#geo-review')",timeout=30000)
        await pg.evaluate("GCCGeography.flush()")
        await load()
        await pg.wait_for_function("GCCMapLayers.geographyReady()")
        assert await pg.evaluate("GCCGeography.active && GCCSubhexPaths.listPaths().length>250")
        await pg.evaluate("GCCGeography.rollback()")
        assert await pg.evaluate("!GCCGeography.active && sessionStorage.original===JSON.stringify(GCCSubhexPaths.exportPaths())")
        r=await pg.evaluate("""async()=>{
          const G=GCCGeography,S=GCCSubhexPaths;
          await G.apply(G.preview());
          const old=S.findByKindName('trail','Keep this path');
          S.renamePath(old.id,'Retained');
          await G.flush();
          const res=await GCCMapLayers.publish();
          return [res.ok,res.reason||'',localStorage.getItem('quota-test').length>1000000];
        }""")
        assert r==[True,'',True],r
        await load()
        await pg.wait_for_function("GCCMapLayers.geographyReady()")
        assert await pg.evaluate("GCCSubhexPaths.findByKindName('trail','Retained').notes.length===65000")
        # Emulate the previous version's local-only converted map in a clean database.
        await pg.evaluate("""()=>{
          localStorage.removeItem('quota-test');
          localStorage.setItem('gcc-subhex-paths',JSON.stringify(GCCSubhexPaths.exportPaths()));
          localStorage.setItem('gcc-geography-mode','1');
        }""")
        await pg.goto('http://game.local/tests/empty.html')
        await pg.evaluate("""()=>new Promise((resolve,reject)=>{
          const req=indexedDB.deleteDatabase('gcc-geography');
          req.onsuccess=()=>resolve(true);req.onerror=()=>reject(req.error);
        })""")
        await load()
        await pg.wait_for_function('GCCMapLayers.geographyReady()')
        await pg.evaluate("localStorage.removeItem('gcc-subhex-paths')")
        await load()
        await pg.wait_for_function('GCCMapLayers.geographyReady()')
        assert await pg.evaluate("GCCGeography.active && GCCSubhexPaths.findByKindName('trail','Retained').notes.length===65000")
    finally:
        await b.close()
    return errs

@scenario
async def map_party_arrival(p):
    b,pg,errs=await open_game(p)
    try:
        await pg.evaluate("""()=>{
          localStorage.setItem('gcc-add1e-chars',JSON.stringify([{_id:'walker',characterName:'Sinja',_system:'add1e'}]));
          ADNDWhere.setWorld('walker',54,49,'N4-96','A');
        }""")
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=walker',wait_until='domcontentloaded')
        await pg.evaluate("()=>{setBarScale('world');focusParty(1)}")
        await pg.wait_for_selector('#party-name')
        assert await pg.text_content('#party-name')=='Sinja'
        await pg.wait_for_selector('#trek-action[data-scene=hommlet]')
        await pg.click('#party-name')
        assert await pg.locator('button:visible',has_text='Enter Hommlet').count()==1
        assert await pg.is_visible('[data-rc=enter]')
        await pg.keyboard.press('Escape')
        assert await pg.is_visible('#trek-action[data-scene=hommlet]')
        await pg.evaluate("""()=>{
          setBarScale('local');
          const m=siteCell(GH_SITES.find(s=>s.scene==='moathouse'));
          GHMapHost.setParty(54,49,m.Q+','+m.R);focusParty(1);
        }""")
        await pg.wait_for_selector('#trek-action[data-scene=moathouse]')
        await pg.evaluate("""()=>{
          const c=siteCell(GH_SITES.find(s=>s.scene==='hommlet'));
          GHMapHost.setParty(54,49,c.Q+','+c.R);focusParty(1);
        }""")
        await pg.wait_for_selector('#trek-action[data-scene=hommlet]')
        assert await pg.evaluate("""()=>{
          const save=Storage.prototype.setItem;
          Storage.prototype.setItem=function(k,v){
            if(k==='gcc-loc-A-walker')throw new DOMException('Full','QuotaExceededError');
            return save.call(this,k,v);
          };
          try{
            document.querySelector('#trek-action').click();
            return ADNDWhere.get('walker').kind==='world'&&!sessionStorage.getItem(ADNDWhere.scoped('gcc-sheet-transfer'));
          }finally{Storage.prototype.setItem=save}
        }""")
        await pg.click('#trek-action[data-scene]:not([data-scene=""])')
        await pg.wait_for_url('**/adnd-game.html?enter=1&pc=walker&campaign=A',wait_until='domcontentloaded')
        assert await pg.evaluate("ADNDWhere.get('walker').scene==='hommlet'")
        return errs
    finally:
        await b.close()

@scenario
async def map_shared_party_tag(p):
    b,pg,errs=await open_game(p)
    try:
        await pg.evaluate("""()=>{
          localStorage.setItem('gcc-add1e-chars',JSON.stringify([{_id:'guest',characterName:'Nikki',_system:'add1e'}]));
          ADNDWhere.setWorld('guest',54,49,'N4-96','A');
        }""")
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=guest',wait_until='domcontentloaded')
        await pg.evaluate("""()=>{
          focusParty(1);
          Object.assign(ADNDParty,{
            me:()=> 'user',ready:async()=>true,isCampaignGM:async()=>false,seatOf:async()=> 'team',
            watchLog:()=>()=>{},watchParties:()=>()=>{},setCard:async()=>{},say:async()=>{},
            watch:(campaign,id,send)=>{
              window.sendParty=journey=>send({party:{leader:'leader',roster:['leader','guest'],
                members:{leader:'host',guest:'user'},at:{hex:'54,49',sub:GHMapHost.partySubKey()},journey},
                cards:{leader:{name:'Sinja'},guest:{name:'Nikki'}}});
              sendParty(null);
              return ()=>{};
            }
          });
          dispatchEvent(new Event('gcc-sync-ready'));
        }""")
        await pg.wait_for_selector('body.phud #trek-action[data-scene]:not([data-scene=""])')
        assert await pg.inner_text('#party-name')=='Sinja’s party'
        await pg.click('[data-page=actors]')
        await pg.locator('[data-group=others] summary').filter(has_text='Sinja').click()
        await pg.click('[data-inspect=leader]')
        assert 'read only' in await pg.inner_text('#phud-sheet')
        assert not await pg.locator('[data-owner=leader]').count()
        await pg.click('[data-inspect=leader]')
        await pg.evaluate("sendParty({day:1,toName:'Nulb'})")
        await pg.wait_for_selector('#trek-action[data-scene]:not([data-scene=""])',state='hidden')
        await pg.evaluate('sendParty(null)')
        await pg.click('#trek-action[data-scene]:not([data-scene=""])')
        await pg.wait_for_url('**/adnd-game.html?enter=1&pc=guest&campaign=A',wait_until='domcontentloaded')
        assert await pg.evaluate("ADNDWhere.get('guest').scene==='hommlet'")
        return errs
    finally:
        await b.close()

@scenario
async def linked_site_round_trip(p):
    """A second entrance to an existing interior keeps the character's own outdoor cell."""
    b,pg,errs=await open_game(p)
    try:
        await pg.evaluate(MK,FIGHTER)
        await pg.evaluate("ADNDWhere.setWorld('add_test_f',54,49,'N4-96','A','-160,70')")
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
        await pg.wait_for_function('scaleRestored && window.GHMapHost',timeout=60000)
        point=await pg.evaluate("""()=>{
          document.body.classList.add('gh-gm');
          GCCFog.setPlayerView(false);
          const d=GCCSubhexData;
          d.setSubhexFeature(-158,68,{kind:'village',name:'Fox Hollow',notes:'Private clue'});
          GHMapHost.setScale('local',true);
          GCCHexEdit.enter();GCCHexEdit.chooseTool('inspect');
          const q=d.subhexSvgCenter(-158,68);
          const s=mapToStage(q.x,q.y),r=document.getElementById('map-wrap').getBoundingClientRect();
          state.panX=510-s.x*state.zoom;state.panY=400-r.top-s.y*state.zoom;applyTransform();
          return stageToScreen(s);
        }""")
        await pg.mouse.click(point['x'],point['y'])
        await pg.click('.hs-cellcard summary:has-text("Discoveries")')
        await pg.fill('[data-disc=name]','Tracks by the ford')
        await pg.select_option('[data-disc=mode]','search')
        await pg.click('[data-disc=save]')
        assert await pg.evaluate("GHDiscoveries.all().some(x=>x.name==='Tracks by the ford' && x.mode==='search')")
        for key,value in [('description','A mill <by> the ford'),('services','Stables'),('population','812')]:
            field='[data-site="'+key+'"]'
            await pg.fill(field,value)
            await pg.press(field,'Tab')
        await pg.select_option('[data-site=sceneId]','hommlet')
        await pg.evaluate("""()=>{
          GCCHexEdit.exit();
          GCCFog.setPlayerView(true);GCCFog.hideSubhex(-158,68);
          setBarScale('world');
          openPartyCard();
        }""")
        assert 'Fox Hollow' not in await pg.inner_text('#reach-card')
        await pg.evaluate('()=>{GCCFog.revealSubhex(-158,68);openPartyCard()}')
        await pg.click('.site-links button:has-text("Fox Hollow")')
        facts=await pg.inner_text('#reach-card .site-facts')
        assert all(t in facts for t in ['Stables','812','A mill <by> the ford','Enterable site']),facts
        assert 'Private clue' not in await pg.inner_text('#reach-card')
        assert await pg.inner_text('#reach-card .rc-go')=='Travel Here'
        assert await pg.evaluate("subhexDest.Q===-158 && subhexDest.R===68 && subhexDest.rt.cells.at(-1).Q===-158")
        await pg.evaluate("""()=>{
          clearSubhexDest();
          GHMapHost.setParty(54,49,'-158,68');focusParty(1);
        }""")
        await pg.wait_for_function("document.querySelector('#trek-action').textContent==='Enter Fox Hollow'")
        await pg.click('#trek-action[data-scene]:not([data-scene=""])')
        await pg.wait_for_url('**/adnd-game.html?enter=1&pc=add_test_f&campaign=A',wait_until='domcontentloaded')
        await pg.wait_for_function("typeof CUR!=='undefined' && CUR && SC==='hommlet'")
        await pg.evaluate("()=>{localStorage.setItem('gcc-local-pilot','0');savePos();toWorldMap(null,'Leave')}")
        await pg.wait_for_url('**/greyhawk-map.html*',wait_until='domcontentloaded')
        await pg.wait_for_function("window.GHMapHost && GHMapHost.partySubKey()==='-158,68'")
        assert await pg.evaluate("ADNDWhere.get('add_test_f').sub==='-158,68' && !ADNDWhere.get('another')")
        return errs
    finally:
        await b.close()

@scenario
async def map_knowledge(p):
    """Use the GM panel with two PCs, a legacy fog file and an in-memory Firestore."""
    b,pg,errs=await open_game(p)
    try:
        await pg.evaluate("""()=>{
          localStorage.setItem('gcc-fog-greyhawk-A-one', JSON.stringify({subhexes:['-100,10']}));
          localStorage.setItem('gcc-add1e-chars',JSON.stringify([{_id:'one',characterName:'Val',_system:'add1e'}]));
          ADNDWhere.setWorld('one',54,49,'N4-96','A','-160,70');
        }""")
        url='http://game.local/greyhawk-map.html?pc=one&campaign=A'
        await pg.goto(url,wait_until='domcontentloaded')
        await pg.evaluate('GHKnowledge.ready')
        assert await pg.evaluate("GHKnowledge.level(-100,10)===2")
        await pg.evaluate("""()=>{
          const store=window.books={},make=path=>({path,collection:n=>make(path+'/'+n),doc:n=>make(path+'/'+n),
            onSnapshot:fn=>{fn({exists:false});return ()=>{}}});
          const db={collection:n=>make(n),runTransaction:async fn=>fn({
            get:async ref=>({exists:!!store[ref.path],data:()=>store[ref.path]}),
            set:(ref,data)=>store[ref.path]=data
          })};
          window.firebase={firestore:()=>db};
          Object.assign(ADNDParty,{me:()=> 'gm',ready:async()=>true,roster:async()=>[{charId:'two',uid:'user',name:'Mavis'}]});
          dispatchEvent(new Event('gcc-sync-ready'));
          localStorage.setItem("gh-is-gm","1");
          document.body.classList.add('gh-gm');
          GCCRegions.addRegion({name:'Test vale'});
          GCCRegions.setHexes('Test vale',['N4-96']);
          setBarScale('local');centreOnParty();
          gmMenuAction('map-knowledge');
        }""")
        await pg.select_option('#mk-who','two')
        await pg.wait_for_selector('#mk-changes:not([disabled])')
        assert await pg.evaluate("GHKnowledge.level(-100,10)===0")
        await pg.click("#mk-panel details:first-of-type summary")
        await pg.select_option('#mk-profile','regional')
        await pg.fill('#mk-center','N4-96')
        await pg.click('#mk-apply')
        assert await pg.evaluate('GHKnowledge.level(-160,70)===1')
        pt=await pg.evaluate("stageToScreen(partyStagePos())")
        for mode in [2,0,3]:
            await pg.select_option('#mk-pick',str(mode))
            await pg.mouse.click(pt['x'],pt['y'])
            assert await pg.evaluate('GHKnowledge.level(-160,70)')==mode
        await pg.wait_for_function("Object.keys(books).some(k=>k.endsWith('/user/books/two') && JSON.parse(books[k].book).cells['-160,70']?.[0]===3)")
        await pg.wait_for_selector('#mk-known-paths',state='attached')
        await pg.click("#mk-panel details:last-of-type summary")
        region=await pg.evaluate("getRegion(54,49)")
        await pg.select_option('#mk-region',region)
        pg.once('dialog',lambda d:d.accept())
        await pg.click('#mk-reveal')
        assert await pg.evaluate("GHKnowledge.level(-158,68)===2")
        pg.once('dialog',lambda d:d.dismiss())
        await pg.click('#mk-reset')
        assert await pg.evaluate("GHKnowledge.level(-160,70)===3")
        pg.once('dialog',lambda d:d.accept())
        await pg.click('#mk-reset')
        assert await pg.evaluate("GHKnowledge.level(-160,70)===0 && GHKnowledge.level(-158,68)===0")
        await pg.wait_for_function("Object.keys(books).some(k=>k.endsWith('/user/books/two') && !Object.keys(JSON.parse(books[k].book).cells).length)")
        await pg.click('#mk-close')
        assert await pg.evaluate("activePcId()==='one' && GHKnowledge.level(-160,70)===2 && GHMapHost.partySubKey()==='-160,70'")
        await pg.evaluate("""()=>{
          GHKnowledge.observe([{Q:-156,R:60}],{year:570,monthIdx:1,day:3});
          GHKnowledge.observe([{Q:-156,R:60}],{year:570,monthIdx:1,day:4});
        }""")
        await pg.wait_for_function("Object.keys(books).some(k=>k.endsWith('/gm/books/one') && JSON.parse(books[k].book).cells['-156,60']?.[2])")
        await pg.evaluate("localStorage.removeItem('gh-is-gm')")
        await pg.reload(wait_until='domcontentloaded')
        await pg.evaluate('GHKnowledge.ready')
        assert await pg.evaluate("GHKnowledge.facts({Q:-156,R:60}).includes(' 3, 570 CY')")
        await pg.goto(url.replace('campaign=A','campaign=B'),wait_until='domcontentloaded')
        await pg.evaluate('GHKnowledge.ready')
        assert await pg.evaluate("GHKnowledge.level(-156,60)===0 && GHKnowledge.level(-100,10)===0")
        return errs
    finally:
        await b.close()

@scenario
async def click_hommlet(p):
    """Click the drawn name itself, including when the party is in the same world hex."""
    b,pg,errs=await open_game(p)
    try:
        await pg.evaluate(MK,dict(FIGHTER,name='Maxwell'))
        for scale in ['world','local']:
            await pg.evaluate("ADNDWhere.setWorld('add_test_f',54,49,'N4-96','A','-160,70')")
            await pg.goto('http://game.local/greyhawk-map.html?pc=add_test_f&campaign=A',wait_until='domcontentloaded')
            await pg.evaluate('GHKnowledge.ready')
            await pg.evaluate('(s)=>{GHMapHost.setScale(s,true);centreOnParty()}',scale)
            await pg.wait_for_timeout(800)
            label=pg.locator('svg text:visible',has_text=re.compile('^Hommlet$')).first
            box=await label.bounding_box()
            x,y=box['x']+box['width']/2,box['y']+box['height']/2
            if scale == 'world':
                await pg.evaluate("GHMapHost.setParty(54,49,'-159,69')")
                await pg.mouse.click(x,y)
                assert await pg.evaluate("subhexDest?.Q===-160 && subhexDest.R===70 && partySub().Q===-159"), 'Expected a route, not immediate entry'
                await pg.evaluate("()=>{clearSubhexDest();GHMapHost.setParty(54,49,'-160,70')}")
            await pg.mouse.click(x,y)
            await pg.wait_for_url('**/adnd-game.html?enter=1&pc=add_test_f&campaign=A',wait_until='domcontentloaded',timeout=5500)
            await pg.wait_for_function("CUR?.characterName==='Maxwell' && SC==='hommlet'")
        return errs
    finally:
        await b.close()

@scenario
async def hommlet_village_card(p):
    """Legacy villages can have a cell name and an unnamed village feature."""
    b,pg,errs=await open_game(p)
    try:
        await pg.evaluate(MK,dict(FIGHTER,name='Maxwell'))
        await pg.evaluate("ADNDWhere.setWorld('add_test_f',54,49,'N4-96','A','-158,68')")
        await pg.goto('http://game.local/greyhawk-map.html?pc=add_test_f&campaign=A',wait_until='domcontentloaded')
        await pg.evaluate('GHKnowledge.ready')
        assert await pg.evaluate("""()=>{
          const c=GCCSubhexData.subhexSvgCenter(-158,68);
          GCCLandmarks.setOverride({id:'N4-96',name:'Hommlet',kind:'village',symbolPixel:{mx:c.x,my:c.y}});
          rebuildLandmarkOverlay();
          return entryPlaces()[0]?.scene==='hommlet';
        }"""), 'Moved landmark must move its entrance'
        await pg.evaluate("""()=>{
          const c=GCCSubhexData.subhexSvgCenter(-160,70);
          GCCLandmarks.setOverride({id:'N4-96',name:'Hommlet',kind:'village',symbolPixel:{mx:c.x,my:c.y}});
          GCCSubhexData.setSubhexOverride(-158,68,{name:'Hommlet',terrain:'plains',feature:{kind:'village'}});
          GHMapHost.setScale('local',true);centreOnParty();
        }""")
        await pg.click('#party-name')
        card=await pg.inner_text('#reach-card')
        assert 'Enter Hommlet' in card,card
        assert not await pg.evaluate("siteAtCell(-160,70)?.scene==='hommlet'")
        await pg.click('#reach-card [data-rc=enter]')
        await pg.wait_for_url('**/adnd-game.html?enter=1&pc=add_test_f&campaign=A',wait_until='domcontentloaded')
        await pg.wait_for_function("CUR?.characterName==='Maxwell' && SC==='hommlet'")
        assert await pg.evaluate("ADNDWhere.get('add_test_f').entrance.sub==='-158,68'")
        return errs
    finally:
        await b.close()

@scenario
async def hommlet_road_junction(p):
    """An unnamed village at the junction in Maxwell's screenshot, beside a separate ruin."""
    b,pg,errs=await open_game(p)
    try:
        await pg.evaluate(MK,dict(FIGHTER,name='Maxwell'))
        await pg.evaluate("ADNDWhere.setWorld('add_test_f',54,49,'N4-96','A','-158,68')")
        await pg.goto('http://game.local/greyhawk-map.html?pc=add_test_f&campaign=A',wait_until='domcontentloaded')
        await pg.evaluate('GHKnowledge.ready')
        await pg.evaluate("""()=>{
          const D=GCCSubhexData,S=GCCSubhexPaths;
          D.setSubhexFeature(-158,68,{kind:'village'});
          D.setSubhexFeature(-157,67,{kind:'ruin',name:'Moathouse'});
          for(const [name,q,r] of [['Narwell to Hommlet',-157,68],['Hommlet to Verbobonc',-158,69],['Hommlet to Enstad',-159,68]]){
            const road=S.createPath('road',name);
            S.appendCell(road.id,q,r); S.appendCell(road.id,-158,68);
            if(name==='Narwell to Hommlet' && siteAtCell(-158,68)) throw Error('One road cannot identify a village');
          }
          GCCFog.revealSubhex(-157,67);
          GHMapHost.setScale('local',true); centreOnParty();
        }""")
        await pg.wait_for_function('subhexShown')
        await pg.click('#party-name')
        card=await pg.inner_text('#reach-card')
        assert 'Enter Hommlet' in card and 'Moathouse' not in card,card
        await pg.click('#reach-card details summary')
        assert '3-mile cell -158,68' in await pg.inner_text('#reach-card details')
        assert 'Scene hommlet' in await pg.inner_text('#reach-card details')
        assert await pg.evaluate("siteAtCell(-157,67)?.scene==='moathouse' && !siteAtCell(-160,70)")
        await pg.click('#reach-card [data-rc=enter]')
        await pg.wait_for_url('**/adnd-game.html?enter=1&pc=add_test_f&campaign=A',wait_until='domcontentloaded')
        await pg.wait_for_function("CUR?.characterName==='Maxwell' && SC==='hommlet'")
        await pg.evaluate("()=>{localStorage.setItem('gcc-local-pilot','0');savePos();toWorldMap(null,'Leave')}")
        await pg.wait_for_url('**/greyhawk-map.html*',wait_until='domcontentloaded')
        await pg.wait_for_function("window.GHMapHost && GHMapHost.partySubKey()==='-158,68'")
        return errs
    finally:
        await b.close()

@scenario
async def hommlet_drag(p):
    """Maxwell in O4-96 at the junction in Maxwell's screenshot, beside a separate ruin."""
    b,pg,errs=await open_game(p)
    try:
        await pg.evaluate(MK,dict(FIGHTER,name='Maxwell'))
        await pg.evaluate("ADNDWhere.setWorld('add_test_f',53,48,'O4-96','A','-171,67')")
        await pg.goto('http://game.local/greyhawk-map.html?pc=add_test_f&campaign=A',wait_until='domcontentloaded')
        await pg.evaluate('GHKnowledge.ready')
        await pg.evaluate("""()=>{
          const D=GCCSubhexData,S=GCCSubhexPaths;
          D.setSubhexOverride(-171,67,{name:'Hommlet',feature:{kind:'village'}});
          D.setSubhexFeature(-170,66,{kind:'ruin',name:'Moathouse'});
          for(const [name,q,r] of [['Narwell to Hommlet',-170,67],['Hommlet to Verbobonc',-171,68],['Hommlet to Enstad',-172,67]]){
            const road=S.createPath('road',name);
            S.appendCell(road.id,q,r); S.appendCell(road.id,-171,67);

          }
          GCCFog.revealSubhex(-170,66);
          GHMapHost.setScale('local',true); centreOnParty();
        }""")
        await pg.wait_for_function('subhexShown')
        await pg.click('#party-name')
        card=await pg.inner_text('#reach-card')
        assert 'Enter Hommlet' in card and 'Moathouse' not in card,card
        dialog=pg.locator('#reach-card')
        start=await dialog.bounding_box()
        pan=await pg.evaluate('[state.panX,state.panY]')
        await pg.locator('#reach-card > b').hover()
        await pg.mouse.down()
        await pg.mouse.move(start['x']-130,start['y']-80,steps=8)
        await pg.mouse.up()
        moved=await dialog.bounding_box()
        assert moved['x']<start['x']-90 and moved['y']<start['y']-30,(start,moved)
        assert pan==await pg.evaluate('[state.panX,state.panY]')
        await pg.evaluate('placeSubhexCard()')
        assert (await dialog.bounding_box())['x']==moved['x']
        await pg.click('#reach-card details summary')
        assert '3-mile cell -171,67' in await pg.inner_text('#reach-card details')
        assert 'Scene hommlet' in await pg.inner_text('#reach-card details')
        assert await pg.evaluate("siteAtCell(-170,66)?.scene==='moathouse' && !siteAtCell(-160,70)")
        await pg.click('#reach-card [data-rc=enter]')
        await pg.wait_for_url('**/adnd-game.html?enter=1&pc=add_test_f&campaign=A',wait_until='domcontentloaded')
        await pg.wait_for_function("CUR?.characterName==='Maxwell' && SC==='hommlet'")
        await pg.evaluate("()=>{localStorage.setItem('gcc-local-pilot','0');savePos();toWorldMap(null,'Leave')}")
        await pg.wait_for_url('**/greyhawk-map.html*',wait_until='domcontentloaded')
        await pg.wait_for_function("window.GHMapHost && GHMapHost.partySubKey()==='-171,67'")
        return errs
    finally:
        await b.close()

@scenario
async def discovery_book(p):
    """Author, grant clues, search, relocate, and check PC isolation."""
    b,pg,errs=await open_game(p)
    try:
        await pg.evaluate(MK,dict(FIGHTER,name='Maxwell'))
        await pg.evaluate("ADNDWhere.setWorld('add_test_f',54,49,'N4-96','A','-158,68')")
        url='http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f'
        await pg.goto(url,wait_until='domcontentloaded')
        await pg.evaluate('GHKnowledge.ready')
        await pg.evaluate("""()=>{
          document.body.classList.add('gh-gm');
          const d=GCCSubhexData;
          d.setSubhexOverride(-158,68,{terrain:'plains',discoveries:[
            {id:'pub',mode:'always',name:'Bridge',text:'Crossing'},
            {id:'arr',mode:'arrival',name:'Cairn',text:'Old stones'},
            {id:'hid',mode:'search',name:'Sunken vault',text:'Found <key>',scene:'hommlet'},
            {id:'clue',mode:'clue',name:'Watchtower',hint:'Above the ford',text:'Secret door'},
            {id:'gm',mode:'gm',name:'Keep',text:'Hidden'}
          ]});
          localStorage.setItem(ADNDWhere.clockKey(activePcId()),JSON.stringify({year:569,doy:80,min:610}));
          GHKnowledge.observe([partySub()]);
          openPartyCard();
        }""")
        text=await pg.inner_text('#reach-card')
        assert 'Cairn' in text and 'Sunken vault' not in text and 'Keep' not in text,text
        await pg.evaluate("""()=>{
          document.body.classList.add('gh-gm');GHKnowledge.open();
          document.getElementById('mk-find').value='clue';document.getElementById('mk-rumor').click();
          document.getElementById('mk-find').value='gm';document.getElementById('mk-show').click();
          GHKnowledge.close();GHWild.open();
        }""")
        await pg.select_option('#gh-field [data-status]','Rumored')
        text=await pg.inner_text('#gh-field section')
        assert 'Above the ford' in text and 'Secret door' not in text,text
        await pg.evaluate("""()=>{
          document.querySelector('#gh-field').close();
          GHKnowledge.observe([partySub()]);
          window.beforeSearch=pcClockAbs();window.rnd=Math.random;Math.random=()=>0;
          openPartyCard();
        }""")
        await pg.click('[data-rc=search]')
        assert await pg.evaluate("()=>{Math.random=rnd;return pcClockAbs()-beforeSearch===60 && siteAtCell(-158,68)?.scene==='hommlet'}")
        await pg.click('[data-rc=wild]')
        await pg.fill('[data-journal]','vault')
        assert 'Explored' in await pg.inner_text('#gh-field section')
        await pg.evaluate("""()=>{
          document.querySelector('#gh-field').close();
          const host=document.createElement('div');document.body.append(host);
          GHDiscoveries.editor(host,{Q:-157,R:68},()=>{});
          host.querySelector('[data-disc=move]').value='hid';
          host.querySelector('[data-disc=relocate]').click();
          GHWild.open();
        }""")
        assert await pg.evaluate("!siteAtCell(-158,68) && siteAtCell(-157,68)?.scene==='hommlet'")
        await pg.fill('[data-journal]','vault')
        assert '-157,68' in await pg.inner_text('#gh-field section')
        await pg.click('#gh-field article button:has-text("Plan route")')
        assert await pg.evaluate("subhexDest?.Q===-157 && subhexDest.R===68")
        await pg.reload(wait_until='domcontentloaded')
        await pg.evaluate('GHKnowledge.ready')
        assert await pg.evaluate("GHKnowledge.finds().hid.rank===4 && GHDiscoveries.all().some(x=>x.id==='hid' && x.Q===-157)")
        await pg.goto(url+'2',wait_until='domcontentloaded')
        await pg.evaluate('GHKnowledge.ready')
        assert await pg.evaluate("!GHKnowledge.finds().hid && !siteAtCell(-157,68)")
        return errs
    finally:
        await b.close()

@scenario
async def search_interrupt(p):
    """A scheduled encounter stops the search, and a ranger can find a clue on a later attempt."""
    b,pg,errs=await open_game(p)
    try:
        await pg.evaluate(MK,dict(FIGHTER,name='Mavis',cls='Ranger'))
        await pg.evaluate("ADNDWhere.setWorld('add_test_f',54,49,'N4-96','A','-158,68')")
        await pg.goto('http://game.local/greyhawk-map.html?pc=add_test_f&campaign=A',wait_until='domcontentloaded')
        await pg.evaluate('GHKnowledge.ready')
        r=await pg.evaluate("""async()=>{
          const c=partySub();
          GCCSubhexData.setSubhexOverride(c.Q,c.R,{terrain:'forest',discoveries:[{id:'den',mode:'search',name:'Den',text:'Tracks'}]});
          localStorage.setItem(ADNDWhere.clockKey(activePcId()),JSON.stringify({year:569,doy:80,min:510}));
          const start=pcClockAbs();
          let staged=false;
          GCCEncounters.check=()=>({occurred:true,monster:{name:'Bears'},mmStats:{}});
          GHMapHost.stageCamp=()=>{staged=true;return true};
          await GHDiscoveries.search();
          const result=[staged,pcClockAbs()-start,!!GHKnowledge.finds().den];
          Math.random=()=>0.4;
          await GHDiscoveries.search();
          return result.concat([pcClockAbs()-start,GHKnowledge.finds().den?.rank]);
        }""")
        assert r==[True,30,False,150,4],r
        return errs
    finally:
        await b.close()

@scenario
async def move_discovered_feature(p):
    """Use Inspect to move a visited settlement and its journal entry."""
    b,pg,errs=await open_game(p)
    try:
        await pg.evaluate(MK,FIGHTER)
        await pg.evaluate("ADNDWhere.setWorld('add_test_f',54,49,'N4-96','A','-158,68')")
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
        await pg.evaluate('GHKnowledge.ready')
        await pg.wait_for_timeout(3000)
        pt=await pg.evaluate("""()=>{
          document.body.classList.add('gh-gm');
          GCCFog.setPlayerView(false);
          const d=GCCSubhexData;
          d.setSubhexFeature(-158,68,{kind:'village',name:'Fox Hollow',siteId:'fox',sceneId:'hommlet'});
          GHKnowledge.observe([partySub()]);
          GHMapHost.setScale('local',true);
          GCCHexEdit.enter();GCCHexEdit.chooseTool('inspect');
          const q=d.subhexSvgCenter(-157,68);
          const s=mapToStage(q.x,q.y),r=document.getElementById('map-wrap').getBoundingClientRect();
          state.panX=510-s.x*state.zoom;state.panY=400-r.top-state.zoom*s.y;applyTransform();
          return stageToScreen(s);
        }""")
        await pg.mouse.click(pt['x'],pt['y'])
        await pg.click('summary:has-text("Move a map feature here")')
        await pg.select_option('[aria-label="Existing feature"]','-158,68')
        await pg.click('button:has-text("Move feature")')
        assert await pg.evaluate("!siteAtCell(-158,68) && siteAtCell(-157,68)?.scene==='hommlet'")
        await pg.evaluate("()=>{GCCHexEdit.exit();GHWild.open()}")
        await pg.fill('[data-journal]','fox hollow')
        rows=await pg.inner_text('#gh-field section')
        assert 'Visited' in rows and '-157,68' in rows and '-158,68' not in rows,rows
        return errs
    finally:
        await b.close()

@scenario
async def encounter_roundtrip(p):
    """Map rolls survive scene entry and reload. A broken rest stays with the same traveller."""
    b,pg,errs=await open_game(p)
    try:
        await pg.evaluate(MK,dict(FIGHTER,name='Maxwell'))
        await pg.evaluate("ADNDWhere.setWorld('add_test_f',54,49,'N4-96','A','-158,68')")
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
        await pg.evaluate('GHKnowledge.ready')
        first,second=await pg.evaluate("""()=>{
          const old=OSRICWilderness.roll, rand=Math.random;
          Math.random=()=>.75;
          const pair=['lich','ghost'].map(statId=>{
            OSRICWilderness.roll=()=>({name:ADNDBestiary.get(statId).name,kind:'creature',statId});
            return GCCEncounters.check({gccTerrain:'hardwood',col:54,row:49,dmgTerrain:'forest',osricTerrain:'forest'},{force:true,play:true});
          });
          OSRICWilderness.roll=old;Math.random=rand;
          window.testCell={Q:-158,R:68,t:'plains'};
          GHMapHost.setParty(54,49,'-158,68');
          scheduleTick=()=>{};
          startSubJourney(-156,60,{abs:(570*364+30)*1440+480,move:12});
          saveActiveJourney();
          window.firstHit=pair[0];
          localStorage.setItem('more10',JSON.stringify(roadPayload(pair[1],54,49,testCell,'night')));
          return pair;
        }""")
        await pg.evaluate("""()=>{const check=GCCEncounters.check;GCCEncounters.check=()=>{GCCEncounters.check=check;return firstHit};tickJourney();tickJourney()}""")
        await pg.wait_for_url('**/adnd-game.html?enter=1&road=1*')
        for i,hit in enumerate([first,first,second]):
            if i==1: await pg.reload(wait_until='domcontentloaded')
            if i==2:
                assert await pg.evaluate("""()=>{
                  const next=JSON.parse(localStorage.more10);
                  if(ROAD.P.camp || !ROAD.P.clock)return false;
                  GCCEncounters.check=()=>({...next,occurred:true,mmStats:next.mm,numberRolled:next.number});
                  addMinutes(CUR,17);
                  localStorage.setItem('gcc-active-char','other');
                  localStorage.setItem('gcc-adnd-camp','B');
                  return ADNDRoad.campCheck(1440);
                }""")
                await pg.wait_for_timeout(1500)
            await pg.wait_for_function("id=>window.ROAD?.P?.started && ROAD.P.encounterId===id",arg=hit['encounterId'])
            rec,ac,n=await pg.evaluate('[ROAD.P,ROAD.M.ac,FOES.length]')
            await pg.wait_for_selector("#gh-sky",timeout=5000)
            assert 'pc=add_test_f' in pg.url and 'campaign=A' in pg.url,pg.url
            assert rec['rootId']==first['encounterId']
            assert ac==hit['mmStats']['armorClass'],ac
            assert n==rec['number']==hit['numberRolled']
            assert rec['sur']['rp']==hit['surprise']['partyRoll']
            assert rec['dist']['yd']==hit['distance']['yards']
            assert rec['reaction']==hit['reaction']
            if i==2:
                assert rec['spent']==360,rec['spent']
                assert rec['atAbs']%1440==900
        await pg.evaluate("""()=>{
          ROAD.P.done='evaded';
          localStorage.setItem(ADNDRoad.KEY,JSON.stringify(ROAD.P));
          ADNDRoad.leave('evaded','go');
        }""")
        await pg.wait_for_url('**/greyhawk-map.html*')
        renderer=await pg.query_selector('#local-renderer')
        target=await renderer.content_frame() if renderer else pg
        await target.wait_for_function("state.journey?.log.some(l=>l.outcome==='evaded') && !state.journey.pendingEncounter",timeout=12000)
        return errs
    finally: await b.close()

@scenario
async def road_late_roster(p):
    """The encounter arrives before campaign and character sync."""
    b,pg,errs=await open_game(p)
    try:
        await pg.evaluate("""localStorage.setItem('gcc-road-encounter:A:add_test_f',JSON.stringify({
          monster:'Orc',osricId:'orc',number:1,numberSource:'table',stagedAt:123456,
          terrain:'plains',place:'Road',encounterId:'late',surprise:{partyRoll:5,monsterRoll:5},
          distance:{roll:6,yards:60,close:false}}))""")
        await pg.goto('http://game.local/adnd-game.html?enter=1&road=1&campaign=A&pc=add_test_f')
        before=await pg.evaluate("[document.querySelector('.screen.on')?.id,ADNDRoad.pending()?.encounterId]")
        assert before==['lobby','late'],before
        await pg.evaluate(MK,dict(FIGHTER,name='Maxwell'))
        await pg.evaluate("window.dispatchEvent(new Event('gcc-sync-ready'))")
        await pg.wait_for_function("window.ROAD?.P?.encounterId==='late'",timeout=12000)
        return errs
    finally: await b.close()

@scenario
async def road_missing_record(p):
    """A stale road URL gives the traveller a scoped way back."""
    b,pg,errs=await open_game(p)
    try:
        await pg.evaluate(MK,dict(FIGHTER,name='Maxwell'))
        await pg.goto('http://game.local/adnd-game.html?enter=1&road=1&campaign=A&pc=add_test_f')
        assert await pg.is_visible('#road-map')
        assert 'No saved encounter' in await pg.inner_text('#road-message')
        assert await pg.get_attribute('#road-map','href')=='/greyhawk-map.html?pc=add_test_f&campaign=A'
        return errs
    finally: await b.close()

@scenario
async def trek_encounter_retry(p):
    """An interrupted handoff can be retried after reload without rerolling."""
    b,pg,errs=await open_game(p)
    try:
        await pg.evaluate(MK,dict(FIGHTER,name='Maxwell'))
        await pg.evaluate("ADNDWhere.setWorld('add_test_f',54,49,'N4-96','A','-158,68')")
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
        await pg.evaluate('GHKnowledge.ready')
        eid=await pg.evaluate("""()=>{
          GHMapHost.setParty(54,49,'-158,68');
          scheduleTick=()=>{};
          startSubJourney(-156,60,{abs:(570*364+30)*1440+480,move:12});
          const write=Storage.prototype.setItem;
          Storage.prototype.setItem=function(k,v){
            if(k.startsWith('gcc-road-encounter')) throw new DOMException('Full','QuotaExceededError');
            return write.call(this,k,v);
          };
          window.GCC_ACTIVE_PC=null;
          OSRICWilderness.roll=()=>({name:'Orc',kind:'creature',statId:'orc'});
          const check=GCCEncounters.check;
          GCCEncounters.check=(ctx,opts)=>{
            GCCEncounters.check=check;
            return check({...ctx,tableSource:'osric',osricTerrain:'forest'}, {...opts,force:true});
          };
          tickJourney();
          if(!state.journey.pendingEncounter)tickJourney();
          return state.journey.pendingEncounter.encounterId;
        }""")
        assert eid and 'Cannot save' in await pg.inner_text('#trek small'),(eid,await pg.inner_text('#trek small'))
        await pg.reload(wait_until='domcontentloaded')
        await pg.wait_for_selector('#trek-action:visible')
        assert await pg.inner_text('#trek-action')=='Enter encounter'
        await pg.click('#trek-action')
        await pg.wait_for_url('**/adnd-game.html?enter=1&road=1*')
        await pg.wait_for_function("id=>window.ROAD?.P?.encounterId===id",arg=eid)
        return errs
    finally: await b.close()

@scenario
async def mount_weight(p):
    """Mounted saddlebags and their contents belong to the mount alone."""
    b,pg,errs=await open_game(p)
    try:
        await pg.evaluate(MK,dict(FIGHTER,name='Maxwell'))
        await pg.evaluate("enterWorld('add_test_f')")
        loads=await pg.evaluate("""()=>{
          const before=carriedCoins(),move=moveRate();
          const bag={_id:'sb',name:'Saddlebags',cap:200,weight:40,away:{hold:'horse'}};
          CUR.items.push(bag,{_id:'box',in:'sb',name:'Box',cap:150,weight:60},
            {_id:'cargo',in:'box',name:'Cargo',qty:5,weight:200});
          const test=[carriedCoins()-before,moveRate()-move,holdW('horse')];
          delete bag.away;
          return [...test,carriedCoins()-before,holdW('horse')];
        }""")
        assert loads==[0,0,1100,1100,0],loads
        return errs
    finally: await b.close()

@scenario
async def sheet_saddlebags(p):
    """The standalone sheet excludes cargo regardless of item order."""
    b,pg,errs=await open_game(p)
    try:
        await pg.goto('http://game.local/adnd.html',wait_until='domcontentloaded')
        weights=await pg.evaluate("""()=>{
          CHAR={str:12,moveBase:'12',items:[
            {_id:'box',name:'Box',in:'bag',weight:60},
            {_id:'r',name:'Rations',in:'box',qty:5,weight:200},
            {_id:'bag',name:'Saddlebags',weight:40,away:{hold:'pony'}},
            {_id:'rope',name:'Rope',weight:20}
          ]};
          renderInventory();calcWeight();
          const before=CHAR.totalWeight;
          delete CHAR.items[2].away;
          calcWeight();return [before,CHAR.totalWeight];
        }""")
        assert weights==[20,1120],weights
        return errs
    finally: await b.close()

@scenario
async def riding_sheet(p):
    b,pg,errs=await open_game(p)
    try:
        await pg.goto("http://game.local/adnd-game.html?campaign=A",wait_until="domcontentloaded")
        await pg.evaluate(MK,dict(FIGHTER,name='Maxwell'))
        await pg.evaluate("enterWorld('add_test_f')")
        foot=await pg.evaluate("""()=>{
          CUR.weight='130 lb';addMount('palfrey');RET.mounts[0].name='Star';
          saveRet();saveChar(CUR);charWin('sheet');return moveRate()
        }""")
        await pg.click('[data-move-box]')
        await pg.click('[data-travel-choice]:not([data-travel-choice=""])')
        assert 'Star' in await pg.inner_text('[data-move-box]')
        assert await pg.evaluate('moveRate()')==foot
        assert await pg.evaluate('''()=>{
          const ride=w=>ADNDRiding.mounts({weight:130,_load:0,items:[
            {_id:'bag',away:{hold:RET.mounts[0].id},weight:10},{in:'bag',weight:w}]},RET)[0];
          return ride(1690).move===24&&ride(1700).move===12&&ride(2200).move===0;
        }''')
        await pg.evaluate("CUR.weight='400 lb';charWin('sheet')")
        await pg.click('[data-move-box]')
        assert await pg.is_disabled('[data-travel-choice]:not([data-travel-choice=""])')
        await pg.evaluate("CUR.weight='130 lb'")
        await pg.evaluate("""()=>{ADNDWhere.setWorld(CUR._id,54,49,'N4-96','A','-158,68')}""")
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
        await pg.click('[data-page=actors]')
        await pg.click('[data-owner=add_test_f][data-member=""]')
        assert 'Star' in await pg.inner_text('[data-move-box]')
        assert await pg.evaluate('partyMoveRate()')==24
        await pg.click('[data-move-box]')
        await pg.click('[data-travel-choice=""]')
        assert await pg.evaluate('partyMoveRate()')==foot
        await pg.click('[data-ride]:not([data-ride=""])')
        assert 'Star' in await pg.inner_text('[data-move-box]')
        await pg.click('[data-move-box]')
        await pg.click('[data-travel-choice=""]')
        await pg.click('[data-move-box]')
        await pg.click('[data-travel-choice]:not([data-travel-choice=""])')
        assert await pg.evaluate('partyMoveRate()')==24
        return errs
    finally:await b.close()

@scenario
async def travel_actors(p):
    """Open PCs and followers without changing traveller. Ride and stow coins."""
    b,pg,errs=await open_game(p)
    try:
        await pg.evaluate(MK,dict(FIGHTER,name='Maxwell'))
        await pg.evaluate(MK,dict(FIGHTER,name='Val',tag='v'))
        await pg.evaluate("""()=>{
          const c=allChars().find(x=>x.characterName==='Maxwell');
          c.weight='130 lb';c._load=100;c.wealthGP=100;
          c.items.push({_id:'pouch',name:'Large pouch',weight:10,qty:1},
                       {_id:'saddle',name:'Saddlebags, small',qty:1,weight:75,away:{hold:'pony'}});
          saveChar(c);
          const ch={...c,_id:'nikki',characterName:'Nikki'};
          localStorage.setItem('gcc-retinue-'+c._id,JSON.stringify({members:[{id:'hen',kind:'henchman',name:'Nikki',ch,hp:50,hpMax:50}],mounts:[{id:'pony',type:'palfrey',name:'Star',hp:18,hpMax:18},{id:'pony2',type:'palfrey',name:'Comet',hp:18,hpMax:18}]}));
          ADNDWhere.setWorld(c._id,54,49,'N4-96','A','-158,68');
        }""")
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
        f=pg
        await f.locator('[data-ride]').count()
        await f.locator('[data-page=actors]').click()
        await f.locator('[data-ride=pony]').click()
        assert await pg.evaluate("partyMoveRate()===12&&GHTravel.pace().who.includes('Nikki')"),await pg.evaluate("GHTravel.pace()")
        await pg.evaluate("""()=>{
          const dest={Q:-156,R:60},rt=walkingRoute(partySub(),dest,[],partyMoveRate(),true);
          clearSubhexDest();subhexDest={...dest,rt,via:[],preferRoads:true,continuous:true};drawSubhexDest();
        }""")
        assert 'Nikki' in await pg.inner_text('#reach-card [data-party-pace]')
        assert await pg.evaluate("""()=>{
          const card=document.querySelector('#reach-card');
          return card.querySelector('.rc-x').getBoundingClientRect().bottom<=card.querySelector('select').getBoundingClientRect().top;
        }""")
        await pg.click('[data-member=hen]')
        await pg.click('[data-move-box]')
        assert await pg.is_disabled('[data-travel-choice=pony]')
        await pg.click('[data-travel-choice=pony2]')
        assert 'Comet' in await pg.inner_text('[data-move-box]')
        assert await pg.evaluate('partyMoveRate()===24&&subhexDest.rt.move===24')
        await pg.click('.win-x')
        await pg.evaluate('clearSubhexDest()')
        await f.locator('[data-page=actors]').click()
        assert await pg.evaluate("""()=>{
          const p=partySub(),to={Q:-156,R:60};
          const t=m=>marchPlan(walkingRoute(p,to,[],m,true),{abs:480}).arrival;
          const riding=t(partyMoveRate());GHTravel.choose('');
          return riding<t(partyMoveRate());
        }""")
        for selector,name in [('[data-owner=add_test_v]','Val'),('[data-member=hen]','Nikki'),('[data-owner=add_test_f][data-member=""]','Maxwell')]:
            await f.locator(selector).click()
            assert name in await f.locator('#win.on .win-h').inner_text()
            if name!='Maxwell': await f.locator('.win-x').click()
        await pg.click('[data-cwtab=henchmen]')
        assert 'Riding Comet' in await pg.inner_text('[data-company]')
        await pg.click('[data-cwtab=mounts]')
        assert 'Ridden by Nikki' in await pg.inner_text('[data-company]')
        await pg.click('[data-company-row]:has-text("Star") button:text-is("Ride")')
        assert await pg.evaluate("ADNDRiding.read('add_test_f')==='pony'")
        await pg.click('[data-company-row]:has-text("Star") button:text-is("Dismount")')
        await f.locator('[data-cwtab=inv]').click()
        await f.locator('[data-denom=gp]').click()
        await f.locator('.cw-menu button').filter(has_text='Large pouch').click()
        await f.locator('.gcc-dlg-overlay textarea').fill('35')
        await f.locator('.gcc-dlg-btn').filter(has_text='Store').click()
        await f.locator('[data-bagcoins=pouch]').wait_for()
        await pg.evaluate("""()=>{
          window.readFunds=(saddle=false)=>{
            const c=GCC.load(GCC.KEYS.add1eChars).find(x=>x._id==='add_test_f');
            const coins=id=>c.items.find(r=>r._id===id)?.coins?.gp||0;
            return [c.wealthGP+coins('pouch'),c.wealthGP,saddle?coins('saddle'):coins('pouch'),c.pendingCoins?.gp||0];
          }
        }""")
        assert await pg.evaluate("readFunds().slice(0,3)")==[100,65,35]
        await f.locator('[data-denom=gp]').click()
        await f.locator('.cw-menu button').filter(has_text='Saddlebags').click()
        await f.locator('.gcc-dlg-overlay textarea').fill('20')
        await f.locator('.gcc-dlg-btn').filter(has_text='Store').click()
        assert await pg.evaluate("readFunds(true).slice(0,3)")==[80,45,20]
        await f.locator('[data-denom=gp]').click()
        await f.locator('.cw-menu button').filter(has_text='Drop GP').click()
        await f.locator('.gcc-dlg-overlay textarea').fill('12')
        await f.locator('.gcc-dlg-btn').filter(has_text='Drop').click()
        assert await pg.evaluate("readFunds()[0]")==68
        await f.locator('.win-x').click()
        await f.locator('[data-pile]').click()
        await f.locator('#loot-take').click()
        funds=await pg.evaluate("readFunds(true).filter((v,i)=>i!==1)")
        assert funds==[80,20,0],funds
        await f.locator('[data-page=chat]').click()
        await f.locator('#travel-dock [data-pane=chat] input').fill('Near Hommlet')
        await f.locator('#travel-dock [data-pane=chat] input').press('Enter')
        await f.locator('.msg').filter(has_text='Near Hommlet').wait_for()
        assert await pg.evaluate("ADNDWhere.pc")=='add_test_f'
        await pg.evaluate("""()=>{
          GHMapHost.setScale('world',true);
          scheduleTick=()=>{};
          startSubJourney(-156,60,{abs:(570*364+30)*1440+480,move:12});
        }""")
        pg.set_default_timeout(60000)
        await f.locator('[data-page=actors]').click()
        await f.locator('[data-member=hen]').click()
        assert await pg.evaluate('state.journey.pauseReason')=='sheet'
        await pg.locator('[data-owner=add_test_f][data-member=""]').click()
        assert await pg.locator('[data-actor-window]').count()==2
        await pg.locator('[data-actor-window="add_test_f/"] [data-move-box]').click()
        await pg.locator('[data-actor-window="add_test_f/"] [data-travel-choice=pony]').click()
        assert not await pg.evaluate('!!GHTravel.current()')
        await pg.locator('[data-actor-window="add_test_f/"] .win-x').click()
        assert await pg.evaluate('state.journey.pauseReason')=='sheet'
        await f.locator('.win-x').click()
        await pg.wait_for_function("state.journey.status==='active'")
        assert await pg.evaluate('ADNDWhere.pc')=='add_test_f'
        return errs
    finally: await b.close()

@scenario
async def shared_windows(p):
    """Scene portrait, independent actor, drag, minimize and restore layout."""
    b,pg,errs=await open_game(p)
    try:
        await pg.evaluate(MK,dict(FIGHTER,name='Maxwell'))
        await pg.evaluate(MK,dict(FIGHTER,name='Val',tag='v'))
        await pg.evaluate("enterWorld('add_test_f')")
        await pg.click('#w-port')
        await pg.locator('#win.actor-frame').wait_for()
        await pg.click('[data-page=actors]')
        await pg.click('[data-owner=add_test_v]')
        val=pg.locator('[data-actor-window="add_test_v/"]')
        assert 'Val' in await val.locator('.win-h').inner_text()
        assert await pg.evaluate('CUR.characterName')=='Maxwell'
        await val.locator('[data-cwtab=level]').click()
        pos=await val.bounding_box()
        x,y=pos['x']+90,pos['y']+20
        await pg.mouse.move(x,y)
        await pg.mouse.down()
        await pg.mouse.move(x+70,y+12,steps=6)
        await pg.mouse.up()
        moved=await val.bounding_box()
        assert moved['x']>pos['x']+60,(pos,moved)
        await pg.mouse.move(moved['x']+moved['width']-5,moved['y']+moved['height']-5)
        await pg.mouse.down()
        await pg.mouse.move(moved['x']+moved['width']-85,moved['y']+moved['height']-50,steps=5)
        await pg.mouse.up()
        resized=await val.bounding_box()
        assert resized['width']<moved['width']-50,(moved,resized)
        await val.locator('.actor-min').click()
        assert await val.is_hidden()
        await pg.click('#actor-tray button:visible')
        assert await val.is_visible()
        await val.locator('.win-x').click()
        await pg.click('[data-owner=add_test_v]')
        assert abs((await val.bounding_box())['x']-moved['x'])<2
        assert abs((await val.bounding_box())['width']-resized['width'])<2
        await pg.keyboard.press('Escape')
        assert await val.count()==0
        assert await pg.locator('#win.on').is_visible()
        return errs
    finally: await b.close()

@scenario
async def sidebar_trip(p):
    """Detached chat, equipment shortcut, restored journal and exact site entry."""
    b,pg,errs=await open_game(p)
    try:
        pg.set_default_timeout(40000)
        await pg.goto("http://game.local/adnd-game.html?campaign=A",wait_until="domcontentloaded")
        await pg.evaluate(MK,dict(FIGHTER,name='Maxwell'))
        await pg.evaluate("enterWorld('add_test_f')")
        await pg.click('[data-page=actors]')
        await pg.locator('[data-owner=add_test_f]').first.click(button='right')
        await pg.click('.ad-popup button:has-text("Manage gear")')
        assert await pg.is_visible('#win [data-cwtab=inv].on')
        await pg.click('#win .win-x')
        for tab in ['settings','journal','combat','actors','chat']:
            await pg.click('[data-page='+tab+']',button='right')
            pane=pg.locator('.actor-frame[data-pane='+tab+']')
            await pane.wait_for()
            if tab!='chat':await pane.locator('[data-float]').click()
        await pg.fill('#say','Meet at Hommlet')
        await pg.press('#say','Enter')
        await pg.click('[data-page=journal]')
        await pg.evaluate("ADNDWhere.setWorld('add_test_f',54,49,'N4-96','A','-160,70')")
        await pg.goto('http://game.local/greyhawk-map.html?pc=add_test_f&campaign=A',wait_until='domcontentloaded')
        await pg.locator('.actor-frame[data-pane=chat]').get_by_text('Meet at Hommlet',exact=False).first.wait_for()
        assert await pg.is_visible('#travel-dock [data-pane=journal]')
        await pg.evaluate("openTravelActor('add_test_f','','inv')")
        await pg.wait_for_selector('[data-cwtab=inv].on')
        await pg.locator('#trek-action').filter(has_text='Enter Hommlet').click()
        await pg.wait_for_url('**/adnd-game.html?enter=1&pc=add_test_f&campaign=A',wait_until='domcontentloaded')
        await pg.wait_for_function("CUR?.characterName==='Maxwell' && SC==='hommlet'")
        assert await pg.is_visible('#travel-dock [data-pane=journal]')
        assert await pg.is_visible('.actor-frame[data-pane=chat] #feed')
        await pg.wait_for_selector('#win [data-cwtab=inv].on')
        # Check the compatibility handoff, including detached sheets.
        await pg.evaluate("localStorage.setItem('gcc-local-pilot','0');toWorldMap(null,'Leave')")
        await pg.wait_for_url('**/greyhawk-map.html*',wait_until='domcontentloaded')
        await pg.wait_for_selector('[data-actor-window="add_test_f/"] [data-cwtab=inv].on')
        return errs
    finally: await b.close()

@scenario
async def sidebar_travel_bar(p):
    """Solo camp and a route from the bottom bar, with Journal floating."""
    b,pg,errs=await open_game(p)
    try:
        pg.set_default_timeout(45000)
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=one',wait_until='domcontentloaded')
        await pg.evaluate('GHKnowledge.ready')
        await pg.evaluate("""()=>{
          GHMapHost.setParty(54,49,'-158,68');
          GHMapHost.setScale('local',true);
          localStorage.setItem(ADNDWhere.clockKey('one'),JSON.stringify({year:570,doy:30,min:1020}));
          window.confirm=()=>true;
          campChecks=(a,b)=>{window.checked=[a,b];return null};
          renderTravelPrompt();
        }""")
        await pg.locator('#trek-action').filter(has_text='Make Camp').click()
        assert '5:00 PM' in await pg.inner_text('[data-camp]')
        assert '8:00 PM – 12:00 AM' in await pg.inner_text('[data-camp]')
        assert '8:00 AM' in await pg.inner_text('[data-forecast]')
        await pg.click('[data-camp] button:last-child')
        assert await pg.evaluate("pcClockAbs()===checked[1] && checked[1]-checked[0]===900")
        await pg.click('[data-page=journal]',button='right')
        await pg.evaluate("""()=>{
          scheduleTick=()=>{};
          const q=GCCSubhexData.subhexSvgCenter(-159,69),s=stageToScreen(mapToStage(q.x,q.y));
          openDestAt(s.x,s.y,false);
        }""")
        assert not await pg.is_visible('#trek-action')
        await pg.click('#reach-card .rc-go')
        assert await pg.evaluate("state.journey?.status==='active'")
        await pg.click('.actor-frame[data-pane=journal] [data-float]')
        assert await pg.evaluate("state.journey.status==='active'")
        await pg.click('#trek-action')
        assert await pg.evaluate("state.journey.status==='paused'")
        return errs
    finally: await b.close()

@scenario
async def prepare_in_sheet(p):
    b,pg,errs=await fresh(p,caster('draft','Cleric',5))
    try:
        await pg.evaluate("""()=>{CUR.spells=[];spellsRested(CUR);window.clock0=absMin(getClock(CUR));openWin('spells')}""")
        await pg.click('#sp-choose')
        await pg.locator('[data-edit=Add]').first.click()
        assert await pg.evaluate('!memList(CUR).length')
        await pg.click('#sp-cancel')
        assert await pg.evaluate('!memList(CUR).length&&absMin(getClock(CUR))===clock0')
        await pg.click('#sp-choose')
        await pg.click('[data-lv="1"]')
        await pg.locator('[data-edit=Add]').first.click()
        await pg.click('#sp-reset')
        assert not await pg.locator('[data-edit=Remove]').count()
        await pg.locator('[data-edit=Add]').first.click()
        await pg.click('#sp-done')
        assert await pg.evaluate('memList(CUR).length===1&&!CUR.canPrepare&&absMin(getClock(CUR))===clock0+30')
        assert not await pg.locator('#sp-choose').count()
        return errs
    finally:await b.close()

@scenario
async def henchman_sheet_declaration(p):
    b,pg,errs=await fresh(p,caster('allydecl','Cleric',5))
    try:
        await pg.evaluate(SETUP,dict(pc=6,w=0))
        await pg.wait_for_selector('#decl-go')
        await pg.evaluate(HENCH,dict(lvl=5))
        await pg.evaluate("""()=>{RET.members.push(HN);RET.autoHench=false; HN.classes=['cleric'];
          Object.assign(HN.ch,{characterClass:'Cleric',_spellsInit:true,spells:[{name:'Hold Person',cls:'cleric',level:2,memorized:true,qty:1,cast:0}]});
          CB.target=F0;CB.declL.push(HN);declWin();spellsWin(HN.id)}""")
        await pg.select_option('[data-variant]',index=1)
        await pg.click('[data-declare]')
        assert await pg.evaluate("declOf(HN).word==='2'&&declOf(HN).e===HN.ch.spells[0]&&declOf(ME0).k!=='cast'")
        return errs
    finally:await b.close()

@scenario
async def sheet_declaration(p):
    b,pg,errs=await fresh(p,caster('dc','Cleric',5))
    try:
        await pg.evaluate(LEARN,[['Hold Person',2,'cleric']])
        await pg.evaluate(SETUP,dict(pc=6,w=0))
        await pg.wait_for_selector('#decl-go')
        await pg.evaluate("()=>{CB.target=F0;charWin('spells')}")
        await pg.select_option('[data-variant]',index=2)
        await pg.click('[data-declare]')
        assert await pg.evaluate("CB.phase==='declare'&&declOf(ME0).word==='3'&&declOf(ME0).e===CUR.spells[0]&&left(CUR.spells[0])===3")
        return errs
    finally:await b.close()

@scenario
async def spellbook_draft(p):
    b,pg,errs=await fresh(p,caster('book','Magic-User',5))
    try:
        await pg.evaluate("""()=>{
          CUR.spells=[{name:'Read Magic',cls:'magic-user',level:1,qty:0,memorized:false}];
          CUR._bookPick={'magic-user':1};CUR._bookInit=true;CUR.canPrepare=true;openWin('spells');
        }""")
        await pg.click('#sp-choose')
        assert await pg.locator('[data-edit=Add]').count()==1
        await pg.click('#sp-book')
        await pg.locator('[data-edit=Learn]').first.click()
        assert await pg.evaluate("bookPicks(CUR,'magic-user')===1&&CUR.spells.length===1")
        await pg.click('#sp-cancel')
        await pg.click('#sp-choose')
        await pg.click('#sp-book')
        await pg.locator('[data-edit=Learn]').first.click()
        assert await pg.locator('[data-edit=Add]').count()==2
        await pg.locator('[data-edit=Add]').last.click()
        await pg.click('#sp-done')
        assert await pg.evaluate("!bookPicks(CUR,'magic-user')&&memList(CUR).length===1&&CUR.spells.length===2")
        return errs
    finally:await b.close()

@scenario
async def henchman_spells_sheet(p):
    b,pg,errs=await fresh(p,caster('two','Cleric',5))
    try:
        await pg.evaluate("""()=>{
          const ch={...CUR,_id:'nk',characterName:'Nikki',spells:[],_spellsInit:true,canPrepare:true};
          const m={kind:'henchman',id:'nk',name:'Nikki',classes:['cleric'],ch,hp:30,hpMax:30};
          defM(m);RET.members.push(m);saveRet();window.before=JSON.stringify(CUR.spells);
          spellsWin('nk');
        }""")
        await pg.click('#sp-choose')
        await pg.locator('[data-edit=Add]').first.click()
        await pg.click('#sp-done')
        assert await pg.evaluate("JSON.stringify(CUR.spells)===before&&memList(lj(retKey(CUR)).members.find(m=>m.id==='nk').ch).length===1")
        await pg.evaluate("""()=>{closeWin();ADNDWhere.setWorld(CUR._id,54,49,'N4-96','A','-160,70')}""")
        await pg.goto('http://game.local/greyhawk-map.html?pc=add_test_two&campaign=A',wait_until='domcontentloaded')
        await pg.click('[data-page=actors]')
        await pg.click('[data-member=nk]')
        await pg.click('[data-cwtab=spells]')
        await pg.locator('[data-spcard]').first.wait_for()
        assert await pg.locator('[data-spcard]').count()==1
        assert await pg.locator('[data-spgo]:enabled').count()==0
        await pg.click('#sp-plan')
        await pg.locator('[data-edit=Add]').first.click()
        await pg.click('#sp-done')
        await pg.click('#sp-plan')
        assert await pg.locator('#sp-prep .sp-cat',has_text='Planned · 2').count()==1
        for _ in range(2):
            await pg.locator('[data-edit=Remove]').first.click()
        assert await pg.inner_text('#sp-done')=='Clear plan'
        await pg.click('#sp-done')
        assert await pg.inner_text('#sp-plan')=='Plan next rest'
        assert await pg.locator('.sp-ready').first.inner_text()=='1/1'
        return errs
    finally:await b.close()

@scenario
async def camp_watches(p):
    """Cancel, broken sleep, different watch loads and parallel study."""
    b,pg,errs=await open_game(p)
    try:
        await pg.evaluate(MK,dict(FIGHTER,name='Maxwell'))
        await pg.evaluate("""()=>{
          const c=allChars()[0];
          c.spells=[{name:'Hold Person',cls:'cleric',level:2,qty:2,cast:2,memorized:true}];
          c.canPrepare=false;saveChar(c);
          const ch={...c,_id:'nikki',characterName:'Nikki'};
          localStorage.setItem('gcc-retinue-'+c._id,JSON.stringify({members:[{id:'hen',kind:'henchman',ch}]}));
          ADNDWhere.setWorld(c._id,54,49,'N4-96','A','-158,68');
        }""")
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
        await pg.evaluate("""()=>{
          window.restStart=(570*364+30)*1440+1200;
          localStorage.setItem(ADNDWhere.clockKey(),JSON.stringify({year:570,doy:30,min:1200}));
          window.castCounts=()=>[GCC.load(GCC.KEYS.add1eChars)[0].spells[0].cast,JSON.parse(localStorage.getItem('gcc-retinue-add_test_f')).members[0].ch.spells[0].cast];
          GCCEncounters.check=()=>({occurred:false});
          campHere();
        }""")
        await pg.click('[data-camp] button:first-child')
        assert await pg.evaluate('pcClockAbs()===restStart')
        await pg.evaluate('campHere()')
        await pg.select_option('[data-watch="0"]','pc')
        await pg.select_option('[data-watch="1"]','pc')
        await pg.select_option('[data-watch="2"]','hen')
        assert 'No recovery' in await pg.inner_text('[data-forecast]')
        await pg.click('[data-camp] button:last-child')
        assert await pg.evaluate('castCounts()')==[2,0]
        assert await pg.evaluate("pcClockAbs()===restStart+720 && GHCamp.watcher(restStart+180)==='Maxwell'")
        await pg.evaluate("""()=>{
          campChecks=(from,to)=>({abs:from+900,result:{}});
          GHMapHost.stageCamp=hit=>window.campHit=hit;
          campHere()
        }""")
        await pg.click('[data-camp] button:last-child')
        assert await pg.evaluate("pcClockAbs()===restStart+1620 && campHit.result.watch==='Maxwell'")
        assert await pg.evaluate('castCounts()')==[2,0]
        assert await pg.evaluate("""()=>{
          const book=GHWild.read();
          book.watchIds=['pc','pc','pc'];GHWild.save(book);
          for(let i=1;i<=3;i++){
            const at=restStart+i*1440;
            GHCamp.finish(at,at+720);
          }
          const at=restStart+4*1440;
          if(GHCamp.watcher(at))return false;
          GHCamp.finish(at,at+720);
          return castCounts()[0]===0 && GHCamp.watcher(at+1440)==='Maxwell';
        }""")
        return errs
    finally:await b.close()

@scenario
async def camp_on_route(p):
    """An automatic overnight stop restores a spent spell without losing the route."""
    b,pg,errs=await open_game(p)
    try:
        await pg.evaluate(MK,dict(FIGHTER,name='Maxwell'))
        await pg.evaluate("""()=>{
          const c=allChars()[0];c.spells=[{name:'Bless',cls:'cleric',level:1,qty:1,cast:1,memorized:true}];
          c.canPrepare=false;saveChar(c);
          ADNDWhere.setWorld(c._id,54,49,'N4-96','A','-160,70');
        }""")
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
        await pg.evaluate('GHKnowledge.ready')
        result=await pg.evaluate("""()=>{
          scheduleTick=()=>{};GCCEncounters.check=()=>({occurred:false});
          const start=(570*364+30)*1440+1200;
          GHMapHost.setParty(54,49,'-160,70');
          startSubJourney(-156,60,{abs:start,move:12,continuous:true});
          const j=state.journey;
          for(let n=0;n<30&&j.status==='active';n++)tickJourney();
          const c=GCC.load(GCC.KEYS.add1eChars)[0];
          return [j.status,c.canPrepare,c.spells[0].cast,j.log.filter(x=>x.message?.includes('spells restored')).length];
        }""")
        assert result==['arrived',True,0,1],result
        return errs
    finally:await b.close()

@scenario
async def wilderness_weather_clock(p):
    """Scene, field book and travel times use AM/PM. Weather survives a reload."""
    b,pg,errs=await open_game(p)
    try:
        assert await pg.evaluate("timeText({min:720}).endsWith('12:00 PM') && timeText({min:0}).endsWith('12:00 AM')")
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=weather',wait_until='domcontentloaded')
        await pg.evaluate("""()=>{
          localStorage.setItem(ADNDWhere.clockKey('weather'),JSON.stringify({year:570,doy:30,min:1035}));
          GHWild.open();
        }""")
        summary=await pg.inner_text('#gh-field p')
        assert summary.startswith('5:15 PM · ') and 'mph' in summary,summary
        await pg.reload(wait_until='domcontentloaded')
        await pg.evaluate('GHWild.open()')
        assert await pg.inner_text('#gh-field p')==summary
        return errs
    finally:await b.close()

@scenario
async def regional_climate(p):
    """Two travellers, both scales, region changes, history and preview isolation."""
    b,pg,errs=await open_game(p)
    try:
        url='http://game.local/greyhawk-map.html?campaign=A&pc='
        async def visit(pc):
            await pg.goto(url+pc,wait_until='domcontentloaded')
            return await pg.evaluate("""()=>{
              localStorage.setItem(ADNDWhere.clockKey(ADNDWhere.pc),JSON.stringify({year:570,doy:30,min:1035}));
              const c=siteCell(GH_SITES.find(s=>s.scene==='hommlet')),o=GCCSubhexData.ownerOf(c.Q,c.R);
              GHMapHost.setParty(o.col,o.row,c.Q+','+c.R);
              const d=ghDateFromAbs(pcClockAbs()).date;
              setBarScale('world');
              const a=GHWild.weather(d);
              setBarScale('local');
              const b=GHWild.weather(d);
              GHWild.open();
              return [a,b];
            }""")
        a,b1=await visit('maxwell')
        assert a==b1 and a['region']=='Kron Hills' and a['elevation']==250,a
        assert '250 ft' in await pg.inner_text('[data-climate]')
        await pg.evaluate("""()=>{
          document.querySelector('#gh-field').close();
          const d=ghDateFromAbs(pcClockAbs()).date;
          const key=ADNDWhere.scoped('gh-weather-observed'),before=localStorage.getItem(key);
          GHWild.weather(ghDateAdd(d,2),pcClockAbs()+2880);
          if(localStorage.getItem(key)!==before)throw Error('Preview saved a sighting');
          GHMapHost.setParty(10,85);
        }""")
        await pg.wait_for_selector('#gh-field',state='detached')
        await pg.evaluate('GHWild.open()')
        assert 'Sea of Dust' in await pg.inner_text('#gh-field p')
        await pg.reload(wait_until='domcontentloaded')
        await pg.evaluate('GHWild.open()')
        assert 'Kron Hills' in await pg.text_content('[data-weather-history]')
        other,_=await visit('nikki')
        assert a==other and not await pg.locator('[data-weather-history]').count()
        return errs
    finally:await b.close()

@scenario
async def weather_march_retry(p):
    """A failed history write preserves the roll and the weather-adjusted ETA."""
    b,pg,errs=await open_game(p)
    try:
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=walker',wait_until='domcontentloaded')
        await pg.evaluate('GHKnowledge.ready')
        result=await pg.evaluate("""()=>{
          GHMapHost.setParty(54,49,'-160,70');
          scheduleTick=()=>{};
          const start=(570*364+30)*1440+480;
          const original=GHLandWeather.getForDay;
          GHLandWeather.getForDay=o=>{
            const w=original(o),fog={type:'fog-heavy',movement:'1/4',start,end:start+60};
            return {...w,intervals:[fog],active:o.minute<start+60?fog:null};
          };
          const rt=walkingRoute(partySub(),{Q:-159,R:69},[],12,true);
          const plan=marchPlan(rt,{abs:start});
          startSubJourney(-159,69,{abs:start,move:12,continuous:true});
          const j=state.journey,key=clockConfig().key,write=Storage.prototype.setItem;
          let rolls=0;
          GCCEncounters.check=()=>{rolls++;return {occurred:false,die:12,roll:7,successOn:1}};
          Storage.prototype.setItem=function(k,v){
            if(k===key)throw new DOMException('Full','QuotaExceededError');
            return write.call(this,k,v);
          };
          for(let n=0;n<6&&j.status==='active';n++)tickJourney();
          Storage.prototype.setItem=write;
          const paused=j.pauseReason,warning=j.clockError;
          continueJourney();
          for(let n=0;n<10&&j.status==='active';n++)tickJourney();
          return [paused,warning,rolls,GHClock.read(key).length,j.status,j.sub.endAbs===plan.arrival,plan.weatherDelay];
        }""")
        assert result[0]=='clock' and 'storage full' in result[1] and result[2:]==[1,1,'arrived',True,45],result
        return errs
    finally:await b.close()

@scenario
async def full_storage_march(p):
    """Fill Chromium localStorage after departure. Continue without pausing or rerolling."""
    b,pg,errs=await open_game(p)
    try:
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=walker',wait_until='domcontentloaded')
        await pg.evaluate('GHKnowledge.ready')
        data=await pg.evaluate("""async()=>{
          await GHTravelStorage.prepare();
          GHMapHost.setParty(54,49,'-160,70');
          scheduleTick=()=>{};
          const start=(570*364+30)*1440+480;
          let rolls=0;
          GCCEncounters.check=()=>{rolls++;return {occurred:false,die:12,roll:8,successOn:1}};
          startSubJourney(-159,69,{abs:start,move:12,continuous:true});
          const j=state.journey;
          tickJourney();
          const cache={'1,2':{name:'X'.repeat(300000)}};
          GCCSubhexStore.put('1,2',cache['1,2']);
          await GCCSubhexStore.flush();
          localStorage.setItem('gcc-subhex-overrides',JSON.stringify({...cache,'3,4':{name:'unsaved'}}));
          let count=0;
          for(let n=1048576;n>=1;n=Math.floor(n/2)){
            try{localStorage.setItem('filler','x'.repeat(count+n));count+=n;n*=2}
            catch(e){if(e.name!=='QuotaExceededError')throw e}
          }
          tickJourney();
          const reason=j.pauseReason;
          await GHTravelStorage.prepare();
          await new Promise(r=>setTimeout(r,20));
          for(let i=0;i<10&&j.status==='active';i++)tickJourney();
          const last=await GHTravelStorage.read(journeyKey('gh-journey-last'));
          return [reason,j.status,rolls,GHClock.read(clockConfig().key).length,
            JSON.parse(localStorage.getItem('gcc-subhex-overrides')),JSON.parse(last)?.status,
            GHMapHost.lastJourney()?.status,localStorage.getItem('filler').length===count];
        }""")
        assert data==[None,'arrived',1,1,{'3,4':{'name':'unsaved'}},'arrived','arrived',True],data
        return errs
    finally:await b.close()

@scenario
async def outdoor_weather_panel(p):
    b,pg,errs=await open_game(p)
    try:
        pg.set_default_timeout(16000)
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=weather',wait_until='domcontentloaded')
        await pg.evaluate("""()=>{
          localStorage.setItem(ADNDWhere.clockKey('weather'),JSON.stringify({year:570,doy:30,min:1035}));
          GHMapHost.setParty(54,49,'-171,67');
          document.body.classList.remove('gh-gm');
        }""")
        await pg.wait_for_function("document.querySelector('#gh-sky').innerText.includes('5:15 PM')")
        await pg.click('#gh-sky')
        assert not await pg.locator('#gh-forecast form').count()
        await pg.evaluate("document.body.classList.add('gh-gm')")
        await pg.click('#gh-forecast article summary')
        await pg.select_option('#gh-forecast select[name=kind]','fog-heavy')
        await pg.fill('#gh-forecast input[name=temp]','31')
        await pg.click('#gh-forecast button[type=submit]')
        assert 'Heavy fog' in await pg.inner_text('#gh-sky')
        assert '¼ speed' in await pg.inner_text('#gh-forecast')
        assert await pg.evaluate("localStorage.getItem('gcc-feed-weather')?.includes('Heavy fog')")
        await pg.click('#gh-forecast button[type=button]')
        assert 'GM weather' not in await pg.inner_text('#gh-forecast')
        return errs
    finally:await b.close()

@scenario
async def outdoor_scene_weather(p):
    b,pg,errs=await fresh(p,FIGHTER)
    try:
        await pg.wait_for_selector('#gh-sky',timeout=10000)
        await pg.click('#gh-sky')
        assert 'Kron Hills' in await pg.inner_text('#gh-forecast')
        await pg.evaluate("loadScene('moathouse')")
        await pg.wait_for_selector('#gh-sky',state='hidden',timeout=5000)
        return errs
    finally:await b.close()

@scenario
async def kris_movement(p):
    b,pg,errs=await open_game(p)
    await pg.goto('http://game.local/adnd-game.html?campaign=A',wait_until='domcontentloaded')
    await pg.evaluate(MK,dict(FIGHTER,name='Kris'))
    await pg.evaluate("enterWorld('add_test_f')")
    try:
        await pg.wait_for_function('!!window.GraycloakOSRIC3')
        result=await pg.evaluate("""()=>{
          const armor={name:'Plate Mail +3',_id:'plate',notes:'armor',weight:450,worn:true,qty:1};
          Object.assign(CUR,{str:19,weight:185,moveBase:12,items:[armor],weapons:[],armorWorn:armor.name,wealthGP:0});
          const check=()=>{const l=loadInfo();return [l.w,l.move,l.cap,l.th.normal]};
          const values=[check()];
          armor.weight=225;values.push(check());armor.weight=450;
          armor.worn=false;CUR.armorWorn='';values.push(check());
          armor.worn=true;armor.name=CUR.armorWorn='Chain Mail';armor.weight=300;values.push(check());
          armor.magic=true;values.push(check());
          localStorage.setItem(armourRuleKey(),'osric');values.push(check());
          localStorage.removeItem(armourRuleKey());
          armor.name=CUR.armorWorn='Plate Mail +3';armor.weight=450;
          addMount('hippogriff');saveRet();
          ADNDRiding.write(CUR._id,RET.mounts[0].id);
          saveChar(CUR);charWin('sheet');
          return values;
        }""")
        assert result==[[225,9,9,3000],[225,9,9,3000],[450,12,None,3000],[300,9,9,3000],[150,12,12,3000],[0,12,12,3000]],result
        assert await pg.inner_text('[data-move-box] .cw-v')=='18″',await pg.inner_text('[data-move-box]')
        assert await pg.evaluate('moveRate()')==9
        await pg.click('[data-move-box]')
        assert '22.5 lb worn' in await pg.inner_text('[data-ride-panel]')
        await pg.evaluate("""()=>{charWin('inv');const list=allChars();list[0]._footPace=6;list[0]._load=450;GCC.save(GCC.KEYS.add1eChars,list)}""")
        assert 'Movement and armour' in await pg.inner_text('.cw-pack')
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
        await pg.wait_for_function('window.GCC_ACTIVE_PC?._footPace===9',timeout=16000)
        assert await pg.evaluate('[partyMoveRate(),GHTravel.current().gear]')==[18,22.5]
        await pg.evaluate("GHTravel.choose('')")
        assert await pg.evaluate('partyMoveRate()')==9
        return errs
    finally:await b.close()

@scenario
async def unpack_kris_bag(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Kris'))
    try:
        pg.set_default_timeout(8000)
        await pg.evaluate("""()=>{
          CUR.items.push({_id:'pack',name:'Backpack',weight:20,cap:40},
            {_id:'magicbag',name:'Bag of Holding (Type I)',magic:true,weight:150,in:'pack',value:123},
            {_id:'gem',name:'Stone',weight:80,in:'magicbag'},
            {_id:'potion',name:'Potion of Longevity',weight:20,in:'pack'});
          saveChar(CUR);charWin('inv');
        }""")
        await pg.click('[data-menu=magicbag]')
        await pg.get_by_text('Remove from container',exact=True).click()
        assert await pg.evaluate("""()=>{const r=rowById(CUR,'magicbag');return [r.in,r.cap,r.fixW,r.value,rowById(CUR,'gem').in,fullW(CUR,r)]}""")==[None,250,15,123,'magicbag',150]
        await pg.drag_and_drop('[data-gid=potion]','[data-drop=loose][data-top]')
        assert not await pg.evaluate("rowById(CUR,'potion').in")
        await pg.evaluate("moveRow(CUR,rowById(CUR,'magicbag'),rowById(CUR,'pack'));charWin('inv')")
        await pg.drag_and_drop('[data-gid=magicbag]','[data-drop=loose][data-top]')
        assert not await pg.evaluate("allChars()[0].items.find(r=>r._id==='magicbag').in")
        return errs
    finally:await b.close()

@scenario
async def kris_cargo(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Kris'))
    try:
        pg.set_default_timeout(6000)
        await pg.evaluate("""()=>{
          localStorage.setItem(GM_KEY,'1');addMount('hippogriff');
          RET.members.push({kind:'henchman',id:'hz',name:'Hal',classes:['fighter'],ch:{characterName:'Hal',characterClass:'Fighter',level:'4',str:17,items:[],weapons:[]}});
          saveRet();
          CUR.items.push({_id:'q',name:'Quiver (12 arrows)',qty:1,weight:0},
            {_id:'arr',in:'q',name:'Arrows',qty:12,weight:1},
            {_id:'stone',name:'Stone',qty:1,weight:1404});
          saveChar(CUR);charWin('inv');
        }""")
        await pg.click('[data-item=q]')
        assert 'Ammunition' in await pg.inner_text('.gear-inspect')
        await pg.click('.gear-inspect button')
        await pg.click('[data-menu=q]')
        await pg.locator('.cw-menu').get_by_text('Edit',exact=True).click()
        await pg.fill('#iw-name','Kris quiver')
        await pg.fill('#iw-ammo','24')
        await pg.click('#iw-save')
        assert await pg.evaluate("""()=>{
          const q=rowById(CUR,'q'),ar={name:'Arrows',qty:12};
          return !canPack(CUR,ar,q)&&!!canPack(CUR,{...ar,qty:13},q)&&!!canPack(CUR,{name:'Stone'},q)
        }""")
        await pg.click('[data-menu=stone]')
        await pg.get_by_text('Load on Hippogriff',exact=True).first.click()
        assert '140.4' in await pg.inner_text('button[data-drop^="h:mt"]')
        await pg.drag_and_drop('[data-gid=q]','[data-who=hz]')
        assert await pg.evaluate("holdW('hz')===12 && ammoCount('arrow')===60")
        await pg.evaluate("""()=>ADNDWhere.setWorld(CUR._id,54,49,'N4-96','A','-158,68')""")
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
        pg.set_default_timeout(25000)
        await pg.click('[data-page=actors]')
        await pg.click('[data-owner=add_test_f][data-member=""]')
        await pg.click('[data-cwtab=inv]')
        await pg.click('button[data-who=hz]')
        await pg.wait_for_selector('[data-menu=q]')
        assert 'Kris quiver' in await pg.inner_text('[data-gid=q]')
        assert '12 of 24' in await pg.inner_text('[data-gid=q]')
        await pg.locator('[data-item=q]').last.click()
        assert '12 / 24' in await pg.inner_text('.gear-inspect')
        await pg.click('.gear-inspect button')
        await pg.locator('[data-menu=q]').last.click()
        await pg.locator('.cw-menu').get_by_text('Load on Hippogriff',exact=True).click()
        await pg.locator('button[data-who^=mt]').last.click()
        await pg.wait_for_selector('[data-menu=stone]')
        assert '141.6' in await pg.locator('button[data-who^=mt]').last.inner_text()
        return errs
    finally: await b.close()

@scenario
async def cargo_guards(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Kris'))
    try:
        await pg.evaluate(MK,dict(FIGHTER,name='Val',tag='v'))
        checks=await pg.evaluate("""()=>{
          addMount('hippogriff');saveRet();
          const id=RET.mounts[0].id,pack={_id:'case',name:'Box',weight:50,cap:100},
            gem={_id:'gem',name:'Quartz',weight:7,in:'case'},big={_id:'big',name:'Boulder',weight:8100};
          CUR.items.push(pack,gem,big);saveChar(CUR);charWin('inv');
          const target=win.querySelector('[data-who="'+id+'"]'),dt=new DataTransfer();
          dt.setData('application/x-gcc-gear',JSON.stringify({pc:'add_test_v',ids:['case']}));
          target.dispatchEvent(new DragEvent('drop',{dataTransfer:dt}));
          return [!pack.away,giveTo([big],id),giveTo([gem,pack],id),holdW(id),gem.in,
            takeBack([pack]),holdW(id),!pack.away,gem.in,lbText(1403.999999)];
        }""")
        assert checks==[True,0,1,57,'case',1,0,True,'case','140.4'],checks
        return errs
    finally: await b.close()

@scenario
async def actor_inventory_migration(p):
    import json
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Kris'))
    try:
        pg.set_default_timeout(12000)
        await pg.evaluate("""()=>{
          localStorage.setItem(GM_KEY,'1');addMount('hippogriff');
          RET.members.push({kind:'henchman',id:'hz',name:'Hal',classes:['fighter'],ch:{characterName:'Hal',characterClass:'Fighter',level:'4',str:17,items:[{name:'Dagger',weight:10}],weapons:[]}});
          saveRet();
          CUR.items.push({_id:'bag',name:'Bag of Holding I',magic:true,cap:250,fixW:15,weight:150},
            {_id:'pouch',name:'Small pouch',in:'bag',weight:1,coins:{gp:10}},
            {_id:'stone',name:'Stone',weight:1404,in:'pouch'});
          giveTo([rowById(CUR,'bag')],RET.mounts[0].id);charWin('inv');
        }""")
        await pg.click('#gr-review')
        assert await pg.is_disabled('dialog button:text("Convert inventories")'),await pg.inner_text('dialog')
        async with pg.expect_download() as info:
            await pg.click('dialog button:text("Download backup")')
        backup=json.loads((await (await info.value).path()).read_text())
        assert 'actorInventories' not in backup['character']
        await pg.click('dialog button:text("Convert inventories")')
        assert await pg.locator('[data-menu=bag]').count()==0
        assert await pg.evaluate("""()=>{
          const saved=allChars()[0],mount=saved.actorInventories.actors.find(a=>a.kind==='mount');
          return !saved.items.some(x=>x._id==='bag')&&mount.items.length===3&&!mount.items[0].away&&mount.items[1].coins.gp===10;
        }""")
        await pg.evaluate("""()=>ADNDWhere.setWorld(CUR._id,54,49,'N4-96','A','-158,68')""")
        pg.set_default_timeout(30000)
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
        await pg.click('[data-page=actors]')
        await pg.click('[data-owner=add_test_f][data-member=""]')
        await pg.click('[data-cwtab=inv]')
        await pg.click('button[data-who^=mt]')
        await pg.click('[data-menu=bag]')
        await pg.locator('.cw-menu').get_by_text('Give to Hal',exact=True).click()
        assert await pg.evaluate("""()=>{
          const pc=GCC.load(GCC.KEYS.add1eChars)[0],a=pc.actorInventories.actors;
          return a.find(x=>x.id==='hz').items.length===3&&a.find(x=>x.kind==='mount').items.length===0;
        }""")
        await pg.evaluate("""()=>ADNDWhere.setScene('add_test_f','hommlet',null,'A')""")
        await pg.goto('http://game.local/adnd-game.html?campaign=A',wait_until='domcontentloaded')
        await pg.evaluate("enterWorld('add_test_f')")
        assert await pg.evaluate("""()=>{
          const before=holdW('hz'),bag=rowById(CUR,'bag');
          takeBack([bag]);
          const pc=allChars()[0];
          return before===150&&holdW('hz')===0&&pc.items.find(x=>x._id==='pouch').coins.gp===10&&
            pc.items.find(x=>x._id==='stone').in==='pouch'&&pc.actorInventories.actors.every(a=>!a.items.length)&&
            RET.members.find(m=>m.id==='hz').ch.items[0].name==='Dagger';
        }""")
        return errs
    finally: await b.close()

@scenario
async def actor_sheet_transfers(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Kris'))
    try:
        await pg.set_viewport_size({'width':2200,'height':1250})
        pg.set_default_timeout(8000)
        await pg.evaluate(MK,dict(FIGHTER,name='Val',tag='v'))
        await pg.evaluate("""()=>{
          localStorage.setItem(GM_KEY,'1');addMount('hippogriff');saveRet();
          const mid=RET.mounts[0].id;
          CUR.items.push({_id:'cargo',name:'Stone',qty:1,weight:104},
            {_id:'heavy',name:'Boulder',qty:1,weight:990},
            {_id:'box',name:'Saddlebags',weight:40,cap:15,away:{hold:mid,sc:null,name:'Hippogriff'}},
            {_id:'gift',name:'Lucky charm',qty:5,weight:10});
          CUR.inventoryVersion=1;CUR.wealthGP=50;saveChar(CUR);savePos();
          const val=allChars().find(c=>c._id==='add_test_v');
          val.items.push({_id:'gift',name:'Old charm',qty:1,weight:1});saveChar(val);
          ADNDWhere.setScene(val._id,SC,{fx:tok.x/100,fy:tok.y/100,level:LV});
          charWin('inv');
        }""")
        await pg.click('button[data-who^=mt]')
        await pg.wait_for_selector('[data-gid=box]')
        await pg.evaluate("""()=>{for(const [k,f] of ActorWindows.frames)f.el.style.setProperty('--ax',k==='live'?'5px':'1050px')}""")
        await pg.drag_and_drop('[data-gid=cargo]','[data-gid=box]')
        assert await pg.evaluate("rowById(CUR,'cargo').in==='box'"),await pg.evaluate(TOAST)
        await pg.drag_and_drop('[data-gid=heavy]','[data-gid=box]')
        assert not await pg.evaluate("rowById(CUR,'heavy').in")
        await pg.drag_and_drop('[data-denom=gp]','[data-gid=box]')
        await pg.fill('.gcc-dlg-overlay textarea','20')
        await pg.locator('.gcc-dlg-btn').filter(has_text='Transfer').click()
        assert await pg.evaluate("CUR.wealthGP===30 && rowById(CUR,'box').coins?.gp===20"),await pg.evaluate(TOAST)
        await pg.click('[data-menu=gift]')
        await pg.get_by_text('Transfer…',exact=True).click()
        await pg.select_option('dialog select[aria-label=Recipient]',label='Val')
        await pg.fill('dialog input[aria-label=Quantity]','2')
        await pg.click('dialog button:text-is("Transfer")')
        assert await pg.evaluate("""()=>{
          const val=allChars().find(c=>c._id==='add_test_v');
          return rowById(CUR,'gift').qty===3&&val.items.find(x=>x.name==='Lucky charm')?.qty===2&&val.items.find(x=>x._id==='gift').name==='Old charm';
        }"""),await pg.evaluate(TOAST)
        await pg.evaluate("""()=>{
          openTravelActor('add_test_v','','inv');
          ActorWindows.frames.get('add_test_v/').el.style.setProperty('--ax','1050px');
        }""")
        src='#win.actor-frame [data-gid=gift]'
        dst='[data-actor-window="add_test_v/"] [data-drop=loose][data-top]'
        await pg.evaluate("ADNDWhere.setScene('add_test_v','moathouse',{fx:0,fy:0})")
        await pg.drag_and_drop(src,dst)
        assert await pg.evaluate("rowById(CUR,'gift').qty===3")
        await pg.evaluate("""()=>{
          ADNDWhere.setScene('add_test_v',SC,{fx:tok.x/100,fy:tok.y/100,level:LV});
          window.realWrite=Storage.prototype.setItem;
          Storage.prototype.setItem=function(k,v){if(k===CHARS_KEY)throw Error('quota');return realWrite.call(this,k,v)};
        }""")
        await pg.drag_and_drop(src,dst)
        assert await pg.evaluate("rowById(CUR,'gift').qty===3 && allChars().find(c=>c._id==='add_test_v').items.filter(x=>x.name==='Lucky charm').length===1")
        await pg.evaluate("()=>{Storage.prototype.setItem=realWrite}")
        await pg.drag_and_drop(src,dst)
        assert await pg.evaluate("""()=>{
          const val=allChars().find(c=>c._id==='add_test_v');
          return !rowById(CUR,'gift')&&val.items.filter(x=>x.name==='Lucky charm').reduce((n,x)=>n+x.qty,0)===5&&
            val.items.find(x=>x._id==='gift').name==='Old charm'&&new Set(val.items.map(x=>x._id)).size===val.items.length;
        }"""),await pg.evaluate(TOAST)
        return errs
    finally: await b.close()

@scenario
async def hench_travel_mount(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Kris'))
    try:
        pg.set_default_timeout(16000)
        await pg.evaluate("""()=>{
          CUR.weight=140;
          CUR.items.push({_id:'rock',name:'Heavy stone',weight:750,qty:1});
          const ch={...CUR,_id:'mel',characterName:'Melos',moveBase:'6',weight:280,items:[],weapons:[],wealthGP:0};
          RET.members.push({id:'mel',kind:'henchman',name:'Melos',classes:['fighter'],ch,hp:30,hpMax:30});
          addMount('hippogriff');addMount('palfrey');
          RET.mounts[0].id='hip';RET.mounts[1].id='pony';RET.mounts[1].name='Star';
          saveRet();saveChar(CUR);ADNDRiding.write(CUR._id,'hip');openTravelActor(CUR._id,'mel','sheet');
        }""")
        assert '6″' in await pg.inner_text('[data-move-box]')
        await pg.click('[data-move-box]')
        assert await pg.is_disabled('[data-travel-choice=hip]')
        await pg.click('[data-travel-choice=pony]')
        assert 'Star' in await pg.inner_text('[data-move-box]')
        assert await pg.evaluate("partyCardOf(CUR).followers[0].move===24 && aStat(RET.members[0]).move===60")
        await pg.click('.win-x')
        await pg.evaluate("charWin('inv')")
        await pg.drag_and_drop('[data-gid=rock]','[data-who=pony]')
        assert await pg.evaluate("!rowById(CUR,'rock').away && holdW('pony')===0")
        assert 'Star' in await pg.evaluate(TOAST)
        await pg.evaluate("ADNDWhere.setWorld(CUR._id,54,49,'N4-96',null,'-158,68')")
        await pg.goto('http://game.local/greyhawk-map.html?pc=add_test_f',wait_until='domcontentloaded')
        await pg.wait_for_function("GHTravel.card()?.followers?.length===3")
        assert await pg.evaluate("partyMoveRate()===18 && GHTravel.card().followers[0].move===24")
        await pg.evaluate("openTravelActor('add_test_f','mel','sheet')")
        await pg.click('[data-move-box]')
        await pg.click('[data-travel-choice=""]')
        assert await pg.evaluate("partyMoveRate()===6 && GHTravel.pace().who.includes('Melos')")
        return errs
    finally: await b.close()

@scenario
async def service_links(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Kris'))
    try:
        pg.set_default_timeout(7000)
        await pg.evaluate("""()=>{
          localStorage.setItem(GM_KEY,'1');
          const roster=['add_test_f','val','mel'].map((_id,i)=>({_id,name:['Kris','Val','Melos'][i],role:i===2?'npc':'pc'}));
          sj('gcc-campaigns',[{id:'A',system:'add1e',characters:roster}]);
          sj(CHARS_KEY,[CUR,{_id:'val',items:[]},{_id:'mel',characterName:'Melos',hpCurrent:23,items:[{_id:'bow'}]}]);
          charWin('sheet');
          window.manage=(actor,owner)=>ADNDRelationships.open({cp:'A',actor,owner,done:()=>{}});
        }""")
        assert await pg.inner_text('[data-service]')=='Assign henchman'
        await pg.evaluate("manage('mel','')")
        await pg.select_option('dialog [aria-label=Serves]','add_test_f')
        await pg.click('dialog button:text-is("Assign")')
        await pg.evaluate("""()=>{
          const r=lj(retKey(CUR)),pcs=allChars();
          r.members[0].ch.hpCurrent=13;
          r.mounts=[{id:'hip'},{id:'pony',ownerId:'mel'}];
          if(ADNDRelationships.ownedMounts(r,CUR._id,'mel')[0].id!=='pony')throw Error('ownership');
          sj(retKey(CUR),r);
          pcs[0].actorInventories={version:1,actors:[{id:'mel',kind:'member',items:[{_id:'bag'},{_id:'gem',in:'bag'}]}]};
          sj(CHARS_KEY,pcs);
          localStorage.setItem('gcc-ride-member-mel:A:add_test_f','hip');
          manage('mel','');
        }""")
        await pg.select_option('dialog [aria-label=Serves]','val')
        await pg.click('dialog button:text-is("Reassign")')
        assert 'pony' in await pg.inner_text('dialog [role=alert]')
        await pg.click('dialog button:text-is("Cancel")')
        await pg.evaluate("""()=>{
          const r=lj(retKey(CUR));
          if(r.members[0].id!=='mel'||r.mounts[1].ownerId!=='mel')throw Error('Blocked transfer changed ownership');
          r.mounts[1].ownerId=CUR._id;
          sj(retKey(CUR),r);manage('mel','');
        }""")
        await pg.select_option('dialog [aria-label=Serves]','val')
        await pg.click('dialog button:text-is("Reassign")')
        assert await pg.evaluate("""()=>!lj(retKey(CUR)).members.length&&lj(retKey(CUR)).mounts.length===2&&
          !localStorage.getItem('gcc-ride-member-mel:A:add_test_f')&&allChars()[0].items.some(x=>x.in==='bag')&&
          lj('gcc-retinue-val').members[0].ch.hpCurrent===13""")
        await pg.evaluate("manage('mel','val')")
        await pg.select_option('dialog [aria-label=Serves]','')
        await pg.click('dialog button:text-is("Release")')
        assert await pg.evaluate("""()=>!lj('gcc-retinue-val').members.length&&!lj('gcc-campaigns')[0].characters[2].henchman&&
          allChars()[2].hpCurrent===13&&allChars()[2].items[0]._id==='bow'""")
        await pg.evaluate("""()=>{manage('mel','');const set=Storage.prototype.setItem;
          Storage.prototype.setItem=function(k,v){if(k===CHARS_KEY)throw Error('Quota');return set.call(this,k,v)}}""")
        await pg.click('dialog button:text-is("Assign")')
        assert 'Quota' in await pg.inner_text('dialog [role=alert]')
        assert await pg.evaluate("!lj('gcc-campaigns')[0].characters[2].henchman&&!lj(retKey(CUR)).members.length")
        return errs
    finally:
        await b.close()

@scenario
async def release_recruit(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Kris'))
    try:
        pg.set_default_timeout(8000)
        await pg.evaluate("""()=>{
          localStorage.setItem(GM_KEY,'1');
          const ch={...CUR,_id:'mel',characterName:'Melos',items:[],hpCurrent:14};
          RET.members.push({id:'mel',kind:'henchman',ch,classes:['fighter'],name:'Melos'});
          saveRet();openTravelActor(CUR._id,'mel','sheet');
        }""")
        await pg.click('[data-cwtab=service]')
        await pg.click('[data-duty=assign]')
        await pg.select_option('dialog [aria-label=Serves]','')
        async with pg.expect_navigation(wait_until='domcontentloaded'):
            await pg.click('dialog button:text-is("Release")')
        assert await pg.evaluate("""()=>!JSON.parse(localStorage['gcc-retinue-add_test_f']).members.length&&
          JSON.parse(localStorage['gcc-add1e-chars']).find(c=>c._id==='mel').hpCurrent===14""")
        return errs
    finally:
        await b.close()

@scenario
async def company_tabs(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Kris'))
    try:
        pg.set_default_timeout(5000)
        await pg.evaluate("""()=>{
          localStorage.setItem(GM_KEY,'1');
          const ch={...CUR,_id:'mel',characterName:'Melos',moveBase:'6',weight:140,items:[],weapons:[]};
          RET.members.push({id:'mel',kind:'henchman',name:'Melos',classes:['fighter'],ch});
          addMount('hippogriff');addMount('palfrey');
          Object.assign(RET.mounts[0],{id:'hip',name:'Storm'});delete RET.mounts[0].ownerId;
          Object.assign(RET.mounts[1],{id:'pony',name:'Star',ownerId:'mel'});
          saveRet();saveChar(CUR);ADNDRiding.write(CUR._id,'hip','mel');charWin('henchmen');
        }""")
        assert 'Riding Storm' in await pg.inner_text('[data-company=henchmen]')
        await pg.click('[data-cwtab=mounts]')
        owned=await pg.inner_text('[data-company=mounts]')
        assert 'Storm' in owned and 'Star' not in owned and 'Ridden by Melos' in owned
        assert not await pg.locator('[data-company] button:text-is("Ride")').count()
        await pg.click('[data-cwtab=henchmen]')
        await pg.click('[data-company] button:text-is("Sheet")')
        await pg.click('[data-move-box]')
        await pg.click('[data-travel-choice=""]')
        assert 'On foot' in await pg.inner_text('[data-company=henchmen]')
        await pg.locator('[data-cwtab=mounts]').last.click()
        own=await pg.inner_text('[data-company=mounts]')
        assert 'Star' in own and 'Storm' not in own
        await pg.click('[data-company=mounts] button:text-is("Ride")')
        assert await pg.evaluate("ADNDRiding.read(CUR._id,'mel')==='pony'")
        await pg.click('[data-company=mounts] button:text-is("Dismount")')
        assert await pg.evaluate("!ADNDRiding.read(CUR._id,'mel')")
        await pg.evaluate("openTravelActor(CUR._id,'pony','sheet')")
        await pg.locator('[data-company=mounts] button:text-is("Gear")').evaluate('b=>b.click()')
        assert await pg.locator('[data-cwtab=inv].on').count()
        return errs
    finally:
        await b.close()

@scenario
async def compact_gear(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Kris'))
    try:
        pg.set_default_timeout(7500)
        await pg.evaluate("""()=>{
          localStorage.setItem(GM_KEY,'1');
          CUR.weight=140;addMount('hippogriff');RET.mounts[0].id='hip';saveRet();
          ADNDRiding.write(CUR._id,'hip');
          CUR.items.push({_id:'bag',name:'Backpack',weight:20,cap:40},
            {_id:'pouch',name:'Small pouch',in:'bag',cap:5,weight:5},
            {_id:'flint',name:'Flint',weight:2,in:'pouch'},
            {_id:'case',name:'Large sack',weight:10,cap:50},
            {_id:'ring',name:'Silver ring',weight:1},{_id:'key',name:'Brass key',weight:2});
          saveChar(CUR);charWin('inv');
        }""")
        assert 'Travel' in await pg.inner_text('.gear-load')
        await pg.click('#gr-foldall')
        assert await pg.inner_text('#gr-foldall')=='Expand all'
        await pg.check('[data-tick=ring]')
        await pg.fill('#gr-find','Flint')
        assert not await pg.locator('#gr-transfer,[data-tickall]').count()
        assert await pg.locator('[data-gid=flint]').count()==1
        assert not await pg.locator('[data-gid=case]').count()
        await pg.fill('#gr-find','')
        assert not await pg.locator('[data-gid=flint]').count()
        await pg.click('#gr-foldall')
        await pg.check('[data-tick=key]')
        await pg.check('[data-tick=ring]')
        await pg.click('#gr-transfer')
        await pg.click('dialog button:text-is("Transfer")')
        assert 'different recipient' in await pg.inner_text('dialog')
        assert 'Backpack / Small pouch' in await pg.inner_text('dialog [aria-label=Container]')
        await pg.select_option('dialog [aria-label=Recipient]',label='Kris · Hippogriff')
        await pg.click('dialog button:text-is("Transfer")')
        assert await pg.evaluate("holdW('hip')===3"),await pg.evaluate(TOAST)
        assert not await pg.locator('[data-gid=key]').count()
        await pg.click('[data-who=hip]')
        assert 'Rider and gear' in await pg.locator('.gear-load').last.inner_text()
        assert await pg.locator('[data-gid=key]').count()==1
        return errs
    finally:
        await b.close()

@scenario
async def hench_full_sheet(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Kris'))
    try:
        pg.set_default_timeout(6000)
        await pg.evaluate("""()=>{
          localStorage.setItem(GM_KEY,'1');
          const ch={_id:'mel',characterName:'Melos',characterClass:'Fighter',level:'4',race:'human',
            str:10,dex:11,int:11,wis:9,con:10,cha:11,hpMax:36,hpCurrent:31,ac:0,savePPD:8,
            weapons:[{name:'Dagger'},{name:'Short Bow'}],items:[{name:'Arrows',weight:1,qty:9}],
            xpFighter:9000,levelLog:[]};
          RET.members.push({id:'mel',name:'Melos',kind:'henchman',classes:['fighter'],ch});
          saveRet();saveChar(CUR);window.pcBefore=JSON.stringify(CUR);
          openTravelActor(CUR._id,'mel','sheet');
        }""")
        body=await pg.inner_text('[data-hench-sheet]')
        assert all(x in body for x in ['31','36','Short Bow','SAVING THROWS','Kris']),body
        assert (await pg.locator('[data-hench-sheet] .cw-box .cw-v').nth(1).inner_text()).strip()=='0'
        await pg.click('[data-h-wield="1"]')
        assert await pg.evaluate("lj(retKey(CUR)).members[0].ch.wieldIdx===1")
        await pg.click('[data-cwtab=inv]')
        await pg.click('[data-h-menu="0"]')
        await pg.locator('.cw-menu').get_by_text('Edit',exact=True).click()
        await pg.fill('#iw-qty','17')
        await pg.click('#iw-save')
        assert await pg.evaluate('lj(retKey(CUR)).members[0].ch.items[0].qty===17')
        await pg.click('[data-h-edit="-1"]')
        await pg.select_option('#iw-catalog',label='Armour · Chain Mail')
        await pg.click('#iw-save')
        await pg.click('[data-h-state="1"]')
        await pg.locator('.cw-menu').get_by_text('Equipped').click()
        assert await pg.evaluate("!!lj(retKey(CUR)).members[0].ch.armorWorn")
        await pg.click('[data-cwtab=level]')
        await pg.click('#wp-open')
        await pg.select_option('#wp-choice',label='Short Bow')
        await pg.click('#wp-add')
        await pg.select_option('[data-wp-rank="0"]','1')
        await pg.click('#wp-save')
        assert '3 / 5' in await pg.inner_text('.wp-budget')
        assert await pg.evaluate("lj(retKey(CUR)).members[0].ch.specWeapon==='Short Bow'&&JSON.stringify(CUR)===pcBefore")
        await pg.click('#lv-edit')
        await pg.fill('#lv-current','25')
        await pg.click('#lv-ok')
        assert await pg.evaluate("lj(retKey(CUR)).members[0].ch.hpCurrent===25&&JSON.stringify(CUR)===pcBefore")
        await pg.click('[data-classhp="0"]')
        await pg.fill('#cd-roll4','6')
        await pg.click('#cd-save')
        await pg.click('[data-classhp="0"]')
        assert await pg.input_value('#cd-roll4')=='6'
        await pg.fill('#cd-roll4','8')
        await pg.click('#cd-save')
        assert '27 / 38 HP' in await pg.inner_text('.adv-log summary')
        assert await pg.evaluate("JSON.parse(localStorage['gcc-retinue-add_test_f']).members[0].ch.levelLog[0].hp===8")
        assert await pg.evaluate('JSON.stringify(CUR)===pcBefore')
        await pg.evaluate("()=>ADNDWhere.setWorld(CUR._id,54,49,'N4-96','A','-158,68')")
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
        pg.set_default_timeout(18000)
        await pg.click('[data-page=actors]')
        await pg.click('[data-member=mel]')
        txt=await pg.inner_text('[data-hench-sheet]')
        assert '27' in txt and '17' in txt and 'Short Bow' in txt,txt
        await pg.click('[data-cwtab=level]')
        assert '3 / 5' in await pg.inner_text('.wp-budget')
        assert 'Short Bow' in await pg.inner_text('.adv-profs')
        assert '27 / 38 HP' in await pg.inner_text('.adv-log summary')
        assert not await pg.locator('.adv-slots').count()
        assert 'Fighter' in await pg.inner_text('.adv-class')
        await pg.click('[data-classhp="0"]')
        assert not await pg.locator('#cd-save').count()
        assert await pg.locator('.cd-panel tbody tr').last.locator('td').nth(2).inner_text()=='8'
        await pg.click('#cd-back')
        await pg.click('[data-cwtab=inv]')
        assert '17' in await pg.inner_text('[data-h-item="0"]')
        await pg.click('[data-h-state="1"]')
        await pg.locator('.cw-menu').get_by_text('○ Carried',exact=True).click()
        assert await pg.evaluate("!JSON.parse(localStorage['gcc-retinue-add_test_f']).members[0].ch.armorWorn")
        return errs
    finally:
        await b.close()

@scenario
async def hench_recruit_kit(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Kris'))
    try:
        pg.set_default_timeout(6500)
        await pg.evaluate("""()=>{
          const ch={_id:'recruit',characterName:'Hal',characterClass:'Fighter',race:'human',level:'2',hpMax:12,hpCurrent:12,str:16,dex:10};
          const m=R9.makeHenchman({ch,classes:['fighter'],level:2},nowAbs());
          RET.members.push(m);saveRet();saveChar(CUR);
          openTravelActor(CUR._id,m.id,'inv');
        }""")
        assert await pg.evaluate("""()=>{
          const ch=RET.members[0].ch;
          return ch.items.some(r=>r.notes==='armor'&&r.worn&&r.weight>0)&&
            ch.items.some(r=>r.notes==='shield'&&r.worn)&&
            ch.weapons.every(w=>ch.items.filter(r=>r.name===w.name).length===1)&&gearLb(RET.members[0])>=30
        }""")
        assert not await pg.locator('[data-h-edit]').count()
        await pg.evaluate("""()=>{window.originalSet=Storage.prototype.setItem;
          Storage.prototype.setItem=function(k,v){if(k===retKey(CUR))throw Error('Quota');return originalSet.call(this,k,v)}}""")
        await pg.locator('[data-h-state]').first.click()
        await pg.locator('.cw-menu').get_by_text('○ Carried',exact=True).click()
        assert await pg.evaluate("RET.members[0].ch.armorWorn&&lj(retKey(CUR)).members[0].ch.armorWorn")
        await pg.evaluate("()=>{Storage.prototype.setItem=originalSet}")
        await pg.locator('[data-h-state]').first.click()
        await pg.locator('.cw-menu').get_by_text('○ Carried',exact=True).click()
        assert await pg.evaluate("!RET.members[0].ch.armorWorn&&!lj(retKey(CUR)).members[0].ch.armorWorn")
        return errs
    finally:
        await b.close()

@scenario
async def mount_full_sheet(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Kris'))
    try:
        pg.set_default_timeout(8000)
        await pg.evaluate("""()=>{
          localStorage.setItem(GM_KEY,'1');
          CUR.weight=145;
          const ch={...CUR,_id:'mel',characterName:'Melos',weight:140,items:[],weapons:[],wealthGP:0};
          RET.members.push({id:'mel',kind:'henchman',name:'Melos',classes:['fighter'],ch});
          addMount('hippogriff');Object.assign(RET.mounts[0],{id:'hip',hp:18,hpMax:23});
          CUR.items.push({_id:'cargo',name:'Chest',weight:1404,qty:1,away:{hold:'hip',name:'Hippogriff'}});
          saveRet();saveChar(CUR);openTravelActor(CUR._id,'hip','sheet');
        }""")
        body=await pg.inner_text('[data-mount-sheet]')
        assert all(x in body for x in ['18″','36″','140.4 lb','1d10','Kris','Melos']),body
        await pg.click('[data-rider="1"]')
        assert await pg.evaluate("ADNDRiding.read(CUR._id,'mel')==='hip'&&!ADNDRiding.read(CUR._id)")
        assert await pg.is_disabled('[data-rider="0"]')
        await pg.click('[data-cwtab=level]')
        await pg.select_option('[data-mount-owner]','mel')
        await pg.fill('[data-mount-name]','Storm')
        await pg.fill('[data-mount-hp]','0')
        await pg.click('[data-mount-form] button')
        assert 'Dismount' in await pg.inner_text('[data-mount-form] [role=alert]')
        await pg.fill('[data-mount-hp]','13')
        await pg.fill('[data-mount-notes]','Kris’s saddle')
        await pg.click('[data-mount-form] button')
        assert await pg.evaluate("lj(retKey(CUR)).mounts[0].ownerId==='mel'&&ADNDRiding.read(CUR._id,'mel')==='hip'&&lj(retKey(CUR)).mounts[0].hp===13&&RET.mounts[0].name==='Storm'")
        await pg.evaluate("()=>ADNDWhere.setWorld(CUR._id,54,49,'N4-96','A','-158,68')")
        await pg.goto('http://game.local/greyhawk-map.html?pc=add_test_f',wait_until='domcontentloaded')
        pg.set_default_timeout(18000)
        await pg.click('[data-page=actors]')
        await pg.click('[data-member=hip]')
        body=await pg.inner_text('[data-mount-sheet]')
        await pg.click('[data-cwtab=level]')
        assert await pg.input_value('[data-mount-owner]')=='mel'
        await pg.select_option('[data-mount-owner]','add_test_f')
        await pg.click('[data-mount-form] button')
        assert await pg.evaluate("JSON.parse(localStorage.getItem('gcc-retinue-add_test_f')).mounts[0].ownerId==='add_test_f'")
        assert '13 / 23' in body and 'Kris’s saddle' in body and '140.4 lb' in body,body
        await pg.click('[data-rider="1"]')
        await pg.click('[data-rider="0"]')
        assert await pg.evaluate("!ADNDRiding.read('add_test_f','mel')&&ADNDRiding.read('add_test_f')==='hip'")
        await pg.click('[data-cwtab=inv]')
        assert 'Chest' in await pg.inner_text('.cw-pack')
        await pg.evaluate("()=>openTravelActor('add_test_f','mel','mounts')")
        await pg.click('[data-company=mounts] button:text-is("Assign mount")')
        await pg.click('[data-mount-editor] button[type=submit]')
        assert 'Storm' in await pg.inner_text('[data-company=mounts]')
        assert await pg.evaluate("""()=>JSON.parse(localStorage.getItem('gcc-retinue-add_test_f')).mounts[0].ownerId==='mel'
          &&ADNDRiding.read('add_test_f')==='hip'""")
        return errs
    finally:
        await b.close()

@scenario
async def item_compendium(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Kris'))
    try:
        pg.set_default_timeout(10000)
        await pg.evaluate("()=>{localStorage.setItem(GM_KEY,'1');saveChar(CUR)}")
        await pg.click('[data-page=items]')
        search=pg.locator('[aria-label="Search compendium"]')
        status=pg.locator('.book-tools small')
        await search.fill('backpack')
        await pg.locator('.book-row button').first.click()
        assert 'Gave' in await status.inner_text(),await status.inner_text()
        await pg.evaluate("()=>charWin('inv')")
        await search.fill('torch')
        backpack=await pg.evaluate("CUR.items.find(x=>x.name==='Backpack')._id")
        await pg.locator('.book-row').first.drag_to(pg.locator('[data-drop="'+backpack+'"]').first)
        assert await pg.evaluate("id=>CUR.items.some(x=>x.name==='Torch'&&x.in===id)",backpack),await status.inner_text()
        await search.fill('plate mail')
        await pg.locator('.book-row').first.drag_to(pg.locator('[data-drop="'+backpack+'"]').first)
        assert 'room' in await status.inner_text(),await status.inner_text()
        await pg.select_option('[aria-label="Magic bonus"]','2')
        await pg.locator('.book-row button').first.click()
        assert await pg.evaluate("CUR.items.some(x=>x.magic&&x.notes==='armor'&&x.name.endsWith(' +2')&&!x.worn)"),await status.inner_text()
        await pg.evaluate("()=>ADNDWhere.setWorld(CUR._id,54,49,'N4-96','A','-158,68')")
        await pg.goto('http://game.local/greyhawk-map.html?pc=add_test_f',wait_until='domcontentloaded')
        pg.set_default_timeout(22000)
        await pg.click('[data-page=items]')
        await search.fill('holding')
        await pg.locator('.book-row button').first.click()
        assert 'Gave' in await status.inner_text(),await status.inner_text()
        assert await pg.evaluate("JSON.parse(localStorage.getItem('gcc-add1e-chars')).find(x=>x._id==='add_test_f').items.some(x=>x.fixW===15&&x.cap===250)")
        await pg.evaluate("""()=>{
          const give=document.querySelector('.book-row button');
          localStorage.removeItem('gcc-adnd-gm');
          give.click();
          if(!document.querySelector('.book-tools small').textContent.includes('GM access'))throw Error('Permission not rechecked');
        }""")
        await search.fill('torch')
        assert not await pg.locator('.book-row button').count()
        return errs
    finally:
        await b.close()

@scenario
async def monster_compendium(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Kris'))
    try:
        pg.set_default_timeout(16000)
        await pg.evaluate("()=>{localStorage.setItem(GM_KEY,'1');path=[]}")
        assert await pg.evaluate("""()=>Object.entries(ADNDBestiary.B).every(([id,b])=>{
          if(!GCCMonsterBook.playable(b))return true;
          const m=ADNDRoad.statBlock(id);
          return m.source==='osric'&&m.attacks.length&&Number.isFinite(m.xp[0])&&Number.isFinite(m.xp[1]);
        })""")
        await pg.click('[data-page=monsters]')
        await pg.fill('[aria-label="Search monsters"]','orc')
        await pg.locator('.mb-row').get_by_text('Orc',exact=True).first.click()
        assert 'Armour class' in await pg.inner_text('.mb-list')
        await pg.select_option('[aria-label="Group size"]','2')
        pos=await pg.evaluate("""()=>{
          const r=cv.getBoundingClientRect();
          for(let i=2;i<=6;i++){
            const x=ci(tok.x)+i,y=ci(tok.y),[px,py]=w2s(cc(x),cc(y));
            if(px>10&&px<cv.width-20&&standable(x,y)&&!stepBlocked(x-1,y,x,y))
              return {x:px*r.width/cv.width,y:py*r.height/cv.height};
          }
        }""")
        assert pos,errs
        async def drop():
            await pg.locator('.mb-handle').drag_to(pg.locator('#cv'),target_position=pos)
        await drop()
        assert 'Placed 2' in await pg.inner_text('.mb-tools small'),(await pg.inner_text('.mb-tools small'),errs)
        await drop()
        assert 'unoccupied' in await pg.inner_text('.mb-tools small')
        await pg.click('.mb-tools button')
        assert await pg.evaluate("!ENC.groups.some(g=>g.placed)")
        await drop()
        result=await pg.evaluate("""async()=>{
          const g=ENC.groups.find(g=>g.placed),f=FOES.find(f=>f.gid===g.id);
          f.hp=1;saveFoes();await loadFoes();await loadFoes();
          const group=grp(g.id),members=FOES.filter(f=>f.gid===g.id);
          startCombat(group,members[0]);
          return [members.length,members[0].hp,CB.foes.filter(f=>f.gid===g.id).length]
        }""")
        assert result==[2,1,2],result
        await pg.evaluate("()=>{localStorage.removeItem(GM_KEY);ADNDWhere.setWorld(CUR._id,54,49,'N4-96','A','-158,68')}")
        await pg.goto('http://game.local/greyhawk-map.html?pc=add_test_f',wait_until='domcontentloaded')
        pg.set_default_timeout(30000)
        await pg.click('[data-page=monsters]')
        await pg.fill('[aria-label="Search monsters"]','orc')
        await pg.locator('.mb-row').get_by_text('Orc',exact=True).first.click()
        assert 'Armour class' not in await pg.inner_text('.mb-list')
        assert not await pg.locator('.mb-handle').count()
        return errs
    finally:
        await b.close()

@scenario
async def spell_views(p):
    b,pg,errs=await fresh(p,dict(caster('val','Magic-User',8),name='Val'))
    try:
        pg.set_default_timeout(12000)
        await pg.wait_for_function('()=>!!SPB')
        await pg.evaluate("""()=>{
          CUR._bookInit=true;CUR._bookPick={'magic-user':1};CUR.canPrepare=true;
          CUR.spells=[['Magic Missile',1,2,0],['Shield',1,1,0],['Sleep',1,1,1],['Read Magic',1,0,0],['Web',2,3,1],['Fireball',3,3,1],['Ice Storm',4,2,1]].map(([name,level,qty,cast])=>({name,level,qty,cast,memorized:qty>0,cls:'magic-user'}));
          charWin('spells');
        }""")
        text=await pg.inner_text('.sp-page')
        assert all(word in text for word in ['14″','Self','11″','1 seg','Level 4','3/4']),text
        assert await pg.locator('.sp-ready').all_text_contents()==['2/2','1/1','0/1']
        await pg.click('[data-spcard="0"]')
        assert '1d4' in await pg.inner_text('#sp-card')
        await pg.click('[data-spview=book]')
        assert 'Read Magic' in await pg.inner_text('.sp-page')
        await pg.fill('#sp-q','web')
        assert await pg.locator('[data-spcard]').count()==1
        await pg.fill('#sp-q','')
        await pg.click('#sp-manage')
        await pg.locator('[data-edit=Learn]').first.click()
        await pg.click('#sp-done')
        assert await pg.evaluate("CUR.canPrepare&&CUR.spells.length===8&&CUR.spells[2].cast===1")
        return errs
    finally:
        await b.close()

@scenario
async def two_hippogriffs(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Val'))
    try:
        pg.set_default_timeout(25000)
        await pg.evaluate("""()=>{
          const ch={...CUR,_id:'ous-sheet',characterName:'Ousseawin',moveBase:'9',weight:140,items:[],weapons:[]};
          RET.members.push({id:'ous',kind:'henchman',name:'Ousseawin',classes:['fighter'],ch,hp:30,hpMax:30});
          addMount('hippogriff');addMount('hippogriff');
          Object.assign(RET.mounts[0],{id:'one'});
          Object.assign(RET.mounts[1],{id:'two',ownerId:ch._id});
          saveRet();saveChar(CUR);
          ADNDWhere.setWorld(CUR._id,54,49,'N4-96','A','-158,68');
        }""")
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
        await pg.wait_for_function('()=>window.GCC_ACTIVE_PC?._travelRiders?.length===2')
        await pg.evaluate("""()=>{
          const dest={Q:-156,R:60},rt=walkingRoute(partySub(),dest,[],partyMoveRate(),true);
          clearSubhexDest();subhexDest={...dest,rt,via:[],preferRoads:true,continuous:true};drawSubhexDest();
        }""")
        sel=pg.locator('#reach-card [data-rider-id=ous]')
        assert await sel.input_value()=='two'
        assert await pg.evaluate("partyMoveRate()===18&&GHTravel.current().id==='one'")
        assert await sel.locator('[value=one]').evaluate('opt=>opt.disabled'),await sel.inner_html()
        await sel.select_option('')
        assert await pg.evaluate("partyMoveRate()===9&&subhexDest.rt.move===9")
        await pg.evaluate('GHBadge()')
        assert await pg.evaluate("partyMoveRate()===9")
        await sel.select_option('two')
        assert await pg.evaluate("partyMoveRate()===18&&subhexDest.rt.move===18")
        return errs
    finally:await b.close()

@scenario
async def hench_directory(p):
    """Assign an independent local NPC, reopen the PC, then release with gear intact."""
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Val'))
    try:
        pg.set_default_timeout(8000)
        await pg.evaluate("""()=>{
          localStorage.setItem(GM_KEY,'1');
          saveChar({...CUR,_id:'kris',characterName:'Kris',actorType:'pc'});
          saveChar({...CUR,_id:'ous',characterName:'Ousseawin',actorType:'npc',hpCurrent:17,
            items:[{_id:'bow',name:'Long Bow',qty:1,weight:3}]});
          charWin('henchmen');
        }""")
        await pg.click('[data-company] button:text-is("Assign henchman")')
        assert await pg.locator('dialog [aria-label=Actor] option').count()==1
        assert await pg.input_value('dialog [aria-label=Actor]')=='ous'
        assert await pg.input_value('dialog [aria-label=Serves]')=='add_test_f'
        async with pg.expect_navigation(wait_until='domcontentloaded'):
            await pg.click('dialog button:text-is("Assign")')
        await pg.evaluate("()=>enterWorld('add_test_f')")
        await pg.wait_for_timeout(1400)
        await pg.evaluate("()=>charWin('henchmen')")
        text=await pg.inner_text('[data-company=henchmen]')
        assert 'Ousseawin' in text and '17 /' in text,text
        await pg.click('[data-company] button:text-is("Reassign")')
        await pg.select_option('dialog [aria-label=Serves]','kris')
        await pg.click('dialog button:text-is("Cancel")')
        await pg.click('[data-company] button:text-is("Release")')
        async with pg.expect_navigation(wait_until='domcontentloaded'):
            await pg.click('dialog button:text-is("Release")')
        assert await pg.evaluate("""()=>{const ch=roster().find(c=>c._id==='ous');
          return ch.actorType==='npc'&&ch.items.some(r=>r._id==='bow')&&ch.hpCurrent===17}""")
        return errs
    finally:
        await b.close()

@scenario
async def mount_directory(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Val'))
    try:
        pg.set_default_timeout(6500)
        await pg.evaluate("""()=>{
          localStorage.setItem(GM_KEY,'1');
          const ch={...CUR,_id:'ous-sheet',characterName:'Ousseawin',weight:130,items:[],weapons:[]};
          RET.members.push({id:'ous',kind:'henchman',name:ch.characterName,classes:['fighter'],ch});
          const hip=addMount('hippogriff');Object.assign(hip,{id:'one',name:'Storm'});
          CUR.items.push({_id:'cargo',name:'Chest',weight:1404,qty:1,away:{hold:'one',name:'Storm'}});
          saveRet();saveChar(CUR);ADNDRiding.write(CUR._id,'one');charWin('mounts');
        }""")
        mount='[data-company=mounts]'
        dialog='[data-mount-editor]'
        save=dialog+' button[type=submit]'
        await pg.click(mount+' button:text-is("Change owner")')
        await pg.select_option(dialog+' select','ous')
        await pg.click(save)
        assert 'Storm' not in await pg.inner_text(mount)
        assert await pg.evaluate("""()=>ADNDRiding.read(CUR._id)==='one'&&lj(retKey(CUR)).mounts[0].ownerId==='ous'
            &&CUR.items.some(x=>x._id==='cargo'&&x.away.hold==='one')""")
        await pg.click(mount+' button:text-is("Assign mount")')
        await pg.click(save)
        assert 'Storm' in await pg.inner_text(mount)
        await pg.evaluate("()=>openTravelActor(CUR._id,'ous','mounts')")
        await pg.locator(mount+' button:text-is("New mount")').last.click()
        await pg.select_option(dialog+' select','hippogriff')
        await pg.fill(dialog+' input','Sky')
        await pg.click(save)
        assert await pg.evaluate("""()=>RET.mounts.length===2&&RET.mounts[1].ownerId==='ous'&&
           lj(retKey(CUR)).mounts[1].name==='Sky'&&ADNDRiding.read(CUR._id)==='one'&&!ADNDRiding.read(CUR._id,'ous')""")
        assert 'Sky' in await pg.locator(mount).last.inner_text()
        assert 'Sky' not in await pg.locator(mount).first.inner_text()
        await pg.locator(mount+' button:text-is("Ride")').last.click()
        assert await pg.evaluate("ADNDRiding.read(CUR._id,'ous')===RET.mounts[1].id")
        await pg.locator(mount+' button:text-is("Change owner")').last.click()
        await pg.evaluate("()=>{const r=lj(retKey(CUR));r.mounts[1].hp=99;sj(retKey(CUR),r)}")
        await pg.click(save)
        assert 'changed' in await pg.inner_text(dialog+' [role=alert]')
        assert await pg.evaluate("lj(retKey(CUR)).mounts[1].hp===99")
        return errs
    finally:
        await b.close()

@scenario
async def creature_actors(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Val'))
    try:
        pg.set_default_timeout(7000)
        await pg.evaluate("()=>{localStorage.setItem(GM_KEY,'1');path=[]}")
        await pg.click('[data-page=monsters]')
        await pg.fill('[aria-label="Search monsters"]','hippogriff')
        await pg.locator('.mb-row').first.click()
        await pg.click('[data-make-actor]')
        form=pg.locator('[data-creature-sheet]')
        await form.locator('[name=label]').fill('Storm')
        await form.locator('[name=max]').fill('21')
        await form.locator('[name=hp]').fill('14')
        await form.locator('textarea[name=notes]').fill('Val’s silver saddle')
        await form.locator('button').click()
        assert await pg.evaluate("GCCCreatures.list().length===1"),await form.inner_text()
        uid=await pg.evaluate("GCCCreatures.list()[0].id")
        await pg.locator('[data-actor-window^="independent"] .win-x').click()
        actor=pg.locator('[data-actor-id="creature:'+uid+'"]')
        await actor.click()
        assert await form.locator('textarea[name=notes]').input_value()=='Val’s silver saddle'
        await pg.locator('[data-actor-window^="independent"] .win-x').click()
        await pg.evaluate("()=>charWin('mounts')")
        await pg.click('[data-company] button:text-is("Assign mount")')
        save='[data-mount-editor] button[type=submit]'
        await pg.click(save)
        assert await pg.evaluate("""id=>!GCCCreatures.list().length&&RET.mounts[0].id===id&&
          RET.mounts[0].hp===14&&RET.mounts[0].notes==='Val’s silver saddle'""",uid)
        assert await actor.count()==1
        await pg.click('[data-company] button:text-is("Ride")')
        await pg.click('[data-company] button:text-is("Change owner")')
        await pg.select_option('[data-mount-editor] select','@independent')
        await pg.click(save)
        assert 'Dismount' in await pg.inner_text('[data-mount-editor] [role=alert]')
        await pg.click('[data-mount-editor] button:text-is("Cancel")')
        await pg.click('[data-company] button:text-is("Dismount")')
        await pg.click('[data-company] button:text-is("Change owner")')
        await pg.select_option('[data-mount-editor] select','@independent')
        await pg.evaluate("""()=>CUR.items.push({_id:'sack',weight:5,away:{hold:RET.mounts[0].id}})""")
        await pg.click(save)
        assert 'Unload' in await pg.inner_text('[data-mount-editor] [role=alert]')
        await pg.evaluate("()=>CUR.items.pop()")
        await pg.click(save)
        assert await pg.evaluate("id=>GCCCreatures.list()[0]?.id===id&&!RET.mounts.length",uid)
        await pg.evaluate("()=>ADNDWhere.setWorld(CUR._id,54,49,'N4-96',null,'-158,68')")
        await pg.goto('http://game.local/greyhawk-map.html?pc=add_test_f',wait_until='domcontentloaded')
        pg.set_default_timeout(20000)
        await pg.click('[data-page=actors]')
        await actor.click()
        assert await form.locator('[name=hp]').input_value()=='14'
        return errs
    finally:await b.close()

@scenario
async def creature_directory(p):
    b,pg,errs=await fresh(p,FIGHTER)
    try:
        pg.set_default_timeout(7000)
        await pg.evaluate("()=>{localStorage.setItem(GM_KEY,'0');path=[]}")
        await pg.click('[data-page=actors]')
        await pg.click('[data-dir=create]')
        assert not await pg.locator('.ad-dialog [value=creature]').count()
        await pg.click('.ad-dialog [data-close]')
        await pg.evaluate("()=>localStorage.setItem(GM_KEY,'1')")
        await pg.click('[data-dir=create]')
        await pg.select_option('.ad-dialog select','creature')
        await pg.click('.ad-dialog button:last-child')
        await pg.fill('[aria-label="Search monsters"]','ankheg')
        await pg.locator('.mb-row').first.click()
        await pg.click('[data-make-actor]')
        form=pg.locator('[data-creature-sheet]')
        await form.locator('[name=label]').fill('Burrower')
        await form.locator('button').click()
        assert await pg.evaluate("""()=>{const m=GCCCreatures.list()[0];return m.name==='Burrower'&&
            m.dice>=3&&m.dice<=8&&!m.type&&!RET.mounts.length}""")
        await form.locator('textarea[name=notes]').fill('Tunnel guard')
        await form.locator('button').click()
        assert await pg.evaluate("GCCCreatures.list().length===1&&GCCCreatures.list()[0].notes==='Tunnel guard'")
        await pg.evaluate("()=>localStorage.setItem(GM_KEY,'0')")
        await form.locator('button').click()
        assert 'access changed' in await form.inner_text()
        assert await pg.evaluate("GCCCreatures.list().length===0")
        return errs
    finally:await b.close()

@scenario
async def named_creature_combat(p):
    b,pg,errs=await fresh(p,FIGHTER)
    try:
        pg.set_default_timeout(9000)
        await pg.evaluate("""()=>{
          localStorage.setItem(GM_KEY,'1');path=[];
          GCCCreatures.write([{id:'named',bookId:'orc',name:'Gorak',hp:7,hpMax:8,notes:'Scout'}]);
          GCCSidebar.select('actors');
        }""")
        pos=await pg.evaluate("""()=>{
          const r=cv.getBoundingClientRect();
          for(let i=3;i<=6;i++){
            const x=ci(tok.x)+i,y=ci(tok.y),[px,py]=w2s(cc(x),cc(y));
            if(px>10&&px<cv.width-20&&standable(x,y)&&!stepBlocked(x-1,y,x,y))
              return {x:px*r.width/cv.width,y:py*r.height/cv.height};
          }
        }""")
        row=pg.locator('[data-actor-id="creature:named"]')
        await row.drag_to(pg.locator('#cv'),target_position=pos)
        assert await pg.evaluate("FOES.some(x=>x.actorId==='named')"),(errs,await pg.evaluate(TOAST))
        await row.drag_to(pg.locator('#cv'),target_position=pos)
        result=await pg.evaluate("""async()=>{
          localStorage.setItem(GM_KEY,'0');
          await loadFoes();await loadFoes();
          const fs=FOES.filter(x=>x.actorId==='named'),f=fs[0];
          startCombat(grp(f.gid),f);
          const result=[fs.length,f.name,f.hp,f.hpMax,CB.foes.includes(f)];
          f.hp=3;saveFoes();
          return result;
        }""")
        assert result==[1,'Gorak',7,8,True],(result,errs)
        assert await pg.evaluate("JSON.parse(localStorage.getItem(GCCCreatures.key()))[0].hp===3")
        paid=await pg.evaluate("""()=>{const f=FOES.find(x=>x.actorId);
          slay(f,'Gorak falls.');const first=payOvercome().xp,again=payOvercome().xp;
          endCombat();localStorage.setItem(GM_KEY,'1');return [first,again]}""")
        assert paid[0]>0 and paid[1]==0,paid
        await pg.reload(wait_until='domcontentloaded')
        await pg.wait_for_timeout(1700)
        await pg.evaluate("()=>enterWorld('add_test_f')")
        await pg.wait_for_function("()=>FOES.some(x=>x.actorId==='named')")
        assert await pg.evaluate("FOES.some(x=>x.actorId==='named'&&x.dead&&x.xpPaid&&x.hp===0)")
        await pg.click('[data-page=actors]')
        await row.click()
        await pg.click('[data-creature-sheet] button:text-is("Remove from scene")')
        assert await pg.evaluate("!FOES.some(x=>x.actorId)&&GCCCreatures.list()[0].notes==='Scout'&&!GCCCreatures.list()[0].placement")
        return errs
    finally:await b.close()

@scenario
async def sheet_services(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Val'))
    try:
        pg.set_default_timeout(7000)
        await pg.evaluate("()=>{localStorage.setItem(GM_KEY,'1');path=[]}")
        await pg.keyboard.press('k')
        await pg.click('[data-hiring] summary')
        await pg.click('[data-hire="porter:short"]')
        assert await pg.evaluate("party().some(x=>x.kind==='porter')")
        await pg.wait_for_selector('#rc-go')
        await pg.check('[data-rc=crier]')
        await pg.click('#rc-go')
        assert await pg.evaluate("RET.recruit.lastBy.crier!=null")
        await pg.evaluate("""()=>{
          party()[0].owedSp=5;saveRet();charWin('henchmen');
        }""")
        await pg.click('#pay-owed')
        assert await pg.evaluate("party()[0].owedSp===0")
        await pg.click('summary:text-is("Adjust follower HP · GM")')
        await pg.fill('[data-mhp]','7')
        await pg.click('#gm-mhpset')
        assert await pg.evaluate("party()[0].hp===7")
        await pg.evaluate("""()=>{
          CUR.levelReady='4';CUR.levelTrained='3';setPurse(CUR,ADNDPurse.normalize({gp:10000}));
          const ch={...CUR,_id:'nik',characterName:'Nikki',items:[],weapons:[],wealthGP:500};
          RET.members.push({id:'nik',kind:'henchman',name:'Nikki',classes:['fighter'],ch});
          saveRet();saveChar(CUR);charWin('henchmen');
        }""")
        await pg.click('[data-company] button:text-is("Training")')
        await pg.click('[data-train]')
        assert await pg.evaluate("party()[1].ch.levelTrained==='4'&&CUR.levelTrained==='3'&&CUR.wealthGP===6000")
        await pg.click('[data-actor-window$="/nik"] .win-x')
        await pg.evaluate("()=>charWin('level')")
        await pg.click('[data-train]')
        assert await pg.evaluate("CUR.levelTrained==='4'&&CUR.wealthGP===1500")
        await pg.evaluate("()=>{addMount('pony');charWin('mounts')}")
        await pg.click('[data-company] button:text-is("Turn loose")')
        await pg.click('[data-mount-editor] [type=submit]')
        assert await pg.evaluate("!RET.mounts.length&&!lj(retKey(CUR)).mounts.length")
        return errs
    finally: await b.close()

@scenario
async def flight_preview(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Val'))
    try:
        pg.set_default_timeout(8000)
        await pg.evaluate("""()=>{
          CUR.weight=130;
          const ch={...CUR,_id:'ous',characterName:'Ousseawin',items:[],weapons:[]};
          RET.members.push({id:'ous',kind:'henchman',name:'Ousseawin',classes:['fighter'],ch,hp:30,hpMax:30});
          addMount('hippogriff');addMount('hippogriff');
          RET.mounts[0].id='a';RET.mounts[1].id='b';RET.mounts[1].ownerId='ous';
          saveRet();saveChar(CUR);
          ADNDWhere.setWorld(CUR._id,54,49,'N4-96',null,'-158,68');
        }""")
        await pg.goto('http://game.local/greyhawk-map.html?pc=add_test_f',wait_until='domcontentloaded')
        await pg.wait_for_function("GHTravel.card()?.followers?.length===3")
        await pg.evaluate("""()=>{
          const dest={Q:-156,R:60},rt=walkingRoute(partySub(),dest,[],partyMoveRate(),true);
          clearSubhexDest();subhexDest={...dest,rt,via:[],preferRoads:true,continuous:true};drawSubhexDest();
        }""")
        await pg.click('[data-travel-mode=fly]')
        txt=await pg.inner_text('#reach-card')
        assert '12 mph' in txt and 'Ousseawin' in txt,txt
        assert not await pg.locator('[data-follow-roads]').count()
        assert await pg.is_enabled('[data-takeoff]')
        assert await pg.evaluate("""()=>{
          const {estimate,loadedFlight}=ADNDRiding;
          const trip=n=>estimate(GHTravel.card().flight,[{Q:0,R:0},{Q:n,R:0}],480);
          return trip(1).minutes===15&&trip(12).rest===0&&trip(20).arrival===840&&
            trip(36).nights===0&&trip(37).nights===1&&loadedFlight(36,500,500,800)===36&&
            loadedFlight(36,501,500,800)===18&&loadedFlight(36,801,500,800)===0;
        }""")
        await pg.select_option('[data-rider-id=ous]','')
        assert 'Ousseawin · Choose a mount' in await pg.inner_text('#reach-card')
        await pg.select_option('[data-rider-id=ous]','b')
        await pg.click('[data-travel-mode=ground]')
        assert await pg.is_checked('[data-follow-roads]') and await pg.is_enabled('.rc-go')
        assert await pg.evaluate("!state.journey && partyMoveRate()===18")
        await pg.click('[data-travel-mode=fly]')
        await pg.evaluate("()=>{window.airExpected=flightPlan(subhexDest,flightDeparture());window.airChecks=[];GHClock.check=(cfg,ev,ctx,activity)=>{airChecks.push(activity);return null}}")
        await pg.click('[data-takeoff]')
        result=await pg.evaluate("""()=>{
          const j=state.journey;
          if(!j?.sub?.flight)return document.querySelector('#reach-card').innerText;
          let n=0;
          while(j.status==='active'&&n++<60){clearTimeout(journeyTimer);tickJourney()}
          return [j.status,j.clockError||'',partySub().Q,partySub().R,j.cursor-airExpected.arrival,pcClockAbs()-airExpected.arrival,j.sub.crossings.length];
        }""")
        assert result==['arrived','',-156,60,0,0,0],result
        return errs
    finally: await b.close()

@scenario
async def service_orders(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Kris'))
    try:
        pg.set_default_timeout(5000)
        await pg.evaluate("""()=>{
          localStorage.removeItem(GM_KEY);
          const ch={...CUR,_id:'mel',characterName:'Melos',items:[],weapons:[{name:'Dagger'},{name:'Short Bow'}]};
          RET.members.push({id:'mel',kind:'henchman',ch,classes:['fighter'],name:'Melos'});
          saveRet();saveChar(CUR);charWin('henchmen');
        }""")
        await pg.click('[data-company-row] button:text-is("Service")')
        panel=pg.locator('[data-company=service]')
        assert 'Kris' in await panel.inner_text()
        assert 'Loyalty' not in await panel.inner_html()
        assert not await panel.locator('[data-duty=assign]').count()
        await panel.locator('[data-command=mode]').select_option('auto')
        await panel.locator('[data-command=order]').select_option('shoot')
        assert await pg.evaluate("""()=>{const m=JSON.parse(localStorage['gcc-retinue-add_test_f']).members[0];
          return m.autoHench===true&&!commanded(m)&&m.order==='shoot'&&m.ch.wieldIdx===1}""")
        await panel.locator('[data-command=mode]').select_option('manual')
        assert await pg.evaluate("""()=>commanded(JSON.parse(localStorage['gcc-retinue-add_test_f']).members[0])""")
        await panel.locator('[data-command=mode]').select_option('default')
        assert await pg.evaluate("""()=>!('autoHench' in JSON.parse(localStorage['gcc-retinue-add_test_f']).members[0])""")
        await pg.evaluate("""()=>{
          const r=lj(retKey(CUR));r.members[0].order='guard';sj(retKey(CUR),r);
        }""")
        await panel.locator('[data-command=order]').select_option('hold')
        assert 'Reopen' in await panel.inner_text()
        assert await pg.evaluate("lj(retKey(CUR)).members[0].order==='guard'")
        return errs
    finally:
        await b.close()

@scenario
async def active_company(p):
    b,pg,errs=await open_game(p)
    try:
        await pg.evaluate(MK,dict(FIGHTER,name='Val'))
        await pg.evaluate("""()=>{
          const pc=allChars()[0],rows=[{_id:pc._id,role:'pc'},{_id:'k',role:'pc',reserve:true},
            {_id:'n',role:'npc'},{_id:'h',henchmanOf:pc._id,role:'pc'},{_id:'team',isTeam:true},
            {_id:'p',pendingService:true},{_id:'old',henchmanOf:'k'}];
          for(const r of rows.slice(1))saveChar({...pc,_id:r._id,characterName:r._id});
          sj('gcc-campaigns',[{id:'A',characters:rows}]);
          const members=['h','old','foreign','away'].map(id=>({kind:'henchman',id,name:id,ch:{...pc,_id:id,characterName:id},
            campaignId:id==='foreign'?'B':'A',away:id==='away',classes:['fighter']}));
          sj(retKey(pc),{members,mounts:[{id:'pony',name:'Star',type:'pony',hp:10,ownerId:'foreign'}]});
        }""")
        await pg.goto('http://game.local/adnd-game.html?campaign=A&pc=k&enter=1',wait_until='load')
        await pg.evaluate("()=>{CAMP_GM=true;renderLobby()}")
        assert await pg.evaluate("playable().map(c=>c._id)")==['add_test_f']
        assert await pg.evaluate("ADNDMembership.travellers({roster:['k','n','team','add_test_f','h','p']})")==['add_test_f']
        assert await pg.locator('[data-inactive]').count()==1
        assert await pg.inner_text('[data-travelling]')=='Travelling with h'
        await pg.evaluate("()=>enterWorld('k')")
        assert await pg.evaluate("!CUR")
        await pg.evaluate("()=>enterWorld('add_test_f')")
        await pg.wait_for_timeout(1100)
        assert await pg.evaluate("party().map(m=>m.id)")==['h']
        assert await pg.evaluate("travelFollowers().map(m=>m.name)")==['h']
        assert await pg.evaluate("()=>{saveRet();return lj(retKey(CUR)).members.length}") == 4
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=k',wait_until='commit')
        await pg.wait_for_url('**/adnd-game.html?*',timeout=15000)
        return errs
    finally:
        await b.close()

@scenario
async def service_handoff(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Kris'))
    try:
        pg.set_default_timeout(5500)
        await pg.evaluate("""async()=>{
          ADNDParty.me=()=> 'player';ADNDParty.ready=async()=>true;ADNDParty.campaignOf=async()=> 'A';
          ADNDHenchmen.watchCompany=(camp,id,receive)=>{window.sendCompany=receive;return ()=>{}};
          ADNDWhere.camp=()=> 'A';
          await henchLoad();
          const ch={...CUR,_id:'mel',characterName:'Melos',hpCurrent:15,items:[]};
          sendCompany([{id:'mel',of:CUR._id,rev:1,sheet:ch}]);
          openTravelActor(CUR._id,'mel','service');
        }""")
        await pg.wait_for_selector('[data-company=service]')
        await pg.evaluate("""()=>{
          RET.members.find(m=>m.id==='mel').ch.hpCurrent=9;
          sendCompany([]);
        }""")
        assert await pg.locator('[data-company=service]').count()==0
        assert await pg.evaluate("""()=>!lj(retKey(CUR)).members.length&&Object.keys(localStorage)
          .some(k=>k.startsWith('gcc-service-recovery:A:add_test_f:mel:')&&lj(k).ch.hpCurrent===9)""")
        return errs
    finally:
        await b.close()

@scenario
async def flight_overnight(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Val'))
    try:
        await pg.evaluate("""()=>{
          CUR.weight=130;addMount('hippogriff');saveRet();saveChar(CUR);
          sj(clockKey(CUR),{year:570,doy:10,min:480});
          ADNDWhere.setWorld(CUR._id,54,49,'N4-96',null,'-158,68');
        }""")
        await pg.goto('http://game.local/greyhawk-map.html?pc=add_test_f',wait_until='domcontentloaded')
        await pg.wait_for_function("GHTravel.card()?.flight?.[0]?.fly===36")
        data=await pg.evaluate("""()=>{
          const p=partySub(),d={Q:p.Q+10,R:p.R},sd={...d,via:[d,p,d,p]};
          if(!takeOff(sd))return [document.querySelector('#toast')?.innerText];
          const j=state.journey;
          GCCEncounters.check=()=>({occurred:false});
          for(let n=0;n<2;n++){clearTimeout(journeyTimer);tickJourney()}
          clearTimeout(journeyTimer);
          return [j.status,j.sub.i,j.sub.stops.length,j.sub.miles,j.sub.endAbs-j.sub.departure];
        }""")
        assert data==['active',4,4,150,1710],data
        await pg.reload(wait_until='domcontentloaded')
        await pg.wait_for_function("state.journey?.status==='paused'&&GHTravel.card()?.flight?.[0]?.fly===36")
        data=await pg.evaluate("""()=>{
          const j=state.journey,checks=[];
          GCCEncounters.check=(ctx,opts)=>{checks.push(opts.airborne);return {occurred:false}};
          continueJourney();
          for(let n=0;n<80&&j.status==='active';n++){clearTimeout(journeyTimer);tickJourney()}
          return [j.status,j.sub.i,pcClockAbs()-j.sub.endAbs,j.clockError||'',checks];
        }""")
        assert data[:4]==['arrived',50,0,''],data
        assert True in data[4] and False in data[4],data
        return errs
    finally:
        await b.close()

@scenario
async def full_storage_flight(p):
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Val'))
    try:
        await pg.evaluate("""()=>{
          CUR.weight=130;addMount('hippogriff');saveRet();saveChar(CUR);
          sj(clockKey(CUR),{year:570,doy:10,min:480});
          ADNDWhere.setWorld(CUR._id,54,49,'N4-96',null,'-158,68');
        }""")
        await pg.goto('http://game.local/greyhawk-map.html?pc=add_test_f',wait_until='domcontentloaded')
        await pg.wait_for_function("GHTravel.card()?.flight?.[0]?.fly===36")
        await pg.evaluate("""async()=>{
          await GHTravelStorage.prepare();
          localStorage.setItem('graycloak-traveller-document-registry-v1','X'.repeat(1444*1024));
          let count=0;
          for(let size=1048576;size;size=Math.floor(size/2)){
            try{localStorage.setItem('filler','Z'.repeat(count+size));count+=size;size*=2}
            catch(e){if(e.name!=='QuotaExceededError')throw e}
          }
        }""")
        data=await pg.evaluate("""()=>{
          const p=partySub(),d={Q:p.Q+10,R:p.R},sd={...d,via:[d,p,d,p]};
          if(!takeOff(sd))return [document.querySelector('#toast')?.innerText];
          const j=state.journey;
          GCCEncounters.check=()=>({occurred:false});
          for(let n=0;n<2;n++){clearTimeout(journeyTimer);tickJourney()}
          clearTimeout(journeyTimer);
          return [j.status,j.sub.i,j.sub.stops.length,j.sub.miles,j.sub.endAbs-j.sub.departure];
        }""")
        assert data==['active',4,4,150,1710],data
        await pg.evaluate('GHSave.flush()')
        assert await pg.evaluate("GHSave.overflow()&&!GHSave.warning()")
        await pg.evaluate('sessionStorage.clear()')
        await pg.reload(wait_until='domcontentloaded')
        await pg.wait_for_function("state.journey?.status==='paused'&&GHTravel.card()?.flight?.[0]?.fly===36")
        data=await pg.evaluate("""()=>{
          const j=state.journey,checks=[];
          GCCEncounters.check=(ctx,opts)=>{checks.push(opts.airborne);return {occurred:false}};
          continueJourney();
          for(let n=0;n<80&&j.status==='active';n++){clearTimeout(journeyTimer);tickJourney()}
          return [j.status,j.sub.i,pcClockAbs()-j.sub.endAbs,j.clockError||'',checks];
        }""")
        assert data[:4]==['arrived',50,0,''],data
        assert True in data[4] and False in data[4],data
        await pg.evaluate('GHSave.flush()')
        assert await pg.evaluate("""()=>{
          return localStorage.getItem('graycloak-traveller-document-registry-v1')==='X'.repeat(1444*1024)
            &&!GHSave.getItem(journeyKey('gh-journey-active'))&&!!GHSave.getItem(clockConfig().key)
            &&JSON.parse(GHSave.getItem(journeyKey('gh-flying-time'))).used>0
            &&!GHSave.warning()
        }""")
        return errs
    finally:
        await b.close()

@scenario
async def gm_memorized_uses(p):
    b,pg,errs=await fresh(p,caster('uses','Cleric',5))
    try:
        pg.set_default_timeout(9000)
        await pg.wait_for_function('()=>!!SPB')
        await pg.evaluate("""()=>{
          localStorage.removeItem(GM_KEY);
          CUR.canPrepare=false;
          CUR.spells=['Light','Bless'].map(name=>({name,cls:'cleric',level:1,memorized:true,qty:2,cast:2}));
          saveChar(CUR);charWin('spells');
        }""")
        assert not await pg.locator('[data-spuses]').count()
        await pg.evaluate("()=>{localStorage.setItem(GM_KEY,'1');charWin('spells')}")
        async def use(key,label):
            await pg.click('[data-spuses="'+key+'"]')
            await pg.locator('.cw-menu button',has_text=label).first.click()
        await pg.fill('#sp-q','light')
        await use('0','Restore one use')
        assert await pg.locator('.sp-ready').all_text_contents()==['1/2']
        await use('0','Restore all uses')
        assert await pg.evaluate('CUR.spells[0].cast===0&&CUR.spells[1].cast===2')
        await use('0','Expend one use')
        assert await pg.evaluate('CUR.spells[0].cast===1')
        await use('all','Restore all expended')
        assert await pg.evaluate('!CUR.canPrepare&&allChars().find(c=>c._id===CUR._id).spells.every(e=>e.cast===0&&e.qty===2)')
        await pg.click('[data-spuses="0"]')
        await pg.evaluate("localStorage.removeItem(GM_KEY)")
        await pg.locator('.cw-menu button',has_text='Expend').click()
        assert await pg.evaluate('CUR.spells[0].cast===0')
        await pg.evaluate("""()=>{
          localStorage.setItem(GM_KEY,'1');charWin('sheet');closeWin();
          const ch=JSON.parse(JSON.stringify(CUR));
          Object.assign(ch,{_id:'ous21',characterName:'Ousseawin',_spellsInit:true});
          ch.spells[0].cast=2;
          RET.members.push({id:'ous',kind:'henchman',name:'Ousseawin',classes:['cleric'],ch,hp:30,hpMax:30});
          saveRet();openTravelActor(CUR._id,'ous','spells');
        }""")
        await use('0','Restore one use')
        assert await pg.evaluate("CUR.spells[0].cast===0&&lj(retKey(CUR)).members.find(m=>m.id==='ous').ch.spells[0].cast===1")
        await pg.click('[data-spuses="0"]')
        assert await pg.locator('.cw-menu [data-mi="1"]').evaluate("""action=>{
          const old=CB;
          try{CB={phase:'declare'};action.click()}finally{CB=old}
          return RET.members.find(m=>m.id==='ous').ch.spells[0].cast===1
        }""")
        return errs
    finally:
        await b.close()

@scenario
async def memorization_plan(p):
    b,pg,errs=await fresh(p,caster('plan','Magic-User',5))
    try:
        pg.set_default_timeout(10000)
        await pg.wait_for_function('()=>!!SPB')
        await pg.evaluate("""()=>{
          Object.assign(CUR,{_bookInit:true,canPrepare:false,_bookPick:{},spells:
            ['Light','Shield'].map((name,i)=>({name,level:1,cls:'magic-user',qty:i?0:2,cast:i?0:1,memorized:!i}))});
          window.beforePlan=JSON.stringify(CUR.spells);window.startPlan=absMin(getClock(CUR));
          localStorage.removeItem(GM_KEY);saveChar(CUR);charWin('spells');
        }""")
        assert not await pg.locator('#sp-choose').count()
        await pg.click('#sp-plan')
        await pg.click('[data-edit=Remove]')
        await pg.click('[data-name=Shield][data-edit=Add]')
        await pg.click('#sp-done')
        assert await pg.evaluate("""()=>{
          const rec=allChars().find(c=>c._id===CUR._id);
          return rec._spellPlan.length===2&&rec._spellPlan.every(r=>r.qty===1&&!('cast' in r))&&
            JSON.stringify(CUR.spells)===beforePlan&&!CUR.canPrepare&&absMin(getClock(CUR))===startPlan
        }""")
        await pg.click('#sp-plan')
        assert await pg.locator('[data-edit=Remove]').count()==2
        await pg.click('#sp-cancel')
        await pg.evaluate("()=>{localStorage.setItem(GM_KEY,'1');charWin('spells')}")
        await pg.click('[data-spuses=all]')
        await pg.locator('.cw-menu button',has_text='Edit memorized').click()
        await pg.click('[data-edit=Remove]')
        await pg.click('#sp-done')
        assert await pg.evaluate("CUR.spells[0].qty===1&&CUR.spells[0].cast===1&&!CUR.canPrepare&&absMin(getClock(CUR))===startPlan")
        await pg.evaluate("()=>{spellsRested(CUR);charWin('spells')}")
        await pg.click('#sp-choose')
        assert '15 min' in await pg.inner_text('.win-f.sp-tools')
        await pg.click('#sp-done')
        assert await pg.evaluate("memList(CUR).length===2&&!CUR.canPrepare&&absMin(getClock(CUR))===startPlan+15")
        await pg.evaluate("()=>{CUR.spells.pop();charWin('spells')}")
        await pg.click('#sp-plan')
        assert await pg.locator('#sp-prep [role=alert]').count()
        await pg.evaluate("CUR.canPrepare=true")
        await pg.click('#sp-done')
        assert await pg.evaluate("CUR._spellPlan.length===2&&CUR.spells.length===1")
        return errs
    finally:await b.close()

@scenario
async def details_compact(p):
    b,pg,errs=await fresh(p,dict(SW,name='Val',cls='Magic-User/Thief',lvl='10/11'))
    try:
        pg.set_default_timeout(10000)
        await pg.evaluate("""()=>{
          Object.assign(CUR,{race:'elf',alignment:'Chaotic Good',int:18,dex:18,xpTotal:278628,xpTotal2:278628,
            hpCurrent:48,hpMax:48,proficiencies:['Long Sword','Short Bow','Dagger','Staff']});
          localStorage.setItem(GM_KEY,'1');charWin('level')
        }""")
        assert await pg.locator('.adv-class').count()==2
        assert await pg.locator('[data-slot-detail]').count()==1
        assert await pg.locator('.adv-profs span').count()==5
        await pg.locator('.adv-class summary').first.click()
        assert 'Racial limit' in await pg.locator('.adv-class .adv-info').first.inner_text()
        await pg.locator('.adv').evaluate("el=>el.style.width='300px'")
        assert await pg.locator('.adv').evaluate("el=>el.scrollWidth<=el.clientWidth&&[...el.querySelectorAll('.adv-grid')].every(x=>x.scrollWidth<=x.clientWidth)")
        await pg.click('.adv-log summary')
        assert await pg.is_visible('#lv-add')
        return errs
    finally:await b.close()

@scenario
async def class_hp_editor(p):
    b,pg,errs=await fresh(p,dict(SW,name='Val',cls='Magic-User/Thief',lvl='8/8'))
    try:
        pg.set_default_timeout(6500)
        await pg.evaluate("""()=>{
          localStorage.removeItem(GM_KEY);
          Object.assign(CUR,{race:'elf',int:18,dex:18,con:10,xpTotal:96000,xpTotal2:82000,hpCurrent:29,hpMax:39,
            levelLog:[{label:'Magic-User 1, Thief 1',hp:5,roll:'Created'},{label:'Magic user 2',hp:1,roll:'d4 2, divided by 2'},{label:'Thief 2',hp:3,roll:'d6 6, divided by 2'}]});
          charWin('level');
        }""")
        async def show():
            await pg.click('[data-classhp="0"]')
        await show()
        assert not await pg.locator('#cd-save').count()
        assert 'Shared creation' in await pg.inner_text('.cd-panel')
        await pg.evaluate("()=>{localStorage.setItem(GM_KEY,'1');charWin('level')}")
        await show()
        assert await pg.input_value('#cd-roll2')=='2'
        await pg.fill('#cd-roll2','5')
        await pg.click('#cd-save')
        assert await pg.inner_text('#cd-error')
        await pg.fill('#cd-roll2','4')
        await pg.fill('#cd-roll3','3')
        await pg.fill('#cd-xp','140000')
        assert '30 / 40' in await pg.inner_text('#cd-preview')
        await pg.click('#cd-save')
        assert await pg.evaluate("[CUR.hpCurrent,CUR.hpMax,CUR.level,CUR.levelReady,CUR.xpTotal2,CUR.levelLog.map(e=>e.hp)]")==[30,40,'8/8','9/8',82000,[5,2,3,2]]
        await show()
        await pg.fill('#cd-roll2','1')
        await pg.uncheck('#cd-apply')
        await pg.click('#cd-save')
        assert await pg.evaluate('[CUR.hpCurrent,CUR.hpMax,CUR.levelLog[1].hp]')==[30,40,1]
        await show()
        await pg.fill('#cd-roll2','4')
        await pg.evaluate('CUR.hpCurrent=27')
        await pg.click('#cd-save')
        assert await pg.inner_text('#cd-error') and await pg.evaluate('CUR.hpCurrent===27')
        return errs
    finally:await b.close()

@scenario
async def proficiency_management(p):
    b,pg,errs=await fresh(p,dict(SW,lvl=1))
    try:
        pg.set_default_timeout(8000)
        await pg.evaluate("()=>{localStorage.removeItem(GM_KEY);charWin('level')}")
        assert '1 / 4' in await pg.inner_text('.wp-budget')
        assert not await pg.locator('#wp-open').count()
        await pg.evaluate("()=>{CUR.levelTrained='3';charWin('level')}")
        await pg.click('#wp-open')
        assert not await pg.locator('[data-wp-remove],[data-wp-rank]').count()
        await pg.select_option('#wp-choice',label='Long Bow')
        await pg.click('#wp-add')
        await pg.click('#wp-save')
        assert not await pg.evaluate("CUR.proficiencies.includes('Long Bow')")
        await pg.click('#wp-save')
        assert not await pg.locator('#wp-open').count()
        assert await pg.evaluate("allChars().find(c=>c._id===CUR._id).proficiencies.includes('Long Bow')")
        await pg.evaluate("()=>{localStorage.setItem(GM_KEY,'1');charWin('level')}")
        await pg.click('#wp-open')
        await pg.select_option('[data-wp-rank="1"]','1')
        assert '4 / 5' in await pg.inner_text('#wp-body')
        assert not await pg.locator('[data-wp-rank="1"] option[value="2"]').count()
        await pg.select_option('[data-wp-rank="1"]','0')
        await pg.select_option('[data-wp-rank="0"]','2')
        await pg.click('#wp-save')
        assert await pg.evaluate("specOf(CUR,{name:'Long Sword'})===2&&nonProf(CUR,{name:'Dagger'})===-2")
        await pg.click('#wp-open')
        await pg.click('[data-wp-remove="0"]')
        await pg.click('#wp-save')
        assert await pg.evaluate("!CUR.specWeapon&&!CUR.specDouble&&nonProf(CUR,{name:'Long Sword'})===-2")
        assert await pg.evaluate("""()=>{
          const c={characterClass:'Magic-User/Thief',level:'10/11',levelTrained:'10/11',levelReady:'11/14',proficiencies:['Dagger','Dagger']};
          const x=proficiencyInfo(c);
          return [x.total,x.used,x.penalty,x.next]
        }""")==[4,1,-3,['Thief 14']]
        await pg.evaluate("closeWin()")
        await scene(pg,{'pc':6,'w':0})
        await pg.evaluate(HENCH,{'lvl':3})
        await pg.evaluate("()=>{HN.ch.proficiencies=['Dagger'];FEED.log=[];allyStrike1(HN,F0,{})}")
        assert any('not proficient' in x for x in await pg.evaluate(LOG))
        return errs
    finally:await b.close()

@scenario
async def multiclass_hp_minimum(p):
    b,pg,errs=await fresh(p,dict(SW,name='Val',cls='Magic-User/Thief',lvl='1/1'))
    try:
        result=await pg.evaluate("""()=>{
          Object.assign(CUR,{con:10,hpCurrent:5,hpMax:8,levelLog:[]});
          const random=Math.random;
          try{
            const gain=ADNDChargen.classHpGain;
            if([1,2,3,4,5,6].map(n=>gain(n,2)).join()!=='1,1,2,2,3,3'||
               [1,4,5].map(n=>gain(n,3)).join()!=='1,1,2')throw Error('Rounding');
            Math.random=()=>0.01;
            if(ADNDChargen.rollMulticlassHp(['magic-user','thief'],10)!==1)throw Error('Creation minimum');
            const rolls=[0.51,0.4];
            Math.random=()=>rolls.shift();
            if(ADNDChargen.rollMulticlassHp(['magic-user','thief'],10)!==3)throw Error('Combined starting HP');
            Math.random=()=>0.4;
            if(trainOne({cls:'thief',from:1,cost:0},CUR)!==false||CUR.levelLog.length)throw Error('Invalid training accepted');
            // Exercise the HP calculation independently of settlement and purse validation.
            applyTraining({cls:'thief',from:1,cost:0},CUR);
            if(CUR.hpMax!==10||CUR.levelLog[0].hp!==2)throw Error('Half up');
            Math.random=()=>0.01;
            applyTraining({cls:'thief',from:2,cost:0},CUR);
            return [CUR.hpCurrent,CUR.hpMax,CUR.levelLog[1].hp,CUR.levelLog[1].roll];
          }finally{Math.random=random}
        }""")
        assert result[:3]==[8,11,1] and 'd6 1' in result[3],result
        return errs
    finally:await b.close()

@scenario
async def ancestry_modifiers(p):
    b,pg,errs=await fresh(p,dict(SW,name='Val'))
    try:
        await pg.evaluate("()=>{CUR.race='elf';charWin('level')}")
        await pg.click('summary:has-text("Racial abilities")')
        assert 'Fey Deftness' in await pg.inner_text('[data-ancestry]')
        await pg.click('[data-cwtab=sheet]')
        assert '+1 ancestry' in await pg.inner_text('#win')
        result=await pg.evaluate("""()=>{
          const G=ADNDChargen,hit=(race,name,foe)=>G.ancestryHit({race},{name},{M:{name:foe}});
          const values=[hit('elf','Frost Brand Sword, Long'),hit('elf','Composite Short Bow'),hit('elf','Heavy Crossbow'),
            hit('Half Elf','Long Sword'),hit('halfling','Sling'),hit('halfling','Long Bow'),hit('halfling','Dart'),
            hit('gnome','','Kobold'),hit('gnome','','Hobgoblin'),hit('Dwarf','','Half-Orc'),hit('dwarf','','Orc #2'),
            G.giantPenalty({race:'gnome'},{M:{name:'Giant frog'}}),G.giantPenalty({race:'dwarf'},{M:{name:'Giant, Hill'}})];
          const saves=[3,4,6,7,10,11,13,14,17,18,19].map(con=>G.stalwartBonus({race:'gnome',con}));
          closeWin();return [values,saves];
        }""")
        assert result==[[1,1,0,0,3,3,0,1,0,1,1,0,4],[0,1,1,2,2,3,3,4,4,5,5]],result
        vision=await pg.evaluate("""()=>{
          const armour=CUR.armorWorn;
          try{
            CUR.armorWorn='Leather Armour';const light=lightfootSurprise(),feet=infraSq()*ftSq();
            CUR.armorWorn='Chain Mail';const heavy=lightfootSurprise();
            CUR.race='human';return [light,heavy,Math.round(feet),infraSq()];
          }finally{CUR.armorWorn=armour;CUR.race='elf'}
        }""")
        assert vision==[True,False,60,0],vision
        await scene(pg,{'pc':6,'w':0})
        await pg.evaluate(HENCH,{'lvl':3})
        r=await pg.evaluate("""()=>{
          const human=()=>pcToHit(F0,curWeapon());
          CUR.race='human';const base=human().mod;CUR.race='elf';const delta=human().mod-base;
          HN.ch.race='elf';FEED.log=[];allyStrike1(HN,F0,{});
          CUR.race='dwarf';CUR.con=18;F0.M={...F0.M,name:'Hill giant'};
          foeAttack(F0,{});blastParty(ME0,4,'fire','Flame');
          const old=Math.random;let resistance;
          try{Math.random=()=>0.49;resistance=['elf','half-elf','human'].map(race=>resistEnchantment({race},'Sleep'))}finally{Math.random=old}
          return [delta,FEED.log.join(' '),resistance];
        }""")
        assert r[0]==1 and 'ancestry' in r[1] and 'Giant Slayers' in r[1] and '5 Stalwart' in r[1] and r[2]==[True,False,False],r
        return errs
    finally:await b.close()

@scenario
async def elf_proficiency(p):
    b,pg,errs=await fresh(p,dict(SW,lvl=1))
    try:
        pg.set_default_timeout(5000)
        stats=await pg.evaluate("""()=>{
          Object.assign(CUR,{race:'elf',proficiencies:['Long Sword','Dagger','Club','Short Bow']});
          localStorage.removeItem(GM_KEY);
          const x=proficiencyInfo(CUR),special=proficiencyInfo({...CUR,specWeapon:'Long Sword'});
          charWin('level');
          return [x.free.length,x.used,x.available,special.used,
            nonProf({...CUR,proficiencies:['Dagger']},{name:'Frost Brand Sword, Long'}),
            nonProf(CUR,{name:'Heavy Crossbow'}),ADNDChargen.elfWeapons({...CUR,characterClass:'Magic-User/Thief'}),
            ADNDChargen.elfWeapons({...CUR,race:'half-elf'})];
        }""")
        assert stats==[6,2,2,3,0,-2,['Short Sword','Long Sword'],[]],stats
        await pg.click('#wp-open')
        assert not await pg.locator('[data-wp-remove]').count()
        assert 'Long Sword' not in await pg.locator('#wp-choice option').all_text_contents()
        await pg.click('#wp-add')
        await pg.click('#wp-save')
        await pg.evaluate("()=>{CUR.levelTrained='3'}")
        await pg.click('#wp-save')
        assert 'changed' in await pg.inner_text('#wp-error')
        await pg.evaluate("()=>{localStorage.setItem(GM_KEY,'1');charWin('level')}")
        await pg.click('#wp-open')
        await pg.fill('#wp-total','7')
        await pg.press('#wp-total','Tab')
        await pg.click('#wp-save')
        assert await pg.evaluate("proficiencyInfo(CUR).total===7")
        await pg.evaluate("""()=>{
          closeWin();const old=ADNDChargen.rollAbilityMode;
          try{ADNDChargen.rollAbilityMode=()=>({scores:[15,15,15,15,15,15],arrange:true});ADNDCreate.open()}
          finally{ADNDChargen.rollAbilityMode=old}
        }""")
        for sel in ['#cc-next','[data-race="elf"]','[data-cls="fighter"]','#cc-next']:
            await pg.click(sel)
        assert not await pg.locator('[data-prof="Long Sword"]').count()
        await pg.click('[data-w="Long Sword"][data-lvl="1"]')
        assert '3 free' in await pg.inner_text('body')
        return errs
    finally:await b.close()

@scenario
async def class_benefits(p):
    b,pg,errs=await fresh(p,dict(SW,lvl=1))
    try:
        pg.set_default_timeout(6500)
        await pg.evaluate("""()=>{
          Object.assign(CUR,{race:'elf',characterClass:'Magic-User/Thief',level:'10/11',
            levelTrained:'10/11',levelReady:'12/13',dex:18,int:18});
          charWin('level')
        }""")
        await pg.click('[data-class-abilities]>summary')
        await pg.click('[data-skills]>summary')
        assert await pg.locator('[data-benefits]').count()==2
        assert await pg.locator('[data-skills] tbody tr').count()==8
        thief=await pg.inner_text('[data-benefits=thief]')
        mage=await pg.inner_text('[data-benefits=magic-user]')
        assert '×4' in thief and '×5' not in thief.split('Next ·')[0] and 'Level 11' in thief,thief
        assert 'Eldritch craft' in mage and 'Level 10' in mage and 'Backstab' not in mage,mage
        assert await pg.evaluate("""()=>{
          const p=RULES.getThiefSkillProfile({race:'elf',level:11,dexterity:18});
          return document.querySelector('[data-skills] tbody tr:last-child td:last-child').textContent===p.totals.traps+'%';
        }""")
        results=await pg.evaluate("""()=>{
          const panel=(cls,trained,cap=null)=>classPanel(CUR,{cls,trained,cap});
          return [panel('fighter',7,7),panel('paladin',9),panel('ranger',15),
            ...['cleric','druid','illusionist','monk','assassin'].map(k=>panel(k,12))];
        }""")
        assert await pg.evaluate("""classPanel(CUR,{cls:'thief',trained:11,cap:14}).includes('Next · Level 13 · Backstab ×5')""")
        assert '3 attacks' in results[0] and 'Mighty Blow' not in results[0]
        assert '18 HP' in results[1] and 'effective cleric level 7' in results[1]
        assert '2 attacks per round' in results[2] and '3 attacks' not in results[2]
        assert all('data-benefits=' in s and 'undefined' not in s and 'NaN' not in s for s in results)
        return errs
    finally:await b.close()

@scenario
async def details_rolls(p):
    b,pg,errs=await fresh(p,dict(SW,lvl=1))
    try:
        pg.set_default_timeout(7000)
        await pg.evaluate("""()=>{
          Object.assign(CUR,{characterClass:'Cleric/Fighter',level:'7/6',levelTrained:'7/6',
            levelReady:'8/7',wis:18,saveSpell:3,spells:[{name:'Bless',level:1,cls:'cleric',memorized:true,qty:2,cast:1}]});
          charWin('level')
        }""")
        for key in ['attack-matrix','save-matrix','slot-detail']:
            await pg.click('[data-'+key+']>summary')
        result=await pg.evaluate("""()=>{
          const cells=row=>Array.from(row.querySelectorAll('td'),td=>parseInt(td.textContent,10));
          const hits=[...document.querySelectorAll('[data-attack-matrix] tbody tr:last-child')].flatMap(cells);
          const saves=[...document.querySelectorAll('[data-save-matrix] tbody tr')].map(cells);
          const slots=[...document.querySelectorAll('[data-slot-detail] tbody tr')].map(r=>cells(r)[0]);
          return [hits.length,hits.every((x,i)=>x===matrixNeed(classThac0(),10-i)),hits.filter(x=>x===20).length,
            saves[2].every((x,i)=>x===Math.min(saves[0][i],saves[1][i])),saves[3][4],CUR.saveSpell,slots];
        }""")
        assert result[:2]==[21,True] and result[2]==6 and result[3:6]==[True,3,3],result
        base,bonus,total,prepared,ready=result[6]
        assert base+bonus==total and bonus>0 and [prepared,ready]==[2,1],result
        await pg.evaluate("""()=>{
          Object.assign(CUR,{characterClass:'Ranger',level:'10',levelTrained:'10',spells:[]});
          charWin('level')
        }""")
        assert await pg.locator('[data-slot-detail]').count()==2
        assert 'Wisdom' not in await pg.locator('[data-slot-detail]').first.text_content()
        return errs
    finally:await b.close()

@scenario
async def natural_twenty_gate(p):
    b,pg,errs=await fresh(p,dict(SW,lvl=1))
    try:
        await pg.evaluate("charWin('level')")
        marks=await pg.evaluate("""()=>[...document.querySelectorAll('[data-attack-matrix] tr:last-child td')].map(x=>x.textContent)""")
        assert marks[10:17]==['20']+['20★']*5+['21★'],marks
        await pg.evaluate("closeWin()")
        await scene(pg,{'pc':6,'w':0})
        await pg.evaluate(HENCH,{'lvl':3})
        result=await pg.evaluate("""()=>{
          for(let linear=0;linear<=32;linear++)for(let mod=-6;mod<=12;mod++){
            const gate=campaignTarget(20,20-linear);
            let count=0;
            for(let die=1;die<=20;die++){
              const expected=linear<=20?die+mod>=linear:die===20&&mod>=Math.max(0,linear-25);
              if(attackHits(gate,die,die+mod)!==expected)return [linear,mod,die];
              if(expected)count++;
            }
            if(!hitPreview(gate,mod).endsWith('· '+count*5+'%'))return [linear,mod,'preview'];
          }
          const rand=Math.random,pc=pcAC,group=meleeGroup;
          sj(gmKey(),{seeAll:true,invuln:false});
          const changes=[];
          try{
            const w={...curWeapon(),magic:6};
            F0.M={...F0.M,ac:classThac0()-20-cramped(F0)};
            const test=(die,action,hp)=>{Math.random=()=>(die-.5)/20;const before=hp();action();changes.push(hp()<before)};
            const hp=()=>F0.hp;
            test(19,()=>strikeOnce(F0,w,{}),hp);
            F0.M.ac-=1;
            test(19,()=>strikeOnce(F0,w,{}),hp);
            test(20,()=>strikeOnce(F0,w,{}),hp);
            F0.M.ac=aStat(HN).thac0-22-cramped(F0);
            test(19,()=>allyStrike1(HN,F0,{w}),hp);
            test(20,()=>allyStrike1(HN,F0,{w}),hp);
            pcAC=()=>monThac0(F0.M)-21;
            test(19,()=>foeAttack(F0,{charge:true}),curHp);
            test(20,()=>foeAttack(F0,{charge:true}),curHp);
            F0.M.size='M';F0.M.ranged={dmg:'1d2',weapon:'long_bow'};meleeGroup=()=>[ME0];
            test(19,()=>foeShot(F0,ME0),curHp);
            test(20,()=>foeShot(F0,ME0),curHp);
            return changes[8]?changes:[changes,FEED.log.slice(-4)];
          }finally{Math.random=rand;pcAC=pc;meleeGroup=group}
        }""")
        assert result==[True,False,True,False,True,False,True,False,True],result
        assert 'natural 20 required' in ' '.join(await pg.evaluate(LOG))
        return errs
    finally:await b.close()

@scenario
async def sheet_revision_guard(p):
    """Reject a stale GM correction without overwriting a newer local save."""
    b,pg,errs=await fresh(p,dict(SW,lvl=1))
    try:
        pg.set_default_timeout(10000)
        await pg.evaluate("()=>{localStorage.setItem(GM_KEY,'1');charWin('level')}")
        for xp in (100,200):
            await pg.click('#lv-edit')
            await pg.fill('#lv-xp0',str(xp))
            if xp==200:
                await pg.evaluate("()=>{const other=structuredClone(CUR);other.xpTotal=321;saveChar(other)}")
            await pg.click('#lv-ok')
            saved=await pg.evaluate("()=>allChars().find(x=>x._id===CUR._id).xpTotal")
            assert int(saved)==(100 if xp==100 else 321),saved
        assert 'changed' in await pg.inner_text('#lv-error')
        return errs
    finally:
        await b.close()

@scenario
async def sheet_world_details(p):
    """Opening Details directly allows learning and filters absent gear recipients."""
    b,pg,errs=await open_game(p)
    try:
        pg.set_default_timeout(12000)
        await pg.evaluate(MK,dict(FIGHTER,name='Kris',lvl=3))
        await pg.evaluate("""()=>{
          const c=allChars().find(x=>x.characterName==='Kris');
          localStorage.removeItem(GM_KEY);
          c.levelTrained='3';saveChar(c);
          const members=['active','reserve','away'].map(id=>({id,kind:'henchman',name:id,
             reserve:id==='reserve',away:id==='away',ch:{...c,_id:id,characterName:id}}));
          sj(retKey(c),{members,mounts:[]});
          ADNDWhere.setWorld(c._id,54,49,'N4-96','A','-158,68');
        }""")
        await pg.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
        await pg.wait_for_function("!!window.openTravelActor&&!!window.GraycloakOSRIC3")
        await pg.evaluate("openTravelActor('add_test_f','','level')")
        await pg.locator('[data-attack-matrix]').first.wait_for(state='attached')
        assert await pg.locator('#wp-open').count()
        ids=await pg.evaluate("""()=>{
          const api=GCCSheetRuntime(null,null,{}),c=api.roster().find(x=>x._id==='add_test_f');
          return api.transfer(c,api.lj(api.retKey(c))).holders.map(x=>x.id);
        }""")
        assert ids==['active'],ids
        return errs
    finally:
        await b.close()
