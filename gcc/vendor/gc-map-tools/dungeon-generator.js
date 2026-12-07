// dungeon-generator.js v1.19.0 - 2026-12-05 (gc-map-tools)
// graycloak-platform copy (gcc/vendor/gc-map-tools): unchanged except the circular-room feature and the mammoth-cavern
// lake check moved into methods (_circularFeature, _lakeDetail) so the OSRIC layer (gcc/osric-dungeon.js) can override
// them. Port this change back to the Foundry module if the two copies are kept in step.
// v1.19.0: Alignment rebuild — walls, doors and diagonals on one grid lattice.
//   Placement: every piece is launched from a CAP (a grid segment: a passage end, a
//   doorway, a stretch of side wall) and stands on it, instead of being centred on a
//   point and snapped afterwards. Diagonals are parallelograms whose ends are caps, so
//   they mate exactly with rooms, corridors and each other; a triangular bend turns a
//   diagonal's end onto the other axis (45°/90° turns), a triangular junction on its side
//   wall carries branches and doors. 90° turns and arms leave through the side wall in
//   the last squares before the check point (clean L/T corners); 45° arms of a Y or X
//   leave by the passage end. Side doors sit in the last 10' of wall. A room or stairs at
//   the end of a diagonal stands on its end cap and the crawl carries on square to it.
//   Diagonal ends are as many squares long as the passage is wide (20' = 2, was 3).
//   Nothing may overlap anything except passages laid from the same check point.
//   Walls: derived from a triangle mesh of all floors (_deriveWalls) — closed outlines,
//   no strokes through open floor, a wall between spaces that merely touch, openings
//   only where a piece joins what it grew from, doors on the exact wall segment recorded
//   when they were placed (item.doorSeg). Round/cave rooms get a neck at each opening.
//   Push to Scene: diagonals/bends as polygons, doors as bars, necks included.
//   RAW: TABLE III 20 "passage X's" — a straight passage is the FIFTH passage into the X
//   and ends there (it used to continue as a sixth); a diagonal passage is one of the X's
//   arms (left, right and straight on are the others). Passage 45° "behind" beyond a door
//   is drawn as the other 45° ahead ("appropriate to existing circumstances").
//   A door with nothing that fits behind it: 10'×10' room, then a passage, else no door.
//   Exits and secret doors keep off the stretch of wall a room was entered by.
// v1.18.0 - 2026-09-29
// v1.18.0: One level per Generate; Coherent layout.
//   Generate builds only the current level. Stairs, chutes, trap doors and elevators are
//   drawn and linked, and their arrival point is noted on the level below; the crawl
//   carries on with this level's other passages. Generating a deeper level grows it from
//   its arrivals (only the first level begins with a room). "Follow stairs to other
//   levels" restores the old follow-down behaviour. The run yields to the browser every
//   8 checks so long runs don't look frozen.
//   Layout setting — Coherent (default): 10' of solid rock between unrelated spaces
//   (pieces may touch only what they grow from); a passage that stops within 20' of
//   mapped space cuts through and joins it (opening, or secret/one-way door on the
//   TABLE V.D bands); parallel passages beyond a door run 10' out, reached by a short
//   passage. RAW-literal: previous behaviour. The dice and tables are the same in both.
// v1.17.0 - 2026-09-29
// v1.17.0: Rooms are placed before their exits are rolled. A room that doesn't fit (after
//   sliding) now has its SIZE re-rolled until one fits (up to Rerolls), then the result that
//   called for it is amended — "Rooms: Re-roll size" (default). "Rooms: Shrink" keeps the
//   old 2/3-then-1/2 reduction ("a smaller one must serve"). Exits are rolled for the room
//   actually drawn.
// v1.16.3 - 2026-09-29
// v1.16.3: From the third field test. A room, stairs or trap reached by a diagonal is
//   centred on the diagonal's end, so the passage enters the middle of a wall instead of a
//   corner (circular rooms now meet their diagonals too). One-step diagonal stubs must
//   clear everything over their far half (back-to-back X junctions stacked arms). When a
//   level runs out of passages during Generate, the crawl returns to the most recent
//   level that still has unexplored ones (levels were abandoned with branches pending);
//   check cap 800. The completion line and notice count pieces on every level.
// v1.16.2 - 2026-09-29
// v1.16.2: From the second field test (crowded map). Rooms that don't fit shrink to 2/3,
//   then 1/2 at most (never below 20' unless rolled smaller), then the result is amended —
//   no more crowds of 10'x10' leftovers. Secret-door searches (exitless rooms, dead ends)
//   stop at the first door found instead of riddling the walls. Door amendments log as
//   one line ("didn't fit: ..."), without the blocked-branch chatter.
// v1.16.1 - 2026-09-29
// v1.16.1: From the first field test. A passage boxed in on every side now ends at
//   once instead of rerolling TABLE I and its sub-tables dozens of times. Exits on one
//   wall keep 10' of solid wall between them (next wall if full). A blocked exit is told
//   apart correctly: sheet edge (omitted) vs mapped space (TABLE V.D footnote) — mapped
//   space was being reported as "runs off the sheet". A secret door found at a dead end
//   rerolls what lies beyond until it fits (it was silently dropped). Failed side-passage
//   attempts log as one line each.
// v1.16.0 - 2026-09-29
// v1.16.0: RAW, amendment and alignment pass.
//   RAW: treasure with a monster = two ordinary V.G rolls, each amount +10% (was +10 on
//     the die); amounts worked out incl. gem counts and jewelry. Room exits are doors
//     (chambers: passages; V.C 19-20 reverses) and a door's far side is rolled on TABLE II;
//     a room/chamber beyond is rolled when the crawl reaches it. V.D footnote applied when
//     an exit meets mapped space: secret door 1-5, one-way 6-10, opposite wall 11-20.
//     Secret-door checks rolled: dead ends (3 walls) and exitless rooms (each 10' of wall),
//     1-5 on d20. TABLE VII "secret door unless unlocated" rolls the party's search
//     (Searcher setting); unlocated = pit. 10'x10' room behind a door gets exits.
//     45° door passages prefer the direction before the slash, then fall back. Illusory
//     wall hides the spiked pit. Gallery-stairs footnote rolled. Caves replace rooms and
//     chambers behind doors too. Magic-pool sub-rolls. Room traps don't move the crawl;
//     room stairways drawn inside the room.
//   Impossible results: up from level 1 leads to the surface; "Deepest" setting (elevators
//     stop there, other descents rerolled); "Rerolls" setting (default 5) — door, stairs,
//     trap, side-passage and continue/turn/chamber results that don't fit are rerolled from
//     their own table with a full rollback of partial placements; side passages keep the
//     closest fit.
//   Alignment: half-cell snaps lean toward the piece being left and the cursor follows the
//     snapped piece; door markers sit in the wall without adding a 10' cell; arrival
//     stairs mirror the source stairs' cells and the crawl continues from their far side;
//     rooms can't slide off their corridor; diagonal lengths/widths measured at right
//     angles; diagonal end caps reshaped to meet straight passages (undoable, only when
//     clear); pieces placed against a diagonal's end cap; square pieces left diagonally
//     share a wall; dead-end markers drawn over the passage end; wide passages narrowed at
//     junction mouths and doorways; diagonals may not cut into rooms at their start.
// v1.15.0 - 2026-07-24
// v1.15.0: Undo/redo. Snapshot-based: every mutating action (Generate, Start
//         Level, all roll buttons, Next Branch, palette placement, delete,
//         clear — keyboard paths included) deep-clones the per-level state onto
//         a 20-deep stack. Undo restores wholesale, safely covering door
//         recursion, wandering-monster rerolls, and level transitions; the
//         current viewport (pan/zoom) is preserved on restore. Toolbar Undo/
//         Redo buttons + Ctrl+Z / Ctrl+Y (or Ctrl+Shift+Z).
// v1.14.0: Amendment, repositioning, reconnection (patterns from donjon, Nystrom's
//         Rooms & Mazes, and bluetyson's ADnD1e generator — all RAW-grounded).
//         (1) Periodic amendment: blocked continue/turn/chamber results restore the
//         cursor and reroll TABLE I up to 3x before sealing (DMG: "amend the result
//         by rolling until you obtain something which will fit").
//         (2) Lateral repositioning: rooms slide perpendicular ±1..3 cells before
//         downsizing (DMG: "drawn to suit ... its best positioning").
//         (3) Reconnection pass: every sealed location is recorded; after
//         generation, sealed spots abutting mapped space roll the TABLE V.D
//         footnote d20 — 1-5 secret door, 6-10 one-way door (violet markers,
//         type secret_door), 11-20 stay sealed — turning scars into loops.
//         Corpus effect: ~65 pieces/map (was ~33), ~2 reconnection doors/map.
// v1.13.1: Align exit doors with their passages. Door markers floored the wall
//         midpoint while stubs rounded their snap, leaving doors one cell off on
//         even-length walls. Doors now derive from the same Math.round(center-w/2)
//         the stub placement resolves to (_exitDoorRect) — aligned for every
//         wall/width parity, straight or diagonal — and span the passage width
//         (capped at the wall) instead of a fixed 1-cell bar.
// v1.13.0: Grid alignment pass (field report: rooms bisecting gridlines, diagonals
//         adrift from rooms). Root cause: half-cell centerline math throughout.
//         Cardinal pieces now SNAP to whole cells (odd-cell dims centered on a
//         cursor landed on x.5); diagonal parallelograms snap their start so every
//         corner is a grid intersection (cap coordinate to a gridline, along-cap
//         coordinate to the parity making start ± w/2 integer). Diagonal caps are
//         now oriented PARALLEL to the wall they leave through ("h" for N/S walls,
//         "v" for E/W — was always vertical, leaving triangle notches on horizontal
//         walls); chained diagonals inherit their origin's cap axis so joints mate.
//         Door markers floor to whole cells on even walls; _goToLevel snaps the
//         arrival stair + cursor. Side effect: ~50% more pieces per map — half-cell
//         misalignment had been causing spurious fit failures.
// v1.12.1: Log truthfulness + wide-exit cosmetics (from field-test log review).
//         Room-exit width rolls logged special-passage details (rivers, columns)
//         BEFORE the "Exit N:" line, misattributing them to the previous exit —
//         _rollPassageWidth gains a defer mode and notes now nest under the right
//         exit. Side-passage summary reported ATTEMPTED branches ("1 queued" after
//         "branch blocked"); _openBranches now returns the actual queued count.
//         Exit stubs wider than the wall they leave through (40' passage from a
//         20' wall) are narrowed to the wall length at the opening; the queued
//         passage keeps its rolled width and widens beyond the doorway.
// v1.12.0: Roll log copy/download. Log panel header gains Copy (clipboard) and
//         Download (.txt) buttons. Both export ALL levels in order with a debug
//         header (timestamp, per-level piece/entry counts) and HTML stripped —
//         a run that transitions levels mid-generation logs across them.
// v1.11.1: _openBranches resolved each relative angle against the heading MUTATED by
//         the previous branch, compounding angles: T's generated left+straight
//         (not left+right), Y's -45+straight, X's had duplicate arms, and parallel
//         passages met in a V instead of running collinear. Now resolved against
//         the saved origin heading. (Long-standing; exposed once parallel passages
//         and multi-arm junctions began placing correctly in v1.11.0.)
// v1.11.0: Appendix A RAW-compliance pass.
//         Treasure-with-monster now actually adds +10 to each d% (capped at 100).
//         Unusual size reroll chain fixed: first 15-20 adds to 2,000; doubling only
//         begins on the second (was 4,000+X after a single reroll).
//         TABLE II door footnote: for left/right doors the immediate TABLE I check
//         only stands if it shows another door — anything else is ignored and the
//         corridor runs 30' past the door (was executing every result).
//         "Continue straight" no longer rerolls passage width; side-passage width
//         rolls no longer clobber the main passage's width.
//         Room/chamber exits are now REAL: per-exit TABLE III.A width, door markers
//         spread along shared walls, a 30' stub laid out of each exit and queued on
//         the frontier ("check 30' after leaving"); 0-exit rooms end the branch.
//         _getExitPosition opposite/same wall mapping was inverted — fixed.
//         Left/right doors rotate through the corridor wall so the door and the
//         space beyond sit to the side; parallel passages run parallel to the
//         corridor, 30' both directions; 45° passages beyond doors angle properly.
//         TABLE VI egress-door check no longer misfires on 18-20; the 18-20 chamber
//         is rolled on the destination level. TABLE VII chute/elevator results
//         transition levels; illusory-wall chamber (11-20) is rolled for real with
//         forced monster & treasure. Circular rooms roll TABLE VIII.A/C pool detail.
//         Mammoth caverns roll within 250-300'×350-400'; double caves place both.
//         Start room guaranteed ≥1 exit; _exhausted flag stops the loop cleanly.
// v1.10.0: Unified centerline anchoring + scoped diagonal overlap. Cardinal pieces now
//         TRUE-center on the cursor (gw/2, half-cell coords allowed) matching the
//         diagonal convention — kills the half-width jog wherever a diagonal chained
//         into a corridor and the sealed doorways it caused in wall derivation.
//         _piecesAt tests the ACTUAL piece footprint (convex point-in-poly) instead of
//         the bbox, so diagonals no longer ignore pieces they merely started NEAR.
//         _placeDiagonalSegment two-part fit: full poly may overlap origin pieces (the
//         connecting cap), but everything past the FIRST cell must clear ALL pieces —
//         ±135° branches can't slice back through the room they left, sibling junction
//         arms share only the mouth. 1-cell stubs whose far end lands strictly inside
//         an origin piece are blocked (no more frontier points queued inside the map).
//         Door markers exactly centered on wall midpoints ((gw-1)/2).
//         Verified: 60 seeded headless runs — 0 deep overlaps, 0 disconnected chains,
//         0 floating doors, 0 sealed joints in wall derivation.
// v1.9.3: _openBranches now queues the ACTUAL placed corridor endpoint (cursor after
//         placement) instead of a phantom _step point, so shortened/blocked branch
//         stubs no longer plant frontier points in unmapped stone (adopted from a
//         ChatGPT geometry pass). Blocked branches are logged and not queued.
// v1.9.2: Fix two regressions from centered diagonals + door markers.
//         (1) "Leaving room" gap: a centered diagonal's near cap legitimately overlaps
//         the room it exits, which _fitsPoly was rejecting → diagonal never placed. Now
//         _placeDiagonalSegment excludes the origin piece(s) (_piecesAt) from the fit
//         check, so it connects, while still refusing foreign rooms/corridors ahead.
//         (2) Door hook: doors at busy junctions share edges with several pieces; the
//         marker/wall now pick ONE doorway (_doorwaySpan: prefer room/chamber, then
//         longest span), shared by tile marker, wall view, and Foundry export.
// v1.9.1 - 2026-06-26
// v1.9.1: Fix diagonal corridors not lining up — parallelogram floor is now CENTERED
//         on the cursor centerline (the path _step/_openBranches already use for branch
//         ends), instead of anchored on corner A which hung each arm ±half-width off to
//         one side and pinched chevrons/branches. Doors now render in the tile view as a
//         doorway marker on the wall they interrupt (_drawDoorMarker, shared _splitEdge
//         logic) instead of a filled labeled box — tile view now matches wall view.
// v1.9.0 - 2026-06-26
// v1.9.0: Unified wall derivation — every piece becomes one ordered loop of grid
//         vertices (_pieceLoop) fed through a single clip-and-emit path (_deriveWalls),
//         shared by the canvas wall view and the Foundry export (_generateWalls).
//         Fixes: doors emit only their shared doorway span (no more 3-sided ⊓ boxes);
//         circular rooms/pools now generate walls (were skipped); diagonal/poly passage
//         end-caps now clip open against rooms (were sealed); cave walls match the drawn
//         blob via shared _caveOutline. _clipEdge generalized to _splitEdge {kept,shared}.
// v1.8.0 - 2026-06-22
// v1.3.1: v14 compat — use foundry.appv1.api.Application and foundry.appv1.api.Dialog
// v1.3.0: Right-click context menu on pieces (Roll Monster, Contents, etc.)
//         Configurable Table V.F ranges via game settings (gc-map-tools.contentsTable)
// v1.2.0: Integrate adnd-random-encounters module for monster generation
//         Room/wandering monsters use DMG Appendix C encounter matrix via
//         EncounterEngine API when available, with MM stats, HP, distance.
//         Treasure integration via TreasureIntegration service for MM treasure types.
//         Async chain: _rollPeriodic → _rollRoom → _rollContents → _generateMonster
// v1.1.0: Fix DMG rules compliance — proper Table V.C exit thresholds,
//         Table V.B unusual size doubling, Table V.H container→guard/hidden
//         routing, Table II door immediate recheck for non-ahead doors,
//         Table VII secret door detection chances, Table V.A circular room
//         pool/well/shaft, Table VI stair egress doors and chute checks,
//         Table VII illusory wall sub-check, Table III.B stream/river/chasm
//         bridging, Start Level button enforcing DMG starting room rule

const DG_GRID_FT  = 10;
const DG_CELL_PX  = 20;

class DungeonGeneratorApp extends foundry.appv1.api.Application {
  constructor(options={}) {
    super(options);
    // Per-level state stored in _levels map
    this._levels      = {};   // { levelNum: { pieces, log, curX, curY, curHeading, passageWidth, frontier, panX, panY, zoom, nextId } }
    this._currentLevel = 1;
    this._selected  = null;
    this._dragging  = null;
    this._ghost     = null;
    this._mode      = "select";
    this._pickItem  = null;
    this._html      = null;
    this._keyHandler = null;
    this._panStart  = null;
    this._useCaves  = false;
    this._autoPlace = true;
    this._sheet     = null;   // {x1,y1,x2,y2} grid bounds while auto-generating; null = unbounded
    this._wallMode  = false;  // false = filled-tile view; true = wall-first view (walls + floor + door gaps)

    // Build the configurable contents table from settings
    this._contentsTable = null;
    this._buildContentsTable();

    // Initialize level 1
    this._initLevel(1);
  }

  // Build Table V.F from game settings (or RAW defaults)
  _buildContentsTable() {
    const RAW = [
      { range:[1,12],  result:"empty",            desc:"Empty" },
      { range:[13,14], result:"monster",           desc:"Monster only" },
      { range:[15,17], result:"monster_treasure",  desc:"Monster and treasure" },
      { range:[18,18], result:"special",           desc:"Special or stairs" },
      { range:[19,19], result:"trick_trap",        desc:"Trick/Trap (TABLE VII)" },
      { range:[20,20], result:"treasure",          desc:"Treasure (TABLE V.G)" }
    ];

    try {
      const raw = game.settings?.get("gc-map-tools", "contentsTable");
      if (!raw) { this._contentsTable = RAW; return; }
      const parsed = JSON.parse(raw);

      const descMap = {
        empty: "Empty", monster: "Monster only", monster_treasure: "Monster and treasure",
        special: "Special or stairs", trick_trap: "Trick/Trap (TABLE VII)", treasure: "Treasure (TABLE V.G)"
      };

      const table = [];
      for (const [key, [min, max]] of Object.entries(parsed)) {
        if (min > max || min < 1 || max > 20) continue;
        table.push({ range: [min, max], result: key, desc: descMap[key] || key });
      }
      table.sort((a, b) => a.range[0] - b.range[0]);

      // Validate: must cover 1-20 with no gaps
      let expect = 1;
      for (const row of table) {
        if (row.range[0] !== expect) {
          console.warn(`[GC Dungeon] Contents table gap at ${expect}, using RAW`);
          this._contentsTable = RAW;
          return;
        }
        expect = row.range[1] + 1;
      }
      if (expect !== 21) {
        console.warn(`[GC Dungeon] Contents table doesn't reach 20, using RAW`);
        this._contentsTable = RAW;
        return;
      }

      this._contentsTable = table;
      console.log("[GC Dungeon] Custom contents table loaded:", parsed);
    } catch (e) {
      console.warn("[GC Dungeon] Failed to parse contents table setting, using RAW:", e);
      this._contentsTable = RAW;
    }
  }

  // Create a fresh level state
  // ---- Undo / Redo ----
  // Snapshot-based: every mutating action deep-clones the per-level state (all
  // plain JSON data) onto a capped stack. Undo restores wholesale, which safely
  // covers anything a periodic check can do — door recursion, wandering-monster
  // rerolls, even level transitions — without computing inverses.
  _snapState() {
    const clone = (typeof structuredClone === "function")
      ? structuredClone(this._levels)
      : JSON.parse(JSON.stringify(this._levels));
    return { levels: clone, currentLevel: this._currentLevel, exhausted: !!this._exhausted };
  }

  _pushUndo() {
    (this._undoStack ||= []).push(this._snapState());
    if (this._undoStack.length > 20) this._undoStack.shift();
    this._redoStack = [];
    this._updateUndoButtons();
  }

  _undo() {
    if (!this._undoStack?.length) { ui.notifications?.info("Nothing to undo."); return; }
    (this._redoStack ||= []).push(this._snapState());
    this._restoreState(this._undoStack.pop());
  }

  _redo() {
    if (!this._redoStack?.length) { ui.notifications?.info("Nothing to redo."); return; }
    (this._undoStack ||= []).push(this._snapState());
    this._restoreState(this._redoStack.pop());
  }

  _restoreState(snap) {
    // Keep the user's current viewport rather than snapping the camera back
    for (const [n, lv] of Object.entries(snap.levels)) {
      const live = this._levels[n];
      if (live) { lv.panX = live.panX; lv.panY = live.panY; lv.zoom = live.zoom; }
    }
    this._levels = snap.levels;
    this._currentLevel = snap.currentLevel;
    this._exhausted = snap.exhausted;
    this._selected = null;
    this._drawCanvas();
    this._updateLog();
    this._updatePositionDisplay();
    this._updateLevelDisplay();
    this._updateUndoButtons();
  }

  _updateUndoButtons() {
    this._html?.find("#dg-undo").prop("disabled", !this._undoStack?.length);
    this._html?.find("#dg-redo").prop("disabled", !this._redoStack?.length);
  }

  _initLevel(num) {
    if (this._levels[num]) return;
    this._levels[num] = {
      pieces: [],
      log: [],
      curX: 0,
      curY: 0,
      curHeading: 180,
      passageWidth: 10,
      frontier: [],
      panX: 0,
      panY: 0,
      zoom: 1.0,
      nextId: 1
    };
  }

