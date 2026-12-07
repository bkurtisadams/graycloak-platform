// dungeon-data.js v1.0.1 - 2026-07-21 (mammoth cavern size ranges per RAW)

const DMG_DUNGEON = {};

// ---- COLORS for canvas rendering ----
DMG_DUNGEON.COLORS = {
  room:       "#6a6a80",
  chamber:    "#7a7060",
  passage:    "#4a4a5a",
  door:       "#b08040",
  secretDoor: "#807060",
  stairs:     "#609060",
  trap:       "#a03030",
  pool:       "#3a5a8a",
  cave:       "#5a5040",
  grid:       "#2a2a3a",
  gridMajor:  "#3a3a4a",
  wall:       "#888888"
};

// ---- TABLE I: PERIODIC CHECK (d20) ----
DMG_DUNGEON.TABLE_I = [
  { range:[1,2],   result:"continue",   desc:"Continue straight — check again in 60'", recheck:60 },
  { range:[3,5],   result:"door",        desc:"Door (TABLE II)", recheck:0 },
  { range:[6,10],  result:"side_passage", desc:"Side Passage (TABLE III) — check again in 30'", recheck:30 },
  { range:[11,13], result:"turn",        desc:"Passage Turns (TABLE IV) — check again in 30'", recheck:30 },
  { range:[14,16], result:"chamber",     desc:"Chamber (TABLE V) — check 30' after leaving", recheck:30 },
  { range:[17,17], result:"stairs",      desc:"Stairs (TABLE VI)", recheck:0 },
  { range:[18,18], result:"dead_end",    desc:"Dead End", recheck:0 },
  { range:[19,19], result:"trick_trap",  desc:"Trick/Trap (TABLE VII) — check again in 30'", recheck:30 },
  { range:[20,20], result:"wandering_monster", desc:"Wandering Monster — check again immediately", recheck:0 }
];

// ---- TABLE II: DOORS (d20) ----
DMG_DUNGEON.TABLE_II_LOCATION = [
  { range:[1,6],   result:"left" },
  { range:[7,12],  result:"right" },
  { range:[13,20], result:"ahead" }
];

DMG_DUNGEON.TABLE_II_BEYOND = [
  { range:[1,4],   result:"parallel_passage", desc:"Parallel passage (or 10'×10' room if ahead)" },
  { range:[5,8],   result:"passage_ahead",    desc:"Passage straight ahead" },
  { range:[9,9],   result:"passage_45_ahead", desc:"Passage 45° ahead/behind" },
  { range:[10,10], result:"passage_45_behind",desc:"Passage 45° behind/ahead" },
  { range:[11,18], result:"room",             desc:"Room (TABLE V)" },
  { range:[19,20], result:"chamber",          desc:"Chamber (TABLE V)" }
];

// ---- TABLE III: SIDE PASSAGES (d20) ----
DMG_DUNGEON.TABLE_III = [
  { range:[1,2],   result:"left_90",       desc:"Left 90°",           angle:-90 },
  { range:[3,4],   result:"right_90",      desc:"Right 90°",          angle:90 },
  { range:[5,5],   result:"left_45_ahead", desc:"Left 45° ahead",     angle:-45 },
  { range:[6,6],   result:"right_45_ahead",desc:"Right 45° ahead",    angle:45 },
  { range:[7,7],   result:"left_135",      desc:"Left 45° behind",    angle:-135 },
  { range:[8,8],   result:"right_135",     desc:"Right 45° behind",   angle:135 },
  { range:[9,9],   result:"left_curve",    desc:"Left curve 45° ahead",  angle:-45 },
  { range:[10,10], result:"right_curve",   desc:"Right curve 45° ahead", angle:45 },
  { range:[11,13], result:"t_intersection",desc:"Passage T's",        angle:0 },
  { range:[14,15], result:"y_intersection",desc:"Passage Y's",        angle:0 },
  { range:[16,19], result:"four_way",      desc:"Four-way intersection", angle:0 },
  { range:[20,20], result:"x_intersection",desc:"Passage X's",        angle:0 }
];

