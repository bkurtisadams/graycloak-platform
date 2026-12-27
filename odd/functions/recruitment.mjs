// A single weekly board per inn, shared by all parties on the campaign clock.
// Store the actual character so the hire has exactly the advertised HP and kit.
const names=["Alda","Wulf","Edric","Maud","Hale","Tilda","Oswin","Hugh","Ida","Garin","Bess","Ralph","Odo","Elin","Giles","Mara"];
const histories={
  fighter:["A caravan guard who lost a shield on the north road.","A discharged watchman saving for a plot of land.","A ferryman who once held a ford against raiders."],
  cleric:["A shrine keeper seeking the graves of the missing.","A pilgrim who carries a list of ruined chapels.","A lay brother hunting for a stolen reliquary."],
  thief:["A locksmith with debts at the dice table.","A former poacher who knows the old smugglers’ paths.","A bell-ringer with a talent for climbing walls."],
  "magic-user":["A scribe tracing an inscription from Fosscraig.","An apprentice collecting unusual fungi.","A surveyor fascinated by buried ruins."]
};
export function makeRetainer(roster,RT,d6,ap,alignment){
  const base=roster.setBasics(roster.rollCharacter(d6),{name:ap.name,race:"human",cls:ap.cls,alignment});
  if(!base.ok)return base;
  let made=base.ch;
  for(const item of RT.RETAINER_KIT[ap.cls]??[]){
    const purchase=roster.buy(made,item);
    if(purchase.ok)made=purchase.ch;
  }
  return roster.finish(made,d6);
}
export function makeBoard({place,kind,week,roster,RT,d6,rollDie}){
  const count=({city:4,town:3,village:2})[kind]??1;
  const pool=[...names],classes=[...RT.RETAINER_CLASSES],entries=[];
  for(let i=0;i<count;i++){
    const name=pool.splice(rollDie(pool.length)-1,1)[0];
    const cls=classes.splice(rollDie(classes.length)-1,1)[0];
    const history=histories[cls][rollDie(3)-1];
    const result=makeRetainer(roster,RT,d6,{name,cls},"neutral");
    if(!result.ok)throw Error(result.error);
    entries.push({id:place+"-"+week+"-"+i,pc:{...result.ch,notes:history},offers:{}});
  }
  return {week,place,entries};
}
export function boardView(board,hirer,roster,RT){
  return {place:board.place,week:board.week,through:board.week*7,
    candidates:board.entries.filter(e=>!e.taken).map(e=>{
      const pc=e.pc,sh=roster.sheetFor(pc),last=e.offers[hirer];
      return {id:e.id,name:pc.name,cls:pc.cls,history:pc.notes,hp:pc.hp,ac:sh.ac,move:sh.move,
        kit:pc.items.map(i=>i.key),declined:last===-1,last:last>0?last:0,minimum:Math.max(RT.MIN_OFFER,(last??0)+1)};
    })};
}
