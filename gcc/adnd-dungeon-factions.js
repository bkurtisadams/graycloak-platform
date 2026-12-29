// RD5. Permanent residents only. The encounter save remains authoritative for
// casualties and HP. Store decisions made between visits, never a second roster.
window.DungeonFactions=(()=>{
  'use strict';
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
  const living=f=>f&&!f.dead&&!f.fled&&!f.surrendered&&f.hp>0;
  const groupId=(n,base)=>n?base+'-v'+n:base;
  const ready=a=>a.units.filter(u=>u.live.length);
  function prepare(level,rooms,foes,r,seed,settle,capacity,inside=()=>false){
    const state=r.factions??={chiefs:{},claims:{},recruits:{},events:[]};
    const {chiefs,claims,recruits,events}=state;
    const prefix='L'+level+'-r', nodes=new Map(), sides=new Map();
    const event=(base,what,kind)=>{events.unshift({week:r.serial,room:Number(base.slice(prefix.length)),what,kind});events.length=Math.min(8,events.length);};
    const roll=(tag)=>OSRICDungeon.mulberry32(OSRICDungeon.seedOf(JSON.stringify([seed,level,r.serial,tag])));
    for(const {p,poly} of rooms){
      const base=prefix+p.id;
      nodes.set(base,{p,poly,base,links:(p.neighbors||[]).map(i=>prefix+i)});
    }
    function occupy(node){
      const {p,base}=node,n=r.rooms[base],gid=groupId(n,base);
      const original=p.stock.monster;
      if(!original?.osricId||p.stock.start||p.stock.stairs)return;
      const claim=claims[base],replacement=n&&claim?.serial===n?ADNDBestiary.get(claim.kind):null;
      if(replacement&&(!Number.isInteger(claim.number)||claim.number<1||claim.number>4))throw Error('Invalid outpost size.');
      const mon=replacement?{osricId:claim.kind,name:replacement.name,number:claim.number}:
        n?settle(JSON.stringify([seed,gid]),original):original;
      const side=faction(mon.osricId);
      if(!sides.has(side.key))sides.set(side.key,{...side,units:[]});
      const size=Math.min(capacity(node.poly),mon.number||1);
      const extra=recruits[gid]||0, members=foes[gid];
      if(!Number.isInteger(extra)||extra<0||extra>4)throw Error('Invalid recruit count.');
      const live=[];
      for(let i=0;i<size+extra;i++){
        if(members?.[i]?living(members[i]):!members||i>=members.length)live.push(i);
      }
      const unit={node,gid,mon,size,extra,live,side:sides.get(side.key),
        protected:p.stock.scripted||p.stock.quest||p.stock.unique||mon.unique||p.stock.boss||p.item?.sealed||ADNDBestiary.get(mon.osricId)?.unique};
      node.unit=unit;
      unit.side.units.push(unit);
    }
    for(const node of nodes.values())occupy(node);
    function elect(a){
      const seat=ready(a).sort((b,c)=>c.live.length-b.live.length||b.node.p.id-c.node.p.id)[0];
      if(seat)chiefs[a.key]={gid:seat.gid,index:seat.live[0]};
    }
    const led=a=>a.units.some(u=>u.gid===chiefs[a.key]?.gid&&u.live.includes(chiefs[a.key].index));
    for(const a of sides.values())if(a.organized&&!chiefs[a.key])elect(a);

    // A vacancy can be claimed from one passage away or across one empty
    // intermediate room. Never pass through a defended room or a sealed vault.
    function border(node){
      const options=new Map();
      const inspect=(key,steps)=>{
        const near=nodes.get(key);
        if(!near||near===node||near.p.stock.start||near.p.stock.stairs||near.p.item?.sealed)return;
        const u=near.unit;
        if(!u){
          if(steps===1&&near.p.stock.contents==='empty')near.links.forEach(i=>inspect(i,2));
          return;
        }
        if(u.protected||u.live.length<2||!u.side.organized||!led(u.side))return;
        const weight=Math.min(8,u.live.length)*(steps===1?2:1);
        if((options.get(key)?.weight||0)<weight)options.set(key,{u,weight});
      };
      node.links.forEach(key=>inspect(key,1));
      return [...options.values()];
    }
    function replace(base,old){
      const node=nodes.get(base),prior=node.unit,options=border(node);
      const rnd=roll(base);
      let pick=rnd()*options.reduce((sum,x)=>sum+x.weight,0);
      const source=options.find(x=>(pick-=x.weight)<0)?.u;
      delete claims[base];delete recruits[old];
      if(source){
        const max=Math.min(4,Math.ceil(source.live.length/2));
        claims[base]={serial:r.serial,kind:source.mon.osricId,number:1+Math.floor(rnd()*max)};
      }
      if(prior)prior.side.units=prior.side.units.filter(u=>u!==prior);
      occupy(node);
      const u=node.unit;
      if(u.side.organized&&!chiefs[u.side.key])elect(u.side);
      event(base,source?'claimed':'settled',u.mon.osricId);
    }
    // RD6. Only real, saved residents can fight. Recruits and new settlers
    // first need to be placed by the game. No second pool of simulated HP.
    const wars=state.wars??=[];
    if(!Array.isArray(wars)||wars.length>12)throw Error('Invalid border history.');
    const atHome=u=>u.live.filter(i=>{
      const f=foes[u.gid]?.[i];
      return living(f)&&inside(f.x,f.y,u.node.poly);
    });
    const chiefAt=(u,i)=>chiefs[u.side.key]?.gid===u.gid&&chiefs[u.side.key].index===i;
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
          if(b&&a.u.side!==b.u.side)fronts.push([a,b]);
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
          if(blocked)losses--;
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
          const count=Math.min(3,positions.length,Math.floor(a.home.length/2));
          const troops=a.home.filter(i=>!chiefAt(attack,i)).slice(0,count).map((i,k)=>{
            const {hp,hpMax,xpPaid}=foes[attack.gid][i];
            withdraw(attack,i);
            foes[attack.gid][i].reassigned=true;
            return {...positions[k],hp,hpMax,xpPaid:!!xpPaid,dead:false,fled:false,surrendered:false};
          });
          const base=node.base;
          delete foes[defend.gid];
          delete recruits[defend.gid];
          defend.side.units=defend.side.units.filter(u=>u!==defend);
          r.rooms[base]=r.serial;
          claims[base]={serial:r.serial,kind:attack.mon.osricId,number:count,conquest:true};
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
      clash();
      // Reinforce at most one damaged holding per floor each week. Append
      // fresh indices so old bodies, XP receipts and survivor HP stay intact.
      const candidates=[];
      for(const a of sides.values()){
        if(!a.organized||!ready(a).length)continue;
        if(!led(a)){
          elect(a);
          const home=a.units.find(u=>u.gid===chiefs[a.key].gid);
          event(home.node.base,'new leader',home.mon.osricId);
          continue;
        }
        for(const u of ready(a)){
          if(!u.protected&&u.live.length<u.size&&u.extra<Math.min(4,u.size)&&
             u.size+u.extra<capacity(u.node.poly)&&foes[u.gid]?.some(f=>f?.dead||f?.fled))candidates.push(u);
        }
      }
      const rnd=roll('recruit');
      if(candidates.length&&rnd()<1/6){
        const u=candidates[Math.floor(rnd()*candidates.length)];
        u.live.push(u.size+u.extra++);
        recruits[u.gid]=u.extra;
        event(u.node.base,'recruit',u.mon.osricId);
      }
    }
    function apply(){
      for(const {unit:u,p,base} of nodes.values()){
        if(!u)continue;
        const chief=chiefs[u.side.key];
        p.faction={key:u.side.key,kind:u.mon.osricId,organized:u.side.organized,
          room:p.id,extra:u.extra,chief:chief?.gid===u.gid?chief.index:-1};
        if(r.rooms[base])p.settlers={id:u.gid,seed:JSON.stringify([seed,u.gid]),monster:u.mon,conquest:!!claims[base]?.conquest};
      }
      return events;
    }
    return {replace,finishWeek,apply};
  }
  function allied(a,b){
    return !!(a?.faction?.organized&&a.faction.key===b?.faction?.key);
  }
  function census(groups,foes,level){
    const residents=new Map(),list=new Map();
    for(const g of groups){
      if(g.level!==level||!g.faction)continue;
      const info=g.faction,side=faction(info.kind);
      if(!list.has(side.key))list.set(side.key,{...side,count:0,lost:0,rooms:[],chief:null});
      const row=list.get(side.key);
      const members=foes.filter(f=>f.gid===g.id&&!f.reassigned), alive=members.filter(living);
      row.count+=alive.length;row.lost+=members.length-alive.length;
      if(alive.some(f=>f.i===info.chief))row.chief=info.room;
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
        const hostile=a?.organized&&other?.organized&&a!==other;
        if(hostile)fronts++;
        edges+='<line x1="'+cx+'" y1="'+cy+'" x2="'+tx+'" y2="'+ty+'" stroke="'+(hostile?'#ff725f':'#899bb1')+'" stroke-width="'+(hostile?1.1:.55)+'" />';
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
    const history=(L.restock.events||[]).map(e=>'<div>'+ESC('Week '+e.week+' · Room '+e.room+' · '+faction(e.kind).name+' · '+e.what)+'</div>').join('');
    return '<details id="dg-factions" open><summary class="cat" style="cursor:pointer">Factions &amp; territory · '+total+' active · '+residents.size+' rooms held</summary>'+
      '<svg role="img" aria-label="Territory by home room" style="display:block;width:100%;max-height:300px;background:#142132;border-radius:6px" viewBox="'+[x-2,y-2,X-x+4,Y-y+4].join(' ')+'">'+edges+tiles+'</svg>'+
      '<small>Red paths mark rival borders ('+fronts+'). Gold outline marks a leader. Gray rooms are unclaimed. Patrols count at home.</small>'+
      rows.map(a=>'<div class="row"><span class="nm"><b style="color:'+colors.get(a)+'">■</b> <b>'+ESC(a.name)+'</b> · '+a.folk+
        ' · '+a.count+' active · '+a.lost+' lost<br><small>'+(a.count?'Rooms '+a.rooms.join(', ')+(a.organized?(a.chief!=null?' · Leader in '+a.chief:' · Succession pending'):''):'No holdings')+'</small></span></div>').join('')+
      (reports?'<div class="cat" id="dg-wars">Border conflicts · weeks away</div>'+reports:'')+
      (history?'<div class="cat">Recent changes · weeks away</div>'+history:'')+'</details>';
  }
  return {prepare,allied,census,faction,panel};
})();
