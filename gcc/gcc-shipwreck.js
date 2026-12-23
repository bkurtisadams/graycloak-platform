// Voyage V12. One local round is one minute. Crew sharing a swimming
// profile roll separately but save as cohorts, including on very large ships.
const die=(rng,n)=>1+Math.floor(rng()*n);
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const num=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const water=p=>p.state==='water';
const aboard=p=>p.state==='aboard';
const danger=p=>water(p)||aboard(p);
const total=rows=>rows.reduce((n,p)=>n+p.count,0);
const note=(s,msg)=>{s.log.unshift('R'+s.round+' · '+msg);s.log.length=Math.min(60,s.log.length);};
export function defaults(v){
  const wind=Number(v.lastWeather?.wind?.speed||0),leg=v.legs?.[v.currentLegIdx];
  const small=['rowboat','outrigger','keelboat','sailing_boat'].includes(v.shipId);
  const large=['merchantman','galley_large','galley_war','dromond'].includes(v.shipId);
  return {boats:v.recovery.capsize||small?0:large?3:1,wind,
    sea:wind>35||['storm','hurricane'].includes(v.lastWeather?.voyageEffects?.hazardLevel)?'storm':
      wind>=25?'rough':wind>=13?'choppy':'calm',
    salt:['sea','ocean','coastal','openWater'].includes(leg?.waterType),temp:65,shore:0,
    rescue:0,seats:0,crew:v.crewRequired?v.crewAboard:v.recovery.hands??Math.max(0,10-(v.crewLost||0)),
    save:14,con:12,plan:'boat',current:0};
}
export function profile(h){
  return {id:h.id,name:h.name,down:h.hp===0,hp:h.hp??null,con:12,str:12,level:1,save:14,
    move:12,gear:0,allowance:20,armor:'none',float:0,warm:false,plan:'boat'};
}
export function swim(p,s){
  const metal=['mail','plate','full'].includes(p.armor);
  const magic=p.armor==='magic',leather=magic||p.armor==='leather';
  const load=p.gear+(leather?5:0),light=!load&&!metal;
  const able=!p.down&&!metal&&p.gear<=p.allowance;
  const bonus=p.str>18?3:p.str===18?2:p.str>=16?1:0;
  const speed=able?Math.max(0,(magic?1:Math.floor(p.move*(light?2:1)/3)+bonus)+s.current):0;
  const cold=p.warm?0:s.temp<40?60:s.temp<50?30:s.temp<60?10:0;
  const interval=Math.min(load>=20?5:load>=15?10:load>=10?30:load>=5?60:120,
    cold===60?2:cold===30?10:120,{calm:120,choppy:60,rough:10,storm:10}[s.sea]);
  const tread=p.plan==='tread'||!s.shore||!speed;
  const risk=25+10*(p.checks||0)+(leather?5:0)+2*Math.floor(load/5)-(s.salt?10:0)-
    (tread?15:0)+({calm:-20,choppy:0,rough:15,storm:50}[s.sea])+cold-p.float;
  return {yards:tread?0:speed*10,interval,risk:Math.max(0,Math.min(100,risk)),able,
    endurance:(p.level+p.con)*10*(light?2:1)*(tread?2:1)};
}
function split(s,p,n,state){
  if(!n)return;
  if(n===p.count){p.state=state;return;}
  p.count-=n;
  const cohort=s.people.find(a=>!a.id&&a.state===state&&!danger(a));
  if(cohort)cohort.count+=n;
  else s.people.push({...p,count:n,state});
}
function test(s,p,rng,sides,threshold,kind,fail,state){
  let n=0,last;
  for(let i=0;i<p.count;i++){last=die(rng,sides);if(fail(last,threshold))n++;}
  note(s,p.name+' · '+kind+' '+(p.count===1?'d'+sides+' '+last+' vs '+threshold:n+'/'+p.count+' failed at '+threshold)+(n?' · '+state:' · safe'));
  split(s,p,n,state);
}
function sink(s,rng){
  note(s,s.capsize?'Capsize · no boats can launch.':'The wreck goes under.');
  for(const p of s.people.filter(aboard)){
    test(s,p,rng,20,p.save,'Death save',(r,t)=>r<t,s.capsize?'trapped':'drowned');
    if(aboard(p)){p.state='water';p.plan='swim';}
  }
}
function complete(s){
  if(!s.people.some(danger))s.phase='report';
  return s;
}
export function begin(v,options,heroes,rng=Math.random){
  const rec=v.recovery;
  check(v.shipSank&&rec?.phase==='setup','No wreck awaiting orders.');
  const o={...defaults(v),...options};
  check(num(o.crew,0,10000)&&(!v.crewRequired||o.crew===v.crewAboard)&&num(o.boats,0,50)&&
    num(o.temp,20,120)&&num(o.current,-6,6)&&num(o.shore,0,100000)&&num(o.rescue,0,1440)&&
    num(o.seats,0,10000)&&!!o.seats===!!o.rescue&&['calm','choppy','rough','storm'].includes(o.sea),'Check crew, water and rescue settings.');
  check(new Set(heroes.map(h=>h.id)).size===heroes.length&&heroes.every(h=>h.id)&&
    rec.heroes.every(h=>heroes.some(x=>x.id===h.id&&x.down===(h.hp===0))),'Verify the PCs aboard.');
  const people=heroes.map(h=>({...h,count:1}));
  if(o.crew)people.push({...profile({id:'',name:'Crew'}),count:o.crew,con:o.con,save:o.save,plan:o.plan});
  for(const p of people){
    check(num(p.con,1,25)&&num(p.save,1,20)&&num(p.str,1,25)&&num(p.level,1,100)&&num(p.move,1,48)&&
      num(p.float,0,50)&&num(p.gear,0,500)&&num(p.allowance,0,500)&&
      ['none','leather','mail','plate','full','magic'].includes(p.armor)&&
      ['boat','swim','tread','stay'].includes(p.plan),'Check the survival profile for '+p.name);
    Object.assign(p,{state:!rec.capsize&&['swim','tread'].includes(p.plan)?'water':'aboard',
      elapsed:0,checks:0,distance:0,air:0,effort:0,cut:0});
  }
  const line=rec.capsize?0:die(rng,10);
  const s={...o,people,phase:'active',round:0,log:[],capsize:rec.capsize,line,
    sinkAt:line+(rec.capsize||v.shipId==='rowboat'?0:10*die(rng,12))};
  if(s.capsize){s.boats=0;sink(s,rng);}
  else note(s,'Waterline R'+line+' · final sinking R'+s.sinkAt+'.');
  return complete(s);
}
function waterRound(s,p,rng){
  p.elapsed++;

  const rules=swim(p,s);
  if(p.down){split(s,p,p.count,'drowned');note(s,p.name+' was unconscious in the water.');return;}
  if(!rules.able||p.effort>=1){
    const beyond=++p.air-Math.max(1,Math.ceil(p.con/6));
    if(beyond>0)test(s,p,rng,20,p.con-2*(beyond-1),'Breath CON',(r,t)=>r>t,'drowned');
    return;
  }
  p.air=0;
  p.effort+=1/rules.endurance;
  const freq={storm:1,rough:10,choppy:60,calm:0}[s.sea];
  if(freq&&p.elapsed%freq===0)test(s,p,rng,20,p.con,'Sea CON',(r,t)=>r>t,'drowned');
  if(!water(p))return;
  if(p.elapsed%rules.interval===0){
    p.checks++;
    test(s,p,rng,100,rules.risk,'Drowning %',(r,t)=>r<=t,'drowned');
  }
  if(!water(p))return;
  if(!p.cut)p.distance+=rules.yards;
  if(s.shore&&p.distance>=s.shore){p.state='ashore';note(s,p.name+' reached shore × '+p.count);}
}
function pickUp(s,seats,state,eligible){
  for(const p of s.people.filter(eligible)){
    if(!seats)break;
    const n=Math.min(p.count,seats);
    split(s,p,n,state);seats-=n;note(s,p.name+' · '+state+' × '+n);
  }
}
function tick(s,rng){
  s.round++;
  if(s.round===s.line)note(s,'Water reaches the deck.');
  if(s.round===10&&s.boats&&s.round<s.sinkAt)note(s,'Lifeboats launched. Loading takes one turn.');
  if(s.round===20&&s.boats&&s.round<=s.sinkAt){
    pickUp(s,s.boats*10,'lifeboat',p=>aboard(p)&&p.plan==='boat');
    pickUp(s,s.boats*10-total(s.people.filter(p=>p.state==='lifeboat')),'lifeboat',p=>water(p)&&!p.distance);
  }
  if(s.round===s.rescue)pickUp(s,s.seats,'rescued',danger);
  for(const p of s.people.filter(danger)){
    if(p.cut&&!--p.cut){p.armor='none';note(s,p.name+' cuts free of armor.');}
    if(water(p))waterRound(s,p,rng);
  }
  if(s.round===s.sinkAt)sink(s,rng);
  complete(s);
}
export function step(state,cmd,rng=Math.random){
  check(state.phase==='active','Recovery already resolved.');
  const s=structuredClone(state);
  if(cmd.key==='pickup'){
    const p=s.people[cmd.index];
    check(p&&danger(p)&&num(cmd.count,1,p.count)&&typeof cmd.source==='string'&&
      cmd.source.trim()&&cmd.source.length<=80,'Enter a rescuer and a valid number recovered.');
    split(s,p,cmd.count,'rescued');
    note(s,cmd.source.trim()+' recovered '+p.name+' × '+cmd.count);
    complete(s);
  }else if(cmd.key==='advance'){
    check([1,10,60].includes(cmd.rounds),'Invalid interval.');
    for(let i=0;i<cmd.rounds&&s.phase==='active';i++){
      const before=s.log[0];
      tick(s,rng);
      if(s.log[0]!==before&&[s.line,s.sinkAt,10,20,s.rescue].includes(s.round))break;
    }
  }else{
    const p=s.people[cmd.index];
    check(p&&danger(p),'Choose someone still in danger.');
    if(cmd.key==='cut'){
      check(!p.down&&!p.cut&&p.armor!=='none','Cannot cut armor.');
      p.cut=({leather:1,magic:1,mail:1,plate:3,full:4})[p.armor];
    }else if(cmd.key==='drop'){
      check(p.gear&&!p.down,'No gear to drop.');p.gear=0;
    }else{
      check(['swim','tread'].includes(cmd.key)&&!p.down,'Invalid order.');
      p.state='water';p.plan=cmd.key;
    }
    note(s,p.name+' · '+({cut:'cut armor',drop:'drop gear',swim:'swim',tread:'tread water'})[cmd.key]);
  }
  return s;
}
export function totals(s){
  const lost=p=>['trapped','drowned'].includes(p.state);
  const crew=s.people.filter(p=>!p.id);
  return {dead:total(crew.filter(lost)),saved:total(crew.filter(p=>!danger(p)&&!lost(p))),
    pending:total(s.people.filter(danger)),pcs:s.people.filter(p=>p.id)};
}
export function apply(v,s){
  check(v.shipSank&&v.recovery===s&&s.phase==='report','Report already applied or stale.');
  const {dead,saved,pending,pcs}=totals(s);
  check(!pending&&dead+saved===s.crew,'Account for all hands.');
  v.crewLost=(v.crewLost||0)+dead;v.crewAboard=0;
  const text='Wreck · '+saved+' crew saved, '+dead+' lost. '+pcs.map(p=>p.name+' — '+p.state).join(' · ');
  v.log?.at(-1)?.events?.push({type:'crew',text});
  s.phase='closed';
  return text;
}

