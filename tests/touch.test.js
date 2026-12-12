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

// Edge turning: a dragging finger held near a screen edge keeps turning
const W = 844;
const H = 390;
const ALL_ARMED = { left: true, right: true, top: true, bottom: true };
test("a finger landing in the middle may turn from every edge", function () {
  const armed = Touch.armEdges(null, 422, 195, W, H, Touch.EDGE_SHARE);
  check(armed.left && armed.right && armed.top && armed.bottom, JSON.stringify(armed));
});
test("a finger landing near the right edge can't turn from it until it has been clear of that band", function () {
  const landed = Touch.armEdges(null, 830, 195, W, H, Touch.EDGE_SHARE);
  check(!landed.right && landed.left, "landed " + JSON.stringify(landed));
  const clear = Touch.armEdges(landed, 600, 195, W, H, Touch.EDGE_SHARE);
  const back = Touch.armEdges(clear, 830, 195, W, H, Touch.EDGE_SHARE);
  check(back.right, "back " + JSON.stringify(back));
});
test("the edge band is 15% of the screen", function () {
  check(near(Touch.EDGE_SHARE, 0.15), String(Touch.EDGE_SHARE));
  const inside = Touch.edgePush(W * 0.86, 195, W, H, Touch.EDGE_SHARE, ALL_ARMED);
  const outside = Touch.edgePush(W * 0.84, 195, W, H, Touch.EDGE_SHARE, ALL_ARMED);
  check(inside.x > 0 && outside.x === 0, inside.x + " " + outside.x);
});
test("the push grows from nothing at the band's inner line to full at the screen's edge", function () {
  const edge = Touch.edgePush(W, 195, W, H, Touch.EDGE_SHARE, ALL_ARMED);
  const half = Touch.edgePush(W * (1 - Touch.EDGE_SHARE / 2), 195, W, H, Touch.EDGE_SHARE, ALL_ARMED);
  check(near(edge.x, 1) && near(half.x, 0.5), edge.x + " " + half.x);
});
test("left and top push the other way", function () {
  const corner = Touch.edgePush(0, 0, W, H, Touch.EDGE_SHARE, ALL_ARMED);
  check(near(corner.x, -1) && near(corner.y, -1), JSON.stringify(corner));
});
test("an edge not armed doesn't push", function () {
  const push = Touch.edgePush(W, 195, W, H, Touch.EDGE_SHARE, { left: true, right: false, top: true, bottom: true });
  check(push.x === 0, JSON.stringify(push));
});
test("held at the right edge the view keeps turning as if still dragged right (turns left)", function () {
  const look = Touch.edgeLook({ yaw: 0, tilt: 0 }, { x: 1, y: 0 }, 1, Touch.EDGE_SPEED, MAX_TILT);
  check(near(look.yaw, Touch.EDGE_SPEED) && near(look.tilt, 0), JSON.stringify(look));
});
test("just inside the band it turns slower than at the edge, but not at a crawl", function () {
  const slow = Touch.edgeLook({ yaw: 0, tilt: 0 }, { x: 0.01, y: 0 }, 1, 1, MAX_TILT);
  check(slow.yaw > Touch.EDGE_START - 0.01 && slow.yaw < 0.4, String(slow.yaw));
});
test("held at the bottom edge it keeps looking up, and stops at the limit", function () {
  const look = Touch.edgeLook({ yaw: 0, tilt: 0 }, { x: 0, y: 1 }, 1000, Touch.EDGE_SPEED, MAX_TILT);
  check(near(look.tilt, MAX_TILT), String(look.tilt));
});

// The LOOK pad
test("the LOOK pad does nothing with the thumb resting in its middle", function () {
  const push = Touch.stickPush(3, -2, 52, Touch.STICK_DEAD);
  check(push.x === 0 && push.y === 0, JSON.stringify(push));
});
test("the LOOK pad pushed to its rim, or past it, pushes fully that way", function () {
  const rim = Touch.stickPush(52, 0, 52, Touch.STICK_DEAD);
  const past = Touch.stickPush(0, -200, 52, Touch.STICK_DEAD);
  check(near(rim.x, 1) && near(rim.y, 0) && near(past.y, -1), JSON.stringify(rim) + " " + JSON.stringify(past));
});
test("the LOOK pad pushed right turns right; pushed up looks up", function () {
  const right = Touch.stickLook({ yaw: 0, tilt: 0 }, { x: 1, y: 0 }, 1, 1, MAX_TILT);
  const up = Touch.stickLook({ yaw: 0, tilt: 0 }, { x: 0, y: -1 }, 1, 1, MAX_TILT);
  check(near(right.yaw, -1) && near(up.tilt, 1), JSON.stringify(right) + " " + JSON.stringify(up));
});
test("the LOOK pad stops at the tilt limit", function () {
  const down = Touch.stickLook({ yaw: 0, tilt: 0 }, { x: 0, y: 1 }, 1000, 1, MAX_TILT);
  check(near(down.tilt, -MAX_TILT), String(down.tilt));
});
test("the LOOK pad turns at 60% of its first speed (54 degrees a second at the rim)", function () {
  check(near(Touch.STICK_SPEED, 54 * Math.PI / 180), String(Touch.STICK_SPEED));
});

// Zoom: a narrower view on a phone, and pinching
test("a phone sees a narrower view than a computer", function () {
  check(Touch.PHONE_FOV < Touch.COMPUTER_FOV && Touch.PHONE_FOV === 45, Touch.PHONE_FOV + " " + Touch.COMPUTER_FOV);
});
test("fingers pinched twice as far apart zoom in twice as much", function () {
  check(near(Touch.pinchZoom(1, 100, 200, 4), 2) && near(Touch.pinchZoom(2, 100, 150, 4), 3), "zoom");
});
test("a pinch never zooms out past the normal view or in past the most", function () {
  check(Touch.pinchZoom(1, 200, 50, 4) === 1 && Touch.pinchZoom(1, 10, 1000, 4) === 4, "limits");
});
test("a zoom of 1 keeps the normal view; zoom 2 makes things twice as big", function () {
  check(near(Touch.fovForZoom(45, 1), 45), String(Touch.fovForZoom(45, 1)));
  const half = Math.tan(Touch.fovForZoom(45, 2) * Math.PI / 360);
  check(near(half * 2, Math.tan(45 * Math.PI / 360)), String(half));
});
test("two fingers' distance apart", function () {
  check(near(Touch.distance({ x: 0, y: 0 }, { x: 3, y: 4 }), 5), "3-4-5");
});

finish();
