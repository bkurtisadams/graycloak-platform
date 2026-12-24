// Dungeon camps use scene combat and the same per-party supply units as the field book.
window.DungeonRest=(()=>{
  const here=()=>SCENES[SC]?.dungeon||ADNDLocations.get(SC)?.kind==='dungeon';
  const key=()=>ADNDWhere.scoped('gh-field-book',CUR._id);
  const read=()=>JSON.parse(GHSave.getItem(key())||'{}')||{};
  function roster(){
    const list=recovering()?[]:[{name:firstName(),ch:CUR}];
    for(const m of party())if(!m.dead&&walks(m)&&okPos(m)&&fitToFight(m)&&dist(m,tok)<=sq5(4)&&clearSight(tok,m.x,m.y))
      list.push({name:aFirst(m),ch:m.ch});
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
      if(!active(f)||f.hp<=0||dist(f,tok)>sq5(feet/5))continue;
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
    const pool=['rat-giant-bigger','goblin',SC==='abbey'?'orc':'kobold']
      .filter(id=>GCCMonsterBook.playable(ADNDBestiary.get(id)));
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
      if(roll!==1)continue;
      let group;
      try{group=patrol();}
      catch(e){
        toast('Patrol could not be saved. '+e.message);
        return !exploring;
      }
      if(!group)continue;
      const guard=guards.length?guards[Math.floor((elapsed-1)/120)%guards.length]:null;
      if(!exploring){
        addMinutes(CUR,elapsed);
        if(book?.track)consume(book,elapsed);
        logl(activity+' interrupted after '+elapsed+' minutes. '+(guard?ESC(guard.name)+' sounds the alarm.':'No lookout on duty.'));
      }else logl('Wandering encounter during '+activity.toLowerCase()+' · d6 rolled 1.');
      startCombat(group,null,true,!!guard);
      saveChar(CUR);saveRet();savePos();hud();draw();
      return true;
    }
    return false;
  }
  function explore(minutes,activity){
    if(!here()||CB)return false;
    const nearby=noticedBy(activity)||(activity==='Search'&&heard(20));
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
    try{GHSave.setItem(key(),JSON.stringify(b));}catch{toast('Cannot save camp supplies.');return false;}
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
    return c=>minutes-(duty.get(c)||0)>=REST_MIN;
  }
  return {here,panel,camp,check,explore,heard};
})();
