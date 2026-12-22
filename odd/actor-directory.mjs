// The archive is a view of existing character records. Never classify a draft by HP.
export function living(c) {
  return c.status === "ready" && c.doing !== "dead" && (c.hp ?? 1) > 0;
}
export function fallen(c) {
  return c.status !== "draft" && (c.doing === "dead" || (c.status === "ready" && c.hp <= 0 && c.hp != null));
}
export function memorial(c) {
  const battle = c.lastBattle?.dead ? c.lastBattle : null;
  const day = c.death?.day ?? battle?.day;
  const event = c.diedIn || battle?.title;
  const place = c.death?.where;
  const pack = ["items","haul","valuables"].some(key => c[key]?.length) ||
    ["gp","sp","cp"].some(key => c.coins?.[key] > 0);
  return {
    line: [day && "Day "+day, event, place && !event?.includes(place) && place,
      c.death?.turn && "Turn "+c.death.turn].filter(Boolean).join(" · ") || "Fallen",
    pack, heir: !!c.heir?.name && !c.inheritedBy
  };
}
export function newestFirst(a,b) {
  const day = c => c.death?.day ?? (c.lastBattle?.dead ? c.lastBattle.day : 0) ?? 0;
  return day(b)-day(a) || (b.death?.at ?? 0)-(a.death?.at ?? 0) ||
    (a.name ?? "").localeCompare(b.name ?? "");
}
export function mapRecovery(mine,uid) {
  if (mine.some(living) || !mine.some(c=>c.owner===uid && fallen(c))) return "";
  return mine.some(c=>c.status==="draft") ? "Continue creation" : "Choose replacement";
}
