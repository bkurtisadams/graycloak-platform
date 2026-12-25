import {bindCamera} from "./map-camera.mjs?v=1.1038.05";
// All route calculations use the same flood fill as the server, limited to
// explored terrain. Never infer a passage through an unrevealed square.
import {delve as dl} from "../packages/odd-chainmail-rules/index.js";
import {CELL,cellAt,seenExtent} from "./dungeon-map.mjs";

export function boardFor(v) {
  return [{cells:v.cells.map(r=>r.replace(/ /g,"#")),rooms:[]},
    v.seen ?? v.cells.map(r=>r.replace(/[^ ]/g,"1").replace(/ /g,"0")),
    new Set((v.found??[]).map(c=>dl.key(c.x,c.y)))];
}
export function snapshot(p) {
  return {id:p.id,leader:p.leader,x:p.at.x,y:p.at.y,turn:p.turn,spent:p.spent,feet:p.feet,order:p.members.map(m=>m.id)};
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
  const cost=path.length*dl.SQUARE_FEET;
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
    min:4*CELL,max:Math.max(v.width,v.height,16)*CELL*2,
    buttons:{in:button("in"),out:button("out"),party:button("party"),fit:button("all")}});
  svg.onpointermove=e=>{
    if (pending || e.pointerType!=="mouse") return;
    const c=cellAt(svg,e), hit=!e.target.closest("[data-gate]") && lit.get(dl.key(c.x,c.y));
    svg.style.cursor=hit?"pointer":"";
    if (!hit) {hover=null;layer.replaceChildren();tip.hidden=true;return;}
    if (hover!==hit) {show(hit); hover=hit;}
    tip.hidden=false;tip.textContent=hit.steps*10+" ft · "+(p.left-hit.steps*10)+" ft left";
    const rect=stage.getBoundingClientRect();
    tip.style.left=Math.max(0,Math.min(rect.width-tip.offsetWidth-5,e.clientX-rect.left+12))+"px";
    tip.style.top=Math.max(0,Math.min(rect.height-tip.offsetHeight-5,e.clientY-rect.top+14))+"px";
  };
  svg.onpointerleave=()=>{hover=null;tip.hidden=true;if (!pending) layer.replaceChildren();};
  svg.addEventListener("click",e=>{
    if (ui.busy || p.meeting || e.target.closest("[data-dv-party]")) return;
    clear();
    if (!p.walks || p.restDue || p.left<10) return message(guidance(p));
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
