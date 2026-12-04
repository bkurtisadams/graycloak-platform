import { TRADE_GOODS, ARTIFACT_GOLD_2E, DOMARS_PER_GOLD } from '../packages/gamma-world-rules/content/trade.js';
import { ARTIFACTS } from '../packages/gamma-world-rules/content/artifacts.js';
import { countOf, consume, addItems, findItem, takeFrom } from './items.js';
import { withLoad, getWeapon, getArmor, deriveCharacter, characterRest } from '../packages/gamma-world-rules/index.js';
import { applyProgress, applyAdvancement, settleExperience } from './campaign.js';
import { siteAt } from './scenes.js';
// Printed p.37 category prices. Specific stock, resale, starting purse and local NPCs are referee policies.
// What the Eden Valley trading post sells. Weapon and armour prices come from the content trade list (2e weapon prices,
// 1e categories otherwise). Antidotes: 2e lists a specific antidote at 10 gold, 50 domars (referee ruling 1 Dec 2026);
// which intensities are stocked follows the region's creatures. Spare parts are a game item with a placeholder price.
const price = id => TRADE_GOODS.find(t => t.id === id).domars;
export const STOCK = Object.freeze([
    ...['dagger', 'short-sword', 'long-sword', 'arrow', 'crossbow'].map(id => ({ id, kind: 'weapon', price: price(id) })),
    { id: 'shield', kind: 'armor', price: price('shield') }, { id: 'hide', kind: 'armor', price: price('hide') }, { id: 'supplies', kind: 'item', price: price('supplies'), name: 'Travel supplies' }, { id: 'spare-part', kind: 'item', price: 5, name: 'Robot spare part' },
    ...[8, 9, 12, 14, 15, 16, 18].map(n => ({ id: `antidote-${n}`, kind: 'item', price: 50, name: `Antidote, poison intensity ${n}`, antidote: n }))
].map(x => Object.freeze({ ...x, name: x.name ?? (x.kind === 'weapon' ? getWeapon(x.id).name : getArmor(x.id).name) })));
// A survivor made from v0.6.73 on brings their rolled starting money (4d4 x 10 gold = 200-800 domars, multiples of 50);
// older ones start with 100. Anything else in the record is ignored.
const startingDomars = r => Number.isInteger(r?.startingDomars) && r.startingDomars >= 200 && r.startingDomars <= 800 && r.startingDomars % 50 === 0 ? r.startingDomars : 100;
export const purse = e => e.domars ?? startingDomars(e.record);
export function owned(e) { return e.owned ?? { weapon: [e.record.equipment.weaponId], armor: ['none', e.record.equipment.armorId].filter((v, i, a) => a.indexOf(v) === i) }; }
export function characterFor(e) { const r = e.record; return withLoad(applyAdvancement(applyProgress(deriveCharacter(r.base, r.generation, r.choices, { ...r.equipment, weightKg: r.weightKg, acquired: e.acquired ?? [] }), e.progress), e), owned(e), e.inventory ?? []); }
// Adds experience outside combat (identified artifacts) and rolls any bonus the new total earns.
export function awardExperience(e, points, rng = Math.random) {
    const c = characterFor(e), before = c.experience;
    const progress = { damage: c.maxHp - c.hp, MS: c.attributes.MS, mentalResistance: c.effects.mentalResistance, bleeding: c.bleeding, totalHealingUses: c.totalHealingUses ?? [], ...e.progress, experience: before + points };
    return settleExperience({ ...e, progress }, before, c.attributes, rng);
}
function check(e, town = false) { if (e.encounter || e.pendingEncounter)
    throw Error('Finish the encounter first'); if (characterFor(e).hp <= 0)
    throw Error('Character is dead'); if (town && siteAt(e)?.kind !== 'town')
    throw Error('Visit Eden Valley to trade or rest'); }
export function buy(e, id) { check(e, !(id === 'supplies' && siteAt(e)?.villageAction === 'store')); const s = STOCK.find(x => x.id === id); if (!s)
    throw Error('Item unavailable'); if (purse(e) < s.price)
    throw Error('Not enough domars'); const o = structuredClone(owned(e)); if (s.kind !== 'item' && o[s.kind].includes(id))
    throw Error('Already owned'); if (s.kind === 'item' && id === 'spare-part' && e.record.base.species !== 'robot')
    throw Error('Only robots can use these parts in this prototype'); return { ...e, domars: purse(e) - s.price, owned: s.kind === 'item' ? o : { ...o, [s.kind]: [...o[s.kind], id] }, inventory: s.kind === 'item' ? addItems(e.inventory, { id, name: s.name, ...(s.antidote ? { antidote: s.antidote } : {}) }) : e.inventory }; }
export function equip(e, kind, id) { check(e); if (!['armor', 'weapon'].includes(kind) || !owned(e)[kind].includes(id))
    throw Error('Equipment is not owned'); return { ...e, record: { ...e.record, equipment: { ...e.record.equipment, [kind + 'Id']: id } } }; }
