import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {protect,reserve,limits,bucketFor,ENFORCE_APP_CHECK} from "../protection.mjs";
import {onlineClient} from "../../online.mjs";
import {ODD_APP_CHECK_SITE_KEY} from "../../firebase-config.js";

class HttpsError extends Error{
  constructor(code,message,details){super(message);Object.assign(this,{code,details});}
}
function store(){
  const docs=new Map();
  let queue=Promise.resolve();
  return {docs,collection(name){
    assert.equal(name,"oddRateLimits");
    return {doc:key=>{assert.ok(!key.includes("/"));return key;}};
  },runTransaction(fn){
    const result=queue.then(()=>fn({
      get:async key=>({data:()=>docs.get(key)}),
      set:(key,value)=>docs.set(key,value)
    }));
    queue=result.catch(()=>{});
    return result;
  }};
}
const req={auth:{uid:"a/b"},app:{appId:"web"},data:{op:"move",cid:"one"}};

test("every deployed OD&D callable uses the guard and enforcement requires a web key",()=>{
  const source=readFileSync(new URL("../index.js",import.meta.url),"utf8");
  const names=Array.from(source.matchAll(/export const (odd\w+) = callable\("(\w+)"/g));
  assert.equal(names.length,7);
  assert.equal(source.match(/\bonCall\(/g).length,1);
  assert.match(source,/enforceAppCheck:ENFORCE_APP_CHECK/);
  for(const [,name,route] of names)assert.equal(bucketFor(route),name);
  assert.ok(!ENFORCE_APP_CHECK||ODD_APP_CHECK_SITE_KEY.trim());
});

test("auth and verified app identity precede quota and business writes",async()=>{
  const db=store(),config={db,HttpsError,appId:"web"};
  let calls=0;
  const run=protect({...config,enforce:true},"oddWorld",()=>++calls);
  await assert.rejects(run({data:{uid:"fake"}}),{code:"unauthenticated"});
  for(const app of [null,{appId:"other"}])
    await assert.rejects(run({...req,app}),{code:"failed-precondition"});
  assert.equal(db.docs.size,0);
  assert.equal(await run(req),1);
  assert.equal(await protect({...config,enforce:false},"oddWorld",()=>++calls)({...req,app:null}),2);
});

test("independent instances share bursts across campaigns without blocking other accounts or combat",async()=>{
  const db=store(),config={db,HttpsError,enforce:false};
  let calls=0;
  const handlers=[0,1].map(()=>protect(config,"oddChat",()=>++calls));
  const attempts=await Promise.allSettled(Array.from({length:16},(_,i)=>
    handlers[i%2]({...req,data:{cid:String(i),uid:String(i),op:"here"}})));
  assert.equal(calls,limits.oddChat[0]);
  assert.equal(db.docs.size,1);
  for(const {reason} of attempts.filter(a=>a.status==="rejected")){
    assert.equal(reason.code,"resource-exhausted");
    assert.ok(reason.details.retryAfterSeconds>0);
  }
  assert.equal(await handlers[0]({...req,auth:{uid:"other"}}),9);
  assert.equal(await protect(config,"oddAction",()=>++calls)(req),10);
});

test("partial refill, clock rollback, long gaps and expensive operation classes",async()=>{
  const db=store();
  const take=at=>reserve(db,"bob","generation",()=>at);
  for(let i=0;i<4;i++)assert.equal(await take(100),0);
  assert.equal(await take(0),8);
  assert.equal(await take(7599),1);
  assert.equal(await take(7600),0);
  for(let i=0;i<4;i++)assert.equal(await take(1000000),0);
  assert.equal(await take(1000000),8);
  for(const op of ["siteSave","dungeonMake","layout","dungeonRestock"])
    assert.equal(bucketFor("oddWorld",op),"generation");
  for(const op of ["open","join","invite","reset"])
    assert.equal(bucketFor("oddCampaign",op),"admission");
  assert.equal(bucketFor("oddCampaign","here"),"presence");
  assert.equal(bucketFor("oddWorld","map"),"overview");
});

test("limiter outage fails closed",async()=>{
  const db=store();
  db.runTransaction=async()=>{throw Error("offline");};
  const run=protect({db,HttpsError,enforce:false},"oddChat",()=>assert.fail());
  await assert.rejects(run(req),{code:"unavailable"});
});

test("App Check initializes before services, only once, skips emulators and reports cooldown without retries",async()=>{
  const events=[],app={name:"[DEFAULT]"};
  let calls=0;
  const sdk={siteKey:"public",appSdk:{getApps:()=>[app],initializeApp:()=>({})},
    checkSdk:{
      ReCaptchaEnterpriseProvider:class{constructor(key){assert.equal(key,"public");}},
      initializeAppCheck(a,o){assert.equal(a,app);assert.equal(o.isTokenAutoRefreshEnabled,true);events.push("check");}
    },
    authSdk:{getAuth(){events.push("auth");return {};},connectAuthEmulator(){}},
    fsSdk:{getFirestore:()=>({}),connectFirestoreEmulator(){}},
    fnSdk:{getFunctions:()=>({}),connectFunctionsEmulator(){},httpsCallable:()=>async()=>{
      calls++;throw new HttpsError("functions/resource-exhausted","Wait 2 seconds.",{retryAfterSeconds:2});
    }}};
  const api=onlineClient(sdk);
  onlineClient(sdk);onlineClient(sdk,true);
  assert.deepEqual(events,["check","auth","auth","auth"]);
  const result=await api.world("move","one");
  assert.equal(result.retryAfterSeconds,2);
  assert.equal(result.ok,false);
  assert.equal(calls,1);
});
