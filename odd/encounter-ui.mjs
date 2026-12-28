import {actionGuide,encounterGuide} from "./player-controls.mjs?v=1.1038.46.1";
// Encounter templates receive a snapshot of the current role, party and payment options.
// Commands and network updates stay with the owning scene.
import { wilderness as wl, reserves, roster as rs, underworld as uw } from "../packages/odd-chainmail-rules/index.js";
import { esc } from "./ui-text.mjs?v=1.1038.46.1";

const aboutN = (n) => (n == null ? "unknown" : n === 1 ? "one" : n <= 3 ? `${n}` : n <= 6 ? "a handful" : n <= 12 ? "about a dozen" : n <= 25 ? "about a score" : n <= 60 ? "two or three score" : n <= 150 ? "a hundred or more" : "hundreds");
export function encounterFacts(e) {
  return `<div class="w-fact">${e.species ? `<span>creature</span><b>${esc(e.species)}${e.heads ? " · "+esc(String(e.heads))+" heads" : ""}</b>` : ""}<span>sighted at</span><b>${esc(String(e.yards ?? "?"))} yards</b><span>how many</span><b>${esc(e.adjusted ? String(e.number) : aboutN(e.number))}${e.adjusted ? " (the referee's say)" : ""}</b><span>surprise</span><b>${e.surprise === "monsters" ? "they have the drop on you" : e.surprise === "party" ? "they haven't seen you" : "neither side"}</b><span>their speed</span><b>${e.speed === "slower" ? "faster than you" : e.speed === "faster" ? "slower than you" : "much as yours"}</b></div>`;
}
function passageHtml(e, payer, disabled, below=false) {
  const r=e.reaction, t=e.terms;
  const dice=r?.dice?.length ? r.dice.join(" + ")+" = "+r.total : r?.total ?? "";
  const label=`Reaction ${esc(String(dice))} · Wary`;
  if (!t) return `<div class="dv-facts">${label}. No deal. Flee or fight.</div>`;
  const poor=payer && (payer.coins?.gp ?? 0)<t.gp;
  const button=below ? 'data-dv="passage"' : "data-w-passage";
  return `<div class="dv-facts">${label}. ${esc(payer?.name ?? "The leader")} can pay for passage (+${t.bonus} to 9).
    <button type="button" ${button} ${disabled || poor ? "disabled" : ""}>Pay ${t.gp} gp</button>
    ${poor ? "Not enough gold." : ""}</div>`;
}
export function encounterPromptHtml(c, hex, {group, player, liveFight, busy, error, payer}) {
  const e = c.encounter ?? {};
  const party = group?.members.filter(m=>m.doing==="encounter") ?? [c];
  const head = `${error ? `<div role="alert">${esc(error)}</div>` : ""}<h3>At day's end: ${esc(e.band ? `a ${e.kind}${e.band.men.length ? " and his men" : " alone"}` : e.kind ?? "something")} <small>${esc(e.type ?? "")} \u00b7 ${esc(e.terrain ?? hex.t)} \u00b7 day ${e.day ?? c.day}</small></h3>${encounterFacts(e)}${e.number>reserves.FRONT?`<p class="note"><b>Large force.</b> Up to ${reserves.FRONT} can deploy first. Reserves join before initiative as space opens. Hired troops fighting in ranks may use Chainmail mass melee.</p>`:""}${e.band ? `<div class="note">A ${esc(rs.CLASS_LABEL[e.band.leader.cls] ?? "")} of rank with ${e.band.men.length} armed men${e.band.mounted ? " on horseback" : ""}.</div>` : ""}`;
  const reacted = e.reaction ? ` Reaction: <b>${esc(e.reaction.result ?? "")}</b>${e.reaction.total != null ? ` (${e.reaction.total})` : e.reaction.why ? ` (${esc(e.reaction.why)})` : ""}.` : "";
  const cannot = !group?.walks;
  if (e.choice) {
    const what = e.outcome === "attacked" || (e.choice === "parley" && e.fid) ? `You hailed them.${reacted} They attack.`
      : e.outcome === "parley" ? `You hailed them.${reacted}`
      : e.outcome === "caught" ? `You ran and they caught you. ${esc((e.log ?? []).at(-1) ?? "")}`
      : "You stand to meet them.";
    const live = e.fid && liveFight?.fid === e.fid;
    const again = !e.fid && ["stand", "attacked", "caught", "parley"].includes(e.outcome) && !cannot && !/no fighting statistics/.test(e.waits ?? "") ? `<div class="row"><button class="red" data-w-stand ${busy ? "disabled" : ""}>Try the fight again</button></div>` : "";
    // the referee steps in here: the veil keeps him from the Referee's map while the dialog is up
    const step = player || live ? "" : `<div class="w-act"><h4>Referee</h4><div class="row"><button data-w-adjust="${esc(c.id)}" ${busy ? "disabled" : ""}>How many</button><button class="done" data-w-fight="${esc(c.id)}" ${busy || liveFight ? "disabled" : ""} title="Set the fight up by hand: the party on side A, ${esc(e.kind ?? "them")} on side B">Set up by hand</button><button data-w-resolve="${esc(c.id)}" ${busy ? "disabled" : ""}>Let them go on</button></div></div>`;
    return `${head}<div class="note">${what}</div><div class="note">${live ? "The fight is on." : e.fid ? "The fight has ended." : `The fight couldn't be opened${e.waits ? `: ${esc(e.waits)}` : ""}.${player ? " The referee can open it or let you go on." : ""}`}</div>${again}${step}`;
  }
  const ev = wl.evasionChance({ partySize: party.length || 1, metRatio: e.number && e.max ? e.number / e.max : null, surprise: e.surprise ?? null, woods: (e.terrain ?? hex.t) === "woods", speed: e.speed ?? "even" });
  const evasion = ev.chance > 0
    ? `Chance to slip away: <span class="w-pct">${ev.chance}%</span>. If it fails, they pursue.`
    : "You cannot slip away unseen. Running starts a pursuit.";
  const refTools = player ? "" : `<details class="note"><summary>Referee options</summary><div class="row"><button data-w-adjust="${esc(c.id)}">How many come</button><button data-w-resolve="${esc(c.id)}">Let them go on</button></div></details>`;
  const leader=group?.members.find(m=>m.id===group.id) ?? group?.members[0];
  return `${head}${actionGuide("encounter",encounterGuide(e,leader?.name,!cannot,busy))}
    <div class="w-act"><h4>Evade</h4><div class="note">${evasion} A pursuit runs in a random direction and costs half a day’s rest per hex.</div><details class="note"><summary>Evasion modifiers</summary>${esc(ev.notes.join("; "))}</details><div class="row"><button data-w-evade ${cannot || busy ? "disabled" : ""}>${ev.chance > 0 ? "Slip away" : "Run for it"}</button></div></div>
    ${e.parleyed ? `<div class="w-act"><h4>Parley</h4>${passageHtml(e,payer,cannot || busy)}</div>` : e.canTalk===false ? '<div class="note">They will not negotiate. Flee or fight.</div>' : `<div class="w-act"><h4>Parley</h4><div class="note">2d6 · 2–5 attack, 6–8 wary, 9–12 safe passage.</div><div class="row"><button data-w-parley ${cannot || busy ? "disabled" : ""}>Hail them</button></div></div>`}
    <div class="w-act"><h4>Stand</h4><div class="note">The fight opens at once, with you on side A and them at this distance.</div><div class="row"><button class="red" data-w-stand ${cannot || busy ? "disabled" : ""}>Stand and fight</button></div></div>
    ${refTools}`;
}

