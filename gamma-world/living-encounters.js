// Local-scene encounter lifecycle, independent of DOM and storage. Patrol/detection distances
// are explicit automated-referee policies, not printed Gamma World aggro rules.
import { createSceneEnemy, lineOfSight, sceneField, baseMovement, characterMovement } from '../packages/gamma-world-rules/index.js';
import { scenePath, isBlocked } from './scenes.js';
const key = p => `${p.x},${p.y}`;
// A foe taken prisoner (tied up, v0.6.76) is gone from the scene like one that fled.
export const living = a => a.hp > 0 && !a.fled && !a.captive;
const distance = (scene,a,b) => Math.hypot(a.x-b.x,a.y-b.y)*(scene.cellMeters??3);
const groups = scene => scene.living?.groups ?? (scene.living ? [{id:'default',...scene.living}] : []);
const groupOf = a => a.groupId ?? 'default';
const members = (actors,id) => actors.filter(a=>living(a)&&groupOf(a)===id);
export function initializeLiving(entry, scene, rng=Math.random) {
    if(!scene.living) return entry;
    const old=entry.livingScenes?.[scene.id];
    if(old&&old.rev===scene.rev) return entry;
    const used=new Set(entry.position?[key(entry.position)]:[]);
    const actors=groups(scene).flatMap(g=>(g.spawns??[]).map((p,index)=>{
        const saved=old?.actors?.find(a=>a.id===p.id);
        const actor={...(saved??createSceneEnemy(g.creature,p.id,p.x,p.y,{rng,index,definition:g.definition??null})),...(g.id==='default'?{}:{groupId:g.id}),...(p.name?{name:p.name}:{}),patrol:structuredClone(p.patrol??[]),patrolIndex:(saved?.patrolIndex??0)%Math.max(1,p.patrol?.length??0)};
        if(g.id==='default')delete actor.groupId;
        if(living(actor)){
            if(isBlocked(scene,actor.x,actor.y)||used.has(key(actor))){
                const cells=[];for(let y=0;y<scene.rows;y++)for(let x=0;x<scene.cols;x++)if(!isBlocked(scene,x,y)&&!used.has(`${x},${y}`))cells.push({x,y});
                cells.sort((a,b)=>distance(scene,actor,a)-distance(scene,actor,b));
                if(!cells.length)throw Error('No free square for local actor');Object.assign(actor,cells[0]);
            }
            used.add(key(actor));
        }
        return actor;
    }));
    return {...entry,livingScenes:{...entry.livingScenes,[scene.id]:{...old,rev:scene.rev,actors,suppressed:old?.suppressed??false,pacified:old?.pacified??false}}};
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
    if(!living(actor)||distance(scene,actor,position)>range+1e-8)return false;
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
const groupState=(old,id)=>id==='default'?old:(old.groups?.[id]??{});
function setGroup(old,id,patch){return id==='default'?{...old,...patch}:{...old,groups:{...old.groups,[id]:{...groupState(old,id),...patch}}};}
export const localDialogue=(scene,actor)=>groups(scene).find(g=>g.id===groupOf(actor))?.dialogue??'They have nothing to tell you right now.';
export function localDisposition(entry,scene,actor){
    const g=groups(scene).find(g=>g.id===groupOf(actor));
    if(actor?.provoked)return 'hostile';
    return groupState(entry?.livingScenes?.[scene.id]??{},groupOf(actor)).pacified?'neutral':g?.disposition??'neutral';
}
const pending=(scene,g,actors,hostile)=>({creature:g.creature,...(g.definition?{definition:g.definition}:{}),count:members(actors,g.id).length,livingScene:scene.id,groupId:g.id,hostile});
export function advanceLiving(entry,scene,{otherOccupants=[],elapsedSeconds=null}={}) {
    let old=entry.livingScenes?.[scene.id];
    if(!scene.living||!old||entry.encounter||entry.pendingEncounter)return {entry,detected:null};
    let actors=old.actors;
    const check=()=>{
        for(const g of groups(scene)){
            const seen=detection(scene,members(actors,g.id),entry.position,g.detectionMeters??12), st=groupState(old,g.id);
            if(st.suppressed&&!seen)old=setGroup(old,g.id,{suppressed:false});
            const provoked=members(actors,g.id).some(a=>a.provoked&&living(a));
            if(seen&&(provoked||g.disposition!=='friendly'&&g.disposition!=='neutral'&&!st.pacified)&&!st.suppressed)return {g,seen};
        }
        return null;
    };
    let contact=check();
    if(!contact){
        if(elapsedSeconds==null)actors=patrolStep(scene,actors,entry.position,otherOccupants);
        else {
            actors=structuredClone(actors);
            // Accumulate distance rather than tying patrol speed to animation frames.
            for(const actor of actors){if(!living(actor)||!actor.patrol?.length)continue;actor.patrolCredit=(actor.patrolCredit??0)+elapsedSeconds*baseMovement(actor)/10;}
            for(let i=0;i<100;i++){
                const eligible=actors.filter(a=>living(a)&&a.patrol?.length&&a.patrolCredit>=(scene.cellMeters??3));
                if(!eligible.length)break;
                let progressed=false;
                for(const a of eligible){
                    const goal=a.patrol[(a.patrolIndex+1)%a.patrol.length];
                    const path=explorationPath({...scene,blocked:new Set([...scene.blocked,key(entry.position)])},[...actors.filter(b=>b.id!==a.id&&living(b)),...otherOccupants],a,goal);
                    const step=path?.[0], cost=step?distance(scene,a,step):scene.cellMeters??3;
                    if(a.patrolCredit+1e-8<cost)continue;
                    progressed=true;a.patrolCredit-=cost;if(step)Object.assign(a,step);if(key(a)===key(goal))a.patrolIndex=(a.patrolIndex+1)%a.patrol.length;
                }
                contact=check();if(contact)break;
                if(!progressed)break;
            }
        }
        contact??=check();
        if(contact&&elapsedSeconds!=null)for(const a of actors)if(a.patrolCredit!=null)a.patrolCredit=Math.min(a.patrolCredit,(scene.cellMeters??3)*Math.SQRT2);
    }
    const next={...entry,livingScenes:{...entry.livingScenes,[scene.id]:{...old,actors}}};
    // Being seen opens a meeting, whatever the group's disposition: the reaction roll decides (ruling: reaction rolls
    // at every meeting, 27 Nov 2026; applied to facility creatures 3 Dec 2026). Only the player's own Initiate is hostile.
    // A guard provoked by an earlier fight attacks on sight (kill on sight).
    if(contact)next.pendingEncounter=pending(scene,contact.g,actors,members(actors,contact.g.id).some(a=>a.provoked&&living(a)));
    return {entry:next,detected:contact?.seen??null};
}
export function requestLivingEncounter(entry,scene,{hostile,targetId=null}={}) {
    if(entry.encounter||entry.pendingEncounter||!scene.living)return entry;
    const actors=sceneActors(entry,scene), target=targetId?actors.find(a=>a.id===targetId&&living(a)):actors.find(a=>living(a)&&!['friendly','neutral'].includes(groups(scene).find(g=>g.id===groupOf(a))?.disposition));
    const g=target&&groups(scene).find(g=>g.id===groupOf(target));
    if(!g)return entry;
    return {...entry,pendingEncounter:pending(scene,g,actors,hostile??g.disposition==='hostile')};
}
export function livingField(entry,scene) {
    const field=sceneField(scene,entry.position);
    if(entry.localParty?.sceneId===scene.id)field.allyPositions=(entry.party??[]).filter(m=>!m.dead).map(m=>entry.localParty.positions[m.id]??null);
    if(entry.pendingEncounter?.livingScene!==scene.id)return field;
    const id=entry.pendingEncounter.groupId??'default', actors=activeSceneActors(entry,scene);
    // Guards near the fight stand by in it (a group with intervenes: metres): they step in against whoever strikes first.
    const fighting=members(actors,id), near=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))*(scene.cellMeters??3);
    const bystanders=actors.filter(a=>groupOf(a)!==id&&!a.provoked&&groups(scene).find(g=>g.id===groupOf(a))?.intervenes>0&&[entry.position,...fighting].some(b=>b&&near(a,b)<=groups(scene).find(g=>g.id===groupOf(a)).intervenes));
    return {...field,livingScene:scene.id,sceneActors:fighting,...(bystanders.length?{bystanders:structuredClone(bystanders)}:{}),blocked:[...field.blocked,...actors.filter(a=>groupOf(a)!==id&&!bystanders.includes(a)).map(a=>({x:a.x,y:a.y}))]};
}
export function finishLiving(entry,state) {
    const id=state.field?.livingScene, old=entry.livingScenes?.[id];
    if(!id||!old||state.status==='active')return entry;
    // A guard that stood by keeps its post; one that stepped in on the survivor's side is written back as it stood (its
    // damage) without the fight's side; one turned against the survivor stays provoked: hostile from now on.
    const participants=state.actors.filter(a=>a.side==='right'&&!a.standby||a.guard&&!a.standby).map(a=>a.guard?(({side,ally,standby,...rest})=>rest)(a):a);
    const actors=old.actors.map(a=>{const b=participants.find(x=>x.id===a.id);return b?{...a,...structuredClone(b),dying:false,acted:false}:a;});
    let updated={...old,actors};
    for(const g of new Set(participants.map(groupOf)))updated=setGroup(updated,g,{suppressed:state.status==='withdrawn',pacified:!!groupState(old,g).pacified||state.status==='peaceful'});
    return {...entry,livingScenes:{...entry.livingScenes,[id]:updated}};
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
    const player=state.actors.find(a=>a.id==='player'),speed=characterMovement(player,baseMovement(player));
    const result=advanceLiving({...entry,position:to},scene,{otherOccupants:allies,elapsedSeconds:distance(scene,entry.position,to)*10/Math.max(.1,speed)});
    const actors=state.actors.map(a=>a.id==='player'?{...a,...to}:a.side==='right'?sceneActors(result.entry,scene).find(b=>a.id===b.id)??a:a);
    return {...result,state:{...state,actors}};
}
