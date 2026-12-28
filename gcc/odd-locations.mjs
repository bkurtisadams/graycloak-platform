// Read-only campaign projection. Never fetch unrevealed hexes or the referee map.
import {esc} from "./odd-roster.mjs?v=1.1038.33.1";

export function position(hex){
  const {q,r}=hex||{};
  if(!Number.isSafeInteger(q)||!Number.isSafeInteger(r))return null;
  // Same odd-column labels as world-map.hexNo. Local pixels follow the SVG viewBox.
  const number=[50+q,50+r+Math.floor(q/2)].map(n=>String(n).padStart(2,"0")).join("");
  const x=(196+52.5*q)/416,y=(141+35*Math.sqrt(3)*(r+q/2))/222;
  const local=x>.055&&x<.945&&y>.105&&y<.895?[x,y]:null;
  // Same landmark fit as atlas.regionPixel.
  const u=(940.5+18.52*q-2.38*r)/1995,v=(854.5+12.22*q+24.21*r)/1473;
  return {number,local,region:u>=0&&u<=1&&v>=0&&v<=1?[u,v]:null};
}

export function markers(entries,mode,selected){
  // Keep the selected point exact. Close regional pins share a button.
  const groups=[];
  for(const e of [selected,...entries.filter(x=>x!==selected)]){
    const point=e?.pos?.[mode];
    if(!point)continue;
    const [x,y]=point;
    let group=groups.find(g=>Math.hypot((g.x-x)*310,(g.y-y)*(mode==="local"?165:229))<32);
    if(!group)groups.push(group={x,y,items:[]});
    group.items.push(e);
  }
  return groups;
}

export function locations({parties,base,where,doing,focus,atlas,refresh}){
  const entries=parties.map((p,i)=>{
    const c=p.leader, pos=position(c.hex);
    const name=(c.name||"Unnamed")+(p.members.length>1?"’s party":"");
    const place=c.where?where(c):pos?.number==="5050"?"Langstead":pos?"Wilderness":"Location unknown";
    return {i,p,pos,name,place,c};
  });
  let selected=entries.find(e=>e.p.members.includes(focus)&&e.pos?.region)||entries.find(e=>e.pos?.region)||entries[0];
  let mode=selected?.pos?.local||!selected?"local":"region";
  function map(){
    const local=mode==="local";
    const pins=markers(entries,mode,selected).map(({x,y,items})=>{
      const active=items.includes(selected);
      const next=active?(items.find(e=>e.i>selected.i)??items[1]??selected):items[0];
      const label=items.map(e=>e.name).join(", ");
      return `<button type="button" class="oc-pin" data-pin="${next.i}" aria-label="${esc(items.length>1?"Cycle parties · ":"")}${esc(label)}" title="${esc(label)}" style="left:clamp(17px,${100*x}%,100% - 17px);top:clamp(17px,${100*y}%,100% - 17px)" aria-pressed="${active}">${items.length>1?"×"+items.length:next.i+1}</button>`;
    }).join("");
    const caption=!selected?"No visible active parties":!selected.pos?"No hex recorded":!selected.pos.region?"Outside regional map":local&&!selected.pos.local?"Outside local map":selected.name+" · Hex "+selected.pos.number;
    return `<div class="ol-frame"><button class="oc-map" data-atlas-open aria-label="Open Westmark atlas"><img alt="${local?"Langstead and surroundings":"Westmark region"}" src="${local?"odd-langstead.svg":esc(base)+"maps/westmark-region-players.webp"}"></button>${pins}</div>
      <div class="oc-mapfoot" aria-live="polite"><b>${esc(caption)}</b><small>${local?"5 miles per hex":"Approximate positions"}</small></div>`;
  }
  const html=`<div class="ol-panel"><div class="ol-tools"><button data-scale="local" aria-pressed="${mode==="local"}">Langstead</button><button data-scale="region" aria-pressed="${mode==="region"}">Region</button>${refresh?'<button data-reload>Refresh</button>':""}</div>
    <div class="ol-map">${map()}</div><div class="ol-label">Party locations (${entries.length})</div><div class="ol-list">${entries.map(e=>{
      const {p,i,c,name,pos,place}=e;
      return `<button data-locate="${i}" data-leader="${esc(c.id)}" aria-pressed="${selected===e}"><span>${i+1}</span><div><b>${esc(name)}</b> · ${esc(place)}
        <small>${pos?"Hex "+esc(pos.number):"No hex"} · Day ${esc(p.day)} · ${esc(doing[p.doing]||p.doing)}${c.under?" · Entrance shown":""}</small>
        ${p.members.length>1?`<small>${p.members.map(m=>esc(m.name||"Unnamed")).join(", ")}</small>`:""}</div></button>`;
    }).join("")}</div></div>`;
  function bind(row){
    const panel=row.querySelector?.(".ol-panel");
    if(!panel)return;
    const card=panel.closest(".oc-card");
    card.onclick=async event=>{
      const b=event.target.closest("button");
      if(!b)return;
      const d=b.dataset;
      if("atlasOpen" in d)return atlas(base,selected?.pos?selected.c:null,b);
      if("reload" in d){
        b.disabled=true;b.textContent="Refreshing…";
        const id=selected?.c.id;
        await refresh();
        const buttons=[...row.querySelectorAll("[data-locate]")];
        buttons.find(el=>el.dataset.leader===id)?.click();
        row.querySelector('[data-scale="'+mode+'"]')?.click();
        row.querySelector("[data-reload]")?.focus();
        return;
      }
      if(d.scale)mode=d.scale;
      else {
        selected=entries[Number(d.locate??d.pin)];
        if(d.locate!=null)mode=selected.pos?.local?"local":"region";
      }
      panel.querySelector(".ol-map").innerHTML=map();
      panel.querySelectorAll("[data-scale]").forEach(el=>el.setAttribute("aria-pressed",el.dataset.scale===mode));
      panel.querySelectorAll("[data-locate]").forEach(el=>el.setAttribute("aria-pressed",Number(el.dataset.locate)===selected?.i));
      if(d.pin!=null){
        panel.querySelector(".oc-pin")?.focus({preventScroll:true});
        panel.querySelector('[data-locate][aria-pressed=true]')?.scrollIntoView({block:"nearest"});
      }
    };
  }
  return {html,bind};
}
