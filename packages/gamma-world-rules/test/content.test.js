import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { check, checkContent, coverage, loadContent, ALLIANCES, ARTIFACTS, ROBOT_UNITS, ROBOT_TABLE, TRADE_GOODS, artifactById, robotById, parseMove, parseAttack, resolveTableName, SPECIAL_RESULTS } from '../content/index.js';

// The campaign map's own files, loaded as the browser does.
const gcc = name => readFileSync(new URL(`../../../gcc/${name}`, import.meta.url), 'utf8');
const sandbox = { window: {} };
vm.createContext(sandbox);
for (const f of ['gw-encounter-data.js', 'gw-creatures.js']) vm.runInContext(gcc(f), sandbox);
const map = { creatures: sandbox.window.GWCreatures.creatures, encounters: sandbox.window.GWEncounterData };

test('all content passes its schema and every encounter-table name resolves', () => {
    const r = checkContent(map);
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.unresolved, []);
    assert.ok(r.ok);
});

test('the schema rejects bad records with field-level messages', () => {
    assert.deepEqual(check('artifact', { ...artifactById('laser-pistol'), wc: 17, chart: 'D' }), ['chart: must be one of A, B, C', 'wc: must be weapon class 1-16 or null']);
    assert.match(check('robot', { ...robotById('warbot'), hp: 0 }).join(), /hp: must be hit points/);
    assert.deepEqual(check('creature', { key: 'x' }).slice(0, 2), ['name: required', 'source: must be one of game, gcc']);
    assert.throws(() => check('vehicle', {}), /Unknown content kind/);
});

test('alliances: the book\'s thirteen, with the relations it states and map regions where the map has them', () => {
    assert.equal(ALLIANCES.length, 13);
    const bot = ALLIANCES.find(a => a.id === 'brotherhood-of-thought');
    assert.deepEqual(bot.opposes, ['knights-of-genetic-purity', 'friends-of-entropy']);
    assert.deepEqual(bot.groupSize, { min: 3, max: 3 });
    assert.deepEqual(ALLIANCES.find(a => a.id === 'archivists').groupSize, { min: 10 });
    assert.deepEqual(ALLIANCES.find(a => a.id === 'created').members, ['android']);
    for (const a of ALLIANCES) for (const id of [...a.opposes, ...a.friendlyWith]) assert.ok(ALLIANCES.some(b => b.id === id), `${a.id} names unknown ${id}`);
    const withMap = loadContent(map).alliances;
    assert.equal(withMap.filter(a => a.region).length, 11, 'every alliance on the map gets its region hint');
    assert.ok(withMap.find(a => a.id === 'zoopremisists').region, 'the map spells it Zoopremists');
});

test('artifacts: printed weapon stats, charts and experience values', () => {
    const laser = artifactById('laser-pistol');
    assert.deepEqual([laser.wc, laser.range, laser.damage, laser.power.cell, laser.xp], [13, { effective: 100, max: 200 }, { count: 5, sides: 6 }, 'hydrogen', 1000]);
    assert.deepEqual([artifactById('mark-vii-blaster-rifle').power.cells, artifactById('fusion-rifle').wc, artifactById('vibro-blade').damage.points], [2, 16, 25]);
    assert.deepEqual([artifactById('powered-battle-armor').chart, artifactById('inertia-armor').chart, artifactById('life-ray').chart], ['B', 'A', 'C']);
    for (const cat of ['pistol', 'rifle', 'energy-weapon', 'grenade']) assert.ok(ARTIFACTS.filter(a => a.category === cat).every(a => a.wc), `${cat} all have a weapon class`);
    assert.equal(ARTIFACTS.filter(a => a.category === 'pistol').length, 6);
    assert.equal(ARTIFACTS.filter(a => a.category === 'armor').length, 10);
    assert.equal(ARTIFACTS.filter(a => a.category === 'medical').length, 12);
    // 2e codes: laser pistol D III, vibro blade C II, energy mace B II, cells A/B, drugs E.
    assert.deepEqual(['laser-pistol', 'vibro-blade', 'energy-mace', 'chemical-cell', 'solar-cell', 'stim-dose', 'mind-booster'].map(id => artifactById(id).complexity2e), ['DIII', 'CII', 'BII', 'AII', 'BII', 'EIII', 'EI']);
    assert.match(check('artifact', { ...artifactById('laser-pistol'), complexity2e: 'Z9' }).join(), /complexity2e/);
});

