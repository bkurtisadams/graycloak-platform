// The game writes one copy per authorized reader. Keep Firestore document
// snapshots for pagination, including when a page contains only table chatter.
import {esc} from "./odd-roster.mjs?v=1.1038.51.1";
const labels={travel:"Travel",meeting:"Encounter",party:"Party",fight:"Battle",event:"Adventure",dungeon:"Dungeon"};
export function record(e){
  if(e?.uid!=="world"||e.kind==="ruling"||typeof e.text!=="string"||!e.text.trim())return null;
  const text=e.text.trim(),prefix=text.match(/^Day\s+(\d+)[. ·:–—]+/i);
  const day=prefix?Number(prefix[1]):Number.isSafeInteger(e.journalDay)?e.journalDay:null;
  const dungeon=!!e.journalDungeon||/, turn \d+[: ·]|went down the stairs into|turns below\b/i.test(text);
  const kind=dungeon&&(!e.kind||["event","travel"].includes(e.kind))?"dungeon":
    Object.hasOwn(labels,e.kind)?e.kind:"event";
  return {day,kind,dungeon,text:text.slice(prefix?.[0].length||0)};
}

export function journalFeed(collection,allowed){
  let cursor=null,more=true,items=new Map();
  return {
    get loaded(){return !!cursor||!more},
    get events(){return [...items.values()]},
    get more(){return more},
    async read(reset=false){
      if(!allowed())throw Error("Account changed");
      if(!reset&&!more)return;
      const query=collection.orderBy("at","desc");
      const page=await (cursor&&!reset?query.startAfter(cursor):query).limit(31).get();
      if(!allowed())throw Error("Account changed");
      const docs=page.docs.slice(0,30);
      if(reset)items=new Map();
      for(const doc of docs){
        const e=doc.data();
        if(record(e))items.set(doc.id,e);
      }
      cursor=docs.at(-1);
      more=page.docs.length>30;
    }
  };
}

export function chapters(records,term="",filter="",date=""){
  const groups=new Map(),q=term.trim().toLowerCase();
  for(const r of records){
    if(filter&&r.kind!==filter&&!(filter==="dungeon"&&r.dungeon))continue;
    if(date&&String(r.day)!==date)continue;
    if(!r.text.toLowerCase().includes(q))continue;
    if(!groups.has(r.day))groups.set(r.day,[]);
    groups.get(r.day).push(r);
  }
  return [...groups].sort(([a],[b])=>(b??-1)-(a??-1));
}

export function mountJournal(root,feed,events,preview){
  if(!root.querySelector||!feed)return;
  root.innerHTML=`<article class="oc-card"><h2>Adventure Journal <button class="oc-link" data-latest>Refresh</button></h2>
    <div class="or-tools"><input type="search" aria-label="Search loaded journal" placeholder="Character, place or keyword">
    <select aria-label="Activity"><option value="">All activities</option>${Object.entries(labels).map(([k,v])=>`<option value="${k}">${v}</option>`).join("")}</select>
    <select aria-label="Adventure day"></select></div>
    <div class="oj-meta" role="status"></div><div class="oj-days"></div>
    <div class="oj-foot"><button class="oc-btn" data-older>Load older entries</button></div></article>`;
  const [kind,day]=root.querySelectorAll("select"),search=root.querySelector("input");
  const latest=root.querySelector("[data-latest]"),older=root.querySelector("[data-older]");
  const status=root.querySelector("[role=status]"),body=root.querySelector(".oj-days");
  let failed=!events,busy=false,records=[];
  const dayName=n=>n==null?"Undated":"Day "+n;
  function sync(){
    records=feed.events.map(record).filter(Boolean);
    const previous=day.value;
    day.innerHTML='<option value="">All days</option>'+chapters(records).map(([d])=>`<option value="${d}">${dayName(d)}</option>`).join("");
    day.value=previous;
    if(day.selectedIndex<0)day.selectedIndex=0;
    draw();
  }
  function draw(){
    const groups=chapters(records,search.value,kind.value,day.value);
    const total=groups.reduce((n,[,rows])=>n+rows.length,0);
    status.textContent=busy?"Reading adventure records…":failed?"Journal update failed. Try again.":
      total+" of "+records.length+" loaded entries · Newest first";
    body.innerHTML=groups.map(([d,rows])=>`<section><h3>${dayName(d)} <small>${rows.length} ${rows.length===1?"entry":"entries"}</small></h3>
      ${rows.map(r=>`<div class="oc-item"><b class="oc-day">${labels[r.kind]}</b><div>${esc(r.text)}</div></div>`).join("")}</section>`).join("")||
      (failed||busy?"":'<p class="oc-note">'+(records.length?"No matches in loaded entries.":feed.more?"No adventures in this batch. Try older entries.":"No adventures recorded yet.")+'</p>');
    older.parentElement.hidden=!feed.more||(!events&&failed);
    older.disabled=latest.disabled=busy;
  }
  async function load(reset){
    if(busy)return;
    busy=true;draw();
    try{
      await feed.read(reset);
      events=feed.events;failed=false;
      if(root.isConnected&&root.contains(latest))preview(events);
    }catch{failed=true}
    finally{busy=false;sync()}
  }
  latest.onclick=()=>load(true);
  older.onclick=()=>load(false);
  search.oninput=kind.onchange=day.onchange=draw;
  sync();
}
