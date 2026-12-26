// These controls only change the viewport. Never proxy a gameplay command.
export const compactQuery="(max-width:700px), (max-width:1000px) and (max-height:500px) and (pointer:coarse)";

export function cameraSubject(figures,selected,actor) {
  return figures.find(f=>f.id===selected) ?? figures.find(f=>f.id===actor) ??
    figures.find(f=>f.mine) ?? figures[0];
}

export function battleDrawer(bar,button) {
  let last, expanded=true;
  const paint=()=>{
    bar.classList.toggle("phone-folded",!expanded);
    button.setAttribute("aria-expanded",String(expanded));
    button.textContent=expanded?"Hide ▾":"Actions ▴";
    button.setAttribute("aria-label",expanded?"Hide actions":"Show actions");
  };
  button.onclick=()=>{expanded=!expanded;paint();};
  bar.addEventListener("keydown",e=>{
    if(e.key!=="Escape" || button.hidden || e.target.closest("input,select,textarea,dialog"))return;
    e.stopPropagation();
    expanded=false;paint();button.focus();
  });
  return ({key,available,moving})=>{
    button.hidden=!available;
    if(!available){bar.classList.remove("phone-folded");last=null;return;}
    if(key!==last){expanded=!moving;last=key;bar.scrollTop=0;}
    paint();
  };
}

// Keep the handle outside the scrolling contents, including on a short screen.
// Keep a fold through passive roster updates. A new decision gets a fresh dock.
const mapState=new WeakMap();
export function mapDrawer(root,selector,label,owner,decision) {
  const dock=root.querySelector(selector);
  if(!dock)return;
  const key=JSON.stringify([label,...decision]);
  const saved=mapState.get(owner);
  dock.classList.toggle("phone-folded",saved?.key===key && saved.folded);
  const button=document.createElement("button");
  dock.id="mapActionPanel";
  button.type="button";
  button.className="map-drawer-toggle";
  button.setAttribute("aria-controls",dock.id);
  const paint=()=>{
    const folded=dock.classList.contains("phone-folded");
    button.setAttribute("aria-expanded",String(!folded));
    button.textContent=folded?"Show "+label+" ▴":"More map ▾";
  };
  button.onclick=()=>{
    const folded=dock.classList.toggle("phone-folded");
    mapState.set(owner,{key,folded});
    paint();
  };
  paint();
  dock.before(button);
}
