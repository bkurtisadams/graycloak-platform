// adnd-monsters.js v0.6.1 - 2026-12-11
// v0.6.1: int on giant frogs and zombies (Non- (0)), for their saving throws (GMG Table 2.1.3b).
// v0.6.0: register() for stat blocks made at run time (road encounters from adnd-bestiary.js).
// v0.5.0: orc, giant spider, grey ooze for the abbey (from 1e figures, to check against the GMG).
// v0.4.0: spell tags — align, person, undead (see TAGS).
// OSRIC 3.0 monster statistics (Gamemaster Guide, Chapter Ten), browser global.
// Each entry was checked by eye against its printed page (page numbers below).
// hd: { hitDice, modifier: 'plus'|'minus'|null, bonus } feeds the kernel's monster
// attack matrix; hp: dice string when the book gives hit points instead of HD.
// xp: [base, perHp]. move: feet per round. morale: % (null = never checks).
// An attack's `weapon` names an adnd-equipment.js weapon: its speed factor settles tied initiative
// and its length decides who strikes first against a charge (natural attacks have neither).
// loot: GMG ch. 12 loot classes from the stat block — carried (on each body) and lair (the hoard).
(function () {
  'use strict';

  const MONSTERS = {
    'frog-giant-1': { name: 'Giant frog', page: 164, ac: 7, hd: { hitDice: 1, modifier: null, bonus: 0 },
      move: 30, swim: 90, attacks: [{ name: 'bite', dmg: '1d3' }], xp: [10, 5], morale: null, size: 'S',
      surprise: 4, notes: 'Surprises on 1-4 (d6). Tongue pull (+4) and swallow whole not yet modelled.' },
    'frog-giant-2': { name: 'Giant frog', page: 164, ac: 7, hd: { hitDice: 2, modifier: null, bonus: 0 },
      move: 30, swim: 90, attacks: [{ name: 'bite', dmg: '1d6' }], xp: [30, 10], morale: null, size: 'M',
      surprise: 4, notes: 'Surprises on 1-4 (d6).' },
    'frog-giant-3': { name: 'Giant frog', page: 164, ac: 7, hd: { hitDice: 3, modifier: null, bonus: 0 },
      move: 30, swim: 90, attacks: [{ name: 'bite', dmg: '2d4' }], xp: [50, 15], morale: null, size: 'M',
      surprise: 4, notes: 'Surprises on 1-4 (d6).' },
    'bandit-footman': { name: 'Bandit', page: 181, ac: 7, hp: '1d6', hd: { hitDice: 0, modifier: null, bonus: 0 },
      move: 120, attacks: [{ name: 'sword', dmg: '1d8', weapon: 'long_sword' }], xp: [5, 1], morale: 50, size: 'M', infravision: false,
      loot: { carried: 'Individual 4', lair: 'Hoard 1' } },
    'bandit-archer': { name: 'Bandit archer', page: 181, ac: 7, hp: '1d6', hd: { hitDice: 0, modifier: null, bonus: 0 },
      move: 120, attacks: [{ name: 'dagger', dmg: '1d4', weapon: 'dagger' }], ranged: { name: 'longbow', dmg: '1d6', squares: 14, weapon: 'long_bow' },
      xp: [5, 1], morale: 50, size: 'M', infravision: false,
      loot: { carried: 'Individual 4', lair: 'Hoard 1' } },
    'ogre': { name: 'Ogre', page: 210, ac: 5, hd: { hitDice: 4, modifier: 'plus', bonus: 1 },
      move: 90, attacks: [{ name: 'club', dmg: '1d10', weapon: 'club' }], xp: [95, 5], morale: 70, size: 'L', infravision: true,
      loot: { carried: 'Individual 4', lair: ['Hoard 2', 'Cache 3 x10', 'Cache 5'] } },
    'zombie': { name: 'Zombie', page: 255, ac: 8, hd: { hitDice: 2, modifier: null, bonus: 0 },
      move: 60, attacks: [{ name: 'strike', dmg: '1d8' }], xp: [30, 1], morale: null, size: 'M', infravision: true,
      actsLast: true, notes: 'Always last in the round. Immune to sleep, charm, hold, poison, cold.' },
    'rat-giant': { name: 'Giant rat (Sumatran)', ac: 7, hp:'1d4', hd:{hitDice:0,modifier:null,bonus:0},
      move:120,swim:60,attacks:[{name:'bite',dmg:'1d3'}],xp:[7,1],morale:50,size:'S',infravision:false,
      disease:5,fearFire:true,treasureType:'C',lairChance:10,noEnc:'5d10',int:'Semi- (2-4)',notes:'1e MM · Avoids strong parties unless commanded. Can attack in water.' },
    'rat-giant-big': { name: 'Giant rat (big)', page: 218, ac: 8, hp: '1', hd: { hitDice: 0, modifier: null, bonus: 0 },
      move: 120, attacks: [{ name: 'bite', dmg: '1' }], xp: [5, 1], morale: 45, size: 'T', infravision: false,
      disease: 5, notes: 'Each bite: 5% chance of disease unless a save vs poison is made.' },
    'rat-giant-bigger': { name: 'Giant rat', page: 218, ac: 7, hp: '1d4', hd: { hitDice: 0, modifier: null, bonus: 0 },
      move: 120, attacks: [{ name: 'bite', dmg: '1d3' }], xp: [7, 1], morale: 50, size: 'T', infravision: false, disease: 5 },
    'snake-giant-boa': { name: 'Giant boa', page: 231, ac: 5, hd: { hitDice: 6, modifier: 'plus', bonus: 1 },
      move: 90, attacks: [{ name: 'bite', dmg: '1d4' }], constrict: '2d4', xp: [345, 8], morale: 75, size: 'L',
      notes: 'After a bite hits, constricts for 2d4 each round automatically.' },
    'snake-giant-adder': { name: 'Giant adder', page: 231, ac: 5, hd: { hitDice: 4, modifier: 'plus', bonus: 2 },
      move: 150, attacks: [{ name: 'bite', dmg: '1d4', poison: 'death' }], xp: [155, 4], morale: 65, size: 'L',
      notes: 'Bite: save vs death or die.' },
    // ── for the abbey (Dec 2026): entered from the AD&D 1e Monster Manual figures, NOT yet checked against the OSRIC 3.0
    //    GMG — page, xp, morale and loot classes to confirm (check: true) ──
    'orc': { name: 'Orc', page: null, check: true, ac: 6, hd: { hitDice: 1, modifier: null, bonus: 0 },
      move: 90, attacks: [{ name: 'spear', dmg: '1d6', weapon: 'spear' }], xp: [10, 1], morale: 50, size: 'M', infravision: true,
      loot: { carried: 'Individual 3', lair: 'Hoard 2' }, notes: '-1 to hit in bright sunlight (not yet modelled).' },
    'spider-giant': { name: 'Giant spider', page: null, check: true, ac: 4, hd: { hitDice: 4, modifier: 'plus', bonus: 4 },
      move: 30, web: 120, attacks: [{ name: 'bite', dmg: '2d4', poison: 'death' }], xp: [255, 5], morale: 70, size: 'L', infravision: true,
      surprise: 5, loot: { lair: 'Hoard 2' }, notes: 'Bite: save vs poison or die. Webs not yet modelled.' },
    'ooze-grey': { name: 'Grey ooze', page: null, check: true, ac: 8, hd: { hitDice: 3, modifier: 'plus', bonus: 3 },
      move: 10, attacks: [{ name: 'strike', dmg: '2d8' }], xp: [200, 5], morale: null, size: 'M', mindless: true,
      notes: 'Acid corrodes metal armour; harmed only by lightning among spells (neither yet modelled). Mindless: no sleep, charm or command.' },
  };

  // Spell tags (Dec 2026 — alignments to check against the GMG stat blocks): align is the stat block's alignment
  // (protection from evil works against the evil ones); person marks a man-sized or smaller humanoid that charm person
  // and hold person can touch; undead names the turning row in the rules kernel (undead also ignore sleep and charm).
  const TAGS = {
    'frog-giant-1': { align: 'N', int: 'Non- (0)' }, 'frog-giant-2': { align: 'N', int: 'Non- (0)' }, 'frog-giant-3': { align: 'N', int: 'Non- (0)' },
    'bandit-footman': { align: 'NE', person: true }, 'bandit-archer': { align: 'NE', person: true },
    'ogre': { align: 'CE' }, 'zombie': { align: 'N', undead: 'zombie', int: 'Non- (0)' },
    'rat-giant': { align: 'NE' }, 'rat-giant-big': {align:'N'}, 'rat-giant-bigger': { align: 'NE' },
    'snake-giant-boa': { align: 'N' }, 'snake-giant-adder': { align: 'N' },
    'orc': { align: 'LE', person: true }, 'spider-giant': { align: 'CE' }, 'ooze-grey': { align: 'N' },
  };
  Object.keys(TAGS).forEach((k) => { if (MONSTERS[k]) Object.assign(MONSTERS[k], TAGS[k]); });

  Object.assign(MONSTERS['ooze-grey'],{fireImmune:true,coldImmune:true,
    gmEffect:'Check susceptible metal weapons and armour for corrosion.'});
  MONSTERS['rat-giant-sumatran']=MONSTERS['rat-giant'];
  function rollDice(expr, rnd) {
    rnd = rnd || Math.random;
    const m = String(expr).trim().match(/^(\d+)(?:d(\d+))?(?:\s*([+-])\s*(\d+))?$/);
    if (!m) return 0;
    let total = 0;
    if (m[2] == null) total = +m[1];
    else for (let i = 0; i < +m[1]; i++) total += 1 + Math.floor(rnd() * +m[2]);
    if (m[3]) total += (m[3] === '-' ? -1 : 1) * +m[4];
    return total;
  }
  function rollHp(id, rnd) {
    const M = MONSTERS[id];
    if (!M) return 1;
    if (M.hp) return Math.max(1, rollDice(M.hp, rnd));
    return Math.max(1, rollDice(M.hd.hitDice + 'd8', rnd) + (M.hd.bonus || 0));
  }
  function xpFor(id, hpMax) {
    const M = MONSTERS[id];
    return M ? M.xp[0] + M.xp[1] * (hpMax || 0) : 0;
  }

  // register(id, M): a stat block made at run time (adnd-road.js builds one from adnd-bestiary.js for each road encounter)
  function register(id, M) { MONSTERS[id] = M; return M; }

  // The attacker's hit modifier is not an enchantment. Use the actual
  // weapon and projectile, including the ammunition already expended.
  function weaponDefense(M,w){
    if(!M||!(M.minimumWeapon||M.halfEdged||M.halfWeapon||M.bluntOnly))return {};
    const E=window.ADNDEquipment;
    const def=E?.WEAPONS?.[w.weapon]||E?.RANGED_WEAPONS?.[w.weapon]||E?.findWeapon?.(w.name);
    const ammo=w.ammo||def?.ammoType;
    const silver=ammo?!!w.projectileSilver||/\bsilver(?:ed)?\b/i.test(w.projectileName||''):
      !!w.silver||/\bsilver(?:ed)?\b/i.test(w.name||'');
    const plus=Math.max(+w.magic||0,+w.projectilePlus||0);
    if(plus<M.minimumWeapon&&!(M.silverWeapon&&silver))
      return {blocked:'Requires a +'+M.minimumWeapon+' or better weapon'+(M.silverWeapon?' or silver':'')+'.'};
    if(M.halfWeapon||M.halfSilver&&silver&&!plus)return {half:true};
    if(!M.halfEdged&&!M.bluntOnly)return {};
    const kind=w.dmgType||def?.dmgType||
      (/sling/i.test(ammo||w.name)||/^(fists|open hand)$/i.test(w.name)?'blunt':
      ammo||/\b(dart|arrow|bolt|bow|crossbow)\b/i.test(w.name)?'piercing':'');
    if(!kind||/blunt/.test(kind)&&/piercing|slashing/.test(kind))
      return {review:'GM resolution required for '+(kind||'unknown')+' weapon damage.'};
    if(kind==='blunt')return {};
    if(!/piercing|slashing/.test(kind))return {review:'GM resolution required for this damage type.'};
    return M.bluntOnly?{blocked:'Only magical blunt weapons can harm it.'}:{half:true};
  }

  window.ADNDMonsters = { MONSTERS, weaponDefense, get: id => MONSTERS[id] || null, rollDice, rollHp, xpFor, register };
})();
