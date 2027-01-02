// Mirror transaction projections and count only the documents returned.
import assert from "node:assert/strict";
export function scopedStore(docs,writes,trace=()=>{}){
  const check=()=>assert.equal(writes.size,0,"reads precede all writes");
  return {
    async findDocs(path,conditions){
      check();
      const hits=[];
      for(const [key,c] of docs){
        if(!key.startsWith(path+"/")||key.slice(path.length+1).includes("/"))continue;
        if(conditions.every(([field,op,value])=>{
          const actual=field.split(".").reduce((v,k)=>v?.[k],c);
          if(op==="==")return actual===value;
          assert.equal(op,"array-contains-any");
          return actual?.some(x=>value.includes(x));
        }))hits.push(structuredClone(c));
      }
      trace({path,conditions,ids:hits.map(c=>c.id)});
      return hits;
    },
    async hexFields(path,keys){
      check();
      trace({path,keys});
      const doc=docs.get(path);
      if(!doc)return null;
      return structuredClone(Object.fromEntries(keys.filter(k=>doc.hexes[k]).map(k=>[k,doc.hexes[k]])));
    },
    mergeHexes(path,hexes){
      const doc=structuredClone(docs.get(path));
      Object.assign(doc.hexes,structuredClone(hexes));
      writes.set(path,doc);
      trace({path,merged:Object.keys(hexes)});
    }
  };
}
