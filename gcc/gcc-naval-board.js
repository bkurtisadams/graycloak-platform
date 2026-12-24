import {terrain,tiles,strikeType} from './gcc-deck.js?v=1517bf3a';
const deckCss=`
#naval .planks{display:grid;grid-template-columns:repeat(15,1fr);grid-template-rows:repeat(9,1fr);flex:none;width:100%;max-width:165cqh;aspect-ratio:15/9;gap:1px;margin:auto;align-self:flex-start}
#naval .ocean{container-type:size;display:flex;background:repeating-linear-gradient(170deg,#103844,#103844 10px,#143e4b 12px);overflow:auto}
#naval .planks button{position:relative;border:0;border-radius:1px;padding:0;min-height:0;display:grid;place-items:center;background:repeating-linear-gradient(#705137,#705137 27%,#593f2b 31%,#79573a 33%);container-type:size}
#naval .planks .plank{background:repeating-linear-gradient(90deg,#b28952,#b28952 20%,#7d5d37 23%)}
#naval .planks button:disabled{opacity:1}
#naval .planks button:enabled:hover{outline:2px solid #fff;z-index:1}
#naval .planks .canMove{box-shadow:inset 0 0 0 2px #8ee4c9;background:#296956}
#naval .planks .canHit{box-shadow:inset 0 0 0 3px #ffae78;background:#923c27}
#naval .planks .chosen{background:#d5a054;box-shadow:inset 0 0 0 3px #ffe69a}
#naval .pawn{display:grid;place-items:center;border-radius:100%;width:80%;height:80%;font:bold 33cqmin Georgia;background:#123539;color:#a4f0dc;border:2px solid;box-shadow:0 2px 3px #20170c}
#naval .pawn.foe{background:#5d2820;color:#ffb08a}#naval .pawn.hero{background:#402c4f;color:#ffe19b}
#naval .pawn.spent{opacity:.55}#naval .planks i{position:absolute;bottom:2%;left:10%;height:7%;background:#83ebb2}
#naval .planks .cargo{background:#4c321e;color:#d1a16e;box-shadow:inset 0 0 0 3px #996e45;font-size:14px}
#naval .planks .mast{background:radial-gradient(circle,#503420 46%,#c59a60 48%,#352117 56%,#79573a 60%)}
#naval .pcStats{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:8px 0}
#naval .pcStats input,#naval .pcStats select{display:block;width:100%}
@media(max-width:780px){#naval .planks{min-width:500px}#naval .sea.boarding{grid-template-rows:315px auto 82px}}
`;
const deckAlly=u=>!u.side&&u.hp>0&&!u.done;
function deckView(b,a){
  const d=b.deck,live=d.tokens.filter(u=>u.hp>0),ready=live.filter(deckAlly);
  const steps=tiles(d,a),tag=u=>u.hero?'★'+(u.id+1):u.name.split(' ').pop();
  const stats=u=>esc(u.name)+' · '+u.hp+'/'+u.max+' HP';
  const cells=[];
  for(let y=0;y<9;y++)for(let x=0;x<15;x++){
    const type=terrain(x,y),u=live.find(t=>t.x===x&&t.y===y);
    if(type==='water'){cells.push('<span></span>');continue;}
    const can=steps.some(t=>t.x===x&&t.y===y),hit=strikeType(d,a,u);
    const action=can?'data-key="deckMove" data-x="'+x+'" data-y="'+y+'"':
      hit?'data-key="deckStrike" data-victim="'+u.id+'"':u&&deckAlly(u)?'data-pick="'+u.id+'"':'disabled';
    const title=u?(hit?hit+' · ':'')+stats(u):can?'Move here':type;
    cells.push(`<button ${action} title="${title}" aria-label="${title}" class="${type} ${can?'canMove':hit?'canHit':a&&a===u?'chosen':''}">
      ${u?`<span class="pawn ${u.side?'foe':u.hero?'hero':''} ${u.done&&!u.side?'spent':''}">${tag(u)}</span><i style="width:${80*u.hp/u.max}%"></i>`:type==='cargo'?'×':''}</button>`);
  }
  return `<article><header><h2>Boarding · ${esc(b.units[0].name)}</h2><small>Deck round ${d.round} · Initiative ${d.ours} / ${d.theirs} · ${d.enemyFirst?'Enemy':'Allies'} first</small><span class="grow"></span><button data-close>Close</button></header>
  <main><div class="sea boarding"><div class="ocean"><div class="planks">${cells.join('')}</div></div>
  <div class="row helm"><small class="grow">${a?stats(a)+' · '+(a.moved?'Moved':'Ready'):'No actions left'} · 5 ft/square · Naval round paused</small>
  <button data-key="deckGuard" ${a?'':'disabled'}>Guard +2</button></div>
  <div class="log">${b.log.map(e=>'<div>'+esc(e.text)+'</div>').join('')}</div></div>
  <aside><section><b>${esc(b.units[d.target].name)}</b><p>${b.units[0].crew} hands · ${b.units[d.target].crew} enemies</p>
  <small>Pick a friendly token. Move up to four squares in green. Click an orange target to attack. Engaged fighters must fight or guard. Heroes can shoot before moving with a clear line.</small></section>
  <section><b>Ready · ${ready.length}</b>
  ${ready.map(u=>`<button class="order ${a===u?'sel':''}" data-pick="${u.id}">${u.hero?tag(u)+' ':''}${esc(u.name)}<small>${u.hp} HP · AC ${u.ac}</small></button>`).join('')}
  </section><small>End round lets remaining allies move and fight automatically. Crossing onto the other deck costs 2 to attack and defense that round. A crew surrenders at 3 to 1.</small>
  <p><button data-key="deckYield">Surrender ship</button></p></aside></main>
  <footer><span class="grow" role="status">Saved · ${ready.length} ready</span><button class="primary" data-key="deckEnd">End round →</button></footer></article>`;
}
import {create,step,result,orders,speed,dist,xy,moves,weapons} from './gcc-naval.js?v=34696a3d';
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const css=`
#naval{color:#f3e9cf;background:#101d22;border:1px solid #95815b;border-radius:12px;width:min(1260px,96vw);height:min(850px,94dvh);max-width:98vw;max-height:98dvh;margin:auto;padding:0;box-shadow:0 18px 80px #0009;font:15px/1.36 Georgia,serif;color-scheme:dark}
#naval::backdrop{background:#080c10c9}#naval *{box-sizing:border-box}
#naval article{height:100%;display:grid;grid-template-rows:auto 1fr auto}
#naval header,#naval footer,#naval .row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
#naval header,#naval footer{padding:12px 16px;background:#172528}
#naval header{border-bottom:1px solid #846d49}#naval footer{border-top:1px solid #635639}
#naval h2{margin:0;font:normal 22px Georgia;color:#ffd693}
#naval small,#naval label,#naval summary{font:13px/1.35 system-ui;color:#c2d2d0}
#naval summary{cursor:pointer;color:#edc483}#naval b{color:#f0c787}#naval .grow{flex:1}
#naval main{display:grid;grid-template-columns:minmax(0,1fr) 300px;min-height:0}
#naval .sea{display:grid;grid-template-rows:minmax(0,1fr) auto 118px;min-width:0;min-height:0}
#naval svg{display:block;width:100%;height:100%;background:#103844}
#naval aside{border-left:1px solid #5a5946;padding:14px;overflow:auto}
#naval section{padding-bottom:12px;margin-bottom:12px;border-bottom:1px solid #39423b}
#naval button,#naval select,#naval input{border-radius:5px;background:#20353a;border:1px solid #667677;color:#fcf0d8;padding:8px;font:14px system-ui;min-width:0}
#naval button{cursor:pointer}#naval button:hover:enabled,#naval button.sel{border-color:#ffd58d;background:#345557}
#naval button:disabled{opacity:.51;cursor:default}#naval button.primary{background:#eec17a;color:#1a1a16;border-color:#fada98;font-weight:650}
#naval .order{display:flex;align-items:center;justify-content:space-between;text-align:left;gap:6px;width:100%;margin-top:6px}
#naval .order small{text-align:right;font-size:12px}#naval .helm{padding:8px 12px;background:#1b3136}
#naval .log{overflow:auto;padding:9px 14px;background:#0a161b;color:#d7ded5;font:14px/1.55 Georgia}
#naval .log span{color:#dbb574;font:11px system-ui;margin-right:9px}
#naval .bar{background:#384548;height:5px;margin:6px 0;border-radius:4px;overflow:hidden}
#naval .bar i{display:block;height:100%;background:#7dd1b8}
#naval .red i{background:#e68e72}#naval [data-t],#naval [data-q]{cursor:pointer}#naval [data-q]:hover{fill:#b6ffdb88}
#naval [role=status]{font:13px system-ui;color:#d9c6a1}
@media(max-width:780px){#naval main{display:block;overflow:auto}#naval .sea{grid-template-rows:clamp(260px,48vh,470px) auto 82px}#naval aside{overflow:visible}#naval header,#naval footer{padding:7px}#naval h2{font-size:17px}}
`;
const point=u=>xy(u).map(n=>n*48);
const polygon=(x,y,r)=>Array.from({length:6},(_,i)=>[x+r*Math.sin(i*Math.PI/3),y+r*Math.cos(i*Math.PI/3)].join(',')).join(' ');
const living=u=>u.hull>0&&u.crew>0&&!u.taken;
const status=u=>[u.fire?'Fire':'',u.leak?'Leaking':'',u.mast?'Mast down':'',u.disabled?'Weapon damaged':'',u.linked?'Grappled':''].filter(Boolean).join(' · ');
function token(u,i,chosen){
  const [x,y]=point(u),color=i?'#ff9d7d':'#9af4dd';
  const symbol=u.kind==='beast'?'<path d="M-18 8Q-6 -28 6 0T20 -8Q12 22 -3 5T-18 8" fill="#ad6954" stroke="#ffc1ad"/>':
    u.kind==='shore'?'<path d="M0 -16L16 12H-16Z" fill="#a46447" stroke="#ffd09a"/>':
    `<g transform="rotate(${u.heading})">
      <path d="M-20 -7 Q4 -15 23 0 Q4 15 -20 7 Z" fill="#472d21" stroke="${color}" stroke-width="2"/>
      <path d="M-17 0H22 M-11 -8V8 M3 -11V11 M13 -6V6" stroke="#d2a66b" stroke-width="2"/>
      <path d="M-11 -8 Q-1 0 -11 8L-5 5Q0 0 -5 -5Z M3 -11 Q15 0 3 11L9 8Q15 0 9 -8Z" fill="${i?'#d47454':'#fff2c7'}" stroke="#402d20"/>
      <path d="M22 -4L30 0L22 4Z" fill="${color}"/></g>`;
  return `<g transform="translate(${x},${y})" ${i?'data-t="'+i+'"':''}><title>${esc(u.name)}</title>
    <circle r="23" fill="#09242b" stroke="${color}" stroke-width="${chosen?2.8:1}" stroke-dasharray="${chosen?'5 3':'none'}"/>
    ${symbol}<text y="-15" x="-18" fill="${color}" stroke="#09242b" stroke-width="3" paint-order="stroke" font-family="system-ui" font-size="13" font-weight="bold">${i||'★'}</text>
    <rect x="-15" y="15" width="30" height="4" fill="#270d09"/><rect x="-15" y="15" width="${30*u.hull/u.max}" height="4" fill="${color}"/></g>`;
}
function chart(b,index,arc){
  const p=b.units[0],t=b.units[index],list=moves(b);
  const points=b.units.filter(living).concat(list,p).map(point);
  const [x,y]=point(p),[tx,ty]=point(t||p);
  const xs=points.map(pt=>pt[0]),ys=points.map(pt=>pt[1]);
  const cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2;
  const rect=document.querySelector('#naval .sea svg')?.getBoundingClientRect();
  const ratio=rect?.height?rect.width/rect.height:1.72;
  const width=Math.max(710,Math.max(...xs)-Math.min(...xs)+170);
  const h=Math.max(width/ratio,Math.max(...ys)-Math.min(...ys)+180,390),w=h*ratio;
  const left=cx-w/2,top=cy-h/2;
  const weapon=weapons[arc],radius=weapon.max*48/30;
  const half=weapon.arc*Math.PI/360,ex=radius*Math.cos(half),ey=radius*Math.sin(half);
  const cone=arc==='bow'?`<circle r="${radius}"/>`:`<path d="M0 0 L${ex} ${-ey} A${radius} ${radius} 0 0 1 ${ex} ${ey}Z"/>`;
  let terrain='';
  for(let r=Math.floor(top/41.57)-1;r<=Math.ceil((top+h)/41.57)+1;r++){
    for(let q=Math.floor(left/48-r/2)-1;q<=Math.ceil((left+w)/48-r/2)+1;q++){
      const [a,d]=point({q,r}),bank=b.river&&Math.abs(r)>3;
      terrain+=`<polygon points="${polygon(a,d,27.71)}" fill="${bank?'url(#land10)':'none'}" stroke="${bank?'#857849':'#6db5be44'}"/>`;
    }
  }
  return `<svg viewBox="${left} ${top} ${w} ${h}" aria-label="Naval battle map. Each hex is 30 yards.">
    <defs><pattern id="waves10" width="106" height="62" patternUnits="userSpaceOnUse">
      <path d="M4 10q6 4 12 0t12 0M16 14h9M58 40q7 3 14 0t14 0M72 44h9" stroke="#9dd8d42a" fill="none"/></pattern>
      <pattern id="land10" width="24" height="19" patternUnits="userSpaceOnUse"><rect width="24" height="19" fill="#444e39"/><path d="M3 11l4 -6 4 6M15 17l3 -5 3 5" fill="none" stroke="#9c945d66"/></pattern>
      <radialGradient id="water10"><stop stop-color="#1c5963"/><stop offset="1" stop-color="#103844"/></radialGradient></defs>
    <rect x="${left}" y="${top}" width="${w}" height="${h}" fill="url(#water10)"/>
    <rect x="${left}" y="${top}" width="${w}" height="${h}" fill="url(#waves10)"/>${terrain}
    <g transform="translate(${x},${y}) rotate(${p.heading})" fill="#e6bd6416" stroke="#ffd18a70" stroke-dasharray="6 5">${cone}
      ${weapon.min>30?'<circle r="'+weapon.min*1.6+'" fill="none"/>':''}</g>
    <path d="M${x} ${y} L${tx} ${ty}" stroke="#ffd997" stroke-dasharray="4 5"/>
    ${list.map(m=>`<polygon data-q="${m.q}" data-r="${m.r}" points="${polygon(...point(m),25)}" fill="#69efcc40" stroke="#83ecd2"><title>Move ${m.cost*30} yards</title></polygon>`).join('')}
    ${b.units.map((u,i)=>living(u)||!i?token(u,i,index===i):'').join('')}
    <g transform="translate(${left+42},${top+50})"><circle r="23" fill="#142d31" stroke="#bbac7d"/>
      <path d="M0 -21 L7 0L0 20L-7 0Z" fill="#dbc18b"/><path d="M0 0V20L7 0Z" fill="#4e6f70"/>
      <text text-anchor="middle" y="-27" fill="#ffe7b8">N</text></g>
    <text x="${left+12}" y="${top+h-14}" font-size="14" fill="#f8ebcb">30 yd / hex · ${esc(weapon.label)} arc</text>
  </svg>`;
}
function stats(u,enemy=false){
  return `<b>${esc(u.name)}</b><div class="bar ${enemy?'red':''}"><i style="width:${100*u.hull/u.max}%"></i></div>
    <small>${u.kind==='beast'?'HP':'Hull'} ${u.hull}/${u.max}${u.kind==='beast'?'':' · Crew '+u.crew+'/'+u.full} ${esc(status(u))}</small>`;
}
export function open({voyage,name,roster,commit,finish}){
  const d=document.createElement('dialog');
  d.id='naval';
  let b=voyage.pendingEncounter.naval||create(voyage,name),target=1,arc=b.units[0].kind==='boat'?'bow':'bolt',busy=false;
  document.body.append(d);
  d.onclose=()=>d.remove();
  d.oncancel=e=>{if(busy)e.preventDefault();};
  d.onkeydown=e=>e.stopPropagation();
  let selected=null;
  function render(){
    if(b.deck){
      const ready=b.deck.tokens.filter(deckAlly);
      const a=ready.find(t=>t.id===selected)||ready[0];
      selected=a?.id;
      const left=d.querySelector('.ocean')?.scrollLeft||0;
      d.innerHTML='<style>'+css+deckCss+'</style>'+deckView(b,a);
      d.querySelector('.ocean').scrollLeft=left;
      return;
    }
    selected=null;
    const p=b.units[0],enemies=b.units.map((u,i)=>i&&living(u)?i:0).filter(Boolean);
    if(!enemies.includes(target))target=enemies[0]||0;
    const t=b.units[target],done=b.outcome,summary=done?result(b):null;
    const inactive=p.acted||p.turned||p.linked||done;
    const opts=roster.filter(pc=>!b.heroes.some(h=>h.id===pc.charId));
    const scroll=d.querySelector('aside')?.scrollTop||0;
    d.innerHTML=`<style>${css+deckCss}</style><article>
      <header><h2>${esc(name)}</h2><small>Round ${b.round} · ${esc(b.hex)} · ${esc(b.water||'sea')}</small>
        <span class="grow"></span><small>Wind from ${esc(b.wind.direction)} · ${b.wind.speed} mph</small><button data-close>Close</button></header>
      <main><div class="sea">${chart(b,target,arc)}
        <div class="row helm"><button data-key="port" ${inactive?'disabled':''}>↶ Port</button><button data-key="starboard" ${inactive?'disabled':''}>Starboard ↷</button>
        <small class="grow">${p.acted?'Crew action spent':Math.max(0,speed(b,p)-p.spent)+' hexes left'} · ${p.linked?'Grappled · End round uses quick boarding':p.acted?'End round to continue':moves(b).length?'Select a green hex to move':'Turn or hold position'}</small>
        <select aria-label="Show firing arc" id="nav-arc">${Object.entries(weapons).filter(([k])=>k!=='stone'||p.catapult).map(([k,w])=>'<option value="'+k+'" '+(arc===k?'selected':'')+'>'+w.label+'</option>').join('')}</select></div>
        <div class="log">${b.log.map(e=>'<div><span>R'+e.round+'</span>'+esc(e.text)+'</div>').join('')}</div>
      </div><aside><section>${stats(p)}<br><small>${p.ammo} artillery rounds · ${p.ready>b.round?'Ready round '+p.ready:'Ready'}</small></section>
      ${done?`<h2>${esc(done)}</h2><p>${summary.damage} hull damage · ${summary.losses} crew lost</p>
        ${summary.captives?'<p>Prisoners · '+summary.captives+'</p>':''}
        ${summary.prizes.length?'<p>Prizes · '+esc(summary.prizes.join(', '))+'</p>':''}
        ${b.heroes.filter(h=>h.hp!=null).map(h=>'<p>'+esc(h.name)+' · '+h.startHp+' → '+h.hp+' HP'+(!h.hp?' · down':'')+'</p>').join('')}
        ${b.heroes.length?'<small>HP carries forward on this campaign ship. Update character sheets manually.</small>':''}
        ${done==='Won'?'<label>Appraised loot or prize sale (gp)<input type="number" style="width:100%" id="nav-loot" min="0" max="1000000" step="1" value="0"></label><small>Queued for posting in Voyage Ledger.</small>':''}
        ${done==='Ship lost'?'<p>Abandon ship. Apply the result, then open survivor recovery on the Voyage tab.</p>':''}
        <p>Apply once to record this outcome and return to Voyage.</p>`:`
        <section><select id="nav-target" aria-label="Target" style="width:100%;margin-bottom:8px">${enemies.map(i=>'<option value="'+i+'" '+(target===i?'selected':'')+'>'+i+' · '+esc(b.units[i].name)+' · '+dist(p,b.units[i])*30+' yd</option>').join('')}</select>
        ${stats(t,true)}</section>
        <small>CREW ORDER · ${dist(p,t)*30} yd</small>
        ${orders(b,t).map(o=>'<button class="order" data-key="'+o.key+'" '+(o.why?'disabled':'')+'>'+esc(o.label)+'<small>'+esc(o.detail)+'</small></button>').join('')}
        <section style="margin-top:14px"><b>Heroes aboard</b>
        ${b.heroes.map((hero,i)=>`<div>${esc(hero.name)} ${hero.hp===0?'· down':hero.used===b.round?'· acted':`<button data-hero="${i}" data-mode="shoot" ${dist(p,t)>6?'disabled':''}>Shoot</button> <button data-hero="${i}" data-mode="aid" ${p.fire||p.leak||p.disabled?'':'disabled'}>Aid</button>`}</div>`).join('')}
        ${b.round===1&&!b.deckStarted&&opts.length&&b.heroes.length<12?`<details><summary>Assign a PC on deck</summary><select aria-label="PC aboard" id="nav-pc" style="width:100%">${opts.map(pc=>'<option value="'+esc(pc.charId)+'">'+esc(pc.name)+'</option>').join('')}</select>
          <small id="nav-hp-source"></small><div class="pcStats">
          <label>THAC0<input required id="nav-thaco" type="number" min="1" max="25"></label>
          <label>Current HP<input required id="nav-hp" type="number" min="0" max="999"></label>
          <label>AC<input required id="nav-ac" type="number" min="-20" max="10"></label>
          <label>Melee<select id="nav-die">${[4,6,8,10,12].map(n=>'<option value="'+n+'" '+(n===8?'selected':'')+'>1d'+n+'</option>').join('')}</select></label></div> <button data-add>Assign</button></details>`:''}
        <small>Bow or damage control once per round. Character sheets stay unchanged.</small></section>
        <details><summary>How to fight</summary><p>Move first, then issue one crew order. Turn 30° instead of shooting. The gold sector shows your bow arc. Choose the target by number. End Round lets opponents move and attack.</p>
        <p>Ballista and bows hit crew. Catapults damage hull. Grapple at adjacent hexes to board. Choose Fight on deck for individual combat or Quick boarding for OSRIC attack rolls or BATTLESYSTEM for 20+ hands. Escape is harder at close range.</p></details>
        <button data-key="surrender">Surrender</button>`}
      </aside></main>
      <footer><span class="grow" role="status">${voyage.pendingEncounter.naval?'Orders saved with the ship.':'First order starts tactical play.'}</span>
        ${done?'<button class="primary" data-apply>Apply result</button>':'<button class="primary" data-key="end">End round →</button>'}</footer></article>`;
    d.querySelector('aside').scrollTop=done?0:scroll;
    fillStats();
  }
  function fillStats(){
    const field=d.querySelector('#nav-pc');
    if(!field)return;
    const pc=roster.find(x=>x.charId===field.value);
    d.querySelector('#nav-hp-source').textContent=pc?.voyageHp!=null?
      'Voyage '+pc.voyageHp+' HP · sheet '+(pc.sheetHp??'unknown')+'. Verify healing. Zero HP means down.':
      'Verify current stats before assigning.';
    for(const k of ['hp','ac','thaco'])d.querySelector('#nav-'+k).value=pc?.[k]??({hp:8,ac:7,thaco:20})[k];
  }
  d.onchange=e=>{
    if(busy)return;
    if(e.target.id==='nav-pc')fillStats();
    if(e.target.id==='nav-arc'){arc=e.target.value;render();}
    if(e.target.id==='nav-target'){target=Number(e.target.value);render();}
  };
  d.onclick=async e=>{
    const el=e.target.closest('button,[data-q],[data-t]');
    if(!el||busy)return;
    const a=el.dataset;
    if('close' in a)return d.close();
    if(a.t){target=+a.t;return render();}
    if('pick' in a){selected=+a.pick;return render();}
    if((a.key==='surrender'||a.key==='deckYield')&&!confirm('Surrender the ship?'))return;
    const status=d.querySelector('[role=status]');
    try{
      busy=true;status.textContent='Saving…';
      if('apply' in a){
        const loot=d.querySelector('#nav-loot');
        if(loot&&!loot.reportValidity()){status.textContent='Check the gp amount.';return;}
        await finish(result(b),Number(loot?.value||0));
        d.close();return;
      }
      let next;
      if(b.deck){
        next=step(b,{key:a.key,actor:selected,x:+a.x,y:+a.y,victim:+a.victim});
      }else if('add' in a){
        const pc=roster.find(x=>x.charId===d.querySelector('#nav-pc').value);
        const thaco=d.querySelector('#nav-thaco');
        const hp=d.querySelector('#nav-hp'),ac=d.querySelector('#nav-ac');
        if(!pc||![thaco,hp,ac].every(el=>el.reportValidity()))throw Error('Check the PC stats.');
        next=structuredClone(b);
        next.heroes.push({id:pc.charId,name:pc.name,thaco:thaco.valueAsNumber,hp:hp.valueAsNumber,startHp:hp.valueAsNumber,ac:ac.valueAsNumber,die:+d.querySelector("#nav-die").value});
      }else{
        const cmd='q' in a?{key:'move',q:+a.q,r:+a.r}:'hero' in a?
          {key:'hero',id:b.heroes[+a.hero].id,mode:a.mode,target}:{key:a.key,target};
        next=step(b,cmd);
      }
      await commit(next);
      b=next;render();
    }catch(err){status.textContent=err.message;}
    finally{busy=false;}
  };
  render();d.showModal();
  const fit=()=>{const svg=d.querySelector('svg');if(svg&&d.open)svg.outerHTML=chart(b,target,arc);};
  fit();
  const observer=new ResizeObserver(fit);
  observer.observe(d);d.addEventListener('close',()=>observer.disconnect());
}
