// Fosscraig III. The room key stays on the server. Only the local description
// and the campaign's shared water level are returned to explorers.
const roomsKey = `Rat Catchers’ Loft|Tiny bells dangle from a net of copper wire. Several have been stuffed with hair.
Snare Store|A low arch leads to a wall of cages. There are teeth marks on both sides of the bars.
Toll Booth|A wooden hand sticks out through a slit, palm up. The sign above it reads “Two teeth each.”
Murder Holes|The floor is pierced by narrow shafts. Steam rises from the kitchens below.
Split Stair|Two stairs meet beneath a red rat banner. A scratched plan shows two sluices feeding a sunken vault to the south. Search the west wheel and east winch to drain it.
Mushroom Stalls|Blue caps lie sorted by size on blankets sewn from old uniforms.
Tinker’s Stall|Bent spoons have been beaten into little silver fish. One still bears the Fosscraig crest.
Ear Market|Strings of wax ears swing above a scale weighted with lead.
Lookout Nest|A mirror set at ankle height reflects the east passage.
Bellows House|A great leather lung breathes with the draught from a fissure.
Eel Pond|Pale eels twist around the ribs of a sunken boat.
West Wheel|A brass wheel shudders under the head of water. Search its housing for the catch.
Dye Vats|Every surface is streaked red except a clean strip at the waterline.
Steam Kitchen|An iron cauldron bubbles over a bed of hot stones. A ladle is chained to the wall.
Smokehouse|Split fish hang from arrow shafts. The smoke drifts south under a hide curtain.
Common Hearth|A black pot has been patched with half a dozen shield bosses.
Salt Exchange|Bricks of salt stand in careful stacks. A rat has gnawed a tunnel through the lowest course.
Candle Works|The wicks in these yellow candles are braided from soldiers’ bootlaces.
Fungus Beds|A smell of fresh bread rises from a carpet of white threads.
Spore Cellar|Fat puffballs tremble at the slightest footfall.
West Drain|A chain runs north through a groove worn deep in the stone.
Wheel Pit|A toothed rack vanishes into the ceiling. Above it a faded arrow points north.
Bone Mill|A pair of millstones grinds nothing. The hopper is packed with finger bones.
Dice Circle|A chalk ring surrounds a pair of dice made from mismatched knuckles.
Drum Court|Three drums bear three painted orders. Gather. Hide. Flood.
Red Rat Shrine|Coins have been hammered into the clay idol until only its eyes remain bare.
Banner Hall|Captured pennants line the walls, oldest nearest the floor.
Rope Walk|Long coils of damp rope lie ready to splice into the eastern winch cable.
East Winch|A pawl is wedged under the iron drum. Search behind the counterweight to release it.
Lift Cage|A wicker basket sways over a shaft too narrow for an armoured man.
Slag Heap|The slag still gives off heat. A single boot print has set hard in it.
Copper Face|Green veins shimmer in the rock. The last pick stroke broke through into running water.
Pick Store|Each tool is stamped with a different number of teeth.
Ore Scales|A hollow weight rattles when the ground shakes.
Chain Gang|Empty ankle rings lie in a long line beside the track.
Overseer’s Box|A tally board records wages in mushrooms and fines in fingers.
Black Kennel|A reek of wet fur hangs over the straw. Thick collars hang from iron spikes.
Boar Run|The planks of the low fence have been sharpened on the inside.
Tailrace|An iron grate overhead bears the painted sign of a winch.
Silt Trap|The mud is full of broken crockery and tiny copper hooks.
Smugglers’ Descent|A trail of spilled salt follows the stair into darkness.
False Treasury|Paint flakes from a heap of wooden coins. A wet footprint points east.
Spear Hall|The spear shafts in the racks have all been cut to goblin height.
Flood Ledger|A diagram shows the west wheel and east winch. Both must release before the vault can empty.
Drowned Treasury|A bronze coffer glimmers far below the black water.
Tribute Steps|Deep grooves lead down to the vault. Each step is marked with the price of a prisoner.
Chief’s Hall|A captain’s chair stands on a heap of helmets. A red rat has been carved into the back.
Whisper Tunnel|Voices carry through a clay pipe from the drum court.
Last Watch|Fresh ashes spell a warning on the floor. “Below, no drums.”
Deep Stair|The goblins have cut the last three steps away. A narrow ledge continues down.`.split("\n").map(line=>line.split("|"));

