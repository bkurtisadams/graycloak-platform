// Fosscraig IV. The stair lands at the centre of two processional circuits.
// Room numbers run west to east. Keep the full key and solution server-side.
const key=`Paupers’ Gate|A thousand clay name tags fill a cracked font. One is still soft.
Potter’s Kiln|The last firing fused a stack of burial masks into a single face.
Cold Oven|A trail of blackened footprints leads out of the ash.
Chalk Store|Two white handprints flank a narrow gap between the shelves.
Widows’ Walk|Hundreds of wedding bands have worn grooves in the stone railing.
Bellmaker’s Tomb|The inscription reads “I gave the dead three voices. Let the boatman speak first.”
Wax Library|Thin tablets preserve the last words of the condemned. Every final line has been scraped away.
Binder’s Niche|Copper wire stitches a torn shroud to its bier.
Whitening Room|A line of skulls dries above a bath of cloudy lye.
Vulture Roost|White feathers lie beneath a shaft too narrow to climb.
Wind Stair|A winding stair descends past a grille that exhales warm air.
Clay Pit|Finger bones protrude from the walls like the teeth of a comb.
Ferryman’s Quay|A stone boat floats on a painted river. The oars point east.
Oar Bell|A bronze oar hangs beside a green bell. Search the mechanism to strike it once.
Toll Basin|A black bowl reflects a sky full of stars. A coin gleams at the bottom.
Procession West|Bare feet carved into the flagstones all walk backwards.
North Transept|A relief shows a boatman rowing a veiled passenger to a throne.
Procession East|A narrow strip of red carpet survives under the dust.
Weeping Gallery|Water seeps from the eyes of stone mourners. One wears a real veil.
Veil Bell|The clapper is wrapped in silk. Search the mechanism to strike the bell once.
Shroud Press|A wooden screw pins a folded robe to the bench. Something moves beneath it.
Cloth Vault|A bolt of purple cloth unrolls into a heap of moth wings.
Pit of Hands|Pairs of hands clasp each other in the lime. A few still wear gloves.
Watchers’ Alcove|The eyes of the sentries have been replaced by polished lead.
Veterans’ Crypt|A faded wolf banner matches the one in the barracks above.
Cairn of Shields|An old spear has been driven through the entire stack.
West Lychgate|A brass plate reads “Ring a false note and begin the rite anew.”
Hushed Landing|A goblin drum lies split in two. A funeral verse reads “The Oar bears the Veil before the Crown.” Search the three bells in order, then seek the south reliquary.
East Lychgate|A child’s drawing shows bells northwest, northeast and southeast of the landing.
Hall of Lamps|The wick of every lamp points south. None has oil.
Burnt Chapel|Scorched silhouettes kneel around an unmarked slab.
Censer Room|A sweet smell seeps through the seams of a chained urn.
Salted Dead|The outlines of bodies lie in deep beds of grey salt.
Charcoal Cell|A black hand has written a warning. “The statues hunt.”
Drawers of Teeth|Tiny ivory handles mark a hundred drawers. Most are empty.
Marble Yard|A half-cut angel has fallen face down across the workbench.
Masons’ Table|A traced plan marks a concealed way east from the marble yard.
Kingless Court|A ring of empty stools faces a throne small enough for a child.
South Transept|The floor bears three circles of brass. The innermost frames a road to the south.
Heralds’ Row|Stone trumpets have been plugged with strips of lead.
Prince’s Bier|A small pillow bears the impression of a heavy circlet.
Crown Bell|An iron crown serves as a clapper. Search the mechanism to strike the bell once.
Regalia Cage|A velvet hand displays rings of tarnished wire.
Lion Tomb|A stone lion guards a bronze box between its paws.
Ash Stair|Two lines of hobnailed tracks descend into a haze of fine grey dust.
Limemaker’s Cell|A dry cough seems to follow each footstep.
Charnel Chute|Broken bones have jammed the mouth of a steep chute.
Record of Debts|A red thread ties a creditor’s name to each burial fee.
Silver Screen|Small bells without tongues hang from a curtain of silver chain.
South Reliquary|Three bronze bolts bar a chest. An oar, a veil and a crown are engraved on its lid.
Abbess’s Tomb|A hand of black stone holds a book open to a blank page.
Choir Stalls|The seats have been carved from a single enormous rib.
Vault of Echoes|Each whisper returns in a deeper voice.
Mortuary Guard|A line of rusty pikes stands at attention beside open coffins.
Last Epitaph|A single sentence fills the wall. “What we buried here was afraid of what lay below.”`.split("\n").map(s=>s.split("|"));

