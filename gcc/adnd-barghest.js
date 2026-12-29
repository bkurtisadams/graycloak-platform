// MMII whelps. Per-token state must never mutate the group's registered monster.
window.Barghest=(()=>{
  function restore(f,data={}){
    if(!f.M.barghest)return;
    f.whelp={...data};
    const dog=!!data.canine;
    f.M={...f.M,canine:dog,move:dog?300:150,surprise:dog?3:2};
    const group=grp(f.gid);
    if(group&&!group.actorId){
      group.name=group.members.length===1?(dog?'Large dog':'Large goblin'):'Strange company';
      group.intro=group.name+' encountered.';
    }
    if(f.actorId)return;
    f.name=(dog?'Large dog':'Large goblin')+(f.no?' #'+f.no:'');
  }
  function hidden(f){
    const h=f.whelp;
    return !!(h?.canine&&h.concealed&&h.x===f.x&&h.y===f.y&&active(f)&&!CB&&!seeAll());
  }
  function blocked(f,w){
    const need=f.M?.minimumWeapon;
    if(!need||Math.max(Number(w.magic)||0,Number(w.projectilePlus)||0)>=need)return false;
    sys(ESC(f.name)+' is unharmed. A +'+need+' or better magical weapon is required.');
    return true;
  }
  function resists(f,level){
    if(!f.M?.magicResistance)return false;
    const pct=Math.min(100,Math.max(0,f.M.magicResistance+5*(11-level))),roll=d(100);
    sys(ESC(f.name)+' · magic resistance '+pct+'% · d100 '+roll+(roll<=pct?' · resisted.':' · penetrated.'));
    return roll<=pct;
  }
  function fire(f){
    if(!f.M.fireImmune)return false;
    sys(ESC(f.name)+' takes no fire damage.');
    if(f.M.canine&&!foeSave(f,0,'magical fire')){
      f.fled=true;
      f.whelp.banished=true;
      f.fx=null;
      sys(ESC(f.name)+' is banished to Gehenna.');
    }
    return true;
  }
  const powers=['Change form','Change self','Levitation','Misdirection','Projected image','Charm person or monster','Dimension door','Emotion'];
  function panel(){
    const hosts=[...new Set(ENC?.groups?.filter(g=>g.level===LV&&g.faction?.kind==='goblin'&&g.faction.organized).map(g=>g.faction.key)||[])];
    return FOES.map((f,i)=>{
      if(!f.whelp||!alive(f))return '';
      const h=f.whelp,day=Math.floor(nowAbs()/1440);
      const options=powers.map((name,j)=>{
        const used=j>=5&&h.daily?.[j]===day;
        return '<option value="'+j+'"'+(used?' disabled':'')+'>'+name+(used?' · used today':j>=5?' · daily':'')+'</option>';
      }).join('');
      const tribes=[...new Set(['',...hosts,h.host||''])].map(key=>'<option'+(key===h.host?' selected':'')+' value="'+ESC(key)+'">'+ESC(key||'No host')+'</option>').join('');
      return '<section data-whelp="'+i+'"><div class="cat">BARGHEST · '+ESC(f.gid)+' #'+(f.i+1)+'</div>'+
        '<div>'+ESC(f.name)+' · 6+6 HD · '+f.hp+'/'+f.hpMax+' HP · AC 2 · '+f.M.move+' ft · MR 30%</div>'+
        '<div class="row"><label>Goblin host <select class="gm-in" data-host>'+tribes+'</select></label></div>'+
        '<div class="row"><select class="gm-in" data-power>'+options+'</select><button class="buy" data-use>Use power</button></div>'+
        '<small>One power per round. Resolve spell effects manually. Changing form switches movement and surprise.'+
        (h.canine?' Pass without trace.':'')+'</small>'+
        (h.last?'<div>Last power · '+ESC(h.last)+'</div>':'')+'</section>';
    }).join('');
  }
  function bind(root){
    root.querySelectorAll('[data-whelp]').forEach(el=>{
      const index=+el.dataset.whelp,f=FOES[index];
      const site=window.CampaignDungeons?.active;
      async function current(){
        if(!isGM())return false;
        try{
          if(site&&!await ADNDParty.isCampaignGM(site.camp)){
            toast('Campaign GM access required.');return false;
          }
        }catch(e){toast('Unable to verify GM access.');return false;}
        return el.isConnected&&isGM()&&site===window.CampaignDungeons?.active&&FOES[index]===f&&alive(f);
      }
      const save=()=>{
        saveFoes();if(CB)CombatSave.save();
        gmWin('world');draw();
      };
      el.querySelector('[data-host]').onchange=async e=>{
        if(!await current())return;
        f.whelp.host=e.target.value;save();
      };
      el.querySelector('[data-use]').onclick=async()=>{
        if(!await current())return;
        const k=+el.querySelector('[data-power]').value,h=f.whelp,day=Math.floor(nowAbs()/1440);
        if(CB&&(!CB.foes.includes(f)||!['declare','pc','hench'].includes(CB.phase)||CB.acted?.has(f)||helpless(f)))
          return toast('Wait for a round in which this Barghest can act.');
        if(CB&&f.powerRound===CB.round)return toast('Already used a power this round.');
        if(k>=5&&h.daily?.[k]===day)return toast('Already used today.');
        if(k>=5)(h.daily??={})[k]=day;
        if(CB)f.powerRound=CB.round;
        h.last=powers[k];
        if(k===0){
          h.canine=!h.canine;
          h.concealed=h.canine&&!CB&&d(100)<=75;
          h.x=f.x;h.y=f.y;
          restore(f,h);
          if(hidden(f))clearSighting();
        }
        gmLog('Barghest · '+powers[k]+(k?' · GM resolves the effect.':'.'));
        save();
      };
    });
  }
  return {restore,hidden,blocked,resists,fire,panel,bind};
})();
