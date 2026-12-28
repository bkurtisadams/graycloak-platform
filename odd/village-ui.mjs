import {actionGuide,townGuide} from "./player-controls.mjs?v=1.1038.51.1";
// village-ui.mjs — the settlement scene's drawing and markup, with no page state (v1.572.00, 25 Nov 2026).
// combat-grid.html keeps the state, the requests and the event binding; it hands these functions the place, the
// characters and what the viewer may do (env), and gets strings back. Moved out of the page unchanged:
// the village from above, its doors and tokens, the door card, the inn's panel, the market's trade panel and the dock.
//
// env: { rs (the rules package's roster), people (uid -> {name, color}), may(character) (the viewer may move him),
//        busy (a request is out), view (the page's lobby.view), clsAbbr(character), grip (the drag handle's svg) }
import * as M from "../packages/odd-chainmail-rules/src/men-at-arms.mjs";
import * as RT from "../packages/odd-chainmail-rules/src/retainers.mjs";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/**
 * The village map (approved mockup 25 Nov 2026): where each building's door is, in the map's own 860 by 680 units
 * (40 to the inch, an inch 10 yards). r is how near a click or a dropped token counts as at the door.
 */
export const VILLAGE_SPOTS = {
  inn: { x: 400, y: 382, r: 26, kind: "the inn", open: true }, market: { x: 590, y: 430, r: 52, kind: "the green", open: true },
  smith: { x: 297, y: 496, r: 22, name: "The smith", kind: "arms and armour" }, stable: { x: 518, y: 276, r: 22, name: "The stable", kind: "horses and mules" },
  shrine: { x: 683, y: 327, r: 22, name: "The shrine", kind: "a place of worship" }, board: { x: 486, y: 360, r: 18, name: "The notice board", kind: "notices and hiring" },
  road: { x: 812, y: 118, r: 40, name: "The road out", kind: "onto the kingdom map", open: true },
};
export const villageSpotName = (k, place) => (k === "inn" ? place.inn ?? "The inn" : k === "market" ? "The market" : VILLAGE_SPOTS[k].name);
/** A spot is on this settlement's map if it is the road, a thing the place has (an inn, a market), or one of the buildings every village is drawn with. */
export const villageSpots = (place) => Object.entries(VILLAGE_SPOTS).filter(([k]) => (k === "inn" || k === "market" ? !!place[k] : true));

/**
 * The village from above (approved mockup 25 Nov 2026): the street from the ford to the road out, the buildings with
 * their doors, the green, and the villagers standing about. One drawing serves every village for now; the inn and the
 * market's stalls are drawn only where the place has them.
 */
export function villageSvg(place = {}) {
  const lab = (x, y, t, anchor = "middle", size = 13, weight = 600) => `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" fill="#1f2b38" stroke="#fbfdfe" stroke-width="4" paint-order="stroke" font-family="Source Serif 4, Georgia, serif">${esc(t)}</text>`;
  const bld = (x, y, w, h, dx, dy, fill = "#c9a36b") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="#5b4a2f" stroke-width="2"/><path d="M${x} ${y}L${x + w} ${y + h}M${x + w} ${y}L${x} ${y + h}" stroke="#5b4a2f" stroke-width="1" opacity=".45"/><rect x="${dx - 6}" y="${dy - 4}" width="12" height="8" fill="#3b2a14"/>`;
  const man = (x, y, ch, who) => `<g><title>${esc(who)}</title><circle cx="${x}" cy="${y}" r="9" fill="#5b6672" stroke="#ffffff" stroke-width="2"/><text x="${x}" y="${y + 3}" text-anchor="middle" font-size="9" font-weight="700" fill="#ffffff" font-family="Courier Prime, monospace">${ch}</text></g>`;
  const cottages = [[150, 330, 48, 36], [96, 420, 44, 34], [590, 110, 46, 36], [700, 150, 44, 34], [320, 180, 46, 34], [770, 400, 48, 36], [660, 500, 46, 34]].map(([x, y, w, h]) => bld(x, y, w, h, x + w / 2, y + h, "#d9c39a")).join("");
  const stalls = place.market ? [[548, 410], [584, 426], [562, 452], [616, 404]].map(([x, y]) => `<rect x="${x}" y="${y}" width="20" height="14" fill="#e6d7a8" stroke="#5b4a2f" stroke-width="1.5"/>`).join("") : "";
  const river = "M-10 560C120 520 180 610 300 590S520 540 640 590 800 650 870 600", street = "M196 700C232 600 276 540 350 472S520 372 620 312 790 172 880 84";
  return `<defs><pattern id="vg" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#b9c998" stroke-width="1"/></pattern></defs><rect width="860" height="680" fill="#cfdcab"/><rect width="860" height="680" fill="url(#vg)"/>
<g fill="#7f9a5c"><circle cx="70" cy="110" r="26"/><circle cx="112" cy="150" r="22"/><circle cx="48" cy="190" r="20"/><circle cx="792" cy="520" r="28"/><circle cx="826" cy="566" r="20"/></g>
<path d="${river}" fill="none" stroke="#7f9fc6" stroke-width="30"/><path d="${river}" fill="none" stroke="#a9c3e0" stroke-width="22"/>
<path d="${street}" fill="none" stroke="#8a6f45" stroke-width="40"/><path d="${street}" fill="none" stroke="#eadfc4" stroke-width="34"/>
<ellipse cx="590" cy="430" rx="78" ry="50" fill="#bcd08f" stroke="#8fa765" stroke-width="2" stroke-dasharray="5 4"/>${stalls}${cottages}
${place.inn ? bld(300, 302, 130, 74, 400, 376) : ""}${bld(216, 470, 74, 52, 290, 496)}${bld(470, 216, 96, 54, 518, 270)}${bld(690, 290, 52, 74, 690, 327)}
<rect x="483" y="350" width="6" height="22" fill="#5b4a2f"/><rect x="471" y="340" width="30" height="20" fill="#f3ead2" stroke="#5b4a2f" stroke-width="1.5"/>
${place.inn ? lab(365, 294, place.inn) : ""}${lab(253, 464, "Smith")}${lab(518, 210, "Stable")}${lab(716, 284, "Shrine")}${lab(590, 496, place.market ? "Market" : "The green")}${lab(486, 332, "Notice board", "middle", 11, 400)}${lab(846, 60, "The road out", "end")}${lab(232, 652, "The ford")}
${place.inn ? man(424, 392, "I", "The innkeeper") : ""}${place.market ? man(566, 418, "T", "A trader") + man(608, 440, "T", "A trader") : ""}${man(306, 514, "S", "The smith")}${man(762, 236, "W", "The watchman")}
<line x1="24" y1="662" x2="64" y2="662" stroke="#1f2b38" stroke-width="2"/><text x="70" y="666" font-family="Courier Prime, monospace" font-size="11" fill="#1f2b38">1\u2033 = 10 yards</text>`;
}

/** The doors on the map: a spot to click at each (or, for the referee looking in, only to read). */
export function villageDoorsHtml(place, on = null, live = false) {
  return villageSpots(place).map(([k, sp]) => {
    // The inn's front and sign stay clickable when a token stands by the door.
    const hit = k === "inn" ? { x: 370, y: 340, width: 140, height: 120 } : { x: sp.x, y: sp.y, width: sp.r * 2 };
    const height = hit.height ? `;height:${hit.height / 6.8}%` : "";
    const name = esc(villageSpotName(k, place));
    return `<${live ? 'button type="button"' : "span"} class="vg-door${k === "inn" ? " vg-inn-door" : ""}${on === k ? " on" : ""}" ${live ? `data-w-spot="${k}"` : ""} title="${name}: ${esc(sp.kind)}" aria-label="${name}" style="left:${hit.x / 8.6}%;top:${hit.y / 6.8}%;width:${hit.width / 8.6}%${height}"></${live ? "button" : "span"}>`;
  }).join("");
}

export function villageMapHtml(placeName, place, markers, counters, crumb, acting) {
  return `<div class="vgbox"><div class="w-map village"><svg viewBox="0 0 860 680" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(placeName)} from above">${villageSvg(place)}</svg>${markers}${counters}<div class="w-crumb">${crumb} \u00b7 1 inch is 10 yards${acting ? " \u00b7 click to walk \u00b7 a door opens its building" : ""}</div>${acting ? "" : `<button type="button" class="vg-leave" id="wLeaveScene" title="Back to the kingdom map">Leave ${esc(placeName)}</button>`}</div></div>`;
}

