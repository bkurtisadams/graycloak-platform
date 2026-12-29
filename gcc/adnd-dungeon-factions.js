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
  // RD7. Treaty terms belong to the floor. A player's standing follows
  // their campaign account across character changes and party leadership.
  function registry(r){
    return r.factions.diplomacy??={pacts:[],history:[],players:[]};
  }
  const pair=(t,a,b)=>t.a===a&&t.b===b||t.a===b&&t.b===a;
  function treaty(r,a,b){
    if(!r||!a||!b)return null;
    return registry(r).pacts.find(t=>pair(t,a,b)&&t.until>r.serial)||null;
  }
  function sign(r,a,b,kind,reason){
    const d=registry(r);
    d.pacts=d.pacts.filter(t=>!pair(t,a,b));
    if(kind!=='rival')d.pacts.push({a,b,kind,until:r.serial+(kind==='alliance'?8:3)});
    d.history.unshift({week:r.serial,a,b,kind,reason});
    d.history.length=Math.min(8,d.history.length);
  }
  function negotiate(r,keys,random){
    const d=registry(r);
    for(const t of [...d.pacts])if(t.until<=r.serial)sign(r,t.a,t.b,'rival','Term ended');
    for(const p of d.players){
      if(p.sponsor&&p.until!==null&&p.until<=r.serial){
        changeRep(r,p,p.sponsor,1,'Passage honored');
        p.sponsor=null;
      }
      if(r.serial%4===0)for(const k in p.rep)if(p.rep[k]<0)changeRep(r,p,k,1,'Time passed');
    }
    const wars=r.factions.wars.filter(w=>r.serial-w.week<=8);
    const enemies=k=>new Set(wars.filter(w=>w.attacker===k||w.defender===k)
      .map(w=>w.attacker===k?w.defender:w.attacker));
    const offers=[];
    for(const a of keys)for(const b of keys){
      if(a>=b||treaty(r,a,b))continue;
      const shared=[...enemies(a)].some(k=>keys.includes(k)&&enemies(b).has(k));
      const fights=wars.filter(w=>[w.attacker,w.defender].includes(a)&&[w.attacker,w.defender].includes(b));
      if(shared&&!fights.length)offers.push([a,b,'alliance','Common enemy']);
      else if(fights.length>=2)offers.push([a,b,'truce','War weariness']);
    }
    if(offers.length&&random()<1/3)sign(r,...offers[Math.floor(random()*offers.length)]);
  }
  function changeRep(r,p,k,n,reason){
    const old=p.rep[k]||0;
    p.rep[k]=Math.max(-6,Math.min(6,old+n));
    if(old===p.rep[k])return;
    const log=p.log??=[];
    log.unshift({week:r.serial,k,reason,delta:p.rep[k]-old});
    log.length=Math.min(log.length,6);
  }
  function standing(r,uid){
    const d=registry(r);
    let p=d.players.find(p=>p.uid===uid);
    const save=()=>{if(!p){p={uid,rep:{},met:[],greeted:[],blocked:{}};d.players.push(p);}return p;};
    const rep=k=>p?.rep[k]||0;
    const adjust=(k,n,why)=>changeRep(r,save(),k,n,why);
    const meet=k=>{if(!save().met.includes(k))p.met.push(k);};
    const sponsor=()=>p?.sponsor&&(p.until>r.serial||p.until===null)?p.sponsor:null;
    const safe=k=>!!(k&&sponsor()&&rep(k)>=0&&(k===sponsor()||
      (p.until===null&&treaty(r,sponsor(),k)?.kind==='alliance')));
    function terms(k){
      if(rep(k)<0)return 'Hostile';
      if(sponsor()===k)return p.until===null?'Sworn ally':'Passage · '+(p.until-r.serial)+' weeks left';
      if(safe(k))return 'Allied passage';
      return rep(k)>=3?'Trusted':rep(k)>0?'Friendly':'Neutral';
    }
    function offer(k){
      if(!k||rep(k)<0||p?.blocked[k]>r.serial)return '';
      if(sponsor())return sponsor()===k&&p.until!==null&&rep(k)>=3?'Swear alliance':'';
      return 'Ask for passage';
    }
    function accept(k){
      if(!offer(k))return false;
      meet(k);
      if(!p.greeted.includes(k)){p.greeted.push(k);adjust(k,1,'First agreement');}
      p.until=sponsor()===k?null:r.serial+2;
      p.sponsor=k;
      return true;
    }
    function release(){
      const k=sponsor();
      if(k){p.blocked[k]=r.serial+2;p.sponsor=null;}
    }
    function betray(k){
      if(!safe(k))return;
      const s=sponsor();
      release();meet(k);
      adjust(k,-12,'Betrayal');p.blocked[k]=r.serial+2;
      if(s!==k)adjust(s,-3,'Attacked an ally');
    }
    function victory(keys,rivals){
      const change=new Map();
      for(const k of new Set(keys)){
        meet(k);change.set(k,-2);
        for(const other of p.met){
          if(keys.includes(other))continue;
          const pact=treaty(r,k,other);
          if(pact?.kind==='alliance')change.set(other,-1);
          else if(!pact&&rivals(k,other)&&!change.has(other))change.set(other,2);
        }
      }
      for(const [k,n] of change)adjust(k,n,n>0?'Rival defeated':n===-1?'Ally defeated':'Defeated in battle');
      if(sponsor()&&rep(sponsor())<0)release();
      return [...change.keys()].map(k=>k+' '+rep(k)).join(' · ');
    }
    function mediate(a,b){
      if(a===b||rep(a)<1||rep(b)<1||treaty(r,a,b)||!p?.met.includes(a)||!p.met.includes(b))return false;
      sign(r,a,b,'alliance','Player mediation');
      return true;
    }
    function deliver(a,b){
      const m=p?.mission;
      if(!m||m.ready||m.type!=='envoy'||m.giver!==a||m.target!==b||a===b||
         rep(a)<0||rep(b)<0||treaty(r,a,b))return false;
      sign(r,a,b,'truce','Envoy mission');
      return true;
    }
    const missionReward=(k,n)=>adjust(k,n,'Mission completed');
    return {deliver,missionReward,meet,rep,safe,sponsor,terms,offer,accept,release,betray,victory,mediate,history:()=>p?.log||[],known:()=>p?.met||[]};
  }
  function floor(){
    return typeof SC!=='undefined'&&SC==='dungeon'&&window.CampaignDungeons?.active?.renewal[LV];
  }
  function player(){
    const r=floor();
    return r?.factions?standing(r,CampaignDungeons.active.uid):null;
  }
  const banner=g=>g?.faction?.organized?g.faction.key:null;
  const peaceful=g=>!!(banner(g)&&player()?.safe(banner(g)));
  function truce(a,b){
    return treaty(floor(),banner(a),banner(b))?.kind==='truce';
  }
  function rivals(a,b){
    const r=floor();
    if(r.factions.wars.some(w=>[w.attacker,w.defender].includes(a)&&[w.attacker,w.defender].includes(b)))return true;
    const L=ADNDDungeon.levels[Number(LV.slice(1))];
    const {residents}=census(ENC.groups,FOES,LV);
    return L.rooms.some(({p})=>p.faction?.key===a&&p.neighbors?.some(id=>residents.get(id)?.key===b));
  }
  function victory(foes){
    const keys=foes.map(f=>banner(grp(f.gid))).filter(Boolean);
    if(!keys.length||!player())return;
    const result=player().victory(keys,rivals);
    DungeonMissions.victory(foes);
    CampaignDungeons.savePolitics();
    logl(ESC('Reputation · '+result));
  }
  function diplomacyPanel(){
    const r=floor();
    if(!r)return '';
    const d=registry(r);
    return '<div class="cat" id="dg-treaties">Diplomacy · '+d.pacts.length+' active</div>'+
      d.pacts.map(t=>'<div>'+ESC(t.a+' & '+t.b+' · '+t.kind+' · '+(t.until-r.serial)+' weeks left')+'</div>').join('')+
      d.history.slice(0,4).map(t=>'<div><small>'+ESC('Week '+t.week+' · '+t.a+' & '+t.b+' · '+t.kind+' · '+t.reason)+'</small></div>').join('');
  }
  function contact(g){
    const k=banner(g),p=player();
    if(k&&p&&!p.known().includes(k)){p.meet(k);CampaignDungeons.savePolitics();}
  }
  function journal(f){
    const p=player(),r=floor();
    if(!p||CB)return;
    stopDungeonWalk();path=[];
    const k=f&&sightValid(f)&&personalSight(f)&&ftApart(ME0,f)<=60?banner(grp(f.gid)):null;
    if(k){p.meet(k);CampaignDungeons.savePolitics();}
    clearSighting();
    const known=p.known(),off=k&&p.offer(k);
    const choices=known.filter(b=>k&&b!==k&&p.rep(k)>0&&p.rep(b)>0&&!treaty(r,k,b)&&
      FOES.some(t=>active(t)&&banner(grp(t.gid))===b));
    const sponsor=p.sponsor();
    const rows=known.map(b=>{
      const friends=known.filter(c=>treaty(r,b,c)).map(c=>c+' · '+treaty(r,b,c).kind);
      return '<div class="row"><span class="nm"><b>'+ESC(b)+'</b> · '+ESC(p.terms(b))+
        (friends.length?'<br><small>'+ESC(friends.join(', '))+'</small>':'')+'</span><b>'+(p.rep(b)>0?'+':'')+p.rep(b)+'</b></div>';
    }).join('');
    const log=p.history().map(e=>'<div><small>'+ESC('Week '+e.week+' · '+e.k+' '+(e.delta>0?'+':'')+e.delta+' · '+e.reason)+'</small></div>').join('');
    const body=(k?'<div class="cat">Parley · '+ESC(k)+'</div>'+
      (off?'<button class="buy" id="dg-accept">'+off+'</button>':
      '<div>'+ESC(p.rep(k)<0?'They refuse to negotiate.':sponsor?'Your agreement with '+sponsor+' is in force.':'They will not renew passage yet.')+'</div>')+
      choices.map((b,i)=>'<div class="row"><span class="nm">'+ESC(k+' & '+b)+'</span><button class="buy" data-mediate="'+i+'">Broker alliance · 8 weeks</button></div>').join(''):'')+
      DungeonMissions.board(k)+
      '<div class="cat">Your reputation · '+ESC(LV)+'</div>'+(rows||'<p>No banners encountered yet.</p>')+
      (sponsor?'<button class="btn" id="dg-release">Renounce '+ESC(sponsor)+' · 2 weeks before renewal</button>':'')+
      (log?'<div class="cat">Recent changes · weeks away</div>'+log:'')+
      '<p>Inspect a visible resident within 60 feet to parley. One banner can grant your party passage for two weeks away. First terms earn +1. Each completed agreement earns +1.</p>'+
      '<p>Defeat a rival for +2 with its known enemies. At +3, return to your sponsor to swear a lasting alliance. Its allies also grant passage while your standing with them is nonnegative.</p>'+
      '<p>At +1 with two banners, you can broker an alliance for this floor. A victory costs 2 with defeated banners and 1 with their known allies. Betrayal drops standing to −6. Negative standing recovers by one every fourth week away.</p>';
    winShell('Faction diplomacy',ADNDDungeon.on.name,body,'<div class="win-f"><button class="btn" data-close>Close</button></div>','',460);bindClose();
    const act=(fn,msg)=>{
      if(CB||floor()!==r||!player()||!fn())return;
      CampaignDungeons.savePolitics();logl(ESC(msg));toast(msg);journal(f);
    };
    const near=()=>k&&sightValid(f)&&personalSight(f)&&ftApart(ME0,f)<=60;
    DungeonMissions.bind(f,k,near);
    if($('dg-accept'))$('dg-accept').onclick=()=>act(()=>near()&&p.accept(k),k+' · '+off+' accepted.');
    if($('dg-release'))$('dg-release').onclick=()=>act(()=>{p.release();return true;},'Agreement with '+sponsor+' ended.');
    win.querySelectorAll('[data-mediate]').forEach(btn=>{
      const b=choices[+btn.dataset.mediate];
      btn.onclick=()=>act(()=>near()&&p.mediate(k,b),k+' and '+b+' formed an alliance.');
    });
  }
  function canTalk(){
    const k=banner(CB?.group);
    return k&&CB.round===1&&CB.phase==='declare'&&!CB.aim&&player()?.offer(k)==='Ask for passage'&&
      CB.foes.every(f=>active(f)&&banner(grp(f.gid))===k)&&
      CB.foes.some(f=>personalSight(f)&&ftApart(ME0,f)<=60);
  }
  function talk(){
    if(!canTalk())return;
    const k=banner(CB.group);
    if(!player().accept(k))return;
    CampaignDungeons.savePolitics();
    CB.round=0;endCombat();
    nar(k+' grants your party passage for two weeks away.');selBar();
  }
  const living=f=>f&&!f.dead&&!f.fled&&!f.surrendered&&f.hp>0;
  const groupId=(n,base)=>n?base+'-v'+n:base;
  const ready=a=>a.units.filter(u=>u.live.length);
  function prepare(level,rooms,foes,r,seed,settle,capacity,inside=()=>false){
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
    function occupy(node){
      const {p,base}=node,n=r.rooms[base],gid=groupId(n,base);
      const original=p.stock.monster;
      if(!original?.osricId||p.stock.start||p.stock.stairs)return;
      const claim=claims[base],replacement=n&&claim?.serial===n?ADNDBestiary.get(claim.kind):null;
      if(replacement&&(!Number.isInteger(claim.number)||claim.number<1||claim.number>4))throw Error('Invalid outpost size.');
      const mon=replacement?{osricId:claim.kind,name:replacement.name,number:claim.number}:
        n?settle(JSON.stringify([seed,gid]),original):original;
      const side=identity(mon,gid,node,replacement&&claim);
      if(!sides.has(side.key))sides.set(side.key,{...side,units:[]});
      const command=commands[gid];
      const size=Math.min(capacity(node.poly),mon.number||1)+(command?.roles.length||0);
      const extra=recruits[gid]||0, members=foes[gid];
      if(!Number.isInteger(extra)||extra<0||extra>4)throw Error('Invalid recruit count.');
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
      delete claims[base];delete recruits[old];delete commands[old];delete tribes[old];
      if(source){
        const max=Math.min(4,Math.ceil(source.live.length/2));
        claims[base]={serial:r.serial,kind:source.mon.osricId,tribe:source.side.key,number:1+Math.floor(rnd()*max)};
      }
      if(prior)prior.side.units=prior.side.units.filter(u=>u!==prior);
      occupy(node);
      const u=node.unit;
      event(base,source?'claimed':'settled',u.mon.osricId);
    }
    // RD6. Only real, saved residents can fight. Recruits and new settlers
    // first need to be placed by the game. No second pool of simulated HP.
    registry(r);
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
      negotiate(r,[...sides.values()].filter(a=>a.organized&&ready(a).length).map(a=>a.key),roll('diplomacy'));
      clash();
      // Reinforce at most one damaged holding per floor each week. Append
      // fresh indices so old bodies, XP receipts and survivor HP stay intact.
      const candidates=[];
      for(const a of sides.values()){
        if(!a.organized||!ready(a).length)continue;
        if(!led(a))continue;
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
        p.faction={key:u.side.key,kind:u.mon.osricId,organized:u.side.organized,
          room:p.id,extra:u.extra,command:u.command||null,chief:u.command?.start??-1};
        if(r.rooms[base])p.settlers={id:u.gid,seed:JSON.stringify([seed,u.gid]),monster:u.mon,conquest:!!claims[base]?.conquest};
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
        const hostile=a?.organized&&other?.organized&&a!==other&&!pact;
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
      '<small>Red paths mark rival borders ('+fronts+'). Green paths mark alliances, blue paths mark truces. Gold outline marks a leader. Gray rooms are unclaimed. Patrols count at home.</small>'+
      rows.map(a=>'<div class="row"><span class="nm"><b style="color:'+colors.get(a)+'">■</b> <b>'+ESC(a.name)+'</b> · '+a.folk+
        ' · '+a.count+' active · '+a.lost+' lost<br><small>'+(a.count?'Rooms '+a.rooms.join(', ')+(a.organized?(a.chief!=null?' · '+ESC(a.rank)+' in '+a.chief:' · No active leader'):''):'No holdings')+'</small></span></div>').join('')+
      diplomacyPanel()+
      (reports?'<div class="cat" id="dg-wars">Border conflicts · weeks away</div>'+reports:'')+
      (history?'<div class="cat">Recent changes · weeks away</div>'+history:'')+'</details>';
  }
  return {prepare,allied,census,faction,panel,standing,registry,negotiate,treaty,player,rivals,banner,peaceful,truce,victory,journal,contact,canTalk,talk};
})();
