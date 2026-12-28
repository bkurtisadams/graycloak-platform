// The log is a view of messages already delivered to this reader. Only recognize
// known server formats and keep the original text for unusual outcomes.
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const icons={
  door:"M2 21H22M5 21V3H19V21M9 4V21M15 12H16",
  fight:"M3 3L7 4L19 17L17 19L4 7Z M14 20L20 14M18 18L22 22M3 21L9 15M4 14L10 20M15 9L20 4L21 3L17 10",
  steps:"M7 3Q2 4 5 13L10 12Q11 2 7 3ZM6 16L10 15L10 18L7 19Z M17 7Q21 7 19 17L14 16Q12 7 17 7ZM14 19L18 20L17 23L14 22Z",
  danger:"M12 2L23 21H1Z M12 9V14M12 17v.5",
  moon:"M21 15A10 10 0 0 1 9 3A10 10 0 1 0 21 15Z",
  helm:"M4 10Q4 3 12 2Q20 3 20 10V18L15 21V13L18 11L13 12V22H11V12L6 11L9 13V21L4 18Z M4 8H20M12 2V8",
  cross:"M10 2H14V8H20V12H14V22H10V12H4V8H10Z",
  star:"M12 1L15 9L23 12L15 15L12 23L9 15L1 12L9 9Z",
  crown:"M3 5L8 10L12 3L16 10L21 5L18 18H6Z M6 21H18"
};
export function icon(key) {
  return `<svg class="od-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="${icons[key]}"/></svg>`;
}
export function badge(member) {
  return icon(member.cls==="cleric"?"cross":member.cls==="magic-user"?"star":"helm");
}
export function eventInfo(e,kind) {
  if(e.uid!=="world" || kind==="ruling" || e.roll || !e.text) return null;
  const text=e.text??"";
  const info={kind,text,body:text};
  const prefix=text.match(/^(.+?), turn (\d+)(?:: | · )(.+)$/);
  if(prefix) {
    info.turn=prefix[2]; info.place=prefix[1]; info.body=prefix[3];
    const door=info.body.match(/^The (north|south|east|west) door (holds|gives) \((.+)\)\.$/);
    if(door && kind==="event" && e.id && e.to==="all") {
      const rolls=door[3].split(", ").map(s=>s.match(/^(.+) ([1-6])$/));
      if(rolls.every(Boolean)) {
        info.door=door[1]; info.open=door[2]==="gives";
        info.rolls=rolls.map(m=>[m[1],m[2]]);
        info.group=JSON.stringify([info.place,info.turn,info.door,info.rolls.map(r=>r[0])]);
      }
    }
  }
  if(kind==="fight") {
    const m=text.match(/^Day (\d+) · (.+?) · ([^·]+) · round (\d+)(?: · ([^.]+))?\. (.+)\.$/);
    if(m) {
      const rows=m[6].split("; ").map(s=>s.match(/^(.+?): (slain|hp (\d+\/\d+))(.*)$/));
      if(rows.every(Boolean)) {
        const loc=m[2].match(/^(.+?) · (.+) · turn (\d+)$/);
        info.turn=loc?.[3];info.place=loc?.[2];
        info.fight={title:loc?.[1]??m[2],result:m[3],round:m[4],day:m[1],outcome:m[5],
          people:rows.map(r=>({name:r[1],hp:r[3],xp:r[4].match(/\+(\d+) xp/)?.[1]}))};
      }
    }
  }
  return info;
}
export function canGroup(prev,next) {
  return !!prev?.group && prev.group===next?.group && !prev.open;
}
const actor=name=>`<button type="button" class="od-name" data-chat-name="${esc(name)}">${esc(name)}</button>`;
function entryMarkup(info,rows) {
  let title="",body=esc(info.body),symbol="steps",tone="",side="",details="";
  if(info.fight) {
    const f=info.fight;
    title=esc(f.result+" · "+f.title); symbol="fight";tone=["Victory","Successful escape"].includes(f.result)?"won":"danger";
    side=f.round+" round"+(f.round==="1"?"":"s");
    const living=f.people.filter(p=>p.hp), dead=f.people.filter(p=>!p.hp);
    body=(living.length?`<table><thead><tr><th>Survivors</th><th>HP</th><th>XP</th></tr></thead><tbody>${living.map(p=>`<tr><td>${actor(p.name)}</td><td>${p.hp}</td><td>${p.xp?"+"+p.xp:"—"}</td></tr>`).join("")}</tbody></table>`:"")+
      (dead.length?`<div class="fallen">Slain · ${dead.map(p=>actor(p.name)).join(", ")}</div>`:"")+
      (f.outcome?`<small>${esc(f.outcome)}</small>`:"");
    details=`<details><summary>View battle report</summary>${esc(info.text)}</details>`;
  } else if(info.door) {
    symbol="door";tone=info.open?"won":"";
    title=info.door[0].toUpperCase()+info.door.slice(1)+" door "+(info.open?"forced open":"held");
    body=info.rolls.map(r=>actor(r[0])).join(", ")+" · "+rows.length+" attempt"+(rows.length===1?"":"s");
    details=`<details><summary>Show rolls</summary>${rows.map((r,i)=>`<div>${i+1}. ${r.rolls.map(([n,v])=>esc(n)+" <b>"+v+"</b>").join(" · ")} — ${r.open?"Opened":"Held"}</div>`).join("")}</details>`;
  } else {
    const met=info.body.match(/^(.+?) (met wandering|came upon) (.+) \((\d+)\) at (\d+) feet\. (.*)$/);
    const ran=info.body.match(/^(.+) ran from the (.+?), (\d+) feet back the way they came\. (.*)$/);
    if(met) {
      symbol="danger";tone="danger";title=(met[2]==="met wandering"?"Wandering ":"")+esc(met[3])+" × "+met[4];side=met[5]+" ft";body=esc(met[6]);
      details=`<details><summary>Encounter details</summary>${esc(info.body)}</details>`;
    } else if(ran) {
      symbol="steps";tone=ran[4].includes("got away")?"won":"danger";
      title=tone==="won"?"Party escaped":"Retreat";side=ran[3]+" ft";
      body=esc(ran[1]+" fled from "+ran[2]+". "+ran[4]);
    } else if(info.kind==="meeting") {symbol="fight";title="Encounter";}
    else if(info.kind==="fight") {symbol="fight";title="Combat";}
    else if(info.kind==="travel") {title="Journal";}
    else if(/door/i.test(info.body)){symbol="door";title="Door";}
    else title=info.turn?"Exploration":"The Westmark";
  }
  return `<div class="od-event ${tone} ${info.fight?"report":""}"><span class="od-glyph">${icon(symbol)}</span><div><div class="od-heading"><strong>${title}</strong><small>${side}</small></div>${body}${details}</div></div>`;
}
const groups=new WeakMap();
export function appendMessage(log,e,kind,html) {
  const prev=log.lastElementChild, previous=groups.get(prev);
  const info=eventInfo(e,kind);
  const merge=canGroup(previous?.at(-1),info);
  log.insertAdjacentHTML("beforeend",html);
  const raw=log.lastElementChild;
  if(!info) {
    if(kind==="say" && e.as && e.as!==e.person) {
      const speaker=raw.firstElementChild;
      if(speaker)speaker.innerHTML=actor(e.as);
    }
    return;
  }
  const host=merge?prev:raw;
  // Keep a marker for each original id to deduplicate reconnect snapshots.
  if(merge){ raw.hidden=true;raw.replaceChildren();host.append(raw); }
  const rows=merge?previous:[];
  rows.push(info);groups.set(host,rows);
  const content=merge?host.querySelector(".od-content"):document.createElement("div");
  if(!merge) {
    if(info.turn){
      const label=document.createElement("div");label.className="turn-rule";
      if(previous?.at(-1)?.turn===info.turn && previous.at(-1).place===info.place)label.classList.add("repeat");
      label.textContent="Turn "+info.turn+" · "+info.place;host.replaceChildren(label);
    } else host.replaceChildren();
    if(e.to && e.to!=="all") host.append("Private · "+(e.toName??"")+" ");
    content.className="od-content";host.append(content);
    if(kind!=="fight" && (info.turn || ["meeting","party","event"].includes(kind))) host.classList.add("explored");
  }
  const open=content.querySelector("details")?.open;
  content.innerHTML=entryMarkup(info,rows);
  if(open) content.querySelector("details").open=true;
}
export function bindDesktop(stage,log,jump,openActor) {
  const handle=document.createElement("div");
  handle.className="od-split";handle.tabIndex=0;handle.role="separator";
  handle.setAttribute("aria-label","Sidebar width");handle.setAttribute("aria-orientation","vertical");
  handle.title="Drag to resize · double-click to reset";
  stage.append(handle);
  let saved=0;
  try {saved=Number(localStorage.getItem("odd.sidebarWidth"))||0;}catch{}
  const width=()=>{
    const max=Math.max(330,Math.floor(stage.clientWidth*.45));
    const w=Math.round(Math.min(max,Math.max(330,saved||Math.min(460,stage.clientWidth*.30))));
    stage.style.setProperty("--side-width",w+"px");
    for(const [k,v] of Object.entries({min:330,max,now:w})) handle.setAttribute("aria-value"+k,String(v));
    return w;
  };
  const save=()=>{try{localStorage.setItem("odd.sidebarWidth",String(saved));}catch{}};
  handle.onpointerdown=e=>{if(e.button===0)handle.setPointerCapture(e.pointerId);};
  handle.onpointermove=e=>{if(handle.hasPointerCapture(e.pointerId)){saved=stage.getBoundingClientRect().right-e.clientX;saved=width();}};
  handle.onlostpointercapture=save;
  handle.ondblclick=()=>{saved=0;width();save();};
  handle.onkeydown=e=>{
    if(!["ArrowLeft","ArrowRight"].includes(e.key))return;
    e.preventDefault();saved=width()+(e.key==="ArrowLeft"?24:-24);saved=width();save();
  };
  width();
  if(window.ResizeObserver) new ResizeObserver(width).observe(stage);
  log.addEventListener("click",e=>{
    const name=e.target.closest("[data-chat-name]")?.dataset.chatName;
    if(name)openActor(name);
  });
  jump.onclick=()=>{log.scrollTop=log.scrollHeight;jump.hidden=true;};
  log.addEventListener("scroll",()=>{
    if(!log.clientHeight)return;
    log.dataset.follow=atBottom(log)?"yes":"no";
    if(atBottom(log))jump.hidden=true;
  });
  if(window.ResizeObserver) new ResizeObserver(()=>{
    if(log.clientHeight && !jump.hidden && atBottom(log))jump.hidden=true;
    if(log.clientHeight && log.dataset.follow==="yes")jump.onclick();
  }).observe(log);
}
const atBottom=log=>log.scrollHeight-log.scrollTop-log.clientHeight<30;
export function updateLog(log,write) {
  const follow=!log.children.length || (log.clientHeight?atBottom(log):log.dataset.follow!=="no");
  const position=log.scrollTop, height=log.scrollHeight;
  write();
  log.dataset.follow=follow?"yes":"no";
  if(follow)log.scrollTop=log.scrollHeight;
  else if (log.scrollHeight>height) {log.scrollTop=position;document.getElementById("odLatest").hidden=false;}
}

