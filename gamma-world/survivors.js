import { readCampaign, saveRecord, selectRecord } from './campaign.js';
import { connectOnline, anyLinked, emulatorsWanted, authMessage, linkedHere } from './online-play.js';
import { placeName, clockOf } from './scenes.js';
import { migrateLegacy, survivorStatus, validateRecord, renameSurvivor, deleteSurvivor } from './roster.js';
import { characterFor } from './settlement.js';
import * as gw from '../packages/gamma-world-rules/index.js';

const $ = id => document.getElementById(id);
const el = (tag, text, cls) => {
    const e = document.createElement(tag);
    if (text != null) e.textContent = text;
    if (cls) e.className = cls;
    return e;
};
const TYPES = { psh: 'Pure Strain Human', humanoid: 'Humanoid', animal: 'Mutated animal', plant: 'Intelligent plant', robot: 'Robot' };
const MUTATIONS = [...gw.PHYSICAL, ...gw.MENTAL, ...gw.PLANT];
let selectedId = null, online = null, serverList = [];

const entries = () => Object.values(readCampaign().characters);
const selected = () => readCampaign().characters[selectedId] ?? null;
const typeOf = e => TYPES[e.record.base.species === 'psh' && e.acquired?.length ? 'humanoid' : e.record.base.species] + (e.record.base.animalStock ? ` (${e.record.base.animalStock})` : '');
const nameOf = e => e.record.base.name || 'Unnamed survivor';
const siteOf = e => placeName(e);
const dayOf = e => clockOf(e).day;
const status = msg => { $('rosterStatus').textContent = msg; };

function slotLine(e, s) {
    if (!s.ready && s.label === 'Draft') return 'Creation not finished · Resume';
    if (s.label === 'Needs review') return 'Needs review in the Rules Lab';
    if (s.label === 'Deceased') return `${typeOf(e)} · Deceased, day ${dayOf(e)}`;
    const where = e.started ? siteOf(e) : 'Not yet adventuring';
    return `${typeOf(e)} · ${where}${s.label === 'Encounter in progress' ? ' · In encounter' : ''}`;
}

function renderList() {
    const list = entries();
    if (!list.some(e => e.id === selectedId)) selectedId = readCampaign().active ?? list[0]?.id ?? null;
    if (!list.some(e => e.id === selectedId)) selectedId = list[0]?.id ?? null;
    $('survivors').replaceChildren(...list.map(e => {
        const s = survivorStatus(e);
        const b = el('button', null, `slot${e.id === selectedId ? ' selected' : ''}${s.label === 'Deceased' ? ' dead' : ''}${s.label === 'Draft' ? ' draft' : ''}`);
        b.type = 'button';
        b.setAttribute('aria-pressed', String(e.id === selectedId));
        b.append(el('strong', nameOf(e) + (s.label === 'Draft' ? ' (draft)' : '')), el('span', slotLine(e, s)));
        b.onclick = () => { selectedId = e.id; status(''); render(); };
        b.ondblclick = () => $('enterWorld').click();
        return b;
    }));
    if (!list.length) $('survivors').append(el('p', 'No characters yet.'));
}

function renderPreview() {
    const e = selected(), box = $('preview');
    if (!e) {
        box.replaceChildren(el('div', '?', 'portrait dead'), el('h1', 'No character selected'), el('p', 'Create a new character to begin your adventure.'));
        return;
    }
    const s = survivorStatus(e);
    let c = null;
    try { c = s.label === 'Draft' ? validateRecord(e.record) : characterFor(e); } catch { c = null; }
    const parts = [el('div', nameOf(e).trim()[0]?.toUpperCase() ?? '?', `portrait${s.label === 'Deceased' ? ' dead' : ''}`)];
    const head = el('div');
    head.append(el('h1', nameOf(e)), el('p', s.label === 'Draft' ? `${typeOf(e)} · Draft` : `${typeOf(e)} · ${c?.experience ?? 0} XP · Day ${dayOf(e)} in Eden Valley`));
    parts.push(head);
    if (c) {
        const stats = el('div', null, 'stats');
        for (const [k, v] of Object.entries(c.attributes)) {
            const box = el('div', null, 'stat');
            box.append(el('small', k), el('strong', v));
            stats.append(box);
        }
        parts.push(stats);
        const names = c.mutations.map(id => MUTATIONS.find(m => m.id === id)?.name ?? id);
        const gear = `${gw.getWeapon(c.equipment.weaponId).name}, ${gw.getArmor(c.equipment.armorId).name.toLowerCase()}`;
        const line = el('p');
        line.append(`${c.hp} / ${c.maxHp} HP · AC ${c.armorClass} · ${gear}`, el('br'), names.length ? names.join(' · ') : 'No mutations');
        parts.push(line);
    } else parts.push(el('p', 'This record could not be read. Open it from the Rules Lab workshop.'));
    box.replaceChildren(...parts);
}

