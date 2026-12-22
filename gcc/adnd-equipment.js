// adnd-equipment.js v7.3.1 - 2026-12-13 - a sheet name with its noun first ("frost brand sword, long") finds the long sword
// adnd-equipment.js v7.3.0 - 2026-12-09 - canUseItem follows OSRIC 3.0 PG ch. 3 (each class's armour, shields and weapons)
// adnd-equipment.js v7.2.0 - 2026-12-07
// v7.2.0: containers carry what they hold for the inventory window: capLb (by weight only, as cubic feet are not
//         tracked; GM ruling), belt (pouches hang on the belt), accepts (a quiver takes its ammunition, capQty of it;
//         the satchel a spell book and parchment). Liquid holders and scrollcases hold no gear.
// v7.1.1: small saddlebags weigh 7.5 lb (GM ruling) and are on sale.
// v7.1.0: container weights from the DMG (backpack 2 lb, large belt pouch 1, small 0.5, large sack 2, small 0.5);
//         barding with Unearthed Arcana weights and PHB prices (plate 500 gp — the PHB's "15 sp" is a misprint) and
//         large and small saddlebags (4 and 3 gp), all GM rulings Dec 2026. Barding's AC, move and which horses can
//         wear it are not stored until mounts are in the game.
// OSRIC 3.0 equipment (PG 1.4.2.3, Tables 1.4.2.3A–G): prices, weights and weapon stats for the game's merchants,
// the character record and henchman kits. Browser global (window.ADNDEquipment).
// v7.0.0: replaces the AMMOG 1e PHB data (v6.0.0). GM rulings, Dec 2026:
//   - OSRIC is the only price and stat list; the old AMMOG ids and names stay as aliases, so saved characters,
//     bestiary weapons and henchman kits still resolve (getItemDef('mace') gives the heavy mace).
//   - Weapons OSRIC does not list fold into OSRIC ones: named polearms use Pole arm; the horseman's mace, flail and
//     pick are the light mace, flail and pick; the bo and jo sticks are the staff.
//   - The smith sells melee weapons, armour, shields and metal goods; the trader everything else.
//   - A village does not stock luxuries: plate, war horses, composite bows, silk and banqueting goods, and anything
//     with an open "+" price. Those are `town: true`.
//   - Corrections to the printed tables: light pick 4 lb, heavy pick 6 lb; a barrel holds 6 cu ft or 60 lb.
// Units: cost in gp (1 sp = 0.1, 1 cp = 0.01); weight in pounds. "0 (3)" in the book is worn weight 0, carried 3:
// stored as weight 0, wornWeight 3. "—" is 0. OSRIC gives no container weights: the DMG's are used where it has
// one, the rest count as 0.
// Weapons: damage [n, die, bonus] vs Small/Medium, damageL vs Large; speedFactor, space and length (ft) from 1.4.2.3C;
// twoHand with oneHandStr = "2, or 1 (STR n+)"; settable = the † long-hafted weapons (set vs charge, reach).
// Missile weapons: inc = range increment in feet (−2 for each increment past the first, none past five);
// rof per round (heavy crossbow ½ = one shot every other round). Thrown use of melee weapons is in `thrown`
// but the game cannot throw yet; darts are listed but not sold until it can.

