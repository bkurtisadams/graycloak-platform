// PT8.3 · D-10 describes the ward, not a universal damage or saving throw.
// The hoard record owns physical state. Attempts belong to individual actors.
const TreasureTraps=(()=>{
  'use strict';
  const isHoard=c=>SC==='dungeon'&&(c.kind==='hoard'||!!c.guard);
  function kind(c){
    const g=c.guard||'';
    if(!g)return 'none';
    if(/^Contact poison on treasure$/i.test(g))return 'touch';
    if(/^Contact poison on container$/i.test(g))return 'contact';
    if(/^(Explosive runes|Symbol)$/i.test(g))return 'magic';
    if(/^Poisonous insect or reptile/i.test(g))return 'creature';
    if(/^(Blade scything|Gas released|Poisoned needles|Spears released|Spring darts|Stone block dropping|Trapdoor opening)/i.test(g))return 'mechanical';
    return 'unknown';
  }
  const nearby=c=>!CB&&!stairBusy&&!exitingDungeon&&curHp()>0&&lootHere().includes(c)&&
    Math.hypot(c.x-tok.x,c.y-tok.y)<=1.6&&clearSight(tok,c.x,c.y)&&
    (lane(tok,c,false,true)||lane(tok,c,false,false));
  const safe=c=>!c.guard||c.ward?.cleared;
  const ready=c=>!isHoard(c)||!!(c.ward?.opened&&!c.ward.pending&&(safe(c)||kind(c)==='touch'));
  const actor=m=>m?m.ch:CUR;
  const who=m=>m?m.name:CUR.characterName;
  const id=m=>JSON.stringify(m&&!m.personalPC?[CUR._id,m.id]:[actor(m)._id]);
  const people=()=>searchers().filter(m=>!actionReason(m));
  const known=c=>c.ward?.foundBy?.some(k=>people().some(m=>id(m)===k));
  const used=(c,m,action)=>c.ward?.attempts?.some(a=>a.actor===id(m)&&a.action===action);
  function record(c,change){
    const before=c.ward;
    const w=JSON.parse(JSON.stringify(before||{}));
    change(w);
    c.ward=w;
    try{
      if(sj(lootKey(),LOOT)===false){
        // The dungeon writer retains a session or memory copy for retry.
        toast('Keep this tab open until dungeon changes are saved.');
      }
    }catch(e){
      c.ward=before;
      toast('Could not save the trap state. Reopen the container.');
      return false;
    }
    return true;
  }
  // Describe only an observable activation. Exposure, saves and consequences
  // remain with the referee until the particular effect has been defined.
  function sign(c){
    const g=c.guard||'';
    if(/^Gas released/i.test(g))return 'Gas escapes from the container.';
    if(/^Blade scything/i.test(g))return 'A blade sweeps across the interior.';
    if(/^Poisoned needles/i.test(g))return 'A needle springs out.';
    if(/^Spring darts/i.test(g))return 'Darts spring from the container.';
    if(/^Spears released/i.test(g))return 'Spears shoot from the walls.';
    if(/^Stone block/i.test(g))return 'A block of stone drops in front of the container.';
    if(/^Poisonous insect/i.test(g))return 'Something stirs inside the container.';
    return '';
  }
  const poisonous=c=>/^(Poisoned needles|Contact poison)/i.test(c.guard);
  // A list of guards alone cannot establish which toxin, gas, creature or
  // symbol was placed. Do not turn one of these into a generic hit.
  function needsEffect(c){
    return !safe(c)&&!c.ward?.effect&&(poisonous(c)||/^(Gas released|Symbol|Poisonous)/i.test(c.guard)||kind(c)==='unknown');
  }
  function effect(c){
    if(c.ward?.effect)return c.ward.effect;
    if(/^Explosive runes$/i.test(c.guard))return {
      text:'Reading triggers a 6d4+6 blast. The reader takes full damage without a save. Others within 10 ft save vs spells for half. Check the writing for destruction by magical fire.',
      mode:'manual'
    };
    const g=c.guard||'';
    if(poisonous(c))return {mode:'poison',text:''};
    const table=[
      [/^Blade/i,'Slashing damage from the scything blade.'],
      [/^(Spring darts|Spears|Arrows)/i,'Piercing damage from the projectiles.'],
      [/^Stone block/i,'Crushing damage from the falling stone.'],
      [/^Trapdoor/i,'A fall through the floor. Determine the landing and falling damage.'],
      [/^Gas/i,'Inhalation exposure. The GM must specify the gas and its effect.'],
      [/^Poisonous/i,'Bite or sting from the creature inside. Check for venom on a hit.'],
      [/^Symbol/i,'A magical symbol. The GM must specify the glyph and its effect.']
    ];
    return {mode:'manual',text:table.find(([pattern])=>pattern.test(g))?.[1]||g};

  }
  function effectLabel(e){
    if(!e||!e.text)return 'Specify the effect of a failed poison save.';
    const prefix=e.mode==='poison'?'Save vs poison. On failure, ':'';
    return prefix+e.text+(e.dice?' · '+e.dice+' damage':'');
  }
  function definition(c){
    const e=effect(c);
    return '<div class="cat">Trap effect</div><p>'+ESC(effectLabel(e))+'</p>'+
      '<label>Resolution <select id="ward-mode" class="gm-in">'+
      [['manual','GM adjudicates'],['damage','Damage to target'],['poison','Save vs poison']].filter(([k])=>!poisonous(c)||k==='poison')
        .map(([k,label])=>'<option value="'+k+'"'+(e?.mode===k?' selected':'')+'>'+label+'</option>').join('')+
      '</select></label><p><label>Effect or poison consequence<textarea id="ward-effect" class="gm-in" maxlength="400" rows="3" style="width:100%">'+
      ESC(needsEffect(c)?'':e?.text||'')+'</textarea></label></p><label>Damage dice, if applicable <input class="gm-in" id="ward-dice" placeholder="e.g. 1d6" size="10" maxlength="12" value="'+ESC(e?.dice||'')+'"></label>'+
      '<p><button class="btn" id="ward-define">Save effect</button></p>';
  }
  function readEffect(){
    const mode=$('ward-mode').value,text=$('ward-effect').value.trim(),dice=$('ward-dice').value.trim().toLowerCase();
    if(!text||mode==='damage'&&!dice||mode==='manual'&&dice)return null;
    if(dice&&!/^([1-9]\d?)d([2-9]|[1-9]\d|100)([+-]\d{1,3})?$/.test(dice))return null;
    return {mode,text,dice};
  }
  function rollDamage(dice){
    const match=/^([1-9]\d?)d([2-9]|[1-9]\d|100)([+-]\d{1,3})?$/.exec(dice);
    if(!match)return null;
    const [,count,sides,mod]=match;
    let amount=Number(mod||0);
    for(let i=0;i<Number(count);i++)amount+=d(Number(sides));
    return Math.max(0,amount);
  }
  function poisonSave(m){
    const ch=actor(m),levels=trainedLevels(ch);
    let need=+ch.savePPD;
    if(!(need>0)){
      const saves=clsList(ch).map((cls,i)=>window.ADNDClassData?.getSavingThrows(cls,levels[i])?.[0]).filter(v=>+v>0);
      if(!saves.length)return {message:'Missing poison save · GM must resolve.'};
      need=Math.min(...saves);
    }
    const roll=d(20);
    const result=ADNDProtection.save(roll,need,protectionOf(ch),{
      Stalwart:ADNDChargen.stalwartBonus(ch),familiar:m?0:famSaveBonus()
    });
    return {roll,need,total:result.total,ok:result.ok,
      message:'Save vs poison · '+result.text.replace(/<[^>]+>/g,'')+(result.ok?' · saved':' · failed')};
  }
  function incident(c,m,reason){
    const event={actor:id(m),name:who(m),leader:CUR._id,reason,at:nowAbs()};
    const e=effect(c);
    event.effect=effectLabel(e);
    if(poisonous(c)||e.mode==='poison')event.save=poisonSave(m);
    if(e.dice&&(e.mode==='damage'||event.save?.ok===false))event.damage=rollDamage(e.dice);
    return event;
  }
  function describe(event){
    return ESC(event.name)+' · '+ESC(event.reason)+
      (event.effect?'<br>'+ESC(event.effect):'')+
      (event.damage!=null?'<br>Damage rolled · '+event.damage+' HP':'')+(event.save?'<br>'+ESC(event.save.message):'');
  }
  function logExposure(c,m){
    const event=c.ward.pending;
    if(!event?.save)return;
    const h=actor(m);
    GHHealth.poison(String(m?.personalPC?h._id:CUR._id),String(h._id||m.id),event.at,
      'treasure:'+String(c.id||c.name),c.guard,event.save.ok,event.effect);
  }
  function activate(c,m,reason){
    if(c.ward?.pending||safe(c)||needsEffect(c))return false;
    if(!record(c,w=>{w.pending=incident(c,m,reason);} ))return false;
    logExposure(c,m);
    logl(describe(c.ward.pending)+' · GM ruling required.');
    show(c,m);
    return true;
  }
  function check(c,m,remove){
    const chance=ADNDTraps.thiefTraps(actor(m),true);
    const action=remove?'remove':'inspect';
    if(!chance||used(c,m,action)||c.ward?.pending||c.ward?.cleared)return;
    if(remove&&(needsEffect(c)||!known(c)||kind(c)!=='mechanical'))return;
    const roll=d(100),success=roll<=chance,found=success&&kind(c)==='mechanical';
    if(!record(c,w=>{
      (w.attempts??=[]).push({actor:id(m),name:who(m),action,roll,chance});
      if(remove){
        if(success)w.cleared='disarmed';
        // Campaign house rule: failed removal always fires the trap.
        else w.pending=incident(c,m,'Failed removal triggered the trap');
      }else if(found)w.foundBy=people().map(id);
    }))return;
    closeWin();
    const message=remove?(success?'disabled the mechanism.':'triggered the trap while attempting removal.'):
      (found?'found a mechanism.':'found no mechanical trap. This does not guarantee safety.');
    logl(ESC(who(m))+' '+message+' · 1 round');
    if(c.ward.pending){logExposure(c,m);logl(describe(c.ward.pending));}
    addMinutes(CUR,1);
    hud();draw();
    if(!DungeonRest.explore(1,'Search')&&nearby(c))show(c,m);
  }
  function open(c,m){
    if(needsEffect(c))return show(c,m);
    if(!safe(c)&&kind(c)!=='touch'){
      const reason=kind(c)==='magic'||kind(c)==='unknown'||/^Trapdoor opening/i.test(c.guard)
        ?'Opening attempted · check trigger conditions':'Container opened · guard activated';
      return activate(c,m,reason);
    }
    if(record(c,w=>{w.opened=true;}))PartyLoot.edit(c);
  }
  // Contact poison on the contents is checked before the first inventory mutation.
  function allowTake(c,to){
    if(!isHoard(c))return true;
    if(!nearby(c)||!ready(c))return false;
    if(safe(c))return true;
    const m=to===CUR?null:party().find(x=>x.ch===to);
    if(m!==undefined)activate(c,m,'Treasure touched · guard activated');
    return false;
  }
  function show(c,selected){
    if(!nearby(c))return toast('Move next to the container to examine it.');
    if(ready(c))return PartyLoot.edit(c);
    const group=people(),w=c.ward||{},pending=w.pending,found=known(c);
    if(!group.length&&!pending)return toast('No one nearby can examine the treasure.');
    const thief=group.find(x=>ADNDTraps.thiefTraps(actor(x),true));
    const m=group.includes(selected)?selected:thief!==undefined?thief:group[0]??null;
    const skill=ADNDTraps.thiefTraps(actor(m),true),tried=used(c,m,'inspect');
    let body='',foot='';
    if(pending){
      body='<p>'+describe(pending)+'</p><p>'+ESC(sign(c))+'</p><p>Collection is paused until the GM resolves this incident.</p>';
    }else if(needsEffect(c)){
      body='<p>This container needs a GM description before interaction. No time or attempt has been spent.</p>'+
        '<p>GM tools → World → Treasure traps · '+ESC(c.id)+'</p>';
    }else{
      body='<label class="row">Acting character <select class="gm-in" id="ward-who">'+group.map((x,i)=>
        '<option value="'+i+'"'+(m===x?' selected':'')+'>'+ESC(who(x))+'</option>').join('')+'</select></label>';
      if(w.cleared)body+='<p>The mechanism is disabled.</p>';
      else{
        body+='<p>'+(found?'A mechanical trap was found.':tried?'No mechanism found on this attempt. Other hazards may remain.':'Check the container before opening it, or leave it alone.')+'</p>';
        if(skill){
          body+='<p>Traps '+skill+'% · 1 round per check</p>';
          if(found)body+='<p>'+ESC(effectLabel(effect(c)))+'</p><p>House rule · A failed removal triggers the trap.</p>';
          if(!found&&!tried)foot+='<button class="btn" id="ward-find">Check for traps</button>';
          if(found&&!used(c,m,'remove'))foot+='<button class="btn" id="ward-remove">Remove trap</button>';
        }else body+='<p>This character lacks the Traps skill.</p>';
      }
      foot+='<button class="buy" id="ward-open">'+(found&&!w.cleared?'Open anyway':'Open container')+'</button>';
    }
    if(isGM())foot+='<button class="btn" id="ward-gm">GM review</button>';
    winShell(c.name,pending?'GM ruling pending':'Treasure container',body,
      '<div class="win-f" style="flex-wrap:wrap">'+foot+'<button class="btn" data-close>Leave</button></div>','',480);
    bindClose();
    const bind=(key,fn)=>{
      const el=$('ward-'+key);
      if(el)el[key==='who'?'onchange':'onclick']=()=>{
        if(el.isConnected&&nearby(c)&&people().includes(m)&&(c.ward||w)===w)fn(el);
      };
    };
    bind('who',el=>show(c,group[+el.value]));
    bind('find',()=>check(c,m,false));
    bind('remove',()=>check(c,m,true));
    bind('open',()=>open(c,m));
    bind('gm',()=>review(c));
  }

  // Named dungeons are leased to one expedition. Another GM may review
  // the persisted incident from this floor once that expedition closes.
  function panel(){
    if(SC!=='dungeon'||!isGM())return '';
    const rows=LOOT.map((c,i)=>c.level===LV&&c.guard&&!isEmptyLoot(c)?
      '<div class="row"><span class="nm">'+ESC(c.name)+' · '+ESC(c.ward?.pending?.name||(c.ward?.cleared?'Cleared':needsEffect(c)?'Needs effect':'Review'))+' · '+ESC(c.id)+'</span>'+
      '<button class="btn" data-ward-review="'+i+'">Review</button></div>':'').join('');
    return rows?'<div class="cat">Treasure traps</div>'+rows:'';
  }
  function bind(root){
    root.querySelectorAll('[data-ward-review]').forEach(b=>{
      const c=LOOT[+b.dataset.wardReview];
      b.onclick=()=>review(c);
    });
  }
  async function review(c){
    const session=CampaignDungeons.active,scene=S,owner=CUR,ward=c.ward;
    const camp=ADNDWhere.camp();
    const valid=()=>isGM()&&SC==='dungeon'&&!CB&&CUR===owner&&scene===S&&c.level===LV&&
      session===CampaignDungeons.active&&LOOT.includes(c)&&c.ward===ward&&
      (!ADNDDungeon.on?.site||session?.cfg===ADNDDungeon.on);
    async function allowed(){
      try{return valid()&&(!camp||await ADNDParty.isCampaignGM(camp))&&valid();}
      catch{return false;}
    }
    const previous=win.firstElementChild;
    if(!await allowed())return toast('GM access required on this floor outside combat.');
    if(!win.classList.contains('on')||win.firstElementChild!==previous)return;
    const pending=ward?.pending;
    const victim=pending&&pending.leader===CUR._id?[null,...party().filter(m=>m.ch&&!m.dead)].find(m=>id(m)===pending.actor):undefined;
    const canHurt=victim!==undefined&&pending.save?.ok!==true&&(!victim||aHp(victim)>0);
    const rolls=(ward?.attempts||[]).map(a=>ESC(a.name||'')+' · '+ESC(a.action)+' · '+a.roll+' vs '+a.chance+'%').join('<br>');
    winShell('GM · '+c.name,LV+' · '+(ADNDDungeon.on.name||ADNDDungeon.on.seed),
      '<p><b>'+ESC(c.guard||'No guard')+'</b></p>'+
      (!pending&&c.guard?definition(c):'')+
      (pending?'<p>'+describe(pending)+' · minute '+pending.at+'</p>':'')+
      (rolls?'<p>'+rolls+'</p>':'')+
      (ward?.ruling?'<p>Last ruling · '+ESC(ward.ruling.note)+'</p>':'')+
      (canHurt?'<p><label>Apply HP damage to '+ESC(pending.name)+' <input class="gm-in" type="number" id="ward-harm" min="0" step="1" value="'+(pending.damage??0)+'" style="width:78px"></label></p>':'')+
      '<p>Record saves and other effects below. Apply additional or off-party effects separately in GM tools.</p>'+
      '<label>Ruling<textarea id="ward-note" class="gm-in" maxlength="500" style="width:100%" rows="3"></textarea></label>'+
      '<label>After resolution <select class="gm-in" id="ward-result"><option value="">Choose…</option>'+
      '<option value="clear">Safe to collect</option><option value="armed">Still guarded</option></select></label>',
      '<div class="win-f"><button class="buy" id="ward-save">Record ruling</button><button class="btn" data-close>Cancel</button></div>','',490);
    bindClose();
    const define=$('ward-define');
    if(define)define.onclick=async()=>{
      const spec=readEffect();
      if(!spec)return toast('Specify the effect. Use dice such as 1d6 for damage, or leave blank for manual rulings.');
      define.disabled=true;
      if(!await allowed()||!define.isConnected||!win.classList.contains('on')){
        define.disabled=false;return toast('GM or dungeon changed.');
      }
      if(!record(c,w=>{w.effect=spec;})){define.disabled=false;return;}
      closeWin();
      if(session)try{await CampaignDungeons.flush();}catch{return toast('Save pending. Retry before leaving.');}
      toast('Trap effect saved.');
    };
    const button=$('ward-save');
    button.onclick=async()=>{
      const result=$('ward-result').value,note=$('ward-note').value.trim();
      if(result==='armed'&&needsEffect(c))return toast('Save the trap effect before arming it.');
      if(!note||!['clear','armed'].includes(result))return toast('Enter a ruling and choose the outcome.');
      const harm=canHurt?Number($('ward-harm').value):0;
      if(!Number.isSafeInteger(harm)||harm<0)return toast('Enter a whole number of damage points.');
      button.disabled=true;
      if(!await allowed()||!button.isConnected||!win.classList.contains('on')){
        button.disabled=false;return toast('GM or dungeon changed. Reopen the review.');
      }
      if(harm&&victim&&(!party().includes(victim)||aHp(victim)<=0)){button.disabled=false;return toast('Target unavailable.');}
      const resolve=()=>record(c,w=>{
        w.ruling={result,note,at:nowAbs(),incident:pending||null,harm};
        delete w.pending;
        if(result==='clear'){w.cleared='gm';w.opened=true;}
        else{delete w.cleared;delete w.opened;}
      });
      if(harm){
        // Bind a ruling to the original victim. Never apply it to the reviewing GM's PC.
        const ok=SceneEconomy.run(()=>{
          if(victim){setAHp(victim,Math.max(-10,aHp(victim)-harm));saveRet();}
          else setHp(Math.max(-10,curHp()-harm));
          saveChar(CUR);
          return resolve();
        },true);
        if(!ok){closeWin();return;}
        if(victim&&aHp(victim)<=0){
          victim.dead=aHp(victim)<=-10;
          victim.fallen=fallenLocation();victim.bound=false;victim.recoverUntil=null;
          saveRet();savePos();
        }
        logl(ESC(pending.name)+' · trap damage '+harm+' HP');
      }else if(!resolve()){button.disabled=false;return;}
      closeWin();hud();draw();
      if(harm&&!victim&&curHp()<=0)pcDown('trap');
      gmLog(ESC(c.name)+' · '+ESC(note));
      if(session)try{await CampaignDungeons.flush();}
      catch{return toast('Ruling queued. Keep the tab open and retry the dungeon save.');}
      if(CUR===owner&&S===scene)toast(result==='clear'?'Treasure cleared for collection.':'The guard remains in place.');
    };
  }
  return {isHoard,ready,show,allowTake,panel,bind};
})();
