// Independent actors use the same raw ID as their company mount record.
// A creature occupies exactly one of those stores at a time.
window.GCCCreatures=(()=>{
  const types={'horse-heavy':'war_horse_heavy','horse-medium':'war_horse_medium','horse-light':'war_horse_light',
    'horse-draft':'draft_horse','horse-wild':'nag','horse-pony':'pony',mule:'mule',hippogriff:'hippogriff'};
  const key=()=> 'gcc-creatures:'+JSON.stringify([typeof GCCAuth==='undefined'?null:GCCAuth.getUser?.()?.uid||null,ADNDWhere.camp()]);
  const frame=id=>'independent:'+id;
  const close=id=>ActorWindows.frames.get(frame(id))?.close();
  let host;
  function write(rows){
    if(!host.canGive())throw Error('GM permission required.');
    localStorage.setItem(key(),JSON.stringify(rows));
    GCCCreatureSync.modified();
  }
  function list(){
    if(!host?.canGive())return [];
    const data=JSON.parse(localStorage.getItem(key())||'[]');
    if(!Array.isArray(data))throw Error('Invalid creature records.');
    return data;
  }
  function initialHP(b,dice){
    const h=b.hd,roll=ADNDMonsters.rollDice;
    if(b.hp)return Math.max(1,roll(b.hp));
    if(!Number.isInteger(dice)||dice<1)return '';
    return Math.max(1,roll(dice+'d8')+(h?.modifier==='minus'?-1:1)*(+h?.bonus||0)+(b.hpBonus?roll(b.hpBonus):0));
  }
  function show(bookId,existing,creation,template){
    if(!host.canGive())return;
    const b=existing?.template||template||ADNDBestiary.get(bookId),scope=key();
    if(!b)return;
    const dice=existing?.dice??(b.hdRange?b.hdRange[0]+Math.floor(Math.random()*(b.hdRange[1]-b.hdRange[0]+1)):b.hd?.hitDice);
    const hp=existing?.hpMax??initialHP(b,dice);
    const id=existing?.id||'beast-'+crypto.getRandomValues(new Uint32Array(3)).join('-');
    let original=existing;
    ActorWindows.open(frame(id),(root,w,dismiss)=>{
      const esc=x=>host.esc(String(x??''));
      const stats=[['AC',b.acText??b.ac],['Hit dice',b.hdRange?dice+' ('+GCCMonsterBook.hd(b)+')':GCCMonsterBook.hd(b)],['Size',b.size],['Morale',b.morale],
        ['Ground',b.move&&b.move/10+'″'],['Flight',b.fly&&b.fly/10+'″'],['Swim',b.swim&&b.swim/10+'″'],
        ['Alignment',b.align],['Intelligence',b.int],['Senses',b.senses],
        ['Special abilities',b.abilities],['Attacks',b.atkText||b.attacks?.map(a=>a.name+' '+(a.byWeapon?'by weapon':a.dmg)).join(' · ')]];
      w.classList.add('on');
      w.innerHTML='<div class="win-h"><b></b><button class="win-x" aria-label="Close">×</button></div>'+
        '<form data-creature-sheet class="win-b" style="padding:16px;overflow:auto;display:grid;gap:12px;align-content:start">'+
        '<div class="cat">'+esc(b.name)+(b.kind?' · '+esc(b.kind):' · OSRIC '+esc(b.page||''))+'</div>'+
        '<label>Name<input class="gr-in" style="width:100%" name="label" required maxlength="60"></label>'+
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">'+
        '<label>Current HP<input class="gr-in" name="hp" style="width:100%" type="number" required></label>'+
        '<label>Maximum HP<input class="gr-in" name="max" style="width:100%" type="number" min="1" required></label></div>'+
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px">'+
        stats.filter(([,v])=>v!=null&&v!=='').map(([k,v])=>'<div><small style="color:var(--tx3)">'+k+'</small><br><b>'+esc(v)+'</b></div>').join('')+'</div>'+
        '<label>Notes<textarea class="gr-in" style="width:100%" rows="3" maxlength="2000" name="notes"></textarea></label>'+
        '<small data-hint></small><div role="alert" style="color:#ffac90"></div><div><button class="btn" type="submit"></button></div></form>';
      const form=w.querySelector('form'),fields=form.elements;
      const interaction=GCCContacts.editor(form,original||b,form.querySelector('[data-hint]'));
      w.querySelector('.win-x').onclick=dismiss;
      fields.label.value=original?.name||creation?.name||b.name;
      fields.hp.value=original?.hp??hp;fields.max.value=hp;fields.notes.value=original?.notes||'';
      function heading(){
        w.querySelector('.win-h b').textContent=original?.name||'New creature';
        form.querySelector('button').textContent=original?'Save changes':'Create actor';
        form.querySelector('[data-hint]').textContent=(GCCMonsterBook.playable(b)?'Drag the saved actor from Actors onto an open scene square to place this actor. ':'Reference only. ')+(types[bookId]?
          'To assign this creature, open the owner’s Mounts tab and choose Assign mount.':'No mount profile.');
      }
      heading();
      if(original?.placement){
        const p=original.placement;
        form.querySelector('[data-hint]').textContent='Placed · '+p.scene+' · '+(p.level??'ground')+' · '+(p.dead?'Dead':p.fled?'Fled':p.surrendered?'Surrendered':GCCContacts.label(original))+'. Remove from this scene before editing or assigning.';
        for(const field of form.querySelectorAll('input,textarea,button'))if(!field.closest('details'))field.disabled=true;
        const update=document.createElement('button');update.type='button';update.className='buy';
        update.textContent='Save interaction';update.dataset.interaction='';
        update.onclick=()=>{try{GCCCreatureScenes.change(original,interaction())}catch(e){form.querySelector('[role=alert]').textContent=e.message}};
        const remove=document.createElement('button');remove.type='button';remove.className='btn';
        remove.textContent='Remove from scene';
        remove.onclick=()=>{try{GCCCreatureScenes.remove(original)}catch(e){form.querySelector('[role=alert]').textContent=e.message}};
        form.querySelector('button').replaceWith(update,remove);
      }
      form.onsubmit=e=>{
        if(original?.placement){e.preventDefault();return}
        e.preventDefault();
        const status=form.querySelector('[role=alert]');
        try{
          if(!host.canGive()||scope!==key())throw Error('Account or GM access changed.');
          const rows=list(),i=rows.findIndex(x=>x.id===id);
          if(JSON.stringify(rows[i])!==JSON.stringify(original))throw Error('Creature changed. Reopen its sheet.');
          const name=fields.label.value.trim(),now=fields.hp.valueAsNumber,max=fields.max.valueAsNumber;
          if(!name||!Number.isSafeInteger(now)||!Number.isSafeInteger(max)||max<1||now>max)throw Error('Check name and hit points.');
          const record={...original,id,bookId,dice,name,contact:interaction(),hp:now,hpMax:max,notes:fields.notes.value.trim()};
          if(template)record.template=JSON.parse(JSON.stringify(template));
          if(types[bookId])record.type=types[bookId];
          if(i<0)rows.push(record);else rows[i]=record;
          write(rows);
          original=record;heading();status.textContent='Saved to Actors.';
          host.saved();
          if(creation){const once=creation;creation=null;once.saved(record)}
        }catch(err){status.textContent=err.message}
      };
      return {};
    });
  }
  return {init:x=>host=x,key,write,list,show,close,initialHP,allowed:()=>host?.canGive()};
})();
