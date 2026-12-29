// find-level: finds a good landscape (seed) for a level. Tries many seeds and keeps those that pass the step check
// (tools/step-check.js: no trap squares, the start not stuck) and have room for all the guards; then, longest climb
// first, plays each with tools/check-levels.js until one can be won with at least 5 energy spare.
// Run: node tools/find-level.js <level> [how many seeds, 150] [first seed, level x 1000 + 1]
// Or: node tools/find-level.js <level> --wins 35 [--first seed] [--seconds 90] [--shape central|valleys|pillars|hills]
//   looks instead for a landscape that the pretend player (tools/play-levels.js, watchers awake) wins about 35 times
//   in 100: a few games on each seed that passes the step check, more on the promising ones, then prints the nearest.
// It prints the seed to put in js/rules.js; then run node tools/check-levels.js <level> --save
const { Levels } = require("../js/rules.js");
const Game = require("../js/game.js");
const { stuckSquares } = require("./step-check.js");
const { checkLevel } = require("./check-levels.js");
const { playGame } = require("./play-levels.js");

// The least energy the safest route may leave in hand (as tests/levels.test.js asks)
const MIN_SPARE = 5;

// How many of the best-climbing seeds to play before giving up
const MAX_PLAYED = 8;

// True if the level, with this seed, has room for all its guards
function guardsFit(number) {
  const game = new Game({ random: function () { return 0.5; } });
  game.startLevel(number);
  return game.watchers.length === 1 + Levels.get(number).guards;
}

// How many of these games in 100 the pretend player wins, each with a different sort of player
function winsInHundred(number, firstSeed, games) {
  let plan = null;
  let wins = 0;
  for (let n = 0; n < games; n++) {
    const played = playGame(number, firstSeed + n, { slow: 1, minutes: 30, vary: true }, plan);
    plan = played.plan;
    if (played.result === "won") wins += 1;
  }
  return 100 * wins / games;
}

// Looks for landscapes won about this often, for this many seconds; the nearest are printed as they're found
function findByWins(number, wanted, first, seconds) {
  const level = Levels.LIST[number - 1];
  const until = Date.now() + seconds * 1000;
  for (let seed = first; Date.now() < until; seed++) {
    level.seed = seed;

    // Quick to play and usually a no, so a few games first; then the step check; then enough games to be sure
    if (!guardsFit(number)) continue;
    const roughly = winsInHundred(number, 1, 12);
    if (Math.abs(roughly - wanted) > 20) continue;
    const result = stuckSquares(level);
    if (result.traps.length > 0 || result.startStuck) continue;
    const wins = winsInHundred(number, 100, 60);
    console.log("level " + number + " seed " + seed + " wins " + wins.toFixed(0) + " in 100, climb " + (result.top.height - result.start.height) + ", " + result.flats + " flat squares");
  }
}

// Run from the command line
function main() {
  const args = process.argv.slice(2);
  const winsAt = args.indexOf("--wins");
  if (winsAt !== -1) {
    const firstAt = args.indexOf("--first");
    const secondsAt = args.indexOf("--seconds");
    const shapeAt = args.indexOf("--shape");
    if (shapeAt !== -1) Levels.LIST[Number(args[0]) - 1].shape = args[shapeAt + 1] === "hills" ? undefined : args[shapeAt + 1];
    const first = firstAt === -1 ? Number(args[0]) * 1000 + 100 : Number(args[firstAt + 1]);
    findByWins(Number(args[0]), Number(args[winsAt + 1]), first, secondsAt === -1 ? 90 : Number(args[secondsAt + 1]));
    return;
  }

  const number = Number(process.argv[2]);
  const count = Number(process.argv[3] || 150);
  const first = Number(process.argv[4] || number * 1000 + 1);
  const level = Levels.LIST[number - 1];

  // For each seed: keep it if the step check passes and the guards fit, with its climb from start to top
  const passing = [];
  for (let seed = first; seed < first + count; seed++) {
    level.seed = seed;
    const result = stuckSquares(level);
    if (result.traps.length > 0 || result.startStuck) continue;
    if (!guardsFit(number)) continue;
    passing.push({ seed: seed, climb: result.top.height - result.start.height });
  }
  console.log("Level " + number + ": " + passing.length + " of " + count + " seeds pass the step check");

  // Longest climb first: play each until one is won with enough to spare
  passing.sort(function (a, b) { return b.climb - a.climb; });
  for (const candidate of passing.slice(0, MAX_PLAYED)) {
    level.seed = candidate.seed;
    const started = Date.now();
    const result = checkLevel(number);
    const seconds = ((Date.now() - started) / 1000).toFixed(0);
    const words = result.won ? "won, " + result.lowest + " spare" : "stuck";
    console.log("  seed " + candidate.seed + " (climb " + candidate.climb + "): " + words + " (" + seconds + "s)");
    if (result.won && result.lowest >= MIN_SPARE) {
      console.log("FOUND level " + number + " seed " + candidate.seed);
      return;
    }
  }
  console.log("NONE for level " + number);
}

main();
