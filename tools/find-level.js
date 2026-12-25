// find-level: finds a good landscape (seed) for a level. Tries many seeds and keeps those that pass the step check
// (tools/step-check.js: no trap squares, the start not stuck) and have room for all the guards; then, longest climb
// first, plays each with tools/check-levels.js until one can be won with at least 5 energy spare.
// Run: node tools/find-level.js <level> [how many seeds, 150] [first seed, level x 1000 + 1]
// It prints the seed to put in js/rules.js; then run node tools/check-levels.js <level> --save
const { Levels } = require("../js/rules.js");
const Game = require("../js/game.js");
const { stuckSquares } = require("./step-check.js");
const { checkLevel } = require("./check-levels.js");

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

// Run from the command line
function main() {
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
