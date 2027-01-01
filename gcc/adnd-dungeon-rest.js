// Dungeon camps use scene combat and the same per-party supply units as the field book.
window.DungeonRest=(()=>{
  const here=()=>SCENES[SC]?.dungeon||ADNDLocations.get(SC)?.kind==='dungeon';
  const key=()=>ADNDWhere.scoped('gh-field-book',CUR._id);
  const read=()=>JSON.parse(GHSave.getItem(key())||'{}')||{};
  function roster(){
    const list=actionReason()?[]:[{name:firstName(),ch:CUR,actor:ME0}];
    for(const m of party())if(!m.dead&&walks(m)&&okPos(m)&&!actionReason(m)&&dist(m,tok)<=sq5(4)&&clearSight(tok,m.x,m.y))
      list.push({name:aFirst(m),ch:m.ch,actor:m});
    return list;
  }
  function panel(){
    if(!here())return '';
    const people=roster();
    const shifts=[];
    if(people.length>=2){
      const start=nowAbs(),minutes=nightMinutes();
      for(let t=0;t<minutes;t+=120){
        const name=people[(t/120)%people.length].name;
        shifts.push(GHTime.format(fromAbs(start+t).min)+' '+ESC(name));
      }
    }
    let supplies='Field book supply tracking off';
    try{
      const b=read();
      if(b.track)supplies='One food and water per completed rest or 24 hours of interrupted camp · '+(+b.food||0)+' food / '+(+b.water||0)+' water left'+(+b.campMinutes>0?' · '+Number(b.campMinutes)+' interrupted minutes carried forward':'');
    }catch{ supplies='Field book unavailable'; }
    return '<div style="margin-top:10px;color:var(--gold)">Dungeon camp · 1 in 6 every 30 minutes · next check in '+untilCheck(nowAbs())+' min</div>'+
      (SC==='dungeon'?'<div>Sound through open passages · Walking 10 ft · Search 20 ft · Door 30 ft · Battle 90 ft. Sneaking suppresses footfalls.</div>':'')+
      '<div>Light put out before sleeping. '+supplies+'.</div>'+
      (people.length<2?'No rotating watch available.':
      '<label><input type="checkbox" id="rest-watch" checked> Rotate every two hours</label>'+
      '<div id="rest-shifts">Until morning · '+shifts.join(' → ')+
      '<br>One fewer surprise segment. Watch duty does not count toward four hours of sleep.</div>');
  }
  const untilCheck=time=>30-time%30;
  // Sound can turn a corner, but cannot pass through a shut door.
  function heard(feet){
    if(!here()||CB||!segCache)return null;
    const listeners=new Map();
    for(const f of FOES){
      if(!active(f)||window.DungeonFactions?.peaceful(grp(f.gid))||f.hp<=0||dist(f,tok)>sq5(feet/5))continue;
      listeners.set(ci(f.x)+','+ci(f.y),f.gid);
    }
    if(!listeners.size)return null;
    const queue=[[ci(tok.x),ci(tok.y),0]],seen=new Set();
    for(const [x,y,n] of queue){
      const key=x+','+y;
      if(seen.has(key))continue;
      seen.add(key);
      if(listeners.has(key))return grp(listeners.get(key));
      if((n+1)*FT>feet)continue;
      for(const [i,j] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]])
        if(i>=0&&j>=0&&i<NC&&j<NR&&!stepBlocked(x,y,i,j))queue.push([i,j,n+1]);
    }
    return null;
  }
  // RD4. Paths are in tactical cells, not map squares. Flood from the party
  // once so sound, patrol routes and possible entry points agree on doors.
  const cell=(i,j)=>j*NC+i;
  const where=a=>cell(ci(a.x),ci(a.y));
  function routes(feet,travel){
    const start={i:ci(tok.x),j:ci(tok.y),steps:0};
    const nodes=new Map([[where(tok),start]]);
    const avoid=new Set([...party().filter(okPos),...GCCCreatureScenes.contacts()].map(where));
    for(const point of nodes.values()){
      const {i,j,steps}=point;
      if((steps+1)*FT>feet+1e-6)continue;
      for(const [x,y] of [[i-1,j],[i+1,j],[i,j-1],[i,j+1]]){
        if(x<0||y<0||x>=NC||y>=NR||cc(x)>=S.cols||cc(y)>=S.rows)continue;
        const k=cell(x,y);
        if(nodes.has(k)||stepBlocked(i,j,x,y))continue;
        if(travel&&(avoid.has(k)||stairAt(cc(x),cc(y))||ADNDTraps.at(cc(x),cc(y))||ADNDTraps.hazard(cc(x),cc(y))))continue;
        nodes.set(k,{i:x,j:y,steps:steps+1,back:point});
      }
    }
    return nodes;
  }
  const mobile=f=>active(f)&&!window.DungeonFactions?.peaceful(grp(f.gid))&&f.hp>0&&!f.actorId&&!helpless(f)&&f.M.move!==0;
  function residents(map,exclude){
    return FOES.filter(f=>mobile(f)&&map.has(where(f))&&!exclude?.has(f.gid)&&grp(f.gid))
      .sort((a,b)=>map.get(where(a)).steps-map.get(where(b)).steps);
  }
  // A few scouts leave home. Move through free cells only, retaining the
  // original group/member IDs, wounds, morale and XP history.
  function advance(group,map,limit,standOff){
    const occupied=new Set([tok,...FOES.filter(alive),...party().filter(okPos),...GCCCreatureScenes.contacts()].map(where));
    const scouts=residents(map).filter(f=>f.gid===group.id).slice(0,3);
    for(const f of scouts){
      let node=map.get(where(f));
      const old=node;
      for(let moved=0;moved<limit&&node.back&&node.back.steps*FT>=standOff;moved++){
        if(occupied.has(cell(node.back.i,node.back.j)))break;
        node=node.back;
      }
      if(node===old){f.patrol??={x:f.hx??f.x,y:f.hy??f.y};continue;}
      occupied.delete(where(f));
      f.x=cc(node.i);f.y=cc(node.j);occupied.add(where(f));
      f.hx=f.x;f.hy=f.y;f.patrol={x:f.x,y:f.y};
    }
    if(scouts.length)saveFoes();
    return scouts;
  }
  function noise(activity,exclude){
    if(SC!=='dungeon'||CB||!segCache)return null;
    const feet={Walk:sneaking?0:10,Door:30,Search:20,Battle:90}[activity];
    if(!feet||!FOES.some(f=>mobile(f)&&dist(f,tok)*ftSq()<=feet+FT))return null;
    const listener=residents(routes(feet,false),exclude)[0];
    if(!listener)return null;
    const g=grp(listener.gid), battle=activity==='Battle';
    const prior=DelveAwareness.state(listener);
    DelveAwareness.set(FOES,listener,battle&&prior==='Unaware'?'Suspicious':'Alerted');
    const scouts=advance(g,routes(feet,true),battle?6:3,battle?30:10);
    if(!scouts.length)saveFoes();
    if(prior==='Unaware'){
      logl(activity+' noise · '+feet+' ft · Movement echoes through an open passage.');
      nar('You hear movement nearby.');
    }
    // Combat noise only draws investigators. Never start a nested fight.
    if(!battle&&scouts.some(f=>inLOS(f.x,f.y)))return g;
    return null;
  }
  function visitor(map,at){
    const saved=lj(foesKey(CUR,SC))?.[LV+'-wander'];
    if(saved&&(at-saved.at<1440 || FOES.some(f=>f.gid===saved.group.id&&alive(f))))return null;
    const taken=new Set(FOES.filter(alive).map(where));
    // Require a genuinely unseen approach, then follow it to contact.
    // GM reveal mode is not a source of character vision.
    let lead;
    for(let node of map.values()){
      if(node.steps*FT<50 || taken.has(cell(node.i,node.j)))continue;
      const x=cc(node.i),y=cc(node.j);
      if((inLOS(x,y)&&(litAt(x,y)||dist(tok,{x,y})<=pcSightSq()))||allySees(x,y))continue;
      while(node&&node.steps*FT>=20){
        if(taken.has(cell(node.i,node.j)))break;
        if(node.steps*FT<=40 && inLOS(cc(node.i),cc(node.j))){lead=node;break;}
        node=node.back;
      }
      if(lead)break;
    }
    if(!lead)return null;
    const roll=OSRICDungeon.wandering(Number(LV.slice(1)),GCCMonsterBook.placeable);
    if(!roll)return null;
    if(roll.gmOnly){
      const key=foesKey(CUR,SC),st=lj(key)||{};
      (st[LV+'-review']??={rolls:[]}).rolls.push({...roll,at});
      sj(key,st);
      return roll;
    }
    const free=(i,j)=>{
      const point=map.get(cell(i,j));
      return point && point.steps*FT>=20 && point.steps*FT<=60 && dist(tok,{x:cc(i),y:cc(j)})*ftSq()>=15;
    };
    if(!free(lead.i,lead.j))return null;
    const id=GCCMonsterBook.placeGroup(roll.id,roll.number,lead.i,lead.j,null,{free,at});
    return id&&grp(id);
  }
  function wander(at){
    const map=routes(120,true);
    const candidates=residents(map).filter(f=>!grp(f.gid).placed||grp(f.gid).wandering);
    // Defenders get first call inside an occupied holding. Keep the same
    // open-path distance limit and one patrol per successful check.
    const floor=window.ADNDDungeon?.on?.site&&ADNDDungeon.levels[Number(LV.slice(1))];
    const room=floor&&floor.rooms.find(r=>r.p.faction?.organized&&ADNDDungeon.pip(tok.x,tok.y,r.poly));
    const owner=room&&FOES.some(f=>active(f)&&grp(f.gid)?.faction?.room===room.p.id);
    const nearest=(owner&&candidates.find(f=>DungeonFactions.allied(room.p,grp(f.gid))))||candidates[0];
    if(!nearest)return visitor(map,at);
    const g=grp(nearest.gid),scouts=advance(g,map,30,20);
    if(scouts.some(f=>inLOS(f.x,f.y)&&dist(tok,f)*ftSq()<=60))return g;
    logl('A patrol passes beyond sight.',at);draw();
    return null;
  }
  // Search outward through connected open cells. Never cross a closed door to place a patrol.
  function approach(){
    const queue=[[ci(tok.x),ci(tok.y),0]],seen=new Set(),occupied=[tok,...party().filter(okPos),...FOES.filter(alive)];
    const far=Math.max(3,Math.round(sq5(8)/Math.abs(cc(1)-cc(0))));
    let best=null;
    for(const [x,y,n] of queue){
      if(seen.has(x+','+y))continue;
      seen.add(x+','+y);
      if(n>=Math.ceil(far/2)&&dist({x:cc(x),y:cc(y)},tok)<=sq5(8)&&standable(x,y)&&
         !occupied.some(a=>ci(a.x)===x&&ci(a.y)===y)){
        best=[x,y];if(n===far)break;
      }
      if(n>=far)continue;
      for(const [i,j] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]])
        if(i>=0&&j>=0&&i<NC&&j<NR&&cc(i)<S.cols&&cc(j)<S.rows&&!stepBlocked(x,y,i,j))queue.push([i,j,n+1]);
    }
    return best;
  }
  function patrol(){
    const spot=approach();
    if(!spot)return null;
    const pool=['rat-giant-sumatran','goblin',SC==='abbey'?'orc':'kobold']
      .filter(id=>GCCMonsterBook.placeable(ADNDBestiary.get(id)));
    if(!pool.length)return null;
    const type=pool[d(pool.length)-1];
    return grp(GCCMonsterBook.placeGroup(type,1,...spot));
  }
  // Exploration has already paid its time. Rest and study preview the same
  // boundaries and pay only up to the first encounter, or finish in takeRest.
  function check(minutes,guards=[],activity='Camp',book=null){
    if(CB||!here()||minutes<=0)return false;
    const exploring=activity==='Walk'||activity==='Search';
    const start=nowAbs()-(exploring?minutes:0);
    for(let elapsed=untilCheck(start);elapsed<=minutes;elapsed+=30){
      const roll=d(6);
      if(SC==='dungeon')logl('Wandering check · '+activity+' · d6 '+roll+(roll===1?' · checking approaches.':' · quiet.'),start+elapsed);
      if(roll!==1)continue;
      let group;
      try{group=SC==='dungeon'?wander(start+elapsed):patrol();}
      catch(e){
        toast('Patrol could not be saved. '+e.message);
        return !exploring;
      }
      if(!group){
        if(SC==='dungeon')logl('No contact on this floor.',start+elapsed);
        continue;
      }
      const guard=guards.length?guards[Math.floor((elapsed-1)/120)%guards.length]:null;
      if(!exploring){
        addMinutes(CUR,elapsed);
        if(activity==='Camp')logSceneRest(start,elapsed,guards,true);
        if(book?.track)consume(book,elapsed);
        logl(activity+' interrupted after '+elapsed+' minutes. '+(guard?ESC(guard.name)+' sounds the alarm.':'No lookout on duty.'));
      }else if(SC!=='dungeon')logl('Wandering encounter during '+activity.toLowerCase()+' · d6 rolled 1.');
      if(group.gmOnly){
        const message='GM resolution · '+group.name+' × '+group.number;
        logl(ESC(message));toast(message);
      }else startCombat(group,null,true,!!guard,SC==='dungeon');
      saveChar(CUR);saveRet();savePos();hud();draw();
      return true;
    }
    return false;
  }
  function explore(minutes,activity){
    if(!here()||CB)return false;
    const nearby=noticedBy(activity)||(SC==='dungeon'?noise(activity):activity==='Search'&&heard(20));
    if(nearby){startCombat(nearby,null,true);if(CB)return true;}
    return check(minutes,[],activity);
  }
  function consume(b,interrupted=0){
    // A failed attempt retains its elapsed time across reloads and camp sites.
    let units=1;
    if(interrupted){
      const total=Math.max(0,Number(b.campMinutes)||0)+interrupted;
      units=Math.floor(total/1440);
      b.campMinutes=total%1440;
    }
    const short=b.food<units||b.water<units;
    if(units)for(const k of ['food','water'])b[k]=Math.max(0,(+b[k]||0)-units);
    // An interruption can advance the clock past midnight after b was read.
    // Merge only supply changes into the freshly settled field book.
    try{
      const latest=read();
      latest.food=b.food;latest.water=b.water;
      if(interrupted)latest.campMinutes=b.campMinutes;
      GHSave.setItem(key(),JSON.stringify(latest));
    }catch{toast('Cannot save camp supplies.');return false;}
    if(units)logl((short?'Short supplies. ':'')+b.food+' food / '+b.water+' water left.');
    return true;
  }
  function camp(minutes){
    const guards=$('rest-watch')?.checked?roster():[];
    if(guards.length<2)guards.length=0;
    let b;
    try{b=read();}catch{toast('Cannot read camp supplies.');return null;}
    lightOut(true);saveChar(CUR);
    if(check(minutes,guards,'Camp',b))return null;
    if(b.track&&!consume(b))return null;
    const duty=new Map();
    for(let t=0;guards.length&&t<minutes;t+=120){
      const c=guards[t/120%guards.length].ch;
      duty.set(c,(duty.get(c)||0)+Math.min(120,minutes-t));
    }
    const slept=c=>minutes-(duty.get(c)||0)>=REST_MIN;
    slept.guards=guards;
    return slept;
  }
  return {here,panel,camp,check,explore,heard,noise};
})();
