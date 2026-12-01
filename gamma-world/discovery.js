// Scene-authored exploration policies. Printed radiation matrix is reused, not replaced.
import {characterHazard,receiveDamage} from '../packages/gamma-world-rules/index.js';
const key=p=>`${p.x},${p.y}`;
const dist=(s,a,b)=>Math.hypot(a.x-b.x,a.y-b.y)*(s.cellMeters??3);
const has=(c,id)=>c?.mutations?.includes(id);
export const discoveryState=(e,s)=>e?.discoveries?.[s.id]??{};
const save=(e,s,d)=>({...e,discoveries:{...e.discoveries,[s.id]:d}});
export function sightCells(e,s,c){
    if(!e||!s.exploration)return null;
    const range=has(c,'physical-20')?3000:has(c,'physical-47')?15:30;
    const result=new Set();
    const clear=p=>{
        const a=e.position, dx=p.x-a.x,dy=p.y-a.y,n=Math.max(Math.abs(dx),Math.abs(dy))*2;
        let previous=a;
        for(let i=1;i<=n;i++){
            const q={x:Math.round(a.x+dx*i/n),y:Math.round(a.y+dy*i/n)};
            if(q.x!==previous.x&&q.y!==previous.y&&s.blocked.has(`${q.x},${previous.y}`)&&s.blocked.has(`${previous.x},${q.y}`))return false;
            if(key(q)!==key(p)&&s.blocked.has(key(q)))return false;
            previous=q;
        }
        return true;
    };
    for(let y=0;y<s.rows;y++)for(let x=0;x<s.cols;x++){const p={x,y};if(dist(s,e.position,p)<=range&&clear(p))result.add(key(p));}
    return result;
}
export function rememberSight(e,s,c){const visible=sightCells(e,s,c);if(!visible)return e;const d=discoveryState(e,s),seen=[...new Set([...(d.seen??[]),...visible])];return save(e,s,{...d,seen});}
export function knownCells(e,s,c){const visible=sightCells(e,s,c);return visible?new Set([...(discoveryState(e,s).seen??[]),...visible]):null;}
export const isRevealed=(e,s,o)=>!o.hidden||(discoveryState(e,s).found??[]).includes(o.id);
export function searchArea(e,s,c){
    if(e.encounter||e.pendingEncounter||c.hp<=0)throw Error('Cannot search now');
    if(!s.exploration)throw Error('No local search here');
    const d=discoveryState(e,s),found=new Set(d.found??[]),news=[],visible=sightCells(e,s,c);
    for(const o of [...(s.objects??[]),...(s.exploration.hazards??[])]){
        if(!o.hidden||found.has(o.id)||!visible.has(key(o)))continue;
        const range=has(c,'physical-19')?6:3;
        if(dist(s,e.position,o)>range)continue;
        found.add(o.id);news.push(o.notice??`Discovered ${o.name}.`);
    }
    return {entry:save(e,s,{...d,found:[...found]}),news:news.length?news:['Nothing new found nearby.']};
}
export function senseHints(e,s,c,actors){
    if(!s.exploration)return [];
    const visible=sightCells(e,s,c), unseen=actors.filter(a=>a.hp>0&&!a.fled&&!a.ally&&!visible.has(key(a))&&dist(s,e.position,a)<=60);
    const out=[];
    if(has(c,'physical-14')&&unseen.length)out.push('Heightened Hearing: movement beyond your sight.');
    if(has(c,'physical-16')&&unseen.some(a=>a.species!=='robot'&&a.species!=='plant'))out.push('Heightened Smell: a living creature is nearby.');
    return out;
}
export const radiationAt=(s,p)=>(s.exploration?.hazards??[]).filter(h=>h.kind==='radiation'&&(h.cells??[h]).some(q=>key(q)===key(p)));
export function hazardStep(e,s,c,seconds,rng=Math.random,{entered=false}={}){
    if(!s.exploration)return {entry:e,news:[],stop:false};
    if(!Number.isFinite(seconds)||seconds<0)throw Error('Invalid hazard time');
    const d=discoveryState(e,s),found=new Set(d.found??[]),spent=new Set(d.spent??[]),credit={...d.exposure},news=[];
    let next=e, survivor=c, interrupt=false;
    const hurt=(amount,type,dice=0)=>{survivor=receiveDamage(survivor,amount,{damageType:type,damageDice:dice});};
    for(const h of s.exploration.hazards??[]){
        if(survivor.hp<=0)break;
        if(h.kind==='pit'&&entered&&key(h)===key(e.position)&&!spent.has(h.id)){
            found.add(h.id);spent.add(h.id);interrupt=true;
            if(has(c,'physical-11'))news.push(`Heightened Balance: avoided ${h.name}.`);
            else{hurt(h.damage,'ordinary');news.push(`${h.name}: ${survivor.lastDamage} damage.`);}
        }
        if(h.kind!=='radiation')continue;
        const inside=radiationAt(s,e.position).includes(h);
        if(!inside){delete credit[h.id];continue;}
        credit[h.id]=(credit[h.id]??0)+seconds;
        while(credit[h.id]+1e-8>=10&&survivor.hp>0){
            credit[h.id]=Math.max(0,credit[h.id]-10);found.add(h.id);interrupt=true;
            const r=characterHazard(survivor,'radiation',h.intensity,rng);
            if(r.outcome==='damage'){hurt(r.damage,'radiation',r.cell);const msg=`${h.name}: radiation ${h.intensity}, ${survivor.lastDamage} damage.`;if(r.damage||!news.includes(msg))news.push(msg);}
            else if(r.outcome==='death'){survivor={...survivor,hp:0};news.push(`${h.name}: fatal radiation.`);}
            else if(['mutation','defect'].includes(r.outcome)){const list=next.radiation??[];next={...next,radiation:[...list,{id:`local:${s.id}:${h.id}:${list.length}`,kind:r.outcome,due:(e.days??0)+7}]};news.push(`${h.name}: ${r.outcome} scheduled in seven days.`);}
            else {const msg=`${h.name}: ${r.reason??r.outcome}.`;if(!news.includes(msg))news.push(msg);}
        }
    }
    if(survivor.hp!==c.hp||survivor.bleeding!==c.bleeding)next={...next,progress:{experience:c.experience,MS:c.attributes.MS,mentalResistance:c.effects.mentalResistance,totalHealingUses:c.totalHealingUses??[],...next.progress,damage:c.maxHp-survivor.hp,bleeding:survivor.bleeding}};
    next=save(next,s,{...d,found:[...found],spent:[...spent],exposure:credit,events:[...(d.events??[]),...news].slice(-100)});
    return {entry:next,news,stop:interrupt,dead:survivor.hp<=0};
}
export function discoveryJournal(e,s){const d=discoveryState(e,s);return [...(s.sites??[]).filter(o=>s.exploration&&(d.seen??[]).includes(key(o))),...[...(s.objects??[]),...(s.exploration?.hazards??[])].filter(o=>(d.found??[]).includes(o.id))].map(o=>o.name);}

