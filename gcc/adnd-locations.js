// adnd-locations.js v0.1.0 — the one list of playable places, for the world map and for the game.
// A location has an id, a name, a parent and, optionally: world (where it sits on the world map), scene (how it is
// loaded and played) and campaign (the campaign it belongs to; none = every campaign). Ids are kept as saved.
const ADNDLocations = (function () {
  const L = [];

  function add(loc) {
    if (!loc || !loc.id || !loc.name) throw new Error('A location needs an id and a name.');
    if (L.some(x => x.id === loc.id)) throw new Error('Location ' + loc.id + ' is already registered.');
    L.push(Object.assign({ parent: null, campaign: null }, loc));
    return loc.id;
  }
  const mine = (x, camp) => !x.campaign || String(x.campaign) === String(camp);
  const get = id => L.find(x => x.id === id) || null;
  const all = camp => L.filter(x => mine(x, camp));
  const children = (id, camp) => all(camp).filter(x => x.parent === id);
  // From the root down to the location: ['greyhawk', 'hommlet-region', 'moathouse'].
  function path(id) {
    const out = [];
    for (let x = get(id), n = 0; x && n < 20; x = x.parent && get(x.parent), n++) out.unshift(x.id);
    return out;
  }
  // The sites the world map shows, in the shape it has always used.
  function onWorldMap(camp) {
    return all(camp).filter(x => x.world).map(x => {
      const w = x.world, o = { scene: x.id, name: w.name || x.name };
      ['label', 'hex', 'hexOff', 'dir', 'kind', 'match'].forEach(k => { if (w[k] !== undefined) o[k] = w[k]; });
      return o;
    });
  }
  // The scenes the game can load, keyed by id.
  function scenes(camp) {
    const out = {};
    all(camp).filter(x => x.scene).forEach(x => { out[x.id] = Object.assign({ name: x.name }, x.scene); });
    return out;
  }

  add({ id: 'greyhawk', name: 'Greyhawk', parent: null, kind: 'world' });
  add({ id: 'hommlet-region', name: 'Hommlet region', parent: 'greyhawk', kind: 'region' });
  add({ id: 'gnarley-forest', name: 'Gnarley Forest', parent: 'greyhawk', kind: 'region' });

  add({ id: 'hommlet', name: 'Hommlet', parent: 'hommlet-region', kind: 'settlement',
    world: { hex: 'N4-96' },
    scene: { file: 'maps/hommlet_scene.json', ground: 'maps/hommlet_ground.webp', encounters: 'maps/hommlet_encounters.json',
      start: { x: 36.5, y: 53.5 }, lobbyPx: 16.5, settlement: 'village', henchPool: 3 } });   // henchPool: GM number, GMG 2.2.3

  add({ id: 'moathouse', name: 'The Moathouse', parent: 'hommlet-region', kind: 'dungeon',
    world: { name: 'the Moathouse', label: 'Moathouse', hex: 'N4-96', dir: 'ne', kind: 'ruin', match: /moathouse/i },
    scene: { file: 'maps/moathouse_scene.json', ground: 'maps/moathouse_ground.webp', encounters: 'maps/moathouse_encounters.json',
      start: { level: '1st-floor', x: 20.5, y: 40.5 }, lobbyPx: 33, cols: 52, rows: 42,
      levelNames: { '1st-floor': 'Ground floor', dungeon: 'Cellar', '2nd-floor': 'Upper floor' } } });

  // the abbey in the Gnarley Forest, about 60 miles east of Hommlet (GM, Dec 2026): the Greyhawk Wars campaign's first dungeon
  add({ id: 'abbey', name: 'The Abbey', parent: 'gnarley-forest', kind: 'dungeon',
    world: { name: 'the Abbey', label: 'Old abbey', hex: 'N4-96', hexOff: 2, kind: 'ruin', match: /abbey/i },
    scene: { file: 'maps/abbey_scene.json', ground: 'maps/abbey_ground.webp', encounters: 'maps/abbey_encounters.json',
      start: { level: 'abbey', x: 14.5, y: 36.5 }, lobbyPx: 33, cols: 28, rows: 38, miles: 60, terrain: 'normal' } });   // road, then forest trails: the normal rate (DMG; GM ruling, Dec 2026)

  return { add, get, all, children, path, onWorldMap, scenes };
})();
if (typeof window !== 'undefined') window.ADNDLocations = ADNDLocations;
if (typeof module !== 'undefined' && module.exports) module.exports = ADNDLocations;
