// Tests for the game: sight lines, absorbing, making, moving, the watchers, pausing, winning and levels.
// Run: node tests/game.test.js
const { test, check, near, finish } = require("./kit.js");
const Game = require("../js/game.js");
const Geometry = require("../js/geometry.js");
const { Guardian, Energy, Levels } = require("../js/rules.js");

// The first ordinary level (level 1 is the tutorial, where the Guardian sleeps); it is the old level 1
const PLAIN = 2;

// A memory stand-in for the browser's localStorage
function memoryStorage() {
  const kept = {};
  return { getItem: k => (k in kept ? kept[k] : null), setItem: (k, v) => { kept[k] = String(v); }, kept: kept };
}

// A new game on a level, with steady random numbers and a record of every event
function newGame(level, storage) {
  const game = new Game({ random: () => 0.3, storage: storage || memoryStorage() });
  game.events = [];
  game.on(e => game.events.push(e));
  game.startLevel(level || PLAIN);
  return game;
}

// Runs the game on for this many seconds, in small steps
function run(game, seconds) {
  const steps = Math.round(seconds / 0.05);
  for (let i = 0; i < steps; i++) game.update(0.05);
}

// The ground of a square as a clicked point
function groundOf(game, x, z) {
  return game.squareGround(x, z);
}

// The Guardian's record
function guardianOf(game) {
  return game.watchers[0];
}

// Finds a bare flat square the Guardian can see the ground of when turned towards it, and turns him to face it
function squareInGuardiansView(game, wanted) {
  const w = guardianOf(game);
  for (const tile of game.flatTiles) {
    if (game.isTakenOrTarget(tile.x, tile.z)) continue;
    const ground = groundOf(game, tile.x, tile.z);
    w.thing.facing = Guardian.facingToward(ground.x - w.thing.foot.x, ground.z - w.thing.foot.z);
    const from = Game.lensTip(w.thing);
    if (game.watcherSeesGround(w, from, tile.x, tile.z, {}) && (!wanted || wanted(tile, from))) return tile;
  }
  return null;
}

// The same, but with the player out of his view, so he has only that square to drain
function squareAwayFromPlayer(game) {
  const w = guardianOf(game);
  return squareInGuardiansView(game, (tile, from) => !game.watcherSeesThing(w, from, game.player.body));
}

// Eyes on a flat square, from where a point can't be seen (behind a hill)
function eyesThatCantSee(game, point) {
  for (const tile of game.flatTiles) {
    const top = Geometry.tileTop(tile.x, tile.z, tile.height);
    const eye = { x: top.x, y: top.y + Geometry.EYE_HEIGHT, z: top.z };
    if (!game.canSeeFrom(eye, point)) return eye;
  }
  return null;
}

// Moves the player's eyes somewhere (the body stays put): for testing what they can see
function eyesAt(game, point) {
  game.player.eye = point;
}

// ---------------------------------------------------------------------------
// Sight
// ---------------------------------------------------------------------------

test("a line through a hill is blocked; the same line lifted high above it is clear", function () {
  const game = newGame(PLAIN);
  const t = game.target.top;
  const low = Geometry.canSee(game.terrain, null, { x: 30, y: 10, z: 30 }, { x: t.x, y: t.y + 0.3, z: t.z }, {});
  const high = Geometry.canSee(game.terrain, null, { x: t.x, y: t.y + 200, z: t.z + 1 }, { x: t.x, y: t.y + 0.3, z: t.z }, {});
  check(!low, "the low line should be blocked");
  check(high, "straight down from above should be clear");
});

test("a tree blocks the watchers across its whole square, but the player sees past its side", function () {
  const game = newGame(PLAIN);
  const tree = game.allThings().find(t => t.kind === "tree");
  const f = tree.foot;
  // A level line 3.5 studs to the side of the trunk, at head height, across the tree's square
  const from = { x: f.x - 30, y: f.y + 1, z: f.z + 3.5 };
  const to = { x: f.x + 30, y: f.y + 1, z: f.z + 3.5 };
  const thingsOn = (x, z) => (x === tree.x && z === tree.z ? [tree] : null);
  const watcherHit = Geometry.firstHit({ tileCount: 0, triangles: [] }, from, to, null, true);
  check(watcherHit === null, "nothing at all without the tree");
  const terrainless = { tileCount: game.terrain.tileCount, triangles: game.terrain.triangles.map(col => col && col.map(() => [])) };
  check(Geometry.firstHit(terrainless, from, to, thingsOn, true) !== null, "the watcher's box should block");
  check(Geometry.firstHit(terrainless, from, to, thingsOn, false) === null, "the player should see past the side");
  const through = Geometry.firstHit(terrainless, { x: f.x - 30, y: f.y + 1, z: f.z }, { x: f.x + 30, y: f.y + 1, z: f.z }, thingsOn, false);
  check(through !== null && through.thing === tree, "straight through the trunk is blocked for the player too");
});

