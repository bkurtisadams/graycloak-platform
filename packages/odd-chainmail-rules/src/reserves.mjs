// Westmark deployment rulings. Only the server supplies the roster and entry cells.
// Keep ordinary ranks as one template, never pre-roll a board full of unused figures.
import {present, occupant, isWall} from "./board.mjs";
import {openFight} from "./fight-start.mjs";
import {MONSTERS} from "./monsters.mjs";

export const FRONT=24;
export function muster(state,total){
  const line=state.figures.filter(f=>f.side==="B");
  if(!line.length || !Number.isSafeInteger(total) || total<line.length || (total===line.length && total<20)) return;
  const first=line[0], key=first.monsterKey;
  if(!key && !state.waitingRanks?.length) return;
  const wave=Math.min(8,line.length);
  state.force={total,reserve:total-line.length,wave,arrivals:0,stoodDown:0,massRounds:0};
  if(!state.force.reserve) return;
  const cells=line.map(({x,y,facing})=>({x,y,facing}));
  if(state.outdoors){
    const size=first.size??1;
    cells.length=0;
    for(let x=state.width-1-size;x>=Math.ceil(state.width/2);x-=size)
      for(let y=1;y+size<state.height;y+=size) cells.push({x,y,facing:4});
  }
  state.entry={cells,size:first.size??1,key:key??null,heads:first.heads??null};
}

export function standDown(state,events,reason){
  const force=state.force;
  if(!force?.reserve) return;
  force.stoodDown=force.reserve;
  force.reserve=0;
  events.push({type:"reinforcements",round:state.round,count:0,left:0,reason,withdrawn:force.stoodDown});
}

export function reinforce(state,rng,events){
  const force=state.force;
  if(!force?.reserve || state.round<2 || !state.figures.some(f=>f.side==="A"&&present(f))) return;
  const {cells,size,key,heads}=state.entry;
  const living=state.figures.filter(f=>f.side==="B"&&present(f)).length;
  const limit=Math.min(force.wave,force.reserve,FRONT-living);
  if(limit<=0) return;
  const fits=({x,y})=>{
    for(let i=x;i<x+size;i++) for(let j=y;j<y+size;j++)
      if(isWall(state,i,j)||occupant(state,i,j)) return false;
    return true;
  };
  const m=MONSTERS.find(m=>m.key===key), figures=[];
  for(const cell of cells){
    if(figures.length===limit) break;
    if(!fits(cell)) continue;
    const ordinal=force.total-force.reserve+1;
    const base=m ? {kind:"monster",monsterKey:key,ac:m.ac,size,stance:"attack",
      name:heads?heads+"-headed Hydra "+ordinal:m.name+" "+ordinal,
      ...(heads?{heads,hpSet:true,hp:heads*6,maxHp:heads*6}:{})} : state.waitingRanks?.shift();
    if(!base) break;
    const f={...base,...cell,id:state.nextId++,placed:true,side:"B"};
    const wound=state.reserveWounds?.shift();
    if(wound?.hp>0 && wound.key===(key??f.cls)){
      Object.assign(f,{hpSet:true,hp:wound.hp,maxHp:wound.maxHp??wound.hp});
      if(f.hostileCaster && wound.slotsLeft && wound.remembered)
        Object.assign(f,{startingSlots:wound.slotsLeft,remembered:wound.remembered});
    }
    state.control[f.id]="game";
    state.figures.push(f);
    figures.push(f);
    force.reserve--;
  }
  if(!figures.length){
    // A sealed entrance cannot prolong combat indefinitely. No kills or XP.
    if(!living) standDown(state,events,"blocked");
    return;
  }
  // Seed this detachment from the replay stream. Never reset the main board.
  openFight({figures,chests:[]},Math.floor(rng()*4294967296));
  force.arrivals+=figures.length;
  events.push({type:"reinforcements",round:state.round,count:figures.length,left:force.reserve});
}

function runSelfTests(){
  const check=(v,msg)=>{if(!v) throw Error(msg);};
  const foe={id:2,kind:"monster",monsterKey:"goblin",side:"B",placed:true,x:3,y:1,hp:0,facing:4};
  const pc={id:1,side:"A",placed:true,x:1,y:1,hp:3};
  const board=()=>({figures:[pc,foe],walls:Array.from({length:4},()=>Array(5).fill(false)),
    width:5,height:4,control:{},nextId:3,round:1});
  const st=board(),events=[];
  muster(st,3);
  reinforce(st,()=>0.4,events);
  check(st.force.reserve===2 && events.length===0,"no opening reinforcements");
  st.round++;
  st.reserveWounds=[{key:"goblin",hp:1,maxHp:4}];
  reinforce(st,()=>0.4,events);
  check(st.force.reserve===1 && st.control[3]==="game" && st.figures[2].maxHp===4,"saved defender");
  st.round++;
  reinforce(st,()=>0.4,events);
  check(st.force.reserve===1 && st.figures.length===3,"occupied entrance");
  st.figures[2].hp=0;
  st.walls[1][3]=true;
  st.round++;
  reinforce(st,()=>0.4,events);
  check(st.force.stoodDown===1 && st.force.reserve===0 && events.at(-1).reason==="blocked","blocked entry");
  console.log("reserves.mjs — all self-tests passed (4 assertions).");
}

if (typeof process !== "undefined" && process.argv?.[1]) {
  const norm = (p) => decodeURIComponent(p).replace(/\\/g, "/").replace(/^\/(?=[A-Za-z]:)/, "").toLowerCase();
  if (norm(new URL(import.meta.url).pathname) === norm(process.argv[1])) runSelfTests();
}
