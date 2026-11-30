export function renderTokenMenu(host, actor, event, actions) {
    if (!host) return;
    const heading=document.createElement('strong'); heading.textContent=actor.name;
    const button=(label,fn,enabled=true)=>{const b=document.createElement('button'); b.type='button'; b.textContent=label; b.disabled=!enabled; b.onclick=()=>{host.hidden=true;fn();}; return b;};
    host.replaceChildren(heading,button('Select',actions.select),button('Target',actions.target,actions.canTarget),button(actions.laboratory?'Character sheet / edit HP, fatigue, weapon':'Character sheet',actions.inspect,actions.canInspect));
    if(actions.talk)host.append(button('Talk',actions.talk,actions.canTalk));
    if(actions.engage)host.append(button('Initiate encounter',actions.engage,actions.canEngage));
    host.hidden=false;
    host.style.left=`${Math.max(0,Math.min(event.clientX??0,(globalThis.innerWidth??1024)-(host.offsetWidth??240)))}px`;
    host.style.top=`${Math.max(0,Math.min(event.clientY??0,(globalThis.innerHeight??768)-(host.offsetHeight??150)))}px`;
}
