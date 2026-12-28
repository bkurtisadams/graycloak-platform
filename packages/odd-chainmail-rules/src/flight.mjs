// Dungeon withdrawal. Decisions and dice are authoritative and replayable.
// Terrain uses local 10-foot squares. Figures use three tactical cells per square.
import { present, active, helpless, distIn, meleeContact, covers } from "./board.mjs";
import { moveInches, reachFor } from "./movement.mjs";
import { MONSTERS } from "./monsters.mjs";
import { EQUIPMENT_BY_KEY } from "./equipment.mjs";
import { followsPast, droppedItemStops, oilDeters } from "./reactions.mjs";

const square=p=>({x:Math.floor(p.x/3),y:Math.floor(p.y/3)});
const same=(a,b)=>a && b && a.x===b.x && a.y===b.y;
const key=p=>p.x+","+p.y;
const taxi=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
const foes=s=>s.figures.filter(f=>f.side==="B" && present(f) && f.placed);
const report=(events,text)=>events.push({type:"pursuit",text});
const speed=group=>Math.min(...group.map(moveInches));
const gap=(group,enemies)=>Math.min(...group.flatMap(f=>enemies.map(m=>distIn(f,m)*10)));
const doorAt=(t,p)=>t.doors.find(d=>same(square(d),p));
const stairAt=(t,p)=>t.stairs.some(d=>same(square(d),p));
const names=group=>group.map(f=>f.name).join(", ");
const canRun=(s,f)=>f && f.placed && f.side==="A" && active(f) && !helpless(f) && !f.charging && f.flightRound!==s.round && !(s.round===0 && s.terrain?.opening?.blocked?.includes(f.id));
function lock(s,f) {
  const snap=s.moveStart?.[s.round+":"+s.step];
  if(snap && !(snap.blocked??=[]).includes(f.id)) snap.blocked.push(f.id);
}
function escape(s,group,events,why,at=null) {
  const t=s.terrain;
  for(const f of group){
    const p=at??square(f);
    f.escapeAt={x:t.ox+p.x,y:t.oy+p.y};
    f.status="withdrew";f.target=null;f.action="hold";f.withdrawing=false;
    lock(s,f);
  }
  report(events,names(group)+" escaped. "+why+" Next rest doubled.");
}
export function checkSeparation(s,events) {
  if(!s.terrain?.route || s.phase!=="fight") return;
  const party=s.figures.filter(f=>f.side==="A" && present(f)), enemies=foes(s);
  if(!enemies.length || !party.length || party.some(f=>!f.placed || helpless(f))) return;
  if(gap(party,enemies)>90) escape(s,party,events,"All pursuers are more than 90 feet away.");
  else if(s.terrain.doors?.some(d=>d.spiked) && !connected(s,party,enemies,false) && connected(s,party,enemies,true))
    escape(s,party,events,"A spiked door cuts off every pursuit route.");
}

