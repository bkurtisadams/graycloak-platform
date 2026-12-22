// One set of additive modifiers. Position, target AC and attack declarations
// are resolved by the encounter after a target has been chosen.
window.ADNDWeaponBreakdown=(()=>{
  function calculate({w,str,dex,ranged,hurl,penalty,ancestry,bless,prayer,specHit,specDamage,boost}){
    const rows=[];
    const add=(label,hit=0,damage=0)=>{
      if(hit||damage)rows.push({label,hit,damage});
    };
    if(!ranged||hurl)add(boost?'Str (enhanced)':'Str',str.hitAdjustment,str.damageAdjustment);
    if(ranged)add('Dex',dex);
    add(w.magicLabel||'magic',w.magic,w.magic);
    add(w.spec>1?'doubly specialised':'specialised',specHit,specDamage);
    add('ancestry',ancestry);
    add('not proficient',penalty);
    add('bless',bless?1:0);
    add('prayer',prayer,prayer);
    return {rows,hit:rows.reduce((s,r)=>s+r.hit,0),damage:rows.reduce((s,r)=>s+r.damage,0),
      parts:rows.filter(r=>r.hit).map(r=>[r.hit,r.label])};
  }
  const signed=n=>n>0?'+'+n:String(n).replace('-','−');
  function damage(expr,bonus){
    const m=/^(\d+d\d+)([+-]\d+)?$/i.exec(expr);
    if(!m)return expr+(bonus?' '+signed(bonus):'');
    const total=Number(m[2]||0)+bonus;
    return m[1]+(total?signed(total):'');
  }
  function properties(w,hurl,escape){
    const list=[],families=window.ADNDItemRules.families;
    const family=k=>escape(families[k]||k);
    const mult=(k,n)=>{if(n>1)list.push('×'+n+' weapon dice'+(k==='any'?'':' against '+family(k)));};
    if(hurl&&w.throwPowers){
      const t=w.throwPowers;
      mult('any',t.normal);
      for(const [k,n] of Object.entries(t.byFamily||{}))if(n>t.normal)mult(k,n);
      if(t.returning)list.push('Returns when thrown');
    }else if(!w.ranged&&!hurl){
      for(const [k,n] of Object.entries(w.meleePowers||{}))mult(k,n);
    }
    for(const [k,n] of Object.entries(w.versus||{})){
      if(k!=='base'&&n>w.versus.base)list.push('Magic becomes '+signed(n)+' against '+family(k));
    }
    return list.join(' · ');
  }
  function row({w,def,name,modes,range,ammo,target,trained,hidden,escape}){
    const primary=modes[0].calc;
    const dice=calc=>escape(damage(w.dmg,calc.damage))+' / '+escape(damage(w.dmgL,calc.damage));
    const detail=hidden?'Identify this weapon to see its modifiers.':modes.map(({label,calc,hurl})=>{
      const need=target.need-calc.hit;
      const ac=need>20?'Out of reach':target.natural?'Natural 20':Math.max(1,need)+'+';
      const cells=(label,h,d)=>'<tr><td>'+escape(label)+'</td><td>'+signed(h)+'</td><td>'+signed(d)+'</td></tr>';
      const props=hidden?'':properties(w,hurl,escape);
      return '<div style="flex:1 1 205px"><b>'+escape(label)+'</b> · AC 0 requires '+ac+
        '<table style="width:100%;text-align:left"><thead><tr><th>Modifier</th><th>Hit</th><th>Damage</th></tr></thead><tbody>'+
        calc.rows.map(r=>cells(r.label,r.hit,r.damage)).join('')+cells('Total',calc.hit,calc.damage)+
        '</tbody></table>'+dice(calc)+(props?'<div style="color:var(--gold)">'+props+'</div>':'')+'</div>';
    }).join('');
    const np=primary.rows.find(r=>r.label==='not proficient');
    const rank=np?'<span style="color:#ff9988">not proficient '+signed(np.hit)+'</span>':
      w.spec?'<span style="color:var(--gold)">'+(w.spec>1?'doubly ':'')+'specialised</span>':'';
    return '<tr><td>'+name+' '+ammo+' '+rank+'</td><td><button type="button" class="btn" data-weapon-math aria-expanded="false" aria-label="Attack breakdown for '+escape(w.name)+'" style="color:#ffe1a0;padding:4px 8px">'+signed(primary.hit)+' ▾</button></td><td>'+
      dice(primary)+'</td><td>'+(w.ranged?'—':def.speedFactor??'—')+'</td><td>'+(w.twoHand?2:1)+'</td><td>'+escape(range)+'</td></tr>'+
      '<tr hidden><td colspan="6" style="background:#251b12;padding:10px;white-space:normal">'+
      (def.name?'Base weapon · '+escape(def.name)+' · ':'')+(np?'Penalty applies':w.spec?'Specialised':trained)+' · Base roll vs AC 0 · '+target.need+
      '<div style="display:flex;gap:16px;flex-wrap:wrap;margin:6px 0">'+detail+'</div>'+
      '<small>Before range, position and target effects. Multipliers apply to weapon dice only.</small></td></tr>';
  }
  function bind(win){
    win.querySelectorAll('[data-weapon-math]').forEach(b=>b.onclick=()=>{
      const panel=b.closest('tr').nextElementSibling;
      panel.hidden=!panel.hidden;
      b.setAttribute('aria-expanded',String(!panel.hidden));
    });
  }
  return {calculate,row,bind};
})();