function renderButtons() {
    const e = selected(), s = e ? survivorStatus(e) : null, enter = $('enterWorld');
    enter.disabled = !e || (!s.ready && s.label !== 'Draft');
    enter.textContent = !e ? 'Enter World' : s.label === 'Draft' ? 'Resume Creation' : s.label === 'Deceased' ? 'Deceased' : 'Enter World';
    for (const id of ['renameCharacter', 'exportCharacter', 'deleteCharacter']) $(id).disabled = !e;
}

function render() { renderList(); renderPreview(); renderButtons(); renderOnline(); }
const guard = fn => () => { try { const r = fn(); if (r?.catch) r.catch(err => status(err.message)); } catch (err) { status(err.message); } };

$('enterWorld').onclick = guard(() => {
    const e = selected();
    if (!e) return;
    if (survivorStatus(e).label === 'Draft') { location.href = 'create.html?id=' + encodeURIComponent(e.id); return; }
    selectRecord(e.id);
    location.href = 'play.html';
});
$('renameCharacter').onclick = guard(async () => {
    const e = selected();
    const name = e && prompt('Character name', e.record.base.name);
    if (name == null || !e) return;
    // A character kept on the server is renamed there (it is played only there).
    if (linkedHere(e.id)) {
        if (!online?.user || !online.sync.isLinked(e.id, online.user.uid)) throw Error('This character is kept on the server: sign in as its player to rename it.');
        const r = await online.sync.act(e.id, 'rename', { name });
        if (!r.ok) throw Error(r.error);
        render(); renderOnline(); return;
    }
    renameSurvivor(e.id, name); render();
});
$('exportCharacter').onclick = guard(() => {
    const e = selected();
    if (!e) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(e.record, null, 2)], { type: 'application/json' }));
    const a = el('a');
    a.href = url;
    a.download = 'gamma-world-survivor.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status('Exported the character build. Campaign progress is not included.');
});
$('deleteCharacter').onclick = guard(async () => {
    const e = selected();
    if (!e) return;
    const kept = online?.sync.isLinked(e.id) || JSON.parse(localStorage.getItem('graycloak.gw.v2.online') || '{}')[e.id];
    if (kept && !online?.user) throw Error('This character is kept on the server. Sign in to delete it.');
    if (!confirm(`Permanently delete ${nameOf(e)} and all campaign progress${kept ? ', here and on the server' : ''}?`)) return;
    if (kept) { const r = await online.sync.remove(e.id); if (!r.ok) throw Error(r.error); }
    deleteSurvivor(e.id); selectedId = null; render(); renderOnline();
});
$('importLink').onclick = () => $('importSurvivor').click();
$('importSurvivor').onchange = async () => {
    try {
        const f = $('importSurvivor').files[0];
        if (!f) return;
        if (f.size > 1000000) throw Error('Character file too large');
        const r = JSON.parse(await f.text());
        validateRecord(r);
        selectedId = saveRecord(r);
        render();
        status('Character imported. Campaign progress is not included in character files.');
    } catch (err) { status(err.message); } finally { $('importSurvivor').value = ''; }
};
try { migrateLegacy(); } catch (err) { status('Could not migrate old save: ' + err.message); }
render();

