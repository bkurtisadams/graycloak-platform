import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { regionFrom } from '../../../gamma-world/world.js';
import * as gw from '../index.js';
import { registerScene, stepsFrom, stepToward, cellPixel, SCENES, getScene, sceneOf, siteAt, scenePath, sitePosition, startOf, ancestry, exitTo, isBlocked, clockOf, addMinutes, describeDistance, describeTime, placeName, FIRST_SCENE } from '../../../gamma-world/scenes.js';

// The region is built from the campaign map's own scripts, run here the way the browser runs them.
const root = { console: { log() {}, warn() {} }, localStorage: { getItem: () => null, setItem() {} }, dispatchEvent() {}, CustomEvent: class {} };
root.window = root;
vm.createContext(root);
for (const name of ['gw-authored.js', 'gw-terrain-data.js', 'gcc-rng.js', 'gw-subhex-data.js', 'gw-encounter-data.js', 'gw-creatures.js', 'gw-ancient-roads.js']) vm.runInContext(readFileSync(new URL(`../../../gcc/${name}`, import.meta.url), 'utf8'), root);
const region = registerScene(regionFrom(root));

test('the region is a window of 3-mile sub-hexes from the campaign map, centred on Eden Valley', () => {
  assert.equal(region.layout, 'hex');
  assert.equal(region.terrain.length, region.cols * region.rows);
  const home = sitePosition(region, 'eden-valley');
  assert.deepEqual(home, { x: 15, y: 11 });
  assert.ok(region.terrain.every(t => t in region.palette));
  assert.ok(region.places.some(p => p.name === 'Fort Marsh'), 'Fort Marsh lies just west of the valley');
  assert.ok(region.strokes.length > 0);
  assert.deepEqual(regionFrom(root).terrain, region.terrain, 'the same seed gives the same country');
  for (const id of ['clearing', 'outpost']) assert.ok(scenePath(region, home, sitePosition(region, id)).length >= 2);
});

const seq = (...values) => { let i = 0; return () => values[i++ % values.length]; };

test('random encounters: one d6 each day and night, a six sets the hour, then d20 on the terrain table', () => {
  assert.deepEqual([gw.travelPeriod(360).index, gw.travelPeriod(1079).night, gw.travelPeriod(1080).night, gw.travelPeriod(1800).index], [0, false, true, 2]);
  // 08:00 on day 1, roll 3: nothing, and no second check in the same day.
  let r = gw.advanceWandering(null, 360, 480, seq(0.4));
  assert.deepEqual([r.due, r.check.roll, r.state], [false, 3, { period: 0, at: null }]);
  assert.equal(gw.advanceWandering(r.state, 480, 720, seq(0.99)).check, null);
  // Night falls: a six, hour 9 of the night (02:00). Not due at 22:00, due once 02:00 has passed.
  r = gw.advanceWandering(r.state, 720, 1320, seq(0.99, 0.7));
  assert.deepEqual([r.due, r.check.roll, r.check.hour, r.state.at], [false, 6, 9, 1080 + 8 * 60]);
  r = gw.advanceWandering(r.state, 1320, 1560, seq(0.1));
  assert.deepEqual([r.due, r.check, r.state.at], [true, null, null]);
  // Setting out after the rolled hour: the encounter happens at once.
  r = gw.advanceWandering(null, 900, 1000, seq(0.99, 0));
  assert.equal(r.due, true);
  const data = region.encounters;
  assert.deepEqual([gw.tableKey(data, { terrain: 'heavy-forest' }), gw.tableKey(data, { terrain: 'snow-mountains' }), gw.tableKey(data, { terrain: 'coast' })], ['forest', 'mountains', 'clear']);
  assert.equal(gw.tableKey(data, { terrain: 'forested-mountains' }), 'mountains');
  assert.equal(gw.tableKey(data, { terrain: 'plains', hazard: 'radiation' }), 'radioactive');
  assert.equal(gw.tableKey(data, { terrain: 'desert', feature: 'ruin' }), 'ruins');
  assert.deepEqual(gw.rollEncounter(data, 'mountains', seq(0)), { table: 'mountains', roll: 1, creature: 'Podog', number: 1 });
  assert.equal(gw.rollEncounter(data, 'ruins', seq(0.99)).creature, 'No Encounter');
  assert.deepEqual([gw.rollNumber('2d4', seq(0.99)), gw.rollNumber('1'), gw.rollNumber(null)], [8, 1, 1]);
});

