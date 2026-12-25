// Tests for the landscape, including a check that the Roblox game's eight levels come out exactly as in Roblox.
// Run: node tests/landscape.test.js
// The Roblox numbers (tests/fixtures/roblox-levels.json) were made by running the Roblox game's own
// Landscape, Levels and Scenery code in Lune: corner heights, the top square, the guards' and trees' squares.
const { test, check, finish } = require("./kit.js");
const Landscape = require("../js/landscape.js");
const { Levels, Scenery } = require("../js/rules.js");
const roblox = require("./fixtures/roblox-levels.json");

const SIZE = 32;

test("makes a square map of the right size, whole heights between 0 and the most", function () {
  const heights = Landscape.generate(33, 8, 1984);
  check(heights.length === 34 && heights[33].length === 34, "size");
  for (let x = 1; x <= 33; x++) for (let z = 1; z <= 33; z++) {
    const h = heights[x][z];
    check(h === Math.floor(h) && h >= 0 && h <= 8, "height " + h + " at " + x + "," + z);
  }
});

test("same seed gives the same landscape; different seeds differ", function () {
  const a = Landscape.generate(16, 6, 42), b = Landscape.generate(16, 6, 42), c = Landscape.generate(16, 6, 43);
  let same = true, differ = false;
  for (let x = 1; x <= 16; x++) for (let z = 1; z <= 16; z++) {
    if (a[x][z] !== b[x][z]) same = false;
    if (a[x][z] !== c[x][z]) differ = true;
  }
  check(same && differ);
});

test("refuses a size below 1, and a landscape with no flat tile", function () {
  let threw = false;
  try { Landscape.generate(0, 5, 1); } catch (e) { threw = true; }
  check(threw, "size 0");
  threw = false;
  try { Landscape.findTopTile([null, [null, 0, 1], [null, 1, 2]], 1); } catch (e) { threw = true; }
  check(threw, "no flat tile");
});

test("a tile with four level corners is flat; uneven ones are two triangles at the lowest corner's height", function () {
  const flat = Landscape.tileShape([null, [null, 3, 3], [null, 3, 3]], 1, 1);
  check(flat.flat && flat.height === 3 && flat.triangles.length === 0, "flat");
  const sloped = Landscape.tileShape([null, [null, 0, 1], [null, 1, 2]], 1, 1);
  check(!sloped.flat && sloped.triangles.length === 2 && sloped.height === 0, "sloped");
});

test("no slope steeper than 3 steps, and no flat half-square anywhere (300 landscapes)", function () {
  for (let seed = 1; seed <= 300; seed++) {
    const corners = Landscape.generate(SIZE + 1, 20, seed);
    for (let x = 1; x <= SIZE; x++) for (let z = 1; z <= SIZE; z++) {
      check(Math.abs(corners[x][z] - corners[x + 1][z]) <= 3 && Math.abs(corners[x][z] - corners[x][z + 1]) <= 3, "cliff at seed " + seed);
      const shape = Landscape.tileShape(corners, x, z);
      for (const tri of shape.triangles) {
        const hs = tri.map(c => corners[x + c.dx][z + c.dz]);
        check(!(hs[0] === hs[1] && hs[1] === hs[2]), "flat half-square at seed " + seed + " tile " + x + "," + z);
      }
    }
  }
});

test("the top tile is the highest flat tile", function () {
  const corners = Landscape.generate(SIZE + 1, 20, 2026);
  const top = Landscape.findTopTile(corners, SIZE);
  for (const tile of Landscape.flatTiles(corners, SIZE, 0, 0)) check(tile.height <= top.height, "higher flat tile");
});

test("flat tiles leaves out the skipped tile and every slope", function () {
  const corners = Landscape.generate(SIZE + 1, 20, 2026);
  const top = Landscape.findTopTile(corners, SIZE);
  const tiles = Landscape.flatTiles(corners, SIZE, top.x, top.z);
  check(!tiles.some(t => t.x === top.x && t.z === top.z), "skipped tile listed");
  check(tiles.every(t => Landscape.tileShape(corners, t.x, t.z).flat), "slope listed");
});