const rite=["Oar","Veil","Crown"],bells={R14:"Oar",R20:"Veil",R42:"Crown"};
export const sealed=(room,doc)=>room==="R50" && doc.chimes!==rite.length;
export function ring(room,doc,events){
  if(sealed(room,doc))events.push("The bronze bolts hold. The verse at the landing gives the order of the bells.");
  const bell=bells[room];
  if(!bell || doc.chimes===rite.length)return;
  const correct=bell===rite[doc.chimes??0];
  // An out-of-order Oar is itself the first note of a fresh attempt.
  doc.chimes=correct?(doc.chimes??0)+1:bell===rite[0]?1:0;
  events.push(bell+" bell. "+(doc.chimes===3?"Three bolts withdraw. Search the south reliquary.":
    correct?"The note holds in the air.":doc.chimes?"The rite begins again with the Oar.":"A discordant echo dies away. Begin again."));
}
export function ossuaryCard(room,doc,treasure){
  const entry=key[Number(room.slice(1))-1];
  if(!entry)return null;
  let [title,text]=entry;
  if(doc.chimes===3){
    if(bells[room])text="The bell hangs silent. The rite is complete.";
    if(room==="R50")text=!treasure?"The chest stands empty.":treasure.revision?"The open chest still holds offerings.":"The bolts have withdrawn. Search the chest.";
  }
  return {title,text,notes:rite.slice(0,doc.chimes??0)};
}

export function ossuary(now){
  const width=111,height=51,cells=Array.from({length:height},()=>Array(width).fill("#"));
  const rooms=[],stock={},notes={},stairs=[],traps=[];
  const guards=[
    [[2,12,24,40,54],"skeleton","Skeletons",1],[[9,21,33],"zombie","Zombies",2],
    [[3,23,31,47],"ghoul","Ghouls",2],[[7,25,41],"wight","Wights",3],
    [[10,36,44],"gargoyle","Gargoyles",4],[[51],"wraith","Wraiths",4],
    [[46],"ogre","Ogres",4]
  ];
  const offerings={2:[180,0],5:[0,80],7:[260,50],10:[320,90],15:[120,30],22:[200,0],25:[450,100],26:[100,25],31:[350,95],35:[240,80],36:[180,60],41:[500,150],44:[600,120],49:[350,0],50:[2200,650],51:[560,200],54:[300,80]};
  const centre=n=>[5+10*((n-1)%11),5+10*Math.floor((n-1)/11)];
  for(const [i,[title,text]] of key.entries()){
    const n=i+1,id="R"+n,[cx,cy]=centre(n);
    const w=n===28?7:3+2*(i%3),h=n===28?7:3+2*((i+2*Math.floor(i/11))%3);
    const x=cx-(w-1)/2,y=cy-(h-1)/2;
    rooms.push({id,kind:"room",x,y,w,h,area:w*h*100,...(n===28?{start:true}:{})});
    for(let j=y;j<y+h;j++)cells[j].fill("r",x,x+w);
    const [,keyName,name,table]=guards.find(([ids])=>ids.includes(n))??[];
    const [sp,gp]=offerings[n]??[];
    stock[id]={monster:keyName?{key:keyName,name,table}:null,treasure:offerings[n]?{sp,gp,gems:[],jewelry:[],magic:[]}:null};
    notes[id]=title+" — "+text;
    if([11,28,45].includes(n))stairs.push({x:cx,y:cy,dir:n===28?"up":"down"});
  }
  function passage(n,vertical,door="."){
    const [x,y]=centre(n);
    for(let j=1;j<10;j++){
      const line=cells[y+(vertical?j:0)],k=x+(vertical?0:j);
      if(line[k]==="#")line[k]=j===5?door:".";
    }
  }
  for(let n=1;n<55;n++){
    if(n%11 && ![12,21,24,31,34,36,42].includes(n))passage(n,false,[2,6,9,15,18,25,30,40,46,49,50,53].includes(n)?"+":".");
  }
  for(const n of [1,3,6,9,11,12,14,17,20,22,23,25,28,31,33,34,35,38,39,42,44])passage(n,true);
  for(const n of [4,8,16,29,37,43])passage(n,true,"s");
  passage(36,false,"s");
  for(const [x,y,text] of [[40,5,"A stone slab drops from the arch"],[90,15,"A wire pulls a shroud over the front rank"],[25,20,"A concealed blade sweeps the passage"],[70,35,"The paving tips into a bone pit"],[80,45,"A jet of hot ash bursts from a carved mouth"]])
    traps.push({x,y,roll:1,text});
  return {id:"fosscraig-4",name:"Fosscraig · Level 4 · The Silent Ossuary",place:"Fosscraig",level:4,ossuary:true,
    status:"draft",opts:{rooms:55,width,height,stairsDown:2,stock:true},seed:28,width,height,cells:cells.map(r=>r.join("")),
    rooms,stock,notes,stairs,traps,nextRoom:56,undo:[],createdAt:now(),updatedAt:now()};
}
