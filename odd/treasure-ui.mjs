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
    <label>Carrier <select name="carrier">
      ${carriers.length>1 ? '<option value="">Split across party</option>' : ""}
      ${carriers.map(c=>`<option value="${esc(c.id)}">${esc(c.name)} · ${3000-c.load} free</option>`).join("")}
    </select></label>
    <output aria-live="polite"></output>
    <div class="note">One full turn, including a wandering check. XP on exit. ${reason}</div>
    <button type="submit" class="primary" ${busy || reason ? "disabled" : ""}>Take selected</button>
  </form>`;
}

export function bindCache(el,pt,take) {
  const form=el.querySelector(".dv-stock");
  if (!form || !pt?.stock) return;
  const {stock,carriers}=pt, button=form.querySelector("button"), locked=button.disabled;
  const update=()=>{
    const data=new FormData(form), gp=Number(data.get("gp")), sp=Number(data.get("sp"));
    const items=data.getAll("items").map(Number), carrier=data.get("carrier");
    const chosen=items.map(i=>stock.items[i]);
    const capacity=carriers.filter(c=>!carrier || c.id===carrier).reduce((n,c)=>n+3000-c.load,0);
    const weight=gp+sp+chosen.reduce((n,i)=>n+i.weight,0);
    const value=gp+sp/10+chosen.reduce((n,i)=>n+(i.valueGp??0),0);
    const heavy=weight>capacity;
    form.querySelector("output").textContent=heavy ? `Over capacity by ${weight-capacity}` :
      `${weight} / ${capacity} free · ${Math.round(value*10)/10} gp value`;
    button.disabled=locked || heavy || (!items.length && !gp && !sp) || !form.checkValidity();
    return {id:pt.id,room:stock.room,revision:stock.revision,items,carrier,gp,sp};
  };
  form.addEventListener("input",update);
  form.addEventListener("submit",e=>{e.preventDefault();const data=update();if (!button.disabled) take(data);});
  update();
}