export function sell(e, id) { check(e, true); const s = STOCK.find(x => x.id === id && x.kind !== 'item'); if (!s || !owned(e)[s.kind].includes(id))
    throw Error('Item not for sale'); if (e.record.equipment[s.kind + 'Id'] === id)
    throw Error('Unequip item before selling'); const o = structuredClone(owned(e)); o[s.kind] = o[s.kind].filter(x => x !== id); return { ...e, domars: purse(e) + Math.floor(s.price / 2), owned: o }; }
export function rest(e, untilHealed = false) { check(e, true); const c = characterFor(e); if (c.species === 'robot')
    throw Error('Robots require repairs'); if (c.bleeding)
    throw Error('Bind wounds before resting'); const worst = (e.party ?? []).reduce((n, m) => Math.max(n, m.damage ?? 0), 0); if (c.hp === c.maxHp && !worst)
    throw Error('Already at full health'); /* A day's rest heals 1 HP (4 with Photosynthetic Skin: a day of rest is taken as basking, policy), plus Regeneration's daily rate; companions heal 1 a day. */ const daily = (c.effects.photosynthesis ? 4 : 1) + (c.effects.regenerationPerDay ?? 0), days = untilHealed ? Math.max(Math.ceil((c.maxHp - c.hp) / daily), worst) : 1; const healed = characterRest(c, days, { basking: true }); return { ...e, awake: 0, party: (e.party ?? []).map(m => ({ ...m, damage: Math.max(0, (m.damage ?? 0) - days) })), days: (e.days ?? 0) + days, progress: { ...e.progress, damage: healed.maxHp - healed.hp, experience: c.experience, MS: c.attributes.MS, mentalResistance: c.effects.mentalResistance, bleeding: c.bleeding, totalHealingUses: c.totalHealingUses ?? [] } }; }
export function repair(e) { check(e, true); const c = characterFor(e); if (c.species !== 'robot' || !countOf(e, 'spare-part') || c.hp === c.maxHp)
    throw Error('Repair needs a damaged robot and spare parts'); return { ...consume(e, 'spare-part'), progress: { ...e.progress, damage: c.maxHp - c.hp - 1, experience: c.experience, MS: c.attributes.MS, mentalResistance: c.effects.mentalResistance, bleeding: false, totalHealingUses: [] } }; }

// SELLING FROM THE PACK (referee rulings, 1 Dec 2026). Everything sells at half its price, as weapons and armour do:
// - Ancient artifacts: half the 2e COST (ARTIFACT_GOLD_2E, 5 domars to the gold piece); a device known not to work, half
//   again. 2e "not available for sale" items: Whisker won't buy them. An unidentified device: a flat junk price, and the
//   party never learns what it was. 1e warns that sold artifacts "attract so much attention that they may be stolen";
//   no theft roll yet.
// - Goods Whisker stocks: half his price. Other trade goods: half the 1e price list. Anything else: he has no use for it.
export const JUNK_PRICE = 25;
const half = n => Math.floor(n / 2);
const artifactId = a => ARTIFACTS.find(x => x.name.toLowerCase() === String(a.definition?.name ?? '').toLowerCase())?.id ?? null;
export function saleOffer(item) {
    if (!item) return { domars: 0, refuse: 'Item unavailable' };
    if (item.artifact) {
        const a = item.artifact, name = a.definition?.name ?? 'device';
        if (!a.identified) return { domars: JUNK_PRICE, why: 'Unidentified: Whisker pays a junk price' };
        const id = artifactId(a) ?? item.id, gold = ARTIFACT_GOLD_2E[id];
        if (gold == null) return { domars: 0, refuse: `Whisker can't put a price on a ${name.toLowerCase()}` };
        const broken = a.functioning === false && a.conditionKnown !== false;
        return { domars: Math.floor(gold * DOMARS_PER_GOLD / (broken ? 4 : 2)), why: broken ? 'Half the 2e price, halved again: it does not work' : 'Half the 2e price' };
    }
    const stock = STOCK.find(x => x.id === item.id && x.kind === 'item');
    if (stock) return { domars: half(stock.price), why: 'Half his price' };
    if (item.id in ARTIFACT_GOLD_2E) { const gold = ARTIFACT_GOLD_2E[item.id]; return gold == null ? { domars: 0, refuse: `Whisker can't put a price on it` } : { domars: half(gold * DOMARS_PER_GOLD), why: 'Half the 2e price' }; }
    const good = TRADE_GOODS.find(t => t.id === item.id && t.kind === 'item');
    if (good) return { domars: half(good.domars), why: 'Half the list price' };
    return { domars: 0, refuse: 'Whisker has no use for it' };
}
export function sellItem(e, uid, n = 1) {
    check(e, true);
    const item = findItem(e, uid), offer = saleOffer(item);
    if (offer.refuse) throw Error(offer.refuse);
    const { list } = takeFrom(e.inventory, uid, n);
    return { ...e, inventory: list, domars: purse(e) + offer.domars * n };
}
