// Fosscraig II. Keyed west to east, starting in the north. Only the occupied
// room's public text is sent to explorers. Referee notes remain independent.
const key = `Relief Stair|Three companies held this post. A slate reads “Search the bell, the infirmary and the forge for seals. Present all three at the pay chest.”
Watch Desk|The last watch signed in twice. The second signatures are in charcoal, a century later.
Bell Tower|A muffled clapper rattles inside a leather hood. Search the hood.
Lamp Store|Sooty prints climb the wall to a vent barely wider than a fist.
Inspection Hall|Five brass lines mark where ranks stood. A sixth is scratched into the floor by smaller feet.
Cloak Hooks|A damp red cloak hangs among strips of ancient cloth.
Sentry Boxes|A row of wooden guards faces the wall. One wears a fresh wreath.
Signal Loft|A speaking tube hums with the ring of a hammer from far below.
East Guard|A tally of goblin raids ends with a word cut deep into the stone. “Inside.”
Bread Oven|An iron peel still holds a loaf baked as hard as pottery.
Flour Bins|A trail of white paw prints winds between gnawed barrels.
Mess Hall|Each place is set for two. Only one bench is worn smooth.
Salt Pantry|Something has licked a hollow in a block of rock salt.
Water Detail|A lead pipe drips into a helmet. Each drop echoes twice.
Laundry|Grey bandages hang over a copper tub green with age.
Infirmary|One cot bears the surgeon’s mark. Search beneath its folded blanket.
Isolation Ward|Nail marks scar the inside face of the shutters.
Bone Chapel|The dead stand in painted ranks on the walls, facing south.
First Bunkroom|A soldier carved a map into his bunk. It shows stairs at both ends of the south range.
Boot Room|Every boot is a left boot. A cold draught rises through the racks.
Second Bunkroom|The lower bunks have been lashed together into a barricade.
Dice Den|Two dice lie in dried wax. Every face shows a single eye.
Parade Ground|A banner hangs over the review platform. Its wolf has been stitched over with a rat.
Sergeants’ Mess|A chalk order sends all three seals to the south range, centre door.
Third Bunkroom|Hammocks sag under bundles of carefully folded uniforms.
Punishment Cell|Names on the wall match those struck from the roll.
Oath Hall|A line of shields bears the oath “Until relieved.” One shield faces inward.
Coal Store|A narrow trail of black dust leads east.
Quench Room|The water in a stone trough reflects a ceiling black with smoke.
Hammer Rack|The smallest hammer has a handle wrapped in fresh hide.
Forge|A hollow anvil rings at a touch. Search its iron foot.
Armoury|Rows of spearheads point down. The hafts have rotted away.
Fletcher’s Bench|A dozen arrows are fletched with the same red feathers as the officers’ plumes.
Mail Store|A curtain of rusty mail hides a line of empty pegs.
Siege Workshop|A model of the keep has a breach cut through its foundations.
Shield Store|The oldest shield bears claw marks on the inside.
West Sally Stair|Shallow steps descend into air that smells of wet fur.
Guardroom|A chain hangs slack between two posts. Its middle links have been filed through.
Petitioners’ Queue|Soldiers’ names and wages cover the wall in cramped columns.
Counting Room|Three wax impressions show a bell, a healing hand and an anvil.
Pay Chest|Three sockets hold the lid fast. Search here with all three company seals to release the last payroll.
Clerk’s Cell|A quill rests across the final entry. “No survivors came to collect.”
Captain’s Quarters|The captain’s boots still stand at attention beside a narrow bed.
Rear Guard|Freshly cut notches mark the height of a child on the door frame.
East Sally Stair|A crude rat emblem points down the worn stair. Drums answer from below.`.split("\n").map(line=>line.split("|"));
const seals = {R3:"Bell",R16:"Hand",R31:"Anvil"};
export const payrollLocked = (room,found=[]) => room==="R41" && !Object.values(seals).every(s=>found.includes(s));
export function muster(doc,room,events){
  const seal=seals[room];
  if(seal && !(doc.seals??=[]).includes(seal)){
    doc.seals.push(seal);
    events.push(`Recovered the ${seal} seal (${doc.seals.length}/3).`+(doc.seals.length===3?" Search the pay chest in the centre of the south range.":""));
  }
  if(payrollLocked(room,doc.seals))events.push("The pay chest needs the seals from the bell, infirmary and forge.");
}
export function roomCard(room,found=[],treasure){
  const entry=key[Number(room?.slice(1))-1];
  if(!entry)return null;
  const [title,text]=entry;
  if(room==="R41" && !payrollLocked(room,found)){
    const status=!treasure ? "The pay chest is empty." : treasure.revision
      ? "The chest is open. The remaining wages are yours to carry."
      : "All three seals fit. Search the chest to claim the payroll.";
    return {title,text:status,found};
  }
  return {title,text:found.includes(seals[room])?"The company seal has been recovered here.":text,found};
}

