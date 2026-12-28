import { wilderness as W } from "../packages/odd-chainmail-rules/index.js";

// The client uses only revealed hexes and the same reachable paths as the map.
export function roadSnapshot(p) {
  return {id:p.id, from:W.key(p.hex.q,p.hex.r), day:p.day, spent:p.spent,
    rest:p.restCost??0, members:p.members.map(m=>m.id).sort()};
}

export function preview(p, reach, hexes, dest) {
  if (!p?.walks || p.encounter) return null;
  const origin=hexes[W.key(p.hex.q,p.hex.r)];
  if(dest==="camp") {
    const checks=p.spent?1:2;
    const odds=W.TERRAIN[origin?.t] && W.encounterThreshold(origin.t,p.encounterShift??0);
    return {title:p.spent?"Make camp":"Rest a day", path:[],
      summary:p.spent?"End day "+p.day+(p.left?" and give up "+p.left+" remaining movement.":". No movement remaining."):"Advance to day "+(p.day+1)+" without marching.",
      detail:(checks===1?"1 encounter check":"Up to 2 encounter checks")+
        (odds?" · encounter on "+(odds===6?"6":odds+"–6")+" on d6":"")};
  }
  const leg=reach?.hexes[dest];
  if(!leg?.path.length)return null;
  const target=hexes[dest], path=leg.path;
  const terrain=path.map(s=>{
    const h=hexes[W.key(s.q,s.r)];
    if(!h || h.rumoured)return "unknown";
    return (h.ford?"ford":h.track?"track":W.TERRAIN[h.t]?.label??h.t);
  });
  const risk=!p.spent && !origin?.track && W.TERRAIN[origin?.t]?.lost;
  const cost=leg.spent-p.spent-(p.restCost??0);
  return {title:target?.place??W.TERRAIN[target?.t]?.label??"Unexplored hex",path,
    summary:"Day "+(p.day+(p.spent?0:1))+" · "+path.length*5+" mi · "+cost+" movement · "+Math.max(0,reach.allowance-leg.spent)+" left",
    detail:terrain.join(" → ")+(terrain.includes("unknown")?" · Estimate only. Terrain may stop you short.":"")+
      (risk?" · "+risk+" in 6 chance of getting lost":"")};
}

export function nearby(reach,hexes) {
  if(!reach)return [];
  return Object.keys(reach.hexes).filter(k=>hexes[k]?.place)
    .sort((a,b)=>reach.hexes[a].spent-reach.hexes[b].spent || a.localeCompare(b));
}

const keyOf=h=>W.key(h.q,h.r);

// Earlier arrival dominates later arrival at the same hex. Compare the
// march first, then movement used that day. Prefer mapped paths throughout.
function findPath(p,hexes,dest,sheet,spent){
  const start=keyOf(p.hex), allowance=W.allowanceOf("foot");
  const best=new Map([[start,{day:0,spent,steps:0}]]),open=new Set([start]);
  const compare=(a,b)=>a.day-b.day || a.spent-b.spent || a.steps-b.steps;
  while(open.size){
    let k;
    for(const candidate of open)if(!k||compare(best.get(candidate),best.get(k))<0)k=candidate;
    if(k===dest){
      const result=[];
      while(k!==start){result.push(W.parse(k));k=best.get(k).from;}
      return result.reverse();
    }
    open.delete(k);
    const at=best.get(k);
    for(const h of W.ring(W.parse(k))){
      const id=keyOf(h), tile=hexes[id];
      if(!tile && !sheet?.has(id))continue;
      const cost=tile?W.hexCost(tile):1;
      if(!Number.isFinite(cost))continue;
      const camp=at.spent>0 && at.spent+cost>allowance;
      const next={from:k,day:at.day+Number(camp),spent:(camp?0:at.spent)+cost,steps:at.steps+1};
      if(best.has(id)&&compare(best.get(id),next)<=0)continue;
      best.set(id,next);open.add(id);
    }
  }
  return null;
}

export function itinerary(p,hexes,dest,sheet){
  if(!p?.walks || p.encounter || dest===keyOf(p.hex) || !hexes[dest])return null;
  const blocked=p.overloaded || (!p.spent && p.mustRest);
  const spent=blocked?0:p.spent+(p.restCost??0);
  const path=findPath(p,hexes,dest,null,spent) ?? (sheet && findPath(p,hexes,dest,sheet,spent));
  if(!path?.length)return null;
  const hexAt=h=>hexes[keyOf(h)]??{t:"clear",unknown:true};
  const legs=[];
  let from=p.hex, index=0, used=spent, pause=!!blocked;
  while(index<path.length){
    const walk=W.walkPath({from,path:path.slice(index),spent:used,hexAt});
    if(!walk.path.length){
      if(!used)return null;
      pause=true;used=0;continue;
    }
    const end=keyOf(walk.end),origin=hexAt(from);
    legs.push({end,miles:walk.path.length*5,cost:walk.spent-used,
      risk:!used&&!origin.track?W.TERRAIN[origin.t]?.lost??0:0,
      path:path.slice(index,index+walk.path.length)});
    index+=walk.path.length;from=walk.end;used=0;
  }
  return {dest,legs,path,today:pause?[]:legs[0].path,
    uncertain:path.some(h=>!hexes[keyOf(h)]||hexAt(h).rumoured)};
}
