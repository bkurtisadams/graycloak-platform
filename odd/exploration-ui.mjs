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
  const focus=(w=ui.vb?.w??10*CELL)=>{
    const width=Math.max(4*CELL,Math.min(w,Math.max(v.width,v.height,16)*CELL*2));
    const height=width*stage.clientHeight/Math.max(1,stage.clientWidth);
    ui.vb={x:cx-width/2,y:cy-height/2,w:width,h:height}; apply();
  };
  const home=()=>Math.min(16,Math.max(7,stage.clientWidth/(stage.clientWidth>560?105:42)))*CELL;
  const b=ui.vb, id=v.lid+"/"+p.id;
  if (!b || ui.followId!==id) focus(home());
  else if (ui.followAt!==cx+","+cy && (cx<b.x+2*CELL || cx>b.x+b.w-2*CELL || cy<b.y+2*CELL || cy>b.y+b.h-2*CELL)) focus();
  else apply();
  if(typeof ResizeObserver==="function"){
    ui.boardResize=new ResizeObserver((_,observer)=>{if(svg.isConnected)apply();else observer.disconnect();});
    ui.boardResize.observe(stage);
  }
  ui.followId=id; ui.followAt=cx+","+cy;
  controls.onclick=e=>{
    const op=e.target.closest("[data-view]")?.dataset.view;
    if (!op) return; clear();
    if (op==="all") { ui.vb=seenExtent(v,2); apply(); }
    else focus(op==="party"?home():ui.vb.w*(op==="in"?.72:1.4));
  };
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
  svg.addEventListener("wheel",ev=>{
    ev.preventDefault();clear();
    const c=cellAt(svg,ev), b=ui.vb, w=Math.max(4*CELL,Math.min(Math.max(v.width,v.height,16)*CELL*2,b.w*(ev.deltaY>0?1.15:1/1.15)));
    const k=w/b.w;ui.vb={x:c.px-(c.px-b.x)*k,y:c.py-(c.py-b.y)*k,w,h:b.h*k};apply();
  },{passive:false});
  svg.oncontextmenu=e=>e.preventDefault();
  let drag=null, moved=false,touch=false;
  svg.onpointerdown=e=>{
    if (!e.isPrimary) return;
    moved=false;touch=e.pointerType!=="mouse";
    if (e.button===2 || touch) drag={id:e.pointerId,x:e.clientX,y:e.clientY,vb:{...ui.vb}};
  };
  svg.onpointermove=e=>{
    if (drag && drag.id===e.pointerId) {
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if (Math.hypot(dx,dy)<6 && !moved) return;
      moved=true;svg.setPointerCapture(e.pointerId);clear();
      const b=drag.vb,k=Math.max(b.w/svg.clientWidth,b.h/svg.clientHeight);
      ui.vb={...b,x:b.x-dx*k,y:b.y-dy*k};apply();return;
    }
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
  svg.onpointerup=svg.onpointercancel=svg.onlostpointercapture=()=>{drag=null;};
  svg.onpointerleave=()=>{hover=null;tip.hidden=true;if (!pending) layer.replaceChildren();};
  svg.addEventListener("click",e=>{
    if (moved || ui.busy || p.meeting || e.target.closest("[data-dv-party]")) return;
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
  svg.addEventListener("click",e=>{if (moved) e.stopImmediatePropagation();},true);
}
