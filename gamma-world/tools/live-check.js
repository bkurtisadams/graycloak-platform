// Gamma World live server check (v0.6.61). Paste all of this into the browser console on the game's Character Select
// page (http://localhost:8000/gamma-world/), signed in. It works on three throwaway characters ("Live Check ...",
// ids gwtest-...): one at the trading post, one at the forest clearing for a fight, one on the road. It uploads them,
// plays them on the server, and removes them. Your own characters and this browser's saves are not touched.
// Add ?emu=1 to the page address to check the local emulators instead.
(async () => {
    const SDK = 'https://www.gstatic.com/firebasejs/10.12.2';
    const results = [], times = [];
    const note = (check, ok, detail = '') => { results.push({ check, result: ok ? 'PASS' : 'FAIL', detail }); (ok ? console.log : console.warn)(`${ok ? 'PASS' : 'FAIL'}  ${check}${detail ? ' — ' + detail : ''}`); return ok; };
    const { connectOnline } = await import('./online-play.js');
    const session = await connectOnline();
    if (!note('signed in', !!session.user, session.user ? `${session.user.email ?? session.user.displayName} (${session.emulators ? 'local emulators' : 'live server'})` : 'Sign in first, then paste again.')) return report();
    // The page's own Firebase app, so the call is made as the signed-in player.
    const [appSdk, fnSdk] = await Promise.all([import(`${SDK}/firebase-app.js`), import(`${SDK}/firebase-functions.js`)]);
    const fns = fnSdk.getFunctions(appSdk.getApps().find(a => a.name === 'gamma-world'), 'us-central1');
    if (session.emulators) { try { fnSdk.connectFunctionsEmulator(fns, '127.0.0.1', 5001); } catch {} }
    const callable = fnSdk.httpsCallable(fns, 'gwCommand');
    const call = async (data, label = data.op) => {
        const t = performance.now();
        try { const r = (await callable(data)).data; times.push({ label, ms: Math.round(performance.now() - t) }); return r; }
        catch (e) { times.push({ label, ms: Math.round(performance.now() - t) }); return { ok: false, code: e.code, error: e.message }; }
    };
    const act = (id, name, args = {}) => call({ op: 'act', id, name, args }, 'act');

    // 1. The server answers.
    const mine = await call({ op: 'mine' });
    if (!note('server answers (mine)', mine.ok, mine.ok ? `${mine.characters.length} character(s) of yours on the server` : `${mine.code}: ${mine.error} — is it deployed (gamma-world\\functions\\deploy.bat)?`)) return report();

    const gw = await import('../packages/gamma-world-rules/index.js');
    const { loadRegion } = await import('./world.js');
    const { registerScene, scenePath, sitePosition, startOf } = await import('./scenes.js');
    let region = null;
    try { region = registerScene(await loadRegion()); } catch (e) { note('the region map loads here', false, e.message); }
    const stamp = Date.now(), made = [];
    const survivor = (suffix, where) => {
        const base = gw.generateCharacter({ species: 'psh', name: `Live Check ${suffix}`, rng: Math.random });
        return { id: `gwtest-${stamp}-${suffix.toLowerCase()}`, record: { format: 'graycloak-gw-workshop', version: 2, base, generation: gw.mutationDraft(base, 'selected'), choices: [], equipment: { weaponId: 'club' }, weightKg: 70 },
            inventory: [], progress: null, encounter: null, started: true, domars: 100, ...where };
    };
    const upload = async (e, what) => { const r = await call({ op: 'upload', entry: e }); if (r.ok) made.push(e.id); note(`upload ${what}`, r.ok, r.ok ? '' : `${r.code}: ${r.error}`); return r.ok ? r : null; };
    const clock = e => (e.days ?? 0) * 1440 + (e.minutes ?? 360);

    try {
        // 2. At the trading post: uploads, trade, the bag, companions, a new name; and the browser cannot write.
        const trader = survivor('Trade', startOf('eden-valley'));
        const up = await upload(trader, 'a character at the trading post');
        if (up) {
            const again = await call({ op: 'upload', entry: trader });
            note('the same character cannot be uploaded twice', again.code === 'already-exists', again.code ?? 'accepted');
            const forged = await call({ op: 'push', id: trader.id, records: { character: { base: up.records.character.rev, data: { ...up.records.character.data, domars: 9999 } } } });
            note('a save sent from the browser is refused (locked)', forged.code === 'locked', forged.code ?? 'accepted');
            const buy = await call({ op: 'trade', id: trader.id, action: 'buy', args: { item: 'dagger' } }, 'trade');
            note('trade runs on the server', buy.ok && buy.records.character.data.domars < 100, buy.ok ? `purse 100 → ${buy.records.character.data.domars}` : `${buy.code}: ${buy.error}`);
            const drop = await act(trader.id, 'drop', { kind: 'weapon', id: 'dagger' });
            const pile = drop.records?.world?.data?.scenes?.['eden-valley']?.ground?.find(g => g.item?.id === 'dagger' || g.item?.name === 'Dagger');
            note('dropping leaves the item on the shared ground', drop.ok && !!pile, drop.ok ? (pile ? `pile ${pile.id}` : 'no pile found') : `${drop.code}: ${drop.error}`);
            if (pile) { const back = await act(trader.id, 'recover', { cargo: pile.id }); note('and it can be picked up again', back.ok, back.ok ? '' : `${back.code}: ${back.error}`); }
            const seek = await act(trader.id, 'seek');
            note('companions are sought with the server\'s dice', seek.ok && !!seek.records.character.data.recruit, seek.ok ? `d6 ${seek.records.character.data.recruit?.roll}` : `${seek.code}: ${seek.error}`);
            const named = await act(trader.id, 'rename', { name: 'Live Check Renamed' });
            note('a new name is given on the server', named.ok && named.records.character.data.record.base.name === 'Live Check Renamed', named.ok ? '' : `${named.code}: ${named.error}`);
            const odd = await act(trader.id, 'nonsense');
            note('an unknown action is refused', odd.code === 'failed-precondition', odd.code ?? 'accepted');
        }

        // 3. At the forest clearing: the place is searched, a badder is met, and the server plays the fight.
        if (region) {
            const clearing = region.sites.find(s => s.id === 'clearing');
            const fighter = survivor('Fight', { scene: region.id, sceneRev: region.rev ?? null, position: { x: clearing.x, y: clearing.y } });
            if (await upload(fighter, 'a character at the forest clearing')) {
                const met = await act(fighter.id, 'interact');
                note('the clearing is investigated on the server', met.ok && met.kind === 'encounter', met.ok ? met.news?.[0] ?? '' : `${met.code}: ${met.error}`);
                const begun = await call({ op: 'begin', id: fighter.id }, 'begin');
                if (note('the server begins the fight', begun.ok && !!begun.state, begun.ok ? `${begun.state.actors.length} combatants placed, round ${begun.state.round}${begun.state.status !== 'active' ? `, already over: ${begun.state.status}` : ''}` : `${begun.code}: ${begun.error}`)) {
                    const twice = await call({ op: 'begin', id: fighter.id }, 'begin');
                    note('a fight cannot be begun twice', twice.code === 'failed-precondition', twice.code ?? 'accepted');
                    if (begun.state.status === 'active') {
                        const busy = await act(fighter.id, 'interact');
                        note('nothing else is done during a fight', busy.code === 'failed-precondition', busy.ok ? 'accepted' : busy.error);
                    }
                    let state = begun.state, rev = begun.records.fight.rev, n = 0;
                    const stale = { ...(state.meeting?.open ? { type: 'meet', choice: 'attack' } : { type: state.turn?.action ? 'end' : 'ai' }), expectedRevision: state.revision };
                    while (state.status === 'active' && n < 300) {
                        // The clearing's badder is met first (it is not hostile): the survivor chooses to fight.
                        const command = state.meeting?.open ? { type: 'meet', choice: 'attack' } : { type: state.turn?.action ? 'end' : 'ai' };
                        const r = await call({ op: 'fight', id: fighter.id, command: { ...command, expectedRevision: state.revision }, base: rev }, 'fight');
                        if (!r.ok) { note('fight command', false, `after ${n}: ${r.code}: ${r.error}`); break; }
                        state = r.state; rev = r.records.fight?.rev ?? rev; n++;
                        if (n === 1 && state.status === 'active') {
                            const old = await call({ op: 'fight', id: fighter.id, command: stale }, 'fight');
                            note('a command on an old copy of the fight is refused as stale', old.code === 'stale', old.code ?? 'accepted');
                        }
                    }
                    note('the fight is played to its end by the server', state.status !== 'active', `${n} commands, ended: ${state.status}`);
                    const none = await call({ op: 'fight', id: fighter.id, command: { type: 'ai' } }, 'fight');
                    note('no fight, no fight commands', none.code === 'failed-precondition', none.code ?? 'accepted');
                }
            }

            // 4. On the road: a walk, no leaping, a camp.
            const home = sitePosition(region, 'eden-valley');
            const walker = survivor('Road', { scene: region.id, sceneRev: region.rev ?? null, position: home });
            const up2 = await upload(walker, 'a character on the road');
            if (up2) {
                const route = scenePath(region, home, { x: Math.min(region.cols - 1, home.x + 3), y: home.y });
                const walk = await call({ op: 'travel', id: walker.id, route, opts: { pace: 'travel' } }, 'travel');
                const after = walk.records?.character?.data;
                note('the server walks a route', walk.ok && walk.walked.length >= 1, walk.ok ? `${walk.walked.length} of ${route.length} steps, ${walk.logs.length} log lines, ${clock(after) - clock(up2.records.character.data)} minutes${walk.stop ? `, stopped: ${walk.stop}` : ''}` : `${walk.code}: ${walk.error}`);
                const leap = await call({ op: 'travel', id: walker.id, route: [{ x: Math.max(0, (after?.position?.x ?? home.x) - 6), y: home.y }] }, 'travel');
                note('no leaping across the map', leap.code === 'failed-precondition', leap.code ?? 'accepted');
                if (walk.ok && walk.stop === 'encounter') {
                    const stuck = await call({ op: 'camp', id: walker.id }, 'camp');
                    note('no camping with an encounter waiting', stuck.code === 'failed-precondition', stuck.code ?? 'accepted');
                } else {
                    const rest = await call({ op: 'camp', id: walker.id, opts: {} }, 'camp');
                    note('camping on the server', rest.ok && rest.records.character.data.awake === 0, rest.ok ? (rest.logs.find(l => /Slept/.test(l.text))?.text ?? '') : `${rest.code}: ${rest.error}`);
                }
            }
        }
    } finally {
        // 5. Clean up.
        for (const id of made) {
            const gone = await call({ op: 'remove', id });
            note(`test character removed (${id.split('-').pop()})`, gone.ok, gone.ok ? '' : `${gone.code}: ${gone.error} — remove ${id} by hand if it shows in the Online panel`);
        }
    }
    report();

    function report() {
        const sorted = l => times.filter(t => !l || t.label === l).map(t => t.ms).sort((a, b) => a - b), mid = a => a.length ? a[Math.floor(a.length / 2)] : null;
        console.table(results);
        const all = sorted();
        if (all.length) console.log(`Calls: ${all.length}. Time per call: median ${mid(all)} ms, slowest ${all.at(-1)} ms (the first call can be slow while the server wakes).`);
        for (const [label, name] of [['fight', 'Fight commands'], ['travel', 'Travel commands'], ['act', 'Actions']]) { const a = sorted(label); if (a.length) console.log(`${name}: ${a.length}, median ${mid(a)} ms, slowest ${a.at(-1)} ms.`); }
        const failed = results.filter(r => r.result === 'FAIL').length;
        console.log(failed ? `%c${failed} check(s) failed — copy this output for Claude.` : '%cAll checks passed.', `font-weight:bold;color:${failed ? '#d9534f' : '#5cb85c'}`);
    }
})();
