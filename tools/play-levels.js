// play-levels: a pretend player plays whole levels with the watchers awake, looking, draining and turning, to see
// whether each level can really be finished. Run: node tools/play-levels.js [levels, like 27 or 27-50] [options]
//   --games 10    how many games of each level (each with other random turns, trees and hand speed)
//   --slow 1.5    how much slower than usual the player's hands are (1 = usual)
//   --minutes 40  how long (in game time) before a game counts as not finished
//   --jobs 8      how many games to play side by side
//   --vary        each game is a different sort of player (bolder, more careful, more of a wanderer): for hard levels
//   --log         prints every move (best with one level and --games 1)
// It uses the real rules (js/game.js) and only their own checks for what may be done. Like a person, it takes time to
// aim, tap and look round after a teleport, reacts late to a warning, builds no more than 8 squares away and only on
// ground it can see. It knows the landscape and where every watcher is facing (a person has the view from above, the
// arrows and the hatching), but not which way one turns until he has turned once.
// It's a decent player, not a perfect one: a win proves a level can be won; no win doesn't prove that it can't.
const os = require("os");
const { fork } = require("child_process");
const Game = require("../js/game.js");
const Geometry = require("../js/geometry.js");
const { Levels, Energy, Guardian } = require("../js/rules.js");
const { MAX_REACH, MAX_ROCKS } = require("./check-levels.js");

// How long things take the player, in seconds
const AIM = 1.2;            // turn and point at something
const AIM_FAR = 2.2;        // the same, more than 8 squares away (zooming in)
const TAP = 0.5;            // press a build button
const TELEPORT = 0.8;       // press TELEPORT
const LOOK_ROUND = 1.5;     // find out where you are after a teleport
const REACT = 0.7;          // notice "A WATCHER SEES YOU!"

// How far away (in squares) the player absorbs trees and builds on the top square; how much is plenty of energy
const ABSORB_REACH = 16;
const TOP_REACH = 12;
const PLENTY = 45;

// How often the game moves on, in seconds
const TICK = 0.1;

// Where on a square to look for ground in sight when planning (the real rules decide when playing)
const PLAN_SPOTS = [[0, 0], [2.6, 2.6], [-2.6, 2.6], [2.6, -2.6], [-2.6, -2.6]];

// Repeatable random numbers from 0 to 1
function makeRandom(seed) {
  let state = seed >>> 0;
  return function () {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function squaresApart(a, b) {
  return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.z - b.z) * (a.z - b.z));
}

// ---------------------------------------------------------------------------
// The plan: from every square and pile height, which squares' ground is in sight, and how many moves to a goal
// ---------------------------------------------------------------------------

// True if, on the bare landscape, eyes at this point see some of a flat square's ground
function seesBareGround(terrain, eye, tile) {
  const ground = Geometry.tileTop(tile.x, tile.z, tile.height);
  if (eye.y <= ground.y) return false;
  return PLAN_SPOTS.some(function (spot) {
    const at = Geometry.vec(ground.x + spot[0], ground.y - 0.001, ground.z + spot[1]);
    const hit = Geometry.firstHit(terrain, eye, at, function () { return null; }, false);
    return hit !== null && hit.tileX === tile.x && hit.tileZ === tile.z;
  });
}

// For every flat square and pile of 0 to 5 rocks: the numbers of the squares in sight and in reach
function makePlan(game) {
  const tiles = game.flatTiles;
  const plan = { tiles: tiles, index: {}, sights: [], fields: {} };
  tiles.forEach(function (tile, i) { plan.index[tile.x + "," + tile.z] = i; });
  for (const tile of tiles) {
    const top = Geometry.tileTop(tile.x, tile.z, tile.height);
    const near = [];
    tiles.forEach(function (other, j) { if (other !== tile && squaresApart(tile, other) <= TOP_REACH) near.push(j); });
    const seen = new Set();
    for (let rocks = 0; rocks <= MAX_ROCKS; rocks++) {
      // Higher up sees everything lower down did, so only the rest need checking
      const eye = Geometry.vec(top.x, top.y + rocks * 4 + Geometry.EYE_HEIGHT, top.z);
      for (const j of near) if (!seen.has(j) && seesBareGround(game.terrain, eye, tiles[j])) seen.add(j);
      plan.sights.push(Array.from(seen));
    }
  }
  return plan;
}

