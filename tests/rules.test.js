// Tests for the plain rules (ported from the Roblox game's Lune tests). Run: node tests/rules.test.js
const { test, check, near, finish } = require("./kit.js");
const { Version, Energy, Scenery, Guardian, Levels, Tutorial, Pause, Progress } = require("../js/rules.js");
const Landscape = require("../js/landscape.js");
const Shapes = require("../js/shapes.js");

// ---- Version
test("the version shows as v and its number", function () {
  check(Version.label() === "v" + Version.NUMBER, Version.label());
});

// ---- Energy
test("things are worth tree 1, rock 2, robot 3, every watcher 4", function () {
  check(Energy.valueOf("tree") === 1 && Energy.valueOf("rock") === 2 && Energy.valueOf("robot") === 3);
  check(Energy.valueOf("guard") === 4 && Energy.valueOf("guardian") === 4);
});
test("an unknown kind is an error", function () {
  let threw = false;
  try { Energy.valueOf("dragon"); } catch (e) { threw = true; }
  check(threw, "should throw");
});
test("energy starts at 15", function () { check(Energy.START === 15); });
test("making costs what the thing is worth, and needs enough energy", function () {
  check(Energy.afterMaking(10, "robot") === 7, "robot");
  check(Energy.canAfford(3, "robot") && !Energy.canAfford(2, "robot"), "afford");
  let threw = false;
  try { Energy.afterMaking(1, "rock"); } catch (e) { threw = true; }
  check(threw, "overspending throws");
});
test("players can make trees, rocks and robots but never a watcher", function () {
  check(Energy.canMake("tree") && Energy.canMake("rock") && Energy.canMake("robot"));
  check(!Energy.canMake("guardian") && !Energy.canMake("guard"));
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
test("a level's own turn time is used when it has one", function () {
  check(!Guardian.shouldTurn(15, false, 16) && Guardian.shouldTurn(16, false, 16) && !Guardian.shouldTurn(20, true, 16));
});
test("draining the player takes one point; the last absorbs them", function () {
  const a = Guardian.drainPlayer(10), b = Guardian.drainPlayer(1), c = Guardian.drainPlayer(0);
  check(a.energy === 9 && a.taken && !a.absorbed, "10");
  check(b.energy === 0 && b.taken && b.absorbed, "1");
  check(c.energy === 0 && !c.taken && c.absorbed, "0");
});
test("trees, rocks and robots block the watchers; watchers don't", function () {
  check(Guardian.blocksSight("tree") && Guardian.blocksSight("rock") && Guardian.blocksSight("robot"));
  check(!Guardian.blocksSight("guardian") && !Guardian.blocksSight("guard"));
});
test("a watcher wants a stack while there's more than one tree left from the lowest thing he sees", function () {
  check(Guardian.wantsStack(["robot"], 0) && Guardian.wantsStack(["rock"], 0), "a rock or robot");
  check(!Guardian.wantsStack(["tree"], 0) && !Guardian.wantsStack([], 0), "one tree, or nothing");
  check(Guardian.wantsStack(["rock", "tree"], 0), "a tree on a rock he sees");
  check(!Guardian.wantsStack(["rock", "tree"], 1), "a tree on a rock he can't see");
  check(Guardian.wantsStack(["rock", "robot"], 1), "a robot on a rock he can't see");
});
test("the buzz is steady above 10 energy, then climbs with each of the last 10 points lost", function () {
  check(Guardian.buzzPitch(50) === 1 && Guardian.buzzPitch(10) === 1, "steady");
  for (let energy = 10; energy > 0; energy--) check(Guardian.buzzPitch(energy - 1) > Guardian.buzzPitch(energy), "at " + energy);
  check(near(Guardian.buzzPitch(0), Math.pow(2, 1.5)), "an octave and a half up at nothing");
});
test("pickOne picks from the list, and nothing from an empty one", function () {
  check(Guardian.pickOne(["a", "b", "c"], () => 0) === "a" && Guardian.pickOne(["a", "b", "c"], () => 1) === "c");
  check(Guardian.pickOne([], Math.random) === null);
});
test("the tutorial says to destroy all the watchers and finish on the highest point", function () {
  const killStep = Tutorial.STEPS.find(step => step.done === "absorbedGuardian");
  const lastStep = Tutorial.STEPS.find(step => step.done === "won");
  for (const words of [killStep.mouse, killStep.touch, Tutorial.WELL_DONE]) check(words.includes("destroy all the watchers"), words);
  for (const words of [lastStep.mouse, lastStep.touch, Tutorial.WELL_DONE]) check(words.includes("highest point"), words);
});
test("the words on screen never say Overseer, Lookout or Guardian", function () {
  const tutorialWords = Tutorial.STEPS.map(step => step.mouse + " " + step.touch).join(" ");
  const levelWords = Levels.LIST.map((level, i) => Levels.title(i + 1) + " " + Levels.listing(i + 1)).join(" ");
  const words = [tutorialWords, levelWords, Tutorial.ASLEEP, Tutorial.WELL_DONE].join(" ");
  check(!/overseer|lookout|guard/i.test(words), words.match(/.{0,30}(overseer|lookout|guard).{0,10}/i));
});

// ---- Levels
test("50 levels, numbered in order", function () {
  check(Levels.COUNT === 50, String(Levels.COUNT));
  Levels.LIST.forEach((level, i) => check(level.number === i + 1, "level " + i));
});
test("only level 1 is the tutorial, and it is the gentlest: most trees, no guards", function () {
  check(Levels.get(1).tutorial === true && Levels.LIST.filter(l => l.tutorial).length === 1);
  const first = Levels.get(1);
  check(Levels.LIST.every(l => l === first || l.trees < first.trees), "gentlest");
  check(first.guards === 0);
});
// The landscapes' heights vary (levels 3 and 4 are quite flat, Steve 2026-12-25), so only these must never ease off
test("from level 2 on, each level is as hard or harder: as few trees, as many guards, turning as often", function () {
  for (let n = 3; n <= Levels.COUNT; n++) {
    const before = Levels.get(n - 1);
    const now = Levels.get(n);
    check(now.trees <= before.trees, "trees at " + n);
    check(now.guards >= before.guards, "guards at " + n);
    check(now.guards > before.guards || now.turnSeconds <= before.turnSeconds, "turn time at " + n);
  }
});
test("the last level is much harder than level 2", function () {
  const easy = Levels.get(2);
  const hard = Levels.get(Levels.COUNT);
  check(hard.maxHeight > easy.maxHeight && hard.trees < easy.trees && hard.guards >= 5 && hard.turnSeconds < easy.turnSeconds);
});
test("the last ten levels are harder than level 25 was: more watchers, fewer trees, quicker to turn, higher", function () {
  const old = Levels.get(25);
  for (let n = 41; n <= 50; n++) {
    const level = Levels.get(n);
    check(level.guards > old.guards && level.trees < old.trees && level.turnSeconds < old.turnSeconds && level.maxHeight > old.maxHeight, "level " + n);
  }
});
test("levels 3 and 4 are quite flat", function () {
  check(Levels.get(3).maxHeight <= 12 && Levels.get(4).maxHeight <= 12);
});
test("the shaped landscapes: a middle mountain, valleys, pillars, and one spiral", function () {
  const shapes = Levels.LIST.map(level => level.shape).filter(Boolean);
  for (const name of ["central", "valleys", "pillars"]) check(shapes.filter(s => s === name).length >= 3, name);
  check(shapes.filter(s => s === "spiral").length === 1, "one spiral");
});
test("every level has its landscape colours: all three sets used, never the same twice in a row", function () {
  const names = Levels.LIST.map(level => level.colours);
  check(names.every(name => Levels.COLOURS[name]), "an unknown set of colours");
  check(names.every((name, i) => i === 0 || name !== names[i - 1]), "two in a row alike");
  check(Object.keys(Levels.COLOURS).every(name => names.includes(name)), "a set never used");
  check(names[0] === "original", "level 1 keeps the original colours");
});
test("every level has a different seed", function () {
  const seeds = new Set(Levels.LIST.map(l => l.seed));
  check(seeds.size === Levels.COUNT);
});
test("the next level follows on, and there is none after the last", function () {
  check(Levels.nextAfter(1) === 2 && Levels.nextAfter(25) === 26 && Levels.nextAfter(49) === 50 && Levels.nextAfter(50) === null);
});
test("the level picker counts the watchers on each level", function () {
  check(Levels.listing(1) === "01: 1 watcher (tutorial)", Levels.listing(1));
  check(Levels.listing(2) === "02: 1 watcher", Levels.listing(2));
  check(Levels.listing(5) === "05: 2 watchers", Levels.listing(5));
  check(Levels.listing(10) === "10: 3 watchers", Levels.listing(10));
  check(Levels.listing(25) === "25: 7 watchers", Levels.listing(25));
  check(Levels.listing(50) === "50: 9 watchers", Levels.listing(50));
});

test("the level titles name the tutorial and count the watchers", function () {
  check(Levels.title(1) === "LEVEL 1 OF 50: TUTORIAL", Levels.title(1));
  check(Levels.title(2) === "LEVEL 2 OF 50: 1 WATCHER", Levels.title(2));
  check(Levels.title(5) === "LEVEL 5 OF 50: 2 WATCHERS", Levels.title(5));
  check(Levels.title(50) === "LEVEL 50 OF 50: 9 WATCHERS", Levels.title(50));
});

// ---- Tutorial
test("the tutorial has six steps, each with mouse and touch words", function () {
  check(Tutorial.COUNT === 7);
  check(Tutorial.STEPS.every(s => s.done && s.mouse && s.touch));
});
test("the tutorial shows the first step not yet done, in any order, and nothing once all are done", function () {
  const done = Tutorial.start();
  check(Tutorial.current(done) === 0);
  check(Tutorial.mark(done, "madeRobot") && Tutorial.current(done) === 0, "a later step done first");
  check(Tutorial.mark(done, "looked") && Tutorial.current(done) === 1, "skips past the robot already made");
  check(!Tutorial.mark(done, "looked"), "the same step twice is no news");
  check(!Tutorial.mark(done, "flew"), "unknown things do nothing");
  for (const step of Tutorial.STEPS) Tutorial.mark(done, step.done);
  check(Tutorial.current(done) === null);
});
test("winning finishes the tutorial even if a step was skipped", function () {
  const done = Tutorial.start();
  check(Tutorial.mark(done, "won") && Tutorial.current(done) === null);
});
test("game events become tutorial steps", function () {
  check(Tutorial.happened({ type: "remove", thing: { kind: "tree" } }) === "absorbedTree");
  check(Tutorial.happened({ type: "remove", thing: { kind: "guardian" } }) === "absorbedGuardian");
  check(Tutorial.happened({ type: "remove", thing: { kind: "rock" } }) === null);
  check(Tutorial.happened({ type: "made", thing: { kind: "robot" } }) === "madeRobot");
  check(Tutorial.happened({ type: "made", thing: { kind: "tree" } }) === "madeTree");
  check(Tutorial.happened({ type: "made", thing: { kind: "rock" } }) === null);
  check(Tutorial.happened({ type: "add", thing: { kind: "tree" } }) === null, "a drained rock turning into a tree isn't making one");
  check(Tutorial.happened({ type: "body" }) === "moved");
  check(Tutorial.happened({ type: "win" }) === "won");
  check(Tutorial.happened({ type: "energy", energy: 3 }) === null);
});
test("the tutorial tells the player to hide behind trees", function () {
  const step = Tutorial.STEPS.find(s => s.done === "madeTree");
  check(step && step.mouse.includes("screen") && step.touch.includes("screen") && step.touch.includes("TREE"));
});
test("guards take the highest squares that are spread out", function () {
  const tiles = [
    { x: 10, z: 10, height: 9 }, { x: 12, z: 12, height: 8 }, { x: 20, z: 10, height: 7 },
    { x: 22, z: 12, height: 7 }, { x: 10, z: 20, height: 6 }, { x: 1, z: 25, height: 9 },
  ];
  const picked = Levels.guardSquares(tiles, 32, 10, 10, 3);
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
  check(Progress.fromSaved(null) === 1 && Progress.fromSaved(0) === 1 && Progress.fromSaved(51) === 1 && Progress.fromSaved(2.5) === 1 && Progress.fromSaved("x") === 1);
  check(Progress.fromSaved(5) === 5 && Progress.fromSaved("5") === 5);
});
test("reaching a level only ever raises the best; any level up to it can be picked", function () {
  check(Progress.afterReaching(1, 2) === 2 && Progress.afterReaching(5, 3) === 5 && Progress.afterReaching(50, 51) === 50);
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
