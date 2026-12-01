// Artifacts of the Ancients (ARTIFACTS AND EQUIPMENT, pp. 29-37), experience values (p. 42), identification chart
// (CHART A/B/C lists, p. 31) and weapon class (WEAPON CLASS TABLE, p. 19). Ranges in meters. `life` is battery life as
// printed (shots, minutes or hours). Items the 1e charts do not name (drugs, cells) are put on Chart A, marked
// chartRuling. 2e backs this: it rates the cells A or B, its simplest complexities, and rates the drugs E, the complexity
// it gives the energy cloak, communications sender and anti-grav sled, which 1e puts on Chart A.
const d = (count, sides) => ({ count, sides });
const r = (effective, max) => ({ effective, max });
const cell = (type, life, cells = 1) => ({ cell: type, cells, life });
// 2e WEAPON, GENERAL EQUIPMENT, ARMOR and TRANSPORT TABLES, CODE column: complexity letter A-H and Tech Level I-III, for the items
// 2e lists (supplied by the referee, 1 Dec 2026). The game identifies artifacts on the 1e charts; this is reference.
export const COMPLEXITY_2E = Object.freeze({ 'sheath-armor': 'AII', 'plastic-armor': 'EII', 'energized-armor': 'EIII', 'inertia-armor': 'EIII', 'powered-plate': 'EIII', 'powered-alloyed-plate': 'EIII', 'powered-scout-armor': 'EIII', 'powered-battle-armor': 'EIII', 'powered-attack-armor': 'EIII', 'powered-assault-armor': 'EIII', 'civilian-combustion': 'GIII', 'military-combustion': 'GIII', 'turbine-car': 'GIII', 'hover-car': 'GIII', 'flit-car': 'GIII', 'environmental-car': 'GIII', 'bubble-car': 'GIII', 'slug-thrower': 'DII', 'needler': 'DIII', 'stun-ray': 'DIII', 'laser-pistol': 'DIII', 'mark-v-blaster': 'DIII', 'black-ray-gun': 'DIII', 'stun-rifle': 'DIII', 'laser-rifle': 'DIII', 'mark-vii-blaster-rifle': 'DIII', 'fusion-rifle': 'DIII', 'vibro-dagger': 'CII', 'vibro-blade': 'CII', 'energy-mace': 'BII', 'stun-whip': 'DII', 'tear-gas-grenade': 'FII', 'stun-grenade': 'FII', 'poison-gas-grenade': 'FIII', 'chemical-explosive-grenade': 'FIII', 'fragmentation-grenade': 'FII', 'energy-grenade': 'FIII', 'photon-grenade': 'FIII', 'torc-grenade': 'FIII', 'small-damage-pack': 'FIII', 'concentrated-damage-pack-small': 'FIII', 'concentrated-damage-pack-large': 'FIII', 'fission-bomb': 'FIII', 'fusion-bomb': 'FIII', 'concussion-bomb': 'FIII', 'matter-bomb': 'FIII', 'negation-bomb': 'FIII', 'neutron-bomb': 'FIII', 'trek-bomb': 'FIII', 'mutation-bomb': 'FIII', 'micro-missile': 'FIII', 'mini-missile': 'FIII', 'surface-missile': 'FIII', 'portent': 'BIII', 'energy-cloak': 'EIII', 'control-baton': 'BIII', 'communications-sender': 'EII', 'medi-kit': 'EIII', 'anti-grav-sled': 'EIII', 'uv-ir-goggles': 'BIII', 'chemical-cell': 'AII', 'solar-cell': 'BII', 'hydrogen-cell': 'AII', 'atomic-cell': 'AIII', 'energy-cell-charger': 'EIII', 'pain-reducer': 'EII', 'mind-booster': 'EI', 'sustenance-dose': 'EIII', 'interra-shot': 'EIII', 'stim-dose': 'EIII', 'cur-in-dose': 'EIII', 'suggestion-change': 'EIII', 'accelera-dose': 'EII', 'anti-radiation-serum': 'EIII' });
// 2e TRANSPORT TABLE for the Ancient vehicles: armour class and hit points of the vehicle, speed by mode (kph) and the 2e
// price in gold (null: not for sale). 1e gives vehicles no armour class or hit points. Reference for vehicle play.
export const VEHICLE_2E = Object.freeze({ 'civilian-combustion': { ac: 4, hp: 100, kph: { ground: 180 }, gold: 4000, as2e: 'Civilian Ground Car' }, 'military-combustion': { ac: 3, hp: 400, kph: { ground: 160 }, gold: 5500, as2e: 'Military Ground Car' }, 'turbine-car': { ac: 4, hp: 100, kph: { ground: 140 }, gold: 4500, as2e: 'Turbine Car' }, 'hover-car': { ac: 4, hp: 150, kph: { hover: 300 }, gold: 5000, as2e: 'Hover Car' }, 'flit-car': { ac: 4, hp: 250, kph: { hover: 200, flying: 400 }, gold: null, as2e: 'Flit Car' }, 'environmental-car': { ac: 4, hp: 250, kph: { flying: 500, hover: 150, diving: 75 }, gold: null, as2e: 'E Car' }, 'bubble-car': { ac: 2, hp: 300, kph: { flying: 1050, diving: 100 }, gold: null, as2e: 'Bubble Car' } });
const x = (id, name, category, chart, xp, more = {}) => Object.freeze({ id, name, category, chart, xp, wc: null, range: null, damage: null, power: null, ac: null, area: null, notes: '', complexity2e: COMPLEXITY_2E[id] ?? null, ...(VEHICLE_2E[id] ? { vehicle2e: VEHICLE_2E[id] } : {}), ...more });

