// RD9.1. A parley record, scoped to the existing party and tribe contact.
// A willingness to listen never implies a merchant, inventory or spell.
window.DungeonBargains=(()=>{
  'use strict';
  const token=f=>JSON.stringify([f.gid,f.i]);
  const actions={
    request:['party',null,'requested','Ask about an exchange'],
    offer:['gm',null,'offered','Offer terms'],
    quote:['gm','requested','offered','Reply with terms'],
    refuse:['gm','requested','refused','Refuse'],
    withdraw:['party','requested','withdrawn','Withdraw'],
    accept:['party','offered','agreed','Accept terms'],
    decline:['party','offered','declined','Decline'],
    cancel:['gm','offered','cancelled','Withdraw offer'],
    settle:['gm','agreed','settled','Record delivery'],
    close:['gm','agreed','cancelled','Cancel agreement']
  };
  function transition(previous,action,role,fields){
    const rule=actions[action];
    if(!rule||rule[0]!==role||rule[1]!== (previous?previous.status:null))
      throw Error('Reopen the current exchange.');
    const next={...previous,status:rule[2]};
    const read=k=>String(fields[k]??'').trim().slice(0,240);
    if(action==='request'){
      next.request=read('request');
      if(!next.request)throw Error('Describe what you seek and what you offer.');
    }
    if(action==='quote'||action==='offer'){
      next.npc=read('npc');
      next.gives=read('gives');
      next.wants=read('wants');
      if(!next.npc||!next.gives||!next.wants)throw Error('Identify the NPC and give both sides of the bargain.');
    }
    if(['settle','close','refuse','cancel'].includes(action)){
      next.result=read('result');
      if(action==='settle'&&!next.result)throw Error('Record what was actually delivered.');
    }
    return next;
  }
  const field=(name,label,value='')=>'<label style="display:block">'+label+
    '<input class="gm-in" style="width:100%" maxlength="240" data-term="'+name+'" value="'+ESC(value)+'"></label>';
  const button=a=>'<button class="buy" data-bargain="'+a+'">'+actions[a][3]+'</button>';
  const terms=npc=>field('npc','NPC or merchant',npc)+field('gives','NPC provides')+field('wants','Party provides');
  const wrap=(i,html)=>'<section data-deal="'+i+'" style="overflow-wrap:anywhere">'+html+'<div role="status"></div></section>';
  function rows(e,f,gm){
    return (e.deals||[]).map((d,i)=>{
      const here=f&&d.token===token(f);
      let html='<p><b>'+ESC(d.npc||d.name)+'</b> · '+ESC(e.key)+' · '+ESC(d.status)+
        (d.request?'<br>Request · '+ESC(d.request):'')+
        (d.npc?'<br>NPC provides · '+ESC(d.gives)+'<br>Party provides · '+ESC(d.wants):'')+
        (d.result?'<br>GM record · '+ESC(d.result):'')+'</p>';
      if(here&&d.status==='requested')html+=button('withdraw');
      if(here&&d.status==='offered')html+=button('accept')+button('decline');
      if(!here&&!gm&&['requested','offered'].includes(d.status))html+='<small>Continue in Parley with '+ESC(d.name)+'.</small>';
      if(gm&&['requested','offered','agreed'].includes(d.status)){
        html+='<details><summary>GM response</summary>';
        if(d.status==='requested')html+=terms(d.name)+button('quote');
        if(d.status==='agreed')html+='<p>Apply payment, goods or services manually before recording delivery.</p>';
        html+=field('result','Outcome or reason')+(d.status==='agreed'?button('settle')+button('close'):
          button(d.status==='requested'?'refuse':'cancel'))+'</details>';
      }
      return wrap(i,html);
    }).reverse().join('');
  }
  const title='<div class="cat">Trade and services</div>';
  function board(p,e,f){
    const history=(p?.contacts||[]).map(t=>rows(t,t===e?f:null,t===e&&isGM())).join('');
    if(!e)return history?title+history:'';
    return title+'<small>The GM determines what this NPC can offer. Agreements are recorded here. Delivery is manual.</small>'+
      '<details><summary>Discuss an exchange with '+ESC(f.name)+'</summary>'+
      wrap(-1,field('request','Goods, barter or service sought and proposed payment')+button('request'))+
      (isGM()?wrap(-1,terms(f.name)+button('offer')):'')+'</details>'+history;
  }
  function review(e){return e.deals?.length?title+rows(e,null,true):'';}
  let busy=false;
  function bind(root,r,p,e,f,current,refresh){
    const s=CampaignDungeons.active,pc=CUR,level=LV;
    for(const b of root.querySelectorAll('[data-bargain]')){
      const box=b.closest('[data-deal]'),i=Number(box.dataset.deal),action=b.dataset.bargain;
      const role=actions[action][0],old=i<0?null:e.deals[i];
      const valid=()=>b.isConnected&&win.classList.contains('on')&&!CB&&SC==='dungeon'&&
        CampaignDungeons.active===s&&s?.pc===pc&&CUR===pc&&LV===level&&s.renewal[level]===r&&current()&&
        (!p||DungeonCouncil.record(r)===p&&p.contacts.includes(e))&&
        (role==='gm'||p&&f&&(!old||old.token===token(f)));
      let staged=false;
      b.onclick=async()=>{
        if(busy||!valid())return;
        busy=true;
        b.disabled=true;
        try{
          if(role==='gm')await DungeonCouncil.authorize(r);
          if(!valid())return;
          if(!staged){
            if(i>=0&&old!==e.deals[i])throw Error('Reopen this exchange.');
            const fields=Object.fromEntries([...box.querySelectorAll('[data-term]')].map(t=>[t.dataset.term,t.value]));
            const next=transition(old,action,role,fields);
            if(i<0)(e.deals??=[]).push({...next,token:token(f),name:f.name});
            else e.deals[i]=next;
            staged=true;
          }
          CampaignDungeons.savePolitics();
          await CampaignDungeons.flush();
          if(valid())refresh();
        }catch(err){
          if(staged)b.textContent='Retry save';
          box.querySelector('[role=status]').textContent=err.message;
        }finally{busy=false;b.disabled=false;}
      };
    }
  }
  return {board,review,bind,transition};
})();
