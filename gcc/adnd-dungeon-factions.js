// RD5. Permanent residents only. The encounter save remains authoritative for
// casualties and HP. Store decisions made between visits, never a second roster.
window.DungeonFactions=(()=>{
  'use strict';
  // Legacy banner strings are migration aliases, never new tribe IDs.
  const banners=[
    [/^(goblin|hobgoblin|bugbear)$/,'Red Spear','Goblinoids'],
    [/^orc($|-)/,'Broken Tusk','Orcs'],
    [/^kobold/,'Copper Claw','Kobolds'],
    [/^(gnoll|flind)/,'Carrion Moon','Gnolls'],
    [/^(bandit|brigand|berserker)/,'Black Lantern','Outlaws'],
    [/^ogre/,'Iron Maw','Ogres'],
    [/^troll/,'Stonehide','Trolls'],
    [/^dwarf/,'Deep Anvil','Dwarves'],
    [/^gnome/,'Hollow Hill','Gnomes'],
    [/^elf($|-)/,'Ash Bough','Elves']
  ];
  function faction(kind){
    const banner=banners.find(([test])=>test.test(kind));
    if(banner)return {key:banner[1],name:banner[1],folk:banner[2],organized:true};
    const name=ADNDBestiary.get(kind)?.name||kind;
    return {key:kind,name,folk:'Independent',organized:false};
  }
  const marks=['Amber','Ashen','Black','Bleak','Blood','Brass','Burning','Crimson',
    'Drowned','Frost','Grey','Hollow','Iron','Pale','Riven','White'];
  const signs=['Axe','Boar','Brand','Chain','Crown','Dagger','Eye','Fang',
    'Gate','Hand','Horn','Hound','Knife','Mask','Shield','Wolf'];
  function tribeName(seed,gid,used,serial){
    const start=OSRICDungeon.seedOf(JSON.stringify([seed,gid,'tribe']))>>>0;
    for(let i=0;;i++){
      const n=start+i;
      const name=marks[n%16]+' '+signs[Math.floor(n/16)%16]+(serial?' · '+serial:'')+
        (i>=256?' · '+gid:'');
      if(!used.has(name))return name;
    }
  }
  // Snapshot the entire legacy ledger before processing any elapsed weeks.
  // Pending RD8 claims and deadlines must survive byte-for-byte as data.
  function archive(r){
    const state=r.factions;
    if(!state?.diplomacy)return;
    (state.diplomacyArchive??=[]).push({week:r.serial,ledger:state.diplomacy});
    delete state.diplomacy;
  }
  function treaty(r,a,b){
    if(!r||!a||!b||a===b)return null;
    return r.factions?.council?.pacts.find(t=>pair(t,a,b))||null;
  }
  const pair=(t,a,b)=>t.a===a&&t.b===b||t.a===b&&t.b===a;
  function floor(){
    return typeof SC!=='undefined'&&SC==='dungeon'&&window.CampaignDungeons?.active?.renewal[LV];
  }
  function player(){
    const r=floor();
    if(!r?.factions)return null;
    return DungeonCouncil.player(r);
  }
  const banner=g=>g?.faction?.organized?g.faction.key:null;
  const peaceful=g=>!!(banner(g)&&player()?.safe(banner(g)));
  function truce(a,b){
    return treaty(floor(),banner(a),banner(b))?.kind==='truce';
  }
  // RD6.1. A shared passage or a past battle is not a standing feud.
  function hostile(r,a,b){
    return !!(r?.factions&&a&&b&&a!==b&&!treaty(r,a,b)&&
      r.factions.hostilities?.some(t=>pair(t,a,b)));
  }
  function setHostile(r,a,b,on){
    if(!a||!b||a===b||on&&treaty(r,a,b))throw Error('Choose distinct tribes without a current pact.');
    const list=(r.factions.hostilities||[]).filter(t=>!pair(t,a,b));
    if(on)list.push({a,b});
    r.factions.hostilities=list;
  }
  const rivals=(a,b)=>hostile(floor(),a,b);
  function contact(g){
    const k=banner(g),p=player();
    if(k&&p&&!p.known().includes(k)){p.meet(k);CampaignDungeons.savePolitics();}
  }
  function journal(f){if(player())DungeonCouncil.journal(f);}
  function canTalk(){
    const k=banner(CB?.group);
    return k&&CB.round===1&&CB.phase==='declare'&&!CB.aim&&player()&&
      CB.foes.every(f=>active(f)&&banner(grp(f.gid))===k)&&
      CB.foes.some(f=>personalSight(f)&&ftApart(ME0,f)<=60);
  }
  function talk(){
    if(canTalk())DungeonCouncil.journal(CB.foes.find(f=>personalSight(f)&&ftApart(ME0,f)<=60));
  }
  const living=f=>f&&!f.dead&&!f.fled&&!f.surrendered&&f.hp>0;
  const groupId=(n,base)=>n?base+'-v'+n:base;
  function prepare(level,rooms,foes,r,seed,settle,capacity,inside=()=>false,autoWar=false){
    const state=r.factions??={claims:{},recruits:{},events:[]};
    const {claims,recruits,events}=state;
    // RD5.1. The old elected seat anchors legacy history only. Its occupant
    // was an ordinary monster and gets neither a promotion nor replacement HP.
    const legacy=!state.tribes&&!!state.chiefs;
    if(!state.tribes){
      state.tribes={};
      for(const [key,seat] of Object.entries(state.chiefs||{})){
        if(seat?.gid)state.tribes[seat.gid]=key;
      }
      delete state.chiefs;
    }
    const tribes=state.tribes, commands=state.commands??={};
    const used=new Set(Object.values(tribes));
    function identity(mon,gid,node,claim){
      const side=faction(mon.osricId);
      if(!side.organized)return side;
      // An outpost carries its originating tribe. Unrelated arrivals, even
      // of the same species, never inherit a cleared holding's agreements.
      let key=tribes[gid]||claim?.tribe;
      if(!key&&legacy&&(!used.has(side.key)||claim))key=side.key;
      if(!key)key=tribeName(seed,gid,used,r.rooms[node.base]);
      tribes[gid]=key;
      used.add(key);
      return {...side,key,name:key};
    }
    const prefix='L'+level+'-r', nodes=new Map(), sides=new Map();
    const event=(base,what,kind)=>{events.unshift({week:r.serial,room:Number(base.slice(prefix.length)),what,kind,tribe:nodes.get(base)?.unit?.side.name});events.length=Math.min(8,events.length);};
    const roll=(tag)=>OSRICDungeon.mulberry32(OSRICDungeon.seedOf(JSON.stringify([seed,level,r.serial,tag])));
    for(const {p,poly} of rooms){
      const base=prefix+p.id;
      nodes.set(base,{p,poly,base,links:(p.neighbors||[]).map(i=>prefix+i)});
    }
    function occupy(node,arrival){
      const {p,base}=node,n=r.rooms[base],gid=groupId(n,base);
      const original=p.stock.monster;
      if(!original?.osricId||p.stock.start||p.stock.stairs)return;
      const claim=claims[base],replacement=n&&claim?.serial===n?ADNDBestiary.get(claim.kind):null;
      if(replacement&&(!Number.isInteger(claim.number)||claim.number<1||claim.number>Math.max(4,capacity(node.poly))))throw Error('Invalid outpost size.');
      const mon=replacement?{osricId:claim.kind,name:replacement.name,number:claim.number}:
        n?arrival||settle(JSON.stringify([seed,gid]),r.pt1?.[base]===gid?null:original):original;
      const side=identity(mon,gid,node,replacement&&claim);
      if(!sides.has(side.key))sides.set(side.key,{...side,units:[]});
      const command=commands[gid];
      const size=Math.min(capacity(node.poly),mon.number||1)+(command?.roles.length||0);
      const extra=recruits[gid]||0, members=foes[gid];
      if(!Number.isInteger(extra)||extra<0||extra>Math.max(4,capacity(node.poly)))throw Error('Invalid recruit count.');
      const live=[];
      for(let i=0;i<size+extra;i++){
        if(members?.[i]?living(members[i]):!members||i>=members.length)live.push(i);
      }
      const unit={node,gid,mon,size,extra,command,live,side:sides.get(side.key),
        protected:p.stock.scripted||p.stock.quest||p.stock.unique||mon.unique||p.stock.boss||p.item?.sealed||ADNDBestiary.get(mon.osricId)?.unique};
      node.unit=unit;
      unit.side.units.push(unit);
    }
    for(const node of nodes.values())occupy(node);
    const chiefAt=(u,i)=>u.command?.start===i;
    const led=a=>a.units.some(u=>u.command&&u.live.includes(u.command.start));
    // Clear old data only when a real replacement has been selected.
    function replace(base,old){
      const node=nodes.get(base),prior=node.unit;
      if(!prior||prior.protected)return false;
      const gid=groupId(r.rooms[base],base);
      const arrival=settle(JSON.stringify([seed,gid]),null);
      if(!arrival||arrival.number>capacity(node.poly))return false;
      delete claims[base];delete recruits[old];delete commands[old];delete tribes[old];
      if(prior)prior.side.units=prior.side.units.filter(u=>u!==prior);
      (r.pt1??={})[base]=gid;
      occupy(node,arrival);
      event(base,'settled',node.unit.mon.osricId);
    }
    // Optional RD6 house rule. Only real, saved residents can fight. Recruits and new settlers
    // first need to be placed by the game. No second pool of simulated HP.
    archive(r);
    const wars=state.wars??=[];
    if(!Array.isArray(wars)||wars.length>12)throw Error('Invalid border history.');
    const atHome=u=>u.live.filter(i=>{
      const f=foes[u.gid]?.[i];
      return living(f)&&inside(f.x,f.y,u.node.poly);
    });
    const regular=(u,i)=>!u.command||i<u.command.start||i>=u.command.start+u.command.roles.length;
    function withdraw(u,i){
      const f=foes[u.gid][i];
      f.fled=true;
      f.xpPaid=true;
      u.live.splice(u.live.indexOf(i),1);
    }
    function clash(){
      const rnd=roll('border-war');
      if(rnd()>=1/3)return;
      const resting=new Set(wars.filter(w=>r.serial-w.week<=2).flatMap(w=>[w.from,w.to]));
      const armies=new Map(),fronts=[];
      for(const node of nodes.values()){
        const u=node.unit;
        if(!u?.side.organized||u.protected||resting.has(node.p.id)||!u.live.length)continue;
        const home=atHome(u);
        if(home.length)armies.set(node.base,{u,home});
      }
      for(const a of armies.values()){
        if(a.home.length<3||!led(a.u.side))continue;
        for(const link of a.u.node.links){
          const b=armies.get(link);
          if(b&&a.u.side!==b.u.side&&!treaty(r,a.u.side.key,b.u.side.key))fronts.push([a,b]);
        }
      }
      if(!fronts.length)return;
      const [a,b]=fronts[Math.floor(rnd()*fronts.length)];
      const attack=a.u,defend=b.u;
      const score=team=>Math.floor(rnd()*6)+Math.min(6,Math.ceil(Math.sqrt(team.home.length)))+
        (team.home.some(i=>chiefAt(team.u,i))?1:0);
      const margin=score(a)-score(b)-1; // advantage to the defenders
      const report={week:r.serial,from:attack.node.p.id,to:defend.node.p.id,
        attacker:attack.side.name,defender:defend.side.name,routed:0,moved:0,
        result:margin>0?'raid':margin<0?'repulse':'stalemate'};
      if(margin!==0){
        const loser=margin>0?b:a;
        const node=loser.u.node;
        let losses=Math.min(loser.home.length,margin>0?Math.ceil(margin/2):1);
        // Do not overwrite prisoners, visiting patrols, or another saved
        // encounter occupying the same space. Keep a defender in that case.
        if(losses===defend.live.length&&margin>0){
          const blocked=Object.entries(foes).some(([gid,group])=>gid.startsWith('L'+level+'-')&&
            Array.isArray(group)&&group.some(f=>f&&!f.dead&&!f.fled&&
            (gid===defend.gid?f.surrendered:inside(f.x,f.y,node.poly))));
          if(blocked||!a.home.some(i=>regular(attack,i)))losses--;
        }
        const positions=[];
        while(losses-->0){
          const [i]=loser.home.splice(Math.floor(rnd()*loser.home.length),1);
          const {x,y}=foes[loser.u.gid][i];
          positions.push({x,y});
          withdraw(loser.u,i);
          report.routed++;
        }
        if(!report.routed)report.result='stalemate';
        if(!defend.live.length){
          // Transfer non-leaders into vacated cells and retire their old
          // indices. Keep actual wounds and XP receipts, discard patrol AI.
          const count=Math.min(3,positions.length,Math.floor(a.home.length/2),a.home.filter(i=>regular(attack,i)).length);
          const troops=a.home.filter(i=>regular(attack,i)).slice(0,count).map((i,k)=>{
            const {hp,hpMax,xpPaid}=foes[attack.gid][i];
            withdraw(attack,i);
            foes[attack.gid][i].reassigned=true;
            return {...positions[k],hp,hpMax,xpPaid:!!xpPaid,dead:false,fled:false,surrendered:false};
          });
          const base=node.base;
          delete foes[defend.gid];
          delete recruits[defend.gid];delete commands[defend.gid];delete tribes[defend.gid];
          defend.side.units=defend.side.units.filter(u=>u!==defend);
          r.rooms[base]=r.serial;
          claims[base]={serial:r.serial,kind:attack.mon.osricId,tribe:attack.side.key,number:count,conquest:true};
          foes[groupId(r.serial,base)]=troops;
          occupy(node);
          report.result='capture';
          report.moved=count;
        }
      }
      wars.unshift(report);
      wars.length=Math.min(12,wars.length);
    }
    function finishWeek(){
      if(r.skipWar>0)r.skipWar--;
      else if(autoWar===true)clash();
      // Time alone never repairs a roster. The GM may move real residents.
    }
    function apply(){
      for(const {unit:u,p,base} of nodes.values()){
        if(!u)continue;
        p.faction={key:u.side.key,kind:u.mon.osricId,organized:u.side.organized,
          room:p.id,extra:u.extra,command:u.command||null,chief:u.command?.start??-1};
        if(r.rooms[base])p.settlers={id:u.gid,seed:JSON.stringify([seed,u.gid]),monster:u.mon,conquest:!!claims[base]?.conquest,relocation:!!claims[base]?.relocation};
      }
      return events;
    }
    return {replace,finishWeek,apply};
  }
  function allied(a,b){
    const x=banner(a),y=banner(b);
    return !!(x&&y&&(x===y||treaty(floor(),x,y)?.kind==='alliance'));
  }
  function census(groups,foes,level){
    const residents=new Map(),list=new Map();
    for(const g of groups){
      if(g.level!==level||!g.faction)continue;
      const info=g.faction,side=faction(info.kind);
      if(info.organized)Object.assign(side,{key:info.key,name:info.key,folk:ADNDBestiary.get(info.kind)?.name||info.kind});
      if(!list.has(side.key))list.set(side.key,{...side,count:0,lost:0,rooms:[],chief:null});
      const row=list.get(side.key);
      const members=foes.filter(f=>f.gid===g.id&&!f.reassigned), alive=members.filter(living);
      row.count+=alive.length;row.lost+=members.length-alive.length;
      if(alive.some(f=>f.i===info.chief)){
        row.chief=info.room;
        row.rank=info.command?.roles[0].rank||'Leader';
      }
      if(alive.length){row.rooms.push(info.room);residents.set(info.room,row);}
    }
    return {residents,rows:[...list.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name))};
  }
  function panel(L,groups,foes,level){
    const {residents,rows}=census(groups,foes,level);
    const colors=new Map(rows.map((a,i)=>[a,'hsl('+Math.round(i*137.51%360)+' 64% 67%)']));
    const centers=new Map(),points=L.rooms.flatMap(r=>r.poly);
    const bounds=poly=>[0,1].map(i=>[Math.min(...poly.map(q=>q[i])),Math.max(...poly.map(q=>q[i]))]);
    const [[x,X],[y,Y]]=bounds(points);
    for(const {p,poly} of L.rooms)centers.set(p.id,bounds(poly).map(([a,b])=>(a+b)/2));
    let edges='',tiles='',fronts=0;
    for(const {p,poly} of L.rooms){
      const [cx,cy]=centers.get(p.id),a=residents.get(p.id);
      for(const id of p.neighbors||[]){
        if(id<=p.id||!centers.has(id))continue;
        const [tx,ty]=centers.get(id);
        const other=residents.get(id);
        const pact=treaty(floor(),a?.key,other?.key);
        const hostile=a?.organized&&other?.organized&&rivals(a.key,other.key);
        if(hostile)fronts++;
        edges+='<line x1="'+cx+'" y1="'+cy+'" x2="'+tx+'" y2="'+ty+'" stroke="'+(hostile?'#ff725f':pact?.kind==='alliance'?'#63e6ad':pact?'#8ac9ff':'#899bb1')+'" stroke-width="'+(hostile||pact?1.1:.55)+'" />';
      }
      const chief=a?.chief===p.id,label=p.stock.start?'↑':p.stock.stairs?'↓':p.id;
      tiles+='<g><title>'+ESC('Room '+p.id+' · '+(a?.name||'Unclaimed')+(chief?' · Leader':''))+'</title>'+
        '<polygon points="'+poly.join(' ')+'" fill="'+(colors.get(a)||'#39495b')+'" stroke="'+(chief?'#ffe277':'#8498af')+'" stroke-width="'+(chief ? .8 : .18)+'"/>'+
        '<text x="'+cx+'" y="'+cy+'" font-size="2.8" font-weight="bold" text-anchor="middle" dominant-baseline="central" fill="'+(a?'#111927':'white')+'">'+label+'</text></g>';
    }
    const total=rows.reduce((n,a)=>n+a.count,0);
    const reports=(L.restock.wars||[]).map(w=>{
      const outcome={capture:'captured the room',repulse:'were repelled',raid:'raided the room',stalemate:'fought to a standstill'}[w.result];
      const details=w.routed?' · '+w.routed+' routed'+(w.moved?' · '+w.moved+' moved in':''):'';
      return '<div class="row"><span class="nm">'+ESC('Week '+w.week+' · '+w.attacker+' ('+w.from+') against '+w.defender+' ('+w.to+')')+
        '<br><small>'+ESC(w.attacker+' '+outcome+details)+'</small></span></div>';
    }).join('');
    const history=(L.restock.events||[]).map(e=>'<div>'+ESC('Week '+e.week+' · Room '+e.room+' · '+(e.tribe||faction(e.kind).name)+' · '+e.what)+'</div>').join('');
    return '<details id="dg-factions" open><summary class="cat" style="cursor:pointer">Factions &amp; territory · '+total+' active · '+residents.size+' rooms held</summary>'+
      '<svg role="img" aria-label="Territory by home room" style="display:block;width:100%;max-height:300px;background:#142132;border-radius:6px" viewBox="'+[x-2,y-2,X-x+4,Y-y+4].join(' ')+'">'+edges+tiles+'</svg>'+
      '<small>Gray paths show connections only. Red paths mark declared hostilities ('+fronts+'). Green paths mark alliances, blue paths mark truces. Gold outline marks a leader. Gray rooms are unclaimed. Patrols count at home.</small>'+
      rows.map(a=>'<div class="row"><span class="nm"><b style="color:'+colors.get(a)+'">■</b> <b>'+ESC(a.name)+'</b> · '+a.folk+
        ' · '+a.count+' active · '+a.lost+' lost<br><small>'+(a.count?'Rooms '+a.rooms.join(', ')+(a.organized?(a.chief!=null?' · '+ESC(a.rank)+' in '+a.chief:' · No active leader'):''):'No holdings')+'</small></span></div>').join('')+
      (reports?'<div class="cat" id="dg-wars">Automatic battles · house rule history</div>'+reports:'')+
      (history?'<div class="cat">Population history</div>'+history:'')+'</details>';
  }
  return {archive,hostile,setHostile,prepare,allied,census,faction,panel,treaty,player,rivals,banner,peaceful,truce,journal,contact,canTalk,talk};
})();