// ---------------------------------------------------------------------------
// Starting a level
// ---------------------------------------------------------------------------

test("every level starts with the player in a robot with the start energy, away from the edge, the Guardian on the target", function () {
  for (let n = 1; n <= Levels.COUNT; n++) {
    const game = newGame(n);
    const p = game.player;
    check(p.energy === Energy.START && !p.dead && p.body && p.body.owned && p.body.kind === "robot", "level " + n + " player");
    const s = game.startTile;
    check(s.x > 3 && s.z > 3 && s.x <= 29 && s.z <= 29, "level " + n + " start near the edge");
    check(near(p.eye.y, p.body.foot.y + Geometry.EYE_HEIGHT), "eyes in the head");
    const top = game.topOn(game.target.x, game.target.z);
    check(top && top.kind === "guardian", "level " + n + " Guardian");
    check(game.watchers.length === 1 + game.watchers.filter(w => w.thing.kind === "guard").length, "watchers");
    check(game.watchers.filter(w => w.thing.kind === "guard").length === Levels.get(n).guards, "level " + n + " guards");
  }
});

test("the watchers start facing away from the player", function () {
  for (let n = 1; n <= Levels.COUNT; n++) {
    const game = newGame(n);
    const body = game.player.body.foot;
    for (const w of game.watchers) {
      check(!Guardian.inView(w.thing.facing, body.x - w.thing.foot.x, body.z - w.thing.foot.z), "level " + n + " a watcher sees the player at the start");
    }
  }
});

test("the start square can see the ground of at least 3 higher free squares", function () {
  const game = newGame(PLAIN);
  const body = game.player.body;
  game.takeOffStack(body);
  check(game.canSeeHigherGround(game.startTile));
});

test("starting a level keeps it as reached", function () {
  const storage = memoryStorage();
  const game = newGame(PLAIN, storage);
  game.best = 3;
  game.startLevel(3);
  check(storage.kept["robotBoulderTreeMobile.bestLevel"] === "3", JSON.stringify(storage.kept));
  const again = new Game({ storage: storage });
  check(again.best === 3, "read back");
});

// ---------------------------------------------------------------------------
// Absorbing
// ---------------------------------------------------------------------------

// A square with a tree the player can see the ground of
function visibleTreeSquare(game) {
  for (const thing of game.allThings()) {
    if (thing.kind !== "tree") continue;
    const g = groundOf(game, thing.x, thing.z);
    const corner = { x: g.x + 3, y: g.y, z: g.z + 3 };
    if (game.playerCanSee({ x: corner.x, y: corner.y + 0.3, z: corner.z }, { allowedTile: { x: thing.x, z: thing.z } })) return { tree: thing, point: corner };
  }
  return null;
}

test("absorbing a tree takes 0.7 seconds and gives 1 energy; the tree fades", function () {
  const game = newGame(PLAIN);
  eyesAt(game, { x: 152, y: 400, z: 152 });
  const found = visibleTreeSquare(game);
  check(found, "no visible tree");
  const result = game.absorb({ tileX: found.tree.x, tileZ: found.tree.z }, found.point);
  check(result.ok, result.reason);
  run(game, 0.5);
  check(game.player.energy === Energy.START, "too soon");
  run(game, 0.4);
  check(game.player.energy === Energy.START + 1, "energy " + game.player.energy);
  check(!game.isTaken(found.tree.x, found.tree.z), "tree still there");
  check(game.events.some(e => e.type === "remove" && e.thing === found.tree && e.fade), "fade");
});

test("pointing at a thing itself absorbs it, as long as some of its ground is in sight", function () {
  const game = newGame(PLAIN);
  const tree = game.allThings().find(t => t.kind === "tree" && game.playerSeesGroundOf(t.x, t.z));
  check(tree, "no tree with its ground in sight from the start");
  const result = game.absorb({ thing: tree });
  check(result.ok, result.reason);
  run(game, 0.8);
  check(tree.absorbed && game.player.energy === Energy.START + 1, "energy " + game.player.energy);
});

test("a thing up above eye level can't be absorbed: its ground is out of sight though the thing isn't", function () {
  const game = newGame(PLAIN);
  // A tree seen from a little below its own ground, close by
  const tree = game.allThings().find(t => t.kind === "tree");
  const ground = groundOf(game, tree.x, tree.z);
  eyesAt(game, { x: ground.x + 10, y: ground.y - 1, z: ground.z });
  check(!game.playerSeesGroundOf(tree.x, tree.z), "ground above the eyes");
  check(game.absorb({ thing: tree }).reason === "You can't see the ground it stands on", "refused");
  eyesAt(game, { x: ground.x + 10, y: ground.y + 60, z: ground.z });
  check(game.playerSeesGroundOf(tree.x, tree.z), "seen from above");
});

