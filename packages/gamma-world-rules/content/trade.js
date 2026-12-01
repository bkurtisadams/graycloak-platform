// TRADE, VALUE, AND EXCHANGE (1e p. 37): the printed price list in domars and gold (one gold piece trades for 5 domars).
// Referee rulings (1 Dec 2026): weapons, armour and transport use the 2e price for each item (WEAPON, ARMOR and
// TRANSPORT TABLES), in gold pieces at 5 domars to the gold piece (source: '2e'). 2e sells bows, crossbows and slings
// with ammunition (+20 arrows, +30 bolts, +30 bullets or stones). Everything else keeps the 1e categories. Ancient artifacts are not for sale: "It will usually be
// impossible to purchase them. They may be sold by players, but they attract so much attention that they may be stolen."
export const DOMARS_PER_GOLD = 5;
// 2e WEAPON TABLE, COST column (gold pieces), for the weapons the game has.
export const WEAPON_GOLD_2E = Object.freeze({ 'battle-axe': 7, club: 3, crossbow: 30, dagger: 3, flail: 5, 'hand-axe': 4, javelin: 2, lance: 5, 'long-sword': 10, mace: 5,
    'morning-star': 7, polearm: 7, arrow: 25, 'short-sword': 7, 'sling-bullet': 5, 'sling-stone': 2, spear: 3, 'two-handed-sword': 15 });
// 2e ARMOR TABLE for the game's armour. The game keeps 1e armour classes and its shield rule; only the price comes from
// 2e. Which 2e armour stands for each 1e type is a ruling: cured hide = Leather Armor (2e's Fiber Armor, the plant-fibre
// AC 6, is 15), sheath or piece metal = Chainmail (Ring Mail 35, Steel Plate 60; Sheath Armor itself is an artifact).
export const ARMOR_GOLD_2E = Object.freeze({ shield: 10, skins: 3, hide: 20, metal: 40 });
export const ARMOR_2E_NAME = Object.freeze({ shield: 'Shield', skins: 'Furs or Heavy Skins', hide: 'Leather Armor', metal: 'Chainmail' });
// 2e TRANSPORT TABLE, the non-artifact craft: armour class / hit points, cost in gold, speed (kph; boats and rafts vary).
export const TRANSPORT_2E = Object.freeze([['canoe', 'Canoe', 8, 30, 50, null], ['cart', 'Cart', 7, 20, 50, 5], ['chariot', 'Chariot', 6, 40, 80, 5], ['large-boat', 'Large boat', 6, 400, 200, 30],
    ['large-raft', 'Large raft', 7, 80, 80, null], ['small-boat', 'Small boat', 7, 50, 100, null], ['small-raft', 'Small raft', 7, 60, 50, null], ['wagon', 'Wagon', 7, 80, 80, 5]]
    .map(([id, name, ac, hp, gold, kph]) => Object.freeze({ id, name, ac, hp, gold, kph })));
export const WEAPON_AMMO_2E = Object.freeze({ arrow: '20 arrows', crossbow: '30 bolts', 'sling-bullet': '30 bullets', 'sling-stone': '30 stones' });
export const PRICE_CLASSES = Object.freeze({
    'standard-weapon': { name: 'Standard cut and thrust weapons', domars: 50 }, 'heavy-weapon': { name: 'Heavier and larger weapons', domars: 75 },
    shield: { name: 'Shield', domars: 50 }, armor: { name: 'Armor', domars: 300 }, bow: { name: 'Bow', domars: 75 }, quiver: { name: 'Quiver of 15 arrows', domars: 10 },
    crossbow: { name: 'Crossbow', domars: 100 }, bolts: { name: 'Case with 15 crossbow bolts', domars: 10 }, clothing: { name: 'Clothing, back pack, woven goods, etc.', domars: 5 },
    supplies: { name: 'Traveling supplies (rope, lantern, etc.)', domars: 5 }, food: { name: 'Special food stores, per week', domars: 5 }, unusual: { name: 'Unusual items (mirrors, oil flasks, etc.)', domars: 15 },
    'beast-other': { name: 'Riding beasts (non-horselike)', domars: 200 }, 'beast-horse': { name: 'Riding beasts (horselike)', domars: 300 }, tack: { name: 'Riding equipment (saddle, saddle bags, etc.)', domars: 75 },
    'cart-small': { name: 'Small carts, wagons, and rafts', domars: 250 }, 'cart-large': { name: 'Large carts, wagons, and rafts', domars: 400 },
    'boat-small': { name: 'Small boats and canoes', domars: 500 }, 'boat-large': { name: 'Large boat with sail and oars', domars: 1000 }
});
const item = (id, name, kind, cls, more = {}) => Object.freeze({ id, name, kind, priceClass: cls, domars: PRICE_CLASSES[cls].domars, gold: PRICE_CLASSES[cls].domars / DOMARS_PER_GOLD, ...more });
export const TRADE_GOODS = Object.freeze([
    ...Object.entries(WEAPON_GOLD_2E).map(([id, gold]) => Object.freeze({ id, name: null, kind: 'weapon', priceClass: null, domars: gold * DOMARS_PER_GOLD, gold, source: '2e', ammo: WEAPON_AMMO_2E[id] ?? null })),
    item('quiver', 'Quiver of 15 arrows', 'item', 'quiver'), item('bolts', 'Case of 15 crossbow bolts', 'item', 'bolts'),
    ...Object.entries(ARMOR_GOLD_2E).map(([id, gold]) => Object.freeze({ id, name: null, kind: 'armor', priceClass: null, domars: gold * DOMARS_PER_GOLD, gold, source: '2e', as2e: ARMOR_2E_NAME[id] })),
    item('backpack', 'Backpack', 'item', 'clothing'), item('heavy-clothing', 'Heavy clothing', 'item', 'clothing'), item('bedroll', 'Bedroll', 'item', 'clothing'),
    item('rope', 'Rope', 'item', 'supplies'), item('lantern', 'Lantern', 'item', 'supplies'), item('supplies', 'Travel supplies', 'item', 'supplies'),
    item('dried-rations', 'Dried rations (a week)', 'item', 'food'), item('water-skin', 'Water skin', 'item', 'food'),
    item('mirror', 'Mirror', 'item', 'unusual'), item('oil-flask', 'Oil flask', 'item', 'unusual'),
    item('riding-beast', 'Riding beast (non-horselike)', 'mount', 'beast-other'), item('riding-horse', 'Riding beast (horselike)', 'mount', 'beast-horse'), item('saddle', 'Saddle and saddle bags', 'item', 'tack'),
    ...TRANSPORT_2E.map(t => Object.freeze({ id: t.id, name: t.name, kind: 'transport', priceClass: null, domars: t.gold * DOMARS_PER_GOLD, gold: t.gold, source: '2e', ac: t.ac, hp: t.hp, kph: t.kph }))
]);
