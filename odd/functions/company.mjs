// A company is a player's saved adventuring roster. The current travelling
// party may split or include other players without rewriting that roster.
export const limitOf = camp => camp.companyLimit ?? 4;
export function overLimit(camp,members){
  const counts=new Map(),seen=new Set();
  for(const c of members){
    if(!c?.owner || c.retainer || seen.has(c.id))continue;
    seen.add(c.id);
    const n=(counts.get(c.owner)??0)+1;
    if(n>limitOf(camp))return true;
    counts.set(c.owner,n);
  }
  return false;
}

export function companyView({uid,all,owns,partyHolding,camp,saved}){
  const members=all.filter(c=>c.owner===uid && owns(c,uid) && !c.retainer && c.status==="ready" && c.doing!=="dead")
    .sort((a,b)=>a.id.localeCompare(b.id)).map(c=>{
      const party=partyHolding(c.id);
      return {id:c.id,name:c.name,cls:c.cls,level:c.level,hp:c.hp,maxHp:c.maxHp??c.hp,march:c.march??null,where:c.where??"Langstead",
        available:c.doing==="town" && !c.under && !c.encounter && c.hp>0,
        state:c.under?"underground":c.doing,party:party?.id??null,
        group:party?.members.map(m=>m.id)??[],day:c.day??1};
    });
  const ids=(saved?.ids??[]).filter(id=>members.some(c=>c.id===id));
  // Older companies only stored leader-first IDs. Respect an existing
  // expedition's marching order when opening those records for the first time.
  const prior=(saved?.order??[]).filter(id=>ids.includes(id));
  const position=id=>members.find(m=>m.id===id)?.march??Infinity;
  const order=[...prior,...ids.filter(id=>!prior.includes(id)).sort((a,b)=>position(a)-position(b))];
  return {members,ids,order,abreast:saved?.abreast??3,name:saved?.name??"",limit:limitOf(camp),
    stamp:JSON.stringify([saved?.revision??0,limitOf(camp),members])};
}