test('bestiary creatures with a dice attack can be fought; the rest are reported, not invented', () => {
  const yexil = gw.playableCreature(region.bestiary, 'Yexil');
  assert.deepEqual([yexil.definition.ac, yexil.definition.hd, yexil.definition.natural, yexil.definition.large], [6, 10, [3, 6], true]);
  assert.match(yexil.definition.notes, /Left to the referee: Eye laser/);
  assert.equal(gw.playableCreature(region.bestiary, 'Badder').definition, gw.CREATURES.badder);
  assert.equal(gw.playableCreature(region.bestiary, 'Horl Choo').definition.natural.join('d'), '3d6');
  for (const name of ['Hisser', 'Perth', 'Android', 'Tribesmen', 'Cryptic Alliance', 'Robotic Unit', 'Kep', 'Zarn', 'Win Seen', 'Barl Nep']) assert.equal(gw.playableCreature(region.bestiary, name), null, name);
  const names = new Set(Object.values(region.encounters.ENCOUNTER_TABLES).flat().map(row => row.creature));
  const playable = [...names].filter(n => gw.playableCreature(region.bestiary, n)).sort();
  assert.deepEqual(playable, ['Ark', 'Arn', 'Badder', 'Blaash', 'Blight', 'Brutorz', 'Cal Then', 'Ert', 'Fen', 'Fleshin', 'Herkel', 'Horl Choo', 'Obb', 'Parn', 'Pineto', 'Podog', 'Rakox', 'Sep', 'Serf', 'Soul Besh', 'Yexil']);
  const character = { ...gw.CREATURES, selectionComplete: true, effects: {}, hp: 30, attributes: { CN: 10 } };
  const fight = gw.createEncounter(character, { creature: yexil.key, definition: yexil.definition, count: 5, meeting: true, rng: seq(0.3, 0.6, 0.2, 0.8) });
  assert.equal(fight.actors.length, 6);
  assert.equal(fight.creatureName, 'Yexil');
  assert.equal(new Set(fight.actors.map(a => `${a.x},${a.y}`)).size, 6);
  assert.throws(() => gw.createEncounter(character, { creature: 'badder', count: 9 }));
});

