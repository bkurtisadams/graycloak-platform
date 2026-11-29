// Local-scene encounter lifecycle, independent of DOM and storage. Patrol/detection distances
// are explicit automated-referee policies, not printed Gamma World aggro rules.
import { createSceneEnemy, lineOfSight, sceneField } from '../packages/gamma-world-rules/index.js';
import { scenePath, isBlocked } from './scenes.js';
const key = p => `${p.x},${p.y}`;
export const living = a => a.hp > 0 && !a.fled;
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y)*3;
export function initializeLiving(entry, scene, rng=Math.random) {
    if(!scene.living) return entry;
    const old=entry.livingScenes?.[scene.id];
    if(old?.rev===scene.rev) return entry;
    const actors=scene.living.spawns.map((p,index)=>({...createSceneEnemy(scene.living.creature,p.id,p.x,p.y,{rng,index}),patrol:structuredClone(p.patrol??[]),patrolIndex:0}));
    return {...entry,livingScenes:{...entry.livingScenes,[scene.id]:{rev:scene.rev,actors,suppressed:false,pacified:false}}};
}
export const sceneActors = (entry,scene) => entry?.livingScenes?.[scene.id]?.actors ?? [];
export const activeSceneActors = (entry,scene) => sceneActors(entry,scene).filter(living);
export function movementScene(scene, actors) {
    return {...scene,blocked:new Set([...scene.blocked,...actors.filter(living).map(key)])};
}
export function explorationPath(scene,actors,from,to,cost=null) {
    return scenePath(movementScene(scene,actors),from,to,cost);
}
// Line of sight, not omniscient detection. Both sides still use the existing first-strike rules on engagement.
export function detects(scene,actor,position,range=12) {
    if(!living(actor)||distance(actor,position)>range+1e-8)return false;
    return lineOfSight({blocked:[...scene.blocked].map(k=>{const [x,y]=k.split(',').map(Number);return {x,y};})},actor,position);
}
// The clock advances on a completed exploration step, not on mouse movements or rendering.
// Patrols stop at occupied squares and never walk through walls or cut corners.
export function patrolStep(scene,actors,position,otherOccupants=[]) {
    const next=structuredClone(actors);
    for(const a of next) {
        if(!living(a)||!a.patrol?.length)continue;
        const goal=a.patrol[(a.patrolIndex+1)%a.patrol.length];
        const occupied=[...next.filter(b=>b.id!==a.id && living(b)),...otherOccupants];
        const path=explorationPath({...scene,blocked:new Set([...scene.blocked,key(position)])},occupied,a,goal);
        const step=path?.[0];
        if(step)Object.assign(a,step);
        if(key(a)===key(goal))a.patrolIndex=(a.patrolIndex+1)%a.patrol.length;
    }
    return next;
}
export function detection(scene,actors,position,range) {
    return actors.find(a=>detects(scene,a,position,range));
}
export function advanceLiving(entry,scene,{otherOccupants=[]}={}) {
    const old=entry.livingScenes?.[scene.id];
    if(!scene.living||!old||entry.encounter||entry.pendingEncounter)return {entry,detected:null};
    // Check the player's completed step before patrols move; then check their new positions.
    const range=scene.living.detectionMeters??12;
    const first=detection(scene,old.actors,entry.position,range);
    const actors=first&&!old.suppressed&&!old.pacified?old.actors:patrolStep(scene,old.actors,entry.position,otherOccupants);
    const seen=first??detection(scene,actors,entry.position,range);
    // After withdrawing, don't immediately restart the fight. Leave detection range to rearm.
    const suppressed=old.suppressed && !!seen;
    const detected=!old.pacified&&!suppressed&&seen?seen:null;
    const next={...entry,livingScenes:{...entry.livingScenes,[scene.id]:{...old,actors,suppressed}}};
    if(detected)next.pendingEncounter={creature:scene.living.creature,count:actors.filter(living).length,livingScene:scene.id,hostile:scene.living.disposition==='hostile'};
    return {entry:next,detected};
}
export function requestLivingEncounter(entry,scene,{hostile=scene.living?.disposition==='hostile'}={}) {
    if(entry.encounter||entry.pendingEncounter||!scene.living||!activeSceneActors(entry,scene).length)return entry;
    return {...entry,pendingEncounter:{creature:scene.living.creature,count:activeSceneActors(entry,scene).length,livingScene:scene.id,hostile}};
}
export function livingField(entry,scene) {
    const field=sceneField(scene,entry.position);
    if(entry.pendingEncounter?.livingScene!==scene.id)return field;
    return {...field,livingScene:scene.id,sceneActors:activeSceneActors(entry,scene)};
}
// At completion, combat positions and wounds win. Dead/fled actors never respawn on a reload.
// Actors who fled are treated as departed from this local site. A peaceful meeting pacifies the group.
export function finishLiving(entry,state) {
    const id=state.field?.livingScene, old=entry.livingScenes?.[id];
    if(!id||!old||state.status==='active')return entry;
    const actors=old.actors.map(a=>{const b=state.actors.find(x=>x.id===a.id&&x.side==='right');return b?{...a,...structuredClone(b),dying:false,acted:false}:a;});
    return {...entry,livingScenes:{...entry.livingScenes,[id]:{...old,actors,suppressed:state.status==='withdrawn',pacified:old.pacified||state.status==='peaceful'}}};
}

// A laboratory scenario uses the same patrol and detection code but never touches localStorage.
export function labLivingScene(state,hostile=true,range=12) {
    return {id:'lab-exploration',rev:1,layout:'square',cols:state.width,rows:state.height,cellMeters:3,
        blocked:new Set(state.blocked.map(key)),living:{creature:state.actors.find(a=>a.side==='right')?.creatureKey,disposition:hostile?'hostile':'wary',detectionMeters:range}};
}
export function startLabExploration(state,scene) {
    const actors=state.actors.filter(a=>a.side==='right').map(a=>{
        const options=[{x:a.x+1,y:a.y},{x:a.x,y:a.y+1},{x:a.x-1,y:a.y},{x:a.x,y:a.y-1}];
        const goal=options.find(p=>!isBlocked(scene,p.x,p.y)&&!state.actors.some(b=>living(b)&&key(b)===key(p)));
        const patrol=goal?[{x:a.x,y:a.y},goal]:[{x:a.x,y:a.y}];
        return {...structuredClone(a),patrol,patrolIndex:0};
    });
    const p=state.actors.find(a=>a.id==='player');
    return {position:{x:p.x,y:p.y},livingScenes:{[scene.id]:{rev:1,actors,suppressed:false,pacified:false}}};
}
export function labExplorationStep(state,scene,entry,to) {
    const allies=state.actors.filter(a=>a.side==='left'&&a.id!=='player'&&living(a));
    const path=explorationPath(scene,[...sceneActors(entry,scene),...allies],entry.position,to);
    if(path?.length!==1)throw Error('Exploration step blocked');
    const result=advanceLiving({...entry,position:to},scene,{otherOccupants:allies});
    const actors=state.actors.map(a=>a.id==='player'?{...a,...to}:a.side==='right'?sceneActors(result.entry,scene).find(b=>a.id===b.id)??a:a);
    return {...result,state:{...state,actors}};
}
