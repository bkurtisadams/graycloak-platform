// RD5.2. GM-directed migration in shared dungeons. Keep member indices stable
// for wounds, XP, command groups and patrols. No roll creates reinforcements.
window.DungeonPopulation=(()=>{
  'use strict';
  const present=f=>f&&!f.dead&&!f.fled;
  const inside=(f,room)=>ADNDDungeon.pip(f.x,f.y,room.poly);
  function holdings(){
    const rooms=ADNDDungeon.levels[Number(LV.slice(1))].rooms;
    const people=[tok,...party().filter(okPos),...FOES.filter(present),...GCCCreatureScenes.contacts()];
    const out=[];
    for(const room of rooms){
      const {p}=room,m=p.stock;
      if(!p.faction||m.start||m.stairs||m.unique||m.quest||m.scripted||m.boss||
         p.item?.sealed||m.monster?.unique||ADNDBestiary.get(p.faction.kind)?.unique)continue;
      const base=LV+'-r'+p.id,g=grp(p.settlers?.id||base);
      if(!g||!g.members.length)continue;
      const all=FOES.filter(f=>f.gid===g.id);
      if(all.length!==g.members.length)continue;
      const residents=all.filter(present);
      const vacant=!residents.length&&!people.some(f=>inside(f,room));
      const c=p.faction.command;
      const available=residents.filter(f=>p.faction.organized&&f.hp>0&&!f.surrendered&&!f.routing&&
        !f.patrol&&!f.reassigned&&!helpless(f)&&inside(f,room)&&(!c||f.i<c.start||f.i>=c.start+c.roles.length));
      const name='Room '+p.id+' · '+(p.faction.organized?p.faction.key+' · ':'')+g.name;
      out.push({base,room,g,available,vacant,name,people,residents});
    }
    return out;
  }
  function compatible(a,b){
    return a!==b&&(b.vacant||b.residents.some(f=>!f.surrendered&&f.hp>0)&&
      a.g.faction.key===b.g.faction.key&&a.g.faction.kind===b.g.faction.kind);
  }
  function panel(visit){
    const rows=holdings(),empty=rows.filter(b=>b.vacant);
    const sources=rows.filter(a=>a.available.length&&rows.some(b=>compatible(a,b)));
    const option=(v,s)=>'<option value="'+ESC(v)+'">'+ESC(s)+'</option>';
    const disabled=CB?' disabled':'';
    return '<div class="cat" id="dg-population">Monster population</div><small>'+
      (visit.clock==='world'?'Campaign clock':'Greyhawk calendar')+' · '+visit.weeks+' weeks checked · '+
      empty.length+' cleared holdings. Casualties persist. Moving residents reduces their home population.</small>'+
      '<div class="row"><span class="nm"><b>Automatic restocking · house rule</b><br><small>Each cleared room has a 1 in 6 chance per full week away, up to two arrivals per floor per week.</small></span>'+
      '<button class="buy" id="dg-auto" aria-pressed="'+(CampaignDungeons.active.renewal.L1.autoRestock===true)+'"'+disabled+'>'+
      (CampaignDungeons.active.renewal.L1.autoRestock?'On':'Off')+'</button></div>'+
      '<div class="row"><span class="nm">All cleared holdings on explored floors</span><button class="buy" id="dg-all"'+disabled+'>Restock dungeon</button></div>'+
      (sources.length?'<div class="row"><select id="dg-source" class="gm-in" aria-label="Source" style="min-width:0;flex:1">'+
        sources.map(a=>option(a.g.id,a.name+' · '+a.available.length+' available')).join('')+
        '</select><input id="dg-count" class="gm-in" aria-label="Number to move" style="width:64px" type="number" min="1" value="1"></div>'+
        '<div class="row"><select id="dg-dest" class="gm-in" aria-label="Destination" style="min-width:0;flex:1"></select>'+
        '<button class="buy" id="dg-move"'+disabled+'>Move residents</button></div>':'')+
      (empty.length?'<div class="row"><select id="dg-vacant" class="gm-in" aria-label="Cleared holding" style="min-width:0;flex:1">'+
        empty.map(b=>option(b.g.id,b.name)).join('')+'</select><button class="buy" id="dg-stock"'+disabled+'>Restock room</button></div>':'')+
      '<div id="dg-pop-status" role="status"></div>';
  }
  function bind(W){
    if(W('dg-source')){
      const rows=holdings();
      const update=()=>{
        const a=rows.find(v=>v.g.id===W('dg-source').value);
        W('dg-count').max=a.available.length;
        W('dg-dest').replaceChildren(...rows.filter(b=>compatible(a,b)).map(b=>
          new Option(b.name+(b.vacant?' · cleared':' · reinforce'),b.g.id)));
      };
      W('dg-source').onchange=update;
      update();
    }
    for(const id of ['dg-move','dg-stock','dg-all','dg-auto'])if(W(id))W(id).onclick=async e=>{
      const button=e.currentTarget,status=W('dg-pop-status');
      button.disabled=true;
      try{
        if(id==='dg-auto')await order('auto');
        else if(id==='dg-all'){
          if(!window.confirm('Restock cleared rooms throughout this dungeon? Surviving groups and original treasure stay unchanged.'))return;
          await order('all');
        }else if(id==='dg-stock')await order(W('dg-vacant').value);
        else await order(W('dg-dest').value,W('dg-source').value,Number(W('dg-count').value));
        if(button.isConnected)gmWin('world');
      }catch(err){status.textContent=err.message;}finally{button.disabled=false;}
    };
  }
  function restockDungeon(s,level){
    const seed=JSON.stringify([s.camp,s.ref.id,s.cfg.seed]);
    const foes=structuredClone(s.state.foes),renewal=structuredClone(s.renewal);
    const updates=[];
    for(const [id,r] of Object.entries(renewal)){
      const depth=Number(id.slice(1)),L=ADNDDungeon.levels[depth];
      r.manual=true;
      if(!L)continue; // CampaignDungeons.populate consumes this once geometry exists.
      const gen=new OSRICDungeon();
      gen._initLevel(depth);gen._currentLevel=depth;
      const rooms=L.rooms.map(room=>({...room,p:{...room.p}}));
      const capacity=poly=>ADNDDungeon.spotsIn(poly,()=>0).length;
      const politics=DungeonFactions.prepare(depth,rooms,foes,r,seed,(key,m)=>gen.settlers(key,m),capacity,ADNDDungeon.pip);
      const visitors=id===level?[tok,...party().filter(okPos),...GCCCreatureScenes.contacts()]:[];
      const due=r.due;
      r.due=0;
      DungeonRenewal.populate(depth,rooms,foes,r,seed,ADNDDungeon.pip,politics,false,visitors);
      r.due=due;
      politics.apply();
      rooms.forEach(({p},i)=>{
        const target=L.rooms[i].p;
        if(!p.settlers||target.settlers?.id===p.settlers.id)return;
        const [group]=ADNDDungeon.groupsFor(depth,p);
        if(!group||group.members.length!==p.settlers.monster.number)throw Error('Incomplete placement. No rooms changed.');
        updates.push({target,p,group,old:target.settlers?.id||id+'-r'+p.id});
      });
    }
    s.state.foes=foes;s.renewal=renewal;
    for(const [id,r] of Object.entries(renewal)){
      const L=ADNDDungeon.levels[Number(id.slice(1))];
      if(L)Object.assign(L.restock,{events:r.factions.events,wars:r.factions.wars});
    }
    for(const {target,p,group,old} of updates){
      Object.assign(target,p);
      replaceGroup(old,group);
    }
    return updates.length;
  }
  function replaceGroup(old,group){
    for(const groups of new Set([ENC.groups,RAW.dungeon.generatedEncounters.groups])){
      const i=groups.findIndex(g=>g.id===old);
      if(i>=0)groups[i]=group;
    }
  }
  async function order(to,from=null,count=0){
    const s=CampaignDungeons.active,level=LV;
    if(!s||!isGM()||!await ADNDParty.isCampaignGM(s.camp))throw Error('Campaign GM access required.');
    if(s!==CampaignDungeons.active||SC!=='dungeon'||level!==LV||CB||!isGM()||CUR!==s.pc)
      throw Error('Return to this floor outside combat.');
    if(to==='auto'){
      const config=s.renewal.L1;
      config.autoRestock=config.autoRestock!==true;
      for(const r of Object.values(s.renewal))r.skipAuto=r.due;
      CampaignDungeons.savePolitics();
      return CampaignDungeons.flush();
    }
    if(to==='all'){
      saveFoes();
      const changes=restockDungeon(s,level);
      loadFoes();CampaignDungeons.savePolitics();draw();
      await CampaignDungeons.flush();
      toast(changes+' groups placed. Other saved floors restock when loaded.');
      return;
    }
    const rows=holdings(),a=rows.find(v=>v.g.id===from),b=rows.find(v=>v.g.id===to);
    if(!b||(!from&&!b.vacant)||(from&&(!a||!compatible(a,b)||!Number.isInteger(count)||count<1||count>a.available.length)))
      throw Error('Check the current residents, destination and number to move.');
    saveFoes();
    const depth=Number(level.slice(1)),L=ADNDDungeon.levels[depth];
    const seed=JSON.stringify([s.camp,s.ref.id,s.cfg.seed]);
    const r=structuredClone(s.renewal[level]),state=r.factions;
    const foes=structuredClone(s.state.foes),src=from&&foes[from];
    const room={...b.room,p:{...b.room.p}},p=room.p;
    const base=b.base;
    let gid=to;
    if(b.vacant){
      // Manual generations have their own namespace. Never advance the
      // campaign clock or expire a treaty just to obtain a new encounter ID.
      const serial='gm'+(r.orders=(r.orders||0)+1);
      r.rooms[base]=serial;
      gid=DungeonRenewal.id(base,serial);
      (r.pt1??={})[base]=gid;
      delete foes[to];delete state.tribes[to];delete state.commands[to];
      delete state.recruits[to];delete state.claims[base];
      if(a)state.claims[base]={serial,kind:a.g.faction.kind,tribe:a.g.faction.key,number:count,relocation:true};
    }else state.recruits[gid]=(state.recruits[gid]||0)+count;
    const gen=new OSRICDungeon();
    gen._initLevel(depth);gen._currentLevel=depth;
    const spots=ADNDDungeon.spotsIn(room.poly,()=>0);
    const taken=new Set(b.people.map(f=>ci(f.x)+','+ci(f.y)));
    const free=spots.filter(([x,y])=>!taken.has(ci(x)+','+ci(y)));
    if(a){
      if(count>free.length||(foes[gid]?.length||0)+count>spots.length)throw Error('Insufficient room for the whole detachment.');
      const dest=foes[gid]??=[];
      for(const f of a.available.slice(0,count)){
        const original=src[f.i],[x,y]=free.shift();
        dest.push({x,y,hp:original.hp,hpMax:original.hpMax,xpPaid:!!original.xpPaid});
        Object.assign(original,{reassigned:true,fled:true,xpPaid:true});
      }
    }
    // Validate on a copy. Neither the original roster nor the live room is
    // touched when an encounter cannot be placed in full.
    const politics=DungeonFactions.prepare(depth,[room],foes,r,seed,
      key=>{const m=gen.settlers(key,null);if(!m)throw Error('No playable inhabitants rolled.');return m;},
      ()=>spots.length,ADNDDungeon.pip);
    politics.apply();
    if(!a&&p.settlers.monster.number>spots.length)throw Error('The rolled group needs '+p.settlers.monster.number+' spaces. This room holds '+spots.length+'.');
    const [group]=ADNDDungeon.groupsFor(depth,p);
    if(!group||group.id!==gid||group.members.length!==(a?foes[gid].length:p.settlers.monster.number))
      throw Error('Cannot place the complete group.');
    state.events.unshift({room:p.id,week:r.serial,kind:p.faction.kind,tribe:p.faction.organized?p.faction.key:group.name,
      what:a?count+' moved from room '+a.room.p.id:'GM placed '+group.members.length+' new inhabitants'});
    state.events.length=Math.min(8,state.events.length);
    s.state.foes=foes;s.renewal[level]=r;
    Object.assign(b.room.p,p);
    L.restock.events=state.events;L.restock.wars=state.wars;
    replaceGroup(to,group);
    loadFoes();CampaignDungeons.savePolitics();draw();
    await CampaignDungeons.flush();
  }
  return {panel,bind,order};
})();
