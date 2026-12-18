// Tests that every level can be won with some energy to spare, by playing again the safest route that
// tools/check-levels.js found for it (kept in tests/fixtures/level-routes.json). The watchers never look here.
// After changing a level, the landscape or the rules: node tools/check-levels.js <numbers> --save
// Run: node tests/levels.test.js
const { test, check, finish } = require("./kit.js");
const { Levels } = require("../js/rules.js");
const { replayRoute, ROUTES_FILE } = require("../tools/check-levels.js");
const routes = require(ROUTES_FILE);

// The least energy a level's route may leave in hand after paying for a tower: room for a few looks from a watcher
const MIN_SPARE = 5;

// For each level: its route must win, never dropping below the spare
for (const level of Levels.LIST) {
  test("level " + level.number + " can be won with at least " + MIN_SPARE + " energy to spare", function () {
    const route = routes[level.number];
    check(route, "no route saved: run node tools/check-levels.js " + level.number + " --save");
    const played = replayRoute(level.number, route);
    check(played.won, "the saved route no longer wins");
    check(played.spare >= MIN_SPARE, "only " + played.spare + " energy to spare");
  });
}

finish();