// ── Online play (online-play.js). Signed out, everything is as before: saved in this browser. ──
function renderOnline() {
    const box = $('onlineBox'), u = online?.user, e = selected();
    $('playerName').textContent = u ? (u.displayName || u.email || 'Signed in') : 'Local player';
    $('signIn').hidden = !!u;
    $('signOut').hidden = !u;
    $('realmLine').textContent = u ? `Realm: Eden Valley · online${online.emulators ? ' (local emulators)' : ''}` : 'Realm: Eden Valley · saved in this browser';
    box.hidden = !u;
    if (!u) return;
    const linked = e && online.sync.isLinked(e.id, u.uid), elsewhere = e && online.sync.isLinked(e.id) && !linked;
    $('onlineLine').textContent = !e ? 'Select a character.' : linked ? `${nameOf(e)} is kept on the server: play here or on any device you sign in on.` : elsewhere ? `${nameOf(e)} belongs to another account.` : e.started || survivorStatus(e).ready ? `${nameOf(e)} is saved only in this browser.` : 'Finish creating this character first.';
    $('goOnline').hidden = !e || linked || elsewhere || !survivorStatus(e).ready;
    $('reloadOnline').hidden = !linked;
    const here = new Set(entries().map(x => x.id)), away = serverList.filter(c => !here.has(c.id));
    $('serverOnly').replaceChildren(...(away.length ? [el('p', 'On the server, not yet in this browser:')] : []), ...away.map(c => {
        const b = el('button', `Bring ${c.records.character.data.record?.base?.name || 'a character'} here`, 'quiet');
        b.type = 'button';
        b.onclick = guard(async () => { const r = await online.sync.pull(c.id, u.uid); if (!r.ok) throw Error(r.error); selectedId = c.id; render(); renderOnline(); status('Brought from the server.'); });
        return b;
    }));
}
async function refreshServer() {
    if (!online?.user) { serverList = []; return; }
    const res = await online.sync.signedIn(online.user.uid);
    const failed = Object.values(res).find(r => !r.ok);
    const mine = await online.sync.list();
    serverList = mine.ok ? mine.characters : [];
    render(); renderOnline();
    status(failed ? `Online: ${failed.error}` : 'Signed in. Characters kept on the server are up to date.');
}
async function goOnline() {
    if (online) return online;
    const s = await connectOnline();
    if (!online) { online = s; online.onUser(() => refreshServer().catch(err => status(err.message))); }
    return online;
}
// Sign in opens the panel at once; Firebase loads behind it. The Google button waits for it, so its click opens the
// popup directly (one click, one popup: a second popup request cancels the first).
let signUp = false, signInBusy = false;
const signInBox = $('signInDialog');
function signInMode(up) {
    signUp = up;
    $('signInTitle').textContent = up ? 'Create an account' : 'Sign in';
    $('signInNameField').hidden = !up;
    $('signInSubmit').textContent = up ? 'Create account' : 'Sign in';
    $('signInForgot').hidden = up;
    $('signInSwitchText').textContent = up ? 'Have an account?' : 'New here?';
    $('signInSwitch').textContent = up ? 'Sign in' : 'Create an account';
    $('signInPassword').autocomplete = up ? 'new-password' : 'current-password';
    signInSay('');
}
function signInSay(text, ok = false) { const p = $('signInError'); p.textContent = text; p.hidden = !text; p.style.color = ok ? 'var(--gw-ok)' : ''; }
function signInWait(on) { signInBusy = on; for (const id of ['signInSubmit', 'signInForgot', 'signInSwitch']) $(id).disabled = on; $('signInGoogle').disabled = on || !online; }
async function signedInNow() { signInBox.close(); renderOnline(); }
async function signInTry(fn) {
    if (signInBusy) return;
    signInWait(true); signInSay('');
    try { await fn(); } catch (err) { const m = authMessage(err); if (m) signInSay(m); } finally { signInWait(false); }
}
$('signIn').onclick = () => {
    signInMode(false); signInBox.showModal(); $('signInEmail').focus();
    // The local emulators keep their own accounts: GCC's are not there.
    if (emulatorsWanted()) { $('signInNote').textContent = 'Local test server (?emu=1): it has its own accounts, not GCC\'s. Use Create an account to make a test account here. To sign in with your GCC account, open the game without ?emu=1.'; $('signInNote').style.color = 'var(--gw-warn)'; }
    $('signInGoogle').disabled = true;
    goOnline().then(() => { signInWait(signInBusy); if (online.user) signedInNow(); }).catch(err => signInSay(err.message));
};
$('signInSwitch').onclick = () => signInMode(!signUp);
$('signInForm').onsubmit = ev => { ev.preventDefault(); signInTry(async () => {
    const email = $('signInEmail').value.trim(), password = $('signInPassword').value, name = $('signInName').value.trim();
    if (!email) throw { code: 'auth/missing-email' };
    if (!password) throw { code: 'auth/missing-password' };
    const s = await goOnline();
    if (signUp) await s.createAccount(name, email, password); else await s.signInEmail(email, password);
    await signedInNow();
}); };
$('signInForgot').onclick = () => signInTry(async () => {
    const email = $('signInEmail').value.trim();
    if (!email) throw { code: 'auth/missing-email' };
    await (await goOnline()).resetPassword(email);
    signInSay(`A password reset email has been sent to ${email}.`, true);
});
$('signInGoogle').onclick = () => { if (!online || signInBusy) return; signInWait(true); signInSay('');
    online.signInGoogle().then(signedInNow).catch(err => { const m = authMessage(err); if (m) signInSay(m); }).finally(() => signInWait(false)); };
$('signOut').onclick = guard(async () => { await online?.signOut(); serverList = []; renderOnline(); status('Signed out. Characters stay playable offline in this browser.'); });
$('goOnline').onclick = guard(async () => { const e = selected(); if (e.started && !confirm(`${nameOf(e)} joins the server as a new arrival: name, type, attributes, mutations and starting gear are kept. Money goes back to the starting purse, and experience, the pack, companions and quests gained offline are not carried over. Experience, money and items on the server come only from playing there.\n\nPut ${nameOf(e)} on the server?`)) return; const r = await online.sync.upload(e.id, online.user.uid); if (!r.ok) throw Error(r.error); render(); renderOnline(); status(`${nameOf(e)} is now kept on the server${r.reset ? ', starting fresh at the trading post' : ''}.`); });
$('reloadOnline').onclick = guard(async () => { const e = selected(); const p = await online.sync.push(e.id); if (!p.ok && p.code !== 'stale') throw Error(p.error); const r = await online.sync.pull(e.id, online.user.uid); if (!r.ok) throw Error(r.error); render(); renderOnline(); status('Reloaded from the server.'); });
// A browser that has characters on the server, or a page opened with ?emu=1, connects on its own (sign-in is remembered).
if (anyLinked() || emulatorsWanted()) goOnline().then(() => refreshServer()).catch(err => status(err.message));

