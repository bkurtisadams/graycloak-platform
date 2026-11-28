// DOM contract test for combat as a scene of the play screen. This is not a full browser test.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';

class Element {
    constructor(tag = 'div') { this.tag = tag; this.children = []; this.events = {}; this.attrs = {}; this._text = ''; this.className = ''; this.disabled = false; this.hidden = false; this.dataset = {}; this.style = { setProperty: (k, v) => { this.style[k] = v; } }; this.classList = { add: (...c) => { this.className = [...new Set([...this.className.split(' '), ...c])].filter(Boolean).join(' '); }, remove: (...c) => { this.className = this.className.split(' ').filter(x => !c.includes(x)).join(' '); } }; }
    set textContent(v) { this._text = String(v ?? ''); this.children = []; }
    get textContent() { return this._text + this.children.map(x => x.textContent).join(''); }
    append(...x) { this.children.push(...x); }
    replaceChildren(...x) { this._text = ''; this.children = [...x]; }
    addEventListener(k, fn) { (this.events[k] ??= []).push(fn); }
    removeEventListener(k, fn) { this.events[k] = (this.events[k] ?? []).filter(f => f !== fn); }
    dispatchEvent(e) { for (const fn of this.events[e.type] ?? []) fn(e); return true; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return this.attrs[k] ?? null; }
    closest(selector) { return selector === '.cell' && this.className.split(' ').includes('cell') ? this : null; }
}
const storage = () => { const map = new Map(); return { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: k => map.delete(k) }; };
const press = key => ({ key, preventDefault() {} });

async function fight(weaponId, pending, seq = [.3, .8, .4, .6]) {
    const ids = new Map(), make = id => { if (!ids.has(id)) ids.set(id, new Element()); return ids.get(id); };
    make('foeBands').append(new Element('i'), new Element('i'), new Element('i'), new Element('i'));
    const root = { querySelector: s => make(s.slice(1)) };
    const prior = { document: globalThis.document, localStorage: globalThis.localStorage, sessionStorage: globalThis.sessionStorage, location: globalThis.location, random: Math.random };
    Object.assign(globalThis, { document: { createElement: t => new Element(t) }, localStorage: storage(), sessionStorage: storage(), location: { href: '', search: '' } });
    let i = 0;
    Math.random = () => seq[i++ % seq.length];
    const restore = () => { Math.random = prior.random; for (const k of ['document', 'localStorage', 'sessionStorage', 'location']) { if (prior[k] === undefined) delete globalThis[k]; else globalThis[k] = prior[k]; } };
    try {
        const { saveRecord, updateEntry, readCampaign } = await import('../../../gamma-world/campaign.js');
        const base = gw.generateCharacter({ species: 'psh', name: 'Scene survivor', rng: () => .5 }), id = saveRecord({ format: 'graycloak-gw-workshop', version: 2, base, generation: gw.mutationDraft(base, 'selected'), choices: [], equipment: { armorId: 'hide', weaponId }, weightKg: 70 });
        updateEntry(id, e => ({ ...e, pendingEncounter: pending }));
        const { mountCombat } = await import('../../../gamma-world/combat-scene.js');
        return { id, make, root, readCampaign, mountCombat, restore };
    }
    catch (e) { restore(); throw e; }
}
const slot = (make, action) => make('combatBar').children.find(b => b.dataset.action === action);

test('combat scene draws on the shared board with no End Turn button; Space passes the round', async () => {
    const t = await fight('long-sword', { creature: 'podog', count: 1 });
    try {
        let exits = 0, changes = 0;
        const scene = t.mountCombat({ root: t.root, characterId: t.id, onExit: () => exits++, onChange: () => changes++ });
        assert.equal(t.make('board').children.length, 165);
        assert.ok(t.make('board').className.includes('combat'));
        assert.deepEqual([scene.scene.layout, scene.scene.cols, scene.scene.rows, scene.scene.cellMeters], ['square', 15, 11, 3]);
        assert.equal(scene.getState().actors[1].creatureKey, 'podog');
        assert.ok(t.readCampaign().characters[t.id].encounter);
        assert.equal(t.readCampaign().characters[t.id].pendingEncounter, null);
        assert.ok(!t.make('combatBar').children.some(b => /end turn/i.test(b.textContent)));
        assert.ok(slot(t.make, 'leave'));
        assert.equal(slot(t.make, 'leave').dataset.key, undefined, 'Leave takes no number, so it cannot move one');
        if (gw.meetingOptions(scene.getState())) slot(t.make, 'attack').onclick();
        const start = scene.getState();
        assert.equal(scene.key(press('a')), true);
        assert.equal(scene.getState().seconds, start.seconds, 'a step alone leaves the round open');
        assert.equal(scene.position().x, start.actors[0].x - 1);
        assert.equal(scene.key(press(' ')), true);
        assert.equal(scene.getState().seconds, start.seconds + 10);
        assert.equal(t.readCampaign().characters[t.id].encounter.seconds, start.seconds + 10);
        assert.ok(changes > 0);
        slot(t.make, 'leave').onclick();
        assert.equal(exits, 1);
        scene.dispose();
        assert.deepEqual([t.make('board').events.click.length, t.make('board').events.pointerover.length], [0, 0]);
        assert.ok(!t.make('board').className.includes('combat'));
    }
    finally { t.restore(); }
});