test('robots: eighteen units in table order, printed hit points, armour class and control stage', () => {
    assert.equal(ROBOT_UNITS.length, 18);
    assert.deepEqual(ROBOT_TABLE.map(robotById).filter(Boolean).length, 18);
    assert.deepEqual(['security-robotoid', 'warbot', 'household-robotoid'].map(id => { const r = robotById(id); return [r.hp, r.ac, r.stage]; }), [[72, 2, 4], [500, 1, null], [20, 4, 1]]);
    assert.ok(robotById('death-machine').armed && robotById('death-machine').field.absorbs === 400);
    for (const id of ['cybernetic-installation', 'think-tank']) assert.deepEqual([robotById(id).attackable, robotById(id).hp, robotById(id).ac], [false, null, null]);
    assert.ok(ROBOT_UNITS.filter(r => r.id !== 'cybernetic-installation' && r.id !== 'think-tank').every(r => r.attackable && r.hp > 0));
});

test('trade goods: printed prices, one gold to five domars, no Ancient artifacts for sale', () => {
    const price = id => TRADE_GOODS.find(t => t.id === id);
    assert.deepEqual([price('long-sword').domars, price('two-handed-sword').domars, price('crossbow').domars, price('hide').domars, price('large-boat').gold], [50, 75, 150, 100, 200]);
    // 2e armour (gold x5): shield 10, furs or heavy skins 3, leather 20 for cured hide, chainmail 40 for piece metal.
    assert.deepEqual(['shield', 'skins', 'hide', 'metal'].map(id => [price(id).domars, price(id).as2e]), [[50, 'Shield'], [15, 'Furs or Heavy Skins'], [100, 'Leather Armor'], [200, 'Chainmail']]);
    // 2e transport: wagon 80 gold, armour class 7 and 80 hit points, 5 kph.
    assert.deepEqual(['ac', 'hp', 'gold', 'domars', 'kph'].map(k => price('wagon')[k]), [7, 80, 80, 400, 5]);
    assert.deepEqual([artifactById('bubble-car').vehicle2e.kph, artifactById('military-combustion').vehicle2e.hp, artifactById('plastic-armor').complexity2e], [{ flying: 1050, diving: 100 }, 400, 'EII']);
    // 2e weapon prices (gold x5): dagger 3, short sword 7, short bow with 20 arrows 25, sling with 30 stones 2.
    assert.deepEqual(['dagger', 'short-sword', 'arrow', 'sling-stone'].map(id => [price(id).gold, price(id).domars, price(id).source]), [[3, 15, '2e'], [7, 35, '2e'], [25, 125, '2e'], [2, 10, '2e']]);
    assert.equal(price('arrow').ammo, '20 arrows');
    assert.ok(TRADE_GOODS.every(t => !artifactById(t.id) || t.id === 'hydrogen-cell'));
});

test('bestiary adapter: movement and attack parsing, specials and engine coverage', () => {
    assert.deepEqual(parseMove('3/16'), { ground: 3, fly: 16, swim: null, special: null });
    assert.deepEqual(parseMove('12'), { ground: 12, fly: null, swim: null, special: null });
    assert.equal(parseMove('Telekinetic Flight').special, 'Telekinetic Flight');
    const a = parseAttack({ n: 'Proboscis', d: '1d6 + intensity 18 paralytic poison' });
    assert.deepEqual([a.dice, a.intensity, a.poison, a.paralytic], [{ count: 1, sides: 6 }, 18, true, true]);
    assert.equal(parseAttack({ n: 'Eye laser', d: '5d6 (25m)' }).range, 25);
    assert.equal(resolveTableName(map.creatures, 'Android').creatures.length, 3);
    assert.equal(resolveTableName(map.creatures, 'Terl').creatures[0].name, 'Teal');
    for (const s of Object.keys(SPECIAL_RESULTS)) assert.notEqual(resolveTableName(map.creatures, s).kind, 'unknown');
    const cov = coverage(map).creatures;
    assert.equal(cov.total, map.creatures.length);
    assert.equal(cov.handBuilt.length + cov.auto.length + cov.notYet.length, cov.total);
    assert.ok(cov.handBuilt.includes('Badder'));
});