/** The tokens in a settlement: each where its player last put it (a fresh arrival stands by the inn). */
export function villageTokensHtml(env, here, c) {
  return here.map((x, i) => {
    const p = env.people?.[x.owner] ?? {}, at = x.spot ?? { x: VILLAGE_SPOTS.inn.x - 26 - i * 26, y: VILLAGE_SPOTS.inn.y + 44 + i * 12 }, can = env.may(x);
    return `<div class="w-me${x.id === c?.id ? " mine" : ""}${can ? " can" : ""}" data-w-tok="${esc(x.id)}" title="${esc(x.name)}${can ? ": click to act for him; drag to stand him somewhere" : ""}" style="left:${at.x / 8.6}%;top:${at.y / 6.8}%;background:${esc(p.color ?? "#2f5c8a")}"><span>${esc((x.name ?? "?").slice(0, 1))}</span><i>${esc(x.name ?? "")}</i></div>`;
  }).join("");
}

/** The card at a door (the mockup's): what the building is for, and the way in. */
export function doorCardHtml(k, place, placeName) {
  const sp = VILLAGE_SPOTS[k], says = { inn: "Rest, ask about rumours, look for hirelings and retainers, or use the strongbox.", market: "Stalls on the green: buy at Book I\u2019s prices, sell for half, and hand things to one another.", road: `Out of ${placeName}, onto the kingdom map.`, smith: "Not open yet: the smith comes with a later pass.", stable: "Not open yet: the stable comes with a later pass.", shrine: "Not open yet: the shrine comes with a later pass.", board: "Looking for help? Post hiring notices at the inn." }[k];
  return `<h3>${esc(villageSpotName(k, place))} <small>${esc(sp.kind)}</small></h3><div class="note">${esc(says)}</div><div class="row">${k === "road" ? `<button type="button" class="primary" id="vgRoad">Leave by the road</button>` : `<button type="button" class="primary" id="vgGoIn" data-k="${k}" ${sp.open ? "" : "disabled"}>Go in</button>`}</div>`;
}
/**
 * The inn's hiring box (v1.574.00; Book III, Men-at-Arms). The men in his service and their pay day; the men who
 * answered his last week of notices, to be hired; and the notices themselves: which types, and what he spends.
 */
function hireBoxHtml(env, c, place, placeName) {
  const v = env.view, busy = env.busy ? "disabled" : "", gp = c.coins?.gp ?? 0, day = env.dayOf(c);
  const offered = M.offeredAt(place), men = M.menOf(c.troops), count = M.countOf(c.troops);
  const serving = count ? `<div class="tr-cap">In his service · ${M.monthlyPay(c.troops)} gp a month · paid to day ${c.troops.paidTo}</div>`
    + Object.entries(men).map(([k, n]) => `<div class="tr-row"><span class="tr-n">${n} ${n === 1 ? M.TROOPS[k].one : M.TROOPS[k].name}</span><span class="tr-p">${M.TROOPS[k].pay} gp each</span><button type="button" data-ma-go="${k}" title="No pay is returned" ${busy}>Let one go</button></div>`).join("")
    + (day >= c.troops.paidTo ? `<div class="note ma-due">Their pay is due. It is taken from his gold when he next rests, posts notices or travels; if he cannot pay, they leave.</div>` : "") : "";
  const note = c.notice, live = note && note.place === placeName && day <= note.day + M.NOTICE.days ? Object.entries(note.found ?? {}).filter(([k, n]) => M.TROOPS[k] && n > 0) : [];
  const waiting = live.length ? `<div class="tr-cap">Answered his notices · they wait until day ${note.day + M.NOTICE.days}</div>`
    + live.map(([k, n]) => { const most = Math.min(n, M.ARMORER_CAP - count), want = Math.max(1, Math.min(most, Math.trunc(Number(v.hireN?.[k])) || most)), cost = M.hireCost(c.troops, k, want, day);
      return `<div class="tr-row"><span class="tr-n">${n} ${n === 1 ? M.TROOPS[k].one : M.TROOPS[k].name}</span><label for="maN-${k}" class="sr">How many ${M.TROOPS[k].name} to hire</label><input id="maN-${k}" data-ma-n="${k}" type="number" min="1" max="${Math.max(1, most)}" value="${want}"><button type="button" class="primary" data-ma-hire="${k}" title="${most < 1 ? `An Armorer is needed to keep more than ${M.ARMORER_CAP} fighters` : cost > gp ? `He has ${gp} gp` : `${M.TROOPS[k].pay} gp a month each`}" ${env.busy || most < 1 || cost > gp ? "disabled" : ""}>Hire for ${cost} gp</button></div>`; }).join("") : "";
  if (!offered.length) return `<div class="inn-box"><h4>Hire men-at-arms</h4>${serving}<div class="note">No men-at-arms are to be had in ${esc(placeName)}.</div></div>`;
  const spend = M.noticeSpend(v.noticeGp ?? M.NOTICE.min), picked = offered.filter((k) => !v.noticeSkip?.includes(k));
  const types = offered.map((k) => `<label class="ma-type"><input type="checkbox" data-ma-type="${k}" ${picked.includes(k) ? "checked" : ""}> ${M.TROOPS[k].name} <span class="tr-p">${M.TROOPS[k].pay} gp a month</span></label>`).join("");
  const spends = []; for (let g = M.NOTICE.min; g <= M.NOTICE.max; g += M.NOTICE.step) spends.push(`<option value="${g}" ${g === spend ? "selected" : ""}>${g} gp</option>`);
  const short = gp < spend, dice = M.FIND[place.kind]?.dice ?? 1;
  const post = `<div class="tr-cap">Post notices · a week, 100 to 600 gp (Book III)</div><div class="ma-types">${types}</div>
    <div class="inn-row"><label for="maGp">Spend</label><select id="maGp">${spends.join("")}</select><button type="button" id="maPost" ${env.busy || short || !picked.length ? "disabled" : ""}>Post notices for a week</button>${short ? `<span class="note">he has ${gp} gp</span>` : ""}</div>
    <div class="note">At ${spend} gp each type has ${M.findChance(place.kind, spend)} chances in 100 of answering, ${dice}d6 men if it does. The week passes at the inn and counts as rest; his day moves on to ${day + M.NOTICE.days}.</div>`;
  return `<div class="inn-box"><h4>Hire men-at-arms</h4>${serving}${waiting}${post}<div class="note">Hired men march with him and stand with the party in a fight, each a normal man: one hit die, fighting as a Man. They check morale by their type, and the dead come off the roll.</div></div>`;
}
/**
 * The inn's retainers box (v1.577.00; Book I, Non-Player Characters). Those in his service; the one who came forward,
 * with the offer to put to him; and the seeking: which class, and by which way of advertising.
 */
