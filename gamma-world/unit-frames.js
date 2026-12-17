import { applyArtwork } from './assets.js';
import * as gw from '../packages/gamma-world-rules/index.js';
import { fatigueTrack, stunTrack } from './combat-scene.js';

// Keep the card mounted so deselection never shifts surrounding HUD elements.
export function renderEmptySelected($) {
    $('pcFrame').hidden=false;
    $('pcFrame').classList.remove('foe','acting');
    $('pcFrame').classList.add('empty-unit');
    $('inspectPlayer').disabled=$('pcPortrait').disabled=true;
    $('name').textContent='No token selected';
    $('unitAc').textContent='';
    $('pcPortrait').textContent='?';applyArtwork($('pcPortrait'),'portraits','');
    $('worldHpFill').style.width='0%';$('pcHp').className='hp-track';$('pcHpText').textContent='';
    $('pcFatigue').replaceChildren();$('pcConds').replaceChildren();
    $('stats').textContent='Click a token to select';
}

export function renderSelectedUnit(state, {selectedId, open}) {
    const $ = id => document.getElementById(id);
    const el = (tag,text="",cls="") => {const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;};
    const me = state.actors.find(a => a.id === selectedId), cond = (icon, title, tone = 'bad') => { const i = el('i', '', `ico-${icon} ${tone}`); i.title = title; return i; };
    $('pcFrame').hidden = false;
    if (!me) renderEmptySelected($);
    if (me) {
    $('pcFrame').classList.remove('empty-unit');
    const visible = me.side === 'left' || open;
    $('pcFrame').classList.toggle('foe',me.side==='right');
    $('pcFrame').classList.toggle('acting',state.status==='active'&&state.sequence?.activeId===me.id);
    $('inspectPlayer').disabled = $('pcPortrait').disabled = !visible;
    $('name').textContent = me.name || 'Unnamed survivor';
    $('unitAc').textContent = visible ? `AC ${me.armorClass}` : '';
    $('pcPortrait').textContent = (me.name || '?')[0].toUpperCase();
    applyArtwork($('pcPortrait'), 'portraits', me.creatureKey ?? me.id, me.species);
    $('worldHpFill').style.width = `${visible ? 100 * Math.max(0, me.hp) / me.maxHp : 0}%`;
    $('pcHp').className = 'hp-track ' + (!visible || me.hp / me.maxHp > .6 ? '' : me.hp / me.maxHp > .3 ? 'warn' : 'low');
    $('pcHpText').textContent = visible ? `${Math.max(0,me.hp)} / ${me.maxHp} HP` : me.hp<=0?'Down':me.hp===me.maxHp?'Uninjured':'Wounded';
    $('pcFatigue').replaceChildren(...[visible && fatigueTrack(me), visible && stunTrack(me)].filter(Boolean));
    $('stats').textContent = visible ? `DX ${me.attributes.DX}` : '';
    $('pcConds').replaceChildren(...[...(visible ? gw.conditionsOf(me).map(c => cond(gw.conditionIcon(c), gw.conditionText(c, state), c.kind === 'willForce' ? 'good' : 'bad')) : []), visible && me.bleeding && cond('bleed', 'Bleeding: bind the wound')].filter(Boolean));
    }
}
export function renderCombatFrames(state, {selectedId, targetId, onSelect, open}) {
    renderSelectedUnit(state,{selectedId,open});
    const $ = id => document.getElementById(id);
    const el = (tag,text="",cls="") => {const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;};
    const target=state.actors.find(a=>a.id===targetId);
    $('foePortrait').disabled = !target || (target.side==='right' && !open);
    // Companions, and in a party's fight the other players' characters.
    const allies = state.actors.filter(a => a.id !== 'player' && (a.ally || a.pc || state.party && a.side === 'left' && a.memberId));
    $('partyLabel').hidden = !allies.length;
    $('partyFrames').replaceChildren(...allies.map(a => {
        const box = el('div', '', `frame unit-frame member${a.hp <= 0 || a.fled ? ' down' : ''}${state.status==='active'&&state.sequence?.activeId===a.id?' acting':''}`), body = el('div', '', 'body'), line = el('div', '', 'line'), track = el('div', '', 'hp-track'), bar = el('div');
        line.append(el('strong', a.name), el('span', `AC ${a.armorClass}`));
        bar.style.width = `${100 * Math.max(0, a.hp) / a.maxHp}%`;
        track.append(bar);
        const tire = a.hp > 0 && !a.fled ? fatigueTrack(a, { text: false }) : null;
        body.append(line, track, ...[tire, stunTrack(a, { text: false })].filter(Boolean), el('small', `${Math.max(0, a.hp)} / ${a.maxHp}${a.stun && a.hp > 0 ? ` · Stun ${a.stun}/${Math.ceil(a.maxHp / 2)}` : ''}${a.fled ? ' · Fled' : ''}`));
        box.append(el('div', a.name[0], 'portrait'), body); box.onclick=()=>onSelect(a.id);
        return box;
    }));
}

// Compatibility for callers outside the campaign.
export const renderPracticeFrames = renderCombatFrames;
