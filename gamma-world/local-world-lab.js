// Deterministic sandbox of the actual local-world functions. Never reads or writes the campaign.
import * as gw from '../packages/gamma-world-rules/index.js';
import {getScene,startOf,clockOf} from './scenes.js';
import {seededRandom} from './tactical-setup.js';
import {initializeLiving,sceneActors,activeSceneActors,livingField,finishLiving,localDisposition,localDialogue,explorationPath,requestLivingEncounter,living} from './living-encounters.js';
import {localGeometry,localObjects,availableObjects} from './local-interactions.js';
import {followLocalParty,localPartyActors,rememberCombatParty} from './local-party.js';
import {moveLocal,actLocal} from './local-movement.js';
import {gridStep,isMovementKey} from './grid-adapter.js';
const $=id=>document.getElementById(id),scene=getScene('ancient-annex');
const node=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
let entry,character,lines;
const log=text=>{lines.unshift(text);$('localLabLog').textContent=lines.join('\n');};
function reset(){
    const rng=seededRandom('local-world-035'),base=gw.generateCharacter({species:'psh',name:'Test survivor',rng});
    character=gw.deriveCharacter(base,gw.mutationDraft(base,'selected',rng),[],{armorId:'hide',weaponId:'long-sword'});
    const companion=gw.generateCompanion({species:'animal',stock:'dog',name:'Scout',rng});
    entry=followLocalParty(initializeLiving({...startOf(scene.id),inventory:[],owned:{weapon:['long-sword'],armor:['hide','none']},party:[{id:'scout',name:'Scout',character:companion,role:'follower',damage:0}]},scene,rng),scene);
    lines=[];log('Reset to the same seeded starting state.');render();
}
function run(action){try{action();}catch(e){log(e.message);}render();}
function contact(r){entry=r.entry;if(r.detected){log(`${r.detected.name} detects the survivor. ${entry.pendingEncounter.count} participant(s) in the pending group.`);return true;}return false;}
function move(to){if(entry.pendingEncounter)return;const map=localGeometry(entry,scene),route=explorationPath(map,activeSceneActors(entry,map),entry.position,to);if(!route)return log('No legal route.');for(const p of route){if(contact(moveLocal(entry,scene,character,p)))break;}}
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
    const map=localGeometry(entry,scene),actors=[...activeSceneActors(entry,map),...localPartyActors(entry,map)],objects=localObjects(entry,map),cells=[];
    for(let y=0;y<map.rows;y++)for(let x=0;x<map.cols;x++){
        const b=node('button'),wall=map.blocked.has(`${x},${y}`),a=actors.find(a=>a.x===x&&a.y===y),o=objects.find(o=>o.x===x&&o.y===y),player=entry.position.x===x&&entry.position.y===y;
        b.type='button';b.className=wall?'wall':'';b.disabled=wall||!!entry.pendingEncounter||!!a&&!a.ally;
        let title=`${x}, ${y}`;
        if(o){b.classList.add('object');if(o.kind==='door')b.classList.add('door');if(o.searched)b.classList.add('searched');b.textContent=o.kind==='door'?'D':o.kind==='corpse'?'†':'C';title+=` · ${o.name}${o.kind==='door'?(o.open?' (open)':' (closed)'):o.searched?' (searched)':''}`;}
        if(a){const disposition=a.ally?'ally':localDisposition(entry,map,a);b.classList.add(disposition);b.textContent=a.ally?'+':disposition==='hostile'?'H':'N';title+=` · ${a.name}`;}
        if(player){b.classList.add('player');b.textContent='P';title+=' · Survivor';}
        b.title=title;b.setAttribute('aria-label',title);b.onclick=()=>run(()=>move({x,y}));cells.push(b);
    }
    $('localLabBoard').replaceChildren(...cells);
    $('localLabClock').textContent=`${clockOf(entry).text} · ${Math.floor(entry.localSecondRemainder??0)} seconds · ${entry.steps??0} steps`;
    const actions=$('localLabActions');actions.replaceChildren();
    for(const o of availableObjects(entry,scene))button(actions,`${o.kind==='door'?(o.open?'Close':'Open'):o.searched?'Empty:':'Search:'} ${o.name}`,()=>{if(!contact(actLocal(entry,scene,o.id)))log(`${o.kind==='door'?(o.open?'Closed':'Opened'):'Searched'} ${o.name}.`);},!!entry.pendingEncounter||!!o.searched);
    for(const a of actors.filter(a=>!a.ally&&Math.hypot(a.x-entry.position.x,a.y-entry.position.y)<=1.01)){
        if(['neutral','friendly'].includes(localDisposition(entry,map,a)))button(actions,`Talk to ${a.name}`,()=>log(localDialogue(map,a)),!!entry.pendingEncounter);
        button(actions,`Initiate encounter with ${a.name}`,()=>{entry=requestLivingEncounter(entry,map,{targetId:a.id,hostile:true});log(`Manually engaged ${a.name}.`);},!!entry.pendingEncounter);
    }
    if(!actions.childNodes.length)actions.append(node('p','Move next to a door, container, creature or remains.'));
    const encounter=$('localLabEncounter');encounter.replaceChildren();
    if(entry.pendingEncounter){encounter.append(node('p',`${entry.pendingEncounter.creature} · ${entry.pendingEncounter.count} participant(s)`));for(const status of ['victory','withdrawn','peaceful'])button(encounter,`Simulate ${status}`,()=>resolve(status));}else encounter.append(node('p','No pending encounter.'));
    $('localLabInventory').replaceChildren(node('p',entry.inventory.map(i=>i.name).join(', ')||'No recovered items'),node('p',`Weapons: ${entry.owned.weapon.map(id=>gw.getWeapon(id).name).join(', ')}`));
}
$('resetLab').onclick=reset;$('roundtripLab').onclick=()=>run(()=>{entry=JSON.parse(JSON.stringify(entry));entry=initializeLiving(entry,scene,()=>{throw Error('Reload must not reroll actors');});log('Serialized and restored the same world state.');});
document.addEventListener('keydown',e=>{if(e.target.closest?.('input,textarea,select')||!isMovementKey(e,'square'))return;e.preventDefault();const to=gridStep('square',entry.position,e);if(to)run(()=>move(to));});reset();
