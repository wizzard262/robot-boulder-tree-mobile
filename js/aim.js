// Aim: did the player move their aim, or did the thing under the reticle just change shape? And the forgiving aim
//   that finds a thin far square just off the reticle. No page in it,
//   so the tests run it in Node. The same file in the computer and phone versions.
(function (root) {
  "use strict";

  const Aim = {};

  // How far (in pixels on the screen) the aim must move to count as pointing somewhere else on purpose
  Aim.SLACK = 6;

  // True if the player's aim has moved more than the slack. Each aim is { yaw, tilt, x, y }: which way the view
  // faces (radians) and where the reticle is on the screen (pixels). fieldOfViewDegrees = the camera's height of view.
  Aim.moved = function (before, now, fieldOfViewDegrees, screenHeight) {
    // How many pixels a turn of the view is worth
    const radiansPerPixel = fieldOfViewDegrees * Math.PI / 180 / Math.max(1, screenHeight);
    const turnedLeft = (now.yaw - before.yaw) / radiansPerPixel;
    const turnedUp = (now.tilt - before.tilt) / radiansPerPixel;

    // Turning left or up moves the aim left or up, the same as moving the reticle that way
    const across = now.x - before.x - turnedLeft;
    const down = now.y - before.y - turnedUp;
    return Math.sqrt(across * across + down * down) > Aim.SLACK;
  };

  // Forgiving aim: a far square seen edge-on may be only a few pixels high, so when the reticle's middle just misses
  // anything useful (a slope, the sky, the edge walls) we look a little above and below it, then a little to each
  // side, and take the nearest flat square or thing (Steve, 2026-12-18).
  // How far to look, in screen pixels: up and down, and across; and the step between tries
  Aim.REACH_UP_DOWN = 12;
  Aim.REACH_ACROSS = 6;
  Aim.REACH_STEP = 3;

  // The spots to try round the reticle, as { x, y } pixel offsets, nearest first; up and down before across
  Aim.nearbySpots = function () {
    const spots = [];

    // For each step out from the middle: just above, just below, then each side (while still within reach across)
    for (let distance = Aim.REACH_STEP; distance <= Aim.REACH_UP_DOWN; distance += Aim.REACH_STEP) {
      spots.push({ x: 0, y: -distance });
      spots.push({ x: 0, y: distance });
      if (distance <= Aim.REACH_ACROSS) {
        spots.push({ x: -distance, y: 0 });
        spots.push({ x: distance, y: 0 });
      }
    }
    return spots;
  };

  // True if a hit is on something the player can act on: a thing, or a flat square
  Aim.isUseful = function (hit) {
    if (!hit) return false;
    if (hit.thing) return true;
    return hit.flat === true;
  };

  // What the player means to point at: what's under the reticle's middle if it's useful, otherwise the nearest
  // useful hit round it; failing that, the middle's own hit. hitAtOffset(x, y) = the hit that many pixels away.
  Aim.forgivingHit = function (middleHit, hitAtOffset) {
    if (Aim.isUseful(middleHit)) return middleHit;
    for (const spot of Aim.nearbySpots()) {
      const nearby = hitAtOffset(spot.x, spot.y);
      if (Aim.isUseful(nearby)) return nearby;
    }
    return middleHit;
  };

  if (typeof module !== "undefined" && module.exports) module.exports = Aim;
  else root.Aim = Aim;
})(this);
