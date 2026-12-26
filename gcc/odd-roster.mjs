// Mirrors roster.levelOf for the separately hosted campaign site.
export function access(c,uid,player){
  if(!player)return 3;
  const o=c.ownership;
  if(!o)return c.owner===uid?3:1; // legacy records already filtered by viewers
  const n=Number.isInteger(o[uid])?o[uid]:o.default;
  return [1,2,3].includes(n)?n:0;
}
export const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const label=v=>esc(String(v??"").replace(/[-_]/g," "));
export function quickSheet(c){
  const stats=["str","int","wis","con","dex","cha"].map(k=>`<div><small>${k.toUpperCase()}</small><b>${esc(c.abilities?.[k]??"—")}</b></div>`).join("");
  const gear=(c.items||[]).map(i=>label(i.name||i.key)+(i.qty>1?" × "+esc(i.qty):""));
  const spells=(c.remembered||[]).map(label);
  return `<details class="or-sheet"><summary>Quick sheet</summary>
    <div class="oc-stats">${stats}</div>
    <p>${[c.race,c.alignment].filter(Boolean).map(label).join(" · ")} 
    ${["gp","sp","cp"].map(k=>esc(c.coins?.[k]??0)+" "+k).join(" · ")}</p>
    <p><b>Equipment</b> ${gear.join(", ")||"None recorded"}</p>
    ${spells.length?`<p><b>Remembered spells${c.spellsSpent?" (spent)":""}</b> ${spells.join(", ")}</p>`:""}
  </details>`;
}

export function mountRoster(root,{refresh,parties,character,mine,people,where,cls,entry,draftsHtml,fallenHtml,limited}){
  const previous=root.querySelector?.("input")?.value, choice=root.querySelector?.("select")?.value;
  root.innerHTML=`<article class="oc-card"><h2>Character roster ${entry}</h2>
    <div class="or-tools"><input type="search" aria-label="Search characters" placeholder="Name, class, player or location">
    <select aria-label="Show characters"><option value="all">All active</option><option value="mine">My characters</option><option value="pc">Adventurers</option><option value="ret">Retainers</option></select>
    <span role="status"></span><button type="button" class="oc-btn" data-refresh>Refresh roster</button></div><div class="or-list"></div>
    ${draftsHtml}${fallenHtml}</article>`;
  if(!root.querySelector)return;
  const search=root.querySelector("input"),filter=root.querySelector("select");
  if(previous)search.value=previous;
  if(choice)filter.value=choice;
  const reload=root.querySelector("[data-refresh]");
  reload.onclick=async()=>{
    reload.disabled=true;
    reload.textContent="Refreshing…";
    await refresh();
    root.querySelector("[data-refresh]")?.focus();
  };
  function draw(){
    const q=search.value.trim().toLowerCase(),mode=filter.value;
    let count=0;
    const groups=parties.map(p=>{
      const rows=p.members.filter(c=>{
        if(mode==="mine"&&!mine(c)||mode==="ret"&&!c.retainer||mode==="pc"&&c.retainer)return false;
        return [c.name,cls(c),people[c.owner]?.name,c.retainer?.ofName,where(c)].join(" ").toLowerCase().includes(q);
      });
      count+=rows.length;
      if(!rows.length)return "";
      const title=p.members.length>1?esc(p.leader.name||"Unnamed")+"’s party":(p.leader.party&&p.leader.party!==p.leader.id?"Party member":"Solo");
      return `<section><h3>${title} · Day ${esc(p.day)}</h3>${rows.map(c=>character({c,p})).join("")}</section>`;
    }).join("");
    const names=mode==="all"?limited.filter(c=>String(c.name||"Unnamed").toLowerCase().includes(q)):[];
    root.querySelector('[role=status]').textContent=count+" active"+(names.length?" · "+names.length+" name only":"");
    root.querySelector(".or-list").innerHTML=groups+(names.length?`<section><h3>Name only</h3><p class="oc-note">${names.map(c=>esc(c.name||"Unnamed")).join(", ")}</p></section>`:"")||
      '<p class="oc-note">No active characters match this view.</p>';
  }
  search.oninput=filter.onchange=draw;
  draw();
}
