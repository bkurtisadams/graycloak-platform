// Read campaign headers only. A report never opens a board or settles a fight.
import {esc} from "./odd-roster.mjs?v=1.1038.32.1";
const visible=(f,uid)=>!uid||Array.isArray(f.players)&&f.players.includes(uid);
const header=d=>({...d.data(),id:d.id});
export function battleReader(fights,uid,allowed){
  const scope=uid?fights.where("players","array-contains",uid):fights;
  const loaded=new Map();
  let cursor,backup,more=true;
  const check=()=>{if(!allowed())throw Error("Account changed")};
  return {
    get loaded(){return [...loaded.values()]},
    get more(){return more},
    async page(){
      check();
      if(!more)return [];
      let docs;
      if(!backup){
        try{
          const q=scope.orderBy("createdAt","desc");
          docs=(await (cursor?q.startAfter(cursor):q).limit(21).get()).docs;
        }catch(e){
          // Preserve the personal query while its composite index builds.
          if(!uid||cursor||e.code!=="failed-precondition"||!/index/i.test(e.message))throw e;
          check();
          backup=(await scope.get()).docs.slice().sort((a,b)=>b.data().createdAt-a.data().createdAt);
        }
      }
      check();
      if(backup)docs=backup.splice(0,20);
      more=backup?backup.length>0:docs.length>20;
      cursor=docs[19];
      const page=docs.slice(0,20).map(header).filter(f=>visible(f,uid));
      for(const f of page)loaded.set(f.id,f);
      return page;
    },
    async find(id){
      if(typeof id!=="string"||!id||id.includes("/"))return null;
      check();
      const d=await fights.doc(id).get();
      check();
      return d.exists&&visible(d.data(),uid)?header(d):null;
    }
  };
}

