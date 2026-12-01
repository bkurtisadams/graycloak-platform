// TRADE, VALUE, AND EXCHANGE (1e p. 37): the printed price list in domars and gold (one gold piece trades for 5 domars).
// Weapons: referee ruling (1 Dec 2026) to use the 2e WEAPON TABLE's price for each weapon, in gold pieces, at 5 domars
// to the gold piece (source: '2e'). 2e sells bows, crossbows and slings with ammunition (+20 arrows, +30 bolts, +30
// bullets or stones). Everything else keeps the 1e categories. Ancient artifacts are not for sale: "It will usually be
// impossible to purchase them. They may be sold by players, but they attract so much attention that they may be stolen."
export const DOMARS_PER_GOLD = 5;
// 2e WEAPON TABLE, COST column (gold pieces), for the weapons the game has.
export const WEAPON_GOLD_2E = Object.freeze({ 'battle-axe': 7, club: 3, crossbow: 30, dagger: 3, flail: 5, 'hand-axe': 4, javelin: 2, lance: 5, 'long-sword': 10, mace: 5,
    'morning-star': 7, polearm: 7, arrow: 25, 'short-sword': 7, 'sling-bullet': 5, 'sling-stone': 2, spear: 3, 'two-handed-sword': 15 });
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
    item('shield', null, 'armor', 'shield'), item('skins', null, 'armor', 'armor', { classRuling: true }), item('hide', null, 'armor', 'armor'),
    item('backpack', 'Backpack', 'item', 'clothing'), item('heavy-clothing', 'Heavy clothing', 'item', 'clothing'), item('bedroll', 'Bedroll', 'item', 'clothing'),
    item('rope', 'Rope', 'item', 'supplies'), item('lantern', 'Lantern', 'item', 'supplies'), item('supplies', 'Travel supplies', 'item', 'supplies'),
    item('dried-rations', 'Dried rations (a week)', 'item', 'food'), item('water-skin', 'Water skin', 'item', 'food'),
    item('mirror', 'Mirror', 'item', 'unusual'), item('oil-flask', 'Oil flask', 'item', 'unusual'),
    item('riding-beast', 'Riding beast (non-horselike)', 'mount', 'beast-other'), item('riding-horse', 'Riding beast (horselike)', 'mount', 'beast-horse'), item('saddle', 'Saddle and saddle bags', 'item', 'tack'),
    item('cart-small', 'Small cart or raft', 'transport', 'cart-small'), item('cart-large', 'Large wagon or raft', 'transport', 'cart-large'), item('boat-small', 'Small boat or canoe', 'transport', 'boat-small'), item('boat-large', 'Large boat with sail and oars', 'transport', 'boat-large')
]);