// ---- TABLE III.A: PASSAGE WIDTH (d20) ----
DMG_DUNGEON.TABLE_III_A = [
  { range:[1,12],  width:10 },
  { range:[13,16], width:20 },
  { range:[17,17], width:30 },
  { range:[18,18], width:5 },
  { range:[19,20], width:0, special:true }
];

// ---- TABLE III.B: SPECIAL PASSAGE (d20) ----
DMG_DUNGEON.TABLE_III_B = [
  { range:[1,4],   width:40, desc:"40', columns down center" },
  { range:[5,7],   width:40, desc:"40', double row of columns" },
  { range:[8,10],  width:50, desc:"50', double row of columns" },
  { range:[11,12], width:50, desc:"50', columns support 10' upper galleries" },
  { range:[13,15], width:10, desc:"10' stream bisecting passage", feature:"stream" },
  { range:[16,17], width:20, desc:"20' river bisecting passage", feature:"river" },
  { range:[18,18], width:40, desc:"40' river bisecting passage", feature:"river" },
  { range:[19,19], width:60, desc:"60' river bisecting passage", feature:"river" },
  { range:[20,20], width:20, desc:"20' chasm bisecting passage", feature:"chasm" }
];

// ---- TABLE IV: TURNS (d20) ----
DMG_DUNGEON.TABLE_IV = [
  { range:[1,8],   result:"left_90",       desc:"Left 90°",           angle:-90 },
  { range:[9,9],   result:"left_45_ahead", desc:"Left 45° ahead",     angle:-45 },
  { range:[10,10], result:"left_135",      desc:"Left 45° behind",    angle:-135 },
  { range:[11,18], result:"right_90",      desc:"Right 90°",          angle:90 },
  { range:[19,19], result:"right_45_ahead",desc:"Right 45° ahead",    angle:45 },
  { range:[20,20], result:"right_135",     desc:"Right 45° behind",   angle:135 }
];

// ---- TABLE V: CHAMBERS AND ROOMS (d20) ----
DMG_DUNGEON.TABLE_V_CHAMBER = [
  { range:[1,2],   shape:"square",  w:20, h:20 },
  { range:[3,4],   shape:"square",  w:20, h:20 },
  { range:[5,6],   shape:"square",  w:30, h:30 },
  { range:[7,8],   shape:"square",  w:40, h:40 },
  { range:[9,10],  shape:"rect",    w:20, h:30 },
  { range:[11,13], shape:"rect",    w:20, h:30 },
  { range:[14,15], shape:"rect",    w:30, h:50 },
  { range:[16,17], shape:"rect",    w:40, h:60 },
  { range:[18,20], shape:"unusual", w:0,  h:0 }
];

DMG_DUNGEON.TABLE_V_ROOM = [
  { range:[1,2],   shape:"square",  w:10, h:10 },
  { range:[3,4],   shape:"square",  w:20, h:20 },
  { range:[5,6],   shape:"square",  w:30, h:30 },
  { range:[7,8],   shape:"square",  w:40, h:40 },
  { range:[9,10],  shape:"rect",    w:10, h:20 },
  { range:[11,13], shape:"rect",    w:20, h:30 },
  { range:[14,15], shape:"rect",    w:20, h:40 },
  { range:[16,17], shape:"rect",    w:30, h:40 },
  { range:[18,20], shape:"unusual", w:0,  h:0 }
];

// ---- TABLE V.A: UNUSUAL SHAPE (d20) ----
DMG_DUNGEON.TABLE_V_A = [
  { range:[1,5],   shape:"circular",    canvas:"circle" },
  { range:[6,8],   shape:"triangular",  canvas:"triangle" },
  { range:[9,11],  shape:"trapezoidal", canvas:"trapezoid" },
  { range:[12,13], shape:"odd-shaped",  canvas:"rect" },
  { range:[14,15], shape:"oval",        canvas:"ellipse" },
  { range:[16,17], shape:"hexagonal",   canvas:"hexagon" },
  { range:[18,19], shape:"octagonal",   canvas:"octagon" },
  { range:[20,20], shape:"cave",        canvas:"cave" }
];