test("ground in sight means some spot on it can really be pointed at: checked against the line hitting it", function () {
  // Behind a hill: the whole square must be hidden, not only its middle
  const game = newGame(PLAIN);
  const eye = game.player.eye;
  let seen = 0;
  let hidden = 0;
  for (const tile of game.flatTiles) {
    const ground = groundOf(game, tile.x, tile.z);
    if (game.playerSeesGroundOf(tile.x, tile.z)) { seen += 1; check(eye.y > ground.y, "seen from below"); }
    else hidden += 1;
  }
  check(seen > 5 && hidden > 5, seen + " seen, " + hidden + " hidden");
});

test("absorbing refuses a slope, a bare square, and a square out of sight", function () {
  const game = newGame(PLAIN);
  const tree = game.allThings().find(t => t.kind === "tree");
  let slope = null;
  for (let x = 1; x <= 32 && !slope; x++) for (let z = 1; z <= 32 && !slope; z++) if (!game.shapeOf(x, z).flat) slope = { x, z };
  check(game.absorb({ tileX: slope.x, tileZ: slope.z }, { x: 0, y: 0, z: 0 }).reason === "Point at a flat square", "slope");
  eyesAt(game, { x: 152, y: 400, z: 152 });
  const bare = game.flatTiles.find(t => !game.isTakenOrTarget(t.x, t.z) && game.playerCanSee({ x: groundOf(game, t.x, t.z).x, y: groundOf(game, t.x, t.z).y + 0.3, z: groundOf(game, t.x, t.z).z }, { allowedTile: t }));
  check(game.absorb({ tileX: bare.x, tileZ: bare.z }, groundOf(game, bare.x, bare.z)).reason === "Nothing on that square", "bare");
  const fresh = newGame(PLAIN);
  const g = groundOf(fresh, tree.x, tree.z);
  eyesAt(fresh, eyesThatCantSee(fresh, { x: g.x, y: g.y + 0.3, z: g.z }));
  check(fresh.absorb({ tileX: tree.x, tileZ: tree.z }, g).reason === "You can't see that square", "out of sight");
});

test("a robot on two rocks drains RBB, BBB, TBB, BB, TB, B, T, empty: 7 points", function () {
  const game = newGame(PLAIN);
  eyesAt(game, { x: 152, y: 400, z: 152 });
  game.player.energy = 30;
  const bare = game.flatTiles.find(t => !game.isTakenOrTarget(t.x, t.z) && game.make("rock", { tileX: t.x, tileZ: t.z }).ok);
  check(game.make("rock", { tileX: bare.x, tileZ: bare.z }).ok, "second rock");
  check(game.make("robot", { tileX: bare.x, tileZ: bare.z }).ok, "robot");
  check(game.kindsOn(bare.x, bare.z).join(",") === "rock,rock,robot");
  const energy = game.player.energy;
  const g = groundOf(game, bare.x, bare.z);
  const result = game.absorb({ tileX: bare.x, tileZ: bare.z }, { x: g.x + 3.9, y: g.y, z: g.z + 3.9 });
  check(result.ok, result.reason);
  const seen = [];
  run(game, 0.35);
  for (let i = 0; i < 8; i++) { run(game, 0.7); seen.push(game.kindsOn(bare.x, bare.z).map(k => ({ robot: "R", rock: "B", tree: "T" })[k]).reverse().join("")); }
  check(game.player.energy === energy + 7, "energy " + (game.player.energy - energy));
  check(seen.slice(0, 7).join(",") === "BBB,TBB,BB,TB,B,T,", seen.join(","));
});

test("letting go stops absorbing", function () {
  const game = newGame(PLAIN);
  eyesAt(game, { x: 152, y: 400, z: 152 });
  const found = visibleTreeSquare(game);
  game.absorb({ tileX: found.tree.x, tileZ: found.tree.z }, found.point);
  run(game, 0.3);
  game.stopAbsorb();
  run(game, 2);
  check(game.isTaken(found.tree.x, found.tree.z) && game.player.energy === Energy.START);
});

// ---------------------------------------------------------------------------
// Making and moving
// ---------------------------------------------------------------------------

