import {owned} from './settlement.js';
import {addItems,takeFrom,randomID} from './items.js';
import {getWeapon,getArmor,isStackable} from '../packages/gamma-world-rules/index.js';
// Transfer loose items without changing the existing single-owner weapon/armor model. A stack moves whole and merges
// into a matching stack on the other side.
export function transferLoad(entry, companionId, index, returning=false){
 if(entry.encounter||entry.pendingEncounter)throw Error('Finish the encounter first');
 const next=structuredClone(entry), member=(next.party??[]).find(m=>m.id===companionId&&!m.dead);
 if(!member)throw Error('Companion unavailable');
 member.inventory??=[];next.inventory??=[];
 const from=returning?member.inventory:next.inventory;
 if(!Number.isInteger(index)||index<0||index>=from.length)throw Error('Item unavailable');
 const [item]=from.splice(index,1);
 if(returning)next.inventory=addItems(next.inventory,item);else member.inventory=addItems(member.inventory,item);
 return next;
}
// Loose cargo may be cached on the ground, then recovered at the same location.
// Preserve original item uids and artifact metadata rather than regenerating contents.
export function groundCargo(entry){return (entry.groundCargo??[]).filter(x=>x.scene===(entry.scene??'legacy')&&x.x===entry.position.x&&x.y===entry.position.y);}
// Puts an item on the ground here; a stackable item joins a pile of the same kind already lying here.
function onGround(entry,item){
 const here=groundCargo(entry).find(x=>isStackable(item)&&isStackable(x.item)&&x.item.id===item.id);
 if(here)return {...entry,groundCargo:entry.groundCargo.map(x=>x===here?{...x,item:{...x.item,qty:(x.item.qty??1)+(item.qty??1)}}:x)};
 // Piles in shared places can be seen by every character, so the id is random, not a per-character count.
 const id=randomID();
 return {...entry,groundCargo:[...(entry.groundCargo??[]),{id,scene:entry.scene??'legacy',x:entry.position.x,y:entry.position.y,item}]};
}
export function dropCargo(entry,index){
 if(entry.encounter||entry.pendingEncounter)throw Error('Finish the encounter first');
 if(!Number.isInteger(index)||index<0||index>=(entry.inventory??[]).length)throw Error('Item unavailable');
 const item=entry.inventory[index];
 return onGround({...entry,inventory:entry.inventory.filter((_,i)=>i!==index)},structuredClone(item));
}
export function recoverCargo(entry,id){
 if(entry.encounter||entry.pendingEncounter)throw Error('Finish the encounter first');
 const found=groundCargo(entry).find(x=>x.id===id);if(!found)throw Error('Return to the dropped item first');
 const rest=entry.groundCargo.filter(x=>x.id!==id), gear=found.item.gear;
 // A dropped weapon or armour goes back to the owned list, not the loose-item inventory.
 if(gear){const o=structuredClone(owned(entry)),key=found.item.weaponId??found.item.armorId;if(!o[gear].includes(key))o[gear].push(key);return {...entry,owned:o,groundCargo:rest};}
 return {...entry,inventory:addItems(entry.inventory??[],structuredClone(found.item)),groundCargo:rest};
}
// Drops n out of one instance (a stack of antidotes, say), or the whole of it.
export function dropItems(entry,uid,n=1){
 if(entry.encounter||entry.pendingEncounter)throw Error('Finish the encounter first');
 const {list,taken}=takeFrom(entry.inventory??[],uid,n);
 return onGround({...entry,inventory:list},structuredClone(taken));
}
// Drops one particular item (an Ancient device, say) by its uid.
export function dropItem(entry,uid){
 const index=(entry.inventory??[]).findIndex(i=>i.uid===uid);
 if(index<0)throw Error('Item unavailable');
 return dropCargo(entry,index);
}
// Drops an owned weapon or armour that is not in use. It lies on the ground here like any other cargo.
export function dropGear(entry,kind,id){
 if(entry.encounter||entry.pendingEncounter)throw Error('Finish the encounter first');
 if(!['weapon','armor'].includes(kind)||id==='none')throw Error('Nothing to drop');
 const o=structuredClone(owned(entry));
 if(!o[kind].includes(id))throw Error('Equipment is not owned');
 if(entry.record.equipment[kind+'Id']===id)throw Error(kind==='weapon'?'Put the weapon away before dropping it':'Take the armour off before dropping it');
 o[kind]=o[kind].filter(x=>x!==id);
 const def=kind==='weapon'?getWeapon(id):getArmor(id);
 return onGround({...entry,owned:o},{id:`${kind}-${id}`,name:def.name,gear:kind,[kind==='weapon'?'weaponId':'armorId']:id});
}
