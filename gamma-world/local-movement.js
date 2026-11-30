// One local action advances game time, companions and patrols together. UI animation speed is irrelevant.
import {baseMovement,characterMovement,restState} from '../packages/gamma-world-rules/index.js';
import {addMinutes} from './scenes.js';
import {advanceLiving,activeSceneActors,explorationPath} from './living-encounters.js';
import {localGeometry,interactObject} from './local-interactions.js';
import {followLocalParty,localPartyActors} from './local-party.js';
export function advanceLocalTime(entry,seconds){
    if(!Number.isFinite(seconds)||seconds<0)throw Error('Invalid local time');
    const total=(entry.localSecondRemainder??0)+seconds,minutes=Math.floor(total/60);
    return addMinutes({...entry,localSecondRemainder:total-minutes*60,awake:(entry.awake??0)+minutes},minutes);
}
export function localStepSeconds(entry,scene,character,to){
    const meters=Math.hypot(to.x-entry.position.x,to.y-entry.position.y)*scene.cellMeters;
    const speed=characterMovement(character,baseMovement(character))*(restState(entry.awake??0).exhausted ? .5 : 1);
    if(!Number.isFinite(speed)||speed<=0)throw Error('The survivor cannot move');
    return meters*10/speed;
}
export function moveLocal(entry,scene,character,to){
    if(entry.encounter||entry.pendingEncounter||character.hp<=0)throw Error('The survivor cannot explore right now');
    const map=localGeometry(entry,scene);
    if(explorationPath(map,activeSceneActors(entry,map),entry.position,to)?.length!==1)throw Error('The route is blocked by an actor or wall.');
    const seconds=localStepSeconds(entry,map,character,to);
    const moved=followLocalParty(advanceLocalTime({...entry,position:to,steps:(entry.steps??0)+1},seconds),map,entry.position);
    return advanceLiving(moved,map,{elapsedSeconds:seconds,otherOccupants:localPartyActors(moved,map)});
}
export function actLocal(entry,scene,id){
    const changed=interactObject(entry,scene,id);
    if(changed===entry)return {entry,detected:null};
    const next=advanceLocalTime(changed,5),map=localGeometry(next,scene);
    return advanceLiving(next,map,{elapsedSeconds:5,otherOccupants:localPartyActors(next,map)});
}
