// DOM contract test for combat as a scene of the play screen. This is not a full browser test.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';

class Element {
    constructor(tag = 'div') { this.tag = tag; this.children = []; this.events = {}; this.attrs = {}; this._text = ''; this.className = ''; this.disabled = false; this.hidden = false; this.dataset = {}; this.scrollLeft=0; this.scrollTop=0; this.style = { setProperty: (k, v) => { this.style[k] = v; } }; this.classList = { add: (...c) => { this.className = [...new Set([...this.className.split(' '), ...c])].filter(Boolean).join(' '); }, remove: (...c) => { this.className = this.className.split(' ').filter(x => !c.includes(x)).join(' '); } }; }
    set textContent(v) { this._text = String(v ?? ''); this.children = []; }
    get textContent() { return this._text + this.children.map(x => x.textContent).join(''); }
    append(...x) { for(const c of x)c.parent=this; this.children.push(...x); }
    remove() { if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this); }
    querySelectorAll(selector) { return this.children.filter(c=>c.className.split(" ").includes(selector.slice(1))); }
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
    Object.assign(globalThis, { document: { createElement: t => new Element(t), getElementById: make }, localStorage: storage(), sessionStorage: storage(), location: { href: '', search: '' } });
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
function drag(make,id,x,y, modifiers={}) {
    const board=make('board'),vp=make('viewport'),from=board.children.find(c=>c.dataset.actor===id);
    const event=(type,px,py,target)=>({type,pointerId:1,button:0,clientX:px*10+5,clientY:py*10+5,target,preventDefault(){},...modifiers});
    const old=document.elementFromPoint;document.elementFromPoint=()=>board.children.find(c=>+c.dataset.x===x&&+c.dataset.y===y);
    try {vp.dispatchEvent(event('pointerdown',+from.dataset.x,+from.dataset.y,from));vp.dispatchEvent(event('pointermove',x,y,document.elementFromPoint()));vp.dispatchEvent(event('pointerup',x,y,document.elementFromPoint()));} finally {document.elementFromPoint=old;}
}
const walk = function* (n) { for (const c of n?.children ?? []) { yield c; yield* walk(c); } };
const slot = (make, action) => [...walk(make('combatBar')), ...walk(make('turnChip'))].find(b => b.dataset.action === action);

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
        assert.ok(![...walk(t.make('combatBar'))].some(b => b.dataset.action === 'endTurn'));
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
        const me = scene.position(), spot = t.make('board').children.find(c => c.dataset.reach === 'normal' && !c.dataset.actor);
        if (spot) {
            const x=+spot.dataset.x,y=+spot.dataset.y;
            t.make('board').dispatchEvent({type:'click',target:spot});
            assert.deepEqual(scene.position(),me);
            assert.equal(scene.selectedId(),'player','a click on open ground neither moves nor deselects the survivor');
            drag(t.make,'player',x,y);
            assert.deepEqual(scene.position(),{x,y});
        }
        slot(t.make, 'leave').onclick();
        assert.equal(exits, 1);
        scene.dispose();
        assert.equal(t.make('board').events.click.length, 0);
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
    assert.equal(keys(calm), '1:attack 2:throw 3:bind 4:antidote 5:parley 6:flee 7:knockout');
    assert.deepEqual([calm[2].action, calm[2].enabled, calm[2].reason], [null, false, 'No bleeding wound to bind']);
    assert.deepEqual([calm[3].action, calm[3].enabled, calm[3].reason], [null, false, 'Not poisoned, or no antidote carried']);
    s = structuredClone(s);
    Object.assign(s.actors[0], { bleeding: true, poisoned: { intensity: 12, deadline: s.round + 2 } });
    const hurt = gw.combatBar(gw.combatActions(s, s.actors[1].id));
    assert.equal(keys(hurt), '1:attack 2:throw 3:bind 4:antidote-18 5:parley 6:flee 7:knockout', 'poison and a wound fill their own slots; nothing else moves');
    assert.equal(hurt[3].label, 'Antidote 18');
    assert.equal(hurt[3].enabled, true);
    const meet = gw.combatBar(gw.combatActions(gw.beginInteractive(gw.createEncounter(ch, { creature: 'badder', count: 1, meeting: true, surprisePossible: false }), { rng: () => .5 })), { meeting: true });
    assert.equal(keys(meet).startsWith('1:attack'), true);
    const powers = gw.combatBar([...gw.combatActions(s, s.actors[1].id), ...['mental-1', 'physical-7', 'plant-8', 'plant-14', 'mental-9'].map(id => ({ id, label: id, visible: true, enabled: id !== 'physical-7', reason: id === 'physical-7' ? 'Power recovering' : '' }))], { preferred: ['plant-8'] });
    assert.equal(keys(powers.slice(6)), '7:plant-8 8:mental-1 9:physical-7 0:plant-14 :mental-9 :knockout', 'the knock-out blow and the rouse / tie-up choices come after the powers; past 0 they wait under More');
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

const fighter = (weaponId = 'long-sword') => { const base = gw.generateCharacter({ species: 'psh', name: 'Field', rng: () => .5 }); return gw.deriveCharacter(base, gw.mutationDraft(base, 'selected'), [], { armorId: 'hide', weaponId }); };
const seeded = (n = 1) => () => (n = (n * 16807) % 2147483647) / 2147483647;

