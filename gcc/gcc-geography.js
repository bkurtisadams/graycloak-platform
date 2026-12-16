// Greyhawk unified path layer. Parent chains are read only during preview.
// Activation is explicit. Other clients switch with the completed player bundle.
window.GCCGeography=(()=>{
  const MODE='gcc-geography-mode', STAGE='gcc-geography-stage', BACK='gcc-geography-before';
  let active=localStorage.getItem(MODE)==='1';
  // Keep the snapshot and working copy in separate IndexedDB records.
  // A transaction completes only after the browser commits every record.
  let dbPromise, stage=localStorage.getItem(STAGE), pending=Promise.resolve(), storageError=null;
  function database(){
    if(!dbPromise) dbPromise=new Promise((resolve,reject)=>{
      const req=indexedDB.open('gcc-geography',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('map');
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    return dbPromise;
  }
  async function access(keys,changes){
    const db=await database();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('map',changes?'readwrite':'readonly'), store=tx.objectStore('map');
      const result={};
      tx.oncomplete=()=>resolve(result);
      tx.onabort=()=>reject(tx.error||Error('Map storage transaction aborted.'));
      try{
        for(const k of keys){
          const req=store.get(k);
          req.onsuccess=()=>{result[k]=req.result};
        }
        for(const [k,v] of Object.entries(changes||{})){
          if(v===null) store.delete(k); else store.put(v,k);
        }
      }catch(e){tx.abort();reject(e)}
    });
  }
  function write(records){
    const next=pending.then(()=>access([],records));
    pending=next.then(()=>{storageError=null},e=>{
      storageError=e;
      console.error('Map save failed',e);
      window.dispatchEvent(new CustomEvent('gcc-storage-error',{detail:{key:'gcc-geography',error:e.name,message:e.message}}));
    });
    return next;
  }
  async function flush(){
    await pending;
    if(storageError) throw storageError;
  }
  function persist(paths,tombs){
    if(!active) return false;
    write({paths:JSON.stringify(paths),tombs});
    return true;
  }
  async function restore(S){
    const saved=await access(['paths','stage','tombs']);
    if(!saved.paths){
      // Upgrade an already-converted v1.883 workspace without touching
      // its originals until IndexedDB has committed the complete copy.
      if(active){
        await write({paths:JSON.stringify(S.exportPaths()),tombs:S.getTombstones(),
          backup:localStorage.getItem(BACK),stage});
      }
      return;
    }
    stage=saved.stage||null;
    active=true;
    S.install(JSON.parse(saved.paths),saved.tombs||[]);
    window.GCCPaths?.rebuild();
  }
  // Cache flags are optional. The durable data is committed first.
  function hint(key,value){
    try{localStorage.setItem(key,value)}catch(e){if(e.name!=='QuotaExceededError')throw e}
  }
  function newId(){
    return 'geo-'+Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16).padStart(8,'0')).join('');
  }
  const id=c=>c.Q+','+c.R;
  const dist=(a,b)=>Math.max(Math.abs(a.Q-b.Q),Math.abs(a.R-b.R),Math.abs(a.Q+a.R-b.Q-b.R));
  const crossing=k=>['bridge','footbridge','ferry','ford'].includes(k);
  function activate(){
    if(window.GCCHexEdit?.isActive()) GCCHexEdit.exit();
    hint(MODE,'1');
    active=true;
    window.GCCPaths?.rebuild();
  }
  // Travel always uses exact cells, even when the overview shows fewer vertices.
  function lines(paths){
    const road=new Set(),river=new Set();
    for(const p of paths){
      const set=p.kind==='river'?river:road;
      for(const c of p.cells) set.add(id(c));
    }
    return {road,river,cross:new Set()};
  }
  function overview(cells){
    if(cells.length<3) return cells;
    const out=[cells[0]];
    // Preserve bends and parent transitions. Collapse collinear runs first.
    for(let i=1;i<cells.length-1;i++){
      const a=cells[i-1],b=cells[i],c=cells[i+1];
      if(a.Q+c.Q!==2*b.Q || a.R+c.R!==2*b.R) out.push(b);
    }
    out.push(cells.at(-1));
    return out;
  }
  function snapshot(){
    const P=GCCPaths,S=GCCSubhexPaths,D=GCCSubhexData;
    return {format:'greyhawk-before-unification-v1',paths:S.exportPaths(),tombs:S.getTombstones(),
      overrides:D.exportOverrides(),lakes:D.exportLakes(),regions:D.exportRegions(),
      layers:Object.fromEntries(GCCMapLayers.WATCHED.map(k=>[k,localStorage.getItem(k)])),
      roads:P.allRoadNames().map(name=>({name,chain:P.getRoadChain(name),info:P.getRoadInfo(name)})),
      rivers:P.allRiverNames().map(name=>({name,chain:P.getRiverChain(name),info:P.getRiverInfo(name)})),
      crossings:P.allCrossings()};
  }
  function preview(){
    if(active) throw Error('Unified geography is already active.');
    const D=GCCSubhexData,S=GCCSubhexPaths, before=snapshot(), draw=subhexDrawing();
    const paths={...before.paths}, report=[], errors=[], marks=[], used=new Set(before.tombs);
    for(const p of Object.values(paths)) used.add(p.id);
    const now=Date.now();
    const names=new Set(Object.values(paths).map(p=>p.kind+'|'+p.name));
    function convert(src,water){
      const {name,chain,info}=src;
      const kind=water?'river':info.kind==='track'?'trail':'road';
      const runs=draw.cut(chain,kind,water,name);
      // A single point feature has no drawable run but still owns its cell.
      if(chain.length===1 && !draw.authored(chain[0].col,chain[0].row,kind))
        runs.push([D.parentSvgCenter(chain[0].col,chain[0].row)]);
      const ids=[];
      for(const run of runs){
        const raw=run.length===1?[D.svgToAxial(run[0].x,run[0].y)]:
          water?cellsAlong(meander(run.map(c=>mapToStage(c.x,c.y)),6.5)):routeRun(run);
        const cells=[];
        for(const c of raw){
          if(!Number.isInteger(c.Q)||!Number.isInteger(c.R)) throw Error('Invalid cell on '+name);
          const prev=cells.at(-1);
          if(prev && !dist(prev,c)) continue;
          if(prev && dist(prev,c)>1) cells.push(...S.hexLine(prev,c).slice(1,-1));
          cells.push({Q:c.Q,R:c.R});
        }
        if(!cells.length) throw Error('Empty course for '+name);
        let label=name,n=1;
        while(names.has(kind+'|'+label)) label=name+' ('+(++n)+')';
        names.add(kind+'|'+label);
        let uid;
        do {uid=newId()} while(used.has(uid));
        used.add(uid);
        const path={id:uid,kind,name:label,cells,tier:water?info.type:null,headwaters:null,mouth:null,
          schemaVersion:3,notes:'',authoredAt:now,_dirtyAt:now,originName:name};
        if(water && info.current!=null) path.current=info.current;
        paths[S.pathDocId(uid)]=path; ids.push(uid);
      }
      report.push({name,kind,ids,covered:!runs.length});
    }
    for(const r of before.roads) convert(r,false);
    for(const r of before.rivers) convert(r,true);
    for(const [key,p] of Object.entries(before.paths)){
      if(!p.id || S.pathDocId(p.id)!==key) errors.push('Invalid path ID on '+p.name);
    }
    const {road,river}=lines(Object.values(paths));
    const taken=new Set();
    for(const cr of before.crossings){
      const a=D.parentSvgCenter(cr.hexA.col,cr.hexA.row),b=D.parentSvgCenter(cr.hexB.col,cr.hexB.row);
      const mid=D.svgToAxial((a.x+b.x)/2,(a.y+b.y)/2);
      const candidates=[];
      for(let q=-5;q<=5;q++)for(let r=-5;r<=5;r++){
        const c={Q:mid.Q+q,R:mid.R+r}, d=dist(c,mid);
        if(d>5||taken.has(id(c))||!river.has(id(c))) continue;
        const f=D.getCellFeature(c.Q,c.R);
        if(f && !crossing(f.kind)) continue;
        const score=d+(road.has(id(c))?0:2)-(f && d<=1?4:0);
        candidates.push({c,f,score});
      }
      const match=candidates.sort((u,v)=>u.score-v.score)[0];
      if(!match){ errors.push('No free river cell near '+(cr.name||cr.key)); continue; }
      const {c,f}=match;
      if(f && f.kind!==cr.kind) errors.push('Existing '+f.kind+' conflicts with '+cr.kind+' near '+(cr.name||cr.key));
      taken.add(id(c));
      marks.push({...c,existing:!!f,feature:f||{kind:cr.kind,name:cr.name,notes:cr.notes},source:cr.key});
    }
    return {before,paths,marks,errors,report,roads:road.size,rivers:river.size};
  }
  function requireGM(){
    if(!GCCMapLayers.geographyReady()) throw Error('Wait for the published map to finish loading. Reload if the cloud connection failed.');
    if(!GCCMapLayers.getStatus().isGM) throw Error('Sign in as GM to convert the map.');
  }
  async function apply(plan){
    requireGM();
    if(active||stage||plan.errors.length) throw Error('Resolve the preview warnings first.');
    await GCCSubhexData.ready();
    await window.GCCSubhexStore?.flush();
    if(JSON.stringify(plan.before)!==JSON.stringify(snapshot())) throw Error('Map changed. Preview again.');
    const D=GCCSubhexData,S=GCCSubhexPaths;
    // Reserve recovery space before the first write. Keep original paths and
    // only the cell overrides touched by the conversion. Never reset terrain.
    const marks=plan.marks.filter(m=>!m.existing);
    const recovery={paths:plan.before.paths,tombs:plan.before.tombs,cells:marks.map(({Q,R})=>({Q,R,raw:D.peekOverride(Q,R)||null}))};
    await write({backup:JSON.stringify(recovery),paths:JSON.stringify(plan.paths),stage:'local',tombs:plan.before.tombs});
    stage='local';
    try{
      S.install(plan.paths,plan.before.tombs);
      activate();
      for(const m of marks) D.setSubhexOverride(m.Q,m.R,{feature:m.feature},{deferSave:true});
      if(marks.length) await D.flushOverrides();
      GCCMapLayers.clearMigrationHistory();
      window.dispatchEvent(new CustomEvent('gcc-subhex-changed'));
    }catch(e){ await rollback(); throw e; }
  }
  async function rollback(){
    requireGM();
    if(stage!=='local') throw Error('Only unpublished conversions can be reversed here.');
    await flush();
    const b=JSON.parse((await access(['backup'])).backup||localStorage.getItem(BACK));
    if(!b) throw Error('Local backup unavailable.');
    // The original localStorage paths are left intact until publication.
    const legacy=localStorage.getItem('gcc-subhex-paths')||'{}';
    if(legacy!==JSON.stringify(b.paths))localStorage.setItem('gcc-subhex-paths',JSON.stringify(b.paths));
    for(const c of b.cells) GCCSubhexData.restoreOverride(c.Q,c.R,c.raw);
    if(b.cells.length) await GCCSubhexData.flushOverrides();
    await write({backup:null,paths:null,stage:null,tombs:null});
    stage=null; active=false;
    GCCSubhexPaths.install(b.paths,b.tombs||JSON.parse(localStorage.getItem('gcc-subhex-paths-tombstones')||'[]'));
    localStorage.removeItem(MODE); localStorage.removeItem(STAGE);localStorage.removeItem(BACK);
    GCCPaths.rebuild();GCCMapLayers.clearMigrationHistory();
    window.dispatchEvent(new CustomEvent('gcc-subhex-changed'));
  }
  async function publishing(){
    await flush();
    if(stage==='local'){await write({stage:'sending'});stage='sending'}
  }
  async function published(){
    await flush();
    await write({backup:null,stage:null});
    stage=null;
    localStorage.removeItem(STAGE);localStorage.removeItem(BACK);
    localStorage.removeItem('gcc-subhex-paths');
  }
  function download(data,name){
    const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
    a.href=url;a.download=name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function open(){
    const box=document.createElement('dialog');
    box.id='geo-review';
    box.innerHTML='<h2>Unified geography</h2><p>Reading the map…</p><section></section><footer><button>Close</button></footer>';
    document.body.append(box); box.onclose=()=>box.remove(); box.querySelector('button').onclick=()=>box.close();
    box.showModal();
    const body=box.querySelector('section'),status=box.querySelector('p');
    function button(label,action){
      const b=document.createElement('button');b.textContent=label;body.append(b);
      b.onclick=async()=>{try{b.disabled=true;await action()}catch(e){status.textContent=e.name==="QuotaExceededError"?"Browser storage is full. Keep your backup and leave site data intact.":e.message}finally{b.disabled=false}};
      return b;
    }
    try{
      requireGM();
      await GCCSubhexData.ready(); await window.GCCSubhexStore?.flush();
      if(active || stage){
        const pending=stage;
        status.textContent=pending?'Local conversion · Open Edit map and Publish when ready.':'Unified geography is active. Edit paths at 3 miles.';
        if(pending==='local') button('Undo local conversion',async()=>{
          if(confirm('Restore pre-conversion paths and crossing cells? Later path edits will be lost.')){await rollback();box.close()}
        });
        button('Export geography',()=>download({...snapshot(),format:'greyhawk-unified-v1'},'greyhawk-unified'));
        return;
      }
      await new Promise(r=>setTimeout(r,60));
      const counts=GCCMapLayers.getStatus().subhexForPlayers?.counts;
      if(counts && (counts.cells>GCCSubhexData.authoredCount() || counts.lakes>GCCSubhexData.listLakes().length || counts.regions>GCCSubhexData.listRegions().length))
        throw Error('This browser has less detail than the published map. Pull the missing data before previewing.');
      const plan=preview(),n=Object.keys(plan.before.paths).length;
      status.textContent='Preview only · '+n+' existing paths kept · '+(Object.keys(plan.paths).length-n)+' new paths · '+plan.marks.length+' crossings reviewed';
      const list=document.createElement('details'),summary=document.createElement('summary');
      summary.textContent='Review '+plan.report.length+' world lines and '+plan.errors.length+' conflicts';
      list.append(summary);
      for(const msg of [...plan.errors,...plan.marks.map(m=>m.feature.kind+' · '+(m.feature.name||m.source)+' → '+id(m)+(m.existing?' (kept)':'')),...plan.report.map(r=>r.name+' · '+(r.covered?'covered by detail or shore':r.ids.length+' runs'))]){
        const row=document.createElement('div');row.textContent=msg;list.append(row);
      }
      body.append(list);
      const help=document.createElement('p');
      help.textContent='Existing 3-mile lines take priority. Download the backup before converting. Review the local result before publishing to players.';
      body.append(help);
      button('Download report',()=>download({routes:plan.report,crossings:plan.marks,conflicts:plan.errors},'greyhawk-migration-review'));
      button('Download backup',()=>{download(plan.before,'greyhawk-before-'+Date.now());convert.disabled=!!plan.errors.length});
      const convert=button('Convert locally',async()=>{
        if(!confirm('Switch this browser to 3-mile paths and clear editor undo history?'))return;
        await apply(plan);box.close();showToast('Converted locally. Review before publishing.');
      });
      convert.disabled=true;
    }catch(e){status.textContent=e.name==="QuotaExceededError"?"Browser storage is full. Keep your backup and leave site data intact.":e.message}
  }
  return {restore,persist,flush,newId,get active(){return active},activate,preview,apply,rollback,lines,overview,open,publishing,published};
})();