// The moves left to a square from every square and pile (taller piles count a little more); worked out back from it
function movesTo(plan, goal) {
  const key = goal.x + "," + goal.z;
  if (plan.fields[key]) return plan.fields[key];
  const goalIndex = plan.index[key];
  const piles = MAX_ROCKS + 1;
  const left = new Array(plan.tiles.length * piles).fill(Infinity);
  const seenFrom = plan.tiles.map(function () { return []; });
  plan.sights.forEach(function (list, node) {
    const from = plan.tiles[Math.floor(node / piles)];
    for (const j of list) if (j === goalIndex || squaresApart(from, plan.tiles[j]) <= MAX_REACH) seenFrom[j].push(node);
  });
  const queue = seenFrom[goalIndex].map(function (node) { left[node] = 1; return node; });
  while (queue.length > 0) {
    const node = queue.shift();
    const cost = left[node] + 1 + 0.35 * (node % piles);
    for (const before of seenFrom[Math.floor(node / piles)]) {
      if (cost < left[before] - 1e-9) { left[before] = cost; queue.push(before); }
    }
  }
  plan.fields[key] = left;
  return left;
}

// ---------------------------------------------------------------------------
// The player
// ---------------------------------------------------------------------------

// A player's style picked at random
function varied(random) {
  return { fear: 0.4 + 1.2 * random(), wander: 6 * random(), keep: Math.floor(9 * random()) };
}

function Player(game, plan, options) {
  this.game = game;
  this.plan = plan;
  this.random = options.random;
  this.slow = options.slow;
  this.log = options.log ? function (words) { console.log(game.time.toFixed(0).padStart(5) + "s  energy " + String(game.player.energy).padStart(2) + "  " + words); } : function () {};
  // What sort of player: how much being seen matters, how much it wanders, and how much spare energy it likes to keep
  this.style = options.vary ? varied(this.random) : { fear: 1, wander: 1.5, keep: 4 };
  this.visits = {};
  this.waited = 0;
  this.over = null;
  this.lowest = game.player.energy;
  this.drained = 0;
  this.moves = 0;
  this.turnsSeen = {};
}

// Lets the game run for this long; stops early (true) once "until" says so, or the game is over
Player.prototype.wait = function (seconds, until) {
  const end = this.game.time + seconds;
  while (!this.over && this.game.time < end - 1e-9) {
    this.game.update(TICK);
    this.lowest = Math.min(this.lowest, this.game.player.energy);
    for (const watcher of this.game.watchers) if (watcher.phase === "turn") this.turnsSeen[watcher.id] = true;
    if (until && until()) return true;
  }
  return !!this.over;
};

// A person's time for something: never quite the same twice
Player.prototype.hands = function (seconds) {
  return seconds * this.slow * (0.75 + 0.5 * this.random());
};

// The watchers still there
Player.prototype.watchers = function () {
  return this.game.watchers.filter(function (watcher) { return !watcher.thing.absorbed; });
};

// How many watchers would see a robot on this pile: now, and after each one's next turn
Player.prototype.dangerAt = function (x, z, rocks) {
  const game = this.game;
  const ground = game.squareGround(x, z);
  const robot = { kind: "robot", x: x, z: z, foot: Geometry.vec(ground.x, ground.y + rocks * 4, ground.z) };
  const danger = { now: 0, next: 0 };
  for (const watcher of this.watchers()) {
    const real = watcher.thing.facing;
    const base = watcher.phase === "turn" ? watcher.turnTo : real;
    const looksFrom = function (facing) {
      watcher.thing.facing = facing;
      const sees = game.watcherSeesThing(watcher, Game.lensTip(watcher.thing), robot);
      watcher.thing.facing = real;
      return sees;
    };
    if (looksFrom(base)) danger.now += 1;
    // Which way he turns is only known once he has been seen to turn
    const ways = this.turnsSeen[watcher.id] ? [watcher.turnDirection] : [1, -1];
    for (const way of ways) if (looksFrom(Guardian.turned(base, way))) danger.next += 1 / ways.length;
  }
  return danger;
};

// The number of points standing on a square
Player.prototype.pointsOn = function (stack) {
  return stack.reduce(function (sum, thing) {
    return sum + (thing.pointsLeft === null ? Energy.valueOf(thing.kind) : thing.pointsLeft);
  }, 0);
};

