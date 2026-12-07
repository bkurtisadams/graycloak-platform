// osric-wilderness-test.js — node gcc/osric-wilderness-test.js
// OSRIC 3.0 GMG ch. 9 tables (osric-wilderness.js): every main table covers d100, every sub-table d20, every
// category the main table names has a sub-table, and every creature resolves to an ADNDBestiary stat block apart
// from the known gaps below (no OSRIC entry; the world map lets a playing character pass these by).
'use strict';
const path = require('path');
global.window = {};
require(path.join(__dirname, 'adnd-bestiary.js'));
require(path.join(__dirname, 'osric-wilderness.js'));
const W = window.OSRICWilderness, B = window.ADNDBestiary;
const KNOWN_GAPS = ['Barghest', 'Bird', 'Jackal, dire', 'Nilbog', 'Phantom'];
let fail = 0;
const bad = (m) => { fail++; console.error('FAIL', m); };
for (const t of W.terrains) {
  const main = W.MAIN[t], tot = main.reduce((s, [n]) => s + n, 0);
  if (tot !== 100) bad(`${t} main table covers ${tot}, not 100`);
  for (const [, cat] of main) {
    const sub = W.SUB[t][cat];
    if (!sub) { bad(`${t}: no ${cat} sub-table`); continue; }
    const st = sub.reduce((s, [n]) => s + n, 0);
    if (st !== 20) bad(`${t} ${cat} covers ${st}, not 20`);
  }
}
const missing = W.names().filter(n => !'#@'.includes(n[0])).filter(n => { const id = W.statId(n); return !id || !B.get(id); });
const unexpected = missing.filter(n => !KNOWN_GAPS.includes(n));
if (unexpected.length) bad('no stat block for: ' + unexpected.join(', '));
const fixed = KNOWN_GAPS.filter(n => !missing.includes(n));
if (fixed.length) console.log('note: now resolve, drop from KNOWN_GAPS:', fixed.join(', '));
for (let i = 0; i < 2000; i++) for (const t of W.terrains) { const r = W.roll(t, { noWater: true }); if (r.category === 'water') bad(`${t}: water rolled with noWater`); }
console.log(fail ? fail + ' failure(s)' : `ok — ${W.terrains.length} terrains, ${W.names().length} entries`);
process.exit(fail ? 1 : 0);
