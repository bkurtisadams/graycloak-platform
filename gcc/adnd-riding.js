// Ground travel and aerial estimates. The scene's tactical movement remains on foot.
window.ADNDRiding=(()=>{
  const key=(id,member)=>ADNDWhere.scoped(member?'gcc-ride-member-'+encodeURIComponent(member):'gcc-ride',id);
  const read=(id,member)=>localStorage.getItem(key(id,member))||'';
  function write(id,value,member){
    try{localStorage.setItem(key(id,member),value);return true}catch{return false}
  }
  const beasts={war_horse_heavy:'horse-heavy',war_horse_medium:'horse-medium',war_horse_light:'horse-light',draft_horse:'horse-draft',palfrey:'horse-light',rouncey:'horse-light',nag:'horse-wild',pony:'horse-pony',mule:'mule',hippogriff:'hippogriff'};
  function available(m){
    return !m.dead&&!m.fallen&&!m.carried&&!m.away&&!m.leftBehind&&
      !((m.ch?.hpCurrent??m.hp)!=null&&(m.ch?.hpCurrent??m.hp)!==''&&+(m.ch?.hpCurrent??m.hp)<=0);
  }
  function owner(pc,ret,m){
    const key=String(m.ownerId||pc._id);
    if(key===String(pc._id))return pc.characterName||'PC';
    const h=(ret.members||[]).find(x=>String(x.id)===key||String(x.ch?._id)===key);
    return h?.name||h?.ch?.characterName||'Owner unavailable';
  }
  function mounts(pc,ret,member='',load){
    if(!pc)return [];
    ret=ret||JSON.parse(localStorage.getItem('gcc-retinue-'+pc._id)||'{}');
    const items=pc.items||[];
    function weight(r,seen=new Set()){
      if(seen.has(r))return 0;
      seen.add(r);
      if(+r.cap>0&&r.fixW!=null&&r.fixW!=='')return +r.fixW;
      return ((+r.weight||0)*(+r.qty||1)+Object.values(r.coins||{}).reduce((a,b)=>a+Number(b),0))/10+
        (r._id?items.filter(x=>x.in===r._id&&!x.away&&!x._nocarry).reduce((a,x)=>a+weight(x,seen),0):0);
    }
    const riders=(ret.members||[]).filter(m=>m.kind==='henchman'&&m.ch&&(!window.ADNDMembership||ADNDMembership.withPC(m,pc._id))&&available(m));
    const who=member?riders.find(m=>String(m.id)===member)?.ch:pc;
    if(!who||(member&&!Number.isFinite(load)))return [];
    const taken=new Map();
    for(const [id,name] of [['',pc.characterName||'PC'],...riders.map(m=>[String(m.id),m.name||m.ch.characterName])]){
      const mount=read(pc._id,id);
      if(mount&&id!==member)taken.set(mount,name);
    }
    const rider=parseFloat(who.weight)||150;
    const gear=member?load/10:pc._load!=null?pc._load/10:items.filter(r=>!r.in&&!r.away&&!r._nocarry).reduce((a,r)=>a+weight(r),0)+
      ['CP','SP','EP','GP','PP'].reduce((a,k)=>a+(+pc['wealth'+k]||0),0)/10;
    return (ret.mounts||[]).filter(m=>beasts[m.type]&&(!window.ADNDMembership||ADNDMembership.mount(m,ret,pc._id))&&available(m)&&+m.hp>0).map(m=>{
      const d=ADNDEquipment.SUPPLIES[m.type==='hippogriff'?'war_horse_heavy':m.type];
      const cargo=items.filter(r=>String(r.away?.hold)===String(m.id)&&!r.in).reduce((a,r)=>a+weight(r),0);
      const total=rider+gear+cargo,base=Number(ADNDBestiary.get(beasts[m.type])?.move)/10;
      const move=total>d.maxLoad?0:Math.floor(base*(total>d.carry ? .5 : 1));
      const baseFly=(ADNDBestiary.get(beasts[m.type])?.fly||0)/10;
      return {id:String(m.id),name:m.name||d.name,baseFly,easy:d.carry,fly:loadedFlight(baseFly,total,d.carry,d.maxLoad),move,total,limit:d.maxLoad,rider,gear,cargo,taken:taken.get(String(m.id)),estimated:!parseFloat(who.weight)};
    });
  }
  // Missing choice is distinct from an explicit dismount (empty string).
  function defaultRide(pc,ret,member,load){
    if(localStorage.getItem(key(pc._id,member))!==null)return;
    const rider=member?ret.members.find(h=>String(h.id)===member)?.ch:pc;
    if(!rider||!available(rider))return;
    const owned=(ret.mounts||[]).filter(m=>{
      const owner=String(m.ownerId||pc._id);
      const mine=member?owner===member||(owner!==String(pc._id)&&owner===String(rider._id)):owner===String(pc._id);
      return mine&&beasts[m.type]&&!['draft_horse','mule'].includes(m.type)&&available(m);
    });
    if(owned.length!==1)return;
    const choice=mounts(pc,ret,member,load).find(m=>m.id===String(owned[0].id));
    if(choice&&!choice.taken&&choice.move>0)write(pc._id,choice.id,member);
  }
  function selected(pc,ret,member='',load){
    const id=read(pc._id,member);
    return id?mounts(pc,ret,member,load).find(m=>m.id===id&&!m.taken):null;
  }
  function pace(card,others=[]){
    const cards=[card,...others],blocked=[];
    for(const c of cards){
      if(!c||c.status==='dead'||(Number.isFinite(c.hp)&&c.hp<=0))continue;
      for(const f of [c,...(c.followers||[])])if(f.move===0&&!(Number.isFinite(f.hp)&&f.hp<=0))blocked.push(f.name);
    }
    return blocked.length?{move:0,who:blocked}:ADNDParty.pace(cards);
  }
  function flight(pc,ret){
    const rows=[],used=new Set();
    const add=(name,fly,reason)=>rows.push({name:name||'Traveller',fly:fly||0,reason:reason||''});
    function rider(name,member,load){
      const m=selected(pc,ret,member,load);
      if(m)used.add(m.id);
      add(name,m?.fly,!m?'Choose a mount':!m.move?'Overloaded':!m.fly?m.name+' cannot fly':'');
    }
    rider(pc.characterName,'',pc._load);
    for(const m of ret.members||[]){
      if(m.dead||m.away||m.leftBehind||(window.ADNDMembership&&!ADNDMembership.withPC(m,pc._id)))continue;
      const r=pc._travelRiders?.find(x=>x.member===String(m.id));
      if(r&&available(m))rider(r.name,r.member,r.load);
      else add(m.name,0,'Needs a flying mount');
    }
    // Unridden animals must be able to accompany the party under their own power.
    for(const m of ret.mounts||[]){
      if((window.ADNDMembership&&!ADNDMembership.mount(m,ret,pc._id))||used.has(String(m.id))||m.dead||m.away||m.leftBehind)continue;
      const option=mounts(pc,ret).find(x=>x.id===String(m.id));
      const fly=option?loadedFlight(option.baseFly,option.cargo,option.easy,option.limit):0;
      add(m.name,fly,fly?'':'Cannot accompany flight');
    }
    return rows;
  }
  function loadedFlight(speed,weight,easy,limit){
    return weight>limit?0:Math.floor(speed*(weight>easy?.5:1));
  }
  function estimate(rows,points,departure){
    const speed=rows.length?Math.min(...rows.map(r=>r.fly)):0;
    if(!(speed>0))return null;
    const miles=points.slice(1).reduce((sum,p,i)=>sum+3*GCCSubhexTravel.dist(points[i],p),0);
    const minutes=Math.ceil(miles*180/speed);
    // Assume rested mounts, 8 AM starts after camping and a hard 8 PM halt.
    let clock=departure,left=minutes,rest=0,nights=0,day=0;
    while(left>0){
      const time=clock%1440;
      if(time<480){clock+=480-time;continue}
      if(time>=1200||day>=540){
        clock+=1440-time+480;nights++;day=0;continue;
      }
      const leg=Math.min(left,180,1200-time);
      clock+=leg;day+=leg;left-=leg;
      if(left&&leg===180&&day<540&&time+leg+60<1200){clock+=60;rest+=60}
      else if(left&&time+leg+60>=1200)day=540;
    }
    return {miles,speed,minutes,rest,nights,arrival:clock};
  }
  return {flight,loadedFlight,estimate,defaultRide,owner,mounts,read,write,selected,available,pace};
})();
