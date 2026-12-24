// D11 · The Bell of the Watch. Only new shared editions opt into this chapter.
(function(root){
'use strict';
const up='2nd-floor',ground='1st-floor',below='dungeon';
const points=[
 ['satchel',ground,21,26,'Read the torn satchel tag'],
 ['book',up,14,8,'Read the watch book'],
 ['signal',up,36,4,'Inspect the signal bell'],
 ['ring',up,41,13,'Take the brass key ring'],
 ['purse',up,36,30,'Search the torn pay chest'],
 ['spare',below,34,24,'Take the gaoler’s spare key'],
 ['rescue',below,25,21,'Free the captive']
].map(([id,level,x,y,name])=>({id,level,x:x+.5,y:y+.5,name}));
// Trace the walkable battlements at five-foot resolution. The old collision
// layer inherited indoor rooms below the roof and let actors walk on air.
const tiles=new Set();
function rect(x,y,u,v){
 for(let i=x;i<=u;i++)for(let j=y;j<=v;j++)tiles.add(i+','+j);
}
rect(13,8,16,9);rect(14,7,15,10);rect(14,10,15,27);
rect(16,8,33,9);rect(32,4,33,9);rect(34,4,41,5);rect(40,6,41,13);
rect(39,12,43,13);rect(40,11,42,14);rect(36,12,39,13);
rect(36,14,37,31);rect(35,22,35,22);rect(35,30,38,31);
rect(36,29,37,32);rect(24,30,35,31);rect(22,29,24,29);rect(23,30,24,30);
rect(18,28,22,28);rect(14,28,17,32);rect(13,29,13,31);
const walkable=p=>tiles.has(Math.floor(p.x)+','+Math.floor(p.y));
function ramparts(l){
 const edges=new Map();
 for(const key of tiles){
  const [x,y]=key.split(',').map(Number);
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
   if(tiles.has([x+dx,y+dy].join()))continue;
   const k=dx?'v'+(x+(dx>0)):'h'+(y+(dy>0));
   if(!edges.has(k))edges.set(k,[]);
   edges.get(k).push(dx?y:x);
  }
 }
 l.walls=[];
 for(const [k,list] of edges){
  const c=+k.slice(1);list.sort((a,b)=>a-b);
  for(let i=0;i<list.length;i++){
   const a=list[i];while(list[i+1]===list[i]+1)i++;
   const b=list[i]+1;
   l.walls.push(k[0]==='v'?[c,a,c,b,'wall']:[a,c,b,c,'wall']);
  }
 }
 l.walls.push([14,28,15,28,'wall']);
 l.doors=[[15,28,16,28],[18,28,18,29],[36,22,36,23]].map(([x1,y1,x2,y2],i)=>
  ({id:i+1,x1,y1,x2,y2,closed:true,locked:false,secret:false,kind:'door'}));
}
function expand(data){
 if(data.site!=='moathouse'||data.chapter)return data;
 const level=data.levels.find(l=>l.id===up);
 if(!level)return data;
 ramparts(level);
 data.chapter='watch-1';
 // Keep the ogre in the east chamber unless someone goes for the spare key.
 const ogre=data.groups.find(g=>g.id==='ogre');
 if(ogre)ogre.aggro=4;
 data.groups.push(
  {id:'watch',level:up,name:'East tower lookouts',aggro:4,intro:'A bow stave knocks against stone. “Who sent you up here?” Two lookouts scramble for their weapons.',
   members:[{type:'bandit-footman',x:40.5,y:12.5},{type:'bandit-archer',x:42.5,y:13.5}]},
  {id:'nest',level:up,name:'Pay chest nest',aggro:4,intro:'The pay chest has been chewed through. Two giant rats spring out of the straw.',
   members:[{type:'rat-giant',x:35.5,y:30.5},{type:'rat-giant',x:37.5,y:31.5}]});
 return data;
}
function skill(c){
 const classes=clsList(c),levels=trainedLevels(c);
 const rank=Math.max(0,...classes.map((x,i)=>x==='thief'?+levels[i]:x==='assassin'?+levels[i]-2:0));
 if(!rank||!RULES?.getThiefSkillProfile)return 0;
 const race=String(c.race||'human').toLowerCase().replace(/\s+/g,'-');
 const chance=RULES.getThiefSkillProfile({race,level:rank,dexterity:+c.dex||10}).totals['pick-locks'];
 return (c.items||[]).some(r=>r&&!r._nocarry&&!awayOf(c,r)&&(r.qty??1)>0&&
  (r.ref==='thieves_tools'||/thie(?:f|ves).*tool|lock.?pick/i.test(r.name||'')))?chance:-1;
}
const guards=(s,id)=>s.monsters.filter(m=>m.group===id&&m.hp&&!m.departed);
const key=q=>q.ring||q.spare;
const locked=(s,d)=>d.locked&&!s.watch?.opened?.includes(s.floor+'/'+d.id);
function available(s,map,h){
 const q=s.watch,geo=SharedDungeon.geometry,lines=geo.barriers(map,s),out=[];
 if(!q||s.battle||!h?.active||!h.hp)return out;
 const near=t=>Math.hypot(t.x-h.x,t.y-h.y)<=2.05&&geo.clear(lines,h,t);
 for(const p of points){
  if(p.level!==s.floor||q[p.id]||!near(p))continue;
  if(p.id==='ring'&&guards(s,'watch').length||p.id==='purse'&&guards(s,'nest').length||
     p.id==='spare'&&guards(s,'ogre').length||p.id==='rescue'&&!q.opened.includes('dungeon/8'))continue;
  if(p.id==='signal'&&q.book&&guards(s,'watch').length)out.push(['recall','Sound the relief call · spare the lookouts']);
  else if(p.id!=='signal'||!q.inspected)out.push([p.id,p.name]);
 }
 if(s.floor===below)for(const d of map.levels.find(l=>l.id===below).doors){
  if(!locked(s,d)||d.id<6||d.id>10||!near(geo.middle(d)))continue;
  const id=String(d.id),title='cell '+(d.id-5);
  if(key(q))out.push(['open'+id,'Unlock '+title+' · brass key']);
  if(h.pick>0&&!q.attempts.some(a=>a.id===h.id&&a.door===d.id))out.push(['pick'+id,'Pick '+title+' · '+h.pick+'%']);
 }
 return out;
}
function reward(s,xp,gp,note){
 const party=s.heroes.filter(p=>p.active);
 const share=(v,i)=>Math.floor(v/party.length)+(i<v%party.length?1:0);
 party.forEach((p,i)=>{p.xp+=share(xp,i);p.coins.gp=(p.coins.gp||0)+share(gp,i)});
 note(s,'Party shares '+xp+' XP'+(gp?' and '+gp+' gp':'')+'.');
}
function resolve(s,map,h,k,note,dice){
 const q=s.watch;
 if(!available(s,map,h).some(([id])=>id===k))throw Error('Move closer or check the shared objective. This action may already be complete.');
 if(/^(open|pick)/.test(k)){
  const id=+k.slice(4);
  if(k.startsWith('pick')){
   q.attempts.push({id:h.id,door:id});
   const n=dice(100);note(s,h.name+' · Pick Locks '+n+' vs '+h.pick+'%');
   if(n>h.pick){note(s,'The lock holds. Another picker or a key can still open it.');return}
  }
  const door=below+'/'+id;q.opened.push(door);s.doors[door]=false;
  note(s,'Cell '+(id-5)+' unlocked.'+(id===8?' A prisoner calls out from inside.':''));return;
 }
 if(k==='signal'){
  q.inspected=true;note(s,'A slate shows two different calls. Find the watch book in the northwest tower to identify the relief call.');return;
 }
 if(k==='recall'){
  q.signal=true;for(const f of guards(s,'watch'))f.departed=true;
  note(s,'Two quick strokes and a long one. The lookouts leave for supper, hanging the keys by the east parapet.');
  reward(s,30,0,note);return;
 }
 q[k]=true;
 note(s,({
  satchel:'“Tavi, bellringer of Hommlet.” A scrap inside reads “Third cell. Keys with the east watch.”',
  book:'“Relief — two quick, one long. Leave keys in the east tower.” The signal bell stands above the north wall.',
  ring:'You take the brass ring. A tag reads “Third cell · Tavi”. The keys are shared by the party.',
  purse:'Under the straw you find the watch payroll, wrapped in oiled linen.',
  spare:'A spare ring for the cells hangs under the ogre’s furs.',
  rescue:'Tavi slips free of the ropes. “I know a way home through the mill race.” He hands you the village reward and disappears down the drain.'
 })[k]);
 if(k==='purse')reward(s,10,18,note);
 if(k==='rescue')reward(s,100,40,note);
}
function hint(s){
 const q=s.watch;
 if(q.rescue)return 'Tavi escaped. The company received 100 XP and 40 gp to share.';
 if(q.opened.includes('dungeon/8'))return 'Go inside the third cell and free Tavi.';
 if(s.floor===below)return key(q)?'Use the keys at the third cell along the west wall.':'Pick the third cell or seek the spare ring past the ogre to the southeast. The east watch upstairs also has keys.';
 if(key(q))return s.floor===up?'Descend via either spiral. The south wall pay chest is optional.':'Take the northern stairs down to the cellar. Tavi is in the third cell.';
 if(s.floor===ground)return q.satchel?'Climb the southwest spiral and head north to the watch book, or try the cellar directly.':'A bellringer is missing. Look for his satchel just inside the courtyard gate.';
 if(!guards(s,'watch').length)return 'Collect the keys in the east tower. A pay chest lies on the southern wall walk.';
 if(q.book)return 'Sound the relief call at the north bell to draw the guards away, or face them in the east tower.';
 return 'Find the northwest watch book before approaching the east tower. The south wall leads to a pay chest.';
}
root.Moathouse={expand,points,walkable,skill,locked,available,resolve,hint};
})(globalThis);
