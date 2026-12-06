// Tests for the plain rules (ported from the Roblox game's Lune tests). Run: node tests/rules.test.js
const { test, check, near, finish } = require("./kit.js");
const { Version, Energy, Scenery, Guardian, Levels, Pause, Progress } = require("../js/rules.js");
const Landscape = require("../js/landscape.js");
const Shapes = require("../js/shapes.js");

// ---- Version
test("the version shows as v and its number", function () {
  check(Version.label() === "v" + Version.NUMBER, Version.label());
});

// ---- Energy
test("things are worth tree 1, rock 2, robot 3, sentry 4, Guardian 5", function () {
  check(Energy.valueOf("tree") === 1 && Energy.valueOf("rock") === 2 && Energy.valueOf("robot") === 3);
  check(Energy.valueOf("sentry") === 4 && Energy.valueOf("guardian") === 5);
});
test("an unknown kind is an error", function () {
  let threw = false;
  try { Energy.valueOf("dragon"); } catch (e) { threw = true; }
  check(threw, "should throw");
});
test("energy starts at 10", function () { check(Energy.START === 10); });
test("making costs what the thing is worth, and needs enough energy", function () {
  check(Energy.afterMaking(10, "robot") === 7, "robot");
  check(Energy.canAfford(3, "robot") && !Energy.canAfford(2, "robot"), "afford");
  let threw = false;
  try { Energy.afterMaking(1, "rock"); } catch (e) { threw = true; }
  check(threw, "overspending throws");
});
test("players can make trees, rocks and robots but never a watcher", function () {
  check(Energy.canMake("tree") && Energy.canMake("rock") && Energy.canMake("robot"));
  check(!Energy.canMake("guardian") && !Energy.canMake("sentry"));
});
test("each drained point adds one energy; absorbing a whole thing adds its worth", function () {
  check(Energy.afterDrainingOnePoint(4) === 5);
  check(Energy.afterAbsorbing(4, "rock") === 6);
});

// ---- Scenery
function hundredTiles() {
  const tiles = [];
  for (let x = 1; x <= 100; x++) tiles.push({ x: x, z: 1, height: 0 });
  return tiles;
}
test("30% trees on 100 tiles is 30 trees", function () {
  const placed = Scenery.place(hundredTiles(), { tree: 0.3 }, Landscape.makeRandom(1));
  check(placed.length === 30 && placed.every(p => p.kind === "tree"), "got " + placed.length);
});
test("never two things on one tile; shares over 100% stop when the tiles run out", function () {
  const placed = Scenery.place(hundredTiles(), { tree: 0.8, rock: 0.8 }, Landscape.makeRandom(3));
  check(placed.length === 100, "placed " + placed.length);
  check(new Set(placed.map(p => p.x + "," + p.z)).size === 100, "a tile used twice");
});
test("things stack on bare ground or a rock, never a tree or robot", function () {
  check(Scenery.canStackOn(null) && Scenery.canStackOn("rock"));
  check(!Scenery.canStackOn("tree") && !Scenery.canStackOn("robot"));
});
test("each rock lifts the next thing by one rock height", function () {
  check(Scenery.stackHeight([]) === 0 && Scenery.stackHeight(["rock", "rock"]) === 8);
});
test("draining a robot on two rocks goes RBB, BBB, TBB, BB, TB, B, T, empty", function () {
  const letters = kinds => kinds.slice().reverse().map(k => ({ robot: "R", rock: "B", tree: "T" })[k]).join("");
  let stack = ["rock", "rock", "robot"];
  const seen = [letters(stack)];
  while (stack.length > 0) { stack = Scenery.drainOnce(stack); seen.push(letters(stack)); }
  check(seen.join(",") === "RBB,BBB,TBB,BB,TB,B,T,", seen.join(","));
});
test("tiles sort lowest first, keeping the order of equal heights", function () {
  const tiles = [{ x: 1, z: 1, height: 5 }, { x: 2, z: 1, height: 2 }, { x: 3, z: 1, height: 5 }, { x: 4, z: 1, height: 0 }];
  check(Scenery.lowestFirst(tiles).map(t => t.x).join(",") === "4,2,1,3");
  check(tiles[0].x === 1, "the original list should not change");
});
test("tiles near any edge of the map are spotted", function () {
  check(Scenery.isNearEdge({ x: 1, z: 16 }, 32, 3) && Scenery.isNearEdge({ x: 30, z: 16 }, 32, 3));
  check(!Scenery.isNearEdge({ x: 4, z: 29 }, 32, 3) && !Scenery.isNearEdge({ x: 16, z: 16 }, 32, 3));
});

