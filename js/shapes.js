// Shapes: the corner points of the chunky, low-polygon shapes the scenery is made of
// (a twelve-sided rock, cone-shaped tree tiers, tubes for the watchers' lenses, tapered boxes for robots).
// Ported from the Roblox game's src/shared/Polyhedra.luau. Plain numbers, so the tests run it in Node.
// Each shape is { faces, centre }: each face is its corner points in order round its edge.
(function (root) {
  "use strict";

  const Shapes = {};

  // The golden ratio, which the twelve-sided shape is built from
  const PHI = (1 + Math.sqrt(5)) / 2;

  // How close two numbers must be to count as equal
  const CLOSE = 1e-6;

  // Small vector helpers
  function vec(x, y, z) { return { x: x, y: y, z: z }; }
  function sub(a, b) { return vec(a.x - b.x, a.y - b.y, a.z - b.z); }
  function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
  function cross(a, b) { return vec(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
  function unit(a) { const length = Math.sqrt(dot(a, a)); return vec(a.x / length, a.y / length, a.z / length); }
  Shapes.vec = vec;

  // The middle of a set of points
  Shapes.centroid = function (points) {
    let x = 0, y = 0, z = 0;
    for (const point of points) { x += point.x; y += point.y; z += point.z; }
    return vec(x / points.length, y / points.length, z / points.length);
  };

  // Cuts a face into triangles, all sharing its first corner (fine for any flat face that bulges outwards)
  Shapes.triangles = function (face) {
    const result = [];
    for (let i = 1; i < face.length - 1; i++) result.push([face[0], face[i], face[i + 1]]);
    return result;
  };

  // Puts a face's corners in order round its edge, looking along the face's normal
  function orderRound(points, normal) {
    const middle = Shapes.centroid(points);
    const across = unit(sub(points[0], middle));
    const sideways = cross(normal, across);
    const withAngles = points.map(function (point) {
      const offset = sub(point, middle);
      return { point: point, angle: Math.atan2(dot(offset, sideways), dot(offset, across)) };
    });
    withAngles.sort(function (a, b) { return a.angle - b.angle; });
    return withAngles.map(function (entry) { return entry.point; });
  }

  // Turns a point round the X axis by the given angle (radians)
  function turnAboutX(point, angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    return vec(point.x, point.y * c - point.z * s, point.y * s + point.z * c);
  }

  // A twelve-sided rock (like a D12 dice), sitting on a flat face, from y = 0 to y = height
  Shapes.dodecahedron = function (height) {
    // The 20 corners of the standard shape
    const corners = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) corners.push(vec(sx, sy, sz));
    for (const a of [-1, 1]) {
      for (const b of [-1, 1]) {
        corners.push(vec(0, a / PHI, b * PHI));
        corners.push(vec(a / PHI, b * PHI, 0));
        corners.push(vec(a * PHI, 0, b / PHI));
      }
    }

    // The 12 directions its faces point in
    const normals = [];
    for (const a of [-1, 1]) {
      for (const b of [-1, 1]) {
        normals.push(unit(vec(0, a * PHI, b)));
        normals.push(unit(vec(a, 0, b * PHI)));
        normals.push(unit(vec(a * PHI, b, 0)));
      }
    }

    // For each direction, the face is the five corners that stick out furthest that way
    const faces = normals.map(function (normal) {
      let furthest = -Infinity;
      for (const corner of corners) furthest = Math.max(furthest, dot(corner, normal));
      const onFace = corners.filter(function (corner) { return Math.abs(dot(corner, normal) - furthest) < CLOSE; });
      return orderRound(onFace, normal);
    });

    // Tip it so one face points straight up, then stand it on the ground at the height asked for
    const tip = Math.atan2(-1, PHI);
    let lowest = Infinity, highest = -Infinity;
    for (const face of faces) {
      for (let i = 0; i < face.length; i++) {
        face[i] = turnAboutX(face[i], tip);
        lowest = Math.min(lowest, face[i].y);
        highest = Math.max(highest, face[i].y);
      }
    }
    const stretch = height / (highest - lowest);
    for (const face of faces) {
      for (let i = 0; i < face.length; i++) {
        const c = face[i];
        face[i] = vec(c.x * stretch, (c.y - lowest) * stretch, c.z * stretch);
      }
    }
    return { faces: faces, centre: vec(0, height / 2, 0) };
  };

  // A cone with flat sides (one tier of an angular pine): a ring of corners at baseY rising to a point at tipY
  Shapes.cone = function (sides, radius, baseY, tipY, turn) {
    const ring = [];
    for (let i = 0; i < sides; i++) {
      const angle = turn + i * 2 * Math.PI / sides;
      ring.push(vec(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius));
    }
    const tipPoint = vec(0, tipY, 0);
    const faces = [];
    for (let i = 0; i < sides; i++) faces.push([ring[i], ring[(i + 1) % sides], tipPoint]);
    faces.push(ring);
    return { faces: faces, centre: vec(0, baseY + (tipY - baseY) / 4, 0) };
  };

  // A round-ish tube with flat sides (a watcher's lens), from y0 to y1, with flat ends
  Shapes.prism = function (sides, bottomRadius, topRadius, y0, y1, turn) {
    const bottom = [], top = [];
    for (let i = 0; i < sides; i++) {
      const angle = turn + i * 2 * Math.PI / sides;
      bottom.push(vec(Math.cos(angle) * bottomRadius, y0, Math.sin(angle) * bottomRadius));
      top.push(vec(Math.cos(angle) * topRadius, y1, Math.sin(angle) * topRadius));
    }
    const faces = [];
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      faces.push([bottom[i], bottom[next], top[next], top[i]]);
    }
    faces.push(bottom);
    faces.push(top);
    return { faces: faces, centre: vec(0, (y0 + y1) / 2, 0) };
  };

  // A box that can taper (a robot's body): bottom is bottomWidth x bottomDepth at y0, top is topWidth x topDepth at y1
  Shapes.taperedBox = function (bottomWidth, bottomDepth, topWidth, topDepth, y0, y1) {
    const bx = bottomWidth / 2, bz = bottomDepth / 2, tx = topWidth / 2, tz = topDepth / 2;
    const b1 = vec(-bx, y0, -bz), b2 = vec(bx, y0, -bz), b3 = vec(bx, y0, bz), b4 = vec(-bx, y0, bz);
    const t1 = vec(-tx, y1, -tz), t2 = vec(tx, y1, -tz), t3 = vec(tx, y1, tz), t4 = vec(-tx, y1, tz);
    const faces = [
      [b1, b2, b3, b4],
      [t1, t2, t3, t4],
      [b1, b2, t2, t1],
      [b2, b3, t3, t2],
      [b3, b4, t4, t3],
      [b4, b1, t1, t4],
    ];
    return { faces: faces, centre: vec(0, (y0 + y1) / 2, 0) };
  };

  if (typeof module !== "undefined" && module.exports) module.exports = Shapes;
  else root.Shapes = Shapes;
})(this);
