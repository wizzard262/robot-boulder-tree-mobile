// Tests for telling a moved aim from a still one. Run: node tests/aim.test.js
const { test, check, finish } = require("./kit.js");
const Aim = require("../js/aim.js");

// A 45-degree view on a screen 390 pixels high, aimed at the middle
const VIEW = 45;
const HEIGHT = 390;
const PER_PIXEL = VIEW * Math.PI / 180 / HEIGHT;
const START = { yaw: 1, tilt: 0.2, x: 422, y: 195 };

// The aim after the view turned this many pixels' worth right and down
function turned(right, down) {
  return { yaw: START.yaw - right * PER_PIXEL, tilt: START.tilt - down * PER_PIXEL, x: START.x, y: START.y };
}

test("a still aim, or a tiny wobble, hasn't moved", function () {
  check(!Aim.moved(START, turned(0, 0), VIEW, HEIGHT) && !Aim.moved(START, turned(3, 3), VIEW, HEIGHT));
});
test("turning the view any way moves the aim", function () {
  check(Aim.moved(START, turned(10, 0), VIEW, HEIGHT) && Aim.moved(START, turned(0, -10), VIEW, HEIGHT));
});
test("moving the reticle moves the aim", function () {
  check(Aim.moved(START, Object.assign({}, START, { x: START.x + 10 }), VIEW, HEIGHT));
});

finish();