test('generated fields: features by ground, both ends clear, and the two sides can always reach each other', () => {
    assert.deepEqual(['forest', 'heavy-forest', 'city', 'hills', 'swamp', 'grassland', 'water', undefined].map(gw.groundFor), ['forest', 'forest', 'ruins', 'rough', 'marsh', 'open', 'open', 'open']);
    for (const terrain of ['clear', 'forest', 'ruins', 'mountains', 'marsh'])
        for (let seed = 1; seed <= 40; seed++) {
            const f = gw.generateField(terrain, { rng: seeded(seed) }), marks = [...f.blocked, ...f.cover];
            assert.deepEqual([f.width, f.height, f.sceneId], [15, 11, null]);
            assert.ok(marks.every(c => c.x >= 4 && c.x <= 10 && c.y >= 0 && c.y < 11), 'features stay off the two ends');
            assert.equal(new Set(marks.map(c => `${c.x},${c.y}`)).size, marks.length, 'no square holds two features');
            assert.ok(gw.flood(f, { x: 2, y: 5 }).has('11,5'), `${terrain} ${seed}: the sides can reach each other`);
            assert.ok(f.cover.every(c => gw.COVER[c.kind]));
        }
    const forest = gw.generateField('forest', { rng: seeded(7) }), open = gw.generateField('clear', { rng: seeded(7) });
    assert.ok(forest.blocked.length > open.blocked.length && forest.cover.length > open.cover.length);
    assert.ok(gw.generateField('ruins', { rng: seeded(3) }).cover.some(c => c.kind === 'heavy'));
});

test('a fight on a 3 m map uses that map: walls kept, survivor where they stood, creatures in sight 30 m off or as far as the map allows', () => {
    const walls = new Set(), put = (x, y) => walls.add(`${x},${y}`);
    for (let x = 0; x < 28; x++) { put(x, 0); put(x, 19); }
    for (let y = 0; y < 20; y++) { put(0, y); put(27, y); }
    for (let y = 2; y <= 4; y++) for (let x = 11; x <= 16; x++) put(x, y);
    const scene = { id: 'village', cols: 28, rows: 20, blocked: walls, cover: [{ x: 12, y: 11, kind: 'light' }], sites: [{ x: 14, y: 10, name: 'Fire pit' }] }, at = { x: 14, y: 10 };
    for (let seed = 1; seed <= 25; seed++) {
        const s = gw.createEncounter(fighter(), { creature: 'badder', count: 3, field: gw.sceneField(scene, at), rng: seeded(seed), allies: [gw.generateCompanion({ species: 'animal', stock: 'dog', name: 'Rex' })] });
        const me = s.actors[0], friend = s.actors[1], foes = s.actors.filter(a => a.side === 'right'), spots = s.actors.map(a => `${a.x},${a.y}`);
        assert.deepEqual([s.width, s.height, s.field.sceneId, s.blocked.length, s.cover.length, s.field.labels[0].name], [28, 20, 'village', walls.size, 1, 'Fire pit']);
        assert.deepEqual([me.x, me.y], [14, 10]);
        assert.ok(Math.max(Math.abs(friend.x - 14), Math.abs(friend.y - 10)) === 1, 'the companion stands beside the survivor');
        assert.equal(new Set(spots).size, spots.length);
        assert.ok(spots.every(k => !walls.has(k)));
        assert.ok(gw.distance(me, foes[0]) >= 30 && gw.lineOfSight(s, me, foes[0]), `seed ${seed}: first creature in sight, 30 m off or more`);
        assert.ok(foes.every(f => gw.distance(foes[0], f) <= 9), 'the creatures arrive together');
    }
    const closet = { id: 'closet', cols: 5, rows: 5, blocked: new Set(), cover: [], sites: [] }, tight = gw.createEncounter(fighter(), { creature: 'badder', count: 1, field: gw.sceneField(closet, { x: 0, y: 0 }) });
    assert.deepEqual([tight.actors[1].x, tight.actors[1].y], [4, 4], 'no room for 30 m: as far off as the map allows');
    assert.throws(() => gw.createEncounter(fighter(), { creature: 'badder', count: 8, field: gw.sceneField({ ...closet, cols: 2, rows: 2 }, { x: 0, y: 0 }) }), /No room/);
});

