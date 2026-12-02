// Gamma World live server check (v0.6.60). Paste all of this into the browser console on the game's Character Select
// page (http://localhost:8000/gamma-world/), signed in. It works on its own throwaway character ("Live Check",
// id gwtest-..., and a second one for travel), which it uploads, trades with, fights with, walks, and then removes from the server. Your own characters and
// this browser's saves are not touched. Add ?emu=1 to the page address to check the local emulators instead.
(async () => {
    const SDK = 'https://www.gstatic.com/firebasejs/10.12.2';
    const results = [], times = [];
    const note = (check, ok, detail = '') => { results.push({ check, result: ok ? 'PASS' : 'FAIL', detail }); (ok ? console.log : console.warn)(`${ok ? 'PASS' : 'FAIL'}  ${check}${detail ? ' — ' + detail : ''}`); return ok; };
    const { connectOnline } = await import('./online-play.js');
    const session = await connectOnline();
    if (!note('signed in', !!session.user, session.user ? `${session.user.email ?? session.user.displayName} (${session.emulators ? 'local emulators' : 'live server'})` : 'Sign in first, then paste again.')) return;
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

    // 1. The server answers.
    const mine = await call({ op: 'mine' });
    if (!note('server answers (mine)', mine.ok, mine.ok ? `${mine.characters.length} character(s) of yours on the server` : `${mine.code}: ${mine.error} — is it deployed (gamma-world\\functions\\deploy.bat)?`)) return report();

    // 2. A throwaway character at the Eden Valley trading post.
    const gw = await import('../packages/gamma-world-rules/index.js');
    const { characterFor } = await import('./settlement.js');
    const { startOf } = await import('./scenes.js');
    const id = `gwtest-${Date.now()}`, base = gw.generateCharacter({ species: 'psh', name: 'Live Check', rng: Math.random });
    const entry = { id, record: { format: 'graycloak-gw-workshop', version: 2, base, generation: gw.mutationDraft(base, 'selected'), choices: [], equipment: { weaponId: 'club' }, weightKg: 70 },
        inventory: [], progress: null, encounter: null, started: true, domars: 100, ...startOf('eden-valley') };
    const up = await call({ op: 'upload', entry });
    if (!note('upload a character', up.ok, up.ok ? `character rev ${up.records.character.rev}` : `${up.code}: ${up.error}`)) return report();

    try {
        // 3. Rules held by the server.
        const again = await call({ op: 'upload', entry });
        note('the same character cannot be uploaded twice', again.code === 'already-exists', again.code ?? 'accepted');
        const buy = await call({ op: 'trade', id, action: 'buy', args: { item: 'dagger' } }, 'trade');
        note('trade runs on the server', buy.ok && buy.records.character.data.domars < 100, buy.ok ? `purse 100 → ${buy.records.character.data.domars}` : `${buy.code}: ${buy.error}`);

        // 4. A badder is met (as travel finds one), the server begins the fight and plays it.
        const met = await call({ op: 'push', id, records: { fight: { base: buy.records.fight?.rev ?? 0, data: { encounter: null, pendingEncounter: { creature: 'badder', count: 1, site: 'wandering', hostile: true } } } } });
        if (!note('an encounter reaches the server', met.ok, met.ok ? `fight rev ${met.revs.fight}` : `${met.code}: ${met.error}`)) return;
        const begun = await call({ op: 'begin', id, base: met.revs.fight }, 'begin');
        if (!note('the server begins the fight', begun.ok && begun.state?.status === 'active', begun.ok ? `${begun.state.actors.length} combatants placed, round ${begun.state.round}` : `${begun.code}: ${begun.error}`)) return;
        const twice = await call({ op: 'begin', id }, 'begin');
        note('a fight cannot be begun twice', twice.code === 'failed-precondition', twice.code ?? 'accepted');
        const busy = await call({ op: 'trade', id, action: 'buy', args: { item: 'dagger' } }, 'trade');
        note('no trading during a fight', busy.code === 'failed-precondition', busy.ok ? 'accepted' : busy.error);
        let state = begun.state, rev = begun.records.fight.rev, n = 0, first = null;
        const stale = { type: state.turn?.action ? 'end' : 'ai', expectedRevision: state.revision };
        while (state.status === 'active' && n < 300) {
            const r = await call({ op: 'fight', id, command: { type: state.turn?.action ? 'end' : 'ai', expectedRevision: state.revision }, base: rev }, 'fight');
            if (!r.ok) { note('fight command', false, `after ${n}: ${r.code}: ${r.error}`); break; }
            first ??= r; state = r.state; rev = r.records.fight?.rev ?? rev; n++;
            if (n === 1 && state.status === 'active') {
                const old = await call({ op: 'fight', id, command: stale }, 'fight');
                note('a command on an old copy of the fight is refused as stale', old.code === 'stale', old.code ?? 'accepted');
            }
        }
        note('fight commands played by the server', state.status !== 'active', `${n} commands, ended: ${state.status}`);
        note('the server sends the fight\'s log back', (first?.state?.log?.length ?? 0) > begun.state.log.length, `${first?.state?.log?.length ?? 0} log lines after the first command`);
        const after = await call({ op: 'mine' });
        const ch = after.characters?.find(c => c.id === id)?.records;
        note('the fight result is kept on the character', !!ch?.character.data.progress && !ch.fight?.data?.encounter, ch ? `HP lost ${ch.character.data.progress?.damage}, experience ${ch.character.data.progress?.experience ?? 0}, ${ch.fight?.data?.encounter ? 'fight still in progress' : 'no fight in progress'}` : 'character missing');
        const none = await call({ op: 'fight', id, command: { type: 'ai' } }, 'fight');
        note('no fight, no fight commands', none.code === 'failed-precondition', none.code ?? 'accepted');
    } finally {
        // 5. Travel on the region map, with a second throwaway character standing at Eden Valley's gate.
        await travelChecks();
        // 5. Clean up.
        const gone = await call({ op: 'remove', id });
        const left = await call({ op: 'mine' });
        note('the test character is removed', gone.ok && !left.characters?.some(c => c.id === id), gone.ok ? '' : `${gone.code}: ${gone.error} — remove ${id} by hand if it shows in the Online panel`);
    }
    report();

    async function travelChecks() {
        const { loadRegion } = await import('./world.js');
        const { registerScene, scenePath, sitePosition } = await import('./scenes.js');
        let region;
        try { region = registerScene(await loadRegion()); } catch (e) { note('the region map loads', false, e.message); return; }
        const tid = `gwtest-${Date.now()}-road`, home = sitePosition(region, 'eden-valley'), clock = e => (e.days ?? 0) * 1440 + (e.minutes ?? 360);
        const walker = { ...entry, id: tid, record: { ...entry.record, base: { ...entry.record.base, name: 'Live Check Road' } }, scene: region.id, sceneRev: region.rev ?? null, position: home };
        const up2 = await call({ op: 'upload', entry: walker });
        if (!note('a second character goes on the server, on the region map', up2.ok, up2.ok ? '' : `${up2.code}: ${up2.error}`)) return;
        try {
            const route = scenePath(region, home, { x: Math.min(region.cols - 1, home.x + 3), y: home.y });
            const walk = await call({ op: 'travel', id: tid, route, opts: { pace: 'travel' } }, 'travel');
            const after = walk.records?.character?.data;
            note('the server walks a route', walk.ok && walk.walked.length >= 1, walk.ok ? `${walk.walked.length} of ${route.length} steps, ${walk.logs.length} log lines, ${clock(after) - clock(up2.records.character.data)} minutes${walk.stop ? `, stopped: ${walk.stop}` : ''}` : `${walk.code}: ${walk.error}`);
            const leap = await call({ op: 'travel', id: tid, route: [{ x: Math.max(0, (after?.position?.x ?? home.x) - 6), y: home.y }] }, 'travel');
            note('no leaping across the map', leap.code === 'failed-precondition', leap.code ?? 'accepted');
            if (walk.ok && walk.stop === 'encounter') {
                const stuck = await call({ op: 'camp', id: tid }, 'camp');
                note('no camping with an encounter waiting', stuck.code === 'failed-precondition', stuck.code ?? 'accepted');
            } else {
                const rest = await call({ op: 'camp', id: tid, opts: {} }, 'camp');
                note('camping on the server', rest.ok && rest.records.character.data.awake === 0, rest.ok ? (rest.logs.find(l => /Slept/.test(l.text))?.text ?? '') : `${rest.code}: ${rest.error}`);
            }
        } finally {
            const gone = await call({ op: 'remove', id: tid });
            note('the second test character is removed', gone.ok, gone.ok ? '' : `${gone.code}: ${gone.error} — remove ${tid} by hand if it shows in the Online panel`);
        }
    }

    function report() {
        const ms = times.map(t => t.ms).sort((a, b) => a - b), fightMs = times.filter(t => t.label === 'fight').map(t => t.ms).sort((a, b) => a - b), travelMs = times.filter(t => t.label === 'travel').map(t => t.ms).sort((a, b) => a - b);
        const mid = a => a.length ? a[Math.floor(a.length / 2)] : null;
        console.table(results);
        console.log(`Calls: ${ms.length}. Time per call: median ${mid(ms)} ms, slowest ${ms.at(-1)} ms (the first call can be slow while the server wakes).`);
        if (fightMs.length) console.log(`Fight commands: ${fightMs.length}, median ${mid(fightMs)} ms, slowest ${fightMs.at(-1)} ms.`);
        if (travelMs.length) console.log(`Travel commands: ${travelMs.length}, median ${mid(travelMs)} ms, slowest ${travelMs.at(-1)} ms.`);
        const failed = results.filter(r => r.result === 'FAIL').length;
        console.log(failed ? `%c${failed} check(s) failed — copy this output for Claude.` : '%cAll checks passed.', `font-weight:bold;color:${failed ? '#d9534f' : '#5cb85c'}`);
    }
})();
