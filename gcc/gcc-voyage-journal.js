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
  const charsKey='gcc-add1e-chars';
  const valid=cp=>Number.isSafeInteger(cp)&&cp>0;
  const money=cp=>[Math.floor(cp/100)+' gp',cp%100?cp%100+' cp':''].filter(Boolean).join(' ');
  const list=()=>JSON.parse(localStorage.getItem(charsKey)||'[]');
  const actor=(items,pc)=>items.find(c=>String(c?._id)===pc);
  const signature=c=>JSON.stringify([c?._id,c?._payment,c?._saved,c?._dividendVersion,c?.wealthGP,c?.wealthCP]);
  function credit(c,cp){
    if(!valid(cp))throw Error('Invalid dividend.');
    const patch={wealthGP:Number(c.wealthGP||0)+Math.floor(cp/100),wealthCP:Number(c.wealthCP||0)+cp%100,
      _saved:Math.max(Date.now(),Number(c._saved||0)+1),_dividendVersion:(c._dividendVersion||0)+1};
    if(!Object.values(patch).every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('Check the character’s purse.');
    patch._payment='dividend-'+patch._dividendVersion+'-'+patch._saved;
    return patch;
  }
  // The report is the deposit. The receipt and purse credit must commit together.
  async function collect(s,row,live){
    const pc=s.active,db=firebase.firestore(),receipt=row.ship.claims.doc(row.id);
    const item=db.collection('users').doc(s.uid).collection('lists').doc(charsKey).collection('items').doc(pc);
    if(typeof GCCSync!=='undefined')await GCCSync.flushPendingSaves?.();
    if(!live(s))throw Error('Active character changed.');
    const local=actor(list(),pc),before=signature(local);
    if(!local)throw Error('Load this character on this device first.');
    const unchanged=()=>live(s)&&signature(actor(list(),pc))===before;
    const patch=await db.runTransaction(async tx=>{
      const prior=await tx.get(receipt);
      if(prior.exists)return null;
      const report=(await tx.get(row.ref)).data(),cp=report?.dividends?.[pc];
      if(!valid(cp)||cp!==row.cp||report.recipients?.[s.uid]!==pc)throw Error('Review the report again.');
      const data=(await tx.get(item)).data(),c=data&&JSON.parse(data.json);
      if(!c||signature(c)!==before||!unchanged()||(data.dividendVersion||0)!==(c._dividendVersion||0))
        throw Error('Character out of sync. Sync and reopen the journal.');
      const changes=credit(c,cp);
      tx.update(item,{json:JSON.stringify({...c,...changes}),_updated:new Date().toISOString(),dividendVersion:changes._dividendVersion});
      tx.set(receipt,{uid:s.uid,amountCp:cp,claimedAt:firebase.firestore.FieldValue.serverTimestamp()});
      return changes;
    }).catch(async err=>{
      // A competing commit can surface as a rules denial instead of a retry.
      // Only a server-confirmed receipt resolves an ambiguous result.
      if(live(s)){
        const prior=await receipt.get({source:'server'}).catch(()=>null);
        if(prior?.exists&&prior.data().amountCp===row.cp)return null;
      }
      throw err;
    });
    if(!patch)return 'Already collected. Sync to refresh this purse.';
    // Mirror the committed fields without queuing a second full-list cloud write.
    try{
      if(!unchanged())throw Error();
      const items=list();
      Object.assign(actor(items,pc),patch);
      localStorage.setItem(charsKey,JSON.stringify(items));
      if(typeof CUR!=='undefined'&&CUR&&String(CUR._id)===pc){
        if(signature(CUR)!==before)throw Error();
        Object.assign(CUR,patch);
      }
      root.dispatchEvent(new CustomEvent('gcc-gear-change',{detail:{id:pc}}));
      return money(row.cp)+' added to your purse.';
    }catch{return 'Collected in the cloud. Reload before editing your character.';}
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
      if(!gm){
        ship.claims=base.collection('dividendAccounts').doc(pc).collection('claims');
        listen(ship.claims,snap=>{ship.paid=new Map(snap.docs.map(d=>[d.id,d.data().claimedAt]));});
      }
      let reports=base.collection('reports');
      if(!gm)reports=reports.where(new firebase.firestore.FieldPath('recipients',s.uid),'==',pc);
      listen(reports,snap=>{
        ship.rows=snap.docs.map(d=>{
          const v=d.data();
          return {ref:d.ref,cp:gm?0:v.dividends?.[pc],id:d.id,key:id+'/'+d.id,time:v.createdAt.toMillis(),report:JSON.parse(v.payload)};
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
    function dividend(r){
      if(!valid(r.cp))return '';
      const paid=r.ship.paid?.get(r.id);
      return '<p><b>Your dividend · '+money(r.cp)+'</b><br>'+
        (!r.ship.paid?'Checking account…':paid?'Collected · '+esc(paid.toDate().toLocaleDateString()):
          '<button type="button" class="tool" data-collect="'+esc(r.key)+'" '+(session.busy?'disabled':'')+'>'+
          (session.busy===r.key?'Collecting…':'Collect to purse')+'</button>')+'</p>';
    }
    function html(){
      if(!session||!live(session)||(!rows.length&&!error))return '';
      const account=rows.filter(r=>valid(r.cp));
      const total=paid=>money(account.reduce((n,r)=>n+(r.ship.paid?.has(r.id)===paid?r.cp:0),0));
      const balance=!account.length?'':account.some(r=>!r.ship.paid)?'<p>Checking dividends…</p>':
        '<p><b>Owner dividends</b><br>Available · '+total(false)+'<br>Collected · '+total(true)+'</p>';
      const selected=rows.find(r=>r.key===opened);
      const button=(action,label)=>'<button type="button" class="tool" data-vj="'+esc(action)+'">'+label+'</button>';
      return '<div data-voyage-inbox style="overflow-wrap:anywhere;line-height:1.45"><section>Private voyages · '+count+' unread</section>'+
        balance+(session.message?'<p role="status">'+esc(session.message)+'</p>':'')+
        (error?'<p role="status">'+esc(error)+'</p>'+button('retry','Refresh'):'')+
        (selected?button('back','‹ All reports')+button('unread','Mark unread')+dividend(selected)+detail(selected.report):
          rows.map(r=>'<div class="msg">'+button(r.key,(r.unread?'● Unread · ':'')+esc(r.report.ship)+' · '+esc(r.report.end))+
            '<small>'+esc(r.report.route)+'</small>'+dividend(r)+'</div>').join(''))+'</div>';
    }
    main.addEventListener('click',async e=>{
      const action=e.target.closest('[data-vj]')?.dataset.vj,s=session;
      if(!s||!live(s))return;
      const key=e.target.closest('[data-collect]')?.dataset.collect;
      if(key){
        const r=rows.find(x=>x.key===key);
        if(s.busy||!r?.ship.paid||r.ship.paid.has(r.id)||!valid(r.cp))return;
        if(!root.confirm('Collect '+money(r.cp)+' from '+r.report.ship+' into your active character’s purse?'))return;
        s.busy=key;s.message='';refresh();
        try{s.message=await collect(s,r,live);}
        catch(err){s.message=err.code?'Collection could not be confirmed. Refresh the journal before retrying.':err.message;}
        finally{s.busy='';if(live(s))refresh();}
        return;
      }
      if(!action)return;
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
