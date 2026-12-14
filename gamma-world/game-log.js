const ROLL = /\bd\d+\b|\d+d\d+|morale check|Reaction:|intensity \d+ vs/i, FIGHT = /attack|falls|flee|damage|Round \d|Encounter|morale|victory|defeat|killed|poison|radiation|antidote|first strike|surpris|withdraw|parley|rests\.|moves \d|dying|binds/i;
// Quest lines (quests.js) are not fight lines either, though a reward may be an antidote or a radiation serum.
const CHORE = /^(Bought|Sold|Searched|Opened|Closed|Discovered|Recovered|Identified|Experimentation)\b| completed[:.]| abandoned\.|\. Next: |\. Return to [A-Z]/;
export function classify(text, fromCombat = false) {
    // Trading and handling things are never fight lines, whatever they name (an antidote, a radiation suit).
    const group = fromCombat || !CHORE.test(text) && FIGHT.test(text) ? 'combat' : 'travel';
    return ROLL.test(text) ? { tag: 'roll', label: 'Roll', group } : { tag: group, label: group === 'combat' ? 'Combat' : 'Travel', group };
}

export function createGameFeed({ currentEntry, $, el }) {
// One Information feed. Every line carries the game time and a tag; dice rolls are kept, in their own quieter style.
let lastStampDay = null;
// The feed follows the newest line unless the player has scrolled up to read; scrolling back down follows again.
// (Decided by the player's scrolling, not by how far the last line reached: an attack card grows after it is added.)
let follow = true, hooked = null;
function feedOf() {
    const feed = $('messages');
    if (feed && hooked !== feed) { hooked = feed; feed.addEventListener('scroll', () => { if (feed.clientHeight) follow = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 40; }); }
    return feed;
}
function toBottom() { const feed = feedOf(); if (feed && follow) feed.scrollTop = feed.scrollHeight; keep(); }
// The feed is kept per character in this browser (v0.6.71), so a reload does not wipe it: the last 150 lines, as
// drawn (text was set as text, so the saved markup holds no markup of its own). Choices are never kept.
const FEED_KEY = id => `graycloak.gw.feed.${id}`, FEED_CHARS = 200000;
let keepTimer = null;
function keep() {
    if (keepTimer || typeof setTimeout !== 'function') return;
    keepTimer = setTimeout(() => {
        keepTimer = null;
        const id = currentEntry()?.id, feed = $('messages');
        if (!id || !feed) return;
        const lines = [];
        let size = 0;
        for (const n of [...feed.children].reverse()) {
            if (n.classList.contains('choices')) continue;
            size += n.outerHTML.length;
            if (lines.length >= 150 || size > FEED_CHARS) break;
            lines.unshift(n.outerHTML);
        }
        try { localStorage.setItem(FEED_KEY(id), JSON.stringify(lines)); } catch { try { localStorage.removeItem(FEED_KEY(id)); } catch { /* storage unavailable */ } }
    }, 400);
}
// Puts back a character's saved feed; returns how many lines came back.
function restore(id) {
    const feed = feedOf();
    if (!feed || !id) return 0;
    let lines = [];
    try { lines = JSON.parse(localStorage.getItem(FEED_KEY(id)) || '[]'); } catch { lines = []; }
    const t = document.createElement('template');
    t.innerHTML = lines.filter(x => typeof x === 'string').join('');
    for (const n of t.content.querySelectorAll('script,iframe,object,embed,[onload],[onclick],[onerror]')) n.remove();
    feed.replaceChildren(...t.content.children);
    follow = true; toBottom();
    return feed.children.length;
}
// `at`: a game time in total minutes, for a line about something that happened earlier than now (a check made at the
// start of a long step); otherwise the character's clock.
function stamp(at = null) {
    const entry = currentEntry();
    if (!entry && at == null) return '';
    const day = at != null ? Math.floor(at / 1440) + 1 : (entry.days ?? 0) + 1, m = at != null ? ((at % 1440) + 1440) % 1440 : entry.minutes ?? 360, hm = `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    const text = day === lastStampDay ? hm : `Day ${day} · ${hm}`;
    lastStampDay = day;
    return text;
}
function post(kind, text, speaker, as, at = null) {
    const feed = feedOf(), line = document.createElement('div'), meta = document.createElement('div'), body = document.createElement('div');
    const k = as ?? (kind === 'event' ? classify(text) : kind === 'system' ? { tag: 'system', label: 'System', group: 'system' } : { tag: 'npc', label: kind === 'me' ? 'You' : 'NPC', group: 'npc' });
    line.className = `msg ${kind} ${k.tag} g-${k.group}`;
    meta.className = 'meta';
    meta.append(el('time', stamp(at)), el('b', k.label));
    body.className = 'text';
    if (speaker) body.append(el('strong', speaker + ': '), text);
    else body.textContent = text;
    line.append(meta, body);
    const tail = feed.querySelector('.choices');
    if (tail) feed.insertBefore(line, tail); else feed.append(line);
    while (feed.children.length > 300) feed.firstChild.remove();
    toBottom();
    return line;
}
// An attack card (encounter.js openCard): what was used, the roll and each modifier against the number needed, the
// matrix it was read on, damage and the target's condition after. One card replaces that attack's text lines.
const signed = n => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
function postCard(c) {
    const box = document.createElement('div'), row = (cls, ...kids) => { const d = document.createElement('div'); d.className = cls; d.append(...kids); return d; };
    const outcome = c.reason ? c.reason[0].toUpperCase() + c.reason.slice(1) : c.effect && c.hit ? (c.hp?.helpless ? c.hp.helpless[0].toUpperCase() + c.hp.helpless.slice(1) : 'Hit') : c.hit ? 'Hit' : 'Miss';
    box.className = `attack-card ${c.hit ? 'hit' : 'miss'}`;
    const head = row('ac-head', el('span', `Round ${c.round}`), el('b', outcome));
    const title = row('ac-title', el('span', `${c.attacker} → ${c.target ?? '?'}`), el('i', ` · ${c.via}`));
    box.append(head, title);
    if (c.roll != null) {
        const total = c.roll + (c.mods ?? []).reduce((n, m) => n + m.value, 0);
        const parts = [`d20 ${c.roll}`, ...(c.mods ?? []).map(m => `${signed(m.value)} ${m.label}`)];
        box.append(row('ac-line', `${parts.join(' ')}${c.mods?.length ? ` = ${total}` : ''}${c.need != null ? ` vs ${c.need}` : ''}`, ...(c.showBasis && c.basis ? [el('span', ` (${c.basis})`)] : [])));
    }
    if (c.damage) box.append(row('ac-line', `Damage ${c.damage.dice} = ${c.damage.total}`));
    if (c.effect) box.append(row('ac-line', c.effect));
    if (c.hpText) {
        const bar = document.createElement('span'), fill = document.createElement('span');
        bar.className = 'ac-bar'; fill.style.width = `${c.hp && c.hp.max ? Math.max(0, Math.min(100, 100 * c.hp.now / c.hp.max)) : 0}%`; bar.append(fill);
        box.append(row('ac-hp', el('span', c.target ?? ''), bar, el('span', c.hpText)));
    }
    if (c.note) box.append(row('ac-note', c.note));
    const line = post('event', '', null, { tag: 'combat', label: 'Combat', group: 'combat' });
    line.querySelector('.text').replaceChildren(box);
    toBottom();
    return line;
}
function choices(options) {
    for (const old of $('messages').querySelectorAll('.choices')) old.remove();
    const line = el('p');
    line.className = 'msg choices';
    for (const [label, fn, hidden] of options) {
        if (hidden) continue;
        const b = el('button', label);
        b.type = 'button';
        b.onclick = fn;
        line.append(b);
    }
    $('messages').append(line);
    follow = true; toBottom();
}

return { post, postCard, choices, toBottom, restore, resetStamp: () => { lastStampDay = null; } };
}
