// Rules: the game's plain-number rules, ported from the Roblox game's shared modules
// (Energy, Scenery, Guardian, Levels, Tutorial, Pause, Progress, Version). No drawing, so the tests run them in Node.
(function (root) {
  "use strict";

  // ---------------------------------------------------------------------------
  // Version: shown small in the bottom-right corner. Add 1 with every change that goes live.
  // ---------------------------------------------------------------------------
  const Version = {
    NUMBER: 14,
    label: function () {
      return "v" + Version.NUMBER;
    },
  };

  // ---------------------------------------------------------------------------
  // Energy: what each thing is worth when you absorb it, and how much you start with
  // ---------------------------------------------------------------------------
  const Energy = {};

  // Energy the player starts each level with (15 since 2026-12-18: with 10, some levels left no room for a single
  // look from a watcher; tools/check-levels.js checks every level still has some to spare)
  Energy.START = 15;

  // What each kind of thing is worth (every watcher 4 since 2026-12-19; the Guardian was 5)
  Energy.VALUES = { tree: 1, rock: 2, robot: 3, guard: 4, guardian: 4 };

  // The kinds the player can make, in menu order (never a watcher)
  Energy.MAKEABLE = ["tree", "rock", "robot"];

  // Energy gained each time a point is drained from a square
  Energy.POINTS_PER_DRAIN = 1;

  // True if the player can make this kind of thing
  Energy.canMake = function (kind) {
    return Energy.MAKEABLE.indexOf(kind) !== -1;
  };

  // What one thing of this kind is worth; an unknown kind is a bug
  Energy.valueOf = function (kind) {
    const value = Energy.VALUES[kind];
    if (value === undefined) throw new Error("Unknown kind of thing: " + kind);
    return value;
  };

  // The new energy total after absorbing one whole thing of this kind
  Energy.afterAbsorbing = function (energy, kind) {
    return energy + Energy.valueOf(kind);
  };

  // The new energy total after draining one point from a square
  Energy.afterDrainingOnePoint = function (energy) {
    return energy + Energy.POINTS_PER_DRAIN;
  };

  // True if there's enough energy to make one thing of this kind (it costs what it's worth)
  Energy.canAfford = function (energy, kind) {
    return energy >= Energy.valueOf(kind);
  };

  // The new energy total after making one thing of this kind; spending more than we have is a bug
  Energy.afterMaking = function (energy, kind) {
    if (!Energy.canAfford(energy, kind)) throw new Error("Not enough energy to make a " + kind);
    return energy - Energy.valueOf(kind);
  };

  // ---------------------------------------------------------------------------
  // Scenery: which flat tiles get things, stacking, and draining
  // ---------------------------------------------------------------------------
  const Scenery = {};

  // The order kinds are handed tiles in, so the result is the same every time
  const KIND_ORDER = ["tree", "rock", "robot"];

  // How tall a rock is, in studs: the next thing stacked on it sits this much higher
  Scenery.ROCK_HEIGHT = 4;

  // What each kind turns into when one point of energy is drained from it (a tree just goes)
  const DRAINS_TO = { robot: "rock", rock: "tree" };

  // Shuffles a copy of the list with the given random maker, exactly as the Roblox game does
  function shuffled(list, nextRandom) {
    const copy = list.slice();

    // Walk back from the end (counting from 1, as the Roblox code does), swapping with a random earlier one
    for (let i = copy.length; i >= 2; i--) {
      const j = Math.floor(nextRandom() * i) + 1;
      const swap = copy[i - 1];
      copy[i - 1] = copy[j - 1];
      copy[j - 1] = swap;
    }
    return copy;
  }

  // Places scenery on the flat tiles: each kind gets its share of them, at most one thing per tile
  Scenery.place = function (flatTiles, shares, nextRandom) {
    const order = shuffled(flatTiles, nextRandom);
    let nextTile = 0;
    const placed = [];

    // For each kind, hand out its share of tiles off the front of the shuffled list
    for (const kind of KIND_ORDER) {
      const share = shares[kind] || 0;
      const wanted = Math.floor(share * flatTiles.length + 0.5);
      const available = order.length - nextTile;
      const count = Math.min(wanted, available);
      for (let n = 0; n < count; n++) {
        const tile = order[nextTile];
        placed.push({ kind: kind, x: tile.x, z: tile.z, height: tile.height });
        nextTile += 1;
      }
    }
    return placed;
  };

  // True if something can be made on top of this: the bare tile (null) or a rock
  Scenery.canStackOn = function (topKind) {
    if (topKind === null || topKind === undefined) return true;
    return topKind === "rock";
  };

  // How high above the tile the next thing on this stack would sit (kinds run bottom to top)
  Scenery.stackHeight = function (kinds) {
    let height = 0;
    for (const kind of kinds) {
      if (kind === "rock") height += Scenery.ROCK_HEIGHT;
    }
    return height;
  };

  // What a thing becomes after one point is drained from it: robot -> rock -> tree -> nothing (null)
  Scenery.drainedKind = function (kind) {
    return DRAINS_TO[kind] || null;
  };

  // A stack after one point is drained from its top thing (kinds bottom to top; a new list comes back)
  Scenery.drainOnce = function (kinds) {
    const after = kinds.slice();
    if (after.length === 0) return after;
    const becomes = Scenery.drainedKind(after[after.length - 1]);
    if (becomes === null) after.pop();
    else after[after.length - 1] = becomes;
    return after;
  };

  // The tiles from lowest to highest (tiles as high as each other keep their order); a new list comes back
  Scenery.lowestFirst = function (tiles) {
    const indexed = tiles.map(function (tile, index) {
      return { tile: tile, index: index };
    });
    indexed.sort(function (a, b) {
      if (a.tile.height !== b.tile.height) return a.tile.height - b.tile.height;
      return a.index - b.index;
    });
    return indexed.map(function (entry) {
      return entry.tile;
    });
  };

  // True if a tile is within margin squares of the map's edge
  Scenery.isNearEdge = function (tile, tileCount, margin) {
    const nearLowEdge = tile.x <= margin || tile.z <= margin;
    const nearHighEdge = tile.x > tileCount - margin || tile.z > tileCount - margin;
    return nearLowEdge || nearHighEdge;
  };

  // ---------------------------------------------------------------------------
  // Guardian: the rules for the watchers (the Guardian on the top square, and the lesser guards)
  // ---------------------------------------------------------------------------
  const Guardian = {};

  // How wide his view is (90 degrees), how far he turns each time (an eighth of a circle)
  Guardian.VIEW_ANGLE = Math.PI / 2;
  Guardian.TURN_STEP = Math.PI / 4;

  // How long he faces one way before turning, and how long he takes to drain one point, in seconds
  Guardian.TURN_SECONDS = 30;
  Guardian.DRAIN_SECONDS = 2;

  // Things worth this much or less are left alone (trees)
  Guardian.LEAVES_WORTH = 1;

  // A little slack for rounding, so a thing exactly on the edge of his view counts as in it
  const SLACK = 1e-9;

  // True if a kind of thing is a watcher
  Guardian.isWatcher = function (kind) {
    return kind === "guardian" || kind === "guard";
  };

  // Which way he looks for a facing, as x and z. Facing 0 looks along -Z, the way every model faces.
  Guardian.lookDirection = function (facing) {
    return { x: -Math.sin(facing), z: -Math.cos(facing) };
  };

  // The facing that looks along the direction dx, dz
  Guardian.facingToward = function (dx, dz) {
    return Math.atan2(-dx, -dz);
  };

  // True if something dx, dz away from him (flat on the ground) is inside his view cone
  Guardian.inView = function (facing, dx, dz) {
    const distance = Math.sqrt(dx * dx + dz * dz);
    if (distance < 1e-6) return false;
    const look = Guardian.lookDirection(facing);
    const lineUp = (dx * look.x + dz * look.z) / distance;
    return lineUp >= Math.cos(Guardian.VIEW_ANGLE / 2) - SLACK;
  };

  // Rounds a facing to the nearest eighth of a circle
  Guardian.roundToStep = function (facing) {
    return Math.floor(facing / Guardian.TURN_STEP + 0.5) * Guardian.TURN_STEP;
  };

  // The eighth-of-a-circle facing that looks away from something dx, dz from him
  Guardian.facingAwayFrom = function (dx, dz) {
    return Guardian.roundToStep(Guardian.facingToward(-dx, -dz));
  };

  // His facing after one turn; direction is 1 (anticlockwise seen from above) or -1 (clockwise)
  Guardian.turned = function (facing, direction) {
    return facing + direction * Guardian.TURN_STEP;
  };

  // Which way he turns this level, from a random number between 0 and 1
  Guardian.turnDirection = function (randomNumber) {
    return randomNumber < 0.5 ? -1 : 1;
  };

  // True if he drains a thing worth this much (rocks and robots yes, trees no)
  Guardian.wantsToDrain = function (worth) {
    return worth > Guardian.LEAVES_WORTH;
  };

  // True if it's time to turn: long enough facing this way (turnSeconds, the level's own, or the usual 30),
  // and nothing left in view worth draining
  Guardian.shouldTurn = function (secondsSinceTurn, hasWork, turnSeconds) {
    if (hasWork) return false;
    const wait = turnSeconds || Guardian.TURN_SECONDS;
    return secondsSinceTurn >= wait;
  };

  // Drains one point from the player: their new energy, whether a point was taken, and whether they're absorbed
  Guardian.drainPlayer = function (energy) {
    if (energy <= 0) return { energy: 0, taken: false, absorbed: true };
    const after = energy - 1;
    return { energy: after, taken: true, absorbed: after <= 0 };
  };

  // True if a kind blocks the watchers' sight with a box filling its whole square
  Guardian.blocksSight = function (kind) {
    return kind === "tree" || kind === "rock" || kind === "robot";
  };

  // The player's last points of energy, over which the buzz of being drained climbs, and how far it climbs in octaves
  Guardian.URGENT_ENERGY = 10;
  Guardian.URGENT_OCTAVES = 1.5;

  // How high the buzz sounds at this much energy: 1 (as recorded) with more than the last 10 points left,
  // then an even step higher for each point lost, so it sounds more and more urgent
  Guardian.buzzPitch = function (energy) {
    const lost = Math.max(0, Guardian.URGENT_ENERGY - Math.max(0, energy));
    const octaves = Guardian.URGENT_OCTAVES * lost / Guardian.URGENT_ENERGY;
    return Math.pow(2, octaves);
  };

  // True if a watcher has something to drain on a square: kinds = its stack, bottom to top; lowestSeen = the place
  // (0 = the bottom) of the lowest thing he can see. He takes points off the top until one tree is left standing
  // where that lowest thing was: so a tree on top still has to go while he can see a rock under it.
  Guardian.wantsStack = function (kinds, lowestSeen) {
    const topPlace = kinds.length - 1;
    if (topPlace < 0) return false;
    if (topPlace > lowestSeen) return true;
    return Guardian.wantsToDrain(Energy.valueOf(kinds[topPlace]));
  };

  // Picks one item from a list at random (nextRandom gives 0 to 1); null for an empty list
  Guardian.pickOne = function (list, nextRandom) {
    if (list.length === 0) return null;
    const index = Math.floor(nextRandom() * list.length);
    return list[Math.min(index, list.length - 1)];
  };

  // ---------------------------------------------------------------------------
  // Levels: the eight landscapes, each harder than the last
  // ---------------------------------------------------------------------------
  const Levels = {};

  // The levels, easiest first. Level 1 is the tutorial: low hills, lots of trees, and the Guardian asleep
  // (he never turns or drains), with steps shown on the screen. After it, each level is as high or higher,
  // has as few or fewer trees, as many or more guards, and watchers that turn as often or more often.
  // maxHeight: the tallest hill; trees: the share of flat squares with a tree; turnSeconds: how long each
  // watcher faces one way before turning. Since 2026-12-18 (v11) every landscape gets ledges on its hillsides, and
  // only levels 1, 8, 13 and 20 keep their old seeds: the others were picked by tools/step-check.js so every flat
  // square as high as the start has a way up to the top needing no pile over 5 boulders (Steve: "it should not take
  // more than 5 boulders to get the next step up"), with the climb from the start to the top growing from about 12
  // to 25 steps.
  // colours: which of Levels.COLOURS the landscape is drawn in: a shuffled mix, never the same twice in a row.
  Levels.LIST = [
    { number: 1, seed: 1234, maxHeight: 14, trees: 0.35, guards: 0, turnSeconds: 30, colours: "original", tutorial: true },
    { number: 2, seed: 2131, maxHeight: 20, trees: 0.30, guards: 0, turnSeconds: 30, colours: "glow" },
    { number: 3, seed: 3020, maxHeight: 10, trees: 0.27, guards: 0, turnSeconds: 30, colours: "coral" },
    { number: 4, seed: 4106, maxHeight: 12, trees: 0.26, guards: 0, turnSeconds: 28, colours: "glow" },
    { number: 5, seed: 5106, maxHeight: 22, trees: 0.25, guards: 1, turnSeconds: 30, colours: "original" },
    { number: 6, seed: 6126, maxHeight: 23, trees: 0.23, guards: 1, turnSeconds: 28, colours: "coral" },
    { number: 7, seed: 7196, maxHeight: 23, trees: 0.22, guards: 1, turnSeconds: 26, colours: "original" },
    { number: 8, seed: 2112, maxHeight: 24, trees: 0.21, guards: 2, turnSeconds: 28, colours: "glow" },
    { number: 9, seed: 9163, maxHeight: 25, trees: 0.19, guards: 2, turnSeconds: 26, colours: "coral" },
    { number: 10, seed: 10113, maxHeight: 25, trees: 0.19, guards: 2, turnSeconds: 25, colours: "original" },
    { number: 11, seed: 11171, maxHeight: 26, trees: 0.17, guards: 3, turnSeconds: 26, colours: "glow" },
    { number: 12, seed: 12165, maxHeight: 27, trees: 0.15, guards: 3, turnSeconds: 25, colours: "original" },
    { number: 13, seed: 1805, maxHeight: 27, trees: 0.15, guards: 3, turnSeconds: 24, colours: "coral" },
    { number: 14, seed: 14205, maxHeight: 28, trees: 0.15, guards: 3, turnSeconds: 23, colours: "original" },
    { number: 15, seed: 15148, maxHeight: 28, trees: 0.14, guards: 4, turnSeconds: 24, colours: "coral" },
    { number: 16, seed: 16161, maxHeight: 29, trees: 0.14, guards: 4, turnSeconds: 23, colours: "glow" },
    { number: 17, seed: 17200, maxHeight: 29, trees: 0.13, guards: 4, turnSeconds: 22, colours: "original" },
    { number: 18, seed: 18201, maxHeight: 30, trees: 0.13, guards: 4, turnSeconds: 21, colours: "coral" },
    { number: 19, seed: 19114, maxHeight: 30, trees: 0.12, guards: 5, turnSeconds: 22, colours: "glow" },
    { number: 20, seed: 2002, maxHeight: 30, trees: 0.12, guards: 5, turnSeconds: 21, colours: "original" },
    { number: 21, seed: 21114, maxHeight: 31, trees: 0.11, guards: 5, turnSeconds: 20, colours: "glow" },
    { number: 22, seed: 22199, maxHeight: 31, trees: 0.11, guards: 5, turnSeconds: 19, colours: "coral" },
    { number: 23, seed: 23135, maxHeight: 32, trees: 0.10, guards: 6, turnSeconds: 19, colours: "original" },
    { number: 24, seed: 24162, maxHeight: 32, trees: 0.10, guards: 6, turnSeconds: 18, colours: "coral" },
    { number: 25, seed: 25169, maxHeight: 32, trees: 0.08, guards: 6, turnSeconds: 16, colours: "glow" },
    { number: 26, shape: "central", seed: 26001, maxHeight: 32, trees: 0.08, guards: 6, turnSeconds: 16, colours: "original" },
    { number: 27, shape: "valleys", seed: 27008, maxHeight: 32, trees: 0.08, guards: 6, turnSeconds: 16, colours: "coral" },
    { number: 28, seed: 28093, maxHeight: 33, trees: 0.08, guards: 6, turnSeconds: 16, colours: "glow" },
    { number: 29, shape: "pillars", seed: 29085, maxHeight: 33, trees: 0.08, guards: 6, turnSeconds: 16, colours: "coral" },
    { number: 30, shape: "central", seed: 30014, maxHeight: 33, trees: 0.08, guards: 6, turnSeconds: 16, colours: "original" },
    { number: 31, shape: "valleys", seed: 31081, maxHeight: 33, trees: 0.08, guards: 6, turnSeconds: 15, colours: "glow" },
    { number: 32, seed: 32024, maxHeight: 33, trees: 0.08, guards: 6, turnSeconds: 15, colours: "original" },
    { number: 33, shape: "pillars", seed: 33103, maxHeight: 34, trees: 0.07, guards: 6, turnSeconds: 15, colours: "coral" },
    { number: 34, shape: "central", seed: 34072, maxHeight: 34, trees: 0.07, guards: 6, turnSeconds: 15, colours: "glow" },
    { number: 35, shape: "valleys", seed: 35067, maxHeight: 34, trees: 0.07, guards: 6, turnSeconds: 15, colours: "original" },
    { number: 36, seed: 36014, maxHeight: 34, trees: 0.07, guards: 6, turnSeconds: 15, colours: "coral" },
    { number: 37, shape: "pillars", seed: 37004, maxHeight: 34, trees: 0.07, guards: 6, turnSeconds: 15, colours: "glow" },
    { number: 38, shape: "central", seed: 38082, maxHeight: 34, trees: 0.07, guards: 6, turnSeconds: 15, colours: "coral" },
    { number: 39, shape: "valleys", seed: 39049, maxHeight: 34, trees: 0.07, guards: 6, turnSeconds: 15, colours: "original" },
    { number: 40, shape: "spiral", seed: 40014, maxHeight: 34, trees: 0.07, guards: 6, turnSeconds: 15, colours: "glow" },
    { number: 41, shape: "pillars", seed: 41052, maxHeight: 35, trees: 0.07, guards: 7, turnSeconds: 14, colours: "coral" },
    { number: 42, seed: 42005, maxHeight: 35, trees: 0.06, guards: 7, turnSeconds: 14, colours: "original" },
    { number: 43, shape: "valleys", seed: 43060, maxHeight: 35, trees: 0.06, guards: 7, turnSeconds: 13, colours: "glow" },
    { number: 44, shape: "central", seed: 44075, maxHeight: 35, trees: 0.06, guards: 7, turnSeconds: 13, colours: "original" },
    { number: 45, shape: "pillars", seed: 45082, maxHeight: 35, trees: 0.06, guards: 7, turnSeconds: 13, colours: "coral" },
    { number: 46, shape: "valleys", seed: 46078, maxHeight: 36, trees: 0.06, guards: 8, turnSeconds: 12, colours: "glow" },
    { number: 47, seed: 47080, maxHeight: 36, trees: 0.05, guards: 8, turnSeconds: 12, colours: "coral" },
    { number: 48, shape: "central", seed: 48051, maxHeight: 36, trees: 0.05, guards: 8, turnSeconds: 12, colours: "original" },
    { number: 49, shape: "pillars", seed: 49043, maxHeight: 36, trees: 0.05, guards: 8, turnSeconds: 11, colours: "glow" },
    { number: 50, shape: "valleys", seed: 50024, maxHeight: 36, trees: 0.05, guards: 8, turnSeconds: 11, colours: "coral" },
  ];
  Levels.COUNT = Levels.LIST.length;

  // The sets of landscape colours (Steve picked these three from twelve, 2026-12-19): the two colours of the flat
  // squares, the slopes facing the sun and the ones in shade, and the walls round the edge
  Levels.COLOURS = {
    original: { flatLight: 0xe2d65c, flatDark: 0x3a4aa8, slopeLit: 0xb05434, slopeShade: 0x28285c, edgeWall: 0x1e1e3c },
    coral: { flatLight: 0xffa592, flatDark: 0x43c4bb, slopeLit: 0x2f8f9c, slopeShade: 0x214f6e, edgeWall: 0x153045 },
    glow: { flatLight: 0x40e6cd, flatDark: 0x4a3399, slopeLit: 0xe0509c, slopeShade: 0x261a52, edgeWall: 0x140d30 },
  };

  // A guard stands at least this many squares from the Guardian and every other guard, and this far from the edge
  Levels.GUARD_APART = 6;
  Levels.GUARD_EDGE_MARGIN = 2;

  // The level with this number; an unknown number is a bug
  Levels.get = function (number) {
    const level = Levels.LIST[number - 1];
    if (!level) throw new Error("No level " + number);
    return level;
  };

  // The number of the level after this one, or null after the last
  Levels.nextAfter = function (number) {
    if (number >= Levels.COUNT) return null;
    return number + 1;
  };

  // How far apart two squares are, counting a diagonal step as one
  function squaresApart(ax, az, bx, bz) {
    return Math.max(Math.abs(ax - bx), Math.abs(az - bz));
  }

  // How high each guard stands, in turn, as a share of the way from the lowest flat square to the top:
  // some about halfway up, some higher (Steve, 2026-12-18: "put some lower, some are half the height up")
  Levels.GUARD_HEIGHTS = [0.5, 0.8, 0.55, 0.7, 0.45, 0.85];

  // True if a square is fine for a guard: not the top, away from the edge, the Guardian and the guards picked so far
  function fitsGuard(tile, tileCount, targetX, targetZ, picked) {
    const isTarget = tile.x === targetX && tile.z === targetZ;
    const nearEdge = Scenery.isNearEdge(tile, tileCount, Levels.GUARD_EDGE_MARGIN);
    const farFromGuardian = squaresApart(tile.x, tile.z, targetX, targetZ) >= Levels.GUARD_APART;
    const farFromOthers = picked.every(function (other) {
      return squaresApart(tile.x, tile.z, other.x, other.z) >= Levels.GUARD_APART;
    });
    return !isTarget && !nearEdge && farFromGuardian && farFromOthers;
  }

  // The phone version's guards' squares: each guard in turn on the free square nearest his share of the height
  // (GUARD_HEIGHTS), spread out, away from the Guardian and the edge. topHeight = the top square's height
  Levels.spreadGuardSquares = function (flatTiles, tileCount, targetX, targetZ, count, topHeight) {
    const lowest = flatTiles.reduce(function (low, tile) { return Math.min(low, tile.height); }, topHeight);
    const picked = [];

    // For each guard: the wanted height, then the fitting square nearest it (nearest the corner if as near)
    for (let n = 0; n < count; n++) {
      const share = Levels.GUARD_HEIGHTS[n % Levels.GUARD_HEIGHTS.length];
      const wanted = lowest + share * (topHeight - lowest);
      let best = null;
      for (const tile of flatTiles) {
        if (!fitsGuard(tile, tileCount, targetX, targetZ, picked)) continue;
        const off = Math.abs(tile.height - wanted);
        const better = best === null || off < best.off || (off === best.off && (tile.x < best.tile.x || (tile.x === best.tile.x && tile.z < best.tile.z)));
        if (better) best = { tile: tile, off: off };
      }
      if (best === null) break;
      picked.push(best.tile);
    }
    return picked;
  };

  // Picks the guards' squares the Roblox game's way: the highest flat squares, spread out, away from the Guardian and
  // the edge (kept so the tests can check the Roblox levels; the phone version uses spreadGuardSquares)
  Levels.guardSquares = function (flatTiles, tileCount, targetX, targetZ, count) {
    // Highest first; as high as each other, nearest the corner first
    const order = flatTiles.slice().sort(function (a, b) {
      if (a.height !== b.height) return b.height - a.height;
      if (a.x !== b.x) return a.x - b.x;
      return a.z - b.z;
    });

    // For each square, take it if it fits, until there are enough
    const picked = [];
    for (const tile of order) {
      if (picked.length >= count) break;
      const isTarget = tile.x === targetX && tile.z === targetZ;
      const nearEdge = Scenery.isNearEdge(tile, tileCount, Levels.GUARD_EDGE_MARGIN);
      const farFromGuardian = squaresApart(tile.x, tile.z, targetX, targetZ) >= Levels.GUARD_APART;
      const farFromOthers = picked.every(function (other) {
        return squaresApart(tile.x, tile.z, other.x, other.z) >= Levels.GUARD_APART;
      });
      if (!isTarget && !nearEdge && farFromGuardian && farFromOthers) picked.push(tile);
    }
    return picked;
  };

  // How many watchers a level has, in words, e.g. "1 watcher" or "4 watchers": the Guardian and every guard
  // (on screen they are all just watchers, since 2026-12-19)
  Levels.watcherCount = function (level) {
    const count = 1 + level.guards;
    const word = count === 1 ? " watcher" : " watchers";
    return count + word;
  };

  // The words shown when a level starts, e.g. "LEVEL 5 OF 25: 2 WATCHERS", or "LEVEL 1 OF 25: TUTORIAL"
  Levels.title = function (number) {
    const level = Levels.get(number);
    const words = "LEVEL " + number + " OF " + Levels.COUNT;
    if (level.tutorial) return words + ": TUTORIAL";
    return words + ": " + Levels.watcherCount(level).toUpperCase();
  };

  // The words on a level's button in the level picker, e.g. "10: 3 watchers"; the tutorial says so after the count
  Levels.listing = function (number) {
    const level = Levels.get(number);
    const twoDigits = number < 10 ? "0" + number : String(number);
    const words = twoDigits + ": " + Levels.watcherCount(level);
    if (level.tutorial) return words + " (tutorial)";
    return words;
  };

  // ---------------------------------------------------------------------------
  // Tutorial: the steps shown on level 1, each ticked off when the player first does it, in any order.
  // The step shown is the first one not yet done. Each has words for a mouse and for a phone.
  // ---------------------------------------------------------------------------
  const Tutorial = {};

  Tutorial.STEPS = [
    {
      done: "looked",
      mouse: "Look around: push the pointer to a screen edge, or use the arrow keys",
      touch: "Look around: drag the landscape with one finger",
    },
    {
      done: "absorbedTree",
      mouse: "Point at a tree whose ground you can see and hold the left button until the tree is gone. It joins your energy, the row of trees at the top",
      touch: "Turn until the cross is on a tree whose ground you can see, then hold ABSORB until the tree is gone. It joins your energy, the row of trees at the top",
    },
    {
      done: "madeRobot",
      mouse: "Right click a flat square higher up and pick Robot (costs 3)",
      touch: "Put the cross on a flat square higher up and tap ROBOT (costs 3)",
    },
    {
      done: "moved",
      mouse: "Right click your new robot and pick Move into robot. You look out from up there now",
      touch: "Put the cross on your new robot (or its square) and tap TELEPORT. You look out from up there now",
    },
    {
      done: "madeTree",
      mouse: "Watchers can't see through trees. Right click a flat square between you and the watcher on the top square and pick Tree (costs 1). Use one or more as a screen to hide behind when a watcher looks your way",
      touch: "Watchers can't see through trees. Put the cross on a flat square between you and the watcher on the top square and tap TREE (costs 1). Use one or more as a screen to hide behind when a watcher looks your way",
    },
    {
      done: "absorbedGuardian",
      mouse: "To win a level you must destroy all the watchers. Here there is only one: climb until you can see him on the top square, by the red beam. Once you can see the ground he stands on, hold the left button on him until he is gone",
      touch: "To win a level you must destroy all the watchers. Here there is only one: climb until you can see him on the top square, by the red beam. Once you can see the ground he stands on, put the cross on him and hold ABSORB until he is gone",
    },
    {
      done: "won",
      // On later levels every other watcher must be absorbed too before the top square wins (the tutorial has only one)
      mouse: "With all the watchers gone, finish on the level's highest point: make a robot on the top square, where he stood, and move into it",
      touch: "With all the watchers gone, finish on the level's highest point: tap ROBOT on the top square, where he stood, then TELEPORT into it",
    },
  ];
  Tutorial.COUNT = Tutorial.STEPS.length;

  // Shown under the step while the tutorial is on, and once it's finished
  Tutorial.ASLEEP = "The watcher is asleep on this level";
  Tutorial.WELL_DONE = "Well done! On every level, destroy all the watchers, then finish on the highest point. From now on they turn: if one sees you, he drains your energy. Stay out of the hatched views, or hide behind trees";

  // A fresh tutorial: nothing done yet
  Tutorial.start = function () {
    return Tutorial.STEPS.map(function () { return false; });
  };

  // What a game event means for the tutorial, or null: a tree taken in, a robot or tree made by the player,
  // moving into a robot, the Guardian taken in, winning. (Events from building the level don't count.)
  Tutorial.happened = function (event) {
    const kind = event.thing ? event.thing.kind : null;
    if (event.type === "remove" && kind === "tree") return "absorbedTree";
    if (event.type === "remove" && kind === "guardian") return "absorbedGuardian";
    if (event.type === "made" && kind === "robot") return "madeRobot";
    if (event.type === "made" && kind === "tree") return "madeTree";
    if (event.type === "body") return "moved";
    if (event.type === "win") return "won";
    return null;
  };

  // Ticks off the step that something done finishes; true if that was news
  Tutorial.mark = function (done, happened) {
    const index = Tutorial.STEPS.findIndex(function (step) { return step.done === happened; });
    if (index === -1 || done[index]) return false;
    done[index] = true;

    // Winning ends the tutorial, whatever was skipped on the way (you can win without hiding)
    if (happened === "won") done.fill(true);
    return true;
  };

  // The number (from 0) of the step to show: the first not yet done, or null once all are done
  Tutorial.current = function (done) {
    const index = done.indexOf(false);
    return index === -1 ? null : index;
  };

  // ---------------------------------------------------------------------------
  // Pause: a game clock that stops while the game is paused
  // ---------------------------------------------------------------------------
  const Pause = {};

  // A new clock, running
  Pause.newClock = function () {
    return { pausedSince: null, pausedTotal: 0 };
  };

  // True while the clock is stopped
  Pause.isPaused = function (clock) {
    return clock.pausedSince !== null;
  };

  // Stops or starts the clock at real time now; asking for what it already is changes nothing
  Pause.setPaused = function (clock, paused, now) {
    if (paused) {
      if (clock.pausedSince === null) clock.pausedSince = now;
      return;
    }
    if (clock.pausedSince !== null) {
      clock.pausedTotal += now - clock.pausedSince;
      clock.pausedSince = null;
    }
  };

  // The game time at real time now: real time less every pause (the current one too)
  Pause.gameTime = function (clock, now) {
    const current = clock.pausedSince !== null ? now - clock.pausedSince : 0;
    return now - clock.pausedTotal - current;
  };

  // ---------------------------------------------------------------------------
  // Progress: the highest level reached, kept between visits
  // ---------------------------------------------------------------------------
  const Progress = {};

  // True if a value is a whole level number we have
  function isLevelNumber(value) {
    return typeof value === "number" && value === Math.floor(value) && value >= 1 && value <= Levels.COUNT;
  }

  // The highest level reached, from what was saved; nothing saved (or anything odd) means level 1
  Progress.fromSaved = function (saved) {
    const number = typeof saved === "string" && saved.trim() !== "" ? Number(saved) : saved;
    return isLevelNumber(number) ? number : 1;
  };

  // The highest level reached once the player has got to a level (never goes down)
  Progress.afterReaching = function (best, level) {
    return Math.min(Math.max(best, level), Levels.COUNT);
  };

  // True if a player whose highest level is best may pick this level
  Progress.canPick = function (best, level) {
    return isLevelNumber(level) && level <= best;
  };

  // The levels the player can pick, in order: 1 up to the highest reached
  Progress.choices = function (best) {
    const list = [];
    for (let level = 1; level <= Progress.fromSaved(best); level++) list.push(level);
    return list;
  };

  const Rules = { Version, Energy, Scenery, Guardian, Levels, Tutorial, Pause, Progress };
  if (typeof module !== "undefined" && module.exports) module.exports = Rules;
  else root.Rules = Rules;
})(this);