// ---- Guardian
test("facing 0 looks along -Z", function () {
  const d = Guardian.lookDirection(0);
  check(near(d.x, 0) && near(d.z, -1));
});
test("the view is 90 degrees: 44 off is in, 46 is out, exactly 45 counts", function () {
  const r = a => a * Math.PI / 180;
  check(Guardian.inView(0, -Math.sin(r(44)) * 10, -Math.cos(r(44)) * 10), "44");
  check(!Guardian.inView(0, -Math.sin(r(46)) * 10, -Math.cos(r(46)) * 10), "46");
  check(Guardian.inView(0, 5, -5) && Guardian.inView(0, -5, -5), "45");
  check(!Guardian.inView(0, 0, 0), "his own spot");
});
test("he starts looking away from the player", function () {
  const facing = Guardian.facingAwayFrom(0, -20);
  const d = Guardian.lookDirection(facing);
  check(near(d.x, 0) && near(d.z, 1) && !Guardian.inView(facing, 0, -20));
});
test("eight turns make a full circle; the turn direction is random", function () {
  let facing = 0;
  for (let i = 0; i < 8; i++) facing = Guardian.turned(facing, 1);
  check(near(facing, 2 * Math.PI));
  check(Guardian.turnDirection(0.1) === -1 && Guardian.turnDirection(0.9) === 1);
});
test("he drains rocks and robots but leaves trees, and turns only after 30 seconds with nothing to drain", function () {
  check(Guardian.wantsToDrain(2) && Guardian.wantsToDrain(3) && !Guardian.wantsToDrain(1));
  check(!Guardian.shouldTurn(29, false) && Guardian.shouldTurn(30, false) && !Guardian.shouldTurn(45, true));
});
test("draining the player takes one point; the last absorbs them", function () {
  const a = Guardian.drainPlayer(10), b = Guardian.drainPlayer(1), c = Guardian.drainPlayer(0);
  check(a.energy === 9 && a.taken && !a.absorbed, "10");
  check(b.energy === 0 && b.taken && b.absorbed, "1");
  check(c.energy === 0 && !c.taken && c.absorbed, "0");
});
test("trees, rocks and robots block the watchers; watchers don't", function () {
  check(Guardian.blocksSight("tree") && Guardian.blocksSight("rock") && Guardian.blocksSight("robot"));
  check(!Guardian.blocksSight("guardian") && !Guardian.blocksSight("sentry"));
});
test("half a stud up counts as up on rocks", function () {
  check(Guardian.isUpOnRocks(10.5, 10) && !Guardian.isUpOnRocks(10.2, 10));
});
test("pickOne picks from the list, and nothing from an empty one", function () {
  check(Guardian.pickOne(["a", "b", "c"], () => 0) === "a" && Guardian.pickOne(["a", "b", "c"], () => 1) === "c");
  check(Guardian.pickOne([], Math.random) === null);
});
test("the watcher named is the Guardian if he's one of them", function () {
  check(Guardian.watcherName(["sentry", "guardian"]) === "THE GUARDIAN" && Guardian.watcherName(["sentry"]) === "A SENTRY");
});

