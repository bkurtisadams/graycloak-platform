// V19. Voyage owns the watch rolls. Only a hit consults the shared Greyhawk
// geographic d100 table. The table key, dice and group travel with the contact.
(function(root){
  'use strict';
  // Connected stock water cells adjacent to Dyvers, Dorakaa and
  // Schwartzenbruin. Explicit map regions and river edges take priority.
  const basins=new Map();
  function lake(name,cells){
    for(const cell of cells.split(' '))basins.set(cell,name);
  }
  lake('Nyr Dyv','59-44 60-44 61-43 62-43 63-41 63-42 64-40 64-41 65-37 65-38 65-39 65-40 66-37 66-38 66-39 66-40 66-43 67-37 67-38 67-39 67-40 67-41 67-42 68-37 68-38 68-39 68-40 68-41 68-42 69-37 69-38 69-39 69-40 69-41 70-37 70-39 70-40 70-41 71-36 71-38 71-39 71-40 72-37 72-38 72-39 72-40 73-37 73-38 73-39 73-40 74-37 74-38 74-39 74-40 74-41 75-37 75-38 75-39 75-40 75-41 76-37 76-38 76-39 76-40 76-41 76-42 76-43 77-38 77-39 77-40 77-41 77-42 77-43 78-39 78-40 78-41 78-42 78-43');
  lake('Whyestil Lake','52-29 52-30 52-31 52-32 53-24 53-25 53-26 53-27 53-28 53-29 53-30 53-31 54-24 54-25 54-26 54-27 54-28 54-29 54-30 55-24 55-25 55-26 55-27 55-28 55-29 55-30 56-25 56-26 56-27 56-28 56-29 57-25 57-26 57-27 57-28 58-25 58-26 58-27 58-28 58-29 59-24 59-25 59-26 59-27 59-28 60-23 60-24 60-25 60-26 60-27 61-22 61-23 61-24');
  lake('Lake Quag','30-18 30-19 31-17 31-18 31-19 32-18 32-19 32-20 33-18 33-19 33-20 34-18 34-19 34-20 34-21 35-18 35-19 35-20 35-21 36-18 36-19 36-20 36-21 36-22 37-18 37-19 37-20 37-21 37-22 37-23 37-24 37-25 38-19 38-20 38-21 38-22 38-23 38-24 38-25 38-26 38-27 39-20 39-21 39-23 39-24 39-25');
  const lakeAt=(col,row)=>basins.get(col+'-'+row);
  const rivers='artonsamay_nesser_selintan_velverdyva_veng_rivers';
  const lakes='nyr_dyv_quag_lake_whyestil_lake';
  const seas='salt_water_seas_bays';
  const names={
    'Men, Rhennee':'Rhennee barges',
    'Men, Buccaneers (patrol warship)':'Lake patrol warship',
    'Men, Merchants':'Merchant vessel',
    'Men, Merchants (fishing fleet)':'Fishing fleet',
    'Men, Pirates':'Pirate vessel',
    'Men, Patrol':'Naval patrol',
    'Men, Raiders (Galley-type craft)':'Raider galley',
    'Men, Buccaneers':'Buccaneer vessel'
  };
  // Marine tables have not been ported into OSRICWilderness. These are
  // campaign selections from the MMO bestiary, not a printed d20 table.
  const marine={
    coastal:['Shark','Giant octopus','Sea lion','Sahuagin','Sea hag','Merman'],
    openWater:['Sea serpent','Giant squid','Whale','Dragon turtle','Hippocampus','Triton']
  };
  const aliases={'Sahuagin':'sahuagin-normal','Giant shark':'shark','Nixies':'nixie',
    'River troll':'troll','Crocodiles':'crocodile-normal','Whale pod':'whale',
    'Merfolk delegation':'merman','School of sea horses':'hippocampus'};
  const creatureSlot=/^(Crocodiles|Giant catfish|Nixies|River troll|Lake monster|Water weird|Sea serpent|Giant shark|Giant squid|Sea dragon|School of sea horses|Whale pod|Merfolk delegation)$/;
  function context(water,travel){
    travel=travel||{};
    const fresh=water==='river'||water==='lake';
    const cells=[travel.hex,travel.nextHex].filter(Boolean);
    const regions=cells.map(h=>root.GCCRegions?.getRegionInfo(h.col,h.row)).filter(Boolean);
    const terrain=cells.map(h=>root.GCCEncounters.contextFor(h.col,h.row).osricTerrain)
      .find(t=>root.OSRICWilderness.SUB[t]?.water)||'plains';
    let area=travel.riverName||'River',key=null;
    if(water==='river'){
      if(/\b(Artonsamay|Nesser|Selintan|Velverdyva|Veng)\b/i.test(area))key=rivers;
    }else if(water==='lake'){
      const named=regions.find(r=>r.kind==='water'||/nyr dyv|quag|whyestil|lake of unknown depths/i.test(r.name));
      area=named?.name||travel.lakeName||cells.map(h=>lakeAt(h.col,h.row)).find(Boolean)||'Lake';
      if(/\b(nyr dyv|quag|whyestil|lake of unknown depths)\b/i.test(area))key=lakes;
    }else{
      area=regions.find(r=>r.kind==='water')?.name||'Salt water';
      key=seas;
    }
    const table=root.GCCEncounterData.GREYHAWK_GEOGRAPHICAL_TABLES[key]||[];
    const creatures=fresh?root.OSRICWilderness.SUB[terrain].water:marine[water].map(n=>[1,n]);
    return {water,area,key,terrain,table,creatures,fresh};
  }
  function choices(ctx){
    return [...new Set([...ctx.table.filter(row=>!row.useStandard).map(row=>names[row.encounter]),
      ...ctx.creatures.map(r=>r[1])].filter(Boolean))];
  }
  function stats(name,creature,die){
    let id=aliases[name];
    if(!id&&creature)id=root.OSRICWilderness.statId(name);
    if(!id&&/pirate|buccaneer|raider galley/i.test(name))id=root.OSRICWilderness.statId('Human, pirate');
    if(!id&&/merchant|traders/i.test(name))id=root.OSRICWilderness.statId('Human, merchant');
    if(!id&&/bandit/i.test(name))id=root.OSRICWilderness.statId('Human, bandit');
    const e=id&&root.GCCEncounters.statsFromBestiary(id);
    if(!e)return null;
    const formula=e.numberAppearing||'';
    const m=formula.match(/^(\d+)d(\d+)([+-]\d+)?(?:\s*x(\d+))?(?:\s*\(.*\))?$/i);
    let number=/^\d+$/.test(formula)?Number(formula):null;
    if(m){
      number=Number(m[3]||0);
      for(let i=0;i<Number(m[1]);i++)number+=die(Number(m[2]));
      number*=Number(m[4]||1);
    }
    // Never interpret a percentage of a parent group as a fixed number.
    const raw=root.ADNDBestiary.get(id);
    return {id,name:e.name,ac:e.armorClass??null,hd:raw.hd?.hitDice===0&&raw.hp?null:(e.hitDice||null),
      hp:raw.hp||null,damage:e.damage||null,
      page:e.page??null,number,formula};
  }
  function pick(ctx,standard,selection,die){
    let name=selection,regional=null,creature=false,hostile=false,ships=null;
    const trace=[ctx.area];
    if(selection){
      regional=ctx.table.find(row=>names[row.encounter]===selection);
      creature=ctx.creatures.some(r=>r[1]===selection);
      trace.push('GM selection');
    }else if(ctx.table.length){
      const d=die(100),row=ctx.table.find(r=>d>=r.min&&d<=r.max);
      trace.push('Greyhawk d100 '+d+' · '+row.encounter);
      if(!row.useStandard){regional=row;name=names[row.encounter];}
    }
    if(!name){
      const d=die(standard.length),slot=standard[d-1];
      trace.push('Voyage d'+standard.length+' '+d);
      if(creatureSlot.test(slot.n)){
        const size=ctx.creatures.reduce((n,r)=>n+r[0],0),roll=die(size);
        let total=0;
        name=ctx.creatures.find(([weight])=>(total+=weight)>=roll)[1];
        creature=true;
        trace.push((ctx.fresh?'OSRIC '+ctx.terrain+' water':'Campaign marine')+' d'+size+' '+roll);
      }else name=slot.n;
    }
    const basic=standard.find(item=>item.n===name);
    if(selection&&!regional&&!creature&&!basic)throw Error('Choose an encounter for this water type.');
    if(name==='Rhennee barges'){
      const group=root.GCCEncounters.lookupMonster('Men, Rhennee')?.numberAppearing||'';
      const range=group.match(/^(\d+)[–-](\d+) barges/);
      if(range)ships=Number(range[1])-1+die(Number(range[2])-Number(range[1])+1);
      trace.push('Greyhawk · '+(ships||'Several')+' barges');
    }
    hostile=regional?/Pirates|Raiders/.test(regional.encounter):!!basic?.h;
    const profile=stats(name,creature,die);
    if(profile){
      const count=profile.number==null?profile.formula:profile.number+' ('+profile.formula+')';
      trace.push('OSRIC · '+profile.name+(count?' · '+count:''));
    }
    return {n:name,h:hostile,regional:!!regional,info:{area:ctx.area,table:ctx.key,trace:trace.join(' → '),
      creature,ships,profile}};
  }
  root.GCCVoyageEncounters={context,choices,pick,lakeAt};
})(globalThis);