// Test both maps so an unrelated spike cannot grant escape. Ordinary doors
// can be reopened. A loop around a spiked door still permits pursuit.
function connected(s,party,enemies,ignoreSpikes) {
  const t=s.terrain, queue=enemies.map(square), seen=new Set(queue.map(key));
  const targets=new Set(party.map(f=>key(square(f))));
  for(const p of queue) {
    if(targets.has(key(p)))return true;
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const next={x:p.x+dx,y:p.y+dy}, k=key(next);
      if(seen.has(k))continue;
      const tile=t.rows[next.y]?.[next.x];
      if(![".","r","+","s","o"].includes(tile))continue;
      const d=doorAt(t,next);
      if((d?.spiked && !ignoreSpikes) || (tile==="o" && !d?.open)) continue;
      seen.add(k);queue.push(next);
    }
  }
  return false;
}
function breaksOff(type,events,rng) {
  const r=followsPast(type,rng);
  report(events,(type==="secret"?"Secret door":type[0].toUpperCase()+type.slice(1))+" · d6 "+r.roll+" · "+(r.follows?"pursuit continues":"pursuit ends"));
  return !r.follows;
}
const occupied=(f,p)=>f.placed && present(f) && [0,1,2].some(i=>[0,1,2].some(j=>covers(f,3*p.x+i,3*p.y+j)));
const item=(f,k)=>f.inv?.items?.find(i=>i.kind==="gear" && i.identified!==false && i.name?.replace(/ ×\d+$/,"")===EQUIPMENT_BY_KEY[k]?.name);
function spend(f,k) {
  const i=item(f,k), n=Number(i.name.match(/ ×(\d+)$/)?.[1]??1);
  if(k==="spikes" && (i.units??12)>1) {i.units=(i.units??12)-1;i.weight=Math.ceil(30*i.units/12);return;}
  if(n===1) f.inv.items.splice(f.inv.items.indexOf(i),1);
  else {i.name=EQUIPMENT_BY_KEY[k].name+(n>2?" ×"+(n-1):"");i.weight-=EQUIPMENT_BY_KEY[k].system.weight;}
}
export function supplies(f){
  return {food:item(f,"rations")?"rations":item(f,"ironration")?"ironration":null,
    treasure:(f.inv?.coins?.gp??0)>0,oil:!!item(f,"oil"),spikes:!!item(f,"spikes")};
}
function distract(f,kind,enemies,events,rng){
  if(kind==="treasure") f.inv.coins.gp--;
  else spend(f,kind==="food"?supplies(f).food:"oil");
  const intel=MONSTERS.find(m=>m.key===enemies[0].monsterKey)?.mind?.intelligence;
  const r=kind==="oil"?oilDeters(intel,rng):droppedItemStops(kind,intel,rng);
  const stop=r.deters??r.stops;
  report(events,f.name+" · "+kind+" · "+(r.roll==null?"no effect":"d100 "+r.roll+" vs "+r.chance+"%")+" · "+(stop?"distracted":"still pursuing"));
  return stop;
}

// Only rejoin the recorded trail on the current or a neighbouring reachable
// square. A closed door, hostile rank or one-way passage cuts off the route.
export function preview(s,group){
  const t=s.terrain,enemies=foes(s),rate=speed(group);
  const info={rate,enemy:Math.max(...enemies.map(moveInches),0),feet:gap(group,enemies),route:[],reason:""};
  const reachable=group.map(f=>reachFor(s,f));
  const exact=t.route.findIndex(p=>group.every(f=>same(square(f),p)));
  const index=exact>=0?exact:t.route.findIndex(p=>group.every((f,i)=>same(square(f),p) ||
    taxi(square(f),p)===1 && reachable[i].has((p.x*3+1)+","+(p.y*3+1))));
  if(index<0) return {...info,reason:"Regroup on the recorded trail or withdraw on the map."};
  const first=t.route[index];
  if(enemies.some(m=>occupied(m,first))) return {...info,reason:"Enemies block the rally point."};
  info.start=first;
  info.stairs=t.stairs?.some(d=>d.dir==="up" && same(square(d),first)) ?? false;
  // Do not circle back into the encounter on a doubled-back trail.
  const visited=new Set([key(first),...group.map(f=>key(square(f)))]);
  for(const p of t.route.slice(index+1,index+1+4*rate)){
    if(visited.has(key(p))){info.reason="The trail doubles back here.";break;}
    visited.add(key(p));
    const d=doorAt(t,p);
    if(d && !d.open || !d && ["+","o"].includes(p.kind)){
      info.reason="Closed door on the trail. Force it on the map.";break;
    }
    if(enemies.some(m=>occupied(m,p))){info.reason="Enemies block the way back.";break;}
    info.route.push(p);
    if(p.stairs) break;
  }
  if(!info.stairs && !info.route.length && !info.reason) info.reason="No earlier trail. Withdraw on the map.";
  return info;
}

