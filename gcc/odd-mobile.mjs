// Keep the campaign page's tab handler in charge of active panels and links.
import {esc} from "./odd-roster.mjs?v=1.1038.32.1";

const primary=[["overview","Overview","house"],["party","Characters","shield"],["sessions","Journal","book-open"]];
export const mobileSection=key=>primary.some(([k])=>key===k)?key:"more";

export function mobileNavigation(main,tabs,active,game,icon){
  const nav=document.createElement("nav"),sheet=document.createElement("dialog");
  nav.className="om-nav";
  nav.setAttribute("aria-label","Campaign navigation");
  nav.innerHTML=primary.map(([key,label,symbol])=>`<button data-nav="${key}">${icon(symbol)}${label}</button>`).join("")+
    '<button data-nav="more" aria-haspopup="dialog" aria-controls="om-menu"><span aria-hidden="true">•••</span>More</button>';
  sheet.id="om-menu";
  sheet.setAttribute("aria-labelledby","om-title");
  tabs.after(nav,sheet);
  function mark(key){
    active=key;
    nav.querySelectorAll("button").forEach(b=>{
      if(b.dataset.nav===mobileSection(key))b.setAttribute("aria-current","page");
      else b.removeAttribute("aria-current");
    });
  }
  mark(active);
  function open(){
    // Read the live labels so role changes and roster counts are reflected.
    const choices=[...tabs.querySelectorAll("[data-tab]")].map(tab=>{
      const key=tab.dataset.tab;
      return `<button data-nav="${esc(key)}" ${key===active?'aria-current="page"':""}>${esc(tab.textContent.trim())}</button>`;
    }).join("");
    const banner=[...main.querySelectorAll(".camp-banner-controls button")].map(b=>
      `<button data-banner="${esc(b.id)}">${esc(b.textContent)} banner</button>`).join("");
    sheet.innerHTML=`<header><b id="om-title">Campaign menu</b><button autofocus data-close>Close</button></header>
      <a class="oc-btn" href="${esc(game)}">Enter World</a>
      <div class="om-links">${choices}<a href="index.html">Dashboard</a></div>
      ${banner?`<div class="om-links om-banner">${banner}</div>`:""}`;
    sheet.showModal();
    sheet.scrollTop=0;
  }
  nav.onclick=sheet.onclick=e=>{
    const b=e.target.closest("button");
    if(!b){
      if(e.target===sheet){
        const r=sheet.getBoundingClientRect();
        if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)sheet.close();
      }
      return;
    }
    if(b.dataset.nav==="more")return open();
    if(sheet.open)sheet.close();
    if(b.dataset.banner)return document.getElementById(b.dataset.banner)?.click();
    if(b.dataset.nav)tabs.querySelector('[data-tab="'+b.dataset.nav+'"]')?.click();
  };
  tabs.addEventListener("click",e=>{
    const key=e.target.closest("[data-tab]")?.dataset.tab;
    if(!key)return;
    mark(key);
    if(!nav.offsetWidth)return;
    // Let the existing campaign listener finish switching the panel.
    queueMicrotask(()=>{
      const panel=main.querySelector(".tab-panel.active");
      if(!panel)return;
      panel.tabIndex=-1;
      panel.focus({preventScroll:true});
      panel.scrollIntoView({block:"start"});
    });
  });
}
