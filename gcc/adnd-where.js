// adnd-where.js v0.2.0 - 2026-12-09
// v0.2.0: a world record carries the 3-mile subhex the character stands on (sub: "Q,R"), when the map knows it.
// Where an AD&D game character is: one record per campaign and character, read and written by the game
// (adnd-game.html) and the world map (greyhawk-map.html), so Enter World and the map agree.
//   gcc-loc-<campaign>-<charId>  { kind:'scene', scene, fx, fy, level, t }   in Hommlet, the moathouse, the abbey…
//                                { kind:'world', col, row, hex, sub, t }         outdoors on the world map
// The campaign comes from ?campaign= (remembered for later pages); with none known the record is filed under 'none'.
// Older saves are carried over once: the game's gcc-where-/gcc-scenepos- keys, then a 'none' record.
const ADNDWhere = (function () {
  'use strict';
  const CAMP_KEY = 'gcc-adnd-camp';
  const key = (cp, id) => 'gcc-loc-' + (cp || 'none') + '-' + id;
  const read = k => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v && v.kind ? v : null; } catch (e) { return null; } };
  function camp() {
    let c = null;
    try {
      c = new URLSearchParams(location.search).get('campaign');
      if (c) localStorage.setItem(CAMP_KEY, c); else c = localStorage.getItem(CAMP_KEY);
    } catch (e) {}
    return c || null;
  }
  function write(cp, id, r) {
    r.t = Date.now();
    try { localStorage.setItem(key(cp, id), JSON.stringify(r)); } catch (e) {}
    return r;
  }
  function get(id, cp) {
    if (id == null) return null;
    id = String(id); if (cp === undefined) cp = camp();
    let r = read(key(cp, id));
    if (r) return r;
    if (cp) { r = read(key(null, id)); if (r) return write(cp, id, r); }
    let w = null; try { w = localStorage.getItem('gcc-where-' + id); } catch (e) {}
    if (w) {
      const p = read2('gcc-scenepos-' + w + '-' + id);
      return write(cp, id, Object.assign({ kind: 'scene', scene: w }, p ? { fx: p.fx, fy: p.fy, level: p.level || 0 } : {}));
    }
    return null;
  }
  function read2(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function setScene(id, scene, pos, cp) {
    if (id == null) return null;
    return write(cp === undefined ? camp() : cp, String(id), Object.assign({ kind: 'scene', scene }, pos ? { fx: pos.fx, fy: pos.fy, level: pos.level || 0 } : {}));
  }
  function setWorld(id, col, row, hex, cp, sub) {
    if (id == null) return null;
    const r = { kind: 'world', col: col == null ? null : col, row: row == null ? null : row, hex: hex || null };
    if (sub) r.sub = String(sub);
    return write(cp === undefined ? camp() : cp, String(id), r);
  }
  return { camp, get, setScene, setWorld, key };
})();
