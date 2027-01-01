// adnd-treasure.js v0.1.0 - 2026-12-05
// OSRIC 3.0 Gamemaster Guide ch. 12: loot classes (2.12.1), unowned treasure (Table 2.12A),
// gem values and kinds (2.12.4), jewellery (Table 2.12.5A). Browser global ADNDTreasure.
// Magic finds record the original rolls. Identification converts one find in place.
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
  // OSRIC GM Guide 2.13.1. Keep the dice on the find, never reroll on pickup.
  const bundles={
    'magic item (any type)':['any'],
    'magic item (sword, armour, or weapon)':['martial'],
    'potion and 2 other magic items (any type)':['potion','any','any'],
    'scroll and 3 other magic items (any type)':['scroll','any','any','any'],
    'potion, scroll, and 3 other magic items (not sword or miscellaneous)':['potion','scroll','limited','limited','limited'],
    'scroll and 4 other magic items (any type)':['scroll','any','any','any','any'],
    'potion, scroll, and 4 other magic items':['potion','scroll','any','any','any','any'],
    'potion and 1 miscellaneous magic item':['potion','misc'],
    'ring, wand, miscellaneous magic item, magic armour, magic sword, miscellaneous magic weapon':['ring','wand','misc','armour','sword','weapon'],
    '2 rings, 2 wands, 2 miscellaneous magic items, 2 magic armour, 2 magic swords, 2 miscellaneous magic weapons':['ring','wand','misc','armour','sword','weapon'].flatMap(k=>[k,k])
  };
  function magicFind(spec,rnd=Math.random){
    const result=[];
    function draw(type,prior=[]){
      const dice=prior.slice();
      const d=(table,n=20)=>{const v=1+Math.floor((rnd||Math.random)()*n);dice.push(table+' '+v);return v;};
      const finish=(name='',id='',bonus=0,value=0)=>{
        const uid=globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
        const unusual=type==='sword'&&d('2.13.6.1A',100)>75;
        const find={version:1,uid:'mf-'+uid,type,dice,name,id,bonus,value,unusual};
        const row=resolveFind(find);
        result.push({kind:'magic',name:'Unidentified '+(['Q','R','R98','S','S65','T'].includes(type)?'magic item':({misc:'magic item',weapon:'weapon',armour:'armour or shield'}[type]||type)),value:0,
          find,weight:row?row.weight*row.qty:10});
      };
      if(type==='any'||type==='martial'||type==='limited'){
        const n=type==='any'?d('A'):type==='limited'?[1,2,3,7,8,9,10,11,12,13,14,15,16,17,18][d('A restricted',15)-1]: [1,2,3,7,8,9,19,20][d('A restricted',8)-1];
        type=n<=3?'armour':n<=6?'misc':n<=9?'weapon':n<=13?'potion':n===14?'ring':n===15?'wand':n<=18?'scroll':'sword';
      }
      if(type==='potion'){
        const n=d('F');
        if(n===6&&d('F subtype',100)<=35)return finish('Potion of Extra-Healing');
        return finish(n===10?'Potion of Healing':'');
      }
      if(type==='scroll'||type==='wand'){d(type==='scroll'?'I':'H');return finish();}
      if(type==='ring'){
        const n=d('G');
        if(n===4)return finish('Ring of Fire Resistance','',0,5000);
        if(n<8||n>12||d('G protection',100)>90)return finish();
        const p=d('Protection',100);
        if([69,70,93,98].includes(p))return finish(); // aura variants
        const b=p<=68?1:p<=92?2:p<=97?3:p===99?4:5;
        return finish('Ring of Protection +'+b,'',0,2000*b*b);
      }
      if(type==='misc'){
        const p=d('P',100);
        if(p===100){draw('commonOrRarer',dice);draw('commonOrRarer',dice);return;}
        type=p<=50?'Q':p<=70?'R':p<=90?'S':'T';
      }else if(type==='commonOrRarer'){
        const p=d('P',99);type=p<=50?'Q':p<=70?'R':p<=90?'S':'T';
      }
      if(['Q','R','S','T','R98'].includes(type)){
        const n=d(type,type==='R98'?98:type==='S65'?65:100);
        if(type==='Q'){
          if(n===12||n===13){const b=d('Amulet',4);return finish('Amulet of Natural Armour +'+b,'',0,2000*b*b);}
          if(n>=47&&n<=55){
            const cloak=d('Cloak',100),b=[50,75,90,99,100].findIndex(x=>x>=cloak)+1;
            return finish('Cloak of Resistance +'+b,'',0,1000*b*b);
          }
          if(n>=76){
            const x=d('Bracers',100),ac=9-[35,60,75,85,91,96,99,100].findIndex(v=>x<=v);
            return finish('Bracers of Defense (AC '+ac+')','',0,1000*(10-ac)**2);
          }
        }
        if(type==='R'||type==='R98'){
          if(n>=63&&n<=65)return finish('Bag of holding '+['I','II','III','IV'][d('Bag',4)-1]);
          if(n>=99){const k=n===99?'Q':'R98';draw(k,dice);draw(k,dice);return;}
        }
        if(type==='S'&&n>=66){
          draw(n<=85?'Q':n<=95?'R':'S65',dice);
          draw(n<=75?'Q':n===100?'S65':'R',dice);
          return;
        }
        if(type==='T'&&n>=81&&n<=95&&dice.length<24){
          draw(n<=85?'S':'T',dice);
          draw(n<=85?'S':n<=90?'weapon':'sword',dice);
          return;
        }
        type='misc';return finish();
      }
      if(!['sword','armour','weapon'].includes(type))return finish();
      let id='',cost=0;
      if(type==='armour'){
        const n=d('B');
        id=n===1?'banded_mail':n<=4?(d('Mail',100)>90?'elfin_mail':'chain_mail'):n<=6?'leather':n<=9?'plate_mail':n===10?'ring_mail':n<=12?'splint_mail':n<=14?'scale_mail':n===15?'studded':'medium_shield';
        cost={banded_mail:4000,chain_mail:3500,elfin_mail:5500,leather:2000,plate_mail:5000,ring_mail:2500,splint_mail:4000,scale_mail:3000,studded:2250,medium_shield:2500}[id];
      }else if(type==='sword'){
        const n=d('L');
        id=n===1?(d('Two handed',5)===1?'two_h_sword':'bastard_sword'):n<=5?'broad_sword':n<=19?'long_sword':d('Scimitar',5)===1?'scimitar':'short_sword';
      }else{
        const n=d('D');
        id=n<=3||n===6?'':n<=5?'battle_axe':n===7?(d('Bow',2)===1?'long_bow':'light_crossbow'):n<=11?'dagger':n===12?'heavy_flail':n===13?'light_warhammer':n===14?'javelin':n<=16?'heavy_mace':n===17?['heavy_pick','morning_star','pole_arm'][Math.min(2,Math.floor((d('Pick',100)-1)/33))]:n===18?'staff':n===19?'spear':d('Trident',2)===1?'trident':'sling';
      }
      const n=d({sword:'M',weapon:'E',armour:'C'}[type]);
      if(n<=17){
        const b=n<=10?1:n<=15?2:n===16?3:d('Enhancement',100)<=65?4:5;
        if(!id)return finish();
        return finish('',id,b,cost?cost*b:type==='sword'?[0,2000,4000,7000,10000,15000][b]:2000*b*b);
      }
      if(n===18||type==='armour')return finish();
      if(type==='weapon'){
        const o=d('O',100);
        if(o>=51&&o<=60)return finish('Dagger of Venom','',0,3000);
        if(o>=6&&o<=15)return finish('Axe of Hurling','',0,4500);
        if(o>=61&&o<=70)return finish('Hammer of the Dwarfs','',0,15000);
        return finish();
      }
      const s=d('N',100);
      if(s>=32&&s<=36)return finish('Frost Brand','',0,8000);
      if(s>=75&&s<=79)return finish('Nine Lives Stealer','',0,8000);
      if(s>=80&&s<=84)return finish('Trollbane','',0,4000);
      if(s>=37&&s<=46)return finish('Giantbane','',0,4500);
      if(s>=17&&s<=21){
        const colour='Black Blue Brass Bronze Copper Gold Green Red Silver White'.split(' ')[d('Dragon',10)-1];
        return finish('Dragonbane Long Sword (OSRIC · '+colour+')','',0,4500);
      }
      finish();
    }
    for(const k of bundles[spec]||[spec])draw(k);
    return result;
  }
  function stock(){
    return window.GCCCompendium&&window.ADNDEquipment?GCCCompendium.catalog(ADNDEquipment,typeof BAGS==='undefined'?[['Bag of holding I',15,250,2500],['Bag of holding II',25,500,5000],['Bag of holding III',35,1000,7400],['Bag of holding IV',60,1500,10000]]:BAGS):[];
  }
  function resolveFind(f){
    if(!f||f.version!==1||(!f.name&&!f.id))return null;
    const base=stock().find(x=>f.name?x.magic&&x.name===f.name:!x.magic&&x.id===f.id);
    if(!base)return null;
    const row=GCCCompendium.make(f.id?{...base,name:base.name+' +'+f.bonus,magic:true}:base);
    if(f.value)row.value=f.value;
    if(f.unusual)row.memo='Unusual sword. GM to adjudicate intelligence and powers. '+f.dice.at(-1);
    return row;
  }
  function pickUp(c,i){
    if(!i.find?.uid||i.kind!=='magic'||i.rows)return false;
    if(!c.items.some(r=>r._id===i.find.uid))c.items.push({
      _id:i.find.uid,name:i.name,qty:1,weight:i.weight??10,notes:'magic',location:'',
      treasure:'magic',unid:true,unidName:i.name,value:0,find:i.find
    });
    return true;
  }
  function identifyUI(r,add,commit){
    const known=resolveFind(r.find);
    const info=add('div',r.find?'GM · 2.13.1 · '+r.find.dice.join(' / '):'GM · Legacy find without a saved roll');
    if(r.find?.unusual)add('div','Unusual sword. Determine intelligence and powers separately.');
    let choices,select;
    if(!known){
      add('div','Pending GM ruling. Choose an item or close to leave unresolved.');
      choices=stock().filter(x=>x.magic).sort((a,b)=>a.name.localeCompare(b.name));
      select=add('select','','width:100%;margin:8px 0;padding:6px');
      select.add(new Option('Choose replacement…',''));
      choices.forEach((x,i)=>select.add(new Option(x.name,String(i))));
    }
    const button=add('button',known?'Identify · '+known.name:'Resolve and identify','margin-top:10px;padding:8px;background:#e2b45c;color:#251c14;cursor:pointer');
    button.disabled=!known;
    if(select)select.onchange=()=>button.disabled=select.value==='';
    button.onclick=()=>{
      if(!button.isConnected||button.disabled)return;
      button.disabled=true;
      try{
        const item=known||GCCCompendium.make(choices[+select.value]);
        for(const k of ['_id','no','in','away','location','memo','gearTop','_nocarry'])if(r[k]!=null)item[k]=r[k];
        commit(item);
      }catch(e){info.textContent=e.message;button.disabled=false;}
    };
  }
  function add(out, line, rnd) {
    if (line.coin) out.coins[line.coin] += roll(line.dice, rnd) * line.mult;
    else if (line.gems) { const n = roll(line.gems, rnd) * line.mult; for (let i = 0; i < n; i++) out.items.push(gem(rnd)); }
    else if (line.jewels) { const n = roll(line.jewels, rnd); for (let i = 0; i < n; i++) out.items.push(jewel(rnd)); }
    else if (line.magic) { const n = typeof line.count === 'string' ? roll(line.count, rnd) : line.count; for (let i = 0; i < n; i++) out.items.push(...magicFind(line.magic,rnd)); }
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
    else if (row[1] === 'magic') out.items.push(...magicFind('any',rnd));
    else out.coins[row[1]] += row[2] * L;
    return out;
  }
  function gpValue(t) {
    // Sum in copper, including when using the standalone coin table.
    const perGP = 1 / COIN_GP.cp;
    let cp = 0;
    for (const k of Object.keys(COIN_GP))
      cp += (t.coins?.[k] || 0) * Math.round(COIN_GP[k] * perGP);
    for (const item of t.items || []) cp += Math.round((+item.value || 0) * perGP);
    return cp / perGP;
  }
  function coinCount(t) { return Object.keys(COIN_GP).reduce((a, k) => a + (t.coins && t.coins[k] || 0), 0); }

  window.ADNDTreasure = { magicFind,resolveFind,pickUp,identifyUI,LOOT, GEM_BANDS, JEWEL_ROWS, COIN_GP, roll, gem, jewel, rollClass, rollUnowned, gpValue, coinCount, empty };
})();
