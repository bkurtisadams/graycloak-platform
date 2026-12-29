// adnd-quests.js v0.2.1 — 2026-12-09
// v0.2.1: a lent helper fights only in his own quest's fights, and one who runs goes back to the giver, who lends him again.
// v0.2.0: fighting quests offer a helper lent by the giver (farmhand, woodsman): for that quest only, no wage, no share.
// Story quests for the AD&D game (adnd-game.html), in the shape of the Gamma World quests (gamma-world/quests.js).
//
// A quest: { id, giver (a place id: wench, smith, trader, druid), title, offer (what the giver says), rumour (heard at
//   the inn before it is taken), steps: [{ kind, ..., text, doneText }], reward: { gp, xp, items: [[name, n]],
//   choice: [[name, n, label]] (pick one), innNights, heal (dice) }, thanks, after: [quest ids] }
//
// A step is finished when the save shows it:
//   talk  { npc }                 spoken to that place's keeper since the step began
//   go    { scene, place }        standing in that place
//   clear { scene, group }        that group of monsters on that map is all dead, fled or surrendered
//   kill  { n, creature }         n of that creature killed since the quest was taken
//   fetch { item, n }             carrying n of that item
// When the last step is done the quest is handed in to whoever gave it.
//
// On the character: questLog = { active: { [id]: { step, since, tally, talked } }, done: { [id]: day } } and
// tally = { kills: { [creature name]: n } }, counted when a fight ends. Each character has their own.
(function () {
  'use strict';
  const QUESTS = {
    'barn-rats': {
      id: 'barn-rats', giver: 'trader', title: 'Rats in the barn',
      rumour: 'The trader has been cursing about his barn. Something has been at the feed sacks, and it is not mice.',
      offer: '“Something has got into my barn, the long thatched one behind the shop. Big as terriers, and they bite. Clear them out and I will make it worth your while.”',
      steps: [{ kind: 'clear', scene: 'hommlet', group: 'barn-rats', townTarget: 'barn', text: 'Clear the giant rats out of the trader’s barn, the long building just north of his shop.', doneText: 'The barn is quiet. Return to the trader.' }],
      reward: { gp: 5, xp: 25, choice: [['Lantern, hooded', 1, 'A hooded lantern and a pint of oil', [['Oil (lamp), pint', 1]]], ['Rope, hemp (50 ft)', 1, 'Fifty feet of rope'], ['Rations, standard (1 day)', 7, 'A week of rations']] },
      thanks: '“Good riddance. Here is your coin, and take something off the shelf.”',
      helper: { type: 'farmhand', who: 'his farmhand', offer: 'The trader can spare his farmhand for the job: a strong pair of hands with a club and a leather jerkin.', leave: 'heads back to the farm' },
    },
    'grove-word': {
      id: 'grove-word', giver: 'wench', title: 'Word for the grove',
      rumour: 'The innkeeper wants a message carried to the druid, and nobody at the bar is in a hurry to walk it over.',
      offer: '“I have word for the druid and no one to carry it. His dwelling is at the south-east end of the village. Take him this, bring back his answer, and you will not pay for a bed here for a while.”',
      steps: [{ kind: 'talk', npc: 'druid', text: 'Carry the innkeeper’s message to the druid at his dwelling.', doneText: 'The druid reads it twice. “Tell him the grove will send what it can.” Return to the innkeeper.' }],
      reward: { gp: 2, xp: 15, innNights: 3 },
      thanks: '“That is what I hoped to hear. A private room is yours for three nights, and here is something for the walk.”',
    },
    'moat-frogs': {
      id: 'moat-frogs', giver: 'druid', title: 'Frogs at the moat',
      rumour: 'A herdsman lost two lambs near the old moathouse. He swears a frog took them. The druid is asking who will go and look.',
      offer: '“The frogs at the old moathouse have grown bold and are taking lambs from the near pastures. Thin them out: two will do. Go armed, and not alone if you can help it.”',
      steps: [{ kind: 'kill', townTarget: 'road', n: 2, creature: 'Giant frog', text: 'Kill two giant frogs at the moathouse, a league along the overgrown track from the road.', doneText: 'Two giant frogs are dead. Return to the druid.' }],
      reward: { gp: 15, xp: 50, heal: '1d8' },
      thanks: '“The flocks will be easier for it. Sit. Let me see to those wounds.”',
      helper: { type: 'woodsman', who: 'a woodsman of the grove', offer: 'The druid knows a woodsman who will go with you: spear, sling and leather, and he knows the marsh.', leave: 'goes back to the woods' },
    },
  };
  const visits={wench:'Inn of the Welcome Wench',smith:'Blacksmith',trader:"Trader’s establishment",druid:"Druid’s dwelling",moathouse:'The Moathouse',abbey:'The Old Abbey'};
  const GIVER_NAME = { wench: 'the innkeeper', smith: 'the smith', trader: 'the trader', druid: 'the druid' };

  const lg = c => (c.questLog && c.questLog.active && c.questLog.done) ? c.questLog : (c.questLog = { active: {}, done: {} });
  const day = () => { try { return Math.floor(nowAbs() / 1440); } catch (e) { return 0; } };
  const kills = c => (c.tally && c.tally.kills) || {};
  const isActive = (c, id) => !!lg(c).active[id];
  const isDone = (c, id) => id in lg(c).done;
  const open = (c, q) => !isActive(c, q.id) && !isDone(c, q.id) && !(q.after || []).some(id => !isDone(c, id));
  const offers = (c, giver) => Object.values(QUESTS).filter(q => q.giver === giver && open(c, q));
  const active = c => Object.keys(lg(c).active).map(id => ({ q: QUESTS[id] || lg(c).active[id].contract, st: lg(c).active[id] })).filter(x => x.q);
  const cur = (q, st) => q.steps[st.step] || null;
  const ready = (q, st) => st.step >= q.steps.length;

  function groupCleared(c, scene, group) {
    let rows = null;
    if (typeof SC !== 'undefined' && SC === scene && typeof FOES !== 'undefined' && c === CUR) rows = FOES.filter(f => f.gid === group);
    else { const st = lj(foesKey(c, scene)) || {}; rows = st[group] || null; }
    return !!rows && rows.length > 0 && rows.every(f => f.dead || f.fled || f.surrendered || f.hp <= 0);
  }
  function stepDone(c, step, st) {
    if (step.kind === 'talk') return !!(st.talked && st.talked[step.npc]);
    if (step.kind === 'go') return c === CUR && typeof SC!=='undefined' && SC === step.scene && (!step.place || placeAt(tok.x,tok.y)?.id===step.place);
    if (step.kind === 'clear') return groupCleared(c, step.scene, step.group);
    if (step.kind === 'kill') return killed(c, step, st) >= step.n;
    if (isExchange(step)) return st.confirmed===st.step;
    if (step.kind === 'fetch') return carried(c, {...step,kind:'show'}) >= (step.n || 1);
    return false;
  }
  function killed(c, step, st) { const k = String(step.creature || '').toLowerCase(), now = kills(c), was = st.tally || {}; let n = 0; Object.keys(now).forEach(nm => { if (!k || nm.toLowerCase() === k || nm.replace(/ #\d+$/, "").toLowerCase() === k) n += now[nm] - (was[nm] || 0); }); return n; }
  const isExchange=s=>s?.kind==='show'||s?.kind==='deliver';
  // Resolve ownership through the entire container chain, including stored packs.
  function eligible(c,s){
    const items=c.items||[],byId=new Map(items.filter(r=>r?._id).map(r=>[r._id,r]));
    return items.filter(r=>{
      if(!r||r.unid||r.treasure||String(r.name).trim().toLowerCase()!==s.item.toLowerCase())return false;
      if(!Number.isSafeInteger(+(r.qty??1))||+(r.qty??1)<1)return false;
      const seen=new Set();
      for(let x=r;x;){
        if(x.away||x._nocarry||seen.has(x))return false;
        if(!x.in)break;
        seen.add(x);x=byId.get(x.in);
        if(!x)return false;
      }
      if(s.kind==='show')return true;
      if(r.worn||r.st?.lit||r.coins||items.some(x=>x?.in&&x.in===r._id))return false;
      if(typeof isWorn==='function'&&isWorn(c,r))return false;
      const w=c.weapons?.[c.wieldIdx||0];
      return !w || (w.itemId?w.itemId!==r._id:w.name!==r.name);
    });
  }
  const carried=(c,s)=>eligible(c,s).reduce((n,r)=>n+Number(r.qty??1),0);
  function exchange(id,index,recipient){
    if(!window.SceneEconomy||CB||!openPlace)return false;
    const p=openPlace;
    if(p.contactId?!GCCContacts.valid(p):SC!=='hommlet'||placeAt(tok.x,tok.y)?.id!==p.id)return false;
    if(recipient!==p.id&&(!p.contactId||recipient!=='npc-'+p.contactId))return false;
    return SceneEconomy.run(()=>{
      const st=lg(CUR).active[id],s=st?.contract?.steps[index];
      if(!isExchange(s)||st.step!==index||s.npc!==recipient||carried(CUR,s)<s.n)return false;
      if(s.kind==='deliver'){
        let left=s.n;
        for(const r of eligible(CUR,s)){
          const qty=Number(r.qty??1),take=Math.min(qty,left);
          if(take===qty)CUR.items.splice(CUR.items.indexOf(r),1);
          else r.qty=qty-take;
          left-=take;
          if(!left)break;
        }
        if(left)throw Error('Inventory changed. Reopen the conversation.');
        deriveGear(CUR);
      }
      st.confirmed=index;
      tick();
      return true;
    });
  }
  const stepLine = (c, q, st) => { const s = cur(q, st); if (!s) return 'Return to ' + (q.contactName||GIVER_NAME[q.giver]) + '.'; return (q.contactName&&q.steps.length>1?'Step '+(st.step+1)+' of '+q.steps.length+' · ':'') + s.text + (isExchange(s)?' ('+carried(c,s)+' of '+s.n+' eligible)':s.kind === 'kill' ? ' (' + Math.min(s.n, killed(c, s, st)) + ' of ' + s.n + ')' : ''); };

  // Move every active quest on as far as the save shows; tell the player what changed.
  function tick() {
    const c = typeof CUR !== 'undefined' ? CUR : null; if (!c) return;
    let changed = false;
    active(c).forEach(({ q, st }) => { while (!ready(q, st) && stepDone(c, cur(q, st), st)) { const s = cur(q, st); delete st.confirmed; st.step++; st.talked = {}; if(st.contract && cur(q,st)?.kind==='kill')st.tally={...kills(c)}; changed = true; const t = q.title + ': ' + (s.doneText || 'done.'); logl(ESC(t)); } });
    if (changed) { saveChar(c); if (typeof draw === 'function') draw(); }
  }
  function visit(){
    if(typeof CUR!=='undefined'&&CUR&&Object.values(CUR.questLog?.active||{}).some(st=>st.contract?.steps?.[st.step]?.kind==='go'))tick();
  }
  function talked(placeId, actorId) {
    const c = CUR; if (!c) return;
    let hit = false; active(c).forEach(({ q, st }) => { const s = cur(q, st); if (s && s.kind === 'talk' && (s.npc === placeId || (actorId && actorId===s.npc))) { (st.talked = st.talked || {})[s.npc] = true; hit = true; } });
    if (hit) tick();
  }
  function fightEnd(foes) {
    const c = CUR; if (!c || !foes) return;
    const t = c.tally = c.tally || {}, kk = t.kills = t.kills || {};
    foes.forEach(f => { if (f && (f.dead || f.hp <= 0) && !f.fled && !f.surrendered && !f._tallied) { f._tallied = true; kk[f.name] = (kk[f.name] || 0) + 1; } });
  }
  function accept(id, withHelper, contract) {
    const c = CUR, q = QUESTS[id] || (contract?.id===id && contract); if (!c || !q || !open(c, q)) return;
    lg(c).active[id] = { step: 0, since: day(), tally: Object.assign({}, kills(c)), talked: {} };
    if(q.contactName)lg(c).active[id].contract=q;
    saveChar(c); const t = 'Quest taken: ' + q.title + '. ' + q.steps[0].text; logl(ESC(t));
    if (withHelper) askHelper(id);
    tick();
  }
  // a helper lent by the quest giver; comes for this quest only (no wage, no share)
  const helperOf = id => (typeof party === 'function' ? party() : []).find(m => m.quest === id) || null;
  function askHelper(id) {
    const c = CUR, q = QUESTS[id], st = c && lg(c).active[id]; if (!q || !q.helper || !st || st.helped || typeof addQuestHelper !== 'function') return;
    if (addQuestHelper(q.helper.type, id, q.helper.who)) { st.helped = true; saveChar(c); }
  }
  // is this fight the job the helper was lent for?
  function helperFights(m, foes, group) {
    const c = CUR, q = m && QUESTS[m.quest], st = q && c && lg(c).active[m.quest], s = st && cur(q, st); if (!s) return false;
    if (s.kind === 'clear') return SC === s.scene && !!group && group.id === s.group;
    if (s.kind === 'kill') { const k = String(s.creature || '').toLowerCase(); return (foes || []).some(f => !k || String(f.name).toLowerCase() === k); }
    return false;
  }
  // a helper who ran is back with the giver: the Work tab offers him again
  function helperRan(id) {
    const c = CUR, q = QUESTS[id], st = c && lg(c).active[id]; if (!q || !st) return null;
    st.helped = false; saveChar(c); return GIVER_NAME[q.giver] || 'the one who sent him';
  }
  function helperLeaves(id) {
    const q = QUESTS[id], m = helperOf(id); if (!m || typeof dropQuestHelper !== 'function') return;
    dropQuestHelper(m, m.dead || (typeof aHp === 'function' && aHp(m) <= -10) ? null : (q && q.helper ? q.helper.leave : 'goes home'));
  }
  function stockItem(name) { for (const sh of ['general', 'blacksmith']) { const L = ADNDEquipment.getShopListing(sh, null, { stock: 'town' }) || { items: [] }, it = L.items.find(x => x.name === name); if (it) return it; } return null; }
  function handIn(id, choice) {
    if (!window.SceneEconomy) return false;
    return SceneEconomy.run(() => collect(id, choice));
  }
  function collect(id, choice) {
    const c = CUR, st = c && lg(c).active[id], q = QUESTS[id] || st?.contract; if (!q || !st || !ready(q, st)) return false;
    const R = q.reward || {};
    if (R.choice && R.choice.length && (choice == null || !R.choice[choice])) return false;
    const got = [];
    if (R.gp) { const p = purse(c); p.gp += R.gp; setPurse(c, p); got.push(R.gp + ' gp'); }
    const give = (nm, n, label) => { const it = stockItem(nm); if (!it) throw Error("Reward unavailable. "+nm); for (let i = 0; i < (n || 1); i++) grantItem(c, it); got.push((label || nm).toLowerCase()); };
    (R.items || []).forEach(r => give(r[0], r[1], r[2]));
    if (R.choice && R.choice.length) { const r = R.choice[choice]; give(r[0], r[1], r[2]); (r[3] || []).forEach(x => { const it = stockItem(x[0]); if (!it) throw Error("Reward unavailable. "+x[0]); for (let i = 0; i < (x[1] || 1); i++) grantItem(c, it); }); }
    if (R.innNights) { c.innNights = (+c.innNights || 0) + R.innNights; got.push(R.innNights + ' nights in a private room at the inn'); }
    if (R.heal) { const m = /^(\d+)d(\d+)$/.exec(R.heal), mx = +c.hpMax || 0, was = +(c.hpCurrent != null ? c.hpCurrent : mx); let h = 0; if (m) for (let i = 0; i < +m[1]; i++) h += 1 + Math.floor(Math.random() * +m[2]); c.hpCurrent = Math.min(mx, was + h); if (c.hpCurrent > was) got.push((c.hpCurrent - was) + ' hit points healed'); }
    delete lg(c).active[id]; lg(c).done[id] = day(); if(st.contract)(lg(c).titles ||= {})[id]=q.title; helperLeaves(id);
    saveChar(c);
    if (R.xp) {
      const award=personalMembers.length?shareXP(R.xp):{mine:R.xp,res:awardXP(R.xp)};
      got.push(awardLabel(award.mine,award.res) + ' experience'+(personalMembers.length?' for '+c.characterName:''));
    }
    const t = 'Quest done: ' + q.title + (got.length ? '. ' + got.join(', ') : '') + '.'; nar(q.thanks || 'Done.'); logl(ESC(t)); hud(); if (typeof draw === 'function') draw();
    return true;
  }
  function abandon(id) { const c = CUR; if (!c || !lg(c).active[id]) return; delete lg(c).active[id]; helperLeaves(id); saveChar(c); logl('Gave up the quest: ' + ESC(QUESTS[id] ? QUESTS[id].title : lg(c).titles?.[id]||id) + '.'); }

  // What a keeper has for this character: quests to take, quests to hand in. '!' or '?' over the token.
  function business(placeId) {
    const c = typeof CUR !== 'undefined' ? CUR : null; if (!c) return { offers: [], handIns: [], talks: [] };
    const act = active(c);
    const exchanges=act.filter(({q,st})=>{const s=cur(q,st);return isExchange(s)&&s.npc===placeId});
    return { exchanges, offers: offers(c, placeId), handIns: act.filter(x => x.q.giver === placeId && ready(x.q, x.st)), waiting: act.filter(x => !exchanges.includes(x) && x.q.giver === placeId && !ready(x.q, x.st)),
      talks: act.filter(x => { const s = cur(x.q, x.st); return s && s.kind === 'talk' && s.npc === placeId; }) };
  }
  function mark(placeId) { const b = business(placeId); return b.exchanges?.length || b.handIns.length || b.talks.length ? '?' : b.offers.length ? '!' : ''; }
  const hasWork = placeId => { const b = business(placeId); return !!(b.exchanges?.length || b.offers.length || b.handIns.length || b.waiting.length); };
  const rewardText = R => [R.gp ? R.gp + ' gp' : '', R.xp ? R.xp + ' experience' : '', (R.items || []).map(r => (r[2] || r[0]).toLowerCase()).join(', '), R.innNights ? R.innNights + ' nights in a private room' : '', R.heal ? 'your wounds tended' : '', R.choice && R.choice.length ? 'and your pick of: ' + R.choice.map(r => (r[2] || r[0]).toLowerCase()).join(', ') : ''].filter(Boolean).join(' · ') || 'None';
  // A placed actor owns the offer. Accepted terms travel with the character.
  function contactWork(p){
    const giver='npc-'+p.contactId, id='job-'+p.contactId, c=p.job;
    const b=business(giver);
    let quest;
    if(c&&open(CUR,{id})){
      const steps=[];
      for(const suffix of ['','2','3']){
        const kind=c['job'+suffix];
        if(!kind)break;
        const npc=c['recipient'+suffix],creature=c['creature'+suffix],n=+c['number'+suffix];
        if(kind==='go'){
          const target=c['place'+suffix],town=Object.hasOwn(GIVER_NAME,target);
          steps.push({kind,scene:town?'hommlet':target,place:town?target:null,townTarget:town?target:null,text:'Visit '+visits[target]+'.'});
        }else if(kind==='show'||kind==='deliver'){
          const item=c['item'+suffix],show=kind==='show';
          const who=show?p.name:GIVER_NAME[npc]?GIVER_NAME[npc]+' in Hommlet':c['recipient'+suffix+'Name'];
          steps.push({kind,npc:show?giver:npc,item,n,text:(show?'Show ':'Deliver ')+n+' × '+item+' to '+who+(show?' (keep the item).':' (hand over permanently).')});
        }else if(kind==='talk'){
          const label=GIVER_NAME[npc]?GIVER_NAME[npc]+' in Hommlet':c['recipient'+suffix+'Name'];
          steps.push({kind,npc,text:'Speak to '+label+'.'});
        }else steps.push({kind:'kill',creature,n,text:'Defeat '+n+' × '+(creature||'any creature')+'.'});
      }
      steps.forEach((s,i)=>{s.doneText=steps[i+1]?.text||'Return to '+p.name+'.'});
      quest={id,giver,contactName:p.name,title:c.title,offer:c.offer||'',steps,
        thanks:c.thanks,reward:{gp:+c.gold,xp:+c.experience}};
      b.offers.push(quest);
    }
    if(!quest&&!b.exchanges.length&&!b.handIns.length&&!b.waiting.length)return null;
    return {quest,html:'<div class="cat">Personal request</div>'+workBody(p,b)};
  }
  function workBody(p, b=business(p.id)) {
    const c = CUR; let h = '';
    for(const {q,st} of b.exchanges||[]){
      const s=cur(q,st),ok=carried(c,s)>=s.n;
      h+='<div class="cat">'+ESC(q.title)+'</div><p>'+ESC(stepLine(c,q,st))+'</p>'+
        '<button class="buy" data-exchange="'+ESC(q.id)+'" data-stage="'+st.step+'" data-to="'+ESC(s.npc)+'"'+(ok?'':' disabled')+'>'+
        (s.kind==='show'?'Show ':'Hand over ')+s.n+' × '+ESC(s.item)+'</button>'+
        (ok?'':'<p>Carry the identified items yourself.'+(s.kind==='deliver'?' Unequip them and empty any containers first.':'')+'</p>');
    }
    b.handIns.forEach(({ q }) => { const R = q.reward || {};
      h += '<div class="cat">' + ESC(q.title.toUpperCase()) + ' · DONE</div><div style="margin:4px 0 8px">' + ESC(q.thanks || '') + '</div>'
        + (R.choice && R.choice.length ? R.choice.map((r, i) => '<div class="row"><span class="nm">' + ESC(r[2] || r[0]) + '</span><button class="buy" data-qh="' + ESC(q.id) + '" data-qc="' + i + '">Take this</button></div>').join('')
          : '<div class="row"><span class="nm">' + ESC(rewardText(R)) + '</span><button class="buy" data-qh="' + ESC(q.id) + '">Collect</button></div>'); });
    b.offers.forEach(q => { h += '<div class="cat">' + ESC(q.title.toUpperCase()) + '</div><div style="margin:4px 0 6px">' + ESC(q.offer) + '</div>' + (q.contactName?'<ol>'+q.steps.map(s=>'<li>'+ESC(s.text)+'</li>').join('')+'</ol>':'')
      + (q.helper ? '<div style="margin:0 0 6px;font-size:14px;color:var(--tx2)">' + ESC(q.helper.offer) + ' Lent for this job only; takes no share.</div>' : '')
      + '<div class="row"><span class="nm" style="font-size:13px;color:var(--tx3)">Reward: ' + ESC(rewardText(q.reward || {})) + '</span>'
      + (q.helper ? '<button class="buy" data-qa="' + ESC(q.id) + '" data-qw="1">Take it, with ' + ESC(q.helper.who) + '</button>' : '')
      + '<button class="buy" data-qa="' + ESC(q.id) + '">Take ' + (q.helper ? 'it alone' : 'the work') + '</button></div>'; });
    b.waiting.forEach(({ q, st }) => { const m = helperOf(q.id);
      h += '<div class="cat">' + ESC(q.title.toUpperCase()) + ' · UNDER WAY</div><div style="margin:4px 0 8px">' + ESC(stepLine(c, q, st)) + '</div>'
        + (m ? '<div style="margin:-4px 0 8px;font-size:14px;color:var(--tx3)">' + ESC(m.name) + ' is with you.</div>'
          : q.helper && !st.helped ? '<div class="row"><span class="nm" style="font-size:14px;color:var(--tx2)">' + ESC(q.helper.offer) + '</span><button class="buy" data-qhelp="' + ESC(q.id) + '">Take the helper along</button></div>' : ''); });
    return h || '<div class="empty" style="padding:8px 0">“Nothing needs doing just now.”</div>';
  }
  function bindWork(root, redraw, contract) {
    root.querySelectorAll('[data-exchange]').forEach(el=>el.onclick=()=>{
      if(!el.isConnected)return;
      if(exchange(el.dataset.exchange,+el.dataset.stage,el.dataset.to)){hud();renderWield();}
      redraw();
    });
    root.querySelectorAll('[data-qa]').forEach(el => el.onclick = () => { accept(el.dataset.qa, !!el.dataset.qw,contract); redraw(); });
    root.querySelectorAll('[data-qhelp]').forEach(el => el.onclick = () => { askHelper(el.dataset.qhelp); redraw(); });
    root.querySelectorAll('[data-qh]').forEach(el => el.onclick = () => { if (!el.isConnected) return; handIn(el.dataset.qh, el.dataset.qc != null ? +el.dataset.qc : null); redraw(); });
  }
  function rumours() { const c = CUR; return c ? Object.values(QUESTS).filter(q => q.rumour && open(c, q)).map(q => q.rumour) : []; }
  // A destination is derived from the current step, never stored on the PC.
  function townTarget(q,st){
    const step=cur(q,st);
    const target=step?.npc||(!step?q.giver:null);
    if(q.contactName&&target?.startsWith('npc-')){
      return window.GCCCreatureScenes?.contacts().some(p=>'npc-'+p.contactId===target)?target:null;
    }
    return !step?q.giver:step.townTarget||(step.kind==='talk'||isExchange(step)?step.npc:null);
  }
  function destinations(){
    return active(CUR).map(({q,st})=>({id:q.id,title:q.title,place:townTarget(q,st)})).filter(d=>d.place);
  }
  function journalBody() {
    const c = CUR, act = active(c), done = Object.keys(lg(c).done);
    const mission=window.DungeonMissions?.journal()||'';
    let h = act.length||mission ? mission : '<div class="empty" style="padding:8px 0">No work in hand. The innkeeper hears most of what needs doing: ask for rumours.</div>';
    act.forEach(({ q, st }) => {
      const place=townTarget(q,st);
      const show=place&&typeof SC!=='undefined'&&SC==='hommlet'&&!CB?
        '<button type="button" class="btn" data-qmap="'+ESC(q.id)+'">Show on map</button>':'';
      h += '<div class="cat">' + ESC(q.title.toUpperCase()) + '</div><div style="margin:4px 0 2px">' + ESC(stepLine(c, q, st)) + '</div><div class="row"><span class="nm" style="font-size:13px;color:var(--tx3)">From ' + ESC(q.contactName || GIVER_NAME[q.giver] || q.giver) + ' · reward: ' + ESC(rewardText(q.reward || {})) + '</span>'+show+'<button class="btn" data-qx="' + ESC(q.id) + '">Give up</button></div>'; });
    if (done.length) h += '<div class="cat">DONE</div>' + done.map(id => '<div style="font-size:14px;color:var(--tx3)">' + ESC(QUESTS[id] ? QUESTS[id].title : lg(c).titles?.[id]||id) + '</div>').join('');
    return h;
  }
  window.ADNDQuests = { visit, visits, contactWork, QUESTS, tick, talked, fightEnd, accept, handIn, abandon, business, mark, hasWork, workBody, bindWork, rumours, destinations, journalBody, helperFights, helperRan, active: () => active(CUR) };
})();
