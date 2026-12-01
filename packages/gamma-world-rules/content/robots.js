// Common robotic units (ROBOTIC UNITS, pp. 38-41), experience values (p. 42). `stage` is the I.D. stage that vocal
// control needs; null where the unit takes no vocal orders (cargo movers obey their stage too; warbots and death
// machines obey only their own cybernetic installation). `kph` is the fastest printed speed; convert with x2.8 for
// meters per melee round. Hit points as printed; where both dice and points are printed the points are used. Units that
// cannot be attacked have hit points and armour class null.
const u = (id, name, power, sensors, stage, hp, ac, kph, xp, more = {}) => Object.freeze({ id, name, power: Object.freeze(power), sensors: Object.freeze(sensors), stage, hp, ac, kph, xp,
    chart: more.chart ?? 'B', attackable: more.attackable ?? true, control: more.control ?? 'vocal', armed: !!more.armed, field: more.field ?? null, load: more.load ?? null, weapons: Object.freeze(more.weapons ?? []), notes: more.notes ?? '' });

export const ROBOT_MODES = Object.freeze(['programmed', 'wild', 'controlled']);
export const ROBOT_UNITS = Object.freeze([
    u('light-cargo-lifter', 'Light cargo lifter', ['broadcast', 'chemical 12 h'], ['standard', 'infrared'], 1, 90, 3, 48, 900, { load: 2500, notes: 'Treads 24 kph loaded; crane arm lifts 900 kg, two tentacles 100 kg each, tractor/pressor beam 450 kg at 10 m.' }),
    u('heavy-cargo-lifter', 'Heavy cargo lifter', ['broadcast', 'chemical 8 h'], ['standard', 'infrared'], 1, 360, 3, 48, 2000, { load: 9000, notes: 'Treads 16 kph loaded; crane 4000 kg, four tentacles 500 kg each, beam 1800 kg at 25 m.' }),
    u('small-cargo-transport', 'Small cargo transport', ['broadcast', 'solar'], ['standard', 'infrared', 'ultraviolet'], 1, 90, 3, 48, 1000, { load: 4500, notes: 'Treads 40 kph loaded; couples with other cargo movers to run in convoy.' }),
    u('large-cargo-transport', 'Large cargo transport', ['broadcast', 'solar', 'chemical 8 h'], ['standard', 'infrared', 'ultraviolet'], 1, 360, 3, 48, 2100, { load: 16000, notes: 'Treads 36 kph loaded; convoy coupling.' }),
    u('ecology-bot-agricultural', 'Ecology bot (agricultural)', ['broadcast', 'solar', 'chemical 72 h'], ['standard', 'infrared', 'ultraviolet', 'microscopic'], 2, 60, 3, 50, 800, { load: 900, notes: 'Tentacles with paralysis devices; sprays to 10 m; flame gun and vibrosaw.' }),
    u('ecology-bot-wilderness', 'Ecology bot (wilderness)', ['broadcast', 'solar'], ['standard', 'infrared', 'ultraviolet', 'microscopic', 'audio', 'telescopic'], 2, 80, 3, 96, 900, { load: 1000, notes: 'Paralysis field 30 m radius, three net launchers at 20 m, capture cage, laser and sonic torches.' }),
    u('engineering-bot-standard', 'Engineering bot (standard)', ['broadcast', 'hydrogen 12 h'], ['standard', 'infrared', 'ultraviolet', 'microscopic'], 2, 45, 3, 24, 1200, { load: 2000, notes: 'Two crane arms 1500 kg, four tentacles 250 kg, beam 500 kg at 10 m; sonic torch, micro-laser, atomic torch. Sealed.' }),
    u('engineering-bot-light', 'Engineering bot (light duty)', ['broadcast', 'hydrogen 18 h'], ['standard', 'infrared', 'ultraviolet', 'microscopic'], 2, 30, 3, 96, 900, { notes: 'Uses human tools; sonic torch, micro-laser.' }),
    u('engineering-bot-heavy', 'Engineering bot (heavy duty)', ['broadcast', 'hydrogen 90 h'], ['standard', 'infrared', 'ultraviolet', 'telescopic'], 2, 200, 2, 40, 2000, { load: 9000, notes: '20 m cigar-shaped; repairs bridges and installations; batteries of torches and lasers.' }),
    u('medical-robotoid', 'Medical robotoid', ['broadcast', 'hydrogen 24 h'], ['standard', 'microscopic'], 3, 36, 3, 96, 2500, { load: 200, notes: 'Surgical tools, vibro-scalpels, medicines, life support.' }),
    u('security-robotoid', 'Security robotoid', ['broadcast or nuclear'], ['standard', 'infrared', 'ultraviolet'], 4, 72, 2, 96, 2200, { armed: true, control: 'vocal, special electronic', load: 400,
        weapons: ['4 paralysis rods (3 m)', 'slug projector, 10 clips', 'grenade launcher 50 m: 4 sleep, 5 tear gas', 'two tractor/pressor beams 200 kg at 30 m'],
        notes: 'Programmed to subdue all life forms acting violently towards one another; can summon medical robotoids and engineering bots.' }),
    u('household-robotoid', 'General household robotoid', ['broadcast', 'chemical 4 h'], ['standard', 'infrared'], 1, 20, 4, null, 700, { notes: 'Walks; cleaning and repair tools, incinerator.' }),
    u('supervisory-borg', 'Supervisory borg', ['nuclear'], ['standard', 'infrared', 'ultraviolet'], 5, 75, 2, 96, 1000, { control: 'self, or Stage V', notes: 'Commands all units as a Stage IV I.D.; overruled only by Stage V with special authorization or a cybernetic installation. Organic brain: may have quirks.' }),
    u('defense-attack-borg', 'Defense/attack borg', ['nuclear'], ['standard', 'infrared', 'ultraviolet', 'telescopic'], 5, 200, 1, 96, 2600, { armed: true, control: 'self, Stage V, special electronic', field: { absorbs: 100 },
        weapons: ['3 laser batteries of 5: 20d6 to 500 m, 15d6 to 1000 m, 10d6 to 1500 m', '2 energy grenade launchers 100/300/500 m, 2d20 grenades each', '2 micro-missile launchers, 2d20 each', 'photon grenade launcher 250 m, 1d20', 'paralysis fields 10 m'] }),
    u('warbot', 'Warbot', ['nuclear'], ['standard', 'infrared', 'ultraviolet'], null, 500, 1, 150, 5000, { armed: true, control: 'only its cybernetic installation', field: { absorbs: 200 },
        weapons: ['4 micro-missile launchers', '6 torc grenade launchers 500 m', '4 black ray cannons 200 m', '8 batteries of 3 Mark VII rifles', '25 matter bombs, launcher 200 m', '6 laser batteries of 5: 20d6/15d6/10d6 to 750/1500/3000 m'] }),
    u('death-machine', 'Death machine', ['nuclear'], ['standard', 'infrared', 'ultraviolet'], null, 750, 1, 150, 10000, { armed: true, control: 'only its cybernetic installation', field: { absorbs: 400 },
        weapons: ['2 blaster cannons 100/75/50 points to 750/1500/3000 m', '6 black ray cannons 300 m', '16 batteries of 4 Mark VII rifles', '4 trek guns 200 m', '8 laser batteries of 5', '6 mini-missile launchers', '5d10 fusion bombs, launcher 3000 m', 'energy damping field 50 m'] }),
    // Referee ruling (1 Dec 2026), following 2e: building-sized brains that cannot be attacked. You get past one through its
    // robots and security, or talk to it. 2e: an installation controls 5d12 mixed robots; a think tank takes orders from no
    // one and reacts +5 to Pure Strain Humans, -5 to others.
    u('cybernetic-installation', 'Permanent cybernetic installation', ['nuclear plants'], ['via subsidiary units'], 5, null, null, 0, null, { chart: 'C', attackable: false, control: 'Stage V, special electronic', notes: 'Building-sized; controls every unit of its installation (2e: 5d12 mixed robots). Taking one over is its own reward (no experience value).' }),
    u('think-tank', 'Think tank', ['nuclear plants'], ['standard', 'special radio'], 5, null, null, 0, null, { chart: 'C', attackable: false, control: 'Stage V, special electronic; takes orders from no one', notes: 'Plans for contingencies and answers questions; Stage IV and V may talk to it, not command it. Guarded by its own cybernetic installation. 2e: reaction +5 for Pure Strain Humans, -5 for others.' })
]);
export const robotById = id => ROBOT_UNITS.find(r => r.id === id) ?? null;
// ROBOTIC UNITS random table (2d6 read as 1-18) from ARTIFACT CATEGORY, in printed order.
export const ROBOT_TABLE = Object.freeze(['light-cargo-lifter', 'heavy-cargo-lifter', 'small-cargo-transport', 'large-cargo-transport', 'ecology-bot-agricultural', 'ecology-bot-wilderness',
    'engineering-bot-standard', 'engineering-bot-light', 'engineering-bot-heavy', 'medical-robotoid', 'household-robotoid', 'security-robotoid', 'supervisory-borg', 'defense-attack-borg',
    'warbot', 'death-machine', 'cybernetic-installation', 'think-tank']);