export function retainerBoxHtml(env, c, here, place, placeName) {
  const v = env.view, busy = env.busy ? "disabled" : "", gp = c.coins?.gp ?? 0, day = env.dayOf(c), label = (cls) => env.rs.CLASS_LABEL[cls] ?? cls;
  if (c.retainer) return `<div class="inn-box"><h4>Retainers</h4><div class="note">${esc(c.name)} is in ${esc(c.retainer.ofName || "another")}’s service (${esc(RT.TERMS[c.retainer.terms] ?? "wages only")}), and hires nobody himself.</div><div class="inn-row"><button type="button" data-rt-release="${esc(c.id)}" ${busy}>Release him</button><span class="note">He leaves the party and is the referee’s again.</span></div></div>`;
  const cha = c.abilities?.cha ?? 10, limit = RT.hirelingsFor(cha), kept = (c.hirelings ?? []).length, full = kept >= limit.max;
  const head = `<h4>Retainers <small>Charisma ${cha}: up to ${limit.max} · he has ${kept}</small></h4>`;
  const serving = (c.hirelings ?? []).length ? `<div class="tr-cap">In his service</div>` + c.hirelings.map((hl) => { const r = here.find((x) => x.id === hl.id);
    return `<div class="tr-row"><span class="tr-n">${esc(hl.name)}</span><span class="tr-p">${r ? `${esc(label(r.cls))} ${r.level ?? 1} · ${esc(RT.TERMS[r.retainer?.terms] ?? "")}` : "not here"}</span>${r ? `<button type="button" data-rt-release="${esc(hl.id)}" title="He leaves the party and is the referee’s again" ${busy}>Release</button>` : ""}</div>`; }).join("") : "";
  const kind = place.kind, ap = c.applicant, live = ap && ap.place === placeName && day <= ap.day + RT.SEEK_MAX_DAYS;
  const told = `<div class="note">One who enters service is a first-level character of his own, equipped from his own gold and moved by you. He earns a half share of experience.</div>`;
  if (live) {
    const least = Math.max(RT.MIN_OFFER, (ap.last ?? 0) + 1), offer = Math.max(least, Math.trunc(Number(v.offerGp)) || Math.max(RT.MIN_OFFER, (ap.last ?? 0) + 100)), terms = RT.TERMS[v.offerTerms] ? v.offerTerms : "wages";
    const plus = RT.offerBonus(offer), ch = limit.loyaltyBase, sign = (n) => `${n > 0 ? "+" : "−"}${Math.abs(n)}`;
    return `<div class="inn-box">${head}${serving}<div class="tr-cap">Came forward · waits until day ${ap.day + RT.SEEK_MAX_DAYS}</div>
      <div class="inn-row"><b>${esc(ap.name)}</b><span>a ${esc(label(ap.cls))} of the first level</span>${ap.last ? `<span class="note">uncertain at ${ap.last} gp: he wants more</span>` : ""}</div>
      <div class="note"><b>Minimum offer ${least} gp.</b> You have ${gp} gp. Payment is due only on acceptance.</div>
      <div class="inn-row"><label for="rtGp">Offer</label><input id="rtGp" type="number" min="${least}" step="50" value="${offer}"><span>gp, and</span><label for="rtTerms" class="sr">Terms</label><select id="rtTerms">${Object.entries(RT.TERMS).map(([k, t]) => `<option value="${k}" ${k === terms ? "selected" : ""}>${esc(t.replace("of treasure","of recovered coin"))}</option>`).join("")}</select>
        <label>Wage per 30 days (gp)<input type="number" id="rtRate" min="1" max="999" value="${v.offerRate??10}"></label>
        <button type="button" class="primary" id="rtOffer" ${env.busy || offer > gp || full ? "disabled" : ""}>Make the offer</button>${offer > gp ? `<span class="note">he has ${gp} gp</span>` : ""}</div>
      <div class="note">Two dice (Book I): 9 or better and he accepts, 6 to 8 he is uncertain and may be offered more, less and he is gone. On the dice: ${plus ? `+${plus} for this offer` : "nothing for an offer of the least"} (+1 for each 100 gp over ${RT.MIN_OFFER}, to +3)${ch ? `, ${sign(ch)} for Charisma` : ""}. The gold is paid only if he accepts.</div>${told}</div>`;
  }
  if (!RT.SEEK_CHANCE[kind]) return `<div class="inn-box">${head}${serving}<div class="note">Nobody is to be hired in ${esc(placeName)}.</div></div>`;
  const cls = RT.RETAINER_CLASSES.includes(v.seekCls) ? v.seekCls : "fighter", method = RT.SEEK[v.seekMethod] ? v.seekMethod : "notices", way = RT.SEEK[method];
  const days = way.daily ? Math.max(1, Math.min(RT.SEEK_MAX_DAYS, Math.trunc(Number(v.seekDays)) || 3)) : way.days, least = way.daily ? way.mult : way.cost;
  const ways = Object.entries(RT.SEEK).map(([k, w]) => `<option value="${k}" ${k === method ? "selected" : ""}>${esc(w.name)}: ${w.daily ? `1d6${w.mult > 1 ? ` × ${w.mult}` : ""} gp a day` : `${w.cost} gp, ${w.days} days`}</option>`).join("");
  const seekRow = full ? `<div class="note">He keeps as many as his Charisma allows.</div>` : `<div class="tr-cap">Seek one</div>
    <div class="note"><b>Minimum offer ${RT.MIN_OFFER} gp</b> if a retainer comes forward. Search costs are separate. The offer is paid only if accepted.
      ${gp < least + RT.MIN_OFFER ? `You have ${gp} gp, too little for both the search and the minimum offer.` : ""}</div>
    <div class="inn-row"><label for="rtCls">A</label><select id="rtCls">${RT.RETAINER_CLASSES.map((k) => `<option value="${k}" ${k === cls ? "selected" : ""}>${esc(label(k))}</option>`).join("")}</select><label for="rtMethod" class="sr">How</label><select id="rtMethod">${ways}</select>
      ${way.daily ? `<label for="rtDays">for up to</label><input id="rtDays" type="number" min="1" max="${RT.SEEK_MAX_DAYS}" value="${days}"><span>days</span>` : ""}<button type="button" id="rtSeek" ${env.busy || gp < least ? "disabled" : ""}>Seek</button>${gp < least ? `<span class="note">he has ${gp} gp</span>` : ""}</div>
    <div class="note">${way.daily ? `Each day there are ${RT.seekChance(kind, method)} chances in 100 that one comes forward; the search ends the day one does.` : `${RT.seekChance(kind, method)} chances in 100 that one comes forward in the week.`} The days pass at the inn and count as rest. Only men of the first level are to be hired (Book I).</div>`;
  return `<div class="inn-box">${head}${serving}${seekRow}${told}</div>`;
}
/**
 * The inn (approved mockup 25 Nov 2026, v1.573.00): one panel over the dimmed village. Rest, the talk of the taverns,
 * the strongbox the innkeeper keeps for him, and his heir. Hiring men-at-arms is drawn with Book III's prices and
 * comes with the next pass. env also gives heal(character, days) (hit points a rest of that many days regains) and dayOf(character).
 */