// What can be absorbed from here, the best value for time first
Player.prototype.meals = function () {
  const game = this.game;
  const found = [];
  for (const key in game.stacks) {
    const stack = game.stacks[key];
    if (stack.length === 0) continue;
    const top = stack[stack.length - 1];
    if (top.owned) continue;
    const away = squaresApart(top, game.player.body);
    const isWatcher = Guardian.isWatcher(top.kind);
    if (!isWatcher && away > ABSORB_REACH) continue;
    if (!isWatcher && game.player.energy >= PLENTY) continue;
    if (!game.playerSeesGroundOf(top.x, top.z)) continue;
    const points = this.pointsOn(stack);
    const aim = away > MAX_REACH ? AIM_FAR : AIM;
    found.push({ thing: top, isWatcher: isWatcher, points: points, aim: aim, worth: points / (aim + points * 0.7) + (isWatcher ? 2 : 0) });
  }
  return found.sort(function (a, b) { return b.worth - a.worth; });
};

// Points at a stack and absorbs it all; stops if a watcher sees the player, unless told to carry on
Player.prototype.eat = function (meal, carryOn) {
  const game = this.game;
  const seen = function () { return !carryOn && game.player.watched; };
  if (this.wait(this.hands(meal.aim), seen)) return;
  const top = game.topOn(meal.thing.x, meal.thing.z);
  if (!top || !game.absorb({ thing: top }).ok) return;
  if (meal.isWatcher) this.log("absorbing the watcher on " + top.x + "," + top.z);
  this.wait(60, function () { return !game.player.drain || seen(); });
  game.stopAbsorb();
};

// Where this player's body stands in the plan
Player.prototype.nodeOf = function (x, z, rocks) {
  return this.plan.index[x + "," + z] * (MAX_ROCKS + 1) + Math.min(rocks, MAX_ROCKS);
};

// The square to make for: the top; or, once standing on it with watchers left out of sight, the nearest of theirs
Player.prototype.goal = function () {
  const game = this.game;
  const topIsClear = !Guardian.isWatcher((game.topOn(game.target.x, game.target.z) || {}).kind);
  const left = this.watchers();
  if (!topIsClear || left.length === 0 || !this.beenOnTop) return game.target;
  const body = game.player.body;
  left.sort(function (a, b) { return squaresApart(a.thing, body) - squaresApart(b.thing, body); });
  return left[0].thing;
};

// Every tower the player could build now and afford, scored: nearer the goal, out of sight, cheap, near more energy
Player.prototype.bestMove = function () {
  const game = this.game;
  const body = game.player.body;
  const goal = this.goal();
  const left = movesTo(this.plan, goal);
  const here = Math.min(left[this.nodeOf(body.x, body.z, game.kindsOn(body.x, body.z).length - 1)], 40);
  const moves = [];
  for (const tile of game.flatTiles) {
    if (tile.x === game.target.x && tile.z === game.target.z) continue;
    if (squaresApart(tile, body) > MAX_REACH) continue;
    const stack = game.stackOn(tile.x, tile.z);
    if (stack.some(function (thing) { return thing.kind !== "rock"; })) continue;
    if (!game.playerSeesGroundOf(tile.x, tile.z)) continue;
    for (let rocks = stack.length; rocks <= MAX_ROCKS; rocks++) {
      const cost = (rocks - stack.length) * 2 + 3;
      if (cost > game.player.energy - 1) break;
      const spare = game.player.energy - cost;
      const toGo = Math.min(left[this.nodeOf(tile.x, tile.z, rocks)], 40);
      const score = (here - toGo) * 3 - cost * 0.35 - (this.visits[tile.x + "," + tile.z] || 0) * 2.5
        - (spare < this.style.keep ? 4 : 0) + this.random() * this.style.wander;
      moves.push({ x: tile.x, z: tile.z, rocks: rocks, build: rocks - stack.length, cost: cost, toGo: toGo, score: score });
    }
  }

  // Only the likeliest get the slower checks: who would see it, and the energy in sight from it
  moves.sort(function (a, b) { return b.score - a.score; });
  const likely = moves.slice(0, 40);
  for (const move of likely) {
    const danger = this.dangerAt(move.x, move.z, move.rocks);
    move.danger = danger;
    move.score -= (danger.now * 7 + danger.next * 2) * this.style.fear;
  }
  likely.sort(function (a, b) { return b.score - a.score; });
  const few = likely.slice(0, 10);
  for (const move of few) move.score += Math.min(this.energyInSightFrom(move), 15) * (game.player.energy < 20 ? 0.6 : 0.2);
  few.sort(function (a, b) { return b.score - a.score; });
  return few[0] || null;
};