test("making costs energy, stacks only on ground or rock, and needs sight and energy", function () {
  const game = newGame(PLAIN);
  eyesAt(game, { x: 152, y: 400, z: 152 });
  const tile = game.flatTiles.find(t => !game.isTakenOrTarget(t.x, t.z) && game.make("rock", { tileX: t.x, tileZ: t.z }).ok);
  check(game.player.energy === Energy.START - 2, "rock costs 2");
  check(game.standingPoint(tile.x, tile.z).y === groundOf(game, tile.x, tile.z).y + 4, "stands on the rock");
  check(game.make("tree", { thing: game.topOn(tile.x, tile.z) }).ok && game.player.energy === Energy.START - 3, "a tree on the rock");
  check(game.make("rock", { tileX: tile.x, tileZ: tile.z }).reason === "Can't stack on a tree or robot", "on a tree");
  check(game.make("guardian", { tileX: tile.x, tileZ: tile.z }).reason === "Can't make that", "a watcher");
  game.player.energy = 2;
  const other = game.flatTiles.find(t => !game.isTakenOrTarget(t.x, t.z) && game.playerCanSee({ x: groundOf(game, t.x, t.z).x, y: groundOf(game, t.x, t.z).y + 0.3, z: groundOf(game, t.x, t.z).z }, {}));
  check(game.make("robot", { tileX: other.x, tileZ: other.z }).reason === "Not enough energy", "energy");
  const og = groundOf(game, other.x, other.z);
  eyesAt(game, eyesThatCantSee(game, { x: og.x, y: og.y + 0.3, z: og.z }));
  check(game.make("tree", { tileX: other.x, tileZ: other.z }).reason === "You can't see that square", "sight");
});

test("a robot high on a pile of rocks, seen from right below: the reticle on it is enough to move in", function () {
  const game = newGame(PLAIN);
  const body = game.player.body;
  // A bare flat square, a tall pile on it, and eyes close in below
  const tile = game.flatTiles.find(t => !game.isTakenOrTarget(t.x, t.z));
  for (let i = 0; i < 5; i++) game.addThing("rock", tile.x, tile.z);
  const robot = game.addThing("robot", tile.x, tile.z);
  const ground = groundOf(game, tile.x, tile.z);
  eyesAt(game, { x: ground.x + 3, y: ground.y + 4.3, z: ground.z });
  const result = game.transfer(robot, true);
  check(result.ok && game.player.body === robot && !body.owned, result.reason);
});

test("a pile of rocks taller than the eyes: with its ground in sight, a robot can still go on top and be moved into", function () {
  const game = newGame(PLAIN);
  game.player.energy = 30;
  // A bare flat square with five rocks on it, and eyes a little above its ground, two squares away, from where
  // the pile hides its own top but some of its ground shows
  const tile = game.flatTiles.find(function (t) {
    if (game.isTakenOrTarget(t.x, t.z)) return false;
    for (let i = 0; i < 5; i++) game.addThing("rock", t.x, t.z);
    const ground = groundOf(game, t.x, t.z);
    eyesAt(game, { x: ground.x + 16, y: ground.y + 5.3, z: ground.z });
    const top = game.standingPoint(t.x, t.z);
    const fits = !game.playerCanSee({ x: top.x, y: top.y + 0.3, z: top.z }, {}) && game.playerSeesGroundOf(t.x, t.z);
    if (!fits) for (let i = 0; i < 5; i++) game.takeOffStack(game.topOn(t.x, t.z));
    return fits;
  });
  check(tile, "no square fits this test");
  // A robot on top, by pointing at the top rock or the ground; then move in from the ground
  const made = game.make("robot", { thing: game.topOn(tile.x, tile.z) });
  check(made.ok, made.reason);
  const robot = game.topOn(tile.x, tile.z);
  const moved = game.transfer(robot, false);
  check(moved.ok && game.player.body === robot, moved.reason);
});

test("a robot with only its head in sight can be moved into from its square; one wholly hidden can't", function () {
  const game = newGame(PLAIN);
  const tile = game.flatTiles.find(t => !game.isTakenOrTarget(t.x, t.z));
  const robot = game.addThing("robot", tile.x, tile.z);
  const real = game.playerCanSee;

  // Only spots in its head are in sight
  game.playerCanSee = point => point.y > robot.foot.y + 4;
  check(game.playerSeesRobot(robot), "its head is enough");
  game.playerCanSee = () => false;
  check(game.transfer(robot).reason === "You can't see it from here", "hidden");
  game.playerCanSee = real;
});

test("moving into a robot: the eyes move into its head, the old body becomes a plain robot facing back", function () {
  const game = newGame(PLAIN);
  const oldBody = game.player.body;
  const tile = game.flatTiles.find(t => !game.isTakenOrTarget(t.x, t.z) && game.make("robot", { tileX: t.x, tileZ: t.z }).ok);
  check(tile, "made a robot");
  const robot = game.topOn(tile.x, tile.z);
  const result = game.transfer(robot);
  check(result.ok, result.reason);
  check(game.player.body === robot && robot.owned && !oldBody.owned, "bodies");
  check(near(game.player.eye.y, robot.foot.y + Geometry.EYE_HEIGHT), "eyes");
  const look = Guardian.lookDirection(robot.facing);
  const toOld = Geometry.sub(oldBody.foot, robot.foot);
  check(look.x * toOld.x + look.z * toOld.z > 0, "faces the old body");
  check(game.transfer(game.topOn(tile.x, tile.z)).reason === "You're already in that robot", "already in it");
  check(game.transfer(game.allThings().find(t => t.kind === "tree")).reason === "You can only move into a robot", "a tree");
});