export function restEstimate(env,c,days) {
  const healed=Math.min(env.heal(c,days),Math.max(0,c.maxHp-c.hp));
  return c.name+" · Day "+env.dayOf(c)+" → "+(env.dayOf(c)+days)+" · "+c.hp+" → "+(c.hp+healed)+"/"+c.maxHp+" HP"+(healed?" · heals "+healed:"");
}
function serviceLink(env,place,key,label) {
  return env.player && place?.[key] ? `<button type="button" data-visit="${key}" ${env.busy?"disabled":""}>${label}</button>` : "";
}
export function innPanelHtml(env, c, here, place, placeName) {
  const v = env.view, busy = env.busy ? "disabled" : "", gp = c.coins?.gp ?? 0, mine = here.filter((x) => env.may(x));
  const who = mine.map((x) => `<button type="button" class="tr-who${x.id === c.id ? " on" : ""}" data-tr-who="${esc(x.id)}" ${x.id === c.id ? 'aria-pressed="true"' : ""}>${esc(x.name)}</button>`).join("");
  const nameOf = (key) => env.rs.EQUIPMENT_BY_KEY?.[key]?.name ?? env.rs.SHOP.find((x) => x.key === key)?.name ?? key;
  const members=env.travel?.members ?? [c];
  const party=mine.filter(x=>x.hp>0 && members.some(m=>m.id===x.id));
  const group=party.length>1 && !v.restSolo;
  const chosen=group?party:[c];
  const full=Math.max(1,...chosen.map(x=>2*(x.maxHp-x.hp)-(x.restThrough===env.dayOf(x)?(x.restDays??0)%2:0)));
  const days=Math.min(60,Math.max(1,Math.trunc(Number(v.restDays))||full||1));
  const rest=`<div class="inn-box"><h4>Rest</h4>
    <div class="note">Recover 1 HP every two consecutive days. Rest ends the expedition for everyone listed and may trigger wages.</div>
    ${party.length>1?`<label><input type="checkbox" id="innParty" ${group?"checked":""} ${busy}> Rest party (${party.length}) · uncheck for ${esc(c.name)} only</label>`:""}
    ${members.length>party.length?'<div class="note">Only living party members you control in this town can rest here.</div>':""}
    ${full>60?'<div class="note">Full recovery needs another stay after 60 days.</div>':""}
    <div class="inn-row"><label for="innDays">Days</label><input id="innDays" required type="number" min="1" max="60" value="${days}">
    <button type="button" data-rest-days="1">1 day</button>
    ${full>1 && full<=60?`<button type="button" data-rest-days="${full}">Full HP · ${full} days</button>`:""}</div>
    <div class="inn-row"><div id="restEstimate" role="status">${chosen.map(x=>`<div data-rest-id="${esc(x.id)}">${esc(restEstimate(env,x,days))}</div>`).join("")}</div>
    <button type="button" class="primary" id="wRest" ${busy}>${group?"Rest party":"Rest "+esc(c.name)}</button></div></div>`;
  const rumours = `<div class="inn-box"><h4>Rumours</h4><div class="note">The rounds of the taverns: 10 to 60 gp and 1 to 10 gp more, for one rumour. One that names a place marks it on the map.</div>
    <div class="inn-row"><button type="button" id="wRumour" ${env.busy || gp < 11 ? "disabled" : ""}>Buy a round</button>${gp < 11 ? `<span class="note">not enough gold for a round</span>` : ""}</div></div>`;
  const hire = hireBoxHtml(env, c, place, placeName);
  const box = c.strongbox?.[placeName] ?? { gp: 0, items: [] };
  const inBox = (box.gp ? `<div class="tr-row"><span class="tr-n">${box.gp} gp</span><label for="sbOutGp" class="sr">Gold to take out</label><input id="sbOutGp" type="number" min="1" max="${box.gp}" value="${box.gp}"><button type="button" id="sbOut" ${busy}>Take out</button></div>` : "")
    + (box.items ?? []).map((it, i) => `<div class="tr-row"><span class="tr-n">${esc(nameOf(it.key))}${it.units != null ? ` (${it.units} left)` : ""}${it.qty > 1 ? ` \u00d7${it.qty}` : ""}</span><button type="button" data-sb-out="${i}" ${busy}>Take out</button></div>`).join("");
  const carried = (gp ? `<div class="tr-row"><span class="tr-n">${gp} gp</span><label for="sbInGp" class="sr">Gold to put in</label><input id="sbInGp" type="number" min="1" max="${gp}" value="${gp}"><button type="button" id="sbIn" ${busy}>Put in</button></div>` : "")
    + (c.items ?? []).map((it, i) => `<div class="tr-row"><span class="tr-n">${esc(nameOf(it.key))}${it.units != null ? ` (${it.units} left)` : ""}${it.qty > 1 ? ` \u00d7${it.qty}` : ""}</span><button type="button" data-sb-in="${i}" ${busy}>Put in</button></div>`).join("");
  const h = c.heir, heir = v.heirEdit
    ? `<div class="inn-heir"><label for="heirName">Heir\u2019s name</label><input id="heirName" type="text" maxlength="40" value="${esc(h?.name ?? "")}"><label for="heirRel">who he is to ${esc(c.name)}</label><input id="heirRel" type="text" maxlength="40" placeholder="his brother" value="${esc(h?.relation ?? "")}"><button type="button" class="primary" id="heirSave" ${busy}>Save</button><button type="button" id="heirCancel">Cancel</button></div>`
    : `<div class="inn-heir"><div class="inn-heirsays">${h ? `<b>Heir: ${esc(h.name)}, ${esc(h.relation)}.</b> <span class="note">If ${esc(c.name)} dies, ${esc(h.name)} inherits his estate less 10% and starts at first level. What ${esc(c.name)} carried stays with his body.</span>` : `<b>No heir named.</b> <span class="note">A named relative inherits the estate less 10% and starts at first level. With no heir, what is left here is lost.</span>`}</div><button type="button" id="heirEdit" ${busy}>${h ? "Change heir" : "Name an heir"}</button></div>`;
  const strong = `<div class="inn-box"><h4>Strongbox <small>kept by the innkeeper</small></h4><div class="sb-cols"><div class="sb-col"><div class="tr-cap">In the strongbox</div>${inBox || `<div class="note">Nothing.</div>`}</div><div class="sb-col"><div class="tr-cap">${esc(c.name)} carries</div>${carried || `<div class="note">Nothing.</div>`}</div></div>${heir}</div>`;
  return `<div class="tr-veil"></div><section class="tr-panel inn-panel" aria-label="${esc(place.inn ?? "The inn")}">
    <div class="tr-head"><h3>${esc(place.inn ?? "The inn")} <small>the inn \u00b7 ${esc(placeName)}</small></h3><div class="tr-whos">${who}</div><span class="tr-purse">${gp} gp</span>${serviceLink(env,place,"market","Market")}<button type="button" class="primary" id="wLeave">Done</button></div>
    ${!c.retainer && env.may(c)?`<div class="inn-row"><button type="button" class="primary" id="innRecruit" ${busy}>Recruit adventurers</button><span>Available this week · Offers from ${RT.MIN_OFFER} gp</span></div>`:""}
    <div class="inn-grid">${rest}${rumours}</div><div class="inn-grid">${hire}${retainerBoxHtml(env, c, here, place, placeName)}</div><div class="inn-grid">${strong}</div></section>`;
}
/**
 * The market (approved mockup 25 Nov 2026): one panel over the dimmed village. What the market sells at Book I's prices,
 * what the character carries (the gear at half price; anything may be handed to a character standing with him), gold
 * given the same way, and the names across the top to open another of the player's packs.
 */
