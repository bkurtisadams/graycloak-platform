// Read-only projections. Addresses are scoped to the current saved party, never permissions.
window.ADNDDocuments=(()=>{
  const id=x=>String(x??'').trim();
  const key=(type,x)=>type+':'+encodeURIComponent(id(x));
  function actor(pc,ret,member=null){
    if(!id(pc?._id))throw Error('Missing character ID.');
    if(member===null)return key('actor',pc._id);
    const slot=id(member.id),members=ret?.members||[],mounts=ret?.mounts||[];
    const hits=[...members,...mounts].filter(x=>id(x.id)===slot);
    if(!slot||hits.length!==1||hits[0]!==member)throw Error('Unverified carrier.');
    const mount=mounts.includes(member);
    if(!mount&&slot===id(pc._id))throw Error('Ambiguous actor ID.');
    return key(mount?'creature':'actor',slot);
  }
  function inventory(pc,ret,member=null){
    const target=actor(pc,ret,member),self=actor(pc,ret),result=[];
    function visit(sheet,personal){
      const rows=sheet.items||[],byId=new Map(),scope=personal?target:self;
      rows.forEach(r=>{
        if(!r||typeof r!=='object')throw Error('Invalid inventory row.');
        const k=id(r._id);
        if(!k)return; // Older personal equipment may have no ID. Never persist an index.
        if(byId.has(k))throw Error('Duplicate item ID.');
        byId.set(k,r);
      });
      rows.forEach((r,index)=>{
        let root=r,excluded=false;
        const seen=new Set();
        while(true){
          if(seen.has(root))throw Error('Container loop.');
          seen.add(root);
          if(root._nocarry)excluded=true;
          if(!id(root.in))break;
          if(root.away)throw Error('Conflicting equipment locations.');
          root=byId.get(id(root.in));
          if(!root)throw Error('Missing parent container.');
        }
        let carrier=scope;
        if(root.away){
          if(root.away.hold==null)carrier=null;
          else{
            const slot=id(root.away.hold);
            const holder=[...(ret?.members||[]),...(ret?.mounts||[])].find(x=>id(x.id)===slot);
            if(!holder||personal)throw Error('Unknown equipment carrier.');
            carrier=actor(pc,ret,holder);
          }
        }
        const itemId=id(r._id);
        result.push(Object.freeze({key:itemId?JSON.stringify([self,scope,itemId]):null,
          index,personal,carrier,root:id(root._id),exposed:!excluded&&carrier===target}));
      });
    }
    visit(pc,false);
    if(member?.ch){
      if(member.ch===pc||member.ch.items&&member.ch.items===pc.items)throw Error('Shared inventory reference.');
      visit(member.ch,true);
    }
    return Object.freeze(result);
  }
  return Object.freeze({actor,inventory});
})();