test('poison and radiation attacks are read from the bestiary and resolved on the matrices', () => {
  const def = name => gw.playableCreature(region.bestiary, name).definition;
  assert.deepEqual(def('Horl Choo').poison, { intensity: 9, paralytic: false, stone: false });
  assert.deepEqual([def('Serf').natural, def('Serf').poison.intensity], [[0, 6], 8]);
  assert.deepEqual([def('Soul Besh').natural, def('Soul Besh').poison, def('Soul Besh').drain], [[1, 6], { intensity: 18, paralytic: true, stone: false }, 12]);
  assert.deepEqual([def('Blaash').radiate, def('Blaash').natural], [{ intensity: 18, range: 5 }, undefined]);
  assert.equal(def('Ert').poison.stone, true);
  assert.equal(def('Yexil').poison, undefined);
  const survivor = (poisonResistance, radiationResistance = 10) => ({ name: 'Ashe', species: 'psh', selectionComplete: true, hp: 40, maxHp: 40, armorClass: 9, mutations: [], attributes: { MS: 10, IN: 10, DX: 10, CH: 10, CN: 10, PS: 10 }, equipment: { weaponId: 'long-sword', armorId: 'none' }, effects: { movementMultiplier: 1, attacksPerRound: 1, mentalResistance: 10, poisonResistance, radiationResistance }, reviewRequired: [], experience: 0 });
  const meet = (name, c, rolls) => { const s = gw.createEncounter(c, { creature: name, definition: def(name), count: 1, rng: seq(0.9, 0.1, 0.5) }); const foe = s.actors[1], pc = s.actors[0]; foe.x = pc.x + 1; foe.y = pc.y; return gw.resolveRound(s, { action: 'rest' }, { rng: seq(...rolls) }); };
  // Serf claws: intensity 8 against resistance 6 is 6 on the matrix: death. Against 9 it is 3 dice. Against 12, nothing.
  assert.match(meet('Serf', survivor(6), [0.99]).log.join(' '), /Poison intensity 8 vs 6: fatal, and there is no antidote/);
  let after = meet('Serf', survivor(9), [0.99]);
  assert.match(after.log.join(' '), /Poison intensity 8 vs 9: 3d6/);
  assert.equal(after.actors[0].hp, 40 - 18);
  assert.match(meet('Serf', survivor(12), [0.99]).log.join(' '), /Poison intensity 8 vs 12: no effect/);
  assert.doesNotMatch(meet('Serf', survivor(6), [0]).log.join(' '), /Poison/, 'a miss delivers no poison');
  // Soul Besh: D on a paralytic poison paralyses, and a lone paralysed survivor dies.
  after = meet('Soul Besh', survivor(10), [0.99]);
  assert.match(after.log.join(' '), /Paralytic poison intensity 18 vs 10: D\. The poison is paralytic\. Ashe is paralysed for 10 minutes\. With no one left standing, Soul Besh 1 drains Ashe's blood \(12 hit points a turn\)/);
  assert.equal(after.actors[0].hp, 0);
  // Blaash: no attack roll; everyone within 5 m is exposed to intensity 18.
  after = meet('Blaash', survivor(10, 18), [0.5]);
  assert.match(after.log.join(' '), /gives off radiation, 5 m radius\. Radiation intensity 18 vs 18/);
});

test('roads and trails are read from the campaign map, and the quickest way follows easier going', () => {
  const ways = region.ways.filter(Boolean);
  assert.ok(ways.includes('trail') && ways.length > 10, 'trails cross the region');
  assert.equal(region.ways.length, region.cols * region.rows);
  // With every step the same cost the quickest way is a shortest way.
  const home = sitePosition(region, 'eden-valley'), far = { x: home.x + 6, y: home.y };
  assert.equal(scenePath(region, home, far, () => 1).length, scenePath(region, home, far).length);
  // Make one column ruinously slow: the quickest way takes more steps to go round it, and costs less.
  const slow = (a, b) => b.x === home.x + 3 && Math.abs(b.y - home.y) < 4 ? 100 : 1, round = scenePath(region, home, far, slow);
  assert.ok(round.length > scenePath(region, home, far).length);
  assert.ok(round.reduce((n, p, i) => n + slow(i ? round[i - 1] : home, p), 0) < 100);
  assert.equal(scenePath(region, home, { x: -1, y: 0 }, () => 1), null);
});

test('ancient highways: a separate generated layer, mostly gone, read into the region by condition', () => {
  const layer = root.GW_ANCIENT_ROADS.strokes, conditions = ['usable', 'broken', 'buried', 'bridge-out', 'blocked', 'lost'];
  assert.ok(layer.length > 100);
  assert.ok(layer.every(s => s.kind === 'ancient-road' && conditions.includes(s.condition) && s.pts.length >= 2 && s.id.startsWith('ar-') && s.source === 'ancient-roads'));
  const length = s => s.pts.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - s.pts[i][0], p[1] - s.pts[i][1]), 0), total = layer.reduce((n, s) => n + length(s), 0);
  const share = c => layer.filter(s => s.condition === c).reduce((n, s) => n + length(s), 0) / total;
  assert.ok(share('lost') + share('buried') > 0.45, 'most of the system is gone');
  assert.ok(share('usable') > 0.05 && share('usable') < 0.2, 'some portions remain');
  assert.ok(layer.filter(s => s.condition === 'lost').every(s => s.hidden));
  assert.equal(new Set(layer.map(s => s.id)).size, layer.length);
  // None of it lies inside the country shown around Eden Valley.
  assert.equal(region.strokes.filter(s => s.kind.startsWith('ancient-road')).length, 0);
  // Centre the same window on a usable stretch: its hexes are road, a broken stretch's are trail, lost ones are nothing.
  const at = s => { const m = s.pts[Math.floor(s.pts.length / 2)]; return { x: m[0], y: m[1] }; };
  const usable = layer.find(s => s.condition === 'usable'), there = regionFrom(root, { centre: at(usable) });
  assert.equal(there.ways[11 * there.cols + 15], 'road');
  assert.ok(there.strokes.some(s => s.kind === 'ancient-road usable'));
  const lost = layer.find(s => s.condition === 'lost' && !layer.some(o => o !== s && o.condition !== 'lost' && Math.hypot(at(o).x - at(s).x, at(o).y - at(s).y) < 120));
  if (lost) { const gone = regionFrom(root, { centre: at(lost) }); assert.equal(gone.strokes.filter(s => s.kind.startsWith('ancient-road')).length, 0); }
  const broken = layer.find(s => s.condition === 'broken'), rough = regionFrom(root, { centre: at(broken) });
  assert.ok(['trail', 'road'].includes(rough.ways[11 * rough.cols + 15]));
});

