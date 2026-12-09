// adnd-purse.js v1.2.0 - 2026-12-09 (ported from AMMOG purse.js, browser global)
// v1.2.0: pays with the smallest coins that cover a price before breaking a larger coin (a 1 sp bed no longer turns
//         your gold into silver); a price is no longer rounded up a copper by float error.
// v1.1.0: OSRIC 3.0 coin rates (GM ruling, Dec 2026): 1 pp = 5 gp; 1 gp = 2 ep = 10 sp = 100 cp — every conversion
//         goes through CP_VALUE; change is given in the fewest coins (gp, then sp, then cp), not all in copper.
// Coins: cp, sp, ep, gp, pp

const COIN_TYPES = ['cp', 'sp', 'ep', 'gp', 'pp'];

// Value of each coin type in copper pieces
const CP_VALUE = { cp: 1, sp: 10, ep: 50, gp: 100, pp: 500 };
const GP = CP_VALUE.gp;

// Display colors for UI
const COIN_COLORS = { cp: '#c84', sp: '#ccc', ep: '#8cf', gp: '#d4a017', pp: '#e8e8ff' };
const COIN_NAMES = { cp: 'Copper', sp: 'Silver', ep: 'Electrum', gp: 'Gold', pp: 'Platinum' };
const COIN_ABBREV = { cp: 'CP', sp: 'SP', ep: 'EP', gp: 'GP', pp: 'PP' };