test("choices on a square: a robot on rocks can be moved into from its ground, its rock or itself", function () {
  const game = newGame(PLAIN);
  game.player.energy = 30;
  const tile = game.flatTiles.find(t => !game.isTakenOrTarget(t.x, t.z) && game.make("rock", { tileX: t.x, tileZ: t.z }).ok);
  check(tile, "made a rock");
  check(game.make("robot", { tileX: tile.x, tileZ: tile.z }).ok, "a robot on the rock");
  const robot = game.topOn(tile.x, tile.z);
  const choices = game.choicesOn(tile.x, tile.z);
  check(choices.robot === robot, "the square offers its robot");
  check(!choices.canMake, "nothing can be made on a robot");
  check(game.transfer(choices.robot).ok, "moved in from the square");
});
test("choices on a square: bare flat ground or a rock can be built on; a tree or a slope can't; the player's own robot isn't offered", function () {
  const game = newGame(PLAIN);
  const bare = game.flatTiles.find(t => !game.isTakenOrTarget(t.x, t.z));
  check(game.choicesOn(bare.x, bare.z).canMake && game.choicesOn(bare.x, bare.z).robot === null, "bare ground");
  const treeThing = game.allThings().find(t => t.kind === "tree" && game.topOn(t.x, t.z) === t);
  check(!game.choicesOn(treeThing.x, treeThing.z).canMake, "a tree");
  let slope = null;
  for (let x = 1; x <= game.terrain.tileCount && !slope; x++) {
    for (let z = 1; z <= game.terrain.tileCount && !slope; z++) {
      if (!game.shapeOf(x, z).flat) slope = { x: x, z: z };
    }
  }
  check(slope && !game.choicesOn(slope.x, slope.z).canMake, "a slope");
  const own = game.player.body;
  check(game.choicesOn(own.x, own.z).robot === null, "own body");
  check(game.choicesOn(null, null).robot === null && !game.choicesOn(null, null).canMake, "no square");
});

// ---------------------------------------------------------------------------
// The watchers
// ---------------------------------------------------------------------------

test("the Guardian drains a rock he can see down to a tree, and plants a new tree somewhere", function () {
  const game = newGame(PLAIN);
  const tile = squareAwayFromPlayer(game);
  check(tile, "no square in his view");
  const trees = game.allThings().filter(t => t.kind === "tree").length;
  game.stackOn(tile.x, tile.z);
  game.addThing("rock", tile.x, tile.z);
  run(game, 2.2);
  check(game.kindsOn(tile.x, tile.z).join(",") === "tree", "became " + game.kindsOn(tile.x, tile.z).join(","));
  check(game.allThings().filter(t => t.kind === "tree").length === trees + 2, "a new tree as well");
  check(game.events.some(e => e.type === "sound" && e.name === "guardiansuck"), "the deep suck");
});

test("the hatching shows where the Guardian looks", function () {
  const game = newGame(PLAIN);
  const tile = squareInGuardiansView(game);
  run(game, 0.1);
  const surface = game.surfaces.find(s => s.flat && s.x === tile.x && s.z === tile.z);
  check(surface.seenBy.size > 0, "not hatched");
  check(game.events.some(e => e.type === "hatch"), "no hatch event");
});

test("seen by the Guardian: the warning, 1 energy every 2 seconds, absorbed at 0, the level again after 5 seconds", function () {
  const game = newGame(PLAIN);
  const tile = squareInGuardiansView(game);
  const robot = game.addThing("robot", tile.x, tile.z);
  game.enterBody(robot, game.middle);
  run(game, 0.1);
  check(game.player.watched, "not watched");
  run(game, 2.1);
  check(game.player.energy === Energy.START - 1, "energy " + game.player.energy);
  run(game, (Energy.START - 1) * 2);
  check(game.player.dead, "should be absorbed");
  check(game.events.some(e => e.type === "dead"), "dead event");
  check(!game.player.watched, "the warning goes once absorbed");
  const starts = game.events.filter(e => e.type === "levelStart").length;
  run(game, 5.2);
  check(game.events.filter(e => e.type === "levelStart").length === starts + 1 && game.number === PLAIN, "level again");
  check(!game.player.dead && game.player.energy === Energy.START, "fresh player");
});

