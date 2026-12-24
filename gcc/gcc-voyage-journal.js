// V20.4 · private ship reports. Never put report text or read state in the
// party feed, localStorage or a character's shared character sheet.
(function(root){
  'use strict';
  const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  function detail(report){
    const r=report,days=(r.log||[]).map(d=>
      '<p><b>'+esc(d.date)+' · '+esc(d.miles)+' mi</b><br>'+esc(d.location)+'<br>'+esc(d.weather)+
      (d.events||[]).map(t=>'<br>'+esc(t)).join('')+'</p>').join('');
    return '<h3>'+esc(r.ship)+'</h3><b>'+esc(r.route)+'</b><p>'+esc(r.start)+' – '+esc(r.end)+
      '<br>'+esc(r.days)+' days · '+esc(r.miles)+' mi<br>'+esc(r.port)+'<br>'+
      (r.lost?'Vessel lost':'Hull '+esc(r.hull)+'/'+esc(r.maximum))+(r.crew!=null?' · Crew '+esc(r.crew):'')+
      '</p><b>Treasury · '+esc(r.balance)+' gp</b><p>'+esc(r.posted)+' posted · '+esc(r.pending)+' pending</p>'+
      '<details open><summary>Accounts &amp; contracts</summary>'+(r.accounts||[]).map(line=>'<p>'+esc(line)+'</p>').join('')+'</details>'+
      (days?'<details><summary>Daily log · weather &amp; encounters</summary>'+days+'</details>':'')+
      '<p>Signed by <b>'+esc(r.captain)+'</b></p>';
  }
  function mount({tab,main,refresh,notice}){
    let session=null,opened='',rows=[],count=0,error='',serial=0;
    const identity=()=>JSON.stringify([GCCSession.campaign(),root.ADNDParty?.me(),GCCSession.active()]);
    const live=s=>s===session&&s.key===identity();
    const offs=s=>{for(const off of s.off)off();};
    function badge(n){
      const label='Journal'+(n?' ('+n+')':'');
      if(tab.textContent!==label)tab.textContent=label;
      tab.dataset.mark=n?'✎ '+n:'✎';
      tab.setAttribute('aria-label',n?'Journal, '+n+' unread voyage reports':'Journal');
      tab.style.color=n?'#ffda70':'';
    }
    function stop(){
      const old=session;session=null;
      if(old){offs(old);old.ships.forEach(offs);}
      rows=[];opened='';count=0;error='';badge(0);
      main.querySelector('[data-voyage-inbox]')?.remove();
    }
    function update(s){
      if(!live(s))return;
      rows=[];
      for(const ship of s.ships.values()){
        if(!ship.seen)continue;
        for(const row of ship.rows)rows.push({...row,ship,unread:!ship.seen.has(row.id)});
      }
      rows.sort((a,b)=>b.time-a.time||b.id.localeCompare(a.id));
      const n=rows.filter(r=>r.unread).length;
      badge(n);
      if(rows.some(r=>r.unread&&!s.known.has(r.key)))notice(n===1?'Unread voyage report · Open Journal':n+' unread voyage reports · Open Journal');
      for(const row of rows)s.known.add(row.key);
      count=n;
      if(!rows.some(r=>r.key===opened))opened='';
      refresh();
    }
    function watch(s,doc,gm,pc){
      const id=doc.id,base=doc.ref;
      const ship={off:[],rows:[],seen:null,reads:base.collection('reportReads').doc(s.uid)};
      s.ships.set(id,ship);
      const current=()=>live(s)&&s.ships.get(id)===ship;
      function denied(){
        if(!current())return;
        offs(ship);s.ships.delete(id);
        error='Journal access changed or unavailable.';update(s);
      }
      function listen(ref,fn){
        ship.off.push(ref.onSnapshot({includeMetadataChanges:true},snap=>{
          if(!current()||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
          try{fn(snap);update(s);}catch{denied();}
        },denied));
      }
      listen(ship.reads,snap=>{ship.seen=new Set(snap.data()?.seen||[]);});
      let reports=base.collection('reports');
      if(!gm)reports=reports.where(new firebase.firestore.FieldPath('recipients',s.uid),'==',pc);
      listen(reports,snap=>{
        ship.rows=snap.docs.map(d=>{
          const v=d.data();
          return {id:d.id,key:id+'/'+d.id,time:v.createdAt.toMillis(),report:JSON.parse(v.payload)};
        });
      });
    }
    async function start(s){
      const fail=()=>{
        if(!live(s))return;
        s.ships.forEach(offs);s.ships.clear();offs(s);
        error='Private voyage reports unavailable. Check sign-in and campaign permissions.';update(s);
      };
      try{
        if(!await ADNDParty.ready())return fail();
        if(!live(s))return;
        const gm=await ADNDParty.isCampaignGM(s.campaign);
        if(!live(s))return;
        const camp=firebase.firestore().collection('campaigns').doc(s.campaign);
        let pc='',docs=[];
        function reconcile(){
          if(!live(s))return;
          const wanted=new Set();
          for(const doc of docs){
            const data=doc.data(),grant=(data.journalReaders||data.operators)?.[s.uid];
            if(!gm&&(!pc||pc!==s.active||grant!==pc||!data.ownerIds.includes(pc)))continue;
            wanted.add(doc.id);
            if(!s.ships.has(doc.id))watch(s,doc,gm,pc);
          }
          for(const [id,ship] of s.ships)if(!wanted.has(id)){offs(ship);s.ships.delete(id);}
          update(s);
        }
        function listen(ref,fn){
          s.off.push(ref.onSnapshot({includeMetadataChanges:true},snap=>{
            if(!live(s)||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
            fn(snap);reconcile();
          },fail));
        }
        if(!gm)listen(camp.collection('players').doc(s.uid),snap=>{pc=snap.data()?.charId||'';});
        listen(camp.collection('ships'),snap=>{docs=snap.docs;});
      }catch{fail();}
    }
    function sync(enabled=true){
      const uid=root.ADNDParty?.me(),campaign=GCCSession.campaign(),active=GCCSession.active();
      if(!enabled||!uid||!campaign||!active){if(session)stop();return;}
      if(session?.key===identity())return;
      stop();
      const s=session={key:identity(),uid,campaign,active,ships:new Map(),known:new Set(),off:[]};
      start(s);
    }
    function html(){
      if(!session||!live(session)||(!rows.length&&!error))return '';
      const selected=rows.find(r=>r.key===opened);
      const button=(action,label)=>'<button type="button" class="tool" data-vj="'+esc(action)+'">'+label+'</button>';
      return '<div data-voyage-inbox style="overflow-wrap:anywhere;line-height:1.45"><section>Private voyages · '+count+' unread</section>'+
        (error?'<p role="status">'+esc(error)+'</p>'+button('retry','Refresh'):'')+
        (selected?button('back','‹ All reports')+button('unread','Mark unread')+detail(selected.report):
          rows.map(r=>'<div class="msg">'+button(r.key,(r.unread?'● Unread · ':'')+esc(r.report.ship)+' · '+esc(r.report.end))+
            '<small>'+esc(r.report.route)+'</small></div>').join(''))+'</div>';
    }
    main.addEventListener('click',async e=>{
      const action=e.target.closest('[data-vj]')?.dataset.vj,s=session;
      if(!action||!s||!live(s))return;
      if(action==='retry'){stop();sync();refresh();return;}
      if(action==='back'){opened='';refresh();return;}
      const unread=action==='unread',row=rows.find(r=>r.key===(unread?opened:action));
      if(!row)return;
      opened=unread?'':row.key;
      const seq=++serial;
      refresh();
      if(row.unread===unread)return;
      try{
        const fv=firebase.firestore.FieldValue;
        await row.ship.reads.set({seen:unread?fv.arrayRemove(row.id):fv.arrayUnion(row.id)},{merge:true});
      }catch{
        if(live(s)&&seq===serial){error='Read status could not be saved.';refresh();}
      }
    });
    return {sync,stop,html};
  }
  root.GCCVoyageJournal={mount};
})(globalThis);
