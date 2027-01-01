// EF14. The expedition leader burns a compact inventory mirror in the order
// transaction. Only the owner applies a committed mirror to the actual sheet.
globalThis.GHSharedLighting=(()=>{
 'use strict';
 const E=GHEffects,L=GHLighting;
 const names={t:'Torch',l:'Lantern',b:'Bullseye lantern',o:'Oil'};
 const kind=r=>r.treasure?'':/^torch/i.test(r.name)?'t':/lantern/i.test(r.name)?
   (/bull'?s?-?eye/i.test(r.name)?'b':'l'):/^oil \(lamp\)|^(flask of )?oil$/i.test(r.name)?'o':'';
 const finite=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
 const check=ok=>{if(!ok)throw Error('Invalid shared light supplies. Check the owning sheet and rejoin.')};
 const carried=c=>c.items.filter(r=>kind(r)&&(r.qty??1)>0&&L.carried(c.items,r));
 function identify(c){
  let dirty=false;
  for(const r of carried(c))if(!r._id){r._id=E.newId();dirty=true}
  return dirty;
 }
 function magic(c,at){
  const e=(c.fx||[]).find(e=>e.k==='light'&&!e.off&&e.until>at&&(!e.lightFx||e.lightFx.status==='active'));
  if(!e)return null;
  return [e.lightFx?.id||E.newId(),e.lightFx?.startedAt??at*10,e.until*10];
 }
 function project(c,at){
  const rows=carried(c).map(r=>{
   const k=kind(r),st=r.st,fx=st?.lightFx;
   return [String(r._id),k,+(r.qty??1),k==='o'?0:k==='t'?(st?+st.burn||0:60):+st?.fuel||0,
    !!r.in,st?.lit?(fx?[fx.id,fx.startedAt,fx.expiresAt]:true):false];
  });
  return {at,rows,preferTorch:!!c.useTorch,magic:magic(c,at)};
 }
 function spell(p,id){
  if(!p)return null;
  const [key,start,end]=p;
  check(typeof key==='string'&&key.length&&finite(start,Number.MAX_SAFE_INTEGER)&&finite(end,Number.MAX_SAFE_INTEGER)&&end>start);
  const fx=E.instance(id,{type:'spell_light',sourceId:id,duration:end-start,data:{radiusFt:20}},start);
  fx.id=key;return fx;
 }
 function adopt(h,p,minute){
  check(Array.isArray(p.rows)&&finite(p.at,Number.MAX_SAFE_INTEGER));
  const items=[],ids=new Set();
  const book=h.lighting={revision:E.newId(),at:minute,items,stock:[],preferTorch:!!p.preferTorch,magic:spell(p.magic,h.id),spent:[]};
  for(const [id,k,qty,v,packed,on] of p.rows){
   check(typeof id==='string'&&id.length&&!ids.has(id)&&Object.hasOwn(names,k)&&finite(qty,Number.MAX_SAFE_INTEGER)&&qty>0&&finite(v,k==='t'?60:240));
   ids.add(id);
   const r={_id:id,name:names[k],qty,packed:!!packed};
   book.stock.push([id,k,qty]);
   if(k!=='o'&&(k!=='t'||v!==60||on))r.st=k==='t'?{burn:v}:{fuel:v};
   if(on){
    check(k!=='o'&&v>0&&!items.some(L.lit));
    r.st.lit=true;
    const fx=L.ignite({_id:h.id},r,minute);
    if(Array.isArray(on)&&on[2]===fx.expiresAt&&on[1]<=minute*10&&finite(on[1],Number.MAX_SAFE_INTEGER)&&typeof on[0]==='string'&&on[0]){
     fx.id=on[0];fx.startedAt=on[1];fx.duration=fx.expiresAt-on[1];
    }
   }
   items.push(r);
  }
  items.sort((a,b)=>Number(a.packed)-Number(b.packed));
  sync(h);
 }
 function sync(h){
  const b=h.lighting,r=b?.items.find(L.lit);
  h.lit=!!r;h.lamp=r?r.st.lightFx.data.radiusFt/5:0;
  if(b?.magic&&b.magic.expiresAt<=b.at*10)b.magic=null;
 }
 const fuel=r=>r.st?.burn??r.st?.fuel??60;
 const oil=b=>b.items.filter(r=>kind(r)==='o').reduce((n,r)=>n+r.qty,0);
 function choices(h){
  const b=h.lighting;
  if(!b)return [];
  const r=b.items.find(L.lit);
  if(r)return [r];
  const torch=b.items.find(r=>kind(r)==='t'&&r.st?.burn>0)||b.items.find(r=>kind(r)==='t'&&!r.st);
  const rows=b.items.filter(r=>['l','b'].includes(kind(r))&&(fuel(r)||oil(b)));
  if(torch)b.preferTorch?rows.unshift(torch):rows.push(torch);
  return rows;
 }
 function options(h){
  const b=h.lighting;
  return choices(h).map((r,i)=>[i?'item:'+b.items.indexOf(r):'toggle',(h.lit?'Extinguish ':'Light ')+r.name+' · '+(fuel(r)?fuel(r)+' min':'use 1 pint')]);
 }
 function toggle(h,value){
  const b=h.lighting,lit=b.items.find(L.lit);
  b.revision=E.newId();
  if(lit){lit.st.lit=false;delete lit.st.lightFx;sync(h);return}
  const opts=options(h);
  check(opts.some(([id])=>id===value));
  let r=choices(h)[opts.findIndex(([id])=>id===value)];
  if(kind(r)==='t'){
   if(r.qty>1){
    r.qty--;r={...r,qty:1,parent:r._id,_id:E.newId()};b.items.push(r);b.stock.push([r._id,"t",1]);
   }
   r.st??={burn:60};
  }else if(!r.st.fuel){
   const o=b.items.find(r=>kind(r)==='o');
   check(o);if(!--o.qty)b.items.splice(b.items.indexOf(o),1);
   r.st.fuel=240;
  }
  r.st.lit=true;r.packed=false;L.ignite({_id:h.id},r,b.at);sync(h);
 }
 function advance(h,to,log){
  const b=h.lighting;
  if(!b||to<=b.at)return;
  const notes=[];
  L.burn({_id:h.id,items:b.items,characterName:h.name},b.at,to,notes,b.spent);
  b.at=to;b.revision=E.newId();sync(h);
  for(const n of notes)log(n.text);
 }
 function apply(c,b){
  // Absolute balances make skipped revisions and reconnects idempotent.
  const rows=new Map(c.items.map(r=>[String(r._id),r]));
  for(const r of b.items.filter(r=>r.parent)){
   if(rows.has(r._id))continue;
   const parent=rows.get(r.parent);
   check(parent&&kind(parent)==='t'&&kind(r)==='t');
   const one={...parent,_id:r._id,qty:1,in:null,st:{}};
   c.items.push(one);rows.set(r._id,one);
  }
  for(const [id,k,qty] of b.stock){
   const row=rows.get(id);
   if(!row)continue;
   check(kind(row)===k);
   const current=b.items.find(r=>r._id===id);
   if(!current){
    check(k==='t'||k==='o');c.items.splice(c.items.indexOf(row),1);
   }else{check(current.qty<=qty);row.qty=current.qty}
  }
  for(const r of b.items){
   const row=rows.get(r._id);check(row&&kind(row)===kind(r));
   if(!r.st)continue;
   const st=row.st??={};
   delete st.lightFx;
   if(r.st.lightFx)st.lightFx=structuredClone(r.st.lightFx);
   const key=kind(r)==='t'?'burn':'fuel';
   st[key]=r.st[key];st.lit=!!r.st.lit;
   if(r.st.travelThrough!=null)st.travelThrough=r.st.travelThrough;
   if(st.lit)row.in=null;
  }
 }
 return {identify,project,adopt,magic,spell,options,toggle,advance,apply,sync,oil};
})();
