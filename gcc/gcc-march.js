// Ground movement on the 3-mile map. The route solver handles terrain,
// encumbrance and crossing overhead separately from the chosen pace.
window.GHMarch=(()=>{
  const valid=n=>Number.isFinite(n)&&n>=1&&n<=2?Math.round(n*100)/100:1;
  const extra=n=>Math.round((valid(n)-1)*100);
  // Character field books are already scoped to the campaign and character.
  // Keep the result with each traveller, including when the leader changes.
  function ids(){
    const id=typeof activePcId==='function'?activePcId():(window.GCCSession?.active?.()||ADNDWhere.pc);
    return id?[...new Set([id,...ADNDWhere.company(id)].map(String))]:[];
  }
  const key=id=>ADNDWhere.scoped('gh-field-book',id);
  function book(id){return JSON.parse(GHSave.getItem(key(id))||'{}')}
  function update(id,at,change,reason){
    const b=book(id);
    const fx=window.GHRestEffects,was=fx?.active(b);
    change(b.march??={},b);
    GHSave.setItem(key(id),JSON.stringify(b));
    if(was||fx?.active(b))fx.sync(String(id),b,at,reason);
  }
  const read=id=>book(id).march||{};
  const company=()=>ids().map(read);
  function osric(pace,roll){
    const chance=extra(pace);
    if(!Number.isInteger(roll)||roll<1||roll>100)throw Error('Invalid percentile roll');
    return {chance,roll,exhausted:roll<=chance};
  }
  function minutes(spans,from,to){
    let n=0;
    for(const group of spans||[])for(const part of group||[]){
      if(part.rate>0)n+=Math.max(0,Math.min(to,part.end)-Math.max(from,part.start));
    }
    return n;
  }
  // Use the same night number and three watch periods as GHCamp. A late
  // return isn't a missed night. Only count a known whole night underway.
  function sleepless(b,id,dawn){
    const last=b.sleepless?.[id];
    return last?.night===Math.floor(dawn/1440)-1?last.count:0;
  }
  function nightLimit(s,from,to){
    if(s.flight||s.autoCamp!==false||!Number.isFinite(from)||!Number.isFinite(to))return '';
    for(const id of ids()){
      const b=book(id);
      let count=null;
      for(let dawn=Math.floor((from-480)/1440)*1440+1920;dawn<=to;dawn+=1440){
        count??=sleepless(b,'pc',dawn);
        if(count>=3)return 'A fourth night without sleep is not allowed. Make camp before dawn.';
        count=from<=dawn-720||b.march?.nightStart===dawn-720?count+1:0;
      }
    }
    return '';
  }
  function nightWatch(s,from,to){
    if(s.flight||s.autoCamp!==false)return;
    for(const id of ids())update(id,to,(m,b)=>{
      for(let dawn=Math.floor((from-480)/1440)*1440+1920;dawn-720<to;dawn+=1440){
        const start=Math.max(from,dawn-720),end=Math.min(to,dawn);
        if(end<=start)continue;
        const n=Math.floor(dawn/1440);
        if(start===dawn-720)m.nightStart=start;
        if(end===dawn&&m.nightStart===dawn-720&&b.sleepless?.pc?.night!==n){
          (b.sleepless??={}).pc={night:n,count:sleepless(b,'pc',dawn)+1};
          delete m.nightStart;
        }
      }
    });
  }
  // One concealed group roll per campaign date. Commit it with the first
  // forced movement, then compare with the day's peak only when the day closes.
  const day=t=>Math.floor(t/1440);
  function close(at,group=ids(),j=null){
    if(!Number.isFinite(at))return [];
    const reports=new Map();
    for(const id of group){
      const b=book(id),row=b.march?.today;
      if(window.GHRestEffects?.active(b))GHRestEffects.sync(String(id),b,at);
      if(!row||row.day>=day(at))continue;
      if(!row.roll){update(id,at,m=>{delete m.today});continue}
      const {roll,chance,exhausted}=osric(row.peak,row.roll);
      const report='Forced march · d100 '+roll+' vs '+chance+'% · '+(exhausted?'Exhausted · rest 24 hours':'No exhaustion');
      // A returning PC may now travel under another leader. Resolve only
      // members still carrying this group's original roll and peak.
      for(const member of new Set([id,...(row.group||[])])){
        const other=read(member).today;
        if(other?.day!==row.day||other.roll!==roll||other.peak!==row.peak)continue;
        update(member,(row.day+1)*1440,m=>{
          m.last={...other,exhausted,report,resolvedAt:(row.day+1)*1440};
          delete m.today;
          if(exhausted)m.exhausted=true;
        });
      }
      reports.set(report,(row.day+1)*1440);
    }
    for(const [message,midnight] of reports){
      if(j)j.log.push({type:'road-encounter',day:j.currentDay,date:{...j.currentDate},message});
      if(typeof showToast==='function')showToast(message);
      else if(typeof logl==='function'&&typeof CUR!=='undefined'&&CUR&&group.includes(String(CUR._id)))
        logl('Midnight · '+message,midnight);
    }
    return [...reports.keys()];
  }
  function record(j,to){
    const s=j.sub;
    if(!s||!Number.isFinite(to))return;
    // A flight can cross midnight after a ground march. It adds no exertion.
    if(s.flight){close(to,undefined,j);return}
    let from=s.accounted??s.departure;
    if(!(to>from))return;
    const group=s.marchGroup??=ids();
    nightWatch(s,from,to);
    while(from<to){
      const date=day(from),end=Math.min(to,(date+1)*1440);
      close(from,group,j);
      const elapsed=minutes(s.spans,from,end);
      // A saved route can lag behind its field book after an interrupted save.
      // Never open a new check for a date already resolved.
      const due=elapsed>0?group.filter(id=>{
        const m=read(id);
        return !(m.last?.day>=date||m.today?.day>date);
      }):[];
      if(due.length){
        const previous=due.map(read).map(m=>m.today).find(r=>r?.day===date);
        const peak=Math.max(valid(s.pace),previous?.peak||1);
        const roll=previous?.roll??(peak>1?1+Math.floor(Math.random()*100):null);
        const signature=[s.departure,from,end].join('/');
        for(const id of due)update(id,end,m=>{
          const old=m.today?.day===date?m.today:null;
          if(old?.signature===signature)return;
          m.today={day:date,peak,roll,signature,group,minutes:(old?.minutes||0)+elapsed};
          if(m.exhausted&&s.acceptedDay===date){
            m.pending??={at:from,minutes:0};
            m.pending.minutes+=elapsed;
          }
          delete m.rest;
        });
      }
      from=end;
    }
    s.accounted=to;
    close(to,group,j);
  }
  function rest(from,to,group=ids(),slept=group){
    if(!(to>from))return;
    close(to,group);
    for(const id of group){
      const recovering=read(id).exhausted;
      update(id,to,(m,b)=>{
        if(slept.includes(id)){
          delete m.nightStart;
          if(b.sleepless)delete b.sleepless.pc;
        }
        if(!m.exhausted)return;
        const start=m.rest?.end===from?m.rest.start:from;
        m.rest={start,end:to};
        if(to-start>=1440){
          delete m.exhausted;delete m.rest;
          m.recovered=to;
        }
      });
      if(recovering)window.GHRestEffects?.history(String(id),String(id),'Forced march',
        [{key:'recovery',from,to}]);
    }
  }
  function status(group=ids()){
    const all=group.map(read),t=all.find(m=>m.today)?.today;
    const parts=[];
    const duration=n=>[Math.floor(n/60)?Math.floor(n/60)+'h':'',n%60?n%60+'m':''].filter(Boolean).join(' ')||'0m';
    if(t)parts.push('Today · '+duration(t.minutes)+' underway'+(t.peak>1?' · '+extra(t.peak)+'% exhaustion risk at midnight':''));
    const tired=all.filter(m=>m.exhausted).length;
    const last=all.find(m=>m.last?.roll)?.last;
    if(last)parts.push('Last forced march · d100 '+last.roll+' vs '+extra(last.peak)+'%'+(last.exhausted||tired?'':' · No exhaustion'));
    if(tired)parts.push('Exhausted'+(tired<all.length?' ('+tired+' of '+all.length+')':'')+' · rest a full day or consult the GM');
    else if(last?.exhausted)parts.push('Recovered');
    if(all.some(m=>m.pending))parts.push('Pushed on · GM resolution pending');
    const ruling=all.find(m=>m.ruling)?.ruling;
    if(ruling)parts.push('GM ruling · '+ruling.note);
    return parts.join(' · ');
  }
  function exhausted(group=ids()){return group.some(id=>read(id).exhausted)}
  const warning='The party is exhausted. Rest for a full day, or push on and have the GM resolve effective level or Hit Die loss, possible death at zero, and the 10% death risk for ridden horses or mules unless they walk unencumbered. Push on?';
  function authorize(s,at){
    if(s.flight||!Number.isFinite(at))return true;
    close(at);
    const reason=nightLimit(s,at,s.endAbs);
    if(reason){showToast(reason);return false}
    if(!exhausted()||s.acceptedDay===day(at))return true;
    if(!window.confirm(warning))return false;
    s.acceptedDay=day(at);
    return true;
  }
  function canResolve(){
    return document.body.classList.contains('gh-gm')&&!window.GHKnowledge?.preview&&company().some(m=>m.pending);
  }
  function resolve(){
    if(!canResolve())return;
    const note=window.prompt('Record the GM ruling for continuing while exhausted. Apply any changes on the relevant sheets.');
    if(!note?.trim())return;
    for(const id of ids())update(id,GHTime.latest([id]),m=>{
      if(!m.pending)return;
      m.ruling={...m.pending,note:note.trim()};
      delete m.pending;
    },'GM ruling recorded');
  }
  function current(){return 1}
  function controls(pace,plan){
    const items=Array.from({length:11},(_,i)=>{
      const p=(100+i*10)/100;
      return '<option value="'+p+'" '+(p===pace?'selected':'')+'>'+(i?'Forced · +'+i*10+'%':'Normal pace')+'</option>';
    });
    const peak=Math.max(pace,company().find(m=>m.today?.day===day(plan.startAbs))?.today.peak||1);
    return '<label>March <select data-pace>'+items.join('')+'</select></label>'+
      (peak>1?'<div class="rc-warn">One group roll at midnight · '+extra(peak)+'% risk at the highest pace that day. Exhaustion requires a full day of rest.</div>':'')+
      '<div class="rc-sub">'+rcEsc(status())+'</div>';
  }
  return {canResolve,resolve,valid,extra,current,controls,minutes,nightLimit,nightWatch,osric,record,rest,status,close,authorize,exhausted};
})();