  // Accessors for current level state
  get _lv() { return this._levels[this._currentLevel]; }
  get _pieces() { return this._lv.pieces; }
  set _pieces(v) { this._lv.pieces = v; }
  get _log() { return this._lv.log; }
  set _log(v) { this._lv.log = v; }
  get _curX() { return this._lv.curX; }
  set _curX(v) { this._lv.curX = v; }
  get _curY() { return this._lv.curY; }
  set _curY(v) { this._lv.curY = v; }
  get _curHeading() { return this._lv.curHeading; }
  set _curHeading(v) { this._lv.curHeading = v; }
  get _passageWidth() { return this._lv.passageWidth; }
  set _passageWidth(v) { this._lv.passageWidth = v; }
  get _frontier() { return (this._lv.frontier ||= []); }
  set _frontier(v) { this._lv.frontier = v; }
  get _panX() { return this._lv.panX; }
  set _panX(v) { this._lv.panX = v; }
  get _panY() { return this._lv.panY; }
  set _panY(v) { this._lv.panY = v; }
  get _zoom() { return this._lv.zoom; }
  set _zoom(v) { this._lv.zoom = v; }
  get _nextId() { return this._lv.nextId; }
  set _nextId(v) { this._lv.nextId = v; }
  get _level() { return this._currentLevel; }

  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      id:        "dmg-dungeon-generator",
      title:     "Random Dungeon Generator",
      template:  "modules/gc-map-tools/templates/dungeon-generator.html",
      width:     1100,
      height:    720,
      resizable: true
    });
  }

  getData() {
    return {
      level: this._level,
      useCaves: this._useCaves,
      autoPlace: this._autoPlace,
      paletteCategories: this._getPaletteCategories()
    };
  }

  // ---- Manual palette for free-form placement ----
  _getPaletteCategories() {
    return [
      { label: "Passages", items: [
        { name:"Passage 10'",  fw:10, fh:30, shape:"rect", color:DMG_DUNGEON.COLORS.passage, type:"passage" },
        { name:"Passage 20'",  fw:20, fh:30, shape:"rect", color:DMG_DUNGEON.COLORS.passage, type:"passage" },
        { name:"Passage 5'",   fw:5,  fh:30, shape:"rect", color:DMG_DUNGEON.COLORS.passage, type:"passage" },
        { name:"Passage 30'",  fw:30, fh:30, shape:"rect", color:DMG_DUNGEON.COLORS.passage, type:"passage" },
      ]},
      { label: "Rooms", items: [
        { name:"Room 10×10",   fw:10, fh:10, shape:"rect", color:DMG_DUNGEON.COLORS.room, type:"room" },
        { name:"Room 20×20",   fw:20, fh:20, shape:"rect", color:DMG_DUNGEON.COLORS.room, type:"room" },
        { name:"Room 30×30",   fw:30, fh:30, shape:"rect", color:DMG_DUNGEON.COLORS.room, type:"room" },
        { name:"Room 20×30",   fw:20, fh:30, shape:"rect", color:DMG_DUNGEON.COLORS.room, type:"room" },
        { name:"Room 20×40",   fw:20, fh:40, shape:"rect", color:DMG_DUNGEON.COLORS.room, type:"room" },
        { name:"Room 30×40",   fw:30, fh:40, shape:"rect", color:DMG_DUNGEON.COLORS.room, type:"room" },
        { name:"Room 40×40",   fw:40, fh:40, shape:"rect", color:DMG_DUNGEON.COLORS.room, type:"room" },
      ]},
      { label: "Chambers", items: [
        { name:"Chamber 20×20", fw:20, fh:20, shape:"rect", color:DMG_DUNGEON.COLORS.chamber, type:"chamber" },
        { name:"Chamber 30×30", fw:30, fh:30, shape:"rect", color:DMG_DUNGEON.COLORS.chamber, type:"chamber" },
        { name:"Chamber 40×40", fw:40, fh:40, shape:"rect", color:DMG_DUNGEON.COLORS.chamber, type:"chamber" },
        { name:"Chamber 20×30", fw:20, fh:30, shape:"rect", color:DMG_DUNGEON.COLORS.chamber, type:"chamber" },
        { name:"Chamber 30×50", fw:30, fh:50, shape:"rect", color:DMG_DUNGEON.COLORS.chamber, type:"chamber" },
        { name:"Chamber 40×60", fw:40, fh:60, shape:"rect", color:DMG_DUNGEON.COLORS.chamber, type:"chamber" },
      ]},
      { label: "Circular", items: [
        { name:"Circular 20'",  fw:20, fh:20, shape:"circle", color:DMG_DUNGEON.COLORS.room, type:"room" },
        { name:"Circular 30'",  fw:30, fh:30, shape:"circle", color:DMG_DUNGEON.COLORS.room, type:"room" },
        { name:"Circular 40'",  fw:40, fh:40, shape:"circle", color:DMG_DUNGEON.COLORS.room, type:"room" },
      ]},
      { label: "Features", items: [
        { name:"Door",          fw:5,  fh:5,  shape:"rect", color:DMG_DUNGEON.COLORS.door, type:"door" },
        { name:"Secret Door",   fw:5,  fh:5,  shape:"rect", color:DMG_DUNGEON.COLORS.secretDoor, type:"secret_door" },
        { name:"Stairs",        fw:10, fh:10, shape:"rect", color:DMG_DUNGEON.COLORS.stairs, type:"stairs" },
        { name:"Trap",          fw:10, fh:10, shape:"rect", color:DMG_DUNGEON.COLORS.trap, type:"trap" },
        { name:"Pool",          fw:10, fh:10, shape:"circle", color:DMG_DUNGEON.COLORS.pool, type:"pool" },
      ]},
      { label: "Caves", items: [
        { name:"Cave 40×60",    fw:40, fh:60, shape:"cave", color:DMG_DUNGEON.COLORS.cave, type:"cave" },
        { name:"Cave 50×75",    fw:50, fh:75, shape:"cave", color:DMG_DUNGEON.COLORS.cave, type:"cave" },
        { name:"Cavern 95×125", fw:95, fh:125,shape:"cave", color:DMG_DUNGEON.COLORS.cave, type:"cave" },
        { name:"Cavern 120×150",fw:120,fh:150,shape:"cave", color:DMG_DUNGEON.COLORS.cave, type:"cave" },
      ]}
    ];
  }

  // ================================================================
  //  CANVAS — viewport-based rendering
  //  Canvas stays at visible size; _panX/_panY offset the world.
  //  The "virtual" world is unlimited; we only draw what's visible.
  // ================================================================

  _canvasW() { return this._wrap?.clientWidth  || 800; }
  _canvasH() { return this._wrap?.clientHeight || 600; }

  _resizeCanvas() {
    if (!this._canvas || !this._wrap) return;
    const w = Math.round(this._wrap.clientWidth  * (window.devicePixelRatio || 1));
    const h = Math.round(this._wrap.clientHeight * (window.devicePixelRatio || 1));
    if (this._canvas.width !== w || this._canvas.height !== h) {
      this._canvas.width  = w;
      this._canvas.height = h;
    }
    this._canvas.style.width  = this._wrap.clientWidth  + "px";
    this._canvas.style.height = this._wrap.clientHeight + "px";
    this._ctx = this._canvas.getContext("2d");
  }

  // While a level is being generated the canvas is repainted by the generate loop
  // (every few checks), not for each of the thousands of trial placements.
  _drawCanvas(force = false) {
    if (!this._ctx) return;
    if (this._generating && !force) return;
    const ctx  = this._ctx;
    const dpr  = window.devicePixelRatio || 1;
    const W    = this._canvas.width;
    const H    = this._canvas.height;
    const cell = DG_CELL_PX * this._zoom * dpr;

    // Pan offset in canvas pixels
    const ox = this._panX * dpr;
    const oy = this._panY * dpr;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#0e0e14";
    ctx.fillRect(0, 0, W, H);

    // Visible grid range
    const startGx = Math.floor(-ox / cell);
    const endGx   = Math.ceil((W - ox) / cell);
    const startGy = Math.floor(-oy / cell);
    const endGy   = Math.ceil((H - oy) / cell);

    // Grid lines — only draw visible ones
    for (let gx = startGx; gx <= endGx; gx++) {
      ctx.strokeStyle = gx % 10 === 0 ? DMG_DUNGEON.COLORS.gridMajor : DMG_DUNGEON.COLORS.grid;
      ctx.lineWidth   = gx % 10 === 0 ? 1 : 0.5;
      const x = ox + gx * cell;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let gy = startGy; gy <= endGy; gy++) {
      ctx.strokeStyle = gy % 10 === 0 ? DMG_DUNGEON.COLORS.gridMajor : DMG_DUNGEON.COLORS.grid;
      ctx.lineWidth   = gy % 10 === 0 ? 1 : 0.5;
      const y = oy + gy * cell;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    // Coordinate labels
    const labelSize = Math.max(9, Math.round(10 * this._zoom * dpr));
    ctx.fillStyle = "#4a4a5a";
    ctx.font = `${labelSize}px monospace`;
    ctx.textBaseline = "top";
    for (let gx = Math.max(0, startGx); gx <= endGx; gx += 10) {
      const x = ox + gx * cell;
      if (x > 0 && x < W) ctx.fillText(`${gx * DG_GRID_FT}'`, x + 2, 2);
    }
    ctx.textBaseline = "middle";
    for (let gy = Math.max(1, startGy); gy <= endGy; gy += 10) {
      const y = oy + gy * cell;
      if (y > 0 && y < H) ctx.fillText(`${gy * DG_GRID_FT}'`, 2, y);
    }
    ctx.textBaseline = "alphabetic";

    // Placed pieces — tile view fills boxes; wall view draws floor + derived walls + door gaps
    if (this._wallMode) {
      this._drawWallMode(ctx, cell, ox, oy, W, H);
    } else {
      for (const p of this._pieces) {
        if (this._isPieceVisible(p, ox, oy, cell, W, H)) {
          this._drawPiece(ctx, p, p.id === this._selected, cell, false, ox, oy);
        }
      }
      this._drawNecks(ctx, cell, ox, oy, 0.85);
    }

    // Current position indicator
    this._drawPositionMarker(ctx, cell, ox, oy);

    // Ghost
    if (this._mode === "place" && this._ghost && this._pickItem) {
      this._drawPiece(ctx, this._ghost, false, cell, true, ox, oy);
    }
  }

  _isPieceVisible(p, ox, oy, cell, W, H) {
    const gw = Math.max(1, Math.ceil(p.item.fw / DG_GRID_FT));
    const gh = Math.max(1, Math.ceil(p.item.fh / DG_GRID_FT));
    const px = ox + p.gx * cell, py = oy + p.gy * cell;
    const pw = gw * cell, ph = gh * cell;
    return (px + pw > 0 && px < W && py + ph > 0 && py < H);
  }

  _drawPositionMarker(ctx, cell, ox, oy) {
    const cx = ox + this._curX * cell;
    const cy = oy + this._curY * cell;
    const r  = Math.max(4, cell * 0.4);

    ctx.save();
    ctx.translate(cx, cy);

    // Pulsing glow
    ctx.fillStyle = "#ff440088";
    ctx.beginPath();
    ctx.arc(0, 0, r + 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ff6600";
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Heading arrow
    const headRad = (this._curHeading - 90) * Math.PI / 180;
    const arrowLen = r + cell * 0.6;
    ctx.strokeStyle = "#ff6600";
    ctx.lineWidth   = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(headRad) * arrowLen, Math.sin(headRad) * arrowLen);
    ctx.stroke();

    // Arrowhead
    const tipX = Math.cos(headRad) * arrowLen;
    const tipY = Math.sin(headRad) * arrowLen;
    ctx.fillStyle = "#ff6600";
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - Math.cos(headRad - 0.5) * 6, tipY - Math.sin(headRad - 0.5) * 6);
    ctx.lineTo(tipX - Math.cos(headRad + 0.5) * 6, tipY - Math.sin(headRad + 0.5) * 6);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  _drawPiece(ctx, p, selected, cell, isGhost, ox, oy) {
    const gw = Math.max(1, Math.ceil(p.item.fw / DG_GRID_FT));
    const gh = Math.max(1, Math.ceil(p.item.fh / DG_GRID_FT));
    const px = ox + p.gx * cell;
    const py = oy + p.gy * cell;
    const pw = gw * cell;
    const ph = gh * cell;

    ctx.save();
    ctx.globalAlpha = isGhost ? 0.45 : 0.85;

    // Doors render as a marker on the wall they interrupt (mirrors wall view), not a box.
    if (p.item.type === "door" || p.item.type === "secret_door") {
      this._drawDoorMarker(ctx, p, cell, ox, oy, isGhost);
      ctx.restore();
      return;
    }

    ctx.fillStyle = p.item.color;
    if (p.item.poly) {
      this._pathPoly(ctx, p, cell, ox, oy); ctx.fill();
    } else if (p.item.shape === "circle") {
      ctx.beginPath();
      ctx.ellipse(px + pw/2, py + ph/2, Math.max(1, pw/2 - 1), Math.max(1, ph/2 - 1), 0, 0, Math.PI*2);
      ctx.fill();
    } else if (p.item.shape === "cave") {
      this._drawCaveShape(ctx, p, gw, gh, cell, ox, oy);
    } else {
      ctx.fillRect(px + 1, py + 1, pw - 2, ph - 2);
    }

    // Border
    ctx.strokeStyle = selected ? "#ffdd88" : (isGhost ? "#ffdd8888" : "#00000066");
    ctx.lineWidth   = selected ? 2 : 1;
    if (p.item.poly) {
      this._pathPoly(ctx, p, cell, ox, oy); ctx.stroke();
    } else if (p.item.shape === "circle") {
      ctx.beginPath();
      ctx.ellipse(px + pw/2, py + ph/2, Math.max(1, pw/2 - 1), Math.max(1, ph/2 - 1), 0, 0, Math.PI*2);
      ctx.stroke();
    } else if (p.item.shape !== "cave") {
      ctx.strokeRect(px + 1, py + 1, pw - 2, ph - 2);
    }

    // Selection indicator
    if (selected && !isGhost) {
      ctx.globalAlpha = 1.0;
      ctx.fillStyle = "#ffdd88";
      ctx.fillRect(px + pw - 6, py + 1, 5, 5);
    }

    // Label
    ctx.globalAlpha = isGhost ? 0.7 : 1.0;
    const dpr = window.devicePixelRatio || 1;
    const cssPw = pw / dpr, cssPh = ph / dpr;  // piece size in CSS pixels
    if (cssPw > 16 && cssPh > 12 && !p.item.conn) {
      // Font size in CSS pixels, then scale to canvas
      const cssFontSize = Math.max(9, Math.min(14, cssPw * 0.12));
      const fontSize = cssFontSize * dpr;
      ctx.font = `bold ${fontSize}px sans-serif`;
      ctx.fillStyle = "#ffffffdd";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const label = p.label || p.item.name;
      this._wrapText(ctx, label, px + pw/2, py + ph/2, pw - 6 * dpr, fontSize + dpr);
    }

    // Content icon
    if (p.content && cssPw > 20) {
      const iconSize = Math.max(10, cssPw * 0.1) * dpr;
      ctx.font = `${iconSize}px sans-serif`;
      ctx.textAlign = "right";
      ctx.textBaseline = "bottom";
      let icon = "";
      if (p.content.includes("monster")) icon = "☠";
      else if (p.content.includes("treasure")) icon = "💰";
      else if (p.content.includes("trap")) icon = "⚠";
      else if (p.content.includes("stairs")) icon = "⇅";
      if (icon) ctx.fillText(icon, px + pw - 3 * dpr, py + ph - 2 * dpr);
    }

    ctx.restore();
  }

  // Trace a poly piece's floor polygon as a canvas path (grid → device pixels).
  _pathPoly(ctx, p, cell, ox, oy) {
    const pts = p.item.poly.map(pt => [ox + (p.gx + pt[0]) * cell, oy + (p.gy + pt[1]) * cell]);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }

  // Wall-first view: faint floor fills, then walls derived from floor edges (shared
  // edges between connected pieces are clipped → open passages), with doors as gaps.
  _drawWallMode(ctx, cell, ox, oy, W, H) {
    const dpr = window.devicePixelRatio || 1;

    // 1) Floor fills (all pieces incl. doors, so the floor reads continuous through openings)
    for (const p of this._pieces) {
      if (!this._isPieceVisible(p, ox, oy, cell, W, H)) continue;
      const gw = Math.max(1, Math.ceil(p.item.fw / DG_GRID_FT));
      const gh = Math.max(1, Math.ceil(p.item.fh / DG_GRID_FT));
      const px = ox + p.gx * cell, py = oy + p.gy * cell, pw = gw * cell, ph = gh * cell;
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = p.item.color;
      if (p.item.poly) {
        this._pathPoly(ctx, p, cell, ox, oy); ctx.fill();
      } else if (p.item.shape === "circle") {
        ctx.beginPath();
        ctx.ellipse(px + pw/2, py + ph/2, Math.max(1, pw/2 - 1), Math.max(1, ph/2 - 1), 0, 0, Math.PI*2);
        ctx.fill();
      } else if (p.item.shape === "cave") {
        this._drawCaveShape(ctx, p, gw, gh, cell, ox, oy);
      } else {
        ctx.fillRect(px, py, pw, ph);
      }
      ctx.restore();
    }

    this._drawNecks(ctx, cell, ox, oy, 0.28);

    // 2) Walls derived from floor edges (with door / secret segments)
    const segs = this._wallData().walls;
    ctx.save();
    ctx.lineCap = "round";
    for (const s of segs) {
      const x1 = ox + s.x1 * cell, y1 = oy + s.y1 * cell;
      const x2 = ox + s.x2 * cell, y2 = oy + s.y2 * cell;
      if (s.type === "door") {
        ctx.setLineDash([]);
        ctx.strokeStyle = "#d98a3d";
        ctx.lineWidth = Math.max(3 * dpr, cell * 0.24);
      } else if (s.type === "secret") {
        ctx.setLineDash([cell * 0.18, cell * 0.12]);
        ctx.strokeStyle = "#9a78e0";
        ctx.lineWidth = Math.max(2 * dpr, cell * 0.12);
      } else {
        ctx.setLineDash([]);
        ctx.strokeStyle = "#e2e2ea";
        ctx.lineWidth = Math.max(1.5 * dpr, cell * 0.10);
      }
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();

    // 3) Room/chamber/cave labels (skip passages/doors to keep it readable)
    ctx.save();
    ctx.fillStyle = "#ffffffcc";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const p of this._pieces) {
      if (!["room", "chamber", "cave"].includes(p.item.type)) continue;
      if (!this._isPieceVisible(p, ox, oy, cell, W, H)) continue;
      const gw = Math.max(1, Math.ceil(p.item.fw / DG_GRID_FT));
      const gh = Math.max(1, Math.ceil(p.item.fh / DG_GRID_FT));
      const pw = gw * cell, ph = gh * cell;
      if (pw / dpr < 24 || ph / dpr < 16) continue;
      const fontSize = Math.max(9, Math.min(13, (pw / dpr) * 0.11)) * dpr;
      ctx.font = `bold ${fontSize}px sans-serif`;
      this._wrapText(ctx, p.label || p.item.name, ox + p.gx * cell + pw/2, oy + p.gy * cell + ph/2, pw - 6 * dpr, fontSize + dpr);
    }
    ctx.restore();
  }

  // Shared cave outline in GRID coordinates. Both the canvas blob and the derived
  // walls call this, so the irregular shape and its collision walls always match.
  // Noise phase is keyed on grid dims (gw/gh) so it's stable across pixel/grid space.
  _caveOutline(gx, gy, gw, gh) {
    const cx = gx + gw / 2, cy = gy + gh / 2;
    const N = 24, loop = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const rx = gw / 2 * (0.75 + 0.25 * Math.sin(a * 3 + gw));
      const ry = gh / 2 * (0.75 + 0.25 * Math.cos(a * 2 + gh));
      loop.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
    }
    return loop;
  }

  // Shared overlap of an axis-aligned edge with one other box, or null.
  _sharedSpan(edge, other) {
    if (edge.axis === "h") {
      if (other.y1 !== edge.sy && other.y2 !== edge.sy) return null;
      const lo = Math.max(Math.min(edge.sx, edge.ex), other.x1);
      const hi = Math.min(Math.max(edge.sx, edge.ex), other.x2);
      if (lo >= hi) return null;
      return { sx: lo, sy: edge.sy, ex: hi, ey: edge.sy };
    }
    if (other.x1 !== edge.sx && other.x2 !== edge.sx) return null;
    const lo = Math.max(Math.min(edge.sy, edge.ey), other.y1);
    const hi = Math.min(Math.max(edge.sy, edge.ey), other.y2);
    if (lo >= hi) return null;
    return { sx: edge.sx, sy: lo, ex: edge.sx, ey: hi };
  }

  // The single best doorway span for a door box: the edge it shares with the space it
  // connects, preferring a room/chamber/cave over a passage, then the longest span.
  // Shared by the tile marker, the wall view, and the Foundry export so all three agree.
  _doorwaySpan(self, boxes) {
    const edges = [
      { sx: self.x1, sy: self.y1, ex: self.x2, ey: self.y1, axis: "h" },
      { sx: self.x2, sy: self.y1, ex: self.x2, ey: self.y2, axis: "v" },
      { sx: self.x2, sy: self.y2, ex: self.x1, ey: self.y2, axis: "h" },
      { sx: self.x1, sy: self.y2, ex: self.x1, ey: self.y1, axis: "v" },
    ];
    const rank = (t) => ({ room: 3, chamber: 3, cave: 3, passage: 1 }[t] || 0);
    let best = null;
    for (const e of edges) {
      for (const other of boxes) {
        if (other === self || other.p.item.type === "door" || other.p.item.type === "secret_door") continue;
        const span = this._sharedSpan(e, other);
        if (!span) continue;
        const len = Math.hypot(span.ex - span.sx, span.ey - span.sy);
        const score = rank(other.p.item.type);
        if (!best || score > best.score || (score === best.score && len > best.len)) best = { span, score, len };
      }
    }
    return best ? best.span : null;
  }

  // Necks joining round/cave rooms to the passages and doors that reach them.
  _drawNecks(ctx, cell, ox, oy, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    for (const n of this._wallData().necks) {
      ctx.fillStyle = n.color;
      ctx.beginPath();
      n.poly.forEach(([x, y], i) => { const px = ox + x * cell, py = oy + y * cell; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Draw a door/secret-door as ONE marker on the wall segment it stands in.
  _drawDoorMarker(ctx, p, cell, ox, oy, isGhost) {
    const boxes = isGhost ? this._boxesForWalls() : this._wallData().boxes;
    const self = boxes.find(b => b.p === p) || (() => {
      const gw = Math.max(1, Math.ceil(p.item.fw / DG_GRID_FT)), gh = Math.max(1, Math.ceil(p.item.fh / DG_GRID_FT));
      return { p, gx: p.gx, gy: p.gy, gw, gh, x1: p.gx, y1: p.gy, x2: p.gx + gw, y2: p.gy + gh };
    })();
    const secret = p.item.type === "secret_door";
    const span = this._doorSegAbs(self, boxes);

    ctx.save();
    ctx.lineCap = "butt";
    ctx.globalAlpha = isGhost ? 0.5 : 1.0;
    if (span) {
      ctx.beginPath();
      ctx.moveTo(ox + span.sx * cell, oy + span.sy * cell);
      ctx.lineTo(ox + span.ex * cell, oy + span.ey * cell);
      ctx.strokeStyle = secret ? "#9a78e0" : "#d98a3d";
      ctx.lineWidth = Math.max(3, cell * 0.28);
      ctx.setLineDash(secret ? [cell * 0.18, cell * 0.12] : []);
      ctx.stroke();
    } else {
      // Not adjacent to anything yet (e.g. dragged loose): show a small door leaf.
      const px = ox + self.gx * cell, py = oy + self.gy * cell;
      const pw = self.gw * cell, ph = self.gh * cell;
      ctx.setLineDash([]);
      ctx.fillStyle = secret ? "#9a78e0cc" : "#d98a3dcc";
      ctx.fillRect(px + pw * 0.28, py + ph * 0.12, pw * 0.44, ph * 0.76);
      ctx.strokeStyle = "#00000066";
      ctx.lineWidth = 1;
      ctx.strokeRect(px + pw * 0.28, py + ph * 0.12, pw * 0.44, ph * 0.76);
    }
    ctx.restore();
  }

  _drawCaveShape(ctx, p, gw, gh, cell, ox, oy) {
    const loop = this._caveOutline(p.gx, p.gy, gw, gh);
    ctx.beginPath();
    loop.forEach(([gx, gy], i) => {
      const x = ox + gx * cell, y = oy + gy * cell;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#00000066";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  _wrapText(ctx, text, x, y, maxWidth, lineHeight) {
    if (maxWidth < 6) return;
    const words = text.split(" ");
    let line = "", lines = [];
    for (const w of words) {
      const test = line ? line + " " + w : w;
      if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; }
      else line = test;
    }
    lines.push(line);
    const totalH = lines.length * lineHeight;
    let startY = y - totalH / 2 + lineHeight / 2;
    for (const l of lines) { ctx.fillText(l, x, startY); startY += lineHeight; }
  }

  // ================================================================
  //  GRID / HIT-TEST / SNAP
  //  All mouse positions are in CSS pixels relative to canvas element.
  //  World coordinates = (cssPx - panX) / (CELL_PX * zoom)
  // ================================================================

  _canvasPos(ev) {
    const rect = this._canvas.getBoundingClientRect();
    return { cx: ev.clientX - rect.left, cy: ev.clientY - rect.top };
  }

  // Convert CSS pixel on canvas to world grid position
  _cssToWorld(cx, cy) {
    const cell = DG_CELL_PX * this._zoom;
    return { wx: (cx - this._panX) / cell, wy: (cy - this._panY) / cell };
  }

  _snapToGrid(cx, cy, item) {
    const { wx, wy } = this._cssToWorld(cx, cy);
    const gw = Math.max(1, Math.ceil(item.fw / DG_GRID_FT));
    const gh = Math.max(1, Math.ceil(item.fh / DG_GRID_FT));
    const gx = Math.round(wx - gw / 2);
    const gy = Math.round(wy - gh / 2);
    return { gx, gy };
  }

  _pieceAt(cx, cy) {
    const { wx, wy } = this._cssToWorld(cx, cy);
    for (let i = this._pieces.length - 1; i >= 0; i--) {
      const p = this._pieces[i];
      const gw = Math.max(1, Math.ceil(p.item.fw / DG_GRID_FT));
      const gh = Math.max(1, Math.ceil(p.item.fh / DG_GRID_FT));
      if (wx >= p.gx && wx <= p.gx + gw && wy >= p.gy && wy <= p.gy + gh) return p;
    }
    return null;
  }

  // ================================================================
  //  ACTIVATION / EVENTS
  // ================================================================

  activateListeners(html) {
    super.activateListeners(html);
    this._html = html;

    const canvasEl = html.find("#dg-canvas")[0];
    this._canvas = canvasEl;
    this._ctx    = canvasEl.getContext("2d");
    this._wrap   = html.find(".dg-canvas-wrap")[0];

    this._resizeCanvas();
    this._drawCanvas();
    this._scrollToCenter();
    this._updatePositionDisplay();

    // Resize observer
    this._resizeObserver = new ResizeObserver(() => {
      if (this._canvas && this._ctx) {
        this._resizeCanvas();
        this._drawCanvas();
      }
    });
    this._resizeObserver.observe(this._wrap);

    // Palette
    html.find(".dg-palette-item").on("click", ev => {
      const name = ev.currentTarget.dataset.name;
      const item = this._findPaletteItem(name);
      if (this._pickItem?.name === name && this._mode === "place") {
        this._setMode("select");
      } else {
        this._pickItem = item;
        this._setMode("place");
        html.find(".dg-palette-item").removeClass("active");
        if (item) ev.currentTarget.classList.add("active");
      }
    });

    // Canvas events
    canvasEl.addEventListener("mousemove",   ev => this._onMouseMove(ev));
    canvasEl.addEventListener("mousedown",   ev => this._onMouseDown(ev));
    canvasEl.addEventListener("mouseup",     ev => this._onMouseUp(ev));
    canvasEl.addEventListener("mouseleave",  () => { this._ghost = null; this._panStart = null; this._drawCanvas(); });
    canvasEl.addEventListener("wheel",       ev => this._onWheel(ev), { passive: false });
    canvasEl.addEventListener("contextmenu", ev => this._onContextMenu(ev));

    // Keyboard
    this._keyHandler = ev => this._onKey(ev);
    window.addEventListener("keydown", this._keyHandler);

    // Mode buttons
    html.find("#dg-mode-select").on("click", () => this._setMode("select"));
    html.find("#dg-mode-place").on("click",  () => {
      if (this._pickItem) this._setMode("place");
      else ui.notifications.info("Select a piece from the palette first.");
    });

    // Toolbar
    html.find("#dg-zoom-in").on("click",    () => this._adjustZoom(1.25));
    html.find("#dg-zoom-out").on("click",   () => this._adjustZoom(0.8));
    html.find("#dg-zoom-reset").on("click", () => this._resetZoom());
    html.find("#dg-undo").on("click",       () => this._undo());
    html.find("#dg-redo").on("click",       () => this._redo());
    html.find("#dg-delete").on("click",     () => this._deleteSelected());
    html.find("#dg-clear").on("click",      () => this._clearAll());
    html.find("#dg-goto").on("click",       () => this._goToSelected());
    html.find("#dg-push").on("click",       () => this._pushToScene());
    html.find("#dg-post-log").on("click",   () => this._postLog());
    html.find("#dg-log-copy").on("click",   () => this._copyLog());
    html.find("#dg-log-download").on("click", () => this._downloadLog());
    html.find("#dg-save").on("click",       () => this._saveDungeon());
    html.find("#dg-load").on("click",       () => this._loadDungeonPicker());
    html.find("#dg-export").on("click",     () => this._exportJSON());

    // Generation controls
    html.find("#dg-use-caves").on("change",  ev => this._useCaves = ev.target.checked);
    html.find("#dg-max-depth").on("change", ev => this._maxDepthSetting = Math.max(0, parseInt(ev.target.value, 10) || 0));
    html.find("#dg-amend-cap").on("change", ev => this._amendCapSetting = Math.max(0, Math.min(20, parseInt(ev.target.value, 10) || 0)));
    html.find("#dg-searcher").on("change", ev => this._searcher = ev.target.value);
    html.find("#dg-room-fit").on("change", ev => this._roomFit = ev.target.value);
    html.find("#dg-layout").on("change", ev => this._layout = ev.target.value);
    html.find("#dg-follow-stairs").on("change", ev => this._followStairs = ev.target.checked);
    if (this._layout) html.find("#dg-layout").val(this._layout);
    if (this._followStairs) html.find("#dg-follow-stairs").prop("checked", true);
    if (this._roomFit) html.find("#dg-room-fit").val(this._roomFit);
    if (this._maxDepthSetting != null) html.find("#dg-max-depth").val(this._maxDepthSetting);
    if (this._amendCapSetting != null) html.find("#dg-amend-cap").val(this._amendCapSetting);
    if (this._searcher) html.find("#dg-searcher").val(this._searcher);
    html.find("#dg-auto-place").on("change", ev => this._autoPlace = ev.target.checked);
    html.find("#dg-add-level").on("click", () => {
      const nums = Object.keys(this._levels).map(Number);
      const next = Math.max(...nums) + 1;
      this._initLevel(next);
      this._switchLevel(next);
    });
    // Initial level display
    this._updateLevelDisplay();

    // Roll buttons
    html.find("#dg-start-level").on("click",   () => { this._pushUndo(); this._startLevel(); });
    html.find("#dg-generate").on("click",      () => {
      const w = parseInt(html.find("#dg-sheet-w").val(), 10) || 220;
      const h = parseInt(html.find("#dg-sheet-h").val(), 10) || 180;
      this._pushUndo();
      this._generateLevel(w, h);
    });
    html.find("#dg-wall-mode").on("change",    (ev) => {
      this._wallMode = ev.currentTarget.checked;
      this._drawCanvas();
    });
    html.find("#dg-roll-periodic").on("click", () => { this._pushUndo(); this._rollPeriodic(); });
    html.find("#dg-roll-room").on("click",     () => { this._pushUndo(); this._rollRoom("room"); });
    html.find("#dg-roll-chamber").on("click",  () => { this._pushUndo(); this._rollRoom("chamber"); });
    html.find("#dg-roll-contents").on("click", () => { this._pushUndo(); this._rollContents(); });
    html.find("#dg-roll-treasure").on("click", () => { this._pushUndo(); this._rollTreasure(); });
    html.find("#dg-roll-trap").on("click",     () => { this._pushUndo(); this._rollTrickTrap(); });
    html.find("#dg-roll-stairs").on("click",   () => { this._pushUndo(); this._rollStairs(); });
    html.find("#dg-roll-door").on("click",     () => { this._pushUndo(); this._rollDoor(); });
    html.find("#dg-next-branch").on("click",   () => {
      this._pushUndo();
      if (!this._resumeNextBranch()) ui.notifications?.info("[GC Dungeon] No pending branches.");
    });

    // Heading controls
    html.find(".dg-heading-btn").on("click", ev => {
      this._curHeading = parseInt(ev.currentTarget.dataset.heading);
      this._drawCanvas();
      this._updatePositionDisplay();
    });

    // Position set
    html.find("#dg-set-pos").on("click", () => {
      const x = parseInt(html.find("#dg-pos-x").val()) || 0;
      const y = parseInt(html.find("#dg-pos-y").val()) || 0;
      this._curX = Math.round(x / DG_GRID_FT);
      this._curY = Math.round(y / DG_GRID_FT);
      this._drawCanvas();
    });

    // Panel splitters
    this._initSplitters(html);
  }

  _initSplitters(html) {
    const layout = html[0].closest(".dg-layout") || html[0];
    if (!layout || !layout.classList.contains("dg-layout")) return;
    const sidebar = layout.querySelector(".dg-sidebar");
    const logPanel = layout.querySelector(".dg-log-panel");
    const splitters = layout.querySelectorAll(".dg-splitter");
    const self = this;

    splitters.forEach(splitter => {
      const target = splitter.dataset.target;
      let startX, startW, doc;

      const onMove = (e) => {
        e.preventDefault();
        const dx = e.clientX - startX;
        if (target === "sidebar") {
          sidebar.style.width = Math.max(140, startW + dx) + "px";
        } else if (target === "log") {
          logPanel.style.width = Math.max(140, startW - dx) + "px";
        }
        self._resizeCanvas();
        self._drawCanvas();
      };

      const onUp = () => {
        splitter.classList.remove("dragging");
        doc.removeEventListener("mousemove", onMove);
        doc.removeEventListener("mouseup", onUp);
        layout.style.userSelect = "";
      };

      splitter.addEventListener("mousedown", (e) => {
        e.preventDefault();
        startX = e.clientX;
        if (target === "sidebar") startW = sidebar.offsetWidth;
        else if (target === "log") startW = logPanel.offsetWidth;
        splitter.classList.add("dragging");
        layout.style.userSelect = "none";
        doc = splitter.ownerDocument;
        doc.addEventListener("mousemove", onMove);
        doc.addEventListener("mouseup", onUp);
      });
    });
  }

  close(options) {
    if (this._keyHandler) { window.removeEventListener("keydown", this._keyHandler); this._keyHandler = null; }
    if (this._resizeObserver) { this._resizeObserver.disconnect(); this._resizeObserver = null; }
    return super.close(options);
  }

  // ================================================================
  //  MODE / INPUT
  // ================================================================

  _setMode(mode) {
    this._mode = mode;
    if (mode === "select") {
      this._ghost    = null;
      this._pickItem = null;
      this._html?.find(".dg-palette-item").removeClass("active");
    }
    this._html?.find("#dg-mode-select").toggleClass("dmg-mode-active", mode === "select");
    this._html?.find("#dg-mode-place").toggleClass("dmg-mode-active",  mode === "place");
    this._canvas.style.cursor = mode === "place" ? "crosshair" : "default";
    this._drawCanvas();
  }

  _findPaletteItem(name) {
    for (const cat of this._getPaletteCategories()) {
      const found = cat.items.find(i => i.name === name);
      if (found) return found;
    }
    return null;
  }

  _onMouseMove(ev) {
    const { cx, cy } = this._canvasPos(ev);
    if (this._panStart) {
      // Update pan offset directly
      this._panX = this._panStart.panX + (ev.clientX - this._panStart.clientX);
      this._panY = this._panStart.panY + (ev.clientY - this._panStart.clientY);
      this._drawCanvas();
      return;
    }
    if (this._dragging) {
      const p = this._pieces.find(p => p.id === this._dragging.id);
      if (p) {
        const { gx, gy } = this._snapToGrid(cx - this._dragging.offX, cy - this._dragging.offY, p.item);
        p.gx = gx; p.gy = gy;
      }
      this._drawCanvas();
      return;
    }
    if (this._mode === "place" && this._pickItem) {
      const { gx, gy } = this._snapToGrid(cx, cy, this._pickItem);
      this._ghost = { item: this._pickItem, gx, gy };
      this._drawCanvas();
    }
  }

  _onMouseDown(ev) {
    if (ev.button === 2 || ev.button === 1) {
      this._panStart = { clientX: ev.clientX, clientY: ev.clientY,
        panX: this._panX, panY: this._panY };
      ev.preventDefault();
      return;
    }
    if (ev.button !== 0) return;
    ev.preventDefault();
    const { cx, cy } = this._canvasPos(ev);

    // Ctrl+click: set cursor position to clicked grid location
    if (ev.ctrlKey || ev.metaKey) {
      const { wx, wy } = this._cssToWorld(cx, cy);
      this._curX = Math.round(wx);
      this._curY = Math.round(wy);
      this._drawCanvas();
      this._updatePositionDisplay();
      return;
    }

    if (this._mode === "place" && this._pickItem) {
      const { gx, gy } = this._snapToGrid(cx, cy, this._pickItem);
      this._pushUndo();
      this._placePiece(this._pickItem, gx, gy);
      return;
    }

    if (this._mode === "select") {
      const hit = this._pieceAt(cx, cy);
      if (hit) {
        this._selected = hit.id;
        const cell = DG_CELL_PX * this._zoom;
        const gw = Math.max(1, Math.ceil(hit.item.fw / DG_GRID_FT));
        const gh = Math.max(1, Math.ceil(hit.item.fh / DG_GRID_FT));
        // Piece center in CSS px
        const pcx = this._panX + (hit.gx + gw/2) * cell;
        const pcy = this._panY + (hit.gy + gh/2) * cell;
        this._dragging = { id: hit.id, offX: cx - pcx, offY: cy - pcy };
      } else {
        this._selected = null;
      }
      this._drawCanvas();
    }
  }

  _onMouseUp(ev) {
    if (ev.button === 2 || ev.button === 1) { this._panStart = null; return; }
    if (this._dragging) { this._dragging = null; this._drawCanvas(); }
  }

  _onWheel(ev) {
    ev.preventDefault();
    if (ev.ctrlKey || ev.metaKey) {
      const headings = [0, 90, 180, 270];
      const idx = headings.indexOf(this._curHeading);
      const dir = ev.deltaY > 0 ? 1 : -1;
      this._curHeading = headings[(idx + dir + 4) % 4];
      this._drawCanvas();
      this._updatePositionDisplay();
      return;
    }
    const { cx, cy } = this._canvasPos(ev);
    this._zoomAt(ev.deltaY < 0 ? 1.1 : 0.9, cx, cy);
  }

  _onKey(ev) {
    if (!this.rendered) return;
    if (["INPUT","TEXTAREA","SELECT"].includes(document.activeElement?.tagName)) return;
    if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && (ev.key === "z" || ev.key === "Z")) {
      ev.preventDefault(); this._undo(); return;
    }
    if ((ev.ctrlKey || ev.metaKey) && ((ev.key === "y" || ev.key === "Y") || (ev.shiftKey && (ev.key === "z" || ev.key === "Z")))) {
      ev.preventDefault(); this._redo(); return;
    }
    if ((ev.key === "Delete" || ev.key === "Backspace") && this._selected) {
      ev.preventDefault(); this._deleteSelected();
    }
    if (ev.key === "s" || ev.key === "S") { ev.preventDefault(); this._setMode("select"); }
    if ((ev.key === "p" || ev.key === "P") && this._pickItem) { ev.preventDefault(); this._setMode("place"); }
    if (ev.key === "Escape") {
      if (this._mode === "place") this._setMode("select");
      else { this._selected = null; this._drawCanvas(); }
    }
  }

  // Right-click context menu on pieces
  _onContextMenu(ev) {
    ev.preventDefault();
    const { cx, cy } = this._canvasPos(ev);
    const hit = this._pieceAt(cx, cy);

    // Remove any existing context menu
    this._html?.find(".dg-context-menu").remove();

    if (!hit) return;

    // Select the piece
    this._selected = hit.id;
    this._drawCanvas();

    // Only show for rooms/chambers/caves (not doors, passages, etc.)
    const roomTypes = ["room", "chamber", "cave"];
    const isRoom = roomTypes.includes(hit.item.type);

    const items = [];
    if (isRoom) {
      items.push({ label: "Roll Contents",          action: "contents" });
    }
    items.push({ label: "Roll Monster",            action: "monster" });
    items.push({ label: "Roll Monster + Treasure", action: "monster_treasure" });
    items.push({ label: "Roll Treasure",           action: "treasure" });
    items.push({ label: "Roll Trick/Trap",         action: "trap" });

    // Build menu HTML
    const menuHtml = items.map(i =>
      `<div class="dg-ctx-item" data-action="${i.action}">${i.label}</div>`
    ).join("");

    const menu = $(`<div class="dg-context-menu" style="
      position:absolute; left:${ev.offsetX}px; top:${ev.offsetY}px;
      background:#1a1a24; border:1px solid #4a4a5a; border-radius:3px;
      padding:2px 0; z-index:100; font-size:12px; min-width:160px;
      box-shadow:2px 2px 8px rgba(0,0,0,0.5);
    ">${menuHtml}</div>`);

    menu.find(".dg-ctx-item").css({
      padding: "4px 10px", cursor: "pointer", color: "#c8c0b0"
    }).on("mouseenter", function() {
      $(this).css("background", "#2a2a3a");
    }).on("mouseleave", function() {
      $(this).css("background", "transparent");
    }).on("click", async (e) => {
      const action = e.currentTarget.dataset.action;
      menu.remove();

      // Move cursor to piece so log context makes sense
      const gw = Math.max(1, Math.ceil(hit.item.fw / DG_GRID_FT));
      const gh = Math.max(1, Math.ceil(hit.item.fh / DG_GRID_FT));
      this._curX = hit.gx + Math.floor(gw / 2);
      this._curY = hit.gy + Math.floor(gh / 2);

      this._addLog(`<b>— ${hit.label || hit.item.name} —</b>`, "dg-log-roll");

      switch (action) {
        case "contents":
          await this._rollContents();
          break;
        case "monster":
          await this._generateMonster(false);
          break;
        case "monster_treasure":
          await this._generateMonster(true);
          break;
        case "treasure":
          this._rollTreasure(false);
          break;
        case "trap":
          await this._rollTrickTrap();
          break;
      }
    });

    // Append to canvas wrapper (positioned relative)
    this._wrap.style.position = "relative";
    $(this._wrap).append(menu);

    // Close on click-away
    const closeMenu = (e) => {
      if (!menu[0].contains(e.target)) {
        menu.remove();
        document.removeEventListener("mousedown", closeMenu);
      }
    };
    setTimeout(() => document.addEventListener("mousedown", closeMenu), 0);
  }

  // ================================================================
  //  ZOOM / SCROLL
  // ================================================================

  // Zoom centered on a CSS pixel point (e.g. mouse position)
  _zoomAt(factor, cx, cy) {
    const oldZoom = this._zoom;
    this._zoom = Math.max(0.25, Math.min(4, this._zoom * factor));
    if (this._zoom === oldZoom) return;
    // Adjust pan so the world point under (cx, cy) stays fixed
    const ratio = this._zoom / oldZoom;
    this._panX = cx - (cx - this._panX) * ratio;
    this._panY = cy - (cy - this._panY) * ratio;
    this._drawCanvas();
  }

  _adjustZoom(factor) {
    // Zoom centered on viewport center
    const cx = (this._wrap?.clientWidth  || 800) / 2;
    const cy = (this._wrap?.clientHeight || 600) / 2;
    this._zoomAt(factor, cx, cy);
  }

  _resetZoom() {
    this._zoom = 1;
    this._scrollToCenter();
  }

  _scrollToCenter() {
    if (!this._wrap) return;
    const cell = DG_CELL_PX * this._zoom;
    this._panX = this._wrap.clientWidth  / 2 - this._curX * cell;
    this._panY = this._wrap.clientHeight / 2 - this._curY * cell;
    this._drawCanvas();
  }

  // ================================================================
  //  PIECE MANAGEMENT
  // ================================================================

  _placePiece(item, gx, gy, label, content) {
    const id = this._nextId++;
    const p = { item, gx, gy, id, label: label || item.name, content: content || "" };
    this._pieces.push(p);
    this._selected = id;
    this._drawCanvas();
    return p;
  }

  // ---- Collision / bounds (auto-generation) ----
  _boxOf(p) {
    const gw = Math.max(1, Math.ceil(p.item.fw / DG_GRID_FT));
    const gh = Math.max(1, Math.ceil(p.item.fh / DG_GRID_FT));
    return { x1: p.gx, y1: p.gy, x2: p.gx + gw, y2: p.gy + gh };
  }
  // A piece's footprint as polygon corners (grid coords). Boxes → 4 corners; poly pieces → their poly.
  _pieceCorners(p) {
    if (p.item.poly) return p.item.poly.map(pt => [p.gx + pt[0], p.gy + pt[1]]);
    const b = this._boxOf(p);
    return [[b.x1, b.y1], [b.x2, b.y1], [b.x2, b.y2], [b.x1, b.y2]];
  }
  // Separating Axis Theorem for two convex polygons. With the default tolerance,
  // edge-touching counts as NOT overlapping; pass a small negative tol to make
  // touching count (used to find what a wall segment or cap is in contact with).
  _polyOverlap(a, b, tol = 1e-6) {
    const axesOf = (poly, out) => {
      for (let i = 0; i < poly.length; i++) {
        const p1 = poly[i], p2 = poly[(i + 1) % poly.length];
        if (p1[0] === p2[0] && p1[1] === p2[1]) continue;
        out.push([-(p2[1] - p1[1]), p2[0] - p1[0]]);
      }
    };
    const axes = []; axesOf(a, axes); axesOf(b, axes);
    for (const ax of axes) {
      const len = Math.hypot(ax[0], ax[1]) || 1;
      const nx = ax[0] / len, ny = ax[1] / len;
      let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
      for (const p of a) { const d = p[0] * nx + p[1] * ny; if (d < minA) minA = d; if (d > maxA) maxA = d; }
      for (const p of b) { const d = p[0] * nx + p[1] * ny; if (d < minB) minB = d; if (d > maxB) maxB = d; }
      if (maxA <= minB + tol || maxB <= minA + tol) return false; // separated
    }
    return true;
  }
  // Does a candidate polygon overlap any placed piece (doors ignored)?
  _overlapAny(pts, ignore) {
    for (const p of this._pieces) {
      if (p.item.type === "door" || p.item.type === "secret_door") continue;
      if (ignore && ignore.has(p)) continue;
      if (this._polyOverlap(pts, this._pieceCorners(p))) return p;
    }
    return null;
  }
  _overlaps(gx, gy, gw, gh) {
    return this._overlapAny([[gx, gy], [gx + gw, gy], [gx + gw, gy + gh], [gx, gy + gh]]);
  }
  _inBounds(gx, gy, gw, gh) {
    const s = this._sheet;
    if (!s) return true;
    return gx >= s.x1 && gy >= s.y1 && (gx + gw) <= s.x2 && (gy + gh) <= s.y2;
  }
  _inBoundsPts(pts) {
    const s = this._sheet;
    if (!s) return true;
    return pts.every(p => p[0] >= s.x1 && p[1] >= s.y1 && p[0] <= s.x2 && p[1] <= s.y2);
  }
  // ---- Coherent layout: 10' of solid rock between unrelated spaces ----
  get _coherent() { return (this._layout || "coherent") === "coherent"; }
  // Minkowski sum of a convex polygon with a square of half-size d (exact, convex).
  _expandPoly(pts, d) {
    const cand = [];
    for (const [x, y] of pts) for (const [ox, oy] of [[-d, -d], [d, -d], [d, d], [-d, d]]) cand.push([x + ox, y + oy]);
    cand.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lower = [], upper = [];
    for (const p of cand) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); }
    for (let i = cand.length - 1; i >= 0; i--) { const p = cand[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
    lower.pop(); upper.pop();
    return lower.concat(upper);
  }
  // True if the candidate keeps at least one cell (10') from every piece it isn't
  // connecting to. `related` = the pieces it grows from (they may be touched).
  _clearOf(pts, related) {
    if (!this._generating || !this._coherent) return true;
    const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
    const bx1 = Math.min(...xs) - 1, bx2 = Math.max(...xs) + 1, by1 = Math.min(...ys) - 1, by2 = Math.max(...ys) + 1;
    for (const p of this._pieces) {
      if (p.item.type === "door" || p.item.type === "secret_door") continue;
      if (related && related.has(p)) continue;
      if (this._related && this._related.has(p)) continue;
      const c = this._pieceCorners(p);
      const pxs = c.map(q => q[0]), pys = c.map(q => q[1]);
      if (Math.max(...pxs) <= bx1 || Math.min(...pxs) >= bx2 || Math.max(...pys) <= by1 || Math.min(...pys) >= by2) continue;
      if (this._polyOverlap(pts, this._expandPoly(c, 1))) return false;
    }
    return true;
  }

  _fits(gx, gy, gw, gh) {
    return this._inBounds(gx, gy, gw, gh) && !this._overlaps(gx, gy, gw, gh);
  }
  _fitsPoly(pts, ignore) {
    return this._inBoundsPts(pts) && !this._overlapAny(pts, ignore);
  }

  // ================================================================
  //  LATTICE GEOMETRY (v1.19)
  //  Every corner sits on a 10' grid intersection; every edge is horizontal,
  //  vertical or a true 45° line. Pieces join at CAPS (axis-aligned grid segments):
  //  a new piece stands on the cap it is launched from. Diagonals are parallelograms
  //  with a cap at each end; a "bend" triangle turns a diagonal's end cap onto the
  //  other axis, a "junction" triangle gives its side wall a cap to leave by.
  // ================================================================
  _cells(ft) { return Math.max(1, Math.ceil(ft / DG_GRID_FT)); }

  _hv(h) {
    const n = ((h % 360) + 360) % 360;
    return ({ 0: { x: 0, y: -1 }, 45: { x: 1, y: -1 }, 90: { x: 1, y: 0 }, 135: { x: 1, y: 1 },
      180: { x: 0, y: 1 }, 225: { x: -1, y: 1 }, 270: { x: -1, y: 0 }, 315: { x: -1, y: -1 } })[n] || { x: 0, y: 1 };
  }

  _hdg(x, y) {
    if (x === 0) return y < 0 ? 0 : 180;
    if (y === 0) return x > 0 ? 90 : 270;
    return this._diagFromComponents(x, y);
  }

  // Launch group: pieces laid from the same check point may overlap each other.
  _lgKey(x = this._curX, y = this._curY) { return `${this._currentLevel}:${Math.round(x * 2) / 2},${Math.round(y * 2) / 2}`; }

  _mkCap(x1, y1, x2, y2, n) {
    return { x1, y1, x2, y2, cx: (x1 + x2) / 2, cy: (y1 + y2) / 2, axis: Math.abs(y1 - y2) < 1e-9 ? "h" : "v", n };
  }

  // Start of an n-cell span centred on c, on whole cells, kept inside [lo, hi] if it can be.
  _snapStart(c, n, lo = -Infinity, hi = Infinity) {
    const EPS = 1e-6, v = c - n / 2;
    if (Math.abs(v - Math.round(v)) < EPS) return Math.round(v);
    const f = Math.floor(v), g = Math.ceil(v);
    if (f >= lo - EPS && f + n <= hi + EPS) return f;
    if (g >= lo - EPS && g + n <= hi + EPS) return g;
    return f;
  }

  // The diagonal passage that ends at this point (preferring one travelling `h`).
  _diagEndAt(x, y, h = this._curHeading) {
    const EPS = 1e-6;
    let any = null;
    for (const p of this._pieces) {
      const d = p.item.diagData;
      if (!d || Math.abs(d.ex - x) > EPS || Math.abs(d.ey - y) > EPS) continue;
      if (this._diagHeading(d) === h) return p;
      any ||= p;
    }
    return any;
  }

  _diagHeading(d) { return d.h ?? this._diagFromComponents(Math.sign(d.ex - d.sx), Math.sign(d.ey - d.sy)); }

  // The far end of a diagonal passage, as a cap with its outward (cardinal) normal.
  _farCap(D) {
    const d = D.item.diagData, v = this._hv(this._diagHeading(d));
    return d.far === "v" ? this._mkCap(d.ex, d.ey - d.hw, d.ex, d.ey + d.hw, v.x > 0 ? 90 : 270)
                         : this._mkCap(d.ex - d.hw, d.ey, d.ex + d.hw, d.ey, v.y < 0 ? 0 : 180);
  }

  // Bend: the triangle beyond a diagonal's end cap whose other leg is a cap on the other axis.
  _elbowGeom(D) {
    const d = D.item.diagData, v = this._hv(this._diagHeading(d)), k = d.hw * 2;
    if (d.far === "v") {
      const X = d.ex, Y0 = d.ey - d.hw, Y1 = d.ey + d.hw, Yc = v.y < 0 ? Y0 : Y1;
      return { tri: [[X, Y0], [X, Y1], [X + v.x * k, Yc]], old: [X, Y0, X, Y1], cap: this._mkCap(X, Yc, X + v.x * k, Yc, v.y < 0 ? 0 : 180) };
    }
    const Y = d.ey, X0 = d.ex - d.hw, X1 = d.ex + d.hw, Xc = v.x > 0 ? X1 : X0;
    return { tri: [[X0, Y], [X1, Y], [Xc, Y + v.y * k]], old: [X0, Y, X1, Y], cap: this._mkCap(Xc, Y, Xc, Y + v.y * k, v.x > 0 ? 90 : 270) };
  }

  // Junction: right triangle on a diagonal's side wall at its end; returns the leg (a cap)
  // to leave by for a piece heading nv (forceForward: the leg nearer the end, for side doors).
  _alcove(D, left, s, nv, lg, forceForward = false) {
    const d = D.item.diagData, v = this._hv(this._diagHeading(d));
    if (s > Math.abs(d.ex - d.sx)) return null;          // the passage is too short to carry it
    const sv = left ? { x: v.y, y: -v.x } : { x: -v.y, y: v.x };
    const fc = this._farCap(D);
    const e1 = [fc.x1, fc.y1], e2 = [fc.x2, fc.y2];
    const B = (e1[0] * sv.x + e1[1] * sv.y) > (e2[0] * sv.x + e2[1] * sv.y) ? e1 : e2;
    const A = [B[0] - s * v.x, B[1] - s * v.y];
    let C = [A[0], B[1]];
    if ((C[0] - A[0]) * sv.x + (C[1] - A[1]) * sv.y <= 0) C = [B[0], A[1]];
    const fwd  = this._mkCap(C[0], C[1], B[0], B[1], this._hdg(Math.sign(C[0] - A[0]), Math.sign(C[1] - A[1])));
    const rear = this._mkCap(A[0], A[1], C[0], C[1], this._hdg(Math.sign(C[0] - B[0]), Math.sign(C[1] - B[1])));
    const dot = (c) => { const m = this._hv(c.n); return nv.x * m.x + nv.y * m.y; };
    const leg = forceForward ? fwd : (dot(fwd) > 0 ? fwd : (dot(rear) > 0 ? rear : null));
    if (!leg) return null;
    if (!this._placeConnector([A, C, B], [[A[0], A[1], B[0], B[1]], [leg.x1, leg.y1, leg.x2, leg.y2]], "Passage (junction)", lg)) return null;
    return leg;
  }

  // Bend/junction triangles. `caps` are its open edges (absolute); the rest is wall.
  _placeConnector(tri, caps, label, lg) {
    const xs = tri.map(q => q[0]), ys = tri.map(q => q[1]);
    const minX = Math.min(...xs), minY = Math.min(...ys);
    const poly = tri.map(q => [q[0] - minX, q[1] - minY]);
    const rel = caps.map(c => [c[0] - minX, c[1] - minY, c[2] - minX, c[3] - minY, null]);
    const key = JSON.stringify(poly);
    const same = this._pieces.find(p => p.item.conn && p.gx === minX && p.gy === minY && JSON.stringify(p.item.poly) === key);
    if (same) {
      const have = new Set(same.item.caps.map(c => c.slice(0, 4).join()));
      for (const c of rel) if (!have.has(c.slice(0, 4).join())) same.item.caps.push(c);
      return same;
    }
    if (!this._canPlace(tri, null, lg)) return null;
    const item = { name: "Passage", fw: (Math.max(...xs) - minX) * DG_GRID_FT, fh: (Math.max(...ys) - minY) * DG_GRID_FT,
      shape: "poly", color: DMG_DUNGEON.COLORS.passage, type: "passage", conn: true, poly, caps: rel };
    const p = this._placePiece(item, minX, minY, label, "");
    p.lg = lg;
    return p;
  }

  // Pieces in contact with a polygon or segment (edge- or corner-touching counts).
  _touching(poly) {
    const set = new Set();
    for (const p of this._pieces) {
      if (p.item.type === "door" || p.item.type === "secret_door") continue;
      if (this._polyOverlap(poly, this._pieceCorners(p), -1e-6)) set.add(p);
    }
    return set;
  }

  // Coherent layout: what a piece launched from capPoly may lie against — what the cap
  // touches, pieces from the same check point, and (run) the passage that led to a room.
  _relatedTo(capPoly, lg, run = false) {
    // a cap counts by its length, not its end points (which may brush a neighbour's corner)
    if (capPoly.length === 2) {
      const [a, b] = capPoly, t = 0.25 / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
      capPoly = [[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], [b[0] + (a[0] - b[0]) * t, b[1] + (a[1] - b[1]) * t]];
    }
    const rel = this._touching(capPoly);
    // a bend or junction triangle stands for the diagonal it is built on
    for (const p of [...rel]) if (p.item.conn) for (const q of this._touching(this._pieceCorners(p))) rel.add(q);
    for (const p of (run ? [...rel] : [])) {
      if (!/^(passage|stairs|trap)$/.test(p.item.type)) continue;
      for (const q of this._touching(this._pieceCorners(p))) if (/^(passage|stairs|trap)$/.test(q.item.type)) rel.add(q);
    }
    if (lg) for (const p of this._pieces) if (p.lg === lg) rel.add(p);
    if (this._related) for (const p of this._related) rel.add(p);
    return rel;
  }

  // On the sheet, overlapping nothing (same-check-point passages excepted), 10' clear (Coherent).
  _canPlace(poly, capPoly, lg) {
    if (!this._inBoundsPts(poly)) return false;
    for (const p of this._pieces) {
      if (p.item.type === "door" || p.item.type === "secret_door") continue;
      if (lg && p.lg === lg && p.item.type === "passage") continue;
      if (this._polyOverlap(poly, this._pieceCorners(p))) return false;
    }
    return this._clearOf(poly, this._relatedTo(capPoly || poly, lg));
  }

  // The cap a passage heading hdeg leaves the cursor by: a diagonal's end cap or the bend
  // beyond it; otherwise a cap centred on the cursor (capAxis names the wall for a diagonal).
  _launchCap(hdeg, capAxis, lg) {
    const x = this._curX, y = this._curY, v = this._hv(hdeg);
    const dot = (n) => { const m = this._hv(n); return v.x * m.x + v.y * m.y; };
    const D = capAxis ? null : this._diagEndAt(x, y, hdeg);
    if (D) {
      const fc = this._farCap(D);
      if (dot(fc.n) > 0) return fc;
      const g = this._elbowGeom(D);
      if (dot(g.cap.n) <= 0) return null;                // doubling back: no cap faces that way
      if (!this._placeConnector(g.tri, [g.old, [g.cap.x1, g.cap.y1, g.cap.x2, g.cap.y2]], "Passage (bend)", lg)) return null;
      return g.cap;
    }
    const k = this._cells(this._passageWidth), EPS = 1e-6;
    // a half-cell remainder leans toward the piece being left
    const lean = (c, horiz) => {
      const s = c - k / 2;
      if (Math.abs(s - Math.round(s)) < EPS) return Math.round(s);
      for (const o of this._piecesAt(x, y)) {
        const b = this._boxOf(o), mid = horiz ? (b.x1 + b.x2) / 2 : (b.y1 + b.y2) / 2;
        if (Math.abs(mid - c) > EPS) return mid > c ? Math.ceil(s) : Math.floor(s);
      }
      return Math.floor(s);
    };
    if (!this._isDiagonal(hdeg)) {
      if (hdeg % 180 === 0) { const y0 = Math.round(y), a = lean(x, true); return this._mkCap(a, y0, a + k, y0, hdeg); }
      const x0 = Math.round(x), a = lean(y, false);
      return this._mkCap(x0, a, x0, a + k, hdeg);
    }
    const axis = capAxis || this._capFromOrigin(x, y, this._piecesAt(x, y)) || "v";
    if (axis === "v") { const x0 = Math.round(x), a = lean(y, false); return this._mkCap(x0, a, x0, a + k, v.x > 0 ? 90 : 270); }
    const y0 = Math.round(y), a = lean(x, true);
    return this._mkCap(a, y0, a + k, y0, v.y < 0 ? 0 : 180);
  }

  // Rectangle of wc × len cells standing on a cap, extending along its normal.
  _rectFromCap(cap, wc, len) {
    if (cap.n === 0 || cap.n === 180) {
      const gx = this._snapStart(cap.cx, wc, Math.min(cap.x1, cap.x2), Math.max(cap.x1, cap.x2));
      return { gx, gy: cap.n === 0 ? Math.round(cap.cy) - len : Math.round(cap.cy), gw: wc, gh: len };
    }
    const gy = this._snapStart(cap.cy, wc, Math.min(cap.y1, cap.y2), Math.max(cap.y1, cap.y2));
    return { gx: cap.n === 270 ? Math.round(cap.cx) - len : Math.round(cap.cx), gy, gw: len, gh: wc };
  }

  // Straight passage standing on a cap; shortened in 10' steps until it fits.
  _straightFromCap(cap, lengthFt, label, lg) {
    const w = this._passageWidth, wc = this._cells(w);
    const capPoly = [[cap.x1, cap.y1], [cap.x2, cap.y2]];
    for (let len = Math.max(1, Math.round(lengthFt / DG_GRID_FT)); len >= 1; len--) {
      const r = this._rectFromCap(cap, wc, len);
      const poly = [[r.gx, r.gy], [r.gx + r.gw, r.gy], [r.gx + r.gw, r.gy + r.gh], [r.gx, r.gy + r.gh]];
      if (!this._canPlace(poly, capPoly, lg)) continue;
      const item = { name: `Passage ${w}'`, fw: r.gw * DG_GRID_FT, fh: r.gh * DG_GRID_FT, shape: "rect", color: DMG_DUNGEON.COLORS.passage, type: "passage", th: cap.n };
      const p = this._placePiece(item, r.gx, r.gy, label || `${w}' Corridor (${len * DG_GRID_FT}')`, "");
      p.lg = lg;
      this._curHeading = cap.n;
      if (cap.n === 0)        { this._curX = r.gx + r.gw / 2; this._curY = r.gy; }
      else if (cap.n === 180) { this._curX = r.gx + r.gw / 2; this._curY = r.gy + r.gh; }
      else if (cap.n === 90)  { this._curX = r.gx + r.gw;     this._curY = r.gy + r.gh / 2; }
      else                    { this._curX = r.gx;            this._curY = r.gy + r.gh / 2; }
      this._updatePositionDisplay();
      return true;
    }
    return false;
  }

  // Diagonal passage standing on a cap: a parallelogram whose near and far ends are
  // both on the cap's axis. Shortened a step at a time until it fits.
  _diagFromCap(cap, hdeg, lengthFt, label, lg) {
    const k = this._cells(this._passageWidth), hw = k / 2, v = this._hv(hdeg);
    let sx, sy;
    if (cap.axis === "v") { sx = Math.round(cap.cx); sy = this._snapStart(cap.cy, k, Math.min(cap.y1, cap.y2), Math.max(cap.y1, cap.y2)) + hw; }
    else                  { sy = Math.round(cap.cy); sx = this._snapStart(cap.cx, k, Math.min(cap.x1, cap.x2), Math.max(cap.x1, cap.x2)) + hw; }
    const capPoly = [[cap.x1, cap.y1], [cap.x2, cap.y2]];
    for (let L = this._diagSteps(lengthFt); L >= 1; L--) {
      const ex = sx + v.x * L, ey = sy + v.y * L;
      const poly = this._diagPoly(sx, sy, ex, ey, cap.axis, cap.axis, hw);
      if (!this._canPlace(poly, capPoly, lg)) continue;
      this._curHeading = hdeg;
      return this._commitDiagonal(poly, label, ex, ey, cap.axis, { sx, sy, ex, ey, near: cap.axis, far: cap.axis, hw, h: hdeg }, lg);
    }
    return false;
  }

  // Distance from the cursor (on the end of a passage heading f) to that passage's
  // side wall in direction sv, read off the piece actually drawn there.
  _sideOffset(P, f, sv, originW) {
    const EPS = 1e-6;
    let best = null;
    for (const p of this._pieces) {
      if (p.item.poly || !/^(passage|stairs|trap)$/.test(p.item.type)) continue;
      const b = this._boxOf(p);
      const onFar = f.x > 0 ? Math.abs(P.x - b.x2) < EPS : f.x < 0 ? Math.abs(P.x - b.x1) < EPS
                  : f.y > 0 ? Math.abs(P.y - b.y2) < EPS : Math.abs(P.y - b.y1) < EPS;
      if (!onFar) continue;
      if (f.x ? (P.y < b.y1 - EPS || P.y > b.y2 + EPS) : (P.x < b.x1 - EPS || P.x > b.x2 + EPS)) continue;
      const off = sv.x > 0 ? b.x2 - P.x : sv.x < 0 ? P.x - b.x1 : sv.y > 0 ? b.y2 - P.y : P.y - b.y1;
      if (off > EPS && (best == null || off > best)) best = off;
    }
    return best ?? this._cells(originW ?? this._passageWidth) / 2;
  }

  // Lay a passage leaving the cursor at a relative angle (turn, junction arm, beyond a door).
  // atEnd: leave by the END of the present passage (turns; 45° arms of a Y or X); otherwise
  // through its SIDE wall just short of the end. originW: width of the passage being left.
  _layArm(rel, lengthFt, label, atEnd = true, originW = null) {
    rel = ((rel + 180) % 360 + 360) % 360 - 180;
    const H = this._curHeading, P = { x: this._curX, y: this._curY };
    const newH = ((H + rel) % 360 + 360) % 360;
    if (!this._autoPlace) { this._curHeading = newH; return true; }
    if (rel === 0) return this._placeCorridorSegment(lengthFt, label);
    const f = this._hv(H), nv = this._hv(newH), a = Math.abs(rel), left = rel < 0;
    const lg = this._lgKey(), n0 = this._pieces.length, id0 = this._nextId;
    const w2 = this._cells(this._passageWidth);
    const fail = () => { this._pieces.length = n0; this._nextId = id0; this._curX = P.x; this._curY = P.y; this._curHeading = H; return false; };
    let cap = null;
    if (!this._isDiagonal(H)) {
      if (a === 180) return fail();
      const sv = left ? { x: f.y, y: -f.x } : { x: -f.y, y: f.x };
      const off = this._sideOffset(P, f, sv, originW);
      const wx = Math.round(P.x + sv.x * off), wy = Math.round(P.y + sv.y * off);
      if (atEnd && a === 45) {
        // on the END of the passage: an arm narrower than the end keeps to its own side
        // (a Y's arms spread from the corners instead of crossing)
        // (beyond a door it starts on the doorway)
        const across = off + this._sideOffset(P, f, { x: -sv.x, y: -sv.y }, originW);
        const ds = this._doorSegAtCursor(), door = ds && this._doorAt(ds) ? ds : null;
        if (!door && w2 < across - 1e-6) cap = this._mkCap(wx - sv.x * w2, wy - sv.y * w2, wx, wy, H);
        else if (f.x) { const s0 = this._snapStart(door ? (door.y1 + door.y2) / 2 : P.y, w2), x0 = Math.round(P.x); cap = this._mkCap(x0, s0, x0, s0 + w2, H); }
        else          { const s0 = this._snapStart(door ? (door.x1 + door.x2) / 2 : P.x, w2), y0 = Math.round(P.y); cap = this._mkCap(s0, y0, s0 + w2, y0, H); }
      } else cap = this._mkCap(wx - f.x * w2, wy - f.y * w2, wx, wy, this._hdg(sv.x, sv.y));
    } else {
      const D = this._diagEndAt(P.x, P.y, H);
      if (!D || (atEnd && a <= 90)) {
        this._curHeading = newH;
        return this._placeCorridorSegment(lengthFt, label) || fail();
      }
      if (a === 180) return fail();
      cap = this._alcove(D, left, w2, nv, lg);
      if (!cap) return fail();
    }
    const ok = this._isDiagonal(newH) ? this._diagFromCap(cap, newH, lengthFt, label, lg)
                                      : this._straightFromCap(cap, lengthFt, label, lg);
    return ok || fail();
  }

  // Cursor to a door in the side wall (last 10' before the check point), facing through it.
  // On a diagonal a 10' junction triangle carries the door on a grid line.
  _toSideDoor(left, corridorW) {
    const H = this._curHeading, P = { x: this._curX, y: this._curY }, f = this._hv(H);
    if (!this._isDiagonal(H)) {
      const sv = left ? { x: f.y, y: -f.x } : { x: -f.y, y: f.x };
      const off = this._autoPlace ? this._sideOffset(P, f, sv, corridorW) : this._cells(corridorW) / 2;
      this._curX = P.x + sv.x * off - f.x * 0.5; this._curY = P.y + sv.y * off - f.y * 0.5;
      this._curHeading = this._hdg(sv.x, sv.y);
      return true;
    }
    if (!this._autoPlace) { this._curHeading = ((H + (left ? -90 : 90)) % 360 + 360) % 360; return true; }
    const D = this._diagEndAt(P.x, P.y, H);
    if (!D) return false;
    const leg = this._alcove(D, left, 1, null, this._lgKey(), true);
    if (!leg) return false;
    this._curX = leg.cx; this._curY = leg.cy; this._curHeading = leg.n;
    return true;
  }

  // The 10' doorway at the cursor: the cell a 10' passage laid from here would start on.
  _doorSegAtCursor() {
    let h = this._curHeading;
    const w = this._passageWidth;
    let cap = null;
    if (this._isDiagonal(h)) {
      const D = this._diagEndAt(this._curX, this._curY, h);
      if (!D) return null;
      const fc = this._farCap(D);
      this._passageWidth = DG_GRID_FT;
      const r = this._rectFromCap(fc, 1, 1);
      this._passageWidth = w;
      return fc.axis === "h" ? { x1: r.gx, y1: fc.y1, x2: r.gx + 1, y2: fc.y1, n: fc.n } : { x1: fc.x1, y1: r.gy, x2: fc.x1, y2: r.gy + 1, n: fc.n };
    }
    this._passageWidth = DG_GRID_FT;
    cap = this._launchCap(h, "square", null);
    this._passageWidth = w;
    return { x1: cap.x1, y1: cap.y1, x2: cap.x2, y2: cap.y2, n: h };
  }
  // Door piece: a 10' cell on the far side (for picking/dragging) carrying its exact wall segment.
  _doorPiece(seg, name, type, color, label) {
    const gx = seg.n === 270 ? seg.x1 - 1 : Math.min(seg.x1, seg.x2);
    const gy = seg.n === 0 ? seg.y1 - 1 : Math.min(seg.y1, seg.y2);
    const item = { name, fw: 5, fh: 5, shape: "rect", color, type, doorSeg: [[seg.x1 - gx, seg.y1 - gy], [seg.x2 - gx, seg.y2 - gy]] };
    return this._placePiece(item, gx, gy, label, "");
  }

  _doorAt(seg) {
    const EPS = 1e-6;
    return this._pieces.find(p => {
      const s = p.item.doorSeg;
      if (!s) return false;
      const a = [p.gx + s[0][0], p.gy + s[0][1], p.gx + s[1][0], p.gy + s[1][1]];
      const same = (q) => Math.abs(a[0] - q[0]) < EPS && Math.abs(a[1] - q[1]) < EPS && Math.abs(a[2] - q[2]) < EPS && Math.abs(a[3] - q[3]) < EPS;
      return same([seg.x1, seg.y1, seg.x2, seg.y2]) || same([seg.x2, seg.y2, seg.x1, seg.y1]);
    }) || null;
  }

  // Place a rectangular piece at the cursor, standing on the cap there. At the end of a
  // diagonal it stands on that end cap and the crawl carries on square to it.
  // opts.slide shifts it along the cap (room repositioning).
  _placePieceAtCursor(item, label, content, opts = {}) {
    const gw = Math.max(1, Math.ceil(item.fw / DG_GRID_FT));
    const gh = Math.max(1, Math.ceil(item.fh / DG_GRID_FT));
    const EPS = 1e-6, cx = this._curX, cy = this._curY, slide = opts.slide || 0;
    let h = this._curHeading, turned = null, capPoly = null;
    if (this._isDiagonal(h)) {
      const D = this._diagEndAt(cx, cy, h);
      if (D) { const fc = this._farCap(D); h = turned = fc.n; capPoly = [[fc.x1, fc.y1], [fc.x2, fc.y2]]; }
    }
    const origin = [...this._piecesAt(cx, cy)];
    let gx, gy;
    if (this._isDiagonal(h)) {
      // No passage ends here (manual use): anchor the nearest corner at the cursor.
      const { ax: dx, ay: dy } = this._diagComponents(h);
      gx = Math.round(dx > 0 ? cx : cx - gw);
      gy = Math.round(dy > 0 ? cy : cy - gh);
    } else {
      // When centring leaves a half cell (a 10' passage into a 20' room), lean toward
      // the piece being left.
      const leanFor = (axis, c) => {
        for (const o of origin) {
          const b = this._boxOf(o), mid = axis === "x" ? (b.x1 + b.x2) / 2 : (b.y1 + b.y2) / 2;
          if (Math.abs(mid - c) > EPS) return mid > c ? 1 : -1;
        }
        return -1;
      };
      const snapCross = (v, axis, c) => Math.abs(v - Math.round(v)) < EPS ? Math.round(v) : (leanFor(axis, c) > 0 ? Math.ceil(v) : Math.floor(v));
      if (h === 0)        { gx = snapCross(cx - gw / 2, "x", cx) + slide; gy = Math.round(cy) - gh; }
      else if (h === 180) { gx = snapCross(cx - gw / 2, "x", cx) + slide; gy = Math.round(cy); }
      else if (h === 90)  { gy = snapCross(cy - gh / 2, "y", cy) + slide; gx = Math.round(cx); }
      else                { gy = snapCross(cy - gh / 2, "y", cy) + slide; gx = Math.round(cx) - gw; }
      if (!capPoly) {
        const c = this._launchCap(h, "square", null);   // the plain cap across the heading
        capPoly = [[c.x1, c.y1], [c.x2, c.y2]];
      }
      // a door standing at the cursor must open into the piece
      const ds = opts.noAdvance ? null : this._doorSegAtCursor();
      if (ds && this._doorAt(ds)) {
        if (h % 180 === 0) { if (gx > ds.x1) gx = ds.x1; if (gx + gw < ds.x2) gx = ds.x2 - gw; }
        else               { if (gy > ds.y1) gy = ds.y1; if (gy + gh < ds.y2) gy = ds.y2 - gh; }
      }
    }

    // Auto-generation passes { check:true }: refuse to draw over existing map or off-sheet
    // (and, in the Coherent layout, too close to unrelated spaces).
    if (opts.check) {
      if (!this._fits(gx, gy, gw, gh)) return null;
      const rect = [[gx, gy], [gx + gw, gy], [gx + gw, gy + gh], [gx, gy + gh]];
      const related = this._relatedTo(capPoly || rect, null, /^(room|chamber|cave)$/.test(item.type));
      for (const o of origin) related.add(o);
      for (const o of (opts.related || [])) related.add(o);
      if (!this._clearOf(rect, related)) return null;
    }

    // Passages and passage features remember which way they run (their two ends are
    // the open edges when walls are derived).
    // Rooms remember the opening they were entered by (the end of the passage that
    // led to them).
    if (/^(passage|stairs|trap)$/.test(item.type) && !this._isDiagonal(h) && !opts.noAdvance) item = { ...item, th: h };
    else if (capPoly && !opts.noAdvance && /^(room|chamber|cave)$/.test(item.type))
      item = { ...item, entry: [capPoly[0][0] - gx, capPoly[0][1] - gy, capPoly[1][0] - gx, capPoly[1][1] - gy] };
    const p = this._placePiece(item, gx, gy, label, content);
    if (!opts.noAdvance) {
      // The cursor follows the SNAPPED piece: centred across it, at its far edge.
      if (turned != null) this._curHeading = turned;
      if (h === 0)        { this._curX = gx + gw / 2; this._curY = gy; }
      else if (h === 180) { this._curX = gx + gw / 2; this._curY = gy + gh; }
      else if (h === 90)  { this._curX = gx + gw;     this._curY = gy + gh / 2; }
      else if (h === 270) { this._curX = gx;          this._curY = gy + gh / 2; }
      else {
        const { ax: dx, ay: dy } = this._diagComponents(h);
        this._curX = dx > 0 ? gx + gw : gx; this._curY = dy > 0 ? gy + gh : gy;
      }
    }

    this._drawCanvas();
    this._updatePositionDisplay();
    return p;
  }

  // ---- Amendment support: snapshot / roll back the current level's generation state ----
  _mark() {
    return { lvl: this._currentLevel, n: this._pieces.length, nextId: this._nextId, frontier: [...this._frontier],
      sealed: [...(this._lv.sealed || [])], x: this._curX, y: this._curY, h: this._curHeading, w: this._passageWidth, exhausted: this._exhausted, pending: this._pendingBeyond };
  }
  _rollback(m) {
    if (this._currentLevel !== m.lvl) this._currentLevel = m.lvl;
    this._pieces.length = m.n; this._nextId = m.nextId;
    this._frontier = [...m.frontier]; this._lv.sealed = [...m.sealed];
    this._curX = m.x; this._curY = m.y; this._curHeading = m.h; this._passageWidth = m.w; this._exhausted = m.exhausted; this._pendingBeyond = m.pending;
  }
  get _amendCap() { return Math.max(0, Math.min(20, this._amendCapSetting ?? 5)); }

  _deleteSelected() {
    if (!this._selected) return;
    this._pushUndo();
    this._pieces = this._pieces.filter(p => p.id !== this._selected);
    this._selected = null;
    this._drawCanvas();
  }

  // Move cursor to the center of the selected piece and center view on it
  _goToSelected() {
    if (!this._selected) return;
    const p = this._pieces.find(p => p.id === this._selected);
    if (!p) return;
    const gw = Math.max(1, Math.ceil(p.item.fw / DG_GRID_FT));
    const gh = Math.max(1, Math.ceil(p.item.fh / DG_GRID_FT));
    // Place cursor at the far edge of the piece in the current heading direction
    // so the user can continue generating from that exit
    if (this._curHeading === 0)        { this._curX = p.gx + gw / 2; this._curY = p.gy; }
    else if (this._curHeading === 90)  { this._curX = p.gx + gw; this._curY = p.gy + gh / 2; }
    else if (this._curHeading === 180) { this._curX = p.gx + gw / 2; this._curY = p.gy + gh; }
    else                               { this._curX = p.gx; this._curY = p.gy + gh / 2; }
    this._scrollToCenter();
    this._updatePositionDisplay();
    this._addLog(`<b>Cursor moved</b> to ${p.label || p.item.name} (${this._curX * DG_GRID_FT}', ${this._curY * DG_GRID_FT}')`, "dg-log-roll");
  }

  // Calculate door marker position on a room edge
  // "opposite/left/right/same" are relative to the entry heading
  // heading 0=N (entered from south), 90=E (entered from west), etc.
  _getExitPosition(rgx, rgy, gw, gh, wall) {
    // Map wall names to absolute sides based on entry heading
    // Entry heading = the direction the party was traveling when they entered
    // So heading=180 (south) means they entered from the north wall
    const h = this._curHeading;
    let side; // "north", "south", "east", "west"

    // "opposite" = the wall across from entry, "same" = entry wall
    // "left"/"right" relative to facing direction.
    // Traveling north (h=0) the party entered through the SOUTH wall, so
    // same=south and opposite=north (these were previously inverted).
    const wallMap = {
      0:   { opposite:"north", same:"south", left:"west",  right:"east" },
      90:  { opposite:"east",  same:"west",  left:"north", right:"south" },
      180: { opposite:"south", same:"north", left:"east",  right:"west" },
      270: { opposite:"west",  same:"east",  left:"south", right:"north" }
    };
    const map = wallMap[h] || wallMap[180];
    side = map[wall] || "opposite";

    // Place door marker at midpoint of the wall edge.
    // Door is 1 grid cell (half-cell on each side of center).
    // cx/cy = centerline point ON the wall (used as the start of exit passages);
    // outHeading = outward normal of that wall.
    switch (side) {
      // Door markers snap to whole cells (floor of the midpoint) so they never
      // straddle gridlines on even-length walls.
      case "north": return { side, outHeading: 0,   cx: rgx + gw / 2, cy: rgy,           gx: rgx + Math.floor((gw - 1) / 2), gy: rgy - 1 };
      case "south": return { side, outHeading: 180, cx: rgx + gw / 2, cy: rgy + gh,      gx: rgx + Math.floor((gw - 1) / 2), gy: rgy + gh };
      case "east":  return { side, outHeading: 90,  cx: rgx + gw,     cy: rgy + gh / 2,  gx: rgx + gw,           gy: rgy + Math.floor((gh - 1) / 2) };
      case "west":  return { side, outHeading: 270, cx: rgx,          cy: rgy + gh / 2,  gx: rgx - 1,            gy: rgy + Math.floor((gh - 1) / 2) };
    }
    return null;
  }

  _clearAll() {
    this._pushUndo();
    this._levels = {};
    this._currentLevel = 1;
    this._initLevel(1);
    this._selected = null;
    this._updateLog();
    this._updatePositionDisplay();
    this._updateLevelDisplay();
    this._scrollToCenter();
  }

  // Switch to a different dungeon level
  _switchLevel(targetLevel) {
    if (targetLevel === this._currentLevel) return;
    // Ensure target level exists
    this._initLevel(targetLevel);
    this._currentLevel = targetLevel;
    this._selected = null;
    this._dragging = null;
    this._ghost = null;
    this._resizeCanvas();
    this._drawCanvas();
    this._updateLog();
    this._updatePositionDisplay();
    this._updateLevelDisplay();
    this._addLog(`<b>— Switched to Level ${targetLevel} —</b>`, "dg-log-roll");
  }

  // Navigate to a level via stairs, placing a linked stair marker
  // Navigate to a level via stairs/chute/elevator. `piece` is the feature placed on
  // the source level: an identical linked piece goes in the SAME cells on the target
  // level, and the cursor keeps the source cursor (the feature's exit edge), so the
  // crawl continues from the correct side instead of back across the stairs.
  _goToLevel(targetLevel, piece, heading, desc) {
    const sourceLevel = this._currentLevel;
    const cx = this._curX, cy = this._curY;
    this._initLevel(targetLevel);
    const targetLv = this._levels[targetLevel];
    const src = piece && piece.item ? piece : null;
    const item = src ? { ...src.item } : { name: "Stairs", fw: 10, fh: 10, shape: "rect", color: DMG_DUNGEON.COLORS.stairs, type: "stairs" };
    const gx = src ? src.gx : Math.round(cx), gy = src ? src.gy : Math.round(cy);
    targetLv.pieces.push({ item, gx, gy, id: targetLv.nextId++, label: `${item.name} (to Level ${sourceLevel})`, content: "", linkedLevel: sourceLevel });
    if (src) src.linkedLevel = targetLevel;

    // Generating one level at a time (default): note where this arrives on the level
    // below and keep crawling THIS level. That level is generated later, from its arrivals.
    if (this._generating && !this._followStairs) {
      (targetLv.arrivals ||= []).push({ x: src ? cx : gx, y: src ? cy : gy, heading, from: sourceLevel });
      this._addLog(`  → Leads to Level ${targetLevel} (${desc}); arrival noted there — that level is generated separately.`, "dg-log-detail");
      if (!this._resumeNextBranch()) this._exhausted = true;
      return false;
    }
    targetLv.curX = src ? cx : gx;
    targetLv.curY = src ? cy : gy;
    targetLv.curHeading = heading;

    // Switch to the target level
    this._currentLevel = targetLevel;
    this._selected = null;
    this._dragging = null;
    this._ghost = null;
    this._pendingBeyond = null;
    this._resizeCanvas();
    this._scrollToCenter();
    this._updateLog();
    this._updatePositionDisplay();
    this._updateLevelDisplay();
    this._addLog(`<b>=== Arrived on Level ${targetLevel} (from Level ${sourceLevel}) ===</b>`, "dg-log-roll");
    this._addLog(`Stairs: ${desc}`, "dg-log-detail");
    return true;
  }

  _updateLevelDisplay() {
    const el = this._html?.find("#dg-level-display");
    if (!el) return;
    const levelNums = Object.keys(this._levels).map(Number).sort((a, b) => a - b);
    let html = "";
    for (const num of levelNums) {
      const isCurrent = (num === this._currentLevel);
      const pieceCount = this._levels[num].pieces.length;
      html += `<button class="dg-level-tab ${isCurrent ? "active" : ""}" data-level="${num}" title="Level ${num} (${pieceCount} pieces)">L${num}</button>`;
    }
    el.html(html);
    // Rebind click handlers
    el.find(".dg-level-tab").on("click", ev => {
      const lvl = parseInt(ev.currentTarget.dataset.level);
      if (lvl && lvl !== this._currentLevel) this._switchLevel(lvl);
    });
    // Update the level input too
    this._html?.find("#dg-level").val(this._currentLevel);
  }

  // ================================================================
  //  TABLE ROLLING
  // ================================================================

  _addLog(text, cls) {
    this._log.push({ text, cls: cls || "" });
    this._updateLog();
  }

  _updateLog() {
    const el = this._html?.find("#dg-log-body");
    if (!el) return;
    el.html(this._log.map(e =>
      `<div class="dg-log-entry ${e.cls}">${e.text}</div>`
    ).join(""));
    el[0].scrollTop = el[0].scrollHeight;
  }

  _updatePositionDisplay() {
    this._html?.find("#dg-pos-x").val(this._curX * DG_GRID_FT);
    this._html?.find("#dg-pos-y").val(this._curY * DG_GRID_FT);
    const dirs = { 0:"N", 45:"NE", 90:"E", 135:"SE", 180:"S", 225:"SW", 270:"W", 315:"NW" };
    this._html?.find(".dg-heading-btn").removeClass("active");
    this._html?.find(`.dg-heading-btn[data-heading="${this._curHeading}"]`).addClass("active");
  }

  // TABLE I: Periodic Check
  // DMG: The party is always moving through a corridor. Each periodic check
  // determines what they encounter. After the encounter, the corridor continues
  // for the specified distance before the next check.
  // RAW amendment (Appendix A intro): "if the die result calls for something
  // which goes beyond an edge, amend the result by rolling until you obtain
  // something which will fit with your predetermined limits." Placement-blocked
  // results (continue, turn, chamber) restore the cursor and reroll TABLE I up
  // to 3 times; only then do they seal as a dead end.
  async _rollPeriodic() {
    // A door in a room wall opened onto a room/chamber: roll it now, from the door.
    if (this._pendingBeyond) {
      const t = this._pendingBeyond;
      this._pendingBeyond = null;
      this._addLog(`<b>Beyond the door:</b> ${t}`, "dg-log-roll");
      const placed = await this._rollRoom(this._useCaves ? "cave" : t, { allowAmend: true });
      if (placed === false) {
        // Amend until something fits: the smallest room, then a passage; if there is no
        // space at all behind it, the door isn't there (discretion).
        const m = this._mark();
        if (await this._rollRoom(this._useCaves ? "cave" : "room", { allowAmend: true, forceSize: [10, 10] }) !== false) {
          this._addLog("  Only a 10'×10' room fits beyond the door (amended: \"a smaller one must serve\").", "dg-log-detail");
        } else {
          this._rollback(m);
          this._passageWidth = Math.min(this._passageWidth, 20);
          if (this._placeCorridorSegment(30, `Passage ${this._passageWidth}' (past door)`)) {
            this._addLog("  No room fits beyond the door — a passage runs on instead (amended).", "dg-log-detail");
            return;
          }
          const ds = this._doorSegAtCursor(), door = ds && this._doorAt(ds);
          if (door) this._pieces.splice(this._pieces.indexOf(door), 1);
          this._addLog("  Nothing fits beyond the door — there is no door there after all (amended; discretion).", "dg-log-detail");
        }
      }
      if (!this._resumeNextBranch()) { this._addLog("  No pending branches.", "dg-log-detail"); this._exhausted = true; }
      return;
    }
    const cap = this._amendCap;
    // If no passage could leave this point in any direction (ahead, 45° or 90° either
    // way), no TABLE I result can fit: end the passage here instead of rerolling.
    if (this._autoPlace && ![0, -45, 45, -90, 90].some(rel => this._stubFits(rel))) {
      this._addLog("<b>Periodic Check</b>: every direction is blocked here — the passage ends (sealed).", "dg-log-roll");
      this._sealBlocked();
      return;
    }
    for (let attempt = 0; ; attempt++) {
      const r = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_I);
      this._addLog(`<b>Periodic Check</b> (d20: ${r.roll}): ${r.desc}`, "dg-log-roll");
      const mark = this._mark();
      const fit = await this._applyPeriodic(r, attempt >= cap);
      if (fit !== false) return;
      this._rollback(mark);
      this._addLog(`  Won't fit — amended per DMG ("roll until you obtain something which will fit"), reroll ${attempt + 1} of ${cap}.`, "dg-log-detail");
    }
  }

  // Applies one TABLE I result. Returns false when the result was blocked by the
  // existing map and may still be amended; with final=true it seals instead.
  async _applyPeriodic(r, final) {
    switch (r.result) {
      case "continue":
        // RAW: the passage simply continues straight — same passage, same width.
        // (Width is only re-checked at turns, side passages, and doors.)
        if (this._placeCorridorSegment(60, `${this._passageWidth}' Passage`)) return true;
        if (!final) return false;
        this._sealBlocked();
        return true;
      case "door": {
        if (await this._rollDoor() !== false) return true;
        if (!final) return false;
        this._sealBlocked();
        return true;
      }
      case "side_passage": {
        const sp = this._rollSidePassage();
        if (sp.continues) {
          // 30' of corridor after the side passage before next check
          this._corridorOrBlock(30);
        } else if (!this._resumeNextBranch()) {
          this._addLog("  No pending branches — passage ends.", "dg-log-detail");
        }
        return true;
      }
      case "turn": {
        // The new passage leaves by the end of this one (45°) or through its side wall
        // just short of the end (90°, 135°), so the corner is a clean one.
        const fromW = this._passageWidth;
        const t = this._rollTurn();
        if (this._layArm(t.angle, 30, null, true, fromW)) return true;
        this._passageWidth = fromW;
        if (!final) return false;
        this._sealBlocked();
        return true;
      }
      case "chamber": {
        const placed = await this._rollRoom(this._useCaves ? "cave" : "chamber", { allowAmend: !final });
        if (placed === false) return false;
        // RAW: the crawl continues via the room's rolled exits (TABLE V.C/D/E) —
        // _rollRoom lays a 30' stub out of each exit and queues it, satisfying
        // "check 30' after leaving". A 0-exit room ends this branch.
        if (!this._resumeNextBranch()) {
          this._addLog("  No exits and no pending branches — generation ends here.", "dg-log-detail");
          this._exhausted = true;
        }
        return true;
      }
      case "stairs": {
        if (await this._rollStairs() !== false) return true;
        if (!final) return false;
        this._sealBlocked();
        return true;
      }
      case "dead_end": {
        // RAW: the walls left, right and ahead can be checked for secret doors
        // (TABLE V.D footnote band: a secret door on 1-5).
        const rolls = ["left", "right", "ahead"].map(w => ({ w, r: DMG_DUNGEON.rollD(20) }));
        // Only the first wall that turns one up has a secret door (search stops there).
        const firstHit = rolls.find(x => x.r <= 5);
        for (const x of rolls) if (x !== firstHit && x.r <= 5) x.r = 99;
        this._addLog(`Dead End — secret door checks: ${rolls.map(x => `${x.w} d20 ${x.r}`).join(", ")} (1-5 = secret door).`, "dg-log-feature");
        const ox = this._curX, oy = this._curY, oh = this._curHeading, ow = this._passageWidth;
        for (const { w, r } of rolls.filter(x => x.w !== "ahead" && x.r <= 5)) {
          await this._secretDoorIn(w);
          this._curX = ox; this._curY = oy; this._curHeading = oh; this._passageWidth = ow;
        }
        const ahead = rolls.find(x => x.w === "ahead");
        if (ahead.r <= 5) {
          const nBefore = this._frontier.length;
          if (await this._secretDoorIn("ahead")) {
            // A passage beyond an ahead door is the crawl itself; a room or parallel
            // passage ends this branch (its exits/arms are queued).
            const lastPiece = this._pieces[this._pieces.length - 1];
            if (lastPiece && /room|chamber|cave/.test(lastPiece.item.type) || this._frontier.length > nBefore) { if (!this._resumeNextBranch()) this._exhausted = true; }
            return true;
          }
        }
        this._markDeadEnd("Dead End");
        if (!this._resumeNextBranch()) this._exhausted = true;
        return true;
      }
      case "trick_trap": {
        const passageContinues = await this._rollTrickTrap();
        if (passageContinues === "blocked") { if (!final) return false; this._sealBlocked(); return true; }
        // RAW: "passage continues — check again in 30'" — unless the trap moved
        // the party (chute/elevator) or resolved into a chamber.
        if (passageContinues !== false) this._corridorOrBlock(30);
        return true;
      }
      case "wandering_monster":
        this._addLog("⚠ Wandering Monster!", "dg-log-danger");
        await this._rollWanderingMonster();
        this._addLog("Rolling again to determine what lies ahead (direction of approach)...", "dg-log-detail");
        await this._rollPeriodic();
        return true;
    }
    return true;
  }

  // Lay a passage straight on from the cursor (rectangle or diagonal), shortened until it
  // fits; false if not even 10' fits. capAxis: the wall a diagonal leaves through.
  _placeCorridorSegment(lengthFt, label, capAxis) {
    if (!this._autoPlace) return true;
    const h = this._curHeading, lg = this._lgKey();
    const n0 = this._pieces.length, id0 = this._nextId;
    const cap = this._launchCap(h, capAxis, lg);
    const ok = !!cap && (this._isDiagonal(h) ? this._diagFromCap(cap, h, lengthFt, label, lg)
                                             : this._straightFromCap(cap, lengthFt, label, lg));
    if (!ok) { this._pieces.length = n0; this._nextId = id0; this._curHeading = h; }
    return ok;
  }

  // Diagonals: 30' → 2 steps (≈28'). Ends are as many squares long as the passage is wide,
  // so wall lines stay unbroken through a 45° bend (graph-paper convention).
  _diagSteps(lengthFt) { return Math.max(1, Math.round(lengthFt / (DG_GRID_FT * Math.SQRT2))); }
  _diagCapCells(widthFt) { return this._cells(widthFt); }

  // Parallelogram (or trapezoid, when the two caps differ) between two centreline
  // points; each cap is "v" (vertical) or "h" (horizontal), hw = half cap length.
  _diagPoly(sx, sy, ex, ey, near, far, hw) {
    const cap = (x, y, axis) => axis === "v" ? [[x, y - hw], [x, y + hw]] : [[x - hw, y], [x + hw, y]];
    const dx = ex - sx, dy = ey - sy;
    const side = ([x, y], ox, oy) => dx * (y - oy) - dy * (x - ox);
    const lr = (pts, ox, oy) => side(pts[0], ox, oy) >= side(pts[1], ox, oy) ? pts : [pts[1], pts[0]];
    const [nL, nR] = lr(cap(sx, sy, near), sx, sy), [fL, fR] = lr(cap(ex, ey, far), ex, ey);
    return [nL, nR, fR, fL];
  }

  // Which way does the edge we're leaving run? (cap parallel to that wall)
  _capFromOrigin(x, y, origin) {
    const EPS = 1e-6;
    for (const p of origin) {
      if (p.item.diag) continue;
      const b = this._boxOf(p);
      if (Math.abs(y - b.y1) < EPS || Math.abs(y - b.y2) < EPS) return "h";
      if (Math.abs(x - b.x1) < EPS || Math.abs(x - b.x2) < EPS) return "v";
    }
    return null;
  }

  // Pieces whose ACTUAL footprint contains a grid point, inclusive of edges. Used to find
  // what a corridor is leaving from so its connecting cap may overlap it. Must test the
  // real polygon, not the bbox — a diagonal's bbox is much larger than its parallelogram,
  // and bbox containment let new diagonals ignore (and overlap) pieces they merely
  // started NEAR, not on.
  _piecesAt(px, py) {
    const set = new Set();
    for (const p of this._pieces) {
      if (p.item.type === "door" || p.item.type === "secret_door") continue;
      if (this._pointInConvexPoly(px, py, this._pieceCorners(p), false)) set.add(p);
    }
    return set;
  }

  // Point-in-convex-polygon. strict=false counts boundary as inside; strict=true
  // requires the point to be properly interior (used to stop stubs burrowing back
  // into the piece they exit).
  _pointInConvexPoly(px, py, poly, strict) {
    const EPS = 1e-6;
    let sign = 0, onEdge = false;
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
      const cr = (x2 - x1) * (py - y1) - (y2 - y1) * (px - x1);
      if (Math.abs(cr) <= EPS) { onEdge = true; continue; }
      const s = Math.sign(cr);
      if (sign === 0) sign = s;
      else if (s !== sign) return false;
    }
    return strict ? !onEdge : true;
  }

  _commitDiagonal(poly, label, endX, endY, capAxis, diagData = null, lg = null) {
    const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const rel = poly.map(p => [p[0] - minX, p[1] - minY]);   // stored relative to gx/gy
    const item = {
      name: `Passage ${this._passageWidth}'`, fw: (maxX - minX) * DG_GRID_FT, fh: (maxY - minY) * DG_GRID_FT,
      shape: "poly", color: DMG_DUNGEON.COLORS.passage, type: "passage", diag: true,
      capAxis: capAxis || "v",
      poly: rel,
      // open ends: near (poly[0]-poly[1]) and far (poly[2]-poly[3], tagged with the heading)
      caps: [[...rel[0], ...rel[1], null], [...rel[2], ...rel[3], diagData?.h ?? null]],
      ...(diagData ? { diagData } : {})
    };
    const p = this._placePiece(item, minX, minY, label || `${this._passageWidth}' Diagonal`, "");
    if (lg) p.lg = lg;
    this._curX = endX; this._curY = endY; // continue from the centre of the far end
    this._drawCanvas();
    this._updatePositionDisplay();
    return true;
  }


  // TABLE V.D footnote made literal: where an exit or passage was sealed against
  // already-mapped space, "the exit is either a secret door (1-5) or a one-way
  // door (6-10) or it is in the opposite direction (11-20)". After generation,
  // roll that d20 for every sealed location that actually abuts another piece,
  // turning scar tissue into loops (cf. Nystrom's connector phase; donjon gets
  // the equivalent by construction).
  _reconnectSealed() {
    const savedLevel = this._currentLevel;
    let secret = 0, oneWay = 0, kept = 0, skipped = 0;
    for (const n of Object.keys(this._levels).map(Number)) {
      this._currentLevel = n;
      const sealed = this._lv.sealed || [];
      for (const s of sealed) {
        // Where the doorway would stand: across the end of a sealed passage, or (a
        // junction arm that could not be laid) in the side wall it would have left by.
        const sx = this._curX, sy = this._curY, sh = this._curHeading, sw = this._passageWidth;
        this._curX = s.x; this._curY = s.y; this._curHeading = s.h; this._passageWidth = s.w;
        let seg = null;
        if (!s.arm) seg = this._doorSegAtCursor();
        else if (!this._isDiagonal(s.oh) && Math.abs(((s.h - s.oh + 540) % 360) - 180) === 90) {
          this._curHeading = s.oh;
          if (this._toSideDoor(((s.h - s.oh + 360) % 360) === 270, s.originW)) seg = this._doorSegAtCursor();
        }
        this._curX = sx; this._curY = sy; this._curHeading = sh; this._passageWidth = sw;
        if (!seg) { skipped++; continue; }
        const dir = this._hv(seg.n);
        const px = (seg.x1 + seg.x2) / 2, py = (seg.y1 + seg.y2) / 2;   // probe either side of the doorway itself
        // floor squarely on both sides (two probes each: a diagonal's slanted edge
        // running through the cell doesn't count)
        const both = (sgn) => { const a = this._piecesAt(px + sgn * dir.x * 0.25, py + sgn * dir.y * 0.25), b = this._piecesAt(px + sgn * dir.x * 0.75, py + sgn * dir.y * 0.75); return new Set([...a].filter(p => b.has(p))); };
        const here = both(-1);
        const beyond = [...both(1)].filter(p => !here.has(p) && p.item.type !== "dead_end");
        if (!beyond.length || !here.size) { skipped++; continue; }
        const roll = DMG_DUNGEON.rollD(20);
        if (roll > 10) { kept++; continue; }
        const name = roll <= 5 ? "Secret Door" : "One-way Door";
        const existing = this._doorAt(seg);
        if (existing) {
          existing.item = { ...existing.item, name, type: "secret_door", color: "#a855c8" };
          existing.label = `${name} (reconnected, d20: ${roll})`;
        } else {
          this._doorPiece(seg, name, "secret_door", "#a855c8", `${name} (reconnected, d20: ${roll})`);
        }
        if (roll <= 5) secret++; else oneWay++;
        this._addLog(`  ${name} joins sealed passage to adjacent area at (${Math.round(s.x * DG_GRID_FT)}', ${Math.round(s.y * DG_GRID_FT)}') on L${n} — d20: ${roll}`, "dg-log-detail");
      }
    }
    this._currentLevel = savedLevel;
    const examined = secret + oneWay + kept + skipped;
    if (examined > 0) {
      this._addLog(`<b>Reconnection pass (TABLE V.D footnote)</b>: ${examined} sealed location(s) — ${secret} secret door(s), ${oneWay} one-way door(s), ${kept} stay sealed, ${skipped} face solid rock.`, "dg-log-roll");
    }
    this._drawCanvas();
  }

  // Seal the current cursor position as a blocked dead end, recording the spot
  // for the post-generation reconnection pass (TABLE V.D footnote).
  // Dead-end marker drawn over the last 10' of the passage the cursor is in (placing it
  // ahead of the cursor put it in the blocked space, or diagonally off the passage).
  _markDeadEnd(label) {
    if (!this._autoPlace) return;
    const h = this._curHeading;
    // Only on a straight passage that really ends here (the cell behind the cursor is
    // passage); diagonal ends and doorways onto nothing get no marker.
    if (this._isDiagonal(h)) return;
    const back = this._step(0, 0, (h + 180) % 360, DG_GRID_FT);
    const behind = [...this._piecesAt(this._curX + back.x * 0.5, this._curY + back.y * 0.5)].find(p => p.item.type === "passage" && !p.item.poly);
    if (!behind) return;
    // the last 10' of the passage as drawn (its own width, not the nominal one)
    const b = this._boxOf(behind);
    const cx = Math.round(this._curX), cy = Math.round(this._curY);
    const r = h === 0 ? [b.x1, cy, b.x2 - b.x1, 1] : h === 180 ? [b.x1, cy - 1, b.x2 - b.x1, 1]
            : h === 90 ? [cx - 1, b.y1, 1, b.y2 - b.y1] : [cx, b.y1, 1, b.y2 - b.y1];
    const item = { name: "Dead End", fw: r[2] * DG_GRID_FT, fh: r[3] * DG_GRID_FT, shape: "rect", color: "#444444", type: "dead_end" };
    this._placePiece(item, r[0], r[1], label, "");
  }

  // Coherent layout: a passage that stops within 20' of other mapped space joins it —
  // the gap is cut through and the joint is an opening, a secret door (d20 1-5) or a
  // one-way door (6-10), using the TABLE V.D footnote bands. Returns true if joined.
  _joinAhead() {
    if (!this._coherent || !this._autoPlace || !this._generating) return false;
    const h = this._curHeading;
    if (this._isDiagonal(h)) return false;
    const dir = this._step(0, 0, h, DG_GRID_FT), cx = this._curX, cy = this._curY;
    const w = Math.max(1, Math.ceil(this._passageWidth / DG_GRID_FT));
    // what the passage is made of: the floor just behind its end (not whatever the
    // end happens to touch — that is what it may join)
    const behind = this._piecesAt(cx - dir.x * 0.5, cy - dir.y * 0.5);
    for (let d = 0; d <= 2; d++) {
      const px = cx + dir.x * (d + 0.5), py = cy + dir.y * (d + 0.5);
      const hit = [...this._piecesAt(px, py)].find(p => !behind.has(p) && !/door|dead_end/.test(p.item.type));
      if (!hit) continue;
      // only square-on joins: a diagonal's slanted wall can't take the passage's end
      if (hit.item.poly || !this._inBoundsPts([[px, py]])) return false;
      if (hit.item.shape === "circle" || hit.item.shape === "cave") {
        // a round or cave room is only met near the middle of a side
        const b = this._boxOf(hit), cross = (h === 90 || h === 270);
        const mid = cross ? (b.y1 + b.y2) / 2 : (b.x1 + b.x2) / 2, len = cross ? b.y2 - b.y1 : b.x2 - b.x1;
        if (Math.abs((cross ? cy : cx) - mid) > Math.max(0.5, len / 4)) return false;
      }
      if (d > 0) {
        const cross = (h === 90 || h === 270);
        const item = { name: `Passage ${this._passageWidth}'`, fw: cross ? d * DG_GRID_FT : w * DG_GRID_FT, fh: cross ? w * DG_GRID_FT : d * DG_GRID_FT, shape: "rect", color: DMG_DUNGEON.COLORS.passage, type: "passage", th: h };
        // stands on the same cap a passage (or a door) laid from here would
        const jr = this._rectFromCap(this._launchCap(h, "square", null), w, d), gx = jr.gx, gy = jr.gy;
        if (!this._inBounds(gx, gy, cross ? d : w, cross ? w : d)) return false;
        const clash = this._overlapAny([[gx, gy], [gx + (cross ? d : w), gy], [gx + (cross ? d : w), gy + (cross ? w : d)], [gx, gy + (cross ? w : d)]]);
        if (clash) return false;
        item.openFar = true;
        this._placePiece(item, gx, gy, "Passage (joins)", "");
        this._curX = cx + dir.x * d; this._curY = cy + dir.y * d;
      } else {
        // flush against it already: the end of this passage is the opening
        for (const p of behind) if (p.item.th === h) p.item.openFar = true;
      }
      const roll = DMG_DUNGEON.rollD(20);
      const kind = roll <= 5 ? "secret door" : roll <= 10 ? "one-way door" : "opening";
      if (roll <= 10) this._placeDoorMarker(`${roll <= 5 ? "Secret Door" : "One-way Door"} (joins)`, "secret_door", "#a855c8");
      this._addLog(`  Passage joins the ${hit.item.type === "passage" ? "passage" : hit.item.type} ahead${d ? ` (${d * DG_GRID_FT}' cut through)` : ""} — d20 ${roll}: ${kind} (Coherent layout; TABLE V.D bands).`, "dg-log-detail");
      if (!this._resumeNextBranch()) this._exhausted = true;
      return true;
    }
    return false;
  }

  _sealBlocked() {
    if (this._joinAhead()) return;
    this._addLog("  Passage blocked by existing map — sealed as dead end.", "dg-log-detail");
    (this._lv.sealed ||= []).push({ x: this._curX, y: this._curY, h: this._curHeading, w: this._passageWidth });
    this._markDeadEnd("Dead End (blocked)");
    if (!this._resumeNextBranch()) this._exhausted = true;
  }

  // Lay a corridor; if blocked by existing map, cap it and resume the next branch.
  _corridorOrBlock(lengthFt, label) {
    if (this._placeCorridorSegment(lengthFt, label)) return true;
    this._sealBlocked();
    return false;
  }

  // TABLE II: Doors
  // DMG: "Check again immediately on TABLE I unless door is straight ahead;
  //  if another door is not indicated, then ignore the result and check again
  //  30' past the door."
  // Returns false when no door result could be fitted (the caller amends TABLE I).
  async _rollDoor(doorType = "door") {
    let loc = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_II_LOCATION);
    let beyond = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_II_BEYOND);
    this._addLog(`<b>Door</b> — Location (d20: ${loc.roll}): ${loc.result}. Beyond (d20: ${beyond.roll}): ${beyond.desc}`, "dg-log-feature");
    const ox = this._curX, oy = this._curY, oh = this._curHeading, ow = this._passageWidth;
    const mark = this._mark();

    // Amend what doesn't fit: first what lies beyond, then where the door is.
    for (let attempt = 0; ; attempt++) {
      if (await this._tryDoor(loc, beyond, doorType)) break;
      this._rollback(mark);
      if (attempt >= this._amendCap) {
        this._addLog("  No door result fits here — amending the periodic check instead.", "dg-log-detail");
        return false;
      }
      if (attempt % 2 === 0) {
        const nb = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_II_BEYOND);
        this._addLog(`  Won't fit — amended: beyond (d20: ${beyond.roll}) ${beyond.desc} → (d20: ${nb.roll}) ${nb.desc}.`, "dg-log-detail");
        beyond = nb;
      } else {
        const nl = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_II_LOCATION);
        this._addLog(`  Won't fit — amended: location (d20: ${loc.roll}) ${loc.result} → (d20: ${nl.roll}) ${nl.result}.`, "dg-log-detail");
        loc = nl;
      }
    }

    const sideDoor = (loc.result !== "ahead");
    if (sideDoor) {
      // Return to the corridor the party is actually walking down.
      this._curX = ox; this._curY = oy; this._curHeading = oh; this._passageWidth = ow;
      // RAW footnote: only another door stands; anything else is ignored and the
      // corridor simply runs on 30'.
      const peek = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_I);
      if (peek.result === "door") {
        this._addLog(`  Immediate check (d20: ${peek.roll}): another door!`, "dg-log-detail");
        if (await this._rollDoor() === false) this._corridorOrBlock(30, "Corridor (past door)");
      } else {
        this._addLog(`  Immediate check (d20: ${peek.roll}): ${peek.desc} — not a door; ignored per RAW. Corridor continues 30' past the door.`, "dg-log-detail");
        this._corridorOrBlock(30, "Corridor (past door)");
      }
    } else if (beyond.result === "room" || beyond.result === "chamber" || beyond.result === "parallel_passage") {
      // An ahead door into a room/chamber (or the 10'×10' room) consumes the
      // corridor — continue from the room's queued exits or the next branch.
      if (!this._resumeNextBranch()) {
        this._addLog("  No pending branches.", "dg-log-detail");
        this._exhausted = true;
      }
    }
    return true;
  }

  // Door marker in the wall at the cursor. The cursor does not advance, so no extra
  // 10' cell is inserted into the passage. False if a door already stands there.
  _placeDoorMarker(label, type = "door", color = DMG_DUNGEON.COLORS.door) {
    if (!this._autoPlace) return true;
    const seg = this._doorSegAtCursor();
    if (!seg) return true;
    if (this._doorAt(seg)) return false;
    this._doorPiece(seg, type === "door" ? "Door" : "Secret Door", type, color, label);
    return true;
  }

  // Parallel passage beyond a door: 30' each way from the doorway. Coherent layout: 10'
  // further out, reached by a short connecting passage.
  _parallelBeyondDoor() {
    const H = this._curHeading;
    if (!this._autoPlace || this._isDiagonal(H)) return this._openBranches([-90, 90], "Parallel passage") > 0;
    const w = this._passageWidth, wc = this._cells(w), f = this._hv(H);
    const n0 = this._pieces.length, id0 = this._nextId, sx = this._curX, sy = this._curY;
    const lg = this._lgKey();
    let capPoly;
    if (this._coherent) {
      const conn = { name: "Passage 10'", fw: DG_GRID_FT, fh: DG_GRID_FT, shape: "rect", color: DMG_DUNGEON.COLORS.passage, type: "passage" };
      const piece = this._placePieceAtCursor(conn, "Passage (to parallel passage)", "", { check: true });
      if (!piece) return false;
      piece.lg = lg;
    }
    // doorway cell across the heading, and the line the passage's near wall lies on
    const horiz = (H % 180 === 0);
    const c0 = this._snapStart(horiz ? this._curX : this._curY, 1);
    const base = Math.round(horiz ? this._curY : this._curX);
    const d0 = f.x + f.y > 0 ? base : base - wc;                 // depth span [d0, d0+wc]
    capPoly = horiz ? [[c0, base], [c0 + 1, base]] : [[base, c0], [base, c0 + 1]];
    let queued = 0;
    // One arm takes the doorway cell and up to 30' beyond it, the other up to 30' the
    // other way; each is shortened until it fits. The doorway cell itself must fit.
    const rectOf = (a, b) => horiz ? { gx: a, gy: d0, gw: b - a, gh: wc } : { gx: d0, gy: a, gw: wc, gh: b - a };
    const polyOf = (r) => [[r.gx, r.gy], [r.gx + r.gw, r.gy], [r.gx + r.gw, r.gy + r.gh], [r.gx, r.gy + r.gh]];
    for (const dir of [1, -1]) {
      let r = null, a, b;
      for (let len = 3; len >= (dir > 0 ? 0 : 1) && !r; len--) {
        [a, b] = dir > 0 ? [c0, c0 + 1 + len] : [c0 - len, c0];
        if (this._canPlace(polyOf(rectOf(a, b)), capPoly, lg)) r = rectOf(a, b);
      }
      const th = horiz ? (dir > 0 ? 90 : 270) : (dir > 0 ? 180 : 0);
      if (!r) {
        if (dir > 0) break;                              // no room even for the doorway cell
        continue;
      }
      const item = { name: `Passage ${w}'`, fw: r.gw * DG_GRID_FT, fh: r.gh * DG_GRID_FT, shape: "rect", color: DMG_DUNGEON.COLORS.passage, type: "passage", th,
        ...(dir > 0 ? { entry: [capPoly[0][0] - r.gx, capPoly[0][1] - r.gy, capPoly[1][0] - r.gx, capPoly[1][1] - r.gy] } : {}) };
      const p = this._placePiece(item, r.gx, r.gy, "Parallel passage", "");
      p.lg = lg;
      const mid = d0 + wc / 2, end = dir > 0 ? b : a;
      this._pushBranch(horiz ? end : mid, horiz ? mid : end, th, w);
      queued++;
    }
    this._curX = sx; this._curY = sy; this._curHeading = H;
    if (!queued) { this._pieces.length = n0; this._nextId = id0; }
    return queued > 0;
  }

  // Would a 10' passage fit leaving the cursor at this relative angle? (dry run)
  _stubFits(rel) {
    if (!this._autoPlace) return true;
    const m = this._mark(), log = this._log.length;
    const ok = this._layArm(rel, 10, "probe", true);
    this._rollback(m); this._log.length = log;
    return ok;
  }

  // A secret door found in a wall (dead-end search): TABLE II beyond, amended until it
  // fits. Returns true if it was kept.
  async _secretDoorIn(wall) {
    const ox = this._curX, oy = this._curY, oh = this._curHeading, ow = this._passageWidth;
    const mark = this._mark();
    let beyond = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_II_BEYOND);
    this._addLog(`  Secret door (${wall}) — beyond (d20: ${beyond.roll}): ${beyond.desc}`, "dg-log-detail");
    for (let attempt = 0; ; attempt++) {
      if (await this._tryDoor({ result: wall }, beyond, "secret_door")) return true;
      this._rollback(mark);
      this._curX = ox; this._curY = oy; this._curHeading = oh; this._passageWidth = ow;
      if (attempt >= this._amendCap) { this._addLog(`  Nothing fits beyond the ${wall} secret door — no door there after all (amended).`, "dg-log-detail"); return false; }
      const nb = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_II_BEYOND);
      this._addLog(`  Won't fit — amended: beyond → (d20: ${nb.roll}) ${nb.desc}.`, "dg-log-detail");
      beyond = nb;
    }
  }

  // One attempt at a door result. Returns false if it doesn't fit (nothing is kept).
  async _tryDoor(loc, beyond, doorType = "door") {
    const sideDoor = (loc.result !== "ahead");
    const corridorW = this._passageWidth;
    if (sideDoor && !this._toSideDoor(loc.result === "left", corridorW)) return false;
    if (this._autoPlace && this._sheet) {
      const s = this._step(this._curX, this._curY, this._curHeading, DG_GRID_FT);
      if (!this._inBoundsPts([[this._curX, this._curY], [s.x, s.y]])) return false;
    }
    const secret = doorType === "secret_door";
    if (!this._placeDoorMarker(`${secret ? "Secret door" : "Door"} (${loc.result})`, doorType, secret ? "#a855c8" : DMG_DUNGEON.COLORS.door)) return false;
    return this._doorBeyond(beyond, sideDoor, false);
  }

  // What lies beyond a door (TABLE II), laid out from the cursor at the door, facing
  // through it. branch=true: the passage is a side branch (queued), not the crawl.
  // deferRooms=true (room exits): a room/chamber beyond is queued and rolled when that
  // branch is reached, instead of being generated inside the parent room.
  async _doorBeyond(beyond, branch, deferRooms) {
    const sideDoor = branch;
    if ((beyond.result === "room" || beyond.result === "chamber") && deferRooms) {
      const s = this._step(this._curX, this._curY, this._curHeading, DG_GRID_FT);
      const cell = [[this._curX, this._curY], [s.x, s.y]];
      if (this._autoPlace && (!this._inBoundsPts(cell) || this._piecesAt((this._curX + s.x) / 2, (this._curY + s.y) / 2).size)) return false;
      this._pushBranch(this._curX, this._curY, this._curHeading, this._passageWidth);
      this._frontier[this._frontier.length - 1].beyond = beyond.result;
      return true;
    }
    if (beyond.result === "room" || beyond.result === "chamber") {
      // Caves on lower levels replace rooms and chambers alike (RAW).
      const type = this._useCaves ? "cave" : beyond.result;
      return (await this._rollRoom(type, { allowAmend: true })) !== false;
    }
    if (beyond.result === "parallel_passage" && !sideDoor) {
      // Parallel passage becomes a 10'×10' room if the door is straight ahead (RAW).
      this._addLog("  Door ahead → 10'×10' room (per DMG)", "dg-log-detail");
      return (await this._rollRoom(this._useCaves ? "cave" : "room", { allowAmend: true, forceSize: [10, 10] })) !== false;
    }
    if (beyond.result === "parallel_passage") {
      // Runs parallel to the corridor, 30' both ways from the doorway.
      this._addLog("  Parallel passage extends 30' in both directions", "dg-log-detail");
      this._rollPassageWidth();
      return this._parallelBeyondDoor();
    }
    // Passage straight ahead, or 45° ahead/behind. RAW: "The direction will be
    // appropriate to existing circumstances" — beyond a door only the two directions
    // leading away from it can be drawn (the "behind" pair would cut back through the
    // wall the door is in), so "behind" is drawn as the other 45°; the side (left or
    // right) is not specified, so a die decides which is tried first.
    let rels = [0];
    if (beyond.result === "passage_45_ahead" || beyond.result === "passage_45_behind") {
      const first = DMG_DUNGEON.rollD(2) === 1 ? -1 : 1;
      rels = [45 * first, -45 * first];
    }
    this._rollPassageWidth();
    // A very wide passage beyond a door is narrowed at the doorway (discretion); the
    // queued passage keeps its rolled width beyond.
    const fullW = this._passageWidth, mouthW = Math.min(fullW, 20);
    if (mouthW < fullW) this._addLog(`    Doorway opening ${mouthW}'; the passage widens to ${fullW}' beyond.`, "dg-log-detail");
    this._passageWidth = mouthW;
    const baseH = this._curHeading, bx = this._curX, by = this._curY;
    for (const rel of rels) {
      this._curX = bx; this._curY = by; this._curHeading = baseH;
      if (rel !== rels[0]) this._addLog(`  Passage tried at ${rel > 0 ? "right" : "left"} ${Math.abs(rel)}° instead (the preferred direction doesn't fit).`, "dg-log-detail");
      const label = `Passage ${this._passageWidth}' (${sideDoor ? "through" : "past"} door)`;
      if (!this._autoPlace) {
        this._curHeading = ((baseH + rel) % 360 + 360) % 360;
        if (sideDoor) this._pushBranch(...Object.values(this._step(bx, by, this._curHeading, 30)), this._curHeading, this._passageWidth);
        return true;
      }
      if (!this._layArm(rel, 30, label, true)) continue;
      // Through a side door the passage is a BRANCH; ahead, it is the crawl itself.
      this._passageWidth = fullW;
      if (sideDoor) this._pushBranch(this._curX, this._curY, this._curHeading, fullW);
      return true;
    }
    this._curX = bx; this._curY = by; this._curHeading = baseH;
    return false;
  }

  // ---- Branch frontier (Table III intersections & side passages) ----
  // Advance a grid coord by `ft` feet along a cardinal heading.
  _step(x, y, heading, ft) {
    const cells = Math.max(1, Math.round(ft / DG_GRID_FT));
    const h = ((heading % 360) + 360) % 360;
    if (h === 0)   return { x, y: y - cells };
    if (h === 90)  return { x: x + cells, y };
    if (h === 180) return { x, y: y + cells };
    if (h === 270) return { x: x - cells, y };
    const { ax, ay } = this._diagComponents(h);
    return { x: x + ax * cells, y: y + ay * cells };
  }

  // Diagonal heading helpers (45=NE, 135=SE, 225=SW, 315=NW).
  _isDiagonal(h) { const n = ((h % 360) + 360) % 360; return n === 45 || n === 135 || n === 225 || n === 315; }
  _diagComponents(h) {
    const n = ((h % 360) + 360) % 360;
    if (n === 45)  return { ax: 1,  ay: -1 };
    if (n === 135) return { ax: 1,  ay: 1 };
    if (n === 225) return { ax: -1, ay: 1 };
    return { ax: -1, ay: -1 }; // 315
  }
  _diagFromComponents(ax, ay) {
    if (ax > 0 && ay < 0) return 45;
    if (ax > 0 && ay > 0) return 135;
    if (ax < 0 && ay > 0) return 225;
    return 315;
  }

  // Resolve a relative branch angle to an absolute heading (cardinal or diagonal).
  _branchHeading(rel) {
    return ((this._curHeading + rel) % 360 + 360) % 360;
  }

  // Queue an unexplored passage end so the periodic loop can resume it later.
  _pushBranch(x, y, heading, width) {
    this._frontier.push({ x, y, heading: ((heading % 360) + 360) % 360, width: width || this._passageWidth });
  }

  // Open one or more branches off the current cursor WITHOUT moving the main cursor.
  // `rels` are relative angles; each gets a 30' stub and its ACTUAL far end is queued.
  // opts.continues: the present passage runs on past the junction (so the arms leave
  // through its side walls); otherwise the 45° arms leave by its end.
  // opts.originW: width of the present passage (the cursor's width is the arms').
  // Returns the number of branches actually queued (blocked stubs are not).
  _openBranches(rels, label, opts = {}) {
    const ox = this._curX, oy = this._curY, oh = this._curHeading, ow = this._passageWidth;
    const continues = opts.continues !== false, originW = opts.originW ?? ow;
    let queued = 0;
    for (const rel of rels) {
      // Resolve against the SAVED origin heading (not the one left by the last arm).
      const heading = ((oh + rel) % 360 + 360) % 360;
      this._curX = ox; this._curY = oy; this._curHeading = oh;
      // A very wide passage leaving a junction is narrowed at the mouth (discretion);
      // the queued passage keeps its rolled width beyond.
      const mouth = Math.min(ow, Math.max(20, originW));
      if (mouth < ow) { this._passageWidth = mouth; this._addLog(`    ${label} branch narrowed to ${mouth}' at the junction; widens to ${ow}' beyond.`, "dg-log-detail"); }
      const placed = this._autoPlace ? this._layArm(rel, 30, `${label} branch`, !continues && Math.abs(rel) === 45, originW) : true;
      this._passageWidth = ow;
      if (placed) {
        // Queue where the passage actually ended, facing the way it actually runs.
        const end = this._autoPlace ? { x: this._curX, y: this._curY } : this._step(ox, oy, heading, 30);
        this._pushBranch(end.x, end.y, this._autoPlace ? this._curHeading : heading, ow);
        queued++;
      } else {
        if (!this._quietBranches) this._addLog(`  ${label} branch blocked — no frontier queued.`, "dg-log-detail");
        (this._lv.sealed ||= []).push({ x: ox, y: oy, h: heading, w: this._passageWidth, arm: true, oh, originW });
      }
    }
    this._curX = ox; this._curY = oy; this._curHeading = oh; this._passageWidth = ow;
    this._drawCanvas();
    this._updatePositionDisplay();
    return queued;
  }

  // Move the cursor to the next queued branch end and resume rolling from there.
  _resumeNextBranch() {
    if (!this._frontier.length) return false;
    const br = this._frontier.shift();
    this._curX = br.x; this._curY = br.y; this._curHeading = br.heading; this._passageWidth = br.width;
    this._pendingBeyond = br.beyond || null;
    const dir = { 0:"N", 90:"E", 180:"S", 270:"W" }[br.heading] || `${br.heading}°`;
    this._addLog(`↳ Resuming branch at (${br.x * DG_GRID_FT}, ${br.y * DG_GRID_FT}) heading ${dir} — ${this._frontier.length} branch(es) still pending.`, "dg-log-detail");
    this._drawCanvas();
    this._updatePositionDisplay();
    return true;
  }

  // TABLE III: Side Passages
  // Opens branches onto the frontier so they get explored. Returns { continues }
  // indicating whether the main passage proceeds straight ahead past this check.
  _rollSidePassage() {
    const mainWidth = this._passageWidth;
    const mark = this._mark();
    // RAW, 20: 'passage "X"s (if present passage is horizontal or vertical it forms a
    // fifth passage into the "X")' — four diagonal arms, the present passage arriving
    // as the fifth and ending there. A passage that is itself diagonal is one of the
    // X's four arms: the other three are left, right and straight on.
    const onDiag = this._isDiagonal(this._curHeading);
    const branchesFor = (res) => ({
      left_90: [[-90], true], right_90: [[90], true], left_45_ahead: [[-45], true], right_45_ahead: [[45], true],
      left_135: [[-135], true], right_135: [[135], true], left_curve: [[-45], true], right_curve: [[45], true],
      t_intersection: [[-90, 90], false], y_intersection: [[-45, 45], false],
      four_way: [[-90, 90], true], x_intersection: onDiag ? [[-90, 90], true] : [[-45, 45, -135, 135], false]
    })[res] || [[], true];
    let best = null;
    for (let attempt = 0; attempt <= this._amendCap; attempt++) {
      const r = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_III);
      this._passageWidth = mainWidth;
      const logAt = this._log.length;
      this._rollPassageWidth();
      const width = this._passageWidth;
      this._addLog(`<b>Side Passage</b> (d20: ${r.roll}): ${r.desc}. Width: ${width}'${attempt ? " (amended)" : ""}`, "dg-log-feature");
      const [branches, continues] = branchesFor(r.result);
      this._quietBranches = true;
      const queued = branches.length ? this._openBranches(branches, r.desc, { continues, originW: mainWidth }) : 0;
      this._quietBranches = false;
      if (queued !== branches.length) {
        // compress a failed attempt to a single line
        this._log.length = logAt;
        this._addLog(`  Side Passage (d20: ${r.roll}) ${r.desc}, ${width}' — only ${queued} of ${branches.length} branch(es) fit${attempt < this._amendCap ? `; rerolled (amended per DMG, ${attempt + 1} of ${this._amendCap})` : ""}.`, "dg-log-detail");
      }
      if (queued === branches.length) {
        this._passageWidth = mainWidth;
        this._addLog(`  ${queued} of ${branches.length} branch(es) queued — ${continues ? "main passage continues" : "passage ends here"}. Frontier: ${this._frontier.length}.`, "dg-log-detail");
        return { continues };
      }
      if (!best || queued > best.queued) best = { r, width, queued, branches, continues };
      const keep = this._log.length;
      this._rollback(mark);
      this._log.length = keep;
    }
    // Nothing fit completely: keep the result where the most branches fit.
    this._passageWidth = best.width;
    this._addLog(`  No side-passage result fits completely — keeping (d20: ${best.r.roll}) ${best.r.desc}, the closest fit.`, "dg-log-detail");
    const queued = best.branches.length ? this._openBranches(best.branches, best.r.desc, { continues: best.continues, originW: mainWidth }) : 0;
    this._passageWidth = mainWidth;
    this._addLog(`  ${queued} of ${best.branches.length} branch(es) queued — ${best.continues ? "main passage continues" : "passage ends here"}. Frontier: ${this._frontier.length}.`, "dg-log-detail");
    return { continues: best.continues };
  }

  // TABLE IV: Turns. Rolls the turn and the new width; the caller lays the passage
  // (_layArm), which sets the new heading.
  _rollTurn() {
    const r = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_IV);
    this._rollPassageWidth();
    this._addLog(`<b>Turn</b> (d20: ${r.roll}): ${r.desc}. Width: ${this._passageWidth}'`, "dg-log-feature");
    return r;
  }

  // Passage width
  // Rolls TABLE III.A (and III.B on a special). opts.defer=true suppresses
  // logging and returns { width, notes } so the caller can nest the notes under
  // its own log line (used by the room-exit loop, where logging before the
  // "Exit N:" line misattributed specials to the previous exit).
  _rollPassageWidth(opts = {}) {
    const notes = [];
    const say = (t) => opts.defer ? notes.push(t) : this._addLog(t, "dg-log-detail");
    const r = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_III_A);
    if (r.special) {
      const sp = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_III_B);
      this._passageWidth = sp.width;
      say(`  Special passage (d20: ${sp.roll}): ${sp.desc}`);
      // Log bridging/obstacle details for streams, rivers, chasms
      if (sp.feature === "gallery" || /galler/i.test(sp.desc || "")) {
        // III.B footnote: stairs up to the gallery at the end (1-15) or beginning (16-20);
        // at the end, stairs rolled in/next to the passage replace them 1-10, add to them 11-20.
        const g = DMG_DUNGEON.rollD(20), rep = DMG_DUNGEON.rollD(20);
        say(`  Gallery stairs (d20: ${g}): at the ${g <= 15 ? "end" : "beginning"} of the passage${g <= 15 ? `; if other stairs are rolled in or beside it they ${rep <= 10 ? "replace" : "supplement"} these (d20: ${rep})` : ""}`);
      } else if (sp.feature === "stream") {
        const bridged = DMG_DUNGEON.rollD(20) <= 15;
        say(`  Stream: ${bridged ? "bridged" : "obstacle (no bridge)"}`);
      } else if (sp.feature === "river") {
        const rr = DMG_DUNGEON.rollD(20);
        if (rr <= 10) say("  River: bridged");
        else if (rr <= 15) say(`  River: boat on ${DMG_DUNGEON.rollD(2) === 1 ? "near" : "far"} bank`);
        else say("  River: obstacle (no crossing)");
      } else if (sp.feature === "chasm") {
        const cr = DMG_DUNGEON.rollD(20);
        const depth = 150 + DMG_DUNGEON.rollD(51) - 1; // 150-200'
        if (cr <= 10) say(`  Chasm (${depth}' deep): bridged`);
        else if (cr <= 15) say(`  Chasm (${depth}' deep): jumping place ${5 + DMG_DUNGEON.rollD(6) - 1}' wide`);
        else say(`  Chasm (${depth}' deep): obstacle (no crossing)`);
      }
      return { width: this._passageWidth, notes };
    } else {
      this._passageWidth = r.width;
      return { width: this._passageWidth, notes };
    }
  }

  // TABLE V: Rooms and Chambers
  // opts.minExits    — floor on exit count (DMG discretion, used for the start room)
  // opts.forceContents — override TABLE V.F (e.g. illusory wall's "chamber with
  //                      monster and treasure")
  async _rollRoom(type, opts = {}) {
    this._lastRoomPiece = null;
    const isCave = (type === "cave");
    const isChamber = (type === "chamber");

    let w, h, shapeDesc, canvasShape, doubleCave = null;

    // Size and shape (TABLE V / V.A / V.B, or VIII for caves). A function so that a
    // room that doesn't fit can have its size re-rolled.
    const rollSize = () => {
      doubleCave = null;
      if (isCave && opts.forceSize) {
        [w, h] = opts.forceSize;
        shapeDesc = `Cave ${w}'×${h}'`;
        canvasShape = "cave";
        this._addLog(`<b>Cave</b>: ${w}'×${h}'`, "dg-log-room");
      } else if (isCave) {
        const r = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_VIII);
        w = r.w; h = r.h;
        // Mammoth cavern: RAW gives 250'-300' × 350'-400' — roll within the range.
        if (r.wMin) {
          w = r.wMin + (DMG_DUNGEON.rollD((r.wMax - r.wMin) / 10 + 1) - 1) * 10;
          h = r.hMin + (DMG_DUNGEON.rollD((r.hMax - r.hMin) / 10 + 1) - 1) * 10;
        }
        shapeDesc = r.wMin ? `Mammoth cavern ${w}'×${h}'` : r.desc;
        canvasShape = "cave";
        this._addLog(`<b>Cave/Cavern</b> (d20: ${r.roll}): ${shapeDesc}`, "dg-log-room");
        if (r.double) {
          doubleCave = r.double;
          this._addLog(`  Second cave: ${r.double.w2}'×${r.double.h2}'`, "dg-log-detail");
        }
        if (r.poolCheck) {
          this._rollPoolDetail(false);
        }
        if (r.lakeCheck) this._lakeDetail();
      } else if (opts.forceSize) {
        [w, h] = opts.forceSize;
        shapeDesc = `Room ${w}'×${h}'`;
        canvasShape = "rect";
        this._addLog(`<b>Room</b>: ${w}'×${h}'`, "dg-log-room");
      } else {
        const table = isChamber ? DMG_DUNGEON.TABLE_V_CHAMBER : DMG_DUNGEON.TABLE_V_ROOM;
        const r = DMG_DUNGEON.rollTable(table);

        if (r.shape === "unusual") {
          const uShape = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_V_A);
          const uSize  = this._rollUnusualSize();
          const side = Math.round(Math.sqrt(uSize));
          w = side; h = side;
          shapeDesc = `${uShape.shape} (~${uSize} sq.ft.)`;
          canvasShape = uShape.canvas;
          this._addLog(`<b>${isChamber ? "Chamber" : "Room"}</b> (d20: ${r.roll}): Unusual — ${uShape.shape}, ~${uSize} sq.ft.`, "dg-log-room");

          // DMG: circular rooms 1-5 have special features
          if (uShape.shape === "circular") this._circularFeature();
        } else {
          w = r.w; h = r.h;
          shapeDesc = `${r.shape} ${w}'×${h}'`;
          canvasShape = "rect";
          this._addLog(`<b>${isChamber ? "Chamber" : "Room"}</b> (d20: ${r.roll}): ${shapeDesc}`, "dg-log-room");
        }
      }
    };
    const logAtStart = this._log.length;
    rollSize();

    const color = isCave ? DMG_DUNGEON.COLORS.cave : (isChamber ? DMG_DUNGEON.COLORS.chamber : DMG_DUNGEON.COLORS.room);
    const mkItem = () => {
      const shape = (canvasShape === "circle" || canvasShape === "ellipse") ? "circle" : (canvasShape === "cave" ? "cave" : "rect");
      return { name: shapeDesc, fw: w, fh: h, shape, color, type };
    };

    // Place the room first, so its exits are rolled for the room actually drawn.
    // RAW: "any room or chamber which is called for can be otherwise drawn to suit
    // what you believe to be its best positioning" — slide laterally first. If it
    // still won't fit: re-roll its size (default: "amend the result by rolling until
    // you obtain something which will fit") or, by setting, shrink it ("a smaller one
    // must serve").
    let roomPiece = null;
    this._lastRoomPiece = null;
    if (this._autoPlace) {
      roomPiece = this._placeRoomSliding(mkItem(), shapeDesc);
      if (!roomPiece && this._roomFit === "shrink") {
        for (const f of [0.66, 0.5]) {
          const sw = Math.max(Math.min(w, 20), Math.round((w * f) / 10) * 10);
          const sh = Math.max(Math.min(h, 20), Math.round((h * f) / 10) * 10);
          roomPiece = this._placeRoomSliding({ ...mkItem(), fw: sw, fh: sh }, `${shapeDesc} (reduced ${sw}'×${sh}')`);
          if (roomPiece) { this._addLog(`  Reduced to ${sw}'×${sh}' to fit available space (TABLE V: "a smaller one must serve").`, "dg-log-detail"); break; }
        }
      } else if (!roomPiece && !opts.forceSize) {
        const tried = [`${w}'×${h}'`];
        this._log.splice(logAtStart);   // drop the failed first size's lines; summarised below
        for (let i = 0; i < this._amendCap && !roomPiece; i++) {
          const at = this._log.length;
          rollSize();
          roomPiece = this._placeRoomSliding(mkItem(), shapeDesc);
          if (!roomPiece) { tried.push(`${w}'×${h}'`); this._log.length = at; }
        }
        if (roomPiece) this._addLog(`  Size re-rolled to fit (amended per DMG) — didn't fit: ${tried.join(", ")}.`, "dg-log-detail");
        else this._addLog(`<b>${isCave ? "Cave" : isChamber ? "Chamber" : "Room"}</b>: no size fits here (tried ${tried.join(", ")}).`, "dg-log-room");
      }
      if (!roomPiece) {
        // Amendable: the caller may reroll the periodic/door result instead (RAW).
        if (opts.allowAmend) return false;
        this._addLog("  No space on map — exit sealed as secret/one-way door (TABLE V.D footnote).", "dg-log-detail");
        await this._rollContents(opts);
        return true;
      }
    }

    // TABLE V.C: Exits — keyed by room area
    const sqft = roomPiece ? (roomPiece.item.fw * roomPiece.item.fh) : w * h;
    const exitRoll = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_V_C);
    let numExits;
    if (exitRoll.exits === "1d4") {
      numExits = DMG_DUNGEON.rollD(4);
    } else if (exitRoll.exits !== undefined) {
      numExits = exitRoll.exits;
    } else {
      // DMG: compare sqft against threshold for this row
      numExits = sqft > exitRoll.threshold ? exitRoll.largeExits : exitRoll.smallExits;
    }

    // DMG discretion: the level must be enterable/explorable — the start room
    // gets at least opts.minExits exits even if the dice say 0.
    if (opts.minExits && numExits < opts.minExits) {
      numExits = opts.minExits;
      this._addLog(`  Exit count raised to ${numExits} (DM discretion — start room must have an exit).`, "dg-log-detail");
    }

    let exitNote = `  Exits: ${numExits}`;
    if (exitRoll.secretCheck && numExits === 0) exitNote += " — each 10' of wall checked for a secret door (TABLE V.C footnote)";
    // Rooms are left by doors and chambers by passages; V.C 19-20 is the reverse
    // ("1 - door in chamber, passage in room"). Caves are left by passages.
    let exitKind = isCave ? "passage" : (isChamber ? "passage" : "door");
    if (exitRoll.note && !isCave) {
      exitKind = isChamber ? "door" : "passage";
      exitNote += ` — ${exitKind} (per DMG: ${exitRoll.note})`;
    }
    this._addLog(exitNote, "dg-log-detail");

    // TABLE V.D + V.E: Exit locations and directions.
    // RAW: each exit's passage width is checked on TABLE III.A. (Strictly, room
    // exits are doors — TABLE II — while chamber exits are passages; we place a
    // door marker either way and queue the passage beyond it.)
    const exits = [];
    for (let i = 0; i < numExits; i++) {
      const loc = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_V_D);
      const dir = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_V_E);
      const prevW = this._passageWidth;
      const wr = this._rollPassageWidth({ defer: true });
      this._passageWidth = prevW;
      exits.push({ wall: loc.result, direction: dir.result, width: wr.width, kind: exitKind });
      this._addLog(exitKind === "door"
        ? `  Exit ${i+1}: door in ${loc.result} wall (what lies beyond: TABLE II)`
        : `  Exit ${i+1}: ${loc.result} wall, ${dir.result}, ${wr.width}' passage`, "dg-log-detail");
      for (const n of wr.notes) this._addLog(`  ${n}`, "dg-log-detail"); // nested under THIS exit
    }

    // Door markers and exit passage stubs on the placed room
    if (this._autoPlace) {
      this._lastRoomPiece = roomPiece;
      // Double cave: place the second cave chained beyond the first (cursor has
      // advanced through the first cave).
      if (doubleCave) {
        const item2 = { name:`Cave ${doubleCave.w2}'×${doubleCave.h2}'`, fw: doubleCave.w2, fh: doubleCave.h2, shape:"cave", color, type };
        const second = this._placePieceAtCursor(item2, `Second cave ${doubleCave.w2}'×${doubleCave.h2}'`, "", { check: true });
        if (!second) this._addLog("  Second cave doesn't fit — omitted (edge discretion).", "dg-log-detail");
      }

      // Place door markers on the placed room's edges and queue each exit as a
      // frontier branch (30' stub outward — RAW: "check 30' after leaving").
      const gw = Math.max(1, Math.ceil(roomPiece.item.fw / DG_GRID_FT));
      const gh = Math.max(1, Math.ceil(roomPiece.item.fh / DG_GRID_FT));
      const rgx = roomPiece.gx, rgy = roomPiece.gy;

      // Spread exits along each wall with at least 10' of solid wall between them
      // (stubs side by side read as one wide passage). If a wall is full, the exit
      // goes to the next wall; if every wall is full it is omitted (discretion).
      const used = {};
      const curvedRoom = roomPiece.item.shape === "circle" || roomPiece.item.shape === "cave";
      // the opening the room was entered by takes up its stretch of that wall
      const ent = this._entrySpan(roomPiece);
      if (ent) used[ent.side] = [[ent.a, ent.b]];
      const fitOnWall = (wall, exit) => {
        const doorPos = this._getExitPosition(rgx, rgy, gw, gh, wall);
        if (!doorPos) return null;
        const alongX = (doorPos.side === "north" || doorPos.side === "south");
        const L = alongX ? gw : gh, base = alongX ? rgx : rgy;
        const ew = exit.kind === "door" ? 1 : Math.max(1, Math.ceil(Math.min(exit.width, L * DG_GRID_FT) / DG_GRID_FT));
        const taken = used[doorPos.side] ||= [];
        // (round and cave rooms: only the middle of a side, where the curve comes out to it)
        const starts = Array.from({ length: Math.max(0, L - ew + 1) }, (_, i) => i)
          .filter(a => !curvedRoom || Math.abs(a + ew / 2 - L / 2) <= Math.max(0.5, L / 4))
          .sort((a, b) => Math.abs(a + ew / 2 - L / 2) - Math.abs(b + ew / 2 - L / 2));
        const st = starts.find(a => taken.every(([u, v]) => a + ew + 1 <= u || a >= v + 1));
        if (st == null) return null;
        taken.push([st, st + ew]);
        if (alongX) { doorPos.cx = base + st + ew / 2; doorPos.gx = base + st; }
        else        { doorPos.cy = base + st + ew / 2; doorPos.gy = base + st; }
        return { doorPos, alongX, wallLenFt: L * DG_GRID_FT };
      };
      for (const exit of exits) {
        let spot = fitOnWall(exit.wall, exit);
        if (!spot) {
          for (const w of ["opposite", "left", "right", "same"].filter(w => w !== exit.wall)) {
            spot = fitOnWall(w, exit);
            if (spot) { this._addLog(`  No room left on the ${exit.wall} wall for another exit — placed in the ${w} wall (discretion).`, "dg-log-detail"); exit.wall = w; break; }
          }
        }
        if (!spot) { this._addLog("  No wall has room for another exit — omitted (discretion).", "dg-log-detail"); continue; }
        this._placeRoomExit(roomPiece, spot.doorPos, exit, spot.wallLenFt, spot.alongX);
      }
      // TABLE V.C footnote: a room with no exits is checked once per 10' of wall
      // for secret doors (a secret door on 1-5, the TABLE V.D footnote band).
      if (numExits === 0 && exitRoll.secretCheck) this._secretDoorSearch(roomPiece);
    }

    // Contents
    await this._rollContents({ ...opts, room: this._lastRoomPiece });
    return true;
  }

  // Where a room was entered: which wall, and the stretch of it (cells from the
  // wall's start) taken up by the opening.
  _entrySpan(room) {
    const e = room?.item.entry;
    if (!e) return null;
    const gw = Math.max(1, Math.ceil(room.item.fw / DG_GRID_FT)), gh = Math.max(1, Math.ceil(room.item.fh / DG_GRID_FT));
    const clamp = (v, n) => Math.max(0, Math.min(n, v));
    if (e[1] === e[3]) {
      const side = e[1] <= 0 ? "north" : e[1] >= gh ? "south" : null;
      return side && { side, a: clamp(Math.min(e[0], e[2]), gw), b: clamp(Math.max(e[0], e[2]), gw) };
    }
    const side = e[0] <= 0 ? "west" : e[0] >= gw ? "east" : null;
    return side && { side, a: clamp(Math.min(e[1], e[3]), gh), b: clamp(Math.max(e[1], e[3]), gh) };
  }

  // Room placement with lateral repositioning (RAW: rooms may be "drawn to suit
  // ... best positioning"). Tries centered first, then slides along the wall the
  // passage enters by, ±1..±3 cells, before giving up at this size.
  _placeRoomSliding(item, label) {
    const h = this._curHeading;
    const gw = Math.ceil(item.fw / DG_GRID_FT), gh = Math.ceil(item.fh / DG_GRID_FT);
    // Slide at most so the room still overlaps the incoming passage by its full
    // width ("best positioning" — never so far that the passage misses the room).
    let across = (h === 0 || h === 180) ? gw : gh;
    let pass = Math.max(1, Math.ceil(this._passageWidth / DG_GRID_FT));
    if (this._isDiagonal(h)) {
      const D = this._diagEndAt(this._curX, this._curY, h);
      if (D) { const fc = this._farCap(D); across = fc.axis === "h" ? gw : gh; pass = D.item.diagData.hw * 2; }
      else across = 0;
    }
    // Round and cave-shaped rooms are entered at the middle of a side.
    const curved = item.shape === "circle" || item.shape === "cave";
    const maxSlide = curved ? 0 : Math.max(0, Math.min(3, Math.floor((across - pass) / 2)));
    const offsets = [0];
    for (let i = 1; i <= maxSlide; i++) offsets.push(i, -i);
    const leadIn = this._piecesAt(this._curX, this._curY);
    for (const o of offsets) {
      const p = this._placePieceAtCursor(item, label, "", { check: true, related: leadIn, slide: o });
      if (p) {
        if (o !== 0) this._addLog(`  Repositioned ${Math.abs(o) * DG_GRID_FT}' laterally to fit (DMG: "drawn to suit its best positioning").`, "dg-log-detail");
        return p;
      }
    }
    return null;
  }

  // Door rectangle for a room exit, aligned with the exit stub's snapped cells.
  // The along-wall position uses the identical Math.round(center - w/2) that
  // _placePieceAtCursor and the diagonal snap resolve to, so the door and its
  // passage share cells for every wall/width parity. Width spans the passage,
  // capped at the wall; depth is the 5' bar in the wall.
  _exitDoorRect(doorPos, widthFt, wallLenFt, alongX) {
    const wCells = Math.max(1, Math.ceil(Math.min(widthFt, wallLenFt) / DG_GRID_FT));
    if (alongX) {
      return {
        gx: Math.round(doorPos.cx - wCells / 2),
        gy: doorPos.gy,
        fw: wCells * DG_GRID_FT,
        fh: 5
      };
    }
    return {
      gx: doorPos.gx,
      gy: Math.round(doorPos.cy - wCells / 2),
      fw: 5,
      fh: wCells * DG_GRID_FT
    };
  }

  // The wall segment a room-exit door stands in, relative to its marker cell.
  _exitDoorSeg(doorPos, d, alongX) {
    const n = Math.max(1, Math.ceil((alongX ? d.fw : d.fh) / DG_GRID_FT));
    if (alongX) { const y = doorPos.side === "north" ? 1 : 0; return [[0, y], [n, y]]; }
    const x = doorPos.side === "west" ? 1 : 0;
    return [[x, 0], [x, n]];
  }

  // Lay a 30' passage stub out of a room exit and queue its far end on the
  // frontier. TABLE V.E direction is relative to the exit wall's outward normal.
  // A passage wider than the wall it leaves through gets its OPENING narrowed to
  // the wall's length ("common sense will serve") — the stub is drawn at the
  // narrowed width, but the queued passage carries the full rolled width and
  // widens beyond the doorway.
  _queueRoomExit(doorPos, direction, width, wallLenFt) {
    const ox = this._curX, oy = this._curY, oh = this._curHeading, ow = this._passageWidth;
    const rel = direction === "45_left" ? -45 : direction === "45_right" ? 45 : 0;

    let stubWidth = width;
    if (wallLenFt && width > wallLenFt) {
      stubWidth = wallLenFt;
      this._addLog(`    Opening narrowed to ${stubWidth}' at the wall (discretion); passage widens to ${width}' beyond.`, "dg-log-detail");
    }

    this._curX = doorPos.cx; this._curY = doorPos.cy;
    this._curHeading = doorPos.outHeading;
    this._passageWidth = stubWidth;

    // Straight out of the wall, or a diagonal standing on the opening in the wall.
    const placed = this._layArm(rel, 30, "Exit passage", true);
    if (placed) this._pushBranch(this._curX, this._curY, this._curHeading, width);
    this._curX = ox; this._curY = oy; this._curHeading = oh; this._passageWidth = ow;
    return placed;
  }

  // One room exit: a door (what lies beyond from TABLE II) or a passage (TABLE V.E).
  // If it can't be laid because the space beyond is already mapped, the TABLE V.D
  // footnote decides: secret door (1-5), one-way door (6-10), or the exit is in the
  // opposite wall instead (11-20).
  _placeRoomExit(room, doorPos, exit, wallLenFt, alongX, retry = true) {
    const d = this._exitDoorRect(doorPos, exit.kind === "door" ? DG_GRID_FT : exit.width, wallLenFt, alongX);
    // what lies beyond is laid from the middle of the opening actually drawn
    if (alongX) doorPos.cx = d.gx + Math.max(1, Math.ceil(d.fw / DG_GRID_FT)) / 2;
    else        doorPos.cy = d.gy + Math.max(1, Math.ceil(d.fh / DG_GRID_FT)) / 2;
    const marker = (name, type, color) => this._placePiece({ name, fw: d.fw, fh: d.fh, shape: "rect", color, type, doorSeg: this._exitDoorSeg(doorPos, d, alongX) }, d.gx, d.gy, `${name} (${exit.wall})`, "");
    const mark = this._mark();
    let door = exit.kind === "door" ? marker("Door", "door", DMG_DUNGEON.COLORS.door) : null;
    const ok = exit.kind === "door" ? this._doorExitBeyond(doorPos, exit) : this._queueRoomExit(doorPos, exit.direction, exit.width, wallLenFt);
    if (ok) return true;

    // What's in the first 10' beyond the opening: the sheet edge, or mapped space?
    const out = this._step(0, 0, doorPos.outHeading, DG_GRID_FT);
    const ew = Math.max(1, Math.ceil(Math.min(exit.kind === "door" ? DG_GRID_FT : exit.width, wallLenFt) / DG_GRID_FT));
    const perp = alongX ? [1, 0] : [0, 1];
    const cell = [0, 1].flatMap(t => [-ew / 2, ew / 2].map(k => [doorPos.cx + out.x * t + perp[0] * k, doorPos.cy + out.y * t + perp[1] * k]));
    const offSheet = !this._inBoundsPts(cell);
    // mapped space = floor directly behind every 10' of the opening (a diagonal that
    // only clips the corner of the square beyond doesn't make a doorway)
    const behind = (k) => [...this._piecesAt(doorPos.cx + perp[0] * (k + 0.5 - ew / 2) + out.x * 0.25, doorPos.cy + perp[1] * (k + 0.5 - ew / 2) + out.y * 0.25)].some(p => p !== room);
    const mapped = !offSheet && Array.from({ length: ew }, (_, k) => k).every(behind);
    if (!mapped) {
      this._addLog(offSheet ? `  Exit (${exit.wall} wall) would run off the sheet — omitted (edge discretion).`
                            : `  Exit (${exit.wall} wall) has no room for a passage — omitted (discretion).`, "dg-log-detail");
      this._rollback(mark);
      return false;
    }
    const roll = DMG_DUNGEON.rollD(20);
    if (roll <= 10) {
      const name = roll <= 5 ? "Secret Door" : "One-way Door";
      if (door) { door.item = { ...door.item, name, type: "secret_door", color: "#a855c8" }; door.label = `${name} (${exit.wall}, TABLE V.D d20: ${roll})`; }
      else marker(name, "secret_door", "#a855c8").label = `${name} (${exit.wall}, TABLE V.D d20: ${roll})`;
      this._addLog(`  Exit (${exit.wall} wall) opens onto mapped space — TABLE V.D footnote (d20: ${roll}): ${name.toLowerCase()}.`, "dg-log-detail");
      return true;
    }
    this._rollback(mark);
    const opposite = { left: "right", right: "left", opposite: "same", same: "opposite" }[exit.wall];
    this._addLog(`  Exit (${exit.wall} wall) opens onto mapped space — TABLE V.D footnote (d20: ${roll}): exit is in the ${opposite} wall instead.`, "dg-log-detail");
    if (!retry) return false;
    const gw = Math.max(1, Math.ceil(room.item.fw / DG_GRID_FT)), gh = Math.max(1, Math.ceil(room.item.fh / DG_GRID_FT));
    const pos2 = this._getExitPosition(room.gx, room.gy, gw, gh, opposite);
    if (!pos2) return false;
    const along2 = (pos2.side === "north" || pos2.side === "south");
    return this._placeRoomExit(room, pos2, { ...exit, wall: opposite }, (along2 ? gw : gh) * DG_GRID_FT, along2, false);
  }

  // A door in a room wall: roll what lies beyond (TABLE II), amending until it fits.
  _doorExitBeyond(doorPos, exit) {
    const ox = this._curX, oy = this._curY, oh = this._curHeading, ow = this._passageWidth;
    const mark = this._mark();
    let beyond = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_II_BEYOND);
    const logAt = this._log.length, tried = [];
    let ok = false;
    for (let attempt = 0; ; attempt++) {
      this._curX = doorPos.cx; this._curY = doorPos.cy; this._curHeading = doorPos.outHeading; this._passageWidth = exit.width;
      const before = this._log.length;
      this._quietBranches = true;
      ok = this._doorBeyondSync(beyond);
      this._quietBranches = false;
      if (ok) break;
      tried.push(`${beyond.desc.replace(/ \(.*\)$/, "")} (d20: ${beyond.roll})`);
      const keep = this._log.slice(before).filter(l => /Special passage|Stream|River|Chasm|Gallery/.test(l.text || ""));
      this._log.length = before; this._log.push(...keep);
      if (attempt >= this._amendCap) break;
      this._rollback(mark);
      beyond = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_II_BEYOND);
    }
    if (!ok) this._rollback(mark);
    const head = `    Door (${exit.wall} wall) — beyond (TABLE II): `;
    const line = ok
      ? `${head}${beyond.desc} (d20: ${beyond.roll})${tried.length ? ` — amended; didn't fit: ${tried.join(", ")}` : ""}`
      : `${head}nothing fits (tried ${tried.join(", ")})`;
    this._log.splice(logAt, 0, { text: line, cls: "dg-log-detail" });
    this._curX = ox; this._curY = oy; this._curHeading = oh; this._passageWidth = ow;
    return ok;
  }

  // Synchronous twin of _doorBeyond for room exits (rooms are always deferred).
  _doorBeyondSync(beyond) {
    if (beyond.result === "room" || beyond.result === "chamber") {
      const s = this._step(this._curX, this._curY, this._curHeading, DG_GRID_FT);
      if (this._autoPlace && (!this._inBoundsPts([[this._curX, this._curY], [s.x, s.y]]) || this._piecesAt((this._curX + s.x) / 2, (this._curY + s.y) / 2).size)) return false;
      this._pushBranch(this._curX, this._curY, this._curHeading, this._passageWidth);
      this._frontier[this._frontier.length - 1].beyond = beyond.result;
      return true;
    }
    if (beyond.result === "parallel_passage") {
      this._rollPassageWidth();
      return this._parallelBeyondDoor();
    }
    let rels = [0];
    if (beyond.result === "passage_45_ahead" || beyond.result === "passage_45_behind") {
      const first = DMG_DUNGEON.rollD(2) === 1 ? -1 : 1;
      // "behind" from a room wall would cut back along the wall; ahead-only there.
      rels = [45 * first, -45 * first];
    }
    this._rollPassageWidth();
    // A very wide passage beyond a door is narrowed at the doorway (discretion); the
    // queued passage keeps its rolled width beyond.
    const fullW = this._passageWidth, mouthW = Math.min(fullW, 20);
    if (mouthW < fullW) this._addLog(`    Doorway opening ${mouthW}'; the passage widens to ${fullW}' beyond.`, "dg-log-detail");
    this._passageWidth = mouthW;
    const baseH = this._curHeading, bx = this._curX, by = this._curY;
    for (const rel of rels) {
      this._curX = bx; this._curY = by; this._curHeading = baseH;
      if (!this._autoPlace) { const hd = ((baseH + rel) % 360 + 360) % 360, e = this._step(bx, by, hd, 30); this._pushBranch(e.x, e.y, hd, this._passageWidth); return true; }
      if (!this._layArm(rel, 30, `Passage ${fullW}' (through door)`, true)) continue;
      this._passageWidth = fullW;
      this._pushBranch(this._curX, this._curY, this._curHeading, fullW);
      return true;
    }
    this._curX = bx; this._curY = by; this._curHeading = baseH;
    return false;
  }

  // TABLE V.C footnote: a room with no exits is checked once per 10' of wall; a
  // secret door stands on 1-5 (the TABLE V.D footnote band). Each one found is a
  // door exit whose far side is rolled on TABLE II.
  _secretDoorSearch(room) {
    const gw = Math.max(1, Math.ceil(room.item.fw / DG_GRID_FT)), gh = Math.max(1, Math.ceil(room.item.fh / DG_GRID_FT));
    const x0 = room.gx, y0 = room.gy;
    const spots = [];
    // (the stretch of wall the room was entered by is not searched)
    const curved = room.item.shape === "circle" || room.item.shape === "cave";
    const ent = this._entrySpan(room);
    const free = (side, k) => !(ent && ent.side === side && k >= ent.a && k < ent.b)
      && (!curved || Math.abs(k + 0.5 - (side === "north" || side === "south" ? gw : gh) / 2) <= Math.max(0.5, (side === "north" || side === "south" ? gw : gh) / 4));
    for (let i = 0; i < gw; i++) {
      if (free("north", i)) spots.push({ side: "north", outHeading: 0, cx: x0 + i + 0.5, cy: y0 });
      if (free("south", i)) spots.push({ side: "south", outHeading: 180, cx: x0 + i + 0.5, cy: y0 + gh });
    }
    for (let j = 0; j < gh; j++) {
      if (free("west", j)) spots.push({ side: "west", outHeading: 270, cx: x0, cy: y0 + j + 0.5 });
      if (free("east", j)) spots.push({ side: "east", outHeading: 90, cx: x0 + gw, cy: y0 + j + 0.5 });
    }
    // Sections in random order; the search stops at the first secret door (the room's
    // hidden way out) rather than riddling every wall with them.
    for (let i = spots.length - 1; i > 0; i--) { const j = DMG_DUNGEON.rollD(i + 1) - 1; [spots[i], spots[j]] = [spots[j], spots[i]]; }
    let found = 0, checked = 0;
    for (const sp of spots) {
      if (found) break;
      checked++;
      if (DMG_DUNGEON.rollD(20) > 5) continue;
      const alongX = sp.side === "north" || sp.side === "south";
      const doorPos = { ...sp, gx: alongX ? Math.floor(sp.cx) : (sp.side === "east" ? x0 + gw : x0 - 1), gy: alongX ? (sp.side === "south" ? y0 + gh : y0 - 1) : Math.floor(sp.cy) };
      const mark = this._mark();
      const d = this._exitDoorRect(doorPos, DG_GRID_FT, DG_GRID_FT, alongX);
      this._placePiece({ name: "Secret Door", fw: d.fw, fh: d.fh, shape: "rect", color: "#a855c8", type: "secret_door", doorSeg: this._exitDoorSeg(doorPos, d, alongX) }, d.gx, d.gy, `Secret Door (${sp.side} wall)`, "");
      if (this._doorExitBeyond(doorPos, { wall: sp.side, width: DG_GRID_FT })) found++;
      else this._rollback(mark);
    }
    this._addLog(found ? `  Secret door search (1-5 on d20 per 10' of wall): found after ${checked} of ${spots.length} sections.`
                       : `  Secret door search (1-5 on d20 per 10' of wall): none in ${spots.length} sections — the room is sealed.`, "dg-log-detail");
  }

  // TABLE VIII.A/C: pool detail. guaranteed=true (circular-room footnote) treats
  // a "none" result as a plain pool.
  _rollPoolDetail(guaranteed) {
    const pool = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_VIII_A);
    if (pool.result === "none") {
      if (guaranteed) this._addLog("  Pool: plain pool, no monster", "dg-log-detail");
      return;
    }
    this._addLog(`  Pool: ${pool.desc}`, "dg-log-detail");
    if (pool.result === "magic_pool") {
      const mp = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_VIII_C), d = () => DMG_DUNGEON.rollD(20);
      let detail = "";
      if (mp.roll <= 8) { const x = d(); detail = `turns gold to ${x <= 11 ? "platinum" : "lead"} (d20: ${x}), one time only`; }
      else if (mp.roll <= 15) {
        const ab = ["strength", "intelligence", "wisdom", "dexterity", "constitution", "charisma"][DMG_DUNGEON.rollD(6) - 1];
        detail = `affects ${ab} of each character who stands in it: per character, d6 1-3 adds / 4-6 subtracts 1-3 points (one time only)`;
      } else if (mp.roll <= 17) {
        const x = d(), al = x <= 6 ? "lawful good" : x <= 9 ? "lawful evil" : x <= 12 ? "chaotic good" : x <= 17 ? "chaotic evil" : "neutral";
        detail = `talking pool, ${al} (d20: ${x}) — 1 wish to characters of its alignment, 1-20 damage to others`;
      } else {
        const x = d(), to = x <= 7 ? "back to the surface" : x <= 12 ? "elsewhere on this level" : x <= 16 ? "1 level down" : "100 miles away (outdoor adventure)";
        detail = `transporter pool — sends those who enter ${to} (d20: ${x})`;
      }
      this._addLog(`  Magic Pool (d20: ${mp.roll}): ${detail}`, "dg-log-detail");
    }
  }

  // TABLE V.B: Unusual Size
  // DMG: 15-20 = "roll again and add result to 9-10 above (if another 15-20
  //  repeat the process, doubling 9-10 above, and so on)"
  // So: base = 2000, each reroll doubles the base before adding the new roll
  // DMG TABLE V.A footnote: circular rooms 1-5 pool, 6-7 well, 8-10 shaft.
  _circularFeature() {
    const circRoll = DMG_DUNGEON.rollD(20);
    if (circRoll <= 5) { this._addLog("  Circular room contains a pool:", "dg-log-detail"); this._rollPoolDetail(true); }
    else if (circRoll <= 7) this._addLog("  Circular room contains a well", "dg-log-detail");
    else if (circRoll <= 10) this._addLog("  Circular room contains a shaft", "dg-log-detail");
  }
  // DMG TABLE VIII: mammoth cavern lake check.
  _lakeDetail() {
    const lake = DMG_DUNGEON.rollD(20);
    if (lake >= 11) {
      if (lake <= 15) this._addLog("  Lake present, no monsters", "dg-log-detail");
      else if (lake <= 18) this._addLog("  Lake with monsters (determine from encounter matrix)", "dg-log-detail");
      else this._addLog("  Enchanted lake — leads to another dimension/special temple. 90% chance monster guards lake.", "dg-log-detail");
    }
  }

  _rollUnusualSize() {
    // RAW: the FIRST 15-20 means "roll again and add result to 2,000"; each
    // ADDITIONAL 15-20 doubles that base (2,000 → 4,000 → 8,000 ...) before
    // adding the eventual real roll. So base = 2000 × 2^(rerolls-1).
    let rerolls = 0;
    while (true) {
      const r = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_V_B);
      if (r.reroll) { rerolls++; continue; }
      if (rerolls > 0) {
        const base = 2000 * Math.pow(2, rerolls - 1);
        const total = base + r.sqft;
        this._addLog(`  Unusual size reroll chain (${rerolls} reroll${rerolls > 1 ? "s" : ""}): base ${base} + ${r.sqft} = ${total} sq.ft.`, "dg-log-detail");
        return total;
      }
      return r.sqft;
    }
  }

  // TABLE V.F: Contents (uses configurable ranges from settings)
  async _rollContents(opts = {}) {
    let r;
    if (opts.forceContents) {
      // e.g. TABLE VII illusory wall 11-20: "chamber with monster and treasure"
      r = { result: opts.forceContents, desc: `${opts.forceContents.replace("_", " and ")} (fixed per RAW)` };
      this._addLog(`  <b>Contents</b>: ${r.desc}`, "dg-log-contents");
    } else {
      const table = this._contentsTable || DMG_DUNGEON.TABLE_V_F;
      r = DMG_DUNGEON.rollTable(table);
      this._addLog(`  <b>Contents</b> (d20: ${r.roll}): ${r.desc}`, "dg-log-contents");
    }

    switch (r.result) {
      case "monster":
        await this._generateMonster(false);
        break;
      case "monster_treasure":
        await this._generateMonster(true);
        break;
      case "treasure":
        this._rollTreasure(false);
        break;
      case "special":
        this._rollSpecialContents(opts.room);
        break;
      case "trick_trap":
        this._roomTrap();
        break;
    }
  }

  // A trick/trap as room CONTENTS: rolled and recorded for the room, but it doesn't
  // draw corridor features or move the crawl to another level mid-room.
  _roomTrap() {
    const r = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_VII);
    let note = r.desc;
    if (r.result === "gas") { const g = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_VII_A); note += ` — gas (d20: ${g.roll}): ${g.desc}`; }
    if (r.result === "elevator_multi") note += ` — descends ${1 + DMG_DUNGEON.rollD(4)} levels`;
    if (r.result === "illusion") { const x = DMG_DUNGEON.rollD(20); note += ` — conceals ${x <= 6 ? "a spiked pit" : x <= 10 ? "a chute down 1 level" : "a chamber with monster and treasure"} (d20: ${x})`; }
    this._addLog(`  <b>Trick/Trap in the room</b> (d20: ${r.roll}): ${note}`, "dg-log-danger");
  }

  // Generate a monster encounter via adnd-random-encounters module if available
  async _generateMonster(withTreasure) {
    const engine = game.adndRandomEncounters?.EncounterEngine;
    if (!engine) {
      // Fallback: no encounter module
      const modActive = game.modules.get("adnd-random-encounters")?.active;
      if (modActive) {
        console.warn("[GC Dungeon] adnd-random-encounters is active but game.adndRandomEncounters.EncounterEngine not found. Module may not have finished loading.");
      }
      this._addLog("  → Determine monster from Dungeon Encounter Matrix (Appendix C)", "dg-log-detail");
      if (withTreasure) this._rollTreasure(true);
      return;
    }

    try {
      console.log(`[GC Dungeon] Generating encounter: type=dungeon, level=${this._level}`);
      const encounter = await engine.generateEncounter({
        type: "dungeon",
        options: { dungeonLevel: this._level, forceEncounter: true }
      });
      console.log("[GC Dungeon] Encounter result:", encounter);

      if (!encounter || encounter.result === "no_encounter") {
        this._addLog("  → No encounter generated", "dg-log-detail");
        if (withTreasure) this._rollTreasure(true);
        return;
      }

      // Log monster name and number
      const name = encounter.monster || "Unknown";
      const num = encounter.number?.total || 1;
      const adj = encounter.number?.adjustment || "";
      this._addLog(`  <b>☠ ${name}</b> × ${num}${adj ? " (" + adj + ")" : ""}`, "dg-log-danger");

      // Monster level info
      if (encounter.monsterLevel) {
        this._addLog(`  Monster Level ${encounter.monsterLevel} (Dungeon Level ${this._level})`, "dg-log-detail");
      }

      // Encounter distance
      if (encounter.distance) {
        this._addLog(`  Distance: ${encounter.distance.feet}' (${encounter.distance.inches}")`, "dg-log-detail");
      }

      // Combat stats from MM
      if (encounter.mmStats) {
        const mm = encounter.mmStats;
        const stats = [];
        if (mm.ac != null) stats.push(`AC ${mm.ac}`);
        if (mm.hd) stats.push(`HD ${mm.hd}`);
        if (mm.move) stats.push(`MV ${mm.move}`);
        if (stats.length) this._addLog(`  ${stats.join(" | ")}`, "dg-log-detail");

        const combat = [];
        if (mm.attacks) combat.push(`#AT ${mm.attacks}`);
        if (mm.damage) combat.push(`Dmg ${mm.damage}`);
        if (combat.length) this._addLog(`  ${combat.join(" | ")}`, "dg-log-detail");

        if (mm.specialAttacks && mm.specialAttacks !== "None" && mm.specialAttacks !== "Nil") {
          const sa = typeof mm.specialAttacks === "object" ? JSON.stringify(mm.specialAttacks) : mm.specialAttacks;
          this._addLog(`  SA: ${sa}`, "dg-log-detail");
        }
        if (mm.specialDefenses && mm.specialDefenses !== "None" && mm.specialDefenses !== "Standard" && mm.specialDefenses !== "Nil") {
          const sd = typeof mm.specialDefenses === "object" ? JSON.stringify(mm.specialDefenses) : mm.specialDefenses;
          this._addLog(`  SD: ${sd}`, "dg-log-detail");
        }
        if (mm.magicResistance && mm.magicResistance !== "Standard") {
          this._addLog(`  MR: ${mm.magicResistance}`, "dg-log-detail");
        }
      }

      // Hit points
      if (encounter.hitPoints?.length) {
        const hpList = encounter.hitPoints.map(hp => hp.total ?? hp).join(", ");
        this._addLog(`  HP: ${hpList}`, "dg-log-detail");
      }

      // Character party details
      if (encounter.characterDetails) {
        const cd = encounter.characterDetails;
        this._addLog(`  Party: ${cd.classes?.join(", ") || "unknown"} (avg level ${cd.averageLevel || "?"})`, "dg-log-detail");
      }

      // Composition (leaders, equipment, lair additions)
      if (encounter.composition) {
        const comp = encounter.composition;
        if (comp.leaders?.length) {
          for (const leader of comp.leaders) {
            this._addLog(`  Leader: ${leader.type || leader.name || leader}`, "dg-log-detail");
          }
        }
      }

      // Lair status
      if (encounter.inLair) {
        this._addLog("  <b>In Lair</b>", "dg-log-detail");
      }

      // Update piece content label if a room was just placed
      if (this._selected) {
        const piece = this._pieces.find(p => p.id === this._selected);
        if (piece) {
          piece.content = (piece.content ? piece.content + "; " : "") + `monster:${name}(${num})`;
          this._drawCanvas();
        }
      }

      // Treasure — use MM treasure type via treasure integration if available
      if (withTreasure) {
        const treasureInt = game.adndRandomEncounters?.TreasureIntegration;
        if (treasureInt?.available && encounter.mmStats?.treasureType) {
          const tt = encounter.mmStats.treasureType;
          if (tt && !/^(nil|none)$/i.test(tt.trim())) {
            this._addLog(`  Treasure Type: ${tt}${encounter.inLair ? " (in lair)" : ""}`, "dg-log-treasure");
            treasureInt.generate(encounter);
          } else {
            this._addLog("  Treasure: Nil", "dg-log-detail");
          }
        } else {
          // Fallback to Table V.G
          this._rollTreasure(true);
        }
      }

    } catch (err) {
      console.error("[GC Dungeon] Encounter generation failed:", err);
      this._addLog(`  → Encounter generation failed: ${err.message}`, "dg-log-danger");
      this._addLog("  → Determine manually from Appendix C", "dg-log-detail");
      if (withTreasure) this._rollTreasure(true);
    }
  }

  // Wandering monster — same as room monster but no treasure, no room placement
  async _rollWanderingMonster() {
    const engine = game.adndRandomEncounters?.EncounterEngine;
    if (!engine) {
      this._addLog("  → Determine wandering monster from Dungeon Encounter Matrix (Appendix C)", "dg-log-detail");
      return;
    }

    try {
      const encounter = await engine.generateEncounter({
        type: "dungeon",
        options: { dungeonLevel: this._level, forceEncounter: true }
      });

      if (!encounter || encounter.result === "no_encounter") {
        this._addLog("  → No wandering monster generated", "dg-log-detail");
        return;
      }

      const name = encounter.monster || "Unknown";
      const num = encounter.number?.total || 1;
      this._addLog(`  <b>☠ Wandering: ${name}</b> × ${num}`, "dg-log-danger");

      if (encounter.distance) {
        this._addLog(`  Distance: ${encounter.distance.feet}' (${encounter.distance.inches}")`, "dg-log-detail");
      }

      if (encounter.mmStats) {
        const mm = encounter.mmStats;
        const stats = [];
        if (mm.ac != null) stats.push(`AC ${mm.ac}`);
        if (mm.hd) stats.push(`HD ${mm.hd}`);
        if (mm.move) stats.push(`MV ${mm.move}`);
        if (stats.length) this._addLog(`  ${stats.join(" | ")}`, "dg-log-detail");
        const combat = [];
        if (mm.attacks) combat.push(`#AT ${mm.attacks}`);
        if (mm.damage) combat.push(`Dmg ${mm.damage}`);
        if (combat.length) this._addLog(`  ${combat.join(" | ")}`, "dg-log-detail");
      }

      if (encounter.hitPoints?.length) {
        const hpList = encounter.hitPoints.map(hp => hp.total ?? hp).join(", ");
        this._addLog(`  HP: ${hpList}`, "dg-log-detail");
      }

    } catch (err) {
      console.error("[GC Dungeon] Wandering monster generation failed:", err);
      this._addLog("  → Determine wandering monster manually from Appendix C", "dg-log-detail");
    }
  }

  // TABLE V.F result 18: Special
  // DMG: "Determine by balance of level or put in what you desire;
  //  otherwise put in stairs as indicated."
  // Stairs: up 1 (1-5), up 2 (6-8 per DMG but note says 7-8), down 1 (9-14),
  //  down 2 (15-19), down 3 — 2 flights + slanting passage (20)
  _rollSpecialContents(room = null) {
    const r = DMG_DUNGEON.rollD(20);
    let desc;
    if (r <= 5) desc = "Stairway up 1 level";
    else if (r <= 8) desc = "Stairway up 2 levels";
    else if (r <= 14) desc = "Stairway down 1 level";
    else if (r <= 19) desc = "Stairway down 2 levels";
    else desc = "Down 3 levels (2 flights of stairs + slanting passageway)";
    this._addLog(`  Special (d20: ${r}): ${desc}`, "dg-log-detail");

    // The stairway is a feature IN the room: drawn at the room's centre (not at the
    // cursor, which sits on the room's far wall), and it doesn't move the crawl.
    if (this._autoPlace && room) {
      const item = { name:"Stairs", fw:10, fh:10, shape:"rect", color:DMG_DUNGEON.COLORS.stairs, type:"stairs" };
      const gw = Math.max(1, Math.ceil(room.item.fw / DG_GRID_FT)), gh = Math.max(1, Math.ceil(room.item.fh / DG_GRID_FT));
      this._placePiece(item, room.gx + Math.floor((gw - 1) / 2), room.gy + Math.floor((gh - 1) / 2), `Stairs (${desc})`, "");
    }
  }

  // TABLE V.G: Treasure
  // DMG without monster: single roll on V.G
  // DMG with monster: "Take two rolls on 'Without Monster' table, add 10% to the total of each roll."
  // TABLE V.H: container roll 1-8 → guarded (TABLE V.I), 9-20 → hidden (TABLE V.J)
  // TABLE V.G. With a monster: "Take two rolls on 'Without Monster' table, add 10% to
  // the total of each roll" — two ordinary rolls, each amount increased by 10%.
  _treasureLine(r, level, bonus) {
    const up = n => bonus ? Math.round(n * 1.1) : n;
    const tag = bonus ? " (+10%)" : "";
    switch (r.result) {
      case "copper":   return `${up(1000 * level).toLocaleString()} cp${tag}`;
      case "silver":   return `${up(1000 * level).toLocaleString()} sp${tag}`;
      case "electrum": return `${up(750 * level).toLocaleString()} ep${tag}`;
      case "gold":     return `${up(250 * level).toLocaleString()} gp${tag}`;
      case "platinum": return `${up(100 * level).toLocaleString()} pp${tag}`;
      case "gems": {
        const rolls = Array.from({ length: level }, () => DMG_DUNGEON.rollD(4)), n = rolls.reduce((a, b) => a + b, 0);
        return `${up(n)} gem${up(n) === 1 ? "" : "s"} (1-4/level: ${rolls.join("+")})${tag}`;
      }
      case "jewelry":  return `${up(level)} piece${up(level) === 1 ? "" : "s"} of jewelry (1/level)${tag}`;
      case "magic":    return "1 magic item (roll once on the Magic Items Table)";
    }
    return r.desc.replace("{level}", level);
  }

  _rollTreasure(withMonster) {
    const level = this._level;
    if (withMonster) {
      const r1 = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_V_G, DMG_DUNGEON.rollPercent());
      const r2 = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_V_G, DMG_DUNGEON.rollPercent());
      this._addLog(`  <b>Treasure (with monster: two rolls, each +10%)</b>:`, "dg-log-treasure");
      this._addLog(`    Roll 1 (d%: ${r1.roll}): ${this._treasureLine(r1, level, true)}`, "dg-log-detail");
      this._addLog(`    Roll 2 (d%: ${r2.roll}): ${this._treasureLine(r2, level, true)}`, "dg-log-detail");
    } else {
      const r = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_V_G, DMG_DUNGEON.rollPercent());
      this._addLog(`  <b>Treasure</b> (d%: ${r.roll}): ${this._treasureLine(r, level, false)}`, "dg-log-treasure");
    }

    // TABLE V.H: Container. The container roll also selects guarded (1-8) vs hidden
    // (9-20) — one reading of the footnote; a separate roll is the other.
    const containerRoll = DMG_DUNGEON.rollD(20);
    const container = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_V_H, containerRoll);
    this._addLog(`  Contained in: ${container.result}`, "dg-log-detail");
    if (containerRoll <= 8) {
      const guard = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_V_I);
      this._addLog(`  Guarded by (TABLE V.I, d20: ${guard.roll}): ${guard.desc}`, "dg-log-detail");
    } else {
      const hidden = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_V_J);
      this._addLog(`  Hidden by (TABLE V.J, d20: ${hidden.roll}): ${hidden.desc}`, "dg-log-detail");
    }
  }

  // TABLE VI: Stairs
  // ---- Level changes ----
  get _deepest() { const d = +this._maxDepthSetting || 0; return d > 0 ? d : Infinity; }

  // Place a stairs/chute/trap feature at the cursor. Returns the piece, or null if
  // it doesn't fit (the caller amends). In manual mode returns {} (nothing drawn).
  _placeFeature(item, label) {
    if (!this._autoPlace) return {};
    return this._placePieceAtCursor(item, label, "", { check: true });
  }

  _stairsItem(name = "Stairs", type = "stairs", color = DMG_DUNGEON.COLORS.stairs, size = 10) {
    return { name, fw: size, fh: size, shape: "rect", color, type };
  }

  // TABLE VI: Stairs. Returns false when no result could be placed (amend TABLE I).
  async _rollStairs() {
    for (let attempt = 0; ; attempt++) {
      const r = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_VI);
      this._addLog(`<b>Stairs</b> (d20: ${r.roll}): ${r.desc}${attempt ? " (amended)" : ""}`, "dg-log-feature");
      const mark = this._mark();
      const res = await this._applyStairs(r);
      if (res === true) return true;
      this._rollback(mark);
      if (attempt >= this._amendCap) { this._addLog("  No stairs result fits here — amending the periodic check instead.", "dg-log-detail"); return false; }
      this._addLog(res === "deep"
        ? `  The dungeon's deepest level is ${this._deepest} — that result is impossible here; rerolled (amended per DMG).`
        : "  Won't fit — rerolled (amended per DMG).", "dg-log-detail");
    }
  }

  async _applyStairs(r) {
    const cur = this._currentLevel;
    // Egress doors (footnotes on rows 1-5, 6 and 7 only)
    const egress = () => {
      if (r.levels === -1 && !r.continues && !r.special) { if (DMG_DUNGEON.rollD(20) === 1) this._addLog("  Door closes egress for the day!", "dg-log-danger"); }
      else if (r.levels === -2 && !r.continues && !r.special) { if (DMG_DUNGEON.rollD(20) <= 2) this._addLog("  Door closes egress for the day!", "dg-log-danger"); }
      else if (r.levels === -3) { if (DMG_DUNGEON.rollD(20) <= 3) this._addLog("  Door closes egress for the day!", "dg-log-danger"); }
    };

    // Dead-end stairs, with a 1-in-6 chute
    if (r.special === "up_dead" || r.special === "down_dead") {
      const chuteDown = r.special === "up_dead" ? 2 : 1;
      const chute = DMG_DUNGEON.rollD(6) === 1;
      if (chute && cur + chuteDown > this._deepest) return "deep";
      const p = this._placeFeature(this._stairsItem(), chute ? `Chute down ${chuteDown} (to L${cur + chuteDown})` : `Stairs (${r.desc})`);
      if (!p) return "blocked";
      if (chute) {
        this._addLog(`  Chute! Falls down ${chuteDown} level${chuteDown > 1 ? "s" : ""}!`, "dg-log-danger");
        this._goToLevel(cur + chuteDown, p, this._curHeading, `Chute down ${chuteDown} level${chuteDown > 1 ? "s" : ""}`);
      } else if (!this._resumeNextBranch()) this._exhausted = true;
      return true;
    }

    // Up 1 then down 2: chamber at the end, on the level below.
    if (r.special === "up_down_chamber") {
      if (cur + 1 > this._deepest) return "deep";
      const p = this._placeFeature(this._stairsItem(), `Stairs (${r.desc})`);
      if (!p) return "blocked";
      if (!this._goToLevel(cur + 1, p, this._curHeading, `${r.desc} (a chamber at the end)`)) return true;
      this._addLog("  Chamber at the end of the stairs:", "dg-log-detail");
      await this._rollRoom(this._useCaves ? "cave" : "chamber");
      if (!this._resumeNextBranch()) { this._addLog("  Chamber has no exits — branch ends.", "dg-log-detail"); this._exhausted = true; }
      return true;
    }

    const target = cur - r.levels;
    if (target > this._deepest) return "deep";
    const surface = target < 1;
    const label = surface ? `Stairs (${r.desc}, to the surface / upper works)` : `Stairs (${r.desc}, to L${target})`;
    const p = this._placeFeature(this._stairsItem(), label);
    if (!p) return "blocked";
    egress();
    if (surface) this._addLog("  Leads up out of the dungeon to the upper works (another way in or out).", "dg-log-detail");

    // Chimney / trap door: the passage continues on this level.
    if (r.continues) { this._corridorOrBlock(30, "Corridor (past stairs)"); return true; }
    if (surface) { if (!this._resumeNextBranch()) this._exhausted = true; return true; }
    this._goToLevel(target, p, this._curHeading, r.desc);
    return true;
  }

  // TABLE VII: Tricks/Traps. Returns true (passage continues), false (the trap moved
  // the party or resolved otherwise), or "blocked" (nothing fits — amend TABLE I).
  async _rollTrickTrap() {
    for (let attempt = 0; ; attempt++) {
      const r = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_VII);
      this._addLog(`<b>Trick/Trap</b> (d20: ${r.roll}): ${r.desc}${attempt ? " (amended)" : ""}`, "dg-log-danger");
      const mark = this._mark();
      const res = await this._applyTrap(r);
      if (res !== "blocked" && res !== "deep") return res;
      this._rollback(mark);
      if (attempt >= this._amendCap) return "blocked";
      this._addLog(res === "deep"
        ? `  The dungeon's deepest level is ${this._deepest} — rerolled (amended per DMG).`
        : "  Won't fit — rerolled (amended per DMG).", "dg-log-detail");
    }
  }

  async _applyTrap(r) {
    const cur = this._currentLevel;
    const trapItem = (name, size = 10) => ({ name, fw: size, fh: size, shape: "rect", color: DMG_DUNGEON.COLORS.trap, type: "trap" });

    if (r.result === "secret_door") {
      // RAW: "Secret Door unless unlocated" — roll the party's search; unlocated → pit (6-7).
      const who = { nonelf: ["non-elf", 3], elf: ["elf", 5], magic: ["magical device", 18] }[this._searcher || "nonelf"];
      const roll = DMG_DUNGEON.rollD(20);
      if (roll <= who[1]) {
        this._addLog(`  Search by ${who[0]} (d20: ${roll}, needs ${who[1]} or less): located.`, "dg-log-detail");
        if (await this._rollDoor("secret_door") !== false) return false;
        this._addLog("  The secret door can't be fitted here — treated as unlocated.", "dg-log-detail");
      } else this._addLog(`  Search by ${who[0]} (d20: ${roll}, needs ${who[1]} or less): not located — becomes a pit (TABLE VII, 6-7).`, "dg-log-detail");
      if (!this._placeFeature(trapItem("Pit"), "Pit 10' deep, 3 in 6 to fall in (unlocated secret door)")) return "blocked";
      return true;
    }

    if (r.result === "gas") {
      const gas = DMG_DUNGEON.rollTable(DMG_DUNGEON.TABLE_VII_A);
      this._addLog(`  Gas effect (d20: ${gas.roll}): ${gas.desc}`, "dg-log-detail");
    }

    // Elevator rooms (9-11): descend as far as they can (RAW).
    if (r.result === "elevator_1" || r.result === "elevator_2" || r.result === "elevator_multi") {
      let down = r.result === "elevator_1" ? 1 : r.result === "elevator_2" ? 2 : 1 + DMG_DUNGEON.rollD(4);
      if (r.result === "elevator_multi") this._addLog(`  Elevator descends ${down} levels (2-5)`, "dg-log-detail");
      if (cur + down > this._deepest) {
        down = Math.max(0, this._deepest - cur);
        this._addLog(`  It can only descend ${down} level${down === 1 ? "" : "s"} — the dungeon's deepest level is ${this._deepest} ("as far as it can").`, "dg-log-detail");
      }
      const p = this._placeFeature(trapItem("Elevator Room", 20), `${r.desc}${down ? ` (to L${cur + down})` : " (already at the bottom)"}`);
      if (!p) return "blocked";
      if (!down) return true;
      this._goToLevel(cur + down, p, this._curHeading, r.desc);
      return false;
    }

    // Chute (20): down 1 level, cannot be ascended.
    if (r.result === "chute") {
      if (cur + 1 > this._deepest) return "deep";
      const p = this._placeFeature(trapItem("Chute"), `Chute down 1 (to L${cur + 1})`);
      if (!p) return "blocked";
      this._goToLevel(cur + 1, p, this._curHeading, "Chute down 1 level (cannot be ascended)");
      return false;
    }

    // Illusory wall (19)
    if (r.result === "illusion") {
      const sub = DMG_DUNGEON.rollD(20);
      if (sub <= 6) {
        this._addLog(`  Illusory wall (d20: ${sub}) conceals: pit 10' deep with spikes (TABLE VII, 8)`, "dg-log-detail");
        if (!this._placeFeature(trapItem("Pit (spiked)"), "Illusory wall — spiked pit 10' deep, 3 in 6 to fall in")) return "blocked";
        return true;
      }
      if (sub <= 10) {
        if (cur + 1 > this._deepest) return "deep";
        this._addLog(`  Illusory wall (d20: ${sub}) conceals: chute down 1 level`, "dg-log-detail");
        const p = this._placeFeature(trapItem("Chute"), `Illusory wall — chute (to L${cur + 1})`);
        if (!p) return "blocked";
        this._goToLevel(cur + 1, p, this._curHeading, "Chute behind illusory wall");
        return false;
      }
      this._addLog(`  Illusory wall (d20: ${sub}) conceals: chamber with monster and treasure`, "dg-log-detail");
      const placed = await this._rollRoom(this._useCaves ? "cave" : "chamber", { forceContents: "monster_treasure", allowAmend: true });
      if (placed === false) return "blocked";
      if (!this._resumeNextBranch()) this._exhausted = true;
      return false;
    }

    if (!this._placeFeature(trapItem("Trap"), r.desc)) return "blocked";
    return true;
  }

  // Start a new level — DMG says first level always begins with a room
  async _startLevel() {
    this._addLog(`<b>=== Starting Level ${this._level} ===</b>`, "dg-log-roll");
    this._addLog("DMG: \"The first level of the dungeon is always begun with a room.\"", "dg-log-detail");
    // The start room must have at least one exit or the level is unenterable
    // (RAW start areas all have exits; "discretion must prevail").
    await this._rollRoom("room", { minExits: 1 });
    if (!this._resumeNextBranch()) {
      this._addLog("  Start room's exits could not be placed — generation cannot proceed.", "dg-log-detail");
      this._exhausted = true;
    }
  }

  // Bounded auto-generation: fill a sheet of the given size (in feet), centered on
  // the start point. Rolls periodic checks, draining the branch frontier, until the
  // map can no longer grow within the sheet or the safety cap is hit.
  async _generateLevel(widthFt, heightFt, maxChecks = 800) {
    const wc = Math.max(4, Math.ceil(widthFt / DG_GRID_FT));
    const hc = Math.max(4, Math.ceil(heightFt / DG_GRID_FT));
    const arrivals = [...(this._lv.arrivals || [])];
    // Sheet: centred on the start point for a fresh level (the start room sits in the
    // middle, per DMG); a level reached by stairs uses the same sheet footprint as the
    // level above, so its arrival points line up.
    const origin = arrivals.length && this._sheetOrigin ? this._sheetOrigin : { x: this._curX, y: this._curY };
    if (!arrivals.length) this._sheetOrigin = { x: this._curX, y: this._curY };
    this._sheet = { x1: origin.x - Math.floor(wc / 2), y1: origin.y - Math.floor(hc / 2),
                    x2: origin.x + Math.ceil(wc / 2),  y2: origin.y + Math.ceil(hc / 2) };
    this._addLog(`<b>=== Generate: ${widthFt}'×${heightFt}' sheet (${wc}×${hc} cells) ===</b>`, "dg-log-roll");

    // Set when a branch ends with nothing left on the frontier — stops the loop
    // from rolling periodic checks at a cursor that no longer sits on a live
    // passage (which previously produced disconnected pieces).
    this._exhausted = false;
    this._pendingBeyond = null;
    this._generating = true;
    let checks = 0, stagnant = 0;
    try {

    if (arrivals.length) {
      // RAW: only the first level begins with a room; a deeper level grows from where
      // stairs, chutes and elevators arrive on it.
      this._addLog(`<b>=== Level ${this._currentLevel}: growing from ${arrivals.length} arrival point(s) ===</b>`, "dg-log-roll");
      for (const a of arrivals) this._pushBranch(a.x, a.y, a.heading, 10);
      this._lv.arrivals = [];
      if (!this._resumeNextBranch()) this._exhausted = true;
    } else {
      await this._startLevel();
    }

    // _rollPeriodic already drains the branch frontier (dead ends, T/Y, blocked
    // corridors all resume the next branch internally). The loop just keeps rolling
    // until the map stops growing and no branches remain.
    const resumeOtherLevel = () => {
      // Stairs, chutes and elevators move the crawl down; when a level runs dry, go
      // back to the most recently visited level that still has unexplored passages.
      const order = [...(this._visitOrder || [])].reverse();
      const next = order.find(n => n !== this._currentLevel && (this._levels[n]?.frontier || []).length);
      if (next == null) return false;
      this._currentLevel = next;
      this._exhausted = false;
      this._pendingBeyond = null;
      this._addLog(`<b>— Back on Level ${next} — continuing its ${this._frontier.length} unexplored passage(s)</b>`, "dg-log-roll");
      return this._resumeNextBranch();
    };
    this._visitOrder = [this._currentLevel];
    const startLevel = this._currentLevel;
    while (checks < maxChecks && (!this._exhausted || (this._followStairs && resumeOtherLevel()))) {
      if (this._visitOrder[this._visitOrder.length - 1] !== this._currentLevel) this._visitOrder.push(this._currentLevel);
      const before = this._pieces.length;
      await this._rollPeriodic();
      checks++;
      // Let the browser breathe (and repaint) so a long run doesn't look frozen.
      if (checks % 8 === 0) { this._drawCanvas(true); await new Promise(res => setTimeout(res, 0)); }
      if (this._pieces.length === before) {
        if (!this._frontier.length) { if (++stagnant >= 3) break; }
      } else {
        stagnant = 0;
      }
    }
    if (this._exhausted) this._addLog("<b>Frontier exhausted — all branches explored or sealed.</b>", "dg-log-roll");
    if (!this._followStairs && this._currentLevel !== startLevel) this._currentLevel = startLevel;

    this._reconnectSealed();
    } finally { this._generating = false; }

    this._sheet = null; // lift bounds so manual editing afterwards is unconstrained
    const levelsUsed = Object.keys(this._levels).map(Number).filter(n => this._levels[n].pieces.length);
    const total = levelsUsed.reduce((a, n) => a + this._levels[n].pieces.length, 0);
    this._addLog(`<b>=== Generation complete: ${total} pieces on ${levelsUsed.length} level(s) (${levelsUsed.map(n => `L${n}: ${this._levels[n].pieces.length}`).join(", ")}), ${checks} checks ===</b>`, "dg-log-roll");
    this._drawCanvas();
    this._scrollToCenter?.();
    const waiting = Object.keys(this._levels).map(Number).filter(n => (this._levels[n].arrivals || []).length);
    if (waiting.length) this._addLog(`Stairs lead to ${waiting.map(n => `Level ${n}`).join(", ")} — switch to that level and Generate to build it from its arrivals.`, "dg-log-detail");
    this._updateLevelDisplay();
    ui.notifications?.info(`[GC Dungeon] Generated ${total} pieces on ${levelsUsed.length} level(s).`);
  }

  // ================================================================
  //  PUSH TO SCENE / POST LOG
  // ================================================================

  async _pushToScene() {
    const scene = canvas?.scene;
    if (!scene) { ui.notifications.warn("[GC Dungeon] No active scene."); return; }
    if (!this._pieces.length) { ui.notifications.warn("[GC Dungeon] No pieces to push."); return; }

    // Confirmation dialog with options
    const sceneUnits = (scene.grid.units || "ft").toLowerCase().trim();
    const sceneDist = scene.grid.distance;
    const sceneGs = scene.grid.size;

    // Convert scene grid distance to feet for the default
    let defaultFtPerGrid = sceneDist;
    let unitNote = "";
    if (sceneUnits === "area" || sceneUnits === "areas") {
      defaultFtPerGrid = sceneDist * 132;
      unitNote = `(${sceneDist} area × 132 ft/area = ${defaultFtPerGrid} ft)`;
    } else if (sceneUnits === "m" || sceneUnits === "meter" || sceneUnits === "meters") {
      defaultFtPerGrid = Math.round(sceneDist * 3.281 * 100) / 100;
      unitNote = `(${sceneDist}m × 3.28 = ${defaultFtPerGrid} ft)`;
    } else if (sceneUnits === "mi" || sceneUnits === "mile" || sceneUnits === "miles") {
      defaultFtPerGrid = sceneDist * 5280;
      unitNote = `(${sceneDist} mi × 5280 = ${defaultFtPerGrid} ft)`;
    }
    const pushOpts = await new Promise(resolve => {
      const dlg = new foundry.appv1.api.Dialog({
        title: "Push to Scene",
        content: `
          <div style="padding:4px;font-family:serif">
            <p>Push <b>${this._pieces.length}</b> piece(s) from Level ${this._level} to the active scene.</p>
            <div style="margin:8px 0;padding:6px;background:#1a1a24;border:1px solid #2a2a3a;border-radius:3px">
              <div style="font-size:11px;color:#a0a0b0;margin-bottom:4px">
                Scene grid: ${sceneGs}px/square, ${sceneDist} ${sceneUnits}/square ${unitNote}
              </div>
              <label style="display:flex;align-items:center;gap:4px">
                Feet per grid square:
                <input type="number" id="dg-push-ftgrid" value="${defaultFtPerGrid}" min="0.1" step="any"
                  style="width:80px;padding:2px 4px;background:#0e0e14;color:#c8c0b0;border:1px solid #2a2a3a">
              </label>
              <div id="dg-push-preview" style="font-size:11px;color:#d0c090;margin-top:4px"></div>
              <div style="font-size:10px;color:#808080;margin-top:2px">
                Dungeon pieces are in 10' squares. Set this to how many feet one scene grid square represents.
              </div>
            </div>
            <div style="margin:8px 0">
              <label><input type="checkbox" id="dg-push-drawings" checked> Drawings (colored shapes)</label><br>
              <label><input type="checkbox" id="dg-push-walls" checked> Walls (vision/movement blocking)</label><br>
              <label><input type="checkbox" id="dg-push-clear"> Clear existing DMG drawings/walls first</label>
            </div>
          </div>`,
        buttons: {
          push: { icon: '<i class="fas fa-map"></i>', label: "Push", callback: html => resolve({
            drawings: html.find("#dg-push-drawings")[0].checked,
            walls: html.find("#dg-push-walls")[0].checked,
            clear: html.find("#dg-push-clear")[0].checked,
            ftPerGrid: parseFloat(html.find("#dg-push-ftgrid").val()) || defaultFtPerGrid
          })},
          cancel: { icon: '<i class="fas fa-times"></i>', label: "Cancel", callback: () => resolve(null) }
        },
        default: "push",
        render: html => {
          const updatePreview = () => {
            const ftg = parseFloat(html.find("#dg-push-ftgrid").val()) || defaultFtPerGrid;
            const squaresPer10 = 10 / ftg;
            const px = Math.round(squaresPer10 * sceneGs);
            html.find("#dg-push-preview").html(
              `Preview: 10' = ${squaresPer10.toFixed(2)} grid squares (${px}px). ` +
              `A 20×20 room = ${(20/ftg).toFixed(2)} × ${(20/ftg).toFixed(2)} squares.`
            );
          };
          html.find("#dg-push-ftgrid").on("input", updatePreview);
          updatePreview();
        }
      }).render(true);
    });
    if (!pushOpts) return;
    if (!pushOpts.drawings && !pushOpts.walls) { ui.notifications.warn("[GC Dungeon] Nothing selected to push."); return; }

    const gs = scene.grid.size;
    const scale = gs / pushOpts.ftPerGrid;

    // Clear previous DMG content if requested
    if (pushOpts.clear) {
      const oldDrawings = scene.drawings.filter(d => d.flags?.["gc-map-tools"]);
      const oldWalls = scene.walls.filter(w => w.flags?.["gc-map-tools"]);
      if (oldDrawings.length) await scene.deleteEmbeddedDocuments("Drawing", oldDrawings.map(d => d.id));
      if (oldWalls.length) await scene.deleteEmbeddedDocuments("Wall", oldWalls.map(w => w.id));
    }

    let drawingCount = 0, wallCount = 0;

    // Build bounding boxes for overlap detection
    const boxes = this._pieces.map(p => {
      const gw = Math.max(1, Math.ceil(p.item.fw / DG_GRID_FT));
      const gh = Math.max(1, Math.ceil(p.item.fh / DG_GRID_FT));
      return { p, gx: p.gx, gy: p.gy, gw, gh,
        x1: p.gx, y1: p.gy, x2: p.gx + gw, y2: p.gy + gh };
    });

    // Compute dungeon bounding box in grid units and offset to center on scene
    let minGx = Infinity, minGy = Infinity, maxGx = -Infinity, maxGy = -Infinity;
    for (const b of boxes) {
      if (b.x1 < minGx) minGx = b.x1;
      if (b.y1 < minGy) minGy = b.y1;
      if (b.x2 > maxGx) maxGx = b.x2;
      if (b.y2 > maxGy) maxGy = b.y2;
    }
    const dungeonWpx = (maxGx - minGx) * DG_GRID_FT * scale;
    const dungeonHpx = (maxGy - minGy) * DG_GRID_FT * scale;
    const sceneW = scene.dimensions?.sceneWidth || scene.width || 4000;
    const sceneH = scene.dimensions?.sceneHeight || scene.height || 3000;
    const sceneX0 = scene.dimensions?.sceneX || 0;
    const sceneY0 = scene.dimensions?.sceneY || 0;
    // Center the dungeon on the scene
    const offsetX = sceneX0 + Math.round((sceneW - dungeonWpx) / 2) - Math.round(minGx * DG_GRID_FT * scale);
    const offsetY = sceneY0 + Math.round((sceneH - dungeonHpx) / 2) - Math.round(minGy * DG_GRID_FT * scale);

    // Create drawings
    if (pushOpts.drawings) {
      const px = (g) => Math.round(g * DG_GRID_FT * scale);
      const flagsFor = (p) => ({ "gc-map-tools": { name: p.label || p.item.name, type: p.item.type, content: p.content || "", pieceId: p.id } });
      const polygon = (pts, color, flags, text) => {
        const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
        const x0 = Math.min(...xs), y0 = Math.min(...ys);
        const w = Math.max(1, px(Math.max(...xs) - x0)), h = Math.max(1, px(Math.max(...ys) - y0));
        return {
          x: px(x0) + offsetX, y: px(y0) + offsetY,
          shape: { type: "p", width: w, height: h, points: pts.flatMap(q => [px(q[0] - x0), px(q[1] - y0)]) },
          fillType: 1, fillColor: color, fillAlpha: 0.85, strokeWidth: 1, strokeColor: "#000000", strokeAlpha: 0.4,
          ...(text ? { text, fontSize: Math.max(12, Math.round(Math.min(w, h) * 0.15)), textColor: "#ffffff" } : {}),
          flags
        };
      };
      const drawingData = this._pieces.map(p => {
        const gw = Math.max(1, Math.ceil(p.item.fw / DG_GRID_FT));
        const gh = Math.max(1, Math.ceil(p.item.fh / DG_GRID_FT));
        // Diagonal passages, bends and junctions keep their true outline.
        if (p.item.poly) return polygon(p.item.poly.map(q => [p.gx + q[0], p.gy + q[1]]), p.item.color, flagsFor(p), p.item.conn ? "" : (p.label || p.item.name));
        // A door is a short bar on the wall segment it stands in.
        if (p.item.doorSeg) {
          const sg = p.item.doorSeg, t = 0.12;
          const x1 = p.gx + sg[0][0], y1 = p.gy + sg[0][1], x2 = p.gx + sg[1][0], y2 = p.gy + sg[1][1];
          const bar = y1 === y2 ? [[x1, y1 - t], [x2, y1 - t], [x2, y1 + t], [x1, y1 + t]] : [[x1 - t, y1], [x1 + t, y1], [x1 + t, y2], [x1 - t, y2]];
          return polygon(bar, p.item.color, flagsFor(p), "");
        }
        const x = Math.round(p.gx * DG_GRID_FT * scale) + offsetX;
        const y = Math.round(p.gy * DG_GRID_FT * scale) + offsetY;
        const w = Math.round(gw * DG_GRID_FT * scale);
        const h = Math.round(gh * DG_GRID_FT * scale);

        let shapeType = "r";
        if (p.item.shape === "circle") shapeType = "e";

        return {
          x, y,
          shape: { type: shapeType, width: w, height: h },
          fillType: 1,
          fillColor: p.item.color,
          fillAlpha: 0.85,
          strokeWidth: 1,
          strokeColor: "#000000",
          strokeAlpha: 0.4,
          text: p.label || p.item.name,
          fontSize: Math.max(12, Math.round(Math.min(w, h) * 0.15)),
          textColor: "#ffffff",
          flags: flagsFor(p)
        };
      });
      // Necks joining round/cave rooms to their passages and doors.
      for (const n of this._wallData().necks) drawingData.push(polygon(n.poly, n.color, { "gc-map-tools": { type: "neck" } }, ""));
      await scene.createEmbeddedDocuments("Drawing", drawingData);
      drawingCount = drawingData.length;
    }

    // Create walls
    if (pushOpts.walls) {
      const wallSegments = this._generateWalls(boxes, scale, offsetX, offsetY);
      if (wallSegments.length) {
        await scene.createEmbeddedDocuments("Wall", wallSegments);
        wallCount = wallSegments.length;
      }
    }

    const parts = [];
    if (drawingCount) parts.push(`${drawingCount} drawing(s)`);
    if (wallCount) parts.push(`${wallCount} wall(s)`);
    ui.notifications.info(`[GC Dungeon] Pushed ${parts.join(" + ")} to scene.`);
  }

  // Build the box list (grid units) used by both wall derivation and Foundry export.
  _boxesForWalls() {
    return this._pieces.map(p => {
      const gw = Math.max(1, Math.ceil(p.item.fw / DG_GRID_FT));
      const gh = Math.max(1, Math.ceil(p.item.fh / DG_GRID_FT));
      return { p, gx: p.gx, gy: p.gy, gw, gh, x1: p.gx, y1: p.gy, x2: p.gx + gw, y2: p.gy + gh };
    });
  }

  // Convert any piece into an ordered closed loop of GRID vertices. Single source
  // of truth for both the canvas wall view and the Foundry wall export, so rects,
  // polys, circles, and caves all flow through one derivation path.
  _pieceLoop(b) {
    const it = b.p.item;
    // poly stored as grid points relative to gx/gy
    if (it.poly) return it.poly.map(pt => [b.gx + pt[0], b.gy + pt[1]]);

    if (it.shape === "circle") {
      const cx = b.gx + b.gw / 2, cy = b.gy + b.gh / 2;
      const rx = b.gw / 2, ry = b.gh / 2, N = 24;
      const loop = [];
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2;
        loop.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
      }
      return loop;
    }
    if (it.shape === "cave") return this._caveOutline(b.gx, b.gy, b.gw, b.gh);

    // default rect, clockwise from top-left
    return [[b.gx, b.gy], [b.gx + b.gw, b.gy],
            [b.gx + b.gw, b.gy + b.gh], [b.gx, b.gy + b.gh]];
  }

  // The wall segment a door stands in (grid coords): the segment recorded when the
  // generator placed it, or — for doors placed by hand and older saves — the best
  // edge it shares with a neighbouring piece.
  _doorSegAbs(b, boxes) {
    const s = b.p.item.doorSeg;
    if (s) return { sx: b.gx + s[0][0], sy: b.gy + s[0][1], ex: b.gx + s[1][0], ey: b.gy + s[1][1] };
    return this._doorwaySpan(b, boxes);
  }

  // Mesh edge keys under a grid segment: "h,i,j", "v,i,j", "d,i,j,q" (half diagonal to corner q).
  _segEdgeKeys(x1, y1, x2, y2) {
    const EPS = 1e-6, keys = [];
    const int = (v) => Math.abs(v - Math.round(v)) < EPS;
    if (![x1, y1, x2, y2].every(int)) return keys;
    x1 = Math.round(x1); y1 = Math.round(y1); x2 = Math.round(x2); y2 = Math.round(y2);
    const dx = x2 - x1, dy = y2 - y1;
    if (dy === 0) { for (let x = Math.min(x1, x2); x < Math.max(x1, x2); x++) keys.push(`h,${x},${y1}`); }
    else if (dx === 0) { for (let y = Math.min(y1, y2); y < Math.max(y1, y2); y++) keys.push(`v,${x1},${y}`); }
    else if (Math.abs(dx) === Math.abs(dy)) {
      const sx = Math.sign(dx), sy = Math.sign(dy);
      for (let t = 0; t < Math.abs(dx); t++) {
        const i = Math.min(x1 + sx * t, x1 + sx * (t + 1)), j = Math.min(y1 + sy * t, y1 + sy * (t + 1));
        if (sx * sy > 0) keys.push(`d,${i},${j},0`, `d,${i},${j},2`); else keys.push(`d,${i},${j},1`, `d,${i},${j},3`);
      }
    }
    return keys;
  }

  // Openings of a piece: a passage at the end it starts from, a room where it was entered;
  // a passage's far end only where the next piece starts from it or it was joined.
  _capsOf(b) {
    const it = b.p.item, caps = [];
    if (it.entry) caps.push({ x1: b.gx + it.entry[0], y1: b.gy + it.entry[1], x2: b.gx + it.entry[2], y2: b.gy + it.entry[3] });
    if (!/^(passage|stairs|trap)$/.test(it.type)) return caps;
    if (it.caps) {
      for (const c of it.caps) if (c[4] == null || it.openFar) caps.push({ x1: b.gx + c[0], y1: b.gy + c[1], x2: b.gx + c[2], y2: b.gy + c[3] });
      return caps;
    }
    const top = { x1: b.x1, y1: b.y1, x2: b.x2, y2: b.y1 }, bottom = { x1: b.x1, y1: b.y2, x2: b.x2, y2: b.y2 };
    const left = { x1: b.x1, y1: b.y1, x2: b.x1, y2: b.y2 }, right = { x1: b.x2, y1: b.y1, x2: b.x2, y2: b.y2 };
    if (it.poly) {
      if (it.poly.length !== 4) return caps;
      const q = it.poly.map(pt => [b.gx + pt[0], b.gy + pt[1]]);   // older diagonals: ends are 0-1 and 2-3
      return [...caps, { x1: q[0][0], y1: q[0][1], x2: q[1][0], y2: q[1][1] }, { x1: q[2][0], y1: q[2][1], x2: q[3][0], y2: q[3][1] }];
    }
    const ends = { 0: [bottom, top], 180: [top, bottom], 90: [left, right], 270: [right, left] }[it.th];   // [near, far]
    if (ends) return [...caps, ends[0], ...(it.openFar ? [ends[1]] : [])];
    // placed by hand / older save: a passage is open at both ends of its long axis
    if (b.gw > b.gh) return [...caps, left, right];
    if (b.gh > b.gw) return [...caps, top, bottom];
    return [...caps, top, bottom, left, right];
  }

  // Join collinear, touching unit segments of the same type into long ones.
  _mergeSegs(raw) {
    const EPS = 1e-6, groups = new Map();
    for (const s of raw) {
      let cls, line, a, b;
      if (Math.abs(s.y1 - s.y2) < EPS)      { cls = "h"; line = s.y1; a = Math.min(s.x1, s.x2); b = Math.max(s.x1, s.x2); }
      else if (Math.abs(s.x1 - s.x2) < EPS) { cls = "v"; line = s.x1; a = Math.min(s.y1, s.y2); b = Math.max(s.y1, s.y2); }
      else if ((s.x2 - s.x1) * (s.y2 - s.y1) > 0) { cls = "d1"; line = s.x1 - s.y1; a = Math.min(s.x1, s.x2); b = Math.max(s.x1, s.x2); }
      else { cls = "d2"; line = s.x1 + s.y1; a = Math.min(s.x1, s.x2); b = Math.max(s.x1, s.x2); }
      const key = `${s.type}|${cls}|${Math.round(line * 2) / 2}`;
      if (!groups.has(key)) groups.set(key, { type: s.type, cls, line: Math.round(line * 2) / 2, spans: [] });
      groups.get(key).spans.push([a, b]);
    }
    const out = [];
    for (const g of groups.values()) {
      g.spans.sort((p, q) => p[0] - q[0]);
      let cur = null;
      const emit = ([a, b]) => {
        if (g.cls === "h")       out.push({ x1: a, y1: g.line, x2: b, y2: g.line, type: g.type });
        else if (g.cls === "v")  out.push({ x1: g.line, y1: a, x2: g.line, y2: b, type: g.type });
        else if (g.cls === "d1") out.push({ x1: a, y1: a - g.line, x2: b, y2: b - g.line, type: g.type });
        else                     out.push({ x1: a, y1: g.line - a, x2: b, y2: g.line - b, type: g.type });
      };
      for (const sp of g.spans) {
        if (cur && sp[0] <= cur[1] + EPS) cur[1] = Math.max(cur[1], sp[1]);
        else { if (cur) emit(cur); cur = [sp[0], sp[1]]; }
      }
      if (cur) emit(cur);
    }
    return out;
  }

  // First crossing of a ray with a closed outline: { pt, pos } where pos = edge index
  // + fraction along it. Falls back to the outline vertex nearest the ray's origin.
  _rayHit(loop, o, dir) {
    const N = loop.length;
    let best = null;
    for (let k = 0; k < N; k++) {
      const a = loop[k], b = loop[(k + 1) % N];
      const ex = b[0] - a[0], ey = b[1] - a[1];
      const den = dir[0] * ey - dir[1] * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((a[0] - o[0]) * ey - (a[1] - o[1]) * ex) / den;
      const u = ((a[0] - o[0]) * dir[1] - (a[1] - o[1]) * dir[0]) / den;
      if (t < -1e-6 || u < -1e-6 || u > 1 + 1e-6) continue;
      if (!best || t < best.t) best = { t, pt: [o[0] + dir[0] * t, o[1] + dir[1] * t], pos: k + Math.max(0, Math.min(1, u)) };
    }
    if (best) return best;
    let bk = 0, bd = Infinity;
    for (let k = 0; k < N; k++) { const d = Math.hypot(loop[k][0] - o[0], loop[k][1] - o[1]); if (d < bd) { bd = d; bk = k; } }
    return { t: bd, pt: loop[bk], pos: bk };
  }

  // Walls + necks for the current level, cached until a piece changes.
  _wallData() {
    let sig = `${this._currentLevel}|${this._pieces.length}|${(this._lv.sealed || []).length}`;
    for (const p of this._pieces) sig += `|${p.id},${p.gx},${p.gy},${p.item.fw},${p.item.fh},${p.item.type},${p.item.caps ? p.item.caps.length : 0}`;
    if (this._wallCache?.sig === sig) return this._wallCache;
    const boxes = this._boxesForWalls();
    const walls = this._deriveWalls(boxes);
    return (this._wallCache = { sig, walls, necks: this._lastNecks || [], boxes });
  }

  // Wall segments in GRID coords (wall view, door markers, Foundry export). Floors are
  // rasterised onto a triangle mesh (each 10' cell cut in four by its diagonals), then each
  // mesh edge is judged: floor|rock → wall; same piece both sides → open; two pieces → open
  // only where one joins what it grew from (_capsOf); door on the edge → door, and the rest
  // of that opening is wall. Round/cave rooms keep their curve, with a neck at each opening.
  _deriveWalls(boxes) {
    const EPS = 1e-6;
    const solids = [], doors = [], out = [], necks = [];
    for (const b of boxes) {
      const t = b.p.item.type;
      if (t === "door" || t === "secret_door") doors.push(b);
      else if (t !== "pool") solids.push(b);
    }

    // Doors: exact segments; the unit edges they cover are never walls.
    const doorEdge = new Set();
    for (const b of doors) {
      const s = this._doorSegAbs(b, boxes);
      if (!s || (Math.abs(s.sx - s.ex) < EPS && Math.abs(s.sy - s.ey) < EPS)) continue;
      out.push({ x1: s.sx, y1: s.sy, x2: s.ex, y2: s.ey, type: b.p.item.type === "door" ? "door" : "secret" });
      for (const k of this._segEdgeKeys(s.sx, s.sy, s.ex, s.ey)) doorEdge.add(k);
    }
    this._lastNecks = necks;
    if (!solids.length) return out;

    // Rasterise floors.
    const isCurved = solids.map(b => !b.p.item.poly && (b.p.item.shape === "circle" || b.p.item.shape === "cave"));
    const polys = solids.map(b => this._pieceCorners(b.p));
    let minI = Infinity, minJ = Infinity, maxI = -Infinity, maxJ = -Infinity;
    for (const poly of polys) for (const [x, y] of poly) {
      minI = Math.min(minI, Math.floor(x)); minJ = Math.min(minJ, Math.floor(y));
      maxI = Math.max(maxI, Math.ceil(x));  maxJ = Math.max(maxJ, Math.ceil(y));
    }
    minI -= 1; minJ -= 1; maxI += 1; maxJ += 1;
    const W = maxI - minI, H = maxJ - minJ;
    const own = new Array(W * H * 4).fill(null);
    const CEN = [[0.5, 1 / 6], [5 / 6, 0.5], [0.5, 5 / 6], [1 / 6, 0.5]];   // N, E, S, W triangle centroids
    solids.forEach((b, si) => {
      const poly = polys[si], rect = !b.p.item.poly;
      const xs = poly.map(q => q[0]), ys = poly.map(q => q[1]);
      const i0 = Math.floor(Math.min(...xs)), i1 = Math.ceil(Math.max(...xs));
      const j0 = Math.floor(Math.min(...ys)), j1 = Math.ceil(Math.max(...ys));
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) for (let t = 0; t < 4; t++) {
        if (!rect && !this._pointInConvexPoly(i + CEN[t][0], j + CEN[t][1], poly, false)) continue;
        const idx = ((j - minJ) * W + (i - minI)) * 4 + t;
        (own[idx] ||= []).push(si);
      }
    });
    const get = (i, j, t) => (i < minI || i >= maxI || j < minJ || j >= maxJ) ? null : own[((j - minJ) * W + (i - minI)) * 4 + t];

    // Openings. One with a door on it stays wall (the door is the way through).
    const open = new Map();
    solids.forEach((b, si) => {
      for (const c of this._capsOf(b)) {
        const keys = this._segEdgeKeys(c.x1, c.y1, c.x2, c.y2);
        if (keys.some(k => doorEdge.has(k))) continue;
        for (const k of keys) { if (!open.has(k)) open.set(k, new Set()); open.get(k).add(si); }
      }
    });

    // Judge every mesh edge.
    const raw = [], curvedOpen = new Map();
    const noteCurved = (A, B, x1, y1, x2, y2) => {
      for (const si of [...(A || []), ...(B || [])]) {
        if (!isCurved[si]) continue;
        const b = solids[si];
        const onEdge = (y1 === y2 && (y1 === b.y1 || y1 === b.y2)) || (x1 === x2 && (x1 === b.x1 || x1 === b.x2));
        if (!onEdge) continue;
        if (!curvedOpen.has(si)) curvedOpen.set(si, []);
        curvedOpen.get(si).push({ x1, y1, x2, y2, type: "o" });
      }
    };
    const edge = (key, A, B, x1, y1, x2, y2) => {
      const a = A ? A.length : 0, b = B ? B.length : 0;
      if (doorEdge.has(key)) { noteCurved(A, B, x1, y1, x2, y2); return; }
      if (!a && !b) return;
      const realA = a && A.some(s => !isCurved[s]), realB = b && B.some(s => !isCurved[s]);
      if (!realA && !realB) return;                         // the curve itself is the wall there
      if (a && b) {
        if (A.some(s => B.includes(s))) return;             // one piece on both sides
        const o = open.get(key);
        if (o && (A.some(s => o.has(s)) || B.some(s => o.has(s)))) { noteCurved(A, B, x1, y1, x2, y2); return; }
      }
      raw.push({ x1, y1, x2, y2, type: "wall" });
    };
    for (let j = minJ; j < maxJ; j++) for (let i = minI; i < maxI; i++) {
      const N = get(i, j, 0), E = get(i, j, 1), S = get(i, j, 2), Wt = get(i, j, 3);
      if (N || E || S || Wt) {
        const cx = i + 0.5, cy = j + 0.5;
        edge(`d,${i},${j},0`, Wt, N, i, j, cx, cy);
        edge(`d,${i},${j},1`, N, E, i + 1, j, cx, cy);
        edge(`d,${i},${j},2`, E, S, i + 1, j + 1, cx, cy);
        edge(`d,${i},${j},3`, S, Wt, i, j + 1, cx, cy);
      }
      const up = get(i, j - 1, 2);
      if (N || up) edge(`h,${i},${j}`, up, N, i, j, i + 1, j);
      const lf = get(i - 1, j, 1);
      if (Wt || lf) edge(`v,${i},${j}`, lf, Wt, i, j, i, j + 1);
    }
    for (const s of this._mergeSegs(raw)) out.push(s);

    // Round and cave rooms: curved outline, cut open with a neck at each opening.
    solids.forEach((b, si) => {
      if (!isCurved[si]) return;
      const loop = this._pieceLoop(b), N = loop.length, cuts = [];
      for (const o of this._mergeSegs(curvedOpen.get(si) || [])) {
        const horiz = o.y1 === o.y2;
        const dir = horiz ? [0, o.y1 === b.y1 ? 1 : -1] : [o.x1 === b.x1 ? 1 : -1, 0];
        // The neck is cut only through the middle of the side (where the curve comes
        // out to meet it); any part of the opening beyond that stays wall.
        const mid = horiz ? (b.x1 + b.x2) / 2 : (b.y1 + b.y2) / 2, reach = (horiz ? b.gw : b.gh) * 0.35;
        const lo = horiz ? o.x1 : o.y1, hi = horiz ? o.x2 : o.y2;
        const cl = Math.max(lo, mid - reach), ch = Math.min(hi, mid + reach);
        const pt = (v) => horiz ? [v, o.y1] : [o.x1, v];
        if (ch - cl < 0.2) { out.push({ x1: o.x1, y1: o.y1, x2: o.x2, y2: o.y2, type: "wall" }); continue; }
        if (cl > lo + EPS) out.push({ x1: pt(lo)[0], y1: pt(lo)[1], x2: pt(cl)[0], y2: pt(cl)[1], type: "wall" });
        if (ch < hi - EPS) out.push({ x1: pt(ch)[0], y1: pt(ch)[1], x2: pt(hi)[0], y2: pt(hi)[1], type: "wall" });
        [o.x1, o.y1] = pt(cl); [o.x2, o.y2] = pt(ch);
        const h1 = this._rayHit(loop, [o.x1, o.y1], dir), h2 = this._rayHit(loop, [o.x2, o.y2], dir);
        necks.push({ poly: [[o.x1, o.y1], [o.x2, o.y2], h2.pt, h1.pt], color: b.p.item.color });
        out.push({ x1: o.x1, y1: o.y1, x2: h1.pt[0], y2: h1.pt[1], type: "wall" });
        out.push({ x1: o.x2, y1: o.y2, x2: h2.pt[0], y2: h2.pt[1], type: "wall" });
        let p1 = h1.pos, p2 = h2.pos;
        if ((((p2 - p1) % N) + N) % N > N / 2) [p1, p2] = [p2, p1];
        if (p2 >= p1) cuts.push([p1, p2]); else cuts.push([p1, N], [0, p2]);
      }
      const at = (pos) => { const k = Math.floor(pos) % N, u = pos - Math.floor(pos), a = loop[k], c = loop[(k + 1) % N]; return [a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u]; };
      for (let k = 0; k < N; k++) {
        let spans = [[k, k + 1]];
        for (const [c1, c2] of cuts) {
          const next = [];
          for (const [s, e] of spans) {
            if (c2 <= s || c1 >= e) { next.push([s, e]); continue; }
            if (c1 > s) next.push([s, c1]);
            if (c2 < e) next.push([c2, e]);
          }
          spans = next;
        }
        for (const [s, e] of spans) {
          if (e - s < 1e-6) continue;
          const p = at(s), q = e >= k + 1 - 1e-9 ? loop[(k + 1) % N] : at(e);
          out.push({ x1: p[0], y1: p[1], x2: q[0], y2: q[1], type: "wall" });
        }
      }
    });
    return out;
  }

  // Foundry wall export: derive once in grid space, then transform to scene
  // coordinates and attach door flags. Shares the exact geometry the canvas draws.
  _generateWalls(boxes, scale, offsetX, offsetY) {
    const tx = (gx) => Math.round(gx * DG_GRID_FT * scale) + offsetX;
    const ty = (gy) => Math.round(gy * DG_GRID_FT * scale) + offsetY;
    const walls = [];
    for (const s of this._deriveWalls(boxes)) {
      const c = [tx(s.x1), ty(s.y1), tx(s.x2), ty(s.y2)];
      if (c[0] === c[2] && c[1] === c[3]) continue;
      const wallData = { c, flags: { "gc-map-tools": {} } };
      if (s.type === "door") wallData.door = 1;        // Foundry door
      else if (s.type === "secret") wallData.door = 2; // Foundry secret door
      walls.push(wallData);
    }
    return walls;
  }

  // Split an axis-aligned edge against all other overlapping boxes.
  // Returns { kept, shared }: kept = spans with no neighbor (true walls),
  // shared = spans that coincide with a neighbor edge (open passages / doorways).
  _splitEdge(edge, self, boxes) {
    const overlaps = [];

    for (const other of boxes) {
      if (other === self) continue;

      if (edge.axis === "h") {
        // Horizontal edge at y = edge.sy
        const edgeY = edge.sy;
        if (other.y1 !== edgeY && other.y2 !== edgeY) continue;
        const minX = Math.min(edge.sx, edge.ex);
        const maxX = Math.max(edge.sx, edge.ex);
        const oLeft = Math.max(other.x1, minX);
        const oRight = Math.min(other.x2, maxX);
        if (oLeft < oRight) overlaps.push({ start: oLeft, end: oRight });
      } else {
        // Vertical edge at x = edge.sx
        const edgeX = edge.sx;
        if (other.x1 !== edgeX && other.x2 !== edgeX) continue;
        const minY = Math.min(edge.sy, edge.ey);
        const maxY = Math.max(edge.sy, edge.ey);
        const oTop = Math.max(other.y1, minY);
        const oBot = Math.min(other.y2, maxY);
        if (oTop < oBot) overlaps.push({ start: oTop, end: oBot });
      }
    }

    if (!overlaps.length) return { kept: [edge], shared: [] };

    // Merge overlapping intervals
    overlaps.sort((a, b) => a.start - b.start);
    const merged = [overlaps[0]];
    for (let i = 1; i < overlaps.length; i++) {
      const last = merged[merged.length - 1];
      if (overlaps[i].start <= last.end) last.end = Math.max(last.end, overlaps[i].end);
      else merged.push(overlaps[i]);
    }

    // Walk the edge span, partitioning into kept (free) and shared spans.
    const span = (a, b) => edge.axis === "h"
      ? { sx: a, sy: edge.sy, ex: b, ey: edge.sy, axis: "h" }
      : { sx: edge.sx, sy: a, ex: edge.sx, ey: b, axis: "v" };
    const lo = edge.axis === "h" ? Math.min(edge.sx, edge.ex) : Math.min(edge.sy, edge.ey);
    const hi = edge.axis === "h" ? Math.max(edge.sx, edge.ex) : Math.max(edge.sy, edge.ey);

    const kept = [], shared = [];
    let cur = lo;
    for (const m of merged) {
      const s = Math.max(cur, m.start), e = m.end;
      if (cur < m.start) kept.push(span(cur, m.start));
      if (s < e) shared.push(span(s, e));
      cur = e;
    }
    if (cur < hi) kept.push(span(cur, hi));
    return { kept, shared };
  }

  // Back-compat wrapper: callers that only want free (wall) spans.
  _clipEdge(edge, self, boxes) {
    return this._splitEdge(edge, self, boxes).kept;
  }

  _postLog() {
    if (!this._log.length) return;
    const entries = this._log.map(e => `<div style="margin:1px 0;font-size:11px">${e.text}</div>`).join("");
    ChatMessage.create({
      content: `<h3 style="margin:0 0 4px;color:#8b2020">Random Dungeon — Level ${this._level}</h3>
<div style="max-height:300px;overflow-y:auto;font-family:serif;line-height:1.4">${entries}</div>`,
      speaker: { alias: "Dungeon Master" }
    });
  }

  // Plain-text dump of every level's log in level order, with a debug header.
  // A single generation run can span levels (chutes, elevators, stairs), so a
  // useful trace needs all of them, not just the active tab.
  _logAsText() {
    const strip = document.createElement("div");
    const levels = Object.keys(this._levels).map(Number).sort((a, b) => a - b);
    const lines = [];
    lines.push("gc-map-tools — Random Dungeon roll log (DMG Appendix A)");
    lines.push(`Exported: ${new Date().toISOString()}  |  Active level: ${this._currentLevel}`);
    lines.push("Levels: " + levels.map(n =>
      `L${n} (${this._levels[n].pieces.length} pieces, ${this._levels[n].log.length} log entries)`
    ).join(", "));
    lines.push("=".repeat(64));
    for (const n of levels) {
      const lv = this._levels[n];
      if (!lv.log.length) continue;
      lines.push("", `===== LEVEL ${n} =====`);
      for (const e of lv.log) {
        strip.innerHTML = e.text;             // strip <b>, arrows etc. to plain text
        lines.push(strip.textContent ?? "");
      }
    }
    return lines.join("\n");
  }

  async _copyLog() {
    const text = this._logAsText();
    if (!text.includes("LEVEL")) { ui.notifications?.warn("Roll log is empty."); return; }
    try {
      // Foundry v12+ clipboard helper; falls back to the browser API, then a
      // hidden textarea for older/odd environments.
      if (game.clipboard?.copyPlainText) await game.clipboard.copyPlainText(text);
      else if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
      else {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      ui.notifications?.info("Roll log copied to clipboard.");
    } catch (err) {
      console.error("gc-map-tools | copy log failed", err);
      ui.notifications?.warn("Could not copy log — see console.");
    }
  }

  _downloadLog() {
    const text = this._logAsText();
    if (!text.includes("LEVEL")) { ui.notifications?.warn("Roll log is empty."); return; }
    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const ts = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
    a.download = `dungeon-roll-log-${ts}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // ================================================================
  //  SAVE / LOAD / EXPORT
  // ================================================================

  // Serialize dungeon state to a plain object
  _serialize() {
    return {
      version: 1,
      currentLevel: this._currentLevel,
      useCaves: this._useCaves,
      levels: Object.fromEntries(
        Object.entries(this._levels).map(([num, lv]) => [num, {
          pieces: lv.pieces.map(p => ({
            item: p.item, gx: p.gx, gy: p.gy, id: p.id,
            label: p.label, content: p.content || "",
            linkedLevel: p.linkedLevel || null
          })),
          log: lv.log,
          curX: lv.curX, curY: lv.curY, curHeading: lv.curHeading,
          passageWidth: lv.passageWidth, nextId: lv.nextId,
          arrivals: lv.arrivals || []
        }])
      ),
      sheetOrigin: this._sheetOrigin || null
    };
  }

  // Restore dungeon state from serialized data
  _deserialize(data) {
    if (!data || !data.levels) return false;
    this._levels = {};
    for (const [num, lv] of Object.entries(data.levels)) {
      this._levels[parseInt(num)] = {
        pieces: lv.pieces || [],
        log: lv.log || [],
        curX: lv.curX || 0,
        curY: lv.curY || 0,
        curHeading: lv.curHeading || 180,
        passageWidth: lv.passageWidth || 10,
        panX: 0, panY: 0, zoom: 1.0,
        nextId: lv.nextId || 1,
        arrivals: lv.arrivals || []
      };
    }
    this._sheetOrigin = data.sheetOrigin || null;
    this._currentLevel = data.currentLevel || 1;
    this._useCaves = data.useCaves || false;
    if (!this._levels[this._currentLevel]) {
      this._currentLevel = parseInt(Object.keys(this._levels)[0]) || 1;
    }
    this._selected = null;
    this._dragging = null;
    this._ghost = null;
    return true;
  }

  // Save to Foundry JournalEntry
  async _saveDungeon() {
    const data = this._serialize();
    const totalPieces = Object.values(this._levels).reduce((sum, lv) => sum + lv.pieces.length, 0);
    const levelCount = Object.keys(this._levels).length;
    const timestamp = new Date().toLocaleString();

    // Check if we have a previously saved journal ID
    if (this._journalId) {
      const existing = game.journal.get(this._journalId);
      if (existing) {
        await existing.setFlag("gc-map-tools", "dungeon", data);
        await existing.update({
          name: existing.name,
          "flags.gc-map-tools.savedAt": timestamp
        });
        ui.notifications.info(`[GC Dungeon] Saved to "${existing.name}" (${totalPieces} pieces, ${levelCount} levels)`);
        return;
      }
    }

    // Prompt for name
    const name = await new Promise(resolve => {
      new foundry.appv1.api.Dialog({
        title: "Save Dungeon",
        content: `<div style="margin:8px 0">
          <label style="font-weight:bold;display:block;margin-bottom:4px">Dungeon Name:</label>
          <input type="text" id="dg-save-name" value="Random Dungeon" style="width:100%;padding:4px">
          <p style="font-size:11px;color:#888;margin-top:6px">${levelCount} level(s), ${totalPieces} pieces</p>
        </div>`,
        buttons: {
          save: { icon: '<i class="fas fa-save"></i>', label: "Save", callback: html => resolve(html.find("#dg-save-name").val()) },
          cancel: { icon: '<i class="fas fa-times"></i>', label: "Cancel", callback: () => resolve(null) }
        },
        default: "save"
      }).render(true);
    });
    if (!name) return;

    const journal = await JournalEntry.create({
      name: `[Dungeon] ${name}`,
      flags: {
        "gc-map-tools": {
          dungeon: data,
          savedAt: timestamp,
          type: "dungeon"
        }
      }
    });
    this._journalId = journal.id;
    ui.notifications.info(`[GC Dungeon] Saved "${name}" to journal (${totalPieces} pieces, ${levelCount} levels)`);
  }

  // Show picker dialog to load a saved dungeon
  async _loadDungeonPicker() {
    // Find all journal entries with dungeon data
    const dungeons = game.journal.filter(j =>
      j.getFlag("gc-map-tools", "type") === "dungeon" ||
      j.getFlag("gc-map-tools", "dungeon")
    );

    if (!dungeons.length) {
      ui.notifications.warn("[GC Dungeon] No saved dungeons found in journal.");
      return;
    }

    const options = dungeons.map(j => {
      const savedAt = j.getFlag("gc-map-tools", "savedAt") || "unknown";
      const data = j.getFlag("gc-map-tools", "dungeon");
      const levelCount = data ? Object.keys(data.levels || {}).length : "?";
      return `<option value="${j.id}" style="background:#1a1a24;color:#c8c0b0;">${j.name} (${levelCount} levels, saved ${savedAt})</option>`;
    }).join("");

    const journalId = await new Promise(resolve => {
      new foundry.appv1.api.Dialog({
        title: "Load Dungeon",
        content: `<div style="margin:8px 0">
          <label style="font-weight:bold;display:block;margin-bottom:4px">Select Dungeon:</label>
          <select id="dg-load-select" style="width:100%;padding:4px;background:#1a1a24;color:#c8c0b0;border:1px solid #3a3a4a;">${options}</select>
        </div>`,
        buttons: {
          load: { icon: '<i class="fas fa-folder-open"></i>', label: "Load", callback: html => resolve(html.find("#dg-load-select").val()) },
          cancel: { icon: '<i class="fas fa-times"></i>', label: "Cancel", callback: () => resolve(null) }
        },
        default: "load"
      }).render(true);
    });
    if (!journalId) return;

    const journal = game.journal.get(journalId);
    if (!journal) return;

    const data = journal.getFlag("gc-map-tools", "dungeon");
    if (!data) {
      ui.notifications.error("[GC Dungeon] No dungeon data found in selected journal.");
      return;
    }

    if (this._deserialize(data)) {
      this._journalId = journalId;
      this._resizeCanvas();
      this._scrollToCenter();
      this._updateLog();
      this._updatePositionDisplay();
      this._updateLevelDisplay();
      this._html?.find("#dg-use-caves").prop("checked", this._useCaves);
      ui.notifications.info(`[GC Dungeon] Loaded "${journal.name}"`);
    }
  }

  // Export as downloadable JSON file
  _exportJSON() {
    const data = this._serialize();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dungeon-level${this._currentLevel}-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    ui.notifications.info("[GC Dungeon] Exported dungeon as JSON.");
  }
}
