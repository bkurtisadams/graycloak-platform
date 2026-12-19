import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';
import { tribesmen, androids, allianceEncounter, specialEncounter, allianceGroupSize, ALLIANCES, ALLIANCE_ATTITUDES, TRIBAL_KIT, ANDROID_KINDS } from '../content/index.js';

const seeded = (n = 1) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const leader = species => { const b = gw.generateCharacter({ species, name: 'Lead', animalStock: species === 'animal' ? 'dog' : '', rng: () => .5 }); return gw.deriveCharacter(b, gw.mutationDraft(b, 'selected'), [], { armorId: 'hide', weaponId: 'long-sword' }); };
const hero = leader('psh');
// The survivor holds first strike, so a meeting stays open for the party to talk, attack or leave.
const meet = (sp, s = 3) => { const e = gw.createEncounter(hero, { creature: sp.key, definition: sp.definition, count: Math.min(sp.count, 8), meeting: !sp.hostile, intelligentMorale: true, surprisePossible: false, rng: seeded(s) }); return gw.beginInteractive({ ...e, order: { ...e.order, first: 'left' } }, { rng: seeded(s) }); };
const alliance = id => ALLIANCES.find(a => a.id === id);

test('every special result the tables can roll becomes a playable encounter', () => {
    for (const name of ['Tribesmen', 'Android', 'Cryptic Alliance']) for (const sp of ['psh', 'humanoid', 'animal']) for (let s = 1; s < 30; s++) {
        const e = specialEncounter(name, name === 'Tribesmen' ? 12 : 1, sp, seeded(s));
        assert.ok(e && e.definition && e.count >= 1, `${name} for ${sp}`);
        const state = meet(e, s);
        assert.equal(state.status, 'active');
        assert.equal(state.actors.filter(a => a.side === 'right').length, Math.min(e.count, 8));
    }
    assert.equal(specialEncounter('Robotic Unit', 2, 'psh', () => 0).definition, null, 'a light cargo lifter: a sighting');
    assert.equal(specialEncounter('No Encounter', null, 'psh'), null);
});

test('Tribesmen: a band of Pure Strain Humans or humanoids, village-armed, who can be met and talked to', () => {
    const t = tribesmen(14, seeded(4));
    assert.equal(t.count, 14);
    assert.ok(['psh', 'humanoid'].includes(t.definition.people));
    assert.ok(TRIBAL_KIT.some(k => k.weapon === t.definition.weapon && k.ac === t.definition.ac));
    assert.ok(gw.WEAPONS.some(w => w.id === t.definition.weapon), 'only weapons the game has');
    const s = meet(t);
    assert.equal(s.actors.filter(a => a.side === 'right').length, 8, 'eight take the field');
    assert.ok(s.meeting?.open && s.meeting.speaks, 'a meeting opens: talk, attack or back away');
    assert.equal(s.creaturePlural, 'Tribesmen');
});

test('Androids: printed hit points and attributes, attack on sight and never break', () => {
    for (const [kind, k] of Object.entries(ANDROID_KINDS)) {
        const a = androids(2, seeded(5), kind);
        assert.equal(a.hostile, true);
        const s = meet(a), bots = s.actors.filter(x => x.side === 'right');
        assert.ok(bots.every(b => b.hp === k.hp && b.maxHp === k.hp && b.armorClass === k.ac && b.fearless));
        for (const [attr, v] of Object.entries(k.attributes)) assert.equal(bots[0].attributes[attr], v, `${kind} ${attr}`);
        assert.equal(s.meeting, null, 'no meeting: they attack');
    }
    // Fearless: even at 1 hit point with their side down, no morale check.
    let s = meet(androids(2, seeded(5), 'worker'));
    s = { ...s, actors: s.actors.map(a => a.side === 'right' ? { ...a, hp: a.id === 'npc-1' ? 0 : 1 } : { ...a, hp: 900, maxHp: 900 }) };
    for (let i = 0; i < 3 && s.status === 'active'; i++) s = gw.interactiveCommand(s, { type: 'end', expectedRevision: s.revision }, { rng: seeded(7 + i) });
    assert.doesNotMatch(s.log.join(' '), /Android worker 2 morale check/);
});

test('Cryptic Alliances: members, group size and attitude by the leader\'s type', () => {
    const iron = species => allianceEncounter(species, seeded(2), alliance('iron-society'));
    assert.deepEqual([iron('psh').hostile, iron('humanoid').hostile, iron('humanoid').definition.reaction], [true, false, 1]);
    const knights = species => allianceEncounter(species, seeded(2), alliance('knights-of-genetic-purity'));
    assert.deepEqual([knights('humanoid').hostile, knights('psh').definition.reaction, knights('animal').definition.reaction], [true, 2, 0]);
    assert.equal(knights('psh').definition.weapon, 'lance');
    for (const sp of ['psh', 'humanoid', 'animal']) assert.equal(allianceEncounter(sp, seeded(3), alliance('friends-of-entropy')).hostile, true);
    assert.equal(allianceEncounter('animal', seeded(3), alliance('healers')).definition.reaction, 3);
    // Brotherhood always three; Archivists never fewer than 10, of whom 8 take the field.
    for (let s = 1; s < 20; s++) { assert.equal(allianceGroupSize(alliance('brotherhood-of-thought'), seeded(s)), 3); assert.ok(allianceGroupSize(alliance('archivists'), seeded(s)) >= 10); }
    // The Created are androids.
    const created = allianceEncounter('psh', seeded(4), alliance('created'));
    assert.ok(created.hostile && created.definition.fearless && created.alliance === 'created');
    // Members are of a type the alliance admits.
    for (const a of ALLIANCES.filter(a => a.id !== 'created')) for (let s = 1; s < 10; s++) assert.ok(a.members.includes(allianceEncounter('psh', seeded(s), a).definition.people), a.id);
    for (const id of Object.keys(ALLIANCE_ATTITUDES)) assert.ok(alliance(id), id);
});

test('an alliance\'s attitude is added to the reaction roll and shown in the result', () => {
    const roll = (e, rng) => { const s = meet(e); return gw.interactiveCommand(s, { type: 'meet', choice: 'talk', expectedRevision: s.revision }, { rng }); };
    const five = () => 2.5 / 6;  // every d6 a 3: 2d6 = 6
    const healers = roll(allianceEncounter('psh', seeded(1), alliance('healers')), five), plain = roll(allianceEncounter('psh', seeded(1), alliance('archivists')), five);
    // The character-type column of whoever is met is part of the modifier (v0.6.91), so it is taken out of the comparison.
    const type = s => gw.TYPE_MODIFIERS.psh[s.meeting.people]?.[2] ?? 0;
    assert.equal((healers.meeting.result.modifier - type(healers)) - (plain.meeting.result.modifier - type(plain)), 3);
});
