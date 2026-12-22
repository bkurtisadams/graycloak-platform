// Shared scene and travel sheets. OSRIC 3, Player's Guide §1.1.
window.ADNDAbilities=(()=>{
  const sign=n=>n>0?'+'+n:String(n);
  function strength(score,pct=0){
    if(score>=19 || (score===18 && pct>=100)) return {doors:5,bars:40,extra:2};
    if(score===18 && pct>0) return {doors:pct<=50?3:4,bars:pct<=50?20:pct<=75?25:pct<=90?30:35,extra:pct>=91?1:0};
    const [,doors,bars]=[[7,1,0],[9,2,1],[11,2,2],[13,2,4],[15,2,7],[16,3,10],[17,3,13],[18,3,16]].find(([max])=>score<=max);
    return {doors,bars,extra:0};
  }
  function charisma(R,n){
    return window.ADNDChargen.charismaProfile(R,n);
  }
  function constitution(R,n){
    const base=R.getConstitutionDisplayProfile(n);
    return n>=19?{...base,fighterHitPointAdjustment:5,hitPointAdjustment:2,systemShockChance:99,resurrectionSurvivalChance:100}:base;
  }
  // Historical totals do not reveal individual dice. Apply only to a new single die.
  function hitDie(raw,con){
    return con>=19 && raw===1?2:raw;
  }
  const roll=(name,die,target,x=0)=>'<button type="button" data-die="'+die+'" data-threshold="'+target+'" data-extra="'+x+'">'+name+' · d'+die+'</button>';
  function checks(...buttons){
    return '<div class="ability-actions">'+buttons.join('')+'</div><output aria-live="polite"></output>';
  }
  function render(c,L,R,str,pct,fallback={},count=null){
    function saveButton(label,field,ability,mod){
      const raw=c[field]==null||c[field]===''?fallback[field]:c[field];
      if(!Number.isFinite(+raw)||+raw<=0)return '<small>'+label+' · save unavailable</small>';
      return '<button type="button" data-save-ability="'+ability+'" data-mod="'+mod+'" data-need="'+Number(raw)+'">'+label+' · d20</button>';
    }
    const cls=c.characterClass||'',fighter=/fighter|paladin|ranger/i.test(cls);
    const cards=[],panels=[];
    function card(key,title,build){
      const n=+c[key];
      if(!n||!R){
        cards.push('<div class="cw-ab">'+key.toUpperCase()+' · '+(n||'—')+'</div>');
        return;
      }
      const [summary,rows,note='',actions='',score=n]=build(n);
      cards.push('<button type="button" class="cw-ab" data-ability="'+key+'" aria-expanded="false" title="'+title+' details"><span class="cw-l">'+key.toUpperCase()+' ▾</span><span class="cw-v">'+score+'</span><span class="cw-s">'+summary+'</span></button>');
      panels.push('<section hidden data-breakdown="'+key+'"><strong>'+title+'</strong><dl>'+
        rows.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>').join('')+
        '</dl>'+note+actions+'</section>');
    }
    card('str','Strength',()=>{
      const s=R.getStrengthCombatProfile(str,pct),{doors,bars,extra}=strength(str,pct);
      const rows=[['Melee & thrown hit',sign(s.hitAdjustment)],['Damage',sign(s.damageAdjustment)],['Open doors',doors+' in 6'],['Bend bars / lift gates',bars+'%']];
      if(extra) rows.push(['Extraordinary',extra+' in 6']);
      for(const [key,label] of Object.entries({normal:'Unencumbered',heavy:'Heavy',loaded:'Loaded',maximum:'Maximum'})){
        if(Number.isFinite(L?.th?.[key])) rows.push([label,L.th[key]/10+' lb']);
      }
      return [sign(s.hitAdjustment)+' hit · '+sign(s.damageAdjustment)+' dmg<br>Doors '+doors+'/6 · Bars '+bars+'%',rows,
        'Roll low to force a stuck door.'+(extra?' A roll of '+(extra===1?'1':'1–2')+' also beats a locked, barred or magically held door.':'')+' These checks report to chat without changing the map or clock.',
        checks(roll('Open doors',6,doors,extra),roll('Bend bars / lift gates',100,bars)),
        str===18&&pct>0?'18/'+(pct===100?'00':String(pct).padStart(2,'0')):str];
    });
    card('int','Intelligence',n=>{
      const languages=n>=19?8:R.getIntelligenceDisplayProfile(n).additionalLanguages;
      let action='';
      const rows=[['Additional languages',languages]];
      if((/magic[ -]?user/i.test(cls)&&n>=9)||(/illusionist/i.test(cls)&&n>=15)){
        const [,chance,max]=[[10,35,6],[12,45,7],[14,55,9],[16,65,11],[17,75,14],[18,85,18],[Infinity,90,22]].find(([limit])=>n<=limit);
        action=checks(roll('Learn spell',100,chance));
        rows.push(['Learn spell',chance+'%'],['Spells known per level',max+' max']);
      }
      if(n>=19) rows.push(['Illusion immunity',n>=20?'Levels 1–2':'Level 1']);
      return ['+'+languages+' languages',rows,action?'A manual check leaves the spellbook unchanged.':'',action];
    });
    card('wis','Wisdom',n=>{
      const w=R.getWisdomDisplayProfile(n),save=sign(n>=19?5:w.magicalAttackAdjustment);
      const rows=[['Mental saves',save]];
      if(/cleric|druid/i.test(cls)) w.bonusSpells.forEach((count,i)=>{if(count)rows.push(['Level '+(i+1)+' bonus spells','+'+count]);});
      return [save+' mental saves',rows,(rows.length>1?'Bonus slots apply only at spell levels you can cast. ':'')+'Use for charm, fear or similar effects. Includes worn protection and Stalwart. Apply situational effects separately.',
        checks(saveButton('Mental spell','saveSpell','Wisdom',Number(save)))];
    });
    card('dex','Dexterity',n=>{
      const a=R.getDexterityDisplayProfile(n),missile=sign(a.missileAdjustment),ac=sign(a.defenseAdjustment);
      return [missile+' missiles<br>AC '+ac,[['Surprise',sign(a.reactionAdjustment)],['Missile hit',missile],['Missile initiative segment',sign(-a.missileAdjustment)],['Descending AC',ac],['Agility saves',sign(a.agilitySaveAdjustment)]],'Initiative changes only for declared missile attacks. These saves include worn protection and Stalwart. Apply situational effects separately.',
        checks(saveButton('Area spell','saveSpell','Dexterity',a.agilitySaveAdjustment),saveButton('Aimed magic item','saveRSW','Dexterity',a.agilitySaveAdjustment))];
    });
    card('con','Constitution',n=>{
      const a=constitution(R,n),warrior=sign(a.fighterHitPointAdjustment),other=sign(a.hitPointAdjustment);
      const mixed=fighter&&cls.split(/[/,]/).some(k=>! /fighter|paladin|ranger/i.test(k))&&warrior!==other;
      const hp=mixed?warrior+' / '+other:fighter?warrior:other;
      const rows=mixed?[['Warrior HP per die',warrior],['Other HP per die',other]]:[['HP per die',hp]];
      rows.push(['System shock',a.systemShockChance+'%'],['Resurrection survival',a.resurrectionSurvivalChance+'%']);
      return [hp+' HP per die<br>Shock '+a.systemShockChance+'%',rows,
        (n>=19?'New hit dice count a roll of 1 as 2. ':'')+'Fixed HP gains receive no Constitution bonus. Roll at or below the percentage. These checks only report results and leave HP, Constitution and life status unchanged.',
        checks(roll('System shock',100,a.systemShockChance),roll('Resurrection survival',100,a.resurrectionSurvivalChance))];
    });
    card('cha','Charisma',n=>{
      const h=charisma(R,n);
      const max=h.maximumHenchmen,remaining=max-count;
      const rows=[['Maximum henchmen',max],['Follower loyalty',sign(h.loyaltyAdjustment)],['NPC reaction',sign(h.reactionAdjustment)]];
      if(count!==null)rows.push(['Serving now',count],[remaining<0?'Over limit':'Places open',Math.abs(remaining)]);
      return [max+' henchmen<br>Reaction '+sign(h.reactionAdjustment),rows,
        'Loyalty affects follower morale. For a new NPC reaction, roll high. This roll leaves current encounters unchanged.',
        checks('<button type="button" data-reaction>NPC reaction · d100</button>')];
    });
    return `<style>
      .ability-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,100px),1fr));gap:4px}
      .ability-grid button.cw-ab{white-space:normal;padding:5px 2px;height:auto;display:flex;flex-direction:column;align-items:center;cursor:pointer}
      .ability-grid button.cw-ab .cw-v{color:#fff2ce;line-height:1.4;font-size:19px}
      .ability-grid button.cw-ab .cw-l,.ability-grid button.cw-ab .cw-s{color:#e2cfaf}
      .ability-grid button.cw-ab:focus-visible{outline:2px solid #efc16d;outline-offset:1px}
      .ability-grid [aria-expanded=true]{border-color:#dfb45b;background:#40301e}
      [data-breakdown]{background:#241b13;color:#ddcdb2;padding:10px;margin-top:5px;border:1px solid #715539;border-radius:5px;font-size:14px}
      [data-breakdown] dl,.ability-actions{display:flex;flex-wrap:wrap;gap:8px 18px;margin:8px 0}
      [data-breakdown] dd{margin:0;color:#efc16d;font-weight:bold}
      </style><div class="ability-grid">${cards.join('')}</div>${panels.join('')}`;
  }
  function bind(win,c,d,log,escape,protectionOf){
    const buttons=win.querySelectorAll('[data-ability]');
    buttons.forEach(b=>b.onclick=()=>{
      const key=b.getAttribute('aria-expanded')==='true'?'':b.dataset.ability;
      buttons.forEach(t=>t.setAttribute('aria-expanded',String(t.dataset.ability===key)));
      win.querySelectorAll('[data-breakdown]').forEach(p=>p.hidden=p.dataset.breakdown!==key);
    });
    win.querySelectorAll('.ability-actions button').forEach(b=>b.onclick=()=>{
      const actor=c.characterName||c.name||'Character';
      const output=b.closest('section').querySelector('output');
      const {saveAbility,mod,need,die,threshold,extra}=b.dataset;
      if(b.hasAttribute('data-reaction')){
        const roll=d(100),adj=window.ADNDChargen.getChaReactionAdj(c.cha),score=roll+adj;
        const text=actor+' · NPC reaction · d100 '+roll+' '+sign(adj)+' CHA = '+score+' · '+window.ADNDChargen.reactionBand(score);
        output.textContent=text;
        log(escape(text));
        return;
      }
      if(saveAbility){
        const result=window.ADNDProtection.save(d(20),+need,protectionOf(c),{
          [saveAbility]:+mod,Stalwart:window.ADNDChargen.stalwartBonus(c)
        });
        const text=actor+' · '+b.textContent.split(' · ')[0]+' · '+result.text.replace(/<[^>]+>/g,'')+' · '+(result.ok?'saved':'failed');
        output.textContent=text;
        log(escape(text));
        return;
      }
      const r=d(+die);
      const result=r<=+extra?'extraordinary success':r<=+threshold?'success':'failure';
      const msg=actor+' · '+b.textContent+' rolled '+r+' (need ≤ '+threshold+') · '+result;
      output.textContent=msg;
      log(escape(msg));
    });
  }
  return {strength,charisma,constitution,hitDie,render,bind};
})();
