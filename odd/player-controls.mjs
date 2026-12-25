// Presentation only. Permissions and costs still come from the world service.
export function roadControls(p, destination, sealed, busy) {
  const idle = { enter: false, camp: false };
  if (busy) return { ...idle, hint: "Updating the party…" };
  if (p.encounter) return { ...idle, hint: "Resolve the encounter before travelling." };
  if (!p.walks) return { ...idle, hint: p.members[0].name + " leads. You follow automatically." };
  const enter = !!destination && !(p.overloaded && destination.kind === "dungeon");
  const rest = !p.spent && p.mustRest;
  const hint = p.overloaded
    ? p.overloaded + " is overloaded. Lighten the load to march."
    : rest
      ? "Rest a day before marching."
      : !p.left
        ? "March complete. Camp to end the day."
        : "Choose a lit hex to preview a route.";
  return {
    enter,
    camp: true,
    primaryCamp: !enter && !!(rest || !p.left),
    hint: (sealed ? "Dungeon closed. " : "") + hint,
    risk: p.spent ? "1 encounter check" : "2 encounter checks",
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
