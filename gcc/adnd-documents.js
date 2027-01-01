// Read-only projections. Addresses are scoped to the current saved party, never permissions.
window.ADNDDocuments=(()=>{
  const id=x=>String(x??'').trim();
  const key=(type,x)=>type+':'+encodeURIComponent(id(x));
  function actor(pc,ret,member=null){
    if(!id(pc?._id))throw Error('Missing character ID.');
    if(member===null)return key('actor',pc._id);
    const slot=id(member.id),members=ret?.members||[],mounts=ret?.mounts||[];
    const hits=[...members,...mounts].filter(x=>id(x.id)===slot);
    if(!slot||hits.length!==1||hits[0]!==member)throw Error('Unverified carrier.');
    const mount=mounts.includes(member);
    if(!mount&&slot===id(pc._id))throw Error('Ambiguous actor ID.');
    return key(mount?'creature':'actor',slot);
  }
  function inventory(pc,ret,member=null){
    const target=actor(pc,ret,member),self=actor(pc,ret),result=[];
    function visit(sheet,personal){
      const rows=sheet.items||[],byId=new Map(),scope=personal?target:self;
      rows.forEach(r=>{
        if(!r||typeof r!=='object')throw Error('Invalid inventory row.');
        const k=id(r._id);
        if(!k)return; // Older personal equipment may have no ID. Never persist an index.
        if(byId.has(k))throw Error('Duplicate item ID.');
        byId.set(k,r);
      });
      rows.forEach((r,index)=>{
        let root=r,excluded=false;
        const seen=new Set();
        while(true){
          if(seen.has(root))throw Error('Container loop.');
          seen.add(root);
          if(root._nocarry)excluded=true;
          if(!id(root.in))break;
          if(root.away)throw Error('Conflicting equipment locations.');
          root=byId.get(id(root.in));
          if(!root)throw Error('Missing parent container.');
        }
        let carrier=scope;
        if(root.away){
          if(root.away.hold==null)carrier=null;
          else{
            const slot=id(root.away.hold);
            const holder=[...(ret?.members||[]),...(ret?.mounts||[])].find(x=>id(x.id)===slot);
            if(!holder||personal)throw Error('Unknown equipment carrier.');
            carrier=actor(pc,ret,holder);
          }
        }
        const itemId=id(r._id);
        result.push(Object.freeze({key:itemId?JSON.stringify([self,scope,itemId]):null,
          index,personal,carrier,root:id(root._id),exposed:!excluded&&carrier===target}));
      });
    }
    visit(pc,false);
    if(member?.ch){
      if(member.ch===pc||member.ch.items&&member.ch.items===pc.items)throw Error('Shared inventory reference.');
      visit(member.ch,true);
    }
    return Object.freeze(result);
  }
  return Object.freeze({actor,inventory});
})();

