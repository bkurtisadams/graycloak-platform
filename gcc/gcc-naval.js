import {embark,deckTurn} from './gcc-deck.js?v=1517bf3a';
// V10. Serializable tactical state lives only inside the unresolved contact.
// All commands operate on a draft. The host commits it with the ship revision.
import {resolveAttackTarget} from './vendor/osric3-rules/combat.js';
import {BattlesystemCombat} from './engine/src/combat.js';

const dirs=[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
const wrap=h=>(h+360)%360;
const diff=(a,b)=>Math.abs((a-b+540)%360-180);
export const xy=({q,r})=>[q+r/2,r*Math.sqrt(3)/2];
export const dist=(a,b)=>Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q+a.r-b.q-b.r));
const angle=(a,b)=>wrap(Math.atan2((b.r-a.r)*Math.sqrt(3),2*(b.q-a.q)+b.r-a.r)*180/Math.PI);
const alive=u=>u.hull>0&&u.crew>0&&!u.taken;
const log=(b,text)=>{b.log.unshift({round:b.round,text});b.log.length=Math.min(80,b.log.length);};
const legal=(ok,message)=>{if(!ok)throw Error(message);};
const die=(rng,n)=>1+Math.floor(rng()*n);
const bearings=['E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW','N','NNE','NE','ENE'];
export const weapons={
  bolt:{label:'Ballista',min:10,max:320,arc:45,crew:2,reload:2},
  stone:{label:'Light catapult',min:150,max:300,arc:30,crew:4,reload:4},
  bow:{label:'Bow volley',min:0,max:180,arc:360,crew:1,reload:1}
};
function unit(name,q,r,heading,hull,crew,kind){
  return {name,q,r,heading,hull,max:hull,crew,full:crew,kind,fire:false,leak:false,mast:false,
    ready:1,ammo:20,linked:false,spent:0,turned:false,acted:false,ramReady:1,priorMove:0};
}
export function create(v,name){
  const c=v.pendingEncounter;
  legal(c&&!v.shipSank&&(!c.phase||c.phase==='battle'),'No battle pending.');
  const river=c.waterType==='river',distance=Math.max(1,Math.min(10,Math.ceil((c.range??300)/30)));
  const galley=/galley|dromond/.test(v.shipId),small=/rowboat|outrigger|sailing_boat/.test(v.shipId);
  const p=unit(name,(-Math.floor(distance/2)||0),0,0,v.hullCurrent,v.crewRequired?v.crewAboard:Math.max(1,10-(v.crewLost||0)),
    galley?'galley':small?'boat':'ship');
  Object.assign(p,{shipId:v.shipId,max:v.hullMax,full:v.crewRequired||p.crew,mast:!!v.brokenMast,leak:!!v.leaking,
    quality:v.quality??'average',rate:globalThis.GCCVoyageMMO?.classes?.[v.shipId]|| (galley?'galley_large':small?'small_boat':'merchant_small'),
    oars:!!v.dailyOar,catapult:galley||['longship','merchantman'].includes(v.shipId)});
  // Group water creatures above the board limit. A population is never a ship count.
  const profile=c.greyhawk?.creature?c.greyhawk.profile:null;
  const members=profile?.number||1;
  const wind=v.lastWeather?.wind||{},n=Math.max(1,Math.min(12,profile?members:c.count||(/squadron/i.test(c.name)?3:1)));
  const b={helm:globalThis.GCCOfficers?.helm(v)??null,water:c.waterType,precipitation:v.lastWeather?.precipitation||{},round:1,units:[p],log:[],river,hex:c.hex||'',startHull:p.hull,startCrew:p.crew,
    startRange:c.range??300,wind:{direction:wind.direction||'N',speed:Number(wind.speed)||0},heroes:[],outcome:null};
  for(let i=0;i<n;i++){
    const r=(i%2?1:-1)*Math.ceil((i%7)/2)||0,q=p.q+distance+Math.max(0,-r)+Math.floor(i/7)*2;
    const shore=/on shore|toll collectors/i.test(c.name),beast=!!profile||(!shore&&!c.vessel&&!c.people&&!/pirate|ship|vessel|barge|raft|fleet/i.test(c.name));
    const foe=unit(c.name.split(' · ')[0]+(n>1?' '+(i+1):''),q,shore?-4:r,180,
      beast?16:shore?1:river?10:16,beast?1:river?8:12,shore?'shore':beast?'beast':'raider');
    Object.assign(foe,{oars:true,rate:'galley_small',catapult:!river&&i%3===1});
    if(profile){
      foe.osricId=profile.id;
      foe.members=Math.floor(members/n)+(i<members%n?1:0);
      if(foe.members>1)foe.name+=' ×'+foe.members;
      if(Number.isInteger(profile.ac))foe.ac=profile.ac;
    }
    b.units.push(foe);
  }
  if(!v.crewRequired)log(b,'Untracked complement · using '+p.crew+' hands for this fight.');
  log(b,(b.startRange>300?'Closed from '+(b.startRange/1760).toFixed(1)+' mi. ':'')+'Action opens at '+dist(p,b.units[1])*30+' yd. '+n+' opposing contact'+(n===1?'':'s')+'.');
  return b;
}
export function speed(b,u){
  if(!alive(u)||u.linked||u.kind==='shore'||u.adriftThrough>=b.round)return 0;
  if(u.kind==='beast')return 4;
  const sea=globalThis.GCCSeafaring;
  const rate=sea.SHIP_HOURLY_MPH[u.rate]||sea.SHIP_HOURLY_MPH.merchant_small;
  const from=bearings.indexOf(b.wind.direction);
  const off=from<0?90:diff(u.heading,from*22.5);
  const factor=b.wind.speed<5||off<22.5?0:off<67.5?.5:off>=135?1.5:1;
  const condition=sea.shipConditionMods({shipId:u.shipId,hullMax:u.max,hullCurrent:u.hull,quality:u.quality,
    crewRequired:u.full,crewAboard:u.crew,brokenMast:false}).multiplier;
  const mph=Math.max(u.oars?rate.oarNorm:0,u.mast?0:factor*rate.sailNorm)*(u.shears===1 ? .5 : 1);
  if(u.shipId==='sloop')return u.crew&&mph?Math.max(1,Math.min(rate.sailMax,Math.round(mph*condition*(u.crew>=10?1:u.crew/10)))):0;
  return mph*condition>0?Math.max(1,Math.round(mph*condition)):0;
}
function free(b,q,r){
  return (!b.river||Math.abs(r)<=3)&&!b.units.some(t=>t.q===q&&t.r===r&&alive(t));
}
// Each hex is 30 yd. Headings fall on half-hex angles, so a helm order
// turns 30 degrees and either bordering hex is legal on a split heading.
export function moves(b){
  const p=b.units[0],steps=[];
  if(b.outcome||p.acted||p.linked)return steps;
  for(let k=0;k<6;k++){
    if(diff(k*60,p.heading)>30)continue;
    const [dq,dr]=dirs[k];
    for(let i=1;i<=speed(b,p)-p.spent;i++){
      const q=p.q+i*dq,r=p.r+i*dr;
      if(!free(b,q,r))break;
      steps.push({q,r,cost:i});
    }
  }
  return steps;
}
export function shot(b,a,t,key){
  const w=weapons[key],yards=dist(a,t)*30;
  const arc=diff(angle(a,t),a.heading);
  let why='';
  if(a.acted||!alive(a)||!alive(t))why='No action available';
  else if(a.linked&&key!=='bow')why='Grappled';
  else if(a.turned)why='Cannot fire after turning';
  else if(key!=='bow' && (a.kind==='boat'||a.kind==='shore'||a.disabled||(key==='stone'&&!a.catapult)))why='Not fitted or damaged';
  else if(key!=='bow' && b.round<a.ready)why='Reloading · '+(a.ready-b.round)+' rounds';
  else if(key!=='bow' && !a.ammo)why='Out of ammunition';
  else if(a.crew<w.crew)why='Too few hands';
  else if(yards<w.min||yards>w.max)why=w.min+'–'+w.max+' yd';
  else if(arc>w.arc/2+.01)why='Outside bow arc';
  const motion=t.priorMove||t.spent;
  const mod=key==='bow'?(yards>120?-5:yards>60?-2:0):
    (key==='bolt'?4:0)+(motion?motion>4?-5:-3:3)+(t.max>=20?4:2)+
    (b.wind.speed>=55?-4:b.wind.speed>=32?-2:b.wind.speed<5?1:0);
  const ac=Number.isInteger(t.ac)?t.ac:key==='stone'?(t.kind==='galley'?5:0):key==='bolt'?10:7;
  const need=resolveAttackTarget({linearThac0:18,armorClass:ac,rollModifier:mod}).requiredRoll;
  return {why,need:Math.min(20,Math.max(2,need))};
}
function harm(t,n,crew=false){
  const field=crew&&t.kind!=='beast'?'crew':'hull';
  t[field]=Math.max(0,t[field]-n);
  if(!t.crew&&t.hull)t.taken=true;
}
function fire(b,a,t,key,rng){
  const {why,need}=shot(b,a,t,key);
  legal(!why,why);
  const roll=die(rng,20);
  a.acted=true;
  if(key!=='bow'){
    a.ready=b.round+(key==='bolt'?6-Math.min(4,a.crew):4);
    a.ammo--;
  }
  let note=a.name+' · '+weapons[key].label+' vs '+t.name+' · '+roll+' vs '+need;
  if(roll<need)return log(b,note+' · miss');
  const hp=key==='stone'||t.kind==='beast',damage=key==='stone'?4:key==='bolt'?die(rng,3):1;
  harm(t,damage,!hp);
  note+=' · −'+damage+(hp?' HP':' crew');
  if(roll===20&&key!=='bow'&&alive(t)&&!['beast','shore'].includes(t.kind)){
    const d=die(rng,20);
    if(d>=16){t.leak=true;note+=' · leaking';}
    else if(d>=14){t.mast=true;note+=' · mast down';}
    else if(d===13){t.fire=true;note+=' · fire';}
    else if(d>=9){t.disabled=true;note+=' · artillery disabled';}
    else {harm(t,1,true);note+=' · one more casualty';}
  }
  log(b,note);
}
function boardingHits(a,t,penalty,rng,mass){
  if(mass){
    const result=BattlesystemCombat.resolveMeleeCombat({thaco:20,ratio:'10:1',arDelta:penalty,
      weapon:{damageDice:'D6'},eligibleFigures:Math.min(6,a.crew/10),numberOfAttacks:1},
      {ac:7,hitDice:10,size:'M'},()=>({total:die(rng,6)+die(rng,6)}));
    // At 10:1 a one-HD sailor represents one point of damage. Keep
    // partial-figure damage as actual hands instead of killing ten at once.
    return result.totalDamage;
  }
  const need=resolveAttackTarget({linearThac0:20,armorClass:7,rollModifier:-penalty}).requiredRoll;
  let lost=0;
  for(let i=0;i<Math.min(10,a.crew);i++)if(die(rng,20)>=need&&die(rng,6)>=3)lost++;
  return lost;
}
function massBattle(b){
  return b.units[0].crew>=20 || b.units.slice(1).reduce((n,t)=>n+(alive(t)?t.crew:0),0)>=20;
}
function board(b,a,t,rng){
  a.acted=true;
  if(a.crew>=3*t.crew||t.crew>=3*a.crew){
    const loser=a.crew<t.crew?a:t;
    loser.taken=true;
    return log(b,loser.name+' surrenders at 3 to 1.');
  }
  const mass=massBattle(b);
  const first=!a.boarded;
  const loss=boardingHits(a,t,first?2:0,rng,mass),back=boardingHits(t,a,first?-2:0,rng,mass);
  harm(t,loss,true);harm(a,back,true);a.boarded=t.boarded=true;
  log(b,(mass?'BATTLESYSTEM':'OSRIC')+' boarding · '+a.name+' loses '+back+' · '+t.name+' loses '+loss);
}
function grapple(b,a,t,rng){
  const d=die(rng,6);
  a.acted=true;
  if(d<=2)a.linked=t.linked=true;
  log(b,a.name+' grapples · d6 '+d+(d<=2?' · secured':' · lines thrown off'));
}
function check(b){
  const p=b.units[0],foes=b.units.slice(1);
  for(const u of b.units)if(!alive(u))u.linked=false;
  p.linked=alive(p)&&foes.some(t=>t.linked);
  if(!p.linked)for(const u of b.units){u.linked=false;u.boarded=false;}
  if(!p.hull)b.outcome='Ship lost';
  else if(!alive(p))b.outcome='Surrendered';
  else if(!foes.some(alive))b.outcome='Won';
  if(b.outcome)log(b,b.outcome+' · engagement ended');
}
function control(b,u){
  const key=u.fire?'fire':u.leak?'leak':u.disabled?'disabled':'';
  legal(key,'No emergency');
  u[key]=false;u.acted=true;
  log(b,u.name+' · '+({fire:'fire extinguished',leak:'leak patched',disabled:'artillery restored'})[key]);
}
function enemy(b,u,p,rng){
  if(u.fire||u.leak)return control(b,u);
  if(u.linked)return board(b,u,p,rng);
  if(u.kind!=='shore'){
    const before=u.heading;
    let steps=Math.min(3,speed(b,u));
    while(steps-->0&&dist(u,p)>1){
      const options=dirs.map(([x,y],i)=>({q:u.q+x,r:u.r+y,heading:i*60}))
        .filter(s=>free(b,s.q,s.r)&&dist(s,p)<dist(u,p)).sort((a,d)=>diff(a.heading,u.heading)-diff(d.heading,u.heading));
      if(!options.length)break;
      Object.assign(u,options[0]);u.spent++;
    }
    u.turned=u.heading!==before;
  }
  if(dist(u,p)===1){
    if(u.kind==='beast'){
      const n=die(rng,6);harm(p,n);log(b,u.name+' strikes · −'+n+' hull');return;
    }
    if(u.kind!=='shore'&&!p.linked)return grapple(b,u,p,rng);
  }
  for(const key of ['stone','bolt','bow']){
    if(u.kind!=='beast'&&!shot(b,u,p,key).why)return fire(b,u,p,key,rng);
  }
}
function endRound(b,rng){
  const p=b.units[0];
  for(const u of b.units.slice(1)){
    if(alive(u))enemy(b,u,p,rng);
    check(b);if(b.outcome)return;
  }
  for(const u of b.units){
    if(alive(u)&&(u.fire||u.leak)){
      const n=(u.fire?die(rng,3):0)+(u.leak?1:0);
      harm(u,n);log(b,u.name+' · ongoing damage −'+n+' hull');
    }
    u.priorMove=u.spent;u.spent=0;u.turned=u.acted=false;
  }
  check(b);
  if(!b.outcome)b.round++;
}
// Tactical abstraction: raider units track hands rather than separate banks.
// Ship our near-side oars before passing. A second hit removes oar propulsion.
function shearNeed(b){
  return resolveAttackTarget({linearThac0:b.helm.thaco,armorClass:8,rollModifier:b.helm.bonus}).requiredRoll;
}
function shear(b,t,rng){
  const need=shearNeed(b),roll=die(rng,20);
  log(b,b.helm.name+' · Shear d20 '+roll+' vs '+need+' (Piloting +'+b.helm.bonus+')');
  if(roll<need)return;
  const losses=Math.ceil(t.crew/4);
  harm(t,losses,true);
  t.shears=(t.shears||0)+1;
  t.adriftThrough=b.round+2;
  if(t.shears>=2)t.oars=false;
  log(b,'Oars sheared · −'+losses+' hands · immobilized 3 rounds, then '+(t.oars?'half speed':'sail only'));
  if(roll===20){t.disabled=true;log(b,'Critical · enemy weapon disabled');}
}
export function orders(b,t){
  const p=b.units[0];
  if(!t||!alive(t)||b.outcome)return [];
  const near=dist(p,t)===1,canLink=!['beast','shore'].includes(t.kind);
  const list=Object.entries(weapons).map(([key,w])=>{
    const {why,need}=shot(b,p,t,key);
    return {key,label:w.label,why,detail:why||'d20 ≥ '+need};
  });
  const add=(key,label,ok,detail)=>list.push({key,label,detail,why:(!ok||p.acted)?'Unavailable':''});
  if(t.linked){
    if(!massBattle(b))list.push({key:'deck',label:'Fight on deck',detail:'Individual tokens',why:''});
    add('board','Quick boarding',true,massBattle(b)?'BATTLESYSTEM':'OSRIC');
    add('cut','Cut lines',true,'25%');
  }else if(!p.linked&&canLink){
    if(b.helm&&t.oars)add('shear','Shear oars',near&&speed(b,p)>0,'Adjacent · d20 ≥ '+shearNeed(b)+' · Pilot +'+b.helm.bonus);
    add('grapple','Grapple',near,'Adjacent · 2 in 6');
    if(p.kind==='galley')add('ram','Ram',near&&p.spent>=speed(b,p)&&p.spent>0&&b.round>=p.ramReady&&
      diff(angle(p,t),p.heading)<=30&&Math.abs(diff(t.heading,p.heading)-90)<=30,'Full speed · abeam');
  }
  if(p.fire||p.leak||p.disabled)add('control','Damage control',true,p.fire?'Douse fire':p.leak?'Patch leak':'Repair weapon');
  add('escape','Disengage',!p.linked&&speed(b,p)>0,'Evasion check');
  return list;
}
export function step(state,cmd,rng=Math.random){
  legal(!state.outcome,'Battle already ended');
  const b=structuredClone(state),p=b.units[0],t=b.units[cmd.target],k=cmd.key;
  if(b.deck||k==='deck'){
    if(b.deck)deckTurn(b,cmd,rng);
    else {
      legal(!massBattle(b)&&Number.isInteger(cmd.target),'Use BATTLESYSTEM for large actions.');
      embark(b,cmd.target,rng);
    }
    if(!b.deck)check(b);
    return b;
  }
  if(k==='move'){
    const tile=moves(b).find(s=>s.q===cmd.q&&s.r===cmd.r);
    legal(tile,'Illegal course');
    p.q=tile.q;p.r=tile.r;p.spent+=tile.cost;
    log(b,p.name+' advances '+tile.cost*30+' yd.');
  }else if(k==='port'||k==='starboard'){
    legal(!p.linked&&!p.turned&&!p.acted,'Cannot turn');
    p.heading=wrap(p.heading+(k==='port'?-30:30));p.turned=true;
    log(b,'Helm '+k+' · '+p.heading+'° from east');
  }else if(k==='end')endRound(b,rng);
  else if(k==='surrender')b.outcome='Surrendered';
  else if(k==='hero'){
    const hero=b.heroes.find(h=>h.id===cmd.id);
    legal(hero&&hero.hp!==0&&hero.used!==b.round&&alive(t)&&t!==p,'Choose an available hero and target');
    if(cmd.mode==='aid'){
      legal(p.fire||p.leak||p.disabled,'No emergency');
      const acted=p.acted;control(b,p);p.acted=acted;
      log(b,hero.name+' led damage control.');
    }else{
      legal(cmd.mode==='shoot'&&dist(p,t)<=6,'Bow range is 180 yd');
      const roll=die(rng,20),need=resolveAttackTarget({linearThac0:hero.thaco,armorClass:7}).requiredRoll;
      if(roll>=need)harm(t,1,true);
      log(b,hero.name+' · bow '+roll+' vs '+need+(roll>=need?' · hit':' · miss'));
    }
    hero.used=b.round;
  }else{
    legal(t&&p!==t&&orders(b,t).some(o=>o.key===k&&!o.why),'Order unavailable');
    if(weapons[k])fire(b,p,t,k,rng);
    else if(k==='shear')shear(b,t,rng);
    else if(k==='grapple')grapple(b,p,t,rng);
    else if(k==='board')board(b,p,t,rng);
    else if(k==='control')control(b,p);
    else if(k==='cut'){
      const d=die(rng,100);
      if(d<=25)p.linked=t.linked=false;
      log(b,'Cut lines · '+d+' vs 25%'+(d<=25?' · free':' · still grappled'));
    }else if(k==='ram'){
      const d=die(rng,20);p.ramReady=b.round+10;
      if(d>=10){
        const n=Math.ceil(t.max*die(rng,6)/10);
        harm(t,n);harm(t,Math.ceil(t.crew*.2),true);
        if(die(rng,4)===1)t.leak=true;
        log(b,'Ram · '+d+' vs 10 · −'+n+' hull');
      }else log(b,'Ram · '+d+' vs 10 · miss');
    }else if(k==='escape'){
      const ev=globalThis.GCCSeafaring.createRules(rng).rollEvasion(b.water,{wind:b.wind,precipitation:b.precipitation},
        {hullCurrent:p.hull,hullMax:p.max},b.units.slice(1).some(u=>alive(u)&&dist(u,p)<=2)?20:0);
      if(ev.success)b.outcome='Escaped';
      log(b,'Evasion · '+ev.roll+' vs '+ev.chance+'%');
    }
    p.acted=true;
  }
  if(k!=='end'&&!b.outcome)check(b);
  return b;
}
export function result(b){
  legal(b.outcome,'Battle still active');
  const p=b.units[0];
  return {captives:b.units.slice(1).filter(u=>u.taken&&u.hull).reduce((n,u)=>n+u.crew,0),outcome:b.outcome,damage:b.startHull-p.hull,losses:b.startCrew-p.crew,
    mast:p.mast,leak:p.leak,rounds:b.round,prizes:b.units.slice(1).filter(u=>u.taken&&u.hull&&u.kind!=='shore').map(u=>u.name)};
}
