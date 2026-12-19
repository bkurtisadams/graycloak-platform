// Campaign control uses the existing player seat. Read-only shares are separate,
// explicitly published snapshots. Never send an entire local character to a reader.
const GCCAccess=(()=>{
  const uid=()=>typeof GCCAuth==='undefined'?null:GCCAuth.getUser?.()?.uid;
  const cardRef=(root,user,id)=>root.collection('actorReaders').doc(user).collection('cards').doc(id);
  function snapshot(binding,name,level){
    const {actor,record,sheet}=binding;
    const out={name,level,type:actor.type};
    const face=sheet.portrait;
    if(typeof face==='string'&&/^(data:image\/(png|jpeg|webp|gif);base64,|https:\/\/)/i.test(face)&&face.length<250000)out.portrait=face;
    if(level==='observer'){
      const fields={Race:sheet.race,Class:sheet.characterClass,Level:sheet.level,AC:sheet.ac,
        HP:sheet.hpCurrent??record.hp,Maximum:sheet.hpMax??record.hpMax,Move:sheet.moveBase,
        STR:sheet.str,INT:sheet.int,WIS:sheet.wis,DEX:sheet.dex,CON:sheet.con,CHA:sheet.cha};
      out.stats=Object.fromEntries(Object.entries(fields).filter(([,v])=>typeof v==='string'||Number.isFinite(v)));
    }
    return out;
  }
  function context(){
    const cp=ADNDWhere.camp();
    if(!cp||!uid())throw Error('Sign in and open a campaign to manage ownership.');
    return firebase.firestore().collection('campaigns').doc(cp);
  }
  function dialog(name){
    const d=document.createElement('dialog');d.className='ad-dialog ad-access';
    d.innerHTML='<strong></strong><small role="status"></small><section></section><div class="ad-tools"><button>Close</button></div>';
    d.querySelector('strong').textContent=name;d.querySelector('button').onclick=()=>d.close();
    d.onclose=()=>d.remove();document.body.append(d);d.showModal();return d;
  }
  function person(p){return p.displayName||p.name||p.email||p.uid}
  function add(parent,tag,text){
    const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
  }
  const find=id=>GCCSidebar.actorIndex()?.get(id);
  async function configure(id,name){
    const d=dialog('Ownership · '+name),status=d.querySelector('small'),body=d.querySelector('section');
    const gm=uid(),cp=ADNDWhere.camp();
    status.textContent='Loading campaign players…';
    try{
      if(!cp||!gm)throw Error('Sign in and open a campaign to manage ownership.');
      if(!await ADNDParty.ready())throw Error('Connect to Firestore to manage ownership.');
      const root=context(),config=root.collection('actorAccess').doc(id);
      const [campaign,players,acl]=await Promise.all([root.get({source:'server'}),root.collection('players').get({source:'server'}),config.get({source:'server'})]);
      if(!d.open)return;
      if(campaign.data()?.ownerUid!==gm)throw Error('Only the campaign owner can change sharing.');
      const binding=find(id);
      if(!binding)throw Error('Actor no longer available.');
      const a=binding.actor,pc=a.source==='character'&&a.type==='pc';
      const people=players.docs.map(x=>({...x.data(),uid:x.id})).sort((x,y)=>person(x).localeCompare(person(y)));
      const old=new Map((acl.data()?.readers||[]).map(r=>[r.uid,r.level]));
      const owners=people.filter(p=>pc&&p.charId===a.pc);
      if(owners.length>1)throw Error('Multiple players control this PC. Resolve the conflict on the campaign page.');
      const before=owners[0]?.uid||'';
      status.textContent='Limited shares name and portrait. Observer adds core stats. Save again to refresh shared copies.';
      if(pc)add(body,'small','Owner assigns this PC on the campaign Players page. One PC per player. Release an occupied slot there first.');
      else if(a.pc){
        const lead=people.find(p=>p.charId===a.pc);
        add(body,'small','Company control follows '+(lead?person(lead):'the controlling PC')+'. Sharing here only adds read access.');
      }else add(body,'small','NPCs and creatures remain under GM control.');
      const controls=new Map();
      for(const p of people){
        const label=add(body,'label',person(p)),select=add(label,'select','');
        for(const v of ['none','limited','observer'])select.add(new Option(v[0].toUpperCase()+v.slice(1),v));
        if(pc&&(!p.charId||p.uid===before))select.add(new Option('Owner','owner'));
        select.value=p.uid===before?'owner':old.get(p.uid)||'none';
        controls.set(p.uid,select);
      }
      if(!people.length)add(body,'small','No campaign players yet.');
      const save=add(d.querySelector('.ad-tools'),'button','Save');
      save.onclick=async()=>{
        save.disabled=true;
        try{
          const values=[...controls].map(([uid,s])=>({uid,level:s.value}));
          const targets=values.filter(x=>x.level==='owner');
          if(targets.length>1)throw Error('Choose just one owner.');
          const next=targets[0]?.uid||'',transfer=before!==next;
          const readers=values.filter(x=>['limited','observer'].includes(x.level));
          if(transfer&&!confirm('Change campaign control of '+name+'? This also updates the Players page.'))return;
          const live=find(id);
          if(!live||live.actor.source!==a.source||live.actor.pc!==a.pc||live.actor.type!==a.type||uid()!==gm||!GCCCreatures.allowed())throw Error('Access or actor changed. Reopen ownership.');
          if(targets.length&&!pc)throw Error('Only an independent PC may be assigned.');
          if(transfer&&next&&ADNDMembership.reason(live.sheet))throw Error('Only an active, independent PC may be assigned.');
          const snapshotData=pc?GCCInvite.buildCharSnapshot(live.sheet,'add1e'):null;
          await firebase.firestore().runTransaction(async tx=>{
            const current=await tx.get(config);
            if((current.data()?.revision||0)!==(acl.data()?.revision||0))throw Error('Sharing changed. Reopen ownership.');
            if(transfer){
              const group=await tx.get(root.collection('partyMembers').doc(a.pc));
              const service=await tx.get(root.collection('henchmen').doc(a.pc));
              if(group.exists||service.exists)throw Error('Leave the travelling party or release this henchman first.');
              for(const p of people){
                const doc=await tx.get(root.collection('players').doc(p.uid));
                if(!doc.exists||doc.data().charId!==p.charId)throw Error('The roster changed. Reopen ownership.');
              }
              if(before){
                const remove=firebase.firestore.FieldValue.delete();
                tx.update(root.collection('players').doc(before),{charId:remove,listKey:remove,charSnapshot:remove,charUpdated:remove,gmAssigned:remove});
              }
              if(next)tx.update(root.collection('players').doc(next),{charId:a.pc,listKey:'gcc-add1e-chars',gmAssigned:true,charUpdated:new Date().toISOString(),charSnapshot:snapshotData});
            }
            for(const user of old.keys())if(!readers.some(r=>r.uid===user))tx.delete(cardRef(root,user,id));
            for(const r of readers)tx.set(cardRef(root,r.uid,id),snapshot(live,name,r.level));
            tx.set(config,{revision:(current.data()?.revision||0)+1,readers});
          });
          d.close();
        }catch(err){status.textContent=err.message}
        finally{save.disabled=false}
      };
    }catch(err){status.textContent=err.message}
  }
  async function checkDeletion(id,a){
    if(!ADNDWhere.camp()||!uid()||typeof firebase==='undefined')return;
    if(!await ADNDParty.ready())throw Error('Connect to verify ownership before deleting.');
    const root=context(),cfg=await root.collection('actorAccess').doc(id).get({source:'server'});
    if(cfg.data()?.readers?.length)throw Error('Set sharing to None in Configure ownership before deleting.');
    if(a.source==='character'){
      const users=await root.collection('players').where('charId','==',a.pc).get({source:'server'});
      if(!users.empty)throw Error('Unassign the player in Configure ownership before deleting.');
    }
  }
  let watching='',stop,cards=[],opened;
  function watch(refresh){
    const cp=ADNDWhere.camp(),user=uid(),key=cp&&user?JSON.stringify([cp,user]):'';
    if(watching===key)return;
    stop?.();cards=[];opened?.close();watching=key;
    if(!key)return;
    ADNDParty.ready().then(ok=>{
      if(!ok||watching!==key)return;
      const root=context();
      return root.collection('players').doc(user).onSnapshot(p=>{
        if(watching!==key||uid()!==user)return;
        unlisten?.();cards=[];opened?.close();refresh();
        if(p.exists)unlisten=root.collection('actorReaders').doc(user).collection('cards').onSnapshot({includeMetadataChanges:true},s=>{
          if(watching!==key||uid()!==user||s.metadata.fromCache)return;
          cards=s.docs.map(x=>({...x.data(),id:x.id}));opened?.close();refresh();
        },()=>{cards=[];opened?.close();refresh()});
      });
    }).then(off=>{if(watching===key)stop=()=>{off?.();unlisten?.()};else off?.()}).catch(()=>{});
    let unlisten;
  }
  function draw(esc){
    return cards.length?'<section>Shared with me</section>'+cards.map((c,i)=>'<button class="person" data-view-card="'+i+'">'+esc(c.name)+' · '+esc(c.level)+'</button>').join(''):'';
  }
  function show(i){
    const c=cards[i];if(!c)return;
    const d=opened=dialog(c.name),body=d.querySelector('section');
    d.querySelector('small').textContent=c.level+' · read-only snapshot';
    if(c.portrait){const img=add(body,'img','');img.src=c.portrait;img.alt=c.name;img.referrerPolicy='no-referrer'}
    for(const [k,v] of Object.entries(c.stats||{}))add(body,'div',k+' · '+v);
  }
  return {configure,watch,draw,show,snapshot,checkDeletion};
})();
if(typeof module!=='undefined')module.exports=GCCAccess;