// Shared item model. Legacy rows are projected without modifying the save.
window.ADNDItemRules=(()=>{
const ISAVE = { crystal: [5, 5, 19, 20, 10, 5, 3, 15], leather: [10, 3, 4, 20, 1, 6, 4, 13], metal: [7, 1, 6, 20, 1, 2, 1, 11], paper: [16, 2, 11, 20, 1, 20, 18, 20],
  pottery: [10, 3, 17, 20, 5, 6, 3, 5], cloth: [12, 1, 10, 20, 1, 15, 10, 14], stone: [3, 1, 17, 18, 1, 2, 1, 14], wood: [10, 1, 10, 20, 2, 7, 5, 10] };
const ISAVE_COL = { acid: 0, cold: 1, crush: 2, disintegrate: 3, fall: 4, magicfire: 5, fire: 6, lightning: 7 };
function inferMaterial(r) {
  const n = String(r.name || '').toLowerCase();
  if (r.treasure === 'gem') return 'stone';
  if (/parchment|scroll(?!case)|spellbook|book|map\b|paper/.test(n)) return 'paper';
  if (/vial|potion|bottle|glass|lens/.test(n)) return 'crystal';
  if (/^oil|oil flask|\bjar\b|\burn\b|bone/.test(n)) return 'pottery';
  if (/gem|quartz|turquoise|onyx|garnet|pearl|topaz|opal|chalk|sling stone|stone/.test(n)) return 'stone';
  if (/leather|backpack|pouch|purse|satchel|waterskin|quiver|saddle|boots|belt/.test(n)) return 'leather';
  if (/rope|sack|blanket|bedroll|canvas|cloak|robe|net\b|thread|cloth|tent|ration|soap|padded/.test(n)) return 'cloth';
  if (/torch|club|staff|bow|arrow|bolt|javelin|spear|lance|pole|ladder|shield|\bbox\b|chest|barrel|firewood|wooden|instrument|dart/.test(n)) return 'wood';
  return 'metal';
}

const materials={crystal:'Crystal / glass',leather:'Leather',metal:'Metal',paper:'Paper',pottery:'Pottery / bone',cloth:'Rope / cloth',stone:'Stone / gem',wood:'Wood'};
const types=['equipment','weapon','armor','shield','ammunition','container','consumable','scroll','treasure','light','magic item'];
function profile(r){
  const doc=r.itemRules||{};
  if(doc.version!=null&&doc.version!==1)throw Error('Unsupported item rules version.');
  const n=String(r.name||'');
  const type=doc.type||(+r.cap>0||r.capQty?'container':r.treasure?'treasure':
    ({weapon:'weapon',ranged:'weapon',armor:'armor',shield:'shield',ammo:'ammunition'})[r.notes]||
    (/^scroll/i.test(n)?'scroll':/^(torch|lantern)/i.test(n)?'light':/^(potion|ration)/i.test(n)?'consumable':r.magic?'magic item':'equipment'));
  const catalog=window.ADNDEquipment;
  const group=({weapon:'WEAPONS',ranged:'RANGED_WEAPONS',armor:'ARMOR',shield:'SHIELDS',ammo:'AMMO',supply:'SUPPLIES'})[r.notes];
  const template=r.ref&&catalog?.[group]?.[r.ref];
  const material=doc.material||template?.material||inferMaterial(template?.name?{...r,name:template.name}:r);
  const enhancement=doc.enhancement??Number(/\+\s*(\d+)/.exec(n)?.[1]||0);
  const artifact=doc.artifact??(r.artifact||r.relic?2:0);
  const protection=doc.protection??'exposed';
  if(!types.includes(type)||!Object.hasOwn(materials,material)||![0,2,3].includes(artifact)||
     !['exposed','intact','sealed'].includes(protection)||!Number.isSafeInteger(enhancement)||enhancement<0||
     !Number.isSafeInteger(doc.adjustment??0)||!Number.isSafeInteger(doc.until??0))throw Error('Invalid item save settings.');
  if(doc.effects!=null&&!window.ADNDProtection.valid(doc.effects))throw Error('Invalid wearer effects.');
  const magic=!!(artifact||enhancement||doc.combat?.abilities?.some?.(validAbility)||doc.effects&&doc.effects.kind!=='none'||r.magic||r.treasure==='magic'||(!r.itemRules&&/magic/i.test(n)));
  return Object.freeze({version:1,type,material,enhancement,artifact,protection,magic,...(doc.effects?{effects:Object.freeze({...doc.effects})}:{}),adjustment:doc.adjustment??0,until:doc.until??0});
}
function bonus(p){return (p.magic?Math.max(2,p.enhancement+1):0)+p.adjustment;}
function need(r,kind){
  if(!Object.hasOwn(ISAVE_COL,kind))throw Error('Unknown item hazard.');
  const p=profile(r),override=r.itemRules?.targets?.[kind];
  if(override!=null&&(!Number.isInteger(override)||override<1||override>20))throw Error('Invalid item target.');
  return p.artifact||override||ISAVE[p.material][ISAVE_COL[kind]]-bonus(p);
}
function inactive(r,minute){return !!r?.itemRules?.artifact&&r.itemRules.until>minute;}
// Combat overrides belong to the owned copy. Empty fields inherit catalogue values.
// Eligibility belongs to the current wielder, never to a saved weapon copy.
const races=['dwarf','elf','gnome','half-elf','halfling','half-orc','human'];
const classes=['assassin','cleric','druid','fighter','illusionist','magic-user','paladin','ranger','thief','monk','bard'];
const key=s=>String(s||'').trim().toLowerCase().replace(/[ _-]+/g,'-').replace(/^half(elf|orc)$/,'half-$1').replace(/^magicuser$/,'magic-user');
// Use the monster record, not a token nickname or size. An explicit list
// (including an empty one) overrides the bestiary name for custom monsters.
const dragonTypes='black blue brass bronze copper gold green red silver white'.split(' ');
const dragonFamilies=Object.fromEntries(dragonTypes.map(t=>[t+'Dragon',t[0].toUpperCase()+t.slice(1)+' dragons']));
const families=Object.freeze({...dragonFamilies,fiery:'Fire users and dwellers',regenerating:'Regenerating',giant:'Giant-kind',trueGiant:'True giants',dragon:'Dragons',undead:'Undead',demon:'Demons',devil:'Devils',elemental:'Elementals',golem:'Golems',lycanthrope:'Lycanthropes',goblinoid:'Goblinoids',orc:'Orcs'});
function creatureFamilies(target){
  const m=target?.M||target||{};
  if(Array.isArray(m.creatureFamilies)){
    const chosen=m.creatureFamilies.filter(k=>typeof k==='string'&&Object.hasOwn(families,k));
    if(chosen.some(k=>Object.hasOwn(dragonFamilies,k))&&!chosen.includes('dragon'))chosen.push('dragon');
    if(chosen.includes('trueGiant')&&!chosen.includes('giant'))chosen.push('giant');
    return chosen;
  }
  const n=String(m.species||(m.source==='osric'&&m.book)||m.name||'').toLowerCase().replace(/\s*#\d+$/,'').replace(/[,()_-]+/g,' ').replace(/\s+/g,' ').trim();
  const out=[];
  if(/^(?:(?:cloud|fire|frost|hill|stone|storm|fog|mountain|forest|sea|desert|wood) giants?|giants? (?:cloud|fire|frost|hill|stone|storm|fog|mountain|forest|sea|desert|wood)$|ogres?|oni|ettins?|trolls?|(?:ice|giant|spectral|two headed) trolls?|fomorians?|titans?)\b/.test(n)||/^giants?$/.test(n))out.push('giant');
  if(out.includes('giant')&&/^(?:(?:cloud|fire|frost|hill|stone|storm|fog|mountain|forest|sea|desert|wood) giants?|giants? (?:cloud|fire|frost|hill|stone|storm|fog|mountain|forest|sea|desert|wood))$/.test(n))out.push('trueGiant');
  if(/^(?:(?:black|blue|brass|bronze|copper|gold|green|red|silver|white) dragons?|dragons?(?: (?:black|blue|brass|bronze|copper|gold|green|red|silver|white))?)$/.test(n))out.push('dragon');
  if(out.includes('dragon')){
    const type=dragonTypes.find(t=>n.split(' ').includes(t));
    if(type)out.push(type+'Dragon');
  }
  if(target?.fiery??m.fiery??/^(?:fire elemental|elemental fire|red dragon|dragon red|gold dragon|dragon gold|hell hound|salamander|efreeti|efreet|fire giant|giant fire|pyrohydra|fire salamander)$/.test(n))out.push('fiery');
  if(target?.regenerating??m.regenerating??/^(?:(?:ice |giant |two headed )?trolls?|vampires?|ogre mage|oni)$/.test(n))out.push('regenerating');
  if((m.undead&&m.undead!=='None'&&m.undead!=='fiend')||/^(?:poltergeist|coffer corpse|skeletons?|zombies?|juju zombie|monster zombie|ghouls?|ghasts?|shadows?|wights?|wraiths?|mumm(?:y|ies)|spectres?|specters?|vampires?|ghosts?|liches|lich|banshees?|groaning spirit|death knight|demilich|undead)\b/.test(n))out.push('undead');
  if(/\bdemons?\b|^(?:quasit|vrock|hezrou|glabrezu|marilith|balor|nalfeshnee|babau)\b/.test(n))out.push('demon');
  if(/\bdevils?\b|^(?:erinyes|pit fiend|imp|lemure)\b/.test(n))out.push('devil');
  if(m.elemental===true||/^(?:(?:air|earth|fire|water) )?elementals?\b/.test(n))out.push('elemental');
  if(/^(?:(?:clay|flesh|iron|stone) )?golems?\b/.test(n))out.push('golem');
  if(/^(?:lycanthrope|were(?:bear|boar|rat|tiger|wolf))\b/.test(n))out.push('lycanthrope');
  if(/^(?:goblin|hobgoblin|bugbear)s?\b/.test(n))out.push('goblinoid');
  if(/^orcs?\b/.test(n))out.push('orc');
  return out;
}
// Carry eligible bonuses with the projectile. Resolve after melee redirection.
function against(w,target){
  if(!w?.versus)return w;
  let magic=w.versus.base,category='';
  for(const k of creatureFamilies(target)){
    if(w.versus[k]>magic){magic=w.versus[k];category=families[k];}
  }
  return {...w,magic,magicLabel:category?'magic vs '+category:'magic'};
}
// The target is determined after firing into melee, even after the last charge.
function damageFactor(w,target){
  if(w.hurl)return throwFactor(w,target);
  if(w.ranged||!w.meleePowers)return 1;
  return Math.max(1,w.meleePowers.any||1,...creatureFamilies(target).map(k=>w.meleePowers[k]||1));
}
function throwProfile(base,combat){
  const range=combat?.throwRange;
  return base&&Number.isInteger(range)&&range>=5&&range<=500?{...base,inc:range/5}:base;
}
function throwFactor(w,target){
  if(!w?.hurl||!w.throwPowers)return 1;
  const {normal,byFamily}=w.throwPowers;
  return Math.max(normal,...creatureFamilies(target).map(k=>byFamily[k]||1));
}
// Knowledge follows the actor. Explicit activation also depends on the owned copy.
const wordKey=s=>typeof s==='string'?s.trim().replace(/\s+/g,' ').toLowerCase():'';
function commandState(c,r,a){
  const word=wordKey(a.word);
  const known=!!word&&Array.isArray(c?.knownCommands)&&c.knownCommands.includes(word);
  const active=known&&(!a.manual||!!r?._id&&Array.isArray(c.activeCommands)&&
    c.activeCommands.some(x=>x?.word===word&&x.item===r._id));
  return {word,known,active};
}
function commandChange(c,r,a,action,gm){
  const {word,known,active}=commandState(c,r,a);
  if(!word||!c.items?.includes(r)||!r.itemRules?.combat?.abilities?.includes(a))throw Error('Reopen this item.');
  const learned=Array.isArray(c.knownCommands)?c.knownCommands:[];
  const enabled=Array.isArray(c.activeCommands)?c.activeCommands:[];
  if(gm&&action==='teach'&&!known)return {knownCommands:[...learned,word]};
  if(gm&&action==='forget'&&known)return {knownCommands:learned.filter(k=>k!==word),activeCommands:enabled.filter(x=>x?.word!==word)};
  if(known&&a.manual&&r._id){
    if(action==='activate'&&!active&&!r.in&&!r.away&&!r._nocarry)return {activeCommands:[...enabled,{word,item:r._id}]};
    if(action==='deactivate'&&active)return {activeCommands:enabled.filter(x=>x?.word!==word||x.item!==r._id)};
  }
  throw Error('That command is unavailable.');
}
function commandControls(c,r,add,gm,locked,commit){
  const groups=new Map();
  for(const a of r.itemRules?.combat?.abilities||[]){
    if(!validAbility(a)||!a.word)continue;
    const key=wordKey(a.word);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(a);
  }
  for(const group of groups.values()){
    const a=group.find(x=>x.manual)||group[0],{known,active}=commandState(c,r,a);
    const box=add('div','','border-top:1px solid #765431;padding:7px 0;overflow-wrap:anywhere');
    box.textContent='Command word · '+(known||gm?a.word:'Unknown')+' · '+group.map(x=>x.name).join(', ');
    const message=document.createElement('small');
    message.style.display='block';box.append(message);
    if(locked){message.textContent='Change commands outside combat and travel.';continue;}
    function button(action,label){
      const el=document.createElement('button');
      el.type='button';el.dataset.command=action;el.textContent=label;
      el.style.cssText='background:#392a1a;border:1px solid #856438;color:#efd699;font:inherit;border-radius:4px;margin:6px 6px 0 0;padding:5px 9px;cursor:pointer';
      el.onclick=()=>{try{commit(a,action)}catch(e){message.textContent=e.message}};
      box.append(el);
    }
    if(gm)button(known?'forget':'teach',known?'Forget word (GM)':'Teach word (GM)');
    if(known&&a.manual){
      if(active)button('deactivate','Deactivate');
      else if(r.in||r.away||r._nocarry)message.textContent='Carry this item directly to activate it.';
      else button('activate','Speak word');
    }
  }
}
function validAbility(a){
  return a?.version===1&&typeof a.name==='string'&&a.name.trim().length>0&&a.name.length<=60&&
    (a.word===undefined||typeof a.word==='string'&&!!wordKey(a.word)&&a.word.length<=60)&&
    (a.manual===undefined||typeof a.manual==='boolean'&&(!a.manual||!!a.word))&&
    (a.race===''||races.includes(a.race))&&(a.cls===''||classes.includes(a.cls))&&
    (a.target===undefined||a.target===''||typeof a.target==='string'&&Object.hasOwn(families,a.target))&&(a.returning===undefined||typeof a.returning==='boolean')&&!(a.returning&&a.target)&&
    (a.meleeFactor===undefined||[1,2,3].includes(a.meleeFactor))&&
    (a.thrownFactor===undefined||[1,2,3].includes(a.thrownFactor))&&
    Number.isInteger(a.bonus)&&a.bonus>=0&&a.bonus<=20&&
    !!(a.meleeFactor>1||a.returning||a.thrownFactor>1||(a.bonus&&(a.race||a.cls||a.target||a.word)));
}
function weaponPower(c,r,base,minute){
  const rules=r?.itemRules?.combat;
  const allowed=powered(r,minute);
  let bonus=rules?.bonus??(rules?.keen?1:base),winner=null;
  const list=Array.isArray(rules?.abilities)?rules.abilities:[];
  const levels=String(c?.characterClass||'').split('/').map(key);
  const entries=[],targets={};
  let throwPowers=null,meleePowers=null;
  for(const a of list){
    if(!validAbility(a))continue;
    const missing=[];
    if(a.race&&a.race!==key(c?.race))missing.push(a.race);
    if(a.cls&&!levels.includes(a.cls))missing.push(a.cls);
    if(a.word){
      const state=commandState(c,r,a);
      if(!state.known)missing.push('command word');
      else if(!state.active)missing.push('activation');
    }
    const entry={ability:a,missing};
    entries.push(entry);
    if(allowed&&!missing.length&&(a.returning||a.thrownFactor>1)){
      const t=throwPowers??={normal:1,returning:false,byFamily:{}};
      if(a.returning)t.returning=true;
      if(a.target)t.byFamily[a.target]=Math.max(t.byFamily[a.target]||1,a.thrownFactor);
      else t.normal=Math.max(t.normal,a.thrownFactor||1);
    }
    if(allowed&&!missing.length&&a.meleeFactor>1){
      const k=a.target||'any';
      meleePowers??={};
      meleePowers[k]=Math.max(meleePowers[k]||1,a.meleeFactor);
    }
    if(!a.bonus)continue;
    if(a.target){
      if(allowed&&!missing.length)targets[a.target]=Math.max(targets[a.target]||0,a.bonus);
      continue;
    }
    if(allowed&&!missing.length&&a.bonus>bonus){winner=entry;bonus=a.bonus;}
  }
  return {bonus:allowed?bonus:0,entries,winner,allowed,throwPowers,meleePowers,versus:Object.keys(targets).length?{base:bonus,...targets}:null};
}
function inspectPower(c,r,base,minute,row){
  const p=weaponPower(c,r,base,minute);
  if(!p.entries.length)return;
  row(p.entries.some(x=>x.ability.target)?'Before target bonuses':'Effective magic','+'+p.bonus+' hit and damage');
  for(const entry of p.entries){
    const a=entry.ability;
    const reason=entry.missing.length?'Needs '+entry.missing.join(' and '):
      !p.allowed?(inactive(r,minute)?'Temporarily suppressed':'No charges'):
      !a.bonus&&a.meleeFactor>1?(a.target?'On matching melee hit':'On melee hit'):
      !a.bonus?(a.target?'On matching throw':'On throw'):
      a.target?(a.bonus>p.bonus&&p.versus?.[a.target]===a.bonus?'On matching target':'Equal or higher bonus applies'):
      p.winner===entry?'Active':'Equal or higher bonus applies';
    const powers=[a.meleeFactor>1?'Melee ×'+a.meleeFactor:'',a.thrownFactor>1?'Thrown ×'+a.thrownFactor:'',a.returning?'Returns on hit or miss':''];
    row(a.name+(a.bonus?' +'+a.bonus:''),[a.race,a.cls,a.target&&families[a.target],reason,...powers].filter(Boolean).join(' · '));
  }
}
function abilityEditor(panel,old){
  const box=document.createElement('div'),add=document.createElement('button');
  box.style.gridColumn='1/-1';panel.append(box);
  add.type='button';add.className='btn';add.id='iw-add-ability';add.textContent='+ Conditional weapon ability';
  const help=document.createElement('small');
  help.style.display='block';
  help.textContent='All selected requirements must match. Highest bonus and highest thrown multiplier apply separately. Leave Magic + blank for a multiplier-only ability. Returning applies to all targets.';
  box.append(add,help);
  function update(){help.hidden=!box.querySelector('.iw-ability');}
  function append(a={}){
    const group=document.createElement('div');
    group.className='iw-grid iw-ability';
    group.style.cssText='border-top:1px solid #654f37;padding:8px 0;margin-top:6px';
    function field(k,title,options){
      const label=document.createElement('label'),el=document.createElement(options?'select':'input');
      label.className='gr-f';label.textContent=title;el.dataset.ability=k;
      if(options){
        el.add(new Option('Any',''));
        for(const v of options)el.add(new Option(v[0].toUpperCase()+v.slice(1),v));
      }
      el.value=a[k]??'';label.append(el);group.append(label);return el;
    }
    const name=field('name','Ability name');name.maxLength=60;name.parentElement.style.gridColumn='span 2';
    const bonus=field('bonus','Magic +');bonus.type='number';if(!a.bonus)bonus.value='';bonus.min=1;bonus.max=20;bonus.step=1;
    field('race','Race',races);field('cls','Class',classes);
    const target=field('target','Target',Object.keys(families));
    for(const option of target.options)if(option.value)option.textContent=families[option.value];
    const mult=field('thrownFactor','Thrown damage',['2','3']);
    mult.options[0].textContent='Normal';
    mult.options[1].textContent='Double';
    mult.options[2].textContent='Triple';
    mult.value=a.thrownFactor>1?String(a.thrownFactor):'';
    const melee=field('meleeFactor','Melee damage',['2','3']);
    ['Normal','Double','Triple'].forEach((v,i)=>melee.options[i].textContent=v);
    melee.value=a.meleeFactor>1?String(a.meleeFactor):'';
    const ret=field('returning','Return after throw',['yes']);
    ret.options[0].textContent='No';ret.value=a.returning?'yes':'';
    const sync=()=>{target.disabled=!!ret.value;ret.disabled=!!target.value;};
    target.onchange=ret.onchange=sync;sync();
    const word=field('word','Command word · GM');word.maxLength=60;word.placeholder='Optional';
    word.parentElement.style.gridColumn='span 2';
    const manual=field('manual','Activation',['yes']);
    manual.options[0].textContent='When known';manual.options[1].textContent='Speak word';
    manual.value=a.manual?'yes':'';
    word.oninput=()=>{manual.disabled=!word.value.trim();if(manual.disabled)manual.value='';};
    word.oninput();
    const remove=document.createElement('button');
    remove.type='button';remove.className='btn';remove.textContent='Remove';
    remove.onclick=()=>{group.remove();update()};
    group.append(remove);box.insertBefore(group,add);update();return name;
  }
  add.onclick=()=>append().focus();
  if(Array.isArray(old.abilities))old.abilities.forEach(append);
  update();
  return {box,read(qty){
    return Array.from(box.querySelectorAll('.iw-ability'),group=>{
      const value=k=>group.querySelector('[data-ability="'+k+'"]').value.trim();
      const a={version:1,name:value('name'),bonus:Number(value('bonus')),race:value('race'),cls:value('cls'),target:value('target')};
      if(value('word'))a.word=value('word');
      if(value('manual'))a.manual=true;
      if(value('meleeFactor'))a.meleeFactor=Number(value('meleeFactor'));
      if(value('thrownFactor'))a.thrownFactor=Number(value('thrownFactor'));
      if(value('returning'))a.returning=true;
      if(value('bonus')&&a.bonus<1)throw Error('Leave Magic + blank or enter 1 to 20.');
      if(qty!==1)throw Error('Separate the weapon before assigning abilities.');
      if(!validAbility(a))throw Error('Name the ability and select a weapon effect or a conditional bonus from 1 to 20.');
      return a;
    });
  }};
}
function combatEditor(host,r,type,section){
  const old=r.itemRules?.combat||{},fields={},panel=document.createElement('div');
  panel.className='iw-grid';panel.id='iw-combat';
  const hint=document.createElement('small');hint.style.gridColumn='1/-1';
  hint.textContent='Blank values use standard rules. Weapon magic adds to hit and damage. Armour magic improves AC.';
  panel.append(hint);
  function add(key,title,group,min,max){
    const l=document.createElement('label'),el=document.createElement('input');
    l.className='gr-f';l.textContent=title;el.id='iw-'+key;
    if(min!=null){el.type='number';el.min=min;el.max=max;el.step=1;}
    else el.placeholder='1d8+1';
    el.value=old[key]??'';l.append(el);panel.append(l);fields[key]={el,l,group};
  }
  add('damage','Damage S/M','weapon');add('large','Damage L','weapon');add('speed','Speed factor','weapon',0,99);
  add('throwRange','Max throw, ft','weapon',5,500);
  add('ac','Base AC','armor',-20,10);add('move','Base move, ft','armor',10,240);
  add('bonus','Combat magic +','both',0,20);
  add('charges','Charges left','all',0,99999);add('maximum','Max charges','all',1,99999);
  const cost=document.createElement('label'),auto=document.createElement('input');
  auto.type='checkbox';auto.id='iw-auto';auto.checked=!!old.perAttack;
  cost.style.gridColumn='1/-1';cost.append(auto,' Spend 1 charge per attack roll for the magic bonus');
  const spend=document.createElement('button');spend.type='button';spend.className='btn';spend.textContent='Spend 1';spend.id='iw-spend';
  spend.onclick=()=>{const f=fields.charges.el;if(+f.value>0)f.value=+f.value-1;sync();};
  const abilities=abilityEditor(panel,old);
  const ward=document.createElement('label'),fire=document.createElement('input');
  fire.type='checkbox';fire.id='iw-fire';fire.checked=weaponFire(old);
  ward.append(fire,' Fire resistance while wielded');panel.append(ward);
  const trigger=document.createElement('label'),effect=document.createElement('select');
  effect.id='iw-on20';
  for(const [value,title] of [['','None'],['steal','Steal life · magic save'],['venom','Inject venom · poison save']])effect.add(new Option(title,value));
  effect.value=old.on20||'';
  trigger.append('Natural 20 hit',effect);
  panel.append(spend,cost,trigger);host.insertBefore(panel,section);
  const magic=host.querySelector('#iw-magic');
  function sync(){
    const t=type.value,weapon=t==='weapon',both=weapon||t==='armor';
    const show=both||magic.checked||t==='magic item'||old.charges!=null;
    abilities.box.hidden=!weapon;
    panel.hidden=!show;hint.hidden=!both;ward.hidden=cost.hidden=trigger.hidden=!weapon;
    for(const {l,group} of Object.values(fields))l.hidden=!(group==='all'||group===t||group==='both'&&both);
    fields.throwRange.l.hidden=!weapon||!(window.ADNDEquipment?.getItemDef(host.querySelector('#iw-base-weapon')?.value)||window.ADNDEquipment?.findWeapon?.(r.name))?.thrown;
    spend.disabled=!(+fields.charges.el.value>0);
  }
  host.addEventListener('change',sync);host.addEventListener('input',sync);sync();
  return qty=>{
    sync();
    const result={};
    for(const [key,{el,l}] of Object.entries(fields)){
      if(panel.hidden||l.hidden)continue;
      if(!el.checkValidity())throw Error('Invalid '+l.textContent+'.');
      const value=el.value.trim().toLowerCase().replace(/\s+/g,'').replace(/^d/,'1d');
      if(!value)continue;
      if(el.type==='number')result[key]=+value;
      else{
        if(!/^[1-9]\d?d[1-9]\d{0,2}([+-]\d{1,3})?$/.test(value))throw Error('Use damage dice such as 1d8 or 2d6+1.');
        result[key]=value;
      }
    }
    if(!abilities.box.hidden){
      const list=abilities.read(qty);
      if(list.length)result.abilities=list;
    }
    if(result.move%10)throw Error('Use a movement cap in multiples of 10 feet.');
    if(result.maximum!=null&&(result.charges==null||result.charges>result.maximum))throw Error('Set remaining charges within the maximum.');
    if(result.charges!=null&&qty!==1)throw Error('Separate charged items before editing.');
    if(!ward.hidden&&(fire.checked||old.fireResistance!=null||weaponFire(old)))result.fireResistance=fire.checked;
    if(!trigger.hidden&&effect.value){
      const limit=effect.value==='steal'?9:6;
      if(auto.checked)throw Error('Choose either per-attack spending or a natural 20 effect.');
      if(result.charges==null||result.charges>limit||result.maximum>limit)throw Error('Set charges between 0 and '+limit+'.');
      result.on20=effect.value;
      result.maximum??=limit;
    }
    if(!cost.hidden&&auto.checked){
      if(result.charges==null)throw Error('Set remaining charges for this weapon.');
      result.perAttack=true;
    }
    return result;
  };
}
// Older Frost Brand documents carried the named ability before the explicit toggle.
function weaponFire(x){
  return x?.fireResistance===true||(x?.fireResistance==null&&Array.isArray(x?.abilities)&&
    x.abilities.some(a=>a?.name==='Frost Brand'&&a.target==='fiery'&&a.bonus===6));
}
function frostBrand(c,w,minute){
  const r=w&&owned(c,w),x=r?.itemRules?.combat;
  return !!(r&&!r.away&&!r.in&&!r._nocarry&&powered(r,minute)&&weaponFire(x)&&
    x.abilities?.some?.(a=>a?.name==='Frost Brand'&&a.target==='fiery'&&a.bonus===6));
}
function owned(c,w){
  return (c?.items||[]).find(r=>w.itemId?r._id===w.itemId:r.name===w.name&&!r.away&&!r._nocarry);
}
// An explicit catalogue ID outranks even a plausible match in a custom name.
function baseWeapon(r){
  const E=window.ADNDEquipment,id=r?.itemRules?.baseWeapon;
  if(!id||!E)return null;
  const category=Object.hasOwn(E.WEAPONS,id)?'weapon':Object.hasOwn(E.RANGED_WEAPONS,id)?'ranged':null;
  return category?{id,category,...E.getItemDef(id)}:null;
}
function weapon(c,w){
  if(!w)return null;
  if(w.thrownBase)return baseWeapon({itemRules:{baseWeapon:w.thrownBase}});
  if(w.id&&w.category&&!w.itemRules)return w;
  const row=w.itemRules?w:w.id?null:owned(c,w);
  const def=baseWeapon(row)||window.ADNDEquipment?.findWeapon?.(w.name);
  const grip=row?.itemRules?.grip;
  return def&&(def.oneHandStr||def.versatile)&&(grip===1||grip===2)?{...def,grip}:def;
}
// Only the active form is exposed to combat. Swapping profiles leaves ownership,
// condition, weight and item ID on the same physical object.
function switchForm(r){
  const doc=r.itemRules,other=doc?.alternate;
  if(!baseWeapon(r)||!baseWeapon({itemRules:other}))throw Error('Set both weapon types first.');
  const current={baseWeapon:doc.baseWeapon};
  for(const key of ['combat','grip']){
    if(doc[key]!=null)current[key]=doc[key];
    delete doc[key];
    if(other[key]!=null)doc[key]=other[key];
  }
  doc.baseWeapon=other.baseWeapon;
  doc.alternate=current;
  r.notes=baseWeapon(r).category;
}
function formEditor(host,r,type,choices){
  const box=document.createElement('div'),other=r.itemRules?.alternate;
  box.className='iw-grid';box.style.gridColumn='1/-1';
  const select=document.createElement('select');select.id='iw-alternate';
  select.add(new Option('None',''));
  window.ADNDEquipment.weaponOptions(select,choices);
  select.value=other?.baseWeapon||'';
  const plus=document.createElement('input');
  plus.id='iw-alt-plus';plus.type='number';plus.min=0;plus.max=20;plus.step=1;
  plus.value=other?.combat?.bonus??0;
  const keen=document.createElement('input');
  keen.type='checkbox';keen.id='iw-keen';keen.checked=!!r.itemRules?.combat?.keen;
  function label(text,el){
    const l=document.createElement('label');l.className='gr-f';l.append(text,el);box.append(l);return l;
  }
  label('Alternate form',select);
  const bonus=label('Alternate combat +',plus);
  label('Sharpness (active form)',keen);
  const help=document.createElement('small');
  help.style.gridColumn='1/-1';
  help.textContent='Switch forms in Gear. Damage, powers and grip apply to the active form. Sharpness uses +1 unless Combat magic is set.';
  box.append(help);host.querySelector('#iw-kind').append(box);
  const show=()=>{
    box.style.display=type.value==='weapon'?'grid':'none';
    bonus.style.display=select.value?'':'none';
  };
  host.addEventListener('change',show);host.addEventListener('input',show);show();
  return (doc,qty)=>{
    if(doc.type!=='weapon'){
      delete doc.grip;delete doc.alternate;return;
    }
    if(doc.baseWeapon!==r.itemRules?.baseWeapon)delete doc.grip;
    if(keen.checked)(doc.combat??={}).keen=true;
    if(!select.value){delete doc.alternate;return;}
    if(!doc.baseWeapon)throw Error('Choose an explicit OSRIC base weapon for the active form.');
    if(doc.baseWeapon===select.value)throw Error('Choose two different weapons. For grip changes, use the Gear menu.');
    if(qty!==1)throw Error('Keep a transforming weapon as a single item.');
    if(plus.value===''||!plus.checkValidity())throw Error('Use a whole alternate bonus from 0 to 20.');
    const keep=select.value===other?.baseWeapon?other:{};
    doc.alternate={...keep,baseWeapon:select.value,combat:{...keep.combat,bonus:+plus.value}};
  };
}
function powered(r,minute){
  const x=r?.itemRules?.combat;
  return !inactive(r,minute)&&(!x?.perAttack||x.charges>0);
}
function attack(c,w,minute){
  const r=owned(c,w),x=r?.itemRules?.combat;
  if(!x?.perAttack)return w;
  if(!powered(r,minute))return {...w,magic:0,meleePowers:null,throwPowers:null,versus:null,magicLabel:null};
  x.charges--;
  return w;
}
function editor(host,r,container){
  const p=profile(r),section=document.createElement('details');
  section.style.cssText='border-top:1px solid #654f37;padding-top:6px;color:#dfba78;font-size:14px';
  const title=document.createElement('summary');title.textContent='Item saving throws · GM'+(r.itemRules?.material?'':' · suggested material');title.style.cursor='pointer';section.append(title);
  const grid=document.createElement('div');section.append(grid);
  grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:7px;margin:8px 0';
  function field(k,label,options){
    const l=document.createElement('label');l.className='gr-f';l.textContent=label;
    const el=document.createElement(options?'select':'input');el.id='iw-'+k;
    if(options)for(const [v,t] of Object.entries(options))el.add(new Option(t,v));
    else{el.type='number';el.step='1';if(k==='enhancement')el.min='0';}
    el.value=String(p[k]);l.append(el);grid.append(l);return el;
  }
  const type=field('type','Type',Object.fromEntries(types.map(t=>[t,t])));
  const E=window.ADNDEquipment;
  const choices=E.getAllWeapons().sort((a,b)=>a.name.localeCompare(b.name));
  const base=field('base-weapon','OSRIC base weapon',{'':'Automatic · match name',});
  E.weaponOptions(base,choices);
  base.value=r.itemRules?.baseWeapon||'';
  base.title='Determines proficiency, specialization and standard combat statistics. The item keeps its own name.';
  const mat=field('material','Material',materials),plus=field('enhancement','Magic plus'),adj=field('adjustment','Save adjustment');
  const art=field('artifact','Artifact / relic',{0:'Normal',2:'Save on 2+',3:'Save on 3+'});
  const cover=field('protection','Contents',{exposed:'Roll separately',intact:'Safe if intact',sealed:'Always protected'});
  const touched=new Set();
  const identity=host.querySelector('#iw-kind');
  if(identity){
    for(const el of [type,mat,plus])identity.append(el.closest('label'));
    const baseLabel=base.closest('label');
    baseLabel.style.gridColumn='1/-1';
    identity.append(baseLabel);
    const hint=document.createElement('small');
    baseLabel.append(hint);
    base.addEventListener('change',()=>{
      if(base.value&&type.value!=='weapon'){
        type.value='weapon';
        type.dispatchEvent(new Event('change',{bubbles:true}));
      }
    });
    plus.previousSibling.textContent='Magic + (saves)';
    plus.title='Applies to item saving throws only. Combat uses the catalogue and weapon name.';
    const preview=document.createElement('div');
    preview.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(95px,1fr));gap:4px;margin:6px 0';
    preview.id='iw-preview';section.append(preview);
    function refresh(event){
      if(r._new&&['iw-name','iw-std'].includes(event?.target.id)){
        const guess=profile({name:host.querySelector('#iw-name').value});
        if(!touched.has(mat))mat.value=guess.material;
        if(!touched.has(plus))plus.value=guess.enhancement;
        if(!container.checked&&!touched.has(type))type.value=guess.type;
      }
      baseLabel.hidden=!['weapon','equipment','magic item'].includes(type.value)||container.checked;
      if(type.value!=='weapon'&&event?.target===type)base.value='';
      const def=base.value?E.getItemDef(base.value):null;
      hint.textContent=def?'Proficiency · '+def.name+(def.inc?' · '+def.inc+' ft increment':''):
        type.value==='weapon'?'Crossbows and bows are under Missile weapons.':'Choosing a weapon sets Type to weapon.';
      const magic=host.querySelector('#iw-magic').checked;
      const draft={magic,itemRules:{...r.itemRules,version:1,material:mat.value,enhancement:+plus.value,adjustment:+adj.value,artifact:+art.value}};
      preview.replaceChildren();
      try{
        for(const [key,label] of Object.entries({acid:'Acid',cold:'Cold',crush:'Crushing',disintegrate:'Disintegrate',fall:'Fall',magicfire:'Magic fire',fire:'Fire',lightning:'Lightning'})){
          const cell=document.createElement('div'),target=need(draft,key);
          cell.style.cssText='background:#392b1f;padding:5px;text-align:center;font-size:13px';
          cell.textContent=label+' '+(target<=1?'Auto':target+'+');preview.append(cell);
        }
      }catch{preview.textContent='Check modifiers.';}
    }
    host.addEventListener('input',refresh);host.addEventListener('change',refresh);refresh();
  }

  for(const el of [type,mat,plus])el.onchange=()=>touched.add(el);
  container.addEventListener('change',()=>{if(!container.checked&&type.value==='container')type.value='equipment';});
  const help=document.createElement('div');help.textContent='Contents protection applies to containers. Artifacts lose their powers for 1d6 days on failure.';section.append(help);
  host.append(section);
  const readForm=formEditor(host,r,type,choices);
  const readCombat=combatEditor(host,r,type,section);
  const readEffects=window.ADNDProtection.editor(host,r,section);
  return (name,qty)=>{
    if(!plus.value||!adj.value||!plus.checkValidity()||!adj.checkValidity())throw Error('Use whole numbers for item modifiers.');
    if(+art.value&&qty!==1)throw Error('Keep each artifact as a single item.');
    const doc={...r.itemRules,version:1,type:container.checked?'container':type.value,
      material:mat.value,enhancement:+plus.value,adjustment:+adj.value,artifact:+art.value,
      protection:container.checked?cover.value:'exposed'};
    if(!container.checked&&doc.type==='container')throw Error('Check Container and set its capacity first.');
    if(r._new){
      const guessed=profile({name});
      if(!touched.has(mat))doc.material=guessed.material;
      if(!touched.has(plus))doc.enhancement=guessed.enhancement;
      if(!container.checked&&!touched.has(type))doc.type=guessed.type;
    }
    if(doc.type==='weapon'&&base.value){
      doc.baseWeapon=base.value;
      if(!baseWeapon({itemRules:doc}))throw Error('Choose a valid OSRIC weapon.');
    }else delete doc.baseWeapon;
    if(!doc.artifact)delete doc.until;
    const combat=readCombat(qty);
    if(Object.keys(combat).length)doc.combat=combat;else delete doc.combat;
    readForm(doc,qty);
    const effects=readEffects(name,doc.type,qty);
    if(effects)doc.effects=effects;else delete doc.effects;
    profile({...r,itemRules:doc});return doc;
  };
}
return Object.freeze({switchForm,baseWeapon,weapon,frostBrand,weaponFire,owned,powered,commandState,commandChange,commandControls,families,creatureFamilies,throwProfile,damageFactor,throwFactor,against,weaponPower,inspectPower,attack,profile,bonus,need,inactive,editor,materials:Object.freeze(materials),hazards:Object.freeze(Object.keys(ISAVE_COL))});
})();