test('auto-attack: one press of Attack, then the swing follows each round the player moves into reach or passes', async () => {
    const t = await fight('long-sword', { creature: 'badder', count: 1 });
    try {
        const scene = t.mountCombat({ root: t.root, characterId: t.id });
        if (gw.meetingOptions(scene.getState())) slot(t.make, 'attack').onclick();
        scene.key(press('t'));
        assert.equal(t.make('foeFrame').hidden, false);
        assert.match(t.make('foeName').textContent, /Badder/);
        scene.key(press('1'));
        assert.equal(slot(t.make, 'attack').getAttribute('aria-pressed'), 'true');
        assert.match(t.make('turnChip').textContent, /Auto-attack.*→ Badder 1.*Stop/);
        const swings = () => scene.getState().log.filter(l => l.startsWith('Scene survivor → ')).length;
        assert.equal(swings(), 0, 'out of reach: the attack is set, not made');
        let rounds = 0;
        while (scene.getState().status === 'active' && rounds++ < 60) {
            const s = scene.getState(), p = s.actors[0], foe = s.actors.find(a => a.side === 'right'), before = s.round;
            if (Math.abs(foe.x - p.x) + Math.abs(foe.y - p.y) > 1) scene.key(press(Math.abs(foe.x - p.x) >= Math.abs(foe.y - p.y) ? (foe.x > p.x ? 'd' : 'a') : (foe.y > p.y ? 's' : 'w')));
            if (scene.getState().status === 'active' && scene.getState().round === before) scene.key(press(' '));
            if (swings() >= 2) break;
        }
        assert.ok(swings() >= 2, 'the attack repeated without pressing Attack again');
        scene.key(press('Escape'));
        if (scene.getState().status === 'active') assert.doesNotMatch(t.make('turnChip').textContent, /Auto-attack/);
        scene.dispose();
    }
    finally { t.restore(); }
});

test('combat bar: every action keeps its key; a slot that cannot be used stays in place, greyed, with the reason', () => {
    const base = gw.generateCharacter({ species: 'psh', name: 'Keys', rng: () => .5 }), ch = { ...gw.deriveCharacter(base, gw.mutationDraft(base, 'selected'), [], { armorId: 'hide', weaponId: 'long-sword' }), antidotes: [18, 8] };
    let s = gw.beginInteractive(gw.createEncounter(ch, { creature: 'badder', count: 1, meeting: false, surprisePossible: false }), { rng: () => .5 });
    const keys = bar => bar.map(b => `${b.key}:${b.id}`).join(' ');
    const calm = gw.combatBar(gw.combatActions(s, s.actors[1].id));
    assert.equal(keys(calm), '1:attack 2:throw 3:bind 4:antidote 5:parley 6:flee');
    assert.deepEqual([calm[2].action, calm[2].enabled, calm[2].reason], [null, false, 'No bleeding wound to bind']);
    assert.deepEqual([calm[3].action, calm[3].enabled, calm[3].reason], [null, false, 'Not poisoned, or no antidote carried']);
    s = structuredClone(s);
    Object.assign(s.actors[0], { bleeding: true, poisoned: { intensity: 12, deadline: s.round + 2 } });
    const hurt = gw.combatBar(gw.combatActions(s, s.actors[1].id));
    assert.equal(keys(hurt), '1:attack 2:throw 3:bind 4:antidote-18 5:parley 6:flee', 'poison and a wound fill their own slots; nothing else moves');
    assert.equal(hurt[3].label, 'Antidote 18');
    assert.equal(hurt[3].enabled, true);
    const meet = gw.combatBar(gw.combatActions(gw.beginInteractive(gw.createEncounter(ch, { creature: 'badder', count: 1, meeting: true, surprisePossible: false }), { rng: () => .5 })), { meeting: true });
    assert.equal(keys(meet).startsWith('1:attack'), true);
    const powers = gw.combatBar([...gw.combatActions(s, s.actors[1].id), ...['mental-1', 'physical-7', 'plant-8', 'plant-14', 'mental-9'].map(id => ({ id, label: id, visible: true, enabled: id !== 'physical-7', reason: id === 'physical-7' ? 'Power recovering' : '' }))], { preferred: ['plant-8'] });
    assert.equal(keys(powers.slice(6)), '7:plant-8 8:mental-1 9:physical-7 0:plant-14 :mental-9');
    assert.deepEqual([powers[8].enabled, powers[8].reason], [false, 'Power recovering']);
});

