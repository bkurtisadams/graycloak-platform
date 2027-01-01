// Shared scene and wilderness feed. Keep the existing HTML strings readable
// by the journal and older saves. Only new records have an ordering stamp.
window.GCCChat=(()=>{
  const stamp=/<!--gcc:(\d+):(\w+)(?::(\d+))?-->$/;
  const clock=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',hour12:true});
  let lastTime=0;
  const text=h=>h.replace(/<[^>]*>/g,'').trim();
  function kind(channel,html){
    if(channel==='local')return /class="nar"/.test(html)?'activity':'talk';
    return /\b\d*d(?:4|6|8|10|12|20|100)\b|\b(?:initiative|surprise|morale|saving throw|attack roll)\b/i.test(html.replace(/<[^>]*>/g,' '))?'rolls':'activity';
  }
  // Wall time orders the merged streams. Never infer a campaign date from it.
  const valid=at=>Number.isSafeInteger(at)&&at>=364*1440;
  function timeTag(abs,local){
    if(valid(abs))return '<time title="Campaign time">'+ADNDParty.dateText(abs)+' · '+GHTime.format(abs)+'</time>';
    if(local&&Number.isFinite(new Date(local).getTime()))return '<time title="Local time">'+clock.format(local)+' local</time>';
    return '';
  }
  function journal(html){
    const m=html.match(stamp),time=timeTag(Number(m?.[3]));
    return (time?'<div><small>'+time+'</small></div>':'')+html.replace(stamp,'');
  }
  function mark(html,category,abs){
    if(abs===undefined)try{abs=window.GCCSession?.minute()}catch{abs=null}
    if(category==='talk'&&/^You:?\s/.test(text(html)))abs=null;
    lastTime=Math.max(Date.now(),lastTime+1);
    return html+'<!--gcc:'+lastTime+':'+category+(valid(abs)?':'+abs:'')+'-->';
  }
  function append(id,html,channel='log',abs){
    if(!id)return false;
    try{
      const key='gcc-feed-'+id,feed=JSON.parse(localStorage.getItem(key)||'{}');
      feed[channel]=[...(feed[channel]||[]),mark(html,kind(channel,html),abs)].slice(channel==='local'?-60:-200);
      localStorage.setItem(key,JSON.stringify(feed));
      return true;
    }catch{return false}
  }
  function rows(feed,party,escape){
    const out=[];
    for(const channel of ['local','log']){
      for(const html of feed[channel]||[]){
        if(typeof html!=='string')continue;
        const m=html.match(stamp),body=html.replace(stamp,'');
        if(channel==='log'&&/^Walked [\d,.]+ ft \([\d.]+ min\)\.$/.test(text(body)))continue;
        const type=channel==='log'&&body.includes('class="d">d20 ')?'rolls':m?.[2]||kind(channel,body);
        out.push({channel,type,body,abs:Number(m?.[3]),at:Number(m?.[1]||0),source:channel==='local'&&type==='talk'?(/^You:?\s/.test(text(body))?'Local':'Nearby'):''});
      }
    }
    for(const x of party?.rows||[]){
      const talk=x.kind==='chat',message=escape(String(x.text||''));
      const body=talk?'<b>'+escape(String(x.name||'Someone'))+':</b> '+message:message;
      out.push({body,abs:talk?null:x.abs,type:talk?'talk':kind('log',message),at:Number(x.ts)||0,source:'Party'});
    }
    out.sort((a,b)=>a.at-b.at);
    // Legacy saves wrote a narrative immediately before its system record.
    // Only collapse adjacent, stamped pairs. Preserve repeated rolls and speech.
    return out.filter((r,i)=>{
      const next=out[i+1];
      if(r.channel!=='local'||!r.body.startsWith('<div class="nar">'))return true;
      if(next?.channel==='log'&&r.at&&next.at-r.at<1000&&Object.is(r.abs,next.abs)&&next.body.startsWith('<div class="sys">')){
        const story=text(r.body),entry=text(next.body);
        if(story===entry||(/^You (slept|rested) /.test(story)&&entry.replace(/ \+\d+ hp\.$/,'')===story))return false;
      }
      return !i||r.body!==out[i-1].body||!Object.is(r.abs,out[i-1].abs);
    });
  }
  // Reuse the original, already escaped nodes. A saved attack may predate roll stamps.
  function compactAttack(node){
    if(node.classList.contains('feed-talk'))return false;
    const card=node.querySelector(':scope > .card');
    const dice=card?.querySelector(':scope > .d');
    const result=dice?.querySelector('b.hit,b.miss');
    const inline=node.querySelector('span.sys');
    const fold=document.createElement('details'),summary=document.createElement('summary');
    const lead=document.createElement('span');
    lead.className='attack-lead';
    if(result&&/^d20\b/i.test(dice.textContent)&&card.firstElementChild!==dice){
      const damage=dice.nextElementSibling;
      const outcome=document.createElement('b');
      outcome.className=result.className;
      outcome.textContent=result.textContent;
      if(damage){
        // A modified damage line ends in the total. Unmodified lines have just the base die.
        const line=damage.textContent.split(' · ')[0];
        const amount=line.match(/=\s*(\d+)\s*$/)?.[1]||damage.querySelector('b')?.textContent;
        if(!amount)return false;
        const condition=damage.textContent.split(' · ').slice(1).join(' · ');
        outcome.textContent+=' · '+amount+' damage'+(condition?' · '+(/ is slain$/.test(condition)?'slain':condition):'');
      }
      lead.append(...card.firstElementChild.childNodes);
      lead.append(' · ',outcome);
      card.firstElementChild.remove();
      fold.append(...card.childNodes);
      card.replaceWith(fold);
    }else if(inline&&/^d20\b/i.test(inline.textContent.trim())&&inline.previousSibling&&
             inline.parentElement.parentElement===node&&!inline.nextSibling){
      const line=inline.parentElement;
      fold.append(inline);
      lead.append(...line.childNodes);
      line.replaceWith(fold);
    }else return false;
    summary.title='Roll details';
    summary.append(lead);
    fold.prepend(summary);
    const time=node.querySelector(':scope > header time');
    if(time)fold.append(time);
    node.querySelector(':scope > header')?.remove();
    node.classList.add('attack-roll');
    return true;
  }
  function mount({pane,list,filters,form,active,read,party,local,escape,prefs,remember,notice}){
    const labels={all:'All',talk:'Conversation',rolls:'Rolls',activity:'Activity'};
    filters.className='feed-filters';
    filters.innerHTML=Object.entries(labels).map(([k,v])=>'<button type="button" data-filter="'+k+'">'+v+'</button>').join('');
    list.classList.add('feed-list');
    list.setAttribute('role','log');list.setAttribute('aria-label','Messages');
    const jump=document.createElement('button');
    jump.type='button';jump.className='feed-jump';jump.hidden=true;jump.textContent='New messages ↓';
    form.before(jump);
    form.className='feed-compose';
    form.innerHTML='<select aria-label="Message destination"><option value="local">Local</option><option value="party">Party</option></select><input id="say" maxlength="500" aria-label="Message" autocomplete="off"><button type="submit">Send</button>';
    const input=form.querySelector('input'),to=form.querySelector('select'),send=form.querySelector('button');
    let owner,filter,signature,first=true;
    const recent=new Map(),unread=new Set();
    const bottom=()=>list.scrollHeight-list.scrollTop-list.clientHeight<28;
    // A tracker opening reduces clientHeight before the next chat update.
    // Remember where we last pinned the list, even across that layout change.
    let pinned=0,following=true;
    function latest(){
      following=true;jump.hidden=true;
      list.scrollTop=list.scrollHeight;pinned=list.scrollTop;
    }
    function follows(){
      if(bottom())return true;
      return following&&list.scrollTop>=pinned-1;
    }
    new ResizeObserver(()=>{
      if(list.clientHeight&&follows())latest();
    }).observe(list);
    jump.onclick=latest;
    list.onscroll=()=>{
      if(!list.clientHeight)return;
      following=follows();
      if(following){jump.hidden=true;pinned=list.scrollTop}
    };
    function destination(){
      send.title=to.value==='party'?'Send party message':'Save private note';
      input.placeholder=to.value==='party'?'Message party…':'Private note…';
      to.title=to.value==='party'?'Send to party members':'Saved here for this character';
    }
    to.onchange=destination;
    filters.onclick=e=>{
      const k=e.target.dataset.filter;if(!k||filter===k)return;
      filter=k;remember({chatFilter:k});first=true;update();
    };
    form.onsubmit=async e=>{
      e.preventDefault();
      const message=input.value.trim(),id=active(),target=to.value;
      if(!message||send.disabled||!id||id!==owner)return;
      const group=party();
      if(target==='party'&&!group)return notice('No party connected. Your draft is still here.');
      send.disabled=true;
      try{
        const ok=target==='party'?await group.send(message):local('<div><b>You:</b> '+escape(message)+'</div>');
        if(!ok){notice(target==='party'?'Party message not sent.':'Note could not be saved.');return}
        if(active()!==id)return;
        if(input.value.trim()===message)input.value='';
        if(!['all','talk'].includes(filter)){filter='talk';remember({chatFilter:filter});first=true}
        update();latest();input.focus();
      }catch{notice('Message not sent. Your draft is still here.')}
      finally{send.disabled=false}
    };
    function update(){
      const id=active();if(!id)return;
      const group=party();
      if(owner!==id){
        owner=id;input.value='';first=true;recent.clear();unread.clear();
        const saved=prefs().chatFilter;
        filter=Object.hasOwn(labels,saved)?saved:'all';
        to.value=group?'party':'local';destination();
      }
      to.options[1].disabled=!group;
      if(!group&&to.value==='party'&&!input.value){to.value='local';destination()}

      if(pane.hidden||!list.getClientRects().length){if(first)list.replaceChildren();return}
      const feed=read(),sig=JSON.stringify([filter,feed.local,feed.log,group?.rows]);
      if(!first&&sig===signature)return;
      signature=sig;
      const all=rows(feed,group,escape);
      for(const type of ['talk','rolls','activity']){
        const last=all.findLast(r=>r.type===type);
        const fingerprint=last?last.at+' '+last.body:'';
        if(filter==='all'||type===filter||!fingerprint)unread.delete(type);
        else if(recent.has(type)&&recent.get(type)!==fingerprint)unread.add(type);
        recent.set(type,fingerprint);
      }
      for(const b of filters.children){
        const type=b.dataset.filter;
        b.setAttribute('aria-pressed',String(type===filter));
        b.classList.toggle('has-news',unread.has(type));
        b.setAttribute('aria-label',labels[type]+(unread.has(type)?', new messages':''));
      }
      const shown=all.filter(r=>filter==='all'||r.type===filter);
      const html=shown.map(r=>{
        const time=timeTag(r.abs,r.type==='talk'&&r.source!=='Nearby'?r.at:null);
        const label=r.source||(r.type==='rolls'?'Roll':'');
        return '<article class="msg feed-'+r.type+'">'+(label||time?'<header>'+label+time+'</header>':'')+r.body+'</article>';
      });
      if(!html.length)html.push('<p class="feed-empty">No '+(filter==='all'?'messages':labels[filter].toLowerCase())+' yet.</p>');
      const follow=first||follows(),old=list.scrollTop;
      const anchor=!follow&&[...list.children].find(el=>el.getBoundingClientRect().bottom>list.getBoundingClientRect().top);
      const top=anchor&&anchor.getBoundingClientRect().top;
      const previous=list.lastElementChild;
      // Retain existing DOM for open roll details and the scroll anchor.
      const keep=new Map();
      for(const el of list.children){
        const key=el.feedHTML;
        if(!keep.has(key))keep.set(key,[]);
        keep.get(key).push(el);
      }
      const nodes=html.map(h=>{
        const existing=keep.get(h)?.shift();if(existing)return existing;
        const t=document.createElement('template');t.innerHTML=h;
        const node=t.content.firstElementChild;node.feedHTML=h;
        if(compactAttack(node))return node;
        for(const detail of node.querySelectorAll('span.sys')){
          if(!/\b\d*d\d+\b/i.test(detail.textContent)||!detail.previousSibling)continue;
          const fold=document.createElement('details');
          fold.innerHTML='<summary>Roll details</summary>';detail.replaceWith(fold);fold.append(detail);
        }
        return node;
      });
      const prefix=nodes.length>=list.children.length&&[...list.children].every((n,i)=>n===nodes[i]);
      if(!first&&prefix&&nodes.length===list.children.length)return;
      if(prefix)list.append(...nodes.slice(list.children.length));
      else list.replaceChildren(...nodes);
      if(follow)latest();
      else{
        following=false;
        if(anchor?.isConnected)list.scrollTop+=anchor.getBoundingClientRect().top-top;
        else list.scrollTop=old;
        if(previous!==list.lastElementChild)jump.hidden=false;
      }
      first=false;
    }
    return update;
  }
  return {mark,kind,append,mount,timeTag,journal};
})();
