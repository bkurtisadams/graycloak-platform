// Contract wages are a campaign house rule, independent of the signing offer,
// ordinary troop upkeep and XP. One completed month is thirty service days.
export const MONTH=30, DEFAULT_WAGE=10;
export const validWage=n=>Number.isSafeInteger(n)&&n>=1&&n<=999;
export const newContract=(rate,day)=>({rate,started:day,paidThrough:day,paid:0});
export function account(r,master,campDay){
  const day=Math.max(campDay,r.day??1,master?.day??1);
  const c=r.contract;
  const months=c?Math.max(0,Math.floor((day-c.paidThrough)/MONTH)):0;
  return {day,months,due:months*(c?.rate??0),next:c?c.paidThrough+MONTH:null};
}
export function ledger(all,uid,owns,day,hk){
  return all.filter(r=>r.retainer&&r.doing!=="dead"&&r.hp>0&&owns(r,uid)).flatMap(r=>{
    const m=all.find(c=>c.id===r.retainer.of);
    if(!m||!owns(m,uid))return [];
    return [{id:r.id,name:r.name,master:m.name,terms:r.retainer.terms,offer:r.retainer.offer,
      since:r.retainer.since,contract:r.contract??null,shares:r.shareIncome??{},gold:m.coins?.gp??0,
      together:!r.under&&!m.under&&["town","road"].includes(m.doing)&&m.doing===r.doing&&hk(m)===hk(r)&&!m.encounter&&!r.encounter,
      ...account(r,m,day)}];
  });
}

// Only new, fungible coin is pooled. Use largest remainders, breaking ties in favour of full shares.
// Parties without a retainer retain the existing carrier-based distribution.
export const denominations=["gp","sp","cp"];
export function divide(members,pool){
  if(!members.some(m=>m.retainer)||!members.some(m=>!m.retainer))return null;
  const units=members.map(m=>!m.retainer?2:m.retainer.terms==="share"?1:0);
  const total=units.reduce((a,b)=>a+b,0);
  const shares=new Map(members.map(m=>[m.id,{}]));
  for(const k of denominations){
    const n=pool[k]??0;
    const amounts=units.map(u=>Math.floor(n*u/total));
    let left=n-amounts.reduce((a,b)=>a+b,0);
    const priority=members.map((m,i)=>i).filter(i=>units[i])
      .sort((a,b)=>(n*units[b])%total-(n*units[a])%total||units[b]-units[a]);
    for(let j=0;j<left;j++)amounts[priority[j]]++;
    members.forEach((m,i)=>shares.get(m.id)[k]=amounts[i]);
  }
  return shares;
}
export function creditShare(next,cut){
  if(!next.retainer||!cut)return;
  const income={...next.shareIncome};
  for(const k of denominations)income[k]=(income[k]??0)+cut[k];
  next.shareIncome=income;
}
export const describeCut=cut=>denominations.filter(k=>cut[k]).map(k=>cut[k]+" "+k).join(", ")||"no coins";

// A transfer between adventurers is not new loot. Remove only the net
// increase, from the recipients of positive changes, before distributing it.
export function battleShares(rows){
  const pool={},adjustments=new Map(rows.map(({ch})=>[ch.id,{}]));
  for(const k of denominations){
    const gains=rows.map(({ch,coins})=>(coins?.[k]??0)-(ch.coins?.[k]??0));
    let left=pool[k]=Math.max(0,gains.reduce((s,n)=>s+n,0));
    rows.forEach(({ch},i)=>{
      const take=Math.min(left,Math.max(0,gains[i]));
      adjustments.get(ch.id)[k]=-take;left-=take;
    });
  }
  if(!Object.values(pool).some(Boolean))return null;
  const cuts=divide(rows.map(r=>r.ch),pool);
  return cuts?{cuts,adjustments}:null;
}
