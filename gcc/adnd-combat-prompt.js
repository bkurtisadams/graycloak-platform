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
        hint=action+' · '+(!target?'Choose a foe':reason?'Check target':target.name);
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
  return {update,result,clear};
})();