test('hex steps: six neighbours, odd columns set half a hex lower', () => {
  assert.equal(stepsFrom(region, 4).length, 6);
  assert.deepEqual(scenePath(region, { x: 15, y: 11 }, { x: 16, y: 11 }).length, 1);
  assert.deepEqual(scenePath(region, { x: 15, y: 11 }, { x: 16, y: 12 }).length, 1);
  assert.deepEqual(scenePath(region, { x: 15, y: 11 }, { x: 16, y: 10 }).length, 2);
  assert.deepEqual(scenePath(region, { x: 14, y: 11 }, { x: 15, y: 10 }).length, 1);
});

test('every exit leads to a scene and lands on an open cell there', () => {
  for (const scene of Object.values(SCENES)) {
    for (const site of scene.sites) {
      assert.equal(isBlocked(scene, site.x, site.y), false, `${scene.id}/${site.id}`);
      if (site.kind !== 'exit') continue;
      const to = getScene(site.to), at = sitePosition(to, site.arrive);
      assert.equal(isBlocked(to, at.x, at.y), false);
      assert.ok(to.sites.some(s => s.id === site.arrive));
    }
    if (scene.parent) assert.ok(exitTo(scene, scene.parent), `${scene.id} has a way out`);
  }
});

test('Eden Valley is a walled hex map: the gate is reachable and the country outside is not', () => {
  const valley = getScene('eden-valley'), start = sitePosition(valley, 'trading-post'), gate = sitePosition(valley, 'gate');
  assert.equal(valley.layout, 'hex');
  const path = scenePath(valley, start, gate);
  assert.ok(path.length >= 1 && path.length <= 4);
  assert.ok(path.every(p => !isBlocked(valley, p.x, p.y)));
  assert.equal(scenePath(valley, start, { x: 0, y: 0 }), null);
  assert.equal(scenePath(valley, start, { x: 99, y: 5 }), null);
  assert.deepEqual(valley.sites.filter(s => s.kind === 'place').map(s => s.name), ['Bears', 'Bridge', 'Bridge']);
  // v0.6.82: the tribes' homes are maps of their own (Kurt's maps); the Bears have none yet.
  assert.deepEqual(valley.sites.filter(s => s.kind === 'exit' && s.to.endsWith('-home')).map(s => s.name), ['Rats', 'Badgers', 'Reptiles', 'Cats', 'Rabbits', 'Dogs']);
  // The complex is its own map now: its entrance is an exit to the Ancient annex, and the annex's exit leads back to it.
  const complex = valley.sites.find(s => s.id === 'complex');
  assert.deepEqual([complex.name, complex.kind, complex.to], ['Complex entrance', 'exit', 'ancient-annex']);
  assert.equal(getScene('ancient-annex').sites.find(s => s.kind === 'exit').arrive, 'complex');
  assert.equal(new Set(valley.sites.map(s => `${s.x},${s.y}`)).size, valley.sites.length, 'no two sites share a hex');
  assert.ok(valley.open.cols < valley.cols && valley.open.rows < valley.rows);
  // Each site sits on the hex under its point on the referee's map (within one hex of it).
  const gatePx = cellPixel(valley, gate.x, gate.y);
  assert.ok(Math.hypot(gatePx.x - 990, gatePx.y - 785) < 33);
  // Rats to Badgers is about 122 px on the map, 760 m: four 200 m hexes.
  assert.equal(scenePath(valley, sitePosition(valley, 'rats'), sitePosition(valley, 'badgers')).length, 4);
});

