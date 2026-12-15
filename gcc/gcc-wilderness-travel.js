// Walking expeditions. The field book belongs to the local character, while
// weather and GM-authored clues belong to the campaign. No inventory writes.
window.GHWild = (() => {
  const key = () => ADNDWhere.scoped('gh-field-book', ADNDWhere.pc || 'gm');
  const secrets = () => 'gh-hidden-sites:' + (ADNDWhere.camp() || 'none');
  function read(k=key()){
    try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; }
  }
  function save(book,k=key()){
    try { localStorage.setItem(k,JSON.stringify(book)); return true; }
    catch { showToast('Could not save the field book. Check browser storage.'); return false; }
  }
  const id = c => c.Q+','+c.R;
  const dayKey = d => [d.year,d.monthIdx,d.day].join('-');
  function weather(d){
    let seed=17;
    for(const ch of (ADNDWhere.camp()||'none')+dayKey(d)) seed=Math.imul(31,seed)+ch.charCodeAt(0);
    const w=GCCWeather.generateDailyWeather({month:d.monthIdx,waterType:'land',rng:_lostMulberry32(seed)});
    const poor=/fog|blizzard|heavy|storm|dust|sleet/i.test(w.sky+' '+w.precipitation.type)||w.wind.speed>=40;
    return {radius:poor?0:1,summary:w.sky+' · '+w.precipitation.type+' · '+w.temperature.low+'–'+w.temperature.high+'°F · '+w.wind.speed+' mph · '+(poor?'Limited visibility':'3 mi visibility')};
  }
  function note(j,message){
    if(!j) return;
    j.log.push({day:j.currentDay,date:{...j.currentDate},type:'road-encounter',message});
  }
  function site(c,d,label,j){
    if(!c || !label) return;
    const b=read(), at=id(c);
    b.sites=[{at,label,date:ghDateLabel(d)},...(b.sites||[]).filter(s=>s.at!==at||s.label!==label)].slice(0,150);
    save(b);
    note(j,label+' · '+at);
  }
  function visit(j,first,last){
    const b=read(), hidden=read(secrets());
    b.visited ||= {};
    for(let k=first;k<=last;k++){
      const c=j.sub.cells[k], at=id(c);
      const landmark=!b.visited[at] && siteAtCell(c.Q,c.R);
      if(landmark && k>0){
        const label=landmark.name || landmark.label;
        note(j,'Reached '+label+' · '+at);
        b.sites=[{at,label,date:ghDateLabel(j.currentDate)},...(b.sites||[])].slice(0,150);
      }
      if(hidden[at] && b.visited[at]?.found!==hidden[at]){
        const label='Discovered '+hidden[at];
        note(j,label+' · '+at);
        showToast(label);
        b.sites=[{at,label,date:ghDateLabel(j.currentDate)},...(b.sites||[])].slice(0,150);
      }
      b.visited[at]={date:dayKey(j.currentDate),found:hidden[at]};
    }
    save(b);
  }
  function navigate(j){
    const b=read();
    if(!b.navigation || j.currentSlotIdx>2) return false;
    const day=dayKey(j.currentDate);
    if(b.checked===day) return false;
    const sub=j.sub, start=sub.i||0;
    // Look ahead only to the end of this day's march, before fog is lifted.
    for(let i=start+1;i<sub.cells.length;i++){
      if(sub.times && sub.times[i]>=ghAbsOf(j.currentDate,'morning')+960) break;
      const c=sub.cells[i];
      if(c.road || b.visited?.[id(c)] || window.GCCFog?.isSubhexRevealed(c.Q,c.R)) continue;
      const roll=GCCLost.checkAndRoll({...j.lostPrefs,terrain:c.t,followingPath:!!j.lostPrefs?.followingFeature});
      if(!roll.rolled) continue;
      b.checked=day; save(b);
      note(j,'Navigation · d10 → '+roll.roll+' · '+(roll.lost?'Lost bearings. Regroup to resume the planned route.':'On course.'));
      if(roll.lost){
        j.status='paused'; j.pauseReason='bearings';
        showToast('Lost bearings off road. Regroup to continue.');
        return true;
      }
      break;
    }
    return false;
  }
  function camp(d,j){
    const b=read(), day=dayKey(d);
    if(b.camped===day) return;
    b.camped=day;
    const watches=(b.watches||[]).filter(Boolean);
    let text='Camp · '+(watches.length?'Watches in order — '+watches.join(', '):'No watch assigned');
    if(b.track){
      const short=b.food<1||b.water<1;
      b.food=Math.max(0,b.food-1); b.water=Math.max(0,b.water-1);
      text+=' · '+b.food+' food / '+b.water+' water left';
      if(short){ text+=' · Short supplies'; showToast('Camp is short of food or water.'); }
    }
    b.lastCamp=ghDateLabel(d)+' · '+text;
    save(b); note(j,text);
  }
  function preview(plan){
    const b=read(), n=plan.camps.length;
    const warning=b.track && Math.min(b.food,b.water)<n;
    return '<div class="rc-sub">'+rcEsc(weather(ghDateFromAbs(plan.departure).date).summary)+'</div>'+
      (b.track?'<div class="'+(warning?'rc-warn':'rc-sub')+'">'+(warning?'Short supplies · ':'')+n+' needed each · '+b.food+' food / '+b.water+' water</div>':'');
  }
  function open(){
    const b=read(), p=partySub(), at=p?id(p):'', gm=document.body.classList.contains('gh-gm');
    const d=state.journey?.currentDate || ghDateFromAbs(window.GHPartyHUD?.departureAbs?.()??pcClockAbs()??ghAbsOf({year:569,monthIdx:15,day:11},'morning')).date;
    const dialog=document.createElement('dialog');
    dialog.id='gh-field';
    const check=(name,label)=>'<label><input type="checkbox" name="'+name+'" '+(b[name]?'checked':'')+'> '+label+'</label>';
    const field=(name,val,type='text')=>'<input aria-label="'+name+'" name="'+name+'" type="'+type+'" '+(type==='number'?'min="0" max="9999" required':'maxlength="70"')+' value="'+rcEsc(String(val??''))+'">';
    dialog.innerHTML='<form><strong>Wilderness · '+rcEsc(ghDateLabel(d))+'</strong><p>'+rcEsc(weather(d).summary)+'</p>'+
      check('navigation','Check bearings in unfamiliar country')+
      '<small>One check per day off road. A failure pauses travel until you regroup.</small>'+
      '<h4>Camp supplies</h4>'+check('track','Track party supplies locally')+
      '<div class="pair"><label>Food '+field('food',b.food??0,'number')+'</label><label>Water '+field('water',b.water??0,'number')+'</label></div>'+
      '<small>One of each feeds the whole party for one night. Shortages warn only. Separate from inventory.</small>'+
      '<h4>Watch order</h4>'+[0,1,2].map(i=>'<label>'+(i+1)+' '+field('watch'+i,b.watches?.[i])+'</label>').join('')+
      '<small>'+rcEsc(b.lastCamp||'Optional names for the camp log.')+'</small>'+
      (gm&&at?'<h4>Hidden site at '+at+'</h4>'+field('site',read(secrets())[at])+'<small>Local campaign only. Discovered on entry. Clear to remove.</small>':'')+
      '<h4>Field book · '+Object.keys(b.visited||{}).length+' hexes visited</h4>'+
      '<section>'+(b.sites||[]).map((s,i)=>'<button type="button" data-pin="'+i+'">'+rcEsc(s.label)+'<small>'+rcEsc(s.date+' · '+s.at)+'</small></button>').join('')+'</section>'+
      '<div class="pair"><button type="button">Cancel</button><button>Save</button></div></form>';
    document.body.append(dialog);
    dialog.onclose=()=>dialog.remove();
    dialog.querySelector('.pair:last-child button').onclick=()=>dialog.close();
    dialog.querySelectorAll('[data-pin]').forEach(btn=>btn.onclick=()=>{
      const [Q,R]=b.sites[Number(btn.dataset.pin)].at.split(',').map(Number);
      const c=GCCSubhexData.subhexSvgCenter(Q,R), point=mapToStage(c.x,c.y);
      const wrap=document.getElementById('map-wrap');
      dialog.close(); clearSubhexDest();
      GHMapHost.setScale('local',true);
      state.panX=wrap.clientWidth/2-point.x*state.zoom;
      state.panY=wrap.clientHeight/2-point.y*state.zoom;
      clampPan(); applyTransform(); scheduleSubhexLayer();
      showToast(btn.firstChild.textContent);
    });
    dialog.querySelector('form').onsubmit=e=>{
      e.preventDefault();
      const f=new FormData(e.target), book=read();
      Object.assign(book,{navigation:f.has('navigation'),track:f.has('track'),food:Number(f.get('food')),water:Number(f.get('water')),watches:[0,1,2].map(i=>f.get('watch'+i).trim())});
      if(gm&&at){
        const sites=read(secrets()), name=f.get('site').trim();
        if(name) sites[at]=name; else delete sites[at];
        if(!save(sites,secrets())) return;
      }
      if(save(book)) dialog.close();
    };
    dialog.showModal();
  }
  return {markers:()=>read().sites||[],open,preview,weather,visit,site,navigate,camp};
})();