// OSRIC GM Guide, protection rings and bracers. Both sheet hosts supply their
// own game clock. Item damage saves are separate from the wearer's rolls.
window.ADNDProtection=(()=>{
  const bracers=/\bbracers?\s+of\s+(armou?r|defen[cs]e)\b/i;
  const ring=/\bring(?:\s+of\s+|,\s*)protection\b/i;
  // An explicit document, including "none", wins over legacy name detection.
  const kinds={none:'No wearer effects',ring:'Protection ring',fire:'Ring of Fire Resistance',bracers:'Bracers of armor',worn:'Other worn protection'};
  const slots=Object.freeze({ring:'Ring',wrists:'Wrists',neck:'Neck',back:'Cloak',hands:'Hands',feet:'Feet',head:'Head',waist:'Waist',eyes:'Eyes',body:'Robe'});
  function inferred(r){
    if(!r||r.treasure||!['magical','magic','supply','equipment','magic item',''].includes(r.notes||''))return '';
    if(!(r.magic||r.notes==='magical'||r.itemRules?.effects?.kind==='worn'))return '';
    const names={ring:'ring',bracers:'wrists',bracelet:'wrists',amulet:'neck',necklace:'neck',periapt:'neck',medallion:'neck',cloak:'back',cape:'back',boots:'feet',slippers:'feet',gauntlets:'hands',gloves:'hands',helm:'head',helmet:'head',hat:'head',circlet:'head',belt:'waist',girdle:'waist',goggles:'eyes',robe:'body'};
    const word=String(r.name).toLowerCase().replace(/^\s*(?:[+]\d+\s+)?/,'').match(/^[a-z]+/)?.[0];
    return Object.hasOwn(names,word)&&!/^ring mail\b/i.test(r.name)?names[word]:'';
  }
  function slot(r){
    if(!r||r.treasure)return '';
    const e=effects(r);
    if(e?.kind==='ring'||e?.kind==='fire')return 'ring';
    if(e?.kind==='bracers')return 'wrists';
    const data=r.itemRules?.effects;
    if(data&&Object.hasOwn(data,'slot'))return valid(data)?data.slot:'';
    return data?.kind==='none'?'':inferred(r);
  }
  const occupied=r=>!!r&&!r.in&&!r.away&&!r._nocarry&&(r.worn===true||(r.worn==null&&/^equipped$/i.test(String(r.location||'').trim())));
  const limit=k=>k==='ring'?2:1;
  function conflict(c,r,candidate=r){
    const k=slot(candidate);
    if(!k)return '';
    if((candidate.qty||1)>1)return 'Separate the stack before equipping one item.';
    const count=(c.items||[]).filter(x=>x!==r&&occupied(x)&&slot(x)===k).length;
    return count<limit(k)?'':k==='ring'?'Both ring slots are full. Remove a ring first.':slots[k]+' slot occupied. Remove the worn item first.';
  }
  function status(c,r){
    const k=slot(r);
    if(!k)return '';
    const rows=(c.items||[]).filter(x=>occupied(x)&&slot(x)===k);
    return slots[k]+' · '+rows.length+'/'+limit(k)+' worn'+(rows.indexOf(r)>=limit(k)?' · excess item, no bonus':'');
  }
  function valid(e){
    return !!e&&(!Object.hasOwn(e,"slot")||e.slot===""||typeof e.slot==="string"&&Object.hasOwn(slots,e.slot))&&e.version===1&&Object.hasOwn(kinds,e.kind)&&
      [e.ac,e.save].every(n=>Number.isInteger(n)&&n>=0&&n<=20)&&
      (e.kind==='fire'?(!e.slot||e.slot==='ring')&&e.ac===0&&e.save===0:e.kind==='none'?e.ac===0&&e.save===0:e.kind==='bracers'?e.ac>0:e.ac+e.save>0);
  }
  function effects(r){
    if(!r||r.treasure)return null;
    const e=r.itemRules?.effects;
    if(e!=null)return valid(e)&&e.kind!=='none'?e:null;
    if(r.magic&&/^ring of fire resistance$/i.test(r.name))return {version:1,kind:'fire',slot:'ring',ac:0,save:0};
    if(ring.test(r.name)){
      const ac=plus(r);
      return {version:1,kind:'ring',ac,save:Math.min(3,ac)};
    }
    if(bracers.test(r.name)){
      const match=/\bAC\s*(-?\d+)/i.exec(r.name);
      return {version:1,kind:'bracers',ac:match?Math.max(0,10-Number(match[1])):plus(r),save:0};
    }
    return null;
  }
  const isRow=r=>!!effects(r)||!!slot(r);
  function describe(r){
    const e=effects(r);
    if(!e)return '';
    if(e.kind==='fire')return 'Fire resistance while worn';
    return [e.kind==='bracers'?'Base AC '+(10-e.ac):e.ac?'AC −'+e.ac:'',
      e.save?'Saves +'+e.save:'',e.kind==='ring'&&e.ac?'AC requires nonmagical or no armor':''].filter(Boolean).join(' · ');
  }
  function editor(host,r,before){
    if(r.treasure)return ()=>null;
    const old=effects(r),grid=document.createElement('div');
    grid.className='iw-grid';
    const label=(text,el)=>{
      const l=document.createElement('label');l.className='gr-f';l.textContent=text;l.append(el);grid.append(l);return el;
    };
    const mode=label('Wearer effects · GM',document.createElement('select'));
    mode.id='iw-effect';
    for(const [k,v] of Object.entries(kinds))mode.add(new Option(v,k));
    mode.value=valid(old)?old.kind:'none';
    const place=label('Equipment slot',document.createElement('select'));
    place.id='iw-slot';place.add(new Option('Unrestricted',''));
    for(const [k,v] of Object.entries(slots))place.add(new Option(v,k));
    place.value=slot(r);
    let chosen=place.value;
    place.onchange=()=>{chosen=place.value;};
    function input(key,title){
      const el=label(title,document.createElement('input'));
      el.id='iw-effect-'+key;el.type='number';el.step=1;el.min=0;el.max=20;el.value=old?.[key]??0;
      return el;
    }
    const ac=input('ac','AC improvement'),save=input('save','Wearer saves +');
    const hint=document.createElement('small');hint.style.gridColumn='1/-1';grid.append(hint);
    function sync(){
      place.disabled=['ring','fire','bracers'].includes(mode.value);
      place.value=['fire','ring'].includes(mode.value)?'ring':mode.value==='bracers'?'wrists':chosen;
      const on=mode.value!=='none';
      for(const el of [ac,save])el.parentElement.style.display=on&&mode.value!=='fire'?'':'none';
      hint.hidden=!on;
      hint.textContent=mode.value==='fire'?'Resists fire while worn. Does not stack with Frost Brand.':
        mode.value==='bracers'?'Base AC '+(10-Number(ac.value))+' without armor or shield.':
        mode.value==='ring'?'Magic armor blocks only the AC bonus. The strongest ring applies.':
        'While worn. Only the highest bonus of each kind from other worn protection applies.';
    }
    mode.onchange=sync;ac.oninput=sync;sync();before.before(grid);
    return (name,type,qty)=>{
      const k=place.value;
      if(k&&(!['equipment','magic item'].includes(type)||qty!==1))throw Error('A slot requires one Equipment or Magic item.');
      if(mode.value==='none'){
        if(!k&&!slot(r)&&!old&&!r.itemRules?.effects&&!effects({name}))return null;
        return {version:1,kind:'none',slot:k,ac:0,save:0};
      }
      if(!['equipment','magic item'].includes(type))throw Error('Choose Equipment or Magic item for worn protection.');
      if(qty!==1)throw Error('Separate wearable items before assigning effects.');
      const e={version:1,kind:mode.value,slot:k,ac:Number(ac.value),save:Number(save.value)};
      if(e.kind==='fire')return {...e,ac:0,save:0};
      if(!valid(e)||!ac.checkValidity()||!save.checkValidity())throw Error('Use whole bonuses from 0 to 20. Give at least one bonus and set AC for bracers.');
      return e;
    };
  }
  const active=(r,clock)=>!r.itemRules?.until||!window.ADNDItemRules.inactive(r,clock());
  // Dormant gear still occupies its slot and must remain removable.
  const worn=r=>isRow(r)&&occupied(r);
  function plus(r){
    const match=/\+\s*(\d+)/.exec(r.name);
    return match?Number(match[1]):Number(r.itemRules?.enhancement)||0;
  }
  function profile(c,clock,src){
    const used=new Map();
    let band=0,bandSave=0,brace=0,braceSave=0,extraAC=0,extraSave=0,armor=null,shield=null;
    for(const r of c?.items||[]){
      if(!r||r.in||r.away||r._nocarry)continue;
      if(r.notes==='armor'&&r.worn&&!armor)armor=r;
      if(r.notes==='shield'&&r.worn&&!shield)shield=r;
      if(!worn(r))continue;
      const k=slot(r);
      if(k){
        const count=used.get(k)||0;
        if(count>=limit(k)){src?.overflow.add(r);continue;}
        used.set(k,count+1);
      }
      if(!active(r,clock))continue;
      const e=effects(r);
      if(!e)continue;
      if(e.kind==='fire'){if(src)src.fire=true;continue;}
      if(e.kind==='ring'||k==='ring'){
        if(e.ac>band||(e.ac===band&&e.save>bandSave)){band=e.ac;bandSave=e.save;if(src)src.band=r;}
      }else if(e.kind==='bracers'){
        if(e.ac>brace||(e.ac===brace&&e.save>braceSave)){brace=e.ac;braceSave=e.save;if(src)src.brace=r;}
      }else{
        if(src&&e.ac>extraAC)src.extraAC=r;
        if(src&&e.save>extraSave)src.extraSave=r;
        extraAC=Math.max(extraAC,e.ac);extraSave=Math.max(extraSave,e.save);
      }
    }
    if(src)Object.assign(src,{armor,shield});
    const live=armor&&active(armor,clock);
    const bonus=live?Number(armor.itemRules?.combat?.bonus??plus(armor)):0;
    const shieldBonus=shield&&active(shield,clock)?Number(shield.itemRules?.combat?.bonus??plus(shield)):0;
    const blocked=!!(live&&(armor.magic||bonus>0));
    return {ring:band,ringSave:bandSave,extraAC,extraSave:extraSave+braceSave,bracers:brace,blocked,bonus,shieldBonus,armored:!!armor,
      managed:!!(brace||band||extraAC||bonus||shieldBonus||shield?.itemRules?.until||armor?.itemRules?.combat?.bonus!=null||armor?.itemRules?.until)};
  }
  // Track the winners in profile itself so tied bonuses are credited only once.
  function breakdown(c,{minute,weapon,shieldUp,target,magicOf,isWeapon,gm}){
    const rules=window.ADNDItemRules,src={overflow:new Set()},clock=()=>minute;
    const p=profile(c,clock,src),selected=weapon&&rules.owned(c,weapon),rows=[];
    const targetKinds=rules.creatureFamilies(target);
    for(const [index,r] of (c.items||[]).entries()){
      if(!r||r.treasure||(!gm&&r.unid))continue;
      const e=effects(r),x=r.itemRules?.combat||{},armor=r.notes==='armor',shield=r.notes==='shield';
      const arm=armor||shield,attack=!arm&&(selected===r||r.itemRules?.type==='weapon'||isWeapon(r));
      const base=x.bonus??(arm?plus(r):attack?magicOf(r.name):0);
      if(!e&&!base&&!(attack&&x.abilities?.length)&&!(armor&&r.magic))continue;
      const benefit=[],notes=[];
      const blocked=r.away||r._nocarry?'Not carried':r.in?'In a container':
        arm?!r.worn?'Not worn':(shield?src.shield:src.armor)!==r?'Another item equipped':'':
        e?!worn(r)?'Not worn':src.overflow.has(r)?'Slot limit exceeded':'':
        selected!==r?'Not wielded':'';
      if(blocked)notes.push(blocked);
      else if(!active(r,clock))notes.push('Temporarily suppressed · '+(r.itemRules.until-minute)+' min left');
      else if(arm){
        if(shield&&(!shieldUp||!Number(c.acShieldAdj)))notes.push('Shield not in use');
        else if(base)benefit.push('AC −'+(shield?p.shieldBonus:p.bonus));
        else notes.push('No AC enchantment');
        if(armor&&p.blocked&&p.ring)notes.push('Blocks ring AC');
      }else if(e){
        if(e.kind==='fire')benefit.push('Fire resistance');
        else if(e.kind==='ring'||slot(r)==='ring'){
          if(src.band!==r)notes.push('Another ring takes precedence');
          else{
            if(e.ac&&p.blocked)notes.push('AC blocked by magical armor');
            else if(e.ac)benefit.push('AC −'+e.ac);
            if(e.save)benefit.push('Saves +'+e.save);
          }
        }else if(e.kind==='bracers'){
          if(src.brace!==r)notes.push('Other bracers take precedence');
          else{
            if(p.armored)notes.push('Base AC blocked by armor');
            else if(10-e.ac>=Number(c.acBase!==''?c.acBase??10:10))notes.push('Base AC already as good or better');
            else benefit.push((shieldUp&&Number(c.acShieldAdj)?'Shieldless base AC ':'Base AC ')+(10-e.ac));
            if(e.save)benefit.push('Saves +'+e.save);
          }
        }else{
          for(const [key,amount,label] of [['extraAC',e.ac,'AC'],['extraSave',e.save,'Saves']]){
            if(!amount)continue;
            if(src[key]===r)benefit.push(label+(key==='extraAC'?' −':' +')+amount);
            else notes.push(label+' already covered by another item');
          }
        }
      }else if(attack){
        const power=rules.weaponPower(c,r,base,minute);
        const hit=rules.against({magic:power.bonus,versus:power.versus},target);
        if(!power.allowed)notes.push('No charges');
        else{
          if(rules.weaponFire(x))benefit.push('Fire resistance');
          if(hit.magic)benefit.push('Attack +'+hit.magic+' · Damage +'+hit.magic);
          const melee=rules.damageFactor({...weapon,meleePowers:power.meleePowers},target);
          if(melee>1)benefit.push('Melee ×'+melee);
          if(power.throwPowers&&weapon.thrown){
            const factor=rules.throwFactor({hurl:true,throwPowers:power.throwPowers},target);
            if(factor>1)benefit.push('Thrown ×'+factor);
            if(power.throwPowers.returning)benefit.push('Returns');
          }
          for(const entry of power.entries){
            const a=entry.ability;
            if(entry.missing.length)notes.push(a.name+' needs '+entry.missing.join(' and '));
            else if(a.target&&!targetKinds.includes(a.target))notes.push(a.name+' requires '+rules.families[a.target]);
            else if((a.thrownFactor>1||a.returning)&&!weapon.thrown)notes.push(a.name+' requires a throwable weapon');
            else if(a.bonus&&a.bonus<hit.magic)notes.push(a.name+' superseded by a higher bonus');
            else if(a.bonus||a.meleeFactor||a.thrownFactor||a.returning)notes.push(a.name);
          }
        }
      }
      if(benefit.length||notes.length)rows.push({index,benefit,notes});
    }
    return rows;
  }
  function panel(c,options,escape,name){
    const rows=breakdown(c,options);
    if(!rows.length)return '';
    const render=({index,benefit,notes})=>'<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.45fr);gap:10px;padding:7px 4px;border-top:1px solid var(--brd3);overflow-wrap:anywhere">'+
      '<button type="button" data-magic-item="'+index+'" style="align-self:start;background:none;border:0;padding:0;color:var(--gold2);font:inherit;text-align:left;cursor:pointer;overflow-wrap:anywhere">'+escape(name(c.items[index]))+'</button>'+
      '<div>'+escape(benefit.join(' · '))+(notes.length?'<div style="color:var(--tx2);font-size:14px">'+escape(notes.join(' · '))+'</div>':'')+'</div></div>';
    const on=rows.filter(r=>r.benefit.length),off=rows.filter(r=>!r.benefit.length);
    return '<details open data-magic-effects style="margin-bottom:10px"><summary style="cursor:pointer;background:#392b1f;color:#efd29a;padding:8px;font-weight:bold">Magic equipment · '+on.length+' contributing</summary>'+
      (options.target?'<small>Against '+escape(options.target.name||'selected target')+'</small>':'')+
      on.map(render).join('')+(off.length?'<details data-magic-inactive><summary style="cursor:pointer;padding:6px 4px">Inactive equipment · '+off.length+'</summary>'+off.map(render).join('')+'</details>':'')+'</details>';
  }
  function apply(c,p){
    // Rebuild once after the final source is removed. Leave unrelated GM AC alone.
    if(!p.managed&&!c._combatArmor)return false;
    if(p.managed)c._combatArmor=true;else delete c._combatArmor;
    const base=c.acBase===0?0:Number(c.acBase||10),dex=Number(c.acDexAdj||0),sh=Number(c.acShieldAdj||0);
    const unshielded=!p.armored&&p.bracers?Math.min(base,10-p.bracers):base;
    const mag=-(p.bonus+p.extraAC+(p.blocked?0:p.ring));
    c.acMagAdj=mag||'';
    c.acShieldless=unshielded+dex+mag;
    c.ac=sh?base+dex+mag+sh-p.shieldBonus:c.acShieldless;
    c.acRear=unshielded+Math.max(0,dex)+mag;
    return true;
  }
  function note(p){
    const parts=[];
    if(p.ring||p.ringSave)parts.push(['Protection ring',p.ringSave?'+'+p.ringSave+' to saving rolls':'',
      p.ring?(p.blocked?'AC bonus suppressed by magical armor':'AC −'+p.ring):''].filter(Boolean).join(' · '));
    if(p.bracers)parts.push(p.armored?'Bracers suppressed by armor':'Bracers · base AC '+(10-p.bracers)+' without shield');
    if(p.extraAC||p.extraSave)parts.push(['Worn effects',p.extraAC?'AC −'+p.extraAC:'',p.extraSave?'Saves +'+p.extraSave:''].filter(Boolean).join(' · '));
    return parts.join(' / ');
  }
  function save(roll,need,protection,mods){
    const bonuses=typeof protection==='number'?{ring:protection}:{ring:protection.ringSave,worn:protection.extraSave};
    const entries=Object.entries({...mods,...bonuses}).filter(([,v])=>v);
    const total=entries.reduce((n,[,v])=>n+Number(v),roll);
    const detail=entries.map(([label,v])=>(v<0?' − ':' + ')+Math.abs(v)+' '+label).join('');
    return {ok:total>=need,total,text:'d20 <b>'+roll+'</b>'+detail+(detail?' = '+total:'')+', needs '+need};
  }
  function fireWard(c,weapon,minute){
    if(!c)return false;
    const src={overflow:new Set()};
    profile(c,()=>minute,src);
    if(src.fire)return true;
    const rules=window.ADNDItemRules,r=weapon&&rules.owned(c,weapon);
    return !!(r&&!r.in&&!r.away&&!r._nocarry&&rules.weaponFire(r.itemRules?.combat)&&rules.powered(r,minute));
  }
  // One direct exposure. Use the maximum possible damage, never the rolled total.
  function fireHit(damage,dice,maximum,ordinary=false){
    if(ordinary)return {damage:0,bonus:0};
    if(maximum<=24)return {damage:1,bonus:0};
    return {damage:Math.max(1,damage-2*dice),bonus:4};
  }
  return Object.freeze({fireWard,fireHit,breakdown,panel,slot,conflict,status,valid,effects,describe,editor,isRow,worn,profile,apply,note,save});
})();

