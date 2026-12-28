import { esc } from "./ui-text.mjs?v=1.1038.51.1";

export function battleSummary(mine,fid,activeId) {
  const recent=mine.filter(c=>fid && c.lastBattle?.fid===fid);
  const living=mine.filter(c=>c.status==="ready" && c.hp>0 && c.doing!=="dead");
  const carriers=recent.filter(c=>living.includes(c));
  const active=carriers.find(c=>c.id===activeId) ?? carriers[0];
  const fallen=recent.filter(c=>c.lastBattle.dead || c.doing==="dead");
  const casualties=Math.max(fallen.length,...recent.map(c=>c.lastBattle.casualties ?? 0));
  const critical=carriers.filter(c=>c.hp*3<=c.maxHp).sort((a,b)=>Number(b===active)-Number(a===active));
  const alerts=[];
  if (casualties) alerts.push(casualties===1 && fallen.length===1 ? fallen[0].name+" slain" : casualties+" slain");
  for (const c of critical) alerts.push(c.name+" "+c.hp+"/"+c.maxHp+" HP");
  return {recent,living,carriers,active,casualties,alerts};
}
export function replacementButtons(mine,uid) {
  if (mine.some(c=>c.status==="draft")) return '<button data-new="">Finish replacement</button>';
  const heirs=mine.filter(c=>c.doing==="dead" && c.owner===uid && c.heir?.name && !c.inheritedBy);
  return heirs.map(c=>`<button data-new="${esc(c.id)}">Roll heir · ${esc(c.heir.name)}</button>`).join("")+
    '<button data-new="">Roll new character</button>';
}

// Only build the detailed report when the player opens it.
export function aftermathView(mine,{uid,fid,activeId,player,error}) {
  const {recent,living,carriers,active,casualties,alerts}=battleSummary(mine,fid,activeId);
  const dead=mine.filter(c=>c.doing==="dead");
  if (!recent.length && (!dead.length || living.length || (!player && !dead.some(c=>c.owner===uid && c.heir?.name && !c.inheritedBy)))) return;
  const battle=active?.lastBattle ?? recent[0]?.lastBattle;
  const escaped=!!battle?.escapeAt;
  const note=escaped ? (battle.escapeNote || "Next rest takes 2 turns")+" · "+battle.hp+"/"+battle.maxHp+" HP" : "";
  const title=battle?.title?.split(" · ")[0];
  const result=escaped ? (casualties?"Escape with casualties":"Successful escape") : battle?.result ?? "Choose a successor";
  const alert=alerts.slice(0,2).join(" · ")+(alerts.length>2?" · +"+(alerts.length-2):"");
  const html=`<div class="battle-line"><strong style="${escaped && !casualties?"color:#146647":""}">${esc(result)}${title?" · "+esc(title):""}</strong>
    ${battle?.forceSummary?`<small>${esc(battle.forceSummary)}</small>`:""}
    ${note?`<span role="status">${esc(note)}</span>`:""}
    ${alert?`<span class="battle-alert">${esc(alert)}</span>`:""}</div>
    ${battle?'<button data-report>Battle report</button>':""}
    ${active && casualties?'<button data-gear>Recover gear</button>':""}
    ${active?"":living.map(c=>`<button data-resume="${esc(c.id)}">Continue as ${esc(c.name)}</button>`).join("")+replacementButtons(mine,uid)}
    ${living.length || !player ? '<button data-dismiss aria-label="Dismiss summary">×</button>' : ""}
    ${error?`<span role="status">${esc(error)}</span>`:""}`;
  const report=()=>!battle ? "" : `<div class="battle-report"><strong>${esc(result)}</strong> · ${esc(battle.title || "")}
        ${note?`<p>${esc(note)}</p>`:""}
        <table><thead><tr><th>Character</th><th>HP after fight</th><th>XP</th></tr></thead><tbody>
        ${recent.map(c=>{
          const x=c.lastBattle;
          return `<tr class="${x.dead || x.hp*3<=x.maxHp?"battle-alert":""}"><th>${esc(c.name)}</th>
          <td>${x.dead?"Slain":esc(x.hp+"/"+x.maxHp)}</td><td>${x.dead?"—":"+"+esc(x.xp??0)}</td></tr>`;
        }).join("")}</tbody></table>
        ${casualties?"<p>Open Actors to roll a replacement.</p>":""}</div>`;
  return {html, report, active, carriers};
}

/** One fight in a list: its name, when it opened, and where it stands. */
function fightRow(f, { me, deletable }) {
  const when = f.createdAt ? new Date(f.createdAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
  const who = (w) => (w === me ? "you" : w === "referee" ? (f.people?.referee?.name ?? "the referee") : (f.people?.[w]?.name ?? "a player"));
  const wait = f.waitingOn ?? [];
  const where = f.phase === "over" ? "over" : `round ${f.round ?? 0}${wait.includes(me) || (me === "referee" && wait.includes("referee")) ? " \u00b7 <b>your move</b>" : wait.length ? ` \u00b7 waiting on ${wait.map((w) => esc(who(w))).join(", ")}` : ""}`;
  return `<div class="frow"><button type="button" class="fopen" data-ofight="${esc(f.fid)}"><span class="ft">${esc(f.title || f.fid)}</span><span class="fs">${when ? `opened ${esc(when)} \u00b7 ` : ""}${where}</span></button>${deletable ? `<button type="button" data-dfight="${esc(f.fid)}" aria-label="Delete ${esc(f.title || f.fid)}">Delete</button>` : ""}</div>`;
}
/** Live fights first; finished ones folded away. */
export function fightListHtml(list, opts) {
  const live = list.filter((f) => f.phase !== "over"), done = list.filter((f) => f.phase === "over");
  return `<div class="flist">${live.map((f) => fightRow(f, opts)).join("") || `<p class="empty" style="margin:0">No fights in play.</p>`}${done.length ? `<details><summary>Finished (${done.length})</summary><div class="flist">${done.map((f) => fightRow(f, opts)).join("")}</div></details>` : ""}</div>`;
}