// The points a player on top of this tower could absorb (their body here included, as it's left behind)
Player.prototype.energyInSightFrom = function (move) {
  const game = this.game;
  const ground = game.squareGround(move.x, move.z);
  const realEye = game.player.eye;
  let points = 0;
  game.player.eye = Geometry.vec(ground.x, ground.y + move.rocks * 4 + Geometry.EYE_HEIGHT, ground.z);
  for (const key in game.stacks) {
    const stack = game.stacks[key];
    if (stack.length === 0 || squaresApart(stack[0], move) > ABSORB_REACH) continue;
    if (game.playerSeesGroundOf(stack[0].x, stack[0].z)) points += this.pointsOn(stack);
  }
  game.player.eye = realEye;
  return points;
};

// Builds a tower and teleports into the robot on it; true if the player got there
Player.prototype.goTo = function (move) {
  const game = this.game;
  const target = { tileX: move.x, tileZ: move.z };
  if (this.wait(this.hands(AIM))) return false;
  for (let n = 0; n < move.build; n++) {
    if (!game.make("rock", target).ok) return false;
    if (this.wait(this.hands(TAP))) return false;
  }
  if (!game.make("robot", target).ok) return false;
  if (this.wait(this.hands(TELEPORT))) return false;
  const robot = game.topOn(move.x, move.z);
  if (!robot || robot.kind !== "robot" || !game.transfer(robot, false).ok) return false;
  this.moves += 1;
  this.waited = 0;
  const key = move.x + "," + move.z;
  this.visits[key] = (this.visits[key] || 0) + 1;
  this.log("teleported to " + key + " on " + move.rocks + " rocks" + (move.toGo === undefined ? " (the top)" : ", " + move.toGo.toFixed(1) + " to go"));
  if (game.isOnTarget()) this.beenOnTop = true;
  this.wait(this.hands(LOOK_ROUND));
  return true;
};

// One decision: get out of sight, absorb, go for the top, move on, or wait
Player.prototype.decide = function () {
  const game = this.game;
  const seen = game.player.watched;
  if (seen && this.wait(this.hands(REACT))) return;
  const meals = this.meals();

  // Seen by a watcher who can be absorbed: do that, if there's the energy to stand it
  const seers = this.watchers().filter(function (watcher) { return watcher.seesPlayer; });
  const prey = meals.find(function (meal) { return meal.isWatcher && (!seen || seers.some(function (s) { return s.thing === meal.thing; })); });
  if (prey && game.player.energy > seers.length * 3 + 1) return this.eat(prey, true);

  // The top square is free and in sight: go there if every watcher is gone, or to look for the ones that are left
  const top = game.target;
  const onTop = game.isOnTarget();
  if (!onTop && !game.isTaken(top.x, top.z) && game.player.energy > 6 && (this.watchers().length === 0 || !this.beenOnTop)
    && squaresApart(top, game.player.body) <= TOP_REACH && game.playerSeesGroundOf(top.x, top.z)) {
    if (this.goTo({ x: top.x, z: top.z, rocks: 0, build: 0 })) return;
  }

  // Not seen: absorb what's in sight first
  if (!seen && meals.length > 0) return this.eat(meals[0], false);

  // Move on. Picky at first, less so the longer it has waited, and not picky at all when seen
  const move = this.bestMove();
  const picky = seen ? -12 : 1 - this.waited / 12;
  const worthIt = move && move.score > picky && (!seen || move.danger.now < seers.length);
  if (worthIt) {
    this.goTo(move);
    return;
  }

  // Seen with nowhere to go: absorb whatever there is to keep going
  if (seen && meals.length > 0) return this.eat(meals[0], true);

  // Wait for the watchers to turn; give up after a very long time
  this.waited += 2;
  if (this.waited > 400) { this.over = "stuck"; return; }
  this.wait(2, function () { return !seen && game.player.watched; });
};

// ---------------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------------

// Plays one game of a level. Returns { result: "won" | "absorbed" | "stuck" | "time", seconds, moves, lowest, drained }
function playGame(number, seed, options, plan) {
  const game = new Game({ random: makeRandom(number * 1000 + seed) });
  // The hatching is only drawing and slow to work out: leave it out (unless a test asks for it)
  if (!options.hatching) {
    game.updateHatching = function () {};
    game.clearHatching = function () {};
  }
  game.startLevel(number);
  const thePlan = plan || makePlan(game);
  const player = new Player(game, thePlan, { random: makeRandom(number * 7919 + seed), slow: options.slow, vary: options.vary, log: options.log });
  game.on(function (event) {
    if (event.type === "win") player.over = "won";
    if (event.type === "dead") player.over = "absorbed";
  });
  const drainPlayer = game.watcherDrainsPlayer;
  game.watcherDrainsPlayer = function () { player.drained += 1; drainPlayer.call(game); };

  // A look round first, then one decision after another
  player.wait(player.hands(LOOK_ROUND));
  while (!player.over) {
    if (game.time > options.minutes * 60) { player.over = "time"; break; }
    const before = game.time;
    player.decide();
    // A decision that took no time (something refused) still costs a moment
    if (!player.over && game.time === before) player.wait(0.5);
  }
  return {
    number: number, seed: seed, result: player.over, seconds: Math.round(game.time), moves: player.moves,
    lowest: player.lowest, drained: player.drained, watchersLeft: player.watchers().length, plan: thePlan,
  };
}