// ---- TABLE V.B: UNUSUAL SIZE (d20) ----
DMG_DUNGEON.TABLE_V_B = [
  { range:[1,3],   sqft:500 },
  { range:[4,6],   sqft:900 },
  { range:[7,8],   sqft:1300 },
  { range:[9,10],  sqft:2000 },
  { range:[11,12], sqft:2700 },
  { range:[13,14], sqft:3400 },
  { range:[15,20], sqft:0, reroll:true }
];

// ---- TABLE V.C: NUMBER OF EXITS (d20) ----
// DMG: exits depend on die roll AND room area (sq.ft.)
// Rows 1-9: small = up to 600 sq.ft., large = over 600 sq.ft.
// Rows 10-12: small = up to 1200 sq.ft., large = over 1200 sq.ft.
// Rows 13-15: small = up to 1600 sq.ft., large = over 1600 sq.ft.
DMG_DUNGEON.TABLE_V_C = [
  { range:[1,3],   smallExits:1, largeExits:2, threshold:600 },
  { range:[4,6],   smallExits:2, largeExits:3, threshold:600 },
  { range:[7,9],   smallExits:3, largeExits:4, threshold:600 },
  { range:[10,12], smallExits:0, largeExits:1, threshold:1200, secretCheck:true },
  { range:[13,15], smallExits:0, largeExits:1, threshold:1600, secretCheck:true },
  { range:[16,18], exits:"1d4" },
  { range:[19,20], exits:1, note:"Door in chamber, passage in room" }
];

// ---- TABLE V.D: EXIT LOCATION (d20) ----
DMG_DUNGEON.TABLE_V_D = [
  { range:[1,7],   result:"opposite" },
  { range:[8,12],  result:"left" },
  { range:[13,17], result:"right" },
  { range:[18,20], result:"same" }
];

// ---- TABLE V.E: EXIT DIRECTION (d20) ----
DMG_DUNGEON.TABLE_V_E = [
  { range:[1,16],  result:"straight" },
  { range:[17,18], result:"45_left" },
  { range:[19,20], result:"45_right" }
];

// ---- TABLE V.F: CHAMBER/ROOM CONTENTS (d20) ----
DMG_DUNGEON.TABLE_V_F = [
  { range:[1,12],  result:"empty",    desc:"Empty" },
  { range:[13,14], result:"monster",  desc:"Monster only" },
  { range:[15,17], result:"monster_treasure", desc:"Monster and treasure" },
  { range:[18,18], result:"special",  desc:"Special or stairs" },
  { range:[19,19], result:"trick_trap", desc:"Trick/Trap (TABLE VII)" },
  { range:[20,20], result:"treasure", desc:"Treasure (TABLE V.G)" }
];

// ---- TABLE V.G: TREASURE (d%) ----
DMG_DUNGEON.TABLE_V_G = [
  { range:[1,25],   result:"copper",    desc:"{level}000 cp" },
  { range:[26,50],  result:"silver",    desc:"{level}000 sp" },
  { range:[51,65],  result:"electrum",  desc:"{level}×750 ep" },
  { range:[66,80],  result:"gold",      desc:"{level}×250 gp" },
  { range:[81,90],  result:"platinum",  desc:"{level}×100 pp" },
  { range:[91,94],  result:"gems",      desc:"1-4 gems/level" },
  { range:[95,97],  result:"jewelry",   desc:"1 jewelry/level" },
  { range:[98,100], result:"magic",     desc:"Magic item" }
];

// ---- TABLE V.H: TREASURE CONTAINER (d20) ----
DMG_DUNGEON.TABLE_V_H = [
  { range:[1,2],   result:"Bags" },
  { range:[3,4],   result:"Sacks" },
  { range:[5,6],   result:"Small Coffers" },
  { range:[7,8],   result:"Chests" },
  { range:[9,10],  result:"Huge Chests" },
  { range:[11,12], result:"Pottery Jars" },
  { range:[13,14], result:"Metal Urns" },
  { range:[15,16], result:"Stone Containers" },
  { range:[17,18], result:"Iron Trunks" },
  { range:[19,20], result:"Loose" }
];

