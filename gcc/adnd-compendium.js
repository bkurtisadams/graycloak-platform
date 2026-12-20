// Catalogue templates are never inventory records. Only a live local selection can be granted.
window.GCCCompendium=(()=>{
  function catalog(E,bags){
    const rows=[];
    for(const [key,cat,group] of [['WEAPONS','weapon','Weapons'],['RANGED_WEAPONS','ranged','Missile weapons'],['AMMO','ammo','Ammunition'],['ARMOR','armor','Armour'],['SHIELDS','shield','Shields'],['SUPPLIES','supply','Supplies']]){
      for(const [id,d] of Object.entries(E[key])){
        if(d.mount||d.vehicle||d.barding)continue;
        rows.push({...d,id,cat,group});
      }
    }
    for(const [name,weight,cap] of bags)rows.push({name,weight,cap,cat:'supply',group:'Magic items',magic:true});
    for(let n=1;n<=5;n++)rows.push({name:'Ring of Protection +'+n,weight:0,cat:'magical',group:'Magic items',magic:true});
    return rows;
  }
  function make(d){
    const qty=d.qty||1;
    const row={name:d.name,qty,weight:d.perWeight??Math.round(d.weight*1000/qty)/100,location:'',notes:d.cat,ref:d.id||null};
    if(d.magic)row.magic=true;
    if(d.cap){row.cap=d.cap;row.fixW=d.weight}
    if(/lantern/i.test(d.name))row.st={fuel:0};
    if(window.ADNDItemRules){
      const {magic, ...rules}=window.ADNDItemRules.profile(row);
      if(d.capLb||d.accepts)rules.type='container';
      row.itemRules=rules;
    }
    return row;
  }
  function mount(main,{active,canGive,bags,esc}){
    const E=window.ADNDEquipment,all=catalog(E,bags),groups=[...new Set(all.map(d=>d.group))];
    main.innerHTML='<div class="book-tools"><input type="search" aria-label="Search compendium" placeholder="Search items…"><select aria-label="Item category"><option value="">All items</option>'+groups.map(g=>'<option>'+g+'</option>').join('')+'</select><small role="status"></small></div><div class="book-list"></div>';
    const bonus=document.createElement('select');
    bonus.setAttribute('aria-label','Magic bonus');
    bonus.add(new Option('Base items',''));
    for(let n=1;n<=5;n++)bonus.add(new Option('Enchanted +'+n,String(n)));
    main.querySelector('small').before(bonus);
    const input=main.querySelector('input'),filter=main.querySelector('select'),status=main.querySelector('small'),list=main.lastElementChild;
    const tell=s=>status.textContent=s;
    const norm=s=>s.toLowerCase().replace(/armour/g,'armor').replace(/[^a-z0-9+]+/g,' ').trim();
    let prior;
    function show(){
      const gm=canGive(),words=norm(input.value).split(' ');
      const matches=all.filter(d=>{
        if(filter.value&&d.group!==filter.value)return false;
        if(bonus.value&&!['weapon','ranged','armor'].includes(d.cat))return false;
        const hay=norm([d.name,bonus.value?"+"+bonus.value:"",d.osric,d.id,d.group,...(d.aliases||[])].join(' '));
        return words.every(w=>hay.includes(w));
      }).sort((a,b)=>a.name.localeCompare(b.name));
      tell(matches.length+' results · '+(gm?'Drag to a sheet for carried gear or cargo. Give adds to the active PC.':'Browse only · GMs can give items.'));
      list.replaceChildren();
      if(!matches.length)list.textContent='No matches. Try another name or category.';
      for(const base of matches){
        const d=bonus.value?{...base,name:base.name+' +'+bonus.value,magic:true}:base;
        const row=document.createElement('div'),qty=d.qty||1;
        row.className='book-row';
        const info=[d.magic?'Magic':E.priceText(d.cost),d.weight+' lb',d.ac!=null?'AC '+d.ac:'',d.acBonus?'AC −'+d.acBonus:'',d.damage?d.damage.slice(0,2).join('d'):'',d.cap?d.cap+' lb capacity':d.holds].filter(Boolean);
        row.innerHTML='<div><b>'+esc(d.name)+(qty>1?' × '+qty:'')+'</b><small>'+esc(info.join(' · '))+'</small></div>';
        if(gm){
          row.draggable=true;
          const button=document.createElement('button');
          button.textContent='Give';button.title='Give '+d.name+' to the active PC';
          button.onclick=()=>GearTransfer.grant({pc:active()},()=>make(d),tell);
          row.ondragstart=e=>GearTransfer.startGrant(e,()=>make(d),tell);
          row.append(button);
        }
        list.append(row);
      }
    }
    input.oninput=bonus.onchange=show;
    filter.onchange=()=>{
      bonus.disabled=!['','Weapons','Missile weapons','Armour'].includes(filter.value);
      if(bonus.disabled)bonus.value='';
      show();
    };
    return ()=>{const key=active()+'/'+canGive();if(key!==prior){prior=key;show()}};
  }
  return {mount,catalog,make};
})();
