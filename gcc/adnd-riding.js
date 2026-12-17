// Ground travel only. The scene's tactical movement remains on foot.
window.ADNDRiding=(()=>{
  const key=id=>ADNDWhere.scoped('gcc-ride',id);
  const read=id=>localStorage.getItem(key(id))||'';
  function write(id,value){
    try{localStorage.setItem(key(id),value);return true}catch{return false}
  }
  const beasts={war_horse_heavy:'horse-heavy',war_horse_medium:'horse-medium',war_horse_light:'horse-light',draft_horse:'horse-draft',palfrey:'horse-light',rouncey:'horse-light',nag:'horse-wild',pony:'horse-pony',mule:'mule',hippogriff:'hippogriff'};
  function mounts(pc,ret){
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
    const rider=parseFloat(pc.weight)||150;
    const gear=pc._load!=null?pc._load/10:items.filter(r=>!r.in&&!r.away&&!r._nocarry).reduce((a,r)=>a+weight(r),0)+
      ['CP','SP','EP','GP','PP'].reduce((a,k)=>a+(+pc['wealth'+k]||0),0)/10;
    return (ret.mounts||[]).filter(m=>beasts[m.type]&&!m.dead&&+m.hp>0).map(m=>{
      const d=ADNDEquipment.SUPPLIES[m.type==='hippogriff'?'war_horse_heavy':m.type];
      const cargo=items.filter(r=>String(r.away?.hold)===String(m.id)&&!r.in).reduce((a,r)=>a+weight(r),0);
      const total=rider+gear+cargo,base=Number(ADNDBestiary.get(beasts[m.type])?.move)/10;
      const move=total>d.maxLoad?0:Math.floor(base*(total>d.carry ? .5 : 1));
      return {id:String(m.id),name:m.name||d.name,move,total,limit:d.maxLoad,rider,gear,cargo,estimated:!parseFloat(pc.weight)};
    });
  }
  return {mounts,read,write};
})();
