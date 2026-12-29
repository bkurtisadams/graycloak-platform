import {bindCamera} from "./map-camera.mjs?v=1.1038.52";
// All route calculations use the same flood fill as the server, limited to
// explored terrain. Never infer a passage through an unrevealed square.
import {delve as dl} from "../packages/odd-chainmail-rules/index.js";
import {CELL,cellAt,seenExtent} from "./dungeon-map.mjs?v=1.1038.52";

export function boardFor(v) {
  return [{cells:v.cells.map(r=>r.replace(/ /g,"#")),rooms:[]},
    v.seen ?? v.cells.map(r=>r.replace(/[^ ]/g,"1").replace(/ /g,"0")),
    new Set((v.found??[]).map(c=>dl.key(c.x,c.y)))];
}
export function snapshot(p) {
  return {...(p.dark!=null?{dark:p.dark}:{}),abreast:p.abreast,id:p.id,leader:p.leader,x:p.at.x,y:p.at.y,turn:p.turn,spent:p.spent,feet:p.feet,order:p.members.map(m=>m.id)};
}
export function guidance(p) {
  if (!p || p.meeting) return "";
  if (!p.walks) return (p.members.find(m=>m.id===p.leader)?.name ?? "The leader")+" controls movement.";
  if (p.restDue) return p.spent ? "End this partial turn, then rest." : "Rest required · "+p.restTurns+" turn"+(p.restTurns===1?"":"s")+" remaining";
  if (!p.feet) return "Overloaded · reduce the party’s load to move.";
  if (p.left<10) return "Movement spent · end the turn for a wandering check.";
  if (p.spent) return "End this turn before searching, resting or loading treasure.";
  return "Move on gold squares · searching and resting each take a full turn.";
}
export function routeOn(board,p,to) {
  const path=dl.pathTo(...board,p.at,to);
  if (!path?.length) return null;
  const cost=path.length*(p.stepCost??dl.SQUARE_FEET);
  return {path,cost,left:p.left-cost};
}
export function bindWalk(el,v,p,reach,ui,move) {
  const svg=el.querySelector("#dvSvg"), tip=el.querySelector("#dgTip"), stage=svg.parentElement;
  const controls=el.querySelector(".walk-tools"), prompt=el.querySelector(".walk-prompt");
  if (!p || !controls) return;
  // One observer per view, including when the sidebar is dragged.
  ui.boardResize?.disconnect();
  const board=boardFor(v), lit=new Map(reach.map(c=>[dl.key(c.x,c.y),c]));
  const center=c=>[(c.x+.5)*CELL,(c.y+.5)*CELL];
  const [cx,cy]=center(p.at);
  const apply=()=>{const b=ui.vb;svg.classList.toggle("zoomed-out",Math.min(stage.clientWidth/b.w,stage.clientHeight/b.h)*CELL<78);svg.setAttribute("viewBox",[b.x,b.y,b.w,b.h].join(" "));};
  const id=v.lid+"/"+p.id;
  if (ui.followId && ui.followId!==id && !ui.userVb) ui.vb=null;
  ui.followId=id;
  ui.userVb=false;
  const layer=document.createElementNS(svg.namespaceURI,"g");
  layer.setAttribute("pointer-events","none");svg.append(layer);
  let pending=null, hover=null;
  function clear() {hover=null;pending=null;tip.hidden=true;prompt.hidden=true;layer.replaceChildren();}
  function show(to) {
    const route=routeOn(board,p,to);
    if (!route) return;
    const points=[p.at,...route.path].map(c=>center(c).join(",")).join(" ");
    const [x,y]=center(to);
    layer.innerHTML=`<polyline points="${points}" stroke="#08705b" stroke-width="1.2" stroke-linecap="round" stroke-dasharray="2 1" fill="none"/><circle cx="${x}" cy="${y}" r="3.4" fill="#08705b" stroke="white" stroke-width=".7"/>`;
    return route;
  }
  function message(text,route=null) {
    prompt.hidden=false;
    prompt.querySelector("span").textContent=text;
    prompt.querySelector("[data-walk]").hidden=!route;
    pending=route;
  }
  prompt.querySelector("[data-cancel]").onclick=clear;
  prompt.querySelector("[data-walk]").onclick=()=>{ if (pending) move(pending); };
  let touch=false;
  svg.onpointerdown=e=>{touch=e.pointerType!=="mouse";};
  const button=name=>controls.querySelector('[data-view="'+name+'"]');
  bindCamera({svg,ui,apply,clear,area:seenExtent(v,2),party:{x:cx,y:cy},
    home:()=>Math.min(16,Math.max(7,stage.clientWidth/(stage.clientWidth>560?105:42)))*CELL,
    vertical:5*CELL,min:4*CELL,max:Math.max(v.width,v.height,16)*CELL*2,
    buttons:{in:button("in"),out:button("out"),party:button("party"),fit:button("all")}});
  controls.querySelector("[data-stairs]")?.addEventListener("click",()=>{
    if (ui.busy) return;
    clear();
    const plan=stairsRoute(v,p);
    message(plan.message,plan.to?show(plan.to):null);
  });
  svg.onpointermove=e=>{
    if (pending || e.pointerType!=="mouse") return;
    const c=cellAt(svg,e), hit=!e.target.closest("[data-gate]") && lit.get(dl.key(c.x,c.y));
    svg.style.cursor=hit?"pointer":"";
    if (!hit) {hover=null;layer.replaceChildren();tip.hidden=true;return;}
    if (hover!==hit) {show(hit); hover=hit;}
    tip.hidden=false;tip.textContent=hit.steps*(p.stepCost??10)+" ft · "+(p.left-hit.steps*(p.stepCost??10))+" ft left";
    const rect=stage.getBoundingClientRect();
    tip.style.left=Math.max(0,Math.min(rect.width-tip.offsetWidth-5,e.clientX-rect.left+12))+"px";
    tip.style.top=Math.max(0,Math.min(rect.height-tip.offsetHeight-5,e.clientY-rect.top+14))+"px";
  };
  svg.onpointerleave=()=>{hover=null;tip.hidden=true;if (!pending) layer.replaceChildren();};
  svg.addEventListener("click",e=>{
    if (ui.busy || p.meeting || e.target.closest("[data-dv-party]")) return;
    clear();
    if (!p.walks || p.restDue || p.left<(p.stepCost??10)) return message(guidance(p));
    const gate=e.target.closest("[data-gate]")?.dataset.gate;
    const {x,y}=cellAt(svg,e), to={x,y};
    if (p.at.x===x && p.at.y===y) return;
    const door=el.querySelector('[data-door="'+x+','+y+'"]');
    if (door) {
      for(const panel of el.querySelectorAll(".dv-card details"))panel.open=panel===door;
      const card=door.closest(".dv-card");
      if(card)card.scrollTop+=door.getBoundingClientRect().top-card.getBoundingClientRect().top-8;
      return;
    }
    if (gate && !lit.has(dl.key(x,y))) return message("Move next to the door first.");
    const r=show(to);
    if (!r) return message("No known path. Choose a gold square or approach a door first.");
    if (r.left<0) return message(r.cost+" ft needed · "+p.left+" ft available. Choose a nearer square.");
    if (touch) message(r.cost+" ft · "+r.left+" ft left",r);
    else move(r);
  });
}

