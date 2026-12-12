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

  // ---------------------------------------------------------------------------
  // Edge turning: a dragging finger held near a screen edge keeps the view turning that way
  // ---------------------------------------------------------------------------

  // How deep the edge band is, as a share of the screen's width (left, right) or height (top, bottom)
  Touch.EDGE_SHARE = 0.15;

  // How fast the view turns with the finger right at the screen's edge (radians a second), and the
  // share of that speed as soon as it enters the band
  Touch.EDGE_SPEED = 70 * Math.PI / 180;
  Touch.EDGE_START = 0.35;

  // Which edges this finger may turn the view from. A side only counts once the finger has been
  // outside that side's band during this drag, so a finger put down near an edge and dragged away
  // doesn't start turning the wrong way. armed is the last answer (null when the finger has just landed).
  Touch.armEdges = function (armed, x, y, width, height, share) {
    // Nothing armed yet when the finger has just landed
    const before = armed || { left: false, right: false, top: false, bottom: false };

    // Each side is armed once the finger is (or has been) clear of that side's band
    return {
      left: before.left || x >= width * share,
      right: before.right || x <= width * (1 - share),
      top: before.top || y >= height * share,
      bottom: before.bottom || y <= height * (1 - share),
    };
  };

  // How far into an armed edge band the finger is, from -1 to 1 on each axis:
  // x is -1 right at the left edge, 1 right at the right edge; y is -1 at the top, 1 at the bottom; 0 outside the bands
  Touch.edgePush = function (x, y, width, height, share, armed) {
    // The depth of each band in pixels
    const bandX = Math.max(1, width * share);
    const bandY = Math.max(1, height * share);

    // How far into each band the finger is (0 at the band's inner line, 1 at the screen's edge)
    const intoLeft = (bandX - x) / bandX;
    const intoRight = (x - (width - bandX)) / bandX;
    const intoTop = (bandY - y) / bandY;
    const intoBottom = (y - (height - bandY)) / bandY;

    // Left or right: only an armed side, and never past the screen's edge
    let pushX = 0;
    if (armed.left && intoLeft > 0) pushX = -Math.min(1, intoLeft);
    if (armed.right && intoRight > 0) pushX = Math.min(1, intoRight);

    // Top or bottom, the same way
    let pushY = 0;
    if (armed.top && intoTop > 0) pushY = -Math.min(1, intoTop);
    if (armed.bottom && intoBottom > 0) pushY = Math.min(1, intoBottom);
    return { x: pushX, y: pushY };
  };

  // The speed for one axis of push: none outside the band, EDGE_START of full speed on entering, full speed at the edge
  function edgeSpeed(push, speed) {
    if (push === 0) return 0;
    const depth = Math.abs(push);
    const share = Touch.EDGE_START + (1 - Touch.EDGE_START) * depth;
    return Math.sign(push) * speed * share;
  }

  // The new way of looking after a finger rested in the edge bands for some seconds. It carries on the
  // drag that took it there: at the right edge the view keeps turning as if the finger still moved right.
  Touch.edgeLook = function (look, push, seconds, speed, maxTilt) {
    // Right edge: like dragging right, the view turns left (yaw goes up)
    const yaw = look.yaw + edgeSpeed(push.x, speed) * seconds;

    // Bottom edge: like dragging down, the view looks up (tilt goes up), kept within the limit
    const wantedTilt = look.tilt + edgeSpeed(push.y, speed) * seconds;
    const tilt = Math.max(-maxTilt, Math.min(maxTilt, wantedTilt));
    return { yaw: yaw, tilt: tilt };
  };

  // ---------------------------------------------------------------------------
  // The LOOK pad, bottom left: hold it and push the finger off its middle to keep turning that way
  // ---------------------------------------------------------------------------

  // How fast the view turns with the finger pushed to the pad's rim (radians a second; v5: 60% of the
  // first 90, as it was too quick), and the share of the pad's radius in the middle that does nothing
  // (so a resting thumb doesn't drift)
  Touch.STICK_SPEED = 0.6 * 90 * Math.PI / 180;
  Touch.STICK_DEAD = 0.15;

  // How hard the pad is pushed, from -1 to 1 each way, for a finger (dx, dy) pixels off its middle.
  // Past the rim counts as the rim; inside the dead middle counts as nothing.
  Touch.stickPush = function (dx, dy, radius, dead) {
    // How far off the middle, as a share of the radius, never more than the rim
    const reach = Math.max(1, radius);
    const distance = Math.sqrt(dx * dx + dy * dy) / reach;
    if (distance <= dead) return { x: 0, y: 0 };
    const strength = Math.min(1, (distance - dead) / (1 - dead));

    // The same direction as the finger, scaled to that strength
    const length = Math.sqrt(dx * dx + dy * dy);
    return { x: dx / length * strength, y: dy / length * strength };
  };

  // The new way of looking after the pad was pushed for some seconds. It works like a joystick:
  // push right and the view turns right; push up and it looks up.
  Touch.stickLook = function (look, push, seconds, speed, maxTilt) {
    // Right: turn right (yaw goes down, like the right arrow key)
    const yaw = look.yaw - push.x * speed * seconds;

    // Up (the finger above the middle): look up (tilt goes up), kept within the limit
    const wantedTilt = look.tilt - push.y * speed * seconds;
    const tilt = Math.max(-maxTilt, Math.min(maxTilt, wantedTilt));
    return { yaw: yaw, tilt: tilt };
  };

  // ---------------------------------------------------------------------------
  // Zoom: a phone sees a narrower view than a computer, and two fingers pinch to zoom in further
  // ---------------------------------------------------------------------------

  // The camera's height of view (degrees): narrower on a phone, so far-off squares aren't tiny on a small screen
  Touch.PHONE_FOV = 45;
  Touch.COMPUTER_FOV = 70;

  // The most a pinch can zoom in, on top of the phone's view
  Touch.MOST_ZOOM = 4;

  // How far apart two fingers are, in pixels
  Touch.distance = function (a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  };

  // The zoom after a pinch: fingers twice as far apart as when the pinch began zoom in twice as much.
  // Never less than 1 (the phone's normal view) or more than most.
  Touch.pinchZoom = function (startZoom, startDistance, distance, most) {
    const stretch = distance / Math.max(1, startDistance);
    const wanted = startZoom * stretch;
    return Math.max(1, Math.min(most, wanted));
  };

  // The camera's height of view (degrees) for a zoom: things look zoom times bigger than at the normal view
  Touch.fovForZoom = function (normalFov, zoom) {
    const halfNormal = normalFov * Math.PI / 360;
    const halfZoomed = Math.atan(Math.tan(halfNormal) / Math.max(1, zoom));
    return halfZoomed * 360 / Math.PI;
  };

  // The middle of the screen, where the reticle sits on a phone
  Touch.middle = function (width, height) {
    return { x: width / 2, y: height / 2 };
  };

  if (typeof module !== "undefined" && module.exports) module.exports = Touch;
  else root.Touch = Touch;
})(this);
