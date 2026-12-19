// Landscape: makes the height map for one level, and works out each square's shape.
// A straight port of the Roblox game's src/shared/Landscape.luau, so every level is the same landscape.
// Grids count from 1 (heights[1][1] is the near-left corner), like the Roblox code, so the numbers match.
// Plain JavaScript with no drawing, so the tests can run it in Node.
(function (root) {
  "use strict";

  const Landscape = {};

  // The landscape is two layers of random hills added together:
  //   spacing = how many tiles apart that layer's random "hill tops" (control points) are
  //   share   = how much of the full height that layer is allowed
  const LAYERS = [
    { spacing: 12, share: 0.9 },
    { spacing: 4, share: 0.2 },
  ];

  // Biggest number the seeded random maker works with
  const RANDOM_MODULUS = 2147483647;

  // Multiplier for the seeded random maker (classic "minimal standard" value)
  const RANDOM_MULTIPLIER = 16807;

  // The steepest a slope may be: neighbouring points never differ by more than this many steps
  const MAX_STEP_BETWEEN_NEIGHBOURS = 3;

  // Makes a random number maker that always gives the same numbers for the same seed
  function makeRandom(seed) {
    // Start the state from the seed, kept inside the allowed range
    let state = Math.floor(seed) % RANDOM_MODULUS;

    // A state of 0 would get stuck at 0 forever, so nudge it
    if (state <= 0) {
      state += RANDOM_MODULUS - 1;
    }

    // Each call moves the state on and returns a number between 0 and 1
    return function () {
      state = (state * RANDOM_MULTIPLIER) % RANDOM_MODULUS;
      return state / RANDOM_MODULUS;
    };
  }
  Landscape.makeRandom = makeRandom;

  // Keeps a number between two others
  function clamp(value, low, high) {
    return Math.min(Math.max(value, low), high);
  }

  // Builds the grid of random hill-top heights that the tiles blend between
  function makeControlGrid(size, spacing, maxHeight, nextRandom) {
    // Enough control points to cover every tile, plus one spare on each far edge
    const controlCount = Math.floor(size / spacing) + 2;
    const controls = [];

    // For each control column, fill in a random height for every row
    for (let cx = 1; cx <= controlCount; cx++) {
      controls[cx] = [];
      for (let cz = 1; cz <= controlCount; cz++) {
        controls[cx][cz] = nextRandom() * maxHeight;
      }
    }
    return controls;
  }

  // Blends smoothly between two numbers (t = 0 gives a, t = 1 gives b), easing in and out
  function blend(a, b, t) {
    const eased = t * t * (3 - 2 * t);
    return a + (b - a) * eased;
  }

  // Works out the smooth height at one point from the four control points around it
  function heightAt(controls, spacing, x, z) {
    // Where this point sits on the control grid (0-based, can be a fraction)
    const gridX = (x - 1) / spacing;
    const gridZ = (z - 1) / spacing;

    // The control cell the point is in (1-based)
    const cellX = Math.floor(gridX) + 1;
    const cellZ = Math.floor(gridZ) + 1;

    // How far across that cell the point is (0 to just under 1)
    const acrossX = gridX - Math.floor(gridX);
    const acrossZ = gridZ - Math.floor(gridZ);

    // Blend along X on the near and far rows, then blend those along Z
    const nearRow = blend(controls[cellX][cellZ], controls[cellX + 1][cellZ], acrossX);
    const farRow = blend(controls[cellX][cellZ + 1], controls[cellX + 1][cellZ + 1], acrossX);
    return blend(nearRow, farRow, acrossZ);
  }

  // True if point x, z is at least as high as every point around it (including diagonals)
  function isPeak(heights, size, x, z) {
    const here = heights[x][z];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const nx = x + dx;
        const nz = z + dz;
        const insideMap = nx >= 1 && nx <= size && nz >= 1 && nz <= size;
        if (insideMap && heights[nx][nz] > here) {
          return false;
        }
      }
    }
    return true;
  }

  // Raises the other three corners of the best square next to a peak point, so the peak becomes a flat square
  function flattenOnePeak(heights, size, x, z) {
    const peakHeight = heights[x][z];

    // The four squares that touch this point, as the offset of each square's near-left corner
    const candidates = [[0, 0], [-1, 0], [0, -1], [-1, -1]];

    // Pick the square whose corners are already highest (least raising needed)
    let bestX = null;
    let bestZ = null;
    let bestTotal = -Infinity;
    for (const offset of candidates) {
      const cornerX = x + offset[0];
      const cornerZ = z + offset[1];
      const fitsOnMap = cornerX >= 1 && cornerZ >= 1 && cornerX + 1 <= size && cornerZ + 1 <= size;
      if (fitsOnMap) {
        const total = heights[cornerX][cornerZ] + heights[cornerX + 1][cornerZ] + heights[cornerX][cornerZ + 1] + heights[cornerX + 1][cornerZ + 1];
        if (total > bestTotal) {
          bestX = cornerX;
          bestZ = cornerZ;
          bestTotal = total;
        }
      }
    }

    // A map too small to have any square: nothing to do
    if (bestX === null) {
      return;
    }

    // Lift all four corners of that square to the peak's height (never lower one another peak already lifted)
    heights[bestX][bestZ] = Math.max(heights[bestX][bestZ], peakHeight);
    heights[bestX + 1][bestZ] = Math.max(heights[bestX + 1][bestZ], peakHeight);
    heights[bestX][bestZ + 1] = Math.max(heights[bestX][bestZ + 1], peakHeight);
    heights[bestX + 1][bestZ + 1] = Math.max(heights[bestX + 1][bestZ + 1], peakHeight);
  }

  // Gives every peak a flat square on top, so there is always somewhere to stand at the top
  function flattenPeaks(heights, size) {
    // Find all the peaks first, so flattening one doesn't confuse the search for the next
    const peaks = [];
    for (let x = 1; x <= size; x++) {
      for (let z = 1; z <= size; z++) {
        if (isPeak(heights, size, x, z)) {
          peaks.push([x, z]);
        }
      }
    }

    // For each peak, flatten a square on top of it
    for (const peak of peaks) {
      flattenOnePeak(heights, size, peak[0], peak[1]);
    }
  }

  // Lifts any point that sits too far below a neighbour, until no slope is steeper than allowed
  function limitSteepness(heights, size) {
    let changed = true;

    // Keep going over the map until a full pass changes nothing
    while (changed) {
      changed = false;
      for (let x = 1; x <= size; x++) {
        for (let z = 1; z <= size; z++) {
          // The highest of the four direct neighbours
          let highestNeighbour = -Infinity;
          if (x > 1) highestNeighbour = Math.max(highestNeighbour, heights[x - 1][z]);
          if (x < size) highestNeighbour = Math.max(highestNeighbour, heights[x + 1][z]);
          if (z > 1) highestNeighbour = Math.max(highestNeighbour, heights[x][z - 1]);
          if (z < size) highestNeighbour = Math.max(highestNeighbour, heights[x][z + 1]);

          // Too far below it: lift this point up to the limit
          const lowestAllowed = highestNeighbour - MAX_STEP_BETWEEN_NEIGHBOURS;
          if (heights[x][z] < lowestAllowed) {
            heights[x][z] = lowestAllowed;
            changed = true;
          }
        }
      }
    }
  }

  // Makes a square landscape of size x size points, with heights from 0 to maxHeight steps.
  // The same seed always gives the same landscape.
  Landscape.generate = function (size, maxHeight, seed) {
    // Refuse sizes and heights that make no sense
    if (size < 1) throw new Error("Landscape size must be at least 1");
    if (maxHeight < 0) throw new Error("Landscape maxHeight must not be negative");

    // Random numbers that repeat for the same seed
    const nextRandom = makeRandom(seed);

    // For each layer, the hill tops it is shaped around
    const layerControls = LAYERS.map(function (layer) {
      return makeControlGrid(size, layer.spacing, maxHeight * layer.share, nextRandom);
    });

    // For each point, add up the layers and round to a whole step
    const heights = [];
    for (let x = 1; x <= size; x++) {
      heights[x] = [];
      for (let z = 1; z <= size; z++) {
        let smoothHeight = 0;
        LAYERS.forEach(function (layer, index) {
          smoothHeight += heightAt(layerControls[index], layer.spacing, x, z);
        });
        const stepHeight = Math.floor(smoothHeight + 0.5);
        heights[x][z] = clamp(stepHeight, 0, maxHeight);
      }
    }

    // Give every peak a flat square on top, then smooth out any cliffs that made
    flattenPeaks(heights, size);
    limitSteepness(heights, size);
    return heights;
  };

  // Ledges (phone version, 2026-12-18; Steve: "even tall mountains need a couple of squares half way to step up
  // on"): every square must have a flat square within this many squares of it (counting diagonals as one)
  Landscape.LEDGE_GAP = 2;

  // True if tile x, z (counting tiles from 1) is flat
  function isFlatTile(heights, x, z) {
    const h = heights[x][z];
    return heights[x + 1][z] === h && heights[x][z + 1] === h && heights[x + 1][z + 1] === h;
  }

  // True if some flat tile lies within gap tiles of tile x, z (itself included)
  function hasFlatNear(heights, tileCount, x, z, gap) {
    for (let nx = Math.max(1, x - gap); nx <= Math.min(tileCount, x + gap); nx++) {
      for (let nz = Math.max(1, z - gap); nz <= Math.min(tileCount, z + gap); nz++) {
        if (isFlatTile(heights, nx, nz)) return true;
      }
    }
    return false;
  }

  // Adds ledges: for each tile, row by row, with no flat tile near it, its corners are all lifted to its highest
  // corner, so it becomes a flat ledge on the hillside; then any cliff that made is smoothed out as usual.
  // size = corners along each side (as for generate). Changes heights in place and returns it.
  Landscape.addLedges = function (heights, size, gap) {
    const tileCount = size - 1;
    const reach = gap === undefined ? Landscape.LEDGE_GAP : gap;

    // For each tile in turn: leave it if a flat tile is near, otherwise lift its corners to its highest one
    for (let x = 1; x <= tileCount; x++) {
      for (let z = 1; z <= tileCount; z++) {
        if (hasFlatNear(heights, tileCount, x, z, reach)) continue;
        const highest = Math.max(heights[x][z], heights[x + 1][z], heights[x][z + 1], heights[x + 1][z + 1]);
        heights[x][z] = highest;
        heights[x + 1][z] = highest;
        heights[x][z + 1] = highest;
        heights[x + 1][z + 1] = highest;
      }
    }

    // Lifting corners can make a cliff next to a ledge: smooth those out
    limitSteepness(heights, size);
    return heights;
  };

  // True if corner point x, z is one of the four corners of this tile
  function isCornerOf(tile, x, z) {
    const acrossFits = x === tile.x || x === tile.x + 1;
    const alongFits = z === tile.z || z === tile.z + 1;
    return acrossFits && alongFits;
  }

  // True if any point of the landscape, apart from the top tile's own corners, is as high as the top tile
  function topHasEqual(heights, size, top) {
    for (let x = 1; x <= size; x++) {
      for (let z = 1; z <= size; z++) {
        if (!isCornerOf(top, x, z) && heights[x][z] >= top.height) return true;
      }
    }
    return false;
  }

  // Makes the top square the only highest place (Steve, 2026-12-19: no other square may be as high as the watcher's
  // top square): if anywhere else is as high, the top square goes up one step. Changes heights in place, returns it.
  Landscape.raiseTop = function (heights, size) {
    // The square the target goes on, and whether anything else is as high
    const top = Landscape.findTopTile(heights, size - 1);
    if (!topHasEqual(heights, size, top)) return heights;

    // Lift its four corners one step above everything else
    const raised = top.height + 1;
    heights[top.x][top.z] = raised;
    heights[top.x + 1][top.z] = raised;
    heights[top.x][top.z + 1] = raised;
    heights[top.x + 1][top.z + 1] = raised;

    // A neighbour may now be too far below it: smooth that out
    limitSteepness(heights, size);
    return heights;
  };

  // The phone version's landscape for a level: the Roblox game's landscape, plus ledges to step up on, with the top
  // square higher than everywhere else
  Landscape.forLevel = function (size, maxHeight, seed) {
    const heights = Landscape.generate(size, maxHeight, seed);
    Landscape.addLedges(heights, size);
    return Landscape.raiseTop(heights, size);
  };

  // The four corners of a tile, as steps across from the tile's own corner
  const NEAR_LEFT = { dx: 0, dz: 0 };
  const NEAR_RIGHT = { dx: 1, dz: 0 };
  const FAR_LEFT = { dx: 0, dz: 1 };
  const FAR_RIGHT = { dx: 1, dz: 1 };

  // Decides which diagonal a sloped tile is cut along: true = near-right to far-left, false = near-left to far-right
  function chooseCut(nearLeft, nearRight, farLeft, farRight) {
    // Three corners level and one odd one out: cut through the odd corner, so a half-square never lies flat
    const oddNearRight = nearLeft === farLeft && farLeft === farRight && nearRight !== nearLeft;
    const oddFarLeft = nearLeft === nearRight && nearRight === farRight && farLeft !== nearLeft;
    if (oddNearRight || oddFarLeft) return true;
    const oddNearLeft = nearRight === farLeft && farLeft === farRight && nearLeft !== nearRight;
    const oddFarRight = nearLeft === nearRight && nearRight === farLeft && farRight !== nearLeft;
    if (oddNearLeft || oddFarRight) return false;

    // Otherwise cut along a diagonal whose two ends are level, so the fold looks natural
    return nearRight === farLeft && nearLeft !== farRight;
  }

  // Works out the shape of tile x, z from the heights at its four corners:
  // { flat, height, triangles } where each triangle is three corner offsets
  Landscape.tileShape = function (cornerHeights, x, z) {
    const nearLeft = cornerHeights[x][z];
    const nearRight = cornerHeights[x + 1][z];
    const farLeft = cornerHeights[x][z + 1];
    const farRight = cornerHeights[x + 1][z + 1];

    // All four the same: a flat square you can stand on
    if (nearLeft === nearRight && nearLeft === farLeft && nearLeft === farRight) {
      return { flat: true, height: nearLeft, triangles: [] };
    }

    // Sloped: two triangles along one diagonal; the lowest corner is the tile's height
    const lowest = Math.min(nearLeft, nearRight, farLeft, farRight);
    if (chooseCut(nearLeft, nearRight, farLeft, farRight)) {
      return { flat: false, height: lowest, triangles: [[NEAR_LEFT, NEAR_RIGHT, FAR_LEFT], [NEAR_RIGHT, FAR_RIGHT, FAR_LEFT]] };
    }
    return { flat: false, height: lowest, triangles: [[NEAR_LEFT, NEAR_RIGHT, FAR_RIGHT], [NEAR_LEFT, FAR_RIGHT, FAR_LEFT]] };
  };

  // Picks the top tile, where the target goes: the highest flat tile (nearest the near-left corner if there's a tie)
  Landscape.findTopTile = function (cornerHeights, tileCount) {
    let best = { x: 0, z: 0, height: -Infinity, distance: Infinity };
    for (let x = 1; x <= tileCount; x++) {
      for (let z = 1; z <= tileCount; z++) {
        const shape = Landscape.tileShape(cornerHeights, x, z);
        const distance = x + z;
        const higher = shape.height > best.height;
        const asHighButNearer = shape.height === best.height && distance < best.distance;
        if (shape.flat && (higher || asHighButNearer)) {
          best = { x: x, z: z, height: shape.height, distance: distance };
        }
      }
    }

    // A landscape with no flat tile at all can't be played
    if (best.x === 0) throw new Error("Landscape has no flat tile to start on");
    return { x: best.x, z: best.z, height: best.height };
  };

  // Lists every flat tile, leaving out the tile at skipX, skipZ. Row by row, so it is the same every time.
  Landscape.flatTiles = function (cornerHeights, tileCount, skipX, skipZ) {
    const found = [];
    for (let x = 1; x <= tileCount; x++) {
      for (let z = 1; z <= tileCount; z++) {
        const shape = Landscape.tileShape(cornerHeights, x, z);
        const isSkipped = x === skipX && z === skipZ;
        if (shape.flat && !isSkipped) {
          found.push({ x: x, z: z, height: shape.height });
        }
      }
    }
    return found;
  };

  if (typeof module !== "undefined" && module.exports) module.exports = Landscape;
  else root.Landscape = Landscape;
})(this);
