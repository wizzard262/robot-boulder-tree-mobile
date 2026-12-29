// Tests the pretend player (tools/play-levels.js), who plays with the watchers awake.
// How often it wins each level isn't tested here: run node tools/play-levels.js 27-50 --games 100 --vary
// Run: node tests/players.test.js
const { test, check, finish } = require("./kit.js");
const { playGame } = require("../tools/play-levels.js");

test("wins easy levels with the watchers awake", function () {
  for (const number of [2, 5, 8]) {
    const played = playGame(number, 1, { slow: 1, minutes: 40 });
    check(played.result === "won" && played.watchersLeft === 0, "level " + number + ": " + JSON.stringify(played.result));
  }
});

test("the watchers really do drain and absorb it", function () {
  const played = playGame(50, 1, { slow: 1, minutes: 40 });
  check(played.result === "absorbed" && played.drained > 0, played.result + " " + played.drained);
});

test("leaving the hatching out changes nothing that happens", function () {
  const without = playGame(5, 3, { slow: 1, minutes: 40 });
  const withIt = playGame(5, 3, { slow: 1, minutes: 40, hatching: true });
  for (const what of ["result", "seconds", "moves", "lowest", "drained"]) check(without[what] === withIt[what], what);
});

finish();
