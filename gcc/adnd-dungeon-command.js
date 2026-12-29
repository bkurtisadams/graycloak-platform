// RD5.1 — OSRIC 3 GMG, individual monster entries. Only the GM identifies
// the encounter context. Never turn a room roll into a full lair by inference.
window.DungeonCommand=(()=>{
  'use strict';
  const profiles={
    goblin:{
      lair:['Chief','2d4','Guard',{as:'gnoll',hp:12,ac:4,dmg:'2d4'}],
      raid:['Captain','4','Sergeant',{as:'orc',hp:7}],
      war:['Sub-chief','2d4','Guard',{as:'hobgoblin',hp:8,ac:5,dmg:'1d8'}]
    },
    kobold:{
      lair:['Chief','5d4','Bodyguard',{as:'goblin'}],
      raid:['Sergeant','2','Assistant',{as:'goblin'}]
    },
    orc:{
      lair:['Chief','5d6','Guard',{hd:3,hp:15,ac:4,dmg:'2d4'}],
      war:['Captain','3d6','Guard',{hd:2,hp:11,ac:4,bonus:1}]
    },
    gnoll:{
      lair:['Chieftain','2d6','Guard',{hd:4,hp:22,ac:3,dmg:'2d4+2'},{hd:3,hp:20,ac:4,dmg:'2d4+1'}],
      raid:['Leader','0','',{hd:3,hp:16}]
    },
    hobgoblin:{
      lair:['Chief','5d4','Guard',{hd:4,hp:22,ac:2,dmg:'1d10+1'},{hd:3,hp:16,ac:3,dmg:'1d8+2'}],
      raid:['Sergeant','2','Assistant',{hp:9}],
      war:['Captain','0','',{hd:3,hp:16,ac:3,dmg:'1d8+2'}]
    },
    bugbear:{
      lair:['Chieftain','1','Sub-chief',{hd:4,hp:'1d3+27',ac:3,dmg:'2d8+2'},{hd:4,hp:'1d4+21',ac:4,dmg:'2d8+1'}],
      hunt:['Leader','0','',{hd:4,hp:'1d4+21',ac:4,dmg:'2d8+1'}]
    }
  };
  const labels={lair:'Full lair',raid:'Raiding party',war:'War party',hunt:'Hunting party (12+)'};
  function roll(kind,context,start,rnd){
    const profile=profiles[kind]?.[context];
    if(!profile)throw Error('No leadership entry for this group.');
    const [title,dice,guard,main,other=main]=profile;
    const count=ADNDMonsters.rollDice(dice,rnd);
    const roles=Array.from({length:count+1},(_,i)=>{
      const rule=i?other:main;
      const hp=rule.hp??ADNDBestiary.get(rule.as).hp;
      return {rank:i?guard:title,hp:Math.max(1,ADNDMonsters.rollDice(hp,rnd))};
    });
    return {start,context,roles};
  }
  // Build combat blocks from the species and the documented fighting ability.
  // Saved member indices remain authoritative for wounds and casualties.
  function member(info,i,base){
    const c=info.command,index=i-c.start,role=c.roles[index];
    if(!role)return null;
    const [, , ,main,other=main]=profiles[info.kind][c.context];
    const spec=index?other:main;
    const type=base+':'+c.context+':'+(index?'escort':'officer');
    const M=ADNDMonsters.get(base),fighter=spec.as?ADNDRoad.statBlock(spec.as):M;
    const hd=spec.hd?{hitDice:spec.hd,modifier:null,bonus:0}:fighter.hd;
    const attacks=fighter.attacks.map(a=>({...a,dmg:spec.dmg||(spec.bonus?a.dmg+'+'+spec.bonus:a.dmg)}));
    ADNDMonsters.register(type,{...M,name:M.name+' '+role.rank,hd,ac:spec.ac??fighter.ac,attacks,hp:spec.hp??fighter.hp});
    return {type,hp:role.hp,leader:index===0};
  }
  const alive=f=>!f.dead&&!f.fled&&!f.surrendered&&f.hp>0;
  function options(groups,foes,level){
    const here=groups.filter(g=>g.level===level&&g.faction?.organized);
    const choices=[];
    for(const g of here){
      const info=g.faction;
      if(here.some(h=>h.faction.key===info.key&&h.faction.command))continue;
      const n=foes.filter(f=>f.gid===g.id&&alive(f)).length;
      if(!n)continue;
      for(const [context,[title,dice,guard]] of Object.entries(profiles[info.kind]||{})){
        if(context==='hunt'&&n<12)continue;
        const text='Room '+info.room+' · '+info.key+' · '+info.kind+' · '+labels[context]+' · '+title+
          (dice==='0'?'':' + '+dice+' '+guard+(dice==='1'?'':'s'));
        choices.push('<option value="'+ESC(g.id+'|'+context)+'">'+ESC(text)+'</option>');
      }
    }
    if(!choices.length)return '';
    return '<div class="cat">Tribal leadership</div><small>Add the listed command group to the existing residents. A full lair needs room for the entire retinue.</small>'+
      '<div class="row"><select class="gm-in" style="min-width:0;flex:1" aria-label="Room and encounter" id="dg-command">'+choices.join('')+
      '</select><button class="buy" id="dg-install"'+(CB?' disabled':'')+'>Add leaders</button></div><div id="dg-command-status" role="status"></div>';
  }
  async function install(gid,context){
    const session=CampaignDungeons.active,level=LV;
    if(!session||!isGM()||!await ADNDParty.isCampaignGM(session.camp))throw Error('Campaign GM access required.');
    if(session!==CampaignDungeons.active||SC!=='dungeon'||LV!==level||CB||!isGM())throw Error('Return to this floor outside combat.');
    const g=ENC.groups.find(h=>h.id===gid&&h.level===level),info=g?.faction;
    const state=session.renewal[level].factions;
    if(!info?.organized||state.tribes[gid]!==info.key||
       ENC.groups.some(h=>h.level===level&&h.faction?.key===info.key&&h.faction.command))throw Error('Check the current tribe and leader.');
    const n=FOES.filter(f=>f.gid===gid&&alive(f)).length;
    if(!n||context==='hunt'&&n<12)throw Error('This group no longer qualifies.');
    const room=ADNDDungeon.levels[+level.slice(1)].rooms.find(r=>r.p.id===info.room);
    const seed=JSON.stringify([session.camp,session.cfg.site,session.cfg.seed,gid,context]);
    const rnd=OSRICDungeon.mulberry32(OSRICDungeon.seedOf(seed));
    const command=roll(info.kind,context,g.members.length,rnd);
    const cell=(x,y)=>Math.floor(x*1.5+1e-9)+','+Math.floor(y*1.5+1e-9);
    const occupied=new Set([tok,...party(),...FOES.filter(f=>!f.dead&&!f.fled)].map(f=>cell(f.x,f.y)));
    const spots=ADNDDungeon.spotsIn(room.poly,rnd);
    const free=spots.filter(([x,y])=>!occupied.has(cell(x,y)));
    const space=Math.min(free.length,spots.length-command.start);
    if(command.roles.length>space)throw Error('Room '+info.room+' needs '+command.roles.length+' free positions. Only '+space+' available. No changes made.');
    const additions=command.roles.map((_,i)=>{
      const [x,y]=free[i];
      return {x,y,...member({...info,command},command.start+i,'dg:'+info.kind)};
    });
    saveFoes();
    state.commands[gid]=info.command=command;
    info.chief=command.start;
    g.members.push(...additions);
    loadFoes();
    CampaignDungeons.savePolitics();
    draw();
    await CampaignDungeons.flush();
  }
  return {roll,member,options,install,labels};
})();
