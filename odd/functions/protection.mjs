// Enable in a second deployment after the web client is sending valid tokens.
export const ENFORCE_APP_CHECK = false;

// [burst, sustained requests per minute]. Separate queues keep chat, map
// refreshes and presence from consuming combat or exploration capacity.
export const limits = Object.freeze({
  oddCreateFight:[6,12], oddDeleteFight:[4,6], oddChat:[8,30],
  oddCharacter:[40,120], oddAction:[30,180], oddCampaign:[24,60],
  oddWorld:[36,150], admission:[8,12], directory:[10,20],
  presence:[6,12], generation:[4,8], overview:[18,60]
});

export function bucketFor(endpoint,op){
  if(endpoint==="oddCampaign"){
    if(["open","join","invite","reset"].includes(op))return "admission";
    if(op==="mine")return "directory";
    if(op==="here")return "presence";
  }
  if(endpoint==="oddWorld"){
    if(["dungeonMake","dungeonRestock","layout","siteSave"].includes(op))return "generation";
    if(["map","parties","companyRead","delve"].includes(op))return "overview";
  }
  if(!Object.hasOwn(limits,endpoint))throw Error("Unknown OD&D endpoint");
  return endpoint;
}

// One server-only document per account and bucket, reused across campaigns,
// sessions and function instances. No client timestamps or user-supplied paths.
export function reserve(db,uid,bucket,clock=Date.now){
  const [burst,perMinute]=limits[bucket];
  const interval=60000/perMinute;
  const key=Buffer.from(uid).toString("base64url")+"."+bucket;
  const ref=db.collection("oddRateLimits").doc(key);
  return db.runTransaction(async tx=>{
    const old=(await tx.get(ref)).data();
    const now=Math.max(clock(),old?.at??0);
    const available=old?Math.min(burst,old.tokens+(now-old.at)/interval):burst;
    if(available<1)return Math.max(1,Math.ceil((1-available)*interval/1000));
    tx.set(ref,{at:now,tokens:available-1});
    return 0;
  });
}

export function protect({db,HttpsError,appId,enforce=ENFORCE_APP_CHECK},endpoint,handler){
  return async request=>{
    const uid=request.auth?.uid;
    if(!uid)throw new HttpsError("unauthenticated","Sign in first.");
    if(enforce && request.app?.appId!==appId)
      throw new HttpsError("failed-precondition","App verification failed. Reload the official OD&D page.");
    let wait;
    try{wait=await reserve(db,uid,bucketFor(endpoint,request.data?.op));}
    catch{throw new HttpsError("unavailable","Unable to check the request limit. Try again shortly.");}
    if(wait)throw new HttpsError("resource-exhausted",
      "Too many requests. Try again in "+wait+" second"+(wait===1?"":"s")+".",{retryAfterSeconds:wait});
    return handler(request);
  };
}
