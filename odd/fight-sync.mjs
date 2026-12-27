// A command belongs to the board that produced it. Only a matching pair of
// server snapshots may advance that board. A callable reply is not a view.
const rejected = (code, error) => ({ok:false, code, error});
export function fightChannel({listen, submit, paint, status, schedule=setTimeout, cancel=clearTimeout}) {
  let epoch=0, closed=false, header, view, displayed=0, floor=0, busy=false;
  let stop, retry, watchdog, wait, attempts=0, lastStatus, paintedEpoch=-1;
  const paired = () => !closed && header && view && header.rev===view.rev && view.rev>=floor;
  const ready = () => !!paired() && displayed===view.rev && paintedEpoch===epoch && !busy;
  function report(reason) {
    const next = reason || (ready() ? "ready" : busy ? "saving" : "syncing");
    if (next!==lastStatus) { lastStatus=next; status(next); }
  }
  function reset() {
    ++epoch;
    cancel(retry); cancel(watchdog);
    stop?.(); stop=null;
    header=view=null;
    busy=false;
    wait?.(); wait=null;
  }
  function fail(error) {
    if (closed) return;
    reset();
    report("disconnected");
    if (!["permission-denied","unauthenticated","not-found"].includes(error?.code))
      retry=schedule(start, Math.min(30000,1000*2**Math.min(attempts++,5)));
  }
  function arm() {
    cancel(watchdog);
    watchdog=schedule(()=>fail(),15000);
  }
  function receive(kind, data) {
    if (!data) {
      if (kind==="header") header=null; else view=null;
      report("offline");
      return;
    }
    if (!Number.isInteger(data.rev) || data.rev<floor) return;
    floor=data.rev;
    if (kind==="header") header=data; else view=data;
    if (!paired()) { report(); arm(); return; }
    attempts=0;
    cancel(watchdog);
    if (displayed!==view.rev || paintedEpoch!==epoch || kind==="header") {
      // Install both halves synchronously. Automations run only after paint.
      paint(header,structuredClone(view));
      displayed=view.rev;
      paintedEpoch=epoch;
    }
    wait?.(); wait=null;
    report();
  }
  function start() {
    if (closed) return;
    reset();
    const id=epoch, active=()=>!closed && epoch===id;
    report(); arm();
    const unsubscribe=listen((kind,data)=>{ if(active()) receive(kind,data); },
      error=>{ if(active()) fail(error); },active);
    if(active()) stop=unsubscribe; else unsubscribe();
  }
  async function send(action,rules) {
    if (closed) return rejected("closed","The fight has closed.");
    if (!ready()) return rejected("syncing","Wait for the current battlefield before acting.");
    const id=epoch, rev=displayed;
    busy=true; report();
    let result;
    try { result=await submit({rev,action,rules}); }
    catch (e) { result=rejected("unavailable",e.message); }
    // Campaign listeners may close this fight before its settlement reply arrives.
    const ending=action.type==="settle"||action.type==="cancel";
    if (id!==epoch && closed && ending && result.ok) return result;
    if (id!==epoch) return rejected("closed","The connection changed. Check the latest board before continuing.");
    if (Number.isInteger(result.rev)) floor=Math.max(floor,result.rev);
    if (!result.ok && /(^|\/)(internal|unavailable|deadline-exceeded|cancelled|unknown|error)$/.test(result.code)) {
      // The server may already have committed. Never replay an uncertain action.
      fail();
      return result;
    }
    if (result.ok && !ending && !paired()) {
      arm();
      await new Promise(resolve=>{wait=resolve;});
    }
    if (id!==epoch) return rejected("closed","Connection changed. Check the latest board.");
    busy=false;
    if (!paired()) arm();
    report();
    return result;
  }
  return {start, send, ready, get rev(){return displayed;},
    offline(){if(!closed){reset();report("offline");}},
    close(){closed=true;reset();report("closed");}};
}
