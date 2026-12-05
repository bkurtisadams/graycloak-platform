// adnd-treasure.js v0.1.0 - 2026-12-05
// OSRIC 3.0 Gamemaster Guide ch. 12: loot classes (2.12.1), unowned treasure (Table 2.12A),
// gem values and kinds (2.12.4), jewellery (Table 2.12.5A). Browser global ADNDTreasure.
// Each line: [chance %, kind, dice, multiplier]. Magic items are rolled as descriptions only
// until Chapter Thirteen is built.
(function () {
  'use strict';
  const C = (pct, coin, dice, mult) => ({ pct, coin, dice, mult });
  const G = (pct, dice, mult) => ({ pct, gems: dice, mult: mult || 1 });
  const J = (pct, dice) => ({ pct, jewels: dice });
  const M = (pct, text, count) => ({ pct, magic: text, count: count || 1 });
  const MAP = (pct) => ({ pct, map: true });

  const LOOT = {
    'Hoard 1': [C(25, 'cp', '1d6', 1000), C(30, 'sp', '1d6', 1000), C(35, 'ep', '1d6', 1000), C(40, 'gp', '1d10', 1000), C(25, 'pp', '1d4', 100), G(60, '4d10'), J(60, '3d10'), M(30, 'magic item (any type)', 3)],
    'Hoard 2': [C(50, 'cp', '1d8', 1000), C(25, 'sp', '1d6', 1000), C(25, 'ep', '1d4', 1000), C(25, 'gp', '1d3', 1000), G(30, '1d8'), J(20, '1d4'), M(10, 'magic item (sword, armour, or weapon)')],
    'Hoard 3': [C(20, 'cp', '1d12', 1000), C(30, 'sp', '1d6', 1000), C(10, 'ep', '1d4', 1000), G(25, '1d6'), J(20, '1d3'), M(10, 'magic item (any type)', 2)],
    'Hoard 4': [C(10, 'cp', '1d8', 1000), C(15, 'sp', '1d12', 1000), C(15, 'ep', '1d8', 1000), C(50, 'gp', '1d6', 1000), G(30, '1d10'), J(25, '1d6'), M(15, 'potion and 2 other magic items (any type)')],
    'Hoard 5': [C(5, 'cp', '1d10', 1000), C(25, 'sp', '1d12', 1000), C(25, 'ep', '1d6', 1000), C(25, 'gp', '1d8', 1000), G(15, '1d12'), J(10, '1d8'), M(25, 'scroll and 3 other magic items (any type)')],
    'Hoard 6': [C(10, 'sp', '1d20', 1000), C(15, 'ep', '1d12', 1000), C(40, 'gp', '1d10', 1000), C(35, 'pp', '1d8', 100), G(20, '3d10'), J(10, '1d10'), M(30, 'potion, scroll, and 3 other magic items (not sword or miscellaneous)')],
    'Hoard 7': [C(50, 'gp', '10d4', 1000), C(50, 'pp', '1d20', 100), G(30, '5d4'), J(25, '1d10'), M(35, 'scroll and 4 other magic items (any type)')],
    'Hoard 8': [C(25, 'cp', '5d6', 1000), C(40, 'sp', '1d100', 1000), C(40, 'ep', '10d4', 1000), C(55, 'gp', '10d6', 1000), C(25, 'pp', '5d10', 100), G(50, '1d100'), J(50, '10d4'), M(15, 'potion, scroll, and 4 other magic items')],
    'Hoard 9': [C(30, 'pp', '3d6', 100), G(55, '2d10'), J(50, '1d12'), M(15, 'magic item (any type)')],
    'Individual 1': [C(100, 'cp', '3d8', 1)],
    'Individual 2': [C(100, 'sp', '3d6', 1)],
    'Individual 3': [C(100, 'ep', '2d6', 1)],
    'Individual 4': [C(100, 'gp', '2d4', 1)],
    'Individual 5': [C(100, 'pp', '1d6', 1)],
    'Cache 1': [C(25, 'cp', '1d4', 1000), C(20, 'sp', '1d3', 1000)],
    'Cache 2': [C(30, 'sp', '1d6', 1000), C(25, 'ep', '1d2', 1000)],
    'Cache 3': [G(50, '1d4')],
    'Cache 4': [C(40, 'gp', '2d4', 1000), C(50, 'pp', '10d6', 100), G(55, '4d8'), J(45, '1d12')],
    'Cache 5': [M(40, 'potion', '2d4')],
    'Cache 6': [M(50, 'scroll', '1d4')],
    'Cache 7': [G(90, '1d8', 10), J(80, '5d6'), M(70, 'ring, wand, miscellaneous magic item, magic armour, magic sword, miscellaneous magic weapon')],
    'Cache 8': [M(85, '2 rings, 2 wands, 2 miscellaneous magic items, 2 magic armour, 2 magic swords, 2 miscellaneous magic weapons')],
    'Cache 9': [C(60, 'gp', '5d6', 1000), C(15, 'pp', '1d8', 100), G(60, '1d8', 10), J(50, '5d8'), MAP(55)],
    'Cache 10': [M(60, 'potion and 1 miscellaneous magic item')],
    'Cache 11': [C(70, 'gp', '2d6', 1000)],
    'Cache 12': [C(20, 'cp', '1d3', 1000), C(25, 'sp', '1d4', 1000), C(25, 'ep', '1d4', 1000), C(30, 'gp', '1d4', 1000), C(30, 'pp', '1d6', 100), G(55, '1d6', 10), J(50, '5d6'), M(50, 'magic item (any type)', 3)],
  };

  // Table 2.12.4A and the kinds listed in 2.12.4.2
  const GEM_BANDS = [
    [30, '4d4', 1, 'Ornamental', ['banded agate', 'eye agate', 'moss agate', 'azurite', 'blue quartz', 'hematite', 'lapis lazuli', 'malachite', 'obsidian', 'rhodochrosite', 'tiger eye', 'turquoise', 'freshwater pearl']],
    [55, '2d4', 10, 'Semi-precious', ['bloodstone', 'carnelian', 'chalcedony', 'chrysoprase', 'citrine', 'iolite', 'jasper', 'moonstone', 'onyx', 'peridot', 'rock crystal', 'sard', 'sardonyx', 'rose quartz', 'smoky quartz', 'star rose quartz', 'zircon']],
    [75, '4d4', 10, 'Fancy', ['amber', 'amethyst', 'chrysoberyl', 'coral', 'red garnet', 'brown-green garnet', 'jade', 'jet', 'white pearl', 'golden pearl', 'pink pearl', 'silver pearl', 'red spinel', 'red-brown spinel', 'deep green spinel', 'tourmaline']],
    [90, '2d4', 100, 'Precious', ['alexandrite', 'aquamarine', 'violet garnet', 'black pearl', 'deep blue spinel', 'golden yellow topaz']],
    [99, '4d4', 100, 'Gem', ['emerald', 'white opal', 'black opal', 'fire opal', 'blue sapphire', 'fiery yellow corundum', 'rich purple corundum', 'blue star sapphire', 'black star sapphire', 'star ruby']],
    [100, '2d4', 1000, 'Jewel', ['clearest bright green emerald', 'blue-white diamond', 'canary diamond', 'pink diamond', 'brown diamond', 'blue diamond', 'jacinth']],
  ];

  // Table 2.12.5A: [d100 high, item, highest d10 for silver, silver & gold, gold, silver & gems, gold & gems, exceptional]
  const JEWEL_ROWS = [
    [3, 'amulet', [4, 7, 9, 10, 0, 0]], [4, 'anklet', [3, 6, 8, 9, 10, 0]], [7, 'arm-ring', [4, 6, 8, 9, 10, 0]],
    [10, 'belt', [4, 6, 8, 10, 0, 0]], [12, 'box', [4, 7, 9, 10, 0, 0]], [17, 'bracelet', [3, 6, 8, 9, 10, 0]],
    [20, 'brooch', [3, 6, 8, 9, 10, 0]], [23, 'buckle', [4, 7, 9, 10, 0, 0]], [25, 'chain', [4, 7, 9, 10, 0, 0]],
    [27, 'chalice', [3, 6, 8, 9, 10, 0]], [30, 'choker', [4, 7, 9, 10, 0, 0]], [32, 'clasp', [4, 6, 8, 10, 0, 0]],
    [35, 'comb', [3, 6, 8, 9, 10, 0]], [37, 'coronet', [1, 2, 4, 8, 9, 10]], [38, 'crown', [1, 2, 3, 4, 7, 10]],
    [40, 'diadem', [3, 6, 8, 9, 10, 0]], [46, 'earring', [3, 6, 8, 9, 10, 0]], [49, 'goblet', [3, 6, 8, 9, 10, 0]],
    [51, 'idol', [2, 4, 7, 9, 10, 0]], [54, 'knife', [4, 7, 9, 10, 0, 0]], [58, 'locket', [3, 5, 7, 9, 10, 0]],
    [60, 'medal', [4, 7, 10, 0, 0, 0]], [64, 'medallion', [3, 6, 9, 10, 0, 0]], [69, 'necklace', [3, 6, 8, 9, 10, 0]],
    [73, 'pendant', [3, 6, 8, 9, 10, 0]], [77, 'pin', [3, 6, 8, 9, 10, 0]], [78, 'orb', [1, 2, 3, 5, 8, 10]],
    [87, 'ring', [3, 6, 8, 9, 10, 0]], [88, 'sceptre', [1, 2, 3, 5, 8, 10]], [92, 'seal', [4, 7, 9, 10, 0, 0]],
    [94, 'statuette', [3, 6, 8, 9, 10, 0]], [95, 'tiara', [3, 6, 8, 9, 10, 0]], [97, 'toe-ring', [3, 6, 8, 9, 10, 0]],
    [100, 'weapon-hilt', [3, 6, 8, 9, 10, 0]],
  ];
  const JEWEL_KINDS = [['silver', '1d10', 100], ['silver and gold', '2d6', 100], ['gold', '3d6', 100], ['silver and gems', '5d6', 100], ['gold and gems', '2d4', 1000], ['exceptional', '2d6', 1000]];

  // Table 2.12A, by dungeon level
  const UNOWNED = [[35, 'cp', 1500], [65, 'sp', 750], [80, 'gp', 250], [90, 'pp', 100], [95, 'gems'], [97, 'jewels'], [100, 'magic']];

  // coin values follow the game's purse (adnd-purse.js) so treasure, XP and spending always agree
  const COIN_GP = (function () {
    const P = window.ADNDPurse, v = P && P.CP_VALUE;
    return v ? { cp: v.cp / v.gp, sp: v.sp / v.gp, ep: v.ep / v.gp, gp: 1, pp: v.pp / v.gp } : { cp: 1 / 200, sp: 1 / 20, ep: 0.5, gp: 1, pp: 5 };
  })();

  function roll(expr, rnd) {
    rnd = rnd || Math.random;
    const m = String(expr).match(/^(\d+)d(\d+)$/);
    if (!m) return +expr || 0;
    let t = 0;
    for (let i = 0; i < +m[1]; i++) t += 1 + Math.floor(rnd() * +m[2]);
    return t;
  }
  const pick = (arr, rnd) => arr[Math.floor((rnd || Math.random)() * arr.length)];

  function gem(rnd) {
    const r = roll('1d100', rnd);
    const band = GEM_BANDS.find((b) => r <= b[0]);
    const kind = pick(band[4], rnd);
    return { kind: 'gem', name: kind.charAt(0).toUpperCase() + kind.slice(1), grade: band[3], value: roll(band[1], rnd) * band[2] };
  }
  function jewel(rnd) {
    const r = roll('1d100', rnd), c = roll('1d10', rnd);
    const row = JEWEL_ROWS.find((x) => r <= x[0]);
    let col = row[2].findIndex((hi) => hi && c <= hi);
    if (col < 0) col = row[2].map((h, i) => (h ? i : -1)).filter((i) => i >= 0).pop();
    const k = JEWEL_KINDS[col];
    return { kind: 'jewellery', name: k[0].charAt(0).toUpperCase() + k[0].slice(1) + ' ' + row[1], grade: k[0], value: roll(k[1], rnd) * k[2] };
  }

  function empty() { return { coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }, items: [], notes: [] }; }
  function add(out, line, rnd) {
    if (line.coin) out.coins[line.coin] += roll(line.dice, rnd) * line.mult;
    else if (line.gems) { const n = roll(line.gems, rnd) * line.mult; for (let i = 0; i < n; i++) out.items.push(gem(rnd)); }
    else if (line.jewels) { const n = roll(line.jewels, rnd); for (let i = 0; i < n; i++) out.items.push(jewel(rnd)); }
    else if (line.magic) { const n = typeof line.count === 'string' ? roll(line.count, rnd) : line.count; for (let i = 0; i < n; i++) out.items.push({ kind: 'magic', name: 'Unidentified ' + line.magic, value: 0 }); }
    else if (line.map) out.items.push({ kind: 'map', name: 'A map', value: 0 });
  }
  // spec: "Hoard 2", "Cache 3 x10", "Individual 4"; one roll per line of the class
  function rollClass(spec, rnd, out) {
    out = out || empty();
    const m = String(spec).trim().match(/^(.*?)(?:\s*\(?x(\d+)\)?)?$/i);
    const name = m[1].trim(), times = +(m[2] || 1), lines = LOOT[name];
    if (!lines) { out.notes.push('unknown loot class ' + spec); return out; }
    for (let t = 0; t < times; t++) lines.forEach((line) => { if (line.pct >= 100 || roll('1d100', rnd) <= line.pct) add(out, line, rnd); });
    return out;
  }
  function rollUnowned(level, rnd, out) {
    out = out || empty();
    const r = roll('1d100', rnd), row = UNOWNED.find((u) => r <= u[0]), L = Math.max(1, level | 0);
    if (row[1] === 'gems') { const n = roll('1d3', rnd) * L; for (let i = 0; i < n; i++) out.items.push(gem(rnd)); }
    else if (row[1] === 'jewels') { for (let i = 0; i < L; i++) out.items.push(jewel(rnd)); }
    else if (row[1] === 'magic') out.items.push({ kind: 'magic', name: 'Unidentified magic item', value: 0 });
    else out.coins[row[1]] += row[2] * L;
    return out;
  }
  function gpValue(t) {
    let v = 0;
    Object.keys(COIN_GP).forEach((k) => { v += (t.coins && t.coins[k] || 0) * COIN_GP[k]; });
    (t.items || []).forEach((i) => { v += i.value || 0; });
    return Math.floor(v);
  }
  function coinCount(t) { return Object.keys(COIN_GP).reduce((a, k) => a + (t.coins && t.coins[k] || 0), 0); }

  window.ADNDTreasure = { LOOT, GEM_BANDS, JEWEL_ROWS, COIN_GP, roll, gem, jewel, rollClass, rollUnowned, gpValue, coinCount, empty };
})();