const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const input=(label,k,val,min,max,attr='')=>`<label>${label}<input required type="number" name="${k}" min="${min}" max="${max}" value="${val}" ${attr}></label>`;
const select=(label,k,value,opts)=>`<label>${label}<select name="${k}">${Object.entries(opts).map(([v,t])=>`<option value="${esc(v)}" ${value===v?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
const toggle=(label,k,val)=>`<label><input type="checkbox" name="${k}" ${val?'checked':''}> ${label}</label>`;
const plans={boat:'Queue for boat',swim:'Abandon · swim',tread:'Abandon · tread',stay:'Stay aboard'};
const style=`#wreck{width:min(780px,95vw);max-width:96vw;max-height:93dvh;background:#122329;color:#f2e7d2;border:1px solid #a18256;border-radius:10px;padding:0;font:15px/1.42 system-ui;color-scheme:dark}
#wreck::backdrop{background:#041013ba}#wreck *{box-sizing:border-box}
#wreck header,#wreck footer,#wreck .line{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
#wreck header,#wreck footer{position:sticky;padding:12px 16px;background:#193338;z-index:1}
#wreck header{top:0;border-bottom:1px solid #736646}#wreck footer{bottom:0;border-top:1px solid #736646}
#wreck b,#wreck strong{color:#ffdb95;font:600 18px Georgia}#wreck .grow{flex:1}
#wreck section{padding:12px 16px;border-bottom:1px solid #415256}
#wreck .fields{display:grid;gap:9px;grid-template-columns:repeat(auto-fit,minmax(min(145px,100%),1fr));margin:10px 0}
#wreck label,#wreck small,#wreck [role=status]{color:#ccdad9;font:13px/1.4 system-ui}
#wreck input,#wreck select,#wreck button{font:14px system-ui;padding:8px;color:#fff0d1;background:#20383f;border:1px solid #758a8b;border-radius:5px;min-width:0}
#wreck input:not([type=checkbox]),#wreck select{display:block;width:100%;margin-top:4px}
#wreck button{cursor:pointer}#wreck button:hover{border-color:#ffdb95}#wreck .gold{background:#efc481;color:#191810;font-weight:bold}
#wreck .history{max-height:180px;overflow:auto;font:14px/1.6 Georgia;background:#09171c}
#wreck .line{padding:6px 0}#wreck .warn{color:#ffac92}#wreck .safe{color:#89dec4}
#wreck [role=status]{min-width:110px}#wreck p{margin:6px 0}`;
function person(h,i,cap){
  return `<section data-person="${i}"><div class="line"><b class="grow">${esc(h.name)} ${h.down?'· unconscious':h.hp!=null?'· '+h.hp+' HP':''}</b>
    ${h.optional?'<button type="button" data-remove>Remove</button>':''}</div>
    <div class="fields">${input('CON','con',h.con,1,25)}${input('Save vs. death','save',h.save,1,20)}
    ${input('STR','str',h.str,1,25)}${input('Total levels','level',h.level,1,100)}
    ${input('Movement (inches)','move',h.move,1,48)}${input('Gear (lb)','gear',h.gear,0,500)}
    ${input('Swim limit (lb)','allowance',h.allowance,0,500)}
    ${select('Armor','armor',h.armor,{none:'None',leather:'Leather',mail:'Mail',plate:'Plate',full:'Full plate',magic:'Magical metal'})}
    ${input('Flotation bonus %','float',0,0,50)}
    ${cap||h.down?'':select('Order','plan',h.plan,plans)}</div>${toggle('Protected from cold','warm',false)}</section>`;
}
function form(v,o){
  const cap=v.recovery.capsize;
  return `<section><b>${cap?'Capsized · immediate death saves':'Abandon ship'}</b>
    <p>${cap?'No lifeboats. Survivors enter the water.':'The hull is lost. Boats launch together in 10 rounds and load in another 10. Each takes 10 people. PCs have priority over crew. Anyone left aboard at sinking must save vs. death.'}</p>
    <small>Wind ${o.wind} mph · Verify estimated conditions. Enter 0 for no reachable shore or no outside rescue. Rescue seats go to PCs first.</small>
    <div class="fields">${select('Water','sea',o.sea,{calm:'Calm',choppy:'Choppy',rough:'Rough',storm:'Storm'})}
    ${input('Water °F','temp',o.temp,20,120)}${input('Current (−6 to +6)','current',0,-6,6)}
    ${input('Shore (yards)','shore',0,0,100000)}
    ${input('Rescue round','rescue',0,0,1440)}${input('Rescue seats','seats',0,0,10000)}
    ${cap?'':input('Lifeboats','boats',o.boats,0,50)}</div>${toggle('Salt water','salt',o.salt)}</section>
    <section><b>Crew</b><div class="fields">${input(v.crewRequired?'Remaining crew':'Estimated crew','crew',o.crew,0,10000,v.crewRequired?'readonly':'')}
    ${input('Crew CON','con',12,1,25)}${input('Save vs. death','save',14,1,20)}
    ${cap?'':select('Order','plan',o.plan,plans)}</div>
    <small>Lightly equipped sailors without armor. Earlier casualties are excluded. Verify PC defaults below. Set the swim limit for strength and count carried gear separately from armor.</small></section>
    <div id="wr-list"></div><section id="wr-more"></section>`;
}
function values(parent){
  return Object.fromEntries([...parent.querySelectorAll('input,select')].filter(el=>!el.closest('[data-person]')||el.closest('[data-person]')===parent)
    .filter(el=>el.name).map(el=>[el.name,el.type==='checkbox'?el.checked:el.type==='number'?el.valueAsNumber:el.value]));
}
function display(s){
  const t=totals(s),pending=s.phase==='active';
  const act=(i,k,label)=>`<button type="button" data-index="${i}" data-key="${k}">${label}</button>`;
  return `<section><b>${pending?'Round '+s.round+' · '+(s.round>=s.sinkAt?'Submerged':s.round>=s.line?'Awash':'Sinking'):'Survivor report'}</b>
    <p>${t.pending} in danger · ${t.saved} crew saved · ${t.dead} crew lost</p>
    <small>${s.sea} · ${s.temp}°F · ${s.shore?s.shore+' yd to shore':'No shore'} · ${s.rescue?'Rescue R'+s.rescue+' ('+s.seats+' seats)':'No outside rescue'}</small>
    ${pending&&s.round<s.sinkAt?`<p>Waterline R${s.line} · Sinks R${s.sinkAt} · ${s.boats&&s.sinkAt>=20?s.boats*10+' seats at R20':'No time or boats available'}</p>`:''}</section>
    ${s.people.map((p,i)=>{
      const r=swim(p,s);
      return `<section><div class="line"><b class="grow">${esc(p.name)}${p.id?'':' × '+p.count}</b><span class="${danger(p)?'':['trapped','drowned'].includes(p.state)?'warn':'safe'}">${esc(p.state)}</span></div>
        ${water(p)?`<small>${p.distance} yd covered · ${p.elapsed} rounds afloat · ${p.down?'Needs immediate rescue':!r.able||p.effort>=1?'Submerged · '+p.air+' rounds without air':r.yards+' yd/round · drowning '+r.risk+'% every '+r.interval+' rounds'}</small>`:aboard(p)?esc(plans[p.plan]):''}
        ${p.cut&&danger(p)?' · Cutting armor ('+p.cut+')':''}
        ${danger(p)?`<details><summary>Record a pickup</summary>
          <small>Only for a separate rescue already resolved by the GM. Scheduled seats are automatic.</small>
          <div class="line"><label>Rescuer<input type="text" maxlength="80" data-source></label>
          ${input('People','picked',p.count,1,p.count)}${act(i,'pickup','Confirm pickup')}</div></details>`:''}
        ${danger(p)&&!p.down?`<div class="line">${s.shore&&(aboard(p)||p.plan!=='swim')?act(i,'swim','Swim to shore'):''}
        ${aboard(p)||p.plan!=='tread'?act(i,'tread',aboard(p)?'Jump clear':'Tread water'):''}
        ${p.gear?act(i,'drop','Drop gear'):''}${p.armor!=='none'&&!p.cut?act(i,'cut','Cut armor'):''}</div>`:''}</section>`;
    }).join('')}
    <section class="history">${s.log.map(l=>'<div>'+esc(l)+'</div>').join('')}</section>
    <section><small>${pending?'One round is one minute. Longer advances stop at major wreck events.':'Record PC outcomes and discarded equipment on the character sheets manually. The vessel remains lost.'}</small></section>`;
}
export function open({v,roster,commit}){
  const d=document.createElement('dialog');d.id='wreck';
  const profiles=(v.recovery.heroes||[]).map(profile),o=defaults(v);
  let s=v.recovery,busy=false;
  const more=()=>{
    const list=roster.filter(pc=>!profiles.some(h=>h?.id===pc.charId));
    d.querySelector('#wr-more').innerHTML=list.length?'<div class="line">'+select('Additional PC aboard','',list[0].charId,Object.fromEntries(list.map(pc=>[pc.charId,pc.name])))+'<button type="button" data-add>Add PC</button></div>':'';
  };
  const render=()=>{
    const setup=s.phase==='setup';
    d.innerHTML=`<style>${style}</style><form><header><strong class="grow">Survivor recovery</strong><button type="button" data-close>Close</button></header>
      ${setup?form(v,o):display(s)}
      <footer><span class="grow" role="status">${setup?'Confirm everyone aboard.':'Round '+s.round}</span>
      ${setup?'<button class="gold">Begin recovery</button>':s.phase==='active'?[1,10,60].map(n=>'<button type="button" data-rounds="'+n+'">+'+n+' round'+(n>1?'s':'')+'</button>').join(''):
        s.phase==='report'?'<button type="button" class="gold" data-apply>Record survivors</button>':'Recorded'}</footer></form>`;
    if(setup){d.querySelector('#wr-list').innerHTML=profiles.map((p,i)=>person(p,i,s.capsize)).join('');more();}
  };
  async function save(fn,apply=false){
    if(busy)return;
    const status=d.querySelector('[role=status]');
    try{
      busy=true;status.textContent='Saving…';
      const next=fn();
      await commit(s,next,apply);
      s=next;render();if(s.phase!=='active'||!s.round)d.scrollTop=0;
    }catch(err){status.textContent=err.message;}
    finally{busy=false;}
  }
  d.onsubmit=e=>{
    e.preventDefault();
    if(s.phase!=='setup')return;
    save(()=>begin(v,values(d),[...d.querySelectorAll('[data-person]')].map(el=>({...profiles[el.dataset.person],...values(el)}))));
  };
  d.onclick=e=>{
    const btn=e.target.closest('button');
    if(!btn||busy)return;
    const a=btn.dataset;
    if('close' in a)return d.close();
    if('add' in a){
      const pc=roster.find(x=>x.charId===d.querySelector('#wr-more select').value);
      const h={...profile({id:pc.charId,name:pc.name,hp:pc.hp}),optional:true};
      d.querySelector('#wr-list').insertAdjacentHTML('beforeend',person(h,profiles.push(h)-1,s.capsize));more();
    }else if('remove' in a){
      const el=btn.closest('[data-person]');profiles[el.dataset.person]=null;el.remove();more();
    }else if(a.key==='pickup'){
      const line=btn.closest('.line');
      save(()=>step(s,{key:'pickup',index:+a.index,count:line.querySelector('[name=picked]').valueAsNumber,
        source:line.querySelector('[data-source]').value}));
    }else if(a.key)save(()=>step(s,{key:a.key,index:+a.index}));
    else if(a.rounds)save(()=>step(s,{key:'advance',rounds:+a.rounds}));
    else if('apply' in a)save(()=>s,true);
  };
  d.onkeydown=e=>e.stopPropagation();d.oncancel=e=>{if(busy)e.preventDefault();};
  d.onclose=()=>d.remove();
  render();document.body.append(d);d.showModal();
}
