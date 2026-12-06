// Geometry: where everything sits in the world, and sight lines.
// The Roblox game asked Roblox's physics whether a line was clear. Here we work it out ourselves:
//   - the landscape is triangles (two for each square), found square by square along the line
//   - for the player, each thing is a few simple round shapes close to its real outline
//   - for the watchers, each tree, rock and robot is a box filling its whole square, as tall as the thing
//     (the "generous cover" rule), so they can't see through a tiny gap beside a tree
// Plain numbers, so the tests run it in Node.
(function (root) {
  "use strict";

  const Landscape = typeof module !== "undefined" && module.exports ? require("./landscape.js") : root.Landscape;

  const Geometry = {};

  // Squares along each side, how wide one square is and how high one step is, in studs
  Geometry.LANDSCAPE_SIZE = 32;
  Geometry.TILE_SIZE = 8;
  Geometry.STEP_HEIGHT = 4;

  // Where the landscape's corner sits in the world (the same numbers as the Roblox game)
  Geometry.CORNER = { x: 24, y: 0, z: 24 };

  // How close (in studs) a sight line must get to the point it aims at to count as seeing it
  Geometry.TOLERANCE = 1.5;

  // How high a robot's eyes are above the spot it stands on
  Geometry.EYE_HEIGHT = 4.3;

  // Where a watcher looks out from: the tip of his lens, this high and this far in front of his middle
  Geometry.LENS_HEIGHT = 4.3;
  Geometry.LENS_TIP = 3.35;

  // How tall each kind of thing is (the watchers' boxes are this tall)
  Geometry.HEIGHTS = { tree: 8.4, rock: 4, robot: 4.9, guardian: 5.4, sentry: 5.4 };

  // The round shapes that stand in for each kind of thing in the player's sight lines (studs from its foot).
  // They sit just inside the drawn shapes (a six-sided tier's inner radius), so whatever you can see on screen
  // past a thing is never blocked by its stand-in.
  //   frustum: a round cone or tube from radius r0 at height y0 to radius r1 at y1; sphere: radius r at height y
  Geometry.OUTLINES = {
    tree: [
      { type: "frustum", r0: 0.35, r1: 0.25, y0: 0, y1: 2 },
      { type: "frustum", r0: 2.25, r1: 0, y0: 1.4, y1: 4.6 },
      { type: "frustum", r0: 1.73, r1: 0, y0: 3.4, y1: 6.4 },
      { type: "frustum", r0: 1.21, r1: 0, y0: 5.2, y1: 8.4 },
    ],
    rock: [{ type: "sphere", r: 2.0, y: 2 }],
    robot: [
      { type: "frustum", r0: 0.75, r1: 1.0, y0: 0, y1: 3.6 },
      { type: "frustum", r0: 0.7, r1: 0.55, y0: 3.6, y1: 4.9 },
    ],
    guardian: [
      { type: "frustum", r0: 0.75, r1: 1.0, y0: 0, y1: 3.6 },
      { type: "frustum", r0: 1.2, r1: 1.2, y0: 3.6, y1: 5.0 },
    ],
  };
  Geometry.OUTLINES.sentry = Geometry.OUTLINES.guardian;

  // ---------------------------------------------------------------------------
  // Small vector helpers
  // ---------------------------------------------------------------------------
  function vec(x, y, z) { return { x: x, y: y, z: z }; }
  function add(a, b) { return vec(a.x + b.x, a.y + b.y, a.z + b.z); }
  function sub(a, b) { return vec(a.x - b.x, a.y - b.y, a.z - b.z); }
  function scale(a, n) { return vec(a.x * n, a.y * n, a.z * n); }
  function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
  function cross(a, b) { return vec(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
  function length(a) { return Math.sqrt(dot(a, a)); }
  Geometry.vec = vec;
  Geometry.add = add;
  Geometry.sub = sub;
  Geometry.length = length;

  // ---------------------------------------------------------------------------
  // The landscape
  // ---------------------------------------------------------------------------

  // World position of the corner point at grid column cx, row cz (counting from 1)
  Geometry.cornerPoint = function (cornerHeights, cx, cz) {
    const C = Geometry.CORNER;
    return vec(C.x + (cx - 1) * Geometry.TILE_SIZE, C.y + (cornerHeights[cx][cz] + 1) * Geometry.STEP_HEIGHT, C.z + (cz - 1) * Geometry.TILE_SIZE);
  };

  // The middle of a flat tile's top surface, in the world
  Geometry.tileTop = function (x, z, height) {
    const C = Geometry.CORNER;
    return vec(C.x + (x - 0.5) * Geometry.TILE_SIZE, C.y + (height + 1) * Geometry.STEP_HEIGHT, C.z + (z - 0.5) * Geometry.TILE_SIZE);
  };

  // Builds the landscape for sight lines and drawing: each tile's shape and its triangles in world points
  Geometry.makeTerrain = function (cornerHeights, tileCount) {
    const shapes = [];
    const triangles = [];

    // For each tile: flat ones are two level triangles, sloped ones the two triangles of their cut
    for (let x = 1; x <= tileCount; x++) {
      shapes[x] = [];
      triangles[x] = [];
      for (let z = 1; z <= tileCount; z++) {
        const shape = Landscape.tileShape(cornerHeights, x, z);
        shapes[x][z] = shape;
        const offsets = shape.flat
          ? [[{ dx: 0, dz: 0 }, { dx: 1, dz: 0 }, { dx: 1, dz: 1 }], [{ dx: 0, dz: 0 }, { dx: 1, dz: 1 }, { dx: 0, dz: 1 }]]
          : shape.triangles;
        triangles[x][z] = offsets.map(function (corners) {
          return corners.map(function (corner) {
            return Geometry.cornerPoint(cornerHeights, x + corner.dx, z + corner.dz);
          });
        });
      }
    }
    return { cornerHeights: cornerHeights, tileCount: tileCount, shapes: shapes, triangles: triangles };
  };

  // Where a line from a to b first meets triangle p, q, r: the share of the way along (0 to 1), or null
  function lineHitsTriangle(from, direction, p, q, r) {
    const edge1 = sub(q, p);
    const edge2 = sub(r, p);
    const h = cross(direction, edge2);
    const det = dot(edge1, h);
    if (Math.abs(det) < 1e-12) return null;
    const inverse = 1 / det;
    const s = sub(from, p);
    const u = inverse * dot(s, h);
    if (u < -1e-7 || u > 1 + 1e-7) return null;
    const qv = cross(s, edge1);
    const v = inverse * dot(direction, qv);
    if (v < -1e-7 || u + v > 1 + 1e-7) return null;
    const t = inverse * dot(edge2, qv);
    if (t <= 1e-9 || t > 1) return null;
    return t;
  }

  // Visits each grid cell (0-based column and row) a line crosses, from grid point (u0, w0) to (u1, w1)
  function cellsAlong(u0, w0, u1, w1, visit) {
    let i = Math.floor(u0);
    let j = Math.floor(w0);
    const du = u1 - u0;
    const dw = w1 - w0;
    const stepI = du > 0 ? 1 : -1;
    const stepJ = dw > 0 ? 1 : -1;
    const deltaI = du !== 0 ? Math.abs(1 / du) : Infinity;
    const deltaJ = dw !== 0 ? Math.abs(1 / dw) : Infinity;
    let nextI = du > 0 ? (i + 1 - u0) / du : du < 0 ? (u0 - i) / -du : Infinity;
    let nextJ = dw > 0 ? (j + 1 - w0) / dw : dw < 0 ? (w0 - j) / -dw : Infinity;

    // Step from cell to cell until the line ends
    for (let steps = 0; steps < 400; steps++) {
      visit(i, j);
      if (nextI > 1 && nextJ > 1) return;
      if (nextI < nextJ) {
        i += stepI;
        nextI += deltaI;
      } else {
        j += stepJ;
        nextJ += deltaJ;
      }
    }
  }

  // The first place a line from `from` to `to` meets the landscape (nothing else): { t, tileX, tileZ }, or null
  Geometry.terrainHit = function (terrain, from, to) {
    return Geometry.firstHit(terrain, from, to, null, false);
  };

  // ---------------------------------------------------------------------------
  // Things in the way
  // ---------------------------------------------------------------------------

  // Where a line first meets an upright round cone or tube standing at (cx, foot y, cz): share along, or null
  function lineHitsFrustum(from, d, cx, footY, cz, shape) {
    const y0 = footY + shape.y0;
    const y1 = footY + shape.y1;
    const k = (shape.r1 - shape.r0) / (y1 - y0);
    const ox = from.x - cx;
    const oz = from.z - cz;
    const oy = from.y - y0;
    const rAtStart = shape.r0 + k * oy;
    const a = d.x * d.x + d.z * d.z - k * k * d.y * d.y;
    const b = 2 * (ox * d.x + oz * d.z - k * rAtStart * d.y);
    const c = ox * ox + oz * oz - rAtStart * rAtStart;
    let best = null;

    // Keeps the nearest share along the line that lies within the line
    function keep(t) {
      if (t > 1e-9 && t <= 1 && (best === null || t < best)) best = t;
    }

    // The sloping (or straight) side
    const roots = [];
    if (Math.abs(a) < 1e-12) {
      if (Math.abs(b) > 1e-12) roots.push(-c / b);
    } else {
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const root = Math.sqrt(disc);
        roots.push((-b - root) / (2 * a), (-b + root) / (2 * a));
      }
    }
    for (const t of roots) {
      const y = from.y + t * d.y;
      const radius = shape.r0 + k * (y - y0);
      if (y >= y0 && y <= y1 && radius >= 0) keep(t);
    }

    // The flat bottom and top
    if (Math.abs(d.y) > 1e-12) {
      for (const cap of [{ y: y0, r: shape.r0 }, { y: y1, r: shape.r1 }]) {
        if (cap.r <= 0) continue;
        const t = (cap.y - from.y) / d.y;
        const px = from.x + t * d.x - cx;
        const pz = from.z + t * d.z - cz;
        if (px * px + pz * pz <= cap.r * cap.r) keep(t);
      }
    }
    return best;
  }

  // Where a line first meets a ball: share along, or null
  function lineHitsSphere(from, d, centre, r) {
    const o = sub(from, centre);
    const a = dot(d, d);
    const b = 2 * dot(o, d);
    const c = dot(o, o) - r * r;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return null;
    const root = Math.sqrt(disc);
    for (const t of [(-b - root) / (2 * a), (-b + root) / (2 * a)]) {
      if (t > 1e-9 && t <= 1) return t;
    }
    return null;
  }

  // Where a line first meets a box lined up with the squares: share along, or null
  function lineHitsBox(from, d, low, high) {
    let tNear = -Infinity;
    let tFar = Infinity;
    for (const axis of ["x", "y", "z"]) {
      if (Math.abs(d[axis]) < 1e-12) {
        if (from[axis] < low[axis] || from[axis] > high[axis]) return null;
        continue;
      }
      let t1 = (low[axis] - from[axis]) / d[axis];
      let t2 = (high[axis] - from[axis]) / d[axis];
      if (t1 > t2) { const swap = t1; t1 = t2; t2 = swap; }
      tNear = Math.max(tNear, t1);
      tFar = Math.min(tFar, t2);
      if (tNear > tFar) return null;
    }
    // Starting inside the box counts as blocked straight away
    const t = tNear > 1e-9 ? tNear : tFar > 1e-9 ? 1e-9 : null;
    if (t === null || t > 1) return null;
    return t;
  }

  // Where a line first meets a thing, as the player sees it (its round outline): share along, or null
  Geometry.thingHitForPlayer = function (thing, from, d) {
    let best = null;
    for (const shape of Geometry.OUTLINES[thing.kind]) {
      const t = shape.type === "sphere"
        ? lineHitsSphere(from, d, vec(thing.foot.x, thing.foot.y + shape.y, thing.foot.z), shape.r)
        : lineHitsFrustum(from, d, thing.foot.x, thing.foot.y, thing.foot.z, shape);
      if (t !== null && (best === null || t < best)) best = t;
    }
    return best;
  };

  // Where a line first meets a thing's box for the watchers (its whole square, as tall as the thing): share along, or null
  Geometry.thingHitForWatcher = function (thing, from, d) {
    const half = Geometry.TILE_SIZE / 2;
    const low = vec(thing.foot.x - half, thing.foot.y, thing.foot.z - half);
    const high = vec(thing.foot.x + half, thing.foot.y + Geometry.HEIGHTS[thing.kind], thing.foot.z + half);
    return lineHitsBox(from, d, low, high);
  };

  // ---------------------------------------------------------------------------
  // Sight lines
  // ---------------------------------------------------------------------------

  // The first thing a line from `from` to `to` meets: { t (share along), tileX, tileZ, thing }, or null.
  //   thingsOn(x, z) = the things on a square that may be in the way (each stands inside its own square,
  //   so only the squares the line passes over need testing). watcher = true for a watcher's sight.
  Geometry.firstHit = function (terrain, from, to, thingsOn, watcher) {
    const d = sub(to, from);
    const C = Geometry.CORNER;
    const size = Geometry.TILE_SIZE;
    let best = null;

    // For each square the line passes over, test its two triangles and the things standing on it
    cellsAlong((from.x - C.x) / size, (from.z - C.z) / size, (to.x - C.x) / size, (to.z - C.z) / size, function (i, j) {
      const x = i + 1;
      const z = j + 1;
      if (x < 1 || z < 1 || x > terrain.tileCount || z > terrain.tileCount) return;
      for (const triangle of terrain.triangles[x][z]) {
        const t = lineHitsTriangle(from, d, triangle[0], triangle[1], triangle[2]);
        if (t !== null && (best === null || t < best.t)) best = { t: t, tileX: x, tileZ: z, thing: null };
      }
      const things = thingsOn ? thingsOn(x, z) : null;
      if (!things) return;
      for (const thing of things) {
        const t = watcher ? Geometry.thingHitForWatcher(thing, from, d) : Geometry.thingHitForPlayer(thing, from, d);
        if (t !== null && (best === null || t < best.t)) best = { t: t, tileX: null, tileZ: null, thing: thing };
      }
    });
    return best;
  };

  // True if there's a clear line from one point to another, like the Roblox game's Sight.canSeeFrom.
  //   thingsOn(x, z)       = the things on a square that may be in the way
  //   options.watcher      = true for a watcher's sight (things are whole-square boxes)
  //   options.allowedTile  = { x, z }: hitting that square's ground counts as seeing
  //   options.allowedThing = a thing: hitting it counts as seeing
  Geometry.canSee = function (terrain, thingsOn, from, point, options) {
    const opts = options || {};
    const best = Geometry.firstHit(terrain, from, point, thingsOn, opts.watcher);

    // Nothing in the way: seen
    if (best === null) return true;

    // Hit the thing (or square) we were looking at: seen
    if (best.thing && opts.allowedThing && best.thing === opts.allowedThing) return true;
    if (!best.thing && opts.allowedTile && best.tileX === opts.allowedTile.x && best.tileZ === opts.allowedTile.z) return true;

    // Hit something right at the point (its own surface): seen; anything earlier blocks the view
    const hitPoint = add(from, scale(sub(point, from), best.t));
    return length(sub(hitPoint, point)) < Geometry.TOLERANCE;
  };

  if (typeof module !== "undefined" && module.exports) module.exports = Geometry;
  else root.Geometry = Geometry;
})(this);
