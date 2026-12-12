// Touch: the sums behind the phone controls, with no page in them, so the tests run them in Node.
//   One finger dragged across the view turns it, as if the finger held the landscape: drag right and
//   the view turns left, so what was under the finger stays under it.
//   The reticle stays in the middle of the screen; the Absorb and Make buttons act on what's under it.
(function (root) {
  "use strict";

  const Touch = {};

  // How many radians the view turns for each pixel a finger moves: the camera's height of view
  // spread over the screen's height, so the landscape moves with the finger
  Touch.radiansPerPixel = function (fieldOfViewDegrees, screenHeight) {
    const fieldOfView = fieldOfViewDegrees * Math.PI / 180;
    const height = Math.max(1, screenHeight);
    return fieldOfView / height;
  };

  // The new way of looking after a finger moved by (dx, dy) pixels.
  // look = { yaw, tilt } in radians; maxTilt keeps the view from flipping over.
  Touch.dragLook = function (look, dx, dy, radiansPerPixel, maxTilt) {
    // Finger right: turn left (yaw goes up, like the left arrow key)
    const yaw = look.yaw + dx * radiansPerPixel;

    // Finger down: look up (tilt goes up, like the up arrow key), kept within the limit
    const wantedTilt = look.tilt + dy * radiansPerPixel;
    const tilt = Math.max(-maxTilt, Math.min(maxTilt, wantedTilt));
    return { yaw: yaw, tilt: tilt };
  };

  // The middle of the screen, where the reticle sits on a phone
  Touch.middle = function (width, height) {
    return { x: width / 2, y: height / 2 };
  };

  if (typeof module !== "undefined" && module.exports) module.exports = Touch;
  else root.Touch = Touch;
})(this);