/** A party's leader underground: the view lists its members in marching order, so the leader is named, not first (v1.568.00). */
export const delveLead = (pt) => pt.members.find((m) => m.id === pt.leader) ?? pt.members[0];
const oneOfKind = (k) => String(k ?? "").replace(/men$/i, "man").replace(/ves$/, "f").replace(/ies$/, "y").replace(/(ch|sh|x)es$/, "$1").replace(/s$/, "");
export const delveSurprise = (m) => (m.surprise === "party" ? "The party is surprised." : m.surprise === "monsters" ? "The party has surprised them." : "Neither side is surprised.");
/** A meeting underground: the party's three answers (Book III, Avoiding Monsters), then the referee's part. */
export function delveMeetingCard(sp, {player, liveFight, busy: pending, error, payer}) {
  const m = sp.meeting, busy = pending ? "disabled" : "", lead = delveLead(sp);
  const start = '<div class="dv-veil"><section class="dv-meeting" role="dialog" aria-modal="true" aria-labelledby="dvMeetTitle">', end = "</section></div>";
  if (!m.type) return `${start}<h3 id="dvMeetTitle">${esc(m.kind)}</h3><span>Waiting on ${esc(lead.name)}’s party.</span>${end}`;
  const approach=m.approach ? " · From the "+esc(m.approach.direction)+(m.approach.rear?" (rear)":"") : "";
  const light=m.detection ? (m.detection.lit?"Light burning":"No active light")+
    (m.detection.noisy?" · Noise warned them":m.detection.wasted?" · Everyone forced the door":"") : "";
  const bonus=m.detection && m.surprise && !m.choice && !m.parleyed ?
    (m.surprise==="party"?"They":(m.forcers?.length?"Those who did not force the door":"You"))+" get a free move before initiative if you stand." : "";
  const band=m.escort?.map(x=>esc(x.name)+" L"+x.level).join(" · ");
  const head = `<div class="dv-k">${m.type === "room" ? "ROOM OCCUPANTS" : m.type==="returning"?"RETURNING PATROL":"WANDERING PATROL"}</div><h3 id="dvMeetTitle">${band ? m.number+" in the "+esc(oneOfKind(m.kind))+(m.escort.some(x=>x.role==="leader")?"’s company":"’s surviving escort") : (m.number != null ? m.number+" " : "")+esc(m.number===1 ? oneOfKind(m.kind) : m.kind)}</h3>${band?`<div class="dv-facts">${band}</div>`:""}<div class="dv-facts">${m.feet} feet off${approach} · ${delveSurprise(m)}</div>${light?`<div class="dv-facts">${light}. ${bonus}</div>`:""}`;
  const refTools = player ? "" : `<details><summary>Referee options</summary><div class="row">${band?"":`<label for="dvNum">Number</label><input id="dvNum" type="number" min="0" max="500" value="${m.number ?? 1}" style="width:64px"><button type="button" data-dv="adjust" ${busy}>Set</button>`}<button type="button" data-dv="pass" ${busy}>Let them pass</button><button type="button" data-dv="cleared" ${busy}>Dealt with</button>${m.choice && !m.fid ? `<button type="button" data-dv="fight" ${busy}>Set up by hand</button>` : ""}</div></details>`;
  if (m.choice && m.fid) return liveFight?.fid === m.fid || player ? `${start}${head}<b>${liveFight?.fid === m.fid ? "The fight is on." : "The fight has ended."}</b>${end}` : `${start}${head}<b>The fight has ended.</b>${refTools}${end}`;
  if (m.choice) return `${start}${head}<span>${liveFight ? "Waiting for the current fight to end." : "Fight pending."}</span><div class="dv-choices"><button type="button" class="red" data-dv="stand" ${!sp.walks || liveFight ? "disabled" : busy}>Fight</button></div>${refTools}${end}`;
  const cannot = !sp.walks ? "disabled" : busy;
  const atStairs=sp.stairs==="up";
  const mayRun = uw.mayAvoid({ monstersSurprisedParty: m.surprise === "party", feet: m.feet, monstersSurprised: m.surprise === "monsters" });
  return `${start}${head}${actionGuide("encounter",encounterGuide(m,lead.name,sp.walks,pending,mayRun))}<div class="dv-choices">
    <button type="button" data-dv="evade" ${mayRun ? `${cannot} title="${atStairs?"Break pursuit here, then choose whether to climb":"Back the way you came; they pursue while within 90 feet"}"` : 'disabled title="Surprised too close to get away"'}><span>${atStairs?"Escape at stairs":"Run for it"}</span><small>${mayRun ? atStairs?"pursuit check":"flee" : "too close"}</small></button>
    ${atStairs && sp.canBacktrack && mayRun ? `<button type="button" data-dv="backtrack" ${cannot}><span>Run back</span><small>Follow the trail</small></button>` : ""}
    ${m.parleyed ? passageHtml(m,payer,!!cannot,true) : !mayRun || m.canTalk===false ? '<div class="dv-facts">No chance to negotiate.</div>' : `<button type="button" data-dv="parley" ${cannot}><span>Hail them</span><small>2d6 reaction</small></button>`}
    <button type="button" class="red" data-dv="stand" title="The fight opens on this part of the level; the game runs the monsters." ${cannot}><span>Stand and fight</span><small>the fight opens</small></button></div>
    <div class="dv-facts">${!mayRun ? "Surprised within 20 ft." : atStairs ? "On 1–2 they catch you. On 3–6 you can climb or stay. A chase doubles the next rest." : "Flee along your trail. A chase doubles the next rest."}
    ${mayRun && !m.parleyed && m.canTalk!==false ? "2d6 · 2–5 attack, 6–8 wary, 9–12 safe passage." : ""}</div>
    ${error ? `<div role="alert">${esc(error)}</div>` : ""}
    ${refTools}${end}`;
}

