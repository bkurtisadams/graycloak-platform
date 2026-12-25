// Presentation only. The world service validates every action.
export function roadBlocked(p) {
  if (p.encounter) return "Resolve the encounter before travelling.";
  if (!p.walks) return p.members[0].name + " leads. You follow automatically.";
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
    hint:(sealed?"Dungeon closed. ":"") + (block || "Select a highlighted hex to preview a route."),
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
  if (p.stairs === "up") return "Open Stairs up to leave, or choose a gold square to explore.";
  return p.spent
    ? "Choose another gold square or end the turn for a wandering check."
    : "Choose a gold square to preview a walk. Search and rest each take a turn.";
}