test("a tree between the Guardian and the player hides them; up on rocks above it they are seen", function () {
  const game = newGame(PLAIN);
  const w = guardianOf(game);
  // A square in view with a free flat square nearer him in between, on the line
  let pair = null;
  squareInGuardiansView(game, function (tile, from) {
    const g = groundOf(game, tile.x, tile.z);
    for (const near of game.flatTiles) {
      if (game.isTakenOrTarget(near.x, near.z) || (near.x === tile.x && near.z === tile.z)) continue;
      const n = groundOf(game, near.x, near.z);
      const ax = g.x - from.x, az = g.z - from.z, bx = n.x - from.x, bz = n.z - from.z;
      const along = (ax * bx + az * bz) / (ax * ax + az * az);
      const off = Math.abs(ax * bz - az * bx) / Math.sqrt(ax * ax + az * az);
      const lineY = from.y + along * (g.y + 0.3 - from.y);
      const highY = from.y + along * (g.y + 16.3 - from.y);
      if (along > 0.3 && along < 0.9 && off < 2 && lineY > n.y + 0.5 && lineY < n.y + 8 && highY > n.y + 9) { pair = { tile, near }; return true; }
    }
    return false;
  });
  check(pair, "no square with one in between");
  const robot = game.addThing("robot", pair.tile.x, pair.tile.z);
  game.enterBody(robot, game.middle);
  game.addThing("tree", pair.near.x, pair.near.z);
  game.look(w);
  check(!game.player.watched, "the tree should hide the player");

  // Up on a tall stack of rocks, above the tree: seen
  game.takeOffStack(robot);
  for (let i = 0; i < 4; i++) game.addThing("rock", pair.tile.x, pair.tile.z);
  const high = game.addThing("robot", pair.tile.x, pair.tile.z);
  game.enterBody(high, game.middle);
  game.look(w);
  check(game.player.watched, "up on rocks above the tree should be seen");
});

test("with nothing to drain, a watcher turns an eighth of a circle after 30 seconds", function () {
  const game = newGame(PLAIN);
  const w = guardianOf(game);
  const before = w.thing.facing;
  run(game, 29);
  check(near(w.thing.facing, before), "turned too soon");
  run(game, 3);
  check(Math.abs(Math.abs(w.thing.facing - before) - Math.PI / 4) < 1e-6, "turned by " + (w.thing.facing - before));
  check(game.events.some(e => e.type === "sound" && e.name === "grind"), "the grind");
});

test("absorbing the Guardian takes 4 points; then he stops watching and his hatching goes", function () {
  const game = newGame(PLAIN);
  run(game, 0.5);
  const t = game.target;
  for (let i = 0; i < 3; i++) check(game.drainTop(t.x, t.z), "point " + i);
  check(game.topOn(t.x, t.z).kind === "guardian", "still there after 3");
  check(game.drainTop(t.x, t.z) && !game.isTaken(t.x, t.z), "gone after 4");
  run(game, 0.2);
  check(game.surfaces.every(s => !s.seenBy.has(1)), "his hatching should go");
});

// Puts the Guardian's view of one square's things in the test's hands: he sees only these places in its stack
function guardianSeesOnly(game, tile, places) {
  const real = game.watcherSeesThing;
  game.watcherSeesThing = function (watcher, from, thing) {
    if (thing.x !== tile.x || thing.z !== tile.z) return real.call(game, watcher, from, thing);
    return places.includes(game.stackOn(tile.x, tile.z).indexOf(thing));
  };
}

test("the Guardian drains a robot on two rocks he can see down to one tree, and spreads the rest as trees", function () {
  const game = newGame(PLAIN);
  const tile = squareAwayFromPlayer(game);
  const everyEnergy = () => game.allThings().reduce((sum, t) => sum + Energy.valueOf(t.kind), 0);
  for (const kind of ["rock", "rock", "robot"]) game.addThing(kind, tile.x, tile.z);
  const before = everyEnergy();
  const trees = game.allThings().filter(t => t.kind === "tree").length;
  run(game, 16);
  check(game.kindsOn(tile.x, tile.z).join(",") === "tree", "left " + game.kindsOn(tile.x, tile.z).join(","));
  check(game.allThings().filter(t => t.kind === "tree").length === trees + 7, "six new trees and the one left");
  check(everyEnergy() === before, "no energy lost or gained");
});

test("a robot he can see on a rock he can't: the robot goes down to a tree, the rock stays", function () {
  const game = newGame(PLAIN);
  const tile = squareAwayFromPlayer(game);
  game.addThing("rock", tile.x, tile.z);
  game.addThing("robot", tile.x, tile.z);
  guardianSeesOnly(game, tile, [1]);
  run(game, 12);
  check(game.kindsOn(tile.x, tile.z).join(",") === "rock,tree", "left " + game.kindsOn(tile.x, tile.z).join(","));
});

