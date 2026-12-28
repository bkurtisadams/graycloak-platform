// A run belongs to one fight and the figures controlled when it started.
// Never predict the result of an order. Replan from each confirmed view.
// Keep inspection and manual targeting intact on unrelated roster updates.
export function handoffId({owed,selected,changed,completed,aiming}) {
  if (!owed.length || aiming || (!changed && !completed)) return null;
  return owed.includes(selected) ? selected : owed[0];
}

export function beginRun(fid, round, ids, mode, step) {
  return {fid, round, step, last:round+(mode==="out"?4:0), mode,
    ids:new Set(ids), sent:new Set(), busy:false};
}

export function runBoundary(run,{fid,round,ids,solo,aftermath,step}) {
  if(fid!==run.fid || round<run.round) return "Battle changed. Review the board.";
  if(aftermath) return "Choose how to handle the remaining enemies.";
  if(ids.length!==run.ids.size || ids.some(id=>!run.ids.has(id))) return "Your active party changed. Review the board.";
  if(run.mode==="out" && !solo) return "Another controller joined the fight.";
  if(run.mode==="phase" && (step!==run.step || round!==run.round)) return "Phase complete.";
  if(round>run.last) return run.mode==="out"?"Five rounds complete. Review the fight.":"Round complete.";
  return "";
}

export function nextCommand({round,step,ids,election,close=[],targets=[],risk=""},sent){
  if(risk) return {pause:risk};
  if(!ids.length && !election) return {wait:true};
  // A single server action per pass lets Stop interrupt a multi-figure phase.
  const action=election ?? targets[0] ?? close[0] ?? {type:"ready",ids};
  const key=[round,step,action.type,action.id??ids.join(",")].join(":");
  if(sent.has(key)) return {pause:"No progress on the last order. Review the board."};
  return {key,action};
}

export async function sendOnce(run,command,send){
  if(run.busy || !command.action || run.sent.has(command.key))return;
  run.busy=true;
  run.sent.add(command.key);
  try { return await send(command.action); }
  finally { run.busy=false; }
}
