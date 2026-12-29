// RD7.1: no offers, deadline processing, diplomatic effects or payments.
// Old missions live in the archived ledger until RD8.1. Read-only notice.
window.DungeonMissions={
  journal(){
    if(typeof SC==='undefined'||SC!=='dungeon')return '';
    const s=CampaignDungeons.active,archive=s?.renewal[LV]?.factions?.diplomacyArchive;
    const pending=archive?.some(a=>a.ledger.players?.some(p=>p.uid===s.uid&&p.mission));
    return pending?'<div class="row">Faction mission paused. Progress and payment records are preserved.</div>':'';
  }
};