function run(s,group,actor,kind,events,rng,stairs){
  if(group.some(f=>f.moved>0 || s.ready?.[f.id]===s.round+":"+s.step)) return "Run before moving or marking ready.";
  if(kind && (!["food","treasure","oil"].includes(kind) || !supplies(actor)[kind])) return "Missing supplies.";
  const info=preview(s,group), enemies=foes(s);
  if(stairs && !info.stairs) return info.stairs===false ? "Regroup at the stairs up." : info.reason;
  if(!stairs && !info.route.length) return info.reason || "Use Escape at stairs.";
  report(events,names(group)+(stairs?" retreat to the stairs":" run back")+" · party "+info.rate+"″ · pursuers "+info.enemy+"″ · "+Math.round(info.feet)+" ft apart.");
  const distracted=kind && distract(actor,kind,enemies,events,rng);
  let prev=info.start,heading=null,dist=info.feet;
  if(stairs && (distracted || breaksOff("stairs",events,rng))){
    if(distracted) actor.escapeDistraction=kind;
    escape(s,group,events,distracted?"Distraction worked at the stairs.":"Pursuit ended at the stairs.",info.start);
    return;
  }
  for(const p of stairs ? [] : info.route){
    const dir=(p.x-prev.x)+","+(p.y-prev.y);
    const checks=[];
    if(heading && dir!==heading) checks.push("corner");
    if(p.kind==="s") checks.push("secret");
    if(p.kind==="+") checks.push("door");
    if(p.stairs) checks.push("stairs");
    if(!distracted && checks.some(type=>breaksOff(type,events,rng))){
      const next=info.route[info.route.indexOf(p)+1];
      const end=next && ["+","s"].includes(p.kind) && [".","r"].includes(next.kind)?next:p;
      escape(s,group,events,"The pursuers broke off.",end);return;
    }
    dist+=10*(info.rate-info.enemy)/info.rate;
    if(!distracted && dist<=0) break;
    if(!distracted && dist>90){escape(s,group,events,"Out of pursuit range.",p);return;}
    heading=dir;prev=p;
  }
  if(distracted){
    actor.escapeDistraction=kind;
    escape(s,group,events,"Distraction worked.",prev);return;
  }
  // A failed breakout costs this move. No new battlefield or fresh HP.
  for(const f of group){
    lock(s,f);f.flightRound=s.round;f.withdrawing=false;f.target=null;f.action="hold";
    (s.ready??={})[f.id]=s.round+":"+s.step;
  }
  report(events,names(group)+" cut off. Movement spent. "+(stairs?"The stairway is still contested.":info.reason||"Pursuit held along the known route."));
}

function secure(s,f,a,events){
  const t=s.terrain,d=t.doors.find(d=>d.x===a.x && d.y===a.y);
  const gap=(x,y)=>Math.max(0,y-x,x-y-2);
  if(!d || d.kind!=="+" || d.spiked || (!d.open && !a.spike) ||
    gap(f.x,d.x)+gap(f.y,d.y)!==1 || s.figures.some(g=>occupied(g,square(d)))) return "Stand beside an empty ordinary doorway.";
  if(a.spike && !supplies(f).spikes) return "No iron spike.";
  if(a.spike){spend(f,"spikes");d.spiked=true;}
  lock(s,f);d.open=false;d.shut=true;
  for(let y=d.y;y<d.y+3;y++) s.walls[y].fill(true,d.x,d.x+3);
  report(events,f.name+(a.spike?" spiked the door shut.":" closed the door."));
}
export function flightAction(s,a,events,rng){
  if(!s.terrain?.route || s.phase!=="fight" || s.step!=="move-A" || !foes(s).length) return "Retreat is available during dungeon movement.";
  const actor=s.figures.find(f=>f.id===a.id);
  if(!canRun(s,actor)) return "Select a mobile party member.";
  if(a.type==="secure-door") return secure(s,actor,a,events);
  if(!Array.isArray(a.ids) || !a.ids.includes(a.id) || new Set(a.ids).size!==a.ids.length) return "Select the fleeing characters.";
  const group=a.ids.map(id=>s.figures.find(f=>f.id===id));
  if(!group.every(f=>canRun(s,f))) return "A member cannot withdraw.";
  if(a.mode==="run" || a.mode==="stairs") return run(s,group,actor,a.drop,events,rng,a.mode==="stairs");
  if(!["start","cancel"].includes(a.mode)) return "Choose a withdrawal mode.";
  for(const f of group) {
    f.withdrawing=a.mode==="start";
    if(f.withdrawing){f.target=null;f.action="hold";}
    else delete f.lastSquare;
  }
  report(events,names(group)+(a.mode==="start"?" withdrawing. Move through a door, around a corner or onto stairs.":" stopped withdrawing."));
}