export const ARTIFACTS = Object.freeze([
    // PISTOLS (d6)
    x('slug-thrower', 'Slug thrower', 'pistol', 'A', 200, { wc: 10, range: r(20, 40), damage: d(2, 6), power: cell('hydrogen', '5 clips'), stun: true, calibres: [{ name: '.17 derringer', range: r(10, 20), damage: d(1, 6), xp: 150 }, { name: '.38', range: r(20, 40), damage: d(2, 6), xp: 200 }, { name: '.75 prison special', range: r(30, 60), damage: d(3, 6), xp: 250 }], notes: 'Rubber slugs, 15-50 to a clip, one a round. Stunning damage: at half the target\'s hit points it falls unconscious 1-6 minutes; stun damage returns on waking.' }),
    x('needler', 'Needler', 'pistol', 'A', 400, { wc: 11, range: r(50, 100), damage: { effect: 'paralysis 12 or poison 17' }, power: cell('chemical', '3 clips'), notes: 'Clips of 10 darts, one a round, silent. Paralysis lasts 20 minutes less 1 per point of Constitution.' }),
    x('stun-ray', 'Stun ray', 'pistol', 'A', 500, { wc: 12, range: r(25, 50), damage: { effect: 'stun' }, power: cell('solar', '10 shots'), notes: 'Stunned 20 minutes less 1 per point of Constitution.' }),
    x('laser-pistol', 'Laser pistol', 'pistol', 'A', 1000, { wc: 13, range: r(100, 200), damage: d(5, 6), power: cell('hydrogen', '10 shots'), notes: 'Armour class 2 deflects the first hit, class 1 the first two.' }),
    x('mark-v-blaster', 'Mark V blaster', 'pistol', 'A', 1500, { wc: 14, range: r(75, 150), damage: d(7, 6), power: cell('hydrogen', '5 shots'), notes: 'Makes a 10 cm hole in what it hits if the target is killed, unshielded or inanimate.' }),
    x('black-ray-gun', 'Black ray gun', 'pistol', 'A', 2000, { wc: 15, range: r(25, 50), damage: { effect: 'death to living targets without a force field' }, power: cell('chemical', '4 shots'), notes: 'No effect on non-living targets.' }),
    // RIFLES (d4)
    x('stun-rifle', 'Stun rifle', 'rifle', 'A', 1000, { wc: 12, range: r(100, 200), damage: { effect: 'stun' }, power: cell('solar', '5 shots'), notes: 'Stunned 20 minutes less 1 per point of Constitution.' }),
    x('laser-rifle', 'Laser rifle', 'rifle', 'A', 2000, { wc: 13, range: r(300, 600), damage: d(6, 6), power: cell('hydrogen', '5 shots'), notes: 'Armour class 2 deflects the first hit, class 1 the first two.' }),
    x('mark-vii-blaster-rifle', 'Mark VII blaster rifle', 'rifle', 'A', 3000, { wc: 14, range: r(225, 450), damage: d(8, 6), power: cell('hydrogen', '5 shots', 2), notes: 'Makes a 10 cm hole in what it hits if the target is killed, unshielded or inanimate.' }),
    x('fusion-rifle', 'Fusion rifle', 'rifle', 'A', 4000, { wc: 16, range: r(350, 700), damage: { effect: 'two beams of intensity 18 radiation (RADIATION MATRIX)' }, power: cell('atomic', '10 shots'), notes: 'Cabled to a back-pack converter holding the atomic cell; the user must be reasonably human in shape.' }),
    // ENERGY WEAPONS (d4): reach of the user
    x('vibro-dagger', 'Vibro dagger', 'energy-weapon', 'A', 150, { wc: 4, damage: { points: 10 }, power: cell('hydrogen', '30 minutes'), notes: 'A 20 cm force-field knife; cuts anything but another force field.' }),
    x('vibro-blade', 'Vibro blade', 'energy-weapon', 'A', 300, { wc: 5, damage: { points: 25 }, power: cell('hydrogen', '20 minutes'), notes: 'A force-field sword; cuts anything but another force field.' }),
    x('energy-mace', 'Energy mace', 'energy-weapon', 'A', 500, { wc: 5, damage: { points: 30 }, power: cell('chemical', '15 minutes'), notes: 'Cannot damage targets protected by energy shields.' }),
    x('stun-whip', 'Stun whip', 'energy-weapon', 'A', 400, { wc: 6, damage: { effect: 'stun' }, power: cell('chemical', '30 minutes'), notes: '3 m whip. Stunned 20 minutes less 1 per point of Constitution.' }),
    // GRENADES (d6): explode the round after the pin is pulled; thrown 3 m per point of Physical Strength
    x('tear-gas-grenade', 'Tear gas grenade', 'grenade', 'A', 250, { wc: 8, area: 10, damage: { effect: 'each round in the cloud: -1 armour class, +2 to be hit' }, notes: 'Cloud lasts 1-6 minutes; recover one step per 3 rounds out of it. The gas grenade entry covers tear, stun and poison gas.' }),
    x('stun-grenade', 'Stun grenade', 'grenade', 'A', 250, { wc: 8, area: 10, damage: { effect: 'poison save each round, random intensity; D = stunned' }, notes: 'Cloud lasts 1-4 minutes. Stunned 20 minutes less 1 per point of Constitution.' }),
    x('poison-gas-grenade', 'Poisonous gas grenade', 'grenade', 'A', 250, { wc: 8, area: 10, damage: { effect: 'poison save each round, intensity 3d6' }, notes: 'Cloud lasts 1-6 minutes.' }),
    x('chemical-explosive-grenade', 'Chemical explosive grenade', 'grenade', 'A', 400, { wc: 8, area: 10, damage: d(10, 6) }),
    x('fragmentation-grenade', 'Fragmentation grenade', 'grenade', 'A', 250, { wc: 8, area: 10, damage: d(5, 6) }),
    x('energy-grenade', 'Energy grenade', 'grenade', 'A', 450, { wc: 8, area: 10, damage: d(12, 6), notes: 'Half damage to armour classes 8 and 9.' }),
    x('photon-grenade', 'Photon grenade', 'grenade', 'A', 500, { wc: 8, area: 10, damage: { effect: 'death to all without force fields or energy shields' } }),
    x('torc-grenade', 'Torc grenade', 'grenade', 'A', 750, { wc: 8, area: 15, damage: { effect: 'disintegrates everything not shielded' } }),
    // BOMBS & MISSILES (2d8)
    x('small-damage-pack', 'Small damage pack', 'bomb', 'A', 300, { area: 10, damage: d(6, 6), kg: 5 }),
    x('concentrated-damage-pack-small', 'Concentrated damage pack (small)', 'bomb', 'A', 600, { area: 30, damage: d(10, 6), kg: 20 }),
    x('concentrated-damage-pack-large', 'Concentrated damage pack (large)', 'bomb', 'A', 700, { area: 50, damage: d(12, 6), kg: 40 }),
    x('fission-bomb', 'Fission bomb', 'bomb', 'A', 1700, { area: 1000, damage: { points: 200 }, notes: 'Clean 200 points; dirty 300 points plus intensity 15 radiation, three saves.' }),
    x('fusion-bomb', 'Fusion bomb', 'bomb', 'A', 1000, { area: 50, damage: { points: 75 } }),
    x('concussion-bomb', 'Concussion bomb', 'bomb', 'A', 750, { area: 50, damage: { effect: 'poison save against intensity 15; D = stunned' }, notes: 'Gas cloud lasts 2-12 minutes.' }),
    x('matter-bomb', 'Matter bomb', 'bomb', 'A', 800, { area: 10, damage: { points: 75 }, notes: 'Comes in all sizes; referee may make larger ones.' }),
    x('negation-bomb', 'Negation bomb', 'bomb', 'A', 1250, { area: 30, damage: { effect: 'drains all unshielded energy sources; halves force fields' }, notes: 'Stops a broadcast-powered robot without a shield for 4-24 minutes. No effect on living matter.' }),
    x('neutron-bomb', 'Neutron bomb', 'bomb', 'A', 1500, { area: 500, damage: { points: 100 }, notes: 'Kills any living creature without a force field, or whose field the blast destroys.' }),
    x('trek-bomb', 'Trek bomb', 'bomb', 'A', 1800, { area: 30, damage: { effect: 'disintegrates everything not shielded; 30 points to force fields' }, kg: 25 }),
    x('mutation-bomb', 'Mutation bomb', 'bomb', 'A', 1500, { area: 30, damage: { effect: '01-60 a random defect, 61-100 intensity 12 radiation' }, kg: 10 }),
    x('micro-missile', 'Micro missile', 'missile', 'A', 0, { wc: 16, range: r(500, 1000), area: 10, damage: d(7, 6), notes: 'Hand-grip launcher. No experience value printed.' }),
    x('mini-missile', 'Mini missile', 'missile', 'A', 0, { wc: 16, range: r(1000, 2000), area: 20, damage: { points: 50 }, notes: 'Shoulder launcher. No experience value printed.' }),
    x('surface-missile', 'Surface missile', 'missile', 'A', 0, { range: r(40000, 80000), area: 100, damage: { points: 150 }, notes: 'Needs a computer- and radar-directed turret. Neutron, negation and fission missiles carry those warheads.' }),
    // ARMOR (d10): made for Pure Strain Humans
    x('sheath-armor', 'Sheath armour', 'armor', 'A', 300, { ac: 4, notes: 'Police riot armour.' }),
    x('powered-plate', 'Powered plate', 'armor', 'A', 650, { ac: 3, power: cell('atomic', '50 hours'), move: 20 }),
    x('powered-alloyed-plate', 'Powered alloyed plate', 'armor', 'A', 1000, { ac: 2, power: cell('atomic', '45 hours'), move: 30 }),
    x('plastic-armor', 'Plastic armour', 'armor', 'A', 500, { ac: 3, notes: 'Unpowered; does not encumber.' }),
    x('energized-armor', 'Energized armour', 'armor', 'A', 1250, { ac: 2, power: cell('atomic', '40 hours'), notes: 'Jet-assisted jumps up to 200 m a round.' }),
    x('inertia-armor', 'Inertia armour', 'armor', 'A', 1500, { ac: 2, power: cell('atomic', '60 hours', 2), field: { partial: true, absorbs: 25 }, notes: 'Partial field: proof against black rays, radiation and poison gas; absorbs half of damage, up to 25 a round.' }),
    x('powered-scout-armor', 'Powered scout armour', 'armor', 'B', 2000, { ac: 2, power: cell('atomic', '54 hours', 2), field: { absorbs: 20 }, fly: 250 }),
    x('powered-battle-armor', 'Powered battle armour', 'armor', 'B', 2000, { ac: 2, power: cell('atomic', '48 hours', 2), field: { absorbs: 30 }, fly: 100, punch: d(8, 6) }),
    x('powered-attack-armor', 'Powered attack armour', 'armor', 'B', 2400, { ac: 1, power: cell('atomic', '42 hours', 2), field: { absorbs: 40 }, fly: 150, punch: d(9, 6), notes: 'Laser pistol in each forefinger, helmet micro-missile launcher (20), shoulder grenade launcher (15).' }),
    x('powered-assault-armor', 'Powered assault armour', 'armor', 'B', 2800, { ac: 1, power: cell('atomic', '48 hours', 3), field: { absorbs: 50 }, fly: 200, punch: d(9, 6), notes: 'As attack armour otherwise.' }),
    // VEHICLES (d8)
    x('civilian-combustion', 'Civilian internal combustion vehicle', 'vehicle', 'B', 500, { notes: 'Alcohol or fossil fuel; tanks long evaporated.' }),
    x('military-combustion', 'Military alcohol combustion vehicle', 'vehicle', 'B', 500, { notes: 'Jeeps, trucks, carriers; wheeled, tracked or limited anti-grav.' }),
    x('turbine-car', 'Turbine car', 'vehicle', 'B', 750, { notes: 'Wheeled, fossil-fuel turbine; roof solar cell runs lights, radar, climate.' }),
    x('hover-car', 'Hover car', 'vehicle', 'B', 900, { power: cell('atomic', '20,000 km'), kph: 300, notes: 'Steam turbine; 600 km on 50 litres of water.' }),
    x('flit-car', 'Flit car', 'vehicle', 'B', 1200, { power: cell('atomic', '200 hours ground, 100 flight'), kph: 400, notes: '200 kph hovering; 16 km ceiling.' }),
    x('environmental-car', 'Environmental car', 'vehicle', 'C', 1750, { kph: 500, notes: 'Air 500, ground 150, underwater 75 kph; space capable. Own reactor.' }),
    x('bubble-car', 'Bubble car', 'vehicle', 'C', 2500, { field: { absorbs: 25 }, notes: '20 passengers or 3 t; space and ocean depths; ten times the speed of sound.' }),
    // MISCELLANEOUS ENERGY DEVICES (d12)
    x('portent', 'Portent', 'device', 'A', 500, { power: cell('solar', '24 hours', 2), field: { absorbs: 5, burnsOut: true }, notes: 'Four-man weather shield.' }),
    x('energy-cloak', 'Energy cloak', 'device', 'A', 400, { power: cell('chemical', '12 hours'), notes: 'Powered, completely resistant to laser beams.' }),
    x('control-baton', 'Control baton', 'device', 'A', 750, { stage: 4, notes: 'Switches powered armour on or off at a touch, finds it within 1 km, and identifies the user to robots as command personnel.' }),
    x('communications-sender', 'Communications sender', 'device', 'A', 300, { power: cell('chemical', 'varies'), notes: 'Two-way radio or TV, up to 100 km.' }),
    x('medi-kit', 'Medi-kit', 'device', 'B', 800, { power: cell('chemical', 'about 4 treatments per problem'), notes: 'Less likely to work the further the patient is from Pure Strain Human stock.' }),
    x('anti-grav-sled', 'Anti-grav sled', 'device', 'A', 500, { power: cell('atomic', '100 hours'), notes: 'Carries up to 25 t at 50 cm; over 2 t needs a powered tow.' }),
    x('uv-ir-goggles', 'Ultraviolet and infrared goggles', 'device', 'A', 150),
    x('chemical-cell', 'Chemical energy cell', 'device', 'A', 50, { chartRuling: true, notes: 'Rechargeable; loses its charge after 1-6 years of disuse.' }),
    x('solar-cell', 'Solar energy cell', 'device', 'A', 100, { chartRuling: true, notes: 'Recharges in bright light.' }),
    x('hydrogen-cell', 'Hydrogen energy cell', 'device', 'A', 150, { chartRuling: true, notes: 'Rechargeable; does not lose its charge through disuse.' }),
    x('atomic-cell', 'Atomic energy cell', 'device', 'A', 250, { chartRuling: true, kg: 12, notes: 'Holds its charge up to 1000 years; recharged only by replacing its fuel cylinder.' }),
    x('energy-cell-charger', 'Energy cell charger', 'device', 'B', 500, { notes: 'Needs line or broadcast power; hydrogen cells take twice as long as chemical.' }),
    // MEDICAL (d12)
    x('pain-reducer', 'Pain reducer', 'medical', 'A', 100, { chartRuling: true, notes: '4 hours: no pain, +1 hit point per point of Constitution, lost when it wears off.' }),
    x('mind-booster', 'Mind booster', 'medical', 'A', 100, { chartRuling: true, notes: '+3 Mental Strength for an hour; then 4 hours total rest or lose 3 Intelligence for good.' }),
    x('sustenance-dose', 'Sustenance dose', 'medical', 'A', 100, { chartRuling: true, notes: 'A full day\'s nourishment.' }),
    x('interra-shot', 'Interra shot', 'medical', 'A', 100, { chartRuling: true, notes: 'Truth serum for ten minutes; the subject forgets the questioning.' }),
    x('stim-dose', 'Stim dose', 'medical', 'A', 100, { chartRuling: true, notes: '+3 Physical Strength, +1 Dexterity for an hour; then 4 hours rest or lose 1 Physical Strength for good.' }),
    x('cur-in-dose', 'Cur-in dose', 'medical', 'A', 100, { chartRuling: true, notes: 'Negates any poison or drug.' }),
    x('suggestion-change', 'Suggestion change', 'medical', 'A', 100, { chartRuling: true, notes: 'Follows the suggestions of the first person seen for up to 4 hours.' }),
    x('accelera-dose', 'Accelera dose', 'medical', 'A', 100, { chartRuling: true, damage: { effect: 'restores 1d10 hit points' } }),
    x('anti-radiation-serum', 'Anti-radiation serum', 'medical', 'A', 100, { chartRuling: true, notes: 'Given at once, restores hit points lost to radiation; does not cure death.' }),
    x('rejuv-chamber', 'Rejuv-chamber', 'medical', 'B', 2500, { notes: 'Full healing: 100% if down no more than half, 75% at a quarter left, 50% below. Once a month; each extra use is 30% death.' }),
    x('stasis-chamber', 'Stasis chamber', 'medical', 'B', 2500, { notes: 'Suspended animation until authorized personnel release the patient.' }),
    x('life-ray', 'Life ray', 'medical', 'C', 4000, { notes: '50% to revive the dead within 24 hours; one try per person; the revived reroll all attributes.' })
]);
export const artifactById = id => ARTIFACTS.find(a => a.id === id) ?? null;
