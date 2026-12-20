// Only the existing encounter controller changes turns or grants rewards.
window.CombatPrompt=(()=>{
  function update(actor,status){
    const box=$('combat-prompt');
    if(!CB||!box)return;
    const declare=CB.phase==='declare',manual=['pc','hench'].includes(CB.phase);
    const end=box.querySelector('[data-cact=end]');
    const commit=box.querySelector('[data-commit]');
    const aim=!!CB.aim;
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
