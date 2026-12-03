import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';
import { runAction } from '../../../gamma-world/actions.js';
import { storeCombat } from '../../../gamma-world/campaign.js';
import { characterFor } from '../../../gamma-world/settlement.js';

const record = () => { const base = gw.generateCharacter({ species: 'psh', name: 'Clock', rng: () => .5 }); return { format: 'graycloak-gw-workshop', version: 2, base, generation: gw.mutationDraft(base, 'selected'), choices: [], equipment: { weaponId: 'club', armorId: 'none' }, weightKg: 70 }; };
const entry = extra => ({ id: 't', record: record(), position: { x: 2, y: 5 }, inventory: [], progress: null, encounter: null, days: 0, minutes: 360, ...extra });
const total = e => (e.days ?? 0) * 1440 + (e.minutes ?? 360);

test('each experiment puts its minutes on the clock', () => {
    const artifact = gw.discoverArtifact(gw.TECHNOLOGY.laserPistol, () => .5);
    let e = entry({ inventory: [{ uid: 'device0000000001', id: 'outpost-device', artifact }] });
    const r = runAction(e, 'experiment', { uid: 'device0000000001' });
    const spent = Math.round(r.entry.inventory[0].artifact.minutes - artifact.minutes);
    assert.ok(spent > 0);
    assert.equal(total(r.entry) - total(e), spent);
});

test('a finished fight puts its rounds on the clock, rounded up to the minute; an active one does not', () => {
    const e = entry(), c = characterFor(e);
    let i = 0;
    const fight = gw.createEncounter(c, { rng: () => [.2, .8][i++ % 2] });
    fight.seconds = 170;
    assert.equal(total(storeCombat(e, fight)), total(e));
    fight.status = 'victory';
    assert.equal(total(storeCombat(e, fight)) - total(e), 3);
});

test('waiting passes the chosen time, keeps fatigue building and can run to morning', async () => {
    const travel = await import('../../../gamma-world/travel-rules.js');
    const { getScene } = await import('../../../gamma-world/scenes.js');
    const sc = getScene('eden-valley'), e = { ...entry({ scene: 'eden-valley', position: { ...sc.start }, minutes: 14 * 60 + 41 }), awake: 100 };
    const r = travel.wait(e, sc, 240, {}, () => .99);
    assert.equal(total(r.entry) - total(e), 240);
    assert.equal(r.entry.awake, 340);
    assert.match(r.logs.map(l => l.text).join(' '), /Waited 4 hours/);
    const m = travel.wait(e, sc, 'morning', {}, () => .99);
    assert.equal(total(m.entry) % 1440, 360);
    assert.equal(travel.wait({ ...e, encounter: {} }, sc, 60).stop, 'blocked');
});