export function arrangeDelve(el,p,below,activeId) {
  const root=el.querySelector(".walking"), map=root.querySelector(".dg-stage");
  const dock=root.querySelector(".dv-dock"), actions=dock.querySelector(".dv-acts");
  const top=root.querySelector(".dg-top");
  const waiting=p?.restDue && !p.spent && !p.meeting;
  top.classList.add("od-bar");
  top.querySelector(".dg-chip").innerHTML=p?`<b>Day ${p.day??"—"}</b><b>Turn ${p.turn}</b><span>${esc(below)}</span>
    <strong class="${waiting?"od-rest":""}">${p.meeting?"Encounter":waiting?"Rest required":p.dark?"Darkness":"Exploration"}</strong>`:"No party on this level";
  top.querySelector(".dg-pill").textContent="10 ft per square";
  top.querySelector(".dg-pill").title="Right-drag to pan · Wheel to zoom";
  root.prepend(top);
  map.insertAdjacentHTML("beforeend",'<div aria-hidden="true" class="od-compass">N<svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="29" fill="none" stroke="currentColor"/><path fill="currentColor" d="M40 0L47 33L80 40L47 47L40 80L33 47L0 40L33 33Z"/><path fill="#192e40" d="M40 4V40L46 33ZM76 40H40L47 46ZM40 76V40L34 47ZM4 40H40L33 34Z"/></svg></div>');
  if(!p)return;
  const strip=document.createElement("div");
  strip.className="od-actions"+(waiting?" od-rest":"");
  const note=dock.querySelector(".dv-note");
  const heading=p.meeting?"Encounter":waiting?"Mandatory rest":p.left+" ft remaining";
  strip.innerHTML=`${icon(waiting?"moon":p.meeting?"danger":"steps")}<div><strong>${heading}</strong></div>`;
  if(actions && waiting) {
    actions.querySelectorAll("button:disabled:not([data-dv=rest])").forEach(b=>b.remove());
    actions.querySelector("[data-dv=rest]").textContent="Rest one turn";
    if(!note.hasAttribute("data-guide")) note.textContent=(p.restTurns>1?"Double rest · ":"")+p.restTurns+" turn"+(p.restTurns===1?"":"s")+" remaining";
  } else if(actions && !note.hasAttribute("data-guide") && !p.spent && !p.restDue && p.feet) {
    note.textContent="Party movement · Rest in "+p.restIn+" turn"+(p.restIn===1?"":"s")+" · Pace "+p.rate+"″";
  }
  if(p.restDue && !p.spent && !p.meeting) {
    const nearby=root.querySelector(".dv-card");
    if(nearby && !nearby.querySelector("details:not([data-door])") && nearby.querySelector("[data-door]")) nearby.hidden=true;
  }
  strip.querySelector("div").append(note);
  if(actions)strip.append(actions);
  dock.before(strip);
  const ranks=document.createElement("div");ranks.className="od-ranks";
  const menu=document.createElement("details");menu.className="od-leave";
  menu.innerHTML="<summary>Leave party</summary>";
  for(const chip of dock.querySelectorAll(".ps-ch")) {
    const m=p.members.find(m=>m.id===chip.dataset.mo);
    if(!m)continue;
    const mark=document.createElement("span");mark.className="od-badge";
    const color=chip.querySelector(".dot").style.backgroundColor;
    if(color!=="rgb(136, 136, 136)")mark.style.backgroundColor=color;
    mark.innerHTML=badge(m);chip.prepend(mark);
    chip.classList.toggle("selected",m.id===activeId);
    if(m.id===p.leader)chip.querySelector(".n").insertAdjacentHTML("beforeend",icon("crown"));
    const leave=chip.querySelector("[data-dv-leave]");
    if(leave){leave.textContent="Leave as "+m.name;menu.append(leave);}
  }
  ranks.append(...dock.querySelectorAll(":scope > .ps-ch,:scope > .mo-rank,.pb-other"));
  dock.prepend(ranks);
  if(menu.querySelector("button")) {
    const edit=dock.querySelector(".march-edit");
    if(edit)edit.append(menu);else dock.append(menu);
  }
  if(!ranks.childElementCount)dock.hidden=true;
  const current=ranks.querySelector(".selected");
  if(current) ranks.scrollLeft=Math.max(0,current.offsetLeft-ranks.clientWidth+current.offsetWidth);
}