// The Roblox game's eight levels (the phone version has its own 25, in rules.js): the landscape code must still
// make exactly the Roblox game's landscapes from them
const ROBLOX_LEVELS = [
  { number: 1, seed: 2026, maxHeight: 20, trees: 0.30, guards: 0 },
  { number: 2, seed: 1066, maxHeight: 21, trees: 0.27, guards: 0 },
  { number: 3, seed: 1815, maxHeight: 22, trees: 0.25, guards: 1 },
  { number: 4, seed: 1969, maxHeight: 23, trees: 0.23, guards: 1 },
  { number: 5, seed: 2112, maxHeight: 24, trees: 0.21, guards: 2 },
  { number: 6, seed: 8086, maxHeight: 25, trees: 0.19, guards: 2 },
  { number: 7, seed: 6502, maxHeight: 26, trees: 0.17, guards: 3 },
  { number: 8, seed: 1984, maxHeight: 28, trees: 0.15, guards: 3 },
];
ROBLOX_LEVELS.forEach(function (level) {
  test("Roblox level " + level.number + " is exactly the Roblox game's landscape, target, guards and trees", function () {
    const want = roblox[level.number - 1];
    const corners = Landscape.generate(SIZE + 1, level.maxHeight, level.seed);
    for (let x = 1; x <= SIZE + 1; x++) for (let z = 1; z <= SIZE + 1; z++) {
      check(corners[x][z] === want.corners[x - 1][z - 1], "height differs at " + x + "," + z);
    }
    const top = Landscape.findTopTile(corners, SIZE);
    check(top.x === want.target[0] && top.z === want.target[1] && top.height === want.target[2], "target " + JSON.stringify(top));
    const candidates = Landscape.flatTiles(corners, SIZE, top.x, top.z);
    const guards = Levels.guardSquares(candidates, SIZE, top.x, top.z, level.guards);
    const wantGuards = Array.isArray(want.guards) ? want.guards : []; // Lune writes an empty list as {}
    check(JSON.stringify(guards.map(s => [s.x, s.z])) === JSON.stringify(wantGuards), "guards");
    const free = candidates.filter(t => !guards.some(s => s.x === t.x && s.z === t.z));
    const trees = Scenery.place(free, { tree: level.trees }, Landscape.makeRandom(level.seed + 1));
    check(JSON.stringify(trees.map(t => [t.x, t.z])) === JSON.stringify(want.trees), "trees");
  });
});

// Ledges: the phone version adds flat squares on long hillsides, without making cliffs
test("ledges add flat squares on hillsides, leave no cliff, and leave the Roblox landscape itself alone", function () {
  for (const level of Levels.LIST) {
    const plain = Landscape.generate(SIZE + 1, level.maxHeight, level.seed);
    const plainFlats = Landscape.flatTiles(plain, SIZE, 0, 0).length;
    const corners = Landscape.forLevel(SIZE + 1, level.maxHeight, level.seed, level.shape);
    const flats = Landscape.flatTiles(corners, SIZE, 0, 0).length;
    check(level.shape || flats >= plainFlats, "level " + level.number + ": fewer flat squares");
    for (let x = 1; x <= SIZE; x++) for (let z = 1; z <= SIZE; z++) {
      check(Math.abs(corners[x][z] - corners[x + 1][z]) <= 3 && Math.abs(corners[x][z] - corners[x][z + 1]) <= 3, "cliff on level " + level.number);
    }
    const again = Landscape.generate(SIZE + 1, level.maxHeight, level.seed);
    check(JSON.stringify(again) === JSON.stringify(plain), "generate changed");
  }
});

test("a long even slope gets a ledge within 2 squares of every square", function () {
  // A slope rising 1 step per corner along x: no flat square at all before
  const corners = [];
  for (let x = 1; x <= 13; x++) { corners[x] = []; for (let z = 1; z <= 13; z++) corners[x][z] = x; }
  check(Landscape.flatTiles(corners, 12, 0, 0).length === 0, "flat before");
  Landscape.addLedges(corners, 13);
  const flats = Landscape.flatTiles(corners, 12, 0, 0);
  for (let x = 1; x <= 12; x++) for (let z = 1; z <= 12; z++) {
    check(flats.some(t => Math.abs(t.x - x) <= 2 && Math.abs(t.z - z) <= 2), "no ledge near " + x + "," + z);
  }
});