// ---- TABLE V.I: TREASURE GUARDED BY (d20) ----
DMG_DUNGEON.TABLE_V_I = [
  { range:[1,2],   desc:"Contact poison on container" },
  { range:[3,4],   desc:"Contact poison on treasure" },
  { range:[5,6],   desc:"Poisoned needles in lock" },
  { range:[7,7],   desc:"Poisoned needles in handles" },
  { range:[8,8],   desc:"Spring darts from front" },
  { range:[9,9],   desc:"Spring darts from top" },
  { range:[10,10], desc:"Spring darts from inside bottom" },
  { range:[11,12], desc:"Blade scything across inside" },
  { range:[13,13], desc:"Poisonous insects/reptiles inside" },
  { range:[14,14], desc:"Gas released by opening" },
  { range:[15,15], desc:"Trapdoor in front of container" },
  { range:[16,16], desc:"Trapdoor 6' in front" },
  { range:[17,17], desc:"Stone block drops in front" },
  { range:[18,18], desc:"Spears from walls on open" },
  { range:[19,19], desc:"Explosive runes" },
  { range:[20,20], desc:"Symbol" }
];

// ---- TABLE V.J: TREASURE HIDDEN BY (d20) ----
DMG_DUNGEON.TABLE_V_J = [
  { range:[1,3],   desc:"Invisibility" },
  { range:[4,5],   desc:"Illusion" },
  { range:[6,6],   desc:"Secret space under container" },
  { range:[7,8],   desc:"Secret compartment in container" },
  { range:[9,9],   desc:"Inside ordinary item in plain view" },
  { range:[10,10], desc:"Disguised as something else" },
  { range:[11,11], desc:"Under trash/dung heap" },
  { range:[12,13], desc:"Under loose floor stone" },
  { range:[14,15], desc:"Behind loose wall stone" },
  { range:[16,20], desc:"In a secret room nearby" }
];

// ---- TABLE VI: STAIRS (d20) ----
DMG_DUNGEON.TABLE_VI = [
  { range:[1,5],   desc:"Down 1 level",      levels:-1 },
  { range:[6,6],   desc:"Down 2 levels",     levels:-2 },
  { range:[7,7],   desc:"Down 3 levels",     levels:-3 },
  { range:[8,8],   desc:"Up 1 level",        levels:1 },
  { range:[9,9],   desc:"Up dead end (1/6 chute down 2)", levels:0, special:"up_dead" },
  { range:[10,10], desc:"Down dead end (1/6 chute down 1)", levels:0, special:"down_dead" },
  { range:[11,11], desc:"Chimney up 1 level, passage continues", levels:1, continues:true },
  { range:[12,12], desc:"Chimney up 2 levels, passage continues", levels:2, continues:true },
  { range:[13,13], desc:"Chimney down 2 levels, passage continues", levels:-2, continues:true },
  { range:[14,16], desc:"Trap door down 1 level, passage continues", levels:-1, continues:true },
  { range:[17,17], desc:"Trap door down 2 levels, passage continues", levels:-2, continues:true },
  { range:[18,20], desc:"Up 1 then down 2 (net -1), chamber at end", levels:-1, special:"up_down_chamber" }
];

