import {esc} from "./odd-roster.mjs?v=1.1038.32.1";

export function refereeRole(g,uid){
  if(!uid)return null;
  if(g?.refereeUid===uid)return "creator";
  return g?.referees?.includes(uid)?"referee":null;
}

// Reuse the default signed-in GCC Firebase app. Load Functions only on a write.
let loading;
export async function campaignAction(cid,uid,op,data){
  const fb=window.firebase;
  if(!fb.functions){
    loading??=new Promise((resolve,reject)=>{
      const script=document.createElement("script");
      script.src="https://www.gstatic.com/firebasejs/"+fb.SDK_VERSION+"/firebase-functions-compat.js";
      script.onload=resolve;
      script.onerror=()=>{loading=null;reject(Error("Functions unavailable"))};
      document.head.append(script);
    });
    await loading;
  }
  if(fb.auth().currentUser?.uid!==uid)return {ok:false,error:"Account changed. Reload the page."};
  const call=fb.app().functions("us-central1").httpsCallable("oddCampaign");
  return (await call({...data,cid,op})).data;
}

const sum=(items,value)=>items.reduce((total,x)=>total+(Number(value(x))||0),0);
export function statistics(parties,fallen,drafts,fights){
  const roster=parties.flatMap(p=>p.members),retainers=roster.filter(c=>c.retainer).length;
  const battles=[...new Map(fights.map(f=>[f.id,f])).values()];
  const settled=battles.filter(f=>f.settled),awards=settled.flatMap(f=>f.settled.awards||[]);
  const results=new Map();
  for(const f of settled){
    const key=f.settled.result||"Unspecified";
    results.set(key,(results.get(key)||0)+1);
  }
  return {
    roster:{"Parties":parties.length,"Adventurers":roster.length-retainers,"Retainers":retainers,"Fallen":fallen.length,
      "Drafts":drafts.length,"Men-at-arms":sum(parties,p=>p.men),"Current XP":sum(roster,c=>c.xp),"Carried gp":sum(roster,c=>c.coins?.gp)},
    history:{"Battles":battles.length,"Settled":settled.length,"Archived":battles.filter(f=>f.archivedAt!=null).length,
      "XP awarded":sum(awards,a=>a.xp),"Deaths recorded":awards.filter(a=>a.dead).length,"Rounds played":sum(battles,f=>f.round)},
    results:[...results].sort((a,b)=>b[1]-a[1])
  };
}
const metrics=stats=>'<div class="orf-metrics">'+Object.entries(stats).map(([k,v])=>`<div><b>${v.toLocaleString()}</b><small>${k}</small></div>`).join("")+'</div>';
const button=(op,label,i="")=>`<button type="button" class="oc-btn" data-manage="${op}" data-index="${i}">${label}</button>`;
export function mountReferee(root,ctx){
  if(!root)return;
  root.innerHTML="";
  const {g,uid,day,drafts,parties,fallen,game,on,needHtml,refresh,request,reader,live,idle,over,href,where}=ctx;
  const role=refereeRole(g,uid);
  if(!role)return;
  const creator=role==="creator",members=g.members||[],name=u=>g.people?.[u]?.name||"Unnamed member";
  const fights=()=>[...live,...idle,...over,...(reader?.loaded||[])];
  const counts=statistics(parties,fallen,drafts,fights());
  const block=(title,body)=>`<article class="oc-card"><h2>${title}</h2>${body}</article>`;
  const membersHtml=members.map((u,i)=>{
    const r=refereeRole(g,u);
    return `<div class="oc-item"><div><b>${esc(name(u))}</b><small>${r==="creator"?"Creator":r?"Co-referee":"Player"} · ${on(u)==null?"Presence unknown":on(u)?"Online":"Offline"}</small></div>
    ${creator&&u!==uid?`<div class="oc-buttons oc-end">${button("role",r?"Make player":"Make co-referee",i)}${button("remove","Remove",i)}</div>`:""}</div>`;
  }).join("");
  const calendar=creator?`<form class="or-tools"><label>Days to advance <input required type="number" min="1" max="30" value="1"></label><output></output><button class="oc-btn">Advance day</button></form>
    <p class="oc-note">Moves the campaign clock forward and restarts its 24-hour countdown. Wilderness parties keep their own dates.</p>`:"";
  const partyRows=parties.map(p=>`<div class="oc-item"><div><b>${esc(p.leader.name||"Unnamed")}</b><small>${esc(where(p.leader))} · Day ${esc(p.day)} · ${p.members.length} in party</small></div><a class="oc-btn oc-end" href="${esc(p.fight?href(p.fight):game+"&play="+encodeURIComponent(p.leader.id))}">${p.fight?"Open fight":"Inspect party"}</a></div>`).join("");
  root.innerHTML=`<section class="orf"><div class="or-tools"><b>Campaign day ${esc(day)}</b>${button("refresh","Refresh records")}<span role="status"></span></div>
    ${needHtml||""}<div class="oc-grid"><div>
    ${block("Campaign statistics",metrics(counts.roster)+'<p class="oc-note">XP and carried gold include living adventurers and retainers. Gold in storage is excluded.</p>')}
    ${block("Battle statistics",'<div data-battle-stats></div><div class="or-tools"><button class="oc-link" data-oc="history">Manage battles</button>'+button("older","Include older battles")+'</div>')}
    ${block("Party locations",partyRows||'<p class="oc-note">No active parties.</p>')}</div><div>
    ${block("Campaign members",membersHtml+'<div class="or-tools"><button class="oc-link" data-oc="players">Players and invitations</button></div>')}
    ${block("Game access",`<p class="oc-note">Anyone with the join link can enter this game.</p><div class="or-tools">${g.joinCode?button("copy","Copy join link"):""}${creator?button("reset","Reset link"):""}</div>`)}
    ${creator?block("Campaign calendar",calendar):""}</div></div></section>`;
  const status=root.querySelector("[role=status]"),older=root.querySelector('[data-manage="older"]');
  function update(){
    const {history,results}=statistics(parties,fallen,drafts,fights());
    root.querySelector("[data-battle-stats]").innerHTML=metrics(history)+
      '<p class="oc-note">'+(reader?.more?"Loaded battles only. Include older records for a longer history.":"All available battle records loaded.")+'</p>'+
      results.map(([label,n])=>`<div class="oc-item">${esc(label)}<b class="oc-end">${n}</b></div>`).join("");
    older.hidden=!reader?.more;
  }
  update();
  let busy=false;
  async function run(op,data,message,source){
    if(busy||!root.contains(status)||!confirm(message))return;
    busy=true;source.disabled=true;
    const feedback=source.closest("details")?.querySelector("[role=status]")||status;
    feedback.textContent="Saving…";
    try{
      const result=await request(op,data);
      if(!result.ok){feedback.textContent=result.error||"Change declined.";feedback.scrollIntoView({block:"nearest"});return}
      const saved=op==="advance"?"Campaign day advanced.":op==="remove"?"Member removed and join link reset.":
        op==="role"?"Member role updated.":op==="reset"?"Join link replaced.":
        data.archived?"Battle archived.":"Battle restored.";
      feedback.textContent=saved;
      await refresh();
      const target=document.querySelector(op==="archiveFight"?"#oc-history .or-tools":"#oc-referee .orf > .or-tools");
      if(target){
        const receipt=document.createElement("span");
        receipt.setAttribute("role","status");
        receipt.textContent=saved;
        target.append(receipt);
        receipt.scrollIntoView({block:"nearest"});
      }
    }catch{feedback.textContent="Could not confirm the change. Refresh before retrying.";feedback.scrollIntoView({block:"nearest"})}
    finally{busy=false;source.disabled=false}
  }
  const form=root.querySelector("form");
  if(form){
    const days=form.querySelector("input");
    days.oninput=()=>form.querySelector("output").textContent=days.checkValidity()?"New day "+(day+days.valueAsNumber):"Choose 1–30 days";
    days.oninput();
    form.onsubmit=e=>{
      e.preventDefault();
      if(days.checkValidity())run("advance",{days:days.valueAsNumber,expectedDay:day},`Advance from day ${day} to day ${day+days.valueAsNumber}? This cannot be undone.`,form.querySelector("button"));
    };
  }
  root.onclick=async e=>{
    const b=e.target.closest("[data-manage]");
    if(!b||busy)return;
    const op=b.dataset.manage,u=members[b.dataset.index];
    if(op==="copy"){
      try{
        const url=new URL(game,document.baseURI);
        url.searchParams.set("k",g.joinCode);
        await navigator.clipboard.writeText(url.href);
        status.textContent="Join link copied.";
      }catch{status.textContent="Clipboard unavailable. Copy the link in game settings."}
    }else if(op==="refresh")await refresh();
    else if(op==="older"){
      busy=true;b.disabled=true;
      try{await reader.page();ctx.redraw();update();status.textContent="Battle statistics updated."}
      catch{status.textContent="Could not load older battles. Try again."}
      finally{busy=false;b.disabled=false}
    }else if(creator){
      if(op==="reset")run(op,{},"Replace the join link? The current link will stop working.",b);
      if(u&&u!==uid){
        if(op==="role"){
          const referee=!refereeRole(g,u);
          run(op,{uid:u,referee},referee?`Give ${name(u)} referee access to all characters and battles?`:`Change ${name(u)} to a player?`,b);
        }
        if(op==="remove")run(op,{uid:u},`Remove ${name(u)} from the game and reset the join link? Existing campaign invitations or GCC membership still allow rejoining.`,b);
      }
    }
  };
  return {update,archive:(f,b)=>run("archiveFight",{fid:f.id,archived:f.archivedAt==null},(f.archivedAt==null?"Archive ":"Restore ")+(f.title||"this battle")+"?",b)};
}
