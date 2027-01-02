// Names are persistent keys for characters, vaults and rumours. Level IDs
// are independent of labels so prepared maps and expedition links stay valid.
const kinds=["village","town","city","ruin","castle","abbey","tower","lair"];
export function validName(s){
  return typeof s==="string" && s===s.trim() && s.length<=40 &&
    /^[\p{L}\p{N}][\p{L}\p{N} '".’&()-]*$/u.test(s) && !(s in Object.prototype);
}
export function editSite(book,map,data){
  const fail=error=>({ok:false,code:"bad-request",error});
  if(data.revision!==book.revision)return {ok:false,code:"stale",error:"The map changed. Reopen Places to review it."};
  const {name,q,r,kind,desc="",inn="",market=false,depth=0,target=36,hidden=false}=data;
  if(!validName(name)||!Number.isInteger(q)||!Number.isInteger(r))return fail("Choose a name and integer hex coordinates.");
  const key=q+","+r, h=map.hexes[key], old=book.places[name];
  if(!h || (!old && h.t==="sea"))return fail("Choose a mapped land hex.");
  if((h.place&&h.place!==name)||(!old&&Object.keys(book.places).some(n=>n.toLowerCase()===name.toLowerCase())))
    return fail("That name or hex is already in use.");
  if(old && (q!==old.q||r!==old.r||kind!==old.kind))return fail("Keep the saved location and type.");
  if(!old&&!kinds.includes(kind))return fail("Choose a place type.");
  if(typeof desc!=="string"||desc.length>600||typeof inn!=="string"||inn.length>60||
    typeof market!=="boolean"||typeof hidden!=="boolean")return fail("Check the description and services.");
  const levels=Object.values(book.levels).filter(d=>d.place===name);
  if(!Number.isInteger(depth)||depth<0||depth>6||!Number.isInteger(target)||target<4||target>80)
    return fail("Use 0–6 levels and 4–80 rooms.");
  if(depth && kind!=="ruin")return fail("Dungeon entrances belong at ruins.");
  if(levels.length && depth!==levels.length)return fail("Existing stair links cannot be removed or changed.");
  const town=["village","town","city"].includes(kind);
  if(!old && !town && (market||inn))return fail("Only settlements provide services.");
  book.places[name]={...old,q,r,kind,desc:desc.trim(),hidden,
    ...(town?{market,inn:inn.trim()||null}:{})};
  if(depth&&!levels.length){
    const id=i=>"site-"+(book.revision+1)+"-"+i;
    for(let i=1;i<=depth;i++)book.levels[id(i)]={place:name,level:i,name:name+" · Level "+i,target,
      above:i===1?null:id(i-1),below:i===depth?null:id(i+1)};
  }
  const patch={place:name,kind,hidden};
  Object.assign(h,patch);
  map.painted??={};
  map.painted[key]={...map.painted[key],...patch};
  book.revision++;
  return {ok:true,key,revision:book.revision};
}
