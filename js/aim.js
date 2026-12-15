// Aim: did the player move their aim, or did the thing under the reticle just change shape? No page in it,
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

  if (typeof module !== "undefined" && module.exports) module.exports = Aim;
  else root.Aim = Aim;
})(this);