test("cover (2e UNDER COVER, ruling 1 Dec 2026): solid cover is -3 to be hit from a distance; brush gives none; no penalty for the one in cover; melee ignores it", () => {
    assert.deepEqual([gw.COVER.heavy.solid, gw.COVER.heavy.hit, gw.COVER.light.solid, gw.COVER.light.hit], [true, -3, false, 0]);
    const line = (kind, where, foeAt, mode = 'missile', weapon = 'arrow', rng = seeded(11)) => {
        let s = gw.createEncounter(fighter(weapon), { creature: 'badder', count: 1, surprisePossible: false, field: { width: 15, height: 11, ground: 'open', blocked: [], cover: kind ? [{ ...where, kind }] : [], labels: [] }, rng: seeded(11) });
        s = gw.beginInteractive({ ...s, order: { ...s.order, first: 'left' }, actors: s.actors.map(a => a.id === 'player' ? { ...a, x: 2, y: 5 } : { ...a, ...foeAt }) }, { rng: seeded(11) });
        const before = s.log.length;
        s = gw.interactiveCommand(s, { type: 'attack', action: 'weapon', targetId: s.actors[1].id, mode, expectedRevision: s.revision }, { rng });
        return s.log.slice(before).join(' | ');
    };
    const need = text => Number(text.match(/d20 \d+ vs (\d+)/)[1]);
    const far = { x: 8, y: 5 }, open = line(null, far, far), solid = line('heavy', far, far), brush = line('light', far, far);
    assert.match(solid, /Badder 1 is in solid cover: -3 to hit from a distance\./);
    assert.doesNotMatch(brush, /cover/, 'brush hides but does not protect');
    assert.doesNotMatch(open, /cover/);
    // A roll that just hits in the open misses against solid cover.
    const n = need(open), exactly = () => (n - 1 + 0.5) / 20;
    assert.match(line(null, far, far, 'missile', 'arrow', exactly), /HIT/);
    assert.match(line('heavy', far, far, 'missile', 'arrow', exactly), /MISS/);
    assert.doesNotMatch(line('heavy', { x: 2, y: 5 }, far), /cover/, 'the one in cover shoots without penalty');
    const beside = { x: 3, y: 5 }, melee = line('heavy', beside, beside, 'melee', 'long-sword');
    assert.doesNotMatch(melee, /cover/, 'a blow from the next square ignores the cover');
});

test('creatures close by the way round a wall instead of stopping against it', () => {
    const wall = Array.from({ length: 9 }, (_, y) => ({ x: 7, y: y + 1 }));
    let s = gw.createEncounter(fighter(), { creature: 'podog', count: 1, surprisePossible: false, field: { width: 15, height: 11, ground: 'open', blocked: wall, cover: [], labels: [] }, rng: seeded(11) });
    s = gw.beginInteractive({ ...s, actors: s.actors.map(a => a.id === 'player' ? { ...a, x: 4, y: 5, hp: 500, maxHp: 500 } : { ...a, x: 10, y: 5 }) }, { rng: seeded(11) });
    for (let i = 0; i < 6 && s.status === 'active' && gw.distance(s.actors[0], s.actors[1]) > 4.3; i++) s = gw.interactiveCommand(s, { type: 'end', expectedRevision: s.revision }, { rng: seeded(11) });
    assert.ok(gw.distance(s.actors[0], s.actors[1]) <= 4.3, 'the podog went round the wall and reached the survivor');
});

test('manual practice deployment preserves target and positions, consumes no rounds, and replays identically', async () => {
    const t = await fight('long-sword', { creature:'badder', count:1 });
    try {
        const base = gw.generateCharacter({ species:'psh',name:'Seeded survivor',rng:()=>.6 });
        const ch = gw.deriveCharacter(base,gw.mutationDraft(base,'selected'),[],{armorId:'hide',weaponId:'long-sword',acquired:['physical-17']});
        const setup = { character:ch, creature:'badder', count:2, allies:1, ground:'forest', seed:'regression-33', manualSetup:true, surprise:false, hostile:true };
        const before = structuredClone(t.readCampaign());
        const scene = t.mountCombat({ root:t.root, practice:setup });
        assert.equal(scene.isStaged(),true);
        assert.equal(scene.getState().turn,undefined);
        assert.equal(scene.getState().seconds,0);
        assert.match(t.make('combatTracker').textContent,/SCENE SETUP/);
        const first = structuredClone(scene.getState());
        const click = cell => t.make('board').dispatchEvent({type:'click',target:cell});
        const cell = (x,y) => t.make('board').children.find(c=>+c.dataset.x===x && +c.dataset.y===y);
        click(t.make('board').children.find(c=>c.dataset.actor==='player'));
        const free = t.make('board').children.find(c=>!c.dataset.actor && !c.className.includes('wall'));
        const pos={x:+free.dataset.x,y:+free.dataset.y};
        drag(t.make,"player",pos.x,pos.y); assert.deepEqual(scene.position(),pos);
        assert.equal(scene.getState().seconds,0);
        scene.key(press('t')); const selected=t.make('foeName').textContent;
        assert.ok(selected); assert.equal(t.make('foeFrame').hidden,false);
        assert.equal(scene.getState().turn,undefined,'targeting never starts the encounter');
        const staged=structuredClone(scene.getState());
        scene.beginStaged(); assert.equal(scene.isStaged(),false);
        assert.ok(scene.getState().turn); assert.deepEqual(scene.position(),pos);
        assert.match(t.make('combatTracker').textContent,/COMBAT TRACKER/);
        assert.equal(t.make('foeName').textContent,selected);
        scene.pass(); const result=structuredClone(scene.getState());
        scene.restart(setup); assert.deepEqual(scene.getState(),first);
        drag(t.make,"player",pos.x,pos.y);
        assert.deepEqual(scene.getState(),staged);
        scene.key(press('t')); scene.beginStaged(); scene.pass();
        assert.deepEqual(scene.getState(),result,'same seed and commands reproduce the entire state');
        assert.deepEqual(t.readCampaign(),before,'practice never writes to campaign');
        scene.dispose(); assert.equal(t.make('combatTracker').hidden,true);
    } finally { t.restore(); }
});