// Only the referee endpoint returns these rows. No report data is stored in
// the player's encounter, chat, campaign header or public map.
export function generationHtml(reports){
  const rolled=reports.filter(r=>r.checks?.length);
  const count=rolled.reduce((n,r)=>n+r.checks.length,0);
  const hits=rolled.filter(r=>r.kind).length;
  const expected=rolled.reduce((n,r)=>n+r.checks.length*(7-r.threshold)/6,0);
  const summary=count?`${hits} meetings in ${count} checks · ${expected.toFixed(1)} expected at the recorded odds`:"No random checks recorded yet.";
  const rows=reports.map(r=>{
    const check=r.checks?.length?`d6 ${r.checks.join(", ")} · ${r.threshold>6?"disabled":r.threshold+"+ needed"}`:"";
    const result=r.kind?`${r.number} × ${r.kind}`:"Quiet";
    const lines=[
      [r.party,r.terrain,r.site,r.action].filter(Boolean).join(" · "),
      check,
      [r.type,r.tableDice?.join(", "),r.regional?"Regional tables enabled":null,r.species,r.heads?r.heads+" heads":null].filter(Boolean).join(" · "),
      [r.mode,r.dice,r.quantityDice?.join(", "),r.raw!=null?`rolled ${r.raw} of ${r.rawMax}`:null,r.max?`final ${r.number} of ${r.max}`:null].filter(Boolean).join(" · "),
      r.surpriseDice?`Surprise d6 · party ${r.surpriseDice[0]}, monsters ${r.surpriseDice[1]} · ${r.surprise?(r.terrain?(r.surprise==="party"?"monsters":"party"):r.surprise):"neither"} surprised`:null,
      [r.range,r.approach,r.light==null?null:r.light?"Lit":"Dark",r.noise?"Noise warned occupants":null,r.wasted?"Door crew could not use surprise":null].filter(Boolean).join(" · ")
    ];
    return `<details style="padding:9px 0;border-top:1px solid var(--grid)"><summary style="cursor:pointer">Day ${esc(String(r.day))}${r.turn?" · Turn "+esc(String(r.turn)):""} · ${esc(r.source)}<br><b>${esc(result)}</b></summary>
      ${lines.filter(Boolean).map(line=>`<div class="note">${esc(line)}</div>`).join("")}</details>`;
  });
  return `<p>${summary}</p>${rows.join("")||"<p>New checks will appear here as the party explores.</p>"}`;
}

