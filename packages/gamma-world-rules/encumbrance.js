// 1e explicit weights take precedence; remaining values from the supplied 2e KILO tables.
export const WEAPON_KG=Object.freeze({'arrow':3,'battle-axe':3,'hand-axe':1,club:1,crossbow:13,dagger:.5,flail:2,javelin:1,lance:8,mace:3,'morning-star':3,polearm:5,'sling-bullet':1,'sling-stone':1,spear:2,'long-sword':4,'short-sword':2,'two-handed-sword':7});
// 1e groups several armor types into one ID; representative weights are explicit referee policy.
export const ARMOR_KG=Object.freeze({none:0,shield:5,skins:3,'skins-shield':8,hide:9,'hide-shield':14,metal:12,'plate-plastic':10,'powered-defense':40,'powered-assault':450});
export const ITEM_KG=Object.freeze({'backpack':1,bedroll:2,'heavy-clothing':5,'light-clothing':1,rope:1,lantern:2,'water-skin':.5,'dried-rations':2,'iron-rations':1,torch:.5,'iron-spike':.25,'medi-kit':1,'chemical-cell':.25,'hydrogen-cell':.25,'solar-cell':.5,'atomic-cell':12,'energy-cell-charger':1,'control-baton':.5,'anti-grav-sled':300,'duralloy-sheet':.15,'supplies':2,'spare-part':1,'salvage':1,'service-notes':.1,'laser-pistol':.5,'laser-rifle':2,'accelera-dose':.1,'anti-radiation-serum':.1,'cur-in-dose':.1,'stim-dose':.1,'sustenance-dose':.1,'energy-cloak':1,'communications-sender':3,communicator:.5,'portent':1,'ultraviolet-goggles':.2,'small-damage-pack':5,'concentrated-damage-pack-small':20,'concentrated-damage-pack-large':40,'trek-bomb':25,'mutation-bomb':10});
export function itemWeight(item){
 const id=item.sourceId??item.id??'', name=item.artifact?.definition?.name?.toLowerCase().replaceAll(' ','-');
 const kg=item.weightKg??(item.weaponId?WEAPON_KG[item.weaponId]:undefined)??(item.armorId?ARMOR_KG[item.armorId]:undefined)??ITEM_KG[name]??ITEM_KG[id]??(item.antidote||/^antidote-/.test(id)||/^stage-[iv]+-id$/.test(id) ? .1 : null);
 return Number.isFinite(kg)&&kg>=0?kg:null;
}
// Shared by load calculation and inventory displays: actual weight versus counted load.
export function equipmentLoad(kind,id,equipped=false){
 const weightKg=(kind==='weapon'?WEAPON_KG:ARMOR_KG)[id]??null;
 const loadKg=kind==='armor'&&equipped?(id==='shield'||id.endsWith('-shield')?5:0):weightKg;
 return {weightKg,loadKg};
}
export function carriedLoad(equipment={},owned={},inventory=[]){
 const unknown=[]; let kg=0;
 const add=(weight,id)=>{if(weight==null)unknown.push(id);else kg+=weight;};
 for(const id of new Set([...(owned.weapon??[]),equipment.weaponId].filter(Boolean)))add(equipmentLoad("weapon",id).loadKg,id);
 for(const id of new Set([...(owned.armor??[]),equipment.armorId].filter(Boolean))){
  add(equipmentLoad('armor',id,id===equipment.armorId).loadKg,id);
 }
 for(const item of inventory)add(itemWeight(item),item.name??item.id);
 return {kg:Math.round(kg*1000)/1000,unknown};
}
export function encumbrance(ps,kg){
 if(!Number.isFinite(ps)||ps<=0||!Number.isFinite(kg)||kg<0)throw RangeError('Invalid strength or carried weight');
 const tier=kg<=ps?0:kg<=2*ps?1:2;
 return {kg,tier,label:['Unburdened','Burdened','Heavily burdened'][tier],multiplier:[1,2/3,1/3][tier],liftingLimit:5*ps};
}
export function withLoad(character,owned,inventory=[]){
 const load=carriedLoad(character.equipment,owned,inventory);
 return {...character,encumbrance:{...encumbrance(character.attributes.PS,load.kg),unknown:load.unknown}};
}
export function loadMultiplier(character){return character.species==='robot'?1:character.encumbrance?.multiplier??1;}
