// D10 · Site artwork and monster definitions stay in the installed game.
(function(root){
'use strict';
const bundled=Object.keys(ADNDMonsters.MONSTERS);
const sites=['moathouse','abbey'],clone=structuredClone;
const reference=(db,camp,site)=>db.collection('campaigns').doc(camp).collection('dungeonEditions').doc(site);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const cell=p=>({x:Math.floor(p.x)+.5,y:Math.floor(p.y)+.5});
const center=t=>({x:t.x+t.w/2,y:t.y+t.h/2});
const line=d=>[d.x1,d.y1,d.x2,d.y2];
function offset(p,[x,y,u,v]){
 const a=u-x,b=v-y,t=Math.max(0,Math.min(1,((p.x-x)*a+(p.y-y)*b)/(a*a+b*b||1)));
 return Math.hypot(p.x-x-t*a,p.y-y-t*b);
}
// A door on a single existing segment cuts a passage in that segment.
// Both endpoints must be on it. Never remove an intersecting wall by accident.
function cutOpening(l,d){
 const a={x:d.x1,y:d.y1},b={x:d.x2,y:d.y2};
 const i=l.walls.findIndex(w=>offset(a,w)<.001&&offset(b,w)<.001);
 if(i<0)return;
 const [x,y,u,v,...flags]=l.walls[i],start={x,y},end={x:u,y:v};
 const [p,q]=dist(a,start)<=dist(b,start)?[a,b]:[b,a];
 const pieces=[];
 if(dist(start,p)>.001)pieces.push([x,y,p.x,p.y,...flags]);
 if(dist(end,q)>.001)pieces.push([q.x,q.y,u,v,...flags]);
 l.walls.splice(i,1,...pieces);
}
function original(map,enc,start){
 const d=clone({site:enc.scene,start,levels:map.levels.map(({id,doors,walls,lights,dark})=>({id,doors,walls,lights:lights||[],dark:!!dark})),stairs:map.stairs||[],groups:enc.groups});
 return root.Moathouse?Moathouse.expand(d):d;
}
const overlay=(base,data)=>({...base,levels:data.levels,stairs:data.stairs});
const state=floor=>({floor,doors:{},heroes:[],monsters:[]});
function inspect(data,base,site,deep=false){
 const errors=[],warnings=[],ids=base.levels.map(l=>l.id),used=new Set(),names=new Set();
 const inside=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&y>=0&&x<=base.cols&&y<=base.rows;
 const tile=p=>inside(p.x,p.y)&&p.x%1===.5&&p.y%1===.5;
 const span=w=>inside(w[0],w[1])&&inside(w[2],w[3])&&(w[0]!==w[2]||w[1]!==w[3]);
 if(data.site!==site||data.levels.length!==ids.length||!ids.every(id=>data.levels.some(l=>l.id===id)))throw Error('The draft belongs to a different map.');
 if(!ids.includes(data.start.level)||!tile(data.start))errors.push('Place the entrance on the grid.');
 for(const l of data.levels){
  const doors=new Set();
  if(l.walls.some(w=>!span(w)))errors.push(l.id+' · invalid wall.');
  for(const d of l.doors){
   if(!span(line(d))||!Number.isInteger(d.id)||doors.has(d.id))errors.push(l.id+' · invalid or duplicate door '+d.id);
   doors.add(d.id);
   if(d.locked&&!d.closed)errors.push(l.id+' · close locked door '+d.id);
   if(l.walls.some(w=>offset(centerDoor(d),w)<.001))warnings.push(l.id+' · wall crosses door '+d.id);
  }
  if(l.doors.some(d=>d.locked&&!(data.chapter&&l.id==='dungeon'&&d.id>=6&&d.id<=10)))warnings.push(l.id+' · locked doors block shared movement. No key check is available.');
  if(l.lights.some(p=>!inside(p.x,p.y)||!(p.r>0)))errors.push(l.id+' · invalid light.');
 }
 for(const t of data.stairs){
  if(!inside(t.x,t.y)||!inside(t.x+t.w,t.y+t.h)||t.w<=0||t.h<=0||t.levels.length!==2||t.levels[0]===t.levels[1]||!t.levels.every(id=>ids.includes(id)))errors.push('A stair needs two distinct floors and a valid landing.');
  if(t.secret)warnings.push('Secret stairs are unavailable during shared play.');
 }
 function checkPoint(p,id,title){
  const l=data.levels.find(l=>l.id===id);
  if(!l||!tile(p)){errors.push(title+' · invalid placement.');return}
  const k=[id,p.x,p.y].join('/');
  if(used.has(k))errors.push(title+' · occupied square '+k);
  used.add(k);
  if(l.walls.some(w=>offset(p,w)<.02)||l.doors.some(d=>offset(p,line(d))<.02))errors.push(title+' · on a wall or door at '+k);
 }
 checkPoint(data.start,data.start.level,'Entrance');
 for(const g of data.groups){
  if(!ids.includes(g.level)||!g.name.trim()||!g.members.length||!/^[-\w]+$/.test(g.id)||names.has(g.id)||!Number.isInteger(g.aggro)||g.aggro<1||g.aggro>60)errors.push('Check encounter '+g.id+' and its trigger radius.');
  names.add(g.id);
  for(const m of g.members){
   if(!bundled.includes(m.type)||m.hp!=null&&(!Number.isInteger(m.hp)||m.hp<1||m.hp>999))errors.push(g.name+' · invalid monster or HP.');
   checkPoint(m,g.level,g.name);
   if(data.chapter&&g.level==='2nd-floor'&&!Moathouse.walkable(m))errors.push(g.name+' · outside the battlements.');
  }
 }
 if(data.chapter==='watch-1'){
  const cells=data.levels.find(l=>l.id==='dungeon').doors;
  if(!cells.some(d=>d.id===8&&d.locked&&d.x1===27&&d.y1===20.63&&!d.secret))errors.push('Keep the third cell locked and in place for the rescue.');
  if(data.start.level==='2nd-floor'&&!Moathouse.walkable(data.start))errors.push('Entrance outside the battlements.');
  for(const t of data.stairs)if(t.levels.includes('2nd-floor')&&!Moathouse.walkable(center(t)))errors.push('Stair landing outside the battlements.');
 }
 if(deep&&!errors.length){
  const {paths}=SharedDungeon.geometry,map=overlay(base,data),queue=[data.start],visited=new Set();
  while(queue.length){
   const p=queue.shift(),l=data.levels.find(x=>x.id===p.level),s=state(p.level);
   for(const d of l.doors)if(!d.locked)s.doors[l.id+'/'+d.id]=false;
   const key=q=>[p.level,q.x,q.y].join('/');
   if(visited.has(key(p)))continue;
   const reach=paths(map,s,p,base.cols*base.rows);
   for(const q of reach)visited.add(key(q));
   for(const t of data.stairs)if(!t.secret&&t.levels.includes(l.id)&&reach.some(q=>dist(q,center(t))<2))
    queue.push({...cell(center(t)),level:t.levels.find(id=>id!==l.id)});
  }
  for(const g of data.groups)if(g.members.some(m=>!visited.has([g.level,m.x,m.y].join('/'))))warnings.push(g.name+' · check access from the entrance.');
  for(const l of data.levels)if(![...visited].some(k=>k.startsWith(l.id+'/')))warnings.push(l.id+' · no route from the entrance.');
 }
 return {errors:[...new Set(errors)],warnings:[...new Set(warnings)]};
}
function decode(payload,base,site){
 const data=JSON.parse(payload),report=inspect(data,base,site);
 if(report.errors.length)throw Error(report.errors.join(' '));
 return data;
}
const centerDoor=d=>({x:(d.x1+d.x2)/2,y:(d.y1+d.y2)/2});
const catalog=()=>bundled.filter(k=>!k.includes('/')&&ADNDMonsters.get(k).attacks&&ADNDMonsters.get(k).xp);
async function open(){
 if(!isGM()||CB||document.getElementById('d10'))return;
 const camp=ADNDWhere.camp()||PTY.camp,uid=ADNDParty.me(),dialog=document.createElement('dialog');
 const esc=ESC,geom=SharedDungeon.geometry;
 const btn=(id,label)=>'<button type="button" data-cmd="'+id+'">'+esc(label)+'</button>';
 const select=(id,options,value)=>'<select aria-label="'+id+'" id="de-'+id+'">'+options.map(([k,v])=>'<option value="'+esc(k)+'" '+(value===k?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select>';
 const label=id=>SCENES[site].levelNames?.[id]||SCENES[site].name;
 let site=sites.includes(SC)?SC:'moathouse',base,stock,data,ref,key,revision,remote,level,undo=[],redo=[],tool='select',selected,anchor,preview,zoom=1,busy=false,report,notes=[],saved=true;
 const q=x=>dialog.querySelector(x),button=k=>q('[data-cmd="'+k+'"]');
 const floor=()=>data.levels.find(l=>l.id===level);
 const art=()=>base.levels.find(l=>l.id===level);
 const tools={select:'Select',move:'Move',wall:'Wall',door:'Door',light:'Light',stairs:'Stairs',monster:'Creature',note:'GM note',start:'Entrance'};
 const hints={select:'Click an object to edit its properties.',move:'Select an object, then click its destination. Lines move by their first endpoint.',wall:'Click the two ends of a wall. Snap is half a square.',door:'Click both ends. On a single wall this cuts an opening. Delete leaves the opening.',light:'Click to place a torch.',stairs:'Click a landing. Choose the connected floor in the inspector.',monster:'Choose a monster and group, then click an empty square.',note:'Click a square to add a private note on this device.',start:'Click to set the party entrance. Esc cancels a tool.'};
 closeWin();dialog.id='d10';document.body.append(dialog);dialog.showModal();
 dialog.innerHTML='<header><b>Dungeon editor</b><span id="de-loc"></span>'+btn('exit','Close')+'</header><nav id="de-tools"></nav><main><section><div id="de-scroll"><canvas aria-label="Dungeon floor"></canvas></div><div role="status" id="de-msg"></div></section><aside></aside></main>';
 const canvas=q('canvas'),ctx=canvas.getContext('2d'),img=new Image();
 const msg=t=>q('#de-msg').textContent=t;
 const pack=()=>JSON.stringify({data,notes,level});
 const remember=()=>{undo.push(pack());if(undo.length>60)undo.shift();redo=[];report=null;saved=false};
 function save(){
  localStorage.setItem(key,JSON.stringify({data,notes,level,revision}));saved=true;
 }
 function change(fn){
  remember();fn();anchor=null;
  try{save();msg('Draft saved on this device.')}catch{msg('Storage full. Draft not saved.')}
  render();
 }
 function restore(raw){
  const v=JSON.parse(raw);data=v.data;notes=v.notes;level=v.level;selected=anchor=report=null;save();render();
 }
 async function load(id){
  busy=true;site=id;msg('Opening '+SCENES[site].name+'…');
  key='gcc-d10-'+JSON.stringify([camp,uid,site]);ref=camp&&uid?reference(firebase.firestore(),camp,site):null;
  const get=async url=>{const r=await fetch(url,{cache:'no-cache'});if(!r.ok)throw Error('Cannot load '+url);return r.json()};
  const [m,e]=await Promise.all([get(SCENES[site].file),get(SCENES[site].encounters)]);
  base=m;stock=original(base,e,SCENES[site].start);
  let status='Local editing only';remote=null;
  if(ref)try{
   const snap=await ref.get({source:'server'});
   remote=snap.exists?snap.data():{revision:0};
   status='Campaign '+camp+' · '+(remote.revision?'published v'+remote.revision:'original');
  }catch{status='Local only · check membership and D10 rules'}
  const v=JSON.parse(localStorage.getItem(key)||'null');
  data=v?.data||(remote?.payload?decode(remote.payload,base,site):clone(stock));
  revision=v?.revision??remote?.revision??0;notes=v?.notes||[];level=v?.level||data.start.level;
  selected=anchor=preview=report=null;undo=[];redo=[];zoom=1;tool='select';saved=true;
  render();msg(status+(v?' · local draft reopened':'')+(remote&&remote.revision!==revision?' · newer revision available. Load published to update.':''));
  busy=false;
 }
 function objects(){
  const out=[],add=(k,o,g)=>out.push({k,o,g});
  const l=floor();
  l.walls.forEach(w=>add('wall',w));l.doors.forEach(d=>add('door',d));l.lights.forEach(o=>add('light',o));
  data.stairs.filter(t=>t.levels.includes(level)).forEach(t=>add('stairs',t));
  if(data.start.level===level)add('start',data.start);
  notes.filter(n=>n.level===level).forEach(o=>add('note',o));
  for(const g of data.groups)if(g.level===level)for(const m of g.members)add('monster',m,g);
  return out;
 }
 const point=({k,o})=>k==='stairs'?center(o):k==='door'?centerDoor(o):k==='wall'?{x:(o[0]+o[2])/2,y:(o[1]+o[3])/2}:o;
 function draw(){
  if(!data||!dialog.isConnected)return;
  const u=36;canvas.width=base.cols*u;canvas.height=base.rows*u;
  canvas.style.width=Math.round(Math.min((q('#de-scroll').clientWidth-12)/base.cols,(q('#de-scroll').clientHeight-12)/base.rows)*zoom*base.cols)+'px';
  if(img.getAttribute('src')!==art().image){img.src=art().image;return}
  if(img.naturalWidth)ctx.drawImage(img,0,0,canvas.width,canvas.height);
  ctx.scale(u,u);ctx.fillStyle='#100d0a29';ctx.fillRect(0,0,base.cols,base.rows);
  function stroke([x,y,a,b],color,width){
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  }
  if(q('#de-grid')?.checked){
   for(let i=0;i<=base.cols;i++)stroke([i,0,i,base.rows],'#22170a66',.045);
   for(let i=0;i<=base.rows;i++)stroke([0,i,base.cols,i],'#22170a66',.045);
  }
  function marker(p,text,color,sel=false){
   ctx.beginPath();ctx.arc(p.x,p.y,.48,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.lineWidth=sel?.15:.065;ctx.strokeStyle=sel?'#fff263':'#fff';ctx.stroke();
   ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold .68px sans-serif';ctx.fillText(text,p.x,p.y+.04);
  }
  for(const z of objects()){
   const {k,o,g}=z,p=point(z),sel=selected?.o===o,hi='#fff263';
   if(preview){
    if(['start','note','wall','light'].includes(k)||k==='door'&&o.secret||k==='stairs'&&o.secret)continue;
    if(!geom.clear(geom.barriers(overlay(base,data),preview),preview.pc,p)||dist(p,preview.pc)>(floor().dark?6:12))continue;
   }
   if(sel&&tool==='move'&&['door','wall'].includes(k)){
    const [x,y]=k==='door'?line(o):o;
    marker({x,y},'+','#225a65');
   }
   if(k==='wall')stroke(o,sel?hi:'#4bd5e0',sel?.26:.12);
   else if(k==='door')stroke(line(o),sel?hi:preview&&!geom.closed(preview,o)?'#94de87':o.secret?'#f2a9ff':o.locked?'#ff6555':'#ffb839',.31);
   else{
    if(sel&&g&&g.aggro>0&&g.aggro<=60){ctx.beginPath();ctx.arc(p.x,p.y,g.aggro,0,Math.PI*2);ctx.strokeStyle=hi;ctx.lineWidth=.08;ctx.stroke()}
    marker(p,({monster:g?String(g.members.indexOf(o)+1):'',start:'E',stairs:'⇅',light:'✦',note:'N'})[k],({monster:'#972b24',start:'#17633e',stairs:'#345386',light:'#94611a',note:'#703984'})[k],sel);
   }
  }
  if(data.chapter&&!preview)for(const p of Moathouse.points)if(p.level===level)marker(p,'!','#885820');
  if(anchor)marker(anchor,'+','#225a65');
  if(preview)marker(preview.pc,'P','#1267ab');
 }
 img.onload=draw;img.onerror=()=>msg('Map image could not be loaded.');
 let grid=true,kind='rat-giant',group='',other;
 function render(){
  const l=floor(),levels=data.levels.map(t=>[t.id,label(t.id)]);
  const targets=levels.filter(([id])=>id!==level);
  if(!targets.some(([id])=>id===other))other=targets[0]?.[0];
  q('#de-loc').textContent=(preview?'Walk test · ':'')+SCENES[site].name+' · '+label(level)+(preview?'':(saved?' · local':' · unsaved')+' · based on v'+revision);
  q('nav').innerHTML=(preview?btn('test','Exit walk test'):select('site',sites.map(k=>[k,SCENES[k].name]),site)+select('floor',levels,level)+btn('undo','Undo')+btn('redo','Redo')+btn('save','Save draft')+btn('test','Walk test')+btn('check','Validate')+btn('publish','Publish'))+
   '<label><input type="checkbox" id="de-grid" '+(grid?'checked':'')+'> Grid</label>'+btn('minus','−')+btn('fit',Math.round(100*zoom)+'%')+btn('plus','+');
  const panel=q('aside');
  if(preview){
   panel.innerHTML='<h3>Walk test</h3><p>Click a destination within 60 ft, an adjacent door or a stair. Encounters stop movement. No rolls or rewards.</p>'+btn('restart','Restart at entrance');
   draw();return;
  }
  button('undo').disabled=!undo.length;button('redo').disabled=!redo.length;
  button('publish').disabled=!remote;
  const field=(key,title,o,type='text')=>'<label>'+esc(title)+(type==='check'?'<input type="checkbox" data-field="'+key+'" '+(o[key]?'checked':'')+'>':type==='area'?'<textarea data-field="'+key+'" maxlength="1200">'+esc(o[key]||'')+'</textarea>':'<input type="'+type+'" data-field="'+key+'" maxlength="100" value="'+esc(String(o[key]??''))+'">')+'</label>';
  const monsters=select('type',catalog().map(id=>[id,ADNDMonsters.get(id).name+' · '+id]),selected?.k==='monster'&&tool!=='monster'?selected.o.type:kind);
  const groups=data.groups.filter(g=>g.level===level);
  let html='<div class="de-palette">'+Object.entries(tools).filter(([k])=>k!=='stairs'||targets.length).map(([k,v])=>btn(k,v)).join('')+'</div><p>'+hints[tool]+'</p>';
  if(tool==='monster')html+=monsters+select('group',[['','New encounter'],...groups.map(g=>[g.id,g.name])],group);
  if(tool==='stairs')html+='Connect to '+select('to',targets,other);
  if(selected&&tool!=='monster'){
   const {o,k,g}=selected,p=point(selected);
   html+='<h3>'+tools[k]+' · '+p.x.toFixed(1)+', '+p.y.toFixed(1)+'</h3>';
   if(g)html+=monsters+field('hp','HP · blank rolls',o,'number')+select('role',[['','No spellcasting'],['acolyte','Acolyte'],['apprentice','Apprentice']],o.sharedCaster)+
    '<h3>Encounter · '+g.members.length+'</h3>'+field('name','Group name',g)+field('aggro','Trigger (squares)',g,'number')+field('intro','Player introduction',g,'area')+btn('more','Add to this group');
   if(k==='note')html+=field('text','Private note',o,'area');
   if(k==='door')html+=field('closed','Closed',o,'check')+field('locked','Locked',o,'check')+field('secret','Secret',o,'check');
   if(k==='stairs')html+=field('name','Name',o)+select('pair',targets,o.levels.find(x=>x!==level))+field('secret','Secret',o,'check');
   if(k==='light')html+=field('r','Radius (squares)',o,'number')+field('fire','Extinguishable',{fire:o.fire??['hearth','torch','fire','magical-fire','wall-of-fire'].includes(o.kind)},'check');
   if(k!=='start')html+=btn('remove','Delete '+tools[k].toLowerCase());
  }
  if(report)html+='<h3>Checks</h3>'+([...report.errors.map(x=>'Error · '+x),...report.warnings.map(x=>'Warning · '+x)].map(x=>'<p class="de-issue">'+esc(x)+'</p>').join('')||'No issues found.');
  html+='<p class="de-key"><span>━ Walls</span> <span>━ Doors</span> <span>━ Secret</span> <span>━ Locked</span></p>';
  if(data.chapter&&!preview)html+='<h3>Bell of the Watch</h3><p>Gold ! markers are fixed story locations.</p>'+Moathouse.points.filter(p=>p.level===level).map(p=>'<p>'+esc(p.name)+' · '+p.x+', '+p.y+'</p>').join('');
  html+='<h3>Floor</h3>'+field('dark','Dark',l,'check')+'<p>'+l.walls.length+' walls · '+l.doors.length+' doors · '+groups.length+' encounters</p>'+
   '<div class="de-list">'+groups.map(g=>btn('pick-'+data.groups.indexOf(g),g.name+' ('+g.members.length+')')).join('')+'</div>'+
   '<details><summary>Draft and revisions</summary><p>Saved in this browser. Notes stay private. Publishing affects new shared parties only.</p>'+btn('latest','Load published')+btn('original','Original map')+
   (remote?.revision?'<label>Version<input id="de-version" type="number" min="1" max="'+remote.revision+'" value="'+remote.revision+'"></label>'+btn('loadVersion','Copy version to draft'):'')+'</details>';
  panel.innerHTML=html;
  panel.scrollTop=0;
  button(tool)?.classList.add('active');
  draw();
 }
 function walk(restart=false){
  if(!preview||restart){
   const p=data.start;
   preview={...state(p.level),pc:{x:p.x,y:p.y},from:preview?.from||level};
   level=p.level;msg('Test only. Click an accessible square.');
  }else{level=preview.from;preview=null;msg('Draft unchanged.')}
  tool='select';anchor=selected=null;render();
 }
 function step(raw){
  const m=overlay(base,data),pc=preview.pc,lines=geom.barriers(m,preview);
  const door=floor().doors.find(o=>!o.secret&&offset(raw,line(o))<.24);
  const stair=data.stairs.find(t=>!t.secret&&t.levels.includes(level)&&dist(raw,center(t))<.55);
  if(door){
   if(door.locked||dist(pc,centerDoor(door))>2||!geom.clear(lines,pc,centerDoor(door)))return msg('Locked or out of reach.');
   const shut=geom.closed(preview,door);
   preview.doors[geom.doorKey(preview,door)]=!shut;msg(shut?'Door opened.':'Door closed.');
  }else if(stair){
   if(dist(pc,center(stair))>=2)return msg('Move closer to the stairs.');
   level=preview.floor=stair.levels.find(id=>id!==level);
   preview.pc=cell(center(stair));msg(label(level));
  }else{
   preview.monsters=data.groups.flatMap(g=>g.members.map(o=>({...o,hp:1,floor:g.level,g})));
   let p=geom.paths(m,preview,pc,12).find(t=>dist(t,cell(raw))<.01);
   if(!p)return msg('Blocked or beyond 60 ft. Try a nearer square.');
   const path=[];while(p.prev){path.unshift(p);p=p.prev}
   msg('Moved '+path.length*5+' ft.');
   for(const t of path){
    preview.pc={x:t.x,y:t.y};
    const foe=preview.monsters.find(o=>o.floor===level&&dist(t,o)<=o.g.aggro&&geom.clear(lines,t,o));
    if(foe){msg('Encounter · '+foe.g.name+' · '+foe.g.intro);break}
   }
  }
  render();
 }
 function hit(raw){
  if(preview)return step(raw);
  const l=floor(),p=cell(raw),snap={x:Math.round(raw.x*2)/2,y:Math.round(raw.y*2)/2};
  if(tool==='select'||tool==='move'&&!selected){
   selected=objects().reverse().find(z=>z.k==='wall'?offset(raw,z.o)<.18:z.k==='door'?offset(raw,line(z.o))<.22:dist(point(z),raw)<.5);
   report=null;render();msg(selected?(tool==='move'?'Click the destination.':'Select Move to reposition this object.'):'Nothing selected.');return;
  }
  if(tool==='move'){
   const {k,o}=selected;
   change(()=>{
    if(k==='door'||k==='wall'){
     const w=k==='door'?line(o):o,x=snap.x-w[0],y=snap.y-w[1];
     const moved=[snap.x,snap.y,w[2]+x,w[3]+y];
     if(k==='door'){[o.x1,o.y1,o.x2,o.y2]=moved;cutOpening(l,o)}else o.splice(0,4,...moved);
    }else if(k==='stairs'){o.x=p.x-o.w/2;o.y=p.y-o.h/2}
    else Object.assign(o,p);
    tool='select';
   });return;
  }
  if(['wall','door'].includes(tool)){
   if(!anchor){anchor=snap;draw();msg('Click the other end. Esc cancels.');return}
   if(!dist(anchor,snap))return msg('Choose a different endpoint.');
  }
  change(()=>{
   let o,g;
   switch(tool){
    case 'start':o=data.start;Object.assign(o,p,{level});break;
    case 'wall':o=[anchor.x,anchor.y,snap.x,snap.y,'wall'];l.walls.push(o);break;
    case 'door':o={id:Math.max(0,...l.doors.map(d=>d.id))+1,kind:'door',x1:anchor.x,y1:anchor.y,x2:snap.x,y2:snap.y,closed:true,locked:false,secret:false};cutOpening(l,o);l.doors.push(o);break;
    case 'stairs':o={name:'Stairs',levels:[level,other],x:p.x-.5,y:p.y-.5,w:1,h:1,secret:false};data.stairs.push(o);break;
    case 'note':o={...p,level,text:''};notes.push(o);break;
    case 'light':o={...p,r:6,kind:'torch',fire:true};l.lights.push(o);break;
    case 'monster':
     g=data.groups.find(g=>g.level===level&&g.id===group);
     if(!g){g={id:'enc-'+crypto.randomUUID(),level,name:ADNDMonsters.get(kind).name,aggro:4,intro:'Something moves in the shadows.',members:[]};data.groups.push(g)}
     o={...p,type:kind};g.members.push(o);group=g.id;break;
   }
   selected={k:tool,o,g};tool='select';
  });
 }
 function remove(){
  const {k,o,g}=selected;
  const list=({wall:floor().walls,door:floor().doors,light:floor().lights,monster:g?.members,stairs:data.stairs,note:notes})[k];
  if(!list?.includes(o))return;
  change(()=>{list.splice(list.indexOf(o),1);if(g&&!g.members.length)data.groups.splice(data.groups.indexOf(g),1);selected=null;tool='select'});
 }
 function validate(){
  report=inspect(data,base,site,true);render();
  msg(report.errors.length+(report.errors.length===1?' error':' errors')+' · '+report.warnings.length+(report.warnings.length===1?' warning':' warnings'));
  if(report.errors.length||report.warnings.length)q('aside p.de-issue')?.scrollIntoView({block:'center'});
  return !report.errors.length;
 }
 function owner(){
  if(!ref||ADNDParty.me()!==uid||camp!==(ADNDWhere.camp()||PTY.camp))throw Error('Reopen the editor in the correct campaign.');
 }
 async function publish(){
  owner();if(!validate())return;
  const payload=JSON.stringify(data),next=revision+1;
  if(new TextEncoder().encode(payload).length>=140000)throw Error('Map too large. Reduce detail before publishing.');
  if(!confirm('Publish '+SCENES[site].name+' v'+next+' to '+camp+' for new shared expeditions? Existing parties keep their maps. '+report.warnings.length+' warnings.'))return;
  const record={payload,revision:next,updatedAt:firebase.firestore.FieldValue.serverTimestamp()};
  await firebase.firestore().runTransaction(async tx=>{
   const doc=await tx.get(ref);
   if((doc.exists?doc.data().revision:0)!==revision)throw Error('Newer version found. Load published before editing again.');
   tx.set(ref,record);tx.set(ref.collection('history').doc(String(next)),record);
  });
  remote=record;revision=next;save();render();msg('Published v'+next+' · new shared expeditions only.');
 }
 async function replace(k){
  const n=Number(q('#de-version')?.value);
  if(!confirm('Replace this local map draft? Private notes stay on this device.'))return;
  let next=clone(stock);
  if(k!=='original'){
   owner();const doc=await ref.get({source:'server'});
   remote=doc.exists?doc.data():{revision:0};
   if(k==='loadVersion'){
    if(!Number.isInteger(n)||n<1||n>remote.revision)throw Error('Choose an existing revision.');
    next=decode((await ref.collection('history').doc(String(n)).get({source:'server'})).data().payload,base,site);
   }else if(remote.revision)next=decode(remote.payload,base,site);
  }
  revision=remote?.revision||0;
  change(()=>{data=next;level=data.start.level;selected=null;tool='select'});
 }
 function exit(){
  if(!saved&&!confirm('Discard unsaved edits?'))return;
  observer.disconnect();dialog.close();dialog.remove();
 }
 async function handle(k){
  if(busy)return;
  busy=true;
  try{
   if(k==='exit')return exit();
   if(k==='test'||k==='restart'){
    if(!preview&&!validate())return;
    return walk(k==='restart');
   }
   if(k==='plus'||k==='minus'||k==='fit'){zoom=k==='fit'?1:Math.min(5,Math.max(.75,zoom+(k==='plus'?.25:-.25)));render();return}
   if(preview)return;
   if(k==='publish')return await publish();
   if(['latest','loadVersion','original'].includes(k))return await replace(k);
   if(k==='save'){save();render();msg('Draft saved locally.');return}
   if(k==='check')return validate();
   if(k==='undo'||k==='redo'){
    const [src,dst]=k==='undo'?[undo,redo]:[redo,undo];
    if(src.length){dst.push(pack());tool='select';restore(src.pop());msg(k==='undo'?'Undone.':'Redone.')}return;
   }
   if(k==='remove')return remove();
   anchor=null;report=null;
   if(k==='more'){group=selected.g.id;kind=selected.o.type;k='monster'}
   else if(k==='monster')group='';
   if(Object.hasOwn(tools,k)){tool=k;if(k!=='move')selected=null;msg(hints[k])}
   if(k.startsWith('pick-')){const g=data.groups[+k.slice(5)];selected={k:'monster',o:g.members[0],g};tool='select'}
   render();
  }catch(e){msg(e.code==='permission-denied'?'Publishing requires a campaign owner or registered GM and D10 rules.':e.message)}
  finally{busy=false}
 }
 dialog.onclick=e=>{
  if(busy)return;
  const b=e.target.closest('[data-cmd]');if(b)return handle(b.dataset.cmd);
  if(data&&e.target===canvas){
   const r=canvas.getBoundingClientRect();
   hit({x:(e.clientX-r.left)*base.cols/r.width,y:(e.clientY-r.top)*base.rows/r.height});
  }
 };
 dialog.onchange=async e=>{
  const el=e.target,v=el.value,k=el.dataset.field;
  if(busy)return;
  if(el.id==='de-site'){
   if(!saved&&!confirm('Discard unsaved changes?')){el.value=site;return}
   try{await load(v)}catch(err){msg(err.message);busy=false;dialog.querySelector('main').inert=true;q('nav').inert=true}return;
  }
  if(el.id==='de-floor'){level=v;anchor=selected=null;tool='select';render();return}
  if(el.id==='de-grid'){grid=el.checked;draw();return}
  if(el.id==='de-to'){other=v;return}
  if(el.id==='de-group'){group=v;return}
  if(el.id==='de-type'&&tool==='monster'){kind=v;return}
  if(k||['de-type','de-role','de-pair'].includes(el.id)){
   remember();
   const o=k==='dark'?floor():selected.o;
   if(el.id==='de-type')o.type=v;
   else if(el.id==='de-role'){if(v)o.sharedCaster=v;else delete o.sharedCaster}
   else if(el.id==='de-pair')o.levels=[level,v];
   else if(k==='hp'&&!v)delete o.hp;
   else{
    const target=selected?.g&&['name','aggro','intro'].includes(k)?selected.g:o;
    target[k]=el.type==='checkbox'?el.checked:el.type==='number'?Number(v):v;
    if(k==='locked'&&o.locked){o.closed=true;q('[data-field=closed]').checked=true}
    if(k==='closed'&&!o.closed){o.locked=false;q('[data-field=locked]').checked=false}
   }
   button('undo').disabled=false;button('redo').disabled=true;draw();
   try{save();msg('Draft saved on this device.')}catch{msg('Storage full. Draft not saved.')}
  }
 };
 dialog.onkeydown=e=>{
  e.stopPropagation();
  if(!data||busy||e.target.matches('input,textarea,select'))return;
  if((e.ctrlKey||e.metaKey)&&['z','y','s'].includes(e.key.toLowerCase())){
   e.preventDefault();handle(e.key==='s'?'save':e.shiftKey||e.key==='y'?'redo':'undo');
  }
  if(e.key==='Delete'&&selected&&!preview)handle('remove');
 };
 dialog.oncancel=e=>{e.preventDefault();if(busy)return;if(preview)walk();else if(anchor||selected||tool!=='select')handle('select');else exit()};
 const observer=new ResizeObserver(draw);observer.observe(q('#de-scroll'));
 try{await load(site)}catch(e){msg(e.message);busy=false}
}
root.DungeonEditor={open,reference,decode,inspect,original,cutOpening};
})(globalThis);
