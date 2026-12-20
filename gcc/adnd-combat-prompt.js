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
      if(key==='flee')b.title=w===ME0?'Auto-retreat · foes in reach strike at +4':'Fall back toward your company';
    }
  }
  function update(actor,status){
    const box=$('combat-prompt');
    if(!CB||!box)return;
    const declare=CB.phase==='declare',manual=['pc','hench'].includes(CB.phase);
    const end=box.querySelector('[data-cact=end]');
    const commit=box.querySelector('[data-commit]');
    const aim=!!CB.aim;
    actions(manual,aim);
    const text=aim?'Choose a spell target · Esc cancels':declare?'Round '+CB.round+' · Declare actions':
      manual?actor+' · '+(CB.inSurprise?'Surprise':('Segment '+(CB.seg||1))):status;
    if(box.firstElementChild.textContent!==text)box.firstElementChild.textContent=text;
    commit.hidden=!declare||aim;
    commit.disabled=commit.hidden;
    if(declare)commit.id='decl-go';else commit.removeAttribute('id');
    end.hidden=!manual||aim;
    end.disabled=end.hidden;
    end.firstChild.nodeValue=CB.heroicOnly&&CB.phase==='pc'?'Wait for Initiative ':'End Turn ';
    box.dataset.phase=aim?'aim':declare?'declare':manual?'turn':'auto';
    commit.onclick=()=>{if(CB?.phase==='declare'&&!CB.aim)declDone()};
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
