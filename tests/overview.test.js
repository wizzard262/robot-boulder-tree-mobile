// Tests for the turn round a level before it starts. Run: node tests/overview.test.js
const { test, check, near, finish } = require("./kit.js");
const Overview = require("../js/overview.js");

const MIDDLE = { x: 152, y: 30, z: 152 };

// The way a camera with this yaw and tilt looks (yaw 0 looks along -Z)
function lookOf(at) {
  return { x: -Math.sin(at.yaw) * Math.cos(at.tilt), y: Math.sin(at.tilt), z: -Math.cos(at.yaw) * Math.cos(at.tilt) };
}

test("wherever it is on its way round, the camera looks at the middle of the level from above", function () {
  for (let seconds = 0; seconds < Overview.TURN_SECONDS; seconds += 2.5) {
    const at = Overview.cameraAt(MIDDLE, 300, 1, seconds);
    const look = lookOf(at);
    check(at.y > MIDDLE.y, "below the level");
    check(near(at.x + look.x * 300, MIDDLE.x) && near(at.y + look.y * 300, MIDDLE.y) && near(at.z + look.z * 300, MIDDLE.z), "looks elsewhere at " + seconds);
  }
});

test("it goes right round and comes back to where it began", function () {
  const begin = Overview.cameraAt(MIDDLE, 300, 1, 0);
  const half = Overview.cameraAt(MIDDLE, 300, 1, Overview.TURN_SECONDS / 2);
  const end = Overview.cameraAt(MIDDLE, 300, 1, Overview.TURN_SECONDS);
  check(near(begin.x, end.x) && near(begin.z, end.z), "not back");
  check(near(half.x - MIDDLE.x, MIDDLE.x - begin.x) && near(half.z - MIDDLE.z, MIDDLE.z - begin.z), "not opposite half way");
});

test("it begins on the player's side of the level", function () {
  const player = { x: 100, y: 20, z: 220 };
  const at = Overview.cameraAt(MIDDLE, 300, Overview.angleOf(MIDDLE, player), 0);
  const along = (at.x - MIDDLE.x) * (player.z - MIDDLE.z) - (at.z - MIDDLE.z) * (player.x - MIDDLE.x);
  check(near(along / 10000, 0) && (at.x - MIDDLE.x) * (player.x - MIDDLE.x) > 0, JSON.stringify(at));
});

test("a phone's narrower view needs the camera farther away", function () {
  check(Overview.distanceFor(181, 45) > Overview.distanceFor(181, 70));
});

finish();
