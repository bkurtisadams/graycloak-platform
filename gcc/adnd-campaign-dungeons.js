// RD3 house rule. Only complete weeks outside a named dungeon count.
// A campaign tick is one OSRIC segment. GCC-only campaigns keep Greyhawk minutes.
window.DungeonRenewal=(()=>{
  const week=7*1440;
  function clock(campaign,pc){
    const tick=campaign?.worldTick;
    if(Number.isSafeInteger(tick)&&tick>=0)return {source:'world',minute:tick/10};
    if(typeof getClock!=='function')return null;
    const minute=absMin(getClock(pc));
    return Number.isSafeInteger(minute)?{source:'greyhawk',minute}:null;
  }
  // Store outstanding checks on deeper floors until their geometry is built.
  // A resume never spawns monsters around the saved party.
  function arrive(saved,now,resume){
    const r=saved||{serial:0,due:0,rooms:{}};
    if(!Number.isSafeInteger(r.serial)||r.serial<0||!Number.isInteger(r.due)||r.due<0||r.due>52||
       !r.rooms||typeof r.rooms!=='object'||Array.isArray(r.rooms))throw Error('Invalid restocking record.');
    if(now && r.source===now.source){
      if(!resume && r.away && Number.isFinite(r.minute)){
        r.due=Math.min(52,r.due+Math.max(0,Math.floor(Math.round((now.minute-r.minute)*10)/(week*10))));
      }
      r.minute=Math.max(now.minute,r.minute||0);
    }else if(now)Object.assign(r,now);
    r.away=false;
    return r;
  }
  function depart(r,now){
    if(!now)return;
    r.minute=r.source===now.source?Math.max(now.minute,r.minute||0):now.minute;
    r.source=now.source;
    r.away=true;
  }
  const id=(base,n)=>n?base+'-v'+n:base;
  function populate(level,rooms,foes,r,seed,inside,politics,auto=false,visitors=[]){
    const manual=r.manual===true;
    if(!r.due&&!manual)return 0;
    delete r.manual;
    const prefix='L'+level+'-';
    const present=Object.entries(foes).filter(([k,v])=>k.startsWith(prefix)&&Array.isArray(v))
      .flatMap(([,v])=>v).filter(f=>f&&!f.dead&&!f.fled).concat(visitors);
    const eligible=[];
    for(const {p,poly} of rooms){
      const base=prefix+'r'+p.id, stock=p.stock;
      if(!stock.monster?.osricId || stock.start || stock.stairs || stock.unique || stock.quest || stock.scripted ||
          stock.monster.unique || stock.boss || p.item?.sealed)continue;
      const group=id(base,r.rooms[base]), members=foes[group];
      if(!Array.isArray(members)||!members.length||!members.every(f=>f&&(f.dead||f.fled)))continue;
      if(present.some(f=>inside(f.x,f.y,poly)))continue;
      eligible.push({base,group});
    }
    let total=0;
    function restock({base,group},generation){
      const old=r.rooms[base];
      r.rooms[base]=generation;
      if(politics?.replace(base,group)===false){
        if(old)r.rooms[base]=old;else delete r.rooms[base];
        return false;
      }
      delete foes[group];total++;
      return true;
    }
    if(manual){
      for(const room of eligible)restock(room,'gm'+(r.orders=(r.orders||0)+1));
      eligible.length=0;
    }
    for(;r.due>0;r.due--){
      const serial=++r.serial;
      const skipped=r.skipAuto>0;
      if(skipped)r.skipAuto--;
      if(!auto||skipped||!eligible.length){politics?.finishWeek();continue;}
      const rnd=OSRICDungeon.mulberry32(OSRICDungeon.seedOf(JSON.stringify([seed,level,serial,'vacancy'])));
      // Shuffle before testing to avoid bias toward low-numbered rooms.
      for(let i=eligible.length-1;i>0;i--){
        const j=Math.floor(rnd()*(i+1));
        [eligible[i],eligible[j]]=[eligible[j],eligible[i]];
      }
      let added=0;
      for(let i=eligible.length-1;i>=0&&added<2;i--){
        if(rnd()>=1/6)continue;
        if(restock(eligible.splice(i,1)[0],serial))added++;
      }
      politics?.finishWeek();
    }
    return total;
  }
  return {clock,arrive,depart,populate,id};
})();
// RD2. Immutable seeded layouts, mutable floor snapshots and a single writer
// per site. Keep character knowledge and the original local expeditions separate.
window.CampaignDungeons = (() => {
  'use strict';
  let active=null, opening=false;
  const stamp=()=>firebase.firestore.FieldValue.serverTimestamp();
  const prefix='gcc-expedition:rd2:';
  const fresh=()=>({foes:{},loot:[],doors:{},unlocked:{},traps:{}});
  const message=e=>e.code==='permission-denied'?'Dungeon access denied. Check campaign membership and the deployed Firestore rules.':e.message;
  async function context(){
    const camp=ADNDWhere.camp(),uid=ADNDParty.me();
    if(!camp || !uid || !await ADNDParty.ready())throw Error('Sign in to a campaign to use shared dungeons.');
    const db=firebase.firestore();
    return {camp,uid,db,sites:db.collection('campaigns').doc(camp).collection('randomDungeons')};
  }
  function config(id,d){
    if(d.version!==1 || typeof d.name!=='string' || /[<>&"]/.test(d.name) || !/^[a-zA-Z0-9_-]{1,64}$/.test(d.seed))throw Error('Unsupported campaign dungeon.');
    const plan=OSRICDungeon.plan(d.seed,d.size,d.rooms||null,d.rolledDepth?null:d.depth);
    if(plan.targets.length!==d.depth)throw Error("Dungeon plan mismatch.");
    return {site:id,name:d.name,seed:d.seed,plan,maxLevel:1};
  }
  async function create(name,seed,size,rooms,depth,entrance=null){
    const {db,sites,uid}=await context();
    name=name.trim().replace(/\s+/g,' ');
    if(!name || name.length>60 || /[<>&"]/.test(name))throw Error('Choose a plain dungeon name of up to 60 characters.');
    if(!/^[a-zA-Z0-9_-]{1,64}$/.test(seed))throw Error('Use letters, digits, underscores or dashes in the seed.');
    const plan=OSRICDungeon.plan(seed,size,rooms,depth);
    const ref=sites.doc('site-'+encodeURIComponent(name.normalize('NFC').toLowerCase()));
    await db.runTransaction(async tx=>{
      if((await tx.get(ref)).exists)throw Error('A dungeon already has that name.');
      tx.set(ref,{name,seed,size,rooms:Number(rooms)||0,depth:plan.targets.length,rolledDepth:!depth,version:1,
        revision:0,holder:'',token:'',touched:stamp()});
      if(entrance!==null)DungeonEntrances.createIn(tx,ref,uid,entrance,name);
    });
    return ref.id;
  }
  function check(s){
    if(s.uid!==ADNDParty.me() || s.camp!==ADNDWhere.camp())throw Error('Campaign account changed.');
  }
  // Recheck ownership and revision inside every transaction, including retries.
  async function commit(s,release){
    check(s);
    const batch=new Map(s.dirty);
    if(!release && [...batch.values()].some(raw=>new TextEncoder().encode(raw).length>800000))
      throw Error('Dungeon floor exceeds the save limit. Keep this tab open.');

    await s.db.runTransaction(async tx=>{
      const d=(await tx.get(s.ref)).data();
      if(!d || d.holder!==s.uid || d.token!==s.token || d.revision!==s.rev)
        throw Error('Dungeon session changed. Reload before continuing.');
      const revision=s.rev+1;
      tx.update(s.ref,{revision,touched:stamp(),...(release?{holder:'',token:''}:{})});
      if(!release)for(const [floor,payload] of batch)
        tx.set(s.ref.collection('floors').doc(floor),{revision,payload});
    });
    s.rev++;
    if(!release)for(const [floor,payload] of batch)if(s.dirty.get(floor)===payload)s.dirty.delete(floor);
    s.last=Date.now();
  }
  function enqueue(s,task){
    const next=s.queue.then(task);
    s.queue=next.catch(()=>{});
    return next;
  }
  function warn(s,e){
    if(active!==s || s.warning)return;
    console.warn('Campaign dungeon save',e);
    const box=s.warning=document.createElement('dialog');
    box.style.cssText='max-width:320px;background:var(--bg);color:var(--tx)';
    box.textContent='Dungeon paused. '+message(e)+' ';
    const retry=document.createElement('button');
    retry.textContent='Retry save';
    retry.onclick=async()=>{
      retry.disabled=true;
      try{await flush(true);box.close();box.remove();s.warning=null;}
      catch(err){toast(message(err));retry.disabled=false;}
    };
    box.oncancel=ev=>ev.preventDefault();
    box.append(retry);document.body.append(box);box.showModal();
  }
  function flush(force=false){
    const s=active;
    if(!s)return Promise.resolve();
    return enqueue(s,async()=>{
      if(active!==s)return;
      if(force || s.dirty.size)await commit(s,false);
    });
  }
  // Read the clock while departure can still be cancelled. Mark the site as
  // vacant only once the destination scene actually replaces the dungeon.
  async function prepareDeparture(){
    const s=active;
    if(!s)return;
    const [snap]=await Promise.all([s.sites.parent.get({source:'server'}),flush()]);
    if(active!==s)throw Error('Expedition changed during departure.');
    s.departureClock=DungeonRenewal.clock(snap.data(),s.pc);
  }
  async function close(departed=false){
    const s=active;
    if(!s)return;
    await enqueue(s,async()=>{
      if(active!==s)return;
      if(departed){
        for(const r of Object.values(s.renewal))DungeonRenewal.depart(r,s.departureClock);
        stage(s);
      }
      while(s.dirty.size)await commit(s,false);
      await commit(s,true);
      clearInterval(s.timer);clearTimeout(s.delay);s.warning?.remove();
      active=null;
    });
  }
  async function open(id,pc,resume=false,origin=null){
    if(active || opening)throw Error('An expedition is already open.');
    opening=true;
    try{
      if(!/^site-[^/]+$/.test(id))throw Error('Invalid dungeon ID.');
      const ctx=await context(),ref=ctx.sites.doc(id);
      const token=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
      const s={...ctx,ref,pc,token,resumeFloor:resume?ADNDWhere.get(pc._id)?.level:null,dirty:new Map(),queue:Promise.resolve(),last:Date.now(),renewal:{},state:fresh(),saved:new Map()};
      await ctx.db.runTransaction(async tx=>{
        // Read the public marker in the lease transaction. Moving or hiding
        // it during entry invalidates the read and Firestore retries the check.
        if(origin){
          const marker=await tx.get(ctx.sites.parent.collection('dungeonMarkers').doc(id));
          const c=marker.data()?.cell;
          if(!c||origin.kind!=='world'||origin.col!==c.col||origin.row!==c.row||
             origin.sub!==c.Q+','+c.R||!ADNDWhere.saved(pc._id,origin))
            throw Error('This entrance is no longer at your position. Reopen the world map.');
        }
        const snap=await tx.get(ref);
        if(!snap.exists)throw Error('Campaign dungeon missing.');
        const d=snap.data();
        if(d.holder && Date.now()-d.touched.toMillis()<120000)throw Error('Another expedition is inside. Try again after it leaves or after two minutes of inactivity.');
        s.now=DungeonRenewal.clock((await tx.get(ctx.sites.parent)).data(),pc);
        s.cfg=config(id,d);s.rev=d.revision+1;
        tx.update(ref,{holder:s.uid,token,revision:s.rev,touched:stamp()});
      });
      active=s;
      if(CUR!==pc)throw Error('Character changed during entry.');
      const docs=await ref.collection('floors').get({source:'server'});
      check(s);
      if(active!==s || CUR!==pc)throw Error('Dungeon entry cancelled.');
      for(const doc of docs.docs){
        const l=doc.id,d=doc.data(),data=JSON.parse(d.payload);
        if(!/^L([1-9]|10)$/.test(l) || +l.slice(1)>s.cfg.plan.targets.length || d.revision>=s.rev ||
           !Array.isArray(data.loot) || !data.foes || !data.traps || !data.doors || !data.unlocked)
          throw Error('Invalid dungeon floor. Entry stopped.');
        s.renewal[l]=DungeonRenewal.arrive(data.renewal,s.now,resume);
        DungeonFactions.archive(s.renewal[l]);
        s.saved.set(l,d.payload);
        s.state.loot.push(...data.loot);
        for(const field of ['traps','foes'])Object.assign(s.state[field],data[field]);
        for(const field of ['doors','unlocked'])s.state[field][l]=data[field];
      }
      s.privateKey=prefix+JSON.stringify([s.camp,s.uid,id,pc._id]);
      let known={};
      try{known=JSON.parse(localStorage.getItem(s.privateKey)||'{}')||{};}catch{toast('Private discovery notes unavailable.');}
      for(const c of s.state.loot)if(c.hidden)c.found=!!known.loot?.includes(c.id);
      for(const key of known.traps||[])s.state.traps[key]??={found:1};
      s.timer=setInterval(()=>{
        if(Date.now()-s.last>100000)warn(s,Error('Checking the dungeon connection.'));
        if(!s.busy){
          s.busy=true;
          flush(true).catch(e=>warn(s,e)).finally(()=>{s.busy=false;});
        }
      },40000);
      return s.cfg;
    }catch(e){
      if(active?.pc===pc)await close().catch(()=>{active=null;});
      throw e;
    }finally{opening=false;}
  }
  function key(base,c,cfg){
    const s=active;
    if(!s || c!==s.pc || cfg?.site!==s.ref.id)return null;
    const door=base.match(/^gcc-doors-dungeon-(L\d+)-/);
    const field=door?'doors':/^gcc-(foes|loot|traps)-dungeon-/.exec(base)?.[1];
    return field?prefix+s.token+':'+field+(door?':'+door[1]:''):null;
  }
  function record(k,value){
    const s=active;
    if(!s || !k.startsWith(prefix+s.token+':'))throw Error('No matching campaign dungeon session.');
    let [field,floor]=k.slice(prefix.length+s.token.length+1).replace(/-unlocked$/,'').split(':');
    if(k.endsWith('-unlocked'))field='unlocked';
    const state=s.state;
    if(value===undefined)return JSON.parse(JSON.stringify((floor?state[field][floor]:state[field])??null));
    const copy=JSON.parse(JSON.stringify(value));
    if(floor)state[field][floor]=copy;else state[field]=copy;
    if(field==='loot'||field==='traps'){
      try{localStorage.setItem(s.privateKey,JSON.stringify({
        traps:Object.keys(state.traps).filter(k=>state.traps[k].found),
        loot:state.loot.filter(c=>c.hidden&&c.found).map(c=>c.id)
      }));}catch{toast('Discovery notes could not be saved locally.');}
    }
    stage(s,LV);
    return true;
  }
  function stage(s,current){
    const state=s.state;
    // The game saves all foes and loot together. Partition only visited
    // floors, retaining emptied hoards so the generator cannot refill them.
    for(let i=1;i<=s.cfg.plan.targets.length;i++){
      const l='L'+i;
      if(l!==current && !s.saved.has(l) && !s.dirty.has(l))continue;
      const belongs=k=>k.startsWith(l+'-') || (i===1 && !/^L\d+-/.test(k));
      const payload=JSON.stringify({
        renewal:s.renewal[l]??=DungeonRenewal.arrive(null,s.now,false),
        foes:Object.fromEntries(Object.entries(state.foes).filter(([k])=>belongs(k))),
        loot:state.loot.filter(c=>(c.level||'L1')===l).map(c=>c.hidden?{...c,found:false}:c),
        traps:Object.fromEntries(Object.entries(state.traps).filter(([k,v])=>belongs(k)&&v.sprung)),
        doors:state.doors[l]||{},unlocked:state.unlocked[l]||{}
      });
      if(s.saved.get(l)!==payload){s.dirty.set(l,payload);s.saved.set(l,payload);}
    }
    if(s.dirty.size&&!s.delay)s.delay=setTimeout(()=>{
      s.delay=null;if(active===s)flush().catch(e=>warn(s,e));
    },180);
  }
  function populate(level,rooms,inside,settle,capacity){
    const s=active,l='L'+level;
    const r=s.renewal[l]??=DungeonRenewal.arrive(null,s.now,false);
    const seed=JSON.stringify([s.camp,s.ref.id,s.cfg.seed]);
    if(s.resumeFloor===l){r.due=0;r.skipAuto=0;r.skipWar=0;}
    const weeks=r.due;
    const politics=DungeonFactions.prepare(level,rooms,s.state.foes,r,seed,settle,capacity,inside,s.renewal.L1?.autoWar===true);
    const count=DungeonRenewal.populate(level,rooms,s.state.foes,r,seed,inside,politics,s.renewal.L1?.autoRestock===true);
    const events=politics.apply();
    const wars=r.factions.wars;
    return {events,count,weeks,clock:r.source,wars,recent:wars.some(w=>w.week>r.serial-weeks)};
  }
  document.addEventListener('visibilitychange',()=>{
    const s=active;
    if(!s)return;
    if(document.hidden)flush().catch(e=>warn(s,e));
    else if(Date.now()-s.last>100000)warn(s,Error('Verify the session after being away.'));
  });
  addEventListener('beforeunload',e=>{if(active?.dirty.size){e.preventDefault();e.returnValue='';}});
  addEventListener('pagehide',()=>close().catch(console.warn));
  addEventListener('pageshow',e=>{if(e.persisted&&ADNDDungeon.on?.site)location.reload();});
  async function menu(root){
    if(!root || !ADNDWhere.camp() || !ADNDParty.me())return;
    const pc=CUR;
    root.innerHTML='<div class="row"><div class="nm"><b>Campaign dungeons</b>'+
      '<div data-list style="margin-top:6px"></div><small data-status role="status">Checking campaign…</small></div></div>';
    const status=root.querySelector('[data-status]'), list=root.querySelector('[data-list]');
    let busy=false;
    function button(parent,text,action){
      const b=document.createElement('button');
      b.type='button';b.className='buy';b.textContent=text;
      b.onclick=async()=>{
        if(busy || CUR!==pc || SC!=='hommlet')return;
        busy=true;b.disabled=true;
        try{await action();}catch(e){status.textContent=message(e);toast(message(e));}
        finally{busy=false;b.disabled=false;}
      };
      parent.append(b);return b;
    }
    try{
      const {camp,sites}=await context();
      async function refresh(){
        const snap=await sites.orderBy('name').get({source:'server'});
        list.replaceChildren();
        for(const doc of snap.docs){
          const d=doc.data(),row=document.createElement('div'),label=document.createElement('span');
          row.style.cssText='display:flex;align-items:center;gap:8px;margin:6px 0';
          label.style.cssText='flex:1;overflow-wrap:anywhere';
          label.textContent=d.name+' · '+d.depth+' level'+(d.depth===1?'':'s');
          if(d.holder && Date.now()-d.touched.toMillis()<120000)label.textContent+=' · Occupied';
          row.append(label);list.append(row);
          button(row,'Enter',async()=>{
            status.textContent='Opening '+d.name+'…';
            if(await ADNDDungeon.enterSite(doc.id))closeWin();
          });
        }
        status.textContent=snap.empty?'No campaign dungeons yet.':'One expedition at a time. Weekly restocking applies only if the GM enables it.';
      }
      await refresh();
      button(root,'Refresh',refresh);
      const size=document.getElementById('dg-size');
      if(!size || !await ADNDParty.isCampaignGM(camp) || !root.isConnected)return;
      const createBox=document.createElement('div');
      createBox.style.cssText='margin:8px 0;font-size:13px';
      createBox.innerHTML='<label>Campaign dungeon name<br><input maxlength="60" placeholder="The Old Burial Mounds"></label> ';
      const name=createBox.querySelector('input');
      name.style.cssText=document.getElementById('dg-seed').style.cssText+';width:55%';
      button(createBox,'Create',async()=>{
        const value=id=>document.getElementById('dg-'+id).value.trim();
        if(size.disabled || size.value==='classic' || document.getElementById('go-dg').disabled)
          throw Error('Select New expedition and a valid RD1 size first.');
        status.textContent='Creating dungeon…';
        await create(name.value,value('seed'),size.value,value('rooms'),value('depth'));
        name.value='';await refresh();
        status.textContent='Created. Select Enter above to visit the campaign dungeon.';
      });
      const help=document.createElement('div');
      help.textContent='Create uses the seed and size above. Go and Return keep expeditions local.';
      createBox.append(help);
      document.getElementById('dg-summary').parentNode.after(createBox);
    }catch(e){status.textContent=message(e);}
  }
  function savePolitics(){
    check(active);
    stage(active,LV);
  }
  return {savePolitics,prepareDeparture,populate,menu,create,open,close,key,record,flush,prefix,context,message,get active(){return active;}};
})();
