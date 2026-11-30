// Persistent, scene-keyed interactions. Loot contents are authored once, not rerolled.
import {sceneActors,living} from './living-encounters.js';
import {getWeapon} from '../packages/gamma-world-rules/index.js';
const key=p=>`${p.x},${p.y}`;
const nearby=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<=1.01;
const records=(entry,scene)=>entry?.localObjects?.[scene.id]??{};
export function localObjects(entry,scene){
    return [...(scene.objects??[]),...sceneActors(entry,scene).filter(a=>!living(a)&&!a.fled).map(a=>({id:`corpse:${a.id}`,kind:'corpse',name:`${a.name} remains`,x:a.x,y:a.y,items:a.equipment?.weaponId?[{id:`salvage:${a.id}`,name:`Recovered ${getWeapon(a.equipment.weaponId).name}`,weaponId:a.equipment.weaponId}]:[]}))].map(o=>({...o,...records(entry,scene)[o.id]}));
}
export function localGeometry(entry,scene){
    const doors=(scene.objects??[]).filter(o=>o.kind==='door');if(!doors.length)return scene;
    const blocked=new Set(scene.blocked), saved=records(entry,scene);
    for(const o of doors)if(!(saved[o.id]?.open??o.open))blocked.add(key(o));
    return {...scene,blocked};
}
export function availableObjects(entry,scene){return localObjects(entry,scene).filter(o=>nearby(entry.position,o));}
export function interactObject(entry,scene,id){
    if(entry.encounter||entry.pendingEncounter)throw Error('Finish the encounter first');
    const o=availableObjects(entry,scene).find(o=>o.id===id);if(!o)throw Error('Move next to the object first');
    let patch, inventory=entry.inventory??[], owned=entry.owned;
    if(o.kind==='door'){
        if(o.open&&(key(entry.position)===key(o)||sceneActors(entry,scene).some(a=>living(a)&&key(a)===key(o))||entry.localParty?.sceneId===scene.id&&Object.values(entry.localParty.positions).some(p=>key(p)===key(o))))throw Error('Doorway occupied');
        patch={open:!o.open};
    }else{
        if(o.searched)return entry;
        patch={searched:true};
        for(const item of o.items??[]){
            if(item.weaponId){owned={...(owned??{weapon:[entry.record?.equipment?.weaponId].filter(Boolean),armor:['none',entry.record?.equipment?.armorId].filter(Boolean)}),weapon:[...new Set([...(owned?.weapon??[entry.record?.equipment?.weaponId].filter(Boolean)),item.weaponId])]};}
            else inventory=[...inventory,{...item,id:`${scene.id}:${o.id}:${item.id}`,sourceId:item.id}];
        }
    }
    return {...entry,inventory,owned,localObjects:{...entry.localObjects,[scene.id]:{...records(entry,scene),[id]:patch}}};
}
