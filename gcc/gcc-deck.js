// Individual boarding. Positions are 5-foot squares. Uses the naval draft,
// so no independent saves, timers, or character-sheet writes occur here.
import {resolveAttackTarget} from './vendor/osric3-rules/combat.js';
const roll=(rng,n)=>1+Math.floor(rng()*n);
const requireRule=(ok,msg)=>{if(!ok)throw Error(msg);};
const log=(b,text)=>{
  b.log.unshift({round:b.round,text:'D'+b.deck.round+' · '+text});
  if(b.log.length>80)b.log.pop();
};
const distance=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
const active=d=>d.tokens.filter(t=>t.hp>0);
const here=(d,x,y)=>d.tokens.find(t=>t.hp>0&&t.x===x&&t.y===y);
const engaged=(d,a)=>active(d).some(t=>t.side!==a.side&&distance(a,t)===1);
const dirs=[[1,0],[-1,0],[0,1],[0,-1]];
export function terrain(x,y){
  if(x<0||x>14||y<0||y>8)return 'water';
  if(x===7)return [1,4,7].includes(y)?'plank':'water';
  if((y===0||y===8)&&[0,6,8,14].includes(x))return 'water';
  if([3,11].includes(x)&&y===4)return 'mast';
  if([2,12].includes(x)&&[2,6].includes(y))return 'cargo';
  return 'deck';
}
const walk=(x,y)=>['deck','plank'].includes(terrain(x,y));
// Shortest paths include intermediate squares for automated pursuit.
function paths(d,a,limit){
  const seen=new Set([a.y*15+a.x]),queue=[{x:a.x,y:a.y,cost:0}];
  for(const s of queue){
    if(s.cost>=limit)continue;
    for(const [dx,dy] of dirs){
      const x=s.x+dx,y=s.y+dy,k=y*15+x;
      if(seen.has(k)||!walk(x,y)||here(d,x,y))continue;
      seen.add(k);queue.push({x,y,cost:s.cost+1,prev:s});
    }
  }
  return queue;
}
export function tiles(d,a){
  if(!a||a.hp<=0||a.done||a.moved||engaged(d,a))return [];
  return paths(d,a,4).slice(1).map(({x,y,cost})=>({x,y,cost}));
}
export function strikeType(d,a,t){
  if(!a||!t||a.side===t.side||a.hp<=0||t.hp<=0||a.done)return '';
  if(distance(a,t)===1)return 'Melee';
  if(!a.hero||a.moved||engaged(d,a)||Math.hypot(a.x-t.x,a.y-t.y)>12)return '';
  const steps=2*Math.max(Math.abs(t.x-a.x),Math.abs(t.y-a.y));
  for(let i=1;i<steps;i++){
    const x=Math.round(a.x+(t.x-a.x)*i/steps),y=Math.round(a.y+(t.y-a.y)*i/steps);
    const u=here(d,x,y);
    if((u&&u!==a&&u!==t)||['mast','cargo'].includes(terrain(x,y)))return '';
  }
  return 'Bow';
}
function move(d,a,s){
  if((a.side===0&&s.x>=8&&a.x<8)||(a.side===1&&s.x<=6&&a.x>6))a.crossed=d.round;
  a.x=s.x;a.y=s.y;a.moved=true;
}
function strike(b,a,t,kind,rng){
  const d=b.deck;
  const modifier=(a.crossed===d.round?-2:0)+(t.crossed===d.round?2:0)-(t.guard?2:0);
  const need=resolveAttackTarget({linearThac0:a.thaco,armorClass:t.ac,rollModifier:modifier}).requiredRoll;
  const n=roll(rng,20),hit=n>=need;
  const damage=hit?roll(rng,kind==='Bow'?6:a.die):0;
  t.hp=Math.max(0,t.hp-damage);a.done=true;
  log(b,a.name+' → '+t.name+' · '+kind+' '+n+' vs '+need+(hit?' · −'+damage+' HP'+(!t.hp?' · down':''):' · miss'));
  if(t.hero)b.heroes.find(h=>h.id===t.hero).hp=t.hp;
  else if(!t.hp)b.units[t.side?d.target:0].crew--;
}
function settle(b){
  const d=b.deck,p=b.units[0],t=b.units[d.target];
  if(!p.crew||t.crew>=3*p.crew)p.taken=true;
  else if(!t.crew||p.crew>=3*t.crew)t.taken=true;
  else return false;
  log(b,(p.taken?p:t).name+' '+((p.taken?p:t).crew?'surrenders.':'has no crew left.'));
  p.linked=t.linked=false;p.acted=true;
  for(const h of b.heroes)h.used=b.round;
  delete b.deck;
  return true;
}
function auto(b,side,rng){
  const d=b.deck;
  for(const a of active(d).filter(u=>u.side===side&&!u.done)){
    const enemies=()=>active(d).filter(t=>t.side!==side);
    const adjacent=s=>enemies().find(t=>distance(s,t)===1);
    if(!adjacent(a)&&!a.moved){
      const path=paths(d,a,140);
      let goal=path.find(adjacent);
      if(!goal)goal=path.reduce((best,s)=>Math.min(...enemies().map(t=>distance(s,t)))<
        Math.min(...enemies().map(t=>distance(best,t)))?s:best);
      while(goal.cost>4)goal=goal.prev;
      if(goal.cost)move(d,a,goal);
    }
    const t=adjacent(a);
    if(t){
      strike(b,a,t,'Melee',rng);
      if(settle(b))return;
    }else{a.guard=true;a.done=true;}
  }
}
function initiative(b,rng){
  const d=b.deck;
  d.ours=roll(rng,6);d.theirs=roll(rng,6);
  d.enemyFirst=d.theirs<d.ours;
  for(const a of active(d)){
    a.moved=false;a.done=!!(a.hero&&d.round===1&&b.heroes.find(h=>h.id===a.hero).used===b.round);
    if(a.side)a.guard=false;
  }
  log(b,'Initiative '+d.ours+' / '+d.theirs+' · '+(d.enemyFirst?'enemy':'your side')+' first');
  if(d.enemyFirst)auto(b,1,rng);
  for(const a of d.tokens)if(!a.side)a.guard=false;
}
export function embark(b,target,rng){
  const p=b.units[0],t=b.units[target];
  requireRule(!b.deck&&p.linked&&t?.linked&&target>0&&p.crew<20&&t.crew<20,'Requires a small grappled vessel.');
  b.deckStarted=true;
  const d=b.deck={round:1,target,tokens:[]};
  for(const side of [0,1]){
    const places=[];
    for(let col=6;col>=0;col--)for(const y of [4,1,7,3,5,2,6,0,8]){
      const x=side?14-col:col;
      if(walk(x,y))places.push({x,y});
    }
    const add=stats=>{
      requireRule(places.length,'Too many combatants for this deck.');
      d.tokens.push({id:d.tokens.length,side,...places.shift(),...stats,max:stats.hp});
    };
    if(!side)for(const h of b.heroes){
      if(h.hp===0)continue;
      h.hp??=8;h.startHp??=h.hp;
      add({name:h.name,hero:h.id,hp:h.hp,ac:h.ac??7,thaco:h.thaco,die:h.die??8});
    }
    for(let i=1;i<=(side?t:p).crew;i++)
      add({name:(side?'Boarder ':'Hand ')+i,hp:5,ac:7,thaco:20,die:6});
  }
  if(!settle(b))initiative(b,rng);
}
export function deckTurn(b,cmd,rng){
  const d=b.deck;
  if(cmd.key==='deckYield'){
    b.units[0].taken=true;log(b,'Your crew surrenders.');delete b.deck;return;
  }
  if(cmd.key==='deckEnd'){
    auto(b,0,rng);
    if(b.deck&&!d.enemyFirst)auto(b,1,rng);
    if(b.deck){d.round++;initiative(b,rng);}
    return;
  }
  const a=d.tokens[cmd.actor];
  requireRule(a&&a.hp>0&&!a.side&&!a.done,'Choose a ready ally.');
  if(cmd.key==='deckMove'){
    const s=tiles(d,a).find(s=>s.x===cmd.x&&s.y===cmd.y);
    requireRule(s,'Cannot move there.');move(d,a,s);
  }else if(cmd.key==='deckStrike'){
    const t=d.tokens[cmd.victim],kind=strikeType(d,a,t);
    requireRule(kind,'No clear attack.');strike(b,a,t,kind,rng);settle(b);
  }else if(cmd.key==='deckGuard'){
    a.guard=a.done=true;log(b,a.name+' guards.');
  }else throw Error('Finish the deck action first.');
}
