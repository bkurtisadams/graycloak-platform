import test from "node:test";
import assert from "node:assert/strict";
import {fightChannel} from "../fight-sync.mjs";

function fixture(answer=({rev})=>({ok:true,rev:rev+1})) {
  const calls=[], paints=[], statuses=[], streams=[], timers=new Map();
  const link=fightChannel({
    listen(push,fail,active) {
      const stream={push,fail,active,stopped:false};
      streams.push(stream);
      return ()=>{stream.stopped=true;};
    },
    submit(data){calls.push(data); return answer(data);},
    paint(h,v){assert.equal(h.rev,v.rev); paints.push(v.rev);},
    status:value=>statuses.push(value),
    schedule(fn,delay){timers.set(fn,delay);return fn;}, cancel:fn=>timers.delete(fn)
  });
  link.start();
  const push=(kind,rev)=>streams.at(-1).push(kind,rev ? {rev} : null);
  const pair=rev=>{push("header",rev);push("view",rev);};
  const tick=()=>{const fn=timers.keys().next().value;timers.delete(fn);fn();};
  return {link,calls,paints,statuses,streams,timers,push,pair,tick};
}
test("two players see different delivery orders and cannot act on an unmatched board",async()=>{
  const a=fixture(), b=fixture();
  for(const c of [a,b]) c.pair(45);
  a.push("header",46); b.push("view",46);
  for(const c of [a,b]){
    assert.equal(c.link.rev,45);
    assert.equal((await c.link.send({type:"move"})).code,"syncing");
    assert.equal(c.calls.length,0);
  }
  a.push("view",46); b.push("header",46);
  for(const c of [a,b]){
    c.push("view",45);
    assert.deepEqual(c.paints,[45,46]);
    assert.ok(c.link.ready());
  }
});
test("an acknowledgement cannot promote the board or replay a rapid second click",async()=>{
  const c=fixture(); c.pair(2);
  const action=c.link.send({type:"move"});
  await Promise.resolve();
  assert.equal(c.link.rev,2);
  assert.equal((await c.link.send({type:"ready"})).code,"syncing");
  c.pair(3);
  assert.ok((await action).ok);
  assert.deepEqual(c.calls.map(x=>x.rev),[2]);
  assert.ok(c.link.ready());
});
test("simultaneous orders on the same revision require a fresh view after stale rejection",async()=>{
  const c=fixture(()=>({ok:false,code:"stale",rev:9}));c.pair(8);
  assert.equal((await c.link.send({})).code,"stale");
  c.pair(8); assert.equal(c.link.ready(),false);
  c.pair(9); assert.ok(c.link.ready()); assert.equal(c.calls.length,1);
});
test("lost answer reconnects without resubmitting the order",async()=>{
  const c=fixture(()=>{throw Error("lost");}); c.pair(1);
  assert.equal((await c.link.send({})).code,"unavailable");
  assert.equal(c.statuses.at(-1),"disconnected");
  c.tick(); c.pair(2);
  assert.ok(c.link.ready()); assert.equal(c.calls.length,1);
});
test("closing a session releases a waiting action and discards late callbacks",async()=>{
  const c=fixture();c.pair(3);
  const request=c.link.send({});await Promise.resolve();
  c.link.close();c.pair(4);
  assert.equal((await request).code,"closed");
  assert.deepEqual(c.paints,[3]);assert.equal(c.timers.size,0);
  assert.ok(c.streams[0].stopped);
});
test("cache-only snapshots block input until confirmed, including same-revision resumes",async()=>{
  const c=fixture(); c.pair(8);c.push("header",null);
  assert.equal(c.link.ready(),false);
  c.link.offline();c.link.start();
  c.streams[0].push("view",{rev:99});
  c.pair(8);assert.ok(c.link.ready()); assert.equal(c.link.rev,8);
});
test("watchdog replaces a stalled subscription and stops on a permanent denial",()=>{
  const c=fixture();c.push("view",1);c.tick();c.tick();
  assert.equal(c.streams.length,2); assert.ok(!c.streams[0].active());
  c.streams[1].fail({code:"permission-denied"});
  assert.equal(c.timers.size,0);assert.ok(!c.link.ready());
});
test("a view arriving before the callable response does not release the command lock",async()=>{
  let resolve;
  const c=fixture(()=>new Promise(done=>{resolve=done;})); c.pair(1);
  const action=c.link.send({}); c.pair(2);
  assert.equal(c.link.ready(),false);
  resolve({ok:true,rev:2});await action;
  assert.ok(c.link.ready());
});

