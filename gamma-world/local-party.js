// Local exploration formation. No saved positions outside a local interior. The leader can backtrack
// through their own followers; the displaced follower yields to the square the leader just vacated.
import {scenePath,isBlocked} from './scenes.js';
import {activeSceneActors,living} from './living-encounters.js';
import {flood} from '../packages/gamma-world-rules/battlefield.js';
const key=p=>`${p.x},${p.y}`;
const members=e=>(e.party??[]).filter(m=>!m.dead);
const local=sc=>sc.interior&&sc.layout!=='hex';
export function localPartyActors(entry,scene){
    if(!entry||!local(scene)||entry.localParty?.sceneId!==scene.id)return [];
    return members(entry).flatMap(m=>{
        const pos=entry.localParty.positions[m.id];if(!pos)return [];
        return [{...m.character,...pos,id:`companion:${m.id}`,companionId:m.id,name:m.name,hp:Math.max(1,m.character.maxHp-(m.damage??0)),side:'left',ally:true}];
    });
}
export function followLocalParty(entry,scene,previous=null){
    if(!local(scene))return entry.localParty?{...entry,localParty:null}:entry;
    const old=entry.localParty?.sceneId===scene.id?entry.localParty.positions:{}, positions={}, occupied=new Set([...scene.blocked,...activeSceneActors(entry,scene).map(key),key(entry.position)]), pending=members(entry);
    const usable=p=>p&&!isBlocked(scene,p.x,p.y)&&!occupied.has(key(p));
    const nearby=()=>{
        const wall=new Set([...scene.blocked,...activeSceneActors(entry,scene).map(key)]);wall.delete(key(entry.position));
        const cells=flood({width:scene.cols,height:scene.rows,blocked:wall},entry.position);
        return [...cells.keys()].filter(k=>!occupied.has(k)).map(k=>{const [x,y]=k.split(',').map(Number);return {x,y};})[0];
    };
    // Reserve the positions of companions not yet processed, so a follower cannot walk through another.
    let trail=previous;
    for(let i=0;i<pending.length;i++){
        const m=pending[i], from=old[m.id], reserved=pending.slice(i+1).map(n=>old[n.id]).filter(Boolean).filter(p=>key(p)!==key(entry.position));
        const added=reserved.map(key).filter(k=>!occupied.has(k));for(const k of added)occupied.add(k);
        let pos=from;
        if(!usable(from))pos=usable(trail)?trail:nearby();
        else if(trail&&usable(trail)){
            const path=scenePath({...scene,blocked:occupied},from,trail);
            if(path?.length)pos=path[0];
        }
        for(const k of added)occupied.delete(k);
        if(pos&&usable(pos)){positions[m.id]={x:pos.x,y:pos.y};occupied.add(key(pos));}
        trail=from;
    }
    const next={sceneId:scene.id,positions};
    if(JSON.stringify(entry.localParty)===JSON.stringify(next))return entry;
    return {...entry,localParty:next};
}
export function rememberCombatParty(entry,state){
    if(state.status==='active'||!state.field?.sceneId||state.field.sceneId!==entry.scene)return entry;
    const ids=new Set(members(entry).map(m=>m.id)), positions={};
    for(const a of state.actors)if(a.companionId&&ids.has(a.companionId)&&living(a))positions[a.companionId]={x:a.x,y:a.y};
    return {...entry,localParty:{sceneId:entry.scene,positions}};
}
