// Both outdoor views read the same absolute Greyhawk minute and regional seed.
(()=>{
  const map=!!document.getElementById('map-wrap'),parent=map?document.body:document.getElementById('vp');
  if(!parent)return;
  const sky=document.createElement('button'),panel=document.createElement('section');
  sky.id='gh-sky';sky.type='button';sky.hidden=true;sky.title='Weather and calendar';
  sky.setAttribute('aria-expanded','false');
  panel.id='gh-forecast';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Weather and calendar');
  panel.innerHTML='<header><span>⠿ Weather</span><button aria-label="Close weather">×</button></header><small></small><dl></dl><details><summary>Recent observations</summary><div></div></details><article></article>';
  parent.append(sky);document.body.append(panel);
  if(!map){
    const hud=parent.querySelector(".hudtop");
    if(hud)new ResizeObserver(()=>{sky.style.top=(hud.offsetHeight?hud.offsetHeight+22:12)+"px"}).observe(hud);
  }
  const title=panel.querySelector('header'),gmArea=panel.querySelector('article');
  const {months,events}=GHWeatherTables;
  const clock=GHTime.format;
  function date(at){
    const year=Math.floor(at/524160);
    let day=Math.floor(at/1440)-year*364,monthIdx=0;
    while(day>=months[monthIdx].days)day-=months[monthIdx++].days;
    return {year,monthIdx,day:day+1};
  }
  function context(){
    if(map){
      const at=GHWild.currentClock()??ghAbsOf({year:569,monthIdx:15,day:11},state.timeOfDay||'morning');
      return {at,c:GHClimate.at(partySub()),gm:document.body.classList.contains('gh-gm')&&!window.GHKnowledge?.preview&&!window.GCCFog?.isPreview(),id:activePcId()||'gm'};
    }
    if(!CUR||!parent.offsetWidth||!(SC==='road'||SCENES[SC]?.settlement))return;
    const p=SC==='road'?window.ROAD?.P:null;
    const at=absMin(getClock(CUR));
    const c=p?.climate||GHClimate.resolve({col:p?.hex?.col??54,row:p?.hex?.row??49,terrain:p?.terrain||'plains',site:SCENES[SC]?.name});
    return {at,c,gm:false,id:CUR._id};
  }
  const sample=(c,at)=>GHLandWeather.getForDay({...c,campaign:ADNDWhere.camp(),minute:at,date:date(at)});
  const names={'fog-heavy':'Heavy fog','fog-light':'Light fog','rainstorm-light':'Light rain','rainstorm-heavy':'Heavy rain'};
  const label=t=>names[t]||t.replaceAll('-',' ').replace(/^./,x=>x.toUpperCase());
  const condition=w=>label(w.active?.type||w.sky);
  const rate=(w,m)=>GHLandWeather.pace(w.active?.movement,m);
  const speed=n=>({0:'Stopped',1:'Normal',0.125:'⅛ speed',0.25:'¼ speed',0.5:'½ speed',0.75:'¾ speed'})[n];
  const sign=t=>/snow|blizzard|sleet/i.test(t)?'❄':/rain|storm|drizzle/i.test(t)?'☂':/fog|mist/i.test(t)?'≋':t==='Clear'?'☀':'☁';
  let previous,stamp,formKey,drag;
  function close(){panel.hidden=true;sky.setAttribute('aria-expanded','false')}
  function place(x,y){
    panel.style.left=Math.max(0,Math.min(x,innerWidth-panel.offsetWidth))+'px';
    panel.style.top=Math.max(0,Math.min(y,innerHeight-panel.offsetHeight))+'px';
  }
  title.onpointerdown=e=>{
    if(e.target.closest('button'))return;
    drag=[e.clientX-panel.offsetLeft,e.clientY-panel.offsetTop];title.setPointerCapture(e.pointerId);
  };
  title.onpointermove=e=>{if(drag)place(e.clientX-drag[0],e.clientY-drag[1])};
  title.onlostpointercapture=()=>drag=null;
  title.querySelector('button').onclick=close;
  window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){close();sky.focus()}},true);
  window.addEventListener('resize',()=>{if(!panel.hidden)place(panel.offsetLeft,panel.offsetTop)});
  sky.onclick=()=>{
    if(!panel.hidden)return close();
    panel.hidden=false;sky.setAttribute('aria-expanded','true');refresh(true);
    place(sky.getBoundingClientRect().left,sky.getBoundingClientRect().bottom+5);
  };
  function announce(x,text){
    if(!map){logl(ESC(text));return}
    if(window.GHPartyHUD?.inParty?.()){GHPartyHUD.recordTravel(text);return}
    const key='gcc-feed-'+x.id;
    try{
      const feed=JSON.parse(localStorage.getItem(key)||'{}');
      feed.log=[...(feed.log||[]),'<div>'+rcEsc(text)+'</div>'].slice(-200);
      localStorage.setItem(key,JSON.stringify(feed));
    }catch(e){console.warn('Weather note',e)}
  }
  function controls(x,w,temp){
    const {c,gm,at}=x,key=GHLandWeather.overrideKey(ADNDWhere.camp(),c.region);
    if(!gm){gmArea.replaceChildren();formKey=null;return}
    if(formKey!==key){
      formKey=key;
      const opts=values=>values.map(t=>'<option value="'+t+'">'+label(t)+'</option>').join('');
      gmArea.innerHTML='<details><summary>GM · Regional weather</summary><small>Local campaign override on this browser. Set before departing.</small><form>'+
        '<label>Conditions<select name="kind">'+opts(['Clear','Cloudy',...Object.keys(events).filter(t=>events[t].diceRange&&t!=='special')])+'</select></label>'+
        '<label>Temperature °F<input required name="temp" type="number" min="-100" max="160"></label>'+
        '<label>Hours<input required name="hours" type="number" min="1" max="168" value="4"></label>'+
        '<label>Wind mph<input required name="wind" type="number" min="0" max="200"></label>'+
        '<label>From<select name="dir">'+opts(['N','NE','E','SE','S','SW','W','NW'])+'</select></label>'+
        '<button type="submit">Apply</button><button type="button">Automatic</button><output></output></form><b>Next 24 hours</b><div></div></details>';
      const f=gmArea.querySelector('form'),a=f.elements;
      a.temp.value=temp;a.wind.value=w.wind.speed;a.dir.value=w.wind.direction;
      a.kind.value=w.active?.type||w.sky;if(!a.kind.value)a.kind.value='Cloudy';
      function set(auto){
        const now=context();
        if(!now?.gm||now.c.region!==c.region)return;
        if(journeyBusy()){f.querySelector('output').textContent='Finish or halt the journey first.';return}
        try{
          if(auto)localStorage.removeItem(key);
          else localStorage.setItem(key,JSON.stringify({start:now.at,end:now.at+60*Number(a.hours.value),type:a.kind.value,temp:+a.temp.value,speed:+a.wind.value,direction:a.dir.value}));
        }catch{f.querySelector('output').textContent='Unable to save weather.';return}
        f.querySelector('output').textContent=auto?'Automatic weather restored.':'Override applied.';
        refresh(true);if(subhexDest)drawSubhexDest();renderTravelPrompt();
      }
      f.onsubmit=e=>{e.preventDefault();set(false)};f.querySelector('[type=button]').onclick=()=>set(true);
    }
    gmArea.querySelector('details>div').replaceChildren(...[6,12,18,24].map(h=>{
      const time=at+h*60,v=sample(c,time),row=document.createElement('div');
      row.textContent='+'+h+'h · '+clock(time)+' · '+condition(v)+' · '+v.wind.speed+' mph';return row;
    }));
  }
  function refresh(force=false){
    const x=context();
    if(!x){sky.hidden=true;close();stamp=null;previous=null;return}
    const {c,at,gm,id}=x,day=date(at),m=months[day.monthIdx],riding=map&&!!window.GHTravel?.current()?.name;
    const key=JSON.stringify([c,at,gm,id,riding,GHLandWeather.override(ADNDWhere.camp(),c.region)]);
    if(!force&&stamp===key)return;
    const w=sample(c,at),t=condition(w),{high,low}=w.temperature;
    const temp=w.fixed??Math.round(low+(high-low)*(1+Math.cos((at%1440-900)*Math.PI/720))/2);
    const wind=w.wind.direction+' '+w.wind.speed+' mph',vision=w.active?.vision&&w.active.vision!=='Normal'?w.active.vision:w.radius?'3 mi':'Limited';
    const when=m.name+' '+day.day+', '+day.year+' CY · '+clock(at),pace=rate(w,riding);
    const effect=pace===1?'':(riding?'Riding ':'Walking ')+speed(pace);
    const minute=value=>{
      const [h,n,part]=value.split(/[: ]/);
      return (Number(h)%12+(part==='PM'?12:0))*60+Number(n);
    };
    const night=at%1440<minute(m.sunrise)||at%1440>=minute(m.sunset);
    const line=(night&&t==='Clear'?'☾':sign(t))+' '+t+' · '+(w.fixed==null?'~':'')+temp+'°F';
    if(map&&document.getElementById('map-clock'))document.getElementById('map-clock').textContent=when;
    sky.replaceChildren(...[map?when:null,line,wind+' · Visibility '+vision,effect].filter(Boolean).map((v,i)=>{
      const el=document.createElement(v===line?'b':'small');el.textContent=v;return el;
    }));
    sky.hidden=false;stamp=key;
    const change=[t,w.radius,rate(w,false),rate(w,true),w.wind.speed>=40].join('/');
    if(previous?.id===id&&previous.change!==change&&at>=previous.at){
      announce(x,clock(at)+' — '+c.region+' · '+t+' · '+wind+' · '+(effect||'Normal movement'));
    }
    previous={id,at,change};
    if(panel.hidden)return;
    title.firstChild.textContent='⠿ '+c.region;
    panel.querySelector('small').textContent=when+(w.fixed!=null?' · GM weather':'');
    const rows=[['Conditions',t],['Sky',w.sky],[w.fixed==null?'Estimated temperature':'Temperature',temp+'°F'],['Daily high / low',high+'° / '+low+'°F'],['Wind',wind],['Wind chill',GHLandWeather.windChill(temp,w.wind.speed)+'°F'],['Visibility',vision],['Walking',speed(rate(w,false))],['Riding',speed(rate(w,true))],['Tracking',w.active?.tracking||'Normal'],['Sunrise / sunset',m.sunrise+' / '+m.sunset]];
    panel.querySelector('dl').replaceChildren(...rows.flatMap(pair=>pair.map((v,i)=>{const el=document.createElement(i?'dd':'dt');el.textContent=v;return el})));
    let history=[];
    try{history=JSON.parse(localStorage.getItem(ADNDWhere.scoped('gh-weather-observed',id)))?.rows||[]}catch{}
    panel.querySelector('details div').replaceChildren(...(history.length?history.slice(0,7):['No travel observations yet.']).map(v=>{const el=document.createElement('p');el.textContent=v;return el}));
    controls(x,w,temp);
  }
  function sync(){try{refresh()}catch(e){console.warn('Outdoor weather',e)}}
  window.addEventListener('gh-journey',sync);
  window.addEventListener('load',sync);
  setInterval(sync,900);
})();