test("the Guardian drains a robot whose head he can see over a hill, though its ground is hidden", function () {
  const game = newGame(PLAIN);
  const w = guardianOf(game);
  // A free square whose ground he can't see, but where he would see a robot
  let found = null;
  for (const tile of game.flatTiles) {
    if (game.isTakenOrTarget(tile.x, tile.z)) continue;
    const ground = groundOf(game, tile.x, tile.z);
    w.thing.facing = Guardian.facingToward(ground.x - w.thing.foot.x, ground.z - w.thing.foot.z);
    const from = Game.lensTip(w.thing);
    const robot = { kind: "robot", x: tile.x, z: tile.z, foot: ground };
    if (!game.watcherSeesGround(w, from, tile.x, tile.z, {}) && game.watcherSeesThing(w, from, robot)) { found = tile; break; }
  }
  check(found, "no such square");
  game.addThing("robot", found.x, found.z);
  // The trees made from the points he takes stay out of it: one landing between them would hide the robot from him
  game.plantTreeSomewhere = () => true;
  run(game, 6.5);
  check(game.kindsOn(found.x, found.z).join(",") === "tree", "left " + game.kindsOn(found.x, found.z).join(","));
});

test("a tree by itself is left alone", function () {
  const game = newGame(PLAIN);
  const tile = squareAwayFromPlayer(game);
  const tree = game.addThing("tree", tile.x, tile.z);
  run(game, 5);
  check(game.topOn(tile.x, tile.z) === tree && !tree.absorbed);
});

// ---------------------------------------------------------------------------
// Pausing
// ---------------------------------------------------------------------------

test("while paused nothing moves and every action is refused", function () {
  const game = newGame(PLAIN);
  const tile = squareInGuardiansView(game);
  const robot = game.addThing("robot", tile.x, tile.z);
  game.enterBody(robot, game.middle);
  run(game, 0.1);
  game.setPaused(true);
  run(game, 20);
  check(game.player.energy === Energy.START, "drained while paused");
  check(game.make("tree", { tileX: tile.x, tileZ: tile.z }).reason === "The game is paused", "refused");
  game.setPaused(false);
  run(game, 2.2);
  check(game.player.energy === Energy.START - 1, "carries on");
});

// ---------------------------------------------------------------------------
// Winning
// ---------------------------------------------------------------------------

// Clears the Guardian off the target, makes a robot there and moves into it
function reachTarget(game) {
  absorbGuards(game);
  const t = game.target;
  for (let i = 0; i < 4; i++) game.drainTop(t.x, t.z);
  game.player.energy = 20;
  eyesAt(game, { x: t.top.x + 10, y: t.top.y + 12, z: t.top.z + 10 });
  const made = game.make("robot", { tileX: t.x, tileZ: t.z });
  check(made.ok, made.reason);
  return game.transfer(game.topOn(t.x, t.z));
}

// Absorbs every guard, wherever he stands
function absorbGuards(game) {
  for (const w of game.watchers) {
    if (w.thing.kind !== "guard") continue;
    for (let i = 0; i < 4; i++) game.drainTop(w.thing.x, w.thing.z);
  }
}

test("on the top square with watchers left, it doesn't win yet; absorbing the last one then wins", function () {
  const game = newGame(10);
  check(game.watchers.length === 3, "the Guardian and two guards");
  const guards = game.watchers.filter(w => w.thing.kind === "guard");
  for (let i = 0; i < 4; i++) game.drainTop(guards[0].thing.x, guards[0].thing.z);
  const t = game.target;
  for (let i = 0; i < 4; i++) game.drainTop(t.x, t.z);
  game.player.energy = 20;
  eyesAt(game, { x: t.top.x + 10, y: t.top.y + 12, z: t.top.z + 10 });
  check(game.make("robot", { tileX: t.x, tileZ: t.z }).ok, "robot on the top");
  check(game.transfer(game.topOn(t.x, t.z)).ok, "moved in");
  check(!game.events.some(e => e.type === "win"), "won too soon");
  check(game.events.some(e => e.type === "message" && e.text === "Absorb every watcher to win: 1 left"), "no message");
  const last = guards[1].thing;
  for (let i = 0; i < 3; i++) game.drainTop(last.x, last.z);
  check(!game.events.some(e => e.type === "win"), "won with a point left in him");
  game.drainTop(last.x, last.z);
  check(game.events.filter(e => e.type === "win").length === 1, "one win once he's gone");
});

test("the guards stand at a spread of heights, some about halfway up", function () {
  for (const number of [15, 25]) {
    const game = newGame(number);
    const flats = game.flatTiles.map(t => t.height);
    const lowest = Math.min.apply(null, flats);
    const shares = game.watchers.filter(w => w.thing.kind === "guard").map(w => (game.shapeOf(w.thing.x, w.thing.z).height - lowest) / (game.target.height - lowest));
    check(shares.some(s => s < 0.65), "level " + number + ": none lower down: " + shares.map(s => s.toFixed(2)).join(" "));
    check(shares.some(s => s > 0.65), "level " + number + ": none higher up: " + shares.map(s => s.toFixed(2)).join(" "));
  }
});

