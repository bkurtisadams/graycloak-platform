import {rememberSight,hazardStep,searchArea,discoveryState} from './discovery.js';
// One local action advances game time, companions and patrols together. UI animation speed is irrelevant.
import {baseMovement,characterMovement,restState,withLoad} from '../packages/gamma-world-rules/index.js';
import {addMinutes} from './scenes.js';
import {advanceLiving,activeSceneActors,explorationPath} from './living-encounters.js';
import {localGeometry,interactObject} from './local-interactions.js';
import {followLocalParty,localPartyActors} from './local-party.js';
export function advanceLocalTime(entry,seconds){
    if(!Number.isFinite(seconds)||seconds<0)throw Error('Invalid local time');
    const total=(entry.localSecondRemainder??0)+seconds,minutes=Math.floor(total/60);
    return addMinutes({...entry,localSecondRemainder:total-minutes*60,awake:(entry.awake??0)+minutes},minutes);
}
// Indoors (GW 1e, SEARCH MOVEMENT): searching is 1 m a 10-second search turn for a walking man, a twelfth of his
// 12 m normal rate, and includes a thorough look around; load slows it in the same proportion. Travelling is the
// normal rate and walks past hidden things (Kurt's ruling, 3 Dec 2026, as for route travel).
export const SEARCH_FRACTION=1/12;
export function localStepSeconds(entry,scene,character,to,pace='travel'){
    const meters=Math.hypot(to.x-entry.position.x,to.y-entry.position.y)*scene.cellMeters;
    const members=(entry.party??[]).filter(m=>!m.dead).map(m=>withLoad(m.character,m.owned,m.inventory));
    const speed=Math.min(...[character,...members].map(c=>characterMovement(c,baseMovement(c))))*(restState(entry.awake??0).exhausted ? .5 : 1);
    if(!Number.isFinite(speed)||speed<=0)throw Error('The survivor cannot move');
    return meters*10/(pace==='search'?speed*SEARCH_FRACTION:speed);
}
export function moveLocal(entry,scene,character,to,rng=Math.random,{pace='travel'}={}){
    if(entry.encounter||entry.pendingEncounter||character.hp<=0)throw Error('The survivor cannot explore right now');
    const map=localGeometry(entry,scene);
    if(explorationPath(map,activeSceneActors(entry,map),entry.position,to)?.length!==1)throw Error('The route is blocked by an actor or wall.');
    const seconds=localStepSeconds(entry,map,character,to,pace);
    // Searching looks before it steps: what is hidden within reach of where the survivor stands is found, and a pit
    // found in the square ahead stops the step.
    let found=[];
    if(pace==='search'&&map.exploration){
        const before=new Set(discoveryState(entry,map).found??[]),r=searchArea(entry,map,character);
        found=r.news.filter(n=>n!=='Nothing new found nearby.');entry=r.entry;
        const pit=(map.exploration.hazards??[]).find(h=>h.kind==='pit'&&!before.has(h.id)&&(discoveryState(entry,map).found??[]).includes(h.id)&&h.x===to.x&&h.y===to.y);
        if(pit)return {entry,detected:null,news:[...found,`You stop short of ${pit.name}.`],stop:true};
    }
    const moved=followLocalParty(advanceLocalTime({...entry,position:to,steps:(entry.steps??0)+1},seconds),map,entry.position);
    const r=finishExploration(moved,map,character,seconds,rng,true);
    return found.length?{...r,news:[...found,...(r.news??[])]}:r;
}
export function actLocal(entry,scene,id,character=null,rng=Math.random){
    const changed=interactObject(entry,scene,id,character);
    if(changed===entry)return {entry,detected:null};
    const next=advanceLocalTime(changed,5),map=localGeometry(next,scene);
    return character?finishExploration(next,map,character,5,rng):advanceLiving(next,map,{elapsedSeconds:5,otherOccupants:localPartyActors(next,map)});
}

function finishExploration(entry,map,c,seconds,rng,entered=false){
    const h=hazardStep(entry,map,c,seconds,rng,{entered});
    const next=rememberSight(h.entry,map,c);
    const r=h.dead?{entry:next,detected:null}:advanceLiving(next,map,{elapsedSeconds:seconds,otherOccupants:localPartyActors(next,map)});
    return {...r,news:h.news,stop:h.stop||h.dead};
}
export function searchLocal(entry,scene,c,rng=Math.random){
    const map=localGeometry(entry,scene), result=searchArea(entry,map,c);
    const r=finishExploration(advanceLocalTime(result.entry,10),map,c,10,rng);
    return {...r,news:[...result.news,...r.news]};
}
