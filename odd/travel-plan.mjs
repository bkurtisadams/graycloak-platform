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
