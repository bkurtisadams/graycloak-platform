// Render just what the server disclosed for this party and room.
const esc = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
export function cacheHtml(pt, busy) {
  const {stock,carriers} = pt;
  if (!stock) return "";
  const coins = ["gp","sp"].filter(k=>stock.coins[k]).map(k=>
    `<label>${stock.coins[k]} ${k} <input type="number" name="${k}" value="${stock.coins[k]}" step="1" min="0" max="${stock.coins[k]}" required></label>`).join("");
  const items = stock.items.map((it,i)=>
    `<label><span><input type="checkbox" name="items" value="${i}" checked> ${esc(it.name)}</span> <small>${it.weight} wt</small></label>`).join("");
  const reason = pt.restDue ? "Rest first." : pt.spent ? "End this turn first." : "";
  return `<form class="dv-act dv-stock">
    <h4>Room treasure</h4><div class="note">Set the amounts to carry. The rest stays here.</div>
    ${coins}${items}
    <div><button type="button" data-fit>Fit coins</button>
      <button type="button" data-all>All</button>
      <button type="button" data-clear>Clear</button></div>
    <label>Carrier <select name="carrier">
      ${carriers.length>1 ? '<option value="">Split across party</option>' : ""}
      ${carriers.map(c=>`<option value="${esc(c.id)}">${esc(c.name)} · ${3000-c.load} free</option>`).join("")}
    </select></label>
    <output aria-live="polite"></output>
    <div class="note">One full turn, including a wandering check. XP on exit. ${reason}</div>
    <button type="submit" class="primary" ${busy || reason ? "disabled" : ""}>Take selected</button>
  </form>`;
}

// Match recovery.pack's largest-first placement. Only coins can be split.
export function packingPreview(carriers,carrier,items,coins) {
  const free=carriers.filter(c=>!carrier || c.id===carrier).map(c=>3000-c.load);
  for (const item of [...items].sort((a,b)=>b.weight-a.weight)) {
    const room=Math.max(...free);
    if (room<item.weight) return {blocked:item.name};
    free[free.indexOf(room)]-=item.weight;
  }
  const room=free.reduce((n,x)=>n+Math.max(0,x),0);
  const gp=Math.min(room,coins.gp??0), sp=Math.min(room-gp,coins.sp??0);
  return {room,gp,sp};
}

export function bindCache(el,pt,take,ui={}) {
  const form=el.querySelector(".dv-stock");
  if (!form || !pt?.stock) return;
  const {stock,carriers}=pt, button=form.querySelector("[type=submit]"), locked=button.disabled;
  const panel=form.closest("details"), fit=form.querySelector("[data-fit]");
  const key=JSON.stringify([ui.view?.lid,pt.id,stock.room,stock.revision,carriers.map(c=>c.id)]);
  const setCoins=coins=>{
    for (const k of ["gp","sp"]) if (form.elements[k]) form.elements[k].value=coins[k]??0;
  };
  const setItems=selected=>{
    for (const input of form.querySelectorAll("[name=items]")) input.checked=selected.includes(Number(input.value));
  };
  if (ui.cacheDraft?.key===key) {
    const d=ui.cacheDraft;
    setCoins(d);setItems(d.items);form.elements.carrier.value=d.carrier;
    if (panel) panel.open=d.open;
  }
  const update=()=>{
    const data=new FormData(form), gp=Number(data.get("gp")), sp=Number(data.get("sp"));
    const items=data.getAll("items").map(Number), carrier=data.get("carrier");
    const chosen=items.map(i=>stock.items[i]);
    const best=packingPreview(carriers,carrier,chosen,stock.coins);
    const value=gp+sp/10+chosen.reduce((n,i)=>n+(i.valueGp??0),0);
    const left=best.room-gp-sp;
    fit.disabled=!!best.blocked || (!stock.coins.gp && !stock.coins.sp);
    fit.onclick=()=>{setCoins(best);update();};
    form.querySelector("output").textContent=best.blocked ? 'No carrier has room for '+best.blocked :
      left<0 ? 'Over capacity by '+(-left)+' · Fit coins takes gold first' :
      Math.round(value*10)/10+' gp value · '+left+' wt free after loading';
    button.disabled=locked || !!best.blocked || left<0 || (!items.length && !gp && !sp) || !form.checkValidity();
    const request={id:pt.id,room:stock.room,revision:stock.revision,items,carrier,gp,sp};
    ui.cacheDraft={...request,key,open:panel?.open};
    return request;
  };
  if (panel) panel.ontoggle=()=>{if (panel.isConnected) update();};
  form.querySelector("[data-clear]").onclick=()=>{setCoins({});setItems([]);update();};
  form.querySelector("[data-all]").onclick=()=>{form.reset();update();};
  form.addEventListener("input",update);
  form.addEventListener("submit",e=>{e.preventDefault();const data=update();if (!button.disabled) take(data);});
  update();
}
