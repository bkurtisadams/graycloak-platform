// Dungeon camps use scene combat and the same per-party supply units as the field book.
window.DungeonRest=(()=>{
  const here=()=>SCENES[SC]?.dungeon||ADNDLocations.get(SC)?.kind==='dungeon';
  const key=()=>ADNDWhere.scoped('gh-field-book',CUR._id);
  const read=()=>JSON.parse(GHSave.getItem(key())||'{}')||{};
  function roster(){
    const list=recovering()?[]:[{name:firstName(),ch:CUR}];
    for(const m of party())if(!m.dead&&!m.fallen&&!m.stay&&okPos(m)&&fitToFight(m))
      list.push({name:aFirst(m),ch:m.ch});
    return list;
  }
  function panel(){
    if(!here())return '';
    const people=roster();
    let supplies='Field book supply tracking off';
    try{
      const b=read();
      if(b.track)supplies='One food and water per completed rest · '+(+b.food||0)+' food / '+(+b.water||0)+' water left';
    }catch{ supplies='Field book unavailable'; }
    return '<div style="margin-top:10px;color:var(--gold)">Dungeon camp · 1 in 6 every 30 minutes</div>'+
      '<div>Light put out before sleeping. '+supplies+'.</div>'+
      (people.length<2?'No rotating watch available.':
      '<label><input type="checkbox" id="rest-watch" checked> Rotate every two hours · '+people.map(p=>ESC(p.name)).join(' → ')+
      '</label><div>One fewer surprise segment. Watch duty does not count toward four hours of sleep.</div>');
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
  function check(minutes,guards){
    for(let elapsed=30-nowAbs()%30;elapsed<=minutes;elapsed+=30){
      if(d(6)!==1)continue;
      const spot=approach();
      if(!spot)break;
      const pool=['rat-giant-bigger','goblin',SC==='abbey'?'orc':'kobold'].filter(id=>GCCMonsterBook.playable(ADNDBestiary.get(id)));
      const type=pool[d(pool.length)-1];
      let gid;
      try{
        gid=GCCMonsterBook.placeGroup(type,1,...spot);
      }catch(e){toast('Rest stopped. '+e.message);return true;}
      const guard=guards.length?guards[Math.floor((elapsed-1)/120)%guards.length]:null;
      addMinutes(CUR,elapsed);
      logl('Rest interrupted after '+elapsed+' minutes. '+(guard?ESC(guard.name)+' sounds the alarm.':'No lookout on duty.'));
      startCombat(grp(gid),null,true,!!guard);
      saveChar(CUR);saveRet();savePos();hud();draw();
      return true;
    }
    return false;
  }
  function camp(minutes){
    const guards=$('rest-watch')?.checked?roster():[];
    if(guards.length<2)guards.length=0;
    let b;
    try{b=read();}catch{toast('Cannot read camp supplies.');return null;}
    lightOut(true);saveChar(CUR);
    if(check(minutes,guards))return null;
    if(b.track){
      const short=!(b.food>0&&b.water>0);
      for(const k of ['food','water'])b[k]=Math.max(0,(+b[k]||0)-1);
      try{GHSave.setItem(key(),JSON.stringify(b));}catch{toast('Cannot save camp supplies.');return null;}
      logl((short?'Short supplies. ':'')+b.food+' food / '+b.water+' water left.');
    }
    const duty=new Map();
    for(let t=0;guards.length&&t<minutes;t+=120){
      const c=guards[t/120%guards.length].ch;
      duty.set(c,(duty.get(c)||0)+Math.min(120,minutes-t));
    }
    return c=>minutes-(duty.get(c)||0)>=REST_MIN;
  }
  return {here,panel,camp,check};
})();
