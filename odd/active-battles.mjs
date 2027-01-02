// The directory reads the existing subscriptions. Registry membership, not
// paginated history, determines which encounters can be opened.
export function battleRows({game,current,header,background,characters=[],away=()=>false}){
  return (game.battles??[]).flatMap(b=>{
    const selected=b.fid===current, pending=background.get(b.fid);
    const h=selected?header:pending?.header;
    if(h?.settled)return [];
    const name=u=>u==="referee"?"Referee":game.people?.[u]?.name||h?.people?.[u]?.name||u;
    const players=h?.players??b.players??[], waiting=h?.waitingOn??[];
    const source=h?.source??b.source??(h?.delve?"dungeon":h?.wild?"wilderness":"manual");
    const hex=h?.wild?.hex;
    const location=source==="dungeon"?["Dungeon",h?.delve?.lid,h?.delve?.room].filter(Boolean).join(" · "):
      source==="wilderness"?(hex?"Wilderness · Hex "+hex.q+", "+hex.r:"Wilderness"):"Referee board";
    const owner=h?.ownerUid??b.ownerUid??h?.createdBy;
    const roster=characters.filter(c=>c.encounter?.fid===b.fid).map(c=>c.name);
    const status=pending?.error?"Updates paused":!h?"Connecting":h.phase==="over"?"Awaiting settlement":
      h.aftermath?"Aftermath":waiting.includes("referee")?"Referee needed":waiting.length?"Waiting on players":"In progress";
    const priority=["Updates paused","Awaiting settlement","Aftermath","Referee needed"].includes(status);
    const phase=h?.step?.replaceAll("-"," ");
    const details=[
      h && h.phase!=="over" && ["Round "+(h.round??0),phase].filter(Boolean).join(" · "),
      owner && "Opened by "+name(owner),
      players.length && "Players · "+players.map(name).join(", "),
      roster.length && "Characters · "+roster.join(", "),
      waiting.length && "Waiting on "+waiting.map(u=>name(u)+(u!=="referee"&&away(u)?" (away)":"")).join(", ")
    ].filter(Boolean);
    return [{fid:b.fid,selected,title:h?.title||b.fid,location,status,priority,details}];
  });
}

export function directory(read,select){
  const box=document.createElement("dialog");
  box.id="activeBattles";
  box.setAttribute("aria-labelledby","activeTitle");
  box.innerHTML=`<div class="ab-top"><h2 id="activeTitle">Active battles</h2><button data-close>Done</button></div>
    <div class="ab-tools"><input type="search" aria-label="Search active battles" placeholder="Battle, player or location">
    <button aria-pressed="false" data-focus>Needs attention</button></div>
    <p role="status"></p><div class="ab-list"></div>`;
  const find=s=>box.querySelector(s), list=find(".ab-list"), input=find("input"), filter=find("[data-focus]");
  const cards=new Map();
  function refresh(){
    if(!box.open)return;
    const rows=read();
    if(!rows){box.close();return;}
    const term=input.value.trim().toLowerCase(), wanted=new Set();
    for(const row of rows){
      if(filter.getAttribute("aria-pressed")==="true"&&!row.priority)continue;
      if(![row.fid,row.title,row.location,row.status,...row.details].join(" ").toLowerCase().includes(term))continue;
      wanted.add(row.fid);
      let card=cards.get(row.fid);
      if(!card){
        card=document.createElement("article");
        card.dataset.battle=row.fid;
        card.innerHTML="<div><small></small><h3></h3><strong></strong><p></p></div><button>Open</button>";
        card.querySelector("button").onclick=()=>{
          if(!read()?.some(b=>b.fid===row.fid))return refresh();
          box.close();
          select(row.fid);
        };
        cards.set(row.fid,card);
        list.append(card);
      }
      card.classList.toggle("ab-priority",row.priority);
      card.querySelector("small").textContent=row.location;
      card.querySelector("h3").textContent=row.title;
      card.querySelector("strong").textContent=row.status;
      card.querySelector("p").textContent=row.details.join("\n");
      const button=card.querySelector("button");
      button.disabled=row.selected;
      button.textContent=row.selected?"Viewing":"Open";
      button.setAttribute("aria-label",button.textContent+" "+row.title);
    }
    for(const [fid,card] of cards)if(!wanted.has(fid)){card.remove();cards.delete(fid);}
    find("[role=status]").textContent=!rows.length?"No active battles.":!wanted.size?"No matching battles.":
      wanted.size+" of "+rows.length+" active · "+rows.filter(r=>r.priority).length+" need attention";
  }
  input.oninput=refresh;
  filter.onclick=()=>{filter.setAttribute("aria-pressed",String(filter.getAttribute("aria-pressed")!=="true"));refresh();};
  find("[data-close]").onclick=()=>box.close();
  box.onclose=()=>{cards.clear();list.replaceChildren();box.remove();};
  return {refresh,close:()=>box.close(),open(){
    if(!read()||box.open)return;
    input.value="";filter.setAttribute("aria-pressed","false");
    document.body.append(box);box.showModal();refresh();input.focus();
  }};
}
