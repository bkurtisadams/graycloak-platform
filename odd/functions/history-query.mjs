// Firestore transaction adapter for battle headers only. Never read boards,
// actions, private feeds or character records to assemble history.
const fields=["players","createdAt","archivedAt","title","phase","round","waitingOn",
  "settled.result","settled.awards","settled.day","settled.at","settled.note"];

async function read(tx,query,size) {
  const snap=await tx.get(query.select(...fields).limit(size));
  return snap.docs.map(d=>({...d.data(),fid:d.id}));
}

function ordered(query,docId,field,cursor) {
  let q=query.orderBy(field,"desc").orderBy(docId,"desc");
  if(cursor?.id) return q.startAfter(cursor.time,cursor.id);
  if(!cursor) return q;
  q=q.startAt(cursor.time);
  return cursor.skip?q.offset(cursor.skip):q;
}

// A missing composite index can invalidate the transaction. Retry only a
// history read, in a fresh transaction which rechecks membership and role.
class MissingIndex extends Error {}
const retryAt=new Map();
export async function runWithHistory(db,docId,fn) {
  async function run() {
    return db.runTransaction(tx=>fn(tx,historyReader(tx,db,docId,retryAt)));
  }
  try {return await run();}
  catch(error) {
    if(!(error instanceof MissingIndex)) throw error;
    return run();
  }
}

// One reader per transaction. Only index availability is shared across calls.
export function historyReader(tx,db,docId,backoff=new Map()) {
  const cache=new Map();
  return async (path,field,cursor,size,uid)=>{
    const collection=db.collection(path);
    if(!uid) return read(tx,ordered(collection,docId,field,cursor),size);
    const personal=collection.where("players","array-contains",uid);
    if(!(backoff.get(field)>Date.now())) {
      try {
        return await read(tx,ordered(personal,docId,field,cursor),size);
      } catch(error) {
        if(error.code!==9 || !/index/i.test(error.message)) throw error;
        backoff.set(field,Date.now()+300000);
        console.warn("OD&D battle index needed",field,error.message);
        throw new MissingIndex(field);
      }
    }
    // During index creation the single-field player lookup is complete for
    // up to 100 personal battles. Reuse it across batches in this request.
    const key=JSON.stringify([path,uid]);
    if(!cache.has(key)) cache.set(key,await read(tx,personal,101));
    const own=cache.get(key);
    if(own.length<=100) {
      const start=cursor?.skip??0;
      return own.filter(h=>h[field]!=null && (!cursor || h[field]<cursor.time ||
        (h[field]===cursor.time && (!cursor.id || h.fid<cursor.id))))
        .sort((a,b)=>b[field]-a[field] || (a.fid<b.fid?1:-1)).slice(start,start+size);
    }
    // A partial personal list cannot be sorted correctly. Use bounded
    // chronological batches and the service's participant check until ready.
    return read(tx,ordered(collection,docId,field,cursor),size);
  };
}
