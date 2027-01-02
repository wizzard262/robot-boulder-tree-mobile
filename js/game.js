// Game: everything that happens in a level, with no drawing. Ported from the Roblox game's server scripts
// (BuildLandscape, EnergyActions, GuardianWatch, PauseGame, SaveProgress), for one player in the browser.
//   The player is a robot standing still, looking out from its eyes.
//   Hold on a thing, or on its square's ground, to absorb what stands there (some of that ground must be in sight),
//   one point every 0.7 seconds, top down:
//   robot -> rock -> tree -> gone. Make a tree, rock or robot (1, 2, 3 energy) on a flat square or a rock.
//   Move into a robot you can see. Beam into a robot on the top square (once the Guardian is absorbed) to win.
//   The Guardian (and from level 3 the lesser guards) look out in a 90-degree cone, drain what they see
//   (rocks and robots down to one tree, the player 1 energy every 2 seconds) and turn every 30 seconds.
//   They needn't see the ground: any part of a rock or robot will do. They take only what they can see of a stack.
// The screen listens with game.on(fn) and gets events: { type, ... } (see emit calls below).
// Time only moves when update(seconds) is called; the game clock stops while paused.
(function (root) {
  "use strict";

  const isNode = typeof module !== "undefined" && module.exports;
  const Landscape = isNode ? require("./landscape.js") : root.Landscape;
  const Rules = isNode ? require("./rules.js") : root.Rules;
  const Geometry = isNode ? require("./geometry.js") : root.Geometry;
  const { Energy, Scenery, Guardian, Levels, Progress } = Rules;
  const vec = Geometry.vec;

  // How long each point of energy takes to drain from a square, in seconds (the suck sound is this long too)
  const ABSORB_SECONDS = 0.7;

  // How far above a surface we aim, so the sight line just clears it
  const AIM_ABOVE_SURFACE = 0.3;

  // Where on a square to look for a bit of ground the player can see: these far (in studs) from its middle,
  // each way; and how far under the surface to aim, so the line has to come down through that very ground
  const GROUND_SPOTS = [-3.8, -2.6, -1.3, 0, 1.3, 2.6, 3.8];
  const AIM_UNDER_GROUND = 0.001;

  // Where across a robot to look for a part the player can see: its middle, and just inside each side (in studs)
  const ROBOT_SIDES = [{ x: 0, z: 0 }, { x: 0.5, z: 0 }, { x: -0.5, z: 0 }, { x: 0, z: 0.5 }, { x: 0, z: -0.5 }];

  // How far (in studs) a clicked point may be off a square's top and still count as on it
  const POINT_SLACK = 0.5;

  // A start square must be at least this many squares from the edge, and see at least this many higher squares' ground
  const START_EDGE_MARGIN = 3;
  const START_MUST_SEE = 3;

  // After reaching the target, how long before the next level; after being absorbed, before the level starts again
  const WIN_PAUSE = 8;
  const LOSE_PAUSE = 5;

  // How long a watcher takes to turn, and how often he looks round while waiting to turn, in seconds
  const TURN_TIME = 1.6;
  const LOOK_AGAIN_SECONDS = 1;

  // How far out the horizon fireworks go up, as a share of the landscape's width from its middle
  const HORIZON_DISTANCE = 0.85;

  // Where the highest level reached is kept between visits
  const SAVE_KEY = "robotBoulderTreeMobile.bestLevel";

  // Makes a game. options.random = random numbers for trees the watchers plant and which way they turn (Math.random);
  // options.storage = somewhere to keep the highest level reached ({ getItem, setItem }, like localStorage)
  function Game(options) {
    const opts = options || {};
    this.random = opts.random || Math.random;
    this.storage = opts.storage || null;
    this.listeners = [];
    this.time = 0;
    this.realTime = 0;
    this.paused = false;
    this.pending = null;
    this.nextId = 1;
    this.turner = Landscape.makeRandom(1984);
    this.best = Progress.fromSaved(this.storage ? this.storage.getItem(SAVE_KEY) : null);
    this.number = 0;
  }

  // ---------------------------------------------------------------------------
  // Events for the screen
  // ---------------------------------------------------------------------------

  // Adds a listener that gets every event
  Game.prototype.on = function (listener) {
    this.listeners.push(listener);
  };

  // Tells every listener something happened
  Game.prototype.emit = function (type, data) {
    const event = Object.assign({ type: type }, data || {});
    for (const listener of this.listeners) listener(event);
  };

  // ---------------------------------------------------------------------------
  // Stacks: what stands on each square, bottom to top
  // ---------------------------------------------------------------------------

  // The key a square's stack is kept under
  function keyOf(x, z) {
    return x + "," + z;
  }

  // The stack on a square (made empty the first time it's asked for)
  Game.prototype.stackOn = function (x, z) {
    const key = keyOf(x, z);
    if (!this.stacks[key]) this.stacks[key] = [];
    return this.stacks[key];
  };

  // The thing on top of a square, or null if it's bare
  Game.prototype.topOn = function (x, z) {
    const stack = this.stackOn(x, z);
    return stack.length > 0 ? stack[stack.length - 1] : null;
  };

  // The kinds in a square's stack, bottom to top
  Game.prototype.kindsOn = function (x, z) {
    return this.stackOn(x, z).map(function (thing) { return thing.kind; });
  };

  // True if something stands on the square
  Game.prototype.isTaken = function (x, z) {
    return this.stackOn(x, z).length > 0;
  };

  // True if a square can't take anything new by itself (a start, or a watcher's tree): taken, or the target
  Game.prototype.isTakenOrTarget = function (x, z) {
    return (x === this.target.x && z === this.target.z) || this.isTaken(x, z);
  };

  // Every thing standing on the landscape, bottom of each stack first
  Game.prototype.allThings = function () {
    const found = [];
    for (const key in this.stacks) found.push.apply(found, this.stacks[key]);
    return found;
  };

  // The shape of square x, z (flat or sloped)
  Game.prototype.shapeOf = function (x, z) {
    return this.terrain.shapes[x][z];
  };

  // The middle of a flat square's ground; null for a sloped square
  Game.prototype.squareGround = function (x, z) {
    const shape = this.shapeOf(x, z);
    if (!shape.flat) return null;
    return Geometry.tileTop(x, z, shape.height);
  };

  // What can be done on a square, for the phone's buttons and the right-click menu:
  //   robot: the free robot standing on it (pointing at its ground, a rock under it or the robot itself all count), or null
  //   canMake: true if something could be made there (a flat square with bare ground or a rock on top)
  // Whether the player can see it, and has the energy, is checked when they act.
  Game.prototype.choicesOn = function (x, z) {
    // No square (the sky, or the landscape's edge walls): nothing to do
    if (!x || !z) return { robot: null, canMake: false };

    // A robot can only ever be the top thing (nothing stacks on robots); the player's own body doesn't count
    const top = this.topOn(x, z);
    const robot = top && top.kind === "robot" && !top.owned ? top : null;

    // Things can be made on a flat square's bare ground or on a rock
    const flat = this.shapeOf(x, z).flat;
    const canMake = flat && Scenery.canStackOn(top ? top.kind : null);
    return { robot: robot, canMake: canMake };
  };

  // Where the next thing on a square would stand (the ground, or the top of the rocks on it); null on a slope
  Game.prototype.standingPoint = function (x, z) {
    const ground = this.squareGround(x, z);
    if (ground === null) return null;
    return vec(ground.x, ground.y + Scenery.stackHeight(this.kindsOn(x, z)), ground.z);
  };

  // Puts a new thing on top of a square's stack and returns it; facing (radians) is random if not given
  Game.prototype.addThing = function (kind, x, z, facing) {
    const foot = this.standingPoint(x, z);
    if (foot === null) throw new Error("Tile " + x + "," + z + " is not flat");
    const thing = {
      id: this.nextId++,
      kind: kind,
      x: x,
      z: z,
      foot: foot,
      facing: facing === undefined ? this.turner() * Math.PI * 2 : facing,
      owned: false,
      pointsLeft: null,
      absorbed: false,
    };
    this.stackOn(x, z).push(thing);
    this.emit("add", { thing: thing });
    return thing;
  };

  // Takes a thing out of its square's stack
  Game.prototype.takeOffStack = function (thing) {
    const stack = this.stackOn(thing.x, thing.z);
    const index = stack.indexOf(thing);
    if (index !== -1) stack.splice(index, 1);
  };

  // Turns a thing on the spot to face a point (only round the upright, so it stays standing)
  function faceToward(thing, point) {
    const dx = point.x - thing.foot.x;
    const dz = point.z - thing.foot.z;
    if (Math.sqrt(dx * dx + dz * dz) < 0.01) return;
    thing.facing = Guardian.facingToward(dx, dz);
  }

  // Where a robot's eyes are
  function eyeOf(robot) {
    return vec(robot.foot.x, robot.foot.y + Geometry.EYE_HEIGHT, robot.foot.z);
  }
  Game.eyeOf = eyeOf;

  // Where the tip of a watcher's lens is (he looks out from there)
  function lensTip(watcherThing) {
    const look = Guardian.lookDirection(watcherThing.facing);
    return vec(watcherThing.foot.x + look.x * Geometry.LENS_TIP, watcherThing.foot.y + Geometry.LENS_HEIGHT, watcherThing.foot.z + look.z * Geometry.LENS_TIP);
  }
  Game.lensTip = lensTip;

  // ---------------------------------------------------------------------------
  // Sight
  // ---------------------------------------------------------------------------

  // What may be in the way of the player's sight on each square, as a function (x, z): everything but their own body
  Game.prototype.thingsInPlayersWay = function () {
    const body = this.player.body;
    const self = this;
    return function (x, z) {
      const stack = self.stacks[keyOf(x, z)];
      if (!stack || stack.length === 0) return null;
      return body && body.x === x && body.z === z ? stack.filter(function (t) { return t !== body; }) : stack;
    };
  };

  // True if the player's eyes have a clear line to a point (options: allowedTile, allowedThing)
  Game.prototype.playerCanSee = function (point, options) {
    return Geometry.canSee(this.terrain, this.thingsInPlayersWay(), this.player.eye, point, options);
  };

  // True if the player can see any part of a robot: from its feet to the top of its head, on either side of its middle
  Game.prototype.playerSeesRobot = function (robot) {
    const height = Geometry.HEIGHTS.robot;
    for (const up of [height - AIM_ABOVE_SURFACE, height * 0.75, height / 2, height / 4, AIM_ABOVE_SURFACE]) {
      for (const aside of ROBOT_SIDES) {
        const spot = vec(robot.foot.x + aside.x, robot.foot.y + up, robot.foot.z + aside.z);
        if (this.playerCanSee(spot, { allowedThing: robot })) return true;
      }
    }
    return false;
  };

  // True if the player can see any bit of a flat square's ground, past whatever stands on it or in front.
  // Stricter than playerCanSee: the first thing the line meets must be that ground itself, not a hillside near it.
  Game.prototype.playerSeesGroundOf = function (x, z) {
    const ground = this.squareGround(x, z);
    const eye = this.player.eye;

    // A slope has no ground to stand on; from level with it or below, flat ground can't be seen at all
    if (ground === null || eye.y <= ground.y) return false;

    // Try spots spread over the square until one is in sight
    const thingsOn = this.thingsInPlayersWay();
    for (const offsetX of GROUND_SPOTS) {
      for (const offsetZ of GROUND_SPOTS) {
        const spot = vec(ground.x + offsetX, ground.y - AIM_UNDER_GROUND, ground.z + offsetZ);
        const hit = Geometry.firstHit(this.terrain, eye, spot, thingsOn, false);
        if (hit !== null && !hit.thing && hit.tileX === x && hit.tileZ === z) return true;
      }
    }
    return false;
  };

  // True if a robot's eyes on this tile could see a point, with nothing ignored (used to pick the start square)
  Game.prototype.canSeeFrom = function (from, point) {
    const self = this;
    function thingsOn(x, z) {
      return self.stacks[keyOf(x, z)] || null;
    }
    return Geometry.canSee(this.terrain, thingsOn, from, point, {});
  };

  // True if a watcher can see a point: inside his cone, with a clear line past the whole-square boxes.
  // ignoreKey = a square whose own things the line passes through (the square being looked at)
  Game.prototype.watcherSeesPoint = function (watcher, from, point, ignoreKey) {
    if (!Guardian.inView(watcher.thing.facing, point.x - from.x, point.z - from.z)) return false;
    const self = this;
    function thingsOn(x, z) {
      const key = keyOf(x, z);
      if (key === ignoreKey) return null;
      const stack = self.stacks[key];
      if (!stack || stack.length === 0) return null;
      return stack.filter(function (thing) { return Guardian.blocksSight(thing.kind); });
    }
    return Geometry.canSee(this.terrain, thingsOn, from, point, { watcher: true });
  };

  // True if a watcher can see the middle of a flat square's ground (looking past whatever stands on it)
  Game.prototype.watcherSeesGround = function (watcher, from, x, z, seenGround) {
    const key = keyOf(x, z);
    if (seenGround[key] !== undefined) return seenGround[key];
    const ground = this.squareGround(x, z);
    let seen = false;
    if (ground !== null) {
      seen = this.watcherSeesPoint(watcher, from, vec(ground.x, ground.y + AIM_ABOVE_SURFACE, ground.z), key);
    }
    seenGround[key] = seen;
    return seen;
  };

  // True if a watcher can see a thing itself: its foot, its middle or its head. He needn't see the ground under it.
  Game.prototype.watcherSeesThing = function (watcher, from, thing) {
    const height = Geometry.HEIGHTS[thing.kind];
    const key = keyOf(thing.x, thing.z);
    for (const up of [AIM_ABOVE_SURFACE, height / 2, height - AIM_ABOVE_SURFACE]) {
      const spot = vec(thing.foot.x, thing.foot.y + up, thing.foot.z);
      if (this.watcherSeesPoint(watcher, from, spot, key)) return true;
    }
    return false;
  };

  // The place in a square's stack (0 = the bottom) of the lowest thing a watcher can see, or null if he sees none.
  // Everything from there up is his to drain; what's below it is out of his sight and safe.
  Game.prototype.lowestSeenIn = function (watcher, from, stack) {
    for (let place = 0; place < stack.length; place++) {
      if (this.watcherSeesThing(watcher, from, stack[place])) return place;
    }
    return null;
  };

  // ---------------------------------------------------------------------------
  // The player
  // ---------------------------------------------------------------------------

  // Puts the player into a robot, looking at a point; the old body becomes a plain robot again
  Game.prototype.enterBody = function (robot, lookAt) {
    const oldBody = this.player.body;
    if (oldBody) oldBody.owned = false;
    faceToward(robot, lookAt);
    robot.owned = true;
    this.player.body = robot;
    this.player.eye = eyeOf(robot);
    this.emit("body", { body: robot, oldBody: oldBody, lookAt: lookAt });
  };

  // Sets the player's energy and tells the screen
  Game.prototype.setEnergy = function (energy) {
    this.player.energy = energy;
    this.emit("energy", { energy: energy });
  };

  // True if, standing on the tile, a robot could see the ground of enough free flat squares higher up
  Game.prototype.canSeeHigherGround = function (tile) {
    const top = Geometry.tileTop(tile.x, tile.z, tile.height);
    const eye = vec(top.x, top.y + Geometry.EYE_HEIGHT, top.z);
    let seen = 0;
    for (const other of this.flatTiles) {
      if (other.height > tile.height && !this.isTaken(other.x, other.z)) {
        const ground = Geometry.tileTop(other.x, other.z, other.height);
        if (this.canSeeFrom(eye, vec(ground.x, ground.y + AIM_ABOVE_SURFACE, ground.z))) seen += 1;
      }
      if (seen >= START_MUST_SEE) return true;
    }
    return false;
  };

  // Picks the player's square: the lowest free one, away from the edge, that can see several higher squares' ground.
  // On terraced landscapes no square may see higher ground (each terrace hides the one above), so then the lowest
  // free one away from the edge (v14), and only if there's none of those, the lowest free one anywhere.
  Game.prototype.chooseStartTile = function () {
    let lowestFree = null;
    let lowestAwayFromEdge = null;
    for (const tile of Scenery.lowestFirst(this.flatTiles)) {
      if (!this.isTakenOrTarget(tile.x, tile.z)) {
        if (lowestFree === null) lowestFree = tile;
        const awayFromEdge = !Scenery.isNearEdge(tile, this.terrain.tileCount, START_EDGE_MARGIN);
        if (awayFromEdge && lowestAwayFromEdge === null) lowestAwayFromEdge = tile;
        if (awayFromEdge && this.canSeeHigherGround(tile)) return tile;
      }
    }
    return lowestAwayFromEdge || lowestFree;
  };

  // ---------------------------------------------------------------------------
  // Draining (absorbing a square's stack, one point at a time)
  // ---------------------------------------------------------------------------

  // Takes one point off the top of a square's stack: robot -> rock -> tree -> gone. Watchers lose one point
  // at a time and go with the last. Never takes from the robot the player is in. True if a point was taken.
  Game.prototype.drainTop = function (x, z) {
    const top = this.topOn(x, z);
    if (top === null || top.owned) return false;

    // A watcher: one of his points goes; he stays until the last one
    if (Guardian.isWatcher(top.kind)) {
      top.pointsLeft = (top.pointsLeft === null ? Energy.valueOf(top.kind) : top.pointsLeft) - 1;
      if (top.pointsLeft > 0) return true;
    }

    // The old one goes: the last of a thing fades out; anything else is swapped for the next kind down
    const becomes = Scenery.drainedKind(top.kind);
    this.takeOffStack(top);
    top.absorbed = true;
    this.emit("remove", { thing: top, fade: becomes === null });
    if (becomes !== null) this.addThing(becomes, x, z, top.facing);

    // A watcher gone: crossed off at the top of the screen. The last one, with the player already on the top square: that wins
    if (Guardian.isWatcher(top.kind)) {
      this.tellWatchers();
      this.winIfDone();
    }
    return true;
  };

  // Stops whatever the player is absorbing
  Game.prototype.stopAbsorb = function () {
    this.player.drain = null;
  };

  // Moves the player's absorbing on: a point lands each time its wait is over
  Game.prototype.updateAbsorbing = function () {
    const drain = this.player.drain;
    if (!drain || this.time < drain.until) return;

    // Take the point; nothing taken, or nothing left, ends it
    const taken = this.drainTop(drain.x, drain.z);
    if (taken) this.setEnergy(Energy.afterDrainingOnePoint(this.player.energy));
    if (!taken || !this.isTaken(drain.x, drain.z)) {
      this.player.drain = null;
      return;
    }

    // More to come: the next suck starts straight away
    this.emit("sound", { name: "suck" });
    drain.until += ABSORB_SECONDS;
  };

  // ---------------------------------------------------------------------------
  // Actions (each returns { ok, reason })
  // ---------------------------------------------------------------------------

  // A refusal, with why
  function no(reason) {
    return { ok: false, reason: reason };
  }

  // The answer for something that worked
  const YES = { ok: true, reason: null };

  // Refuses any action while absorbed or paused, or before a level is built; null if actions are allowed
  Game.prototype.refusal = function () {
    if (!this.terrain) return no("Wait for the level");
    if (this.player.dead) return no("You have been absorbed");
    if (this.paused) return no("The game is paused");
    return null;
  };

  // True if a clicked point lies on the top of the given flat square (with a little slack at the edges)
  Game.prototype.isOnTileTop = function (point, x, z) {
    const top = Geometry.tileTop(x, z, this.shapeOf(x, z).height);
    const reach = Geometry.TILE_SIZE / 2 + POINT_SLACK;
    return Math.abs(point.x - top.x) <= reach && Math.abs(point.z - top.z) <= reach && Math.abs(point.y - top.y) <= POINT_SLACK;
  };

  // Why the player can't absorb by pointing at a square's ground at this point, or null if they can
  Game.prototype.refusalForGround = function (x, z, point) {
    // It must be a flat square, and the clicked point really on it
    if (!x || !z || this.standingPoint(x, z) === null) return no("Point at a flat square");
    if (!point || !this.isOnTileTop(point, x, z)) return no("Point at a flat square");

    // The player must be able to see that spot
    const spot = vec(point.x, point.y + AIM_ABOVE_SURFACE, point.z);
    if (!this.playerCanSee(spot, { allowedTile: { x: x, z: z } })) return no("You can't see that square");
    return null;
  };

  // Starts absorbing the stack on a square. target = { tileX, tileZ } (the ground was pointed at) or { thing }
  // (something standing there was); point = exactly where on the ground (not needed for a thing).
  // Pointing at a thing works as long as the player can see some of the ground of its square.
  Game.prototype.absorb = function (target, point) {
    const refused = this.refusal();
    if (refused) return refused;

    // The square: the one pointed at, or the one the thing stands on
    const thing = target.thing || null;
    const x = thing ? thing.x : target.tileX;
    const z = thing ? thing.z : target.tileZ;

    // Its ground must be in sight
    if (thing) {
      if (!this.playerSeesGroundOf(x, z)) return no("You can't see the ground it stands on");
    } else {
      const refusedGround = this.refusalForGround(x, z, point);
      if (refusedGround) return refusedGround;
    }

    // There must be something on it, and not the player
    const top = this.topOn(x, z);
    if (top === null) return no("Nothing on that square");
    if (top.owned) return no("That's you");

    // Start draining: the suck starts now, the first point lands when it ends
    this.player.drain = { x: x, z: z, until: this.time + ABSORB_SECONDS };
    this.emit("sound", { name: "suck" });
    return YES;
  };

  // Makes a thing of this kind where the player pointed. target = { tileX, tileZ } or { thing }
  Game.prototype.make = function (kind, target) {
    const refused = this.refusal();
    if (refused) return refused;

    // Only kinds the player can make (never a watcher)
    if (!Energy.canMake(kind)) return no("Can't make that");

    // It must be a square, or something standing on one; only on flat squares
    const x = target.thing ? target.thing.x : target.tileX;
    const z = target.thing ? target.thing.z : target.tileZ;
    if (!x || !z) return no("Point at a square");
    const point = this.standingPoint(x, z);
    if (point === null) return no("Only on flat squares");

    // Only on bare ground or a rock (this also keeps it off every robot, the player's own too)
    const top = this.topOn(x, z);
    if (!Scenery.canStackOn(top ? top.kind : null)) return no("Can't stack on a tree or robot");

    // The player must be able to see the top it would stand on, or some of the square's ground: a pile of rocks
    // taller than their eyes hides its own top, but they can still build on it (Steve, 2026-12-18)
    const seesTop = this.playerCanSee(vec(point.x, point.y + AIM_ABOVE_SURFACE, point.z), {});
    if (!seesTop && !this.playerSeesGroundOf(x, z)) return no("You can't see that square");
    if (!Energy.canAfford(this.player.energy, kind)) return no("Not enough energy");

    // Pay for it and make it; a new robot turns to face its maker
    this.setEnergy(Energy.afterMaking(this.player.energy, kind));
    const made = this.addThing(kind, x, z);
    if (kind === "robot") faceToward(made, this.player.eye);
    this.emit("made", { thing: made });
    this.emit("sound", { name: "blow" });
    return YES;
  };

  // Moves the player into a robot they can see. pointedAt = true when the reticle is on the robot itself: then it's
  // in sight for certain, however high its pile of rocks; otherwise some part of it, or of its square's ground,
  // must be in sight (a robot they could build there, they can move into).
  Game.prototype.transfer = function (robot, pointedAt) {
    const refused = this.refusal();
    if (refused) return refused;

    // It must be a free robot the player can see
    if (!robot || robot.absorbed || robot.kind !== "robot") return no("You can only move into a robot");
    if (robot.owned) return no("You're already in that robot");
    const inSight = pointedAt || this.playerSeesRobot(robot) || this.playerSeesGroundOf(robot.x, robot.z);
    if (!inSight) return no("You can't see it from here");

    // Move in, looking back at the body left behind
    const oldBody = this.player.body;
    const lookBackAt = oldBody ? eyeOf(oldBody) : this.middle;
    this.stopAbsorb();
    this.enterBody(robot, lookBackAt);
    this.emit("sound", { name: "beam" });

    // A robot on the target square: the player has reached the top, which wins once every watcher is absorbed
    if (this.isOnTarget()) {
      const left = this.watchersLeft();
      if (left > 0) this.emit("message", { text: "Absorb every watcher to win: " + left + " left" });
      this.winIfDone();
    }
    return YES;
  };

  // ---------------------------------------------------------------------------
  // Winning and losing
  // ---------------------------------------------------------------------------

  // True if the player's robot stands on the top square
  Game.prototype.isOnTarget = function () {
    const body = this.player.body;
    return !!body && body.x === this.target.x && body.z === this.target.z;
  };

  // How many watchers (the Guardian and the guards) are still there
  Game.prototype.watchersLeft = function () {
    return this.watchers.filter(function (watcher) { return !isGone(watcher); }).length;
  };

  // Tells the screen how many watchers the level has, and how many are still there
  Game.prototype.tellWatchers = function () {
    this.emit("watchers", { left: this.watchersLeft(), total: this.watchers.length });
  };

  // Wins the level if the player is on the top square and every watcher has been absorbed (Steve, 2026-12-18:
  // "you have to absorb all guards and guardians"); only once per level
  Game.prototype.winIfDone = function () {
    if (this.wonLevel || this.player.dead) return;
    if (!this.isOnTarget() || this.watchersLeft() > 0) return;
    this.wonLevel = true;
    this.win();
  };

  // The player reached the target: fireworks and a quick power-up tune, then the next level (or the end of the game after the last)
  Game.prototype.win = function () {
    this.emit("win", { at: this.target.top, middle: this.middle, radius: this.horizonRadius });
    this.emit("sound", { name: "fireworks" });
    this.emit("sound", { name: "win" });
    const nextLevel = Levels.nextAfter(this.number);
    if (nextLevel === null) {
      this.emit("finished", {});
      return;
    }
    this.changeLevelAfter(WIN_PAUSE, nextLevel);
  };

  // A watcher has absorbed the player: out until the level starts again; their robot is left as a plain robot
  Game.prototype.absorbPlayer = function () {
    this.stopAbsorb();
    this.player.dead = true;
    this.setWatched(false);
    if (this.player.body) this.player.body.owned = false;
    this.emit("dead", {});
    this.changeLevelAfter(LOSE_PAUSE, this.number);
  };

  // After a wait (real time), starts a level, unless another change is already on its way
  Game.prototype.changeLevelAfter = function (seconds, number) {
    if (this.pending) return;
    this.pending = { at: this.realTime + seconds, number: number };
  };

  // Starts a level from the level picker, if the player has reached it
  Game.prototype.pickLevel = function (number) {
    if (!Progress.canPick(this.best, number)) return false;
    this.startLevel(number);
    return true;
  };

  // ---------------------------------------------------------------------------
  // Pausing
  // ---------------------------------------------------------------------------

  // Pauses or carries on; while paused nothing moves and the game clock stands still
  Game.prototype.setPaused = function (paused) {
    if (paused === this.paused) return;
    this.paused = paused;
    if (paused) this.stopAbsorb();
    this.emit("paused", { paused: paused });
  };

  // ---------------------------------------------------------------------------
  // The watchers
  // ---------------------------------------------------------------------------

  // True once a watcher has been absorbed
  function isGone(watcher) {
    return watcher.thing.absorbed;
  }

  // Sets whether the player is watched, telling the screen when it changes
  Game.prototype.setWatched = function (watched) {
    const player = this.player;
    if (player.watched === watched) return;
    player.watched = watched;
    this.emit("watched", { watched: watched });
  };

  // Records whether one watcher sees the player now, and updates the warning from every watcher
  Game.prototype.setSeenPlayer = function (watcher, seen) {
    watcher.seesPlayer = seen && !this.player.dead;
    const anyoneSees = this.watchers.some(function (w) { return w.seesPlayer; });
    this.setWatched(anyoneSees);
  };

  // Marks every bit of landscape this watcher can see, and unmarks the rest
  Game.prototype.updateHatching = function (watcher, from, seenGround) {
    let changed = false;
    for (const surface of this.surfaces) {
      const seen = surface.flat
        ? this.watcherSeesGround(watcher, from, surface.x, surface.z, seenGround)
        : this.watcherSeesPoint(watcher, from, surface.point, null);
      const was = surface.seenBy.has(watcher.id);
      if (seen && !was) { surface.seenBy.add(watcher.id); changed = true; }
      if (!seen && was) { surface.seenBy.delete(watcher.id); changed = true; }
    }
    if (changed) this.emit("hatch", {});
  };

  // Unmarks everything a watcher saw (once he's gone)
  Game.prototype.clearHatching = function (watcher) {
    for (const surface of this.surfaces) surface.seenBy.delete(watcher.id);
    this.emit("hatch", {});
  };

  // One watcher looks round once: marks what he sees, marks whether he sees the player,
  // and lists the things worth draining (nearest first)
  Game.prototype.look = function (watcher) {
    const from = lensTip(watcher.thing);
    const seenGround = {};
    const seen = { things: [], player: false };

    // For each square with something on it (not a watcher, or just a tree, which nobody drains)
    for (const key in this.stacks) {
      const stack = this.stacks[key];
      if (stack.length === 0) continue;
      const top = stack[stack.length - 1];
      const justATree = stack.length === 1 && top.kind === "tree";
      if (Guardian.isWatcher(top.kind) || justATree) continue;

      // How far down the stack he can see; nothing of it in sight: leave it
      const lowestSeen = this.lowestSeenIn(watcher, from, stack);
      if (lowestSeen === null) continue;

      // The player on top is seen; anything else is drained down to one tree, as far down as he sees
      if (top.owned) {
        if (!this.player.dead) seen.player = true;
      } else if (Guardian.wantsStack(this.kindsOn(top.x, top.z), lowestSeen)) {
        const distance = Geometry.length(Geometry.sub(top.foot, from));
        seen.things.push({ x: top.x, z: top.z, thing: top, distance: distance });
      }
    }

    // Nearest things first
    seen.things.sort(function (a, b) { return a.distance - b.distance; });

    // The warning, and the hatching
    this.setSeenPlayer(watcher, seen.player);
    this.updateHatching(watcher, from, seenGround);
    return seen;
  };

  // Takes a point from the player for a watcher; it becomes a tree. With nothing left, they are absorbed.
  Game.prototype.watcherDrainsPlayer = function () {
    if (this.player.dead) return;
    const result = Guardian.drainPlayer(this.player.energy);
    this.setEnergy(result.energy);
    if (result.taken) this.plantTreeSomewhere();
    if (result.absorbed) this.absorbPlayer();
  };

  // Puts a new tree on a random empty flat square (never the target); false if there's no room left
  Game.prototype.plantTreeSomewhere = function () {
    const self = this;
    const empty = this.flatTiles.filter(function (tile) { return !self.isTakenOrTarget(tile.x, tile.z); });
    const tile = Guardian.pickOne(empty, this.random);
    if (tile === null) return false;
    this.addThing("tree", tile.x, tile.z);
    return true;
  };

  // A watcher finishes a drain round: only what he still sees loses a point
  Game.prototype.finishDrainRound = function (watcher) {
    const still = this.look(watcher);
    if (watcher.seen.player && still.player) this.watcherDrainsPlayer();
    const nearest = watcher.seen.things[0];
    if (!nearest) return;
    const stillSeen = still.things.some(function (other) { return other.thing === nearest.thing; });
    if (stillSeen && this.topOn(nearest.x, nearest.z) === nearest.thing && this.drainTop(nearest.x, nearest.z)) {
      this.plantTreeSomewhere();
    }
  };

  // One watcher's go this frame: look, drain, turn, or wait, on the game clock
  Game.prototype.updateWatcher = function (watcher) {
    // Gone: his hatching goes, and he no longer sees the player
    if (isGone(watcher)) {
      if (!watcher.stopped) {
        watcher.stopped = true;
        this.clearHatching(watcher);
        this.setSeenPlayer(watcher, false);
      }
      return;
    }

    // Turning: swing round smoothly until the turn is done
    if (watcher.phase === "turn") {
      const progress = Math.min(1, (this.time - watcher.turnStart) / TURN_TIME);
      watcher.thing.facing = watcher.turnFrom + (watcher.turnTo - watcher.turnFrom) * Math.sin(progress * Math.PI / 2);
    }

    // Still waiting for this step to end
    if (this.time < watcher.until) return;

    // A step has ended
    if (watcher.phase === "drain") this.finishDrainRound(watcher);
    if (watcher.phase === "turn") {
      watcher.thing.facing = watcher.turnTo;
      watcher.lastTurn = this.time;
    }
    if (isGone(watcher)) return;

    // Look round, then drain what he sees, turn, or wait a moment
    const seen = this.look(watcher);
    const hasWork = seen.things.length > 0 || seen.player;
    if (hasWork) {
      if (seen.things.length > 0) this.emit("sound", { name: "guardiansuck" });
      watcher.phase = "drain";
      watcher.seen = seen;
      watcher.until = this.time + Guardian.DRAIN_SECONDS;
    } else if (Guardian.shouldTurn(this.time - watcher.lastTurn, hasWork, this.level.turnSeconds)) {
      this.emit("sound", { name: "grind" });
      watcher.phase = "turn";
      watcher.turnFrom = watcher.thing.facing;
      watcher.turnTo = Guardian.turned(watcher.thing.facing, watcher.turnDirection);
      watcher.turnStart = this.time;
      watcher.until = this.time + TURN_TIME;
    } else {
      watcher.phase = "wait";
      watcher.until = this.time + LOOK_AGAIN_SECONDS;
    }
  };

  // ---------------------------------------------------------------------------
  // Levels
  // ---------------------------------------------------------------------------

  // Every bit of landscape that can be hatched: each flat square, and each sloped triangle (aimed at its middle)
  Game.prototype.collectSurfaces = function () {
    const surfaces = [];
    const count = this.terrain.tileCount;
    for (let x = 1; x <= count; x++) {
      for (let z = 1; z <= count; z++) {
        const shape = this.shapeOf(x, z);
        if (shape.flat) {
          surfaces.push({ flat: true, x: x, z: z, index: 0, point: null, seenBy: new Set() });
          continue;
        }
        this.terrain.triangles[x][z].forEach(function (triangle, index) {
          // The triangle's middle, lifted a little off it along the way it faces (always upwards)
          const a = triangle[0], b = triangle[1], c = triangle[2];
          const middle = vec((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3);
          const e1 = Geometry.sub(b, a), e2 = Geometry.sub(c, a);
          let n = vec(e1.y * e2.z - e1.z * e2.y, e1.z * e2.x - e1.x * e2.z, e1.x * e2.y - e1.y * e2.x);
          const len = Geometry.length(n);
          n = vec(n.x / len, n.y / len, n.z / len);
          if (n.y < 0) n = vec(-n.x, -n.y, -n.z);
          const point = vec(middle.x + n.x * AIM_ABOVE_SURFACE, middle.y + n.y * AIM_ABOVE_SURFACE, middle.z + n.z * AIM_ABOVE_SURFACE);
          surfaces.push({ flat: false, x: x, z: z, index: index, point: point, seenBy: new Set() });
        });
      }
    }
    this.surfaces = surfaces;
  };

  // Builds a level and starts play on it
  Game.prototype.startLevel = function (number) {
    const level = Levels.get(number);
    const size = Geometry.LANDSCAPE_SIZE;
    this.number = number;
    this.level = level;
    this.pending = null;

    // Nobody is watched as a level begins. Told to the screen before the pause ends: it used to keep the last go's
    // warning and buzz when a level was started again while a watcher saw you (Steve, 2027-01-02)
    if (this.player) this.setWatched(false);
    this.setPaused(false);

    // The landscape: heights on the tile corners (one more corner than tiles along each side)
    const cornerHeights = Landscape.forLevel(size + 1, level.maxHeight, level.seed, level.shape);
    this.terrain = Geometry.makeTerrain(cornerHeights, size);
    this.flatTiles = Landscape.flatTiles(cornerHeights, size, 0, 0);
    this.stacks = {};
    this.collectSurfaces();
    this.watchers = [];

    // The top square, where the target and the Guardian go; the middle, to look at; the fireworks' ring
    const top = Landscape.findTopTile(cornerHeights, size);
    this.target = { x: top.x, z: top.z, height: top.height, top: Geometry.tileTop(top.x, top.z, top.height) };
    const middleCorner = Math.floor(size / 2) + 1;
    this.middle = Geometry.cornerPoint(cornerHeights, middleCorner, middleCorner);
    this.horizonRadius = size * Geometry.TILE_SIZE * HORIZON_DISTANCE;

    // A fresh player, not yet in a body, and not yet won
    this.wonLevel = false;
    this.player = { energy: Energy.START, dead: false, watched: false, body: null, eye: null, drain: null };

    // The screen clears away the last level and draws this landscape
    this.emit("levelStart", { number: number });

    // The guards' squares: high, spread out, away from the Guardian
    const candidates = Landscape.flatTiles(cornerHeights, size, top.x, top.z);
    const guardSquares = Levels.spreadGuardSquares(candidates, size, top.x, top.z, level.guards, top.height);

    // Trees on a share of the other flat squares, the same way every time for this level
    const freeTiles = candidates.filter(function (tile) {
      return !guardSquares.some(function (square) { return square.x === tile.x && square.z === tile.z; });
    });
    const startingScenery = Scenery.place(freeTiles, { tree: level.trees }, Landscape.makeRandom(level.seed + 1));

    // The Guardian on the top square; the guards on their hilltops
    startingScenery.push({ kind: "guardian", x: top.x, z: top.z });
    for (const square of guardSquares) startingScenery.push({ kind: "guard", x: square.x, z: square.z });
    for (const thing of startingScenery) this.addThing(thing.kind, thing.x, thing.z);

    // The player's robot on their start square, looking at the middle
    this.setEnergy(Energy.START);
    const startTile = this.chooseStartTile();
    const body = this.addThing("robot", startTile.x, startTile.z);
    this.enterBody(body, this.middle);
    this.startTile = startTile;

    // The watchers, the Guardian first: each turns his own way; their first turns are spread over the level's turn time;
    // they all start facing away from the player
    const watcherThings = [this.topOn(top.x, top.z)].concat(guardSquares.map(function (square) {
      return this.topOn(square.x, square.z);
    }, this));
    watcherThings.forEach(function (thing, index) {
      const headStart = level.turnSeconds * index / watcherThings.length;
      thing.facing = Guardian.facingAwayFrom(body.foot.x - thing.foot.x, body.foot.z - thing.foot.z);
      this.watchers.push({
        id: index + 1,
        thing: thing,
        turnDirection: Guardian.turnDirection(this.random()),
        lastTurn: this.time - headStart,
        phase: "wait",
        until: this.time,
        seen: null,
        seesPlayer: false,
        stopped: false,
      });
    }, this);

    // How many there are, for the counter at the top of the screen
    this.tellWatchers();

    // The player has now got to this level: keep it
    this.best = Progress.afterReaching(this.best, number);
    if (this.storage) this.storage.setItem(SAVE_KEY, String(this.best));

    // Tell the screen which level this is
    this.emit("level", { number: number, title: Levels.title(number) });
  };

  // Moves the game on by this many seconds: level changes, then (unless paused) absorbing and the watchers
  Game.prototype.update = function (seconds) {
    this.realTime += seconds;

    // A level change that's due
    if (this.pending && this.realTime >= this.pending.at) {
      this.startLevel(this.pending.number);
      return;
    }

    // Paused: nothing moves
    if (this.paused || !this.terrain) return;
    this.time += seconds;
    this.updateAbsorbing();

    // On the tutorial the Guardian is asleep: he never looks, turns or drains
    if (this.level.tutorial) return;
    for (const watcher of this.watchers) this.updateWatcher(watcher);
  };

  if (isNode) module.exports = Game;
  else root.Game = Game;
})(this);
