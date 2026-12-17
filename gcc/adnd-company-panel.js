// adnd-company-panel.js v0.1.1 — 2026-12-10
// v0.1.1: a porter's load follows his Strength once he has ability scores (adnd-retinue.js v0.5.0).
// The world map's company panel (mockup "Company inventories and the map's company panel", board 3): you, your
// henchmen, hirelings and mounts, each with hit points and load; a click opens that one's card with Sheet and Gear tabs.
// Read-only: things change hands in the Gear tab of a place (adnd-charwin.js). Reads the active character and
// gcc-retinue-<id> from this browser; in the party view it sits under the party frames.
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lj = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const R9 = () => window.ADNDRetinue || null, EQ = () => window.ADNDEquipment || null, K = () => window.GraycloakOSRIC3 || null;
  const MOUNT_BEAST = { war_horse_heavy: 'horse-heavy', war_horse_medium: 'horse-medium', war_horse_light: 'horse-light', draft_horse: 'horse-draft', palfrey: 'horse-light', rouncey: 'horse-light', nag: 'horse-wild', pony: 'horse-pony', mule: 'mule', ox: null, hippogriff: 'hippogriff' };
  const OPEN_KEY = 'adnd-co-panel';
  let sel = null, tab = 'sheet', sig = '';

  function pc() {
    let id = null; try { id = ADNDWhere.pc; } catch (e) {}
    if (!id) return null; let all = [];
    try { all = (window.GCC && GCC.load) ? (GCC.load(GCC.KEYS.add1eChars) || []) : (lj('gcc-add1e-chars') || []); } catch (e) {}
    return all.find(c => c._id === id) || null;
  }
  const first = n => String(n || '').split(' ')[0];
  const rowW = r => (parseFloat(r.weight) || 0) * (parseInt(r.qty) || 1);
  const isMagic = r => !!r && +r.cap > 0 && r.fixW != null && r.fixW !== '' && !r.treasure;
  const kids = (c, id) => (c.items || []).filter(x => x.in === id);
  const under = (c,id) => !id ? 0 : kids(c,id).filter(k=>!k.away&&!k._nocarry).reduce((s,k)=>s+fullW(c,k),0);
  const fullW = (c, r) => isMagic(r) ? (+r.fixW || 0) * 10 : rowW(r) + Object.values(r.coins||{}).reduce((a,b)=>a+Number(b),0) + under(c, r._id);
  const held = (c, id) => (c.items || []).filter(r => r.away && r.away.hold === id);
  const holdW = (c, id) => held(c, id).reduce((s, r) => s + fullW(c, r), 0);
  const lb = coins => { const w = Math.round(+coins || 0) / 10; return w >= 10 ? String(Math.round(w)) : String(Math.round(w * 10) / 10); };
  const shown = r => String((r.unid && r.unidName) ? r.unidName : (r.label || r.name || '')).replace(/\s*\(1 day\)$/, '');
  function mountDef(type) {
    const S = (EQ() && EQ().SUPPLIES) || {};
    if (type === 'hippogriff') { const h = S.war_horse_heavy || {}; return { name: 'Hippogriff', carry: h.carry || 500, maxLoad: h.maxLoad || 800 }; }
    return S[type] && S[type].mount ? S[type] : null;
  }
  const beast = type => { const k = MOUNT_BEAST[type]; return k && window.ADNDBestiary ? ADNDBestiary.get(k) : null; };
  function nowAbs(c) { const k = lj(typeof ADNDWhere==='undefined'?'gcc-clock-'+c._id:ADNDWhere.clockKey(c._id)); return k && k.year ? (k.year * 364 + k.doy) * 1440 + k.min : 0; }

  // everyone with you: {id, kind, name, role, hp, max, cap, easy, m}
  function company(c) {
    const ret = lj('gcc-retinue-' + c._id) || {}, L = [], r9 = R9();
    const hp = (c.hpCurrent !== '' && c.hpCurrent != null) ? +c.hpCurrent : +(c.hpMax || 0);
    L.push({ id: 'pc', kind: 'pc', name: c.characterName || 'You', role: 'you · ' + [String(c.characterClass || '').toLowerCase(), c.level].filter(Boolean).join(' '), hp, max: +c.hpMax || 0, cap: 0, m: c });
    (ret.members || []).forEach(m => {
      if (m.dead) return; const hch = m.kind === 'henchman' && m.ch; let cap = 0;
      if (m.kind === 'porter') { cap = (r9 && r9.STANDARD.porter.carry) || 500; if (m.abil) { try { cap = K().evaluateEncumbrance(0, +m.abil.str || 10, 0).thresholds.normal; } catch (e) {} } }
      else if (hch) { let th = null; try { th = K().evaluateEncumbrance(0, +m.ch.str || 10, +m.ch.strPct || 0).thresholds; } catch (e) {}
        const own = (m.ch.items || []).filter(i=>!i.in&&!i.away&&!i._nocarry).reduce((s,i)=>s+fullW(m.ch,i),0); cap = Math.max(0, (th ? th.maximum : 1550) - Math.round(own)); }
      const role = hch ? 'henchman' : m.kind === 'soldier' ? ((r9 && r9.SOLDIERS[m.type] || {}).name || 'Soldier').toLowerCase() : m.kind;
      L.push({ id: String(m.id), kind: 'member', name: m.name, role, cap, easy: cap, m,
        hp: hch ? +(m.ch.hpCurrent !== '' && m.ch.hpCurrent != null ? m.ch.hpCurrent : m.ch.hpMax) : +(m.hp != null ? m.hp : m.hpMax), max: hch ? +m.ch.hpMax : +m.hpMax });
    });
    (ret.mounts || []).forEach(m => { const D = mountDef(m.type) || {};
      L.push({ id: String(m.id), kind: 'mount', name: m.name, role: 'mount', hp: +m.hp, max: +m.hpMax, cap: (D.maxLoad || 0) * 10, easy: (D.carry || 0) * 10, m, D }); });
    return L;
  }
  function loadText(c, o) {
    if (o.kind === 'pc') return c._load != null ? Math.round(c._load / 10) + ' lb' : '';
    if (!o.cap) return 'own gear';
    return lb(holdW(c, o.id)) + ' of ' + Math.round(o.easy / 10) + ' lb';
  }

  function css() {
    if (document.getElementById('co-css')) return; const s = document.createElement('style'); s.id = 'co-css';
    s.textContent =
      '#co-box{font-family:Alegreya,serif;color:#eadfc6;background:rgba(20,15,10,.94);border:1px solid #8a6a3a;border-radius:4px;display:flex;flex-direction:column;user-select:none}' +
      '#co-box.solo{position:fixed;z-index:105;right:12px;top:calc(var(--gcc-bar-h,0px) + 58px);width:300px;max-height:calc(100vh - var(--gcc-bar-h,0px) - 120px);box-shadow:0 8px 24px rgba(0,0,0,.55)}' +
      'body:has(#side-panel.open) #co-box.solo{right:239px}body:has(#side-panel.open) #co-card.solo{right:551px}' +
      '#co-box .co-h{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:8px;padding:10px 12px;font-family:"Alegreya SC",serif;letter-spacing:1.5px;font-size:12px;color:#a8977a;min-height:44px}' +
      '#co-box .co-h:hover{color:#e2b45c}#co-box .co-h span{margin-left:auto;font-size:12px}' +
      '#co-list{display:flex;flex-direction:column;padding:0 6px 6px;overflow:auto}' +
      '.co-row{all:unset;box-sizing:border-box;cursor:pointer;display:grid;grid-template-columns:40px 1fr;gap:10px;align-items:center;padding:7px 6px;min-height:56px;border:1px solid transparent;border-bottom-color:#3a2d1c;border-radius:3px}' +
      '.co-row:hover,.co-row:focus-visible{border-color:#8a6a3a}.co-row.on{background:#2a2117;border-color:#e2b45c}' +
      '.co-face{width:36px;height:36px;border-radius:50%;border:2px solid #7fc4c0;background:#3a2c1a;display:flex;align-items:center;justify-content:center;font-family:Cinzel,serif;font-size:16px;color:#7fc4c0}.co-row.me .co-face{border-color:#e2b45c;color:#e2b45c}' +
      '.co-n{display:flex;align-items:baseline;gap:6px}.co-n b{font-size:15px;color:#f4ead2}.co-n span{font-size:12px;color:#a8977a}' +
      '.co-s{display:flex;align-items:center;gap:8px;margin-top:3px}.co-s i{flex:1;height:6px;background:#0f0c09;border-radius:3px;overflow:hidden}.co-s i u{display:block;height:6px;background:#a8392c}.co-s span{font-size:12px;color:#cdbf9f;white-space:nowrap}' +
      '#co-foot{padding:10px 12px;border-top:1px solid #4d3b24;font-size:13px;color:#a8977a;line-height:1.4}' +
      '#co-card{position:fixed;z-index:119;width:400px;max-width:calc(100vw - 24px);max-height:calc(100vh - var(--gcc-bar-h,0px) - 100px);display:none;flex-direction:column;font-family:Alegreya,serif;color:#eadfc6;background:#17120d;border:1px solid #8a6a3a;border-radius:4px;box-shadow:0 10px 30px rgba(0,0,0,.6)}' +
      '#co-card.on{display:flex}#co-card.solo{right:324px;top:calc(var(--gcc-bar-h,0px) + 58px)}#co-card.hud{left:318px;top:calc(var(--gcc-bar-h,0px) + 66px)}' +
      '#co-card .hd{display:flex;align-items:baseline;gap:10px;padding:12px 14px;border-bottom:1px solid #4d3b24}#co-card .hd b{font-family:Cinzel,serif;font-size:17px;letter-spacing:1px;color:#f4ead2}#co-card .hd small{font-size:13px;color:#a8977a}' +
      '#co-card .tabs{margin-left:auto;display:flex;gap:4px}#co-card .tabs button{all:unset;cursor:pointer;font-size:14px;color:#a8977a;padding:8px 8px;min-height:28px;border-bottom:2px solid transparent}#co-card .tabs button.on{color:#e2b45c;font-weight:700;border-bottom-color:#e2b45c}' +
      '#co-card .bd{padding:12px 14px;overflow:auto}#co-card .kv{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;font-size:15px}#co-card .kv span{color:#a8977a}#co-card .kv b{text-align:right;color:#f4ead2}' +
      '#co-card .sec{font-family:"Alegreya SC",serif;letter-spacing:1.5px;font-size:12px;color:#7fc4c0;margin:10px 0 2px}#co-card .sec:first-child{margin-top:0}' +
      '#co-card .it{display:grid;grid-template-columns:1fr 44px 44px;gap:6px;font-size:15px;padding:4px 0;border-bottom:1px solid #3a2d1c}#co-card .it span{text-align:right;color:#a8977a}#co-card .it small{color:#a8977a;font-size:13px}#co-card .it.mg b{color:#c7b3ee}#co-card .it b{font-weight:400}' +
      '#co-card .ft{display:flex;align-items:center;gap:8px;padding:10px 14px;border-top:1px solid #4d3b24;font-size:13px;color:#a8977a}' +
      '#co-card .ft button{all:unset;box-sizing:border-box;cursor:pointer;margin-left:auto;font-size:14px;color:#eadfc6;background:#2a2117;border:1px solid #6b5230;border-radius:3px;padding:8px 14px;min-height:44px}#co-card .ft button:hover{border-color:#e2b45c}';
    document.head.appendChild(s);
  }
  function host() {
    let box = document.getElementById('co-box'); const hud = document.body.classList.contains('phud'), left = document.getElementById('phud-left');
    if (!box) { box = document.createElement('div'); box.id = 'co-box';
      box.addEventListener('click', e => {
        if (e.target.closest('.co-h')) { try { localStorage.setItem(OPEN_KEY, localStorage.getItem(OPEN_KEY) === '0' ? '1' : '0'); } catch (x) {} sig = ''; render(); return; }
        const r = e.target.closest('.co-row'); if (r) {
          const id=r.dataset.id;
          if(window.GHTravel?.openActor(pc()._id,id==='pc'?'':id))return;
          sel = sel === r.dataset.id ? null : r.dataset.id; tab = 'sheet'; sig = ''; render(); }
      }); }
    const want = hud && left ? left : document.body; if (box.parentNode !== want) want.appendChild(box);
    box.classList.toggle('solo', want === document.body);
    let card = document.getElementById('co-card');
    if (!card) { card = document.createElement('div'); card.id = 'co-card'; card.setAttribute('role', 'dialog'); document.body.appendChild(card);
      card.addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; sig = ''; render(); return; } if (e.target.closest('[data-x]')) { sel = null; sig = ''; render(); } }); }
    card.classList.toggle('hud', want !== document.body); card.classList.toggle('solo', want === document.body);
    return { box, card };
  }

  const kv = rows => '<div class="kv">' + rows.filter(r => r && r[1] !== '' && r[1] != null).map(r => '<span>' + r[0] + '</span><b>' + r[1] + '</b>').join('') + '</div>';
  const item = (r, note, ind) => '<div class="it' + (r.magic && !r.unid ? ' mg' : '') + '"' + (ind ? ' style="padding-left:' + ind + 'px"' : '') + '><b>' + esc(shown(r)) + (note ? ' <small>' + esc(note) + '</small>' : '') + '</b><span>' + (+r.qty || 1).toLocaleString() + '</span><span>' + (rowW(r) ? lb(rowW(r)) : '—') + '</span></div>';
  const tree = (c, rows, note) => rows.map(r => item(r, note, 0) + kids(c, r._id).map(k => item(k, '', 16) + kids(c, k._id).map(x => item(x, '', 32)).join('')).join('')).join('');
  function sheetHtml(c, o) {
    const m = o.m, r9 = R9();
    if (o.kind === 'pc') { const mv = String(c.moveBase || '').match(/\d+/);
      const gp = (+c.wealthGP || 0) + (+c.wealthPP || 0) * 5 + (+c.wealthEP || 0) / 2 + (+c.wealthSP || 0) / 20 + (+c.wealthCP || 0) / 200;
      return kv([['Class', esc([c.race, String(c.characterClass || '').toLowerCase(), c.level].filter(Boolean).join(' '))], ['Alignment', esc(c.alignment || '')], ['Hit points', o.hp + ' / ' + o.max], ['Armour class', esc(c.ac != null ? c.ac : '')],
        ['Move', (mv ? mv[0] : 12) + '″'], ['Purse', Math.floor(gp).toLocaleString() + ' gp'], ['Load', loadText(c, o)]]); }
    if (o.kind === 'mount') { const B = beast(m.type), D = o.D || {};
      return kv([['Kind', esc(D.name || 'Mount')], ['Hit points', o.hp + ' / ' + o.max], ['Armour class', B ? B.ac : ''], ['Move', B ? (B.move / 10) + '″' + (B.fly ? ' · flies ' + (B.fly / 10) + '″' : '') : ''],
        ['Load', loadText(c, o)], ['At most', Math.round(o.cap / 10) + ' lb · half speed past ' + Math.round(o.easy / 10)]]); }
    let L = null; try { L = r9.loyalty(c, m, nowAbs(c)); } catch (e) {}
    if (m.kind === 'henchman' && m.ch) { const h = m.ch, w = (h.weapons || []).filter(x => x && x.name).map(x => x.name).join(', ');
      return kv([['Class', esc([h.race, String(h.characterClass || '').toLowerCase(), h.level].filter(Boolean).join(' '))], ['Alignment', esc(h.alignment || '')], ['Hit points', o.hp + ' / ' + o.max], ['Armour class', esc(h.ac != null ? h.ac : '') + (h.armorWorn ? ' (' + esc(h.armorWorn) + ')' : '')],
        ['Fights with', esc(w)], L ? ['Loyalty', L.score + ' · ' + esc(L.word.name)] : null, ['Load', loadText(c, o)]]); }
    const S = r9 ? (m.kind === 'soldier' ? r9.SOLDIERS[m.type] : r9.STANDARD[m.kind]) || {} : {}, mel = m.melee || S.melee || S.weapon || {};
    return kv([['Role', esc(S.name || m.kind)], ['Alignment', esc((r9 && r9.ALIGN_NAME[m.align]) || m.align || '')], ['Hit points', o.hp + ' / ' + o.max], ['Armour class', esc(m.ac)],
      ['Fights with', esc([mel.name && mel.name + ' ' + mel.dmg, S.ranged && S.ranged.name + ' ' + S.ranged.dmg].filter(Boolean).join(' · '))], L ? ['Loyalty', L.score + ' · ' + esc(L.word.name)] : null,
      ['Pay', m.kind === 'soldier' ? (m.quest ? 'Nothing' : (r9 ? r9.wageOf(m) : '') + ' sp a month') : (S.daily || 1) + ' sp a day'], ['Load', loadText(c, o)]]);
  }
  function gearHtml(c, o) {
    const m = o.m, she = o.kind !== 'mount' && m.sex === 'female', none = t => '<div style="font-size:14px;color:#a8977a;padding:4px 0">' + t + '</div>';
    if (o.kind === 'pc') { const top = (c.items || []).filter(r => r && r.name && !r.in), mine = top.filter(r => !r.away&&!r._nocarry), co = company(c).filter(x => x.kind !== 'pc' && held(c, x.id).length), inn = top.filter(r => (r.away && !r.away.hold)||(!r.away&&r._nocarry));
      return '<div class="sec">On you</div>' + (tree(c, mine) || none('Nothing.')) + co.map(x => '<div class="sec">With ' + esc(x.kind === 'mount' ? x.name : first(x.name)) + '</div>' + tree(c, held(c, x.id))).join('') + (inn.length ? '<div class="sec">Not carried</div>' + inn.map(r => item(r, r.away?.name, 0)).join('') : ''); }
    const rows = held(c, o.id); let own = '';
    if (o.kind === 'member') { if (m.kind === 'henchman' && m.ch) own = (m.ch.items || []).filter(i => i && i.name).map(i => item(i, '', 0)).join('');
      else { const r9 = R9(), S = r9 ? (m.kind === 'soldier' ? r9.SOLDIERS[m.type] : r9.STANDARD[m.kind]) || {} : {}, mel = m.melee || S.melee || S.weapon; own = [mel, S.ranged].filter(Boolean).map(w => item({ name: w.name, qty: 1 }, '', 0)).join(''); } }
    return '<div class="sec">Carrying for you' + (o.cap ? ' · ' + loadText(c, o) : '') + '</div>' + (rows.length ? tree(c, rows) : none(o.cap ? 'Nothing of yours.' : esc(first(o.name)) + ' carries only ' + (she ? 'her' : 'his') + ' own gear.')) +
      (own ? '<div class="sec">' + (she ? 'Her' : 'His') + ' own</div>' + own : '');
  }

  function render() {
    const c = pc(); css(); const H = host();
    if (!c) { H.box.style.display = 'none'; H.card.classList.remove('on'); return; }
    const L = company(c), open = localStorage.getItem(OPEN_KEY) !== '0';
    const s = JSON.stringify([L.map(o => [o.id, o.name, o.hp, o.max, loadText(c, o)]), sel, tab, open, H.box.className, (c.items || []).length, !!K()]);
    if (s === sig) return; sig = s;
    H.box.style.display = '';
    H.box.innerHTML = '<button type="button" class="co-h" aria-expanded="' + open + '">Your company<span>' + (open ? '▾' : '▸ ' + L.length) + '</span></button>' + (open ?
      '<div id="co-list">' + L.map(o => '<button type="button" class="co-row' + (o.kind === 'pc' ? ' me' : '') + (sel === o.id ? ' on' : '') + '" data-id="' + esc(o.id) + '" aria-label="Open ' + esc(o.name) + '"><span class="co-face" aria-hidden="true">' + esc(first(o.name).charAt(0).toUpperCase()) + '</span>' +
        '<span><span class="co-n"><b>' + esc(o.kind === 'mount' ? o.name : first(o.name)) + '</b><span>' + esc(o.role) + '</span></span><span class="co-s"><i><u style="width:' + Math.max(0, Math.min(100, Math.round(o.hp / Math.max(1, o.max) * 100))) + '%"></u></i><span>' + o.hp + ' / ' + o.max + (loadText(c, o) ? ' · ' + esc(loadText(c, o)) : '') + '</span></span></span></button>').join('') + '</div>' +
      '<div id="co-foot">Click a name to open the sheet and manage gear.</div>' : '');
    const o = sel ? L.find(x => x.id === sel) : null;
    if (!o) { sel = null; H.card.classList.remove('on'); return; }
    H.card.classList.add('on');
    H.card.innerHTML = '<div class="hd"><b>' + esc(o.name) + '</b><small>' + esc(o.kind === 'pc' ? 'you' : o.role + ' of ' + first(c.characterName || 'you')) + '</small><span class="tabs"><button type="button" data-tab="sheet"' + (tab === 'sheet' ? ' class="on"' : '') + '>Sheet</button><button type="button" data-tab="gear"' + (tab === 'gear' ? ' class="on"' : '') + '>Gear</button></span></div>' +
      '<div class="bd">' + (tab === 'gear' ? gearHtml(c, o) : sheetHtml(c, o)) + '</div><div class="ft"><button type="button" data-x>Close</button></div>';
  }
  function boot() {
    if (!K()) { try { import('./vendor/osric3-rules/browser-global.js').then(() => { sig = ''; render(); }).catch(() => {}); } catch (e) {} }
    render(); setInterval(render, 3000);
    window.addEventListener('storage', () => { sig = ''; render(); }); window.addEventListener('focus', render);
  }
  window.ADNDCompanyPanel = { render: () => { sig = ''; render(); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