// OSRIC GM Guide 2.13.2. A stack has at most one opened bottle, used first.
window.ADNDUses=(()=>{
  function kind(r){
    if(!r||r.unid||r.treasure)return '';
    if(r.ref==='extra_healing_potion'||!r.ref&&/^potion of extra[ -]healing$/i.test(r.name))return 'extra';
    if(r.ref==='healing_potion'||!r.ref&&/^potion of healing$/i.test(r.name))return 'healing';
    const x=r.itemRules?.combat;
    return x&&!x.on20&&!x.perAttack&&Number.isInteger(x.charges)?'charge':'';
  }
  function reason(c,r,minute){
    const why=globalThis.GHEligibility?.message(c,minute);
    if(why)return why;
    if(!kind(r)||!c.items?.includes(r)||!(Number(r.qty??1)>0))return 'Item unavailable.';
    const seen=new Set();
    for(let t=r;t;){
      if(t.away||t._nocarry||seen.has(t))return 'Carry the item first.';
      seen.add(t);
      if(!t.in)break;
      t=c.items.find(i=>i._id===t.in);
      if(!t)return 'Container unavailable.';
    }
    if(ADNDItemRules.inactive(r,minute))return 'Magic is suppressed.';
    if(kind(r)==='charge')return r.itemRules.combat.charges>0?'':'No charges left.';
    const hp=Number(c.hpCurrent===''||c.hpCurrent==null?c.hpMax:c.hpCurrent);
    if(!(hp>0&&Number(c.hpMax)>0))return 'Unable to drink.';
    if(hp>=Number(c.hpMax))return 'Already at full HP.';
    return '';
  }
  function use(c,r,mode,minute,rnd=Math.random){
    const err=reason(c,r,minute);
    if(err)throw Error(err);
    const type=kind(r),third=mode==='third',left=r.thirdsLeft??3;
    const item={...r},items=c.items.slice(),idx=items.indexOf(r);
    items[idx]=item;
    if(type==='charge'){
      if(mode!=='charge'||Number(r.qty??1)!==1)throw Error('Select a single charged item.');
      const x=r.itemRules.combat;
      item.itemRules={...r.itemRules,combat:{...x,charges:x.charges-1}};
      return {items,charges:x.charges-1};
    }
    if(![1,2,3].includes(left)||(third?type!=='extra':mode!=='full'||left!==3))throw Error('That dose is unavailable.');
    if(third&&left>1)item.thirdsLeft=left-1;
    else{
      delete item.thirdsLeft;
      if((item.qty??1)>1)item.qty--;else items.splice(idx,1);
    }
    const [n,s,b]=third?[1,8,0]:type==='extra'?[3,8,3]:[2,4,2];
    let amount=b;
    for(let i=0;i<n;i++)amount+=1+Math.floor(rnd()*s);
    return {items,amount,dice:n+'d'+s+(b?'+'+b:''),hpCurrent:Math.min(+c.hpMax,+c.hpCurrent+amount)};
  }
  function controls(c,r,add,minute,blocked,apply){
    const k=kind(r);if(!k)return;
    const left=r.thirdsLeft??3;
    const msg=add('div',k==='extra'?left+'/3 in current bottle':k==='charge'?r.itemRules.combat.charges+' charges · apply the effect manually':'Single dose','margin:8px 0;color:#d6c5ac');
    const why=blocked||reason(c,r,minute);
    if(why){add('div',why);return;}
    const button=(label,mode)=>{
      const b=add('button',label,'margin:4px 6px 0 0;padding:7px 10px;border:1px solid #ac8548;border-radius:4px;background:#e2b45c;color:#241b12;cursor:pointer');
      b.onclick=()=>{
        if(!b.isConnected||b.disabled)return;
        b.disabled=true;
        try{apply(mode);}catch(e){msg.textContent=e.message;}
      };
    };
    if(k==='charge')button('Spend 1 charge','charge');
    else{
      if(left===3)button(k==='extra'?'Drink all · 3d8+3':'Drink · 2d4+2','full');
      if(k==='extra')button('Drink ⅓ · 1d8','third');
    }
  }
  return {kind,reason,use,controls};
})();
