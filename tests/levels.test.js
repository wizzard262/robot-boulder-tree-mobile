// Tests that every level can be won with some energy to spare, building no more than 8 squares away (far squares
// are tiny on a phone) and never on a pile of more than 5 boulders, and that no square as high as the start is a dead
// end (tools/step-check.js). The energy part plays again the safest route that tools/check-levels.js found for it (kept in
// tests/fixtures/level-routes.json). The watchers never look here.
// After changing a level, the landscape or the rules: node tools/check-levels.js <numbers> --save
// Run: node tests/levels.test.js
const { test, check, finish } = require("./kit.js");
const { Levels } = require("../js/rules.js");
const { replayRoute, ROUTES_FILE, MAX_REACH, MAX_ROCKS } = require("../tools/check-levels.js");
const { stuckSquares } = require("../tools/step-check.js");
const routes = require(ROUTES_FILE);

// The least energy a level's route may leave in hand after paying for a tower: room for a few looks from a watcher
const MIN_SPARE = 5;

// For each level: its route must win, never dropping below the spare
for (const level of Levels.LIST) {
  test("level " + level.number + " can be won with at least " + MIN_SPARE + " energy to spare, building within " + MAX_REACH + " squares", function () {
    const route = routes[level.number];
    check(route, "no route saved: run node tools/check-levels.js " + level.number + " --save");
    const played = replayRoute(level.number, route);
    check(played.won, "the saved route no longer wins");
    check(played.spare >= MIN_SPARE, "only " + played.spare + " energy to spare");
    check(played.farthest <= MAX_REACH, "builds " + played.farthest.toFixed(1) + " squares away");
    check(route.every(move => move.rocks <= MAX_ROCKS), "a pile of more than " + MAX_ROCKS + " boulders");
  });

  test("level " + level.number + ": from the start and every square above it, a way to the top in steps of at most 5 boulders", function () {
    const result = stuckSquares(level);
    check(!result.startStuck, "the start square is stuck");
    check(result.traps.length === 0, result.traps.length + " squares with nowhere to go: " + result.traps.map(t => t.x + "," + t.z).join(" "));
  });
}

finish();
