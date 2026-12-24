// Only the existing encounter controller changes turns or grants rewards.
window.CombatPrompt=(()=>{
  // Keep the original shortcut numbers even when intervening slots disappear.
  function actions(manual,aim){
    const w=manual&&!aim?actorNow():null,allowed=new Set();
    if(w){
      const you=w===ME0,x=declOf(w),limited=you&&(CB.heroicOnly||CB.mac2);
      const target=CB.target,attack=!x||DK_ATK.has(x.k);
      if(CB.heroicOnly&&you)allowed.add('attack');
      else if(attack&&!(you&&CB.threw)){
        const gate=target&&fighting(target)?attackGate(w,target):{};
        if(!gate.no)allowed.add('attack');
        if(!limited&&(!x||x.k==='close'))allowed.add('close');
      }
      if(!limited){
        if(!wMoved(w)&&!casting(w)){
          if(x?.k==='cast'&&!x.lost&&!x.begun)allowed.add('cast');
          else if((CB.inSurprise||!x||x.k==='other'&&x.sub==='turn')&&
            castOptions(w).some(o=>o.ok&&(o.turn?(!x||x.k==='other'&&x.sub==='turn'):CB.inSurprise)))allowed.add('cast');
        }
        if(you&&!CB.inSurprise&&!CB.init?.mac&&!CB.moved&&!CB.threw&&holdSegments().length)allowed.add('hold');
        if(attack&&(you?weaponList():hWeapons(w)).length>1)allowed.add('switch');
        if(!x||x.k==='other')allowed.add('use');
        const flight=!x||x.k==='flee'||(you&&SC==='road'&&x.k==='move'&&!engagedFoes().length);
        if(flight&&!casting(w)&&(you?moveBudget()>CB.moved:hBudget()>HT().moved))allowed.add('flee');
      }
    }
    for(const b of $('abar').querySelectorAll('.slot[data-cact]')){
      const key=b.dataset.cact;
      b.hidden=b.disabled=!allowed.has(key);
      if(key==='switch'&&!b.hidden){
        const weapon=w===ME0?curWeapon():hWeapon(w);
        b.title='Switch weapon · 4 · '+weapon.name;
        b.innerHTML='<span class="n">4</span><b>'+ESC(weapon.name)+' ▾</b>';
      }
      if(key==='flee')b.title=w===ME0?'Auto-retreat · foes in reach strike at +4':'Fall back toward your company';
    }
  }
  // Keep the sheet owner's HP visible even while another combatant acts.
  function strip(name,hp,max,round,phase,target,advice,ready){
    const pct=max>0?Math.max(0,Math.min(100,100*hp/max)):0;
    return '<div class="combat-readout" role="status" aria-atomic="true">'+
      '<span class="vitals">'+ESC(name)+' · HP '+Number(hp)+' / '+Number(max)+
      '<i aria-hidden="true"><i style="width:'+pct+'%;background:'+(pct<=25?'#ff776a':pct<=50?'#f1bd58':'#83cd92')+'"></i></i></span>'+
      '<b>'+ESC(round)+'</b><b>'+ESC(phase)+'</b>'+
      (target?'<span>'+ESC(target)+'</span>':'')+
      '<span class="guidance '+(ready?'ready':'')+'">'+ESC(advice)+'</span></div>';
  }
  function solo(w,declare,aim,status){
    const button=$('abar').querySelector('[data-cact=attack]');
    const f=CB.target&&fighting(CB.target)?CB.target:null,you=w===ME0;
    const origin=w||ME0;
    const ranged=origin===ME0?curWeapon().ranged||curWeapon().hurledOnly:!!aStat(origin).ranged;
    const missile=ranged||declOf(origin)?.k==='missile';
    const feet=f&&Math.round(missile?ftApart(f,origin):gap(origin,f)*5);
    const focus=f?f.name+' · '+feet+' ft'+(missile?'':canReach(origin,f)?' · In reach':feet>10?' · Out of reach':' · No clear strike'):'';
    const round=CB.inSurprise?'Surprise · Segment '+CB.sseg:'Round '+CB.round+(declare?'':' · Segment '+(CB.seg||1));
    const phase=aim?'Choose a target':declare?'Declare actions':w?(you?'Your turn':aFirst(w)+' acts'):status;
    let tip=aim?'Choose a spell target or press Esc':declare?'Choose actions, then commit to roll initiative.':'Resolving actions…';
    let ready=false;
    const unseen=!f&&!nearestFoe();
    const dark=unseen&&S?.dark&&!torchLit;
    if(declare&&unseen)tip='No visible foe · Move for a clear view or wait for contact';
    if(declare&&dark)tip=otherSubs(ME0).includes('light')?'No visible foe · Choose Other action → Light a torch or lantern':'No visible foe · Check lighting or move closer';
    if(w){
      const hero=you&&CB.heroicOnly,extra=you&&CB.mac2;
      const gate=f?attackGate(w,f):{};
      const info=hero||barDecl()?null:commitInfo();
      const weapon=you?curWeapon():aStat(w).ranged;
      let blocked=hero?(heroicReady()?'':'No eligible foe in reach'):
        barDecl()?declBlock(w):(you?CB.threw:HT().threw)?'Already thrown':
        !f?(dark?'No visible foe · Check your light':unseen?'No visible foe · Wait or move for a clear view':'Select a foe on the map'):gate.no||'';
      if(!blocked&&!hero&&gate.force!=='throw'){
        if(info?.off)blocked=info.sub;
        else if(extra&&(weapon.ranged||!canReach(ME0,f)||CB.pcNoAtk.has(f)))blocked='Extra attack needs a foe in melee reach';
        else if(!you&&weapon){
          const obstruction=shotBlocked(w,f);
          blocked=HT().moved?'Moved · no shot this round':!canSee(f.x,f.y)||!clearLine(w,f)?'No clear shot':
            obstruction?blockedText(obstruction):!inRange(weapon.range,w,f)?'Out of range':
            !canFire(w)?'Reloading':aAmmo(w)<=0?'Out of ammunition':'';
        }else if(you&&weapon.ranged){
          const obstruction=shotBlocked(ME0,f);
          blocked=CB.moved?'Moved · no shot this round':!canSee(f.x,f.y)?'Cannot see target':
            obstruction?blockedText(obstruction):!inRange(weapon.range,f,ME())?'Out of range':
            weapon.rof<1&&(CB.reloadPC||0)>CB.round?'Reloading':!ammoItem(weapon.ammo)?'Out of ammunition':'';
        }else if(you&&weapon.hurledOnly&&!canThrowAt(w,f))blocked='Out of range or nothing to throw';
        else if(you&&info?.mode==='strike'&&crowdedBy(ME0))blocked=crowdText(crowdedBy(ME0));
      }
      if(blocked&&f&&declOf(w)?.k==='attack'&&feet>10&&!boundTgt(w)&&!ranged&&!extra&&!hero)
        blocked='Melee needs 10 ft · Move closer or declare Charge next round';
      ready=!blocked&&!button.disabled;
      button.hidden=false;
      button.disabled=!ready;
      if(!ready){
        button.classList.remove('lit','go');
        button.classList.add('named');
        button.innerHTML='<b>Attack</b><small>Unavailable</small>';
      }else if(gate.force==='throw')button.innerHTML='<b>Throw at '+ESC(f.name)+'</b>';
      tip=blocked||(hero?'Heroic assault ready':gate.force==='throw'?'Throw ready':
        info?.mode==='close'?'Close in · strike next round':info?.mode==='charge'?'Charge available':
        info?.mode==='shift'?'Step and strike available':'Attack available');
      button.title=tip;
      const left=you?moveBudget()-CB.moved:hBudget()-HT().moved;
      if(!hero&&!extra&&(!moveBlocked(w)||meleeDecl(w))){
        const near=you?engagedFoes().length:hEngaged(w).length;
        tip+=' · '+(left<=0?'Movement spent': 'Click a square · '+ftOf(left)+' ft left'+
          (near?' · Stay in melee'+(ready&&!missile?' · Shift ≤'+ftOf(Math.max(0,SHIFT-(you?CB.moved:HT().moved)))+' ft to keep attack':''):(!declOf(w)||meleeDecl(w))?' · Walking into melee ends your attack':''));
      }else if(!aim)tip+=' · No free movement';
    }else if(declare&&f){
      const action=declOf(ME0);
      if(action&&DK_ATK.has(action.k)){
        const gate=attackGate(ME0,f);
        tip=gate.no|| (action.k==='close'?'Close moves you toward the foe without attacking.':
          action.k==='charge'?'Charge attempts a moving attack.':'Commit actions, then attack on your turn if still in reach.');
      }
    }
    $('combat-hud').innerHTML=strip(firstName(),curHp(),CUR.hpMax,round,phase,focus,tip,ready);
  }
  function update(actor,status){
    const box=$('combat-prompt');
    if(!CB||!box)return;
    const declare=CB.phase==='declare',manual=['pc','hench'].includes(CB.phase);
    const end=box.querySelector('[data-cact=end]');
    const aim=!!CB.aim;
    if(!declare||aim) document.getElementById('decl').classList.remove('on');
    actions(manual,aim);
    const w=manual&&!aim?actorNow():null;
    const dc=w&&declOf(w);
    let hint=dc?.k==='move'?'Click a square':dc?.sub==='bind'?'Click the fallen ally':
      dc?.sub==='door'?'Click the door':dc?.k==='none'?'End your turn':
      dc&&DK_ATK.has(dc.k)&&!CB.target?'Mark a foe':CB.inSurprise?'Surprise':'Segment '+(CB.seg||1);
    if(dc){
      const action=DK_LIST.find(([key])=>key===dc.k)?.[1];
      if(dc.k==='cast')hint=dc.lost?'Spell lost · move or end turn':dc.begun?'Casting · end turn':'Cast '+dc.I.name+' (2)';
      else if(DK_ATK.has(dc.k)){
        const target=CB.target&&fighting(CB.target)?CB.target:null;
        const reason=target&&attackGate(w,target).no;
        hint=action+' · '+(!target?'Choose a foe':reason?'Attack blocked':target.name);
        box.title=reason||'';
      }else if(action&&dc.k!=='none')hint=action+' · '+hint;
    }
    if(!dc||!DK_ATK.has(dc.k))box.title='';
    const label=box.firstElementChild;
    if(w){
      label.setAttribute('role','button');label.tabIndex=0;label.title='Open character sheet';
      label.onclick=()=>sheetFor(idOfW(w));
      label.onkeydown=e=>{if(e.key==='Enter')label.click()};
      label.innerHTML=ESC(actor)+' · Your turn<small>'+ESC(hint)+'</small>';
    }else{
      label.setAttribute('role','status');label.removeAttribute('tabindex');label.title='';
      label.onclick=label.onkeydown=null;
      label.textContent=aim?'Choose a spell target · Esc cancels':declare?'':status;
      $('wpick')?.classList.remove('on');$('spick')?.classList.remove('on');
    }
    end.hidden=!manual||aim;
    end.disabled=end.hidden;
    end.firstChild.nodeValue=CB.heroicOnly&&CB.phase==='pc'?'Wait for Initiative ':'End Turn ';
    solo(w,declare,aim,status);
    box.dataset.phase=aim?'aim':declare?'declare':manual?'turn':'auto';
  }
  function result(title,detail,review=false){
    if(CB||!CUR)return;
    clear();
    const box=document.createElement('div');
    box.id='combat-result';
    box.innerHTML='<div role="status"><b></b><small></small></div><button class="wide"></button>';
    box.querySelector('b').textContent=title;
    box.querySelector('small').textContent=detail;
    const button=box.querySelector('button');
    button.textContent=review?'Review Outcome':'Continue';
    button.onclick=()=>{
      clear();
      if(!review||CB)return;
      winShell(title,'Inn of the Welcome Wench',
        '<p>'+ESC(review)+'</p><p>Current health · '+curHp()+' / '+Number(CUR.hpMax)+' HP</p>'+
        (recovering()?'<p>Recover until '+ESC(dateText(fromAbs(CUR.recoverUntil))+' · '+GHTime.format(fromAbs(CUR.recoverUntil).min))+'. Travel, training and combat are unavailable until then.</p>':'<p>You are fit to travel.</p>'),
        '<div class="win-f"><button class="btn" data-close>Close</button><button class="buy" id="outcome-rest">Rest options</button></div>','',420);
      bindClose();$('outcome-rest').onclick=recoveringWin;
    };
    $('abar').append(box);
  }
  function clear(){$('combat-result')?.remove()}
  return {update,result,clear,strip};
})();