// ---- TABLE VII: TRICK/TRAP (d20) ----
DMG_DUNGEON.TABLE_VII = [
  { range:[1,5],   result:"secret_door",    desc:"Secret Door (TABLE II)" },
  { range:[6,7],   result:"pit_10",         desc:"Pit, 10' deep, 3-in-6 to fall in" },
  { range:[8,8],   result:"pit_10_spikes",  desc:"Pit, 10' deep with spikes, 3-in-6 to fall in" },
  { range:[9,9],   result:"elevator_1",     desc:"20'×20' elevator room, descends 1 level (30 turns)" },
  { range:[10,10], result:"elevator_2",     desc:"As above, descends 2 levels" },
  { range:[11,11], result:"elevator_multi", desc:"Elevator descends 2-5 levels" },
  { range:[12,12], result:"wall_block",     desc:"Wall slides across, blocks passage 40-60 turns" },
  { range:[13,13], result:"oil_fire",       desc:"Oil + flaming cinder (2-12 hp, save for 1-3)" },
  { range:[14,14], result:"pit_crush",      desc:"Pit 10', walls crush in 2-5 rounds" },
  { range:[15,15], result:"arrow_trap",     desc:"Arrow trap, 1-3 arrows (1/20 poisoned)" },
  { range:[16,16], result:"spear_trap",     desc:"Spear trap, 1-3 spears (1/20 poisoned)" },
  { range:[17,17], result:"gas",            desc:"Gas, covers 60' (TABLE VII.A)" },
  { range:[18,18], result:"falling_object", desc:"Door/stone falls (1-10 or 2-20 hp)" },
  { range:[19,19], result:"illusion",       desc:"Illusory wall: pit (1-6), chute (7-10), or chamber (11-20)" },
  { range:[20,20], result:"chute",          desc:"Chute down 1 level (cannot ascend)" }
];

// ---- TABLE VII.A: GAS (d20) ----
DMG_DUNGEON.TABLE_VII_A = [
  { range:[1,7],   desc:"Obscures vision" },
  { range:[8,9],   desc:"Blinds 1-6 turns" },
  { range:[10,12], desc:"Fear — run back 120' (save vs magic)" },
  { range:[13,13], desc:"Sleep 2-12 turns (as sleep spell)" },
  { range:[14,18], desc:"Strength +1-6 for fighters, 1-10 hours" },
  { range:[19,19], desc:"Sickness — return to surface" },
  { range:[20,20], desc:"Poison — save or die" }
];

// ---- TABLE VIII: CAVES AND CAVERNS (d20) ----
DMG_DUNGEON.TABLE_VIII = [
  { range:[1,5],   w:40,  h:60,  desc:"Cave 40'×60'" },
  { range:[6,7],   w:50,  h:75,  desc:"Cave 50'×75'" },
  { range:[8,9],   w:20,  h:30,  desc:"Double cave: 20'×30' + 60'×60'", double:{ w2:60, h2:60 } },
  { range:[10,11], w:35,  h:50,  desc:"Double cave: 35'×50' + 80'×90'", double:{ w2:80, h2:90 }, poolCheck:true },
  { range:[12,14], w:95,  h:125, desc:"Cavern 95'×125'", poolCheck:true },
  { range:[15,16], w:120, h:150, desc:"Cavern 120'×150'" },
  { range:[17,18], w:150, h:200, desc:"Cavern 150'×200'", poolCheck:true },
  { range:[19,20], w:275, h:375, desc:"Mammoth cavern 250'-300'×350'-400'", lakeCheck:true,
    wMin:250, wMax:300, hMin:350, hMax:400 }
];

// ---- TABLE VIII.A: POOLS (d20) ----
DMG_DUNGEON.TABLE_VIII_A = [
  { range:[1,8],   result:"none" },
  { range:[9,10],  result:"pool",          desc:"Pool, no monster" },
  { range:[11,12], result:"pool_monster",  desc:"Pool with monster" },
  { range:[13,18], result:"pool_treasure", desc:"Pool with monster & treasure" },
  { range:[19,20], result:"magic_pool",    desc:"Magical pool (TABLE VIII.C)" }
];

// ---- TABLE VIII.C: MAGIC POOLS (d20) ----
DMG_DUNGEON.TABLE_VIII_C = [
  { range:[1,8],   desc:"Turns gold to platinum (1-11) or lead (12-20), one time" },
  { range:[9,15],  desc:"Adds (1-3) or subtracts (4-6) 1-3 pts from random ability, one time" },
  { range:[16,17], desc:"Talking pool grants 1 wish to matching alignment, damages others 1-20 hp" },
  { range:[18,20], desc:"Transporter: surface (1-7), elsewhere on level (8-12), down 1 (13-16), 100 miles away (17-20)" }
];