function empty() {
  return { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
}

function clone(purse) {
  return { cp: purse.cp || 0, sp: purse.sp || 0, ep: purse.ep || 0, gp: purse.gp || 0, pp: purse.pp || 0 };
}

function normalize(purse) {
  const p = clone(purse);
  for (const t of COIN_TYPES) p[t] = Math.max(0, Math.floor(p[t] || 0));
  return p;
}

// Total value in copper pieces
function toCP(purse) {
  let total = 0;
  for (const t of COIN_TYPES) total += (purse[t] || 0) * CP_VALUE[t];
  return total;
}

// Total value in gold pieces (may be fractional)
function toGP(purse) {
  return toCP(purse) / GP;
}

// Can the purse afford a price denominated in GP?
function canAffordGP(purse, gpPrice) {
  return toCP(purse) >= Math.ceil(gpPrice * GP - 1e-6);
}

// Deduct a GP-denominated price from purse. Pays with the smallest coins that cover it, then breaks the smallest
// coin it must; change comes back in the fewest coins below that coin. Returns { success, purse } or { success: false }
function deductGP(purse, gpPrice) {
  const costCP = Math.ceil(gpPrice * GP - 1e-6);
  if (toCP(purse) < costCP) return { success: false };
  const p = clone(purse);
  let remaining = costCP;
  for (const t of COIN_TYPES) {
    if (remaining <= 0) break;
    const n = Math.min(p[t], Math.floor(remaining / CP_VALUE[t]));
    p[t] -= n; remaining -= n * CP_VALUE[t];
  }
  if (remaining > 0) {
    // pay the rest by breaking the smallest coin worth at least what is left, else the smallest coins upward
    let t = COIN_TYPES.find(k => p[k] > 0 && CP_VALUE[k] >= remaining);
    if (t) { p[t] -= 1; remaining -= CP_VALUE[t]; }
    else for (const k of COIN_TYPES) { while (remaining > 0 && p[k] > 0) { p[k] -= 1; remaining -= CP_VALUE[k]; } }
  }
  if (remaining < 0) {
    let change = -remaining;
    for (const t of ['gp', 'sp', 'cp']) {
      const n = Math.floor(change / CP_VALUE[t]);
      if (n > 0) { p[t] += n; change -= n * CP_VALUE[t]; }
    }
  }
  return { success: true, purse: normalize(p) };
}

// Add coins of a specific type
function addCoins(purse, type, amount) {
  const p = clone(purse);
  if (CP_VALUE[type] !== undefined) p[type] += Math.max(0, Math.floor(amount));
  return normalize(p);
}

// Add a mixed set of coins: { cp: 10, sp: 5, gp: 2 }
function addMixed(purse, coins) {
  const p = clone(purse);
  for (const t of COIN_TYPES) {
    if (coins[t]) p[t] += Math.max(0, Math.floor(coins[t]));
  }
  return normalize(p);
}

// Convert all coins to GP equivalent (for money changer, with fee)
// Returns purse with only gp/pp, minus fee percentage
function changeToGP(purse, feePercent) {
  const totalCP = toCP(purse);
  const afterFee = Math.floor(totalCP * (1 - feePercent / 100));
  const pp = Math.floor(afterFee / CP_VALUE.pp);
  const gp = Math.floor((afterFee - pp * CP_VALUE.pp) / GP);
  const remainder = afterFee - pp * CP_VALUE.pp - gp * GP;
  // Remainder stays as ep/sp/cp
  const ep = Math.floor(remainder / CP_VALUE.ep);
  const sp = Math.floor((remainder - ep * CP_VALUE.ep) / CP_VALUE.sp);
  const cp = remainder - ep * CP_VALUE.ep - sp * CP_VALUE.sp;
  return normalize({ cp, sp, ep, gp, pp });
}

// Break a larger denomination into smaller coins (money changer, with fee)
// e.g. break 1 gp into sp: gives 10 sp minus fee
function breakCoins(purse, fromType, fromAmount, toType, feePercent) {
  const p = clone(purse);
  if (p[fromType] < fromAmount) return { success: false };
  const valueCP = fromAmount * CP_VALUE[fromType];
  const afterFee = Math.floor(valueCP * (1 - feePercent / 100));
  const toCoins = Math.floor(afterFee / CP_VALUE[toType]);
  if (toCoins <= 0) return { success: false };
  p[fromType] -= fromAmount;
  p[toType] += toCoins;
  return { success: true, purse: normalize(p), received: toCoins };
}

// Format purse for display — only show non-zero denominations
function format(purse) {
  const parts = [];
  if (purse.pp > 0) parts.push(`${purse.pp} PP`);
  if (purse.gp > 0) parts.push(`${purse.gp} GP`);
  if (purse.ep > 0) parts.push(`${purse.ep} EP`);
  if (purse.sp > 0) parts.push(`${purse.sp} SP`);
  if (purse.cp > 0) parts.push(`${purse.cp} CP`);
  return parts.length > 0 ? parts.join(', ') : '0 GP';
}

// Short format: "30 GP" or "2 PP 15 GP 3 SP"
function formatShort(purse) {
  return format(purse);
}

// Total coin count (for encumbrance — each coin weighs 1/10 lb, 10 coins = 1 lb)
function totalCoins(purse) {
  let total = 0;
  for (const t of COIN_TYPES) total += (purse[t] || 0);
  return total;
}

// Weight in lbs (10 coins = 1 lb per PHB)
function weight(purse) {
  return totalCoins(purse) / 10;
}

// From old gold-only format
function fromGold(goldAmount) {
  return normalize({ cp: 0, sp: 0, ep: 0, gp: goldAmount || 0, pp: 0 });
}

// "Equivalent GP" — for display/comparison, rounded
function equivGP(purse) {
  return Math.floor(toCP(purse) / GP);
}

const ADNDPurse = {
  COIN_TYPES, CP_VALUE, COIN_COLORS, COIN_NAMES, COIN_ABBREV,
  empty, clone, normalize, toCP, toGP, canAffordGP, deductGP,
  addCoins, addMixed, changeToGP, breakCoins,
  format, formatShort, totalCoins, weight, fromGold, equivGP,
};
if (typeof module !== 'undefined' && module.exports) module.exports = ADNDPurse;
if (typeof window !== 'undefined') window.ADNDPurse = ADNDPurse;
