// film-page: runs inside the game's page (put there by tools/film-kit.js before the game's own scripts). Two jobs:
//   1. A pretend clock: the game only moves on when Film.tick is called, so every video frame is exactly 1/30 of a
//      second however long the picture takes to save, and the same scene plays the same way every time.
//   2. A pretend player: it aims, holds ABSORB and taps the build buttons as a person would, following the winning
//      routes in tests/fixtures/level-routes.json. It uses the real buttons and the real rules, watchers and all.
(function () {
  "use strict";

  // ---------------------------------------------------------------------------
  // The pretend clock
  // ---------------------------------------------------------------------------

  let clock = 1000;
  let frames = [];
  let timers = [];
  let nextTimer = 1;

  // The game asks these for the time and for its next turn
  performance.now = function () { return clock; };
  window.requestAnimationFrame = function (callback) { frames.push(callback); return frames.length; };
  window.setTimeout = function (callback, wait) {
    const id = nextTimer;
    nextTimer += 1;
    timers.push({ id: id, at: clock + (wait || 0), callback: callback });
    return id;
  };
  window.clearTimeout = function (id) { timers = timers.filter(function (timer) { return timer.id !== id; }); };

  // The same "random" numbers every time, so a scene can be played again exactly
  let seed = 20261226;
  Math.random = function () {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // The computer's real mouse passing over the window would turn the phone controls off: ignore it
  window.addEventListener("pointermove", function (event) { if (event.isTrusted && event.pointerType === "mouse") event.stopImmediatePropagation(); }, true);
  window.addEventListener("mousemove", function (event) { if (event.isTrusted) event.stopImmediatePropagation(); }, true);

  // ---------------------------------------------------------------------------
  // The film
  // ---------------------------------------------------------------------------

  const Film = { seconds: 0, sounds: [], marks: [], script: null, finished: false };
  window.Film = Film;

  // Moves the page's own fades and pulses on by the same step as the game
  function moveAnimations(milliseconds) {
    for (const animation of document.getAnimations()) {
      const end = animation.effect.getComputedTiming().endTime;
      const next = (Number(animation.currentTime) || 0) + milliseconds;
      animation.pause();
      if (next >= end) animation.finish();
      else animation.currentTime = next;
    }
  }

  // One video frame: timers that are due, the pretend player's next move, then the game's own frame
  Film.tick = function (milliseconds) {
    clock += milliseconds;
    Film.seconds += milliseconds / 1000;
    const due = timers.filter(function (timer) { return timer.at <= clock; });
    timers = timers.filter(function (timer) { return timer.at > clock; });
    for (const timer of due) timer.callback();
    if (Film.script && Film.script.next().done) {
      Film.script = null;
      Film.finished = true;
    }
    const waiting = frames;
    frames = [];
    for (const callback of waiting) callback(clock);
    moveAnimations(milliseconds);
  };

  // Many frames with no pictures, to get to a later part of a scene
  Film.skip = function (count, milliseconds) {
    for (let i = 0; i < count; i++) Film.tick(milliseconds);
  };

  // Notes a moment by name, so pictures and clips can be taken from it
  function mark(name) {
    Film.marks.push({ name: name, at: Film.seconds });
  }

  // Keeps a list of the sounds instead of playing them; film-kit mixes them into the video afterwards
  Film.catchSounds = function () {
    let buzzing = false;
    let pitch = 1;
    Sound.play = function (name) { Film.sounds.push({ at: Film.seconds, name: name }); };
    Sound.setBuzzPitch = function (wanted) {
      if (wanted === pitch) return;
      pitch = wanted;
      if (buzzing) Film.sounds.push({ at: Film.seconds, buzz: true, pitch: pitch });
    };
    Sound.setBuzz = function (on) {
      if (on === buzzing) return;
      buzzing = on;
      Film.sounds.push({ at: Film.seconds, buzz: on, pitch: pitch });
    };
  };

  // ---------------------------------------------------------------------------
  // The pretend player: each step is a generator, one yield a frame
  // ---------------------------------------------------------------------------

  function* wait(seconds) {
    const end = Film.seconds + seconds;
    while (Film.seconds < end) yield;
  }

  // Points the camera a way straight away, to try an aim (the next frame puts it right)
  function tryLook(look) {
    Play.camera.rotation.set(look.tilt, look.yaw, 0);
    Play.camera.updateMatrixWorld();
  }

  // Which way to look so the cross is on this square or something standing on it; null if it can't be pointed at
  function aimFor(x, z) {
    const game = Play.game;
    const before = Play.looking();
    const points = [];

    // The things on it first (top one first), then spots over its ground
    for (const thing of (game.stacks[x + "," + z] || []).slice().reverse()) {
      points.push({ x: thing.foot.x, y: thing.foot.y + 2, z: thing.foot.z });
    }
    const ground = game.squareGround(x, z);
    for (const ox of [0, -2, 2, -3.4, 3.4]) {
      for (const oz of [0, -2, 2, -3.4, 3.4]) {
        if (ground) points.push({ x: ground.x + ox, y: ground.y, z: ground.z + oz });
      }
    }

    // The first one the middle of the screen really lands on
    let found = null;
    for (const point of points) {
      Play.lookAt(point);
      const look = Play.looking();
      tryLook(look);
      const hit = Play.hitAt(window.innerWidth / 2, window.innerHeight / 2);
      if (!hit) continue;
      const square = hit.thing ? { x: hit.thing.x, z: hit.thing.z } : { x: hit.tileX, z: hit.tileZ };
      if (square.x === x && square.z === z) { found = look; break; }
    }
    Play.look(before.yaw, before.tilt);
    tryLook(before);
    return found;
  }

  // The short way round from one angle to another
  function turnBetween(from, to) {
    let turn = (to - from) % (2 * Math.PI);
    if (turn > Math.PI) turn -= 2 * Math.PI;
    if (turn < -Math.PI) turn += 2 * Math.PI;
    return turn;
  }

  // Turns the view smoothly to face a way, slower for a longer turn
  function* turnTo(look, slowest) {
    const from = Play.looking();
    const across = turnBetween(from.yaw, look.yaw);
    const up = look.tilt - from.tilt;
    const angle = Math.hypot(across, up);
    const seconds = slowest || Math.min(1.3, Math.max(0.3, angle / 1.7));
    const start = Film.seconds;
    while (Film.seconds - start < seconds) {
      const share = (Film.seconds - start) / seconds;
      const eased = share * share * (3 - 2 * share);
      Play.look(from.yaw + across * eased, from.tilt + up * eased);
      yield;
    }
    Play.look(from.yaw + across, look.tilt);
    yield;
  }

  // A finger going down on, or up from, a button
  function finger(button, type) {
    button.setPointerCapture = function () {};
    button.dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: "touch", bubbles: true, cancelable: true }));
    button.classList.toggle("film-press", type === "pointerdown");
  }

  // Taps a build button
  function* tap(button) {
    finger(button, "pointerdown");
    yield* wait(0.18);
    finger(button, "pointerup");
    yield* wait(0.22);
  }

  // Holds ABSORB on a square until it's empty
  function* absorbSquare(x, z) {
    const look = aimFor(x, z);
    if (!look) return false;
    yield* turnTo(look);
    const button = document.getElementById("absorb-button");
    const most = Film.seconds + 9;
    mark("absorb");
    finger(button, "pointerdown");
    while (Play.game.isTaken(x, z) && Play.game.player.drain && Film.seconds < most) yield;
    finger(button, "pointerup");
    yield* wait(0.1);
    return !Play.game.isTaken(x, z);
  }

  // The squares worth absorbing now: something on them, their ground in sight; the least turning first, watchers always
  function squaresToAbsorb(skipped) {
    const game = Play.game;
    const now = Play.looking();
    const list = [];
    for (const key of Object.keys(game.stacks)) {
      const stack = game.stacks[key];
      if (stack.length === 0 || skipped.has(key)) continue;
      const top = stack[stack.length - 1];
      if (top.owned || !game.playerSeesGroundOf(top.x, top.z)) continue;
      const eye = game.player.eye;
      const yaw = Math.atan2(-(top.foot.x - eye.x), -(top.foot.z - eye.z));
      const isWatcher = top.kind === "guard" || top.kind === "guardian";
      list.push({ x: top.x, z: top.z, key: key, watcher: isWatcher, turn: Math.abs(turnBetween(now.yaw, yaw)), many: stack.length });
    }
    // A watcher first, then tall stacks (the old robot and its boulders), then the nearest to where we look
    list.sort(function (a, b) { return (b.watcher - a.watcher) || ((b.many > 1) - (a.many > 1)) || (a.turn - b.turn); });
    return list;
  }

  // Absorbs what's in sight until there's this much energy, and any watcher in sight whatever the energy
  function* harvest(wanted) {
    const skipped = new Set();
    while (!Play.game.player.dead) {
      const next = squaresToAbsorb(skipped)[0];
      if (!next || (Play.game.player.energy >= wanted && !next.watcher && next.many < 2)) return;
      if (next.watcher) mark("watcher");
      const gone = yield* absorbSquare(next.x, next.z);
      if (!gone) skipped.add(next.key);
    }
  }

  // Builds boulders and a robot on a square, then moves into it
  function* climbTo(x, z, rocks) {
    const game = Play.game;
    // A tree or a robot in the way goes first
    const top = game.topOn(x, z);
    if (top !== null && top.kind !== "rock") yield* absorbSquare(x, z);
    const look = aimFor(x, z);
    if (!look) return false;
    yield* turnTo(look);
    mark("build");

    // For each boulder, then the robot: keep the cross on the pile and tap its button
    for (const kind of Array(rocks).fill("rock").concat(["robot"])) {
      const before = game.kindsOn(x, z).length;
      yield* tap(document.querySelector('#build-bar .build[data-kind="' + kind + '"]'));
      if (game.kindsOn(x, z).length === before) return false;
      const again = aimFor(x, z);
      if (again) yield* turnTo(again, 0.2);
    }
    mark("built");
    yield* wait(0.5);
    yield* tap(document.getElementById("transfer-button"));
    if (game.player.body.x !== x || game.player.body.z !== z) return false;
    mark("moved");
    yield* wait(0.5);
    return true;
  }

  // Plays a level by its route: absorb enough for the next climb, climb, and at last the top square
  Film.playRoute = function* (route) {
    const game = Play.game;
    const moves = route.concat([{ x: game.target.x, z: game.target.z, rocks: 0 }]);
    mark("start");
    yield* wait(0.8);
    for (const move of moves) {
      // Enough for this climb with some over; if it can't be done yet, clear everything in sight and try again
      yield* harvest(move.rocks * 2 + 3 + 6);
      const climbed = yield* climbTo(move.x, move.z, move.rocks);
      if (climbed) continue;
      yield* harvest(1000);
      if (!(yield* climbTo(move.x, move.z, move.rocks))) { mark("stuck"); return; }
    }

    // On the top: any watcher still about, then the fireworks
    while (!game.wonLevel && squaresToAbsorb(new Set()).some(function (s) { return s.watcher; })) yield* harvest(0);
    mark(game.wonLevel ? "won" : "not-won");
    yield* wait(5);
  };

  // Looks slowly from one point to another (for standing shots)
  Film.lookAcross = function* (turnBy, tiltBy, seconds) {
    const from = Play.looking();
    const start = Film.seconds;
    while (Film.seconds - start < seconds) {
      const share = (Film.seconds - start) / seconds;
      Play.look(from.yaw + turnBy * share, from.tilt + tiltBy * share);
      yield;
    }
  };

  // Stands the player in a new robot this many squares from the top, facing the watcher there
  Film.standNearTop = function (nearest, farthest, below) {
    const game = Play.game;
    const target = game.target;
    const watcher = game.watchers[0].thing;
    const squares = game.flatTiles.filter(function (tile) {
      const apart = Math.max(Math.abs(tile.x - target.x), Math.abs(tile.z - target.z));
      const low = tile.height <= target.height - (below || 1);
      return apart >= nearest && apart <= farthest && low && !game.isTakenOrTarget(tile.x, tile.z);
    });
    squares.sort(function (a, b) { return b.height - a.height; });
    if (squares.length === 0) return false;
    const robot = game.addThing("robot", squares[0].x, squares[0].z);
    game.enterBody(robot, watcher.foot);
    Play.lookAt({ x: watcher.foot.x, y: watcher.foot.y + 3, z: watcher.foot.z });
    return true;
  };

  // Turns the watcher on the top to face the player, as he would in his own time
  Film.watcherFacesPlayer = function () {
    const watcher = Play.game.watchers[0];
    const eye = Play.game.player.eye;
    watcher.thing.facing = Math.atan2(-(eye.x - watcher.thing.foot.x), -(eye.z - watcher.thing.foot.z));
  };
})();