// ---- APPENDIX B: RANDOM WILDERNESS TERRAIN ----
// Matrix: row = current terrain, col index = d20 result → new terrain
// Terrains indexed: 0=Plain, 1=Scrub, 2=Forest, 3=Rough, 4=Desert, 5=Hills, 6=Mountains, 7=Marsh
DMG_DUNGEON.TERRAIN_NAMES = ["Plain","Scrub","Forest","Rough","Desert","Hills","Mountains","Marsh","Shallow Water","Deep Water","Depression"];

DMG_DUNGEON.TERRAIN_COLORS = {
  0: "#a8b860",  // Plain
  1: "#8a9840",  // Scrub
  2: "#2a6828",  // Forest
  3: "#8a7050",  // Rough
  4: "#d0c070",  // Desert
  5: "#907848",  // Hills
  6: "#686868",  // Mountains
  7: "#4a7868",  // Marsh
  8: "#5090c0",  // Shallow Water (lighter blue)
  9: "#203868",  // Deep Water (dark blue)
  10: "#604830"  // Depression
};

// Climate zones for subtype filtering
DMG_DUNGEON.CLIMATES = ["Arctic","Subarctic","Temperate","Subtropical","Tropical"];

// Subtypes keyed by terrain index → climate → array
DMG_DUNGEON.TERRAIN_SUBTYPES_BY_CLIMATE = {
  // 0 = Plain
  0: {
    Arctic:      ["tundra","ice flat"],
    Subarctic:   ["tundra","steppe","heath","moor"],
    Temperate:   ["prairie","meadow","downs","heath","moor"],
    Subtropical: ["savanna","steppe","prairie","downs"],
    Tropical:    ["savanna","veldt","grassland"]
  },
  // 1 = Scrub
  1: {
    Arctic:      ["lichen fields","scrub"],
    Subarctic:   ["brush","scrub","thickets"],
    Temperate:   ["brush","thickets","brackens","hedgerows"],
    Subtropical: ["bush","thickets","veldt","chaparral"],
    Tropical:    ["bush","veldt","scrubland"]
  },
  // 2 = Forest
  2: {
    Arctic:      ["sparse taiga","krummholz"],
    Subarctic:   ["taiga","boreal forest","conifer woods"],
    Temperate:   ["woods","groves","copses","deciduous forest"],
    Subtropical: ["woods","groves","live oak forest","pine forest"],
    Tropical:    ["jungle","rain forest","cloud forest"]
  },
  // 3 = Rough
  3: {
    Arctic:      ["frost shatter","rocky waste"],
    Subarctic:   ["rocky terrain","badlands"],
    Temperate:   ["badlands","broken ground","rocky terrain"],
    Subtropical: ["badlands","broken ground","arroyos"],
    Tropical:    ["badlands","broken ground","karst"]
  },
  // 4 = Desert
  4: {
    Arctic:      ["snowfield","ice waste","frozen waste"],
    Subarctic:   ["snowfield","frozen waste","barren steppe"],
    Temperate:   ["barrens","waste","salt flat","dust bowl"],
    Subtropical: ["sand desert","salt flat","waste","hardpan"],
    Tropical:    ["sand desert","waste","salt flat","hardpan"]
  },
  // 5 = Hills
  5: {
    Arctic:      ["frozen ridges","ice ridges"],
    Subarctic:   ["ridges","barren hills","bluffs"],
    Temperate:   ["rolling hills","ridges","bluffs","downs"],
    Subtropical: ["ridges","bluffs","dunes","scrub hills"],
    Tropical:    ["ridges","jungle hills","dunes"]
  },
  // 6 = Mountains
  6: {
    Arctic:      ["glacier","ice peaks","frozen peaks"],
    Subarctic:   ["glacier","tors","peaks","alpine"],
    Temperate:   ["peaks","tors","alpine","crags"],
    Subtropical: ["mesas","peaks","tors","crags"],
    Tropical:    ["volcanic peaks","mesas","cloud peaks"]
  },
  // 7 = Marsh
  7: {
    Arctic:      ["frozen bog","permafrost marsh"],
    Subarctic:   ["bog","mire","fen","muskeg"],
    Temperate:   ["fen","bog","marsh","swamp","mire"],
    Subtropical: ["swamp","bayou","slough","quagmire","morass"],
    Tropical:    ["mangrove swamp","swamp","morass","quagmire"]
  },
  // 8 = Shallow Water
  8: {
    Arctic:      ["frozen shallows","ice-covered bay","pack ice"],
    Subarctic:   ["cold shallows","fjord","glacial bay"],
    Temperate:   ["coastal shallows","bay","inlet","sound","lake shallows"],
    Subtropical: ["coastal shallows","bay","lagoon","reef shallows"],
    Tropical:    ["reef shallows","lagoon","atoll","coastal shallows"]
  },
  // 9 = Deep Water
  9: {
    Arctic:      ["frozen deep","ice sea","polar deep"],
    Subarctic:   ["cold deep","deep fjord","deep lake"],
    Temperate:   ["open water","deep lake","sea","channel"],
    Subtropical: ["open sea","deep water","strait"],
    Tropical:    ["deep ocean","open sea","deep water"]
  },
  // 10 = Depression
  10: {
    Arctic:      ["ice canyon","frozen rift"],
    Subarctic:   ["gorge","rift","ravine"],
    Temperate:   ["gorge","rift","valley","canyon","dell"],
    Subtropical: ["canyon","arroyo","valley","gorge"],
    Tropical:    ["canyon","rift","valley","gorge"]
  }
};

