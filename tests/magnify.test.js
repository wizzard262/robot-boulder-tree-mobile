// Tests for the magnifier's sums. Run: node tests/magnify.test.js
const { test, check, near, finish } = require("./kit.js");
const Magnify = require("../js/magnify.js");

// A square's corners on the screen, as a box of the given size
function box(across, down) {
  return [{ x: 100, y: 100 }, { x: 100 + across, y: 100 }, { x: 100 + across, y: 100 + down }, { x: 100, y: 100 + down }];
}

test("the magnifier covers half the screen, the screen's shape, in the middle", function () {
  const rect = Magnify.lensRect(844, 390, Magnify.LENS_SHARE);
  const share = (rect.width * rect.height) / (844 * 390);
  check(Math.abs(share - 0.5) < 0.01, "share " + share);
  check(Math.abs(rect.width / rect.height - 844 / 390) < 0.01, "shape " + rect.width + "x" + rect.height);
  check(Math.abs(rect.x * 2 + rect.width - 844) <= 1 && Math.abs(rect.y * 2 + rect.height - 390) <= 1, "centred " + JSON.stringify(rect));
});
test("a square's size is the narrower side of the box round it", function () {
  check(Magnify.squareSize(box(80, 20)) === 20 && Magnify.squareSize(box(15, 60)) === 15, "sizes");
});
test("a square with a corner behind the eyes has no size (it's right in front, so big)", function () {
  const points = box(10, 10);
  points[2].behind = true;
  check(Magnify.squareSize(points) === null, "behind");
});
test("a big enough square needs no magnifier", function () {
  check(Magnify.wanted(60, 36, 5) === 1 && Magnify.wanted(null, 36, 5) === 1, "off");
});
test("a far-off square (small both ways) is magnified", function () {
  const strength = Magnify.wanted(Magnify.squareSize(box(12, 12)), 36, 5);
  check(strength === 3, String(strength));
});
test("a close square seen edge-on (a thin line) is magnified too", function () {
  const strength = Magnify.wanted(Magnify.squareSize(box(200, 9)), 36, 5);
  check(strength === 4, String(strength));
});
test("the magnifier opens at 2x at least, and never goes past the most", function () {
  check(Magnify.wanted(26, 36, 5) === 2, "small need: " + Magnify.wanted(26, 36, 5));
  check(Magnify.wanted(1, 36, 5) === 5 && Magnify.wanted(0, 36, 5) === 5, "the most");
});
test("the magnification eases towards the wanted strength, not past it", function () {
  const step = Magnify.ease(1, 3, 0.1, Magnify.EASE_RATE);
  const long = Magnify.ease(1, 3, 100, Magnify.EASE_RATE);
  check(step > 1 && step < 3 && near(long, 3), step + " " + long);
});
test("the magnifier shows only once it's strong enough", function () {
  check(!Magnify.showing(1) && !Magnify.showing(1.1) && Magnify.showing(2), "showing");
});
test("the lens camera zooms more than the strength, as the lens is smaller than the screen", function () {
  const rect = Magnify.lensRect(844, 390, 0.5);
  check(near(Magnify.cameraZoom(3, rect.scale) * rect.scale, 3), String(Magnify.cameraZoom(3, rect.scale)));
});
test("the label shows the strength", function () {
  check(Magnify.label(3) === "\u00d73", Magnify.label(3));
});

finish();
