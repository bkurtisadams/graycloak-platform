// Fixed seeds make the statistical checks repeatable on every release.
// Compare against independent distributions, not the tables under test.
import test from "node:test";
import assert from "node:assert/strict";
import {mulberry32, wilderness as W, underworld as U, delve as D} from "../../../packages/odd-chainmail-rules/index.js";
const N=24000;
function sample(seed,draw){
  const rng=mulberry32(seed), roll=n=>1+Math.floor(rng()*n);
  const counts={};
  for(let i=0;i<N;i++){
    const value=draw(roll,rng);
    counts[value]=(counts[value]??0)+1;
  }
  return counts;
}
function distribution(label,counts,weights){
  const total=Object.values(weights).reduce((s,n)=>s+n,0);
  for(const k of Object.keys(counts)) assert.ok(Object.hasOwn(weights,k),label+" unexpected "+k);
  for(const [k,w] of Object.entries(weights)){
    const p=w/total,expected=N*p;
    const tolerance=6*Math.sqrt(N*p*(1-p));
    const got=counts[k]??0;
    assert.ok(Math.abs(got-expected)<=tolerance,`${label} ${k}: got ${got}, expected ${expected} ± ${tolerance}`);
  }
}
test("M8 · wilderness daily and two-check rest probabilities at every frequency",()=>{
  for(const [terrain,base] of Object.entries({clear:1,city:1,river:2,woods:2,desert:2,mountains:3,swamp:3})){
    for(const shift of [-1,0,1]){
      const q=6-Math.max(1,base+shift);
      for(const tries of [1,2]){
        const counts=sample(8400+base*100+shift*10+tries,roll=>{
          for(let i=0;i<tries;i++) if(W.hasEncounter(terrain,roll(6),shift))return "met";
          return "quiet";
        });
        distribution([terrain,shift,tries].join("/"),counts,{quiet:q**tries,met:6**tries-q**tries});
      }
    }
  }
});
test("M8 · wilderness short columns, regional animals and giant proportions",()=>{
  distribution("city",sample(81,r=>W.wanderingMonster("city",r).type),{men:1,undead:1});
  distribution("desert",sample(82,r=>W.wanderingMonster("desert",r).type),{men:2,flyer:1,giant:1,animals:1,dragon:1});
  distribution("city undead",sample(83,r=>W.wanderingMonster("city",n=>n===4?2:r(n)).kind),
    {Skeletons:1,Zombies:1,Ghouls:1,Wights:1,Wraiths:1,Mummies:1,Spectres:1,Vampires:1});
  distribution("regional woods",sample(84,r=>{
    let first=true;
    return W.wanderingMonster("woods",n=>{if(first){first=false;return 7;}return r(n);},{optionalAnimals:true}).kind;
  }),{Centaurs:1,Unicorns:1,Minotaurs:1,Gorgons:1,Pixies:1,Manticores:1,Dryads:1,Medusae:1});
  distribution("giants",sample(85,r=>W.recordKeyFor("Giants",r)),
    {"giant-hill":6,"giant-fire":1,"giant-stone":1,"giant-frost":1,"giant-cloud":1});
});
test("M8 · patrol frequencies and Fosscraig monster table probabilities",()=>{
  for(let faces=0;faces<=3;faces++){
    distribution("checks "+faces,sample(90+faces,r=>U.wanderingDue(r(6),faces)?"met":"quiet"),{met:faces,quiet:6-faces});
  }
  const levels=[{1:2,2:2,3:1,4:1},{1:1,2:1,3:2,4:1,5:1},{2:1,3:1,4:2,5:1,6:1},{3:1,4:2,5:2,6:1}];
  levels.forEach((weights,i)=>distribution("depth "+(i+1),sample(100+i,(_,rng)=>U.rollDungeonMonster(i+1,rng).table),weights));
});
test("M8 · dungeon quantities and outdoor scaling preserve the expected distribution",()=>{
  const goblins=(mode,r)=>D.dungeonNumber({key:"goblin",depth:1,partySize:4,mode},r);
  distribution("standard 2d4",sample(108,r=>goblins("referee",r)),{2:1,3:2,4:3,5:4,6:3,7:2,8:1});
  distribution("small",sample(109,r=>goblins("small",r)),{1:1,2:1});
  for(const percent of [25,50,100,150]){
    const counts=sample(110,r=>W.scaleOutdoor(W.rollNumberAppearing("2d8",r),percent).n);
    const weights={};
    for(let a=1;a<=8;a++)for(let b=1;b<=8;b++){
      const n=Math.ceil((a+b)*percent/100);
      weights[n]=(weights[n]??0)+1;
    }
    distribution("outdoor "+percent,counts,weights);
  }
});