(function () {
'use strict';
// (wrapped: the game's pages share one global scope, and names like G and F are theirs)

const F = ['fighter','ranger','paladin'];
const FA = ['fighter','ranger','paladin','assassin'];
const FC = ['fighter','ranger','paladin','cleric'];

// --- Armour (Table 1.4.2.3G). ac is descending; moveCap in feet per round. All bought armour includes a helmet. ---
const ARMOR = {
  banded_mail:  { name: 'Banded Mail',     osric: 'Banded',          ac: 4, cost: 90,  weight: 35, moveCap: 90,  classes: FC, aliases: ['Banded'] },
  chain_mail:   { name: 'Chain Mail',      osric: 'Chain mail',      ac: 5, cost: 75,  weight: 30, moveCap: 90,  classes: FC },
  elfin_mail:   { name: 'Elfin Mail',      osric: 'Elfin mail',      ac: 5, cost: 0,   weight: 15, moveCap: 120, notSold: 'Elven smiths give it only to those who do great deeds for the elves.' },
  leather:      { name: 'Leather Armour',  osric: 'Leather',         ac: 8, cost: 5,   weight: 15, moveCap: 120, classes: ['fighter','ranger','paladin','cleric','druid','thief','assassin','monk','bard'], aliases: ['Leather Armor', 'Leather'] },
  padded:       { name: 'Padded Armour',   osric: 'Padded',          ac: 8, cost: 4,   weight: 10, moveCap: 90,  aliases: ['Padded Armor', 'Padded'] },
  plate_mail:   { name: 'Plate Mail',      osric: 'Plate mail',      ac: 3, cost: 400, weight: 45, moveCap: 60,  classes: F, town: true },
  ring_mail:    { name: 'Ring Mail',       osric: 'Ring mail',       ac: 7, cost: 30,  weight: 35, moveCap: 90,  classes: FC },
  scale_mail:   { name: 'Scale Mail',      osric: 'Scale or lamellar', ac: 6, cost: 45, weight: 40, moveCap: 60, classes: FC, aliases: ['Lamellar', 'Scale or Lamellar'] },
  splint_mail:  { name: 'Splint Mail',     osric: 'Splint',          ac: 4, cost: 80,  weight: 40, moveCap: 60,  aliases: ['Splint'] },
  studded:      { name: 'Studded Leather', osric: 'Studded leather', ac: 7, cost: 15,  weight: 20, moveCap: 90,  classes: ['fighter','ranger','paladin','cleric','thief','assassin'] },
};

// --- Shields: each improves AC by 1 against 1 / 2 / 3 attacks a round (the attack limit is not enforced yet) ---
const SHIELDS = {
  small_shield:  { name: 'Small Shield',  osric: 'Shield, small',  acBonus: 1, attacks: 1, cost: 10, weight: 5,  classes: FC },
  medium_shield: { name: 'Medium Shield', osric: 'Shield, medium', acBonus: 1, attacks: 2, cost: 12, weight: 8 },
  large_shield:  { name: 'Large Shield',  osric: 'Shield, large',  acBonus: 1, attacks: 3, cost: 15, weight: 10, classes: FC },
};

// --- Melee weapons (Tables 1.4.2.3B and C) ---
const W = (o) => o;
const WEAPONS = {
  battle_axe:      W({ name: 'Battle Axe',       osric: 'Axe, battle',       damage: [1,8],   damageL: [1,8],   weight: 7,  cost: 5,    speedFactor: 7,  space: 4, length: 4,   dmgType: 'slashing', twoHand: true, oneHandStr: 15, classes: F,  verb: 'cleaves' }),
  hand_axe:        W({ name: 'Hand Axe',         osric: 'Axe, hand',         damage: [1,6],   damageL: [1,4],   weight: 5,  cost: 1,    speedFactor: 4,  space: 1, length: 1.5, dmgType: 'slashing', thrown: { inc: 10, rof: 1 }, classes: FA, verb: 'chops' }),
  club:            W({ name: 'Club',             osric: 'Club',              damage: [1,6],   damageL: [1,3],   weight: 3,  cost: 0.02, speedFactor: 4,  space: 3, length: 3,   dmgType: 'blunt', thrown: { inc: 10, rof: 1 }, classes: ['fighter','ranger','paladin','cleric','thief','assassin','druid'], verb: 'clubs' }),
  dagger:          W({ name: 'Dagger',           osric: 'Dagger',            damage: [1,4],   damageL: [1,3],   weight: 1,  cost: 2,    speedFactor: 2,  space: 1, length: 1,   dmgType: 'piercing or slashing', thrown: { inc: 10, rof: 2 }, classes: ['fighter','ranger','paladin','cleric','thief','assassin','magic-user','illusionist','druid','monk'], verb: 'stabs' }),
  heavy_flail:     W({ name: 'Heavy Flail',      osric: 'Flail, heavy',      damage: [1,6,1], damageL: [2,4],   weight: 10, cost: 3,    speedFactor: 7,  space: 6, length: 4,   dmgType: 'blunt', twoHand: true, oneHandStr: 14, classes: FC, verb: 'flails at', aliases: ['Flail', 'Footman\'s Flail'] }),
  light_flail:     W({ name: 'Light Flail',      osric: 'Flail, light',      damage: [1,4,1], damageL: [1,4,1], weight: 4,  cost: 6,    speedFactor: 6,  space: 4, length: 2,   dmgType: 'blunt', classes: FC, verb: 'flails at', aliases: ['Horseman\'s Flail'] }),
  halberd:         W({ name: 'Halberd',          osric: 'Halberd',           damage: [1,10],  damageL: [2,6],   weight: 18, cost: 9,    speedFactor: 9,  space: 5, length: 5,   dmgType: 'piercing or slashing', twoHand: true, classes: F, verb: 'cleaves' }),
  javelin:         W({ name: 'Javelin',          osric: 'Javelin',           damage: [1,6],   damageL: [1,4],   weight: 2,  cost: 0.5,  speedFactor: 8,  space: 1, length: 5,   dmgType: 'piercing', settable: true, thrown: { inc: 20, rof: 1 }, verb: 'thrusts' }),
  lance:           W({ name: 'Lance',            osric: 'Lance',             damage: [2,4,1], damageL: [3,6],   weight: 15, cost: 6,    speedFactor: 8,  space: 1, length: 10,  dmgType: 'piercing', settable: true, lance: true, verb: 'thrusts' }),
  heavy_mace:      W({ name: 'Heavy Mace',       osric: 'Mace, heavy',       damage: [1,6,1], damageL: [1,6],   weight: 10, cost: 10,   speedFactor: 7,  space: 4, length: 2.5, dmgType: 'blunt', twoHand: true, oneHandStr: 13, classes: FC, verb: 'smashes', aliases: ['Mace', 'Footman\'s Mace'] }),
  light_mace:      W({ name: 'Light Mace',       osric: 'Mace, light',       damage: [1,4,1], damageL: [1,4,1], weight: 5,  cost: 4,    speedFactor: 6,  space: 2, length: 2,   dmgType: 'blunt', classes: FC, verb: 'smashes', aliases: ['Horseman\'s Mace'] }),
  morning_star:    W({ name: 'Morning Star',     osric: 'Morning star',      damage: [2,4],   damageL: [1,6,1], weight: 12, cost: 5,    speedFactor: 7,  space: 5, length: 4,   dmgType: 'blunt or piercing', twoHand: true, oneHandStr: 16, classes: FC, verb: 'bashes' }),
  heavy_pick:      W({ name: 'Heavy Pick',       osric: 'Pick, heavy',       damage: [1,6,1], damageL: [2,4],   weight: 6,  cost: 8,    speedFactor: 7,  space: 4, length: 4,   dmgType: 'blunt or piercing', twoHand: true, oneHandStr: 14, classes: F, verb: 'picks at', aliases: ['Military Pick', 'Footman\'s Pick'] }),
  light_pick:      W({ name: 'Light Pick',       osric: 'Pick, light',       damage: [1,4,1], damageL: [1,4],   weight: 4,  cost: 5,    speedFactor: 5,  space: 2, length: 2,   dmgType: 'blunt or piercing', classes: F, verb: 'picks at', aliases: ['Horseman\'s Pick'] }),
  pole_arm:        W({ name: 'Pole Arm',         osric: 'Pole arm',          damage: [1,6,1], damageL: [1,10],  weight: 8,  cost: 6,    speedFactor: 13, space: 1, length: 8,   dmgType: 'blunt, piercing or slashing', twoHand: true, settable: true, classes: F, verb: 'strikes',
    aliases: ['Polearm', 'Bardiche', 'Bec de Corbin', 'Bill-Guisarme', 'Fauchard', 'Fauchard-Fork', 'Military Fork', 'Glaive', 'Glaive-Guisarme', 'Guisarme', 'Guisarme-Voulge', 'Lucern Hammer', 'Partisan', 'Pike', 'Ranseur', 'Spetum', 'Voulge'] }),
  spear:           W({ name: 'Spear',            osric: 'Spear',             damage: [1,6],   damageL: [1,8],   weight: 5,  cost: 1,    speedFactor: 7,  space: 1, length: 6,   dmgType: 'piercing', settable: true, versatile: true, thrown: { inc: 15, rof: 1 }, classes: FA, verb: 'thrusts' }),
  staff:           W({ name: 'Staff',            osric: 'Staff',             damage: [1,6],   damageL: [1,6],   weight: 5,  cost: 0,    speedFactor: 4,  space: 3, length: 6,   dmgType: 'blunt', twoHand: true, notSold: 'found', classes: ['fighter','cleric','magic-user','illusionist','druid','monk'], verb: 'strikes', aliases: ['Quarterstaff', 'Bo Stick', 'Jo Stick'] }),
  bastard_sword:   W({ name: 'Bastard Sword',    osric: 'Sword, bastard/claymore', damage: [2,4], damageL: [2,8], weight: 10, cost: 25,  speedFactor: 6,  space: 4, length: 4.5, dmgType: 'slashing', twoHand: true, oneHandStr: 15, classes: F, verb: 'cleaves', aliases: ['Claymore'] }),
  broad_sword:     W({ name: 'Broad Sword',      osric: 'Sword, broad',      damage: [2,4],   damageL: [1,6,1], weight: 8,  cost: 15,   speedFactor: 5,  space: 4, length: 3.5, dmgType: 'slashing', twoHand: true, oneHandStr: 12, classes: F, verb: 'cleaves', aliases: ['Broadsword'] }),
  long_sword:      W({ name: 'Long Sword',       osric: 'Sword, long',       damage: [1,8],   damageL: [1,12],  weight: 7,  cost: 15,   speedFactor: 5,  space: 3, length: 3.5, dmgType: 'slashing', classes: ['fighter','ranger','paladin','thief','assassin'], verb: 'slashes', aliases: ['Longsword'] }),
  scimitar:        W({ name: 'Scimitar',         osric: 'Sword, scimitar/cutlass', damage: [1,8], damageL: [1,8], weight: 5, cost: 15,   speedFactor: 5,  space: 2, length: 3,   dmgType: 'slashing', classes: ['fighter','ranger','paladin','druid','thief'], verb: 'slashes', aliases: ['Cutlass'] }),
  short_sword:     W({ name: 'Short Sword',      osric: 'Sword, short',      damage: [1,6],   damageL: [1,8],   weight: 3,  cost: 8,    speedFactor: 3,  space: 1, length: 2,   dmgType: 'slashing', classes: ['fighter','ranger','paladin','thief','assassin'], verb: 'slashes', aliases: ['Shortsword'] }),
  two_h_sword:     W({ name: 'Two-Handed Sword', osric: 'Sword, two-handed', damage: [1,10],  damageL: [3,6],   weight: 25, cost: 30,   speedFactor: 10, space: 6, length: 6,   dmgType: 'slashing', twoHand: true, classes: F, verb: 'cleaves', aliases: ['Two Handed Sword'] }),
  trident:         W({ name: 'Trident',          osric: 'Trident',           damage: [1,6,1], damageL: [3,4],   weight: 5,  cost: 4,    speedFactor: 6,  space: 1, length: 5,   dmgType: 'piercing', twoHand: true, oneHandStr: 14, settable: true, classes: F, verb: 'impales' }),
  heavy_warhammer: W({ name: 'Heavy Warhammer',  osric: 'Warhammer, heavy',  damage: [1,6,1], damageL: [1,6],   weight: 10, cost: 7,    speedFactor: 7,  space: 5, length: 4,   dmgType: 'blunt', twoHand: true, oneHandStr: 15, classes: FC, verb: 'smashes' }),
  light_warhammer: W({ name: 'Light Warhammer',  osric: 'Warhammer, light',  damage: [1,4,1], damageL: [1,4],   weight: 5,  cost: 1,    speedFactor: 6,  space: 2, length: 2,   dmgType: 'blunt', thrown: { inc: 10, rof: 1 }, classes: FC, verb: 'smashes', aliases: ['Hammer', 'War Hammer', 'Warhammer'] }),
};

// --- Missile weapons that are launched (Table 1.4.2.3D). Hurled weapons other than darts are melee weapons above. ---
const RANGED_WEAPONS = {
  long_bow:       { name: 'Long Bow',             osric: 'Bow, long',            damage: [1,6],   damageL: [1,6],   inc: 70, rof: 2,   weight: 12,  cost: 60,  ammoType: 'arrow',      twoHand: true, ranged: true, classes: F, verb: 'shoots', aliases: ['Longbow'] },
  short_bow:      { name: 'Short Bow',            osric: 'Bow, short',           damage: [1,6],   damageL: [1,6],   inc: 50, rof: 2,   weight: 8,   cost: 15,  ammoType: 'arrow',      twoHand: true, ranged: true, classes: ['fighter','ranger','paladin','thief','assassin'], verb: 'shoots', aliases: ['Shortbow'] },
  comp_long_bow:  { name: 'Composite Long Bow',   osric: 'Composite bow, long',  damage: [1,6],   damageL: [1,6],   inc: 60, rof: 2,   weight: 8,   cost: 100, ammoType: 'arrow',      twoHand: true, ranged: true, town: true, classes: F, verb: 'shoots' },
  comp_short_bow: { name: 'Composite Short Bow',  osric: 'Composite bow, short', damage: [1,6],   damageL: [1,6],   inc: 50, rof: 2,   weight: 5,   cost: 75,  ammoType: 'arrow',      twoHand: true, ranged: true, town: true, classes: ['fighter','ranger','paladin','thief','assassin'], verb: 'shoots' },
  heavy_crossbow: { name: 'Heavy Crossbow',       osric: 'Crossbow, heavy',      damage: [1,6,1], damageL: [1,6,1], inc: 80, rof: 0.5, weight: 12,  cost: 20,  ammoType: 'heavy_bolt', twoHand: true, ranged: true, footOnly: true, classes: F, verb: 'shoots' },
  light_crossbow: { name: 'Light Crossbow',       osric: 'Crossbow, light',      damage: [1,4,1], damageL: [1,4,1], inc: 60, rof: 1,   weight: 4,   cost: 12,  ammoType: 'light_bolt', twoHand: true, ranged: true, classes: ['fighter','ranger','paladin','thief','assassin'], verb: 'shoots' },
  sling:          { name: 'Sling',                osric: 'Sling',                damage: [1,4,1], damageL: [1,6,1], stoneDamage: [1,4], stoneDamageL: [1,4], inc: 35, rof: 1, weight: 0.5, cost: 0.5, ammoType: 'sling_bullet', ranged: true, classes: ['fighter','ranger','paladin','thief','assassin','druid','monk'], verb: 'slings at' },
  dart:           { name: 'Dart',                 osric: 'Dart',                 damage: [1,3],   damageL: [1,2],   inc: 15, rof: 3,   weight: 0.5, cost: 0.2, hurled: true, notSold: 'throwing', verb: 'throws' },
};

// --- Ammunition (Table 1.4.2.3E), sold by the dozen ---
const AMMO = {
  arrow:        { name: 'Arrows',               osric: 'Arrow',              qty: 12, weight: 4, cost: 2, ammoType: 'arrow',        sold: 'a dozen' },
  heavy_bolt:   { name: 'Heavy Crossbow Bolts', osric: 'Bolt, heavy crossbow', qty: 12, weight: 4, cost: 4, ammoType: 'heavy_bolt', sold: 'a dozen' },
  light_bolt:   { name: 'Light Crossbow Bolts', osric: 'Bolt, light crossbow', qty: 12, weight: 2, cost: 2, ammoType: 'light_bolt', sold: 'a dozen', aliases: ['Bolts', 'Crossbow Bolts'] },
  sling_bullet: { name: 'Sling Bullets',        osric: 'Sling bullet',       qty: 12, weight: 4, cost: 1, ammoType: 'sling_bullet', sold: 'a dozen' },
  sling_stone:  { name: 'Sling Stones',         osric: 'Sling stone',        qty: 12, weight: 2, cost: 0, ammoType: 'sling_bullet', notSold: 'found' },
};

// Keep the actual stack references so display, selection and spending agree.
function ammunition(c,type,isContainer,awayOf) {
  let count=0,item=null,stone=false;
  for(const row of c?.items||[]){
    if(!row||row.treasure||row.capQty||row._nocarry||row.itemRules?.baseWeapon)continue;
    const qty=Number(row.qty??1);
    if(!Number.isSafeInteger(qty)||qty<1)continue;
    const name=String(row.name||'').trim();
    const ref=Object.hasOwn(AMMO,row.ref)?row.ref:null;
    let kind=ref;
    if(!kind){
      if(/^(weapon|ranged|armor|shield|supply)$/.test(row.notes)||/\b(quiver|case|pouch|bag)\b/i.test(name))continue;
      if(/\barrows?\b/i.test(name))kind='arrow';
      else if(/\b(bolts?|quarrels?)\b/i.test(name))kind=/\bheavy\b/i.test(name)?'heavy_bolt':/\blight\b/i.test(name)?'light_bolt':'bolt';
      else if(/\bbullets?\b/i.test(name))kind='sling_bullet';
      else if(/^(?:sling )?stones?\b/i.test(name)&&!/\bof\b/i.test(name))kind='sling_stone';
    }
    if(!kind)continue;
    // Unlabelled legacy bolts remain usable in either crossbow.
    const matches=type==='bolt'||type==='heavy_bolt'||type==='light_bolt'
      ? kind===type||kind==='bolt'||(type==='bolt'&&kind.endsWith('_bolt'))
      : type===AMMO[kind]?.ammoType;
    if(!matches||isContainer(row)||awayOf(c,row))continue;
    count+=qty;
    if(!item||(stone&&kind==='sling_bullet')){
      item=row;
      stone=kind==='sling_stone';
    }
  }
  return {count,item,stone};
}

// --- Everything else (Tables 1.4.2.3A, A.1, A.2; container weights from the DMG): group is the shop heading; shop 'smith' marks metal goods ---
const G = (group, name, cost, weight, extra) => Object.assign({ name, group, cost, weight }, extra || {});
const SUPPLIES = {
  // light
  torch:            G('light', 'Torch', 0.01, 1, { burnTurns: 6 }),
  candle:           G('light', 'Candle, beeswax', 0.01, 0),
  lamp:             G('light', 'Lamp (bronze)', 0.1, 1),
  hooded_lantern:   G('light', 'Lantern, hooded', 7, 2, { aliases: ['Lantern', 'Hooded Lantern'] }),
  bullseye_lantern: G('light', 'Lantern, bullseye', 12, 3, { aliases: ['Bullseye Lantern'] }),
  oil:              G('light', 'Oil (lamp), pint', 0.1, 1, { aliases: ['Oil Flask', 'Flask of Oil', 'Oil'] }),
  flint_and_steel:  G('light', 'Flint and steel', 1, 0, { aliases: ['Tinderbox'] }),
  // food and drink
  standard_rations: G('food', 'Rations, standard (1 day)', 2, 2, { aliases: ['Standard Rations', 'Rations, standard'] }),
  trail_rations:    G('food', 'Rations, trail (1 day)', 6, 1, { aliases: ['Iron Rations', 'Trail Rations', 'Rations, trail', 'Rations'] }),
  ale:              G('food', 'Ale, pint', 0.1, 1),
  wine:             G('food', 'Wine, pint', 0.5, 1),
  firewood:         G('food', 'Firewood (1 day)', 0.01, 3),
  // containers (A.1; OSRIC gives no container weights)
  backpack:         G('containers', 'Backpack', 2, 2, { holds: '3 cu ft or 30 lb', capLb: 30 }),
  barrel:           G('containers', 'Barrel', 2, 0, { holds: '6 cu ft or 60 lb', capLb: 60 }),
  box:              G('containers', 'Box', 1, 0, { holds: '1 cu ft or 5 lb', capLb: 5 }),
  chest:            G('containers', 'Chest', 2, 0, { holds: '3 cu ft or 30 lb', capLb: 30 }),
  small_pouch:      G('containers', 'Small pouch or purse', 0.2, 0.5, { holds: '¼ cu ft or 2.5 lb', capLb: 2.5, belt: true, aliases: ['Belt pouch, small', 'Small Belt Pouch'] }),
  large_pouch:      G('containers', 'Large pouch', 0.4, 1, { holds: '½ cu ft or 5 lb', capLb: 5, belt: true, aliases: ['Belt pouch, large', 'Large Belt Pouch'] }),
  small_sack:       G('containers', 'Small sack', 0.1, 0.5, { holds: '1 cu ft or 10 lb', capLb: 10 }),
  large_sack:       G('containers', 'Large sack', 0.15, 2, { holds: '4 cu ft or 40 lb', capLb: 40 }),
  satchel:          G('containers', 'Satchel', 1, 0, { holds: 'a spell book and parchment', accepts: ['spell_book', 'parchment', 'vellum'] }),
  waterskin:        G('containers', 'Waterskin', 1, 0, { holds: '3 pints' }),
  flask:            G('containers', 'Flask (leather)', 0.03, 0),
  wine_bottle:      G('containers', 'Bottle (wine)', 2, 1),
  quiver_12:        G('containers', 'Quiver (12 arrows)', 1, 0, { accepts: ['arrow'], capQty: 12 }),
  quiver_24:        G('containers', 'Quiver (24 arrows)', 2.5, 0, { accepts: ['arrow'], capQty: 24 }),
  bolt_case_12:     G('containers', 'Quiver (12 bolts)', 1.2, 0, { accepts: ['light_bolt', 'heavy_bolt'], capQty: 12 }),
  bolt_case_24:     G('containers', 'Quiver (24 bolts)', 3, 0, { accepts: ['light_bolt', 'heavy_bolt'], capQty: 24 }),
  scrollcase_bone:  G('containers', 'Scrollcase, bone', 4, 0.5),
  scrollcase_leather: G('containers', 'Scrollcase, leather', 1, 0.5),
  // adventuring gear
  bedroll:          G('gear', 'Bedroll', 0.2, 5),
  bell:             G('gear', 'Bell', 1, 0),
  blanket:          G('gear', 'Blanket, woollen', 0.2, 2),
  block_and_tackle: G('gear', 'Block and tackle', 5, 5),
  canvas:           G('gear', 'Canvas (1 sq yd)', 0.1, 1),
  chalk:            G('gear', 'Chalk, piece', 0.01, 0),
  dice_bone:        G('gear', 'Dice, bone, pair', 0.5, 0),
  dice_loaded:      G('gear', 'Dice, loaded, pair', 5, 0),
  fish_hook:        G('gear', 'Fish hook', 0.1, 0),
  fishing_net:      G('gear', 'Fishing net (25 sq ft)', 0.1, 0),
  holy_symbol_silver: G('gear', 'Holy symbol, silver', 25, 0, { wornWeight: 1 }),
  holy_symbol_pewter: G('gear', 'Holy symbol, pewter', 5, 0, { wornWeight: 1 }),
  holy_symbol_wood: G('gear', 'Holy symbol, wooden', 0.6, 0, { wornWeight: 0.5 }),
  holy_water:       G('gear', 'Water, holy (vial)', 25, 0.5, { aliases: ['Holy Water'] }),
  ladder:           G('gear', 'Ladder (10 ft)', 0.5, 20),
  mirror_steel:     G('gear', 'Mirror (small steel)', 20, 0.5),
  mirror_silver:    G('gear', 'Mirror (small silver)', 45, 0.5),
  musical_instrument: G('gear', 'Musical instrument', 5, 1, { town: true, plus: true }),
  needle_thread:    G('gear', 'Needle and thread', 0.03, 0),
  parchment:        G('gear', 'Parchment (sheet)', 0.2, 0),
  pole:             G('gear', 'Pole (10 ft)', 0.2, 8, { aliases: ['10 ft Pole', 'Ten-foot Pole'] }),
  quill:            G('gear', 'Quill (pen)', 0.1, 0),
  rope_hemp:        G('gear', 'Rope, hemp (50 ft)', 1, 10, { aliases: ['Rope', 'Rope (50\')', 'Hemp Rope'] }),
  rope_silk:        G('gear', 'Rope, silk (50 ft)', 10, 5, { town: true, aliases: ['Silk Rope'] }),
  signal_whistle:   G('gear', 'Signal whistle', 0.8, 0),
  soap:             G('gear', 'Soap (1 lb)', 0.5, 1),
  spell_book:       G('gear', 'Spell book (blank)', 25, 5),
  tent:             G('gear', 'Tent', 10, 20),
  thieves_tools:    G('gear', 'Thieves\' tools', 30, 1),
  twine:            G('gear', 'Twine, linen (100 ft)', 0.08, 0.5),
  vellum:           G('gear', 'Vellum (sheet)', 0.3, 0),
  whetstone:        G('gear', 'Whetstone', 0.02, 0.5),
  lock:             G('gear', 'Lock', 20, 0.5, { town: true, plus: true }),
  // the smith's metal goods
  caltrops:         G('gear', 'Caltrops', 1, 2, { shop: 'smith' }),
  cauldron:         G('gear', 'Cauldron and tripod', 2, 15, { shop: 'smith' }),
  chain:            G('gear', 'Chain (10 ft)', 30, 10, { shop: 'smith' }),
  crowbar:          G('gear', 'Crowbar', 2, 5, { shop: 'smith' }),
  grappling_hook:   G('gear', 'Grappling hook', 1, 4, { shop: 'smith' }),
  hammer_tool:      G('gear', 'Hammer (tool)', 0.5, 2, { shop: 'smith' }),
  iron_spikes:      G('gear', 'Iron spikes', 1, 5, { shop: 'smith', qty: 12, sold: 'a dozen', aliases: ['Iron Spike', 'Spikes'] }),
  manacles:         G('gear', 'Manacles', 15, 2, { shop: 'smith' }),
  piton:            G('gear', 'Piton', 0.1, 0.5, { shop: 'smith' }),
  pot_iron:         G('gear', 'Pot, iron', 0.5, 5, { shop: 'smith' }),
  shovel:           G('gear', 'Shovel', 2, 8, { shop: 'smith' }),
  skillet:          G('gear', 'Skillet', 1, 5, { shop: 'smith' }),
  // clothing (worn weight 0)
  belt:             G('clothing', 'Belt', 0.5, 0),
  boots_soft:       G('clothing', 'Boots, soft', 1, 0, { wornWeight: 3 }),
  boots_heavy:      G('clothing', 'Boots, heavy', 2, 0, { wornWeight: 5 }),
  bracer:           G('clothing', 'Bracer, leather', 0.8, 0, { wornWeight: 0.1 }),
  cloak:            G('clothing', 'Cloak', 0.3, 0, { wornWeight: 1 }),
  cloak_pin:        G('clothing', 'Pin (cloak)', 0.4, 0),
  doublet:          G('clothing', 'Doublet, linen', 3, 0, { wornWeight: 0.5 }),
  gloves:           G('clothing', 'Gloves, kidskin, pair', 3, 0),
  gown_wool:        G('clothing', 'Gown, woollen', 0.5, 0, { wornWeight: 1 }),
  gown_linen:       G('clothing', 'Gown, linen', 3, 0, { wornWeight: 1 }),
  gown_silk:        G('clothing', 'Gown, silk', 50, 0, { wornWeight: 1, town: true, plus: true }),
  hose:             G('clothing', 'Hose', 1, 0),
  robe_linen:       G('clothing', 'Robe, linen', 3, 0, { wornWeight: 1 }),
  robe_silk:        G('clothing', 'Robe, silk', 60, 0, { wornWeight: 1, town: true, plus: true }),
  shoes_common:     G('clothing', 'Shoes, common', 0.5, 0, { wornWeight: 1 }),
  shoes_noble:      G('clothing', 'Shoes, noble', 30, 0, { wornWeight: 1, town: true, plus: true }),
  tunic_wool:       G('clothing', 'Tunic, woollen', 0.3, 0, { wornWeight: 1 }),
  tunic_banquet:    G('clothing', 'Tunic, banqueting', 10, 0, { wornWeight: 1, town: true, plus: true }),
  // mounts and pack animals (A.2): carry = encumbered weight, maxLoad = maximum weight, in lb
  draft_horse:      G('mounts', 'Horse, draft', 15, 0, { mount: true, carry: 400, maxLoad: 800, osric: 'Horse, cart (Draft)' }),
  nag:              G('mounts', 'Horse, nag', 8, 0, { mount: true, carry: 100, maxLoad: 300 }),
  palfrey:          G('mounts', 'Horse, palfrey (riding)', 40, 0, { mount: true, carry: 300, maxLoad: 350, town: true, plus: true }),
  rouncey:          G('mounts', 'Horse, rouncey (all-purpose)', 25, 0, { mount: true, carry: 200, maxLoad: 400 }),
  war_horse_heavy:  G('mounts', 'Horse, war, heavy', 500, 0, { mount: true, carry: 500, maxLoad: 800, town: true, plus: true }),
  war_horse_light:  G('mounts', 'Horse, war, light', 200, 0, { mount: true, carry: 300, maxLoad: 500, town: true, plus: true }),
  war_horse_medium: G('mounts', 'Horse, war, medium', 350, 0, { mount: true, carry: 400, maxLoad: 700, town: true, plus: true }),
  mule:             G('mounts', 'Mule', 18, 0, { mount: true, carry: 200, maxLoad: 600, below: true }),
  ox:               G('mounts', 'Ox', 15, 0, { mount: true, carry: 400, maxLoad: 800 }),
  pony:             G('mounts', 'Pony', 12, 0, { mount: true, carry: 200, maxLoad: 300 }),
  bridle:           G('mounts', 'Reins, bit and bridle', 2, 0, { wornWeight: 5 }),
  saddle:           G('mounts', 'Saddle and stirrups', 10, 0, { wornWeight: 20 }),
  saddlebags_large: G('mounts', 'Saddlebags, large', 4, 15, { capLb: 30, source: 'DMG', aliases: ['Saddle Bags, large', 'Saddlebag'] }),
  saddlebags_small: G('mounts', 'Saddlebags, small', 3, 7.5, { capLb: 15, source: 'DMG', aliases: ['Saddle Bags, small'] }),
  // barding (not in OSRIC): PHB prices, Unearthed Arcana weights; carried by the horse, so not in a rider's load
  barding_leather:  G('mounts', 'Barding, leather', 100, 160, { barding: true, town: true, source: 'PHB/UA' }),
  barding_chain:    G('mounts', 'Barding, chain', 250, 350, { barding: true, town: true, source: 'PHB/UA' }),
  barding_plate:    G('mounts', 'Barding, plate', 500, 500, { barding: true, town: true, source: 'PHB/UA' }),
  wagon_small:      G('mounts', 'Wagon, small', 100, 0, { vehicle: true }),
  wagon_large:      G('mounts', 'Wagon, large', 250, 0, { vehicle: true }),
  // Healing is temple stock. Extra-Healing is a treasure or GM grant.
  extra_healing_potion: G('magic', 'Potion of Extra-Healing', 800, 1, { shop:'loot', heal:[3,8,3], magic:true, treasureValue:800, description:'Drink the entire bottle for 3d8+3 HP or take three separate portions for 1d8 HP each.' }),
  healing_potion:   G('magic', 'Potion of Healing', 200, 1, { shop: 'temple', heal: [2, 4, 2], magic:true, treasureValue:400, description:'Restores 2d4+2 HP, up to maximum HP.' }),
  antidote:         G('magic', 'Antidote', 100, 1, { shop: 'temple' }),
};
const GROUP_NAMES = { light: 'Light', food: 'Food and drink', containers: 'Containers', gear: 'Adventuring gear', clothing: 'Clothing', mounts: 'Mounts, tack and wagons', magic: 'Potions' };

// --- Old AMMOG ids that now mean an OSRIC item (not enumerable, so lists show each item once) ---
const OLD_IDS = {
  WEAPONS: { hammer: 'light_warhammer', mace: 'heavy_mace', horsemans_mace: 'light_mace', horsemans_flail: 'light_flail', horsemans_pick: 'light_pick',
    flail: 'heavy_flail', military_pick: 'heavy_pick', quarterstaff: 'staff', bo_stick: 'staff', jo_stick: 'staff',
    bardiche: 'pole_arm', bec_de_corbin: 'pole_arm', bill_guisarme: 'pole_arm', fauchard: 'pole_arm', fauchard_fork: 'pole_arm', military_fork: 'pole_arm',
    glaive: 'pole_arm', glaive_guisarme: 'pole_arm', guisarme: 'pole_arm', guisarme_voulge: 'pole_arm', lucern_hammer: 'pole_arm', partisan: 'pole_arm',
    pike: 'pole_arm', ranseur: 'pole_arm', spetum: 'pole_arm', voulge: 'pole_arm' },
  AMMO: { bolt: 'light_bolt' },
  SUPPLIES: { lantern: 'hooded_lantern', oil_flask: 'oil', tinderbox: 'flint_and_steel', rations: 'trail_rations', std_rations: 'standard_rations', rope: 'rope_hemp' },
};
const TABLES = { WEAPONS, RANGED_WEAPONS, ARMOR, SHIELDS, AMMO, SUPPLIES };
for (const [t, map] of Object.entries(OLD_IDS)) for (const [oldId, id] of Object.entries(map)) Object.defineProperty(TABLES[t], oldId, { value: TABLES[t][id], enumerable: false });
for (const T of Object.values(TABLES)) for (const [id, it] of Object.entries(T)) it.id = id;

// --- Gems and jewellery (unchanged; not shop goods) ---
const GEMS = {
  gem_quartz:    { name: 'Quartz',          cost: 10,   weight: 0 },
  gem_turquoise: { name: 'Turquoise',       cost: 10,   weight: 0 },
  gem_onyx:      { name: 'Onyx',            cost: 50,   weight: 0 },
  gem_garnet:    { name: 'Garnet',          cost: 100,  weight: 0 },
  gem_pearl:     { name: 'Pearl',           cost: 100,  weight: 0 },
  gem_topaz:     { name: 'Topaz',           cost: 500,  weight: 0 },
  gem_opal:      { name: 'Black Opal',      cost: 1000, weight: 0 },
};
const JEWELRY = {
  jewel_silver_ring:    { name: 'Silver Ring',     cost: 25,   weight: 0 },
  jewel_gold_chain:     { name: 'Gold Chain',      cost: 100,  weight: 0 },
  jewel_gold_bracelet:  { name: 'Gold Bracelet',   cost: 200,  weight: 0 },
  jewel_jeweled_brooch: { name: 'Jeweled Brooch',  cost: 500,  weight: 0 },
};

// --- Shops. blacksmith = the smith, general = the trader (ids kept for adnd.html's shop picker) ---
const supplyIds = (shop) => Object.keys(SUPPLIES).filter((k) => (SUPPLIES[k].shop || 'trader') === shop);
const SHOP_TYPES = {
  blacksmith: { name: 'Blacksmith', sells: { armor: Object.keys(ARMOR), shields: Object.keys(SHIELDS), weapons: Object.keys(WEAPONS), supplies: supplyIds('smith') }, buyRate: 0.5 },
  general:    { name: 'Trader',     sells: { ranged: Object.keys(RANGED_WEAPONS), ammo: Object.keys(AMMO), supplies: supplyIds('trader') }, buyRate: 0.5 },
  temple:     { name: 'Temple',     sells: { supplies: supplyIds('temple') }, buyRate: 0.5 },
  money_changer: { name: 'Money Changer', sells: {}, buyRate: 0, fee: 10 },
  jeweler:    { name: 'Jeweler',    sells: {}, buyRate: 0.8 },
};

// --- Helpers ---
// What each class may use: OSRIC 3.0 Player Guide ch. 3, each class's "Armour/Shield Allowed" and "Weapons Allowed".
// w: weapon ids or 'any'; a: armour ids or 'any'; s: shields allowed. (A druid's shield is taken to be wooden.)
const CLASS_USE = {
  fighter:      { w: 'any', a: 'any', s: true },
  paladin:      { w: 'any', a: 'any', s: true },
  ranger:       { w: 'any', a: 'any', s: true },
  assassin:     { w: 'any', a: ['leather', 'studded'], s: true },
  cleric:       { w: ['club', 'heavy_flail', 'light_flail', 'heavy_warhammer', 'light_warhammer', 'heavy_mace', 'light_mace', 'staff'], a: 'any', s: true },
  druid:        { w: ['club', 'dagger', 'dart', 'heavy_warhammer', 'light_warhammer', 'scimitar', 'sling', 'spear', 'staff'], a: ['leather'], s: true },
  'magic-user': { w: ['dagger', 'dart', 'staff'], a: [], s: false },
  illusionist:  { w: ['dagger', 'dart', 'staff'], a: [], s: false },
  monk:         { w: ['club', 'heavy_crossbow', 'light_crossbow', 'dagger', 'hand_axe', 'javelin', 'pole_arm', 'spear', 'staff'], a: [], s: false },
  thief:        { w: ['club', 'dagger', 'dart', 'sling', 'broad_sword', 'long_sword', 'scimitar', 'short_sword'], a: ['leather', 'padded', 'studded'], s: false },
};
function _useKind(item) {
  const hit = (tbl, kind) => { for (const id in tbl) if (tbl[id] === item || (item.id === id && tbl[id].name === item.name) || (!item.id && tbl[id].name === item.name)) return { kind, id }; return null; };
  return hit(WEAPONS, 'w') || hit(RANGED_WEAPONS, 'w') || hit(ARMOR, 'a') || hit(SHIELDS, 's');
}
function canUseItem(charClass, item) {
  const R = CLASS_USE[charClass];
  if (!R || !item) return !item || !item.classes || item.classes.includes(charClass);
  const k = _useKind(item);
  if (!k) return true;
  if (k.kind === 's') return !!R.s;
  const list = R[k.kind];
  return list === 'any' || list.includes(k.id);
}
function getItemDef(itemId) {
  return WEAPONS[itemId] || RANGED_WEAPONS[itemId] || ARMOR[itemId] || SHIELDS[itemId] || AMMO[itemId] || SUPPLIES[itemId] || GEMS[itemId] || JEWELRY[itemId] || null;
}
function getItemCategory(itemId) {
  if (WEAPONS[itemId]) return 'weapon';
  if (RANGED_WEAPONS[itemId]) return 'ranged';
  if (ARMOR[itemId]) return 'armor';
  if (SHIELDS[itemId]) return 'shield';
  if (AMMO[itemId]) return 'ammo';
  if (SUPPLIES[itemId]) return 'supply';
  if (GEMS[itemId]) return 'gem';
  if (JEWELRY[itemId]) return 'jewelry';
  return null;
}
const CATS = [['WEAPONS', 'weapon'], ['RANGED_WEAPONS', 'ranged'], ['ARMOR', 'armor'], ['SHIELDS', 'shield'], ['AMMO', 'ammo'], ['SUPPLIES', 'supply']];
const norm = (s) => String(s || '').toLowerCase().replace(/\b(chain|plate)mail\b/g, '$1 mail').replace(/\s*\+\d.*$/, '').replace(/\s*\([^)]*\)\s*$/, '').replace(/[’']/g, '\'').replace(/\s+/g, ' ').trim();
// Find an item by the name a character sheet stores: its name, an old AMMOG name or the OSRIC table name.
// A trailing "(…)" and a magic "+1" are ignored, so "Torch (5)" and "Long Sword +1" still resolve.
const namedWeapons = new Map([['frost brand','Long Sword'],['trollbane','Long Sword'],['nine lives stealer','Long Sword'],['dagger of venom','Dagger'],['hammer of the dwarfs','Light Warhammer'],['giantbane','Long Sword'],['axe of hurling','Hand Axe']]);
function findByName(name, tables) {
  name = namedWeapons.get(norm(name)) || name;
  const n = norm(name).replace(/\bcross[ -]?bow,?\s+(light|heavy)\b/g,'$1 crossbow').replace(/\bcross[ -]bow\b/g,'crossbow'), full = String(name || '').toLowerCase().trim();
  if (!n) return null;
  const list = [];
  for (const [t, cat] of CATS) if (!tables || tables.includes(t)) for (const [id, it] of Object.entries(TABLES[t])) list.push({ id, cat, it });
  const names = (x) => [x.it.name, x.it.osric].concat(x.it.aliases || []).filter(Boolean);
  const n2 = n.replace(/^(.*?)(\S+),\s*(\S+)$/, '$1$3 $2');     // "frost brand sword, long" reads as "frost brand long sword"
  const hit = list.find((x) => names(x).some((m) => m.toLowerCase() === full)) || list.find((x) => names(x).some((m) => norm(m) === n))
    || list.find((x) => [x.it.name].concat(x.it.aliases || []).some((m) => (n.includes(norm(m)) || n2.includes(norm(m))) && norm(m).length > 3));
  return hit ? Object.assign({ id: hit.id, category: hit.cat }, hit.it) : null;
}
function findWeapon(name) { return findByName(name, ['WEAPONS', 'RANGED_WEAPONS']); }
// "2, or 1 (STR n+)": two hands unless the wielder's Strength is n or more
function isTwoHanded(def, str) {
  if(def?.oneHandStr||def?.versatile){
    if(def.grip===1)return false;
    if(def.grip===2)return true;
  }
  if (!def || !def.twoHand) return false;
  return !(def.oneHandStr && +str >= def.oneHandStr);
}
// A price in gp as the book writes it: "2 gp", "5 sp", "1 cp", "2 gp 5 sp"
function priceText(gp, plus) {
  const cp = Math.round((+gp || 0) * 100);
  if (!cp) return '—';
  const g = Math.floor(cp / 100), s = Math.floor((cp % 100) / 10), c = cp % 10;
  let t;
  if (!g && !s) t = c + ' cp';
  else if (!g && !c) t = s + ' sp';
  else if (!g) t = (s * 10 + c) + ' cp';
  else t = g + ' gp' + (s ? ' ' + s + ' sp' : '') + (c ? ' ' + c + ' cp' : '');
  return t + (plus ? '+' : '');
}
function weightText(it) {
  if (it.mount || it.vehicle) return '';
  if (!it.weight && it.wornWeight) return 'worn (' + it.wornWeight + ' lb carried)';
  return it.weight ? it.weight + ' lb' : '';
}

// Shop listing. stock 'village' leaves out town-only goods (returned in `elsewhere`). Every class sees everything
// (a player may be buying for a henchman); `classes` stays on the items for the character record's own filter.
function getShopListing(shopType, charClass, opts) {
  const shop = SHOP_TYPES[shopType];
  if (!shop) return null;
  const stock = (opts && opts.stock) || 'town';
  const items = [], elsewhere = [], found = [];
  const add = (ids, T, category) => (ids || []).forEach((id) => {
    const it = T[id]; if (!it) return;
    if (it.notSold) { if (it.notSold === 'found') found.push(it.name); return; }
    const row = Object.assign({ id, category }, it);
    if (it.town && stock === 'village') elsewhere.push(row); else items.push(row);
  });
  add(shop.sells.armor, ARMOR, 'armor');
  add(shop.sells.shields, SHIELDS, 'shield');
  add(shop.sells.weapons, WEAPONS, 'weapon');
  add(shop.sells.ranged, RANGED_WEAPONS, 'ranged');
  add(shop.sells.ammo, AMMO, 'ammo');
  add(shop.sells.supplies, SUPPLIES, 'supply');
  return { shopName: shop.name, items, elsewhere, found, buyRate: shop.buyRate };
}

// Armour movement cap (PG 1.5.3.3): the lowest cap of the armour worn, in feet per round, or null
function armourProfile(c,rule='half'){
  const rows=(c?.items||[]).filter(r=>!r.in&&!r.away&&!r._nocarry&&(r.notes==='armor'||(r.name===c.armorWorn&&r.notes!=='shield')));
  const row=rows.find(r=>r.worn&&r.name===c.armorWorn)||rows.find(r=>r.worn)||
    rows.find(r=>r.name===c.armorWorn&&r.worn==null);
  const name=row?.name||(!(c?.items||[]).some(r=>r.name===c?.armorWorn)&&c?.armorWorn)||'';
  const def=name&&findByName(name.replace(/chainmail/ig,'chain mail').replace(/platemail/ig,'plate mail'),['ARMOR']);
  const magic=!!(row?.magic||row?.notes==='magical'||/\+\s*[1-9]/.test(name));
  const normal=row?.itemRules?.combat?.move?row.itemRules.combat.move/10:def?.moveCap?def.moveCap/10:null;
  const cap=normal&&magic?Math.min(12,normal+3):normal;
  const raw=Number(row?.weight)||0;
  // Some imported sheets already record the campaign half weight.
  const adjusted=magic&&raw>0&&raw===def?.weight*5;
  const discount=!magic?0:rule==='osric'?raw:adjusted?0:raw/2;
  return {row,normal,cap,magic,raw,discount,adjusted};
}
function armourMoveCap(armourName) {
  const a = findByName(armourName, ['ARMOR']);
  return a && a.moveCap ? a.moveCap : null;
}

// --- Old AMMOG helpers, kept for adnd.html and other callers ---
function calculateAC(player) {
  let ac = 10;
  if (player.equippedArmor && ARMOR[player.equippedArmor]) ac = ARMOR[player.equippedArmor].ac;
  if (player.equippedOffhand && SHIELDS[player.equippedOffhand]) ac -= SHIELDS[player.equippedOffhand].acBonus;
  ac -= dexAcBonus(player.dex || 10);
  return ac;
}
function dexAcBonus(dex) {
  if (dex <= 3) return -4; if (dex === 4) return -3; if (dex === 5) return -2; if (dex === 6) return -1;
  if (dex <= 14) return 0; if (dex === 15) return 1; if (dex === 16) return 2; if (dex === 17) return 3;
  return 4;
}
function getWeaponInfo(player) {
  const w = player.equippedWeapon && WEAPONS[player.equippedWeapon];
  if (w) return { damage: w.damage, damageL: w.damageL || w.damage, speedFactor: w.speedFactor, length: w.length, space: w.space,
    settable: !!w.settable, verb: w.verb, name: w.name, ranged: false };
  return { damage: [1, 2], damageL: [1, 2], speedFactor: 1, length: 0, space: 0, verb: 'punches', name: 'fists', ranged: false };
}
function getRangedWeaponInfo(player) {
  const w = player.equippedRanged && RANGED_WEAPONS[player.equippedRanged];
  if (!w) return null;
  return { id: player.equippedRanged, damage: w.damage, damageL: w.damageL || w.damage, verb: w.verb, name: w.name, ranged: true, ammoType: w.ammoType, rof: w.rof, inc: w.inc };
}
// PHB Table I: missile to-hit adjustment for Dexterity
function dexMissileBonus(dex) {
  if (dex <= 3) return -3; if (dex === 4) return -2; if (dex === 5) return -1;
  if (dex <= 15) return 0; if (dex === 16) return 1; if (dex === 17) return 2;
  return 3;
}
// OSRIC range increments: −2 for each increment past the first; beyond five increments, no shot (mod null)
function getRangeModifier(distanceFt, inc) {
  const n = Math.max(1, Math.ceil(distanceFt / inc - 1e-9));
  if (n > 5) return { mod: null, bracket: 'out of range' };
  return { mod: -2 * (n - 1), bracket: n === 1 ? 'first increment' : 'increment ' + n };
}
function calculateWeight(player) {
  let weight = 0;
  for (const id of [player.equippedArmor, player.equippedOffhand, player.equippedWeapon, player.equippedRanged]) { const d = id && getItemDef(id); if (d) weight += d.weight || 0; }
  for (const id of player.inventory || []) { const d = getItemDef(id); if (d) weight += d.weight || 0; }
  return weight + (player.gold || 0) / 10;
}
// Item forms store catalogue IDs. Learned proficiencies retain their canonical names.
function weaponOptions(select,choices,byName=false){
  const groups=new Map();
  for(const entry of choices){
    const def=typeof entry==='string'?findWeapon(entry):entry;
    if(!def)continue;
    const {id,name}=def;
    const group=RANGED_WEAPONS[id]?'Missile weapons':WEAPONS[id]?.thrown?'Melee and hurled':'Melee weapons';
    if(!groups.has(group)){
      const el=document.createElement('optgroup');
      el.label=group;
      groups.set(group,el);
    }
    const option=new Option(name,byName?name:id);
    option.title=getItemDef(id).osric||name;
    groups.get(group).append(option);
  }
  for(const group of ['Melee weapons','Melee and hurled','Missile weapons']){
    if(groups.has(group))select.append(groups.get(group));
  }
}
function getAllWeapons() {
  return Object.entries(WEAPONS).concat(Object.entries(RANGED_WEAPONS)).map(([id, w]) => ({ id, name: w.name, classes: w.classes }));
}
const VALID_OFFHAND_WEAPONS = ['dagger', 'hand_axe'];
function isValidOffhand(itemId) { return !!(SHIELDS[itemId] || VALID_OFFHAND_WEAPONS.includes(itemId)); }
function getOffhandType(itemId) { if (!itemId) return null; if (SHIELDS[itemId]) return 'shield'; if (VALID_OFFHAND_WEAPONS.includes(itemId)) return 'weapon'; return null; }
function getOffhandWeaponInfo(player) {
  const w = player.equippedOffhand && WEAPONS[player.equippedOffhand];
  return w ? { damage: w.damage, damageL: w.damageL || w.damage, speedFactor: w.speedFactor, verb: w.verb, name: w.name } : null;
}
function dualWieldPenalties(dex) {
  let react = 0; if (dex >= 18) react = 3; else if (dex === 17) react = 2; else if (dex === 16) react = 1;
  let extra = 0; if (dex <= 5) extra = dex <= 3 ? -3 : dex === 4 ? -2 : -1;
  return { primary: Math.min(0, -2 + react) + extra, secondary: Math.min(0, -4 + react) + extra };
}
function isWeaponTwoHanded(weaponId, str) {
  if (!weaponId) return false;
  if (RANGED_WEAPONS[weaponId]) return !!RANGED_WEAPONS[weaponId].twoHand;
  return isTwoHanded(WEAPONS[weaponId], str);
}

// Both Gear windows use the same slot rules. Keep the old item in inventory.
function wearableSlot(row) {
  if (!row || row.treasure || row._nocarry) return null;
  if (['armor','shield'].includes(row.notes)) return row.notes;
  const def = findByName(row.name);
  return ['armor','shield'].includes(def?.category) ? def.category : null;
}
function wearAction(c, r, equip, ctx) {
  const slot = wearableSlot(r);
  if (!slot || r.in || ctx.away(r)) return null;
  const shield = slot === 'shield';
  const def = findByName(r.name, [shield ? 'SHIELDS' : 'ARMOR']);
  const blocked = () => {
    if (ctx.locked() || !c.items.includes(r) || r.in || ctx.away(r)) return 'Reopen Gear outside combat.';
    if (!equip) return '';
    if (shield && ctx.hand().k === 'both') return 'Your weapon needs both hands.';
    if (def && !ctx.gm && !ctx.classes.some(k => canUseItem(k, def))) return 'Your class cannot use this item.';
    if (!shield && !def && r.itemRules?.combat?.ac == null) return 'Set the armour AC in the item editor first.';
    return '';
  };
  const off = blocked();
  return {label:(equip?'○ Equipped':'○ Carried')+(off?' · '+off:''),off,go(){
    if (blocked()) return;
    if (equip && shield && ctx.hand().k === 'light') ctx.extinguish();
    if (equip) for (const other of c.items) if (other.notes === slot) other.worn=false;
    if (r.notes==='magical') r.magic=true;
    r.notes=slot;
    r.worn=equip;
    if (shield) c.shieldSlung=false;
    ctx.commit();
  }};
}

const ADNDEquipment = {
  wearableSlot, wearAction,
  VERSION: '7.3.0',
  ARMOR, SHIELDS, WEAPONS, RANGED_WEAPONS, AMMO, SUPPLIES, GEMS, JEWELRY, SHOP_TYPES, GROUP_NAMES, OLD_IDS,
  CLASS_USE, canUseItem, getItemDef, getItemCategory, findByName, findWeapon, isTwoHanded, priceText, weightText, armourMoveCap, armourProfile,
  calculateAC, dexAcBonus, getWeaponInfo, getRangedWeaponInfo,
  dexMissileBonus, getRangeModifier,
  getShopListing, calculateWeight, ammunition, getAllWeapons, weaponOptions,
  isValidOffhand, getOffhandType, getOffhandWeaponInfo, dualWieldPenalties, isWeaponTwoHanded,
  VALID_OFFHAND_WEAPONS,
};
if (typeof module !== 'undefined' && module.exports) module.exports = ADNDEquipment;
if (typeof window !== 'undefined') window.ADNDEquipment = ADNDEquipment;
})();
