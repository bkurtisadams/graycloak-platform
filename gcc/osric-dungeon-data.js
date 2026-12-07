// osric-dungeon-data.js v0.1.0 - 2026-12-07
// OSRIC 3.0 GM Guide ch. 7, Designing a Dungeon Adventure: 2.7.1 random dungeon generation (Tables D-1 to D-24),
// 2.7.2 traps and tricks, 2.7.3 random dungeon encounters (Table 2.7.3.1A matrix, monster level tables 1-10 with their
// dragon sub-tables, NPC party tables 2.7.3.3A/B).
// Loaded after the gc-map-tools dungeon-data.js: the generator's table names (DMG_DUNGEON.TABLE_*) are re-pointed at
// the OSRIC tables, in the same row shape, so the Foundry module's geometry runs unchanged on OSRIC dice.
// A row with choose(): the result depends on a further roll (e.g. "left 45 degrees, d6 1-3 ahead, 4-6 behind").
(function () {
  'use strict';
  const D = DMG_DUNGEON, d = (n) => 1 + Math.floor(Math.random() * n);
  const roll = D.rollTable;
  D.rollTable = function (table, die) { const r = roll(table, die); return typeof r.choose === 'function' ? { ...r, ...r.choose(), roll: r.roll } : r; };

  // D-18 General (the periodic check). No trick/trap result: traps come with room contents (D-8).
  D.TABLE_I = [
    { range: [1, 3], result: 'chamber', desc: 'Chamber (D-2b) — check again 30\' after leaving', recheck: 30 },
    { range: [4, 4], result: 'continue', desc: 'Continue straight — check again in 50\'', recheck: 50 },
    { range: [5, 5], result: 'dead_end', desc: 'Dead end — check for secret doors', recheck: 0 },
    { range: [6, 10], result: 'door', desc: 'Door (D-19)', recheck: 0 },
    { range: [11, 14], result: 'side_passage', desc: 'Side passage (D-21) — check again in 30\'', recheck: 30 },
    { range: [15, 15], result: 'stairs', desc: 'Stairs (D-13)', recheck: 0 },
    { range: [16, 19], result: 'turn', desc: 'Turn (D-24) — check again in 30\'', recheck: 30 },
    { range: [20, 20], result: 'wandering_monster', desc: 'Wandering monster', recheck: 0 },
  ];
  // D-19 Door location (left/right: 1-3 on d20 also a door opposite — the generator's Table II handling)
  D.TABLE_II_LOCATION = [{ range: [1, 6], result: 'left' }, { range: [7, 12], result: 'right' }, { range: [13, 20], result: 'ahead' }];
  // D-20 Behind the door. 45° left/right beyond a door: drawn as the generator's 45° ahead/behind.
  D.TABLE_II_BEYOND = [
    { range: [1, 3], result: 'parallel_passage', desc: 'Side door: parallel passage. Door ahead: 10\'×10\' room' },
    { range: [4, 8], result: 'passage_ahead', desc: 'Straight passage' },
    { range: [9, 9], result: 'passage_45_ahead', desc: 'Passage 45° left' },
    { range: [10, 10], result: 'passage_45_behind', desc: 'Passage 45° right' },
    { range: [11, 18], result: 'room', desc: 'Room (D-2a)' },
    { range: [19, 20], result: 'chamber', desc: 'Chamber (D-2b)' },
  ];
  const aheadBehind = (side) => () => (d(6) <= 3
    ? { result: side + '_45_ahead', desc: side[0].toUpperCase() + side.slice(1) + ' 45° ahead (d6 1-3)', angle: side === 'left' ? -45 : 45 }
    : { result: side + '_135', desc: side[0].toUpperCase() + side.slice(1) + ' 45° behind (d6 4-6)', angle: side === 'left' ? -135 : 135 });
  // D-21 Side passages
  D.TABLE_III = [
    { range: [1, 4], result: 'left_90', desc: 'Left 90°', angle: -90 },
    { range: [5, 8], result: 'right_90', desc: 'Right 90°', angle: 90 },
    { range: [9, 9], result: 'left_45_ahead', desc: 'Left 45°', angle: -45, choose: aheadBehind('left') },
    { range: [10, 10], result: 'right_45_ahead', desc: 'Right 45°', angle: 45, choose: aheadBehind('right') },
    { range: [11, 13], result: 't_intersection', desc: 'T intersection', angle: 0 },
    { range: [14, 15], result: 'y_intersection', desc: 'Y intersection', angle: 0 },
    { range: [16, 19], result: 'four_way', desc: 'Four-way intersection', angle: 0 },
    { range: [20, 20], result: 'x_intersection', desc: 'Five-way intersection', angle: 0 },
  ];
  // D-22 Passage width
  D.TABLE_III_A = [{ range: [1, 1], width: 5 }, { range: [2, 13], width: 10 }, { range: [14, 17], width: 20 }, { range: [18, 18], width: 30 }, { range: [19, 20], width: 0, special: true }];
  // D-23 Special passages. Stream, river and chasm: width by another roll on D-22 (re-rolled if special again).
  const plainWidth = () => { for (;;) { const r = d(20); if (r <= 1) return 5; if (r <= 13) return 10; if (r <= 17) return 20; if (r <= 18) return 30; } };
  const columns = (w) => () => { const c = d(100); const dbl = c <= 25; const gal = dbl && d(100) <= 10;
    return { width: w, desc: w + '\' wide' + (c <= 50 ? (dbl ? ', double row of columns' + (gal ? ' supporting a balcony or gallery' : '') : ', single row of columns') : '') }; };
  D.TABLE_III_B = [
    { range: [1, 7], width: 40, desc: '40\' wide', choose: columns(40) },
    { range: [8, 12], width: 50, desc: '50\' wide', choose: columns(50) },
    { range: [13, 15], width: 10, feature: 'stream', desc: 'Stream', choose: () => { const w = plainWidth(); return { width: w, desc: w + '\' passage bisected by a stream' + (d(100) <= 75 ? ', bridged' : '') }; } },
    { range: [16, 19], width: 20, feature: 'river', desc: 'River', choose: () => { const w = plainWidth(), b = d(100); return { width: w, desc: w + '\' passage bisected by a river' + (b <= 50 ? ', bridged' : b <= 75 ? ', with a boat' + (d(2) === 1 ? ' on this side' : ' on the far side') : '') }; } },
    { range: [20, 20], width: 20, feature: 'chasm', desc: 'Chasm', choose: () => { const w = plainWidth(), b = d(100); return { width: w, desc: w + '\' passage bisected by a chasm (100\' drop)' + (b <= 50 ? ', bridged' : b <= 75 ? ', narrow enough to jump at one spot' : '') }; } },
  ];
  // D-24 Turns
  D.TABLE_IV = [
    { range: [1, 9], result: 'left_90', desc: 'Left 90°', angle: -90 },
    { range: [10, 10], result: 'left_45_ahead', desc: 'Left 45°', angle: -45, choose: aheadBehind('left') },
    { range: [11, 19], result: 'right_90', desc: 'Right 90°', angle: 90 },
    { range: [20, 20], result: 'right_45_ahead', desc: 'Right 45°', angle: 45, choose: aheadBehind('right') },
  ];
  // D-2a Room size, D-2b Chamber size
  D.TABLE_V_ROOM = [
    { range: [1, 1], shape: 'square', w: 10, h: 10 }, { range: [2, 4], shape: 'square', w: 20, h: 20 }, { range: [5, 7], shape: 'square', w: 30, h: 30 },
    { range: [8, 10], shape: 'square', w: 40, h: 40 }, { range: [11, 11], shape: 'rect', w: 10, h: 20 }, { range: [12, 13], shape: 'rect', w: 20, h: 30 },
    { range: [14, 15], shape: 'rect', w: 20, h: 40 }, { range: [16, 18], shape: 'rect', w: 30, h: 40 }, { range: [19, 20], shape: 'unusual', w: 0, h: 0 },
  ];
  D.TABLE_V_CHAMBER = [
    { range: [1, 1], shape: 'rect', w: 10, h: 20 }, { range: [2, 4], shape: 'square', w: 20, h: 20 }, { range: [5, 6], shape: 'square', w: 30, h: 30 },
    { range: [7, 8], shape: 'square', w: 40, h: 40 }, { range: [9, 10], shape: 'rect', w: 20, h: 30 }, { range: [11, 13], shape: 'rect', w: 20, h: 40 },
    { range: [14, 15], shape: 'rect', w: 40, h: 50 }, { range: [16, 17], shape: 'rect', w: 40, h: 60 }, { range: [18, 20], shape: 'unusual', w: 0, h: 0 },
  ];
  // D-3 Special rooms or chambers ("Special" = GM's discretion: an odd shape, drawn as a standard room)
  D.TABLE_V_A = [
    { range: [1, 1], shape: 'cave', canvas: 'cave' }, { range: [2, 6], shape: 'circular', canvas: 'circle' }, { range: [7, 8], shape: 'hexagonal', canvas: 'hexagon' },
    { range: [9, 10], shape: 'octagonal', canvas: 'octagon' }, { range: [11, 12], shape: 'oval', canvas: 'ellipse' }, { range: [13, 14], shape: 'odd-shaped', canvas: 'rect' },
    { range: [15, 17], shape: 'trapezoidal', canvas: 'trapezoid' }, { range: [18, 20], shape: 'triangular', canvas: 'triangle' },
  ];
  // D-4 Approximate size of unusual rooms (16-20: roll again and add to 1,000; each further 16-20 adds another 1,000)
  D.TABLE_V_B = [{ range: [1, 3], sqft: 500 }, { range: [4, 6], sqft: 1000 }, { range: [7, 8], sqft: 1500 }, { range: [9, 10], sqft: 2500 },
    { range: [11, 12], sqft: 3250 }, { range: [13, 15], sqft: 4000 }, { range: [16, 20], sqft: 0, reroll: true }];
  // D-5 Number of exits (row 20: a room exit becomes a passage, a chamber exit a door)
  D.TABLE_V_C = [
    { range: [1, 4], smallExits: 1, largeExits: 2, threshold: 500 }, { range: [5, 7], smallExits: 2, largeExits: 3, threshold: 500 },
    { range: [8, 9], smallExits: 3, largeExits: 4, threshold: 500 }, { range: [10, 12], smallExits: 0, largeExits: 1, threshold: 1000, secretCheck: true },
    { range: [13, 15], smallExits: 0, largeExits: 1, threshold: 1500, secretCheck: true }, { range: [16, 19], exits: '1d4' },
    { range: [20, 20], exits: 1, note: 'A passage from a room, a door from a chamber' },
  ];
  // D-6 Exit location; D-7 Exit direction (chamber passages)
  D.TABLE_V_D = [{ range: [1, 4], result: 'left' }, { range: [5, 12], result: 'opposite' }, { range: [13, 16], result: 'right' }, { range: [17, 20], result: 'same' }];
  D.TABLE_V_E = [{ range: [1, 16], result: 'straight' }, { range: [17, 18], result: '45_left' }, { range: [19, 20], result: '45_right' }];
  // D-8 Chamber or room contents
  D.TABLE_V_F = [
    { range: [1, 7], result: 'empty', desc: 'Empty' }, { range: [8, 11], result: 'monster', desc: 'Monster' },
    { range: [12, 17], result: 'monster_treasure', desc: 'Monster and treasure' }, { range: [18, 18], result: 'special', desc: 'Stairs (D-13)' },
    { range: [19, 19], result: 'trick_trap', desc: 'Trick or trap (2.7.2)' }, { range: [20, 20], result: 'treasure', desc: 'Treasure (D-9 to D-12)' },
  ];
  // D-9 Treasure container; D-10 Treasure guards & wards; D-11 Treasure hidden by or in
  D.TABLE_V_H = [['Bags', 2], ['Sacks', 2], ['Coffers', 2], ['Chests', 2], ['Large chests', 2], ['Pottery jars', 2], ['Metal urns', 2], ['Stone containers', 2], ['Iron trunks', 2], ['None, loose', 2]]
    .reduce((a, [result, n]) => { const s = a.length ? a[a.length - 1].range[1] + 1 : 1; a.push({ range: [s, s + n - 1], result }); return a; }, []);
  const seq = (rows) => rows.reduce((a, [desc, n]) => { const s = a.length ? a[a.length - 1].range[1] + 1 : 1; a.push({ range: [s, s + n - 1], desc }); return a; }, []);
  D.TABLE_V_I = seq([['Blade scything across inside', 2], ['Contact poison on container', 2], ['Contact poison on treasure', 2], ['Gas released by opening container', 1],
    ['Explosive runes', 1], ['Poisoned needles in lock', 2], ['Poisoned needles in handles', 1], ['Poisonous insect or reptile living inside container', 1],
    ['Spears released from walls when container opened', 1], ['Spring darts firing from front of container', 1], ['Spring darts firing from top of container', 1],
    ['Spring darts firing up from inside bottom of container', 1], ['Stone block dropping in front of container', 1], ['Symbol', 1],
    ['Trapdoor opening in front of container', 1], ['Trapdoor opening 6\' in front of container', 1]]);
  D.TABLE_V_J = seq([['Behind a loose wall stone', 2], ['Illusion to change appearance or hide item', 2], ['Invisibility', 3], ['In a nearby secret room', 4],
    ['In an ordinary container in plain view', 1], ['Inside or under trash or dung heap', 1], ['Non-magically disguised', 1], ['Secret space under container', 1],
    ['Secret compartment in container', 2], ['Under a loose flooring stone', 3]]);
  // D-12 Treasure amount (d20; ×dungeon level except magic; guarded by a monster: roll twice, +1 to each roll)
  const TREASURE = [
    { range: [1, 5], kind: 'cp', dice: [2, 10, 100] }, { range: [6, 10], kind: 'sp', dice: [2, 10, 100] }, { range: [11, 13], kind: 'ep', dice: [2, 8, 100] },
    { range: [14, 15], kind: 'gp', dice: [1, 4, 100] }, { range: [16, 17], kind: 'pp', dice: [2, 10, 10] }, { range: [18, 18], kind: 'gems' },
    { range: [19, 19], kind: 'maybe_magic' }, { range: [20, 21], kind: 'magic' },
  ];
  // D-13 Stairs. 'plain' marks rows with no egress-door footnote (that was the DMG's); dead ends have no chute in OSRIC.
  D.TABLE_VI = [
    { range: [1, 5], desc: 'Down 1 level', levels: -1, special: 'plain' }, { range: [6, 6], desc: 'Down 2 levels', levels: -2, special: 'plain' },
    { range: [7, 7], desc: 'Down 3 levels', levels: -3, special: 'plain' }, { range: [8, 9], desc: 'Up 1 level', levels: 1, special: 'plain' },
    { range: [10, 10], desc: 'Up to a dead end', levels: 0, special: 'dead_end' }, { range: [11, 11], desc: 'Down to a dead end', levels: 0, special: 'dead_end' },
    { range: [12, 12], desc: 'Chimney up 1 level, passage continues', levels: 1, continues: true }, { range: [13, 13], desc: 'Chimney up 2 levels, passage continues', levels: 2, continues: true },
    { range: [14, 14], desc: 'Chimney down 2 levels, passage continues', levels: -2, continues: true }, { range: [15, 16], desc: 'Trap door down 1 level, passage continues', levels: -1, continues: true },
    { range: [17, 17], desc: 'Trap door down 2 levels, passage continues', levels: -2, continues: true }, { range: [18, 20], desc: 'Down 1 level into a chamber', levels: -1, special: 'up_down_chamber' },
  ];
  // D-14 Caves (pool / lake checks per the footnotes)
  D.TABLE_VIII = [
    { range: [1, 5], w: 40, h: 60, desc: 'Cave 40\'×60\'' }, { range: [6, 7], w: 50, h: 75, desc: 'Cave 50\'×75\'' },
    { range: [8, 9], w: 30, h: 30, desc: 'Double cave: 30\'×30\', 60\'×60\'', double: { w2: 60, h2: 60 } },
    { range: [10, 11], w: 30, h: 50, desc: 'Double cave: 30\'×50\', 80\'×100\'', double: { w2: 80, h2: 100 }, poolCheck: true },
    { range: [12, 14], w: 100, h: 125, desc: 'Cavern 100\'×125\'', poolCheck: true }, { range: [15, 16], w: 125, h: 150, desc: 'Cavern 125\'×150\'' },
    { range: [17, 18], w: 150, h: 200, desc: 'Cavern 150\'×200\'', poolCheck: true }, { range: [19, 20], w: 300, h: 400, desc: 'Cavern 300\'×400\'', lakeCheck: true },
  ];
  // D-15 Pools; D-16 Lakes; D-17 Magic pools
  D.TABLE_VIII_A = [{ range: [1, 12], result: 'none' }, { range: [13, 14], result: 'pool', desc: 'Pool' }, { range: [15, 16], result: 'pool_monster', desc: 'Pool, monster' },
    { range: [17, 19], result: 'pool_treasure', desc: 'Pool, monster, and treasure' }, { range: [20, 20], result: 'magic_pool', desc: 'Magic pool (D-17)' }];
  const LAKES = [{ range: [1, 12], result: 'none' }, { range: [13, 15], result: 'lake', desc: 'Lake' }, { range: [16, 17], result: 'lake_monster', desc: 'Lake, monster' },
    { range: [18, 19], result: 'lake_treasure', desc: 'Lake, monster and treasure' }, { range: [20, 20], result: 'enchanted', desc: 'Enchanted lake — a portal to a special area (lake, monster and treasure if no map is prepared)' }];
  // 2.7.2.1A Random trap generation (d100, two points each)
  const TRAPS = ['acid spray', 'bolt, crossbow', 'bridge, collapsing', 'bridge, illusory', 'caltrops drop from ceiling', 'ceiling block drops behind players',
    'ceiling blocks drop in front of and behind players', 'ceiling block drops in front of players', 'ceiling block drops on players', 'ceiling block seals players in room or area',
    'elevator room', 'elevator room, deactivates for 24 hours', 'elevator room, one way', 'falling door', 'flame jets', 'flooding room', 'gas, blinding', 'gas, fear',
    'gas, flammable', 'gas, sleep', 'gas, slowing', 'greased chute', 'lightning bolt', 'log trap, swinging', 'obscuring fog', 'oil-filled pit with dropping lit torch',
    'pit trap triggered by false door', 'pit with dropping ceiling block', 'pit with locking trap door', 'pit, 10\'', 'poisoned bolt, crossbow', 'poisoned caltrops',
    'poisoned spear, ballista', 'poisoned spike pit', 'portcullis drops behind players', 'portcullises drop in front of and behind players', 'portcullis drops in front of players',
    'rolling stone ball, height and width of corridor', 'scything blade, ankle-high', 'scything blade, neck-high', 'sliding room changes facing or location', 'spear, ballista',
    'spiked log trap', 'spiked pit', 'spring-loaded pile-driver disguised as a door', 'stairs fold flat into a sliding chute', 'stairs collapse', 'teleporter', 'trip wire', 'wire, neck high'];
  const TRICK_FEATURE = seq([['Altar', 3], ['Arch', 3], ['Ceiling', 4], ['Container', 3], ['Dome', 3], ['Door', 4], ['Fire', 3], ['Fireplace', 3], ['Force field', 4], ['Fountain', 3],
    ['Furnishing', 3], ['Idol', 4], ['Illusion', 3], ['Machine', 3], ['Mirror', 4], ['Monster', 3], ['Mosaic', 3], ['Painting', 4], ['Passage', 3], ['Pedestal', 3],
    ['Pillar/column', 4], ['Pit', 3], ['Pool', 3], ['Room', 4], ['Stairway', 3], ['Statue', 3], ['Tapestry', 4], ['Vegetation', 3], ['Wall', 3], ['Well', 4]]);
  const TRICK_EFFECT = ['Ages', 'Animated', 'Anti-magic', 'Appearing', 'Asks', 'Attacks', 'Changes class', 'Changes minds from one body to another', 'Changes gender', 'Collapsing',
    'Combination', 'Dances', 'Decreases charisma', 'Decreases constitution', 'Decreases dexterity', 'Decreases intelligence', 'Decreases strength', 'Decreases wisdom', 'Directs',
    'Disappearing', 'Disintegrates', 'Dispenses coins', 'Dispenses counterfeit coins', 'Dispenses counterfeit gems', 'Dispenses counterfeit jewellery', 'Dispenses counterfeit magic item',
    'Dispenses counterfeit map', 'Dispenses gems', 'Dispenses jewellery', 'Dispenses magic item', 'Dispenses map', 'Distorted depth', 'Distorted height', 'Distorted length',
    'Distorted width', 'Electric shock', 'Enlarges', 'Enrages', 'False', 'Flesh to stone', 'Foretells', 'Fruit', 'Gaseous', 'Geas', 'Gravity decreased', 'Gravity increased',
    'Greed inducing', 'Hovers', 'Increases charisma', 'Increases constitution', 'Increases dexterity', 'Increases intelligence', 'Increases strength', 'Increases wisdom',
    'Intelligent', 'Invisible', 'Laughs', 'Magnetic', 'Makes younger', 'Moves', 'Null gravity', 'One-way', 'Opposite alignment', 'Pivots', 'Plays games', 'Points', 'Poison',
    'Polymorphing', 'Random alignment', 'Randomly acts', 'Reduces', 'Repellent/repulses', 'Resists magic', 'Reverse gravity', 'Reverse wish fulfilment', 'Riddles', 'Rising',
    'Rolls', 'Shifting', 'Shoots', 'Sings', 'Sinking', 'Sliding', 'Sloping', 'Spinning', 'Steals', 'Suggests', 'Suspends animation', 'Symbiotic', 'Takes', 'Talks',
    'Talks in poetry and rhymes', 'Talks nonsense', 'Talks very intelligently', 'Talks, spell casting', 'Teleports', 'Unusual colour/texture/material', 'Variable gravity',
    'Wish fulfilment', 'Yells and screams'];

  // 2.7.3.1A Monster sub-table matrix: dungeon level (rows) → d20 bands for monster levels 1-10.
  const MATRIX = [
    [1, [[1, 15], [16, 19], [20, 20]]], [2, [[1, 12], [13, 16], [17, 18], [19, 20]]], [3, [[1, 11], [12, 15], [16, 18], [19, 19], [20, 20]]],
    [4, [[1, 5], [6, 10], [11, 16], [17, 18], [19, 19], [20, 20]]], [5, [[1, 4], [5, 6], [7, 12], [13, 16], [17, 18], [19, 19], [20, 20]]],
    [6, [[1, 2], [3, 4], [5, 6], [7, 10], [11, 15], [16, 18], [19, 19], [20, 20]]], [7, [[1, 1], [2, 3], [4, 5], [6, 9], [10, 14], [15, 16], [17, 18], [19, 19], [20, 20]]],
    [8, [[1, 1], [2, 2], [3, 4], [5, 6], [7, 9], [10, 13], [14, 16], [17, 18], [19, 19], [20, 20]]], [9, [[1, 1], [2, 2], [3, 3], [4, 5], [6, 8], [9, 11], [12, 14], [15, 17], [18, 19], [20, 20]]],
    [11, [null, [1, 1], [2, 2], [3, 3], [4, 5], [6, 8], [9, 11], [12, 16], [17, 18], [19, 20]]], [13, [null, null, [1, 1], [2, 2], [3, 3], [4, 5], [6, 9], [10, 15], [16, 17], [18, 20]]],
    [15, [null, null, null, [1, 1], [2, 2], [3, 4], [5, 8], [9, 14], [15, 16], [17, 20]]], [Infinity, [null, null, null, null, [1, 1], [2, 3], [4, 5], [6, 13], [14, 16], [17, 20]]],
  ];
  function monsterLevel(dl) {
    const row = MATRIX.find(([max]) => dl <= max)[1], r = d(20);
    for (let i = 0; i < row.length; i++) if (row[i] && r >= row[i][0] && r <= row[i][1]) return { level: i + 1, roll: r };
    return { level: 1, roll: r };
  }
  // 2.7.3.2A-J Monster level tables: [low, high, name, lair, wandering]. "(1-3) A, (4-6) B" splits are rolled on d6;
  // a dragon row rolls its level's dragon sub-table; "NPC Party" rolls 2.7.3.3.
  const L = (rows) => rows.map(([lo, hi, name, lair, wand]) => ({ range: [lo, hi], name, lair, wand }));
  const LEVELS = {
    1: L([[1, 2, 'Devil, Assagim', '1d10', '1d2'], [3, 4, 'Halfling', '3d6', '3d6'], [5, 7, 'NPC Party', '', ''], [8, 11, 'Larval Fiend', '1', '1'], [12, 15, 'Rat, Giant', '5d4', '1d6'],
      [16, 20, 'Vulchling', '1d4', '1d2'], [21, 25, 'Bat', '5d10', '1d10'], [26, 30, 'Goblin', '2d10', '1d6'], [31, 40, 'Men, Bandit', '2d4', '1d4'], [41, 50, 'Orc', '1d6+6', '1d6'],
      [51, 60, 'Frog, Giant', '1d2', '1'], [61, 70, 'Beetle, Giant Fire', '1d4', '1d2'], [71, 75, 'Kobold', '1d12+5', '2d6'], [76, 80, 'Dog, Wild', '1d4', '1d2'], [81, 85, 'Bat, Giant', '1d6', '1d2'],
      [86, 89, 'Skeleton', '1d4', '1d4'], [90, 93, 'Rot Grub', '5d4', ''], [94, 96, 'Vilstraak', '1d6', '1d2'], [97, 98, 'Gnome', '4d6', '1d6'], [99, 100, 'Men, Berserker', '1d6', '1d4']]),
    2: L([[1, 2, 'NPC Party', '', ''], [3, 4, 'Giant Ant, Worker', '1d10', '1d6'], [5, 7, 'Poltergeist', '1', '1'], [8, 11, 'Flind', '1d4+2', '1d4'], [12, 15, 'Toad, Giant', '1d4', '1d2'],
      [16, 20, 'Grimlock', '2d6+2', '1d6+1'], [21, 25, 'Hobgoblin', '2d8', '1d6'], [26, 30, 'Dakon', '1d10', '1d4'], [31, 40, 'Piercer', '3d6', ''], [41, 50, 'Troglodyte', '1d10', '1d4'],
      [51, 60, 'Badger, Giant', '1d2', '1d2'], [61, 65, 'Spider, Giant (big)', '1d10', '1d6'], [66, 70, 'Spider, Giant (bigger)', '1d8', '1d4'], [71, 75, 'Bugbear', '1d6', '1d3'],
      [76, 80, 'Gnoll', '1d6+4', '1d4'], [81, 85, 'Stirge', '1d10+5', '1d4'], [86, 89, 'Zombie', '1d6', '1d3'], [90, 93, 'Coffer Corpse', '1', '1'], [94, 96, 'Troll, Ice', '1d3', '1'],
      [97, 98, 'Centipede, giant (big)', '1d12', '1d4+1'], [99, 100, 'Dwarf', '4d4', '1d4+1']]),
    3: L([[1, 2, 'Ape, Carnivorous', '1d3', '1'], [3, 4, 'Centipede, Giant (biggest)', '1d2', '1'], [5, 7, 'Rust Monster', '1d2', '1'], [8, 11, 'Wolf, Dire', '1d4', '1d2'],
      [12, 15, 'Harpy', '1d6', '1d2'], [16, 20, 'Ghoul', '1d6', '1d2'], [21, 25, 'Lycanthrope, Wererat', '1d8', '1d2'], [26, 30, 'Frog, Giant', '1d8', '1d2'], [31, 35, 'Devil, Lemure', '2d6', '1d3'],
      [36, 40, 'NPC Party', '', ''], [41, 50, 'Lizard, Giant', '1d6', '1d2'], [51, 60, 'Ogre', '1d6', '1d2'], [61, 70, 'Carcass Creeper', '1d6', '1'], [71, 75, 'Beetle, Giant Boring', '1d6', '1d2'],
      [76, 80, 'Bugbear', '2d8', '1d4'], [81, 85, 'Wight', '1d4', '1'], [86, 89, 'Fungi, Violet', '1d4', ''], [90, 93, 'Dark Creeper', '1', '1'], [94, 96, 'Dragon', '1', '1'],
      [97, 98, 'Zombie, Monster', '1d3', '1'], [99, 100, 'Spider, Giant (bigger)', '1d6', '1d2']]),
    4: L([[1, 2, 'Yellowmusk Vine', '1', ''], [3, 4, 'Spider, Giant (biggest)', '1d4', '1'], [5, 7, 'Blink Dog', '1d4', '1d2'], [8, 11, 'Ghast', '1d3', '1'], [12, 15, 'Yellowmusk Vine Zombie', '1d2', '1'],
      [16, 20, 'Piercer', '3d6', ''], [21, 25, 'Cockatrice', '1d3', '1'], [26, 30, 'Snake, Giant Boa', '1', '1'], [31, 35, 'Demon, Dretch', '2d4', '1d2'], [36, 40, 'NPC Party', '', ''],
      [41, 50, 'Beetle, Giant Stag', '1d6', '1d2'], [51, 60, 'Lycanthrope, Werewolf', '1d6', '1d2'], [61, 70, 'Devil, Spiked', '2d4', '1d2'], [71, 75, 'Snake, Giant Cobra', '1', '1'],
      [76, 80, 'Gargoyle', '1d8', '1d2'], [81, 85, 'Dragon', '1d4', '1'], [86, 89, 'Shadow', '1d8', '1d2'], [90, 93, 'Lycanthrope, Wereboar', '1d4', '1'], [94, 96, 'Grey Ooze', '1d3', '1'],
      [97, 98, 'Hell Hound', '1d3', '1d2'], [99, 100, 'Crypt Thing', '1', '1']]),
    5: L([[1, 2, 'Djinn', '1', '1'], [3, 4, 'Caryatid Column', '1d4', ''], [5, 7, 'Medusa', '1d2', '1'], [8, 11, 'Mobat', '1d4', '1'], [12, 15, 'Tiger, Smilodon', '1', '1'],
      [16, 20, 'Minotaur', '1d8', '1d3'], [21, 25, 'Scorpion, Giant', '1d2', '1'], [26, 30, 'Snake, Giant Boa', '1', '1'], [31, 40, 'Demon, Shub', '1d4', '1d2'], [41, 50, 'Bear, Greater Cave', '1d2', '1'],
      [51, 60, 'NPC Party', '', ''], [61, 70, 'Devil, Manalishi (red)', '1d4', '1'], [71, 75, 'Dragon', '1d2', '1'], [76, 80, 'Spider, Phase', '1', '1'], [81, 85, 'Hydra, 5 or 6 heads', '1', '1'],
      [86, 89, 'Ogre Mage', '1d3', '1'], [90, 93, 'Lycanthrope, Werebear', '1d4', '1d2'], [94, 96, 'Caterwaul', '1', '1'], [97, 98, 'Hell Hound', '2d6', '1d3'], [99, 100, 'Snake, Giant Amphisbaena', '1', '1']]),
    6: L([[1, 2, 'Wraith', '1d6', '1'], [3, 4, 'Demon, Quasit', '1', '1'], [5, 7, 'Phase Cat', '1d4', '1d2'], [8, 11, 'Mummy', '1d4', '1d2'], [12, 15, 'Dragon', '1d2', '1'],
      [16, 20, 'Devil, Erinyes', '1d3', '1'], [21, 25, 'Troll', '1d3', '1'], [26, 30, 'Otyugh, Lesser', '1d2', '1'], [31, 35, 'Devil, Manalishi (1-2 black, 3-4 blue, 5-6 green, 7-8 white)', '1d3', '1'],
      [36, 40, 'NPC Party', '', ''], [41, 50, 'Giant, Hill', '1d2', '1'], [51, 60, 'Wight', '1d8', '1d2'], [61, 70, 'Sphinx (1-3 Gyno-, 4-6 Hieraco-)', '1', '1'], [71, 75, 'Wyvern', '1d3', '1'],
      [76, 80, 'Hydra, 7 or 8 heads', '1d2', '1'], [81, 85, 'Manticore', '1d4', '1'], [86, 89, 'Troll, Giant', '1d3', '1'], [90, 93, 'Lizard, Giant Monitor', '1d4', '1'], [94, 96, 'Hell Hound', '2d6', '1d3'],
      [97, 98, 'Banshee', '1', '1'], [99, 100, 'Spectral Troll', '1d2', '1']]),
    7: L([[1, 2, 'Golem (1-3 Clay, 4-6 Flesh)', '1', '1'], [3, 4, 'Giant, Ettin', '1d2', '1'], [5, 7, 'Chimera', '1d4', '1d2'], [8, 11, 'Spectre', '1d4', '1d2'], [12, 15, 'Basilisk', '1d2', '1'],
      [16, 20, 'Giant (1-3 Fire, 4-6 Stone)', '1d8', '1d2'], [21, 25, 'Demon, Babau', '1d3', '1'], [26, 30, 'Sphinx (1-3 Andro-, 4-6 Crio-)', '1', '1'], [31, 35, 'Lamia', '1', '1'], [36, 40, 'NPC Party', '', ''],
      [41, 50, 'Lizard, Giant (1-3 Fire, 4-6 Cave)', '1d2', '1'], [51, 55, 'Skeleton Warrior', '1', '1'], [56, 60, 'Shedu', '1d2', '1'], [61, 70, 'Will-o-the-wisp', '1', '1'], [71, 75, 'Naga, Spirit', '1d3', '1'],
      [76, 80, 'Devil (1-3 Bearded, 4-6 Bone)', '1d2', '1'], [81, 85, 'Hydra, 9 or 10 heads', '1', '1'], [86, 89, 'Dragon', '1', '1'], [90, 93, 'Cyclops', '1', '1'], [94, 96, 'Barghest', '1', '1'],
      [97, 98, 'Troll, Giant Two-headed', '1d3', '1'], [99, 100, 'Efreet', '1', '1']]),
    8: L([[1, 3, 'Naga, Guardian', '1d2', '1'], [4, 7, 'Golem, Stone', '1', '1'], [8, 11, 'Giant, Cloud', '1', '1'], [12, 15, 'Vampire', '1d2', '1'], [16, 20, 'Devil, Ice', '1', '1'],
      [21, 25, 'Devil, Barbed', '1d2', '1'], [26, 30, 'Otyugh, Lesser', '1d2', '1'], [31, 40, 'Demon, Class A', '1d3', '1'], [41, 50, 'NPC Party', '', ''], [51, 60, 'Demon, Ekivu', '1d4', '1'],
      [61, 70, 'Hydra, 11 or 12 heads', '1', '1'], [71, 80, 'Elemental (1-2 Earth, 3-4 Air, 5-6 Fire, 7-8 Water)', '1', '1'], [81, 89, 'Dragon', '1', '1'], [90, 93, 'Lammasu', '1d4', '1'], [94, 100, 'Ghost', '1', '1']]),
    9: L([[1, 7, 'Trapper', '1', '1'], [8, 11, 'Devil, Pit Fiend', '1', '1'], [12, 25, 'Otyugh, Greater', '1', '1'], [26, 40, 'NPC Party', '', ''], [41, 55, 'Demon, Class B', '1d3', '1'],
      [56, 70, 'Hydra, 12 heads', '1', '1'], [71, 80, 'Dragon', '1d2', '1'], [81, 89, 'Purple Worm', '1d2', '1'], [90, 93, 'Aluu-demon', '1', '1'], [94, 96, 'Roper', '1d4', '1'], [97, 100, 'Golem, Iron', '1', '1']]),
    10: L([[1, 7, 'Demon, Class E', '1d3', '1'], [8, 11, 'Giant, Storm', '1', '1'], [12, 15, 'Otyugh, Greater', '1', '1'], [16, 20, 'NPC Party', '', ''], [21, 30, 'Demon, Class C', '1d3', '1'],
      [31, 40, 'Elemental, Earth', '1', '1'], [41, 50, 'Elemental, Air', '1', '1'], [51, 60, 'Elemental, Fire', '1', '1'], [61, 70, 'Elemental, Water', '1', '1'], [71, 80, 'Demon, Class D', '1d3', '1'],
      [81, 89, 'Dragon', '2', '1'], [90, 95, 'Demon, Class F', '1d3', '1'], [96, 100, 'Lich', '1', '1']]),
  };
  // Dragon sub-tables (levels 3-10): [low, high, colour, age, hp per HD]
  const DR = (rows) => rows.map(([lo, hi, colour, age, hp]) => ({ range: [lo, hi], colour, age, hp }));
  const DRAGONS = {
    3: DR([[1, 30, 'Black', 'Very young', '1'], [31, 60, 'Brass', 'Very young', '1'], [61, 100, 'White', 'Very young', '1']]),
    4: DR([[1, 10, 'Black', 'Young/Sub-adult', '2/3'], [11, 20, 'Blue', 'Very young/Young', '1/2'], [21, 30, 'Brass', 'Young/Sub-adult', '2/3'], [31, 35, 'Bronze', 'Very young/Young', '1/2'],
      [36, 50, 'Copper', 'Very young/Young', '1/2'], [51, 55, 'Gold', 'Very young/Young', '1/2'], [56, 70, 'Green', 'Very young/Young', '1/2'], [71, 80, 'Red', 'Very young/Young', '1/2'],
      [81, 85, 'Silver', 'Very young/Young', '1/2'], [86, 100, 'White', 'Young/Sub-adult', '2/3']]),
    5: DR([[1, 8, 'Black', 'Young adult/Adult', '4/5'], [9, 18, 'Blue', 'Sub-adult/Young adult', '3/4'], [19, 30, 'Brass', 'Young adult/Adult', '4/5'], [31, 35, 'Bronze', 'Sub-adult/Young adult', '3/4'],
      [36, 50, 'Copper', 'Sub-adult/Young adult', '3/4'], [51, 55, 'Gold', 'Sub-adult/Young adult', '3/4'], [56, 70, 'Green', 'Sub-adult/Young adult', '3/4'], [71, 80, 'Red', 'Sub-adult/Young adult', '3/4'],
      [81, 87, 'Silver', 'Sub-adult/Young adult', '3/4'], [88, 100, 'White', 'Young adult/Adult', '4/5']]),
    6: DR([[1, 10, 'Black', 'Old', '6'], [11, 20, 'Blue', 'Adult', '5'], [21, 30, 'Brass', 'Old', '6'], [31, 35, 'Bronze', 'Adult', '5'], [36, 50, 'Copper', 'Adult', '5'], [51, 55, 'Gold', 'Adult', '5'],
      [56, 70, 'Green', 'Adult', '5'], [71, 80, 'Red', 'Adult', '5'], [81, 85, 'Silver', 'Adult', '5'], [86, 100, 'White', 'Old', '6']]),
    7: DR([[1, 10, 'Black', 'Very old', '7'], [11, 20, 'Blue', 'Old', '6'], [21, 30, 'Brass', 'Very old', '7'], [31, 35, 'Bronze', 'Old', '6'], [36, 50, 'Copper', 'Old', '6'], [51, 55, 'Gold', 'Old', '6'],
      [56, 70, 'Green', 'Old', '6'], [71, 80, 'Red', 'Old', '6'], [81, 85, 'Silver', 'Old', '6'], [86, 100, 'White', 'Very old', '7']]),
    8: DR([[1, 12, 'Black', 'Ancient', '8'], [13, 25, 'Blue', 'Very old', '7'], [26, 30, 'Brass', 'Ancient', '8'], [31, 35, 'Bronze', 'Very old', '7'], [36, 45, 'Copper', 'Very old', '7'],
      [46, 50, 'Gold', 'Very old', '7'], [51, 60, 'Green', 'Very old', '7'], [61, 80, 'Red', 'Very old', '7'], [81, 85, 'Silver', 'Very old', '7'], [86, 100, 'White', 'Ancient', '8']]),
    9: DR([[1, 12, '2× Black', 'Ancient+Old', '8+6'], [13, 25, 'Blue', 'Ancient', '8'], [26, 30, '2× Brass', 'Ancient+Old', '8+6'], [31, 35, 'Bronze', 'Ancient', '8'], [36, 45, 'Copper', 'Ancient', '8'],
      [46, 50, 'Gold', 'Ancient', '8'], [51, 60, 'Green', 'Ancient', '8'], [61, 80, 'Red', 'Ancient', '8'], [81, 85, 'Silver', 'Ancient', '8'], [86, 100, '2× White', 'Ancient+Very old', '8+7']]),
    10: DR([[1, 20, 'Blue', 'Ancient+Very old', '8+7'], [21, 25, 'Bronze', 'Ancient+Very old', '8+7'], [26, 35, 'Copper', 'Ancient+Very old', '8+7'], [36, 40, 'Gold', 'Ancient+Old', '8+6'],
      [41, 60, 'Green', 'Ancient+Very old', '8+7'], [61, 95, 'Red', 'Ancient+Old', '8+6'], [96, 100, 'Silver', 'Ancient+Old', '8+6']]),
  };
  // 2.7.3.3 NPC parties: 1d4+1 characters (Table 2.7.3.3A, with per-party maximums), henchmen to make 9.
  const NPC_CLASSES = [[1, 16, 'Cleric', 3], [17, 20, 'Druid', 2], [21, 50, 'Fighter', 5], [51, 53, 'Paladin', 2], [54, 57, 'Ranger', 2], [58, 75, 'Magic-user', 3],
    [76, 80, 'Illusionist', 1], [81, 98, 'Thief', 4], [99, 100, 'Assassin', 2]];
  const NPC_ANCESTRY = [[1, 25, 'Dwarf', 15], [26, 50, 'Elf', 80], [51, 65, 'Gnome', 25], [66, 75, 'Half-elf', 80], [76, 85, 'Halfling', 15], [86, 100, 'Half-orc', 50]];

  window.OSRIC_DUNGEON = { TREASURE, LAKES, TRAPS, TRICK_FEATURE, TRICK_EFFECT, MATRIX, monsterLevel, LEVELS, DRAGONS, NPC_CLASSES, NPC_ANCESTRY };
})();
