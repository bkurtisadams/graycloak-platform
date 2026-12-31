// adnd-party-hud.js v0.4.1 — 2026-12-10
// v0.4.1: Make camp rolls the camp's encounter checks (OSRIC GMG 2.4.1.3); an encounter stops the rest at its hour.
// v0.4.0: the party's record carries the 3-mile subhex it stands on (at.sub), and members' maps follow it.
// v0.3.3: the map's party card and destination cards — cardInfo (who is in the party, the date), act (the bar's
//         actions from the card) and planTo (the leader plans a route to a clicked hex).
// v0.3.2: Travel here on the map's subhex card — the leader's page sets the party marching to a 3-mile subhex
//         (travelSub); the party's record of the journey carries the subhex so Go on picks it up again.
// v0.3.1: the Map scale switch has three steps — World · 30 mi, Region, Local · 3 mi (fitted to a day's march).
// v0.3.0 — 2026-12-07
// v0.3.0: the subhex map (approved mockup, Dec 2026) — a Map scale switch in the header (World · 30 mi / Subhex · 3 mi),
//         the party token stands on its own subhex when the map shows subhexes, and the map is told the party's
//         move (slowest member) so it can outline how far the party gets by nightfall.
// v0.2.4: entering a place records the character there (adnd-where.js).
// v0.2.3: a party record left "on the road" with no journey running on the leader's page (the map ended it before the
//         party loaded) is caught up from the map's last journey, else the bar offers Go on / Halt here, which now work.
// v0.2.2: the route label is a small tag beside the destination while planning, and goes away once the party sets off
//         (it sat over the middle of the map on the road, repeating The March panel).
// v0.2.1: planning and setting off start from the leader's own date when it is later than the party's (time spent in town).
// v0.2.0 (mockup board 7): the leader's bar — Set off, Enter, Plan route, Pace, Make camp, Invite — driving the map's
//         journey engine at the slowest member's rate and mirroring each step into the party; invitations and joining
//         from the world-map badge; a member's read-only mini sheet with Pass the crown; Enter Hommlet, the Moathouse
//         or the Abbey for every member; a day's camp heals each member's character (1 hp a day).
// v0.1.3: GCCAuth is a top-level const, not a window property — the sign-in hook and the player's name now find it.
// v0.1.2: every check redraws the world map's badge when it ends, and checks run one at a time (the latest wins).
// v0.1.1: the campaign comes from the campaign rosters when the character does not name one; Form a party always shows
//         for a signed-in player with an active character, and says why when it cannot.
// The world map's party view (mockup board 8): game header, your unit frame, party frames, the leader's plan, the march,
// where you are, the party journal and chat, and the travel bar; the party token with the leader's crown on the map.
// Shown on greyhawk-map.html when the active character is in a party (gcc/adnd-party.js). The page hands over its map
// through window.GHMapHost. The leader's travel controls come in the next build; the party moves when he says so.

