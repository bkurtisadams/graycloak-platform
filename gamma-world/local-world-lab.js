import {sightCells,rememberSight,discoveryState,isRevealed,senseHints,discoveryJournal} from './discovery.js';
// Deterministic sandbox of the actual local-world functions. Never reads or writes the campaign.
import * as gw from '../packages/gamma-world-rules/index.js';
import {getScene,startOf,clockOf} from './scenes.js';
import {seededRandom} from './tactical-setup.js';
import {initializeLiving,sceneActors,activeSceneActors,livingField,finishLiving,localDisposition,localDialogue,explorationPath,requestLivingEncounter,living} from './living-encounters.js';
import {localGeometry,localObjects,availableObjects} from './local-interactions.js';
import {followLocalParty,localPartyActors,rememberCombatParty} from './local-party.js';
import {moveLocal,actLocal,searchLocal} from './local-movement.js';
import {gridStep,isMovementKey} from './grid-adapter.js';
const $=id=>document.getElementById(id),scene=getScene('ancient-annex');
const node=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
let entry,character,lines,rng;
const log=text=>{lines.unshift(text);$('localLabLog').textContent=lines.join('\n');};
function reset(){
    rng=seededRandom('local-world-036');const base=gw.generateCharacter({species:'psh',name:'Test survivor',rng});
    character=gw.deriveCharacter(base,gw.mutationDraft(base,'selected',rng),[],{armorId:'hide',weaponId:'long-sword',acquired:$('mutationLab').checked?['physical-11','physical-14','physical-16','physical-19','physical-20']:[]});
    const companion=gw.generateCompanion({species:'animal',stock:'dog',name:'Scout',rng});
    const fixture=$('fixtureLab').value,positions={cache:{x:5,y:2},pit:{x:7,y:4},radiation:{x:19,y:10},security:{x:18,y:6}};
    entry=followLocalParty(initializeLiving({...startOf(scene.id),...(positions[fixture]?{position:positions[fixture]}:{}),inventory:[],owned:{weapon:['long-sword'],armor:['hide','none']},party:[{id:'scout',name:'Scout',character:companion,role:'follower',damage:0}]},scene,rng),scene);
    if(['radiation','security'].includes(fixture))entry.livingScenes[scene.id].pacified=true; // isolate exposure testing from guard contact
    entry=rememberSight(entry,localGeometry(entry,scene),character);
    lines=[];log('Reset to the same seeded starting state.');render();
}
function run(action){try{action();}catch(e){log(e.message);}render();}
function contact(r){entry=r.entry;character=gwLabProgress(character,entry.progress);for(const msg of r.news??[])log(msg);if(r.detected){log(`${r.detected.name} detects the survivor. ${entry.pendingEncounter.count} participant(s) in the pending group.`);return true;}return !!r.stop;}
function gwLabProgress(c,p){return p?{...c,hp:Math.max(0,c.maxHp-p.damage),bleeding:p.bleeding}:c;}
function move(to){if(entry.pendingEncounter||character.hp<=0)return;const map=localGeometry(entry,scene),route=explorationPath(map,activeSceneActors(entry,map),entry.position,to);if(!route)return log('No legal route.');for(const p of route){if(contact(moveLocal(entry,scene,character,p,rng)))break;}}
function resolve(status){
    const pending=entry.pendingEncounter;if(!pending)return;
    const allies=entry.party.map(m=>({...m.character,companionId:m.id}));
    const fight=gw.createEncounter(character,{creature:pending.creature,count:pending.count,allies,field:livingField(entry,localGeometry(entry,scene)),meeting:!pending.hostile,rng:seededRandom('fixture-combat')});
    fight.status=status;
    if(status==='victory')for(const a of fight.actors.filter(a=>a.side==='right'))a.hp=0;
    entry=rememberCombatParty(finishLiving({...entry,pendingEncounter:null},fight),fight);
    log(`Simulated ${status}. Nonparticipants retain their HP and positions.`);
}
function button(parent,text,fn,disabled=false){const b=node('button',text);b.type='button';b.disabled=disabled;b.onclick=()=>run(fn);parent.append(b);}
function render(){
    character=gw.withLoad(character,entry.owned,entry.inventory);
    const map=localGeometry(entry,scene),actors=[...activeSceneActors(entry,map),...localPartyActors(entry,map)],objects=localObjects(entry,map),cells=[],visible=sightCells(entry,map,character),seen=new Set(discoveryState(entry,map).seen??[]);
    for(let y=0;y<map.rows;y++)for(let x=0;x<map.cols;x++){
        const b=node('button'),wall=map.blocked.has(`${x},${y}`),a=actors.find(a=>a.x===x&&a.y===y&&(a.ally||visible.has(`${x},${y}`))),o=objects.find(o=>o.x===x&&o.y===y&&visible.has(`${x},${y}`)),player=entry.position.x===x&&entry.position.y===y;
        b.type='button';b.className=wall?'wall':'';b.disabled=wall||!!entry.pendingEncounter||character.hp<=0||!!a&&!a.ally;
        let title=`${x}, ${y}`;
        if(o){b.classList.add('object');if(o.kind==='door')b.classList.add('door');if(o.searched)b.classList.add('searched');b.textContent=o.kind==='door'?'D':o.kind==='corpse'?'†':'C';title+=` · ${o.name}${o.kind==='door'?(o.open?' (open)':' (closed)'):o.searched?' (searched)':''}`;}
        if(a){const disposition=a.ally?'ally':localDisposition(entry,map,a);b.classList.add(disposition);b.textContent=a.ally?'+':disposition==='hostile'?'H':'N';title+=` · ${a.name}`;}
        if(player){b.classList.add('player');b.textContent='P';title+=' · Survivor';}
        if(!seen.has(`${x},${y}`)){b.classList.add('unexplored');title='Unexplored';b.textContent='';}else if(!visible.has(`${x},${y}`))b.classList.add('remembered');
        if(seen.has(`${x},${y}`)&&map.exploration.hazards.some(h=>isRevealed(entry,map,h)&&(h.cells??[h]).some(p=>p.x===x&&p.y===y)))b.classList.add('known-hazard');
        b.title=title;b.setAttribute('aria-label',title);b.onclick=()=>run(()=>move({x,y}));cells.push(b);
    }
    $('localLabBoard').replaceChildren(...cells);
    $('localLabClock').textContent=`${clockOf(entry).text} · ${Math.floor(entry.localSecondRemainder??0)} seconds · ${entry.steps??0} steps`;
    const actions=$('localLabActions');actions.replaceChildren();
    actions.append(node("p",`${character.encumbrance.kg} kg · ${character.encumbrance.label} · ${gw.characterMovement(character,12).toFixed(1)} m/round`));
    button(actions,"Add 12 kg atomic cell",()=>{entry={...entry,inventory:[...entry.inventory,{id:"atomic-cell",name:"Atomic energy cell"}]};},!!entry.pendingEncounter);
    button(actions,"Remove test atomic cells",()=>{entry={...entry,inventory:entry.inventory.filter(i=>i.id!=="atomic-cell")};},!!entry.pendingEncounter);
    if($('fixtureLab').value==='security') {
        button(actions,'Add valid Stage IV ID',()=>{if(!entry.inventory.some(i=>i.credential))entry={...entry,inventory:[...entry.inventory,{id:'stage-iv-id',name:'Stage IV identification card',credential:{stage:4,valid:true}}]};},!!entry.pendingEncounter);
        button(actions,'Remove test ID',()=>{entry={...entry,inventory:entry.inventory.filter(i=>i.id!=='stage-iv-id')};},!!entry.pendingEncounter);
    }
    button(actions,"Search area (10 seconds)",()=>contact(searchLocal(entry,scene,character,rng)),!!entry.pendingEncounter||character.hp<=0);
    for(const hint of senseHints(entry,map,character,actors))actions.append(node("p",hint));
    actions.append(node("p",`HP ${character.hp}/${character.maxHp} · Radiation resistance ${character.effects.radiationResistance} · Discoveries: ${discoveryJournal(entry,map).join(", ")||"none"}`));
    for(const o of availableObjects(entry,scene))button(actions,`${o.kind==='door'?(o.open?'Close':o.security&&!o.authorized?'Present ID':'Open'):o.searched?'Empty:':'Search:'} ${o.name}`,()=>{if(!contact(actLocal(entry,scene,o.id,character,rng)))log(`${o.kind==='door'?(o.open?'Closed':'Opened'):'Searched'} ${o.name}.`);},!!entry.pendingEncounter||!!o.searched||character.hp<=0);
    for(const a of actors.filter(a=>!a.ally&&Math.hypot(a.x-entry.position.x,a.y-entry.position.y)<=1.01)){
        if(['neutral','friendly'].includes(localDisposition(entry,map,a)))button(actions,`Talk to ${a.name}`,()=>log(localDialogue(map,a)),!!entry.pendingEncounter||character.hp<=0);
        button(actions,`Initiate encounter with ${a.name}`,()=>{entry=requestLivingEncounter(entry,map,{targetId:a.id,hostile:true});log(`Manually engaged ${a.name}.`);},!!entry.pendingEncounter||character.hp<=0);
    }
    if(!actions.childNodes.length)actions.append(node('p','Move next to a door, container, creature or remains.'));
    const encounter=$('localLabEncounter');encounter.replaceChildren();
    if(entry.pendingEncounter){encounter.append(node('p',`${entry.pendingEncounter.creature} · ${entry.pendingEncounter.count} participant(s)`));for(const status of ['victory','withdrawn','peaceful'])button(encounter,`Simulate ${status}`,()=>resolve(status));}else encounter.append(node('p','No pending encounter.'));
    $('localLabInventory').replaceChildren(node('p',entry.inventory.map(i=>i.name).join(', ')||'No recovered items'),node('p',`Weapons: ${entry.owned.weapon.map(id=>gw.getWeapon(id).name).join(', ')}`));
}
$('mutationLab').onchange=()=>{reset();};$('fixtureLab').onchange=reset;$('resetLab').onclick=reset;$('roundtripLab').onclick=()=>run(()=>{entry=JSON.parse(JSON.stringify(entry));entry=initializeLiving(entry,scene,()=>{throw Error('Reload must not reroll actors');});log('Serialized and restored the same world state.');});
document.addEventListener('keydown',e=>{if(e.target.closest?.('input,textarea,select')||!isMovementKey(e,'square'))return;e.preventDefault();const to=gridStep('square',entry.position,e);if(to)run(()=>move(to));});reset();
