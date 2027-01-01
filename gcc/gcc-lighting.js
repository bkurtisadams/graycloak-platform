// One absolute deadline per ignition or pint. Inventory saves carry the timed
// instance so cancelled purchases and travel retries cannot spend fuel twice.
globalThis.GHLighting=(()=>{
  const E=GHEffects;
  E.define('torch_light',{category:'equipment',name:'Torch'});
  E.define('lantern_light',{category:'equipment',name:'Lantern'});
  E.define('spell_light',{category:'spell',name:'Light'});
  const lamp=r=>/lantern/i.test(r.name);
  function carried(items,row){
    for(let n=0;row&&n<8;n++){
      if(row.away||row._nocarry)return false;
      if(!row.in)return true;
      row=items.find(r=>r._id===row.in);
    }
    return false;
  }
  const lit=r=>r?.st?.lit&&!r.treasure&&(/^torch/i.test(r.name)||lamp(r));
  function ignite(c,r,minute){
    const lantern=lamp(r),beam=lantern&&/bull'?s?-?eye/i.test(r.name);
    const fuel=Number(lantern?r.st.fuel:r.st.burn);
    r._id||=E.newId();
    const id=String(r._id);
    r.st.travelThrough=minute;
    return r.st.lightFx=E.instance(String(c._id),{
      type:lantern?'lantern_light':'torch_light',sourceId:id,targetId:id,
      duration:E.tick(fuel),data:{scope:'equipment-light',beam,radiusFt:beam?80:lantern?30:40}
    },E.tick(minute));
  }
  function refill(c){
    const oil=c.items.filter(r=>/^oil \(lamp\)|^(flask of )?oil$/i.test(r.name)&&
      +(r.qty??1)>0&&carried(c.items,r));
    const o=oil.find(r=>!r.in)||oil[0];
    if(!o)return false;
    if(+o.qty>1)o.qty--;
    else c.items.splice(c.items.indexOf(o),1);
    return true;
  }
  function burn(c,from,to,notes,spent){
    let changed=false;
    for(const r of [...(c.items||[])]){
      if(!lit(r)||!carried(c.items,r))continue;
      const st=r.st,lantern=lamp(r),field=lantern?'fuel':'burn';
      const last=Number.isSafeInteger(st.travelThrough)?st.travelThrough:from;
      if(to<last||to===last&&st.lightFx)continue;
      const name=c.characterName||'Traveler';
      changed=true;
      // Legacy saves know only the remaining quantity. Clock alignment alone
      // never spends oil. Resume a paused carrier with the saved remainder.
      if(!st.lightFx||last<from){
        if(!(st[field]>0)){st.lit=false;continue}
        ignite(c,r,Math.max(from,last));
      }
      while(st.lit){
        const end=E.time(st.lightFx.expiresAt).minute;
        st[field]=Math.max(0,end-to);
        st.travelThrough=to;
        if(end>to)break;
        spent.push(st.lightFx);
        delete st.lightFx;
        if(lantern&&refill(c)){
          notes.push({at:end,text:name+' refilled a lantern using 1 pint of oil.'});
          st.fuel=240;
          ignite(c,r,end);
        }else{
          st.lit=false;
          if(!lantern)c.items.splice(c.items.indexOf(r),1);
          notes.push({at:end,text:name+(lantern?'’s lantern ran out of oil.':'’s torch burned out.')});
        }
      }
    }
    return changed;
  }
  function publish(c,minute,spent=[]){
    if(!c?._id||!c.items)return;
    const records=[...spent];
    for(const r of c.items){
      if(lit(r)&&r.st.lightFx&&carried(c.items,r))records.push(r.st.lightFx);
    }
    E.reconcile(String(c._id),'equipment-light',records,minute);
  }
  function magic(holder,owner,target,minute,reason){
    const scope='spell-light:'+target,records=[];
    if(reason==='restore')E.restoreSpells(holder,owner,target,scope,'lightFx',e=>e.k==='light',minute);
    for(const e of holder.fx||[]){
      if(e.k!=='light'||e.until<=minute)continue;
      if(!e.lightFx)e.lightFx=E.instance(owner,{
        type:'spell_light',sourceId:e.casterId||(e.src==='the GM'?'gm':target),targetId:target,
        duration:E.tick(e.until-minute),data:{scope,radiusFt:20,source:e.src||'',level:e.lvl??null}
      },E.tick(minute));
      const fx=e.lightFx;
      fx.expiresAt=E.tick(e.until);
      fx.duration=fx.expiresAt-fx.startedAt;
      fx.status=e.off?'suppressed':'active';
      records.push(fx);
    }
    E.reconcile(owner,scope,records,minute,reason);
  }
  return Object.freeze({ignite,burn,publish,magic,carried,lit});
})();