// ---- Levels
test("eight levels, each taller with fewer trees; sentries 0, 0, 1, 1, 2, 2, 3, 3", function () {
  check(Levels.COUNT === 8);
  for (let n = 2; n <= 8; n++) check(Levels.get(n).maxHeight > Levels.get(n - 1).maxHeight && Levels.get(n).trees < Levels.get(n - 1).trees, "level " + n);
  check(Levels.LIST.map(l => l.sentries).join(",") === "0,0,1,1,2,2,3,3");
});
test("the next level follows on, and there is none after the last", function () {
  check(Levels.nextAfter(1) === 2 && Levels.nextAfter(8) === null);
});
test("the level titles name the sentries", function () {
  check(Levels.title(1) === "LEVEL 1 OF 8" && Levels.title(3) === "LEVEL 3 OF 8: 1 SENTRY" && Levels.title(8) === "LEVEL 8 OF 8: 3 SENTRIES");
});
test("sentries take the highest squares that are spread out", function () {
  const tiles = [
    { x: 10, z: 10, height: 9 }, { x: 12, z: 12, height: 8 }, { x: 20, z: 10, height: 7 },
    { x: 22, z: 12, height: 7 }, { x: 10, z: 20, height: 6 }, { x: 1, z: 25, height: 9 },
  ];
  const picked = Levels.sentrySquares(tiles, 32, 10, 10, 3);
  check(picked.length === 2 && picked[0].x === 20 && picked[1].z === 20, JSON.stringify(picked));
});

// ---- Pause
test("the game clock stands still while paused, and pauses add up", function () {
  const clock = Pause.newClock();
  Pause.setPaused(clock, true, 10);
  check(near(Pause.gameTime(clock, 25), 10), "paused");
  Pause.setPaused(clock, false, 20);
  Pause.setPaused(clock, true, 30);
  Pause.setPaused(clock, true, 32);
  Pause.setPaused(clock, false, 35);
  check(near(Pause.gameTime(clock, 40), 25), "40 less 10 less 5");
});

// ---- Progress
test("nothing saved, or anything odd, means level 1; a saved level comes back (as a number or text)", function () {
  check(Progress.fromSaved(null) === 1 && Progress.fromSaved(0) === 1 && Progress.fromSaved(9) === 1 && Progress.fromSaved(2.5) === 1 && Progress.fromSaved("x") === 1);
  check(Progress.fromSaved(5) === 5 && Progress.fromSaved("5") === 5);
});
test("reaching a level only ever raises the best; any level up to it can be picked", function () {
  check(Progress.afterReaching(1, 2) === 2 && Progress.afterReaching(5, 3) === 5 && Progress.afterReaching(8, 9) === 8);
  check(Progress.canPick(4, 4) && !Progress.canPick(4, 5) && !Progress.canPick(4, 0) && !Progress.canPick(4, "2"));
  check(Progress.choices(3).join(",") === "1,2,3");
});

// ---- Shapes
function sub(a, b) { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; }
function cross(a, b) { return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }; }
function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
function isFlat(face) {
  const n = cross(sub(face[1], face[0]), sub(face[2], face[0]));
  return face.every(c => Math.abs(dot(sub(c, face[0]), n)) < 1e-6);
}
test("the rock has 12 flat five-sided faces, stands on y = 0 and is as tall as asked, flat on top", function () {
  const rock = Shapes.dodecahedron(4);
  check(rock.faces.length === 12 && rock.faces.every(f => f.length === 5 && isFlat(f)), "faces");
  const ys = [].concat.apply([], rock.faces.map(f => f.map(c => c.y)));
  check(near(Math.min.apply(null, ys), 0) && near(Math.max.apply(null, ys), 4), "height");
  check(rock.faces.some(f => f.every(c => near(c.y, 4))), "a flat top");
});
test("cones, tubes and tapered boxes have the right number of faces", function () {
  check(Shapes.cone(6, 2, 0, 4, 0).faces.length === 7);
  check(Shapes.prism(8, 1, 1, 0, 2, 0).faces.length === 10);
  check(Shapes.taperedBox(1, 1, 2, 2, 0, 1).faces.length === 6);
});
test("a face of n corners cuts into n - 2 triangles", function () {
  check(Shapes.triangles(Shapes.dodecahedron(4).faces[0]).length === 3);
});

finish();