test('movement keys take one step: six ways on hexes, four on squares, never into a closed cell', () => {
  const valley = getScene('eden-valley'), at = sitePosition(valley, 'cats'), legacy = getScene('legacy');
  const steps = ['n', 'ne', 'se', 's', 'sw', 'nw'].map(d => stepToward(valley, at, d));
  assert.equal(new Set(steps.map(p => `${p.x},${p.y}`)).size, 6);
  for (const p of steps) assert.equal(scenePath(valley, at, p).length, 1, 'each is an adjacent hex');
  // Sideways keys keep to the row whichever column you stand in.
  assert.deepEqual([stepToward(valley, at, 'e'), stepToward(valley, at, 'w')], [{ x: at.x + 1, y: at.y }, { x: at.x - 1, y: at.y }]);
  const gate = sitePosition(valley, 'gate');
  assert.ok(['n', 'ne', 'se', 's', 'sw', 'nw'].some(d => stepToward(valley, gate, d) === null), 'the wall stops a step');
  assert.deepEqual(stepToward(legacy, { x: 2, y: 5 }, 'e'), { x: 3, y: 5 });
  assert.deepEqual(stepToward(legacy, { x: 2, y: 5 }, 'ne'), {x:3,y:4});
  assert.equal(stepToward(legacy, { x: 0, y: 0 }, 'w'), null);
});

test('scenes nest from the region down, and a new character starts in the first scene', () => {
  assert.deepEqual(ancestry(getScene('eden-valley')).map(s => s.id), ['eden-region', 'eden-valley']);
  const start = startOf(FIRST_SCENE);
  assert.equal(siteAt(start).kind, 'town');
  assert.equal(placeName(start), 'Trading post');
  assert.equal(placeName({ scene: 'eden-region', position: { x: 0, y: 0 } }), 'Wilderness');
  assert.equal(placeName({ scene: 'not-loaded', position: { x: 0, y: 0 } }), 'Beyond Eden Valley');
  assert.equal(startOf('eden-region').sceneRev, 2);
  assert.equal(placeName({ scene: 'eden-valley', position: { x: 26, y: 16 } }), 'Eden Valley');
  assert.equal(startOf(FIRST_SCENE).sceneRev, 2);
});

test('a save from before scenes still stands on the old grid', () => {
  const old = { position: { x: 2, y: 5 } };
  assert.equal(sceneOf(old).id, 'legacy');
  assert.equal(siteAt(old).kind, 'town');
  assert.equal(scenePath(sceneOf(old), { x: 2, y: 5 }, { x: 7, y: 5 }).length, 5);
});

test('the clock starts at 06:00 on day 1, carries past midnight and adds rested days', () => {
  assert.equal(clockOf({}).text, 'Day 1, 06:00 (morning)');
  const late = addMinutes({}, 19 * 60);
  assert.deepEqual([late.days, late.minutes], [1, 60]);
  assert.equal(clockOf(late).text, 'Day 2, 01:00 (night)');
  assert.equal(clockOf({ days: 3, minutes: 780 }).text, 'Day 4, 13:00 (afternoon)');
});

test('distances and times read in the scene\'s own units', () => {
  assert.equal(describeDistance(getScene('eden-valley'), 5), '1.0 km');
  assert.equal(describeDistance(getScene('eden-valley'), 2), '400 m');
  assert.equal(describeDistance(getScene('eden-region'), 2), '6 miles');
  assert.deepEqual([describeTime(30), describeTime(150), describeTime(240), describeTime(1500)], ['30 min', '2 h 30 min', '4 h', '1 d 1 h']);
});

test('the Ape Village is an interior on 3 m squares, entered from its hex in Eden Valley and left by its gate', () => {
  const valley = getScene('eden-valley'), village = getScene('ape-village'), door = valley.sites.find(s => s.id === 'apes');
  assert.deepEqual([door.kind, door.to, door.arrive], ['exit', 'ape-village', 'gate']);
  assert.deepEqual([village.layout ?? 'square', village.cellMeters, village.parent, village.cols, village.rows], ['square', 3, 'eden-valley', 32, 32]);
  assert.deepEqual(ancestry(village).map(s => s.id), ['eden-region', 'eden-valley', 'ape-village']);
  const gate = sitePosition(village, 'gate');
  assert.deepEqual(startOf('ape-village').position, gate);
  assert.deepEqual([exitTo(village, 'eden-valley').arrive, sitePosition(valley, 'apes')], ['apes', { x: door.x, y: door.y }]);
  for (const s of village.sites) assert.ok(scenePath(village, gate, s), `${s.name} can be reached from the gate`);
  assert.equal(village.image.src, 'maps/ape-village.webp');
  assert.equal(isBlocked(village, 3, 8), true, 'the lake is impassable');
  assert.equal(isBlocked(village, 18, 16), true, 'the central fire is impassable');
  assert.equal(describeDistance(village, 4), '12 m');
});
