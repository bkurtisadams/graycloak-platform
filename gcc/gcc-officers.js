// V20.1 · Seafaring pp. 8–9, 25, 28, 48–49. Scores are recorded aboard
// the ship. An actor reference is an optional source, never an actor write.
(function(root){
  'use strict';
  const abilities=['str','int','wis','dex','con','cha'];
  const skills={
    navigation:['Navigation','int',-3],sailing:['Ship Sailing','int',1],
    pilot:['Piloting','wis',1],astrology:['Astrology'],boating:['Boating','wis',1],
    seamanship:['Seamanship'],carpentry:['Ship Carpentry','int',0],
    appraisal:['Appraisal','wis',-2],bargaining:['Bargaining','cha',-2],
    trade:['Trade','wis',-1],smuggling:['Smuggling','wis',-4],customs:['Customs Inspection','wis',-2]
  };
  const roles=['Captain','Lieutenant','First mate','Mate','Navigator','Pilot','Sailing master','Carpenter','Supercargo','Boatswain','Specialist'];
  function group(ship){
    if(/galley|dromond|longship/.test(ship))return 'Galleys';
    return /rowboat|outrigger|sailing_boat|keelboat/.test(ship)?'Small boats':'Water vessels';
  }
  function score(o,key){
    const [,stat,mod]=skills[key];
    if(!stat||!o.skills.includes(key)||!Number(o[stat]))return null;
    const synergy=(key==='smuggling'&&o.skills.includes('customs'))||(key==='customs'&&o.skills.includes('smuggling'));
    return Number(o[stat])+mod+Number(synergy);
  }
  function available(o){return o.status==='Aboard' && (o.hp==null||o.hp>0);}
  function review(roster,ship,crew){
    const all=roster.members.filter(available);
    const rank=role=>all.filter(o=>o.role===role);
    const lieutenants=rank('Lieutenant').sort((a,b)=>b.level-a.level);
    const captain=rank('Captain')[0],leader=captain||lieutenants[0]||rank('First mate')[0]||rank('Mate')[0];
    const mates=rank('First mate').length+rank('Mate').length;
    const needed=Math.ceil((Number(crew)||0)/20);
    const warnings=[];
    if(!captain)warnings.push(leader?'Acting command · '+leader.name:'No commanding officer aboard');
    if(!leader?.level)warnings.push('Command level unknown');
    else if(captain && (crew>leader.level*20||lieutenants.length>leader.level))warnings.push('Captain’s command limit exceeded');
    if(lieutenants.length<needed)warnings.push('Short '+(needed-lieutenants.length)+' lieutenant(s)');
    if(mates<2*needed)warnings.push('Short '+(2*needed-mates)+' mate(s)');
    const capacity=lieutenants.reduce((n,o)=>n+10*o.level,0);
    if(lieutenants.length&&capacity<crew)warnings.push('Lieutenants can direct only '+capacity+' sailors');
    function trained(k){
      return all.filter(o=>score(o,k)!=null&&(k!=='pilot'||o.vessel===group(ship)))
        .sort((a,b)=>score(b,k)-score(a,k));
    }
    const sailors=trained('sailing');
    const sailor=sailors.includes(leader)?leader:sailors[0];
    const navigators=trained('navigation');
    const pilot=trained('pilot')[0];
    return {leader,lieutenants:lieutenants.length,capacity,mates,needed,warnings,sailor,navigators,pilot,
      smuggler:trained('smuggling')[0],backup:sailors[0],boat:trained('boating')[0]};
  }
  function duty(v){
    if(v?.roster?.enabled)return review(v.roster,v.shipId,v.crewAboard);
    return null;
  }
  function navigation(v,w,travel){
    const d=duty(v);
    if(!d)return null;
    const nav=d.navigators[0],backup=d.backup;
    const base=nav?score(nav,'navigation'):backup?Math.max(1,score(backup,'sailing')-10):d.boat?2:1;
    const name=nav?.name||backup?.name||d.boat?.name||'No navigator';
    const parts=[name+' · '+(nav?'Navigation':backup?'Ship Sailing −10':d.boat?'Boating':'luck')+' '+base];
    let target=base;
    const adjust=(n,label)=>{if(n){target+=n;parts.push(label+' '+(n>0?'+':'')+n);}};
    if(nav){
      if(d.navigators.length>=2)adjust(3,'Cooperation');
      const night=v.shipId==='sloop'?root.GCCSeafaring.sloopWatch(v.crewAboard).hours===24:
        (v.minute!=null && (v.minute<360||v.minute>=1080));
      if(nav.skills.includes('astrology')&&night&&w.sky==='Clear'&&(!w.precipitation?.key||w.precipitation.key==='none'))adjust(1,'Stars');
    }
    if(nav||backup){
      adjust(Number(v.crewMod)||0,'Crew');
      if(!v.roster.charts)adjust(-2,'Missing chart');
      if(v.quality==='unseaworthy')adjust(-2,'Unseaworthy');
      const wind=w.wind?.speed||0;
      adjust(wind>=55?-10:wind>=32?-5:wind>=19?-2:0,'Wind');
      const current=travel?.currentMph||0;
      adjust(current<=-3?-3:current<=-2?-1:0,'Current');
    }
    return {target:Math.max(1,target),detail:parts.join(' · ')};
  }
  function helm(v){
    const d=duty(v);
    if(!d)return null;
    const o=d.pilot||d.leader;
    return {name:o?.name||'Untrained helm',thaco:o?.thaco??20,bonus:d.pilot?2:0,
      target:d.pilot?score(d.pilot,'pilot'):Number(v.navSkill||12)+Number(v.crewMod||0)};
  }
  function commandText(roster,ship,crew){
    const d=review(roster,ship,crew);
    const lead=d.leader;
    return [(lead?.name||'No commander')+(lead?.level&&lead.role==='Captain'?' · capacity '+lead.level*20+' sailors and '+lead.level+' lieutenants':
      lead?.level&&lead.role==='Lieutenant'?' · capacity '+lead.level*10+' sailors':''),
      'Lieutenants '+d.lieutenants+'/'+d.needed+' · mates '+d.mates+'/'+2*d.needed,
      'Navigation · '+(d.navigators[0]?.name||'Fallback')+(d.navigators.length>1?' (+3 together)':''),
      'Sailing · '+(d.sailor?.name||'Manual target')+' · Pilot · '+(d.pilot?.name||'Untrained'),
      ...d.warnings].join('\n');
  }
  root.GCCOfficers={abilities,roles,skills,score,group,available,review,commandText,duty,navigation,helm};
})(globalThis);

