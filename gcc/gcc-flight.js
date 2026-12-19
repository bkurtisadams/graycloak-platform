// Flight paths use the same axial grid as the three-mile map. A leg ends on land.
const GHFlight=(()=>{
  const land=c=>!!c?.t&&!/^water/.test(c.t);
  function path(points,grid){
    const cells=[];
    for(let k=1;k<points.length;k++){
      const a=points[k-1],b=points[k],n=grid.dist(a,b);
      if(!n)continue;
      for(let i=cells.length?1:0;i<=n;i++){
        const q=a.Q+(b.Q-a.Q)*i/n,r=a.R+(b.R-a.R)*i/n,s=-q-r;
        let Q=Math.round(q),R=Math.round(r),S=Math.round(s);
        const x=Math.abs(q-Q),y=Math.abs(r-R),z=Math.abs(s-S);
        if(x>y&&x>z)Q=-R-S;else if(y>z)R=-Q-S;
        const t=grid.cell(Q,R)?.t;
        if(!t)return [];
        cells.push({Q,R,t});
      }
    }
    return cells;
  }
  function schedule(cells,speed,departure,prior={},firstCost){
    if(!(speed>0)||!Number.isFinite(departure)||cells.length<2)return {error:'Choose a reachable destination.'};
    if(!land(cells.at(-1)))return {error:'Choose land for your destination. Water can be crossed in flight.'};
    if(!prior||!Number.isFinite(prior.used)||!Number.isFinite(prior.stint))prior={};
    let at=departure,minutes=0,rest=0,nights=0,i=0;
    const day=t=>Math.floor(t/1440);
    let used=day(prior.at)===day(at)&&prior.at<=at?prior.used:0;
    let stint=used&&at-prior.at<60?prior.stint:0;
    const times=[at],legs=[],stops=[];
    const cost=k=>k===1&&firstCost!=null?firstCost:Math.ceil(k*540/speed)-Math.ceil((k-1)*540/speed);
    while(i<cells.length-1){
      const morning=day(at)*1440+480,dusk=morning+720;
      if(at<morning)at=morning;
      const limit=Math.min(180-stint,540-used,dusk-at);
      let j=i,spent=0,reach=i;
      while(j<cells.length-1&&spent+cost(j+1)<=limit){
        spent+=cost(++j);
        if(land(cells[j]))reach=j;
      }
      // An encounter may push an existing crossing past dusk. Finish to
      // the first land cell rather than stopping the company over water.
      if(reach===i&&i===0&&firstCost!=null&&!land(cells[0])){
        reach=cells.findIndex(land);
      }
      if(reach>i){
        const leg={start:at,from:i,used,stint};
        while(i<reach){
          const dt=cost(++i);
          at+=dt;minutes+=dt;used+=dt;stint+=dt;times.push(at);
        }
        legs.push({...leg,end:at,to:i});
        if(i===cells.length-1)break;
      }else if(!land(cells[i])||(!used&&at===morning)){
        return {error:'No landing place within flying range. Shift-click a stop nearer land.'};
      }
      // Do not wait indefinitely when a water crossing needs a fresh day.
      const overnight=!stint||used+cost(i+1)>540||at+60+cost(i+1)>dusk;
      const end=overnight?morning+1440:at+60;
      stops.push({i,start:at,end,overnight});
      if(overnight){nights++;used=0}else rest+=60;
      stint=0;at=end;
    }
    return {cells,times,legs,stops,speed,departure,arrival:at,miles:i*3,minutes,rest,nights};
  }
  const airborne=(s,t)=>s.legs.some(l=>l.start<=t&&t<l.end);
  function usage(s,t){
    const l=s.legs.filter(x=>x.start<=t).at(-1);
    if(!l)return s.prior||{};
    const at=Math.min(t,l.end),dt=at-l.start;
    return {at,used:l.used+dt,stint:l.stint+dt};
  }
  function delay(j,spent){
    const s=j.sub,i=s.i||0,at=j.cursor+spent;
    const next=s.times[i+1],cost=Math.ceil((i+1)*540/s.move)-Math.ceil(i*540/s.move);
    if(next!=null){
      const prior=usage(s,j.cursor);
      const plan=schedule(s.cells.slice(i),s.move,at,prior,Math.max(1,Math.min(cost,next-j.cursor)));
      if(plan.error)throw Error(plan.error);
      s.prior=prior;
      s.times=s.times.slice(0,i+1).concat(plan.times.slice(1));
      s.legs=plan.legs.map(l=>({...l,from:i+l.from,to:i+l.to}));
      s.stops=plan.stops.map(x=>({...x,i:i+x.i}));
      s.endAbs=plan.arrival;
    }else s.endAbs=at;
    j.cursor=at;
  }
  return {path,schedule,land,airborne,usage,delay};
})();
if(typeof module!=='undefined')module.exports=GHFlight;
