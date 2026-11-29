import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';

const seeded = (n = 1) => () => (n = (n * 16807) % 2147483647) / 2147483647;
function mutant(ids, { weightKg = 70, weaponId = 'long-sword' } = {}) {
    const kinds = ids.map(id => id.split('-')[0]), counts = { physical: Math.max(1, kinds.filter(k => k === 'physical').length), mental: Math.max(1, kinds.filter(k => k === 'mental').length) };
    const fill = { physical: 'physical-15', mental: 'mental-16' }, picks = [...ids];
    for (const k of ['physical', 'mental']) if (!kinds.includes(k)) picks.push(fill[k]);
    picks.sort((a, b) => (a.startsWith('physical') ? 0 : 1) - (b.startsWith('physical') ? 0 : 1));
    const base = { ...gw.generateCharacter({ species: 'humanoid', name: 'Mutant', rng: seeded(9) }), mutationCounts: counts };
    const slots = picks.map(id => ({ kind: id.split('-')[0], type: 'choice', goodOnly: true }));
    return gw.deriveCharacter(base, { method: 'selected', slots, defects: { physical: 0, mental: 0, refereeChoice: 0 } }, picks, { armorId: 'hide', weaponId, weightKg });
}

test('coverage tells play from engine-only, creation checks and reference entries; a helper alone is not "implemented"', () => {
    const all = [...gw.PHYSICAL, ...gw.MENTAL, ...gw.PLANT], levels = {};
    for (const m of all) { const c = gw.mutationCoverage(m.id); levels[c.level] = (levels[c.level] ?? 0) + 1; assert.equal(c.status === 'implemented', c.level === 'play'); assert.equal(c.level === 'play', c.gaps.length === 0 && c.level !== 'reference' && !['creation', 'abstracted', 'engine'].includes(c.level)); }
    assert.equal(Object.values(levels).reduce((a, b) => a + b), 140);
    assert.equal(levels.reference, 140 - Object.keys(gw.MUTATION_RULES).length);
    assert.deepEqual([levels.creation, levels.abstracted], [1, 3]);
    for (const id of ['mental-9', 'mental-14', 'mental-15', 'mental-30', 'physical-30']) assert.notEqual(gw.mutationCoverage(id).level, 'reference', `${id} changes artifact identification`);
    for (const id of Object.keys(gw.MUTATION_RULES)) assert.ok(all.some(m => m.id === id), `${id} is in the catalog`);
    assert.ok(Object.values(gw.MUTATION_RULES).every(r => ['raw', 'ruling', 'unverified'].includes(r.basis) && (r.basis !== 'ruling' || r.ruling)));
    assert.deepEqual([gw.mutationCoverage('physical-32').level, gw.mutationCoverage('physical-38').level, gw.mutationCoverage('mental-47').level], ['partial', 'play', 'play']);
});

test('Total Healing runs on the campaign clock: usable in a fight, once in 24 hours across fights, four times in a rolling week', () => {
    const fight = (ch, clock) => { let s = gw.beginInteractive(gw.createEncounter(ch, { creature: 'badder', count: 1, surprisePossible: false, clock, rng: seeded(4) }), { rng: seeded(4) }); s = structuredClone(s); s.actors[0].hp = 3; return s; };
    const heal = s => gw.combatActions(s, s.actors[1].id).find(a => a.id === 'heal');
    const day = 86400, ch = mutant(['mental-47']);
    let s = fight(ch, 10 * day);
    assert.equal(heal(s).enabled, true);
    s = gw.interactiveCommand(s, { ...heal(s).command, expectedRevision: s.revision }, { rng: seeded(5) });
    const me = s.actors[0];
    assert.equal(me.hp >= me.maxHp - 30 && me.totalHealingUses.length === 1, true);
    assert.equal(me.totalHealingUses[0], 10 * day + 0, 'the use is stamped with campaign time, not the fight\'s own seconds');
    assert.ok(s.log.some(l => /uses Total Healing: 3 to \d+ HP/.test(l)));
    const later = { ...ch, totalHealingUses: me.totalHealingUses };
    assert.deepEqual([heal(fight(later, 10 * day + 3600)).enabled, heal(fight(later, 10 * day + 3600)).reason], [false, 'Total Healing requires 24 hours']);
    assert.equal(heal(fight(later, 11 * day + 60)).enabled, true, 'a new fight a day later');
    const spent = { ...ch, totalHealingUses: [10, 11, 12, 13].map(d => d * day) };
    assert.equal(heal(fight(spent, 14 * day + 60)).reason, 'Total Healing weekly limit reached');
    assert.equal(heal(fight(spent, 17 * day + 60)).enabled, true, 'the first use has left the seven-day window');
});

test('cover applies to directed physical mutation attacks (ruling), not to area powers', () => {
    const ch = mutant(['physical-10', 'physical-42']);
    const shot = (action, kind) => {
        let s = gw.createEncounter(ch, { creature: 'badder', count: 1, surprisePossible: false, field: { width: 15, height: 11, ground: 'open', blocked: [], cover: kind ? [{ x: 5, y: 5, kind }] : [], labels: [] }, rng: seeded(11) });
        s = gw.beginInteractive({ ...s, order: { ...s.order, first: 'left' }, actors: s.actors.map(a => a.id === 'player' ? { ...a, x: 2, y: 5 } : { ...a, x: 5, y: 5 }) }, { rng: seeded(11) });
        const before = s.log.length;
        s = gw.interactiveCommand(s, { type: 'attack', action, targetId: s.actors[1].id, expectedRevision: s.revision }, { rng: seeded(11) });
        return s.log.slice(before).join(' | ');
    };
    const need = t => Number(t.match(/power attack d20 \d+ vs (\d+)/)[1]);
    const open = shot('physical-10', null), heavy = shot('physical-10', 'heavy');
    assert.match(heavy, /Badder 1 is in heavy cover: AC 4 counts as 1\./);
    assert.ok(need(heavy) > need(open));
    assert.doesNotMatch(shot('physical-42', 'heavy'), /cover/);
});

test('Regeneration adds to the day\'s rest; without it a day heals 1', () => {
    const plain = { ...mutant([]), hp: 1 }, quick = { ...mutant(['physical-38'], { weightKg: 70 }), hp: 1 };
    assert.equal(quick.effects.regenerationPerDay, 14);
    assert.equal(gw.characterRest(plain, 2).hp, 3);
    assert.equal(gw.characterRest(quick, 1).hp, Math.min(quick.maxHp, 16));
    assert.equal(gw.characterRest({ ...quick, bleeding: true }, 1).hp, 1, 'no healing while bleeding');
});
