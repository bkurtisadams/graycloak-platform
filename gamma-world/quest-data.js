// Who gives quests, the story quests, and the leaders' task templates (v0.6.82). The cast is Kurt's Eden Valley
// campaign: the eight tribal leaders (Kondo, Digger, Bramble, Lynara, Prince, Longear, Whisker, Varn), with Whisker,
// the Rats' quartermaster, keeping the trading post. The story is set after the campaign's Ironhold raid: Ironhold has
// fallen, the crep cure reached Sable and Thistle, Fort Marsh was cleared.
//
// A quest: { id, giver, title, offer (what the giver says), steps: [{ kind, ..., text, doneText? }], reward: { xp,
//   domars, items: [[item, n, name?]], choice: [[item, n, name?]] (pick one) }, thanks, after: [quest ids], flag }
// Step kinds are in quests.js.

// Where each one is found: a site on a map (sites with npc: in scenes.js point back here).
export const NPCS = {
    whisker: { name: 'Whisker', tribe: 'Rats', scene: 'eden-valley', site: 'trading-post', greet: 'Whisker’s nose twitches. "Trade, news or work? I know where every cache in this valley is, and what it’s worth."' },
    kondo: { name: 'Kondo', tribe: 'Apes', scene: 'ape-village', site: 'fire', greet: 'Kondo looks up from the fire. "Sit, traveller. The valley is safest when it keeps to itself, but the world comes to us anyway."' },
    digger: { name: 'Digger', tribe: 'Badgers', scene: 'badgers-home', site: 'leader', greet: 'Digger wipes earth from his claws. "Walls, stores and watches. That’s what keeps a burrow alive."' },
    bramble: { name: 'Bramble', tribe: 'Bears', scene: 'eden-valley', site: 'bears', greet: 'Bramble the old bear hums a tune that stops when he sees you. "The young ones are well again. Keep them that way and you’ll have a friend in me."' },
    lynara: { name: 'Lynara', tribe: 'Cats', scene: 'cats-home', site: 'leader', greet: 'Lynara watches you from the great platform before she speaks. "Everyone wants to know something. What do you want to know, and what will you trade for it?"' },
    prince: { name: 'Prince', tribe: 'Dogs', scene: 'dogs-home', site: 'leader', greet: 'Prince leans on his spear. "Ironhold is ash. That doesn’t make the hills safe. Are you here to help or to talk?"' },
    longear: { name: 'Longear', tribe: 'Rabbits', scene: 'rabbits-home', site: 'leader', greet: 'Longear’s ears turn toward you before he does. "Speak plainly. I can hear the rest anyway."' },
    varn: { name: 'Varn', tribe: 'Reptiles', scene: 'reptiles-home', site: 'leader', greet: 'Varn the old monitor lies still by the fire. Only his tongue moves. "Speak truly. I will know."' },
    'rat-clerk': { name: 'Rat clerk', tribe: 'Rats', scene: 'rats-home', site: 'leader', greet: 'A rat clerk counts sacks in the yard. "Whisker? At the trading post on the old road, by the gate. He does the dealing."' },
};

export const QUESTS = {
    seedling: {
        id: 'seedling', giver: 'varn', title: 'The Seedling',
        offer: 'Something has broken the ground at the mud patch below the north lake. The Flora say it smells of crep. A leaf that burrows grows back. Kill it before it roots and comes into its powers.',
        steps: [{ kind: 'clear', scene: 'mud-patch', group: 'crep', text: 'Kill the crep seedling at the mud patch below the north lake (Eden Valley map).', doneText: 'the crep seedling is dead' }],
        reward: { xp: 300, domars: 80, choice: [['antidote-12', 1, 'Antidote, poison intensity 12'], ['anti-radiation-serum', 1, 'Anti-radiation serum']] },
        thanks: 'Good. The cubs swim in that lake. Sable and Thistle are well again; it will not happen twice.',
    },
    stragglers: {
        id: 'stragglers', giver: 'prince', title: 'Stragglers in the Annex',
        offer: 'Ironhold is ash, but not every Iron Society mutant was home when it burned. Some have gone to ground in the Ancient annex past Complex entrance. Root them out.',
        steps: [{ kind: 'clear', scene: 'ancient-annex', group: 'default', text: 'Kill or capture the Iron Society stragglers in the Ancient annex (Complex entrance, Eden Valley map).', doneText: 'the annex is clear of stragglers' }],
        reward: { xp: 500, domars: 120, items: [['medi-kit', 1, 'Medi-kit']] },
        thanks: 'Good hunting. The Dogs will keep a watch on the complex from now on.',
    },
    'holding-block': {
        id: 'holding-block', giver: 'varn', title: 'The Holding Block', after: ['seedling'],
        offer: 'Fort Marsh’s machine still keeps the Iron Society mutants in its cells, waiting on orders from masters two centuries dead. They are prisoners of this valley’s war and they will be judged here, under our law. Bring me the fort’s release order from its command terminal. Pike, the guard machine, will not stop you if you do not raise a hand.',
        steps: [{ kind: 'fetch', item: 'release-order', n: 1, text: 'Take the release order from the Marshal’s command terminal at Fort Marsh (west along the old road, regional map).', doneText: 'you have the release order' }],
        reward: { xp: 400, domars: 150 },
        thanks: 'This is enough. My kin will go for them with the Dogs. Whatever the council decides, it will be decided by law.',
    },
};

