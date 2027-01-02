// EF10. Shared by the scene and travel sheets. Rules-owned effects are
// edited through their existing actor actions. GM notes have no modifiers.
globalThis.GHEffectPanel=(()=>{
  'use strict';
  const E=GHEffects;
  E.define('gm_condition',{name:'GM condition',category:'gm'});
  const scope=id=>'gm-conditions:'+id;
  const active=E.active;
  // Token badges read these rows on every draw. Invalidate on writes,
  // campaign time changes and cross-tab updates rather than re-reading
  // the entire effect book for every token in every frame.
  const cache=new Map();
  E.subscribe(({owner})=>cache.delete(owner));
  for(const event of ['storage','pageshow','gcc-sync-ready'])
    globalThis.addEventListener?.(event,()=>cache.clear());
  function summary(owner,targetId,minute){
    let entry=cache.get(owner);
    if(!entry||entry.minute!==minute){
      entry={minute,rows:E.list(owner).filter(e=>e.type==='gm_condition'||e.type==='gear_load')};
      cache.set(owner,entry);
    }
    const rows=entry.rows.filter(e=>e.targetId===targetId);
    const load=rows.find(e=>e.type==='gear_load');
    const notes=rows.filter(e=>e.type==='gm_condition').map(e=>({
      id:e.id,instanceId:e.id,grp:e.status==='suppressed'?'off':'temp',name:e.name,
      does:e.data.detail,src:e.data.source,dur:'Until removed',manual:true,on:e.status==='active'
    }));
    return {load,notes};
  }
  function manual(c,action,id,values){
    const {owner,target,minute}=c;
    const rows=E.list(owner,{targetId:target,type:'gm_condition'});
    const fx=rows.find(e=>e.id===id);
    if(action==='addgo'){
      rows.push(E.instance(owner,{type:'gm_condition',targetId:target,sourceId:'gm',
        name:values.name,duration:values.minutes==null?null:E.tick(values.minutes),
        data:{scope:scope(target),detail:values.detail,source:values.source}},E.tick(minute)));
    }else{
      if(!fx)throw Error('Condition already ended. Reopen the sheet.');
      if(action==='toggle')fx.status=fx.status==='active'?'suppressed':'active';
      if(action==='del')rows.splice(rows.indexOf(fx),1);
      if(action==='save'){
        fx.expiresAt=values.minutes==null?null:E.tick(minute+values.minutes);
        fx.duration=fx.expiresAt==null?null:fx.expiresAt-fx.startedAt;
      }
    }
    E.reconcile(owner,scope(target),rows,minute,'GM removed');
  }
  function render(c){
    const {ui,gm,esc,owner,target,minute,rows}=c;
    const book=E.list(owner,{history:true}).filter(e=>gm||e.visibility!=='gm');
    const records=new Map(book.map(e=>[e.id,e]));
    const time=t=>{
      const {minute:m,segment}=E.time(t);
      if(m<364*1440)return 'Unknown campaign date';
      const d=GHTime.parts(m);
      return c.date(d)+' · '+GHTime.format(d.min)+(segment?' · seg '+(segment+1):'');
    };
    const short=n=>n>=60?Math.floor(n/60)+'h'+(n%60?' '+n%60+'m':''):n+' min';
    const button=(a,id,label,instance='')=>'<button type="button" data-fx="'+a+'" data-id="'+esc(id)+'" data-instance="'+esc(instance)+'">'+esc(label)+'</button>';
    const items=new Set((c.actor?.items||[]).map(r=>String(r._id)));
    const history=book.filter(e=>!active(e)&&(e.targetId===target||
      (e.data.scope==='equipment-light'&&items.has(e.targetId)))).reverse().sort((a,b)=>b.endedAt-a.endedAt);
    const seen=new Set(rows.map(r=>r.instanceId||r.id));
    for(const e of book){
      if(!active(e)||e.targetId!==target||seen.has(e.id))continue;
      if(e.category==='combat'){
        rows.push({id:e.id,instanceId:e.id,grp:e.status==='suppressed'?'supp':'temp',
          name:e.name,src:'Combat',does:e.type==='combat_rout'?'Fleeing':'Cannot charge again yet',
          dur:'Until combat ends'});
        continue;
      }
      if(e.category!=='equipment')continue;
      const item=c.actor?.items?.find(r=>String(r._id)===e.sourceId);
      if(!item||(!gm&&item.unid))continue;
      rows.push({id:e.id,grp:e.status==='suppressed'?'supp':'passive',name:e.name,
        src:item.name,does:e.status==='suppressed'?'Currently grants no benefit':'',dur:'While equipped'});
    }
    function row(r){
      const fx=records.get(r.instanceId||r.id),id=r.id,ref=fx?.id||'';
      const left=fx?.expiresAt!=null?Math.max(0,Math.ceil(fx.expiresAt/10-minute)):null;
      const duration=left!=null?short(left)+' left':r.dur;
      const details=fx?'<details><summary>Timing &amp; source</summary><div>Started '+esc(time(fx.startedAt))+
        (fx.expiresAt!=null?'<br>Ends '+esc(time(fx.expiresAt))+' · '+esc(short(Math.ceil(fx.duration/10)))+' total':'<br>No scheduled expiry')+
        (gm?'<br>Source ID '+esc(fx.sourceId)+'<br>Effect ID '+esc(ref):'')+'</div></details>':'';
      let tools='';
      if(gm&&r.diagnosis)tools=button('resolve',id,'Resolve disease',ref);
      if(gm&&(r.rec||r.manual)){
        tools=button('toggle',id,r.on===false?'Resume':'Suppress',ref);
        if(r.manual||!['shadowDrain','petrified'].includes(r.k))tools+=button('edit',id,'Duration',ref);
        tools+=button('del',id,'Remove',ref);
        if(ui.edit===id)tools+='<label>Minutes left <input type="number" min="1" step="1" id="fx-min" value="'+(left??r.mins??'')+'"></label>'+
          (r.manual?'<small>Blank keeps it open-ended.</small>':'')+button('save',id,'Apply',ref);
      }
      return '<article class="ef-row" data-record="'+esc(ref)+'"><div><strong>'+
        (r.k&&c.hasCard(r.k)?button('card',id,r.name):esc(r.name))+'</strong>'+
        (r.does?'<div>'+esc(r.does)+'</div>':'')+'<small>'+esc(r.src||'—')+'</small>'+details+'</div>'+
        '<div class="ef-time">'+esc(duration||'')+'</div>'+(tools?'<div class="ef-tools">'+tools+'</div>':'')+'</article>';
    }
    const groups=[['temp','Temporary'],['passive','Passive'],['off','Inactive'],['supp','Suppressed']];
    const body=groups.map(([key,name])=>{
      const list=rows.filter(r=>r.grp===key),open=ui.open[key];
      return '<section>'+button('fold',key,(open?'▾ ':'▸ ')+name+' ('+list.length+')')+
        (open?list.map(row).join(''):'')+'</section>';
    }).join('');
    const add=gm&&ui.add?'<div class="ef-add"><label>Effect <select id="fx-new">'+Object.entries(c.spells).map(([k,name])=>'<option value="'+esc(k)+'">'+esc(name)+'</option>').join('')+
      '<option value="manual">GM condition</option></select></label><label>Source <input id="fx-source" maxlength="80" placeholder="the GM"></label>'+
      '<label>Minutes <input type="number" id="fx-newmin" min="1" step="1" value="10"></label>'+
      '<label hidden id="fx-amount-label"><span></span> <input type="number" min="1" step="1" id="fx-amount"></label>'+
      '<div hidden id="fx-note"><label>Name <input id="fx-name" maxlength="80"></label><label>Description <input id="fx-detail" maxlength="240"></label>'+
      '<small>For GM adjudication only. Leave minutes blank for no expiry.</small></div>'+button('addgo','','Apply effect')+'</div>':'';
    const size=E.pageSize;
    ui.page=Math.min(ui.page||0,Math.max(0,Math.ceil(history.length/size)-1));
    const start=ui.page*size,end=Math.min(start+size,history.length);
    const archive=history.length?'<details class="ef-history"'+(ui.historyOpen?' open':'')+'>'+
      '<summary>Effect history · '+(start+1)+'–'+end+' of '+history.length+'</summary>'+
      (history.length>size?'<div class="ef-tools">'+
        (start?button('history','newer','Newer'):'')+
        (end<history.length?button('history','older','Older'):'')+'</div>':'')+
      history.slice(start,end).map(e=>'<div><b>'+esc(e.name)+'</b> · '+esc(e.endReason||e.status)+
        '<small>'+esc(time(e.startedAt))+' → '+esc(time(e.endedAt))+'</small></div>').join('')+'</details>':'';
    return '<div class="ef-panel"><header><div><b>'+esc(c.name)+'</b><small>'+esc(time(E.tick(minute)))+esc(globalThis.GHEffectSync?' · '+GHEffectSync.status(owner):'')+'</small></div>'+
      (gm?button('add','',ui.add?'Cancel':'+ Add effect'):'')+'</header>'+add+'<div role="alert"></div>'+body+
      archive+'</div>';
  }
  function bind(c){
    const {win,ui}=c,$=s=>win.querySelector(s);
    const value=s=>$(s).value.trim();
    function number(s,optional=false){
      if(optional&&value(s)===''&&!$(s).validity.badInput)return null;
      const n=Number(value(s));
      if(!Number.isSafeInteger(n)||n<1||!Number.isSafeInteger((n+c.minute)*10))throw Error('Enter a positive whole number.');
      return n;
    }
    const select=$('#fx-new');
    if(select)select.onchange=()=>{
      const k=select.value;
      $('#fx-note').hidden=k!=='manual';
      $('#fx-amount-label').hidden=!['str','mirror'].includes(k);
      $('#fx-amount-label span').textContent=k==='str'?'Strength bonus':'Images';
    };
    win.querySelectorAll('.ef-panel [data-fx]').forEach(b=>b.onclick=()=>{
      const {fx:a,id,instance}=b.dataset,k=id.startsWith('fx:')?id.slice(3):'';
      try{
        ui.historyOpen=!!$('.ef-history')?.open;
        if(a==='history'){
          ui.page=Math.max(0,(ui.page||0)+(id==='older'?1:-1));
          c.refresh();
          $('.ef-history')?.scrollIntoView({block:'nearest'});
          return;
        }
        if(a==='fold')ui.open[id]=!ui.open[id];
        else if(a==='card')ui.card=ui.card===k?'':k;
        else if(!c.isGM())return;
        else if(a==='edit')ui.edit=ui.edit===id?'':id;
        else if(a==='add')ui.add=!ui.add;
        else{
          const current=c.current();
          if(current.owner!==c.owner||current.target!==c.target||current.minute!==c.minute)throw Error('The sheet or time changed. Reopen Effects.');
          const r=current.rows.find(x=>x.id===id);
          if(a!=='addgo'&&(!r||instance&&instance!==(r.instanceId||r.id)))throw Error('That effect changed. Reopen Effects.');
          if(a==='addgo'){
            const key=select.value,source=value('#fx-source')||'the GM',minutes=number('#fx-newmin',key==='manual');
            if(key==='manual'){
              const name=value('#fx-name');
              if(!name)throw Error('Enter a condition name.');
              manual(c,a,id,{minutes,name,source,detail:value('#fx-detail')});
            }else if(Object.hasOwn(c.spells,key)){
              const extra={casterId:'gm'};
              if(['str','mirror'].includes(key))extra.n=number('#fx-amount');
              c.add(key,minutes,source,extra);
            }
            ui.add=false;
          }else if(r.manual)manual(c,a,id,{minutes:a==='save'?number('#fx-min',true):null});
          else if(a==='resolve'&&r.diagnosis)c.resolve(id);
          else if(r.rec){
            if(a==='toggle')c.toggle(k);
            if(a==='del')c.drop(k);
            if(a==='save')c.retime(k,number('#fx-min'));
          }
          ui.edit='';c.redraw();
        }
        c.refresh();
      }catch(e){$('.ef-panel [role=alert]').textContent=e.message;}
    });
  }
  return Object.freeze({summary,render,bind});
})();
