# EF5 · Monster effects · v1.1039.54

Extract at the repository root over EF4 (5b024e0). Deploy the game, map and scripts together and reload open tabs. No Firestore rules change is required.

## Combat

Each affected foe has its own target ID. Sleep, Hold, unconsciousness, stun, entanglement, retching, choking, Web, hypnotism, blindness, Slow, Faerie Fire, turning and Charm use campaign effect instances. Each record stores the source when known, target, timing and combat details. Legacy conditions retain their source label and use an unknown source ID when necessary.

The last affected round or segment remains inclusive. The engine records the first tick after that deadline as the expiry. Starting a new initiative sequence recalculates local round numbers from the campaign deadline. Recasting, dispelling, burning webs, breaking hypnotism, death and banishment close records. Charm keeps the existing surrender outcome. Area spells still manage their own zones.

## Character wounds

Paralysis, petrification and Shadow strength drain follow the affected character. Shadow touch keeps separate expiry times and sources for the accumulated losses. Petrification has no scheduled expiry. The existing saving throws, immunities and GM decisions are unchanged.

## Persistence and verification

The local campaign effect book, scene saves and combat checkpoints retain monster identities. Loading an older scene snapshot preserves effects added in a newer combat checkpoint. This update does not introduce shared multiplayer combat synchronization.

From gcc, run `node tests/ef5.cjs` and `node tests/ef4.cjs`. Run `python tests/pt4.py` with Playwright and Chromium available for the three-PC barn refresh, monster attacks and character wound checks.