test('victory banner New encounter removes overlay and returns to fresh manual setup', async () => {
    const t = await fight('long-sword', { creature:'badder', count:1 });
    try {
        const host = new Element();
        host.querySelector = selector => host.children.find(n => '.' + n.className === selector);
        host.append = n => { host.children.push(n); n.remove = () => { host.children = host.children.filter(x => x !== n); }; };
        t.make('viewport').parentElement = host;
        const base = gw.generateCharacter({species:'psh',name:'Reset survivor',rng:()=>.9});
        const ch = gw.deriveCharacter(base,gw.mutationDraft(base,'selected'),[],{armorId:'hide',weaponId:'long-sword',acquired:['physical-17']});
        const setup = {character:ch,creature:'badder',count:1,ground:'clear',seed:'reset',manualSetup:true,surprise:false,hostile:true};
        const scene = t.mountCombat({root:t.root,practice:setup,onExit:()=>scene.restart(setup)});
        const initial = structuredClone(scene.getState());
        scene.beginStaged();
        // Force a terminal state to isolate the result-overlay lifecycle from combat dice.
        scene.getState().status = 'victory';
        scene.render();
        const banner = host.querySelector('.result-banner');
        assert.ok(banner);
        banner.children.find(n=>n.tag==='button').onclick();
        assert.equal(host.querySelector('.result-banner'),undefined);
        assert.equal(scene.isStaged(),true);
        assert.deepEqual(scene.getState(),initial);
        assert.equal(t.make('combatBar').children[0].textContent,'Begin Combat');
        scene.beginStaged();
        assert.equal(scene.isStaged(),false);
        scene.dispose();
    } finally { t.restore(); }
});

test('laboratory token and tracker inspect, edit live actors without advancing time or saving', async () => {
    const t = await fight('long-sword', { creature:'badder', count:1 });
    try {
        const base=gw.generateCharacter({species:'psh',name:'Inspector survivor',rng:()=>.6});
        const ch=gw.deriveCharacter(base,gw.mutationDraft(base,'selected'),[],{armorId:'hide',weaponId:'long-sword'});
        const setup={character:ch,creature:'badder',count:1,allies:1,ground:'clear',seed:'inspector',manualSetup:true,surprise:false,hostile:true};
        const saved=structuredClone(t.readCampaign());
        let inspected;
        const scene=t.mountCombat({root:t.root,practice:setup,openStats:()=>true,onInspect:id=>inspected=id});
        const cell=t.make('board').children.find(c=>c.dataset.actor==='player');
        t.make('board').dispatchEvent({type:'contextmenu',target:cell,preventDefault(){}});
        assert.equal(inspected,undefined,'right click opens menu, not sheet');
        t.make('tokenMenu').children[3].onclick();
        assert.equal(inspected,'player');
        const tracker=t.make('combatTracker');
        const row=tracker.children[1].children.find(r=>r.className.includes('tracker-row right'));
        row.children.find(b=>b.className==='tracker-select').ondblclick();
        assert.equal(inspected,'npc-1');
        const edit=(id,patch={})=>{const a=scene.getState().actors.find(x=>x.id===id); scene.editActor(id,{hp:1,fightRounds:20,rest:2,exhausted:true,weaponId:a.equipment?.weaponId,...patch});};
        edit('player',{weaponId:'arrow'});
        assert.equal(scene.getState().actors[0].equipment.weaponId,'arrow');
        assert.equal(scene.getState().actors[0].hp,1);
        assert.equal(scene.getState().actors[0].fightRounds,20);
        assert.equal(scene.getState().seconds,0);
        assert.throws(()=>edit('player',{hp:0}),/HP/);
        assert.throws(()=>edit('player',{fightRounds:-1}),/Fighting rounds/);
        scene.beginStaged();
        if(scene.getState().status==='active') {
            const before=scene.getState().seconds;
            edit('npc-1');
            assert.equal(scene.getState().actors.find(a=>a.id==='npc-1').hp,1);
            assert.equal(scene.getState().seconds,before);
        }
        assert.deepEqual(t.readCampaign(),saved);
        scene.restart(setup);
        assert.equal(scene.getState().actors[0].equipment.weaponId,'long-sword');
        scene.dispose();
    } finally {t.restore();}
});


test('lab selection, target and weapon override are independent; inspection does not control combat', async () => {
    const t=await fight('long-sword',{creature:'badder',count:1});
    try {
        const base=gw.generateCharacter({species:'psh',name:'Selection',rng:()=>.6});
        const ch=gw.deriveCharacter(base,gw.mutationDraft(base,'selected'),[],{armorId:'hide',weaponId:'long-sword'});
        const setup={character:ch,creature:'badder',count:2,seed:'ui33c',manualSetup:true,surprise:false,hostile:true};
        let inspected;
        const scene=t.mountCombat({root:t.root,practice:setup,openStats:()=>true,onInspect:id=>inspected=id});
        const cell=id=>t.make('board').children.find(c=>c.dataset.actor===id);
        const click=id=>t.make('board').dispatchEvent({type:'click',target:cell(id)});
        click('npc-1'); assert.equal(scene.selectedId(),'npc-1'); assert.equal(scene.targetId(),null);
        t.make('board').dispatchEvent({type:'pointerover',target:cell('npc-2')});
        scene.key(press('t')); assert.equal(scene.targetId(),'npc-2'); assert.equal(scene.selectedId(),'npc-1');
        assert.match(cell('npc-1').className,/selected/); assert.match(cell('npc-2').className,/targeted-unit/);
        click('player'); assert.equal(scene.targetId(),'npc-2');
        const picker=t.make('combatBar').children.find(c=>c.className==='lab-weapon').children[0];
        picker.value='arrow'; picker.onchange(); assert.equal(scene.getState().actors[0].equipment.weaponId,'arrow');
        assert.equal(scene.getState().seconds,0);
        scene.beginStaged(); click('npc-1');
        const before=structuredClone(scene.getState()); scene.pass(); scene.key(press('w')); scene.key(press('1'));
        assert.deepEqual(scene.getState(),before);
        scene.key(press('k')); assert.equal(inspected,'npc-1');
        click('player'); assert.equal(scene.targetId(),'npc-2');
        scene.restart(setup); assert.equal(scene.selectedId(),'player'); assert.equal(scene.targetId(),null);
        scene.dispose();
    } finally { t.restore(); }
});

