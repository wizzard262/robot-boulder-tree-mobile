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

// A pretend screen for the forgiving aim: what each pixel offset from the reticle hits
function screenOf(hits) {
  const looked = [];
  const hitAtOffset = function (x, y) {
    looked.push(x + "," + y);
    return hits[x + "," + y] || null;
  };
  return { hitAtOffset: hitAtOffset, looked: looked };
}

const SLOPE = { tileX: 4, tileZ: 5, flat: false };
const FLAT = { tileX: 4, tileZ: 6, flat: true };
const TREE = { thing: { kind: "tree" } };

test("the forgiving aim keeps a flat square or thing right under the middle, without looking round", function () {
  const screen = screenOf({});
  check(Aim.forgivingHit(FLAT, screen.hitAtOffset) === FLAT && Aim.forgivingHit(TREE, screen.hitAtOffset) === TREE);
  check(screen.looked.length === 0, screen.looked.join(" "));
});

test("the forgiving aim finds a thin flat square a few pixels above or below a slope or the sky", function () {
  check(Aim.forgivingHit(SLOPE, screenOf({ "0,-6": FLAT }).hitAtOffset) === FLAT, "above a slope");
  check(Aim.forgivingHit(null, screenOf({ "0,9": FLAT }).hitAtOffset) === FLAT, "below the sky");
  check(Aim.forgivingHit(SLOPE, screenOf({ "0,12": TREE }).hitAtOffset) === TREE, "a thing");
});

test("the forgiving aim takes the nearest: up and down before across, and nothing past its reach", function () {
  check(Aim.forgivingHit(SLOPE, screenOf({ "0,-6": FLAT, "3,0": TREE }).hitAtOffset) === TREE, "nearer across wins");
  check(Aim.forgivingHit(SLOPE, screenOf({ "0,3": FLAT, "-3,0": TREE }).hitAtOffset) === FLAT, "up and down first");
  check(Aim.forgivingHit(SLOPE, screenOf({ "0,15": FLAT, "9,0": TREE }).hitAtOffset) === SLOPE, "too far: the slope stays");
  check(Aim.forgivingHit(SLOPE, screenOf({ "0,-3": SLOPE }).hitAtOffset) === SLOPE, "slopes never count");
});

finish();
