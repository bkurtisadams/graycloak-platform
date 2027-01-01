// Personal parties share a settlement, but every load belongs to one sheet.
const PartyLoot=(()=>{
  const walkers=()=>party().filter(m=>m.personalPC&&walks(m)&&!actionReason(m));
  const carriers=()=>[...(actionReason()?[]:[CUR]),...walkers().map(m=>m.ch)];
  const sources=()=>carriers().concat(party().filter(m=>m.personalPC&&Rescue.accessible(m)).map(m=>m.ch));
  const returning=()=>[CUR,...party().filter(m=>m.personalPC&&(m.carried||!m.fallen&&!m.stay)).map(m=>m.ch)];
  const name=c=>c.characterName||'Unnamed';
  function load(c,extra=0){
    return loadInfo(extra+(c===CUR?0:holdW(String(c._id))),c);
  }
  function room(c){
    const L=load(c);
    return Math.max(0,Math.floor((L.th?.maximum??1500)-L.w+
      (c===CUR?Math.max(0,porterCap()-carriedCoins(c)):0)));
  }
  function pace(){
    return SC==='dungeon'&&!CB?Math.min(moveRate(),...walkers().map(m=>load(m.ch).move)):moveRate();
  }
  function blocked(){
    if(SC!=='dungeon'||CB)return false;
    const c=carriers().find(x=>load(x).cat==='overloaded');
    if(!c)return false;
    toast(name(c)+' is overloaded. Open Party → Party loads to move or drop equipment.');
    return true;
  }
  function tracked(c,k,p){
    return Math.min(p[k],Math.max(0,Math.floor(+c.pendingCoins?.[k]||0)));
  }
  function value(sheets=returning()){
    const rates=ADNDPurse.CP_VALUE;
    let cp=0;
    for(const c of sheets){
      const p=purse(c);
      for(const k of COIN_K)cp+=tracked(c,k,p)*rates[k];
      for(const r of c.items||[])if(r.pendingXP&&!awayOf(c,r))cp+=Math.round((+r.value||0)*rates.gp);
    }
    return cp/rates.gp;
  }
  // PT9.9.7 — approved whole-XP rotation for treasure only. Respect the
  // existing NPC shares. The PCs who received extras least recently go first.
  function treasureAwards(sheets,members,v,T){
    const npc=new Map();
    let pool=v;
    for(const m of members){
      if(m.personalPC)continue;
      const share=Math.floor(v*memberShares(m)/T);
      npc.set(m,share);
      pool-=share;
    }
    const base=Math.floor(pool/sheets.length),extra=pool%sheets.length;
    const pcs=sheets.map(c=>({c,xp:base,turn:Number.isSafeInteger(c.treasureXpTurn)?c.treasureXpTurn:0}));
    // Stable sorting keeps party order for first-time ties. Only a committed
    // settlement writes turn numbers. Coin recipient choices are independent.
    let turn=Math.max(0,...pcs.map(r=>r.turn));
    const queue=pcs.slice().sort((a,b)=>a.turn-b.turn);
    for(const r of queue.slice(0,extra)){
      r.xp++;
      r.next=++turn;
    }
    return {pcs,npc,pool};
  }
  function plan(){
    // Only the existing XP and NPC share calculations use whole GP.
    const sheets=returning(),gp=value(sheets),v=Math.floor(gp),coins=ADNDPurse.empty();
    const members=party().filter(m=>!m.personalPC||sheets.includes(m.ch));
    const T=4+members.reduce((n,m)=>n+memberShares(m),0);
    const awards=treasureAwards(sheets,members,v,T);
    const inputs=sheets.map(c=>{
      const p=purse(c),taken={};
      for(const k of COIN_K){
        taken[k]=tracked(c,k,p);
        coins[k]+=taken[k];
      }
      return {id:c._id,taken};
    });
    // Reserve the existing NPC share payments before dividing the net coins.
    // Only actual NPC payments can make change. Personal purses stay separate.
    const credits=new Map();
    if(sheets.length>1)for(const m of members){
      if(m.personalPC)continue;
      const due=awards.npc.get(m);
      const paid=Math.min(due,ADNDPurse.toGP(coins));
      if(!paid)continue;
      Object.assign(coins,ADNDPurse.deductGP(coins,paid).purse);
      credits.set(m,paid);
    }
    const each={},extras=[];
    for(const k of COIN_K){
      each[k]=Math.floor(coins[k]/sheets.length);
      for(let i=0;i<coins[k]%sheets.length;i++)extras.push(k);
    }
    const key=JSON.stringify([inputs,gp,T,coins,members.map(m=>m.id),awards.pcs.map(r=>r.turn)]);
    return {sheets,members,gp,v,T,awards,inputs,credits,each,extras,key};
  }
  function distribute(p,choices){
    const {sheets,inputs,each,extras}=p;
    if(choices.length!==extras.length||choices.some(i=>!Number.isInteger(i)||!sheets[i]))
      throw Error('Choose a recipient for each remaining coin.');
    const rows=[];
    sheets.forEach((c,i)=>{
      const wallet=purse(c),share={...each};
      extras.forEach((k,j)=>{if(choices[j]===i)share[k]++;});
      for(const k of COIN_K)wallet[k]+=share[k]-inputs[i].taken[k];
      setPurse(c,wallet);
      c.pendingCoins=ADNDPurse.empty();
      for(const r of c.items||[])if(r.pendingXP&&!awayOf(c,r))r.pendingXP=0;
      if(ADNDPurse.totalCoins(share))rows.push(ESC(name(c))+' · '+describe(share)+' · '+weight(ADNDPurse.totalCoins(share)));
    });
    if(rows.length&&sheets.length>1)card('<b>Coins divided in Hommlet</b>'+rows.map(r=>'<div class="d">'+r+'</div>').join(''));
  }
  const describe=p=>COIN_K.filter(k=>p[k]).map(k=>p[k].toLocaleString()+' '+k).join(', ');
  function settle(){
    if(document.getElementById('loot-remainder'))return false;
    const p=plan();
    const commit=choices=>SceneEconomy.run(()=>{
      const fresh=plan();
      if(fresh.key!==p.key)throw Error('Treasure or party changed. Reload to settle.');
      distribute(fresh,choices);
      settleTreasure(fresh);
      return true;
    });
    if(!p.extras.length)return commit([]);
    const dialog=document.createElement('dialog');
    dialog.id='loot-remainder';
    dialog.style.cssText='width:min(28rem,85vw);max-height:80vh;overflow:auto;background:var(--panel,#292014);color:var(--tx);border:1px solid var(--gold,#b99251);border-radius:8px;font:inherit';
    const options=p.sheets.map((c,i)=>'<option value="'+i+'">'+ESC(name(c))+'</option>').join('');
    dialog.innerHTML='<form><h3 style="margin-top:0">Divide the coins in Hommlet</h3>'+
      '<p>'+(describe(p.each)?'Each returning PC receives '+describe(p.each)+'.':'There are too few coins for an equal split.')+' Choose who carries each remaining coin.</p>'+
      p.extras.map((k,i)=>'<label style="display:flex;align-items:center;gap:1em;margin:.5em 0">1 '+k+' <select required style="flex:1;min-width:0;font:inherit"><option value="">Choose a PC</option>'+options+'</select></label>').join('')+
      '<p role="status"></p><button type="submit">Confirm division</button></form>';
    dialog.oncancel=e=>e.preventDefault();
    dialog.querySelector('form').onsubmit=e=>{
      e.preventDefault();
      if(!commit(Array.from(dialog.querySelectorAll('select'),s=>Number(s.value)))){
        dialog.querySelector('[role=status]').textContent='Could not save. Retry or reload to check the party.';
        return;
      }
      dialog.close();dialog.remove();hud();
    };
    document.body.append(dialog);dialog.showModal();
    return false;
  }
  function movable(c){
    return (c.items||[]).filter(r=>!r.worn&&!isWorn(c,r)&&!r._nocarry&&!r.st?.lit&&!offLoad(c,r)&&!isMagicCont(r)&&
      !bagCount(r)&&!c.items.some(child=>child.in&&child.in===r._id))
      .sort((a,b)=>Number(!!b.treasure)-Number(!!a.treasure));
  }
  function removeWeapon(c,r){
    if(!['weapon','ranged'].includes(r.notes))return;
    for(let n=0;n<(+r.qty||1);n++){
      const i=(c.weapons||[]).findIndex(w=>w.itemId?w.itemId===r._id:w.name===r.name);
      if(i<0)break;
      c.weapons.splice(i,1);
      if(i===+c.wieldIdx)c.wieldIdx=0;
      else if(i<+c.wieldIdx)c.wieldIdx--;
    }
  }
  const weight=n=>lbText(n,'0')+' lb';
  const speed=L=>L.cat==='overloaded'?'Overloaded':L.move+'″';
  function list(cs,key,selected){
    return '<select id="'+key+'" style="max-width:100%;padding:5px;font:inherit;background:var(--chip);color:var(--tx)">'+
      cs.map((c,i)=>'<option value="'+i+'"'+(c===selected?' selected':'')+'>'+ESC(name(c))+' · '+weight(room(c))+' free · '+speed(load(c))+'</option>').join('')+'</select>';
  }
  function manage(from){
    if(CB||dungeonStep||path?.length||stairBusy||exitingDungeon||SC==='road')return toast('Stop moving and finish combat first.');
    const cs=sources();
    if(!carriers().length)return toast("No one can move equipment right now.");
    from=cs.includes(from)?from:cs.find(c=>load(c).cat==='overloaded'||value([c]))||cs[0];
    gearSetup(from);
    const pile={name:'Party loads',coins:purse(from),items:movable(from)};
    edit(pile,from);
  }
  function transfer(pile,from,to,got,picked){
    const drop=!to,items=pile.items;
    const source=from?purse(from):pile.coins,dest=drop?groundPile():null;
    const out=drop?dest.coins:purse(to),pending={};
    for(const [k,n] of Object.entries(got)){
      if(!(source[k]>=n))throw Error('Coin amount changed.');
      if(from){
        pending[k]=Math.min(n,tracked(from,k,source));
        if(pending[k])from.pendingCoins[k]-=pending[k];
      }
      source[k]-=n;out[k]=(out[k]||0)+n;
    }
    if(from)setPurse(from,source);
    if(drop){
      dest.unbanked??={};
      for(const [k,n] of Object.entries(pending))dest.unbanked[k]=(dest.unbanked[k]||0)+n;
    }else{
      setPurse(to,out);
      bankPending(from?pending:got,picked,from?null:pile,to);
    }
    for(const r of picked){
      const src=from?from.items:items,index=src.indexOf(r);
      if(index<0||from&&!movable(from).includes(r))throw Error('Item changed.');
      src.splice(index,1);
      if(from){
        removeWeapon(from,r);r.in=null;
        if(drop)dest.items.push({kind:'gear',name:r.name,value:r.value||0,rows:[r]});
        else restoreRows([r],to);
      }else stowTreasure(r,to);
    }
    if(from)deriveGear(from);
    if(to)deriveGear(to);
    const what=[...Object.keys(got).map(k=>got[k]+' '+k),...picked.map(r=>r.name)].join(', ');
    logl(ESC(drop?name(from)+' dropped '+what:name(to)+' received '+what+(from?' from '+name(from):''))+'.');
  }
  // A proposed load, not a settlement. Pack indivisible items first, then
  // split each denomination in rounds, skipping carriers who are full.
  function suggest(cs,coins,items){
    const rows=cs.map(c=>({c,free:room(c),coins:ADNDPurse.empty()}));
    const owners=items.map(()=>-1);
    const byRoom=(a,b)=>b.free-a.free;
    const order=items.map((r,i)=>({i,w:lootW(r)})).sort((a,b)=>b.w-a.w);
    for(const {i,w} of order){
      const best=rows.slice().sort(byRoom)[0];
      if(best.free<w)continue;
      owners[i]=rows.indexOf(best);
      best.free-=w;
    }
    for(const k of COIN_K){
      let left=coins[k]||0;
      while(left>0){
        const open=rows.filter(r=>r.free>=1).sort(byRoom);
        if(!open.length)break;
        const share=Math.max(1,Math.floor(left/open.length));
        for(const r of open){
          const n=Math.min(left,share,r.free);
          r.coins[k]+=n;r.free-=n;left-=n;
        }
      }
    }
    return {rows,owners};
  }
  function split(pile,cs,coins,items,first){
    const snapshot=JSON.stringify(pile);
    const keys=COIN_K.filter(k=>coins[k]);
    const {rows,owners}=suggest(cs,coins,items);
    const options=selected=>cs.map((c,i)=>'<option value="'+i+'"'+(i===selected?' selected':'')+'>'+ESC(name(c))+'</option>').join('');
    const lines=rows.map(({c,coins:given},i)=>
      '<section class="haul-row"><b>'+ESC(name(c))+'</b><div class="haul-fields">'+keys.map(k=>
        '<label>'+k+' <input class="gm-in" type="number" min="0" max="'+coins[k]+'" step="1" value="'+given[k]+'" data-haul="'+i+'" data-kind="'+k+'" aria-label="'+ESC(name(c))+' '+k+'"></label>').join('')+
      '</div><div data-load="'+i+'"></div></section>').join('');
    const goods=items.map((r,i)=>'<label class="row"><span class="nm">'+ESC(r.name)+' · '+weight(lootW(r))+(r.value?' · '+Number(r.value).toLocaleString()+' gp':'')+'</span>'+
      '<select class="gm-in" data-owner="'+i+'"><option value="-1">Leave here</option>'+options(owners[i])+'</select></label>').join('');
    winShell('Distribute among party',pile.name+' · '+ADNDTreasure.gpValue({coins,items}).toLocaleString()+' gp selected',
      '<div id="haul"><div class="note">Choose who carries the treasure. Shares and XP are settled in Hommlet.</div>'+
      (keys.length?'<div class="cat">'+describe(coins)+'</div>':'')+lines+goods+
      '<label class="row">First to handle the treasure <select class="gm-in" id="haul-first">'+options(cs.indexOf(first))+'</select></label>'+
      '<div id="haul-left"></div></div>',
      '<div class="note" id="haul-pace" role="status"></div><div class="win-f"><button class="buy" id="haul-save">Confirm distribution</button>'+
      '<button class="btn" id="haul-back">Back</button><button class="btn" data-close>Cancel</button></div>','',560);
    bindClose();
    const form=$('haul'),save=$('haul-save'),handler=$('haul-first');
    const fields=[...form.querySelectorAll('[data-haul]')],choices=[...form.querySelectorAll('[data-owner]')];
    function preview(){
      const plan=cs.map(c=>({c,got:{},picked:[],w:0}));
      const left={...pile.coins},remaining=new Set(pile.items);
      let error='';
      for(const field of fields){
        const r=plan[+field.dataset.haul],k=field.dataset.kind,n=field.valueAsNumber;
        if(!Number.isSafeInteger(n)||n<0){error='Enter whole, nonnegative coin amounts.';continue;}
        if(n){r.got[k]=n;r.w+=n;left[k]-=n;}
        if(pile.coins[k]-left[k]>coins[k])error='Only '+coins[k].toLocaleString()+' '+k+' selected.';
      }
      for(const choice of choices){
        const r=plan[+choice.value],item=items[+choice.dataset.owner];
        if(r){r.picked.push(item);r.w+=lootW(item);remaining.delete(item);}
      }
      const loads=plan.map((r,i)=>{
        const current=load(r.c),after=load(r.c,r.w);
        form.querySelector('[data-load="'+i+'"]').textContent=weight(current.w)+' → '+weight(after.w)+' / '+weight(after.th?.maximum??1500)+' · '+LOAD_WORD[after.cat]+' · '+speed(after);
        handler.options[i].disabled=!r.picked.length&&!Object.keys(r.got).length;
        return after;
      });
      const taking=plan.filter((_,i)=>!handler.options[i].disabled);
      if(handler.selectedIndex<0||handler.options[handler.selectedIndex].disabled)
        handler.selectedIndex=plan.indexOf(taking[0]);
      const slow=loads.some(L=>L.cat==='overloaded')?'Cannot move':Math.min(...loads.map(L=>L.move))+'″';
      $('haul-left').textContent=error?'':'Left here · '+([describe(left),...[...remaining].map(r=>r.name)].filter(Boolean).join(', ')||'Nothing');
      $('haul-pace').textContent=error||'Party movement · '+slow+' · '+taking.length+' of '+cs.length+' carrying treasure';
      save.disabled=!!error||!taking.length;
      return {taking,over:plan.filter((r,i)=>taking.includes(r)&&loads[i].cat==='overloaded')};
    }
    form.oninput=form.onchange=preview;
    preview();
    $('haul-back').onclick=()=>edit(pile,null,{coins,items,first});
    save.onclick=()=>{
      if(!form.isConnected||!win.classList.contains('on'))return;
      const active=carriers();
      if(CB||dungeonStep||path?.length||stairBusy||exitingDungeon||curHp()<=0||
        !lootHere().includes(pile)||Math.hypot(pile.x-tok.x,pile.y-tok.y)>1.6||
        active.length!==cs.length||cs.some((c,i)=>active[i]!==c)||snapshot!==JSON.stringify(pile)||
        items.some(r=>!pile.items.includes(r))||!TreasureTraps.ready(pile)){
        closeWin();return toast('The party or treasure changed. Reopen the treasure window.');
      }
      const {taking,over}=preview();
      if(save.disabled)return;
      if(over.length&&!confirm('Overloaded: '+over.map(r=>name(r.c)).join(', ')+'. The party cannot move. Continue anyway?'))return;
      const who=cs[handler.selectedIndex];
      if(!taking.some(r=>r.c===who)||!TreasureTraps.allowTake(pile,who))return;
      const ok=SceneEconomy.run(()=>{
        for(const {c,got,picked} of taking)transfer(pile,null,c,got,picked);
        saveLoot();saveChar(CUR);
        return true;
      },true);
      if(!ok){if(LOOT.includes(pile))edit(pile);return;}
      closeWin();hud();draw();
      if(!isEmptyLoot(pile))edit(pile);
    };
  }
  function edit(pile,from=null,selection=null){
    if(!from&&!TreasureTraps.ready(pile))return TreasureTraps.show(pile);
    if(!carriers().length)return toast('No one can carry treasure right now.');
    const cs=carriers(),targets=cs.filter(c=>c!==from),items=pile.items;
    // Moving equipment from a patient into their carrier's pack adds no weight.
    const alreadyHeld=to=>from&&Rescue.assigned(to).some(m=>m.ch===from);
    const preview=(to,w)=>load(to,alreadyHeld(to)?0:w);
    const itemWeight=r=>from?rowW(r):lootW(r);
    const amounts=COIN_K.filter(k=>pile.coins[k]>0);
    const input='style="width:85px;font:inherit;padding:4px;background:var(--chip);color:var(--tx);border:1px solid var(--brd)"';
    const rows=amounts.map(k=>'<label class="row"><span class="nm">'+pile.coins[k].toLocaleString()+' '+k+'</span><span class="pr">'+weight(pile.coins[k])+'</span><input '+input+' data-coin="'+k+'" type="number" min="0" max="'+pile.coins[k]+'" value="'+(from?0:pile.coins[k])+'"></label>').join('')+
      items.map((r,i)=>'<label class="row"><span class="nm"><input type="checkbox" data-it="'+i+'" '+(from?'':'checked')+'> '+ESC(r.name)+(r.grade?' · '+ESC(r.grade)+' gem':'')+'</span><span class="pr">'+weight(itemWeight(r))+' · '+(r.value?r.value.toLocaleString():'?')+' gp</span></label>').join('');
    const summary=cs.map(c=>{
      const L=load(c);
      return '<div class="row"><span class="nm">'+ESC(name(c))+'</span><span>'+weight(L.w)+' / '+weight(L.th?.maximum??1500)+' · '+speed(L)+'</span></div>';
    }).join('');
    winShell(pile.name,from?'Move coins, treasure or unworn gear. Empty containers before moving them.':'Worth '+ADNDTreasure.gpValue(pile).toLocaleString()+' gp in all',
      (from?summary+'<label class="row">From '+list(sources(),'loot-from',from)+'</label>':'')+
      (targets.length?'<label class="row">'+(from?'Give to':'Carrier')+' '+list(targets,'loot-carrier',targets[0])+'</label>':'')+
      (rows||'<div class="empty">No transferable equipment or coins.</div>'),
      '<div class="note" id="loot-load" aria-live="polite"></div><div class="win-f" style="flex-wrap:wrap">'+
      (targets.length?'<button class="buy" id="loot-take">'+(from?'Give selected':'Take selected')+'</button><button class="btn" id="loot-fit">Fit to carrier</button>':'')+
      (!from&&cs.length>1?'<button class="buy" id="loot-split">Distribute among party</button>':'')+
      (from?'<button class="btn" id="loot-drop">Drop selected</button><button class="btn" id="loot-rescue">Rescue</button>':'')+
      '<button class="btn" data-close>'+(from?'Done':'Leave the rest')+'</button></div>','',520);
    bindClose();
    if(from)$('loot-from').onchange=e=>manage(sources()[+e.target.value]);
    const panel=$('loot-load');
    const target=()=>targets[+$('loot-carrier')?.value];
    const fields=[...win.querySelectorAll('[data-coin]')],checks=[...win.querySelectorAll('[data-it]')];
    if(selection){
      for(const field of fields)field.value=selection.coins[field.dataset.coin]??0;
      for(const b of checks)b.checked=selection.items.includes(items[+b.dataset.it]);
      if(targets.includes(selection.first))$('loot-carrier').value=targets.indexOf(selection.first);
    }
    const count=i=>Math.min(+i.max,Math.max(0,Math.floor(+i.value||0)));
    const chosen=()=>checks.filter(b=>b.checked).map(b=>items[+b.dataset.it]);
    function update(){
      const to=target(),w=fields.reduce((s,i)=>s+count(i),0)+chosen().reduce((s,r)=>s+itemWeight(r),0);
      const any=fields.some(count)||chosen().length;
      if(from)$('loot-drop').disabled=!any;
      if(!to)return;
      const after=preview(to,w);
      $('loot-load').textContent=name(to)+' · '+weight(load(to).w)+' → '+weight(after.w)+' · '+speed(after)+
        (after.cat==='overloaded'?' · Reduce the amount or fit to carrier.':' · '+LOAD_WORD[after.cat]);
      $('loot-take').disabled=!any;
      if($('loot-split'))$('loot-split').disabled=!any;
    }
    for(const el of [...fields,...checks,$('loot-carrier')])if(el)el.oninput=el.onchange=update;
    update();
    if($('loot-split'))$('loot-split').onclick=()=>split(pile,cs,
      Object.fromEntries(fields.map(i=>[i.dataset.coin,count(i)])),chosen(),target());
    if(targets.length)$('loot-fit').onclick=()=>{
      let space=alreadyHeld(target())?Infinity:room(target());
      for(const b of checks){const n=itemWeight(items[+b.dataset.it]);b.checked=n<=space;if(b.checked)space-=n;}
      for(const i of fields){i.value=Math.min(+i.max,Math.floor(space));space-=+i.value;}
      update();
    };
    function commit(drop){
      if(!panel.isConnected||!win.classList.contains('on'))return;
      const to=drop?null:target(),active=carriers(),picked=chosen();
      if(CB||dungeonStep||stairBusy||exitingDungeon||(!drop&&!active.includes(to))||
        (from?!sources().includes(from):!lootHere().includes(pile)))return toast('Reopen the treasure window.');
      const got=Object.fromEntries(fields.filter(count).map(i=>[i.dataset.coin,count(i)]));
      if(!picked.length&&!Object.keys(got).length)return;
      const added=Object.values(got).reduce((sum,n)=>sum+n,0)+picked.reduce((sum,r)=>sum+itemWeight(r),0);
      if(cs.length>1&&to&&preview(to,added).cat==='overloaded'&&!confirm(name(to)+' will be overloaded and cannot move. Continue anyway?'))return;
      if(!from&&!TreasureTraps.allowTake(pile,to))return;
      const ok=SceneEconomy.run(()=>{
        transfer(pile,from,to,got,picked);
        if(!from||drop)saveLoot();
        saveChar(CUR);
        return true;
      },true);
      if(!ok){
        // Rollback can replace item objects. Bind the retry to the restored rows.
        if(from)manage(from);else if(LOOT.includes(pile))edit(pile);
        return;
      }
      closeWin();hud();draw();
      if(from)manage(from);
      else if(cs.length>1&&!isEmptyLoot(pile))edit(pile);
    }
    if(targets.length)$('loot-take').onclick=()=>commit(false);
    if(from){$('loot-drop').onclick=()=>commit(true);$('loot-rescue').onclick=Rescue.open;}
  }
  return {edit,manage,pace,blocked,value,settle,load,returning};
})();
