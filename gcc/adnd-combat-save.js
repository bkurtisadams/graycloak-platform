// Local combat checkpoints. Keep the existing scheduler in charge of all rules.
// Graph references preserve identity in initiative maps, tied attacks and spell targets.
const CombatSave=(()=>{
  const key=()=>ADNDWhere.scoped('gcc-combat-v1',CUR._id);
  // Another party may have fought here since this local checkpoint.
  const site=()=>SC==='dungeon'?window.ADNDDungeon?.on?.site:null;
  const roster=()=>FOES.map(f=>[f.gid,f.i,f.hp,!!f.dead,!!f.fled,!!f.xpPaid]);
  const road=()=>SC==='road'?[window.ROAD?.P?.encounterId,window.ROAD?.P?.stagedAt]:null;
  let warned=false;
  // Only overlay encounter state. Keep current inventory, assignment and sheet edits.
  const fields=new Set(('x y hp ko dead out routing deserting downAt bound carried fallen '+
    'lastCharge fleeing guard aim parry prone fx effects target did facing attackRound macStruck '+
    'heroicDone heroicRound struckRound recoverUntil restStreak sur surprise noAtk moved retreat morale').split(' '));
  const medical=new Set(['hp','ko','dead','bound','recoverUntil','restStreak']);
  function anchors(){
    const names=new Map(),objects=new Map();
    function add(k,o){if(o&&typeof o==='object'){names.set(o,k);objects.set(k,o)}}
    add('me',ME0);
    for(const g of ENC.groups)add('g:'+g.id,g);
    for(const f of FOES)if(!f.M?.barghest)add('m:'+f.type,f.M);
    function character(k,c){
      if(!c)return;
      add(k,c);
      for(const field of ['spells','weapons','items'])
        (c[field]||[]).forEach((o,i)=>add(JSON.stringify([k,field,o._id||i,o.name]),o));
    }
    character('pc',CUR);
    for(const m of party()){add('a:'+m.id,m);character('ch:'+m.id,m.ch)}
    return {names,objects};
  }
  function encode(value){
    const {names}=anchors(),nodes=[],seen=new Map();
    function ref(o){
      if(!o||typeof o!=='object')return o;
      if(names.has(o))return names.get(o);
      if(seen.has(o))return [seen.get(o)];
      const i=nodes.length;seen.set(o,i);nodes.push(null);
      const tag=o instanceof Map?'map':o instanceof Set?'set':Array.isArray(o)?'list':'obj';
      const pairs=tag==='map'?[...o]:tag==='set'?[...o].map(x=>[0,x]):Object.entries(o);
      nodes[i]=[tag,pairs.filter(([,v])=>typeof v!=='function'&&v!==undefined)
        .map(([k,v])=>[atom(k),atom(v)])];
      return [i];
    }
    function atom(o){return o&&typeof o==='object'?{r:ref(o)}:o}
    return {root:ref(value),nodes};
  }
  function decode({root,nodes}){
    const {objects}=anchors();
    const pool=nodes.map(([t])=>t==='map'?new Map():t==='set'?new Set():t==='list'?[]:{});
    function read(v){
      if(!v||typeof v!=='object')return v;
      const r=v.r,o=Array.isArray(r)?pool[r[0]]:objects.get(r);
      if(!o)throw Error('Combatant or item changed');
      return o;
    }
    nodes.forEach(([tag,pairs],i)=>{
      const o=pool[i];
      for(const [k,v] of pairs){
        if(tag==='map')o.set(read(k),read(v));
        else if(tag==='set')o.add(read(v));
        else if(typeof k==='string'&&!['__proto__','constructor','prototype'].includes(k))o[k]=read(v);
        else throw Error('Invalid field');
      }
    });
    return read({r:root});
  }
  function clear(){try{GHSave.removeItem(key())}catch{}}
  function save(step='input',list=null){
    if(!CB||!CUR||!ENC||isDead(CUR))return;
    if(step==='input'&&!['declare','pc','hench'].includes(CB.phase))return;
    try{
      GHAreaEffects.publish(CB,areaClock());
      const allies=CB.allies.map(a=>[a,Object.fromEntries(Object.entries(a).filter(([k])=>
        fields.has(k))),a.ch?.hpCurrent,GHHealth.stamp(fxHolder(a))]);
      const graph=encode({battle:CB,foes:FOES,allies,x:tok.x,y:tok.y,step,list});
      GHSave.setItem(key(),JSON.stringify({v:1,id:CUR._id,camp:ADNDWhere.camp(),sc:SC,
        lv:LV||null,place:areaClock().place,site:site(),shared:site()?roster():undefined,road:road(),graph}));
      warned=false;
    }catch(e){
      if(!warned){console.warn('Combat checkpoint',e);toast('Combat progress could not be saved. Keep this page open.');warned=true}
    }
  }
  function routes(b){
    function bind(c,probe,targets){
      if(!c)return;
      c.probe=probe;
      if(targets)c.enemies=()=>targets().filter(x=>!(c.skip||[]).includes(x));
    }
    bind(b.pcCharge,pcProbe,partyFoes);bind(b.pcFlee,pcProbe);
    for(const a of b.allies){
      bind(b.aCharge?.get(a),p=>allyAt(a,p),partyFoes);
      bind(a.fleeing,p=>allyAt(a,p));
    }
    for(const f of b.foes){
      const probe=p=>({x:cc(p[0]),y:cc(p[1]),M:f.M,_self:f});
      bind(f.charging,probe,partyTargets);bind(f.fleeing,probe);
    }
  }
  function restore(){
    let s;
    try{
      const raw=GHSave.getItem(key());if(!raw)return false;
      const data=JSON.parse(raw);
      if(data.v!==1||data.id!==CUR._id||data.camp!==ADNDWhere.camp()||data.sc!==SC||
        data.lv!==(LV||null)||JSON.stringify(data.road)!==JSON.stringify(road())||isDead(CUR))return false;
      if((data.place&&data.place!==areaClock().place)||(data.site||null)!==(site()||null) ||
          (site() && JSON.stringify(data.shared)!==JSON.stringify(roster()))){
        clear();return false;
      }
      s=decode(data.graph);
      const b=s.battle;
      if(!b.group||!Array.isArray(b.foes)||!b.foes.every(f=>s.foes.includes(f))||
        !['input','next','round','foes','allies','afterPC'].includes(s.step)||
        !Number.isFinite(s.x)||!Number.isFinite(s.y))throw Error('Invalid turn');
      if(s.step==='input'&&(!['pc','hench','declare'].includes(b.phase)||
          (b.phase==='hench'&&!b.hturn?.a)))throw Error('Invalid acting character');
      if(!b.inSurprise&&s.step!=='round'&&b.phase!=='declare'&&!b.order?.[b.oi])
        throw Error('Invalid initiative index');
      if(!s.allies.every(([a])=>party().includes(a)))throw Error('Company changed');
      routes(b);
      for(const [a,state,hp,stamp] of s.allies){
        // Pre-D12.5.1 checkpoints kept the target on the retainer.
        if(b.foes.includes(state.lastStruck))(b.lastStruck??=new Map()).set(a,state.lastStruck);
        // A later binding or blood loss may have saved before the next
        // initiative checkpoint. Never roll the wound back with the turn.
        const changed=stamp!=null?stamp!==GHHealth.stamp(fxHolder(a)):a.bound&&!state.bound;
        for(const [k,v] of Object.entries(state))
          if(fields.has(k)&&!(changed&&medical.has(k)))a[k]=v;
        if(!changed&&a.ch&&hp!=null)a.ch.hpCurrent=hp;
      }
    }catch(e){
      console.warn('Cannot restore combat checkpoint',e);clear();
      toast('Combat save changed or incomplete. Returning to encounter.');return false;
    }
    const b=CB=s.battle;
    if(SC==='road'&&window.ROAD&&b.group)b.group.aggro=999;
    FOES=s.foes;tok.x=s.x;tok.y=s.y;visCache=null;LOOKID=null;
    let migrated=BattleEffects.restore();
    for(const f of b.foes){
      GHMonsterEffects.restore(f,foeClock());
      if(GHMonsterEffects.migrate(f,foeClock(),fxActorId))migrated=true;
    }
    GHAreaEffects.restore(b,areaClock(),FOES);
    // Persist assigned IDs before resuming, including legacy action references.
    if(migrated)save(s.step,s.list);
    b.aim=null;b.uiAlly=null;b.foeNow=null;
    const surprise=b.inSurprise,i=b.oi,st=b.order?.[i];
    const next=()=>runOrder(i+1);
    const surpriseFoes=()=>b.sseg>b.sur.foe?foesAct(b.foes.filter(fighting),nextSurpriseSeg,true):nextSurpriseSeg();
    const alliesDone=surprise?surpriseFoes:next;
    const afterPC=()=>{
      if(b.mac2)b.mac2=false;
      if(surprise)alliesAct(true,surpriseFoes);else next();
    };
    const continueAllies=()=>alliesAct(surprise,alliesDone,b.remainingAllies);
    if(b.interrupted?.includes(ME0))b.after=afterPC;
    else if(b.interrupted?.length)b.interruptedDone=continueAllies;
    function onward(){
      if(s.step==='round')return newRound();
      if(s.step==='next')return next();
      if(s.step==='afterPC')return afterPC();
      if(s.step==='allies'&&b.interrupted?.length)return returnControl();
      if(s.step==='allies')return alliesAct(surprise,alliesDone,s.list);
      if(s.step==='foes'){
        const done=surprise?nextSurpriseSeg:st.pc?()=>{b.after=next;playerTurn(false)}:
          st.allies?()=>alliesAct(false,next,st.list):next;
        return foesAct(s.list,done,surprise);
      }
    }
    if(s.step==='input'){
      if(b.phase==='pc')b.after=afterPC;
      if(b.phase==='hench')b.hturn.done=b.interrupted?.length?returnControl:continueAllies;
    }else b.phase='foes';
    follow=!b.hturn;
    const focus=b.hturn?.a||tok;cam.x=focus.x;cam.y=focus.y;
    swapBar(true);renderWield();renderInit();renderTarget();barState();hud();draw();
    if(b.phase==='declare')declWin();
    if(b.phase==='pc')$('hint').textContent=declHint(declOf(ME0));
    sys('Combat resumed · '+(surprise?'Surprise':'Round '+b.round)+' · '+(b.phase==='declare'?'Declarations':'Segment '+b.seg));
    if(s.step!=='input')setTimeout(()=>{if(CB===b)onward()},100);
    return true;
  }
  function input(){save()}
  window.addEventListener('pagehide',input);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)input()});
  for(const name of ['click','change','keyup','pointerup'])
    document.addEventListener(name,()=>{if(CB)queueMicrotask(input)});
  return {save,restore,clear};
})();
