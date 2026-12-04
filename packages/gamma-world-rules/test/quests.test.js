// Quests (v0.6.82): story quests, the leaders' generated tasks, steps read from the save, handing in and rewards.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';
import { saveRecord, readCampaign } from '../../../gamma-world/campaign.js';
import { offers, accept, handIn, abandon, progressQuests, taskFor, readyToHandIn, currentStep, stepCount, tallyFight, activeQuests, isDone, PERIOD_DAYS } from '../../../gamma-world/quests.js';
import { runAction } from '../../../gamma-world/actions.js';
import { getScene, sitePosition } from '../../../gamma-world/scenes.js';
import { initializeLiving } from '../../../gamma-world/living-encounters.js';
import { countOf } from '../../../gamma-world/items.js';
import { characterFor, purse } from '../../../gamma-world/settlement.js';

const storage = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
function survivor() {
    const s = storage(), base = gw.generateCharacter({ species: 'psh', name: 'Quester', rng: () => .5 });
    const id = saveRecord({ format: 'graycloak-gw-workshop', version: 2, base, generation: gw.mutationDraft(base, 'selected'), choices: [], equipment: { armorId: 'hide', weaponId: 'spear' }, weightKg: 70 }, null, s);
    return { ...readCampaign(s).characters[id], started: true };
}
const standAt = (e, scene, site) => ({ ...e, scene, sceneRev: getScene(scene).rev ?? null, position: sitePosition(getScene(scene), site) });

test('Varn offers The Seedling; The Holding Block waits for it; tasks are the same for the same character and period', () => {
    const e = survivor();
    assert.deepEqual(offers(e, 'varn').map(q => q.id), ['seedling', `task:varn:0`]);
    assert.equal(offers(e, 'varn').some(q => q.id === 'holding-block'), false);
    assert.deepEqual(taskFor(e, 'lynara'), taskFor({ ...e }, 'lynara'), 'worked out, not rolled');
    assert.notEqual(taskFor(e, 'lynara').id, taskFor({ ...e, days: PERIOD_DAYS }, 'lynara').id, 'a new task every three days');
    assert.equal(taskFor(e, 'rat-clerk'), null, 'the Rats’ clerk sends you to Whisker');
});

test('The Seedling: kill the crep seedling at the mud patch, hand it in to Varn, pick a reward', () => {
    let e = standAt(survivor(), 'reptiles-home', 'leader');
    e = runAction(e, 'questAccept', { id: 'seedling', npc: 'varn' }).entry;
    assert.equal(currentStep(e, 'seedling').kind, 'clear');
    assert.throws(() => runAction(e, 'questHandIn', { id: 'seedling', npc: 'varn', choice: 'antidote-12' }), /more to do/);
    // Down at the mud patch, the seedling is killed (as a won fight leaves it).
    const mud = getScene('mud-patch');
    let there = initializeLiving(standAt(e, 'mud-patch', 'trail'), mud, () => .5);
    there.livingScenes['mud-patch'].actors[0].hp = 0;
    const r = progressQuests(there);
    assert.match(r.news[0], /The Seedling: the crep seedling is dead\. Return to Varn/);
    assert.equal(readyToHandIn(r.entry, 'seedling'), true);
    const back = standAt(r.entry, 'reptiles-home', 'leader'), xp = characterFor(back).experience, money = purse(back);
    assert.throws(() => runAction(back, 'questHandIn', { id: 'seedling', npc: 'varn' }), /Choose a reward/);
    assert.throws(() => runAction(standAt(back, 'cats-home', 'leader'), 'questHandIn', { id: 'seedling', npc: 'varn', choice: 'antidote-12' }), /not here/);
    const done = runAction(back, 'questHandIn', { id: 'seedling', npc: 'varn', choice: 'antidote-12' });
    assert.equal(isDone(done.entry, 'seedling'), true);
    assert.equal(countOf(done.entry, 'antidote-12'), 1);
    assert.equal(purse(done.entry), money + 80);
    assert.equal(characterFor(done.entry).experience, xp + 300);
    assert.ok(offers(done.entry, 'varn').some(q => q.id === 'holding-block'), 'the next quest opens');
});

test('generated tasks: Prince’s kill count is read from fights won after taking it; Bramble’s lost cub is found by going there', () => {
    let e = standAt(survivor(), 'dogs-home', 'leader');
    e = tallyFight(e, { status: 'victory', actors: [{ side: 'right', name: 'Badder 1', hp: 0 }] }); // before the task: does not count
    const task = taskFor(e, 'prince');
    e = runAction(e, 'questAccept', { id: task.id, npc: 'prince' }).entry;
    const n = task.steps[0].n;
    assert.equal(stepCount(e, task.steps[0], activeQuests(e)[0].state), `0 of ${n}`);
    e = tallyFight(e, { status: 'victory', actors: Array.from({ length: n }, (_, i) => ({ side: 'right', name: `Podog ${i + 1}`, hp: i === 0 ? 3 : 0, captive: i === 0 })) });
    assert.equal(e.tally.captives.Podog, 1);
    e = tallyFight(e, { status: 'victory', actors: [{ side: 'right', name: 'Podog 9', hp: 0 }] });
    e = progressQuests(e).entry;
    assert.equal(readyToHandIn(e, task.id), true);
    const out = runAction(e, 'questHandIn', { id: task.id, npc: 'prince' });
    assert.match(out.news.join(' '), /Thin the Prowlers completed: \d+ experience, \d+ domars/);
    assert.ok(!offers(out.entry, 'prince').some(q => q.id === task.id), 'one task per period');

    let b = standAt(survivor(), 'eden-valley', 'bears');
    const cub = taskFor(b, 'bramble');
    b = runAction(b, 'questAccept', { id: cub.id, npc: 'bramble' }).entry;
    const step = cub.steps[0];
    b = standAt(b, 'eden-valley', step.site);
    const moved = runAction(b, 'news');
    assert.match(moved.news.join(' '), /is found and sent home/);
    assert.equal(abandon(moved.entry, cub.id).entry.questLog.active[cub.id], undefined);
});