test("moving into a robot on the target wins: fireworks, then the next level after 8 seconds", function () {
  const game = newGame(PLAIN);
  const result = reachTarget(game);
  check(result.ok, result.reason);
  check(game.events.some(e => e.type === "win"), "win");
  check(game.events.some(e => e.type === "sound" && e.name === "win"), "the winning tune");
  run(game, 7.5);
  check(game.number === PLAIN, "too soon");
  run(game, 1);
  check(game.number === PLAIN + 1, "level " + game.number);
  check(game.best === PLAIN + 1, "best " + game.best);
});

test("after the last level: all levels done, no next level", function () {
  const game = newGame(PLAIN);
  game.best = Levels.COUNT;
  game.startLevel(Levels.COUNT);
  reachTarget(game);
  check(game.events.some(e => e.type === "finished"), "finished");
  run(game, 10);
  check(game.number === Levels.COUNT, "stays on the last level");
});

test("the level picker only starts levels reached", function () {
  const game = newGame(PLAIN);
  check(!game.pickLevel(3) && game.number === PLAIN, "level 3 not reached");
  game.best = 3;
  check(game.pickLevel(3) && game.number === 3, "level 3 reached");
});

// What the screen last heard about being watched (it only changes its warning and buzz when it is told)
function warningShown(game) {
  const told = game.events.filter(e => e.type === "watched");
  return told.length > 0 && told[told.length - 1].watched;
}
test("starting the level again while watched takes the warning away, paused first or not", function () {
  for (const pausedFirst of [false, true]) {
    const game = newGame(PLAIN);
    game.setSeenPlayer(guardianOf(game), true);
    check(warningShown(game), "no warning to begin with");
    if (pausedFirst) game.setPaused(true);
    // The warning must be off before the game carries on, or the page turns it on again as the pause ends
    const from = game.events.length;
    check(game.pickLevel(PLAIN), "the same level again");
    const since = game.events.slice(from).map(e => e.type);
    check(!warningShown(game) && !game.player.watched, "still warned after starting again");
    if (pausedFirst) check(since.indexOf("watched") < since.indexOf("paused"), "the pause ended while still watched: " + since.slice(0, 4));
  }
});

// ---- The counter of watchers at the top of the screen
test("the screen is told how many watchers a level has, and each time one is absorbed", function () {
  const game = newGame(6);
  const told = () => game.events.filter(e => e.type === "watchers");
  const total = game.watchers.length;
  check(total > 1 && told().length === 1 && told()[0].left === total && told()[0].total === total, "at the start: " + JSON.stringify(told()));
  // Take every point of one watcher: told once, when he goes
  const last = game.watchers[total - 1].thing;
  while (!last.absorbed) check(game.drainTop(last.x, last.z), "nothing to take");
  check(told().length === 2 && told()[1].left === total - 1 && told()[1].total === total, "one absorbed: " + JSON.stringify(told()));
  // The level again: all of them back
  game.startLevel(6);
  check(told()[2].left === total, "the level again: " + JSON.stringify(told()));
});

// ---- The tutorial (level 1)
test("on the tutorial the Guardian is asleep: standing in his view for a minute costs nothing", function () {
  const game = newGame(1);
  const guardian = guardianOf(game);
  const body = game.player.body.foot;
  guardian.thing.facing = Guardian.facingToward(body.x - guardian.thing.foot.x, body.z - guardian.thing.foot.z);
  const facing = guardian.thing.facing;
  run(game, 60);
  check(game.player.energy === Energy.START && !game.player.dead, "energy " + game.player.energy);
  check(guardian.thing.facing === facing, "he turned");
  check(!game.events.some(e => e.type === "watched" && e.watched), "warned");
});
test("on level 2 the Guardian is awake and turns after the level's turn time", function () {
  const game = newGame(2);
  const guardian = guardianOf(game);
  const facing = guardian.thing.facing;
  run(game, Levels.get(2).turnSeconds + 3);
  check(guardian.thing.facing !== facing, "he never turned");
});
test("watchers on a later level turn sooner", function () {
  const game = newGame(Levels.COUNT);
  const guardian = guardianOf(game);
  const facing = guardian.thing.facing;
  run(game, Levels.get(Levels.COUNT).turnSeconds + 3);
  check(Levels.get(Levels.COUNT).turnSeconds < 30, "turn time");
  check(guardian.thing.facing !== facing || guardian.phase !== "wait", "he never turned");
});

finish();
