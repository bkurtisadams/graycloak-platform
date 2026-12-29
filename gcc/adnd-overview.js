// Arrange the OSRIC overview using the campaign site's shared dashboard styles.
function layoutOsricOverview(page,{camp,banner,controls,status,player,characters,tools}){
  page.classList.add('oc','osric-overview');
  const main=page.querySelector('.main-in'),panel=main.querySelector('[data-panel=overview]');
  const buttons=page.querySelector('.camp-header-btns');
  page.querySelector('.camp-header').remove();
  page.querySelector('.camp-banner')?.remove();
  const game='adnd-game.html?campaign='+encodeURIComponent(camp.id);
  main.insertAdjacentHTML('afterbegin',`<header class="oc-hero"><img alt="" src="${ESC(banner||'greyhawk-map.jpg')}">${controls}<div class="oc-title"><div class="oc-kicker">AD&amp;D First Edition · OSRIC</div><h1>${ESC(camp.name)}</h1><div class="oc-line"><span><i class="oc-dot ${camp.status==='active'?'':'off'}"></i>${ESC(status)}</span><span>${ESC(camp.world)}</span></div></div><a id="osric-enter" class="oc-btn oc-enter" href="${game}">Enter World →</a></header>`);
  main.querySelector('#tabs').after(buttons);
  const party=panel.querySelector('#personal-party'),battle=panel.querySelector('#battles-row'),battleHeader=panel.querySelector('.bt-hdr');
  const details=document.createElement('details');
  details.className='oc-card osric-details';
  details.innerHTML='<summary>Campaign details and tools</summary>';
  details.append(...panel.childNodes);
  const card=(title,content,action='')=>`<section class="oc-card"><h2>${title}${action}</h2>${content}</section>`;
  const jump=(tab,text)=>`<button class="oc-link" data-osric-tab="${tab}">${text} ›</button>`;
  const row=(title,sub='')=>`<div class="oc-item"><div><b>${ESC(title)}</b><small>${ESC(sub)}</small></div></div>`;
  const people=characters.filter(({ch,resolved})=>CampaignActors.role(ch,resolved)==='pc'&&!ch.reserve&&!ch.henchmanOf&&!ch.henchman);
  const adventurers=[],fallen=[];
  for(const {ch,resolved,refKey} of people){
    const id=ch._id||ch._ref?._id;
    const sheet=(!player&&id?(GCC.load(refKey||GCC.KEYS.add1eChars)||[]).find(c=>String(c._id)===String(id)):null)||ch;
    const name=sheet.characterName||resolved.name||ch.name||'Unnamed';
    if(sheet.hpCurrent!=null&&sheet.hpCurrent!==''&&Number(sheet.hpCurrent)<=-10){fallen.push(row(name,sheet.characterClass));continue;}
    const stat=(label,v)=>`<div><small>${label}</small><b>${ESC(String(v??'—'))}</b></div>`;
    const hp=sheet.hpCurrent??sheet.hpMax,max=Number(sheet.hpMax);
    const bar=max>0?` <meter min="0" max="${max}" value="${Number(hp)||0}"></meter>`:'';
    const local=id&&(GCC.load(GCC.KEYS.add1eChars)||[]).find(c=>String(c._id)===String(id));
    const canOpen=local&&(!player||local.ownerUid===GCCAuth.getUser()?.uid);
    const sheetLink=canOpen?`<a class="oc-btn oc-place" href="adnd.html?${new URLSearchParams({id,campaign:camp.id})}">Character sheet</a>`:'';
    const loc=id&&GCC.load('gcc-loc-'+camp.id+'-'+id);
    const place=loc?.kind==='world'?'Wilderness '+(loc.hex||''):loc?.scene;
    adventurers.push(`<article class="oc-pc"><div class="oc-profile"><span class="oc-badge" aria-hidden="true">⚔</span><div><strong>${ESC(name)}</strong> ${place?'<span class="oc-tag">'+ESC(place)+'</span>':''}<br><small>${ESC(sheet.characterClass||resolved.sub||'PC')}${sheet.level?' · Level '+ESC(String(sheet.level)):''}</small></div>${sheetLink}</div><div class="oc-stats"><div><small>Hit points</small><b>${ESC(String(hp??'—'))}${max?' / '+max:''}${bar}</b></div>${stat('Armor class',sheet.ac)}${stat('Experience',sheet.xpTotal)}</div></article>`);
  }
  const sessions=(camp.sessions||[]).filter(s=>!player||s.visible!==false).slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
  const atlas=tools.find(t=>t.href?.startsWith('greyhawk-map.html')&&!t.gm);
  const map=ESC(atlas?toolHref(atlas):'greyhawk-map.html?campaign='+encodeURIComponent(camp.id));
  panel.innerHTML=`<div class="oc-grid"><div>${card('Active Adventurers','<div id="osric-party-slot"></div>'+(adventurers.slice(0,3).join('')||row('No active adventurers on the campaign roster.')),jump('party','View roster'))}${card('Adventure Journal',sessions.slice(0,4).map(s=>row(s.title||s.name||'Session '+(s.number||''),s.date)).join('')||row('No journal entries yet.'),jump('sessions','Open journal'))}<section class="oc-card" id="osric-battles"></section></div><div>${card(ESC(camp.world||'World Map'),`<a class="oc-map" href="${map}"><img src="greyhawk-map.jpg" alt="Greyhawk world map"></a>`,`<a class="oc-link" href="${map}">Open atlas ›</a>`)}${card('Players','<div id="osric-players" class="oc-note">Loading roster…</div>',jump('players','View players'))}${card('Hall of the Fallen',fallen.join('')||row('No fallen PCs recorded.' ))}</div></div>`;
  panel.querySelector('#osric-party-slot').append(party);
  panel.querySelector('#osric-battles').append(battleHeader,battle);
  panel.append(details);
  panel.onclick=e=>{const tab=e.target.closest('[data-osric-tab]');if(tab)main.querySelector('[data-tab="'+tab.dataset.osricTab+'"]')?.click()};
}