export function tradePanelHtml(env, c, here, placeName) {
  const v = env.view, busy = env.busy ? "disabled" : "", sh = env.rs.sheetFor(c), gp = c.coins?.gp ?? 0;
  const mine = here.filter((x) => env.may(x)), others = here.filter((x) => x.id !== c.id);
  const to = others.find((x) => x.id === v.giveTo) ?? others[0] ?? null;
  const who = mine.map((x) => `<button type="button" class="tr-who${x.id === c.id ? " on" : ""}" data-tr-who="${esc(x.id)}" ${x.id === c.id ? 'aria-pressed="true"' : ""}>${esc(x.name)}</button>`).join("");
  const sells = env.rs.SHOP.map((e) => { const why = env.rs.buyProblem(c, e.key, { town: true }) ?? ""; return `<div class="tr-row${why ? " no" : ""}" title="${esc(why)}"><span class="tr-n">${esc(e.name)}</span><span class="tr-p">${e.cost} gp</span><button type="button" data-w-buy="${e.key}" ${why || env.busy ? "disabled" : ""}>Buy</button></div>`; }).join("");
  const giveTip = to ? `Hand it to ${to.name}` : "Nobody else is here to take it";
  const has = (c.items ?? []).map((it, i) => { const e = env.rs.EQUIPMENT_BY_KEY?.[it.key] ?? env.rs.SHOP.find((x) => x.key === it.key); if (!e) return ""; return `<div class="tr-row"><span class="tr-n">${esc(e.name)}${it.units != null ? ` (${it.units} left)` : ""}${it.qty > 1 ? ` \u00d7${it.qty}` : ""}</span><span class="tr-p">sells for ${env.rs.salePrice(it)} gp</span><button type="button" data-w-sell="${i}" ${busy}>Sell</button><button type="button" data-tr-give="${i}" title="${esc(giveTip)}" ${to ? busy : "disabled"}>Give</button></div>`; }).join("");
  const valuables=(c.valuables ?? []).filter(i=>i.kind==="gem" || i.kind==="jewelry").map(i=>
    `<div class="tr-row"><span class="tr-n">${esc(i.name)}</span><button type="button" data-sell-valuable="${esc(i.id)}" ${busy}>Sell · ${i.valueGp} gp</button></div>`).join("");
  const give = `<div class="tr-give"><label for="trGp">Give coins</label><input id="trGp" type="number" min="1" max="${gp}" value="${Math.min(10, Math.max(1, gp))}" ${to && gp > 0 ? "" : "disabled"}><span>gp to</span><label for="trTo" class="sr">Give to</label><select id="trTo" ${to ? "" : "disabled"}>${others.map((x) => `<option value="${esc(x.id)}" ${x.id === to?.id ? "selected" : ""}>${esc(x.name)}</option>`).join("") || "<option>nobody here</option>"}</select><button type="button" id="trGive" ${to && gp > 0 ? busy : "disabled"}>Give</button></div>`;
  return `<div class="tr-veil"></div><section class="tr-panel" aria-label="The market">
    <div class="tr-head"><h3>The market <small>${esc(placeName)}</small></h3><div class="tr-whos">${who}</div><span class="tr-purse">${gp} gp \u00b7 load ${sh.load} \u00b7 move ${sh.move}\u2033</span>${serviceLink(env,env.place,"inn","Inn")}<button type="button" class="primary" id="wLeave">Done</button></div>
    <div class="tr-cols"><div class="tr-col"><div class="tr-cap">The market sells \u00b7 at Book I\u2019s prices</div><div class="tr-list">${sells}</div></div>
      <div class="tr-col"><div class="tr-cap">${esc(c.name)} carries \u00b7 gear at half price</div><div class="tr-list">${valuables}${has || (valuables ? "" : `<div class="note">Nothing.</div>`)}</div>${give}</div></div>
    <div class="note">Gems and jewellery sell at full value. Proceeds too heavy to carry go to the local inn strongbox. Magic items are neither bought nor sold.</div></section>`;
}

// Read the same marching roster as the town dock. Missing sheets are unknown,
// never evidence that another player is out of supplies.
export function readiness(group,travel,rs) {
  let torches=0,oil=0,rations=0,soldiers=0,unknown=0;
  const warnings=[];
  if(travel?.overloaded) warnings.push(travel.overloaded+" is overloaded. Reduce the load before marching.");
  if(travel?.mustRest) warnings.push("Rest is due before marching. Visit the inn.");
  const rows=group.map(m=>{
    const notes=[];
    if(m.hp<m.maxHp) notes.push("wounded");
    const hidden=m.summaryOnly || !Array.isArray(m.items) || !m.abilities || !rs;
    let pace=null;
    if(hidden) unknown++;
    else {
      const sheet=rs.sheetFor(m);
      pace=sheet.move;
      const count=(key,size=1)=>m.items.reduce((n,i)=>n+(i.key===key?i.qty*(i.units??size):0),0);
      const fuel=count("oil"), flames=count("torches",6);
      torches+=flames;
      if(count("lantern")) oil+=fuel;
      else if(fuel) notes.push("oil needs a lantern in this pack");
      rations+=count("rations")+count("ironration");
      soldiers+=M.countOf(m.troops??{});
      if(!pace && !travel?.overloaded) notes.push("overloaded");
      if(sheet.slots[0] && !sheet.remembered.length) notes.push(m.spellsSpent?"rest to prepare spells":"prepare spells");
      if(!sheet.weapon && !sheet.missile) notes.push("no weapon readied");
      if(sheet.missile && !sheet.arrows) notes.push("check ammunition");
    }
    if(notes.length) warnings.push(m.name+" · "+notes.join(", "));
    return {id:m.id,name:m.name,hidden,pace,hp:m.hp,maxHp:m.maxHp};
  });
  if(!unknown && !torches && !oil) warnings.push("No usable light. Buy torches or pack a lantern and oil together.");
  if(!unknown && rations<group.length) warnings.push("Less than a week of rations per character. Check the market.");
  if(unknown) warnings.push("Some packs are private. Confirm supplies with their owners.");
  if(group.length===1 && !soldiers) warnings.push("Travelling alone. Assemble a company or recruit at the inn.");
  return {rows,torches,oil,rations,soldiers,unknown,warnings};
}