test('sequenced lab activates every tracker row, moves active enemy, preserves inspection independence, resets deterministically', async () => {
    const t=await fight('long-sword',{creature:'badder',count:1});
    try {
        const b=gw.generateCharacter({species:'psh',name:'Queue test',rng:()=>.6});
        const ch=gw.deriveCharacter(b,gw.mutationDraft(b,'selected'),[],{armorId:'hide',weaponId:'long-sword'});
        const setup={character:ch,creature:'badder',count:2,allies:1,seed:'queue-d',manualSetup:true,surprise:false,hostile:true,activationMode:'manual'};
        const saved=structuredClone(t.readCampaign());
        const scene=t.mountCombat({root:t.root,practice:setup,openStats:()=>true});
        scene.beginStaged();
        const start=structuredClone(scene.getState()), queue=start.sequence.queue;
        const cell=id=>t.make('board').children.find(c=>c.dataset.actor===id);
        const click=c=>t.make('board').dispatchEvent({type:'click',target:c});
        const end=()=>slot(t.make,'endTurn').onclick();
        assert.equal(queue.length,4);
        for(let i=0;i<queue.length;i++) {
            const id=queue[i], s=scene.getState();
            assert.equal(s.sequence.activeId,id);assert.equal(scene.selectedId(),id);
            assert.match(cell(id).className,/active-unit/);
            assert.match(t.make('combatTracker').children[1].children.find(c=>c.className.includes(' acting')).title,/Acting now/);
            assert.match(t.make('turnChip').textContent,new RegExp(s.actors.find(a=>a.id===id).name));
            if(i===0) {
                const other=queue.find(x=>x!==id);
                click(cell(other));assert.equal(scene.selectedId(),other);
                const before=structuredClone(scene.getState());scene.pass();scene.key(press('w'));assert.deepEqual(scene.getState(),before);
                click(cell(id));
                const pos=s.actors.find(a=>a.id===id), free=t.make('board').children.find(c=>c.dataset.reach && !c.dataset.actor);
                if(free) {const x=+free.dataset.x,y=+free.dataset.y;drag(t.make,id,x,y);const moved=scene.getState().actors.find(a=>a.id===id);assert.deepEqual([moved.x,moved.y],[x,y]);assert.ok(moved.x!==pos.x||moved.y!==pos.y);}
            }
            assert.equal(scene.getState().seconds,0);end();
        }
        assert.equal(scene.getState().round,2);assert.equal(scene.getState().seconds,10);
        assert.equal(scene.selectedId(),scene.getState().sequence.activeId);
        scene.restart(setup);scene.beginStaged();assert.deepEqual(scene.getState(),start);
        assert.deepEqual(t.readCampaign(),saved);scene.dispose();
    } finally {t.restore();}
});

test('automatic lab separates AI action from advancement; pause, reset and dispose cancel scheduled work', async () => {
    const t=await fight('long-sword',{creature:'badder',count:1});
    const priorSet=globalThis.setTimeout, priorClear=globalThis.clearTimeout;
    let n=0;const timers=new Map();
    globalThis.setTimeout=(fn)=>{timers.set(++n,fn);return n;};globalThis.clearTimeout=id=>timers.delete(id);
    try {
        const b=gw.generateCharacter({species:'psh',name:'AI queue',rng:()=>.6}),ch=gw.deriveCharacter(b,gw.mutationDraft(b),[],{armorId:'hide',weaponId:'long-sword'});
        const setup={character:ch,creature:'badder',count:2,seed:'ai-d',manualSetup:true,surprise:false,hostile:true,activationMode:'automatic'};
        const scene=t.mountCombat({root:t.root,practice:setup});
        scene.beginStaged();assert.equal(timers.size,1);
        const id=scene.getState().sequence.activeId;
        const run=()=>{const [key,fn]=timers.entries().next().value;timers.delete(key);fn();};
        run();assert.equal(scene.getState().sequence.activeId,id);assert.ok(scene.getState().turn.action);assert.equal(timers.size,1);
        slot(t.make,'pauseAI').onclick();assert.equal(timers.size,0);assert.ok(slot(t.make,'aiStep'));
        slot(t.make,'aiStep').onclick();assert.notEqual(scene.getState().sequence.activeId,id);assert.equal(timers.size,0);
        slot(t.make,'pauseAI').onclick();assert.equal(timers.size,1);
        scene.restart(setup);assert.equal(timers.size,0);assert.equal(scene.isStaged(),true);scene.beginStaged();assert.equal(timers.size,1);
        scene.dispose();assert.equal(timers.size,0);
    } finally {globalThis.setTimeout=priorSet;globalThis.clearTimeout=priorClear;t.restore();}
});

