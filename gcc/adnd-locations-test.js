const assert = require('assert');
const L = require('./adnd-locations.js');
let n = 0; const t = (name, f) => { f(); n++; };

t('world map sites keep their old shape and order', () => {
  const s = L.onWorldMap();
  assert.deepStrictEqual(s.map(x => x.scene), ['hommlet', 'moathouse', 'abbey']);
  assert.deepStrictEqual(s[0], { scene: 'hommlet', name: 'Hommlet', hex: 'N4-96' });
  assert.strictEqual(s[1].name, 'the Moathouse'); assert.strictEqual(s[1].label, 'Moathouse');
  assert.strictEqual(s[1].dir, 'ne'); assert.strictEqual(s[1].kind, 'ruin'); assert.ok(s[1].match.test('Old Moathouse'));
  assert.strictEqual(s[2].hexOff, 2); assert.strictEqual(s[2].label, 'Old abbey');
});
t('scenes keep their ids and data', () => {
  const sc = L.scenes();
  assert.deepStrictEqual(Object.keys(sc), ['hommlet', 'moathouse', 'abbey']);
  assert.strictEqual(sc.hommlet.name, 'Hommlet'); assert.deepStrictEqual(sc.hommlet.start, { x: 36.5, y: 53.5 });
  assert.strictEqual(sc.hommlet.henchPool, 3); assert.strictEqual(sc.hommlet.settlement, 'village');
  assert.strictEqual(sc.moathouse.name, 'The Moathouse'); assert.strictEqual(sc.moathouse.start.level, '1st-floor');
  assert.strictEqual(sc.moathouse.levelNames.dungeon, 'Cellar'); assert.strictEqual(sc.moathouse.cols, 52);
  assert.strictEqual(sc.abbey.miles, 60); assert.strictEqual(sc.abbey.terrain, 'normal'); assert.strictEqual(sc.abbey.file, 'maps/abbey_scene.json');
});
t('scenes are copies the game may change', () => {
  L.scenes().hommlet.name = 'X'; assert.strictEqual(L.scenes().hommlet.name, 'Hommlet');
});
t('parents and paths', () => {
  assert.deepStrictEqual(L.path('moathouse'), ['greyhawk', 'hommlet-region', 'moathouse']);
  assert.deepStrictEqual(L.path('abbey'), ['greyhawk', 'gnarley-forest', 'abbey']);
  assert.deepStrictEqual(L.children('hommlet-region').map(x => x.id), ['hommlet', 'moathouse']);
  assert.deepStrictEqual(L.path('nowhere'), []);
});
t('a campaign location shows only in its own campaign', () => {
  L.add({ id: 'test-keep', name: 'Test Keep', parent: 'greyhawk', campaign: 'gw1', world: { hex: 'N4-96' }, scene: { file: 'maps/x.json' } });
  assert.ok(L.get('test-keep'));
  assert.ok(L.onWorldMap('gw1').some(x => x.scene === 'test-keep'));
  assert.ok(!L.onWorldMap('other').some(x => x.scene === 'test-keep'));
  assert.ok(!L.onWorldMap().some(x => x.scene === 'test-keep'));
  assert.ok('test-keep' in L.scenes('gw1') && !('test-keep' in L.scenes('other')));
  assert.ok(!L.children('greyhawk', 'other').some(x => x.id === 'test-keep'));
});
t('ids are unique and required', () => {
  assert.throws(() => L.add({ id: 'abbey', name: 'Again' }));
  assert.throws(() => L.add({ name: 'No id' }));
});
console.log(n + ' location tests passed');
