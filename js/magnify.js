// Magnify: the sums behind the phone's magnifier, with no page in them, so the tests run them in Node.
//   When the square under the reticle looks tiny on the screen (a long way off, or seen almost edge-on so
//   it's a thin line), a magnified view fills the middle of the screen: half its area, the same shape.
//   The reticle stays in the middle of both, so it points at the same spot.
(function (root) {
  "use strict";

  const Magnify = {};

  // The magnifier covers this share of the screen's area
  Magnify.LENS_SHARE = 0.5;

  // A square looks big enough when its narrowest side on the screen is at least this many pixels
  Magnify.SMALLEST_SQUARE = 36;

  // The strongest magnification, and how much bigger the square must need to be before the magnifier opens
  Magnify.MOST = 5;
  Magnify.OPEN_ABOVE = 1.25;

  // How quickly the magnification moves to a new level (bigger is quicker)
  Magnify.EASE_RATE = 8;

  // The magnifier's box: centred, the screen's shape, LENS_SHARE of its area.
  // scale is its width (and height) as a share of the screen's.
  Magnify.lensRect = function (width, height, share) {
    // Same shape as the screen, so each side is the square root of the area's share
    const scale = Math.sqrt(share);
    const lensWidth = Math.round(width * scale);
    const lensHeight = Math.round(height * scale);

    // Centred on the screen, where the reticle is
    const x = Math.round((width - lensWidth) / 2);
    const y = Math.round((height - lensHeight) / 2);
    return { x: x, y: y, width: lensWidth, height: lensHeight, scale: scale };
  };

  // How big a square looks: the narrower side of the box round its corners on the screen, in pixels.
  // points are the corners on the screen ({ x, y, behind }); null if any corner is behind the eye (then it's close and big).
  Magnify.squareSize = function (points) {
    // A corner behind the eye means the square is right in front of the player
    if (points.length === 0) return null;
    for (const point of points) {
      if (point.behind) return null;
    }

    // The box round the corners
    const xs = points.map(function (point) { return point.x; });
    const ys = points.map(function (point) { return point.y; });
    const across = Math.max.apply(null, xs) - Math.min.apply(null, xs);
    const down = Math.max.apply(null, ys) - Math.min.apply(null, ys);

    // A far square is small both ways; an edge-on square is a thin line, small one way
    return Math.min(across, down);
  };

  // The magnification wanted for a square that looks size pixels across: 1 (no magnifier) when it's big
  // enough or there's no square, otherwise a whole number from 2 up to MOST, so the view doesn't wobble
  Magnify.wanted = function (size, smallest, most) {
    // No square, or a square behind the eye: no magnifier
    if (size === null || size === undefined) return 1;

    // How many times bigger it needs to be (a square of no size at all needs the most)
    const needed = size <= 0 ? most : smallest / size;

    // Big enough already: no magnifier
    if (needed < Magnify.OPEN_ABOVE) return 1;

    // Otherwise a whole step, at least 2 and no more than the most
    const step = Math.round(needed);
    return Math.max(2, Math.min(most, step));
  };

  // Moves the magnification part of the way to the wanted level, so it zooms smoothly
  Magnify.ease = function (current, wanted, seconds, rate) {
    const share = 1 - Math.exp(-rate * Math.max(0, seconds));
    return current + (wanted - current) * share;
  };

  // True while the magnifier should be on the screen
  Magnify.showing = function (magnification) {
    return magnification >= Magnify.OPEN_ABOVE;
  };

  // The camera zoom for the magnifier. The lens is smaller than the screen by scale, so to show things
  // magnification times bigger than the main view, its camera zooms in by magnification / scale.
  Magnify.cameraZoom = function (magnification, scale) {
    return magnification / Math.max(0.01, scale);
  };

  // The label in the magnifier's corner, e.g. "×3"
  Magnify.label = function (wanted) {
    return "×" + Math.round(wanted);
  };

  if (typeof module !== "undefined" && module.exports) module.exports = Magnify;
  else root.Magnify = Magnify;
})(this);