test('new campaign encounter uses sequenced assisted mode and resumes the saved active combatant', async () => {
    const t=await fight('long-sword',{creature:'podog',count:2,definition:{...gw.CREATURES.podog,meeting:null}});
    const priorSet=globalThis.setTimeout, priorClear=globalThis.clearTimeout;
    let n=0;const timers=new Map();
    globalThis.setTimeout=fn=>{timers.set(++n,fn);return n;};globalThis.clearTimeout=id=>timers.delete(id);
    try {
        let scene=t.mountCombat({root:t.root,characterId:t.id,activationMode:'assisted'});
        // Podog always has first strike; no immediate hidden enemy half-round.
        assert.equal(scene.getState().sequence.activeId,'npc-1');assert.equal(scene.getState().seconds,0);
        assert.equal(timers.size,1);
        const run=()=>{const [key,fn]=timers.entries().next().value;timers.delete(key);fn();};
        run();assert.ok(scene.getState().turn.action);assert.equal(scene.getState().sequence.activeId,'npc-1');
        const saved=JSON.parse(JSON.stringify(scene.getState()));assert.deepEqual(t.readCampaign().characters[t.id].encounter,saved);
        scene.dispose();assert.equal(timers.size,0);
        scene=t.mountCombat({root:t.root,characterId:t.id,activationMode:'assisted'});
        assert.deepEqual(scene.getState(),saved);assert.equal(timers.size,1);run();assert.equal(scene.getState().sequence.activeId,'npc-2');assert.equal(scene.getState().seconds,0);
        scene.dispose();
    } finally {globalThis.setTimeout=priorSet;globalThis.clearTimeout=priorClear;t.restore();}
});

test('lab attack button uses the active creature, not the survivor, and waits for End Turn', async () => {
    const t=await fight('long-sword',{creature:'badder',count:1});
    try {
        const b=gw.generateCharacter({species:'psh',name:'Attack test',rng:()=>.6}),ch=gw.deriveCharacter(b,gw.mutationDraft(b),[],{armorId:'hide',weaponId:'long-sword'});
        const setup={character:ch,creature:'podog',count:1,seed:'attack-d',manualSetup:true,surprise:false,hostile:true,activationMode:'manual'};
        const scene=t.mountCombat({root:t.root,practice:setup,openStats:()=>true});
        const cell=(x,y)=>t.make('board').children.find(c=>+c.dataset.x===x&&+c.dataset.y===y);
        const click=c=>t.make('board').dispatchEvent({type:'click',target:c});
        const player=scene.getState().actors[0];
        const free=t.make('board').children.find(c=>!c.dataset.actor&&!c.className.includes('wall')&&Math.abs(+c.dataset.x-player.x)+Math.abs(+c.dataset.y-player.y)===1);
        assert.ok(free);drag(t.make,'npc-1',+free.dataset.x,+free.dataset.y);scene.beginStaged();
        assert.equal(scene.getState().sequence.activeId,'npc-1');assert.equal(scene.selectedId(),'npc-1');
        scene.targetUnit('player');assert.equal(scene.targetId(),'player');assert.notEqual(slot(t.make,'attack').getAttribute('aria-disabled'),'true');
        slot(t.make,'attack').onclick();
        assert.equal(scene.getState().turn.action,'natural');assert.equal(scene.getState().sequence.activeId,'npc-1');assert.equal(scene.getState().seconds,0);
        assert.match(t.make('turnChip').textContent,/Action chosen/);assert.equal(slot(t.make,'attack').getAttribute('aria-disabled'),'true');
        slot(t.make,'endTurn').onclick();assert.equal(scene.getState().sequence.activeId,'player');assert.equal(scene.selectedId(),'player');
        scene.dispose();
    } finally {t.restore();}
});