export function preparationHtml(report,travel,place,name,mayOpen,services="") {
  const {rows,warnings,torches,oil,rations,soldiers,unknown}=report;
  const leader=rows.find(m=>m.id===travel?.id);
  return `<section id="expeditionPrep">${services}
    <strong>${esc(name)} · ${rows.length} in formation · ${soldiers}${unknown?"+":""} soldiers</strong>
    <div>${leader?esc(leader.name)+" leads · ":""}${travel?.abreast??3} abreast</div>
    ${rows.map((m,i)=>`<div class="prep-row"><span>${i+1}. ${esc(m.name)} · ${m.hp==null?"HP unknown":esc(m.hp)+"/"+esc(m.maxHp)+" HP"} · ${m.hidden?"Private pack":esc(m.pace)+"″"}</span>
      ${!m.hidden && mayOpen(m.id)?`<button data-prep-sheet="${esc(m.id)}">Sheet</button>`:""}</div>`).join("")}
    <strong>${unknown?"Visible supplies":"Company supplies"}</strong>
    <div>${torches} torches · ${oil} usable oil · ${6*torches+24*oil} turns of light · ${rations} weeks of rations</div>
    ${warnings.length?`<ul>${warnings.map(w=>`<li>${esc(w)}</li>`).join("")}</ul>`:"<b>Preparation checks passed</b>"}
    <div class="prep-actions"><button data-prep="company">My company</button>${place.inn?'<button data-prep="inn">Inn</button>':""}${place.market?'<button data-prep="market">Market</button>':""}</div>
    <div>${travel?.walks?(name==="Langstead"?"For Fosscraig, follow the northeast track. ":"")+"On the map, select a highlighted hex to preview travel. Camp when movement runs out.":"Follow the leader automatically. Use the town controls to stay or travel alone."}</div>
    ${travel?.walks?'<button class="done" data-prep="road">Leave for the wilderness</button>':""}
  </section>`;
}

/** The dock under the village (the mockup's): the company by rank, the hint, and the road out. */
export function villageDockHtml(env, c, g, placeName) {
  const multi = g.length > 1, free = !env.busy && !env.view.at;
  const badge=m=>multi?((m.id===(env.travel?.id??c.party??c.id)?" · leads":"")+(m.id===c.id?" · Playing":"")):"";
  const chip = (m) => {
    const p = env.people?.[m.owner] ?? {}, pct = m.maxHp ? Math.max(0, Math.min(100, Math.round(((m.hp ?? 0) / m.maxHp) * 100))) : 0, tone = pct <= 34 ? "bad" : pct <= 67 ? "hurt" : "";
    if (m.summaryOnly) return `<div class="ps-ch"><div class="n"><span class="dot" style="background:${esc(p.color ?? "#888")}"></span>${esc(m.name)} <small>${esc(env.clsAbbr(m))} ${m.level ?? 1}${badge(m)}</small></div></div>`;
    const draggable = multi && free && env.travel?.walks && env.may(m) && g.filter(env.may).length > 1;
    return `<div class="ps-ch${m.id === c.id ? " on" : ""}" data-mo="${esc(m.id)}" ${draggable ? `draggable="true" tabindex="0" aria-label="${esc(m.name)}: drag, or press the left and right arrows, to change his place in the marching order"` : ""} data-ps-open="${esc(m.id)}" title="${esc(m.name)}: open the sheet">${draggable ? env.grip : ""}<div class="mo-b"><div class="n"><span class="dot" style="background:${esc(p.color ?? "#888")}"></span>${esc(m.name)} <small>${esc(env.clsAbbr(m))} ${m.level ?? 1}${badge(m)}</small></div>${m.maxHp ? `<div class="bar"><i class="${tone}" style="width:${pct}%"></i></div>` : ""}<div class="s"><span>${m.maxHp ? `hp ${m.hp}/${m.maxHp}` : ""}</span><span>${M.countOf(m.troops) ? `<span title="${esc(M.describe(m.troops))}">${M.countOf(m.troops)} men \u00b7 </span>` : ""}${m.coins?.gp ?? 0} gp</span></div></div></div>`;
  };
  const names = ["Front rank", "Second rank", "Third rank", "Fourth rank", "Fifth rank"], ranks = []; g.forEach((m, i) => (ranks[Math.floor(i / (env.travel?.abreast??g.find(m=>m.id===c.party)?.abreast??c.abreast??3))] ??= []).push(m));
  const chips = multi ? ranks.map((row, r) => `<div class="mo-rank"><div class="mo-h">${names[r] ?? `Rank ${r + 1}`}</div><div class="mo-row">${row.map(chip).join("")}</div></div>`).join("") : g.map(chip).join("");
  const note = multi ? "Click to walk; the party follows its leader. Party members are listed below the map." : "Click to walk. He is alone: parties are made in the Actors tab, by dragging one character onto another.";
  const fosscraigLead = placeName === "Langstead" && !c.expedition
    ? "<b>Fosscraig</b> · Leave by the road, then follow the track east to the ruin on the wilderness map.<br>"
    : "";
  if (env.player || env.travel?.walks) {
    const guide=townGuide(env,c,!!fosscraigLead);
    const checks=readiness(g,env.travel,env.rs);
    const visits = ["inn", "market"].filter(k => env.place?.[k]).map(k =>
      `<button type="button" data-visit="${k}" class="${guide.primary===k?"done":""}">${k === "inn" ? "Inn" : "Market"}</button>`).join("");
    const leader=env.travel?.members.find(m=>m.id===env.travel.id);
    const follows=leader && !env.travel.walks;
    return `<div class="ps-strip dv-dock vg-dock">${chips}${env.view.at ? "" :
      `<span class="dv-note">${actionGuide("town",guide,placeName+" · Day "+env.dayOf(c))}</span>
      ${free ? `<span class="dv-acts action-options" role="group" aria-label="Town actions"><button type="button" id="prepareTrip">Headquarters${checks.warnings.length?" · "+checks.warnings.length+" to review":""}</button>${visits}${follows?'<button type="button" id="wStay">Stay in town</button>':""}<button type="button" class="${guide.primary==="leave"?"done":""}" id="wLeaveScene">${follows?"Leave party and travel alone":env.travel?.members.length>1?"Travel with party":"Leave by the road"}</button></span>` : ""}`}</div>`;
  }
  return `<div class="ps-strip dv-dock vg-dock">${chips}<span class="dv-note">${fosscraigLead}${note}</span><span class="dv-acts"><button type="button" id="wLeaveScene" title="Out of ${esc(placeName)}, onto the kingdom map" ${env.busy ? "disabled" : ""}>Leave by the road</button></span></div>`;
}