// Ships sidebar. Reuse the existing authenticated GM form submit path.
(function(api){
  'use strict';
  const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
  const opts=(a,value)=>a.map(v=>'<option '+(value===v?'selected':'')+'>'+esc(v)+'</option>').join('');
  const text=(name,label,value,max=60)=>'<label>'+label+'<input data-field="'+name+'" maxlength="'+max+'" value="'+esc(value)+'"></label>';
  const number=(key,label,n,min,max)=>'<label>'+label+'<input type="number" data-field="'+key+'" min="'+min+'" max="'+max+'" value="'+esc(n)+'"></label>';
  const pick=(key,label,a,v)=>'<label>'+label+'<select data-field="'+key+'">'+opts(a,v)+'</select></label>';
  const beldan={str:15,dex:13,con:15,int:13,wis:14,cha:15};
  function initial(data){
    const old=data.officers||{};
    const roster=data.roster||{enabled:false,charts:true,members:[
      {name:data.asset.captain||data.setup.capt,role:'Captain',level:parseInt(old.captainLevel)||null,job:old.captainClass},
      ...(old.mate?[{name:old.mate,role:'First mate'}]:[]),
      ...(old.other?[{name:old.other,role:'Specialist'}]:[])
    ]};
    const captain=roster.members[0];
    if(data.asset.name==='Surprise'&&/^(captain )?beldan$/i.test(captain?.name)&&!captain.actor){
      const filled={...captain};
      for(const key of api.abilities)filled[key]??=beldan[key];
      return {...roster,members:[filled,...roster.members.slice(1)]};
    }
    return roster;
  }
  function card(o,actors){
    const captain=o.role==='Captain';
    const select=actors.slice();
    if(o.actor&&!select.some(a=>a.id===o.actor))select.push({id:o.actor,name:'Unavailable actor'});
    return '<details class="officer"><summary></summary>'+
      '<label>Campaign actor<select data-field="actor"><option value="">Independent officer</option>'+
      select.map(a=>'<option value="'+esc(a.id)+'" '+(a.id===o.actor?'selected':'')+'>'+esc(a.name)+'</option>').join('')+
      '</select></label><small>Choosing an actor copies available scores once. Edits stay on this ship.</small>'+
      text('name','Name',o.name,captain?40:120)+
      (captain?'<input type="hidden" data-field="role" value="Captain">':pick('role','Position',api.roles.slice(1),o.role))+
      '<div class="off-grid">'+text('job','Class',o.job)+number('level','Level',o.level,0,100)+
      number('hp','Current HP',o.hp,0,9999)+number('thaco','THAC0',o.thaco,-20,30)+'</div>'+
      pick('status','Availability',['Aboard','Ashore','Incapacitated','Missing','Dead'],o.status)+
      '<div class="off-grid scores">'+api.abilities.map(k=>number(k,k.toUpperCase(),o[k],1,25)).join('')+'</div>'+
      '<strong>Proficiencies</strong>'+Object.entries(api.skills).map(([k,[label,ability,mod]])=>
        '<label class="ship-check"><input type="checkbox" data-skill="'+k+'" '+(o.skills?.includes(k)?'checked':'')+'>'+
        label+(ability?' · '+ability.toUpperCase()+(mod>0?'+'+mod:mod||''):'')+'<b></b></label>').join('')+
      pick('vessel','Piloting specialty',['Water vessels','Galleys','Small boats'],o.vessel)+
      (captain?'':'<button type="button" class="ship-secondary" data-remove>Remove officer</button>')+'</details>';
  }
  function read(form,validate=false){
    const seen=new Set(),names=new Set();
    const members=Array.from(form.querySelectorAll('.officer'),el=>{
      const o=Object.fromEntries(Array.from(el.querySelectorAll('[data-field]'),x=>[x.dataset.field,
        x.type==='number'?(x.value===''?null:Number(x.value)):x.value.trim()]));
      o.skills=Array.from(el.querySelectorAll('[data-skill]:checked'),x=>x.dataset.skill);
      if(validate){
        const fail=msg=>{el.open=true;el.scrollIntoView({block:'nearest'});throw Error(msg);};
        if(!o.name)fail('Enter an officer name.');
        if(names.has(o.name.toLowerCase())||(o.actor&&seen.has(o.actor)))fail('Duplicate officer or actor · '+o.name);
        names.add(o.name.toLowerCase());if(o.actor)seen.add(o.actor);
        for(const k of o.skills){
          const [label,stat]=api.skills[k];
          if(stat&&!o[stat])fail(o.name+' needs '+stat.toUpperCase()+' for '+label+'.');
        }
      }
      return o;
    });
    return {members,enabled:form.elements.useRoster.checked,charts:form.elements.charts.checked};
  }
  function editor(form,data,actors){
    const roster=initial(data);
    form.innerHTML='<label class="ship-check"><input type="checkbox" name="useRoster" '+(roster.enabled?'checked':'')+'>Use officers for voyage checks</label>'+
      '<label class="ship-check"><input type="checkbox" name="charts" '+(roster.charts?'checked':'')+'>Appropriate charts aboard</label>'+
      '<div class="off-review" aria-live="polite"></div><small>Command shortages are advisory. Only available officers with positive or unknown HP serve. Tick all trained skills. Without Ship Sailing the manual target applies.</small>'+
      (data.asset.name==='Surprise'&&/^(captain )?beldan$/i.test(roster.members[0]?.name)?
        '<button type="button" data-beldan>Use Beldan’s scores</button><small>Replaces all six captain scores in this form. Save to apply.</small>':'')+
      '<div class="off-list">'+roster.members.map(o=>card(o,actors)).join('')+'</div>'+
      '<button type="button" class="ship-secondary" data-add>+ Add officer</button>'+
      '<button class="ship-primary" type="submit">Save officers</button><small data-error role="alert"></small>';
    function update(){
      const r=read(form);
      form.querySelectorAll('.officer').forEach((el,i)=>{
        const o=r.members[i];
        el.querySelector('summary').textContent=o.role+' · '+(o.name||'New officer')+(api.available(o)?'':' · Off duty');
        el.querySelectorAll('[data-skill]').forEach(x=>{
          x.parentElement.querySelector('b').textContent=x.checked&&api.skills[x.dataset.skill][1]?(api.score(o,x.dataset.skill)??'Score needed'):'';
        });
        el.querySelector('[data-field=vessel]').parentElement.hidden=!o.skills.includes('pilot');
      });
      form.querySelector('.off-review').textContent=api.commandText(r,data.setup.ship,
        data.voyage?.crewAboard??data.asset.voyageCondition?.crewAboard??data.setup.complement);
    }
    form.oninput=update;
    form.onchange=e=>{
      if(e.target.dataset.field==='actor'){
        const a=actors.find(x=>x.id===e.target.value);
        if(a)for(const k of ['name','level','thaco','hp',...api.abilities]){
          if(a[k]!=null&&(k==='name'||Number.isFinite(Number(a[k]))))
            e.target.closest('details').querySelector('[data-field='+k+']').value=k==='name'?String(a[k]).slice(0,40):a[k];
        }
      }
      update();
    };
    form.onclick=e=>{
      if(e.target.hasAttribute('data-beldan')){
        const card=form.querySelector('.officer');
        for(const key of api.abilities)card.querySelector('[data-field='+key+']').value=beldan[key];
        card.open=true;
      }else if(e.target.hasAttribute('data-add')){
        const list=form.querySelector('.off-list');
        list.insertAdjacentHTML('beforeend',card({role:'Lieutenant'},actors));
        list.lastElementChild.open=true;
        list.lastElementChild.querySelector('[data-field=name]').focus();
      }else if(e.target.hasAttribute('data-remove'))e.target.closest('details').remove();
      update();
    };
    form.addEventListener('invalid',e=>{if(e.target.closest('details'))e.target.closest('details').open=true;},true);
    update();
  }
  Object.assign(api,{editor,read,initial});
})(globalThis.GCCOfficers);