// The top square is the only highest place (Steve): the watcher on it stands above everything else
test("on every level nowhere else is as high as the top square, sloping squares included", function () {
  for (const level of Levels.LIST) {
    const corners = Landscape.forLevel(SIZE + 1, level.maxHeight, level.seed, level.shape);
    const top = Landscape.findTopTile(corners, SIZE);
    for (let x = 1; x <= SIZE + 1; x++) for (let z = 1; z <= SIZE + 1; z++) {
      const ownCorner = (x === top.x || x === top.x + 1) && (z === top.z || z === top.z + 1);
      check(ownCorner || corners[x][z] < top.height, "level " + level.number + ": " + x + "," + z + " is as high as the top");
    }
  }
});

test("raising the top leaves a landscape alone when its top is already the only highest place", function () {
  // Flat ground with one raised square in the middle, then a second one just as high
  const flatWithHill = function (hills) {
    const corners = [];
    for (let x = 1; x <= 9; x++) { corners[x] = []; for (let z = 1; z <= 9; z++) corners[x][z] = 0; }
    for (const at of hills) for (const dx of [0, 1]) for (const dz of [0, 1]) corners[at + dx][at + dz] = 2;
    return corners;
  };
  check(Landscape.findTopTile(Landscape.raiseTop(flatWithHill([2]), 9), 8).height === 2, "one hill: unchanged");
  check(Landscape.findTopTile(Landscape.raiseTop(flatWithHill([2, 6]), 9), 8).height === 3, "two hills: the top goes up one");
});

// Shaped landscapes (Steve, 2026-12-25): the same every time, and shaped as named
function shaped(name, seed) {
  return Landscape.forLevel(SIZE + 1, 32, seed, name);
}
function averageHeight(corners, inside) {
  let total = 0, count = 0;
  for (let x = 1; x <= SIZE + 1; x++) for (let z = 1; z <= SIZE + 1; z++) {
    if (!inside(x, z)) continue;
    total += corners[x][z];
    count += 1;
  }
  return total / count;
}
const fromMiddle = (x, z) => Math.hypot(x - (SIZE + 2) / 2, z - (SIZE + 2) / 2);

test("a shaped landscape is the same every time for the same seed", function () {
  for (const name of ["central", "valleys", "pillars", "spiral"]) {
    check(JSON.stringify(shaped(name, 77)) === JSON.stringify(shaped(name, 77)), name);
  }
});
test("the middle mountain and the spiral are much higher in the middle than near the edges", function () {
  for (const name of ["central", "spiral"]) {
    const corners = shaped(name, 77);
    const middle = averageHeight(corners, (x, z) => fromMiddle(x, z) < 5);
    const edges = averageHeight(corners, (x, z) => fromMiddle(x, z) > 15);
    check(middle > edges + 12, name + ": middle " + middle.toFixed(1) + ", edges " + edges.toFixed(1));
  }
});
test("the top square of a middle mountain is near the middle", function () {
  const corners = shaped("central", 77);
  const top = Landscape.findTopTile(corners, SIZE);
  check(fromMiddle(top.x, top.z) < 6, top.x + "," + top.z);
});
test("an unknown shape is a bug", function () {
  let refused = false;
  try { shaped("volcano", 1); } catch (e) { refused = true; }
  check(refused);
});
test("the hills levels are unchanged by the shapes: no shape gives the old landscape", function () {
  const level = Levels.get(25);
  const plain = Landscape.generate(SIZE + 1, level.maxHeight, level.seed);
  Landscape.addLedges(plain, SIZE + 1);
  Landscape.raiseTop(plain, SIZE + 1);
  check(JSON.stringify(plain) === JSON.stringify(Landscape.forLevel(SIZE + 1, level.maxHeight, level.seed)));
});

// Every level of this version builds properly
Levels.LIST.forEach(function (level) {
  test("level " + level.number + " has room for all its guards", function () {
    const corners = Landscape.forLevel(SIZE + 1, level.maxHeight, level.seed, level.shape);
    const top = Landscape.findTopTile(corners, SIZE);
    const candidates = Landscape.flatTiles(corners, SIZE, top.x, top.z);
    const guards = Levels.guardSquares(candidates, SIZE, top.x, top.z, level.guards);
    check(guards.length === level.guards, guards.length + " of " + level.guards + " guards");
  });
});

finish();
