// V15. Project a saved MMO itinerary onto the same waterways that the map draws.
// Cache only display coordinates. Never persist these or change the voyage clock.
(function(root){
  'use strict';
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const key=h=>h.col+','+h.row;
  const cellKey=c=>c.Q+','+c.R;
  const stage=p=>mapToStage(p.x,p.y);
  const point=h=>stage(hexCenterDisplay(h.col,h.row));
  let layer, cache=new Map();
  function reset(){layer=null;cache.clear();}
  function anchor(h,sd){
    const id=hexIdStr(h.col,h.row);
    // Use the final settlement entrance, including GM pins and symbol moves.
    const marker=document.querySelector('#landmark-overlay .landmark-mark[data-id="'+id+'"]');
    if(marker?.dataset.stageX)return {x:Number(marker.dataset.stageX),y:Number(marker.dataset.stageY)};
    const pin=sd.findCellPinnedToLandmark?.(id);
    return pin?stage(sd.subhexSvgCenter(pin.Q,pin.R)):point(h);
  }

  function trace(path){
    const sd=root.GCCSubhexData, overlay=document.getElementById('path-overlay');
    if(!sd || !overlay || !path?.length)return null;
    if(layer!==overlay){reset();layer=overlay;}
    const id=path.map(key).join('|');
    if(cache.has(id))return cache.get(id);
    const line=build(path,sd,overlay);
    if(cache.size>=64)cache.clear();
    cache.set(id,line);
    return line;
  }

  function build(path,sd,overlay){
    const corridor=new Set(path.map(key)), water=new Map(), streams=new Map(), nodes=[];
    function node(p,c,owner){
      const n={...p,c,owner,adj:[],cost:Infinity};
      nodes.push(n);
      return n;
    }
    function join(a,b){
      if(!a||!b||a===b)return;
      a.adj.push(b);b.adj.push(a);
    }
    // Only adjacent wet cells connect across open water. Include the shore
    // adjoining each world hex so land-side cities can use a nearby berth.
    const parents=new Map();
    for(const h of path){
      parents.set(key(h),h);
      for(let i=0;i<6;i++){
        const n=root.GCCPaths?.neighborAcross?.(h.col,h.row,i);
        if(n && n.col>=0 && n.row>=0 && n.col<146 && n.row<97)parents.set(key(n),n);
      }
    }
    for(const [owner,h] of parents){
      const terrain=getHexTerrain(h.col,h.row);
      for(const c of sd.ownedByParent(h.col,h.row)){
        const t=sd.getSubhex(c.Q,c.R,terrain).terrain;
        if(!sd.WATER_TERRAINS.has(t))continue;
        const n=node(stage(sd.subhexSvgCenter(c.Q,c.R)),c,owner);
        water.set(cellKey(c),n);
        for(const [q,r] of sd.NEIGHBOR_DELTAS)join(n,water.get((c.Q+q)+','+(c.R+r)));
      }
    }
    // Follow the actual Bézier strokes. Never join parallel rivers just
    // because their cells are neighbours. Confluences share a map point.
    const centers=path.map(point), pad=sd.HEX_R*2.2;
    for(const el of overlay.querySelectorAll('path.path-river')){
      const box=el.getBBox();
      if(!centers.some(p=>p.x>=box.x-pad && p.x<=box.x+box.width+pad &&
        p.y>=box.y-pad && p.y<=box.y+box.height+pad))continue;
      let prev,first,atHead=true;
      walkMapPath(el,(x,y)=>{
        const m=stageToMap(x,y), c=sd.svgToAxial(m.x,m.y), h=sd.ownerOf(c.Q,c.R);
        if(!h||!parents.has(key(h))){prev=null;atHead=false;return;}
        const n=node({x,y},c,key(h)), k=cellKey(c);
        if(atHead)first=n;
        atHead=false;join(prev,n);
        join(n,water.get(k));
        const hits=streams.get(k)||[];
        for(const hit of hits)if(hit.el!==el && dist(n,hit.n)<.75)join(n,hit.n);
        hits.push({el,n});streams.set(k,hits);
        prev=n;
      });
      // A mouth may terminate at the center of the final river cell.
      // A neighboring lake center is sqrt(3) radii away. Only connect
      // through a shared edge, never across an intervening dry cell.
      for(const tip of [prev,first]){
        if(!tip)continue;
        for(const [q,r] of sd.NEIGHBOR_DELTAS){
          const wet=water.get((tip.c.Q+q)+','+(tip.c.R+r));
          if(wet && dist(tip,wet)<=sd.SUB_R*2)join(tip,wet);
        }
      }
    }
    const from=anchor(path[0],sd), to=anchor(path.at(-1),sd);
    // Multi-source shoreline search penalizes long walks to a berth and
    // departures from the approved world corridor. No overland shortcut.
    const queue=[];
    function update(n,cost,prev){
      if(cost>=n.cost-1e-8)return;
      n.cost=cost;n.prev=prev;
      if(!n.queued){n.queued=true;queue.push(n);}
    }
    for(const n of nodes)if(dist(n,from)<=sd.HEX_R*1.25)update(n,dist(n,from)*8,null);
    for(let i=0;i<queue.length;i++){
      const n=queue[i];n.queued=false;
      for(const next of n.adj)update(next,n.cost+dist(n,next)*(corridor.has(next.owner)?1:4),n);
    }
    let end=null, best=Infinity;
    for(const n of nodes){
      const d=dist(n,to), score=n.cost+d*8;
      if(d<=sd.HEX_R*1.25 && score<best){best=score;end=n;}
    }
    const pts=[];
    for(let n=end;n;n=n.prev)pts.push({x:n.x,y:n.y});
    if(pts.length<2)return null;
    pts.reverse();
    // Match progress to each priced 30-mile step, including direction
    // reversals. Long river bends must not displace later legs.
    let length=0;
    pts.forEach((p,i)=>{if(i)length+=dist(p,pts[i-1]);p.at=length;});
    let start=0;
    const stops=centers.map((center,i)=>{
      if(i===0)return 0;
      if(i===centers.length-1)return length;
      let k=start;
      for(let j=start;j<pts.length;j++)if(dist(center,pts[j])<dist(center,pts[k]))k=j;
      if(dist(center,pts[k])>sd.HEX_R*1.6)return NaN;
      start=k;
      return pts[k].at;
    });
    return stops.every(Number.isFinite)?{pts,stops,length}:null;
  }

  function at(line,t){
    if(t<=0)return line.pts[0];
    if(t>=line.length)return line.pts.at(-1);
    const i=Math.max(1,line.pts.findIndex(p=>p.at>=t));
    const a=line.pts[i-1],b=line.pts[i],f=(t-a.at)/(b.at-a.at||1);
    return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f};
  }
  function position(line,leg,miles){
    const count=line.stops.length-1,span=leg.span||leg.distance/count;
    const x=Math.max(0,Math.min(count,count-(leg.distance-miles)/span));
    const i=Math.min(count-1,Math.floor(x));
    return line.stops[i]+(x-i)*(line.stops[i+1]-line.stops[i]);
  }
  root.GCCVoyageMap={trace,position,at,reset};
})(window);