// Doors count toward distance, but a walk must stop on the approach square.
export function stairsRoute(v,p) {
  const [level,seen,found]=boardFor(v);
  const plan={...level,cells:level.cells.map(row=>row.replace(/[+o]/g,"."))};
  const paths=(v.stairs??[]).filter(s=>s.dir==="up" && dl.isSeen(seen,s.x,s.y))
    .map(s=>dl.pathTo(plan,seen,found,p.at,s)).filter(Boolean).sort((a,b)=>a.length-b.length);
  if (p.dark && p.left<20 && !p.stairs) return {message:"End the turn to continue in darkness."};
  if (!paths.length) return {message:"No mapped route to stairs up."};
  const path=paths[0];
  if (!path.length) return {message:v.level>1?"Use Stairs up to return to Level "+(v.level-1)+".":"You are on the stairs. Choose Climb out to leave."};
  const door=path.findIndex(c=>dl.DOOR.has(dl.cellAt(level,c.x,c.y)));
  const steps=Math.min(door<0?path.length:door,Math.floor(p.left/(p.stepCost??dl.SQUARE_FEET)));
  const distance=path.length*dl.SQUARE_FEET+" ft to stairs";
  if (!p.walks || p.restDue || p.left<10) return {message:distance+" · "+guidance(p)};
  if (!steps) return {message:distance+" · Open the door to the "+dl.sideOf(p.at,path[0])+" first."};
  return {to:path[steps-1],message:distance+" · Walk "+steps*dl.SQUARE_FEET+" ft"+
    (steps===door?" to the door":steps<path.length?" this turn":"")};
}

export function lightStatus(p) {
  const lights=p.members.map(m=>m.pack?.light?.remaining??0);
  const turns=Math.max(...lights,0);
  return turns ? (turns===1?"Last turn of light":"Light · "+turns+" turns") : p.dark?"Dark · Light source":"No tracked light";
}

