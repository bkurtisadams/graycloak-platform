import * as gw from '../packages/gamma-world-rules/index.js';

// Laboratory-only overrides: never mutate a campaign actor or advance combat time.
export function editPracticeActor(state, id, patch) {
    if (state.status !== 'active') throw Error('Reset the encounter before editing a finished fight.');
    const a = state.actors.find(a => a.id === id);
    if (!a || a.hp <= 0 || a.fled || a.dying) throw Error('Only living, active combatants can be edited.');
    const hp = gw.integer(patch.hp, 1, a.maxHp, 'HP');
    const fightRounds = gw.integer(patch.fightRounds, 0, 100000, 'Fighting rounds');
    const rest = gw.integer(patch.rest, 0, 100000, 'Rest rounds');
    if (gw.hasDeclaredAction(state,id) && (patch.weaponId||null)!==(a.equipment?.weaponId??null)) throw Error('Weapon locked until simultaneous declarations resolve.');
    if (patch.weaponId) gw.getWeapon(patch.weaponId);
    if (a.natural && (patch.weaponId || null) !== (a.equipment?.weaponId ?? null)) throw Error('Natural attacks cannot be replaced.');
    if (!patch.weaponId && a.equipment?.weaponId) throw Error('Choose a weapon.');
    const normalMove=patch.normalMove??a.normalMove??12, movementModifier=patch.movementModifier??a.movementModifier??1;
    if(!Number.isFinite(normalMove)||normalMove<0||normalMove>1000||!Number.isFinite(movementModifier)||movementModifier<0||movementModifier>10)throw Error('Invalid base movement or modifier');
    const robotKph=patch.robotKph===undefined?a.robotKph:patch.robotKph;
    if(robotKph!=null&&(a.species!=='robot'||!Number.isFinite(robotKph)||robotKph<0||robotKph>1000))throw Error('Robot speed must be 0–1000 kph');
    if(gw.hasDeclaredAction(state,id)&&(normalMove!==(a.normalMove??12)||movementModifier!==(a.movementModifier??1)||robotKph!==a.robotKph))throw Error('Movement locked until simultaneous declarations resolve.');
    const next = {...a, hp, fightRounds, rest, normalMove, movementModifier, ...(robotKph!==undefined?{robotKph}:{}), exhausted: !!patch.exhausted, equipment: {...a.equipment, weaponId: patch.weaponId || null}};
    return {...state, revision: (state.revision ?? 0) + 1, actors: state.actors.map(x => x.id === id ? next : x)};
}

export function mountPracticeInspector(dialog, getCombat) {
    const $ = id => dialog.querySelector('#'+id);
    let id = null;
    const weapon = $('inspectWeapon');
    for (const w of gw.WEAPONS) { const o = document.createElement('option'); o.value=w.id; o.textContent=w.name; weapon.append(o); }
    function open(actorId) {
        const state = getCombat()?.getState(), a = state?.actors.find(x => x.id === actorId);
        if (!a) return;
        id = a.id;
        $('inspectName').textContent = a.name;
        $('inspectStats').textContent = `${a.species} · AC ${a.armorClass} · ${Object.entries(a.attributes).map(([k,v])=>`${k} ${v}`).join(' · ')}`;
        $('inspectMutations').textContent = (a.mutations ?? []).map(id => [...gw.PHYSICAL,...gw.MENTAL,...gw.PLANT].find(m=>m.id===id)?.name ?? id).join(', ') || 'None listed';
        $('inspectHp').value=a.hp; $('inspectHp').max=a.maxHp;
        $('inspectMaxHp').textContent=` / ${a.maxHp}`;
        $('inspectRounds').value=a.fightRounds ?? 0; $('inspectRest').value=a.rest ?? 0;
        $('inspectExhausted').checked=!!a.exhausted;
        $('inspectMove').value=a.normalMove??12;$('inspectMoveMod').value=a.movementModifier??1;
        $('inspectRobotSpeed').value=a.robotKph??'';$('inspectRobotRow').hidden=a.species!=='robot';
        $('inspectRobotSpeed').disabled=a.species!=='robot';
        weapon.value=a.equipment?.weaponId ?? '';
        // Natural-only creatures retain their innate attack; don't silently replace it.
        const editable=state.status==='active' && a.hp>0 && !a.fled && !a.dying;
        for (const k of ['inspectHp','inspectRounds','inspectRest','inspectExhausted','inspectApply']) $(k).disabled=!editable;
        weapon.disabled=!editable || !!a.natural || gw.hasDeclaredAction(state,id);
        $('inspectMove').disabled=$('inspectMoveMod').disabled=!editable||gw.hasDeclaredAction(state,id);
        $('inspectRobotSpeed').disabled=!editable||a.species!=='robot'||gw.hasDeclaredAction(state,id);
        $('inspectNote').textContent=gw.hasDeclaredAction(state,id)?'Weapon locked until simultaneous declarations resolve.':a.natural ? 'Natural attack: weapon changes are disabled.' : 'Lab override: weapon changes are free and do not advance a round.';
        const f=gw.combatFatigue(a);
        $('inspectFatigue').textContent=`Current fatigue penalty: ${f.factor}${f.blocked?' · unable to attack':''}`;
        $('inspectError').textContent='';
        if (!dialog.open) dialog.showModal();
    }
    $('inspectForm').addEventListener('submit', e=>{
        e.preventDefault();
        try {
            getCombat().editActor(id,{hp:Number($('inspectHp').value),fightRounds:Number($('inspectRounds').value),rest:Number($('inspectRest').value),exhausted:$('inspectExhausted').checked,weaponId:weapon.value,...(!$('inspectMove').disabled?{normalMove:Number($('inspectMove').value),movementModifier:Number($('inspectMoveMod').value)}:{}),...(!$('inspectRobotSpeed').disabled?{robotKph:$('inspectRobotSpeed').value===''?null:Number($('inspectRobotSpeed').value)}:{})});
            dialog.close();
        } catch(err) { $('inspectError').textContent=err.message; }
    });
    $('inspectClose').onclick=()=>dialog.close();
    return {open};
}