// A retreating figure rolls once per physical break in the chase, even if
// the player clicks multiple times or steps back and forth across a threshold.
export function tactical(s,events,rng){
  if(!s.terrain?.route || s.step!=="move-A") return;
  const t=s.terrain;
  for(const e of events.filter(e=>e.type==="moved")){
    const f=s.figures.find(f=>f.id===e.id);
    if(!f?.withdrawing || !canRun(s,f) || !foes(s).length) continue;
    lock(s,f);
    let prev=square(e.from);
    for(const cell of e.path??[e.to]){
      const p=square(cell);
      if(same(prev,p))continue;
      const d=doorAt(t,prev), before=f.lastSquare;
      const cross=before && taxi(before,prev)===1 && taxi(prev,p)===1 && !same(before,p);
      const turn=cross && before.x!==p.x && before.y!==p.y;
      const inside=turn?t.rows[before.y+p.y-prev.y]?.[before.x+p.x-prev.x]:null;
      const checks=[];
      if(d?.open && !same(before,p)) checks.push([d.kind==="s"?"secret":"door",prev]);
      if(turn && ![".","r"].includes(inside)) checks.push(["corner",prev]);
      if(stairAt(t,p)) checks.push(["stairs",p]);
      for(const [type,where] of checks){
        const k=type+key(where);
        if((f.passed??=[]).includes(k)) continue;
        f.passed.push(k);
        if(breaksOff(type,events,rng)){escape(s,[f],events,"Lost the pursuit.");break;}
      }
      if(!present(f))break;
      f.lastSquare=prev;prev=p;
    }
    if(present(f) && gap([f],foes(s))>90) escape(s,[f],events,"Out of range.");
  }
}

// A shut door delays pursuit. Monsters can reopen it, but not a spiked door.
export function pursueDoors(s,events){
  if(!s.terrain?.route) return;
  for(const d of s.terrain.doors){
    if(!d.shut || d.open || d.spiked)continue;
    if(foes(s).some(f=>active(f) && !helpless(f) && meleeContact(s,f,{...d,size:3}))){
      d.open=true;d.shut=false;
      for(let y=d.y;y<d.y+3;y++)s.walls[y].fill(false,d.x,d.x+3);
      report(events,"The pursuers open the unspiked door.");
    }
  }
}

function runSelfTests(){
  const f={name:"Scout",id:1,side:"A",hp:5,x:0,y:0,placed:true};
  const s={phase:"fight",round:1,terrain:{route:[],ox:7,oy:3},figures:[f,{side:"B",hp:2,x:27,y:0,placed:true}]};
  const events=[];
  checkSeparation(s,events);
  if(f.escapeAt)throw new Error("Still pursued at 90 feet");
  s.figures[1].x=28;checkSeparation(s,events);
  if(f.escapeAt?.x!==7 || f.status!=="withdrew" || !events.length)throw new Error("Should escape beyond 90 feet");
  console.log("flight.mjs: all self-tests passed (2)");
}
if (typeof process !== "undefined" && process.argv?.[1]) {
  const norm = (p) => decodeURIComponent(p).replace(/\\/g, "/").replace(/^\/(?=[A-Za-z]:)/, "").toLowerCase();
  if (norm(new URL(import.meta.url).pathname) === norm(process.argv[1])) runSelfTests();
}
