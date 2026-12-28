import {esc} from "./ui-text.mjs?v=1.1038.51.1";
// Presentation only. The world service validates every action.
export function roadBlocked(p) {
  if (p.encounter) return "Resolve the encounter before travelling.";
  if (!p.walks) return (p.members.find(m=>m.id===p.id) ?? p.members[0]).name + " leads. You follow automatically.";
  if (p.overloaded) return p.overloaded + " is overloaded. Lighten the load to march.";
  if (!p.spent && p.mustRest) return "Rest a day before marching.";
  if (!p.left) return p.spent ? "No movement remaining. Make camp to end the day." : "Rest a day before marching.";
  return "";
}
export function roadControls(p, destination, sealed, busy) {
  const idle = {enter:false,camp:false};
  const block=roadBlocked(p);
  if (busy || p.encounter || !p.walks) return {...idle,hint:busy?"Updating the party…":block};
  const outside=destination?.kind==="dungeon" && !!p.outsideDungeon;
  const enter=!!destination && !(p.overloaded && destination.kind==="dungeon");
  const primaryCamp=!!block && !p.overloaded && destination?.kind!=="village";
  return {
    enter, camp:true, outside, primaryCamp, canTravel:!block,
    // Overload can hide unspent movement. Keep the review in that case.
    campNow:p.spent>0 && p.left===0 && !p.overloaded,
    travelDay:!p.spent && !block ? p.day+1 : p.day,
    primaryEnter:enter && !outside && !primaryCamp && !p.overloaded,
    campLabel:p.spent ? (primaryCamp?"Make camp and end the day":"Make camp") : "Rest a day",
    hint:(sealed?"Dungeon closed. ":"") + (block || "Choose a destination or select a mapped hex. Highlighted hexes are within reach."),
    risk:p.spent?"1 encounter check":"Up to 2 encounter checks",
  };
}

export function delveHint(p, fallback) {
  if (!p || p.meeting || !p.walks || p.restDue || !p.feet || p.left < 10) return fallback;
  if (p.stock)
    return p.spent ? "End this turn before loading treasure." : "Open Room treasure to choose a load.";
  if (p.doors?.length) {
    const cost = p.quarter ?? Math.max(10, Math.ceil(p.feet / 4));
    return p.left < cost
      ? "End the turn before trying the door."
      : "Choose a door for actions · " + cost + " ft per attempt.";
  }
  if(p.stairs==="down" && p.nextLevel)return "Stairs down to Level "+p.nextLevel+" · 10 ft for the party.";
  if(p.stairs==="up" && p.level>1)return "Stairs up to Level "+(p.level-1)+" · 10 ft for the party.";
  if (p.stairs === "up") return "Open Stairs up to leave, or choose a gold square to explore.";
  return p.spent
    ? "Choose another gold square or end the turn for a wandering check."
    : "Choose a gold square to preview a walk. Search and rest each take a turn.";
}

// Shared live instruction. Button handlers and authority stay with the scene.
export function actionGuide(scene, cue, title="") {
  return `<span class="action-guide" data-action-scene="${esc(scene)}" data-mode="${esc(cue.mode)}" role="status" aria-atomic="true">${title?`<b>${esc(title)}</b>`:""}<span>${esc(cue.hint)}</span></span>`;
}

function cue(mode,hint,primary=null) { return {mode,hint,primary}; }
const updating=()=>cue("busy","Updating the party…");

export function townGuide({busy,travel,place},c,firstVisit) {
  if(busy) return updating();
  if(travel && !travel.walks) {
    const leader=travel.members.find(m=>m.id===travel.id) ?? travel.members[0];
    return cue("wait",leader.name+" leads. Follow automatically, or leave the party to stay or travel alone.");
  }
  if(travel?.overloaded) return cue("blocked",travel.overloaded+" is overloaded. Reduce the load before marching.",place?.market?"market":null);
  if(place?.inn && (travel?.mustRest || c.hp<c.maxHp))
    return cue("rest",travel?.mustRest?"Rest at the inn before marching.":"Visit the inn to recover HP.","inn");
  return cue("act",firstVisit?"Take the road northeast to Fosscraig.":"Choose a building or take the road.","leave");
}

export function journeyGuide(p,controls,{gear,town,noRoute,busy}) {
  if(busy) return updating();
  if(!controls.camp) return cue("wait",controls.hint);
  if(p.overloaded) return cue("blocked",controls.hint,gear?"gear":controls.enter?"enter":null);
  if(controls.primaryEnter) return cue("act",controls.canTravel?"Enter here or select another highlighted hex.":"Enter here or "+controls.campLabel.toLowerCase()+".","enter");
  if(controls.primaryCamp || noRoute) return cue("rest",noRoute?"No route within reach. "+controls.campLabel+" before travelling.":controls.hint,"camp");
  return cue("act",town?"Preview the route to "+town+" or select a mapped hex to plan a route.":controls.hint,town?"town":null);
}

export function dungeonGuide(p,busy,fallback) {
  if(busy) return updating();
  if(!p || p.meeting || !p.walks) return cue("wait",fallback);
  if(p.dark && !p.restDue) {
    if(p.stairs==="up" && (p.level===1 || p.left>=10))
      return cue("act",p.level===1?"Use Supplies to light the way or open Stairs up to climb out.":"Ascend in darkness or open Supplies for light.");
    if(p.stairs==="down")return cue("blocked","Light a torch or lantern in Supplies before descending.");
    return cue("blocked",p.left<20?"Dark · End the turn or light a torch.":"Dark · Use Supplies for light or follow mapped paths at half speed.",p.left<20?"end":null);
  }
  if(p.restDue) return cue("rest",fallback,p.spent?"end":"rest");
  if(!p.feet) return cue("blocked",fallback);
  if(p.left<10 && p.stairs==="up" && p.level===1)return cue("act","Climb out or end the turn to continue exploring.","end");
  const hint=delveHint(p,fallback);
  const doorCost=p.quarter ?? Math.max(10,Math.ceil(p.feet/4));
  const end=p.left<10 || (p.stock ? p.spent : p.doors?.length && p.left<doorCost);
  if(!end && !p.stock && !p.stairs && p.doors?.length===1)
    return cue("act",p.doors[0].listened?"Already listened this turn. Force the door or move away.":"Listen first or force the door. Each attempt costs "+doorCost+" ft.");
  return cue("act",hint,end?"end":null);
}

export function encounterGuide(e,leader,walks,busy,mayRun=true) {
  if(busy) return updating();
  if(!walks) return cue("wait",(leader || "The party leader")+" chooses the response. You follow automatically.");
  if(!mayRun) return cue("blocked","Surprised at close range. Stand and fight.");
  if(e.terms) return cue("act","Review the price of passage, flee or fight.");
  return cue("act",e.parleyed || e.canTalk===false?"Choose whether to flee or fight.":"Flee, hail them or stand and fight.");
}

export function combatGuide({pending,warn,automatic,select,actor,orders,moved,hint}) {
  if(pending) return cue("busy","Wait for the battlefield to update.");
  if(warn) return cue("blocked","Review this order below before committing.");
  if(automatic) return cue("wait","Review automatic play in Auto.");
  if(!actor) return cue("wait",hint);
  if(select) return cue("act","Select "+actor.name+(orders?" to give orders.":" to move."));
  return cue("act",orders?hint:moved?"Finish movement to lock in this position.":"Drag to move or hold position.");
}