test('combat fatigue is read from the rules: doubled for a survivor without rest, the same figure the attack uses', () => {
    const base = gw.generateCharacter({ species: 'psh', name: 'Weary', rng: () => .5 }), ch = gw.deriveCharacter(base, gw.mutationDraft(base, 'selected'), [], { armorId: 'hide', weaponId: 'long-sword' });
    const s = gw.beginInteractive(gw.createEncounter(ch, { creature: 'badder', count: 1, meeting: false, surprisePossible: false }), { rng: () => .5 }), p = { ...s.actors[0], fightRounds: 30, rest: 0 };
    const fresh = gw.combatFatigue({ ...p, exhausted: false }), worn = gw.combatFatigue({ ...p, exhausted: true });
    assert.ok(fresh.factor > 0);
    assert.equal(worn.factor, fresh.factor * 2);
    assert.deepEqual([worn.wc, worn.blocked, worn.restNeeded], [3, worn.factor >= 3, Math.max(0, worn.factor - 2)]);
    assert.deepEqual(gw.combatFatigue({ ...p, hp: 0 }), { factor: 0, wc: 0, blocked: false, restNeeded: 0 });
});

test('a gift is paid only when the encounter saves: a command refused as stale spends nothing', async () => {
    let t, scene;
    for (const seq of [[.3, .8, .4, .6], [.9, .1, .5, .5], [.99, .01, .6, .4], [.7, .2, .9, .5], [.95, .05, .5, .5]]) {
        t = await fight('long-sword', { creature: 'badder', count: 1 }, seq);
        scene = t.mountCombat({ root: t.root, characterId: t.id });
        if (gw.meetingOptions(scene.getState())?.gift) break;
        scene.dispose(); t.restore(); t = null;
    }
    assert.ok(t, 'one of the dice sequences opens with a meeting');
    try {
        const { updateEntry } = await import('../../../gamma-world/campaign.js');
        const purse = () => t.readCampaign().characters[t.id].domars ?? 100, before = purse();
        updateEntry(t.id, e => ({ ...e, encounter: { ...e.encounter, revision: (e.encounter.revision ?? 0) + 5 } }));
        slot(t.make, 'gift').onclick();
        assert.equal(purse(), before, 'refused: the purse is untouched');
        assert.match(t.make('guidance').textContent, /another tab/);
        updateEntry(t.id, e => ({ ...e, encounter: { ...e.encounter, revision: scene.getState().revision ?? 0 } }));
        slot(t.make, 'gift').onclick();
        assert.equal(purse(), before - 10, 'accepted: paid once, with the encounter');
        scene.dispose();
    }
    finally { t.restore(); }
});

test('creature frame: discovery shows only what has been seen; open statistics shows the printed numbers', async () => {
    const t = await fight('long-sword', { creature: 'badder', count: 1 });
    try {
        let open = false;
        const scene = t.mountCombat({ root: t.root, characterId: t.id, openStats: () => open });
        if (gw.meetingOptions(scene.getState())) slot(t.make, 'attack').onclick();
        scene.key(press('t'));
        const foe = () => scene.getState().actors.find(a => a.side === 'right');
        assert.equal(t.make('foeAc').textContent, '');
        assert.doesNotMatch(t.make('foeAttack').textContent, /\dd\d|AC/);
        let rounds = 0;
        while (scene.getState().status === 'active' && !foe().seen?.length && rounds++ < 40) scene.key(press(' '));
        if (scene.getState().status === 'active' && foe().hp > 0) {
            scene.key(press('t'));
            assert.match(t.make('foeAttack').textContent, /^Seen: /);
            open = true;
            scene.render();
            assert.match(t.make('foeAc').textContent, /^AC \d/);
            assert.doesNotMatch(t.make('foeAttack').textContent, /^Seen/);
        }
        scene.dispose();
    }
    finally { t.restore(); }
});

test('fatigue builds: the outlook counts down to the round the penalty begins, and resting pushes it back', () => {
    const base = gw.generateCharacter({ species: 'psh', name: 'Tiring', rng: () => .5 }), ch = gw.deriveCharacter(base, gw.mutationDraft(base, 'selected'), [], { armorId: 'none', weaponId: 'long-sword' });
    const p = { ...gw.beginInteractive(gw.createEncounter(ch, { creature: 'badder', count: 1, meeting: false, surprisePossible: false }), { rng: () => .5 }).actors[0], attributes: { ...ch.attributes, PS: 10 }, exhausted: false };
    const at = (fightRounds, rest = 0) => gw.fatigueOutlook({ ...p, fightRounds, rest });
    assert.deepEqual([at(0).tires, at(0).ahead, at(0).fill, at(0).factor], [true, 13, 0, 0], 'a long sword tires on the 14th round');
    assert.deepEqual([at(12).ahead, at(12).factor], [1, 0]);
    assert.ok(at(6).fill > at(0).fill && at(12).fill > at(6).fill && at(12).fill < 1);
    assert.deepEqual([at(13).ahead, at(13).factor, at(13).fill], [0, 1, 1]);
    assert.deepEqual([at(15).factor, at(15).blocked, at(16).blocked], [3, true, true], 'weapon class 3: unusable at a penalty of 3');
    assert.deepEqual([at(13, 1).factor, at(13, 1).ahead], [0, 1], 'a round of rest takes one off');
    assert.equal(gw.fatigueOutlook({ ...p, species: 'robot' }).tires, false);
    assert.equal(gw.fatigueOutlook({ ...p, hp: 0 }).tires, false);
});