// The levels asked for: "27", "27-50", or all but the tutorial
function levelsFrom(words) {
  const numbers = [];
  for (const word of words) {
    const ends = word.split("-").map(Number);
    for (let n = ends[0]; n <= (ends[1] || ends[0]); n++) numbers.push(n);
  }
  return numbers.length > 0 ? numbers : Levels.LIST.map(function (level) { return level.number; }).filter(function (n) { return n > 1; });
}

// One level's line in the report
function report(number, games) {
  const wins = games.filter(function (game) { return game.result === "won"; });
  const count = function (result) { return games.filter(function (game) { return game.result === result; }).length; };
  const middle = function (list) { return list.slice().sort(function (a, b) { return a - b; })[Math.floor(list.length / 2)]; };
  let line = "Level " + number + ": won " + wins.length + " of " + games.length;
  if (wins.length > 0) {
    line += "; a win takes about " + Math.round(middle(wins.map(function (g) { return g.seconds; })) / 60) + " min, "
      + middle(wins.map(function (g) { return g.moves; })) + " moves, energy down to " + middle(wins.map(function (g) { return g.lowest; }));
  }
  if (wins.length < games.length) line += "; lost: " + count("absorbed") + " absorbed, " + count("stuck") + " stuck, " + count("time") + " out of time";
  return line;
}

function main() {
  const args = process.argv.slice(2);
  const option = function (name, usual) {
    const at = args.indexOf("--" + name);
    if (at === -1) return usual;
    return Number(args.splice(at, 2)[1]);
  };
  const logAt = args.indexOf("--log");
  if (logAt !== -1) args.splice(logAt, 1);
  const varyAt = args.indexOf("--vary");
  if (varyAt !== -1) args.splice(varyAt, 1);
  const options = { vary: varyAt !== -1, slow: option("slow", 1), minutes: option("minutes", 40), log: logAt !== -1 };
  const games = option("games", 10);
  const firstSeed = option("seed", 1);
  const jobs = option("jobs", Math.max(1, Math.floor(os.cpus().length / 2)));
  const numbers = levelsFrom(args);

  // Showing every move: just play here, one after another
  if (options.log) {
    for (const number of numbers) for (let n = 0; n < games; n++) console.log(report(number, [playGame(number, firstSeed + n, options)]));
    return;
  }

  // Share the levels out, each worker taking the next when it's free
  const queue = numbers.slice();
  const results = {};
  const next = function (worker) {
    if (queue.length === 0) { worker.disconnect(); return; }
    worker.send({ number: queue.shift(), firstSeed: firstSeed, games: games, options: options });
  };
  for (let n = 0; n < Math.min(jobs, numbers.length); n++) {
    const worker = fork(__filename, ["--worker"]);
    worker.on("message", function (done) {
      results[done.number] = done.games;
      console.log(report(done.number, done.games));
      next(worker);
    });
    next(worker);
  }
  process.on("exit", function () {
    const neverWon = numbers.filter(function (n) { return !results[n] || !results[n].some(function (g) { return g.result === "won"; }); });
    console.log("Won at least once: " + (numbers.length - neverWon.length) + " of " + numbers.length + " levels" + (neverWon.length > 0 ? "; never won: " + neverWon.join(", ") : ""));
  });
}

// A worker plays all the games of the level it's given, working out the plan only once
function work() {
  process.on("message", function (job) {
    const games = [];
    let plan = null;
    for (let n = 0; n < job.games; n++) {
      const seed = job.firstSeed + n;
      const played = playGame(job.number, seed, job.options, plan);
      plan = played.plan;
      delete played.plan;
      games.push(played);
    }
    process.send({ number: job.number, games: games });
  });
}

if (require.main === module) {
  if (process.argv[2] === "--worker") work();
  else main();
}
module.exports = { playGame: playGame };
