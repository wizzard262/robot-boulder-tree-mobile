// Models: the 3D drawing (three.js). The landscape, the trees, rocks, robots and watchers, the hatching that
// shows where the watchers look, the target on the top square, and the fireworks.
// Same shapes and colours as the Roblox game's BuildLandscape, SceneryModels and Target scripts.
(function (root) {
  "use strict";

  const Models = {};

  // Our own colours (as in the Roblox game); the landscape's are in rules.js (Levels.COLOURS), a set for each level
  const BASEPLATE = 0x292933;
  const TRUNK = [0x6e4628, 0x5a3820];
  const NEEDLES = [0x288c40, 0x1c6832];
  const ROCK = [0x8c8c96, 0x70707c];
  const ROBOT_BODY = [0xd7d7e1, 0xb0b0be];
  const ROBOT_VISOR = 0x1e1e28;
  const ROBOT_EYE = 0xff4632;
  const CAMERA_BODY = [0x383840, 0x28282e];
  const CAMERA_TRIM = [0xa5a5af, 0x82828c];
  const CAMERA_DARK = 0x16161a;
  const LENS_GLASS = 0x78c8ff;
  const GUARD_CAMERA_BODY = [0x782c24, 0x5c201a];
  const GUARD_LENS_GLASS = 0xff9628;
  const REC_LIGHT = 0xff2828;
  const RING_RED = 0xe62828;
  const RING_WHITE = 0xf5f5f5;
  const FIREWORK_COLOURS = [0xff5050, 0xffdc3c, 0x50dcff, 0x8cff78, 0xe678ff];

  // Direction the sunlight comes from (flat on the ground); slopes facing it are lit, the rest in shadow
  const SUN = { x: -0.6, z: -0.8 };

  // The watcher's camera head and lens (studs), as in the Roblox game
  const CAMERA_WIDTH = 1.3, CAMERA_BOTTOM = 3.6, CAMERA_TOP = 5.0, CAMERA_LENGTH = 2.6, CAMERA_SET_BACK = 0.3;
  const LENS_HEIGHT = (CAMERA_BOTTOM + CAMERA_TOP) / 2;
  const LENS_FRONT = CAMERA_SET_BACK - CAMERA_LENGTH / 2;
  const LENS_BARREL = 1.6, LENS_HOOD = 0.7, LENS_GLASS_THICKNESS = 0.05;

  // How many studs one copy of the hatch picture covers, and how solid the hatching is
  const HATCH_STUDS = 4;
  const HATCH_OPACITY = 0.85;

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  // Adds one triangle's corners and colour to the lists a geometry is built from
  function pushTriangle(positions, colours, a, b, c, colour) {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    for (let i = 0; i < 3; i++) colours.push(colour.r, colour.g, colour.b);
  }

  // Turns corner and colour lists into a flat-shaded geometry
  function makeGeometry(positions, colours) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    if (colours) geometry.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
    geometry.computeVertexNormals();
    return geometry;
  }

  // The direction a triangle faces
  function normalOf(a, b, c) {
    const e1 = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z);
    const e2 = new THREE.Vector3(c.x - a.x, c.y - a.y, c.z - a.z);
    return e1.cross(e2).normalize();
  }

  // ---------------------------------------------------------------------------
  // The landscape
  // ---------------------------------------------------------------------------

  // An arrow pointing down at a thing, to find it by from far above: green for the player, red for a watcher
  const MARKER_YOU = 0x50ff78;
  const MARKER_WATCHER = 0xff3c3c;
  const MARKER_ABOVE = 12;
  Models.buildMarker = function (thing) {
    const colour = Rules.Guardian.isWatcher(thing.kind) ? MARKER_WATCHER : MARKER_YOU;
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(3.5, 9, 4), new THREE.MeshBasicMaterial({ color: colour }));
    arrow.rotation.x = Math.PI;
    arrow.position.set(thing.foot.x, thing.foot.y + MARKER_ABOVE, thing.foot.z);
    return arrow;
  };

  // Builds the landscape mesh: flat checkerboard squares, lit or shaded slopes, walls round the edge, the baseplate.
  // colourSet = one of Levels.COLOURS.
  // Returns { mesh, faceTiles } where faceTiles[triangle number] = { x, z, flat } (null for the walls).
  Models.buildLandscape = function (terrain, colourSet) {
    const positions = [];
    const colours = [];
    const faceTiles = [];
    const colour = new THREE.Color();

    // For each tile, its two triangles in its colour (facing up)
    for (let x = 1; x <= terrain.tileCount; x++) {
      for (let z = 1; z <= terrain.tileCount; z++) {
        const shape = terrain.shapes[x][z];
        for (const triangle of terrain.triangles[x][z]) {
          let [a, b, c] = triangle;
          if (normalOf(a, b, c).y < 0) { const swap = b; b = c; c = swap; }
          if (shape.flat) {
            colour.setHex((x + z) % 2 === 0 ? colourSet.flatLight : colourSet.flatDark);
          } else {
            const n = normalOf(a, b, c);
            colour.setHex(n.x * SUN.x + n.z * SUN.z > 0 ? colourSet.slopeLit : colourSet.slopeShade);
          }
          pushTriangle(positions, colours, a, b, c, colour);
          faceTiles.push({ x: x, z: z, flat: shape.flat });
        }
      }
    }

    // For each step along the edges, the walls that close off the sides, down to the ground
    const corners = terrain.cornerHeights;
    const last = terrain.tileCount + 1;
    colour.setHex(colourSet.edgeWall);
    function wall(cx1, cz1, cx2, cz2, outside) {
      const top1 = Geometry.cornerPoint(corners, cx1, cz1);
      const top2 = Geometry.cornerPoint(corners, cx2, cz2);
      const bottom1 = { x: top1.x, y: 0, z: top1.z };
      const bottom2 = { x: top2.x, y: 0, z: top2.z };
      for (const tri of [[top1, top2, bottom2], [top1, bottom2, bottom1]]) {
        let [a, b, c] = tri;
        const n = normalOf(a, b, c);
        if (n.x * outside.x + n.z * outside.z < 0) { const swap = b; b = c; c = swap; }
        pushTriangle(positions, colours, a, b, c, colour);
        faceTiles.push(null);
      }
    }
    for (let i = 1; i <= terrain.tileCount; i++) {
      wall(i, 1, i + 1, 1, { x: 0, z: -1 });
      wall(i, last, i + 1, last, { x: 0, z: 1 });
      wall(1, i, 1, i + 1, { x: -1, z: 0 });
      wall(last, i, last, i + 1, { x: 1, z: 0 });
    }

    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mesh = new THREE.Mesh(makeGeometry(positions, colours), material);
    mesh.receiveShadow = true;
    mesh.castShadow = true;

    // The big dark baseplate the landscape stands on (600 studs square)
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshLambertMaterial({ color: BASEPLATE }));
    plate.rotation.x = -Math.PI / 2;
    plate.position.set(150, -0.01, 150);
    plate.receiveShadow = true;

    return { mesh: mesh, plate: plate, faceTiles: faceTiles };
  };

  // ---------------------------------------------------------------------------
  // The hatching (where the watchers look)
  // ---------------------------------------------------------------------------

  // How thick each hatch stripe is, as a share of the gap from one stripe to the next
  const HATCH_STRIPE = 0.3;

  // True if this pixel of the hatch picture is on a stripe: diagonal stripes both ways, so they cross (a criss-cross)
  function onHatchStripe(row, column, size, gap) {
    // Distance along each diagonal, as a share of the gap (size is added so the second sum never goes below 0)
    const oneWay = ((row + column) % gap) / gap;
    const otherWay = ((row - column + size) % gap) / gap;

    // On a stripe going either way
    return oneWay < HATCH_STRIPE || otherWay < HATCH_STRIPE;
  }

  // The hatch picture: dark criss-cross stripes on a see-through background, tiling without a join
  function hatchTexture() {
    const size = 64;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const image = ctx.createImageData(size, size);
    const gap = size / 2;
    for (let row = 0; row < size; row++) {
      for (let column = 0; column < size; column++) {
        if (onHatchStripe(row, column, size, gap)) {
          const i = (row * size + column) * 4;
          image.data[i] = 10; image.data[i + 1] = 10; image.data[i + 2] = 20; image.data[i + 3] = 210;
        }
      }
    }
    ctx.putImageData(image, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  // Builds the hatch overlay over every surface the game can hatch; call update(surfaces) when the hatching changes
  Models.buildHatch = function (terrain, surfaces) {
    const positions = [];
    const uvs = [];
    const ranges = [];

    // For each surface, its triangles (a flat square has two), a hair above the landscape
    for (const surface of surfaces) {
      const triangles = surface.flat ? terrain.triangles[surface.x][surface.z] : [terrain.triangles[surface.x][surface.z][surface.index]];
      const start = positions.length / 3;
      for (const triangle of triangles) {
        for (const p of triangle) {
          positions.push(p.x, p.y + 0.05, p.z);
          uvs.push(p.x / HATCH_STUDS, p.z / HATCH_STUDS);
        }
      }
      ranges.push({ start: start, count: positions.length / 3 - start });
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex([]);
    const material = new THREE.MeshBasicMaterial({
      map: hatchTexture(), transparent: true, opacity: HATCH_OPACITY, depthWrite: false,
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 1;

    // Shows the hatching on the surfaces any watcher sees now
    function update(currentSurfaces) {
      const index = [];
      currentSurfaces.forEach(function (surface, i) {
        if (surface.seenBy.size === 0) return;
        const range = ranges[i];
        for (let v = 0; v < range.count; v++) index.push(range.start + v);
      });
      geometry.setIndex(index);
    }
    return { mesh: mesh, update: update };
  };

  // ---------------------------------------------------------------------------
  // Trees, rocks, robots and watchers
  // ---------------------------------------------------------------------------

  // Draws a solid shape into a group, its faces taking turns through the colours. place = a matrix for the shape.
  function drawSolid(parts, solid, place, colours) {
    const colour = new THREE.Color();
    const centre = new THREE.Vector3(solid.centre.x, solid.centre.y, solid.centre.z).applyMatrix4(place);
    solid.faces.forEach(function (face, faceIndex) {
      colour.setHex(colours[faceIndex % colours.length]);
      const middle = Shapes.centroid(face);
      const faceMiddle = new THREE.Vector3(middle.x, middle.y, middle.z).applyMatrix4(place);
      const outside = faceMiddle.sub(centre);
      for (const corners of Shapes.triangles(face)) {
        let [a, b, c] = corners.map(function (p) { return new THREE.Vector3(p.x, p.y, p.z).applyMatrix4(place); });
        if (normalOf(a, b, c).dot(outside) < 0) { const swap = b; b = c; c = swap; }
        pushTriangle(parts.positions, parts.colours, a, b, c, colour);
      }
    });
  }

  // A plain block (for small details such as the visor), added to the solid parts
  function addBlock(parts, width, height, depth, x, y, z, colour) {
    const solid = Shapes.taperedBox(width, depth, width, depth, -height / 2, height / 2);
    drawSolid(parts, solid, new THREE.Matrix4().makeTranslation(x, y, z), [colour]);
  }

  // A matrix that moves by x, y, z
  function at(x, y, z) {
    return new THREE.Matrix4().makeTranslation(x, y, z);
  }

  // A robot's legs and body (robots and watchers share them)
  function buildLegsAndBody(parts) {
    const leg = Shapes.taperedBox(0.6, 0.6, 0.5, 0.5, 0, 1.6);
    drawSolid(parts, leg, at(-0.45, 0, 0), ROBOT_BODY);
    drawSolid(parts, leg, at(0.45, 0, 0), ROBOT_BODY);
    drawSolid(parts, Shapes.taperedBox(1.4, 1.0, 2.0, 1.3, 1.6, 3.6), at(0, 0, 0), ROBOT_BODY);
  }

  // The builders for each kind: they fill parts.positions / parts.colours (lit) and parts.glow (bright, unlit)
  const BUILDERS = {
    // A tree: a square trunk with three sharp six-sided tiers of needles, each twisted from the last
    tree: function (parts) {
      const base = at(0, 0, 0);
      drawSolid(parts, Shapes.taperedBox(0.7, 0.7, 0.5, 0.5, 0, 2), base, TRUNK);
      drawSolid(parts, Shapes.cone(6, 2.6, 1.4, 4.6, 0), base, NEEDLES);
      drawSolid(parts, Shapes.cone(6, 2.0, 3.4, 6.4, Math.PI / 6), base, NEEDLES);
      drawSolid(parts, Shapes.cone(6, 1.4, 5.2, 8.4, 0), base, NEEDLES);
    },

    // A rock: a twelve-sided boulder, as tall as a rock step so stacked things sit right on top
    rock: function (parts) {
      drawSolid(parts, Shapes.dodecahedron(Rules.Scenery.ROCK_HEIGHT), at(0, 0, 0), ROCK);
    },

    // A robot: two legs, a tapered body and head, a dark visor and a red eye on the front (-Z)
    robot: function (parts) {
      buildLegsAndBody(parts);
      drawSolid(parts, Shapes.taperedBox(1.4, 1.2, 1.1, 1.0, 3.7, 4.9), at(0, 0, 0), ROBOT_BODY);
      addBlock(parts, 1.0, 0.35, 0.1, 0, Geometry.EYE_HEIGHT, -0.6, ROBOT_VISOR);
      addBlock(parts.glow, 0.25, 0.25, 0.1, 0, Geometry.EYE_HEIGHT, -0.66, ROBOT_EYE);
    },

    guardian: function (parts) { buildWatcher(parts, CAMERA_BODY, LENS_GLASS); },
    guard: function (parts) { buildWatcher(parts, GUARD_CAMERA_BODY, GUARD_LENS_GLASS); },
  };

  // A watcher: a robot's legs and body with an old shoulder video camera for a head; the long lens points
  // the way he looks (-Z) and its glass glows
  function buildWatcher(parts, cameraColours, glassColour) {
    buildLegsAndBody(parts);

    // The camera body: a long box on his shoulders
    drawSolid(parts, Shapes.taperedBox(CAMERA_WIDTH, CAMERA_LENGTH, CAMERA_WIDTH, CAMERA_LENGTH, CAMERA_BOTTOM, CAMERA_TOP), at(0, 0, CAMERA_SET_BACK), cameraColours);

    // The lens points forward: tubes are made standing up, so tip them over to point along -Z
    const lensPlace = at(0, LENS_HEIGHT, LENS_FRONT).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2));
    const hoodEnd = LENS_BARREL + LENS_HOOD;
    drawSolid(parts, Shapes.prism(8, 0.42, 0.48, 0, LENS_BARREL, Math.PI / 8), lensPlace, cameraColours);
    drawSolid(parts, Shapes.prism(8, 0.5, 0.62, LENS_BARREL, hoodEnd, Math.PI / 8), lensPlace, CAMERA_TRIM);
    drawSolid(parts.glow, Shapes.prism(8, 0.5, 0.5, hoodEnd, hoodEnd + LENS_GLASS_THICKNESS, Math.PI / 8), lensPlace, [glassColour]);

    // A carrying handle along the top
    addBlock(parts, 0.18, 0.12, 1.8, 0, CAMERA_TOP + 0.35, CAMERA_SET_BACK, CAMERA_DARK);
    addBlock(parts, 0.18, 0.35, 0.15, 0, CAMERA_TOP + 0.17, CAMERA_SET_BACK - 0.8, CAMERA_DARK);
    addBlock(parts, 0.18, 0.35, 0.15, 0, CAMERA_TOP + 0.17, CAMERA_SET_BACK + 0.8, CAMERA_DARK);

    // A viewfinder tube on the left side, the tape door on the right, and the red "recording" light on top
    const sideX = -CAMERA_WIDTH / 2;
    addBlock(parts, 0.5, 0.35, 0.9, sideX - 0.25, CAMERA_TOP - 0.3, LENS_FRONT + 0.6, CAMERA_DARK);
    addBlock(parts, 0.06, 0.8, 1.4, -sideX + 0.03, LENS_HEIGHT, CAMERA_SET_BACK + 0.3, CAMERA_DARK);
    addBlock(parts.glow, 0.22, 0.12, 0.22, 0.4, CAMERA_TOP + 0.06, LENS_FRONT + 0.3, REC_LIGHT);
  }

  // The geometry for each kind is built once and shared by every thing of that kind
  const geometryCache = {};
  function geometriesFor(kind) {
    if (geometryCache[kind]) return geometryCache[kind];
    const parts = { positions: [], colours: [], glow: { positions: [], colours: [] } };
    BUILDERS[kind](parts);
    const made = {
      solid: makeGeometry(parts.positions, parts.colours),
      glow: parts.glow.positions.length > 0 ? makeGeometry(parts.glow.positions, parts.glow.colours) : null,
    };
    geometryCache[kind] = made;
    return made;
  }

  // Builds one thing as a group standing on its foot and turned its way. group.userData.thing = the thing.
  // Each thing has its own materials, so it can glow when pointed at and fade when absorbed.
  Models.buildThing = function (thing) {
    const group = new THREE.Group();
    const geometries = geometriesFor(thing.kind);
    const solid = new THREE.Mesh(geometries.solid, new THREE.MeshLambertMaterial({ vertexColors: true }));
    solid.castShadow = true;
    solid.receiveShadow = true;
    group.add(solid);
    if (geometries.glow) group.add(new THREE.Mesh(geometries.glow, new THREE.MeshBasicMaterial({ vertexColors: true })));
    group.position.set(thing.foot.x, thing.foot.y, thing.foot.z);
    group.rotation.y = thing.facing;
    group.userData.thing = thing;
    return group;
  };

  // Makes a thing glow (pointed at) or not
  Models.setGlow = function (group, glowing) {
    const material = group.children[0].material;
    material.emissive.setHex(glowing ? 0x555555 : 0x000000);
  };

  // Sets how see-through a thing is (1 = solid, 0 = gone), for fading it out
  Models.setOpacity = function (group, opacity) {
    for (const child of group.children) {
      child.material.transparent = opacity < 1;
      child.material.opacity = opacity;
      child.castShadow = opacity >= 1;
    }
  };

  // ---------------------------------------------------------------------------
  // The target on the top square
  // ---------------------------------------------------------------------------

  // A red and white bullseye with a see-through red column rising from it, so it can be spotted from far away
  Models.buildTarget = function (top) {
    const group = new THREE.Group();
    const rings = [{ width: 7, colour: RING_RED }, { width: 5.2, colour: RING_WHITE }, { width: 3.4, colour: RING_RED }, { width: 1.6, colour: RING_WHITE }];
    rings.forEach(function (ring, index) {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(ring.width / 2, 32), new THREE.MeshLambertMaterial({ color: ring.colour }));
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(top.x, top.y + 0.03 * (index + 1), top.z);
      disc.receiveShadow = true;
      group.add(disc);
    });
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 60, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: RING_RED, transparent: true, opacity: 0.3, depthWrite: false }));
    column.position.set(top.x, top.y + 30, top.z);
    group.add(column);
    return group;
  };

  // ---------------------------------------------------------------------------
  // Fireworks
  // ---------------------------------------------------------------------------

  // Fireworks in a scene: small rockets straight up from the target and big ones all round the horizon.
  // Call update(seconds) every frame.
  Models.Fireworks = function (scene) {
    this.scene = scene;
    this.rockets = [];
    this.bursts = [];
    this.queue = [];
    this.time = 0;
  };

  // Rocket kinds: how high (studs), how long the flight (seconds), and how big the burst
  const TARGET_ROCKET = { riseMin: 25, riseMax: 40, flight: 0.6, scale: 1 };
  const HORIZON_ROCKET = { riseMin: 100, riseMax: 150, flight: 1.2, scale: 2.5 };

  // A soft round spot for each spark, made once
  let sparkTexture = null;
  function sparkSpot() {
    if (sparkTexture) return sparkTexture;
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext("2d");
    const glow = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    glow.addColorStop(0, "rgba(255,255,255,1)");
    glow.addColorStop(0.4, "rgba(255,255,255,0.8)");
    glow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 32, 32);
    sparkTexture = new THREE.CanvasTexture(canvas);
    return sparkTexture;
  }

  // A random number between two others
  function between(low, high) {
    return low + Math.random() * (high - low);
  }

  // Starts the show: 6 rockets from the target 0.45 s apart, and 40 round a ring of this radius over 6 seconds
  Models.Fireworks.prototype.launch = function (at, middle, radius) {
    for (let i = 0; i < 6; i++) this.queue.push({ when: this.time + i * 0.45, from: at, kind: TARGET_ROCKET });
    for (let i = 0; i < 40; i++) {
      const angle = (i + between(-0.3, 0.3)) * 2 * Math.PI / 40;
      const from = { x: middle.x + Math.cos(angle) * radius, y: 0, z: middle.z + Math.sin(angle) * radius };
      this.queue.push({ when: this.time + between(0, 6), from: from, kind: HORIZON_ROCKET });
    }
  };

  // Clears every rocket and spark away (a new level)
  Models.Fireworks.prototype.clear = function () {
    for (const item of this.rockets.concat(this.bursts)) this.scene.remove(item.object);
    this.rockets = [];
    this.bursts = [];
    this.queue = [];
  };

  // One rocket flies up, drifting a little sideways
  Models.Fireworks.prototype.fire = function (from, kind) {
    const colour = FIREWORK_COLOURS[Math.floor(Math.random() * FIREWORK_COLOURS.length)];
    const size = 0.3 * kind.scale;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(size, 8, 6), new THREE.MeshBasicMaterial({ color: colour }));
    ball.position.set(from.x, from.y, from.z);
    this.scene.add(ball);
    const to = { x: from.x + between(-6, 6), y: from.y + between(kind.riseMin, kind.riseMax), z: from.z + between(-6, 6) };
    this.rockets.push({ object: ball, from: from, to: to, age: 0, kind: kind, colour: colour });
  };

  // A burst of coloured sparks at a point
  Models.Fireworks.prototype.burst = function (at, colour, scale) {
    const count = Math.floor(120 * scale);
    const positions = new Float32Array(count * 3);
    const velocities = [];
    for (let i = 0; i < count; i++) {
      positions[i * 3] = at.x; positions[i * 3 + 1] = at.y; positions[i * 3 + 2] = at.z;
      const speed = between(20, 35) * scale;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(between(-1, 1));
      velocities.push(new THREE.Vector3(Math.sin(phi) * Math.cos(theta) * speed, Math.cos(phi) * speed, Math.sin(phi) * Math.sin(theta) * speed));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({ color: colour, map: sparkSpot(), size: 2.6 * scale * scale, transparent: true, depthWrite: false });
    const points = new THREE.Points(geometry, material);
    this.scene.add(points);
    this.bursts.push({ object: points, velocities: velocities, age: 0, life: 1.8, size: 2.6 * scale * scale });
  };

  // Moves the show on
  Models.Fireworks.prototype.update = function (seconds) {
    this.time += seconds;

    // Rockets whose moment has come
    const due = this.queue.filter(function (item) { return item.when <= this.time; }, this);
    this.queue = this.queue.filter(function (item) { return item.when > this.time; }, this);
    for (const item of due) this.fire(item.from, item.kind);

    // Rockets rise (fast at first, slowing), then burst at the top
    this.rockets = this.rockets.filter(function (rocket) {
      rocket.age += seconds;
      const t = Math.min(1, rocket.age / rocket.kind.flight);
      const eased = 1 - (1 - t) * (1 - t);
      rocket.object.position.set(
        rocket.from.x + (rocket.to.x - rocket.from.x) * eased,
        rocket.from.y + (rocket.to.y - rocket.from.y) * eased,
        rocket.from.z + (rocket.to.z - rocket.from.z) * eased);
      if (t < 1) return true;
      this.scene.remove(rocket.object);
      this.burst(rocket.object.position, rocket.colour, rocket.kind.scale);
      return false;
    }, this);

    // Sparks fly out, slow down, fall a little, shrink and fade
    const drag = Math.exp(-2.5 * seconds);
    this.bursts = this.bursts.filter(function (burst) {
      burst.age += seconds;
      const positions = burst.object.geometry.attributes.position;
      burst.velocities.forEach(function (v, i) {
        v.multiplyScalar(drag);
        v.y -= 12 * seconds;
        positions.array[i * 3] += v.x * seconds;
        positions.array[i * 3 + 1] += v.y * seconds;
        positions.array[i * 3 + 2] += v.z * seconds;
      });
      positions.needsUpdate = true;
      const left = Math.max(0, 1 - burst.age / burst.life);
      burst.object.material.opacity = left;
      burst.object.material.size = burst.size * left;
      if (left > 0) return true;
      this.scene.remove(burst.object);
      return false;
    }, this);
  };

  // ---------------------------------------------------------------------------
  // The sun in the sky: the Sun King picture with a soft glow round it
  // ---------------------------------------------------------------------------

  // Which way the sun is from the player: the side the sunlight comes from, but low enough to be in view
  const SUN_HEIGHT = 17 * Math.PI / 180;
  const SUN_WAY = new THREE.Vector3(-0.6 * Math.cos(SUN_HEIGHT), Math.sin(SUN_HEIGHT), -0.8 * Math.cos(SUN_HEIGHT));

  // How far off it's drawn (beyond the whole landscape), how tall its face is there, and how much wider the glow is
  const SUN_DISTANCE = 900;
  const SUN_SIZE = 150;
  const SUN_GLOW = 2;

  // The sun's picture: the glow, then the face in the middle once the browser has read it
  function sunTexture() {
    const size = 512;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const pen = canvas.getContext("2d");
    const texture = new THREE.CanvasTexture(canvas);

    // A soft yellow glow fading out to the picture's edge
    const glow = pen.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    glow.addColorStop(0, "rgba(255,236,170,0.9)");
    glow.addColorStop(0.45, "rgba(255,236,170,0.55)");
    glow.addColorStop(1, "rgba(255,236,170,0)");
    pen.fillStyle = glow;
    pen.fillRect(0, 0, size, size);

    // The face over it
    const face = new Image();
    face.onload = function () {
      const height = size / SUN_GLOW;
      const width = height * SUN_ASPECT;
      pen.drawImage(face, (size - width) / 2, (size - height) / 2, width, height);
      texture.needsUpdate = true;
    };
    face.src = SUN_PNG;
    return texture;
  }

  // Builds the sun: a flat picture that always faces the player, hidden by hills in front of it
  Models.buildSun = function () {
    const material = new THREE.SpriteMaterial({ map: sunTexture(), transparent: true, depthWrite: false });
    const sun = new THREE.Sprite(material);
    sun.scale.set(SUN_SIZE * SUN_GLOW, SUN_SIZE * SUN_GLOW, 1);
    return sun;
  };

  // Keeps the sun the same way off as the player moves, as if it were endlessly far away
  Models.placeSun = function (sun, eye) {
    sun.position.set(eye.x, eye.y, eye.z).addScaledVector(SUN_WAY, SUN_DISTANCE);
  };

  root.Models = Models;
})(this);
