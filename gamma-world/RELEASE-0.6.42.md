# Gamma World v0.6.42 — Rulings checked against 2e

Baseline: v0.6.41. The referee checked the v0.6.41 rulings and placeholders against Gamma World 2nd edition (his copy: the text, plus screenshots of the WEAPON TABLE and GENERAL EQUIPMENT TABLE) and ruled on each on 1 Dec 2026.

## Rulings applied
- **Weapon prices from 2e.** Each weapon now has its own 2e price in gold, at 5 domars to the gold piece, replacing 1e's "standard 50 / heavier 75" categories. Bows, crossbows and slings come with ammunition, as 2e sells them. The trading post now takes its weapon and armour prices from the content trade list: dagger 15, short sword 35, long sword 50, bow with 20 arrows 125, crossbow with 30 bolts 150 (were 50, 50, 50, 75, 100). Shield and hide armour keep their 1e prices (50, 300). Resale stays at half price.
- **Antidotes cost 50 domars** (2e: 10 gold for a specific antidote), up from 30. The window to use one stays at 1e's 2 rounds (2e allows 30 seconds).
- **Hirelings cost 50 domars a week** (2e: 10 gold a week in support for a hireling who adventures), up from 5 a day. The first week is paid on hiring; each further week is paid at the dawn it falls due, and a hireling who can't be paid leaves. Saves from before this start each hireling on a fresh paid week. The Company tab shows "Wages each week" and each hireling's paid days left.
- **The permanent cybernetic installation and the think tank cannot be attacked.** Their placeholder hit points (1000) are gone; hit points and armour class are null and `attackable` is false. 2e's notes are recorded: an installation controls 5d12 robots; a think tank takes orders from no one and reacts +5 to Pure Strain Humans, -5 to others.
- **Electrical Generation**: the open question is settled with 2e (range touch, once every 10 seconds, 3d6 to "those touched by" the user). The shock goes to those the mutant touches; creatures striking the mutant with claw or bite don't take it. Only plants with the mutation shock whatever touches them. The audit gap is removed.
- **Creature movement** stays as meters per 10-second round; 2e states its creature speeds that way.

## 2e complexity codes
Every artifact 2e lists now records its 2e CODE (complexity A-H and Tech Level I-III) as `complexity2e`, for example laser pistol DIII, vibro blade CII, energy mace BII. The game still identifies artifacts on the 1e charts. Drugs and energy cells stay on 1e Chart A: 2e rates the cells A or B, its simplest, and the drugs E, the same as the energy cloak, communications sender and anti-grav sled, which 1e puts on Chart A.

## Validation
- Full suite: 262 passing. Updated: the trade-goods and robot content tests (2e prices and ammunition, complexity codes, unattackable brains), the settlement test's purse figures for the 15-domar dagger, and the wage test, rewritten for weekly pay (paid on day 7, leaves when unpaid, old saves start a fresh week). The existing `scenes.test.js` "Complex entrance" failure is unchanged.
- Checked in headless Chrome: the play screen loads with no errors, the Company tab shows 50 domars a week and days paid, and the shop lists the new prices.
