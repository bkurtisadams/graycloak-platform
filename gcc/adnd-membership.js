// Play eligibility is narrower than sheet access. Never prune the saved company.
window.ADNDMembership=(()=>{
  const id=r=>String(r?._id||r?._ref?._id||'');
  let raw,scope,camp,refs;
  function refresh(){
    const cp=ADNDWhere.camp();
    let data=null;
    try{if(cp)data=localStorage.getItem('gcc-campaigns')}catch{}
    if(refs&&scope===cp&&raw===data)return;
    raw=data;scope=cp;refs=new Map();camp=null;
    try{camp=JSON.parse(data)?.find(c=>String(c.id)===String(cp))}catch{}
    for(const r of camp?.characters||[]){
      const k=id(r);
      if(k)refs.set(k,refs.has(k)?{conflict:true}:{...r._ref,...r});
    }
  }
  function reason(c,player){
    refresh();
    const k=id(c),r=refs.get(k);
    if(!k||r?.conflict)return 'Check campaign roster';
    if(r?.isTeam||c.isTeam)return 'Team';
    if(r?.henchman||r?.henchmanOf||r?.pendingService||c.henchmanOf||c.pendingService)return 'In service';
    if((r?.role||c.actorType||c.charType)==='npc'||(!r?.role&&!c.actorType&&c.characterType&&c.characterType!=='player'))return 'NPC';
    const uid=typeof GCCAuth!=='undefined'&&GCCAuth.getUser?.()?.uid;
    const joined=uid&&scope&&localStorage.getItem('gcc-joined-'+scope+'-'+uid)===k;
    if(r?.reserve??(camp?.playerReserve?.[player||(joined?uid:'')]))return 'Inactive';
    return '';
  }
  function withPC(m,owner){
    if(m.away||m.leftBehind||m.reserve)return false;
    refresh();
    if(m.campaignId&&String(m.campaignId)!==String(scope))return false;
    if(m.kind!=='henchman')return true;
    const r=refs.get(String(m.id))||(id(m.ch)!==String(owner)&&refs.get(id(m.ch)));
    if(!r)return true; // local recruit or a shared company awaiting its roster
    if(r.reserve||r.conflict||r.isTeam)return false;
    if(r.henchmanOf)return String(r.henchmanOf)===String(owner);
    return !m.campaign&&!m.linked&&!r.pendingService;
  }
  function mount(m,ret,owner){
    if(!withPC(m,owner))return false;
    if(!m.ownerId||String(m.ownerId)===String(owner))return true;
    const h=ret.members?.find(x=>String(x.id)===String(m.ownerId)||id(x.ch)===String(m.ownerId));
    return !h||withPC(h,owner);
  }
  function travellers(group){
    return (group?.roster||[]).filter(k=>!reason({_id:k},group.members?.[k]));
  }
  // Death prevents entry, not roster visibility or a GM's access to the record.
  const dead=c=>c?.hpCurrent!=null&&Number(c.hpCurrent)<=-10;
  return {reason,dead,withPC,mount,travellers};
})();