export function packPanel(p,esc) {
  const active=p.members.some(m=>m.pack?.light);
  const status=expeditionStatus(p);
  const leader=p.members.find(m=>m.id===p.leader);
  const total=key=>p.members.reduce((n,m)=>n+(m.pack?.[key]??0),0);
  return '<dialog class="delve-pack" aria-label="Expedition supplies"><form method="dialog"><button>Done</button></form>'+
    '<h3>Expedition supplies</h3><div class="exp-report">'+
    esc(leader?.name??"Party")+' leads · '+p.abreast+' abreast · Pace '+p.rate+'″<br>'+
    '<b>'+lightStatus(p)+'</b> · '+status.rest+'<br>'+
    total("torches")+' spare torches · '+total("lanterns")+' lanterns · '+total("oil")+' oil · '+total("food")+' weeks of food'+
    (p.haulValue?' · '+p.haulValue+' gp carried':'')+'</div>'+
    (p.dark?'<p role="alert"><b>Darkness</b> · Only mapped paths are available at half speed. Light a torch or lantern to search, recover treasure or descend.</p>':"")+
    (!active && !p.members.some(m=>m.pack?.torches || (m.pack?.lanterns && m.pack?.oil))?'<p>No usable fuel. Follow Stairs ↑ to leave and resupply in town.</p>':"")+
    '<p>Light gives away your approach except through a door. A failed forcing attempt warns the room. Fuel burns before each turn’s encounter check, including searches and rests. Leaving ends the light.</p>'+
    p.members.map(m=>{
      const b=m.pack;
      if (!b) return "";
      const light=b.light?' · '+esc(b.light.source)+' · '+b.light.remaining+' turns left':'';
      const button=(source,label)=>'<button data-bearer="'+esc(m.id)+'" data-fuel="'+source+'">'+label+'</button>';
      const pass=m.mine && b.light?.source==="torch" ? p.members.filter(t=>t.mine && t.id!==m.id && t.pack && !t.pack.light)
        .map(t=>'<button data-bearer="'+esc(m.id)+'" data-fuel="pass" data-target="'+esc(t.id)+'">Pass torch to '+esc(t.name)+'</button>').join(""):"";
      const actions=b.light && m.mine ? pass+button("extinguish","Put out · discard remaining fuel") : !active && m.mine ?
        (b.torches?button("torch","Use 1 torch · 6 turns"):"")+
        (b.lanterns && b.oil?button("lantern","Use 1 oil · 24 turns"):""):"";
      return '<section><b>'+esc(m.name)+'</b> · '+(m.hp!=null?m.hp+'/'+m.maxHp+' HP · ':'')+m.move+'″'+(m.move===p.rate?' · sets pace':'')+light+
        '<div>'+b.load+' coins of weight · '+(b.over?'Overloaded':b.headroom+' more before slowing')+'</div>'+
        '<div>Torches '+b.torches+' · Lanterns '+b.lanterns+' · Oil '+b.oil+'</div>'+
        '<div>Spikes '+b.spikes+' · Rope '+b.rope*50+' ft · Rations '+b.food+' wk</div>'+
        (b.launcher?'<div>'+esc(b.launcher)+' · '+b.ammo+' shots</div>':'')+actions+'</section>';
    }).join("")+'<p>Search, rest and end turn each trigger a wandering check ('+(p.checkFaces??1)+' in 6). Rations are shown for planning.</p></dialog>';
}

// Time is an estimate during movement. The turn counter is authoritative.
export function expeditionStatus(p) {
  const minutes=(p.turn-1)*10+(p.feet?Math.round(p.spent*10/p.feet):0);
  const lights=p.members.filter(m=>m.pack?.light?.remaining>0);
  const turns=Math.max(0,...lights.map(m=>m.pack.light.remaining));
  const light=turns===1?"Last light":turns?"Light "+turns+" turns":p.dark?"Dark":"No tracked light";
  const rest=p.restDue?"Rest due ×"+p.restTurns:"Rest in "+p.restIn;
  const movement=p.dark?Math.floor(p.left/20)*10:p.left;
  return {minutes,turns,light,rest,movement,lights};
}

export function statusStrip(p,esc,busy=false) {
  if(!p)return "No party on this level";
  const s=expeditionStatus(p);
  const canOpen=!p.meeting && p.members.some(m=>m.pack);
  const field=(value,warn=false)=>'<span'+(warn?' class="exp-warn"':'')+'>'+esc(String(value))+'</span>';
  const lamp=field(s.light,p.dark || s.turns===1);
  return '<span class="exp-status" role="group" aria-label="Expedition status">'+
    field("L"+p.level+" · Day "+p.day)+field("Turn "+p.turn+" · "+s.minutes+" min")+
    field(p.meeting?"Encounter":s.movement+" ft left")+
    (p.noiseNearby && !p.meeting?field("Noise nearby · patrols may investigate",true):"")+
    (canOpen?'<button type="button" data-exp-light aria-haspopup="dialog" title="Light and supplies" '+(busy?'disabled':'')+'>'+lamp+'</button>':lamp)+
    field(s.rest,p.restDue || p.restIn===1)+field(p.members.length+" in party · "+p.abreast+" abreast")+'</span>';
}

export function turnActions(p) {
  if(!p?.walks || p.meeting)return [];
  const check="Wandering check · "+(p.checkFaces??1)+" in 6";
  const actions=[];
  if(!p.spent && !p.restDue && !p.dark)
    actions.push(["search","Search · 1 turn","Search for treasure and secret doors. "+check]);
  if(!p.spent)actions.push(["rest",p.restDue?"Rest · "+p.restTurns+" left":p.restTurns>1?"Rest · 2 needed":"Rest a turn",check]);
  if(!p.restDue || p.spent)actions.push(["end","End turn",check]);
  return actions;
}