// Legacy flat subtypes as fallback
DMG_DUNGEON.TERRAIN_SUBTYPES = {
  0: ["tundra","steppe","savanna","prairie","heath","moor","downs","meadow"],
  1: ["brush","veldt","bush","thickets","brackens"],
  2: ["woods","jungle","groves","copses (light forest)"],
  3: ["badlands"],
  4: ["barrens","waste","flat","snowfield"],
  5: ["ridges","bluffs","dunes"],
  6: ["mesas","glacier","tors"],
  7: ["fen","slough","swamp","bog","mire","quagmire","morass"],
  8: ["coastal shallows","bay","inlet","lake shallows","lagoon"],
  9: ["open water","deep lake","sea","deep ocean"],
  10: ["gorge","rift","valley","canyon"]
};

// Special terrain notes per DMG
// Forest: 1 in 10 also includes hills
// Hills: 1 in 10 also includes forest
// Mountains: 1 in 20 have a pass through the range
DMG_DUNGEON.TERRAIN_NOTES = {
  2: { chance:10, note:"Also includes hills" },
  5: { chance:10, note:"Also includes forest" },
  6: { chance:20, note:"Pass leads through the range" }
};

// Each row: [terrain_index] = array of { range:[lo,hi], terrain_index }
DMG_DUNGEON.TERRAIN_MATRIX = {
  0: [ // Plain
    { range:[1,11],  t:0 }, { range:[12,12], t:1 }, { range:[13,13], t:2 }, { range:[14,14], t:3 },
    { range:[15,15], t:4 }, { range:[16,16], t:5 }, { range:[17,17], t:6 }, { range:[18,18], t:7 },
    { range:[19,19], t:8 }, { range:[20,20], t:9 }
  ],
  1: [ // Scrub
    { range:[1,3],  t:0 }, { range:[4,11],  t:1 }, { range:[12,13], t:2 }, { range:[14,14], t:3 },
    { range:[15,15],t:4 }, { range:[16,16], t:5 }, { range:[17,17], t:6 }, { range:[18,18], t:7 },
    { range:[19,19],t:8 }, { range:[20,20], t:9 }
  ],
  2: [ // Forest
    { range:[1,1],  t:0 }, { range:[2,4],  t:1 }, { range:[5,14],  t:2 }, { range:[15,15], t:3 },
    { range:[16,16],t:5 }, { range:[17,17],t:6 }, { range:[18,18], t:7 },
    { range:[19,19],t:8 }, { range:[20,20],t:9 }
  ],
  3: [ // Rough
    { range:[1,2],  t:0 }, { range:[3,4],  t:1 }, { range:[5,5],   t:2 }, { range:[6,8],   t:3 },
    { range:[9,10], t:4 }, { range:[11,15],t:5 }, { range:[16,17], t:6 }, { range:[18,18], t:7 },
    { range:[19,19],t:8 }, { range:[20,20],t:9 }
  ],
  4: [ // Desert
    { range:[1,3],  t:0 }, { range:[4,5],  t:1 }, { range:[6,8],   t:3 },
    { range:[9,14], t:4 }, { range:[15,15],t:5 }, { range:[16,17], t:6 }, { range:[18,18], t:7 },
    { range:[19,19],t:8 }, { range:[20,20],t:9 }
  ],
  5: [ // Hills
    { range:[1,1],  t:0 }, { range:[2,3],  t:1 }, { range:[4,5],   t:2 }, { range:[6,7],   t:3 },
    { range:[8,8],  t:4 }, { range:[9,14], t:5 }, { range:[15,16], t:6 }, { range:[17,17], t:7 },
    { range:[18,19],t:8 }, { range:[20,20],t:9 }
  ],
  6: [ // Mountains
    { range:[1,1],  t:0 }, { range:[2,2],  t:1 }, { range:[3,3],   t:2 }, { range:[4,5],   t:3 },
    { range:[6,6],  t:4 }, { range:[7,10], t:5 }, { range:[11,18], t:6 },
    { range:[19,19],t:8 }, { range:[20,20],t:9 }
  ],
  7: [ // Marsh
    { range:[1,2],  t:0 }, { range:[3,4],  t:1 }, { range:[5,6],   t:2 }, { range:[7,7],   t:3 },
    { range:[8,8],  t:5 },
    { range:[9,14], t:7 }, { range:[15,18],t:8 }, { range:[19,19], t:9 }, { range:[20,20], t:10 }
  ],
  8: [ // Shallow Water
    { range:[1,1],  t:0 }, { range:[2,2],  t:7 },
    { range:[3,12], t:8 }, { range:[13,20],t:9 }
  ],
  9: [ // Deep Water
    { range:[1,4],  t:8 }, { range:[5,20], t:9 }
  ]
};

