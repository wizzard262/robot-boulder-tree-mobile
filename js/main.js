// Main: the player's screen, ported from the Roblox game's PlayerView. They are a robot standing still,
// looking out from its eyes.
//   Move the mouse: the reticle follows it, and lights up the square or thing under it.
//   Push the reticle to a screen edge (or use the arrow keys) to turn.
//   Hold the left button on a thing, or on its square's ground: absorb what stands on that square (some of its
//   ground must be in sight), one point every 0.7 seconds, top down. Letting go stops it. Keep holding and sweep onto another square: that one is absorbed next.
//   Right click: a menu. On a square or rock: make a tree, rock or robot. On a robot: move into it.
//   P or the Pause button pauses; hiding the tab pauses too, and coming back carries on.
//   Pause (top right), then Change level: pick any level up to the highest reached (kept in the browser between visits).
// On a phone (a touch screen): drag the landscape to look round (held near a screen edge it keeps turning);
//   the reticle stays in the middle. Hold ABSORB (bottom right) to absorb the square or thing under it (drag with
//   another finger to sweep). TREE, ROCK, ROBOT and TELEPORT, picture buttons between the middle
//   and ABSORB, act on the square under the reticle, greyed out when they can't.
//   The phone's view is narrower than a computer's (far-off squares are bigger); two fingers pinch to zoom in further.
(function () {
  "use strict";

  // How close to a screen edge (share of the screen) the reticle must be to turn the view, and how fast it turns
  const EDGE = 0.06;
  const TURN_SPEED = 70 * Math.PI / 180;

  // How far up or down the player can look
  const MAX_TILT = 80 * Math.PI / 180;

  // How far the reticle reaches into the landscape, in studs
  const REACH = 1000;

  // How long messages, the win banner and a level's title stay up, in seconds
  const MESSAGE_TIME = 2;
  const WIN_TIME = 6;
  const LEVEL_TIME = 4;

  // How long an absorbed thing takes to fade away, in seconds
  const FADE_TIME = 0.4;

  // Banner colours
  const WIN = "#ffdc3c";
  const DANGER = "#ff3232";

  // The help line along the bottom
  const HELP_TEXT = "Hold left button on a thing or its square: absorb (keep holding and sweep to the next square) · Right click: make, or move into a robot · Screen edges or arrow keys: turn · P: pause · Stay out of the hatched views";

  // The help line and the level picker's note on a phone
  const HELP_TOUCH = "Drag: look round · Pinch: zoom · Hold ABSORB: absorb what's under the cross · TREE, ROCK, ROBOT, TELEPORT: on the square under the cross";
  const PICKER_NOTE = "Click anywhere else to carry on";
  const PICKER_NOTE_TOUCH = "Tap anywhere else to carry on";

  // How far (radians) the player must turn for the tutorial's "look around" step, and how long the
  // well-done words stay up on the level after the tutorial, in seconds
  const TUTORIAL_LOOK = 20 * Math.PI / 180;
  const WELL_DONE_TIME = 12;

  // Names shown in the menu and messages
  const KIND_NAMES = { tree: "Tree", rock: "Rock", robot: "Robot", guard: "Watcher", guardian: "Watcher" };

  // ---------------------------------------------------------------------------
  // The page
  // ---------------------------------------------------------------------------

  const $ = function (id) { return document.getElementById(id); };
  const energyRow = $("energy");
  const energyTree = $("energy-tree");
  const watchersRow = $("watchers");
  const watcherIcon = $("watcher-icon");
  const messageLabel = $("message");
  const watchedLabel = $("watched");
  const bannerLabel = $("banner");
  const helpLabel = $("help");
  const reticle = $("reticle");
  const menuBox = $("menu");
  const pickerBox = $("picker");
  const pauseCover = $("pause-cover");
  const pauseButton = $("pause-button");
  const zoomLabel = $("zoom-label");
  const transferButton = $("transfer-button");
  const buildButtons = Array.prototype.slice.call(document.querySelectorAll("#build-bar .build[data-kind]"));
  $("version").textContent = Rules.Version.label();

  // ---------------------------------------------------------------------------
  // The 3D view
  // ---------------------------------------------------------------------------

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $("view").appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 2000);
  camera.rotation.order = "YXZ";

  // Light: soft light from everywhere, and the sun from the side the lit slopes face
  scene.add(new THREE.HemisphereLight(0xdfeaff, 0x404050, 0.55));
  const sun = new THREE.DirectionalLight(0xffffff, 0.6);
  sun.position.set(152 - 0.6 * 200, 300, 152 - 0.8 * 200);
  sun.target.position.set(152, 0, 152);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -220;
  sun.shadow.camera.right = 220;
  sun.shadow.camera.top = 220;
  sun.shadow.camera.bottom = -220;
  sun.shadow.camera.near = 50;
  sun.shadow.camera.far = 700;
  sun.shadow.bias = -0.0008;
  scene.add(sun);
  scene.add(sun.target);

  // A see-through white square over the flat square under the reticle, with a white edge
  const squareMark = new THREE.Group();
  squareMark.add(new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false })));
  squareMark.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(8, 8)), new THREE.LineBasicMaterial({ color: 0xffffff })));
  squareMark.rotation.x = -Math.PI / 2;
  squareMark.visible = false;
  scene.add(squareMark);

  // The sun's face in the sky
  const sunFace = Models.buildSun();
  scene.add(sunFace);

  // The fireworks
  const fireworks = new Models.Fireworks(scene);

  // What's drawn for the current level
  let landscape = null;
  let hatch = null;
  let target = null;
  const thingGroups = new Map();
  const fading = [];

  // ---------------------------------------------------------------------------
  // The game
  // ---------------------------------------------------------------------------

  // Somewhere to keep the highest level reached (the browser may refuse, e.g. in a private window)
  let storage = null;
  try {
    window.localStorage.setItem("robotBoulderTree.check", "1");
    storage = window.localStorage;
  } catch (e) {
    storage = null;
  }
  const game = new Game({ storage: storage });

  // Which way the player is looking (radians): yaw turns left/right, tilt looks up/down
  let yaw = 0;
  let tilt = -20 * Math.PI / 180;

  // The mouse, and whether it is over the window
  const mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2, inside: false };

  // Arrow keys held down
  const keys = {};

  // Phone controls: on for a touch screen, and whenever a finger touches; a real mouse moving turns them off.
  // dragFinger is the finger turning the view: its id and where it was last.
  // dragFinger also has armed: which screen edges it may keep turning from (see Touch.armEdges).
  let touchMode = false;
  let dragFinger = null;

  // pinch is two fingers on the view zooming: each finger's id and place, and the gap and zoom when it began.
  // zoom is how far a phone is zoomed in on top of its normal view (1 = not zoomed).
  let pinch = null;
  let zoom = 1;

  // Level 1's tutorial: which steps are done (null on other levels), how far the player has turned so far,
  // which way they last faced, whether the tutorial was just finished, and the timer that hides its last words
  let tutorial = null;
  let turnedSoFar = 0;
  let lastYaw = 0;
  let tutorialFinished = false;
  let tutorialTimer = null;

  // The open menu (the right-click menu or the level picker), and what the right-click menu was opened on
  let menuOpen = null;
  let menuTarget = null;

  // The square being absorbed while the button is held, where the player was aiming when the reticle was last on it,
  // whether the button is held, and the last square tried
  let absorbing = null;
  let absorbingAim = null;
  let sweeping = false;
  let triedSquare = null;

  // The thing lit up under the reticle
  let glowing = null;

  // The level turning round before it starts (null once it's playing): the seconds so far, the point the camera goes
  // round, the angle it began at, and the arrows over the player and the watchers.
  // overviewNext = the next level to start is shown that way (it was picked, or the last one was won)
  let overview = null;
  let overviewNext = false;

  // True if hiding the tab paused the game, so coming back carries on; true once the start card is gone
  let pausedByHiding = false;
  let started = false;

  // ---------------------------------------------------------------------------
  // Messages and banners
  // ---------------------------------------------------------------------------

  // Shows the controls along the bottom: mouse words or touch words
  function showHelp() {
    helpLabel.textContent = touchMode ? HELP_TOUCH : HELP_TEXT;
  }

  // Turns the phone controls on or off: the thumb buttons, the touch words and the help line
  function setTouchMode(on) {
    if (touchMode === on) return;
    touchMode = on;
    document.body.classList.toggle("touch", on);
    showHelp();
    showTutorial();

    // Back to the mouse: no finger is turning the view any more
    if (!on) dragFinger = null;
    if (!on) pinch = null;

    // A phone's narrower view, or a computer's wider one
    updateFieldOfView();
  }

  // Sets the camera's height of view: a computer's, or a phone's narrower one zoomed in by the pinch.
  // Shows how far it's zoomed in at the top right while zoomed.
  function updateFieldOfView() {
    // The height of view wanted now
    const wanted = touchMode ? Touch.fovForZoom(Touch.PHONE_FOV, zoom) : Touch.COMPUTER_FOV;

    // Only redo the camera's sums when it changed
    if (Math.abs(camera.fov - wanted) > 1e-6) {
      camera.fov = wanted;
      camera.updateProjectionMatrix();
    }

    // "ZOOM ×2.5" under Pause while zoomed in on a phone; nothing otherwise
    const zoomed = touchMode && zoom > 1.05;
    zoomLabel.textContent = zoomed ? "ZOOM \u00d7" + zoom.toFixed(1) : "";
  }

  // ---------------------------------------------------------------------------
  // The tutorial (level 1)
  // ---------------------------------------------------------------------------

  const tutorialBox = $("tutorial");

  // Shows the tutorial's next step (mouse or touch words), or its well-done words once every step is done
  function showTutorial() {
    if (!tutorial && !tutorialFinished) return;
    const index = tutorial ? Rules.Tutorial.current(tutorial) : null;
    const count = tutorialBox.querySelector(".count");
    const step = tutorialBox.querySelector(".step");
    const note = tutorialBox.querySelector(".note");

    // Every step done: the well-done words
    if (index === null) {
      count.textContent = "TUTORIAL DONE";
      step.textContent = Rules.Tutorial.WELL_DONE;
      note.textContent = "";
      tutorialBox.hidden = false;
      return;
    }

    // The next step, with the Guardian asleep under it
    const words = Rules.Tutorial.STEPS[index];
    count.textContent = "TUTORIAL: STEP " + (index + 1) + " OF " + Rules.Tutorial.COUNT;
    step.textContent = touchMode ? words.touch : words.mouse;
    note.textContent = Rules.Tutorial.ASLEEP;
    tutorialBox.hidden = false;
  }

  // Ticks off a tutorial step if something done finishes it, with a flash of the box
  function tickTutorial(happened) {
    if (!tutorial || !happened) return;
    if (!Rules.Tutorial.mark(tutorial, happened)) return;
    if (Rules.Tutorial.current(tutorial) === null) tutorialFinished = true;
    tutorialBox.classList.remove("ticked");
    void tutorialBox.offsetWidth;
    tutorialBox.classList.add("ticked");
    showTutorial();
  }

  // A level starts: the tutorial on level 1; the well-done words for a while on the level after it; otherwise nothing
  function startTutorialFor(level) {
    clearTimeout(tutorialTimer);
    if (level.tutorial) {
      tutorial = Rules.Tutorial.start();
      tutorialFinished = false;
      turnedSoFar = 0;
      lastYaw = yaw;
      showTutorial();
      return;
    }
    tutorial = null;
    if (tutorialFinished) {
      showTutorial();
      tutorialTimer = setTimeout(function () {
        tutorialFinished = false;
        tutorialBox.hidden = true;
      }, WELL_DONE_TIME * 1000);
      return;
    }
    tutorialBox.hidden = true;
  }

  // Every frame on the tutorial: add up how far the player has turned, for the "look around" step
  function watchTutorialLooking() {
    if (!tutorial || tutorial[0]) return;
    turnedSoFar += Math.abs(yaw - lastYaw);
    lastYaw = yaw;
    if (turnedSoFar >= TUTORIAL_LOOK) tickTutorial("looked");
  }

  // Shows the player's energy as a row of little trees, one for each point (a full row starts another)
  function showEnergy() {
    const energy = game.player.energy;

    // Grow a new tree for each point gained
    while (energyRow.children.length < energy) energyRow.appendChild(energyTree.content.cloneNode(true));

    // Take the last tree away for each point lost
    while (energyRow.children.length > energy) energyRow.lastElementChild.remove();

    // The number in words, for screen readers only
    energyRow.setAttribute("aria-label", "Energy " + energy);

    // A watcher draining the last of it buzzes higher and higher
    Sound.setBuzzPitch(Rules.Guardian.buzzPitch(energy));
  }

  // Shows one little watcher for each on the level; each one absorbed gets a red cross through it, from the left
  function showWatchers(left, total) {
    // As many as the level has
    while (watchersRow.children.length < total) watchersRow.appendChild(watcherIcon.content.cloneNode(true));
    while (watchersRow.children.length > total) watchersRow.lastElementChild.remove();

    // Cross off the absorbed ones
    const absorbed = total - left;
    Array.prototype.forEach.call(watchersRow.children, function (icon, place) {
      icon.classList.toggle("absorbed", place < absorbed);
    });

    // In words, for screen readers only
    watchersRow.setAttribute("aria-label", "Watchers absorbed: " + absorbed + " of " + total);
  }

  // Shows a short message, which fades after a moment
  let messageTimer = null;
  function showMessage(text) {
    messageLabel.textContent = text;
    messageLabel.style.opacity = 1;
    clearTimeout(messageTimer);
    messageTimer = setTimeout(function () { messageLabel.style.opacity = 0; }, MESSAGE_TIME * 1000);
  }

  // Shows the big banner in a colour; it fades after this many seconds (never, if null)
  let bannerTimer = null;
  function showBanner(text, colour, seconds) {
    bannerLabel.textContent = text;
    bannerLabel.style.color = colour;
    bannerLabel.style.opacity = 1;
    clearTimeout(bannerTimer);
    if (seconds !== null) bannerTimer = setTimeout(function () { bannerLabel.style.opacity = 0; }, seconds * 1000);
  }

  // Starts or stops the buzz and warning when a watcher starts or stops seeing the player
  function showWatched() {
    const on = game.player.watched && !game.player.dead && !game.paused;
    Sound.setBuzz(on);
    watchedLabel.textContent = on ? "A WATCHER SEES YOU!" : "";
    watchedLabel.classList.toggle("on", on);
  }

  // ---------------------------------------------------------------------------
  // Drawing the level
  // ---------------------------------------------------------------------------

  // Takes the last level's drawing away and draws the new landscape, hatching and target
  function drawLandscape() {
    for (const group of thingGroups.values()) scene.remove(group);
    thingGroups.clear();
    for (const item of fading) scene.remove(item.group);
    fading.length = 0;
    fireworks.clear();
    if (landscape) { scene.remove(landscape.mesh); scene.remove(landscape.plate); }
    if (hatch) scene.remove(hatch.mesh);
    if (target) scene.remove(target);

    const colourSet = Rules.Levels.COLOURS[game.level.colours];
    landscape = Models.buildLandscape(game.terrain, colourSet);
    scene.add(landscape.mesh);
    scene.add(landscape.plate);
    hatch = Models.buildHatch(game.terrain, game.surfaces);
    scene.add(hatch.mesh);
    target = Models.buildTarget(game.target.top);
    scene.add(target);
  }

  // Draws a new thing
  function drawThing(thing) {
    const group = Models.buildThing(thing);
    scene.add(group);
    thingGroups.set(thing.id, group);
  }

  // Takes a thing's drawing away, fading it out if asked
  function removeThing(thing, fade) {
    const group = thingGroups.get(thing.id);
    if (!group) return;
    thingGroups.delete(thing.id);
    if (glowing === group) glowing = null;
    if (!fade) {
      scene.remove(group);
      return;
    }
    fading.push({ group: group, age: 0 });
  }

  // Turns the view to look at a point (when arriving in a new body)
  function lookAt(point) {
    const eye = game.player.eye;
    const d = new THREE.Vector3(point.x - eye.x, point.y - eye.y, point.z - eye.z);
    if (d.length() < 0.01) return;
    d.normalize();
    yaw = Math.atan2(-d.x, -d.z);
    tilt = Math.max(-MAX_TILT, Math.min(MAX_TILT, Math.asin(d.y)));
  }

  // ---------------------------------------------------------------------------
  // What the game tells the screen
  // ---------------------------------------------------------------------------

  game.on(function (event) {
    switch (event.type) {
      case "levelStart":
        drawLandscape();
        closeMenu();
        absorbing = null;
        sweeping = false;
        triedSquare = null;
        showHelp();
        break;
      case "add":
        drawThing(event.thing);
        break;
      case "remove":
        removeThing(event.thing, event.fade);
        break;
      case "body": {
        // Our own body is hidden from our view; the one we left shows again
        if (event.oldBody && thingGroups.get(event.oldBody.id)) thingGroups.get(event.oldBody.id).visible = true;
        const group = thingGroups.get(event.body.id);
        if (group) group.visible = false;
        lookAt(event.lookAt);
        break;
      }
      case "energy":
        showEnergy();
        break;
      case "watchers":
        showWatchers(event.left, event.total);
        break;
      case "hatch":
        hatch.update(game.surfaces);
        break;
      case "watched":
        showWatched();
        break;
      case "sound":
        Sound.play(event.name);
        break;
      case "message":
        showMessage(event.text);
        break;
      case "win":
        fireworks.launch(event.at, event.middle, event.radius);
        showBanner("TARGET REACHED!", WIN, WIN_TIME);
        overviewNext = true;
        break;
      case "dead":
        showBanner("ABSORBED!", DANGER, null);
        helpLabel.textContent = "The level starts again in a moment";
        endHold();
        closeMenu();
        showWatched();
        break;
      case "finished":
        showBanner("ALL LEVELS DONE!", WIN, null);
        helpLabel.textContent = "You beat every level. Pause (top right), then Change level, to play any of them again";
        break;
      case "level":
        // A picked level or the next one is shown from above first; after being absorbed, straight back in
        if (overviewNext) {
          openOverview(event.title);
        } else {
          showBanner(event.title, WIN, LEVEL_TIME);
          startTutorialFor(game.level);
        }
        break;
      case "paused":
        showPaused();
        break;
    }

    // Anything done that ticks off a tutorial step
    tickTutorial(Rules.Tutorial.happened(event));
  });

  // ---------------------------------------------------------------------------
  // Pointing
  // ---------------------------------------------------------------------------

  const raycaster = new THREE.Raycaster();
  raycaster.far = REACH;

  // What's under a point on the screen: { point, tileX, tileZ, flat } for the landscape, { point, thing } for a thing,
  // or null for sky. The player's own body and things fading away are passed through.
  function hitAt(screenX, screenY) {
    if (!landscape) return null;
    const ndc = new THREE.Vector2((screenX / window.innerWidth) * 2 - 1, -(screenY / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const objects = [landscape.mesh];
    for (const group of thingGroups.values()) {
      if (group.visible) objects.push(group);
    }
    const hits = raycaster.intersectObjects(objects, true);
    if (hits.length === 0) return null;
    const hit = hits[0];

    // A thing: its group carries it
    let object = hit.object;
    while (object && !object.userData.thing && object.parent) object = object.parent;
    if (object && object.userData.thing) return { point: hit.point, thing: object.userData.thing };

    // The landscape: which square (the edge walls belong to none)
    const tile = landscape.faceTiles[hit.faceIndex];
    if (!tile) return { point: hit.point, tileX: null, tileZ: null, flat: false };
    return { point: hit.point, tileX: tile.x, tileZ: tile.z, flat: tile.flat };
  }

  // What's under the reticle now: its middle, or a flat square or thing a few pixels off it when the middle just
  // misses (a far square seen edge-on is only a few pixels high)
  function hitUnderReticle() {
    // What's right under the middle
    const middleHit = hitAt(mouse.x, mouse.y);

    // Otherwise the nearest useful hit round it
    return Aim.forgivingHit(middleHit, function (offsetX, offsetY) {
      return hitAt(mouse.x + offsetX, mouse.y + offsetY);
    });
  }

  // The square a hit belongs to: a landscape square, or the square a thing stands on
  function squareOf(hit) {
    if (!hit) return null;
    if (hit.thing) return { x: hit.thing.x, z: hit.thing.z };
    if (!hit.tileX) return null;
    return { x: hit.tileX, z: hit.tileZ };
  }

  // True if two squares are the same square
  function sameSquare(a, b) {
    return !!a && !!b && a.x === b.x && a.z === b.z;
  }

  // Lights up whatever a hit is on: a thing glows, a flat square fills with see-through white
  function showPointedAt(hit) {
    if (glowing) Models.setGlow(glowing, false);
    glowing = null;
    squareMark.visible = false;
    if (!hit) return;
    if (hit.thing) {
      glowing = thingGroups.get(hit.thing.id) || null;
      if (glowing) Models.setGlow(glowing, true);
      return;
    }
    if (hit.tileX && hit.flat) {
      const top = game.squareGround(hit.tileX, hit.tileZ);
      squareMark.position.set(top.x, top.y + 0.06, top.z);
      squareMark.visible = true;
    }
  }

  // ---------------------------------------------------------------------------
  // Absorbing
  // ---------------------------------------------------------------------------

  // Stops absorbing (the button was let go, or the reticle left the square)
  function stopAbsorbing() {
    if (!absorbing) return;
    absorbing = null;
    game.stopAbsorb();
  }

  // Where the player is aiming now: which way the view faces and where the reticle is on the screen
  function aimNow() {
    return { yaw: yaw, tilt: tilt, x: mouse.x, y: mouse.y };
  }

  // Every frame while absorbing: stop once the player aims off the square. A thing shrinking or vanishing under a
  // still reticle doesn't count, so a robot's head turning into a rock doesn't let go (or start on what's behind).
  function keepAbsorbing(hit) {
    if (!absorbing) return;

    // Still on the square: remember this aim
    if (sameSquare(squareOf(hit), absorbing)) {
      absorbingAim = aimNow();
      return;
    }

    // Off it: stop only if the player moved the aim
    if (Aim.moved(absorbingAim, aimNow(), camera.fov, window.innerHeight)) stopAbsorbing();
  }

  // Starts absorbing the square under the reticle, pointing at its ground or at something standing on it.
  // quiet = don't show why it didn't work (while sweeping across squares)
  function absorbUnderReticle(quiet) {
    const hit = hitUnderReticle();
    if (!hit) {
      if (!quiet) showMessage("Point at the landscape");
      return;
    }

    // Remember this square, so a sweep doesn't ask about it again
    triedSquare = squareOf(hit);
    const pointedAt = hit.thing ? { thing: hit.thing } : { tileX: hit.tileX, tileZ: hit.tileZ };
    const result = game.absorb(pointedAt, hit.point);
    if (!result.ok) {
      if (!quiet && result.reason) showMessage(result.reason);
      return;
    }
    absorbing = squareOf(hit);
    absorbingAim = aimNow();
  }

  // While the button is held: once the reticle is on a new square (or something on it), absorb that one too
  function sweepOntoNewSquare(hit) {
    if (!sweeping || absorbing || game.player.dead) return;
    const square = squareOf(hit);
    if (!square || sameSquare(square, triedSquare)) return;
    absorbUnderReticle(true);
  }

  // Ends a hold of the left button: no more sweeping, and absorbing stops
  function endHold() {
    sweeping = false;
    triedSquare = null;
    stopAbsorbing();
  }

  // ---------------------------------------------------------------------------
  // The right-click menu and the level picker
  // ---------------------------------------------------------------------------

  // Shows the normal mouse pointer while a menu is open, the game is paused or the start card is up
  function updatePointer() {
    const playing = started && !game.paused && overview === null;
    const pointer = menuOpen !== null || !playing;
    document.body.classList.toggle("pointer", pointer);
    reticle.style.display = playing ? "block" : "none";
  }

  // Closes whichever menu is open, and gives the reticle back to the mouse
  function closeMenu() {
    menuBox.hidden = true;
    pickerBox.hidden = true;
    menuBox.innerHTML = "";
    pickerBox.innerHTML = "";
    menuOpen = null;
    menuTarget = null;
    updatePointer();
  }

  // Adds one button to a menu; enabled = false greys it out
  function addMenuButton(box, text, enabled, onPick) {
    const button = document.createElement("button");
    button.textContent = text;
    if (!enabled) button.classList.add("off");
    button.addEventListener("click", function (event) {
      event.stopPropagation();
      if (!enabled) {
        showMessage("Not enough energy");
        return;
      }
      closeMenu();
      onPick();
    });
    box.appendChild(button);
  }

  // Shows why an action didn't work
  function report(result) {
    if (!result.ok && result.reason) showMessage(result.reason);
  }

  // Opens the menu beside the reticle with the choices that fit what's under it
  function openMenu() {
    closeMenu();
    const hit = hitUnderReticle();
    if (!hit) {
      showMessage("Point at the landscape");
      return;
    }
    const square = squareOf(hit);
    const choices = square ? game.choicesOn(square.x, square.z) : { robot: null, canMake: false };

    // A free robot on the square (pointing at it, its ground or a rock under it): offer to move into it.
    // A flat square with bare ground or a rock on top: offer to make things on it.
    const offerMove = choices.robot !== null;
    const offerMake = choices.canMake;

    // Nothing to offer: say why
    if (!offerMove && !offerMake) {
      showMessage(whyNothingOn(square));
      return;
    }

    // The menu's choices
    const targetOf = { tileX: square.x, tileZ: square.z };
    const robot = choices.robot;
    const onRobot = hit.thing === robot;
    if (offerMove) addMenuButton(menuBox, "Move into robot", true, function () { report(game.transfer(robot, onRobot)); });
    if (offerMake) {
      for (const makeKind of Rules.Energy.MAKEABLE) {
        const cost = Rules.Energy.valueOf(makeKind);
        const affordable = Rules.Energy.canAfford(game.player.energy, makeKind);
        addMenuButton(menuBox, KIND_NAMES[makeKind] + "  (" + cost + ")", affordable, function () { report(game.make(makeKind, targetOf)); });
      }
    }

    // Beside the reticle, kept on the screen
    menuBox.hidden = false;
    const left = Math.min(mouse.x + 12, window.innerWidth - menuBox.offsetWidth - 4);
    const top = Math.min(mouse.y + 12, window.innerHeight - menuBox.offsetHeight - 4);
    menuBox.style.left = left + "px";
    menuBox.style.top = top + "px";
    menuOpen = "menu";
    menuTarget = hit;
    updatePointer();
  }

  // Why nothing can be made or moved into on a square (null: no square at all)
  function whyNothingOn(square) {
    if (!square) return "Point at the landscape";
    const top = game.topOn(square.x, square.z);
    if (top) return "Can't stack on a " + (KIND_NAMES[top.kind] || top.kind);
    return "Only on flat squares";
  }

  // ---------------------------------------------------------------------------
  // The phone's build buttons: TREE, ROCK, ROBOT and TELEPORT act on the square under the reticle
  // ---------------------------------------------------------------------------

  // What the buttons would act on now: the square under the reticle and what can be done there
  function buildChoices() {
    const hit = hitUnderReticle();
    const square = squareOf(hit);
    const choices = square ? game.choicesOn(square.x, square.z) : { robot: null, canMake: false };

    // Whether the reticle is on the robot itself, not only on its square
    const onRobot = choices.robot !== null && hit.thing === choices.robot;
    return { square: square, robot: choices.robot, onRobot: onRobot, canMake: choices.canMake };
  }

  // Greys out each button that can't be used on the square under the reticle (or can't be afforded)
  function updateBuildButtons() {
    // Nothing to update off a phone
    if (!touchMode) return;

    // Nothing can be done while paused, before Play or once absorbed
    const playing = started && !game.paused && overview === null && !game.player.dead;
    const choices = playing ? buildChoices() : { square: null, robot: null, canMake: false };

    // Each make button: a square things can be made on, and the energy for this kind
    for (const button of buildButtons) {
      const kind = button.dataset.kind;
      const usable = choices.canMake && Rules.Energy.canAfford(game.player.energy, kind);
      button.classList.toggle("off", !usable);
    }

    // TELEPORT: a free robot on the square
    transferButton.classList.toggle("off", choices.robot === null);
  }

  // A make button tapped: make that kind on the square under the reticle, or say why not
  function buildTapped(kind) {
    // Not while paused, before Play or once absorbed
    if (!started || game.paused || game.player.dead) return;

    // The square under the reticle, and whether things can be made there
    const choices = buildChoices();
    if (!choices.canMake) {
      showMessage(whyNothingOn(choices.square));
      return;
    }

    // The game checks sight and energy, and says why if it can't
    report(game.make(kind, { tileX: choices.square.x, tileZ: choices.square.z }));
  }

  // TELEPORT tapped: move into the robot on the square under the reticle, or say why not
  function transferTapped() {
    // Not while paused, before Play or once absorbed
    if (!started || game.paused || game.player.dead) return;

    // A free robot on that square (pointing at its ground, a rock under it or the robot itself)
    const choices = buildChoices();
    if (choices.robot === null) {
      showMessage("Point at a robot or its square");
      return;
    }

    // With the reticle on the robot it's in sight; from its square, the game checks the player can see some of it
    report(game.transfer(choices.robot, choices.onRobot));
  }

  // Opens the level picker in the middle of the screen: a button for each level reached
  function openLevelPicker() {
    closeMenu();
    const heading = document.createElement("h2");
    heading.textContent = "PICK A LEVEL";
    pickerBox.appendChild(heading);
    for (const number of Rules.Progress.choices(game.best)) {
      addMenuButton(pickerBox, Rules.Levels.listing(number), true, function () {
        overviewNext = true;
        game.pickLevel(number);
      });
    }
    const note = document.createElement("div");
    note.className = "note";
    note.textContent = touchMode ? PICKER_NOTE_TOUCH : PICKER_NOTE;
    pickerBox.appendChild(note);
    pickerBox.hidden = false;
    menuOpen = "picker";
    updatePointer();
  }

  // ---------------------------------------------------------------------------
  // The level from above, before it starts
  // ---------------------------------------------------------------------------

  const overviewBox = $("overview");
  const overviewStart = $("overview-start");

  // Shows the level just built turning round, with the player's robot and the watchers marked, until START.
  // The game's clock stands still until then (see frame).
  function openOverview(title) {
    // Another level may have been picked from the last one's overview
    clearOverviewMarkers();
    overviewNext = false;
    bannerLabel.style.opacity = 0;
    zoom = 1;

    // Round the middle of the level, half way up it, beginning on the player's side
    const halfWidth = Geometry.LANDSCAPE_SIZE * Geometry.TILE_SIZE / 2;
    const middle = { x: Geometry.CORNER.x + halfWidth, y: game.target.top.y / 2, z: Geometry.CORNER.z + halfWidth };
    const body = game.player.body;
    overview = { seconds: 0, middle: middle, startAngle: Overview.angleOf(middle, body.foot), markers: [] };

    // The player's own robot shows, as we aren't looking out of it, with an arrow over it and over each watcher
    thingGroups.get(body.id).visible = true;
    const marked = [body].concat(game.watchers.map(function (watcher) { return watcher.thing; }));
    for (const thing of marked) {
      const marker = Models.buildMarker(thing);
      overview.markers.push(marker);
      scene.add(marker);
    }

    // Let the watchers look once, so the hatching shows what they see
    game.update(0);

    // The words and the buttons; START has the focus, so Enter starts too
    overviewBox.querySelector(".title").textContent = title;
    overviewBox.hidden = false;
    document.body.classList.add("overview");
    updatePointer();
    overviewStart.focus();
  }

  // Takes the arrows away
  function clearOverviewMarkers() {
    if (!overview) return;
    for (const marker of overview.markers) scene.remove(marker);
  }

  // START: into the player's robot, and the level begins
  function closeOverview() {
    if (!overview) return;
    clearOverviewMarkers();
    overview = null;
    thingGroups.get(game.player.body.id).visible = false;
    overviewBox.hidden = true;
    document.body.classList.remove("overview");
    updatePointer();
    startTutorialFor(game.level);
  }

  // Every frame of it: the camera a little farther round, as far away as this screen's view needs
  function turnOverview(seconds) {
    overview.seconds += seconds;
    const cornerDistance = Geometry.LANDSCAPE_SIZE * Geometry.TILE_SIZE / Math.SQRT2;
    const distance = Overview.distanceFor(cornerDistance, camera.fov);
    const at = Overview.cameraAt(overview.middle, distance, overview.startAngle, overview.seconds);
    camera.position.set(at.x, at.y, at.z);
    camera.rotation.set(at.tilt, at.yaw, 0);
    Models.placeSun(sunFace, at);
  }

  // ---------------------------------------------------------------------------
  // Pausing
  // ---------------------------------------------------------------------------

  // Pauses, or carries on if already paused
  function togglePause() {
    game.setPaused(!game.paused);
  }

  // The game was paused or carried on: dim the screen or not, and stop whatever the player was doing
  function showPaused() {
    pauseCover.hidden = !game.paused;
    pauseButton.textContent = game.paused ? "Carry on" : "Pause";
    if (game.paused) {
      endHold();
      if (menuOpen === "menu") closeMenu();
    } else {
      pausedByHiding = false;
    }
    updatePointer();
    showWatched();
  }

  // ---------------------------------------------------------------------------
  // Looking
  // ---------------------------------------------------------------------------

  // Turns the view while the reticle is near a screen edge, or an arrow key is held
  function turn(seconds) {
    const step = TURN_SPEED * seconds;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const atEdge = mouse.inside;
    if ((atEdge && mouse.x < w * EDGE) || keys.ArrowLeft) yaw += step;
    if ((atEdge && mouse.x > w * (1 - EDGE)) || keys.ArrowRight) yaw -= step;
    if ((atEdge && mouse.y < h * EDGE) || keys.ArrowUp) tilt += step;
    if ((atEdge && mouse.y > h * (1 - EDGE)) || keys.ArrowDown) tilt -= step;
    tilt = Math.max(-MAX_TILT, Math.min(MAX_TILT, tilt));
  }

  // On a phone: a dragging finger held in an edge band keeps turning
  function turnByFingers(seconds) {
    // The dragging finger near an edge it may turn from: carry on the drag that took it there
    if (dragFinger) {
      const push = Touch.edgePush(dragFinger.x, dragFinger.y, window.innerWidth, window.innerHeight, Touch.EDGE_SHARE, dragFinger.armed);
      const look = Touch.edgeLook({ yaw: yaw, tilt: tilt }, push, seconds, Touch.EDGE_SPEED * slowerWhenZoomed(), MAX_TILT);
      yaw = look.yaw;
      tilt = look.tilt;
    }
  }

  // How much slower the edges turn while zoomed in, so the view doesn't race past
  // (the same share as the zoomed view is of the normal one)
  function slowerWhenZoomed() {
    return camera.fov / Touch.PHONE_FOV;
  }

  // Fades absorbed things out, then takes them away
  function updateFading(seconds) {
    for (let i = fading.length - 1; i >= 0; i--) {
      const item = fading[i];
      item.age += seconds;
      Models.setOpacity(item.group, Math.max(0, 1 - item.age / FADE_TIME));
      if (item.age >= FADE_TIME) {
        scene.remove(item.group);
        fading.splice(i, 1);
      }
    }
  }

  // Every frame: move the game on, turn, look out from the eyes, move the reticle and light up what it's over
  let lastTime = performance.now();
  function frame(now) {
    const seconds = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    if (started && overview === null) game.update(seconds);

    // Watchers turn: every drawn thing takes its thing's facing
    for (const group of thingGroups.values()) group.rotation.y = group.userData.thing.facing;
    updateFading(seconds);
    fireworks.update(seconds);

    // Turn, unless a menu is open, the game is paused or the level hasn't started
    const playing = started && !game.paused && overview === null;
    if (menuOpen === null && playing) turn(seconds);
    if (menuOpen === null && playing && touchMode) turnByFingers(seconds);
    if (overview === null) watchTutorialLooking();

    // Look at the level from above before it starts, or out from the eyes
    if (overview !== null) {
      turnOverview(seconds);
    } else if (game.player && game.player.eye) {
      camera.position.set(game.player.eye.x, game.player.eye.y, game.player.eye.z);
      camera.rotation.set(tilt, yaw, 0);
      Models.placeSun(sunFace, game.player.eye);
    }

    // On a phone the reticle sits in the middle of the screen, and the screen edges don't turn the view
    if (touchMode) {
      const middle = Touch.middle(window.innerWidth, window.innerHeight);
      mouse.x = middle.x;
      mouse.y = middle.y;
      mouse.inside = false;
    }

    // The camera's height of view (a phone's, zoomed by the pinch) and its matrices for this frame
    updateFieldOfView();
    camera.updateMatrixWorld();

    // The reticle follows the mouse (and stays on the menu's target while the menu is open)
    if (!playing) {
      showPointedAt(null);
    } else if (menuOpen !== null) {
      showPointedAt(menuTarget);
    } else {
      reticle.style.left = mouse.x + "px";
      reticle.style.top = mouse.y + "px";
      const hit = hitUnderReticle();
      showPointedAt(hit);

      // Absorbing stops as soon as the player aims off the square; still holding, the next square is absorbed
      keepAbsorbing(hit);
      sweepOntoNewSquare(hit);
    }

    // On a phone: grey out the build buttons that can't be used here
    updateBuildButtons();

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------------------
  // Input
  // ---------------------------------------------------------------------------

  const view = $("view");

  // The mouse moving over the window, and leaving it
  window.addEventListener("mousemove", function (event) {
    mouse.x = event.clientX;
    mouse.y = event.clientY;
    mouse.inside = true;
  });
  document.addEventListener("mouseleave", function () { mouse.inside = false; });

  // Clicks on the view: left absorbs, right opens the menu; with a menu open, any click on the view closes it
  view.addEventListener("mousedown", function (event) {
    if (!started) return;
    if (game.player.dead) {
      closeMenu();
      return;
    }
    if (menuOpen !== null) {
      closeMenu();
      return;
    }
    if (game.paused) return;
    if (event.button === 0) {
      sweeping = true;
      triedSquare = null;
      absorbUnderReticle(false);
    }
    if (event.button === 2) openMenu();
  });

  // Letting go of the left button stops absorbing and sweeping (wherever the mouse is)
  window.addEventListener("mouseup", function (event) {
    if (event.button === 0) endHold();
  });

  // No browser menu on right click
  window.addEventListener("contextmenu", function (event) { event.preventDefault(); });

  // ---------------------------------------------------------------------------
  // Phone input
  // ---------------------------------------------------------------------------

  const absorbButton = $("absorb-button");

  // Any finger on the page turns the phone controls on; a real mouse moving turns them off.
  // (The browser also sends a still mouse "moving" when the page changes under it: that doesn't count.)
  window.addEventListener("pointerdown", function (event) {
    if (event.pointerType === "touch") setTouchMode(true);
  }, true);
  window.addEventListener("pointermove", function (event) {
    if (event.pointerType !== "mouse") return;
    const reallyMoved = event.movementX !== 0 || event.movementY !== 0;
    if (reallyMoved) setTouchMode(false);
  });

  // A finger on the view: closes an open menu, or starts turning the view.
  // Stopping the browser's own handling also stops the copied mouse events (so a touch never absorbs by itself).
  view.addEventListener("pointerdown", function (event) {
    if (event.pointerType !== "touch") return;
    event.preventDefault();
    if (!started) return;

    // A menu open, or the player absorbed: the touch just closes the menu
    if (menuOpen !== null || game.player.dead) {
      closeMenu();
      return;
    }
    if (game.paused) return;

    // A second finger while one is turning: the two pinch to zoom (no turning while pinching)
    if (dragFinger !== null) {
      startPinch(dragFinger, event);
      return;
    }

    // A finger left over from a pinch doesn't turn; only one finger turns the view at a time
    if (pinch !== null) return;
    const armed = Touch.armEdges(null, event.clientX, event.clientY, window.innerWidth, window.innerHeight, Touch.EDGE_SHARE);
    dragFinger = { id: event.pointerId, x: event.clientX, y: event.clientY, armed: armed };
  });

  // Two fingers on the view: remember where each is and how far apart, and the zoom now
  function startPinch(first, event) {
    const firstFinger = { id: first.id, x: first.x, y: first.y };
    const secondFinger = { id: event.pointerId, x: event.clientX, y: event.clientY };
    pinch = { first: firstFinger, second: secondFinger, startDistance: Touch.distance(firstFinger, secondFinger), startZoom: zoom };
    dragFinger = null;
  }

  // A pinching finger moving: zoom by how far apart the fingers are now
  window.addEventListener("pointermove", function (event) {
    if (!pinch) return;

    // Which of the two fingers moved (any other finger isn't part of it)
    let finger = null;
    if (event.pointerId === pinch.first.id) finger = pinch.first;
    if (event.pointerId === pinch.second.id) finger = pinch.second;
    if (!finger) return;
    finger.x = event.clientX;
    finger.y = event.clientY;

    // Apart: zoom in; together: zoom out (never past the phone's normal view)
    const distance = Touch.distance(pinch.first, pinch.second);
    zoom = Touch.pinchZoom(pinch.startZoom, pinch.startDistance, distance, Touch.MOST_ZOOM);
  });

  // The turning finger moving: the landscape moves with it
  window.addEventListener("pointermove", function (event) {
    if (!dragFinger || event.pointerId !== dragFinger.id) return;
    const dx = event.clientX - dragFinger.x;
    const dy = event.clientY - dragFinger.y;
    dragFinger.x = event.clientX;
    dragFinger.y = event.clientY;

    // Each screen edge it has been clear of may now keep the view turning
    dragFinger.armed = Touch.armEdges(dragFinger.armed, event.clientX, event.clientY, window.innerWidth, window.innerHeight, Touch.EDGE_SHARE);

    // No turning while a menu is open or the game is paused
    if (menuOpen !== null || game.paused) return;
    const perPixel = Touch.radiansPerPixel(camera.fov, window.innerHeight);
    const look = Touch.dragLook({ yaw: yaw, tilt: tilt }, dx, dy, perPixel, MAX_TILT);
    yaw = look.yaw;
    tilt = look.tilt;
  });

  // The turning finger lifted (or the browser took it away); either pinching finger lifted ends the pinch
  function endDrag(event) {
    if (dragFinger && event.pointerId === dragFinger.id) dragFinger = null;
    if (pinch && (event.pointerId === pinch.first.id || event.pointerId === pinch.second.id)) pinch = null;
  }
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);

  // ABSORB held down: absorb the square under the reticle, and sweep onto each new square while still held
  absorbButton.addEventListener("pointerdown", function (event) {
    event.preventDefault();
    event.stopPropagation();
    if (!started || game.paused || game.player.dead) return;
    if (menuOpen !== null) closeMenu();

    // Keep this finger's events on the button even if it slides off
    if (absorbButton.setPointerCapture) absorbButton.setPointerCapture(event.pointerId);
    absorbButton.classList.add("held");
    sweeping = true;
    triedSquare = null;
    absorbUnderReticle(false);
  });

  // ABSORB let go: stop absorbing and sweeping
  function letGoOfAbsorb() {
    absorbButton.classList.remove("held");
    endHold();
  }
  absorbButton.addEventListener("pointerup", letGoOfAbsorb);
  absorbButton.addEventListener("pointercancel", letGoOfAbsorb);
  absorbButton.addEventListener("lostpointercapture", letGoOfAbsorb);

  // TREE, ROCK and ROBOT tapped: make one on the square under the reticle
  for (const button of buildButtons) {
    button.addEventListener("pointerdown", function (event) {
      event.preventDefault();
      event.stopPropagation();
      if (menuOpen !== null) closeMenu();
      buildTapped(button.dataset.kind);
    });
  }

  // TELEPORT tapped: move into the robot on the square under the reticle
  transferButton.addEventListener("pointerdown", function (event) {
    event.preventDefault();
    event.stopPropagation();
    if (menuOpen !== null) closeMenu();
    transferTapped();
  });

  // No long-press menu on the thumb buttons
  absorbButton.addEventListener("contextmenu", function (event) { event.preventDefault(); });
  for (const button of buildButtons.concat([transferButton])) {
    button.addEventListener("contextmenu", function (event) { event.preventDefault(); });
  }

  // On a phone: fill the whole screen, held sideways, where the browser allows it (not on an iPhone)
  function phoneScreen() {
    if (!touchMode) return;
    const page = document.documentElement;
    if (document.fullscreenElement || !page.requestFullscreen) return;
    page.requestFullscreen({ navigationUI: "hide" })
      .then(function () {
        if (screen.orientation && screen.orientation.lock) return screen.orientation.lock("landscape");
        return null;
      })
      .catch(function () { /* not allowed here: the page as it is */ });
  }

  // Keys: P pauses, Escape closes a menu, arrows turn
  window.addEventListener("keydown", function (event) {
    if (!started) return;

    // The level turning round: only Escape, to close the level picker (Enter is START's own)
    if (overview !== null) {
      if (event.key === "Escape" && menuOpen !== null) closeMenu();
      return;
    }
    if (event.key === "p" || event.key === "P") {
      togglePause();
      return;
    }
    if (event.key === "Escape" && menuOpen !== null) closeMenu();
    if (event.key.indexOf("Arrow") === 0) {
      keys[event.key] = true;
      event.preventDefault();
    }
  });
  window.addEventListener("keyup", function (event) { keys[event.key] = false; });

  // Hiding the tab pauses (like Roblox's Esc menu did); coming back carries on if hiding paused it
  document.addEventListener("visibilitychange", function () {
    if (!started) return;
    if (document.hidden && !game.paused && overview === null) {
      game.setPaused(true);
      pausedByHiding = true;
      return;
    }
    if (!document.hidden && pausedByHiding) game.setPaused(false);
  });

  // Change level, on the pause cover: the level picker over it (picking a level carries on playing)
  $("levels-button").addEventListener("click", function (event) {
    event.stopPropagation();
    if (started) openLevelPicker();
  });

  // The level turning round: START plays it, Change level opens the picker over it
  overviewStart.addEventListener("click", function (event) {
    event.stopPropagation();
    closeOverview();
  });
  $("overview-levels").addEventListener("click", function (event) {
    event.stopPropagation();
    openLevelPicker();
  });
  pauseButton.addEventListener("click", function (event) {
    event.stopPropagation();
    if (started) togglePause();
  });

  // A click anywhere off an open menu (outside the view, e.g. on the help line) closes it too
  document.addEventListener("mousedown", function (event) {
    if (menuOpen === null) return;
    if (menuBox.contains(event.target) || pickerBox.contains(event.target)) return;
    if (event.target.closest && event.target.closest("button.corner, #levels-button, #overview-levels")) return;
    if (event.target === view || view.contains(event.target)) return;
    closeMenu();
  });

  // The window changing size
  window.addEventListener("resize", function () {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  });

  // ---------------------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------------------

  // Build the first level behind the start card; Play starts the clock (and lets the browser play sound)
  setTouchMode(window.matchMedia("(pointer: coarse)").matches);
  showHelp();
  game.startLevel(1);
  showEnergy();
  updatePointer();
  $("play").addEventListener("click", function () {
    phoneScreen();
    $("start").hidden = true;
    started = true;
    updatePointer();
    if (game.best > 1) openLevelPicker();
    else showBanner(Rules.Levels.title(game.number), WIN, LEVEL_TIME);
  });
  requestAnimationFrame(frame);

  // For the tools and tests: the game, and a few screen actions
  window.Play = {
    game: game,
    camera: camera,
    scene: scene,
    start: function () { $("play").click(); },
    look: function (newYaw, newTilt) { yaw = newYaw; tilt = newTilt; },
    lookAt: lookAt,
    hitAt: hitAt,
    openLevelPicker: openLevelPicker,
    touchMode: function () { return touchMode; },
    overview: function () { return overview ? { seconds: overview.seconds, x: camera.position.x, z: camera.position.z } : null; },
    looking: function () { return { yaw: yaw, tilt: tilt }; },
    zoom: function () { return { zoom: zoom, fov: camera.fov }; },
    tutorial: function () { return tutorial ? tutorial.slice() : null; },
  };
})();