test('compact shared tracker: selection, crosshair toggle, hover, context and sheet access do not change combat state', async () => {
    const t=await fight('long-sword',{creature:'badder',count:2});
    try {
        const b=gw.generateCharacter({species:'psh',name:'Compact tracker',rng:()=>.6});
        const ch=gw.deriveCharacter(b,gw.mutationDraft(b,'selected'),[],{armorId:'hide',weaponId:'long-sword'});
        const setup={character:ch,creature:'badder',count:2,seed:'compact',manualSetup:true,surprise:false,hostile:true,activationMode:'manual'};
        let inspected;
        const scene=t.mountCombat({root:t.root,practice:setup,openStats:()=>true,onInspect:id=>inspected=id});
        const row=id=>t.make('combatTracker').children[1].children.find(r=>r.dataset.actor===id);
        const cell=id=>t.make('board').children.find(c=>c.dataset.actor===id);
        const before=structuredClone(scene.getState());
        assert.equal(row('npc-1').children.length,2);
        assert.equal(row('npc-1').children[0].children[1].textContent, before.actors.find(a=>a.id==='npc-1').name);
        assert.ok(!row('npc-1').textContent.includes('HP'));
        row('npc-1').children[0].onclick();assert.equal(scene.selectedId(),'npc-1');assert.equal(scene.targetId(),null);
        row('npc-2').children[1].onclick();assert.equal(scene.targetId(),'npc-2');assert.equal(scene.selectedId(),'npc-1');
        row('npc-2').children[1].onclick();assert.equal(scene.targetId(),null);
        row('npc-2').onpointerenter();assert.match(cell('npc-2').className,/tracker-hover/);
        row('npc-2').onpointerleave();assert.doesNotMatch(cell('npc-2').className,/tracker-hover/);
        row('npc-2').oncontextmenu({preventDefault(){}});assert.equal(t.make('tokenMenu').hidden,false);
        t.make('tokenMenu').children[3].onclick();assert.equal(inspected,'npc-2');
        row('player').children[0].onclick();row('player').children[0].onclick();assert.equal(inspected,'player');
        assert.deepEqual(scene.getState(),before);
        scene.beginStaged();assert.equal(row(scene.getState().sequence.activeId).children[0].getAttribute('aria-current'),'step');scene.dispose();
    } finally {t.restore();}
});

test('sequenced campaign uses compact independent selection and targeting without revealing enemy sheets', async () => {
    const t=await fight('long-sword',{creature:'podog',count:2,definition:{...gw.CREATURES.podog,meeting:null}});
    const priorSet=globalThis.setTimeout,priorClear=globalThis.clearTimeout;globalThis.setTimeout=()=>1;globalThis.clearTimeout=()=>{};
    try {
        let inspected=null;
        const scene=t.mountCombat({root:t.root,characterId:t.id,activationMode:'assisted',onInspect:id=>inspected=id});
        const row=id=>t.make('combatTracker').children[1].children.find(r=>r.dataset.actor===id);
        const before=structuredClone(scene.getState());
        row('player').children[0].onclick();assert.equal(scene.selectedId(),'player');assert.equal(scene.targetId(),null);
        row('npc-2').children[1].onclick();assert.equal(scene.targetId(),'npc-2');assert.equal(scene.selectedId(),'player');
        assert.equal(row('npc-2').children[0].ondblclick,undefined);
        row('npc-2').oncontextmenu({preventDefault(){}});assert.equal(t.make('tokenMenu').children[3].disabled,true);
        assert.equal(inspected,null);assert.deepEqual(scene.getState(),before);
        assert.throws(()=>scene.editActor('npc-2',{hp:1}),/laboratory only/);
        scene.dispose();
    } finally {globalThis.setTimeout=priorSet;globalThis.clearTimeout=priorClear;t.restore();}
});

test('living laboratory starts exploration, patrols, then activates tracker on detection without redeployment', async()=>{
    const t=await fight('long-sword',{creature:'badder',count:1});
    try {
        const base=gw.generateCharacter({species:'psh',name:'Explorer',rng:()=>.6});
        const setup={character:gw.deriveCharacter(base,gw.mutationDraft(base,'selected'),[],{armorId:'hide',weaponId:'long-sword'}),creature:'badder',count:1,ground:'clear',seed:'living-ui',manualSetup:true,activationMode:'manual',surprise:false,hostile:true};
        const before=structuredClone(t.readCampaign()), scene=t.mountCombat({root:t.root,practice:setup});
        scene.selectUnit('player');scene.moveSelected(1,5);scene.selectUnit('npc-1');scene.moveSelected(11,5);
        const enemy=structuredClone(scene.getState().actors[1]);
        slot(t.make,'explore').onclick();assert.equal(scene.isExploring(),true);assert.equal(t.make('combatTracker').hidden,true);
        assert.match(t.make('turnChip').textContent,/EXPLORATION/);
        scene.selectUnit('npc-1');assert.equal(scene.moveSelected(10,5),false);scene.selectUnit('player');
        assert.equal(scene.moveSelected(2,5),true);assert.equal(scene.getState().turn,undefined);
        const target={x:9,y:5};scene.moveSelected(target.x,target.y);
        assert.equal(scene.isExploring(),false);assert.equal(scene.isStaged(),false);assert.ok(scene.getState().sequence.activeId);
        assert.equal(t.make('combatTracker').hidden,false);assert.match(scene.getState().log.join('\n'),/detects the party/);
        assert.equal(scene.getState().actors[1].hp,enemy.hp);assert.equal(scene.getState().seconds,0);
        assert.deepEqual(t.readCampaign(),before);scene.dispose();
    } finally {t.restore();}
});