/** The styles of the trade panel, the doors and the dock (the page adds them to its own). */
export const VILLAGE_CSS = `
#dlgWin:has(#expeditionPrep){width:min(460px,calc(100vw - 20px));max-height:calc(100dvh - 30px);z-index:65}
#expeditionPrep{display:grid;grid-template-columns:minmax(0,1fr);gap:9px;overflow-wrap:anywhere;line-height:1.3}
#expeditionPrep .prep-row,#expeditionPrep .prep-actions{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
#expeditionPrep .prep-row{border-bottom:1px solid #acb4ba;padding-bottom:4px}
#expeditionPrep ul{margin:0;padding:8px 8px 8px 25px;border-left:3px solid #bc852c;background:#bc852c15}
#expeditionPrep details{border:1px solid #acb4ba;border-radius:6px;padding:8px}
#expeditionPrep summary{cursor:pointer;font-weight:bold;padding:5px}
#expeditionPrep label{display:flex;gap:6px;align-items:center;min-height:36px}
#expeditionPrep input[type=checkbox]{width:18px;height:18px;flex:none}
#expeditionPrep select,#hqDays{min-width:0;max-width:75%;padding:6px}
#expeditionPrep button{min-height:40px}
#expeditionPrep .prep-actions button{flex:1}

/* the inn's panel (approved mockup 25 Nov 2026) */
.lobbystage .inn-grid { display: flex; flex-wrap: wrap; gap: 12px; }
.lobbystage .inn-box { flex: 1 1 300px; min-width: 0; border: 1px solid #b7c7d2; border-radius: 6px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; }
.lobbystage .inn-box h4 { margin: 0; font-size: 1.02rem; display: flex; align-items: baseline; gap: 8px; }
.lobbystage .inn-box h4 small { font-family: var(--type); font-size: .7rem; font-weight: 400; color: var(--pencil); }
.lobbystage .inn-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: .85rem; }
.lobbystage .inn-panel input { width: 64px; font: inherit; font-size: .9rem; padding: 5px 8px; border: 1px solid #b7c7d2; border-radius: 6px; }
.lobbystage .inn-panel input[type="text"] { width: 130px; }
.lobbystage .inn-panel button:not(.tr-who) { font: inherit; font-size: .82rem; font-weight: 600; min-height: 32px; padding: 3px 12px; border: 1px solid #b7c7d2; border-radius: 6px; cursor: pointer; }
.lobbystage .inn-panel button:disabled { opacity: .45; cursor: default; }
.lobbystage .sb-cols { display: flex; flex-wrap: wrap; gap: 14px; }
.lobbystage .sb-col { flex: 1 1 150px; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.lobbystage .ma-types { display: flex; flex-wrap: wrap; gap: 4px 16px; font-size: .88rem; }
.lobbystage .ma-type { display: inline-flex; align-items: center; gap: 6px; min-height: 28px; cursor: pointer; }
.lobbystage .inn-panel .ma-type input { width: auto; padding: 0; }
.lobbystage .inn-panel select { font: inherit; font-size: .9rem; padding: 5px 8px; border: 1px solid #b7c7d2; border-radius: 6px; }
.lobbystage .inn-box .tr-cap { margin-top: 2px; }
.lobbystage .ma-due { color: #8a2c1c; }
.lobbystage .inn-heir { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding-top: 8px; border-top: 1px solid #b7c7d2; font-size: .85rem; }
.lobbystage .inn-heir .inn-heirsays { flex: 1 1 200px; }
/* the market's trade panel (approved mockup 25 Nov 2026) */
.lobbystage .tr-veil { position: absolute; inset: 0; background: rgba(31,43,56,.45); z-index: 3; }
.lobbystage .tr-panel { position: absolute; left: 5%; right: 5%; top: 50px; max-height: calc(100% - 150px); box-sizing: border-box; z-index: 4; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; padding: 16px 18px; background: var(--card); border: 1px solid var(--ink); border-radius: 8px; box-shadow: 0 6px 24px rgba(0,0,0,.4); }
.lobbystage .tr-head { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.lobbystage .tr-head h3 { margin: 0; font-size: 1.1rem; display: flex; align-items: baseline; gap: 8px; }
.lobbystage .tr-head h3 small { font-family: var(--type); font-size: .7rem; font-weight: 400; color: var(--pencil); }
.lobbystage .tr-whos { display: flex; flex-wrap: wrap; gap: 6px; flex: 1 1 auto; }
.lobbystage .tr-who { font: inherit; font-size: .82rem; padding: 4px 12px; min-height: 30px; border: 1px solid #b7c7d2; border-radius: 999px; cursor: pointer; }
.lobbystage .tr-who.on { background: var(--ink) !important; color: var(--card) !important; border-color: var(--ink); font-weight: 700; }
.lobbystage .tr-purse { font-family: var(--type); font-size: .82rem; white-space: nowrap; }
.lobbystage .tr-cols { display: flex; flex-wrap: wrap; gap: 20px; }
.lobbystage .tr-col { flex: 1 1 280px; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.lobbystage .tr-cap { font-family: var(--type); font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--pencil); }
.lobbystage .tr-list { overflow-y: auto; max-height: min(46vh, 380px); }
.lobbystage .tr-row { display: flex; align-items: center; gap: 10px; padding: 5px 0; border-bottom: 1px solid #e3eaef; }
.lobbystage .tr-row:last-child { border-bottom: 0; }
.lobbystage .tr-row .tr-n { flex: 1 1 auto; font-size: .9rem; min-width: 0; }
.lobbystage .tr-row .tr-p { font-family: var(--type); font-size: .75rem; color: var(--pencil); white-space: nowrap; }
.lobbystage .tr-row.no .tr-n { color: var(--pencil); }
.lobbystage .tr-row button, .lobbystage .tr-give button, .lobbystage .tr-head button.primary { font: inherit; font-size: .82rem; font-weight: 600; min-height: 32px; padding: 3px 12px; border: 1px solid #b7c7d2; border-radius: 6px; cursor: pointer; }
.lobbystage .tr-row button:disabled, .lobbystage .tr-give button:disabled { opacity: .45; cursor: default; }
.lobbystage .tr-give { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding-top: 8px; border-top: 1px solid #b7c7d2; font-size: .85rem; }
.lobbystage .tr-give input { width: 64px; font: inherit; font-size: .9rem; padding: 5px 8px; border: 1px solid #b7c7d2; border-radius: 6px; }
.lobbystage .tr-give select { font: inherit; font-size: .9rem; padding: 5px 8px; border: 1px solid #b7c7d2; border-radius: 6px; }
.lobbystage .tr-panel .sr { position: absolute; left: -9999px; }
.lobbystage .vgscene:has(.vg-dock) .vgbox { bottom: 112px; }
.lobbystage .vg-dock { background: var(--card); }
.lobbystage .vg-dock .ps-ch[draggable] { flex-direction: row; align-items: center; gap: 8px; cursor: grab; }
/* a door on the village map: a spot to click, ringed when the company stands at it */
.lobbystage .vg-door { position: absolute; transform: translate(-50%, -50%); aspect-ratio: 1; padding: 0; border: 2px dashed transparent; border-radius: 50%; background: transparent !important; z-index: 2; cursor: pointer; }
.lobbystage .vg-door.vg-inn-door { border-radius: 6px; }
.lobbystage button.vg-door:hover, .lobbystage button.vg-door:focus-visible { border-color: #b3362b; background: rgba(245,215,138,.35) !important; outline: none; }
.lobbystage .vg-door.on { border-color: #b3362b; border-style: solid; background: rgba(245,215,138,.45) !important; }
.lobbystage .hexscene .w-card.vg-doorcard { width: min(290px, calc(100% - 24px)); }
.lobbystage .w-map.village { cursor: pointer; }
.lobbystage .w-me[data-w-tok] i { display: none; } .lobbystage .w-me[data-w-tok]:hover i, .lobbystage .w-me[data-w-tok].mine i { display: block; }
`;