test('The Holding Block: the release order is taken from Fort Marsh’s terminal and handed over to Varn', () => {
    let e = standAt(survivor(), 'reptiles-home', 'leader');
    e = { ...e, questLog: { active: {}, done: { seedling: 0 } } };
    e = runAction(e, 'questAccept', { id: 'holding-block', npc: 'varn' }).entry;
    // At the fort, beside the terminal.
    const fort = getScene('fort-marsh'), terminal = fort.objects.find(o => o.id === 'marshal-terminal');
    let at = { ...initializeLiving(standAt(e, 'fort-marsh', 'road-east'), fort, () => .5), position: { x: terminal.x, y: terminal.y - 1 } };
    const took = runAction(at, 'useObject', { id: 'marshal-terminal' });
    assert.match(took.news.join(' '), /The Holding Block: you have the release order\. Return to Varn/);
    const done = runAction(standAt(took.entry, 'reptiles-home', 'leader'), 'questHandIn', { id: 'holding-block', npc: 'varn' });
    assert.equal(countOf(done.entry, 'release-order'), 0, 'handed over');
    assert.equal(isDone(done.entry, 'holding-block'), true);
});

test('new places: the tribes’ homes lead back to the valley, the mud patch holds the seedling, Fort Marsh has Pike', () => {
    for (const t of ['rats', 'badgers', 'reptiles', 'cats', 'rabbits', 'dogs']) {
        const sc = getScene(`${t}-home`), gate = sc.sites.find(s => s.id === 'gate');
        assert.equal(gate.to, 'eden-valley'); assert.equal(gate.arrive, t);
        assert.equal(getScene('eden-valley').sites.find(s => s.id === t).to, sc.id);
        assert.ok(sc.sites.find(s => s.id === 'leader').npc);
    }
    assert.equal(getScene('eden-valley').sites.find(s => s.id === 'bears').npc, 'bramble');
    assert.equal(getScene('mud-patch').living.groups[0].spawns[0].id, 'crep-seedling');
    assert.equal(getScene('fort-marsh').living.groups[0].disposition, 'neutral');
    assert.equal(getScene('ancient-annex').living.groups[0].creature, 'straggler');
});

test('a fight won on the mud patch finishes The Seedling: the fight itself says so, and the kill is counted', async () => {
    const { fightBegin, fightStep } = await import('../../../gamma-world/fight-rules.js');
    const { requestLivingEncounter } = await import('../../../gamma-world/living-encounters.js');
    let e = standAt(survivor(), 'reptiles-home', 'leader');
    e = runAction(e, 'questAccept', { id: 'seedling', npc: 'varn' }).entry;
    const mud = getScene('mud-patch');
    e = initializeLiving(standAt(e, 'mud-patch', 'trail'), mud, () => .5);
    e = { ...e, position: { x: 12, y: 4 } };
    e = requestLivingEncounter(e, mud, { hostile: true, targetId: 'crep-seedling' });
    const seq = [.3, .8, .55, .1, .9]; let k = 0; const cyc = () => seq[k++ % seq.length];
    let f = fightBegin(e, cyc).entry;
    assert.equal(f.encounter.field.sceneId ?? f.encounter.field.livingScene, 'mud-patch', 'fought on the map itself (3 m cells)');
    // End it: the seedling falls to the survivor's next blow.
    const st = structuredClone(f.encounter), crep = st.actors.find(a => a.id === 'crep-seedling');
    Object.assign(crep, { hp: 1, x: st.actors[0].x - 1, y: st.actors[0].y }); Object.assign(st.actors[0], { hp: 200, maxHp: 200 });
    st.sequence.activeId = 'player'; st.turn = { ...st.turn, action: null, moved: 0 }; st.actors[0].acted = false;
    f = { ...f, encounter: st };
    let out = null;
    for (let i = 0; i < 60 && !out; i++) {
        const s = f.encounter, mine = s.sequence.activeId === 'player';
        const c = mine && !s.turn.action ? { type: 'attack', action: 'weapon', mode: 'melee', targetId: 'crep-seedling' } : mine || s.turn.action || s.turn.moved ? { type: 'end' } : { type: 'ai' };
        const r = fightStep(f, c, cyc);
        if (r.state.status !== 'active') out = r; else f = r.entry;
    }
    assert.ok(out, 'the fight ended');
    assert.equal(out.state.status, 'victory');
    assert.equal(out.entry.tally.kills['Crep seedling'], 1);
    assert.match(out.entry.advancement.news.join(' '), /The Seedling: the crep seedling is dead\. Return to Varn/);
    assert.equal(readyToHandIn(out.entry, 'seedling'), true);
});
