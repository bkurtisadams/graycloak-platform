// Use only server-selected fields. List-only stores are legacy test doubles.
const valid=id=>typeof id==="string" && /^[A-Za-z0-9_-]{1,80}$/.test(id);
export async function matching(tx,path,...conditions){
  if(tx.findDocs)return tx.findDocs(path,conditions);
  return (await tx.list(path)).filter(c=>conditions.every(([field,op,value])=>{
    const actual=field.split(".").reduce((v,k)=>v?.[k],c);
    return op==="=="?actual===value:actual?.some(x=>value.includes(x));
  }));
}

export async function rosterScope(tx,p,{op,data,uid,ref,home,lid,owns}){
  const rows=new Map(), fetched=new Set();
  const add=docs=>{for(const c of docs)if(valid(c?.id)){tx.observeCharacter?.(c);rows.set(c.id,c);}};
  const query=async(field,value,operator="==")=>add(await matching(tx,p.characters,[field,operator,value]));
  async function get(ids){
    const missing=[...new Set(ids.filter(valid))].filter(id=>!rows.has(id)&&!fetched.has(id));
    for(const id of missing)fetched.add(id);
    if(missing.length)add(await Promise.all(missing.map(id=>tx.get(p.character(id)))));
  }
  const at=async h=>add(await matching(tx,p.characters,["hex.q","==",h.q],["hex.r","==",h.r]));
  // A solo leader may have no party field. Followers, including retainers,
  // point at the leader. Never take a client's list for the whole group.
  async function expand(anchors){
    const leaders=[...new Set(anchors.map(c=>c.party??c.id).filter(valid))];
    await Promise.all([get(leaders),...leaders.map(id=>query("party",id))]);
  }
  const result=()=>[...rows.values()].sort((a,b)=>a.id.localeCompare(b.id));
  if(lid){
    // Patrols, occupied rooms and the shared view include other groups here.
    // A victor may have left before the room clearance was persisted.
    await Promise.all([query("under.lid",lid),query("roomSettled.lid",lid)]);
    if(op==="delveEnter"||op==="delveIdentify"){
      await get([data.id]);
      if(op==="delveEnter"&&rows.has(data.id))await expand([rows.get(data.id)]);
    }
    return result();
  }
  const overview=op==="parties"||op==="map";
  if(overview&&ref)return (await tx.list(p.characters)).filter(c=>valid(c?.id));
  if(overview||["companyRead","companySave","companyForget"].includes(op)){
    await Promise.all([query("owner",uid),query("viewers",[uid,"*"],"array-contains-any")]);
    const visible=result().filter(c=>!c.under&&c.status==="ready"&&c.doing!=="dead");
    await expand(visible);
    if(overview){
      const cells=new Map();
      for(const c of visible){
        const h=c.hex??home;
        if(owns(c,uid))cells.set(h.q+","+h.r,h);
      }
      // Older characters start in Langstead without an explicit hex.
      if(cells.has(home.q+","+home.r))await query("where",home.name);
      await Promise.all([...cells.values()].map(at));
    }
    return result();
  }
  if(["paint","layout","rumours","siteSave"].includes(op))return [];
  const many=["move","camp","party","evade","stand","companyRest"].includes(op)&&Array.isArray(data.ids);
  const ids=many?[]:[data.id];
  if(many)
    ids.push(...[...new Set(data.ids.filter(valid))].slice(0,op==="companyRest"?1:12));
  if(op==="party")ids.push(data.with);
  if(op==="give")ids.push(data.to);
  if(op==="recoverPack")ids.push(data.body);
  if(op==="march"&&Array.isArray(data.order))ids.push(...data.order.slice(0,24));
  if(op==="spots"&&Array.isArray(data.spots))ids.push(...data.spots.slice(0,24).map(s=>s?.id));
  await get(ids);
  const actor=rows.get(ids[0]);
  if(op==="fallen"&&actor){
    if(actor.under)await query("under.lid",actor.under.lid);
    else if(actor.hex)await at(actor.hex);
  }else if(!["recoverPack","battleIdentify","unpackGear","delveIdentify"].includes(op)){
    await expand(result());
    if(["seek","offer","recruits","recruit"].includes(op)&&actor)await query("retainer.of",actor.id);
    if(actor?.retainer?.of)await get([actor.retainer.of]);
  }
  return result();
}
