import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';
import { saleOffer, sellItem, purse, JUNK_PRICE } from '../../../gamma-world/settlement.js';
import { normalList } from '../../../gamma-world/items.js';
import { ARTIFACT_GOLD_2E, ARTIFACTS } from '../content/index.js';

const record = () => { const base = gw.generateCharacter({ species: 'psh', name: 'Thorn', rng: () => .5 }); return { format: 'graycloak-gw-workshop', version: 2, base, generation: gw.mutationDraft(base, 'selected'), choices: [], equipment: { weaponId: 'club', armorId: 'none' }, weightKg: 70 }; };
const entry = inventory => ({ id: 't', record: record(), position: { x: 2, y: 5 }, inventory: normalList(inventory), progress: null, encounter: null });
const device = (def, more = {}) => ({ id: 'outpost-device', name: 'Unidentified Ancient device', artifact: { ...gw.discoverArtifact(def, () => .5), ...more } });
const laser = gw.TECHNOLOGY.laserPistol;

test('every artifact has a 2e price or is marked not for sale', () => {
    for (const a of ARTIFACTS) assert.ok(a.id in ARTIFACT_GOLD_2E, a.id);
    assert.equal(ARTIFACT_GOLD_2E['laser-pistol'], 600);
    assert.equal(ARTIFACT_GOLD_2E['black-ray-gun'], null);
    assert.equal(ARTIFACT_GOLD_2E['hydrogen-cell'], 40, '2e prices cells in pairs: 80 for two');
});

test('an identified artifact sells for half its 2e price; one known not to work, a quarter', () => {
    assert.deepEqual(saleOffer(device(laser, { identified: true })).domars, 1500, '600 gp x 5 domars / 2');
    assert.equal(saleOffer(device(laser, { identified: true, functioning: false, conditionKnown: true })).domars, 750);
    assert.equal(saleOffer(device(laser, { identified: true, functioning: false, conditionKnown: false })).domars, 1500, 'an untried flaw is not known');
});

test('an unidentified device fetches a junk price; one 2e will not sell, Mara will not buy', () => {
    assert.equal(saleOffer(device(laser)).domars, JUNK_PRICE);
    const cloak = device({ name: 'Energy cloak', chart: 'A' }, { identified: true });
    assert.match(saleOffer(cloak).refuse, /can't put a price/);
    const e = entry([cloak]);
    assert.throws(() => sellItem(e, e.inventory[0].uid), /can't put a price/);
});

test('loose goods: half her price for stock, half the 2e price for cells, half the list for other goods, nothing for oddments', () => {
    assert.equal(saleOffer({ id: 'antidote-12', antidote: 12 }).domars, 25);
    assert.equal(saleOffer({ id: 'supplies' }).domars, 2);
    assert.equal(saleOffer({ id: 'hydrogen-cell' }).domars, 100);
    assert.equal(saleOffer({ id: 'rope' }).domars, 2);
    assert.match(saleOffer({ id: 'service-notes' }).refuse, /no use/);
});

test('selling takes one from a stack and pays into the purse, in town only', () => {
    let e = entry([{ id: 'antidote-12', name: 'Antidote, poison intensity 12', antidote: 12, qty: 3 }, device(laser, { identified: true })]);
    e = sellItem(e, e.inventory[0].uid);
    assert.equal(e.inventory[0].qty, 2);
    assert.equal(purse(e), 125);
    e = sellItem(e, e.inventory[1].uid);
    assert.equal(e.inventory.length, 1);
    assert.equal(purse(e), 1625);
    assert.throws(() => sellItem({ ...e, position: { x: 3, y: 5 } }, e.inventory[0].uid), /Visit Eden Valley/);
});