export function memorial(c){
  const d=c.death||{},last=c.lastBattle?.dead?c.lastBattle:{};
  return {day:d.day??last.day,at:d.at??0,fid:d.fid||last.fid,
    title:c.diedIn||last.title||d.encounter,place:d.where||c.where,turn:d.turn};
}
export function byDeath(a,b){
  const x=memorial(a),y=memorial(b);
  return (y.day??0)-(x.day??0)||y.at-x.at||String(a.name).localeCompare(String(b.name));
}
const awards=f=>Array.isArray(f.settled?.awards)?f.settled.awards:[];
const join=parts=>parts.filter(Boolean).map(esc).join(" · ");
export function report(f){
  const s=f.settled;
  if(!s)return '<p>Results will appear after settlement.</p>';
  const rows=awards(f).map(a=>`<tr><th scope="row">${esc(a.name||"Unknown")}${a.lost?" · Levels lost "+esc(a.lost):a.level?" · Level "+esc(a.level):""}</th><td>${a.dead?"Slain":esc(a.hp??"—")+" / "+esc(a.maxHp??"—")}</td><td>${esc(a.xp??"—")}</td></tr>`).join("");
  return (s.note?`<p>${esc(s.note)}</p>`:"")+(rows?`<table><thead><tr><th>Character</th><th>HP</th><th>XP gained</th></tr></thead><tbody>${rows}</tbody></table>`:"<p>No character awards recorded.</p>");
}
export function mountHistory({management,ctx,root,hall,reader,live,idle,over,fallen,game,people,cls,href}){
  if(!root.querySelector)return;
  const fights=new Map([...(reader?.loaded||[]),...live,...idle,...over].map(f=>[f.id,f]));
  const active=new Set(live.map(f=>f.id));
  const state=f=>f.archivedAt!=null?"Archive":f.settled?"Settled":f.phase==="over"?"Awaiting settlement":active.has(f.id)?"Active":"Unfinished";
  function heading(f){
    const s=f.settled,stamp=s?.at||f.createdAt;
    return `<span><b>${esc(f.title||"Battle")}</b><small>${join([s?.day&&"Day "+s.day,stamp&&new Date(stamp).toLocaleDateString(),f.round&&f.round+(f.round===1?" round":" rounds"),f.archivedAt!=null&&"Archived"])}</small></span><strong>${esc(s?.result||state(f))}</strong>`;
  }
  function setup(el,title,placeholder,filters){
    el.innerHTML=`<article class="oc-card oh"><h2>${title}</h2><div class="or-tools"><input type="search" aria-label="${placeholder}" placeholder="${placeholder}"><select aria-label="Filter ${title}">${filters.map(x=>`<option>${x}</option>`).join("")}</select><span role="status"></span></div><div class="oh-list"></div></article>`;
    return {q:el.querySelector("input"),filter:el.querySelector("select"),list:el.querySelector(".oh-list"),count:el.querySelector("[role=status]")};
  }
  const h=setup(root,"Battle History","Search loaded battles or characters",["All battles","Active","Unfinished","Awaiting settlement","Settled","Archive","With casualties"]);
  const m=setup(hall,"Hall of the Fallen","Search name, player, battle or place",["All fallen","With a battle","With an heir"]);
  function draw(){
    const rows=[];
    for(const f of [...fights.values()].sort((a,b)=>Number(active.has(b.id))-Number(active.has(a.id))||b.createdAt-a.createdAt)){
      const filter=h.filter.value;
      if(filter==="With casualties"?!awards(f).some(a=>a.dead):filter!=="All battles"&&filter!==state(f))continue;
      if(![f.title,f.settled?.result,...awards(f).map(a=>a.name)].join(" ").toLowerCase().includes(h.q.value.trim().toLowerCase()))continue;
      const url=!f.settled&&active.has(f.id)&&href(f);
      const archive=management&&f.settled&&!active.has(f.id)?`<button class="oc-btn" data-archive>${f.archivedAt==null?"Archive battle":"Restore battle"}</button><span role="status"></span>`:"";
      rows.push(`<details data-fight-id="${esc(f.id)}"><summary>${heading(f)}</summary>${report(f)}${archive}${url?`<a class="oc-btn" href="${esc(url)}">Join fight</a>`:""}</details>`);
    }
    h.count.textContent=rows.length+" of "+fights.size+" loaded";
    h.list.innerHTML=rows.join("")||'<p class="oc-note">No matching battles in loaded records.</p>';
  }
  h.list.onclick=e=>{
    const b=e.target.closest("[data-archive]");
    if(b&&management)management.archive(fights.get(b.closest("details").dataset.fightId),b);
  };
  h.q.oninput=h.filter.onchange=draw;
  draw();
  if(reader){
    const more=document.createElement("button");
    more.className="oc-btn";more.textContent="Load older battles";
    h.list.after(more);more.hidden=!reader.more;
    if(ctx)ctx.redraw=()=>{
      for(const f of reader.loaded)fights.set(f.id,f);
      draw();more.hidden=!reader.more;
    };
    more.onclick=async()=>{
      more.disabled=true;
      try{
        for(const f of await reader.page())fights.set(f.id,f);
        draw();management?.update();more.hidden=!reader.more;more.textContent="Load older battles";
      }catch{more.textContent="Retry loading older battles"}
      finally{more.disabled=false}
    };
  }
  const ordered=[...fallen].sort(byDeath);
  function remember(){
    const rows=[];
    for(const c of ordered){
      const d=memorial(c),owner=people[c.owner]?.name;
      if(m.filter.value==="With a battle"&&!d.fid&&!d.title||m.filter.value==="With an heir"&&!c.heir?.name)continue;
      if(![c.name,owner,d.title,d.place,cls(c),c.heir?.name].join(" ").toLowerCase().includes(m.q.value.trim().toLowerCase()))continue;
      rows.push(`<details><summary><span><b>${esc(c.name||"Unnamed")}</b><small>${join([cls(c),owner])}</small></span><strong>${d.day?"Day "+esc(d.day):"Undated"}</strong></summary>
        <p>${join([d.title,d.place,d.turn&&"Turn "+d.turn])||"No location recorded."}</p>
        <p>${c.heir?.name?"Heir · "+join([c.heir.name,c.heir.relation,c.inheritedBy&&"Inheritance claimed"]):"No heir recorded"}</p>
        <div class="oc-buttons"><a class="oc-btn" target="_blank" rel="noopener" href="${esc(game+"&ch="+encodeURIComponent(c.id))}">Character sheet</a>
        ${d.fid?`<button class="oc-btn" data-final="${esc(d.fid)}">Final battle</button>`:""}</div><div role="status"></div></details>`);
    }
    m.count.textContent=rows.length+" of "+fallen.length+" fallen";
    m.list.innerHTML=rows.join("")||`<p class="oc-note">${fallen.length?"No matching memorials.":"No fallen adventurers recorded."}</p>`;
  }
  m.q.oninput=m.filter.onchange=remember;
  remember();
  m.list.onclick=async e=>{
    const b=e.target.closest("[data-final]");
    if(!b)return;
    const id=b.dataset.final,box=b.parentElement.nextElementSibling;
    b.disabled=true;
    try{
      const f=fights.get(id)||await reader?.find(id);
      if(!f)throw Error();
      box.innerHTML='<div class="oh-final">'+heading(f)+'</div>'+report(f);
      b.remove();
    }catch{box.textContent="Report unavailable for this account.";b.disabled=false}
  };
  return id=>{
    h.q.value="";
    h.filter.selectedIndex=0;
    draw();
    const item=[...h.list.children].find(el=>el.dataset.fightId===id);
    if(item){
      item.open=true;
      item.querySelector("summary").focus();
      item.scrollIntoView({block:"nearest"});
    }
  };
}
