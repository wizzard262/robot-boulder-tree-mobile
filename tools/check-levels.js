// check-levels: plays every level with the real game rules (no watchers turning) to find out whether it can be won,
// and how much energy is left to spare on the way. Run: node tools/check-levels.js [level numbers...] [--save]
//   --save keeps each route found in tests/fixtures/level-routes.json, which tests/levels.test.js plays again
//   For each level it prints: won or stuck, the energy in sight from the start, and for the safest route it
//   found the moves and the least energy left in hand after paying for a tower (before the old body comes back).
// The watchers never look here, so a level it can't win is impossible for anyone; a small spare means very hard.
const Game = require("../js/game.js");
const { Levels, Energy, Scenery } = require("../js/rules.js");

// Trying a change: START_ENERGY=15 starts every level with that much energy
if (process.env.START_ENERGY) Energy.START = Number(process.env.START_ENERGY);

// Trying a change: SEED=1234 gives the level(s) asked for that landscape instead
if (process.env.SEED) {
  for (const number of process.argv.slice(2).map(Number).filter(Boolean)) Levels.LIST[number - 1].seed = Number(process.env.SEED);
}

// Trying a change: NO_LEDGES=1 plays the landscapes without the ledges on the hillsides
if (process.env.NO_LEDGES) require("../js/landscape.js").addLedges = function (heights) { return heights; };

// How far away (in squares) a player can sensibly build: far squares are tiny on a phone (MAX_REACH=12 to change)
const MAX_REACH = Number(process.env.MAX_REACH || 8);

// How many positions to try before giving up on a level
const MAX_EXPANSIONS = 4000;

// The tallest pile of rocks a route may use under a new robot (Steve: never more than 5 boulders for a step up)
const MAX_ROCKS = 5;

// A key for a square
function keyOf(x, z) {
  return x + "," + z;
}

// Takes a copy of everything that changes during play: the things on each square, the player's body and energy
function snapshot(game) {
  const things = [];

  // For each square's stack, copy every thing on it, bottom to top
  for (const key of Object.keys(game.stacks)) {
    for (const thing of game.stacks[key]) {
      things.push({ id: thing.id, kind: thing.kind, x: thing.x, z: thing.z, foot: thing.foot, facing: thing.facing, owned: thing.owned, pointsLeft: thing.pointsLeft });
    }
  }
  const bodyId = game.player.body ? game.player.body.id : null;
  return { things: things, bodyId: bodyId, energy: game.player.energy, nextId: game.nextId };
}

// Puts the game back as a snapshot had it
function restore(game, saved) {
  game.stacks = {};
  game.player.body = null;

  // For each saved thing, a fresh copy on its square
  for (const copy of saved.things) {
    const thing = Object.assign({ absorbed: false }, copy);
    const key = keyOf(thing.x, thing.z);
    if (!game.stacks[key]) game.stacks[key] = [];
    game.stacks[key].push(thing);
    if (thing.id === saved.bodyId) game.player.body = thing;
  }
  game.player.eye = Game.eyeOf(game.player.body);
  game.player.energy = saved.energy;
  game.player.drain = null;
  game.player.dead = false;
  game.nextId = saved.nextId;

  // Each watcher's record points at his thing: point it at the fresh copy, or mark him gone
  const byId = {};
  for (const key of Object.keys(game.stacks)) for (const thing of game.stacks[key]) byId[thing.id] = thing;
  for (const watcher of game.watchers) {
    if (watcher.thingId === undefined) watcher.thingId = watcher.thing.id;
    watcher.thing = byId[watcher.thingId] || { id: watcher.thingId, absorbed: true };
  }
}

// Absorbs every whole stack whose ground the player can see, again and again, as each one gone may open a new view.
// Returns the energy gained.
function harvest(game) {
  let gained = 0;
  let changed = true;

  // Keep sweeping until a sweep takes nothing
  while (changed) {
    changed = false;
    for (const key of Object.keys(game.stacks)) {
      const stack = game.stacks[key];
      if (stack.length === 0) continue;
      const top = stack[stack.length - 1];
      if (top.owned) continue;
      if (!game.playerSeesGroundOf(top.x, top.z)) continue;

      // Drain this square right down
      while (game.isTaken(top.x, top.z) && game.drainTop(top.x, top.z)) {
        game.player.energy += 1;
        gained += 1;
      }
      changed = true;
    }
  }
  return gained;
}