// The board never includes loyalty, other players' offers or private applicants.
export function recruitmentHtml(board,rs){
  const {candidates,gold,kept,limit}=board;
  const cards=candidates.map(c=>{
    const blocked=c.declined?"Declined your offer":kept>=limit?"Charisma limit reached":gold<c.minimum?`Need ${c.minimum-gold} more gp`:"";
    const kit=c.kit.map(k=>rs.SHOP.find(item=>item.key===k)?.name??k).join(", ");
    return `<article class="recruit">
      <strong>${esc(c.name)}</strong> · ${esc(rs.CLASS_LABEL[c.cls]??c.cls)} 1
      <div>${c.hp} HP · AC ${c.ac} · Move ${c.move}″</div>
      <p>${esc(c.history)}</p><div>Gear · ${esc(kit)}</div>
      <b>Minimum offer ${c.minimum} gp</b>
      ${c.last?`<div>Uncertain at ${c.last} gp. Offer more to try again.</div>`:""}
      ${blocked?`<div class="note">${blocked}</div>`:`<form data-recruit="${esc(c.id)}">
        <label>Gold pieces<input name="gp" type="number" min="${c.minimum}" max="${gold}" value="${c.minimum}" required></label>
        <label>Wage per 30 days (gp)<input type="number" name="rate" min="1" max="999" value="10" required></label>
        <label>Terms<select name="terms">${Object.entries(RT.TERMS).map(([k,v])=>`<option value="${k}">${esc(v.replace("of treasure","of recovered coin"))}</option>`).join("")}</select></label>
        <button type="submit" class="primary">Make offer to ${esc(c.name)}</button></form>`}
    </article>`;
  }).join("");
  return `<div id="recruitBoard">
    <div role="status" id="recruitResult"></div>
    <b>${esc(board.hirer)} · ${gold} gp · ${kept}/${limit} retainers</b>
    <div>${esc(board.place)} · Campaign week ${board.week} · Through day ${board.through}</div>
    <p>These adventurers are available to everyone. Browsing costs no time or gold. Pay the signing offer only on acceptance. Settle wages in My company.</p>
    <details><summary>How offers work</summary>Roll 2d6 with Charisma and +1 per 100 gp above the minimum of ${RT.MIN_OFFER} gp (up to +3). A total of 9 or more succeeds. On 6–8, you may raise your offer. Below 6, this adventurer declines your service for the week.</details>
    <button id="refreshRecruits" type="button">Refresh availability</button>
    ${cards||"<p>No candidates left this week. Use Seek at the inn to search for a specific class.</p>"}
  </div>`;
}

export function headquarters(env,people,place,message){
  const rest=place.inn?`<details data-hq><summary>Rest &amp; heal · ${esc(place.inn)}</summary>
    <p>1 HP per two consecutive days. Rest restores spent spells and ends the current expedition for those selected.</p>
    <label>Days <input type="number" min="1" max="60" value="2" id="hqDays"></label>
    <button id="hqFull">Until healed</button>
    ${people.map((m,i)=>`<label><input type="checkbox" checked data-rest-member="${i}"> <span></span></label>`).join("")}
    <button id="hqRest" class="done">Rest selected</button></details>`:"";
  const market=place.market?`<details data-hq><summary>Resupply · Market</summary>
    <label>Buyer <select id="hqBuyer">${people.map((m,i)=>`<option value="${i}">${esc(m.name)} · ${m.coins?.gp??0} gp</option>`).join("")}</select></label>
    ${env.rs.supplies.map(e=>`<label><input type="checkbox" data-supply="${e.key}"> ${esc(e.name)} · ${e.cost} gp</label>`).join("")}
    <p id="hqQuote" role="status"></p><button class="done" id="hqBuy">Buy supplies</button></details>`:"";
  return `<div class="prep-actions"><strong role="status">${esc(message)}</strong><button data-prep="close">Close</button></div>`+
    (people.length?rest+market:"");
}

export function bindHeadquarters(root,env,people,submit){
  const find=s=>root.querySelector(s), days=find("#hqDays"), buyer=find("#hqBuyer");
  const boxes=[...root.querySelectorAll("[data-rest-member]")];
  const selected=()=>people.filter((_,i)=>boxes[i]?.checked);
  const keys=()=>[...root.querySelectorAll("[data-supply]:checked")].map(b=>b.dataset.supply);
  function preview(){
    if(days){
      const n=days.valueAsNumber, valid=days.checkValidity() && Number.isInteger(n);
      boxes.forEach((box,i)=>{
        const m=people[i], pay=valid && m.troops && M.settlePay(m.troops,m.coins?.gp??0,env.dayOf(m)+n);
        box.nextElementSibling.textContent=valid?restEstimate(env,m,n)+(m.spellsSpent?" · spells restored":"")+
          (pay?.left?" · unpaid troops will leave":pay?.paid?" · wages "+pay.paid+" gp":""):m.name;
      });
      find("#hqRest").disabled=!valid||!selected().length;
      find("#hqFull").disabled=!selected().length;
    }
    if(buyer){
      const q=env.rs.resupply(people[buyer.value],keys());
      find("#hqBuy").disabled=!q.ok;
      find("#hqQuote").textContent=q.ok?q.cost+" gp · "+q.ch.coins.gp+" gp left · move "+q.move+"″":q.error;
    }
  }
  root.addEventListener("input",preview);
  if(days){
    find("#hqFull").onclick=()=>{
      let n=1;
      while(n<60 && selected().some(c=>env.heal(c,n)<c.maxHp-c.hp))n++;
      days.value=n;preview();
    };
    find("#hqRest").onclick=()=>submit("companyRest",selected(),{ids:selected().map(c=>c.id),days:days.valueAsNumber});
  }
  if(buyer)find("#hqBuy").onclick=()=>submit("resupply",[people[buyer.value]],{id:people[buyer.value].id,keys:keys()});
  preview();
}