// ---- INHABITATION (d%) ----
DMG_DUNGEON.INHABITATION = [
  { range:[1,3],   result:"Single Dwelling",  pop:"1d12",           icon:"⌂" },
  { range:[4,5],   result:"Thorp",            pop:"20-80",          icon:"⌂" },
  { range:[6,7],   result:"Hamlet",           pop:"100-400",        icon:"🏘" },
  { range:[8,9],   result:"Village",          pop:"600-900",        icon:"🏘" },
  { range:[10,10], result:"Town",             pop:"1,500-6,500",    icon:"🏛" },
  { range:[11,11], result:"City",             pop:"10,000-60,000",  icon:"🏙" },
  { range:[12,14], result:"Castle",           pop:"See Castle Tables", icon:"🏰" },
  { range:[15,16], result:"Ruins",            pop:"—",              icon:"⚠" },
  { range:[17,100],result:"Uninhabited",      pop:"—",              icon:"" }
];

// Ruins sub-table (d%)
DMG_DUNGEON.RUINS_SUBTABLE = [
  { range:[1,30],  result:"Village ruins" },
  { range:[31,60], result:"City ruins" },
  { range:[61,85], result:"Shrine" },
  { range:[86,100],result:"Tomb" }
];

// ---- UTILITY: roll on a range table ----
DMG_DUNGEON.rollTable = function(table, die) {
  const roll = die || (Math.floor(Math.random() * 20) + 1);
  for (const row of table) {
    if (roll >= row.range[0] && roll <= row.range[1]) return { roll, ...row };
  }
  return { roll, ...table[table.length - 1] };
};

DMG_DUNGEON.rollD = function(sides) {
  return Math.floor(Math.random() * sides) + 1;
};

DMG_DUNGEON.rollPercent = function() {
  return Math.floor(Math.random() * 100) + 1;
};