const GHPartyHUD = (function(){
  'use strict';

  const P = () => window.ADNDParty;
  const OFF_KEY = 'gh-phud-off';
  const CROWN = '<svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true"><path d="M1 3 l3 4 l3 -5 l3 5 l3 -4 l-1.2 8 h-9.6 z" fill="#e2b45c" stroke="#1b140c" stroke-width="1"></path></svg>';
  const NS = 'http://www.w3.org/2000/svg';

  let H = null, pc = null, campId = null, charId = null, partyId = null;
  let party = null, cards = {}, log = [], others = [];
  let unsubs = [], beat = null, tab = 'journal', framesOpen = true, started = false, lastAbs = null, gm = false;
  let invites = [], sheetFor = null, lastSent = '', pace = 'normal';

  const esc = s => { const d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; };
  const $ = id => document.getElementById(id);
  const first = s => String(s || '').split(' ')[0];
  const cap = s => s ? String(s).charAt(0).toUpperCase() + String(s).slice(1) : '';
  const uid = () => P() && P().me();
  const isOff = () => { try { return localStorage.getItem(OFF_KEY) === '1'; } catch (e) { return false; } };

  // ── styles ──
  function css(){
    if ($('phud-css')) return;
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;800&family=Alegreya:ital,wght@0,400;0,500;0,700;1,400&family=Alegreya+SC:wght@500;700&display=swap';
    document.head.appendChild(l);
    const s = document.createElement('style');
    s.id = 'phud-css';
    s.textContent = `
body.phud #topbar, body.phud #side-panel, body.phud #legend, body.phud #coords, body.phud #gcc-active-badge, body.phud #party-marker { display:none !important; }
body.phud #map-wrap { top:calc(var(--gcc-bar-h) + 52px); right:340px; bottom:74px; background:#3f6b80; }
#phud-head, #phud-right, #phud-bar, #phud-left, #phud-plan, #phud-zoom, #phud-scale, #phud-route, #phud-menu { display:none; }
body.phud #phud-head, body.phud #phud-right, body.phud #phud-bar, body.phud #phud-left, body.phud #phud-zoom, body.phud #phud-scale { display:flex; }
body.phud #phud-plan.on, body.phud #phud-route.on { display:flex; }
#phud-head, #phud-right, #phud-bar, #phud-left, #phud-plan, #phud-zoom, #phud-scale, #phud-route, #phud-menu { font-family:Alegreya,serif; color:#eadfc6; user-select:none; }
#phud-head { position:fixed; z-index:120; top:var(--gcc-bar-h); left:0; right:0; height:52px; box-sizing:border-box; align-items:center; gap:16px; padding:0 16px; background:linear-gradient(180deg,#241c13,#17120d); border-bottom:1px solid #6b5230; }
#phud-head .t { display:flex; flex-direction:column; gap:1px; }
#phud-head .t b { font-family:Cinzel,serif; font-weight:700; font-size:16px; letter-spacing:1px; color:#f4ead2; }
#phud-head .t span { font-size:13px; color:#b9a888; }
#phud-head .btns { margin-left:auto; display:flex; gap:6px; }
#phud-head .scale { display:flex; align-items:center; gap:8px; margin-left:auto; }
#phud-head .scale + .btns { margin-left:12px; }
#phud-head .scale span { font-family:'Alegreya SC',serif; letter-spacing:2px; font-size:12px; color:#a8977a; }
#phud-head .seg { display:flex; border:1px solid #6b5230; border-radius:3px; overflow:hidden; }
#phud-head .seg button { font-family:Alegreya,serif; font-size:13px; padding:5px 11px; border:0; background:#2a2117; color:#cdbf9f; cursor:pointer; }
#phud-head .seg button + button { border-left:1px solid #6b5230; }
#phud-head .seg button[aria-pressed="true"] { background:#3a2c18; color:#f4ead2; }
.phud-btn { font-family:Alegreya,serif; font-size:13px; color:#eadfc6; background:#2a2117; border:1px solid #6b5230; border-radius:3px; padding:6px 10px; cursor:pointer; }
.phud-btn:hover { border-color:#e2b45c; }
.phud-btn.on { background:#4a3720; border-color:#e2b45c; }
.phud-btn .k { color:#a8977a; }
#phud-menu-btn { width:34px; font-size:16px; padding:0; }
#phud-menu { position:fixed; z-index:400; flex-direction:column; min-width:220px; background:#1a1208; border:1px solid #e2b45c; border-radius:4px; padding:6px 0; box-shadow:0 8px 24px rgba(0,0,0,.6); }
#phud-menu.on { display:flex; }
#phud-menu button { all:unset; cursor:pointer; padding:7px 14px; font-size:14px; color:#eadfc6; }
#phud-menu button:hover { background:rgba(226,180,92,.15); color:#fff3c8; }
#phud-left { position:fixed; z-index:110; left:14px; top:calc(var(--gcc-bar-h) + 66px); width:290px; flex-direction:column; gap:8px; max-height:calc(100vh - var(--gcc-bar-h) - 170px); overflow:auto; }
#phud-unit { all:unset; box-sizing:border-box; cursor:pointer; display:flex; gap:10px; align-items:center; padding:10px; background:rgba(20,15,10,.94); border:1px solid #8a6a3a; border-radius:4px; box-shadow:0 6px 18px rgba(0,0,0,.45); }
#phud-unit:hover { border-color:#e2b45c; }
.phud-port { position:relative; flex-shrink:0; border-radius:50%; background:#3d3328; display:flex; align-items:center; justify-content:center; font-family:Cinzel,serif; color:#f4ead2; overflow:visible; }
.phud-port img { width:100%; height:100%; border-radius:50%; object-fit:cover; }
.phud-port.big { width:54px; height:54px; border:2px solid #e2b45c; background:#4a3720; font-size:24px; color:#e2b45c; }
.phud-port.sm { width:30px; height:30px; border:2px solid #cdbf9f; font-size:13px; }
.phud-port.sm.f { border-color:#8a7a5a; }
.phud-port .cr { position:absolute; top:-7px; left:6px; }
.phud-col { flex:1; display:flex; flex-direction:column; gap:4px; min-width:0; }
.phud-hp { height:13px; border-radius:2px; background:#3a1612; border:1px solid #5c2a22; position:relative; }
.phud-hp i { position:absolute; top:0; bottom:0; left:0; background:linear-gradient(180deg,#c9473a,#8e2a20); }
.phud-hp span { position:absolute; inset:0; font-size:9px; line-height:12px; text-align:center; color:#fff; font-weight:700; }
.phud-hp.sm { height:9px; }
.phud-hp.sm span { line-height:8px; }
.phud-xp { height:5px; border-radius:2px; background:#3a1612; border:1px solid #5c2a22; position:relative; }
.phud-xp i { position:absolute; top:0; bottom:0; left:0; background:linear-gradient(180deg,#e2b45c,#a77b2d); }
.phud-stats { display:flex; gap:12px; font-size:12px; color:#cdbf9f; }
.phud-stats b { color:#f4ead2; }
#phud-frames { background:rgba(20,15,10,.9); border:1px solid #6b5230; border-radius:4px; padding:8px; display:flex; flex-direction:column; gap:6px; }
.phud-sc { display:flex; align-items:center; gap:6px; font-family:'Alegreya SC',serif; font-size:12px; letter-spacing:1.5px; color:#a8977a; }
.phud-sc .r { margin-left:auto; font-family:Alegreya,serif; letter-spacing:0; font-size:12px; color:#cdbf9f; display:flex; align-items:center; gap:4px; }
.phud-fr { box-sizing:border-box; width:100%; display:flex; align-items:center; gap:8px; padding:6px 8px; background:rgba(20,15,10,.9); border:1px solid #4a3a24; border-radius:3px; }
.phud-fr .n { display:flex; align-items:baseline; gap:6px; }
.phud-fr .n b { font-size:13px; color:#f4ead2; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.phud-fr .n .c { font-size:11px; color:#a8977a; white-space:nowrap; }
.phud-fr .n .s { margin-left:auto; font-size:11px; white-space:nowrap; }
.phud-fr .sub { font-size:11px; color:#8f8066; }
.phud-fr .col { gap:3px; }
.phud-on { color:#8fd08f; } .phud-away { color:#a8977a; }
.phud-tag { font-size:11px; color:#e2b45c; }
#phud-plan { position:fixed; z-index:110; left:318px; top:calc(var(--gcc-bar-h) + 66px); width:330px; box-sizing:border-box; background:rgba(20,15,10,.96); border:1px solid #8a6a3a; border-radius:4px; padding:10px 12px; flex-direction:column; gap:6px; box-shadow:0 8px 24px rgba(0,0,0,.5); }
#phud-plan .a { font-size:14px; color:#f4ead2; } #phud-plan .b { font-size:13px; color:#a8977a; }
#phud-zoom { position:fixed; z-index:110; right:354px; top:calc(var(--gcc-bar-h) + 66px); flex-direction:column; gap:6px; }
#phud-zoom button { width:36px; height:36px; font-size:17px; color:#eadfc6; background:rgba(20,15,10,.9); border:1px solid #6b5230; border-radius:3px; cursor:pointer; }
#phud-zoom button:hover { border-color:#e2b45c; }
#phud-scale { position:fixed; z-index:110; left:16px; bottom:90px; background:rgba(239,230,198,.9); border:1px solid #6b5230; border-radius:3px; padding:8px 26px 18px 12px; }
#phud-scale .bar { position:relative; height:6px; border:1px solid #1b140c; }
#phud-scale .bar i { position:absolute; top:0; height:6px; }
#phud-scale .bar span { position:absolute; top:9px; transform:translateX(-50%); font-size:11px; color:#1b140c; white-space:nowrap; }
#phud-route { position:fixed; z-index:105; transform:translate(12px,-50%); background:rgba(20,15,10,.72); border:1px solid rgba(226,180,92,.6); border-radius:3px; padding:2px 7px; font-size:12px; color:#f4ead2; white-space:nowrap; pointer-events:none; }
#phud-right { position:fixed; z-index:115; top:calc(var(--gcc-bar-h) + 52px); right:0; bottom:74px; width:340px; box-sizing:border-box; background:#17120d; border-left:1px solid #6b5230; flex-direction:column; min-height:0; }
#phud-right .sec { padding:12px 16px; border-bottom:1px solid #3a2d1c; }
#phud-right .sec .phud-sc { margin-bottom:6px; }
.phud-kv { display:flex; justify-content:space-between; gap:12px; font-size:13px; padding:2px 0; }
.phud-kv span:first-child { color:#a8977a; } .phud-kv span:last-child { color:#f4ead2; text-align:right; }
#phud-logbox { flex:1; display:flex; flex-direction:column; min-height:0; padding:12px 16px; gap:8px; }
#phud-tabs { display:flex; gap:4px; }
#phud-log { flex:1; display:flex; flex-direction:column; gap:6px; font-size:13px; line-height:1.35; color:#cdbf9f; overflow:auto; min-height:0; }
#phud-log .d { color:#8f8066; } #phud-log b { color:#f4ead2; }
#phud-say { display:flex; flex-direction:column; gap:4px; font-size:12px; color:#a8977a; }
#phud-say input { font-family:Alegreya,serif; font-size:13px; color:#eadfc6; background:#0f0c09; border:1px solid #6b5230; border-radius:3px; padding:7px 8px; outline:none; }
#phud-say input:focus { border-color:#e2b45c; }
#phud-bar { position:fixed; z-index:120; left:0; right:0; bottom:0; height:74px; box-sizing:border-box; background:linear-gradient(180deg,#1d1711,#120e0a); border-top:1px solid #6b5230; align-items:center; justify-content:center; gap:8px; padding:0 16px; }
#phud-bar .who { display:flex; align-items:center; gap:8px; font-size:14px; color:#cdbf9f; margin-right:12px; }
.phud-big { height:54px; font-family:Cinzel,serif; font-weight:700; font-size:13px; letter-spacing:1px; color:#eadfc6; background:#2a2117; border:1px solid #6b5230; border-radius:3px; padding:0 14px; cursor:pointer; }
.phud-big:hover { border-color:#e2b45c; }
.phud-big.gold { color:#1b140c; background:linear-gradient(180deg,#f0c873,#c8913a); border-color:#f6dca0; padding:0 18px; }
.phud-big.on { background:#4a3720; border-color:#e2b45c; color:#f4ead2; }
#phud-token text { font-family:Cinzel,serif; }
body.phud #journey-dialog, body.phud #journey-log { z-index:130; }
.phud-fr.pc { cursor:pointer; } .phud-fr.pc:hover { border-color:#8a6a3a; }
.phud-fr.ready { background:#2e2418; border-color:#e2b45c; }
#phud-sheet { position:fixed; z-index:118; left:318px; top:calc(var(--gcc-bar-h) + 66px); width:320px; background:rgba(20,15,10,.97); border:1px solid #e2b45c; border-radius:4px; box-shadow:0 10px 28px rgba(0,0,0,.6); flex-direction:column; display:none; font-family:Alegreya,serif; color:#eadfc6; }
body.phud #phud-sheet.on { display:flex; }
#phud-sheet .hd { display:flex; align-items:center; gap:8px; padding:10px 12px; border-bottom:1px solid #3a2d1c; }
#phud-sheet .hd b { font-family:Cinzel,serif; font-size:15px; color:#f4ead2; } #phud-sheet .hd span { font-size:12px; color:#a8977a; }
#phud-sheet .x { margin-left:auto; width:28px; height:28px; color:#eadfc6; background:#2a2117; border:1px solid #6b5230; border-radius:3px; cursor:pointer; }
#phud-sheet .ab { display:grid; grid-template-columns:repeat(6,minmax(0,1fr)); gap:4px; padding:10px 12px; }
#phud-sheet .ab div { display:flex; flex-direction:column; align-items:center; background:#211a12; border:1px solid #3a2d1c; border-radius:3px; padding:4px 0; }
#phud-sheet .ab span { font-size:10px; color:#a8977a; letter-spacing:1px; } #phud-sheet .ab b { font-size:16px; color:#f4ead2; }
#phud-sheet .kvs { padding:0 12px 8px; }
#phud-sheet .ft { padding:8px 12px; border-top:1px solid #3a2d1c; display:flex; align-items:center; gap:8px; font-size:12px; color:#8f8066; }
#phud-sheet .ft .phud-btn { margin-left:auto; white-space:nowrap; }
#phud-sheet .ft .phud-btn + .phud-btn { margin-left:0; }
#phud-bar select { height:34px; font-family:Alegreya,serif; font-size:13px; color:#eadfc6; background:#2a2117; border:1px solid #6b5230; border-radius:3px; }
#phud-bar label { display:flex; flex-direction:column; gap:2px; font-size:11px; color:#a8977a; }
.phud-big:disabled { opacity:.45; cursor:default; } .phud-big:disabled:hover { border-color:#6b5230; }
#phud-dlg { position:fixed; inset:0; z-index:140; background:rgba(0,0,0,.45); display:none; align-items:center; justify-content:center; font-family:Alegreya,serif; color:#eadfc6; }
#phud-dlg.on { display:flex; }
#phud-dlg .box { width:420px; max-height:70vh; display:flex; flex-direction:column; background:#17120d; border:1px solid #e2b45c; border-radius:4px; box-shadow:0 12px 32px rgba(0,0,0,.7); }
#phud-dlg .hd { display:flex; align-items:center; padding:12px 14px; border-bottom:1px solid #3a2d1c; font-family:Cinzel,serif; font-size:15px; color:#f4ead2; }
#phud-dlg .hd button { margin-left:auto; }
#phud-dlg .bd { padding:10px 14px; overflow:auto; display:flex; flex-direction:column; gap:6px; }
#phud-dlg .row { display:flex; align-items:center; gap:8px; padding:6px 8px; background:rgba(20,15,10,.9); border:1px solid #4a3a24; border-radius:3px; }
#phud-dlg .row .who { flex:1; display:flex; flex-direction:column; } #phud-dlg .row b { font-size:13px; color:#f4ead2; } #phud-dlg .row span { font-size:11px; color:#8f8066; }
#phud-dlg .note { font-size:12px; color:#a8977a; }
`;
    document.head.appendChild(s);
  }

  // ── DOM ──
  function build(){
    if ($('phud-head')) return;
    const add = html => { const d = document.createElement('div'); d.innerHTML = html.trim(); const el = d.firstChild; document.body.appendChild(el); return el; };
    add(`<div id="phud-head"><div class="t"><b>The Flanaess · World map</b><span id="phud-date"></span></div>
      <div class="scale"><span>MAP</span><div class="seg" role="group" aria-label="Map scale">
        <button type="button" data-scale="world" aria-pressed="true">World · 30 mi</button><button type="button" data-scale="region" aria-pressed="false" title="The painted 3-mile map, with the day's march outlined">Region zoom</button><button type="button" data-scale="local" aria-pressed="false" title="Fitted to a day's march">Local · 3 mi</button></div></div>
      <div class="btns">
        <button type="button" class="phud-btn" data-k="c">Character <span class="k">C</span></button>
        <button type="button" class="phud-btn" data-k="i">Inventory <span class="k">I</span></button>
        <button type="button" class="phud-btn" data-k="p">Party <span class="k">P</span></button>
        <button type="button" class="phud-btn on" data-k="m">Map <span class="k">M</span></button>
        <button type="button" class="phud-btn" data-k="j">Journal <span class="k">J</span></button>
        <button type="button" class="phud-btn" id="march-toggle" aria-controls="phud-right" aria-expanded="false">March ▾</button>
        <button type="button" class="phud-btn" id="phud-menu-btn" aria-label="Game menu">≡</button>
      </div></div>`);
    add(`<div id="phud-menu" role="menu">
      <button type="button" data-m="game">Back to the game</button>
      <button type="button" data-m="sheet">Character sheet</button>
      <button type="button" data-m="leave">Leave the party</button>
      <button type="button" data-m="gm">GM map tools</button>
      <button type="button" data-m="account">Account and tools</button>
      <button type="button" data-m="corner">Campaign Corner</button></div>`);
    add(`<div id="phud-left"><button type="button" id="phud-unit" aria-label="Open your character sheet"></button><div id="phud-frames"></div></div>`);
    add(`<div id="phud-plan"></div>`);
    add(`<div id="phud-sheet" role="dialog" aria-label="Character"></div>`);
    add(`<div id="phud-dlg"><div class="box"><div class="hd"><span id="phud-dlg-t"></span><button type="button" class="phud-btn" data-dlg="close">Close</button></div><div class="bd" id="phud-dlg-b"></div></div></div>`);
    add(`<div id="phud-zoom"><button type="button" aria-label="Zoom in" data-z="in">+</button><button type="button" aria-label="Zoom out" data-z="out">−</button><button type="button" aria-label="Centre on the party" data-z="party">◎</button></div>`);
    add(`<div id="phud-scale"><div class="bar"></div></div>`);
    add(`<div id="phud-route"></div>`);
    add(`<div id="phud-right">
      <div class="sec"><div class="phud-sc">THE MARCH</div><div id="phud-march"></div></div>
      <div class="sec"><div class="phud-sc">WHERE YOU ARE</div><div id="phud-where"></div></div>
      <div id="phud-logbox">
        <div id="phud-tabs"><button type="button" class="phud-btn on" data-t="journal">Journal</button><button type="button" class="phud-btn" data-t="chat">Party chat</button></div>
        <div id="phud-log"></div>
        <label id="phud-say">Say to the party<input type="text" id="phud-say-in" placeholder="Type and press Enter" maxlength="500"></label>
      </div></div>`);
    add(`<div id="phud-bar"></div>`);

    $('phud-head').addEventListener('click', e => { const sc = e.target.closest('[data-scale]'); if (sc){ if (H.setScale) H.setScale(sc.dataset.scale); return; } const b = e.target.closest('[data-k]'); if (b) key(b.dataset.k); });
    window.addEventListener('gcc-subhex-shown', () => { syncScale(); drawToken(); });
    $('march-toggle').onclick=()=>{
      const on=$('phud-right').classList.toggle('march-open');
      $('march-toggle').setAttribute('aria-expanded',String(on));
    };
    document.addEventListener('pointerdown',e=>{
      if(!e.target.closest('#march-toggle,#phud-right')&&$('phud-right')?.classList.contains('march-open'))$('march-toggle').click();
    });
    $('phud-menu-btn').addEventListener('click', e => { e.stopPropagation(); toggleMenu(); });
    $('phud-menu').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) menu(b.dataset.m); });
    document.addEventListener('click', e => { if (!e.target.closest('#phud-menu') && !e.target.closest('#phud-menu-btn')) $('phud-menu').classList.remove('on'); });
    $('phud-unit').addEventListener('click', () => key('c'));
    $('phud-zoom').addEventListener('click', e => {
      const b = e.target.closest('[data-z]'); if (!b) return;
      if (b.dataset.z === 'in') H.zoom(1.25); else if (b.dataset.z === 'out') H.zoom(0.8); else H.focus();
    });
    $('phud-tabs').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) setTab(b.dataset.t); });
    $('phud-say-in').addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      const t = e.target.value.trim(); if (!t) return;
      e.target.value = '';
      say(t, 'chat');
      if (tab !== 'chat') setTab('chat');
    });
    $('phud-bar').addEventListener('click', e => { const b = e.target.closest('[data-b]'); if (b && !b.disabled) bar(b.dataset.b, b.dataset.v); });
    $('phud-bar').addEventListener('change', e => { if (e.target.id === 'phud-pace') pace = e.target.value; });
    $('phud-frames').addEventListener('click', e => { const f = e.target.closest('[data-pc]'); if (f) openSheet(f.dataset.pc); });
    $('phud-sheet').addEventListener('click', e => {
      const b = e.target.closest('[data-s]'); if (!b) return;
      if (b.dataset.s === 'close') closeSheet();
      else if (b.dataset.s === 'crown') passCrown(sheetFor);
      else if (b.dataset.s === 'full') key('c');
    });
    $('phud-dlg').addEventListener('click', e => {
      if (e.target.id === 'phud-dlg' || e.target.closest('[data-dlg="close"]')){ $('phud-dlg').classList.remove('on'); return; }
      const b = e.target.closest('[data-inv]'); if (b) sendInvite(b.dataset.inv, b);
      const c = e.target.closest('[data-cancel]'); if (c) cancelInvite(c.dataset.cancel);
    });
    window.addEventListener('gh-journey', () => mirrorJourney());
    window.addEventListener('gh-journey-plan', () => mirrorPlan());
    GCCLifecycle.listen(window,'keydown', e => {
      if (!document.body.classList.contains('phud')) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (['c', 'i', 'p', 'm', 'j', 'l'].includes(k)){ e.preventDefault(); e.stopImmediatePropagation(); key(k); }
    }, true);
  }

  function toggleMenu(){
    const m = $('phud-menu'), b = $('phud-menu-btn').getBoundingClientRect();
    m.style.top = (b.bottom + 6) + 'px';
    m.style.right = (window.innerWidth - b.right) + 'px';
    m.querySelector('[data-m="gm"]').style.display = gm ? '' : 'none';
    m.querySelector('[data-m="leave"]').style.display = party ? '' : 'none';
    m.classList.toggle('on');
  }

  function menu(m){
    $('phud-menu').classList.remove('on');
    if (m === 'account') $('map-game').click();
    else if (m === 'game') location.href = ADNDWhere.link('adnd-game.html?enter=1',charId);
    else if (m === 'sheet') key('c');
    else if (m === 'corner') location.href = 'index.html';
    else if (m === 'leave') bar('leave');
    else if (m === 'gm'){ try { localStorage.setItem(OFF_KEY, '1'); } catch (e) {} show(false); H.badge(); }
  }

  function key(k){
    if ((k==='c'||k==='i') && window.GHTravel?.openActor(charId,'',k==='i'?'inv':'sheet'))return;
    if (k === 'c' || k === 'i') location.href = 'adnd.html?id=' + encodeURIComponent(charId);
    else if (k === 'p' && window.GCCSidebar){window.GCCSidebar.select('actors');}
    else if (k === 'p'){ framesOpen = !framesOpen; $('phud-frames').style.display = framesOpen ? '' : 'none'; headButtons(); }
    else if (k === 'j'){ setTab('journal'); $('phud-say-in').focus(); }
  }

  function headButtons(){
    document.querySelectorAll('#phud-head [data-k="p"]').forEach(b => b.classList.toggle('on', framesOpen));
  }

  function setTab(t){
    tab = t;
    document.querySelectorAll('#phud-tabs [data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    renderLog();
  }

  function show(on){
    const was = document.body.classList.contains('phud');
    document.body.classList.toggle('phud', !!on);
    H?.refreshPartyTag?.();
    if (was !== !!on){ try { H.relayout(); } catch (e) {} }
    if (on) render();
    H?.refreshTrek?.();
    drawToken();
  }

  // ── what the party shows ──
  const myCard = () => cards[charId] || null;
  const leaderId = () => party && party.leader;
  const leaderCard = () => cards[leaderId()] || null;
  const leaderName = () => first((leaderCard() || {}).name) || 'The leader';
  const amLeader = () => !!party && leaderId() === charId;
  const abs = () => party && party.clock && Number.isFinite(party.clock.abs) ? party.clock.abs : null;
  const atHex = () => {
    const h = party && party.at && party.at.hex;
    const m = /^(\d+),(\d+)$/.exec(String(h || ''));
    return m ? { col: +m[1], row: +m[2], sub: party.at.sub || null } : null;
  };
  const hereAt = () => { const here = H.partyHex(), at = { hex: here.col + ',' + here.row }, sub = H.partySubKey ? H.partySubKey() : null; if (sub) at.sub = sub; return at; };
  const alive = x => x && x.status !== 'dead' && !(Number.isFinite(+x.hp) && +x.hp <= 0 && x.hp !== '');
  function bodies(){
    let n = 0;
    ADNDMembership.travellers(party).forEach(id => { const c = cards[id]; n++; if (c) (c.followers || []).forEach(f => { if (alive(f)) n++; }); });
    return n;
  }

  function hpBar(hp, mx, sm){
    const h = Number(hp), m = Number(mx) || 0;
    const w = m > 0 && Number.isFinite(h) ? Math.max(0, Math.min(100, h / m * 100)) : 0;
    const txt = (Number.isFinite(h) ? h : '—') + ' / ' + (m || '—');
    return `<div class="phud-hp${sm ? ' sm' : ''}"><i style="width:${w}%"></i><span>${esc(txt)}</span></div>`;
  }

  function port(name, portrait, cls, crown){
    const inner = portrait ? `<img src="${esc(portrait)}" alt="">` : esc(String(name || '?').charAt(0).toUpperCase());
    return `<span class="phud-port ${cls}">${inner}${crown ? '<span class="cr">' + CROWN + '</span>' : ''}</span>`;
  }

  function xpFrac(c){
    const tot = (+(c.xpTotal || 0)) + (+(c.xpTotal2 || 0)) + (+(c.xpTotal3 || 0));
    let nx = +c.xpNextLevel || 0;
    if (!nx && window.ADNDClassData && ADNDClassData.XP_TABLE){
      const k = String(c.characterClass || '').toLowerCase().split('/')[0].trim().replace(/[\s-]+/g, '_');
      const T = ADNDClassData.XP_TABLE[k], lv = +(c.level || 1);
      nx = T && T[lv] != null ? T[lv] : 0;
    }
    return nx ? Math.max(0, Math.min(1, tot / nx)) : 0;
  }

  function gp(c){
    const v = (+(c.wealthCP || 0)) / 100 + (+(c.wealthSP || 0)) / 10 + (+(c.wealthEP || 0)) / 2 + (+(c.wealthGP || 0)) + (+(c.wealthPP || 0)) * 5;
    return Math.round(v * 100) / 100;
  }

  function hpOf(c){ return (c.hpCurrent !== '' && c.hpCurrent != null) ? +c.hpCurrent : +(c.hpMax || 0); }
  const clsText = (cls, lv) => (cap(cls) + (lv ? ' ' + lv : '')).trim();

  function renderUnit(){
    const c = pc, card = myCard() || {};
    const move = Number.isFinite(+card.move) && +card.move > 0 ? +card.move + '″' : '—';
    $('phud-unit').innerHTML = port(c.characterName, c.portrait, 'big', amLeader())
      + `<span class="phud-col"><span style="display:flex;align-items:baseline;gap:8px"><b style="font-family:Cinzel,serif;font-size:15px;color:#f4ead2">${esc(c.characterName || 'Unnamed')}</b><span style="font-size:12px;color:#a8977a">${esc(clsText(c.characterClass, c.level))}</span></span>`
      + hpBar(hpOf(c), c.hpMax)
      + `<div class="phud-xp"><i style="width:${Math.round(xpFrac(c) * 100)}%"></i></div>`
      + `<span class="phud-stats"><span>AC <b>${esc(c.ac || '—')}</b></span><span><b>${esc(gp(c))}</b> gp</span><span>Move <b>${esc(move)}</b></span><span style="margin-left:auto;color:#8f8066">C · sheet</span></span></span>`;
  }

  function renderFrames(){
    const roster = ADNDMembership.travellers(party);
    const pcs = roster.filter(id => id !== charId);
    pcs.sort((a, b) => (a === leaderId() ? -1 : b === leaderId() ? 1 : roster.indexOf(a) - roster.indexOf(b)));
    let h = `<div class="phud-sc">PARTY · ${bodies()}<span class="r">${CROWN} ${esc(amLeader() ? 'You lead' : leaderName() + ' leads')}</span></div>`;
    pcs.forEach(id => {
      const c = cards[id] || {}, lead = id === leaderId(), away = P().isAway(c);
      const st = c.status === 'dead' ? '<span class="phud-away">● fallen</span>' : c.ready ? '<span class="phud-on">● ready</span>' : away ? '<span class="phud-away">● away</span>' : '<span class="phud-on">● online</span>';
      const flag = c.wait ? ' · asks to wait' : '';
      h += `<div class="phud-fr pc${c.ready ? ' ready' : ''}" data-pc="${esc(id)}" title="Open ${esc(first(c.name) || 'their')} sheet">${port(c.name, null, 'sm', lead)}<span class="phud-col col"><span class="n"><b>${esc(c.name || 'Someone')}</b><span class="c">${esc(clsText(c.cls, c.level))}</span><span class="s">${st}</span></span>`
        + hpBar(c.hp, c.hpMax, true)
        + `<span class="sub">Player${c.player ? ' · ' + esc(c.player) : ''}${lead ? ' · leader' : ''}${esc(flag)}</span></span></div>`;
    });
    P().followerRows(cards, roster).forEach(r => {
      const label = r.count > 1 ? String(r.count) : String(r.name || '?').charAt(0).toUpperCase();
      h += `<div class="phud-fr"><span class="phud-port sm f">${esc(label)}</span><span class="phud-col col"><span class="n"><b>${esc(r.name)}</b><span class="c">${esc(r.type === 'henchman' ? r.role : r.roleLine)}</span><span class="s"></span></span>`
        + hpBar(r.hp, r.hpMax, true) + `<span class="sub">${esc(r.sub)}</span></span></div>`;
    });
    if (!pcs.length && !P().followerRows(cards, roster).length) h += `<div class="phud-fr"><span class="sub">${amLeader() ? 'No one else yet. Invite other players\' characters from the bar below.' : 'No one else yet.'}</span></div>`;
    $('phud-frames').innerHTML = h;
  }


  function activePace(){
    return P().pace(Object.fromEntries(ADNDMembership.travellers(party).filter(id=>cards[id]).map(id=>[id,cards[id]])));
  }
  function pacePlan(){
    const pace = window.GHTravel?.pace()||activePace();
    const here = atHex();
    const road = here ? H.onRoad(here.col, here.row) : false;
    const terr = here ? H.terrain(here.col, here.row) : null;
    const per = pace ? P().milesPerDay(pace.move, road ? 'normal' : (terr && terr.difficulty) || 'normal') : null;
    return { pace, road, terr, per };
  }

  function routeInfo(){
    const pl = party && party.plan, a = atHex();
    if (!pl || !pl.to || !a) return null;
    const m = /^(\d+),(\d+)$/.exec(String(pl.to)); if (!m) return null;
    const to = { col: +m[1], row: +m[2] };
    const hexes = Number.isFinite(+pl.hexes) ? +pl.hexes : H.distance(a.col, a.row, to.col, to.row);
    const miles = Number.isFinite(+pl.miles) ? +pl.miles : hexes * 30;
    const pp = pacePlan();
    const days = Number.isFinite(+pl.days) && +pl.days > 0 ? Math.ceil(+pl.days) : pp.per ? Math.ceil(miles / pp.per) : null;
    return { to, hexes, miles, days, name: pl.toName || H.hexName(to.col, to.row) };
  }


  function renderPlan(){
    const el = $('phud-plan'), pl = party && party.plan, r = routeInfo();
    const on = !!(pl && r && !amLeader() && !(party && party.journey) && !sheetFor);
    el.classList.toggle('on', on);
    if (!on) return;
    const how = pl.byRoad ? 'along the road' : 'across country';
    el.innerHTML = `<div class="phud-sc">${CROWN}THE LEADER'S PLAN</div>`
      + `<div class="a">${esc(leaderName())} will set off for ${esc(r.name)} ${how}, ${esc(String(pl.pace || 'normal').toLowerCase())} pace.</div>`
      + `<div class="b">Mark yourself ready, or ask him to wait. The party moves when he says so.</div>`;
  }


  function kv(k, v){ return `<div class="phud-kv"><span>${esc(k)}</span><span>${esc(v)}</span></div>`; }

  function renderMarch(){
    const pp = pacePlan(), r = routeInfo(), j = party && party.journey;
    let h = kv('Leader', amLeader() ? leaderName() + ' (you)' : leaderName());
    h += kv('Heading for', j && j.toName ? j.toName + (Number.isFinite(+j.miles) ? ' · ' + j.miles + ' mi' : '') : r ? r.name + ' · ' + r.miles + ' mi' + (party.plan.byRoad ? ' by road' : '') : '—');
    h += kv('Pace', cap((party && party.plan && party.plan.pace) || 'normal') + (pp.pace ? ' · slowest is ' + pp.pace.move + '″' : ''));
    h += kv('Per day', pp.per ? (Math.round(pp.per * 10) / 10) + ' mi ' + (pp.road ? 'on the road' : 'in ' + String((pp.terr && pp.terr.label) || 'the wilds').toLowerCase()) : '—');
    h += kv('Today', j ? 'Day ' + (j.day || 1) + (j.pauseReason === 'encounter' ? ' · stopped: an encounter' : j.pauseReason ? ' · halted' : ' · on the road') + (Number.isFinite(+j.days) ? ' of about ' + Math.ceil(+j.days) : '') : 'Not under way');
    const fed = Object.values(cards).filter(c => Number.isFinite(+c.rations));
    if (fed.length){ const lo = fed.reduce((a, b) => (+b.rations < +a.rations ? b : a)); h += kv('Rations', 'Fewest: ' + first(lo.name) + ', ' + lo.rations + ' day' + (+lo.rations === 1 ? '' : 's')); }
    $('phud-march').innerHTML = h;
  }


  function renderWhere(){
    const a = atHex();
    if (!a){ $('phud-where').innerHTML = kv('Hex', '—'); return; }
    const lm = H.landmark(a.col, a.row), t = H.terrain(a.col, a.row), area = H.area(a.col, a.row);
    const roads = H.onRoad(a.col, a.row);
    $('phud-where').innerHTML = kv('Hex', (lm ? lm + ' · ' : '') + H.hexId(a.col, a.row))
      + kv('Terrain', ((t && t.label) || '—') + (area ? ' · ' + area : ''))
      + kv('On a road', roads ? 'Yes' : 'No');
  }

  function renderLog(){
    const box = $('phud-log'); if (!box) return;
    const rows = log.filter(x => (tab === 'chat' ? x.kind === 'chat' : x.kind === 'note'));
    if (!rows.length){ box.innerHTML = `<div class="d">${tab === 'chat' ? 'Nothing said yet.' : 'Nothing yet.'}</div>`; return; }
    const stick = box.scrollTop + box.clientHeight >= box.scrollHeight - 8;
    box.innerHTML = rows.map(x => {
      const d = Number.isFinite(x.abs) ? `<span class="d">${esc(P().dayText(x.abs))}</span> · ` : '';
      return tab === 'chat' ? `<div>${d}<b>${esc(first(x.name) || 'Someone')}:</b> ${esc(x.text)}</div>` : `<div>${d}${esc(x.text)}</div>`;
    }).join('');
    if (stick) box.scrollTop = box.scrollHeight;
  }

  function renderBar(){
    const me = myCard() || {}, j = party.journey;
    let h;
    if (amLeader()){
      const rest = ADNDMembership.travellers(party).filter(id => id !== charId).map(id => cards[id] || {});
      const ready = rest.filter(c => c.ready).length, wait = rest.filter(c => c.wait).map(c => first(c.name));
      if (j){
        h = `<div class="who">${CROWN} On the road to ${esc(j.toName || 'the destination')} · day ${esc(j.day || 1)}${j.pauseReason === 'encounter' ? ' · stopped by an encounter' : j.pauseReason ? ' · halted' : ''}</div>`
          + (stale()
            ? `<button type="button" class="phud-big gold" data-b="goon">Go on to ${esc(j.toName || 'the destination')}</button>`
            : `<button type="button" class="phud-big gold" data-b="log">Journey log</button>`)
          + `<button type="button" class="phud-big" data-b="halt">Halt here</button>`;
      } else {
        const r = routeInfo();
        h = `<div class="who">${CROWN} You lead${rest.length ? ' · ' + ready + ' of ' + rest.length + ' ready' : ''}${wait.length ? ' · ' + esc(wait.join(', ')) + ' asks to wait' : ''}</div>`
          + `<button type="button" class="phud-big${r ? ' gold' : ''}" data-b="setoff"${r ? '' : ' disabled title="Plan a route first"'}>${r ? 'Set off for ' + esc(r.name) : 'Set off'}</button>`
          + `<button type="button" class="phud-big" data-b="plan">Plan route</button>`
          + `<label>Pace<select id="phud-pace"><option value="normal"${pace === 'normal' ? ' selected' : ''}>Normal</option><option value="forced" disabled title="Comes with your forced march rules">Forced march</option><option value="cautious" disabled title="Comes with your cautious pace rules">Cautious</option></select></label>`
          + `<button type="button" class="phud-big" data-b="camp">Rest a full day</button>`
          + `<button type="button" class="phud-big" data-b="invite">Invite</button>`;
      }
    } else if (j){
      h = `<div class="who">${CROWN} ${esc(leaderName())} leads — on the road to ${esc(j.toName || 'the destination')}, day ${esc(j.day || 1)}${j.pauseReason === 'encounter' ? ' · stopped by an encounter' : ''}</div>`;
    } else {
      h = `<div class="who">${CROWN} ${esc(leaderName())} leads — the party moves when he says so</div>`
        + `<button type="button" class="phud-big ${me.ready ? 'on' : 'gold'}" data-b="ready">${me.ready ? 'Ready ✓' : "I'm ready"}</button>`
        + `<button type="button" class="phud-big${me.wait ? ' on' : ''}" data-b="wait">${me.wait ? 'Asked to wait' : 'Ask to wait'}</button>`
        + `<button type="button" class="phud-big" data-b="leave">Leave the party</button>`;
    }
    $('phud-bar').innerHTML = h;
    H?.refreshTrek?.();
  }


  function render(){
    if (!party || !pc) return;
    const a = abs();
    $('phud-date').textContent = a != null ? P().dateText(a) + ' · ' + P().partOfDay(a) : '';
    renderUnit(); renderFrames(); headButtons(); renderPlan(); renderSheet(); renderMarch(); renderWhere(); renderLog(); renderBar(); scale(); drawToken();
  }

  // ── a member's read-only sheet (board 7) ──
  function openSheet(id){ if(window.GHTravel?.openActor(id))return; sheetFor = sheetFor === id ? null : id; renderSheet(); renderPlan(); }
  function closeSheet(){ sheetFor = null; renderSheet(); renderPlan(); }
  function renderSheet(){
    const box = $('phud-sheet'); if (!box) return;
    const c = sheetFor && cards[sheetFor];
    if (!c || !(party.members || {})[sheetFor]){ sheetFor = null; box.classList.remove('on'); return; }
    const sh = c.sheet || {}, mine = (party.members || {})[sheetFor] === uid();
    const ab = ['str', 'int', 'wis', 'dex', 'con', 'cha'].map(k => `<div><span>${k.toUpperCase()}</span><b>${esc(sh[k] != null && sh[k] !== '' ? sh[k] : '—')}</b></div>`).join('');
    let rows = kv('Hit points', (Number.isFinite(+c.hp) ? c.hp : '—') + ' of ' + (c.hpMax || '—'));
    rows += kv('Armour class', (c.ac || '—') + (sh.armour ? ' · ' + sh.armour : ''));
    if (sh.weapon) rows += kv('Weapon', sh.weapon);
    if (sh.spells && sh.spells.length) rows += kv('Spells memorised', sh.spells.join(', '));
    if (Number.isFinite(+sh.load) || Number.isFinite(+c.move)) rows += kv('Carrying', (Number.isFinite(+sh.load) ? (Math.round(+sh.load*10)/10) + ' lb' : '—') + (Number.isFinite(+c.move) ? ' · ' + c.move + '″ move' : ''));
    if (Number.isFinite(+c.rations)) rows += kv('Rations', c.rations + ' day' + (+c.rations === 1 ? '' : 's'));
    const who = [clsText(c.cls, c.level), c.race ? String(c.race).toLowerCase() : '', sh.align ? String(sh.align).toLowerCase() : '', mine ? 'your character' : (c.player ? c.player + "'s character" : '')].filter(Boolean).join(' · ');
    const crown = amLeader() && sheetFor !== leaderId() ? `<button type="button" class="phud-btn" data-s="crown">Pass the crown</button>` : '';
    box.innerHTML = `<div class="hd"><div style="display:flex;flex-direction:column"><b>${esc(c.name || 'Someone')}</b><span>${esc(who)}</span></div><button type="button" class="x" data-s="close" aria-label="Close sheet">×</button></div>`
      + `<div class="ab">${ab}</div><div class="kvs">${rows}</div>`
      + `<div class="ft">${mine ? 'Your character' : "Another player's character — read only"}${crown}${mine ? '<button type="button" class="phud-btn" data-s="full">Full sheet</button>' : ''}</div>`;
    box.classList.add('on');
  }

  async function passCrown(id){
    if (!amLeader() || !id || id === charId) return;
    const c = cards[id] || {};
    try {
      await P().passLead(campId, partyId, id);
      say(first(pc.characterName) + ' passed the crown to ' + first(c.name) + '.', 'note');
      closeSheet();
    } catch (err){ console.error(err); H.toast('The crown did not pass. Try again.'); }
  }

  // ── invitations (leader) ──
  async function openInvite(){
    const dlg = $('phud-dlg'); $('phud-dlg-t').textContent = 'Invite to the party';
    $('phud-dlg-b').innerHTML = '<div class="note">Looking up the campaign roster…</div>';
    dlg.classList.add('on');
    try {
      const [ros, open] = await Promise.all([P().roster(campId), P().invitations(campId, partyId)]);
      const inParty = party.members || {}, pending = {}; open.forEach(i => { pending[i.charId] = i; });
      const list = ros.filter(r => !inParty[r.charId]);
      let h = '<div class="note">An invitation goes to the character\'s player. They join from their world map, standing where the party stands.</div>';
      if (!list.length) h += '<div class="note">Everyone on the roster is already in the party.</div>';
      list.forEach(r => {
        const p = pending[r.charId];
        h += `<div class="row"><span class="phud-port sm">${esc(String(r.name).charAt(0).toUpperCase())}</span><span class="who"><b>${esc(r.name)}</b><span>${esc(clsText(r.cls, r.level))}${r.player ? ' · ' + esc(r.player) : ''}</span></span>`
          + (p ? `<span class="phud-tag">Invited</span><button type="button" class="phud-btn" data-cancel="${esc(r.charId)}">Withdraw</button>` : `<button type="button" class="phud-btn" data-inv="${esc(r.charId)}" data-uid="${esc(r.uid)}" data-name="${esc(r.name)}">Invite</button>`)
          + `</div>`;
      });
      $('phud-dlg-b').innerHTML = h;
    } catch (err){ console.error(err); $('phud-dlg-b').innerHTML = '<div class="note">Could not read the campaign roster.</div>'; }
  }
  async function sendInvite(id, btn){
    btn.disabled = true;
    try {
      await P().invite(campId, partyId, id, btn.dataset.uid, (first(pc.characterName) || 'The') + "'s party");
      say(first(pc.characterName) + ' invited ' + first(btn.dataset.name) + ' to join the party.', 'note');
      openInvite();
    } catch (err){ console.error(err); btn.disabled = false; H.toast('That invitation did not go through.'); }
  }
  async function cancelInvite(id){
    try { await P().decline(campId, partyId, id); openInvite(); } catch (err){ console.error(err); }
  }

  // ── the leader's journey, mirrored into the party ──
  function slowest(){return (window.GHTravel?.pace()||activePace())?.move??null;}
  function mirrorPlan(){
    if (!amLeader() || !party || party.journey) return;
    const j = H.journey(); if (!j || j.status !== 'planning' || j.impassable) return;
    const a = atHex(); const t = /^(\d+),(\d+)$/.exec(j.to);
    const plan = { to: j.to, toName: j.toName, hexes: j.hexes, miles: j.miles, days: j.days, pace,
      byRoad: !!(a && t && H.onRoad(a.col, a.row) && H.onRoad(+t[1], +t[2])) };
    const sig = 'plan:' + JSON.stringify(plan); if (sig === lastSent) return; lastSent = sig;
    P().move(campId, partyId, { plan }).catch(err => console.error(err));
  }
  function checksKey(){return ADNDWhere.scoped('gh-checks','party-'+partyId);}
  function checks(){return GHClock.read(checksKey()).slice(-24);}
  function mirrorJourney(jj){
    if (!amLeader() || !party) return;
    const j = jj || H.journey(); if (!j || j.status === 'planning') return;
    const here = H.partyHex(), at = hereAt();
    const clockAbs = Math.max(abs() || 0, Number.isFinite(j.abs) ? j.abs : 0);
    const done = j.status === 'arrived' || j.status === 'aborted';
    const journey = done ? null : { to: j.to, toName: j.toName, miles: j.miles, days: j.days, day: j.day, status: j.status, pauseReason: j.pauseReason || null, sub: j.sub || null, flight:!!j.flight };
    const change = { at, clockAbs, journey, checks:checks() };
    if (done) change.plan = null;
    const sig = JSON.stringify(change); if (sig === lastSent) return;
    const wasMoving = !!party.journey;
    lastSent = sig;
    P().move(campId, partyId, change).then(() => {
      if (done && wasMoving) say(j.status === 'arrived' ? 'The party arrived at ' + j.toName + '.' : 'The party halted at ' + H.hexName(here.col, here.row) + '.', 'note');
    }).catch(err => console.error(err));
  }

  // The party record says it is on the road but this page has no journey running — the map ended it before the
  // party had loaded (the record never heard), or it was started in another browser. If this page ended that journey,
  // write the ending now; otherwise the bar offers to go on or halt (stale()).
  function stale(){ return !!(party && party.journey && !(H.journey() && H.journey().status !== 'planning')); }
  function reconcile(){
    if (!amLeader() || !stale()) return;
    const last = H.lastJourney && H.lastJourney();
    if (last && (last.status === 'arrived' || last.status === 'aborted') && last.to === party.journey.to) mirrorJourney(last);
  }

  // ── a day in camp: the party's date moves on a day; each member's page heals its own character ──
  function healFromRest(){
    if (!party || !pc) return;
    const key = 'gcc-party-rested-' + partyId + '-' + charId, got = Number(party.rested) || 0;
    let had = null; try { had = localStorage.getItem(key); } catch (e) {}
    try { localStorage.setItem(key, String(got)); } catch (e) {}
    if (had == null) return;
    const days = got - Number(had); if (!(days > 0)) return;
    try {
      const K = (typeof GCC !== 'undefined' && GCC.KEYS && GCC.KEYS.add1eChars) || 'gcc-add1e-chars';
      const list = (typeof GCC !== 'undefined' && GCC.load) ? (GCC.load(K) || []) : (JSON.parse(localStorage.getItem(K)) || []);
      const c = list.find(x => String(x._id) === charId);
      if (c){
        const mx = +(c.hpMax || 0), now = (c.hpCurrent !== '' && c.hpCurrent != null) ? +c.hpCurrent : mx;
        if (now > -10 && now < mx){ c.hpCurrent = Math.min(mx, now + days); c._saved = Date.now(); if (typeof GCC !== 'undefined' && GCC.save) GCC.save(K, list); else localStorage.setItem(K, JSON.stringify(list)); Object.assign(pc, { hpCurrent: c.hpCurrent }); }
      }
      const rk = 'gcc-retinue-' + charId, ret = JSON.parse(localStorage.getItem(rk) || 'null');
      if (ret && Array.isArray(ret.members)){
        ret.members.forEach(m => {
          if(!ADNDMembership.withPC(m,charId))return;
          if (m.kind === 'henchman' && m.ch){ const mx = +m.ch.hpMax || 0, h = (m.ch.hpCurrent !== '' && m.ch.hpCurrent != null) ? +m.ch.hpCurrent : mx; if (h > 0 && h < mx) m.ch.hpCurrent = Math.min(mx, h + days); }
          else { const mx = +m.hpMax || 0, h = m.hp != null ? +m.hp : mx; if (h > 0 && h < mx) m.hp = Math.min(mx, h + days); }
        });
        localStorage.setItem(rk, JSON.stringify(ret));
      }
      if(Number.isFinite(abs()))GHCamp.finish(abs()-1440,abs());
      refreshCard();
      H.toast('A day in camp: ' + (first(pc.characterName) || 'you') + ' and company heal ' + days + ' hp.');
    } catch (e){ console.error(e); }
  }


  // ── on the map ──
  function scale(){
    const el = document.querySelector('#phud-scale .bar'); if (!el || !H) return;
    const pxMile = H.pxPerMile();
    const steps = [1, 2, 3, 5, 10, 15, 20, 30, 60, 90, 150, 300, 600];
    let st = steps[steps.length - 1];
    for (const s of steps){ if (s * 3 * pxMile >= 100){ st = s; break; } }
    const seg = st * pxMile;
    let h = '';
    for (let i = 0; i < 3; i++) h += `<i style="left:${(i * seg).toFixed(1)}px;width:${seg.toFixed(1)}px;background:${i % 2 ? '#efe6c6' : '#1b140c'}"></i>`;
    for (let i = 0; i <= 3; i++) h += `<span style="left:${(i * seg).toFixed(1)}px">${i * st}${i === 3 ? ' mi' : ''}</span>`;
    el.style.width = (3 * seg).toFixed(1) + 'px';
    el.innerHTML = h;
  }

  function el(tag, attrs, parent){
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function stack(g, n, big, crown, label){
    const r = big ? 15 : 13;
    if (big) el('circle', { cx: 0, cy: 0, r: 26, fill: 'rgba(226,180,92,.22)' }, g);
    el('circle', { cx: -8, cy: -4, r, fill: '#3d3328', stroke: '#cdbf9f', 'stroke-width': 2 }, g);
    el('circle', { cx: -4, cy: -2, r, fill: '#3d3328', stroke: '#cdbf9f', 'stroke-width': 2 }, g);
    el('circle', big ? { cx: 0, cy: 0, r: 16, fill: '#4a3720', stroke: '#e2b45c', 'stroke-width': 3 } : { cx: 0, cy: 0, r, fill: '#4a3d2f', stroke: '#eadfc6', 'stroke-width': 2 }, g);
    const t = el('text', { x: 0, y: big ? 5.5 : 4.5, 'text-anchor': 'middle', 'font-weight': 700, 'font-size': big ? 15 : 13, fill: big ? '#e2b45c' : '#f4ead2' }, g);
    t.textContent = String(n);
    if (crown) el('path', { d: 'M-10.4 -21.7 l4 6 l6.4 -8 l6.4 8 l4 -6 l-2 11 h-16.8 z', fill: '#e2b45c', stroke: '#1b140c', 'stroke-width': 1.2 }, g);
    if(!label) return;
    const lt = el('text', { x: big ? 22.6 : 20, y: 4.3, 'font-family': 'Alegreya, serif', 'font-size': big ? 13 : 12, 'font-weight': 700, fill: '#1c140b', stroke: '#efe6c6', 'stroke-width': big ? 3.5 : 3, 'stroke-linejoin': 'round', style: 'paint-order:stroke' }, g);
    lt.textContent = label;
  }

  function syncScale(){
    const s = H && H.scale ? H.scale() : 'world';
    document.querySelectorAll('#phud-head [data-scale]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.scale === s)));
  }
  function drawToken(){
    if (!H) return;
    if (H.setMove && cards) H.setMove(slowest());
    syncScale();
    const here = (c, r) => H.partyStage ? H.partyStage(c, r) : H.stagePos(c, r);
    const svg = H.svg(); if (!svg) return;
    let g = svg.querySelector('#phud-token');
    const on = document.body.classList.contains('phud') && party;
    H.refreshPartyTag?.();
    if (!on){ if (g) g.remove(); const r = $('phud-route'); if (r) r.classList.remove('on'); return; }
    if (!g){ g = el('g', { id: 'phud-token', 'pointer-events': 'none' }); }
    svg.appendChild(g);
    g.innerHTML = '';
    const k = 1 / Math.max(.05, H.zoomLevel());
    others.forEach(o => {
      if (o.id === partyId) return;
      const m = /^(\d+),(\d+)$/.exec(String(o.at && o.at.hex || '')); if (!m) return;
      const p = H.stagePos(+m[1], +m[2]);
      const og = el('g', { transform: `translate(${p.x.toFixed(1)},${p.y.toFixed(1)}) scale(${k})` }, g);
      stack(og, (o.roster || []).length, false, false, 'Party of ' + (o.roster || []).length);
    });
    const a = atHex();
    const r = routeInfo(), lab = $('phud-route');
    if (a && r && !party.journey && !H.previewingWalk?.()){
      const p0 = here(a.col, a.row);
      const points=party.plan?.line?.split(' ').map(pair=>H.walkPoint(...pair.split(',').map(Number)));
      const p1=points?.at(-1) || H.stagePos(r.to.col,r.to.row);
      const d=points?.length ? points.map((pt,i)=>(i?'L':'M')+pt.x+' '+pt.y).join(' ') : `M${p0.x} ${p0.y} L${p1.x} ${p1.y}`;
      el('path', { d, stroke: '#1b140c', 'stroke-width': 5 * k, 'stroke-linecap': 'round', opacity: .55 }, g);
      el('path', { d, stroke: '#e2b45c', 'stroke-width': 2.5 * k, 'stroke-dasharray': `${8 * k} ${6 * k}`, 'stroke-linecap': 'round' }, g);
      el('circle', { cx: p1.x, cy: p1.y, r: 5 * k, fill: '#e2b45c', stroke: '#1b140c', 'stroke-width': 1.5 * k }, g);
      // A small tag beside the destination while the route is being planned; on the road The March panel says it all.
      if (party && party.journey) lab.classList.remove('on');
      else {
        const s = H.toScreen(p1.x, p1.y);
        lab.style.left = s.x + 'px'; lab.style.top = s.y + 'px';
        lab.textContent = `${r.name} · ${r.miles} mi${r.days ? ' · about ' + r.days + ' day' + (r.days === 1 ? '' : 's') : ''}`;
        lab.classList.add('on');
      }
    } else lab.classList.remove('on');
    if (a){
      const p = here(a.col, a.row);
      const mg = el('g', { transform: `translate(${p.x.toFixed(1)},${p.y.toFixed(1)}) scale(${k})` }, g);
      stack(mg, bodies(), true, true, H.refreshPartyTag ? null : (amLeader() ? 'Your' : leaderName() + "'s") + ' party · ' + bodies());
    }
  }

  // ── writes ──
  function say(text, kind){
    if (!partyId) return Promise.resolve();
    return P().say(campId, partyId, charId, pc.characterName || '', text, kind, abs()).catch(err => { console.error(err); H.toast('Could not send that to the party.'); });
  }

  async function bar(b, v){
    const me = myCard() || {}, nm = first(pc.characterName) || 'Someone';
    try {
      if (b === 'ready'){
        const on = !me.ready;
        await P().setReady(campId, partyId, charId, on, false);
        if (on) say(nm + ' is ready.', 'note');
      } else if (b === 'wait'){
        const on = !me.wait;
        await P().setReady(campId, partyId, charId, false, on);
        if (on) say(nm + ' asks the party to wait.', 'note');
      } else if (b === 'enter'){
        const pl = (H.places(atHex().col, atHex().row) || []).find(x => x.scene === v); if (!pl) return;
        if(!ADNDWhere.arrive(charId,pl.scene,pl.entrance))return H.toast('Could not save your location. You are still on the map.');
        try{await say(nm + ' went into ' + pl.name + '.', 'note');}catch(e){console.warn(e)}
        location.href = ADNDWhere.link('adnd-game.html?enter=1',charId);
      } else if (b === 'plan'){
        H.toast('Click the hex the party should travel to.');
        H.pick((c,r,event)=>{
          if (!amLeader() || !party || party.journey) return;
          if (H.planWalk?.(event,plan=>{
            if (!amLeader() || !party || party.journey) return;
            P().move(campId,partyId,{plan:{...plan,pace}}).catch(()=>H.toast('Could not share the route.'));
          })) return;
          H.planJourney(c,r,Math.max(abs()||0,myClock()||0),slowest());
        });
      } else if (b === 'setoff'){
        const r = routeInfo(); if (!r) return;
        const walk=party.plan?.walk, start=Math.max(abs()||0,myClock()||0);
        const ok=walk ? H.setOffSub(walk.Q,walk.R,start,slowest(),walk) : H.setOff(r.to.col,r.to.row,start,slowest());
        if (!ok) return;
        (party.roster || []).forEach(id => { const c = cards[id]; if (id !== charId && c && (c.ready || c.wait)) P().clearReady(campId, partyId, id).catch(() => {}); });
        say('The party set off for ' + r.name + '.', 'note');
      } else if (b === 'halt'){
        if (stale()){
          // Nothing running here to stop: end the party's record of the journey where the party stands.
          const here = H.partyHex();
          lastSent = '';
          await P().move(campId, partyId, { at: hereAt(), journey: null, plan: null });
          say('The party halted at ' + H.hexName(here.col, here.row) + '.', 'note');
        } else H.halt();
      }
      else if (b === 'goon'){
        if(party.journey.flight){H.toast('Resume this flight in the browser that saved its route and resting times.');return;}
        // Pick the march up again from where the party stands, on the party's date.
        const m = /^(\d+),(\d+)$/.exec(String(party.journey.to || '')); if (!m) return;
        const sm = /^(-?\d+),(-?\d+)$/.exec(String(party.journey.sub || ''));
        const ok = sm && H.setOffSub ? H.setOffSub(+sm[1], +sm[2], Math.max(abs() || 0, myClock() || 0), slowest())
          : H.setOff(+m[1], +m[2], Math.max(abs() || 0, myClock() || 0), slowest());
        if (ok) say('The party went on toward ' + (party.journey.toName || 'its destination') + '.', 'note');
      }
      else if (b === 'log'){ H.showLog(); }
      else if (b === 'camp'){
        if(!amLeader()||party.journey)return;
        if(v!=='confirmed')return GHCamp.open();
        const a0 = Math.max(abs() || 0, myClock() || 0), hit = H.campChecks ? H.campChecks(a0, a0 + 1440) : null;
        if (hit){
          await P().move(campId, partyId, { clockAbs: hit.abs, checks:checks() });
          await say('The party made camp, and the camp was disturbed' + (hit.slot === 'night' ? ' in the night.' : '.'), 'note');
          try { const k = JSON.parse((globalThis.GHSave||localStorage).getItem(ADNDWhere.clockKey(charId)) || 'null'); if (k && k.year){ const t = Math.max(0, hit.abs - ((k.year * 364 + k.doy) * 1440 + k.min)); k.min += t; while (k.min >= 1440){ k.min -= 1440; k.doy++; if (k.doy >= 364){ k.doy -= 364; k.year++; } } (globalThis.GHSave||localStorage).setItem(ADNDWhere.clockKey(charId), JSON.stringify(k)); } } catch (e) {}
          hit.result.watch=GHCamp.interrupt(hit.abs,null,a0);
          if (H.stageCamp && H.stageCamp(hit)) return;
        } else {
          await P().move(campId, partyId, { clockAbs: a0 + 1440, checks:checks(), rested: (Number(party.rested) || 0) + 1 });
          say('The party made camp and rested a day.', 'note');
        }
      } else if (b === 'invite'){ openInvite(); }
      else if (b === 'leave'){
        const ok = window.GCCDialog ? await GCCDialog.confirm('Leave the party', 'Leave ' + esc(amLeader() ? 'your' : leaderName() + "'s") + ' party? ' + (amLeader() && (party.roster || []).length > 1 ? 'The crown passes to the player who joined earliest.' : ''), { okText: 'Leave', danger: true }) : window.confirm('Leave the party?');
        if (!ok) return;
        if ((party.roster || []).length > 1) await say(nm + ' left the party.', 'note');
        await P().leave(campId, partyId, charId);
        stop(); show(false); H.badge();
        H.toast('You left the party.');
      }
    } catch (err){
      console.error(err);
      H.toast(/travelling/.test(String(err && err.message)) ? 'Not while the party is on the move.' : 'That did not go through. Try again.');
    }
  }


  function playerName(){
    const u = typeof GCCAuth !== 'undefined' && GCCAuth.getUser ? GCCAuth.getUser() : null;
    return (u && (u.displayName || (u.email || '').split('@')[0])) || '';
  }

  // What this page knows of its own character; the game page adds movement, weapon, load and followers.
  function baseCard(){
    const card = { name: pc.characterName || 'Unnamed', race: pc.race || '', cls: pc.characterClass || '', level: pc.level || '', hp: hpOf(pc), hpMax: +(pc.hpMax || 0), ac: pc.ac || '', player: playerName(), seen: Date.now(),
      sheet: { str: pc.str || '', int: pc.int || '', wis: pc.wis || '', dex: pc.dex || '', con: pc.con || '', cha: pc.cha || '', align: pc.alignment || '', armour: pc.armorWorn || '',
        spells: (pc.spells || []).filter(e => e && e.name && e.memorized && +e.qty > 0).map(e => e.name + (+e.qty > 1 ? ' \u00d7' + e.qty : '')) } };
    const local=window.GHTravel?.card();
    if(local)Object.assign(card,local);
    else if(pc._footPace)card.move=pc._footPace;
    if (pc.hpCurrent !== '' && pc.hpCurrent != null && +pc.hpCurrent <= -10) card.status = 'dead';
    return card;
  }
  function refreshCard(){
    if (!partyId || !pc) return;
    P().setCard(campId, partyId, charId, baseCard()).catch(err => console.error(err));
  }

  // The party's place and date are the PC's own: follow them.
  function follow(){
    const a = atHex();
    const j = amLeader() && H.journey ? H.journey() : null, marching = !!(j && (j.status === 'active' || j.status === 'paused'));
    // A delayed snapshot must not move the leader back to the previous hex.
    if (a && !marching) H.setParty(a.col, a.row, a.sub);
    const t = abs();
    if (t != null && t !== lastAbs){
      lastAbs = t;
      try {
        const k = JSON.parse((globalThis.GHSave||localStorage).getItem(ADNDWhere.clockKey(charId)) || 'null');
        const mine = k && k.year ? (k.year * 364 + k.doy) * 1440 + k.min : null;
        if (mine == null || t > mine) (globalThis.GHSave||localStorage).setItem(ADNDWhere.clockKey(charId), JSON.stringify(P().fromAbs(t)));
      } catch (e) {}
    }
    healFromRest();
  }

  // ── start ──
  function stop(){
    unsubs.forEach(u => { try { u(); } catch (e) {} });
    unsubs = []; beat?.(); beat = null;
    party = null; cards = {}; log = []; partyId = null; sheetFor = null; lastSent = '';
  }

  function enter(pid){
    stop();
    partyId = pid;
    build();
    let fresh = true;
    unsubs.push(GCCSession.party.watch("watch",campId, pid, s => {
      if (s.gone){ stop(); show(false); H.badge(); H.toast('Your party has disbanded.'); return; }
      const previousJourney = party?.journey;
      party = s.party; cards = s.cards || {};
      if (party && !(party.members || {})[charId]){ stop(); show(false); H.badge(); return; }
      if (!party) return;
      try{GHClock.merge(checksKey(),party.clock?.checks);}catch(e){console.warn('Wilderness history unavailable',e);}
      follow();
      reconcile();
      if (fresh){ fresh = false; refreshCard(); if (!isOff()) show(true); }
      else if (document.body.classList.contains('phud')){
        render();
        if (previousJourney && !party.journey) H.refreshPartyCard?.();
      }
    }));
    unsubs.push(GCCSession.party.watch("watchLog",campId, pid, rows => { log = rows; renderLog(); }));
    unsubs.push(GCCSession.party.watch("watchParties",campId, list => { others = list; drawToken(); }));
    beat = GCCLifecycle.every(() => { if (partyId) P().touch(campId, partyId, charId).catch(() => {}); if (document.body.classList.contains('phud')) renderFrames(); }, 60000);
  }

  async function form(){
    if (!pc) return;
    if (!campId){ H.toast("This character isn't on a campaign's roster. Add it on the campaign page, then try again."); H.badge(); return; }
    try {
      const k = JSON.parse((globalThis.GHSave||localStorage).getItem(ADNDWhere.clockKey(charId)) || 'null');
      const clockAbs = k && k.year ? (k.year * 364 + k.doy) * 1440 + k.min : (570 * 364 + 347) * 1440 + 17 * 60;
      const here = H.partyHex();
      const pid = await P().form(campId, charId, { at: hereAt(), clockAbs, card: baseCard() });
      try { localStorage.removeItem(OFF_KEY); } catch (e) {}
      await P().say(campId, pid, charId, pc.characterName || '', 'The party formed. ' + (first(pc.characterName) || 'Someone') + ' leads.', 'note', clockAbs);
      enter(pid);
    } catch (err){
      console.error(err);
      H.toast('Could not form a party. Is this character in the campaign?');
    }
  }

  function myClock(){
    try { const k = JSON.parse((globalThis.GHSave||localStorage).getItem(ADNDWhere.clockKey(charId)) || 'null'); return k && k.year ? (k.year * 364 + k.doy) * 1440 + k.min : null; } catch (e) { return null; }
  }

  // An invitation from the world-map badge: join where the party stands; the later date wins.
  async function joinInvite(pid){
    try {
      const got = await P().load(campId, pid);
      if (!got){ invites = invites.filter(i => i.partyId !== pid); H.badge(); H.toast('That party has disbanded.'); return; }
      if (got.party.journey){ H.toast('That party is on the road. Join when it stops.'); return; }
      const m = /^(\d+),(\d+)$/.exec(String(got.party.at && got.party.at.hex || '')), here = H.partyHex();
      if (m && (+m[1] !== here.col || +m[2] !== here.row)){ H.toast('That party is at ' + H.hexName(+m[1], +m[2]) + '. Travel there to join it.'); return; }
      const joined = await P().join(campId, pid, charId, { clockAbs: myClock(), card: baseCard() });
      await P().say(campId, pid, charId, pc.characterName || '', (first(pc.characterName) || 'Someone') + ' joined the party.', 'note', joined && joined.clock ? joined.clock.abs : null);
      invites = [];
      try { localStorage.removeItem(OFF_KEY); } catch (e) {}
      enter(pid);
    } catch (err){ console.error(err); H.toast('Could not join that party.'); }
  }
  async function declineInvite(pid){
    try { await P().decline(campId, pid, charId); } catch (err){ console.error(err); }
    invites = invites.filter(i => i.partyId !== pid); H.badge();
  }

  let checking = null, again = false;
  function check(){
    if (checking){ again = true; return checking; }
    checking = (async () => {
      do { again = false; try { await checkOnce(); } catch (err){ console.error(err); } } while (again);
      checking = null;
      H.badge();
    })();
    return checking;
  }

  let account=null;
  async function checkOnce(){
    pc=H.activePC();
    const next=pc?String(pc._id):null;
    if(!next||!uid()||next!==charId||account!==uid()){
      stop();show(false);invites=[];others=[];gm=false;campId=null;
      account=uid();charId=next;
    }
    if(!next||!account)return;
    const seat=await GCCSession.party.lookup(pc);
    if(!seat?.current())return;
    if(campId!==seat.camp){stop();show(false);gm=false;others=[];}
    campId=seat.camp;invites=seat.invites;
    if(!campId)return;
    P().isCampaignGM(campId).then(v=>{if(seat.current())gm=!!v}).catch(()=>{});
    if(!seat.pid){stop();show(false);}
    else if(seat.pid!==partyId)enter(seat.pid);
    else if(!isOff())show(true);
    H.badge();
  }

  function init(host){
    if (started) return;
    started = true;
    H = host;
    css();
    if (typeof GCCAuth !== 'undefined' && GCCAuth.onAuthChange) GCCAuth.onAuthChange(() => check());
    window.addEventListener('gcc-sync-ready', () => check());
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => check()); else check();
  }

  return {
    init,
    form,
    resume(){ try { localStorage.removeItem(OFF_KEY); } catch (e) {} if (party) show(true); H.badge(); },
    viewChanged(){ if (party && document.body.classList.contains('phud')){ scale(); drawToken(); } },
    // The map's subhex card: only the leader moves the party.
    recordTravel(text){ if (party && amLeader()) say(text,'note'); },
    async searchUntil(end){
      if(!party || !amLeader() || party.journey || end<=Math.max(abs()||0,myClock()||0)) throw Error('Only the stationary party leader can search.');
      await P().move(campId,partyId,{clockAbs:end,checks:checks()});
    },
    departureAbs(){ return party ? Math.max(abs() || 0, myClock() || 0) : null; },
    travelSub(Q, R){
      if (!party || !H || !H.setOffSub) return false;
      if (!amLeader()){ H.toast('Only the party leader can set the party marching.'); return false; }
      if (party.journey){ H.toast('The party is already on the road.'); return false; }
      const ok = H.setOffSub(Q, R, Math.max(abs() || 0, myClock() || 0), slowest());
      if (!ok) return false;
      (party.roster || []).forEach(id => { const c = cards[id]; if (id !== charId && c && (c.ready || c.wait)) P().clearReady(campId, partyId, id).catch(() => {}); });
      const j = H.journey();
      say('The party set off for ' + (j && j.toName ? j.toName : 'a place nearby') + '.', 'note');
      return true;
    },
    markerInfo(){
      if(!party) return null;
      const a=atHex(), here=H.partyHex();
      return {name:party.name || leaderName()+"’s party",
        canEnter:!!a && !party.journey && a.col===here.col && a.row===here.row && (!a.sub || a.sub===H.partySubKey())};
    },
    companions(){return ADNDMembership.travellers(party).filter(id=>id!==charId).map(id=>{
      const c=cards[id]||{};
      return {id,name:c.name,level:c.level,cls:c.cls,hp:c.hp,hpMax:c.hpMax,ready:c.ready,wait:c.wait,lead:id===leaderId(),followers:c.followers,sheet:c.sheet};
    });},
    inspect(id){if(id!==charId&&party?.roster?.includes(id))openSheet(id);},
    travelChat(){
      if(!partyId||!party||!pc)return null;
      const pid=partyId,id=charId,camp=campId,owner=account;
      return {rows:log,send:async text=>{
        if(!party||pid!==partyId||id!==GCCSession.active()||camp!==campId||owner!==uid())return false;
        try{await P().say(camp,pid,id,pc.characterName||'',text,'chat',abs());return true;}
        catch(e){H.toast('Message not sent. Try again.');return false;}
      }};
    },
    publishRide(local){
      if(partyId&&pc&&local)P().setCard(campId,partyId,charId,local).catch(()=>H.toast('Could not sync your pace.'));
    },
    flightRows(local){
      if(!party)return local;
      return local.concat(ADNDMembership.travellers(party).filter(id=>String(id)!==String(charId)).flatMap(id=>{
        const c=cards[id];
        if(c?.status==='dead')return [];
        return c?.flight?.length?c.flight:[{name:c?.name||'Party member',fly:0,reason:'Flight details unavailable'}];
      }));
    },
    travelLimit(move,local){
      if(!party)return null;
      const mine=local||{...cards[charId],move},roster=ADNDMembership.travellers(party);
      return ADNDRiding.pace(mine,Object.entries(cards).filter(([id])=>id!==String(charId)&&roster.includes(id)).map(([,c])=>c));
    },
    ridePace(move){return window.GHPartyHUD.travelLimit(move)?.move??move;},
    cardInfo(){
      if (!party) return null;
      const roster = ADNDMembership.travellers(party), a = abs(), j = party.journey;
      return {
        partyId, title: (amLeader() ? 'Your' : leaderName() + "'s") + ' party', leader: amLeader(),
        date: a != null ? P().dateText(a) + ' · ' + P().partOfDay(a) : '',
        members: roster.map(id => { const c = cards[id] || {}; return { name: c.name || 'Someone', cls: clsText(c.cls, c.level), hp: c.hp, hpMax: c.hpMax, lead: id === leaderId() }; }),
        followers: P().followerRows(cards, roster).map(r => ({ name: r.name, count: r.count, role: r.type === 'henchman' ? r.role : r.roleLine })),
        journey: j ? { toName: j.toName, day: j.day } : null,
      };
    },
    act(b, v){ return bar(b, v); },
    planTo(c, r){
      if (!party || !H) return false;
      if (!amLeader()){ H.toast('Only the party leader plans the route.'); return false; }
      if (party.journey){ H.toast('The party is already on the road.'); return false; }
      H.planJourney(c, r, Math.max(abs() || 0, myClock() || 0), slowest());
      return true;
    },
    inParty: () => !!partyId,
    isGM: () => gm,
    canForm: () => !!(pc && uid() && !partyId),
    invites: () => invites.slice(),
    join: pid => joinInvite(pid),
    decline: pid => declineInvite(pid),
    shown: () => document.body.classList.contains('phud'),
  };
})();
if (typeof window !== 'undefined') window.GHPartyHUD = GHPartyHUD;
if (typeof module !== 'undefined' && module.exports) module.exports = GHPartyHUD;