// True if the player can win from here: the target square empty, a robot made there and moved into, and every
// watcher absorbed by then (the ones still left may be in sight from up there)
function canWinNow(game) {
  const target = game.target;
  if (game.isTaken(target.x, target.z)) return false;
  const tried = snapshot(game);
  const made = game.make("robot", { tileX: target.x, tileZ: target.z });
  if (made.ok) {
    game.transfer(game.topOn(target.x, target.z), true);
    harvest(game);
  }
  const won = game.wonLevel;
  restore(game, tried);
  game.wonLevel = false;
  return won;
}

// Tries building a tower of rocks with a robot on top on a square, then moving into it and absorbing what's in sight.
// Returns the new snapshot and what the tower cost, or null if it can't be done.
function tryMove(game, from, x, z, rocks) {
  restore(game, from);
  const cost = rocks * Energy.valueOf("rock") + Energy.valueOf("robot");
  if (game.player.energy < cost) return null;

  // The rocks, one at a time, then the robot
  for (let n = 0; n < rocks; n++) {
    if (!game.make("rock", { tileX: x, tileZ: z }).ok) return null;
  }
  if (!game.make("robot", { tileX: x, tileZ: z }).ok) return null;

  // Move in, then take back whatever can be seen (the old body and its rocks, if in sight)
  const robot = game.topOn(x, z);
  const moved = game.transfer(robot, game.playerSeesRobot(robot));
  if (!moved.ok) return null;
  const lowest = game.player.energy;
  harvest(game);
  // Spare: what was left in hand while the tower stood and before the old body came back
  return { state: snapshot(game), cost: cost, lowest: lowest };
}

// The flat squares the player could build on from here: free (or a rock on top) and in sight
function buildableSquares(game) {
  const squares = [];
  const body = game.player.body;
  for (const tile of game.flatTiles) {
    if (tile.x === game.target.x && tile.z === game.target.z) continue;
    const away = Math.sqrt((tile.x - body.x) * (tile.x - body.x) + (tile.z - body.z) * (tile.z - body.z));
    if (away > MAX_REACH) continue;
    const choices = game.choicesOn(tile.x, tile.z);
    if (!choices.canMake) continue;
    const top = game.standingPoint(tile.x, tile.z);
    if (!game.playerCanSee({ x: top.x, y: top.y + 0.3, z: top.z }, {})) continue;
    squares.push(tile);
  }
  return squares;
}

// The player's eye height in a snapshot
function eyeHeight(game, saved) {
  restore(game, saved);
  return game.player.eye.y;
}

// Plays one level: best-first over positions, the safest route first (the most energy kept in hand after paying
// for each tower), then the highest eyes, then the most energy
function checkLevel(number) {
  const game = new Game({ random: () => 0.5 });
  game.startLevel(number);

  // The start: absorb everything in sight first
  const treesInSight = harvest(game);
  const start = { state: snapshot(game), steps: 0, lowest: game.player.energy, biggestTower: 0, eye: game.player.eye.y, path: [] };
  const startEnergy = start.state.energy;
  const queue = [start];
  const seen = new Set();
  let expansions = 0;
  let best = start;

  // For each position, highest first, we must:
  while (queue.length > 0 && expansions < MAX_EXPANSIONS) {
    queue.sort(function (a, b) {
      if (b.lowest !== a.lowest) return b.lowest - a.lowest;
      if (b.eye !== a.eye) return b.eye - a.eye;
      return b.state.energy - a.state.energy;
    });
    const node = queue.shift();
    restore(game, node.state);

    // Skip a position already tried with as much energy
    const body = game.player.body;
    const key = keyOf(body.x, body.z) + "/" + game.kindsOn(body.x, body.z).length + "/" + node.state.energy;
    if (seen.has(key)) continue;
    seen.add(key);
    expansions += 1;
    if (node.eye > best.eye) best = node;

    // Won?
    if (canWinNow(game)) {
      return { number: number, treesInSight: treesInSight, won: true, steps: node.steps + 1, lowest: node.lowest, biggestTower: node.biggestTower, startEnergy: startEnergy, path: node.path, expansions: expansions };
    }

    // Each square in sight, each height of tower that's affordable
    const squares = buildableSquares(game);
    for (const tile of squares) {
      for (let rocks = 0; rocks <= MAX_ROCKS; rocks++) {
        const moved = tryMove(game, node.state, tile.x, tile.z, rocks);
        if (!moved) break;
        const eye = eyeHeight(game, moved.state);
        // Only moves that go up, or that bring more energy into reach (even going down a little)
        const goesUp = eye > node.eye + 0.01;
        const gainsEnergy = moved.state.energy > node.state.energy;
        if (!goesUp && !gainsEnergy) continue;
        queue.push({
          state: moved.state,
          steps: node.steps + 1,
          lowest: Math.min(node.lowest, moved.lowest),
          biggestTower: Math.max(node.biggestTower, moved.cost),
          eye: eye,
          path: node.path.concat([{ x: tile.x, z: tile.z, rocks: rocks, energyAfter: moved.state.energy }]),
        });
      }
    }
  }
  return { number: number, treesInSight: treesInSight, won: false, startEnergy: startEnergy, bestEye: best.eye, path: best.path, expansions: expansions };
}

