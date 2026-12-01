import {owned} from './settlement.js';
import {getWeapon,getArmor} from '../packages/gamma-world-rules/index.js';
// Transfer loose items without changing the existing single-owner weapon/armor model.
export function transferLoad(entry, companionId, index, returning=false){
 if(entry.encounter||entry.pendingEncounter)throw Error('Finish the encounter first');
 const next=structuredClone(entry), member=(next.party??[]).find(m=>m.id===companionId&&!m.dead);
 if(!member)throw Error('Companion unavailable');
 member.inventory??=[];next.inventory??=[];
 const from=returning?member.inventory:next.inventory,to=returning?next.inventory:member.inventory;
 if(!Number.isInteger(index)||index<0||index>=from.length)throw Error('Item unavailable');
 // The existing combat, repair, and artifact UI assumes these functional items remain with the survivor.
 if(!returning&&(from[index].artifact||from[index].antidote||['hydrogen-cell','spare-part','supplies'].includes(from[index].id)))throw Error('This item must remain with the survivor for its current gameplay functions');
 to.push(...from.splice(index,1));return next;
}
// Loose cargo may be cached on the ground, then recovered at the same location.
// Preserve original item IDs and artifact metadata rather than regenerating contents.
export function groundCargo(entry){return (entry.groundCargo??[]).filter(x=>x.scene===(entry.scene??'legacy')&&x.x===entry.position.x&&x.y===entry.position.y);}
export function dropCargo(entry,index){
 if(entry.encounter||entry.pendingEncounter)throw Error('Finish the encounter first');
 const next=structuredClone(entry);
 if(!Number.isInteger(index)||index<0||index>=next.inventory.length)throw Error('Item unavailable');
 const [item]=next.inventory.splice(index,1);
 // The unique outpost artifact is also the existing quest completion marker.
 if(item.artifact||item.id==='supplies')throw Error('This item is tied to existing campaign state and cannot yet be dropped');
 const id=(next.groundCargoSerial??0)+1;
 next.groundCargoSerial=id;next.groundCargo=[...(next.groundCargo??[]),{id,scene:next.scene??'legacy',x:next.position.x,y:next.position.y,item}];return next;
}
export function recoverCargo(entry,id){
 if(entry.encounter||entry.pendingEncounter)throw Error('Finish the encounter first');
 const found=groundCargo(entry).find(x=>x.id===id);if(!found)throw Error('Return to the dropped item first');
 const rest=entry.groundCargo.filter(x=>x.id!==id), gear=found.item.gear;
 // A dropped weapon or armour goes back to the owned list, not the loose-item inventory.
 if(gear){const o=structuredClone(owned(entry)),key=found.item.weaponId??found.item.armorId;if(!o[gear].includes(key))o[gear].push(key);return {...entry,owned:o,groundCargo:rest};}
 return {...entry,inventory:[...(entry.inventory??[]),structuredClone(found.item)],groundCargo:rest};
}
// Drops n carried items with the same id (the character sheet groups alike supplies into one row). Last ones first, so
// indices stay valid; each becomes its own ground cargo entry and is recovered one at a time.
export function dropItems(entry,itemId,n=1){
 const count=(entry.inventory??[]).filter(i=>!i.artifact&&i.id===itemId).length;
 if(!Number.isInteger(n)||n<1||n>count)throw Error(`You carry ${count} of these`);
 let next=entry;
 for(let k=0;k<n;k++){const index=next.inventory.findLastIndex(i=>!i.artifact&&i.id===itemId);next=dropCargo(next,index);}
 return next;
}
// Drops an owned weapon or armour that is not in use. It lies on the ground here like any other cargo.
export function dropGear(entry,kind,id){
 if(entry.encounter||entry.pendingEncounter)throw Error('Finish the encounter first');
 if(!['weapon','armor'].includes(kind)||id==='none')throw Error('Nothing to drop');
 const o=structuredClone(owned(entry));
 if(!o[kind].includes(id))throw Error('Equipment is not owned');
 if(entry.record.equipment[kind+'Id']===id)throw Error(kind==='weapon'?'Put the weapon away before dropping it':'Take the armour off before dropping it');
 o[kind]=o[kind].filter(x=>x!==id);
 const serial=(entry.groundCargoSerial??0)+1, def=kind==='weapon'?getWeapon(id):getArmor(id);
 const item={id:`${kind}-${id}`,name:def.name,gear:kind,[kind==='weapon'?'weaponId':'armorId']:id};
 return {...entry,owned:o,groundCargoSerial:serial,groundCargo:[...(entry.groundCargo??[]),{id:serial,scene:entry.scene??'legacy',x:entry.position.x,y:entry.position.y,item}]};
}