export function encounterDeskHtml({settings:s,areas,scope,reports},modes){
  const select=(name,label,opts,value)=>`<label style="display:block;margin:8px 0">${label}
    <select name="${name}" style="display:block;width:100%;min-height:40px">${Object.entries(opts).map(([k,v])=>
      `<option value="${esc(k)}" ${String(value)===k?"selected":""}>${esc(v)}</option>`).join("")}</select></label>`;
  return `<section style="max-height:65dvh;overflow:auto;padding:4px 10px;overflow-wrap:anywhere">
    <form id="encSettings">
    <details open><summary><b>Campaign settings</b></summary>
    ${select("mode","Dungeon group size",modes,s.mode)}
    ${select("faces","Wandering patrols per turn",["Off","1 in 6 · standard","2 in 6","3 in 6"],s.faces)}
    ${select("shift","Wilderness checks",{"-1":"Quieter · −1 chance in 6, minimum 1",0:"Standard terrain odds",1:"Busier · +1 chance in 6"},s.shift)}
    <p id="encOdds" class="note"></p>
    ${select("percent","Wilderness numbers",{25:"Quarter",50:"Half",100:"Full · standard",150:"One and a half times"},s.percent)}
    <label><input type="checkbox" name="regional" ${s.regional?"checked":""}> Regional animals (swamp d8 roll 7 replaces undead with dinosaurs)</label>
    <p class="note">Changes apply to future rolls. Existing groups and titled leaders’ bands keep their numbers. Outdoor counts and maxima round up together.</p>
    <div class="row"><button class="primary" type="submit">Save settings</button><button type="button" id="encDefault">Use defaults</button></div>
    </details></form>
    <p role="status" id="encStatus"></p>
    <b>Generation report</b>
    ${select("scope","Latest 40 records per area",areas,scope)}
    <button type="button" id="encRefresh">Refresh report</button>
    <div id="encRows">${generationHtml(reports)}</div></section>`;
}
