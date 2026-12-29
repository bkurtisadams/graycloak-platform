// A personal Hommlet party uses the player's existing character sheets on this device.
const PersonalParty = (() => {
  const key = (camp, uid) => 'gcc-personal-party:' + JSON.stringify([camp, uid]);
  function read(camp, uid) {
    if (!camp || !uid) return [];
    try {
      const ids = JSON.parse(localStorage.getItem(key(camp, uid)) || '[]');
      return Array.isArray(ids) ? [...new Set(ids.filter(id => typeof id === 'string' && id))] : [];
    } catch {
      return [];
    }
  }
  function save(camp, uid, ids) {
    if (!camp || !uid || !ids.length) throw Error('Choose a party leader.');
    localStorage.setItem(key(camp, uid), JSON.stringify(ids));
  }
  function eligible(c, camp, uid, gm, players) {
    const id = String(c._id);
    const refs = (camp.characters || []).filter(r => String(r._id || r._ref?._id) === id);
    const r = {...refs[0]?._ref, ...refs[0]};
    const seats = players.filter(p => String(p.charId) === id);
    if (!uid || (!gm && !players.some(p => p.uid === uid)) || refs.length > 1 || seats.some(p => p.uid !== uid) ||
        (r.reserve ?? (seats.length && camp.playerReserve?.[uid])) || r.henchman || r.isTeam || c.isTeam ||
        r.henchmanOf || c.henchmanOf || r.pendingService || c.pendingService ||
        String(r.role || c.actorType || c.charType || 'pc').toLowerCase() === 'npc' ||
        (c.characterType && c.characterType !== 'player' && !r.role && !c.actorType)) return false;
    if (c.ownerUid && c.ownerUid !== uid) return false;
    return seats.length > 0 || (c.ownerUid === uid && c._born?.camp === camp.id) ||
      (refs.length === 1 && (c.ownerUid === uid || gm));
  }
  return {read, save, eligible};
})();
