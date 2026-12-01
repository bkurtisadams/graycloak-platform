// Item catalog: what each kind of loose item is. A carried item (an instance) points here by its id, Foundry-style
// (instance uid ~ Foundry _id, id ~ compendium source), and keeps only its own state: qty, charges, identification.
// stack: alike instances merge into one record with a quantity. Weights: 1e where printed, otherwise the 2e KILO tables.
const entry = (name, kg, stack = false, extra = {}) => Object.freeze({ name, kg, stack, ...extra });
const base = {
    backpack: entry('Backpack', 1), bedroll: entry('Bedroll', 2), 'heavy-clothing': entry('Heavy clothing', 5), 'light-clothing': entry('Light clothing', 1),
    rope: entry('Rope', 1, true), lantern: entry('Lantern', 2), 'water-skin': entry('Water skin', .5, true), 'dried-rations': entry('Dried rations', 2, true),
    'iron-rations': entry('Iron rations', 1, true), torch: entry('Torch', .5, true), 'iron-spike': entry('Iron spike', .25, true), 'medi-kit': entry('Medi-kit', 1),
    'chemical-cell': entry('Chemical energy cell', .25, true), 'hydrogen-cell': entry('Charged hydrogen cell', .25, true), 'solar-cell': entry('Solar energy cell', .5, true),
    'atomic-cell': entry('Atomic energy cell', 12, true), 'energy-cell-charger': entry('Energy cell charger', 1), 'control-baton': entry('Control baton', .5),
    'anti-grav-sled': entry('Anti-grav sled', 300), 'duralloy-sheet': entry('Duralloy sheet', .15, true), supplies: entry('Travel supplies', 2, true),
    'spare-part': entry('Robot spare part', 1, true), salvage: entry('Ancient mechanical salvage', 1, true), 'service-notes': entry('Ancient maintenance notes', .1),
    'laser-pistol': entry('Laser pistol', .5), 'laser-rifle': entry('Laser rifle', 2), 'accelera-dose': entry('Accelera dose', .1, true),
    'anti-radiation-serum': entry('Anti-radiation serum', .1, true), 'cur-in-dose': entry('Cur-in dose', .1, true), 'stim-dose': entry('Stim dose', .1, true),
    'sustenance-dose': entry('Sustenance dose', .1, true), 'energy-cloak': entry('Energy cloak', 1), 'communications-sender': entry('Communications sender', 3),
    communicator: entry('Communicator', .5), portent: entry('Portent', 1), 'ultraviolet-goggles': entry('Ultraviolet goggles', .2),
    'small-damage-pack': entry('Small damage pack', 5), 'concentrated-damage-pack-small': entry('Concentrated damage pack, small', 20),
    'concentrated-damage-pack-large': entry('Concentrated damage pack, large', 40), 'trek-bomb': entry('Trek bomb', 25), 'mutation-bomb': entry('Mutation bomb', 10),
    'outpost-device': entry('Unidentified Ancient device', .5)
};
// Each poison intensity has its own antidote (POISON MATRIX); identification cards are per stage.
for (let n = 3; n <= 18; n++) base[`antidote-${n}`] = entry(`Antidote, poison intensity ${n}`, .1, true, { antidote: n });
for (const [n, r] of [[1, 'i'], [2, 'ii'], [3, 'iii'], [4, 'iv'], [5, 'v']]) base[`stage-${r}-id`] = entry(`Stage ${r.toUpperCase()} identification card`, .1, false, { stage: n });
export const ITEMS = Object.freeze(base);

export const itemKind = item => item?.sourceId ?? item?.id ?? '';
export const catalogItem = item => ITEMS[typeof item === 'string' ? item : itemKind(item)] ?? null;
export const itemQty = item => Number.isInteger(item?.qty) && item.qty > 0 ? item.qty : 1;
// Devices and credentials carry their own state, so they never stack even when the catalog kind does.
export const isStackable = item => !!catalogItem(item)?.stack && !item.artifact && !item.credential && !item.weaponId && !item.armorId;
