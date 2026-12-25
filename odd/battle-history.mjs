// The history reader never subscribes to a battle, loads its board or settles it.
export function openHistory({request,esc,changed,resume,live}) {
  const box=document.createElement("dialog");
  box.id="battleHistory";
  box.setAttribute("aria-labelledby","historyTitle");
  document.body.append(box);
  box.innerHTML=`<header><h2 id="historyTitle">Battle history</h2><button data-close>Done</button></header>
    <nav><button data-mode="recent">Recent</button><button data-mode="archive">Archive</button></nav>
    <input type="search" aria-label="Filter loaded battles" placeholder="Filter loaded battles by name or outcome">
    <p role="status"></p><div class="bh-list"></div><footer><button data-more>Load older</button></footer>`;
  const find=s=>box.querySelector(s), list=find(".bh-list"), status=find("p"), more=find("[data-more]");
  let archived=false, cursor=null, generation=0, busy=false, loading=false;
  const date=n=>new Date(n).toLocaleDateString(undefined,{year:"numeric",month:"short",day:"numeric"});
  const search=find("input"), seen=new Set();
  const ask=async(op,data)=>{
    try {return await request(op,data);}
    catch {return {ok:false,error:"Connection lost. Please retry."};}
  };
  function filter() {
    const term=search.value.trim().toLowerCase();
    let count=0;
    for(const item of list.children) {
      item.hidden=!item.dataset.search.includes(term);
      if(!item.hidden) count++;
    }
    if(list.childElementCount)status.textContent=term ?
      count+" of "+list.childElementCount+" loaded battles match."+(cursor?" Load older to search further.":"") : list.childElementCount+" loaded · Select a battle for its report.";
  }
  search.oninput=filter;
  function row(f,referee) {
    const s=f.settled;
    const outcome=s?.result ?? (f.fid===live()?"Live":f.phase==="over"?"Awaiting settlement":"Unfinished");
    const meta=[s?.day && "Day "+s.day,(s?.at||f.createdAt) && date(s?.at||f.createdAt),
      f.round+" round"+(f.round===1?"":"s")].filter(Boolean).join(" · ");
    const details=document.createElement("details");
    const people=s?.awards??[];
    details.dataset.search=[f.title,outcome,...people.map(a=>a.name)].join(" ").toLowerCase();
    details.innerHTML=`<summary><span><b>${esc(f.title)}</b><small>${esc(meta)}</small></span><strong>${esc(outcome)}</strong></summary>
      ${s?.note?`<p>${esc(s.note)}</p>`:""}
      ${people.length?`<table><thead><tr><th>Character</th><th>HP</th><th>XP gained</th></tr></thead>
      <tbody>${people.map(a=>`<tr><td>${esc(a.name)}${a.lost?" · "+a.lost+" levels lost":""}</td>
      <td>${a.dead?"Slain":a.hp+"/"+a.maxHp}</td><td>${a.xp}</td></tr>`).join("")}</tbody></table>`:
        `<p>${s?"No character awards recorded.":"Results appear when the battle is settled."}</p>`}
      ${referee && s && f.fid!==live()?`<button data-toggle>${archived?"Restore to recent":"Archive battle"}</button>`:""}
      ${referee && !s && !live()?'<button data-open>Resume fight</button>':""}`;
    details.querySelector("[data-open]")?.addEventListener("click",()=>{box.close();resume(f);});
    details.querySelector("[data-toggle]")?.addEventListener("click",async e=>{
      if (busy || loading) return;
      busy=true;
      const button=e.currentTarget;
      button.disabled=true;
      const r=await ask("archiveFight",{fid:f.fid,archived:!archived});
      busy=false;
      if (!r.ok) {button.disabled=false;status.textContent=r.error||"Could not update battle.";return;}
      changed();
      if (!box.open) return;
      details.remove();
      status.textContent=f.title+(archived?" restored.":" archived. You can restore it in Archive.");
    });
    list.append(details);
  }
  async function load(reset) {
    if (busy || (loading && !reset)) return;
    loading=true;
    const id=++generation;
    if(reset){cursor=null;search.value="";list.replaceChildren();seen.clear();}
    for(const b of box.querySelectorAll("[data-mode]"))
      b.setAttribute("aria-pressed",String((b.dataset.mode==="archive")===archived));
    status.textContent="Loading battles…"; more.hidden=true;
    const r=await ask("history",{archived,cursor});
    if(!box.open || id!==generation)return;
    loading=false;
    more.hidden=false;
    if(!r.ok){status.textContent=r.error||"Could not load history.";more.textContent="Retry";return;}
    for(const f of r.rows) if(!seen.has(f.fid)) {
      seen.add(f.fid); row(f,r.referee);
    }
    cursor=r.next;
    more.hidden=!cursor;more.textContent="Load older";
    status.textContent=list.childElementCount ? "Select a battle for its report." :
      cursor?"More records to check. Load older battles.":archived?"No archived battles.":"No recent battles.";
    filter();
  }
  more.onclick=()=>load(false);
  for(const b of box.querySelectorAll("[data-mode]")) b.onclick=()=>{
    if(busy)return;
    archived=b.dataset.mode==="archive";load(true);
  };
  find("[data-close]").onclick=()=>box.close();
  box.onclose=()=>box.remove();
  box.showModal();
  load(true);
}