test('campaign mounts and resumes a living encounter with original actor IDs and positions',async()=>{
    const t=await fight('long-sword',{creature:'badder',count:1});
    try {
        const {getScene,startOf}=await import('../../../gamma-world/scenes.js');
        const {initializeLiving,requestLivingEncounter,livingField,sceneActors}=await import('../../../gamma-world/living-encounters.js');
        const {updateEntry}=await import('../../../gamma-world/campaign.js');
        const map=getScene('ancient-annex');let e=initializeLiving({...t.readCampaign().characters[t.id],...startOf(map.id),pendingEncounter:null},map,()=>.5);
        e=requestLivingEncounter({...e,position:{x:10,y:7}},map);
        updateEntry(t.id,()=>e);
        let scene=t.mountCombat({root:t.root,characterId:t.id,activationMode:'manual',field:()=>livingField(e,map)});
        assert.deepEqual(scene.getState().actors.filter(a=>a.side==='right'&&!a.standby).map(a=>[a.id,a.x,a.y,a.hp]),sceneActors(e,map).filter(a=>a.creatureKey==='straggler').map(a=>[a.id,a.x,a.y,a.hp]));
        assert.deepEqual(scene.position(),e.position);assert.equal(scene.scene.home,map.id);
        const snapshot=JSON.parse(JSON.stringify(scene.getState()));scene.dispose();
        scene=t.mountCombat({root:t.root,characterId:t.id,activationMode:'manual',field:()=>{throw Error('Cannot recreate a saved battle');}});
        assert.deepEqual(scene.getState(),snapshot);scene.dispose();
    }finally{t.restore();}
});

test('campaign turn order: clicking a foe targets it and keeps the survivor selected; Space repeats the attack each turn', async () => {
    const t=await fight('long-sword',{creature:'podog',count:1,definition:{...gw.CREATURES.podog,meeting:null}});
    const priorSet=globalThis.setTimeout,priorClear=globalThis.clearTimeout,queue=[];globalThis.setTimeout=f=>{queue.push(f);return queue.length;};globalThis.clearTimeout=()=>{};
    const runAI=scene=>{for(let n=0;n<40&&queue.length&&scene.getState().status==='active'&&scene.getState().sequence.activeId!=='player';n++)queue.shift()();queue.length=0;};
    try {
        const scene=t.mountCombat({root:t.root,characterId:t.id,activationMode:'assisted'});
        runAI(scene);
        const cell=id=>t.make('board').children.find(c=>c.dataset.actor===id);
        t.make('board').dispatchEvent({type:'click',target:cell('npc-1')});
        assert.equal(scene.targetId(),'npc-1');assert.equal(scene.selectedId(),'player');
        slot(t.make,'attack').onclick();
        const swings=()=>(scene.getState().cards??[]).filter(c=>c.attackerSide==='left').length;
        let before=swings();
        for(let round=0;round<6&&scene.getState().status==='active';round++){
            if(scene.getState().sequence.activeId!=='player'){runAI(scene);continue;}
            before=swings();scene.pass();
            if(scene.getState().status!=='active')break;
            const p=scene.getState().actors[0],f=scene.getState().actors[1];
            if(Math.max(Math.abs(p.x-f.x),Math.abs(p.y-f.y))<=1&&!p.fled){assert.ok(swings()>before||scene.getState().status!=='active','Space attacks the marked foe');break;}
            runAI(scene);
        }
        assert.ok(swings()>0);
        scene.dispose();
    } finally {globalThis.setTimeout=priorSet;globalThis.clearTimeout=priorClear;t.restore();}
});

test('movement keys stop at the normal move; Shift goes on into extra movement, shown yellow, with footprints and a tally', async () => {
    const t = await fight('long-sword', { creature: 'podog', count: 1, definition: { ...gw.CREATURES.podog, meeting: null } });
    try {
        const scene = t.mountCombat({ root: t.root, characterId: t.id });
        const s0 = scene.getState(), me = s0.actors[0], normal = gw.movementLimit(me, 'normal');
        const free = k => { const p = scene.position(), to = { a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] }[k]; const x = p.x + to[0], y = p.y + to[1]; return x >= 0 && y >= 0 && x < s0.width && y < s0.height && !gw.blockedCell(scene.getState(), x, y) && !scene.getState().actors.some(a => a.hp > 0 && a.x === x && a.y === y); };
        let steps = 0, guard = 0;
        while (scene.getState().turn.moved + 3 <= normal + 1e-9 && guard++ < 40) { const k = ['a', 'w', 's', 'd'].find(free); if (!k) break; scene.key(press(k)); steps++; }
        const moved = scene.getState().turn.moved;
        assert.ok(moved > 0 && moved <= normal + 1e-9);
        const k = ['a', 'w', 's', 'd'].find(free), before = scene.position();
        scene.key(press(k));
        assert.deepEqual(scene.position(), before, 'a plain key does not step past the normal move');
        assert.match(t.make('guidance').textContent, /Normal move used\. Hold Shift/);
        scene.key({ key: k, shiftKey: true, preventDefault() {} });
        assert.notDeepEqual(scene.position(), before, 'Shift steps on');
        assert.equal(gw.effectivePace(scene.getState(), 'normal'), 'trot');
        const k2 = ['a', 'w', 's', 'd'].find(free); if (k2) scene.key({ key: k2, shiftKey: true, preventDefault() {} });
        const board = t.make('board').children;
        assert.ok(board.some(c => c.className.includes('trail-normal')) && board.some(c => c.className.includes('trail-extra')), 'footprints, green then yellow');
        assert.ok(board.find(c => c.dataset.actor === 'player').children.some(c => c.className === 'move-tag'));
        assert.match(t.make('turnChip').textContent, /Charge/);
        assert.ok(walk(t.make('combatBar')).next && [...walk(t.make('combatBar'))].some(c => c.dataset.pace === 'charge' && c.className.includes(' on')));
        scene.dispose();
    } finally { t.restore(); }
});