// Plays a saved route on a fresh level: the moves in order, absorbing all in sight after each, then the robot on the
// top square. Returns { won, spare, farthest } (spare = the least energy left in hand after paying for a tower;
// farthest = the most squares away from the body that the route ever builds).
function replayRoute(number, route) {
  const game = new Game({ random: () => 0.5 });
  let won = false;
  game.on(function (event) { if (event.type === "win") won = true; });
  game.startLevel(number);
  harvest(game);
  let spare = game.player.energy;
  let farthest = 0;

  // For each move: the rocks, the robot, move in, note what's left in hand, then absorb what's now in sight
  for (const move of route) {
    const body = game.player.body;
    farthest = Math.max(farthest, Math.sqrt((move.x - body.x) * (move.x - body.x) + (move.z - body.z) * (move.z - body.z)));
    for (let n = 0; n < move.rocks; n++) {
      if (!game.make("rock", { tileX: move.x, tileZ: move.z }).ok) return { won: false, spare: spare, farthest: farthest };
    }
    if (!game.make("robot", { tileX: move.x, tileZ: move.z }).ok) return { won: false, spare: spare, farthest: farthest };
    const robot = game.topOn(move.x, move.z);
    if (!game.transfer(robot, game.playerSeesRobot(robot)).ok) return { won: false, spare: spare, farthest: farthest };
    spare = Math.min(spare, game.player.energy);
    harvest(game);
  }

  // The last step: a robot on the top square, and in
  const target = game.target;
  if (!game.make("robot", { tileX: target.x, tileZ: target.z }).ok) return { won: false, spare: spare, farthest: farthest };
  spare = Math.min(spare, game.player.energy);
  game.transfer(game.topOn(target.x, target.z), true);
  harvest(game);
  return { won: won, spare: spare, farthest: farthest };
}

// Where the safest route found for each level is kept, for tests/levels.test.js to play again quickly
const ROUTES_FILE = require("path").join(__dirname, "..", "tests", "fixtures", "level-routes.json");

// Run from the command line: check each level asked for (or all of them); --save keeps the routes found
function main() {
  const args = process.argv.slice(2);
  const save = args.indexOf("--save") !== -1;
  const asked = args.map(Number).filter(Boolean);
  const numbers = asked.length > 0 ? asked : Levels.LIST.map(function (level) { return level.number; });
  const fs = require("fs");
  const routes = fs.existsSync(ROUTES_FILE) ? JSON.parse(fs.readFileSync(ROUTES_FILE, "utf8")) : {};

  // For each level: search, print what was found, and keep the route
  for (const number of numbers) {
    const started = Date.now();
    const result = checkLevel(number);
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    const game = new Game({ random: () => 0.5 });
    game.startLevel(number);
    const startHeight = game.startTile.height;
    const topHeight = game.target.height;
    const line = "Level " + number + " (start height " + startHeight + ", top " + topHeight + ", energy in sight at the start " + result.treesInSight + "): ";
    if (result.won) {
      console.log(line + "WON in " + result.steps + " moves; safest route leaves " + result.lowest + " energy spare at its tightest; tallest pile " + Math.max.apply(null, result.path.map(function (m) { return m.rocks; }).concat([0])) + " rocks (" + seconds + "s)");
      routes[number] = result.path.map(function (move) { return { x: move.x, z: move.z, rocks: move.rocks }; });
    } else {
      console.log(line + "STUCK; best eye height " + result.bestEye.toFixed(1) + " after " + result.path.length + " moves (" + result.expansions + " tried, " + seconds + "s)");
    }
    if (process.env.SHOW_PATH) console.log("  " + JSON.stringify(result.path));
  }

  // Keep the routes, one level a line
  if (save) {
    const lines = Object.keys(routes).sort(function (a, b) { return a - b; }).map(function (number) {
      return '  "' + number + '": ' + JSON.stringify(routes[number]);
    });
    fs.writeFileSync(ROUTES_FILE, "{\n" + lines.join(",\n") + "\n}\n");
    console.log("Routes saved in " + ROUTES_FILE);
  }
}

if (require.main === module) main();
module.exports = { checkLevel: checkLevel, replayRoute: replayRoute, ROUTES_FILE: ROUTES_FILE, MAX_REACH: MAX_REACH, MAX_ROCKS: MAX_ROCKS };