const controls={R12:{name:"West wheel",x:15,y:20,direction:"south"},R29:{name:"East winch",x:85,y:30,direction:"south"}};
export function flooded(room,doc){
  return room==="R45" && !(doc.sluices?.R12 && doc.sluices?.R29);
}
export function searchWarrens(room,doc,L,found,D,events){
  const lever=controls[room];
  if(lever && !doc.sluices?.[room]){
    (doc.sluices??={})[room]=true;
    events.push(lever.name+" released. Water thunders down the drain.");
    const {x,y}=lever;
    if(D.cellAt(L,x,y)===D.SECRET){
      found.add(D.key(x,y));
      doc.seen=D.reveal(L,doc.seen,x,y,found);
      events.push("A concealed passage opens to the "+lever.direction+".");
    }
    if(!flooded("R45",doc))events.push("The treasury drains. Search the coffer in the south.");
  }
  if(flooded(room,doc))events.push("The coffer is submerged. Release both sluices first.");
}
export function warrensCard(room,doc,treasure){
  const entry=roomsKey[Number(room.slice(1))-1];
  if(!entry)return null;
  const [title,description]=entry;
  const released=Object.keys(controls).filter(id=>doc.sluices?.[id]).map(id=>controls[id].name);
  let text=description;
  if(doc.sluices?.[room])text="The mechanism is locked open. Water races through the channel.";
  if(room==="R45"){
    if(!flooded(room,doc))text=!treasure?"The bronze coffer lies empty in the silt.":treasure.revision?"The open coffer still holds tribute.":"The water has drained. Search the bronze coffer.";
    else if(released.length)text="The water has fallen halfway. The coffer is still out of reach.";
  }
  return {title,text,released};
}

export function warrens(now){
  const width=101,height=51,cells=Array.from({length:height},()=>Array(width).fill("#"));
  const rooms=[],notes={},stock={},traps=[],stairs=[];
  const guards=[
    [[2,10,21],"giant-rat","Giant Rats",1],
    [[3,8,14,18,23,25,33,43,49],"goblin","Goblins",1],
    [[20],"giant-centipede","Centipedes",1],
    [[27,36,47],"hobgoblin","Hobgoblins",2],
    [[38],"boar-giant","Giant Hogs",3],
    [[40],"ochre-jelly","Ochre Jelly",3]
  ];
  const tribute={3:[190,20],7:[70,15],8:[280,60],14:[140,0],17:[220,0],24:[90,25],25:[400,85],26:[500,40],27:[260,100],34:[0,95],36:[330,70],45:[1600,450],47:[640,180],49:[125,10]};
  for(const [i,[title,text]] of roomsKey.entries()){
    const n=i+1,id="R"+n,col=i%10,row=Math.floor(i/10),cx=5+10*col,cy=5+10*row;
    const w=[5,25,47].includes(n)?7:3+2*((col+2*row)%3),h=3+2*((row+col*2)%3);
    const x=cx-(w-1)/2,y=cy-(h-1)/2;
    rooms.push({id,kind:"room",x,y,w,h,area:w*h*100,...(n===5?{start:true}:{})});
    for(let j=y;j<y+h;j++)cells[j].fill("r",x,x+w);
    const [,key,name,table]=guards.find(([ids])=>ids.includes(n))??[];
    const [sp,gp]=tribute[n]??[];
    stock[id]={monster:key?{key,name,table}:null,treasure:tribute[n]?{sp,gp,gems:[],jewelry:[],magic:[]}:null};
    notes[id]=title+" — "+text;
    if(n===5||n===41||n===50)stairs.push({x:cx,y:cy,dir:n===5?"up":"down"});
  }
  // Each edge starts at a room number and runs east or south. Leave breaks
  // between districts so the mine and market can be approached by different routes.
  function tunnel(n,vertical,tile="."){
    const x=5+10*((n-1)%10),y=5+10*Math.floor((n-1)/10);
    for(let j=1;j<10;j++){
      const line=cells[y+(vertical?j:0)],k=x+(vertical?0:j);
      if(line[k]==="#")line[k]=j===5?tile:".";
    }
  }
  for(let n=1;n<50;n++){
    if(n%10 && ![6,13,17,22,28,35,39,46].includes(n))
      tunnel(n,false,[2,4,9,15,19,24,26,32,37,43,47].includes(n)?"+":".");
  }
  for(const n of [1,3,5,7,8,10,11,14,16,18,20,21,23,25,27,28,30,31,34,35,36,38,39,40])tunnel(n,true);
  for(const n of [4,12,19,29,33,37])tunnel(n,true,"s");
  for(const [x,y,text] of [[10,5,"A wire snare whips tight around the lead boot"],[80,15,"A bladder bursts in a cloud of spores"],[25,30,"A stone counterweight falls across the track"],[80,45,"A concealed spear snaps out at knee height"]])
    traps.push({x,y,roll:1,text});
  return {id:"fosscraig-3",name:"Fosscraig · Level 3 · The Goblin Warrens",place:"Fosscraig",level:3,
    warrens:true,status:"draft",opts:{rooms:50,width,height,stairsDown:2,stock:true},seed:27,
    width,height,cells:cells.map(row=>row.join("")),rooms,stock,notes,stairs,traps,nextRoom:51,undo:[],createdAt:now(),updatedAt:now()};
}
