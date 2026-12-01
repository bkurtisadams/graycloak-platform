import { TRADE_GOODS } from '../packages/gamma-world-rules/content/trade.js';
import { countOf, consume, addItems } from './items.js';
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
export const purse = e => e.domars ?? 100;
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
export function buy(e, id) { check(e, true); const s = STOCK.find(x => x.id === id); if (!s)
    throw Error('Item unavailable'); if (purse(e) < s.price)
    throw Error('Not enough domars'); const o = structuredClone(owned(e)); if (s.kind !== 'item' && o[s.kind].includes(id))
    throw Error('Already owned'); if (s.kind === 'item' && id === 'supplies' && e.inventory.some(i => i.id === id))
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
