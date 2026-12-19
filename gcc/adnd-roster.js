// Campaign membership is independent of a player's assignment.
const ADNDRoster = (() => {
  const id = row => String(row?._id || row?._ref?._id || '');
  const key = row => id(row) || row.name;
  function build(prior, saved, selected, locked) {
    const rows = [], seen = new Set();
    for (const row of prior) {
      const k = id(row);
      // Legacy references without stable IDs need explicit reconciliation.
      if (k && !selected.has(k) && !locked.has(k)) continue;
      if (k && seen.has(k)) throw Error('Duplicate actor ID. Review the campaign roster before saving.');
      if (k) seen.add(k);
      const sheet = k && saved.find(s => id(s) === k);
      rows.push(sheet ? {...row, name:sheet.name || row.name, storageKey:sheet.storageKey || row.storageKey} : row);
    }
    for (const s of saved) {
      const k = id(s);
      if (!selected.has(key(s)) || seen.has(k)) continue;
      if (!k) {
        if (prior.some(r => !id(r) && r.name === s.name)) continue;
        throw Error('Save this character with an actor ID before adding it.');
      }
      rows.push({_id:k, name:s.name, storageKey:s.storageKey});
      seen.add(k);
    }
    return rows;
  }
  function blocked(camp, row, docs, players, read) {
    const k = id(row), refs = camp.characters || [];
    if (!k || refs.filter(r => id(r) === k).length !== 1)
      return 'Resolve the missing or duplicate actor ID first.';
    if (players.some(p => String(p.charId) === k)) return 'Unassign this actor on the Players tab first.';
    if (row.henchman || row.henchmanOf || row.pendingService || docs.some(d => String(d.id) === k))
      return 'Release this henchman and finish syncing first.';
    if (refs.some(r => String(r.henchmanOf) === k) || docs.some(d => String(d.of) === k))
      return 'Reassign or release this actor’s henchmen first.';
    for (const owner of new Set([...refs.map(id), ...players.map(p => p.charId)].filter(Boolean))) {
      const ret = read(owner);
      const members = (ret.members || []).filter(m => !m.campaignId || String(m.campaignId) === String(camp.id));
      if (members.some(m => String(m.id) === k || id(m.ch) === k)) return 'Release this follower first.';
      if (String(owner) === k && members.length) return 'Reassign or release the remaining followers first.';
      if ((ret.mounts || []).some(m => String(owner) === k || String(m.ownerId) === k))
        return 'Transfer the mounts out of this company or change their owner first.';
    }
    return '';
  }
  async function allowed(camp, next) {
    const before = camp.characters || [];
    if (before.some(row => !id(row) && !next.includes(row)))
      return warn('Resolve missing actor IDs before removing these references.');
    const removed = before.filter(r => !next.includes(r) && (!id(r) || !next.some(n => id(n) === id(r))));
    try {
      let docs = [], players = [];
      if (removed.length && GCCAuth.getUser()) {
        [docs, players] = await Promise.all([ADNDHenchmen.all(camp.id), GCCInvite.getPlayers(camp.id, true)]);
      }
      for (const row of removed) {
        const reason = blocked(camp,row,docs,players,owner =>
          JSON.parse(localStorage.getItem('gcc-retinue-'+owner) || '{}'));
        if (reason) return warn((row.name || 'Actor')+' — '+reason);
      }
      if (JSON.stringify(GCC.getCampaign(camp.id)?.characters || []) !== JSON.stringify(before))
        return warn('The roster changed. Reopen it and retry.');
      return true;
    } catch {
      return warn('Could not verify assignments. Check your connection and retry.');
    }
  }
  async function warn(message) {
    await GCCDialog.alert('Roster unchanged', ESC(message));
    return false;
  }
  return {id,build,allowed,blocked,warn};
})();
if(typeof module!=='undefined')module.exports=ADNDRoster;
