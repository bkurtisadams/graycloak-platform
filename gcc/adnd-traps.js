// adnd-traps.js v0.1.0 — 2026-12-09
// Traps in the random OSRIC dungeons (adnd-dungeon.js). A room stocked with a trap (GMG 2.7.2.1A) has it in one 10'
// square; walking into that square sets it off. OSRIC gives no effects for the 50 traps, so these are GM rulings
// (Dec 2026): trap level by dungeon level (1–2 nuisance, 3–5 hazardous, 6–9 dangerous, 10+ fatal); every trap allows a
// saving throw, fatal ones too (a fatal block kills only on a failed save); falls by PG 1.5.5; traps that attack do so
// as a 1-HD monster; item saving throws (PG 1.6.4) when the character fails the save, or for a fall.
// Finding (PG 1.7.1): searching a room gives each character 2 in 6 to find a pit or trap door; a thief or assassin
// finds any trap on the Traps skill; a dwarf or gnome finds traps of stonework on 50% (stone-kenning). A trap found
// is marked on the map and stepped around. Passage trap doors (the stairs table) are found and saved against the same way.
// Not yet: traps hit only the character who sets them off; tricks do nothing; found traps cannot be disarmed.
(function () {
  'use strict';
  const KEY = () => ADNDDungeon.recordKey('gcc-traps-dungeon-' + CUR._id, CUR, 'dungeon');
  const lj = k => ADNDDungeon.readRecord(k);
  const sj = (k,v) => ADNDDungeon.write(k,v);
  const roll = (f) => { const m = /^(\d+)d(\d+)$/.exec(f); let t = 0; for (let i = 0; i < +m[1]; i++) t += d(+m[2]); return t; };
  let STATE = null;
  const st = () => { if (!STATE || STATE._who !== CUR._id) STATE = Object.assign(lj(KEY()) || {}, { _who: CUR._id }); return STATE; };
  const keep = () => { const s = Object.assign({}, st()); delete s._who; sj(KEY(), s); };
  const mark = (id, f) => { const s = st(); s[id] = Object.assign(s[id] || {}, f); keep(); };

  // ── what each trap does ──
  // pit: fall (ft), spike, poison, lid, block, oil · hit: attack as 1 HD (dmg, x2, poison, crush) · half: damage, save
  // for half (save, dmg, item) · block: crushing by trap level · cut: the way blocked · gas · chute/lift/tele/slide/flood
  const P = (o) => Object.assign({ k: 'pit', fall: 10 }, o);
  const FX = {
    'acid spray': { k: 'half', save: 'BW', dmg: '2d6', item: 'acid', txt: 'Acid sprays from holes in the wall!' },
    'bolt, crossbow': { k: 'hit', dmg: '1d6', txt: 'A crossbow bolt whips out of a slot in the wall!' },
    'bridge, collapsing': P({ txt: 'The bridge gives way beneath you!' }),
    'bridge, illusory': P({ save: 'Spell', txt: 'The bridge is not there — your foot goes through it!' }),
    'caltrops drop from ceiling': { k: 'hit', dmg: '1d4', txt: 'A shower of caltrops drops from the ceiling!' },
    'ceiling block drops behind players': { k: 'cut', stone: 1, txt: 'A great block of stone crashes down behind you, sealing the way back.' },
    'ceiling blocks drop in front of and behind players': { k: 'cut', stone: 1, txt: 'Stone blocks crash down in front of you and behind you!' },
    'ceiling block drops in front of players': { k: 'cut', stone: 1, txt: 'A great block of stone crashes down ahead of you, sealing the way on.' },
    'ceiling block drops on players': { k: 'block', stone: 1, txt: 'The ceiling drops on you!' },
    'ceiling block seals players in room or area': { k: 'cut', stone: 1, txt: 'Stone slabs grind down over the ways out. You are sealed in!' },
    'elevator room': { k: 'lift', txt: 'The floor lurches. The whole room is sinking!' },
    'elevator room, deactivates for 24 hours': { k: 'lift', txt: 'The floor lurches. The whole room is sinking!' },
    'elevator room, one way': { k: 'lift', txt: 'The floor lurches. The whole room is sinking!' },
    'falling door': { k: 'block', door: 1, txt: 'The door tears loose from its hinges and falls on you!' },
    'flame jets': { k: 'half', save: 'BW', dmg: '2d6', item: 'fire', txt: 'Jets of flame roar from the walls!' },
    'flooding room': { k: 'flood', txt: 'Water bursts from the walls and the room floods!' },
    'gas, blinding': { k: 'gas', eff: 'blind', txt: 'A stinging gas hisses out around you.' },
    'gas, fear': { k: 'gas', eff: 'fear', txt: 'A pale gas hisses out around you.' },
    'gas, flammable': { k: 'flam', txt: 'A sharp-smelling gas hisses out around you.' },
    'gas, sleep': { k: 'gas', eff: 'sleep', txt: 'A sweet-smelling gas hisses out around you.' },
    'gas, slowing': { k: 'gas', eff: 'slow', txt: 'A heavy grey gas hisses out around you.' },
    'greased chute': { k: 'chute', txt: 'The floor tips — you slide down a greased chute!' },
    'lightning bolt': { k: 'half', save: 'Spell', dmg: '4d6', item: 'lightning', txt: 'A bolt of lightning crackles from the wall!' },
    'log trap, swinging': { k: 'hit', dmg: '2d6', crush: 1, txt: 'A heavy log swings down out of the dark!' },
    'obscuring fog': { k: 'gas', eff: 'fog', txt: 'Thick fog pours out of the walls.' },
    'oil-filled pit with dropping lit torch': P({ oil: 1, txt: 'The floor opens — you drop into a pit of oil, and a lit torch falls after you!' }),
    'pit trap triggered by false door': P({ door: 1, txt: 'You try the door. It is false, and the floor in front of it drops away!' }),
    'pit with dropping ceiling block': P({ block: 1, txt: 'The floor gives way into a pit, and a block of stone drops after you!' }),
    'pit with locking trap door': P({ lid: 1, txt: 'The floor gives way into a pit, and the trap door snaps shut above you!' }),
    "pit, 10'": P({ txt: 'The floor gives way into a pit!' }),
    'poisoned bolt, crossbow': { k: 'hit', dmg: '1d6', poison: 1, txt: 'A crossbow bolt whips out of a slot in the wall!' },
    'poisoned caltrops': { k: 'hit', dmg: '1d4', poison: 1, txt: 'You step on caltrops hidden in the dust!' },
    'poisoned spear, ballista': { k: 'hit', dmg: '2d6', poison: 1, txt: 'A ballista spear hurtles out of the dark!' },
    'poisoned spike pit': P({ spike: 1, poison: 1, txt: 'The floor gives way into a pit lined with spikes!' }),
    'portcullis drops behind players': { k: 'cut', txt: 'A portcullis slams down behind you.' },
    'portcullises drop in front of and behind players': { k: 'cut', txt: 'Portcullises slam down in front of you and behind you!' },
    'portcullis drops in front of players': { k: 'cut', txt: 'A portcullis slams down in front of you.' },
    'rolling stone ball, height and width of corridor': { k: 'block', stone: 1, txt: 'A great stone ball comes rolling at you, filling the way!' },
    'scything blade, ankle-high': { k: 'hit', dmg: '1d8', txt: 'A blade scythes out at ankle height!' },
    'scything blade, neck-high': { k: 'hit', dmg: '1d8', x2: 1, txt: 'A blade scythes out at neck height!' },
    'sliding room changes facing or location': { k: 'slide', txt: 'The room grinds and turns around you.' },
    'spear, ballista': { k: 'hit', dmg: '2d6', txt: 'A ballista spear hurtles out of the dark!' },
    'spiked log trap': { k: 'hit', dmg: '2d6', crush: 1, txt: 'A spiked log swings down out of the dark!' },
    'spiked pit': P({ spike: 1, txt: 'The floor gives way into a pit lined with spikes!' }),
    'spring-loaded pile-driver disguised as a door': { k: 'hit', dmg: '3d6', crush: 1, door: 1, txt: 'You try the door. It is a sham — a pile-driver slams out of it!' },
    'stairs fold flat into a sliding chute': { k: 'chute', txt: 'The steps fold flat under you into a chute!' },
    'stairs collapse': P({ stone: 1, txt: 'The stairs collapse under you!' }),
    'teleporter': { k: 'tele', txt: 'The air shimmers, and the room is gone.' },
    'trip wire': { k: 'hit', dmg: '1d6', wire: 1, txt: 'Your foot catches a wire — a crossbow bolt whips out of the wall!' },
    'wire, neck high': { k: 'hit', dmg: '1d6', x2: 1, txt: 'A wire stretched at neck height catches you!' },
  };
  const fx = (name) => FX[name] || { k: 'hit', dmg: '1d6', txt: 'Something clicks underfoot!' };
  const isPit = (f) => f.k === 'pit' || f.k === 'chute';
  const isStone = (f) => !!f.stone || f.k === 'pit';
  const tierOf = (l) => l >= 10 ? 'fatal' : l >= 6 ? 'dangerous' : l >= 3 ? 'hazardous' : 'nuisance';

  // ── where the traps are ──
  let CACHE = {};
  function trapsOn(l) {
    const D = window.ADNDDungeon, L = D && D.levels[l]; if (!L) return [];
    const k = D.on.seed + ':' + l; if (CACHE[k]) return CACHE[k];
    const out = [];
    L.rooms.forEach(({ p, poly }) => {
      const t = p.stock.trap; if (!t) return;
      const r = OSRICDungeon.mulberry32(OSRICDungeon.seedOf(D.on.seed) + l * 3000 + p.id), sp = D.spotsIn(poly, r)[0]; if (!sp) return;
      const cx = Math.floor(sp[0] / 2), cy = Math.floor(sp[1] / 2);
      out.push({ id: 'L' + l + '-t' + p.id, level: 'L' + l, l, name: t.name, cx, cy, x: cx * 2 + 1, y: cy * 2 + 1, room: poly });
    });
    return (CACHE[k] = out);
  }
  const here = () => (SC === 'dungeon' && window.ADNDDungeon && ADNDDungeon.on) ? trapsOn(+String(LV).slice(1)) : [];
  const found = (t) => !!(st()[t.id] || {}).found;
  // the trap set off by stepping onto this map square, if any
  function floorAt(x,y) {
    return here().find(t=>t.cx===Math.floor(x/2)&&t.cy===Math.floor(y/2));
  }
  function at(x,y) {
    const t=floorAt(x,y);
    return t && !found(t) ? t : null;
  }
  function hazard(x,y) {
    const t=floorAt(x,y);
    if(t && found(t)) return t;
    const stair=stairAt(x,y);
    return stair?.drop && known(stair) ? stair : null;
  }
  function combatBlocks() {
    const traps=here().filter(found), drops=S.stairs.filter(t=>t.drop&&known(t));
    if(!traps.length&&!drops.length)return null;
    return (x,y)=>traps.some(t=>t.cx===Math.floor(x/2)&&t.cy===Math.floor(y/2)) ||
      drops.some(t=>x>=t.x&&x<t.x+t.w&&y>=t.y&&y<t.y+t.h);
  }
  // Never switch scenes or advance exploration turns during a combat segment.
  function stopAtEdge(t){return t.drop || !['hit','block','half','flam'].includes(fx(t.name).k);}
  function reveal(t){mark(t.drop?tdId(t):t.id,{found:1});}
  function unseen(x,y){
    const stair=stairAt(x,y);
    return stair?.drop&&!known(stair)?stair:at(x,y);
  }
  const label = (t) => /chute|stairs fold/.test(t.name) ? 'Chute' : /pit|stairs collapse|bridge/.test(t.name) ? 'Pit' : 'Trap';

  // ── the character's saves (OSRIC stalwart bonus for dwarfs, gnomes and halflings vs wands, poison and spells) ──
  const FIELD = { PPD: 'savePPD', PP: 'savePP', RSW: 'saveRSW', BW: 'saveBW', Spell: 'saveSpell' };
  const NAME = { PPD: 'poison', PP: 'petrification', RSW: 'wands', BW: 'breath', Spell: 'spells' };
  function stalwart(kind) {
    return ['PPD','RSW','Spell'].includes(kind) ? ADNDChargen.stalwartBonus(CUR) : 0;
  }
  function save(kind) {
    const result=window.ADNDProtection.save(d(20),+CUR[FIELD[kind]]||16,protectionOf(CUR),{Stalwart:stalwart(kind)});
    sys('Save vs '+NAME[kind]+': '+result.text+(result.ok?' — made.':' — failed.'));
    return result.ok;
  }
  // ── harm ──
  let hurtTotal = 0;
  function hurt(n, why) { if (n <= 0) return; hurtTotal += n; setHp(curHp() - n); sys(why + ': <b>' + n + '</b> damage.'); }
  const dead = () => curHp() <= -10;
  function items(kind, times, how) { if (dead()) return; const lost = itemSaves(CUR, kind, times); if (lost.length) nar(itemSaveText(lost, how)); }
  function poison(t) {
    const saved=save('PPD');
    GHHealth.poison(String(CUR._id),String(CUR._id),nowAbs(),'trap:'+t.id,t.name,saved,'Deadly poison');
    if (!saved) { setHp(-10); nar('The poison is deadly.'); return true; } return false; }
  function strTurns(what) {
    const s = +CUR.str || 10; let n = 0, ok = false;
    while (!ok && n < 30) { n++; ok = d(20) <= s; }
    addMinutes(CUR, n * 10);
    nar(ok ? 'It takes ' + n + ' turn' + (n > 1 ? 's' : '') + ' of heaving and levering to ' + what + '.' : 'Hours pass before you ' + what + '.');
  }
  function attack(f,t) {
    let need = 19 - acNow(); try { need = RULES.linearToMatrixTarget(19 - acNow()); } catch (e) {}
    const r = d(20); sys('The trap attacks as a 1-HD monster: d20 <b>' + r + '</b>, needs ' + need + '.');
    if (r < need) { nar('It misses you.'); return false; }
    hurt(roll(f.dmg) * (f.x2 ? 2 : 1), 'It hits' + (f.x2 ? ' (double damage)' : ''));
    if (f.crush) items('crush', 1, 'Smashed by the blow');
    if (f.poison && !dead()) poison(t);
    return true;
  }
  // These dungeon jets and gas bursts are single-segment 2d6 exposures.
  function fireTrap(oil=false){
    if(ADNDProtection.fireWard(CUR,curWeapon(),nowAbs())){
      const hit=ADNDProtection.fireHit(0,2,12,oil);
      if(!hit.damage){sys('Fire resistance protects you from the burning oil.');return;}
      hurt(hit.damage,'Fire resistance limits the burst');
      if(!save('BW'))items('fire',1,'Burnt');
      return;
    }
    const n=roll('2d6');
    if(save('BW'))hurt(Math.floor(n/2),'Half damage');
    else {hurt(n,'Full damage');items('fire',1,'Burnt');}
  }
  async function fall(ft, how) {
    hurt(ft >= 50 ? roll('15d6') : ft >= 40 ? roll('10d6') : ft >= 30 ? roll('6d6') : ft >= 20 ? roll('3d6') : roll('1d6'), how || 'The fall');
    items('fall', Math.floor(ft / 10), 'Broken in the fall');
  }
  async function down(dl, text) {
    const D = window.ADNDDungeon, to = +String(LV).slice(1) + dl;
    return D.dropTo(to, tok.x, tok.y, text);
  }

  // ── setting one off ──
  async function spring(t) {
    const f = fx(t.name), tier = tierOf(t.l); hurtTotal = 0;
    mark(t.id, { found: 1, sprung: 1, skirt: 1 });
    card('<div><b class="foe">Trap!</b> ' + ESC(t.name.replace(/^./, (c) => c.toUpperCase())) + '</div><div class="d">Level ' + t.l + ' — a ' + tier + ' trap.</div>');
    nar(f.txt); logl('Trap: ' + ESC(t.name) + '.');
    if (f.k === 'pit') {
      if (save(f.save || 'PP')) nar('You throw yourself back from the edge in time.');
      else {
        await fall(f.fall, 'The fall');
        if (f.spike && !dead()) { hurt(roll('1d6'), 'The spikes'); if (f.poison && !dead()) poison(t); }
        if (f.oil && !dead()) fireTrap(true);
        if (f.block && !dead()) blockHit(tier);
        if (!dead()) { if (f.lid) strTurns('force the trap door open and climb out'); else { addMinutes(CUR, 10); nar('It takes you a turn to climb out of the pit.'); } }
      }
    } else if (f.k === 'block') blockHit(tier);
    else if (f.k === 'hit') attack(f,t);
    else if (f.k === 'half' && f.item==='fire') fireTrap();
    else if (f.k === 'half') {
      const n = roll(f.dmg);
      if (save(f.save)) hurt(Math.floor(n / 2), 'Half damage'); else { hurt(n, 'Full damage'); items(f.item, 1, f.item === 'acid' ? 'Eaten by the acid' : f.item === 'fire' ? 'Burnt' : 'Blasted'); }
    } else if (f.k === 'flam') {
      if (!torchLit) nar('Nothing comes of it — you carry no flame. The gas slowly clears.');
      else { nar('Your flame touches it off — the gas explodes!'); fireTrap(); }
    } else if (f.k === 'gas') {
      const n = d(6);
      if (f.eff !== 'fog' && save('PPD')) nar('You hold your breath and get clear of it.');
      else { addMinutes(CUR, n * 10); nar({ sleep: 'You slump to the floor asleep, and wake ' + n + ' turn' + (n > 1 ? 's' : '') + ' later.', fear: 'Terror seizes you. You cower in a corner for ' + n + ' turn' + (n > 1 ? 's' : '') + ' before it passes.', blind: 'Your eyes burn and stream. You are blind for ' + n + ' turn' + (n > 1 ? 's' : '') + '.', slow: 'Your limbs turn to lead for ' + n + ' turn' + (n > 1 ? 's' : '') + '.', fog: 'You can see nothing until it clears, ' + n + ' turn' + (n > 1 ? 's' : '') + ' later.' }[f.eff]); }
    } else if (f.k === 'cut') {
      strTurns(f.stone ? 'lever the stone far enough to squeeze past' : 'heave the portcullis up');
    } else if (f.k === 'flood') {
      if (torchLit && !(litRow(CUR) && /lantern/i.test(litRow(CUR).name || ''))) { lightOut(true); nar('The water puts out your torch.'); }
      addMinutes(CUR, 10); nar('The water rises to your chest, then drains away through grates in the floor.');
    } else if (f.k === 'slide') { addMinutes(CUR, 1); nar('When it stops, you are no longer sure which way you came in.'); }
    else if (f.k === 'chute') {
      if (save('PP')) nar('You catch the edge and haul yourself back up.');
      else if (!(await down(1, 'You shoot down the chute and tumble out on the level below.'))) nar('The chute ends in rubble a little way down. You climb back up.');
      else { await fall(10, 'The drop at the bottom'); }
    } else if (f.k === 'lift') {
      if (!(await down(1, 'The room grinds to a halt a full level down. You step out into the dungeon below.'))) nar('The room shudders and stops. Nothing more happens.');
    } else if (f.k === 'tele') {
      const L = ADNDDungeon.levels[t.l], rooms = L.rooms.filter((r) => r.poly !== t.room), rm = rooms[Math.floor(Math.random() * rooms.length)];
      const sp = rm ? ADNDDungeon.spotsIn(rm.poly, Math.random)[0] : null;
      if (sp) await ADNDDungeon.dropTo(t.l, sp[0], sp[1], 'You stand somewhere else on this level.'); else nar('The shimmer fades. Nothing has changed.');
    }
    after();
  }
  function blockHit(tier) {
    const fatal = tier === 'fatal';
    if (save('PP')) { if (fatal) nar('You throw yourself clear as tons of stone come down.'); else hurt(Math.floor(roll(tier === 'dangerous' ? '4d6' : '2d6') / 2), 'A glancing blow (half)'); return; }
    if (fatal) { setHp(-10); nar('Tons of stone come down on you.'); return; }
    hurt(roll(tier === 'dangerous' ? '4d6' : '2d6'), 'Crushed'); items('crush', 1, 'Smashed');
  }
  function after() {
    hud(); draw();
    if (curHp() <= 0) { pcDown('trap'); return; }
    if (hurtTotal) nar('You have ' + curHp() + ' hit points left.');
    if (CB) return;
    const g = noticedBy(); if (g) startCombat(g,null,true);
  }

  // ── trap doors on the stairs table (passages) ──
  const tdId = (t) => 'td-' + t.own + '-' + Math.round(t.x) + '-' + Math.round(t.y);
  const known = (t) => !!(st()[tdId(t)] || {}).found;
  // 'held' when the character saved and stays put; 'known' when they go down on purpose; 'fell' when they fall
  function trapDoor(t) {
    if (known(t)) return 'known';
    mark(tdId(t), { found: 1 });
    card('<div><b class="foe">Trap!</b> A trap door</div>');
    if (save('PP')) { nar('The floor tips under you — a trap door! You catch the edge and haul yourself back. Below it a chute drops into the dark.'); return 'held'; }
    return 'fell';
  }
  async function landed() { hurtTotal = 0; await fall(10, 'The drop at the bottom of the chute'); after(); }

  // ── searching (a turn, from the game's Search) ──
  function thiefTraps(actor,strict=false) {
    const cl = clsList(actor), lv = trainedLevels(actor); let lvl = 0;
    cl.forEach((c, i) => { const n = +lv[i] || 0; if (c === 'thief') lvl = Math.max(lvl, n); if (c === 'assassin') lvl = Math.max(lvl, n - 2); });
    if (lvl < 1) return 0;
    const race = String(actor.race || 'human').toLowerCase().replace(/\s+/g, '-');
    try { return RULES.getThiefSkillProfile({ level: lvl, dexterity: +actor.dex || 10, race }).totals.traps; } catch (e) { return strict?0:20; }
  }
  function look(name, isPitLike, isStoneLike, actor) {
    const th = thiefTraps(actor), kenner = /dwarf|gnome/i.test(actor.race || '');
    if (isPitLike) { const r = d(6); logl('Search for a pit or trap door: d6 <b>' + r + '</b>, needs 2 or less.'); if (r <= 2) return 'tap'; }
    if (th) { const r = d(100); logl('Find traps: d100 <b>' + r + '</b>, needs ' + th + ' or less.'); if (r <= th) return 'thief'; }
    if (kenner && isStoneLike) { const r = d(100); logl('Stone-kenning: d100 <b>' + r + '</b>, needs 50 or less.'); if (r <= 50) return 'stone'; }
    return '';
  }
  function search(actor, within) {
    const lines = [];
    here().filter((t) => !found(t) && within(t.x,t.y)).forEach((t) => {
      const f = fx(t.name), how = look(t.name, isPit(f), isStone(f), actor);
      if (!how) return;
      mark(t.id, { found: 1 });
      lines.push((how === 'tap' ? 'Tapping the floor, you find ' : how === 'stone' ? 'Your eye for stonework picks out ' : 'You find ') + 'a trap: ' + t.name + '.');
    });
    (S.stairs || []).filter((t) => t.drop && t.own === LV && !known(t) && within(t.x+t.w/2,t.y+t.h/2)).forEach((t) => {
      const how = look('trap door', true, true, actor); if (!how) return;
      mark(tdId(t), { found: 1 }); lines.push('You find a trap door in the floor, over a chute down into the dark.');
    });
    if (lines.length) draw();
    return lines.join(' ');
  }
  const pipIn = (x, y, poly) => ADNDDungeon.pip(x, y, poly);

  // ── drawing the traps found ──
  function drawTraps(ctx, z) {
    here().filter(found).forEach((t) => {
      if (!canSee(t.x, t.y)) return;
      const [X, Y] = w2s(t.cx * 2, t.cy * 2), s = 2 * z;
      ctx.save(); ctx.strokeStyle = 'rgba(214,90,70,.9)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.strokeRect(X, Y, s, s);
      ctx.fillStyle = 'rgba(160,40,30,.22)'; ctx.fillRect(X, Y, s, s); ctx.setLineDash([]);
      const tx = '⚠ ' + label(t); ctx.font = '600 12px Alegreya, serif'; const wd = ctx.measureText(tx).width + 12;
      ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(X + s / 2 - wd / 2, Y - 20, wd, 18); ctx.fillStyle = '#e0907a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(tx, X + s / 2, Y - 11);
      ctx.restore();
    });
  }
  function reset() { STATE = null; CACHE = {}; }

  window.ADNDTraps = { thiefTraps, hazard, combatBlocks, stopAtEdge, unseen, reveal, at, spring, search, trapDoor, landed, known, drawTraps, reset, trapsOn, FX, tierOf, get state() { return st(); } };
})();
