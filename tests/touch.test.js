// Tests for the phone controls' sums. Run: node tests/touch.test.js
const { test, check, near, finish } = require("./kit.js");
const Touch = require("../js/touch.js");

const MAX_TILT = 80 * Math.PI / 180;

test("a finger moved the screen's height turns the view by the camera's height of view", function () {
  const perPixel = Touch.radiansPerPixel(70, 400);
  check(near(perPixel * 400, 70 * Math.PI / 180), String(perPixel));
});
test("a screen with no height doesn't divide by nothing", function () {
  const perPixel = Touch.radiansPerPixel(70, 0);
  check(isFinite(perPixel) && perPixel > 0, String(perPixel));
});
test("dragging right turns left, like the left arrow key", function () {
  const look = Touch.dragLook({ yaw: 0, tilt: 0 }, 100, 0, 0.01, MAX_TILT);
  check(near(look.yaw, 1) && near(look.tilt, 0), JSON.stringify(look));
});
test("dragging down looks up, like the up arrow key", function () {
  const look = Touch.dragLook({ yaw: 0, tilt: 0 }, 0, 50, 0.01, MAX_TILT);
  check(near(look.tilt, 0.5) && near(look.yaw, 0), JSON.stringify(look));
});
test("looking up or down stops at the limit", function () {
  const up = Touch.dragLook({ yaw: 0, tilt: 0 }, 0, 100000, 0.01, MAX_TILT);
  const down = Touch.dragLook({ yaw: 0, tilt: 0 }, 0, -100000, 0.01, MAX_TILT);
  check(near(up.tilt, MAX_TILT) && near(down.tilt, -MAX_TILT), up.tilt + " " + down.tilt);
});
test("the reticle sits in the middle of the screen", function () {
  const middle = Touch.middle(844, 390);
  check(middle.x === 422 && middle.y === 195, JSON.stringify(middle));
});

finish();
