export function editPlaces(world,save){
  const box=document.createElement("dialog");
  box.id="siteEditor";
  box.setAttribute("aria-labelledby","siteHeading");
  box.innerHTML=`<form>
    <header><h2 id="siteHeading">Places &amp; dungeons</h2><button type="button">Close</button></header>
    <label>Campaign place<select name="pick"><option value="">＋ New place</option></select></label>
    <label>Name<input name="title" maxlength="40" required></label>
    <div class="pair"><label>Hex q<input name="q" type="number" required></label>
    <label>Hex r<input name="r" type="number" required></label></div>
    <label>Type<select name="kind"></select></label>
    <label>Description<textarea rows="3" name="desc" maxlength="600"></textarea></label>
    <label><input type="checkbox" name="hidden"> Hidden from neighbouring hexes</label>
    <section><label>Inn name<input name="inn" maxlength="60"></label>
    <label><input type="checkbox" name="market"> Market</label></section>
    <aside><div class="pair"><label>Levels<input name="depth" type="number" min="0" max="6" required></label>
    <label>Rooms per level<input name="target" type="number" min="4" max="80" required></label></div>
    <p>Use zero for a ruin without a dungeon. After saving, select Level 1 in Scenes, generate the map and open it to players.</p></aside>
    <p>Saving fixes the name, hex, type and any stair links. You can edit the description, visibility and services later.</p>
    <strong role="alert"></strong><button class="done" type="submit">Save place</button>
  </form>`;
  const form=box.querySelector("form"),f=form.elements,field=n=>f.namedItem(n);
  const pick=field("pick"),kind=field("kind"), town=box.querySelector("section"),site=box.querySelector("aside");
  const error=box.querySelector("strong"),button=box.querySelector('[type=submit]');
  for(const name of Object.keys(world.places).sort())pick.add(new Option(name,name));
  for(const type of ["village","town","city","ruin","castle","abbey","tower","lair"])kind.add(new Option(type,type));
  function update(){
    town.hidden=!["village","town","city"].includes(kind.value);
    site.hidden=kind.value!=="ruin";
    for(const input of site.querySelectorAll("input"))input.disabled=site.hidden||!!worldLevel();
  }
  const levels=()=>Object.values(world.dungeons).filter(d=>d.place===pick.value);
  const worldLevel=()=>levels()[0];
  function fill(){
    const p=world.places[pick.value],selected=world.hexes[world.sel]?.place;
    const coords=world.sel&&!selected?world.sel.split(","):["",""];
    for(const [key,value] of Object.entries({title:pick.value,q:p?.q??coords[0],r:p?.r??coords[1],
      kind:p?.kind??"village",desc:p?.desc??"",inn:p?.inn??"",depth:levels().length,target:worldLevel()?.target??36}))
      field(key).value=value;
    for(const key of ["title","q","r","kind"])field(key).disabled=!!p;
    for(const key of ["market","hidden"])field(key).checked=!!p?.[key];
    error.textContent="";
    update();
  }
  pick.value=world.hexes[world.sel]?.place||"";
  pick.onchange=fill;kind.onchange=update;fill();
  box.querySelector("header button").onclick=()=>box.close();
  box.onclose=()=>box.remove();
  form.onsubmit=async e=>{
    e.preventDefault();
    if(button.disabled)return;
    const value=k=>field(k).value.trim();
    button.disabled=true;
    try{
      const r=await save({revision:world.siteRevision,name:value("title"),kind:kind.value,q:+value("q"),r:+value("r"),
        desc:value("desc"),market:!town.hidden&&field("market").checked,inn:town.hidden?"":value("inn"),
        hidden:field("hidden").checked,depth:site.hidden?0:+value("depth"),target:+value("target")});
      if(r.ok)box.close();else error.textContent=r.error;
    }catch{error.textContent="Could not verify the save. Reload the map and check the place.";}
    finally{button.disabled=false;}
  };
  document.body.append(box);box.showModal();
}