// Task templates, one per leader: ({ rng, pick, n }) => { title, offer, steps, reward, thanks }.
const CUBS = [['Pip', 'the rat pup'], ['Sable', 'the shepherd puppy'], ['Thistle', 'the bear cub'], ['Skink', 'the young monitor'], ['Burrow', 'the badger cub']];
const VALLEY_SPOTS = [['north-bridge', 'the north bridge'], ['south-bridge', 'the south bridge'], ['mud-patch', 'the mud patch'], ['cats', 'the Cats’ trees'], ['rabbits', 'the Rabbits’ warren'], ['badgers', 'the Badgers’ burrows']];
const PLACES = ['Slagford', 'Sumpreach', 'Ruins of Ditroyt', 'Ruins of Denva', 'Old Emberrow', 'Agri-Complex Lambda'];
const LAIRS = ['The Whispering Pit', 'The Razor Hole', 'The Razor Nest', 'The Blood Nest', 'The Ashen Maw', 'The Scaled Burrow'];
export const TEMPLATES = {
    prince: ({ n }) => { const k = n(2, 4); return {
        title: 'Thin the Prowlers', offer: `Things come down from the hills now Ironhold isn’t there to hunt them. Kill ${k} of them beyond the valley gate.`,
        steps: [{ kind: 'kill', n: k, text: `Kill ${k} hostile creatures beyond the valley.`, doneText: `${k} killed` }],
        reward: { xp: 60 * k, domars: 15 * k }, thanks: 'That will keep them wary for a while.' }; },
    varn: () => ({
        title: 'Brought Before the Law', offer: 'A raider killed is a lesson to no one. Bring one in alive: knock them down and tie them, and the council will judge them.',
        steps: [{ kind: 'capture', n: 1, text: 'Take a foe prisoner (knock them out, then tie them up).', doneText: 'you have a prisoner' }],
        reward: { xp: 200, domars: 60 }, thanks: 'They will have their hearing. That is more than Ironhold gave anyone.' }),
    lynara: ({ pick }) => { const p = pick(PLACES); return {
        title: `Eyes on ${p}`, offer: `I hear things about ${p}, and I don’t like hearing things second-hand. Go there, look, and come back and tell me.`,
        steps: [{ kind: 'go', scene: 'eden-region', place: p, text: `Go to ${p} on the regional map.`, doneText: `you have seen ${p}` }],
        reward: { xp: 150, domars: 50 }, thanks: 'Interesting. Keep that between us.' }; },
    longear: ({ pick }) => { const p = pick(['Slagford', 'Sumpreach']); return {
        title: `Word to ${p}`, offer: `The council wants ${p} to know the valley holds no quarrel with them, whatever they heard about Ironhold. Carry our word there and bring back theirs.`,
        steps: [{ kind: 'go', scene: 'eden-region', place: p, text: `Carry the council’s word to ${p} (regional map).`, doneText: `${p} has the council’s word` }],
        reward: { xp: 100, domars: 40 }, thanks: 'Good. Talking keeps more of us alive than spears.' }; },
    kondo: ({ pick }) => { const p = pick(LAIRS); return {
        title: `Watch ${p}`, offer: `Our foragers smelled something near ${p}. Look at it from a distance. Do not fight unless it comes for you.`,
        steps: [{ kind: 'go', scene: 'eden-region', place: p, text: `Look over ${p} on the regional map.`, doneText: `you have looked over ${p}` }],
        reward: { xp: 150, domars: 30 }, thanks: 'Then we know. Knowing is enough for now.' }; },
    digger: () => ({
        title: 'Walk the Defences', offer: 'Walls fail where nobody looks. Walk the gate and both bridges and tell me they’re sound.',
        steps: [
            { kind: 'go', scene: 'eden-valley', site: 'gate', text: 'Check the valley gate.', doneText: 'the gate is sound' },
            { kind: 'go', scene: 'eden-valley', site: 'south-bridge', text: 'Check the south bridge.', doneText: 'the south bridge is sound' },
            { kind: 'go', scene: 'eden-valley', site: 'north-bridge', text: 'Check the north bridge.', doneText: 'the north bridge is sound' },
        ],
        reward: { xp: 60, domars: 30 }, thanks: 'Good. I sleep better knowing.' }),
    bramble: ({ pick }) => { const [cub, what] = pick(CUBS), [site, where] = pick(VALLEY_SPOTS); return {
        title: `Where Has ${cub} Got To?`, offer: `${cub}, ${what}, has wandered off again. Someone saw them near ${where}. Find them and send them home.`,
        steps: [{ kind: 'go', scene: 'eden-valley', site, text: `Find ${cub} near ${where} (Eden Valley map).`, doneText: `${cub} is found and sent home` }],
        reward: { xp: 80, domars: 25 }, thanks: `Thank you. ${cub} will hear about it from me.` }; },
    whisker: ({ pick }) => { const p = pick(['Slagford', 'Sumpreach']); return {
        title: `A Trade Run to ${p}`, offer: `${p} owes me for salt and I owe them for cloth. Go and settle both, and don’t let them talk you down.`,
        steps: [{ kind: 'go', scene: 'eden-region', place: p, text: `Settle Whisker’s accounts at ${p} (regional map).`, doneText: `the accounts at ${p} are settled` }],
        reward: { xp: 100, domars: 60 }, thanks: 'Ha! And not a domar short. You can come again.' }; },
};
