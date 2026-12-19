// Overview: the sums for the slow turn round a level seen from above, shown before it starts. No page in it, so the
// tests run it in Node.
(function (root) {
  "use strict";

  const Overview = {};

  // How long one turn round the level takes, in seconds
  Overview.TURN_SECONDS = 30;

  // How steeply the camera looks down on the level, in radians (about 33 degrees)
  Overview.LOOK_DOWN = 0.58;

  // How much of the distance that would fit a ball round the whole level is used: nearer than 1, as a level is flat
  Overview.CLOSENESS = 0.9;

  // How far away the camera must be so a level this wide (middle to corner) fits a view this many degrees high
  Overview.distanceFor = function (cornerDistance, fieldOfViewDegrees) {
    const halfView = fieldOfViewDegrees * Math.PI / 180 / 2;
    return Overview.CLOSENESS * cornerDistance / Math.sin(halfView);
  };

  // Where the camera is after this many seconds, and which way it faces: { x, y, z, yaw, tilt }.
  // middle = the point it goes round; startAngle = where it begins, as an angle round the middle (radians)
  Overview.cameraAt = function (middle, distance, startAngle, seconds) {
    // How far round it has gone
    const angle = startAngle + seconds / Overview.TURN_SECONDS * 2 * Math.PI;

    // Out from the middle along the ground, and up
    const out = distance * Math.cos(Overview.LOOK_DOWN);
    const up = distance * Math.sin(Overview.LOOK_DOWN);
    const x = middle.x + out * Math.sin(angle);
    const z = middle.z + out * Math.cos(angle);

    // A camera with a yaw of 0 looks along -Z, so facing back to the middle is the same angle
    return { x: x, y: middle.y + up, z: z, yaw: angle, tilt: -Overview.LOOK_DOWN };
  };

  // The angle round the middle that a point lies at, so the turn can begin behind the player
  Overview.angleOf = function (middle, point) {
    return Math.atan2(point.x - middle.x, point.z - middle.z);
  };

  if (typeof module !== "undefined" && module.exports) module.exports = Overview;
  else root.Overview = Overview;
})(this);
