import { addItems } from './items.js';
import {isRevealed} from './discovery.js';
// Persistent, scene-keyed interactions. Loot contents are authored once, not rerolled.
import {sceneActors,living} from './living-encounters.js';
import {getWeapon,authorizeRobot} from '../packages/gamma-world-rules/index.js';
const key=p=>`${p.x},${p.y}`;
const nearby=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<=1.01;
const records=(entry,scene)=>entry?.localObjects?.[scene.id]??{};
export function localObjects(entry,scene){
    return [...(scene.objects??[]),...sceneActors(entry,scene).filter(a=>!living(a)&&!a.fled&&!a.disintegrated).map(a=>({id:`corpse:${a.id}`,kind:'corpse',name:a.captive?`${a.name}, bound prisoner`:`${a.name} remains`,x:a.x,y:a.y,items:a.equipment?.weaponId?[{id:`salvage:${a.id}`,name:`Recovered ${getWeapon(a.equipment.weaponId).name}`,weaponId:a.equipment.weaponId}]:[]}))].filter(o=>isRevealed(entry,scene,o)).map(o=>({...o,...records(entry,scene)[o.id]}));
}
export function localGeometry(entry,scene){
    const doors=(scene.objects??[]).filter(o=>o.kind==='door');if(!doors.length)return scene;
    const blocked=new Set(scene.blocked), saved=records(entry,scene);
    for(const o of doors)if(!(saved[o.id]?.open??o.open))blocked.add(key(o));
    return {...scene,blocked};
}
export function availableObjects(entry,scene){return localObjects(entry,scene).filter(o=>nearby(entry.position,o));}
export function interactObject(entry,scene,id,character=null){
    if(entry.encounter||entry.pendingEncounter)throw Error('Finish the encounter first');
    const o=availableObjects(entry,scene).find(o=>o.id===id);if(!o)throw Error('Move next to the object first');
    let patch, inventory=entry.inventory??[], owned=entry.owned;
    if(o.kind==='door'){
        if(o.security && !o.open && !o.authorized){
            const stage = Math.max(0,...inventory.filter(i=>i.credential?.valid===true).map(i=>i.credential.stage));
            const species=character?.species;
            // Conservative referee policy: any physical mutation blocks this installation's scanner.
            const visibleMutation=(character?.mutations??[]).some(m=>m.startsWith('physical-'));
            // Say which test failed (v0.6.71): the card, or the scanner's view of the bearer.
            // A living guard at the door says so first (the annex's security robotoid, v0.6.73).
            const guard=o.security.guard&&sceneActors(entry,scene).find(a=>a.id===o.security.guard&&living(a));
            const guardWord=guard?`${guard.name} turns its sensors on you. `:'';
            if(!authorizeRobot({species,visibleMutation,stage,valid:stage>0,unit:o.security.unit}))throw Error(guardWord+(stage<=0?'Access denied: no valid clearance card.':authorizeRobot({species:'psh',stage,valid:true,unit:o.security.unit})?'Access denied: the scanner accepts only unmutated humans.':'Access denied: your clearance is too low for this door.'));
        }
        if(o.open&&(key(entry.position)===key(o)||sceneActors(entry,scene).some(a=>living(a)&&key(a)===key(o))||entry.localParty?.sceneId===scene.id&&Object.values(entry.localParty.positions).some(p=>key(p)===key(o))))throw Error('Doorway occupied');
        patch={open:!o.open,...(o.security?{authorized:true}:{})};
    }else{
        if(o.searched)return entry;
        patch={searched:true};
        for(const item of o.items??[]){
            if(item.weaponId){owned={...(owned??{weapon:[entry.record?.equipment?.weaponId].filter(Boolean),armor:['none',entry.record?.equipment?.armorId].filter(Boolean)}),weapon:[...new Set([...(owned?.weapon??[entry.record?.equipment?.weaponId].filter(Boolean)),item.weaponId])]};}
            else inventory=addItems(inventory,{...item,sourceId:item.id});
        }
    }
    return {...entry,inventory,owned,localObjects:{...entry.localObjects,[scene.id]:{...records(entry,scene),[id]:patch}}};
}