export function barracks(now){
  const width=91,height=51, cells=Array.from({length:height},()=>Array(width).fill("#"));
  const rooms=[], stock={}, notes={}, stairs=[], traps=[];
  const guards={
    4:["giant-rat","Giant Rats",1],9:["goblin","Goblins",1],11:["giant-rat","Giant Rats",1],
    13:["giant-centipede","Centipedes",1],17:["zombie","Zombies",2],18:["skeleton","Skeletons",1],
    21:["goblin","Goblins",1],23:["hobgoblin","Hobgoblins",2],27:["skeleton","Skeletons",1],
    29:["giant-centipede","Centipedes",1],32:["skeleton","Skeletons",1],35:["goblin","Goblins",1],
    38:["hobgoblin","Hobgoblins",2],43:["zombie","Zombies",2],44:["goblin","Goblins",1]
  };
  const coins={6:[120,0],9:[240,25],13:[80,0],18:[320,50],22:[40,15],23:[400,75],27:[150,0],32:[220,30],35:[180,0],41:[1200,300],43:[200,60]};
  for(const [i,[title,text]] of key.entries()){
    const n=i+1,id="R"+n,c=i%9,row=Math.floor(i/9),cx=5+10*c,cy=5+10*row;
    const w=n===23?7:3+2*(n%3),h=n===23?7:3+2*((row+c)%3);
    const x=cx-(w-1)/2,y=cy-(h-1)/2;
    rooms.push({id,kind:"room",x,y,w,h,area:w*h*100,...(i===0?{start:true}:{})});
    for(let j=y;j<y+h;j++)cells[j].fill("r",x,x+w);
    notes[id]=title+" — "+text;
    const [kind,name,table]=guards[n]??[],[sp,gp]=coins[n]??[];
    stock[id]={monster:kind?{key:kind,name,table}:null,treasure:sp?{sp,gp,gems:[],magic:[],jewelry:[]}:null};
    if(n===1||n===37||n===45)stairs.push({x:cx,y:cy,dir:n===1?"up":"down"});
  }
  // Five galleries joined by alternating cross passages. Secret doors are optional.
  function link(a,b,door){
    const x=5+10*(a%9),y=5+10*Math.floor(a/9),dx=b-a===1?1:0,dy=1-dx;
    for(let j=1;j<10;j++)if(cells[y+dy*j][x+dx*j]==="#")cells[y+dy*j][x+dx*j]=j===5?door:".";
  }
  for(let i=0;i<45;i++){
    if(i%9!==8)link(i,i+1,[3,7,12,16,21,26,30,34,39,40,43].includes(i+1)?"+":".");
    if(i<36){
      if([2,5,9,10,14,17,19,23,25,28,32,36].includes(i+1))link(i,i+9,".");
      if([7,12,20,27,31].includes(i+1))link(i,i+9,"s");
    }
  }
  for(const [x,y,text] of [[20,15,"A flour bin tips, smothering exposed flames"],[60,25,"A tripwire releases a swinging shield"],[70,35,"A spring bow fires across the passage"]])traps.push({x,y,roll:1,text});
  return {id:"fosscraig-2",name:"Fosscraig · Level 2 · The Forgotten Barracks",place:"Fosscraig",level:2,
    barracks:true,status:"draft",opts:{rooms:45,width,height,stairsDown:2,stock:true},seed:26,
    width,height,cells:cells.map(row=>row.join("")),rooms,stock,notes,stairs,traps,nextRoom:46,undo:[],createdAt:now(),updatedAt:now()};
}
