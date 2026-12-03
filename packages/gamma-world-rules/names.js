// Random survivor names (v0.6.74), in the manner of the names Gamma World 2nd edition gives its sample villagers:
// short, one or two syllables, hard consonants (the sort of name a tribe of mutants would carry). Names are built from
// syllable parts, not taken from the book's list. randomName(rng) -> 'Tremok'.

const ONSETS = ['B', 'D', 'G', 'H', 'K', 'L', 'M', 'N', 'R', 'S', 'T', 'V', 'W', 'Z', 'Br', 'Ch', 'Dr', 'Gr', 'Kr', 'Sp', 'St', 'Tr', 'P', 'F', 'J', 'Th'];
const FIRST_VOWELS = ['a', 'e', 'i', 'o', 'u', 'a', 'e', 'i', 'o', 'u', 'oo', 'au', 'ai', 'ei'];
const VOWELS = ['a', 'e', 'i', 'o', 'u'];
const OPEN_STARTS = ['A', 'E', 'I', 'O', 'U', 'Au', 'Ei'];
const MIDDLES = ['r', 'n', 'm', 'l', 'v', 'd', 'k', 's', 'g', 'b', 't', 'rj', 'lh', 'nh', 'nx', 'sh', 'rk', 'lk', 'rv'];
const CODAS = ['n', 'm', 'r', 'k', 'l', 't', 's', 'z', 'p', 'v', 'd', 'x', 'f', 'lp', 'rn', ''];
const ENDINGS = ['a', 'i', 'o', 'e', 'ah', 'ia'];

// Patterns: Rask, Torven, Ulmar, Kefi.
const PATTERNS = [
    p => p(ONSETS) + p(FIRST_VOWELS) + p(CODAS.filter(Boolean)),
    p => p(ONSETS) + p(VOWELS) + p(MIDDLES) + p(VOWELS) + p(CODAS),
    p => p(OPEN_STARTS) + p(MIDDLES) + p(VOWELS) + p(CODAS.filter(Boolean)),
    p => p(ONSETS) + p(FIRST_VOWELS) + p(MIDDLES) + p(ENDINGS),
];
// Words a random name must not spell (a short guard; names are rerolled when they hit one).
const AVOID = ['ass', 'fuk', 'fuc', 'shit', 'dik', 'dick', 'cum', 'tit', 'nig', 'fag', 'rape', 'sex', 'kik', 'kkk', 'nazi', 'poo', 'pee', 'wank', 'twat', 'slut', 'cunt', 'piss'];
const ok = n => n.length >= 3 && n.length <= 8 && !/(.)\1\1/.test(n.toLowerCase()) && !/[^aeiou]{4}/i.test(n) && !AVOID.some(w => n.toLowerCase().includes(w));

export function randomName(rng = Math.random) {
    const p = list => list[Math.floor(rng() * list.length) % list.length];
    for (let i = 0; i < 50; i++) {
        const n = p(PATTERNS)(p);
        if (ok(n)) return n[0].toUpperCase() + n.slice(1);
    }
    return 'Torven';
}
