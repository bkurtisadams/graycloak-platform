// Cryptic Alliances (CRYPTIC ALLIANCES, pp. 27-28). Members, aims, enemies, friends, attitude to technology, group
// size and recognition sign as printed; `aims` is a short paraphrase. Where the book gives no group size it is null.
// `opposes`/`friendlyWith` list only what the text states (Brotherhood vs Purists and Red Death; Brotherhood and Seekers).
// Healers "human and mutated" is read as all three types.
// Encounter rule: "any adventurers approaching within a certain radius (established by the referee) should have a 75%
// chance per day of encountering representatives", in addition to the ENCOUNTER TABLE chance.
export const ALLIANCE_DAILY_CHANCE = 75;

const a = (id, name, members, aims, more = {}) => Object.freeze({ id, name, members: Object.freeze(members), aims,
    opposes: Object.freeze(more.opposes ?? []), friendlyWith: Object.freeze(more.friendlyWith ?? []), technology: more.technology ?? 'uses',
    groupSize: more.groupSize ? Object.freeze(more.groupSize) : null, sign: more.sign ?? null, haunts: more.haunts ?? null, marks: more.marks ?? null, notes: more.notes ?? '' });

export const ALLIANCES = Object.freeze([
    a('brotherhood-of-thought', 'Brotherhood of Thought', ['psh', 'humanoid', 'animal'], 'Unite all intelligent creatures in enlightened coexistence and freedom of choice.', {
        opposes: ['knights-of-genetic-purity', 'friends-of-entropy'], friendlyWith: ['seekers'], groupSize: { min: 3, max: 3 },
        sign: 'Traces the infinity symbol across the forehead, as if brushing back hair.', haunts: 'Forests, mountains and hills, in tiny villages.',
        notes: 'Travel in threes: one human, one humanoid, one mutated animal. Keep a low profile.' }),
    a('seekers', 'Seekers', ['psh', 'humanoid'], 'Get all humans and mutants to work together, and wipe out the technology that destroyed civilization.', {
        friendlyWith: ['brotherhood-of-thought'], technology: 'destroys', sign: 'Scans the horizon with both hands shading the eyes.', haunts: 'Large populated areas.',
        notes: 'All look completely human. Treat mutated animals as inferior but accept their help. Usually rich in domars.' }),
    a('knights-of-genetic-purity', 'Knights of Genetic Purity', ['psh'], 'Destroy all mutated humans.', {
        opposes: ['brotherhood-of-thought'], marks: 'A bright red square on the front of garments or armour.',
        notes: '"Purists". Fight with sword and lance on any mount; many carry Ancient energy weapons. Open about their hatred; hire out as mercenaries against humanoid mutants. Do not count animal or plant mutants as impure.' }),
    a('friends-of-entropy', 'Friends of Entropy', ['psh', 'humanoid', 'animal'], 'Bring about the extinction of all life and the stopping of all machines.', {
        opposes: ['brotherhood-of-thought'], technology: 'destroys', sign: 'Cleans a dagger blade with a red cloth, then thrusts the dagger through the cloth.',
        haunts: 'Nomadic; small groups spying out settlements to raid.', notes: 'Call themselves the "Red Death". Especially bent on destroying robots. Steal babies to raise as the next generation.' }),
    a('iron-society', 'Iron Society', ['humanoid'], 'Destroy all Pure Strain Humans.', {
        haunts: 'Scattered about, especially near radiated areas.',
        notes: 'Powerful in battle with both mutations and Ancient weapons. Will not mingle with humans; found in other mutant societies.' }),
    a('zoopremisists', 'Zoopremisists', ['animal'], 'Make the thinking beasts the rulers of the world.', {
        sign: 'Agents are all telepathic and signal each other that way.', haunts: 'Hidden in any large mass of mutants.',
        notes: 'A lunatic fringe of thinking mutant animals with a secret police of dangerous mutants. Not yet very powerful.' }),
    a('healers', 'Healers', ['psh', 'humanoid', 'animal'], 'Wander and care for the sick and wounded of every origin.', {
        technology: 'uses',
        notes: 'Quasi-monastic order. Can approach and befriend non-intelligent creatures. Use Ancient medical devices and herbs. Rarely attacked, even by bloodthirsty creatures, except by the Red Death.' }),
    a('restorationists', 'Restorationists', ['psh', 'humanoid'], 'Rebuild the lost civilization from recovered knowledge.', {
        technology: 'uses', notes: 'Usually armed with Ancient weapons and often work with robots. Shun the other moderate alliances. May live in low-tech villages near ruins to avoid trouble.' }),
    a('followers-of-the-voice', 'Followers of the Voice', ['psh', 'humanoid', 'animal'], 'Worship computers, believing machines made the world and can restore order.', {
        technology: 'worships', haunts: 'Near installations whose computers agree with them; roving bands seek new shrines.',
        notes: 'Some are ruled outright by a large computer such as a think tank.' }),
    a('ranks-of-the-fit', 'Ranks of the Fit', ['psh', 'humanoid', 'animal'], 'Control the world under a military-religious order and its own code of law.', {
        technology: 'uses', marks: 'Banner: a tricolour with a gammadion over it.',
        notes: 'Founded by an enormous mutated bear. Anyone may join; only intelligent mutated animals hold power. Armies mostly crossbows and spears, but every independent corps has some very heavy Ancient weapons, and they fight to get more. Hold several cities.' }),
    a('archivists', 'Archivists', ['humanoid'], 'Gather and worship artifacts, which they hold sacred.', {
        technology: 'hoards', groupSize: { min: 10 }, haunts: 'Deep caves where artifacts are stored, polished and worshipped.',
        notes: 'Mostly small humanoids with strong attack and defence mutations. Buy valuable artifacts, or steal them if the price is too high. Deactivate robots and mount them as god-statues.' }),
    a('radioactivists', 'Radioactivists', ['humanoid', 'animal'], 'Worship a radiation god, the "Radiant Divine Glory".', {
        haunts: 'Travel the desolate areas looking for new holy lands.', notes: 'High radiation resistance; initiation is a week in a radioactive area.' }),
    a('created', 'Created', ['android'], 'Make machine-created life, with androids at the top, the ruling class.', {
        technology: 'uses', notes: 'Androids only. Pass as humans in human and humanoid societies, subverting them and stealing technology for the cult.' })
]);
// Region hints from the campaign map (gcc/gw-encounter-data.js CRYPTIC_ALLIANCES: { id, name, hint }) matched by id.
export function withRegions(alliances, mapAlliances = []) {
    const norm = s => String(s).toLowerCase().replace(/^the\s+/, '').replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
    const alias = { zoopremists: 'zoopremisists' }; // the map's spelling
    const key = y => alias[norm(y.id)] ?? norm(y.id);
    return alliances.map(x => { const m = mapAlliances.find(y => key(y) === x.id || norm(y.name) === x.id); return { ...x, region: m?.hint ?? null }; });
}
