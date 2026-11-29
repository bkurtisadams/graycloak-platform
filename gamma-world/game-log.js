const ROLL = /\bd\d+\b|\d+d\d+|morale check|Reaction:|intensity \d+ vs/i, FIGHT = /attack|falls|flee|damage|Round \d|Encounter|morale|victory|defeat|killed|poison|radiation|antidote|first strike|surpris|withdraw|parley|rests\.|moves \d|dying|binds/i;
export function classify(text, fromCombat = false) {
    const group = fromCombat || FIGHT.test(text) ? 'combat' : 'travel';
    return ROLL.test(text) ? { tag: 'roll', label: 'Roll', group } : { tag: group, label: group === 'combat' ? 'Combat' : 'Travel', group };
}

export function createGameFeed({ currentEntry, $, el }) {
// One Information feed. Every line carries the game time and a tag; dice rolls are kept, in their own quieter style.
let lastStampDay = null;
function stamp() {
    const entry = currentEntry();
    if (!entry) return '';
    const day = (entry.days ?? 0) + 1, m = entry.minutes ?? 360, hm = `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    const text = day === lastStampDay ? hm : `Day ${day} · ${hm}`;
    lastStampDay = day;
    return text;
}
function post(kind, text, speaker, as) {
    const feed = $('messages'), line = document.createElement('div'), meta = document.createElement('div'), body = document.createElement('div');
    const k = as ?? (kind === 'event' ? classify(text) : kind === 'system' ? { tag: 'system', label: 'System', group: 'system' } : { tag: 'npc', label: kind === 'me' ? 'You' : 'NPC', group: 'npc' });
    line.className = `msg ${kind} ${k.tag} g-${k.group}`;
    meta.className = 'meta';
    meta.append(el('time', stamp()), el('b', k.label));
    body.className = 'text';
    if (speaker) body.append(el('strong', speaker + ': '), text);
    else body.textContent = text;
    line.append(meta, body);
    const pinned = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 40;
    const tail = feed.querySelector('.choices');
    if (tail) feed.insertBefore(line, tail); else feed.append(line);
    while (feed.children.length > 300) feed.firstChild.remove();
    if (pinned) feed.scrollTop = feed.scrollHeight;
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
    $('messages').scrollTop = $('messages').scrollHeight;
}

return { post, choices, resetStamp: () => { lastStampDay = null; } };
}
