// Book III, Random Actions by Monsters. Price is a Westmark ruling.
// Keep the original dice. A bribe can add at most two points to reach 9.
export function passageTerms(enc, leader, issued=enc.terms?.issued) {
  const reaction = enc.reaction;
  if (enc.choice || enc.fid || !enc.parleyed || reaction?.result !== "uncertain" ||
      ![7,8].includes(reaction.total) || !Number.isSafeInteger(enc.number) || enc.number < 1) return null;
  const bonus = 9 - reaction.total;
  return { issued, payer: leader.id, gp: 10 * enc.number * bonus, bonus };
}

export function negotiate(enc, leader, offer) {
  const terms = passageTerms(enc, leader);
  if (!terms || !offer || terms.issued == null || terms.issued !== offer.issued || terms.payer !== offer.payer || terms.gp !== offer.gp ||
      terms.bonus !== offer.bonus || enc.terms?.payer !== terms.payer || enc.terms?.gp !== terms.gp)
    return { error: "The terms have changed. Review the encounter." };
  const balance = leader.coins?.gp ?? 0;
  if (balance < terms.gp) return { error: leader.name + " needs " + terms.gp + " gp for passage." };
  const reaction = {...enc.reaction, original:enc.reaction.total, total:9, result:"positive", bribe:terms};
  const text = leader.name+" pays "+terms.gp+" gp for passage past the "+enc.kind+
    ". Reaction "+reaction.original+" + "+terms.bonus+" = 9. They let the party pass.";
  return {text, patch: member => ({
    ...(member.id === leader.id ? {coins:{...leader.coins,gp:balance-terms.gp}} : {}),
    encounter:null, lastEncounter:{...enc, choice:"parley", outcome:"friendly", reaction}
  })};
}

// Outdoor surprise names the side with the advantage. Underground it
// names the surprised side. Normalize those conventions in one place.
export function disposition(enc, intelligence) {
  const below = !!enc.underground;
  return { intelligence, surprisedParty:enc.surprise === (below?"party":"monsters"),
    monsterSurprised:enc.surprise === (below?"monsters":"party"),
    distanceFeet:below ? enc.feet ?? 60 : (enc.yards ?? 100)*3 };
}

// Compare distances over the same elapsed time. Only roll for obstacles
// reached before contact or before the party exceeds Book III's sight limit.
export function chase(route, start, enc, rate, D, U, level, d6) {
  const lines=[];
  const speed=enc.monsterMove ?? 12;
  const initial=enc.feet ?? 60;
  let previous=start, heading=null, distance=initial, shaken=false;
  let steps=0, stairChecked=false;
  // A party can break sight at the landing even on its first turn below.
  // Success ends the chase here. The normal stair action handles the climb.
  function stairs(cell) {
    if (!rate || distance<=0 || distance>U.PURSUIT_SIGHT_FEET || D.stairsAt(level,cell.x,cell.y)?.dir!=="up") return;
    const roll=d6();
    stairChecked=true;
    shaken=!U.pursuitContinues(roll,{past:"stairs"});
    lines.push("Stairs · d6 "+roll+(shaken?" · pursuit ends. Choose whether to climb.":" · the pursuers block the escape."));
  }
  if (!route.length) stairs(start);
  for (const cell of route) {
    if (distance>U.PURSUIT_SIGHT_FEET || !rate) break;
    steps++;
    distance=initial+steps*D.SQUARE_FEET*(rate-speed)/rate;
    if (distance<=0 || distance>U.PURSUIT_SIGHT_FEET) break;
    const next=D.sideOf(previous,cell);
    const terrain=D.cellAt(level,cell.x,cell.y);
    const checks=[];
    if(heading && heading!==next) checks.push("corner");
    if(D.DOOR.has(terrain)) checks.push("door");
    if(terrain===D.SECRET) checks.push("secret");
    for(const past of checks) {
      const roll=d6();
      shaken=!U.pursuitContinues(roll,{past});
      lines.push("Past a "+(past==="secret"?"secret door":past)+": "+roll+
        (shaken?", they give up.":", they keep on."));
      if(shaken)break;
    }
    if(!shaken) stairs(cell);
    if(shaken)break;
    heading=next;
    previous=cell;
  }
  const lost=distance>U.PURSUIT_SIGHT_FEET;
  if(lost)lines.push("The gap opens beyond "+U.PURSUIT_SIGHT_FEET+" feet.");
  else if(!shaken && !stairChecked)lines.push(distance<=0?"The pursuers close the gap.":"No more known trail within this flight. The pursuers are still in sight.");
  // Once pursuit breaks, finish the declared flight along the known trail.
  const caught=!lost && !shaken;
  const path=caught?route.slice(0,steps):route;
  return {caught,lines,route:path,end:path.at(-1)??start};
}
