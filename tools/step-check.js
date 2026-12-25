// step-check: can every flat square of a level (at least as high as the start) reach the top square in steps that each need a pile of no more than
// 5 boulders (Steve, 2026-12-18: "it should not take more than 5 boulders to get the next step up")? Going down or
// across on the way is fine. Trees, watchers and energy are left out: this is about the landscape (energy is
// tools/check-levels.js's job). Run: node tools/step-check.js [level numbers...]   (SEED=1234 tries a landscape)
const Landscape = require("../js/landscape.js");
const Geometry = require("../js/geometry.js");
const { Levels } = require("../js/rules.js");
const Game = require("../js/game.js");

// The tallest pile a step may need, and how far away (in squares) a player may build: distance matters less
const MAX_ROCKS = 5;
const REACH = 10;

// How far above a square's ground we look, so the line just clears it
const ABOVE_GROUND = 0.3;

// Nothing stands anywhere: only the landscape blocks sight
function nothingOn() {
  return null;
}

// How many squares apart two tiles are
function apart(a, b) {
  return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.z - b.z) * (a.z - b.z));
}

// The level's landscape, as the game builds it
function landscapeOf(level) {
  const size = Geometry.LANDSCAPE_SIZE;
  const heights = Landscape.forLevel(size + 1, level.maxHeight, level.seed, level.shape);
  return {
    terrain: Geometry.makeTerrain(heights, size),
    flats: Landscape.flatTiles(heights, size, 0, 0),
    top: Landscape.findTopTile(heights, size),
  };
}

// The flat squares whose ground eyes on a pile of rocks on this tile would see, within reach
function seenFrom(land, tile, rocks) {
  const base = Geometry.tileTop(tile.x, tile.z, tile.height);
  const eye = { x: base.x, y: base.y + rocks * Geometry.STEP_HEIGHT + Geometry.EYE_HEIGHT, z: base.z };
  const seen = [];
  for (const other of land.flats) {
    if (other === tile || apart(other, tile) > REACH) continue;
    const top = Geometry.tileTop(other.x, other.z, other.height);
    const ground = { x: top.x, y: top.y + ABOVE_GROUND, z: top.z };
    if (ground.y >= eye.y) continue;
    if (Geometry.canSee(land.terrain, nothingOn, eye, ground, {})) seen.push(other);
  }
  return seen;
}

// The flat squares that can't reach the top this way. From a square you can go to any square whose ground is seen
// from a robot on a pile of up to MAX_ROCKS on a square you can see the ground of (the pile is only a stepping stone).
function stuckSquares(level) {
  const land = landscapeOf(level);
  const index = new Map(land.flats.map(function (tile, i) { return [tile, i]; }));

  // For each flat square and pile height, what it sees
  const views = land.flats.map(function (tile) {
    const byRocks = [];
    for (let rocks = 0; rocks <= MAX_ROCKS; rocks++) byRocks.push(seenFrom(land, tile, rocks));
    return byRocks;
  });

  // For each square, where it can step to: through each square it sees, each pile height there
  const nextFrom = land.flats.map(function (tile, i) {
    const next = new Set();
    for (const pileSquare of views[i][0]) {
      const pileViews = views[index.get(pileSquare)];
      for (const view of pileViews) for (const goal of view) next.add(index.get(goal));
    }
    return next;
  });

  // Which squares can reach the top: the top, then any square with a step to one that can, until nothing changes
  const topIndex = land.flats.findIndex(function (t) { return t.x === land.top.x && t.z === land.top.z; });
  const reaches = land.flats.map(function () { return false; });
  reaches[topIndex] = true;
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < land.flats.length; i++) {
      if (reaches[i]) continue;
      for (const j of nextFrom[i]) {
        if (reaches[j]) { reaches[i] = true; changed = true; break; }
      }
    }
  }
  const stuck = land.flats.filter(function (tile, i) { return !reaches[i]; });

  // Where the player starts (as the game picks it, trees and all); traps = stuck squares as high as that or higher,
  // the ones a player climbing up could end up on with nowhere to go (low pits they'd have to climb down into)
  const start = startSquare(level);
  const traps = stuck.filter(function (tile) { return tile.height >= start.height; });
  const startStuck = stuck.some(function (tile) { return tile.x === start.x && tile.z === start.z; });
  return { flats: land.flats.length, stuck: stuck, traps: traps, start: start, startStuck: startStuck, top: land.top };
}

// The player's start square for a level, with the level's own numbers (so a tried seed works too)
function startSquare(level) {
  const saved = Levels.LIST[level.number - 1];
  Levels.LIST[level.number - 1] = Object.assign({}, saved, level);
  const game = new Game({ random: function () { return 0.5; } });
  game.startLevel(level.number);
  Levels.LIST[level.number - 1] = saved;
  return game.startTile;
}

// Run from the command line: each level asked for (or all of them)
function main() {
  const asked = process.argv.slice(2).map(Number).filter(Boolean);
  const numbers = asked.length > 0 ? asked : Levels.LIST.map(function (l) { return l.number; });
  for (const number of numbers) {
    const level = Object.assign({}, Levels.get(number));
    if (process.env.SEED) level.seed = Number(process.env.SEED);
    const started = Date.now();
    const result = stuckSquares(level);
    const where = result.traps.map(function (t) { return t.x + "," + t.z + " (" + t.height + ")"; }).join("  ");
    const startWords = result.startStuck ? "START STUCK, " : "";
    console.log("Level " + number + " (seed " + level.seed + ", start " + result.start.height + ", top " + result.top.height + "): " + startWords + result.stuck.length + " stuck, " + result.traps.length + " traps " + where + " [" + (Date.now() - started) + " ms]");
  }
}

if (require.main === module && process.argv[2] !== "find") main();
module.exports = { stuckSquares: stuckSquares, MAX_ROCKS: MAX_ROCKS, REACH: REACH };

// Seed search: node tools/step-check.js find <level> <first seed> <how many>: seeds with no traps, start not stuck
if (require.main === module && process.argv[2] === "find") {
  const number = Number(process.argv[3]);
  const first = Number(process.argv[4]);
  const count = Number(process.argv[5] || 50);
  for (let seed = first; seed < first + count; seed++) {
    const level = Object.assign({}, Levels.get(number), { seed: seed });
    const result = stuckSquares(level);
    if (result.traps.length === 0 && !result.startStuck) {
      console.log("seed " + seed + ": start " + result.start.height + ", top " + result.top.height + ", climb " + (result.top.height - result.start.height) + ", " + result.flats + " flat squares, " + result.stuck.length + " low pits");
    }
  }
}
