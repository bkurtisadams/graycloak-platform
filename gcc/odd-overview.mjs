import {mobileNavigation} from "./odd-mobile.mjs?v=1.1038.32.1";
import {mountReferee,refereeRole,campaignAction} from "./odd-referee.mjs?v=1.1038.32.1";
export {refereeRole,campaignAction};
import {battleReader,mountHistory,byDeath,memorial} from "./odd-history.mjs?v=1.1038.32.1";
export {battleReader};
import {journalFeed,mountJournal,record} from "./odd-journal.mjs?v=1.1038.32.1";
export {journalFeed};
import {locations} from "./odd-locations.mjs?v=1.1038.32.1";
// Presentation only. Character visibility and player-specific fight queries stay on the campaign page.
import {access,esc,mountRoster,quickSheet} from "./odd-roster.mjs?v=1.1038.32.1";
export {access};
const icon=id=>`<svg aria-hidden="true"><use href="odd-icons.svg#${id}"/></svg>`;
const jump=(key,text)=>`<button class="oc-link" data-oc="${key}">${text} ${icon("chevron-right")}</button>`;
const card=(symbol,title,body,link="")=>`<article class="oc-card"><h2>${icon(symbol)}${title}${link}</h2>${body}</article>`;
const note=text=>`<p class="oc-note">${esc(text)}</p>`;
const initials=name=>esc(name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join("").toUpperCase());
export function calendar(g,now=Date.now()){
  return g.clock?g.clock.day+Math.max(0,Math.floor((now-g.clock.at)/86400000)):g.day??1;
}
export function layout(page,{camp,game,player,banner,controls,status,tab,edit,vehicles}) {
  page.classList.add("oc");
  const title=camp.world || (/^(original d&d( \(1974\))?|od&d)$/i.test(camp.name)?"The Westmark":camp.name);
  const main=page.querySelector(".main-in"), tabs=main.querySelector("#tabs");
  const info=main.querySelector('[data-panel=overview]');
  info.querySelector("#fights-row").remove();
  info.dataset.panel="tools";
  const battles=info.querySelector(".bt-hdr .sec-title");
  if(battles)battles.textContent="Standalone battles";
  const party=main.querySelector('[data-panel=party]');
  const legacy=document.createElement("details");
  legacy.innerHTML='<summary>Campaign directory</summary>';
  legacy.append(...party.childNodes);
  party.append(legacy);
  party.insertAdjacentHTML("afterbegin",'<div id="oc-roster"></div>');
  const newTabs=[["overview","Overview"],["party","Characters"],["players","Players"],["sessions","Adventure Journal"],["history","Battle History"],["fallen","Hall of the Fallen"],["lore","Wiki"],["notes","Notes"]];
  if(vehicles)newTabs.push(["vehicles","Vehicles"]);
  newTabs.push(["tools",player?"Campaign details":"Referee Tools"]);
  tabs.innerHTML=newTabs.map(([key,label])=>`<button class="tab" data-tab="${key}">${key==="tools"?icon("settings"):""}${label}</button>`).join("")+'<a class="oc-btn" href="index.html">'+icon("arrow-left")+' Dashboard</a>';
  tabs.insertAdjacentHTML("afterend",'<div class="tab-panel" data-panel="overview"><div id="fights-row"></div></div><div class="tab-panel" data-panel="history"><div id="oc-history"></div></div><div class="tab-panel" data-panel="fallen"><div id="oc-fallen"></div></div>');
  main.querySelector('[data-panel=sessions]').insertAdjacentHTML("afterbegin",'<div id="oc-events"></div>');
  if(edit)info.insertAdjacentHTML("afterbegin",edit);
  info.insertAdjacentHTML("afterbegin",'<div id="oc-referee"></div>');
  page.querySelector(".camp-banner")?.remove();
  page.querySelector(".camp-header").remove();
  main.insertAdjacentHTML("afterbegin",`<div class="oc-hero">${banner?`<img alt="" src="${esc(banner)}">`:""}${controls}
    <div class="oc-title"><div class="oc-kicker">Original D&amp;D (1974)${camp.name!==title && !/^Original D&D( \(1974\))?$/i.test(camp.name)?" · "+esc(camp.name):""}</div>
    <h1>${esc(title)}</h1><div class="oc-line"><span><i class="oc-dot ${camp.status && camp.status!=="active"?"off":""}"></i>${esc(status)}</span><span id="oc-clock"></span></div></div>
    <a class="oc-btn oc-enter" href="${esc(game)}">${icon("swords")} Enter World ${icon("arrow-right")}</a></div>`);
  for(const id of ["oc-roster","oc-history","oc-fallen","oc-events"])document.getElementById(id).innerHTML=note("Loading game records…");
  const active=newTabs.some(([k])=>k===tab)?tab:"overview";
  main.querySelectorAll(".tab,.tab-panel").forEach(el=>el.classList.toggle("active",(el.dataset.tab||el.dataset.panel)===active));
  mobileNavigation(main,tabs,active,game,icon);
  main.onclick=e=>{
    const key=e.target.closest("[data-oc]")?.dataset.oc;
    if(!key)return;
    const dest=tabs.querySelector(`[data-tab="${key}"]`);
    dest?.click();dest?.focus();tabs.scrollIntoView({block:"nearest"});
  };
  return active;
}
async function atlas(base,c,button) {
  try{
    const a=await import(new URL(base+"atlas.mjs?v=1.1038.32.1",document.baseURI).href);
    const modal=document.createElement("dialog");
    modal.className="oc-atlas";
    document.body.append(modal);
    const state={hex:c?.hex,who:c?.name};
    function draw(options={}){
      Object.assign(state,options);
      modal.innerHTML='<style>'+a.ATLAS_CSS+'</style>'+a.atlasHtml(state).replace('src="maps/', 'src="'+base+'maps/');
      a.bindAtlas(modal,{onClose:()=>modal.close(),rerender:draw});
      modal.querySelector("[data-atlas-close]").focus();
      if(state.zoom)a.focusAtlas(modal,options.focus);
    }
    modal.onclose=()=>{modal.remove();button.focus()};
    draw();modal.showModal();
  }catch{button.textContent="Atlas unavailable. Retry";}
}
export function show({row,g,request,drafts=[],refresh,limited=[],parties,fallen,fallenHtml,draftsHtml,needHtml,player,user,people,members,refs,on,day,summary,game,base,where,doing,cls,men,href,live,idle,over,reader,feed,events}) {
  const clock=document.getElementById("oc-clock");
  clock.innerHTML=`<span>${icon("calendar")} Campaign day ${esc(day)} · Week ${Math.ceil(day/7)}</span><span>${icon("users-round")} ${esc(summary)}</span>`;
  const chars=parties.flatMap(p=>p.members.map(c=>({p,c}))).sort((a,b)=>Number(b.c.owner===user.uid)-Number(a.c.owner===user.uid));
  document.querySelector('[data-tab="party"]').textContent="Characters ("+chars.length+")";
  const mine=c=>access(c,user.uid,player)===3;
  const focus=chars.find(({c})=>mine(c))?.c;
  const wilderness=locations({parties,base,where,doing,focus,atlas,refresh});
  const character=({p,c})=>{
    if(access(c,user.uid,player)<2)return note(c.name||"Unnamed");
    const owner=c.retainer?"Retainer of "+(c.retainer.ofName||"party"):people[c.owner]?.name||"Player";
    const key=encodeURIComponent(c.id),fight=mine(c)&&p.fight&&href(p.fight);
    const stat=(k,v)=>`<div><small>${k}</small><b>${v}</b></div>`;
    const solo=p.members.length===1 && (c.party||c.id)===c.id;
    return `<div class="oc-pc"><div class="oc-profile"><div class="oc-badge">${icon(c.cls==="magic-user"?"wizard":c.cls==="fighter"?"swords":"shield")}</div>
      <div><strong>${esc(c.name||"Unnamed")}</strong> <span class="oc-tag">${esc(doing[p.doing])}</span><br>${esc(cls(c))} · ${esc(owner)}</div>
      <div class="oc-place"><b>${icon("map-pin")} ${esc(where(c))}</b><br><small>${solo?"Solo":player&&!mine(p.leader)?"Party":esc(p.leader.name)+"’s party"} · Party day ${esc(p.day)}</small></div>
      <div class="oc-buttons"><a class="oc-btn" target="_blank" rel="noopener" title="Open full sheet in a new tab" href="${esc(game+"&ch="+key)}">${icon("scroll-text")} Character Sheet</a>
      ${fight||player&&mine(c)&&!p.fight&&!c.retainer?`<a class="oc-btn" href="${esc(fight||game+"&play="+key)}">${fight?"Join fight":"Play"}</a>`:""}</div></div>
      ${access(c,user.uid,player)>=2?`<div class="oc-stats">${stat("Hit points",esc(c.hp??"—")+" / "+esc(c.maxHp??"—")+(c.maxHp>0?` <meter min="0" max="${Number(c.maxHp)}" value="${Number(c.hp)}"></meter>`:""))}
      ${stat("Experience",esc(c.xp??0)+" XP")}${stat("Gold",esc(c.coins?.gp??0)+" gp")}${stat("Men-at-arms",esc(men(c).count||"—"))}</div>${quickSheet(c)}`:""}</div>`;
  };
  const cards=chars.map(character);
  const empty=note(player?"No active adventurers visible yet.":"No active adventurers yet. Enter the world to get started.");
  const entry=player&&!draftsHtml?`<a class="oc-link oc-note" href="${esc(game+"&new=1")}">Roll a character</a>`:"";

  const players=members.map(uid=>{
    const name=people[uid]?.name||"Player";
    return `<div class="oc-item"><span class="oc-avatar">${initials(name)}</span><b>${esc(name)}<small>${refs.has(uid)?"Referee":"Player"}${uid===user.uid?" · You":""}</small></b>
    <small class="oc-end">${on(uid)?'<i class="oc-dot"></i>Online':(on(uid)==null?"Unknown":"Offline")}</small></div>`;
  }).join("");
  function journalPreview(data){
    const logs=data?.map(record).filter(Boolean).slice(0,4).map(e=>
      `<div class="oc-item">${e.day!=null?`<b class="oc-day">Day ${e.day}</b>`:""}<span class="oc-avatar">${icon(e.kind==="fight"?"swords":e.kind==="travel"?"mountain":"book-open")}</span><div>${esc(e.text)}</div></div>`);
    return logs?.join("")||note(data?"No adventures in the latest activity.":"Activity unavailable.");
  }
  const battles=[...live,...[...idle,...over].filter(f=>f.archivedAt==null).sort((a,b)=>b.createdAt-a.createdAt)].map(f=>{
    const url=live.includes(f)&&href(f),s=f.settled;
    return `<div class="oc-item"><span class="oc-avatar">${icon("swords")}</span><div>${url?`<a href="${esc(url)}">${esc(f.title||"Battle")}</a>`:`<button class="oc-link" data-report="${esc(f.id)}">${esc(f.title||"Battle")}</button>`}
      <small>${s?.day?"Day "+esc(s.day)+" · ":""}${f.round?"Round "+esc(f.round):""}</small></div>
      <b class="oc-end">${esc(s?.result||(live.includes(f)?"In progress":f.phase==="over"?"Awaiting settlement":"Left standing"))}</b></div>`;
  });
  const recent=[...idle,...over].filter(f=>f.archivedAt==null);
  const totals=note(`Recent fights · ${live.length} active · ${recent.filter(f=>!f.settled).length} unresolved · ${recent.filter(f=>f.settled).length} settled`);
  const history=(n,more)=>card("swords","Battle History",battles.slice(0,n).join("")+totals,more?jump("history","View history"):"");
  const journal=card("book-open","Adventure Journal",`<div data-journal-preview>${journalPreview(events)}</div>`,jump("sessions","Open journal"));
  const tools=document.getElementById("oc-referee");
  const refTab=document.querySelector('[data-tab="tools"]');
  if(refTab?.querySelector)refTab.innerHTML=icon("settings")+(refereeRole(g,user.uid)?" Referee Tools":" Campaign details");
  const ctx={g,uid:user.uid,day,drafts,parties,fallen,game,on,needHtml,refresh,request,reader,live,idle,over,href,where};
  const management=mountReferee(tools,ctx);
  const openReport=mountHistory({management,ctx,root:document.getElementById("oc-history"),hall:document.getElementById("oc-fallen"),reader,live,idle,over,fallen,game,people,cls,href});
  const memorials=[...fallen].sort(byDeath).slice(0,3).map(c=>{
    const d=memorial(c);
    return `<div class="oc-item"><b>${esc(c.name||"Unnamed")}</b><small>${esc(d.title||d.place||cls(c))}</small>${d.day?`<small class="oc-end">Day ${esc(d.day)}</small>`:""}</div>`;
  }).join("");
  mountRoster(document.getElementById("oc-roster"),{refresh,parties,character,mine:c=>access(c,user.uid,true)===3,people,where,cls,entry,draftsHtml,fallenHtml,limited});
  mountJournal(document.getElementById("oc-events"),feed,events,data=>{
    row.querySelector("[data-journal-preview]").innerHTML=journalPreview(data);
    events=data;
  });
  row.innerHTML=needHtml+`<div class="oc-grid"><div>
    ${card("shield","Active Adventurers",(cards.slice(0,3).join("")||empty)+(cards.length>3?note("Showing 3 of "+cards.length):"")+draftsHtml+entry,jump("party","View roster"))}
    ${journal}${history(3,true)}</div><div>
    ${card("map","The Westmark",wilderness.html,'<button class="oc-link" data-atlas-open>Open Atlas '+icon("chevron-right")+'</button>')}
    ${card("users-round","Players",players||note("No members yet."),jump("players",player?"Roster":"Invite players"))}
    ${card("flame-kindling","Hall of the Fallen",`<div class="oc-totals"><div><b>${fallen.length}</b>Fallen</div><div><b>${chars.length}</b>Active</div></div>${memorials}`,jump("fallen","View hall"))}
    </div></div>`;
  row.querySelectorAll("[data-report]").forEach(button=>button.onclick=()=>{
    document.querySelector('[data-tab="history"]').click();
    openReport(button.dataset.report);
  });
  wilderness.bind(row);
}