import {onlineClient} from "../online.mjs";
function fakeClient(){
  const watchers=new Map(), calls=[];
  const api=onlineClient({
    appSdk:{getApps:()=>[],initializeApp:()=>({})},
    authSdk:{getAuth:()=>({currentUser:{uid:"bob"}})},
    fnSdk:{getFunctions:()=>({}),httpsCallable:(_,name)=>async data=>{
      calls.push({name,data});return {data:{ok:true,rev:data.rev+1}};
    }},
    fsSdk:{
      getFirestore:()=>({}),doc:(_, ...path)=>path.join("/"),collection:(_,path)=>path,
      limitToLast: n=>{assert.equal(n,100);return n;}, orderBy:()=>"",where:(_,op,value)=>value,query:(path,end)=>path+end,
      onSnapshot(path,...args){
        watchers.set(path,args.at(-2));
        return ()=>watchers.delete(path);
      }
    }
  });
  return {api,watchers,calls};
}
const doc=(data,fromCache=false)=>({data:()=>data,exists:()=>true,metadata:{fromCache}});
const entries=(...rows)=>({docChanges:()=>rows.map(data=>({type:"added",doc:doc(data)}))});

test("the Firestore adapter reconnects all four streams without duplicate log or chat entries",async()=>{
  const {api,watchers,calls}=fakeClient(), base="oddCampaigns/c/fights/f";
  const chat=[],log=[],views=[];
  api.openFight({cid:"c",fid:"f",viewer:"bob",onView:v=>views.push(v.rev),
    onEntry:e=>log.push(e.rev),onChat:e=>chat.push(e.id)});
  const show=rev=>{
    watchers.get(base)(doc({rev}));
    watchers.get(base+"/views/bob")(doc({rev}));
    watchers.get(base+"/feeds/bob/entries")(entries({rev:1},{rev}));
    watchers.get(base+"/chat/bob/entries")(entries({id:"hi"}));
  };
  show(2);
  const old=watchers.get(base);
  api.pauseCampaign(true);
  assert.equal(watchers.size,0);
  assert.equal((await api.world("move","c")).code,"syncing");
  assert.equal(calls.length,0);
  api.pauseCampaign(false);api.reconnectFight();
  old(doc({rev:90}));
  watchers.get(base)(doc({rev:3},true));
  assert.equal((await api.send({type:"move"})).code,"syncing");
  show(3);
  assert.deepEqual(views,[2,3]);assert.deepEqual(chat,["hi"]);assert.deepEqual(log,[1,2,3]);
  const send=api.send({type:"ready"},"test");
  show(4);
  assert.ok((await send).ok);assert.equal(calls[0].data.rev,3);
  api.closeFight();assert.equal(watchers.size,0);
});
test("public or cached roster results alone cannot create an empty player roster",()=>{
  const {api,watchers}=fakeClient(),seen=[];
  const stop=api.watchCharacters("c",list=>seen.push(list.map(ch=>ch.id)));
  const roster=(docs,fromCache=false)=>({docs,metadata:{fromCache}});
  watchers.get("oddCampaigns/c/characters*")(roster([]));
  watchers.get("oddCampaigns/c/charactersbob")(roster([],true));
  assert.deepEqual(seen,[]);
  watchers.get("oddCampaigns/c/charactersbob")(roster([{id:"fighter",data:()=>({})}]));
  assert.deepEqual(seen,[["fighter"]]);stop();assert.equal(watchers.size,0);
});
test("campaign closure can precede the successful settlement acknowledgement",async()=>{
  let finish;
  const c=fixture(()=>new Promise(done=>{finish=done;}));c.pair(2);
  const request=c.link.send({type:"settle"});c.link.close();
  finish({ok:true,rev:2,settled:[{id:"pc"}]});
  assert.ok((await request).ok);
  assert.equal(c.link.ready(),false);
});

test("M1.1 | switching from a background header to a full board ignores late snapshots",()=>{
  const {api,watchers}=fakeClient();
  const path="oddCampaigns/c/fights/other";
  const seen=[];
  const stop=api.watchBattleHeader("c","other",h=>seen.push(h.rev));
  assert.deepEqual([...watchers.keys()],[path]);
  const late=watchers.get(path);
  late(doc({rev:1},true));
  late(doc({rev:2}));
  stop();
  assert.equal(watchers.size,0);
  api.openFight({cid:"c",fid:"other",viewer:"bob"});
  late(doc({rev:3}));
  assert.deepEqual(seen,[2]);
  assert.equal(watchers.size,4);
  api.closeFight();
  assert.equal(watchers.size,0);
});
