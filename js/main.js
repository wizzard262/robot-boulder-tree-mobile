// Main: the player's screen, ported from the Roblox game's PlayerView. They are a robot standing still,
// looking out from its eyes.
//   Move the mouse: the reticle follows it, and lights up the square or thing under it.
//   Push the reticle to a screen edge (or use the arrow keys) to turn.
//   Hold the left button on the ground: absorb what stands on that square, one point every 0.7 seconds,
//   top down. Letting go stops it. Keep holding and sweep onto another square: that one is absorbed next.
//   Right click: a menu. On a square or rock: make a tree, rock or robot. On a robot: move into it.
//   P or the Pause button pauses; hiding the tab pauses too, and coming back carries on.
//   Pause (top right), then Change level: pick any level up to the highest reached (kept in the browser between visits).
// On a phone (a touch screen): drag the landscape to look round (held near a screen edge it keeps turning),
//   or hold the LOOK pad bottom left and push it; the reticle stays in the middle.
//   Hold ABSORB to absorb the square under it (drag with another finger to sweep). TREE, ROCK, ROBOT and
//   TRANSFER along the bottom act on the square under the reticle, greyed out when they can't.
//   A square that looks tiny (far off, or edge-on) is shown magnified in the middle of the screen.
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
  const HELP_TEXT = "Hold left button on the ground: absorb (keep holding and sweep to the next square) · Right click: make, or move into a robot · Screen edges or arrow keys: turn · P: pause · Stay out of the hatched views";

  // The help line and the level picker's note on a phone
  const HELP_TOUCH = "Drag or LOOK: look round · Hold ABSORB: absorb the square under the cross · TREE, ROCK, ROBOT, TRANSFER: on the square under the cross";
  const PICKER_NOTE = "Click anywhere else to carry on";
  const PICKER_NOTE_TOUCH = "Tap anywhere else to carry on";

  // How far (radians) the player must turn for the tutorial's "look around" step, and how long the
  // well-done words stay up on the level after the tutorial, in seconds
  const TUTORIAL_LOOK = 20 * Math.PI / 180;
  const WELL_DONE_TIME = 12;

  // Names shown in the menu and messages
  const KIND_NAMES = { tree: "Tree", rock: "Rock", robot: "Robot", sentry: "Sentry", guardian: "Guardian" };

  // ---------------------------------------------------------------------------
  // The page
  // ---------------------------------------------------------------------------

  const $ = function (id) { return document.getElementById(id); };
  const energyLabel = $("energy");
  const messageLabel = $("message");
  const watchedLabel = $("watched");
  const bannerLabel = $("banner");
  const helpLabel = $("help");
  const reticle = $("reticle");
  const menuBox = $("menu");
  const pickerBox = $("picker");
  const pauseCover = $("pause-cover");
  const pauseButton = $("pause-button");
  const lensBox = $("lens");
  const lensLabel = lensBox.querySelector(".zoom");
  const lookPad = $("look-pad");
  const lookKnob = lookPad.querySelector(".knob");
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

  // The magnifier's camera: the same eyes, zoomed in, drawn into the middle of the screen on a phone
  const lensCamera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 2000);
  lensCamera.rotation.order = "YXZ";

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
  // lookFinger is the finger on the LOOK pad: its id, the pad's middle, and how hard it's pushed.
  let touchMode = false;
  let dragFinger = null;
  let lookFinger = null;

  // The magnifier: how strong it is now (1 = off, eased towards the wanted strength) and the wanted strength
  let lensZoom = 1;
  let lensWanted = 1;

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

  // The square being absorbed while the button is held, whether the button is held, and the last square tried
  let absorbing = null;
  let sweeping = false;
  let triedSquare = null;

  // The thing lit up under the reticle
  let glowing = null;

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

  // Shows the player's current energy
  function showEnergy() {
    energyLabel.textContent = "ENERGY  " + game.player.energy;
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
    watchedLabel.textContent = on ? game.player.watchedBy + " SEES YOU!" : "";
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

    landscape = Models.buildLandscape(game.terrain);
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
      case "hatch":
        hatch.update(game.surfaces);
        break;
      case "watched":
        showWatched();
        break;
      case "sound":
        Sound.play(event.name);
        break;
      case "win":
        fireworks.launch(event.at, event.middle, event.radius);
        showBanner("TARGET REACHED!", WIN, WIN_TIME);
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
        showBanner(event.title, WIN, LEVEL_TIME);
        startTutorialFor(game.level);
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

  // What's under the reticle now
  function hitUnderReticle() {
    return hitAt(mouse.x, mouse.y);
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

  // Starts absorbing the square under the reticle. Only the ground counts, not the things on it.
  // quiet = don't show why it didn't work (while sweeping across squares)
  function absorbUnderReticle(quiet) {
    const hit = hitUnderReticle();
    if (!hit) {
      if (!quiet) showMessage("Point at the ground");
      return;
    }
    if (hit.thing) {
      if (!quiet) showMessage("Point at the ground under it");
      return;
    }

    // Remember this square, so a sweep doesn't ask about it again
    triedSquare = squareOf(hit);
    const result = game.absorb({ tileX: hit.tileX, tileZ: hit.tileZ }, hit.point);
    if (!result.ok) {
      if (!quiet && result.reason) showMessage(result.reason);
      return;
    }
    absorbing = squareOf(hit);
  }

  // While the button is held: once the reticle is on the ground of a new square, absorb that one too
  function sweepOntoNewSquare(hit) {
    if (!sweeping || absorbing || game.player.dead) return;
    if (!hit || hit.thing) return;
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
    const pointer = menuOpen !== null || game.paused || !started;
    document.body.classList.toggle("pointer", pointer);
    reticle.style.display = game.paused || !started ? "none" : "block";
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
    if (offerMove) addMenuButton(menuBox, "Move into robot", true, function () { report(game.transfer(robot)); });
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
  // The phone's build buttons: TREE, ROCK, ROBOT and TRANSFER act on the square under the reticle
  // ---------------------------------------------------------------------------

  // What the buttons would act on now: the square under the reticle and what can be done there
  function buildChoices() {
    const square = squareOf(hitUnderReticle());
    const choices = square ? game.choicesOn(square.x, square.z) : { robot: null, canMake: false };
    return { square: square, robot: choices.robot, canMake: choices.canMake };
  }

  // Greys out each button that can't be used on the square under the reticle (or can't be afforded)
  function updateBuildButtons() {
    // Nothing to update off a phone
    if (!touchMode) return;

    // Nothing can be done while paused, before Play or once absorbed
    const playing = started && !game.paused && !game.player.dead;
    const choices = playing ? buildChoices() : { square: null, robot: null, canMake: false };

    // Each make button: a square things can be made on, and the energy for this kind
    for (const button of buildButtons) {
      const kind = button.dataset.kind;
      const usable = choices.canMake && Rules.Energy.canAfford(game.player.energy, kind);
      button.classList.toggle("off", !usable);
    }

    // TRANSFER: a free robot on the square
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

  // TRANSFER tapped: move into the robot on the square under the reticle, or say why not
  function transferTapped() {
    // Not while paused, before Play or once absorbed
    if (!started || game.paused || game.player.dead) return;

    // A free robot on that square (pointing at its ground, a rock under it or the robot itself)
    const choices = buildChoices();
    if (choices.robot === null) {
      showMessage("Point at a robot or its square");
      return;
    }

    // The game checks the player can see it
    report(game.transfer(choices.robot));
  }

  // Opens the level picker in the middle of the screen: a button for each level reached
  function openLevelPicker() {
    closeMenu();
    const heading = document.createElement("h2");
    heading.textContent = "PICK A LEVEL";
    pickerBox.appendChild(heading);
    for (const number of Rules.Progress.choices(game.best)) {
      addMenuButton(pickerBox, Rules.Levels.title(number), true, function () {
        bannerLabel.style.opacity = 0;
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
      letGoOfLookPad(null);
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

  // On a phone: a dragging finger held in an edge band keeps turning, and the LOOK pad turns while pushed
  function turnByFingers(seconds) {
    // The dragging finger near an edge it may turn from: carry on the drag that took it there
    if (dragFinger) {
      const push = Touch.edgePush(dragFinger.x, dragFinger.y, window.innerWidth, window.innerHeight, Touch.EDGE_SHARE, dragFinger.armed);
      const look = Touch.edgeLook({ yaw: yaw, tilt: tilt }, push, seconds, Touch.EDGE_SPEED, MAX_TILT);
      yaw = look.yaw;
      tilt = look.tilt;
    }

    // The LOOK pad pushed: turn like a joystick
    if (lookFinger) {
      const look = Touch.stickLook({ yaw: yaw, tilt: tilt }, lookFinger.push, seconds, Touch.STICK_SPEED, MAX_TILT);
      yaw = look.yaw;
      tilt = look.tilt;
    }
  }

  // How big the square a hit is on looks on the screen, in pixels (null: no square, or right in front of the eyes)
  function squareSizeOnScreen(hit) {
    // The square under the reticle (the ground's, or the one a thing stands on)
    const square = squareOf(hit);
    if (!square || !game.terrain) return null;

    // Its four corners, on the screen
    const points = [];
    for (const corner of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      // The corner in the world, then as the camera sees it
      const world = Geometry.cornerPoint(game.terrain.cornerHeights, square.x + corner[0], square.z + corner[1]);
      const seen = new THREE.Vector3(world.x, world.y, world.z).applyMatrix4(camera.matrixWorldInverse);

      // In front of the eyes the camera looks down its own -z; anything else is behind
      const behind = seen.z >= -camera.near;

      // Onto the screen, in pixels
      const onScreen = new THREE.Vector3(world.x, world.y, world.z).project(camera);
      points.push({ x: (onScreen.x + 1) / 2 * window.innerWidth, y: (1 - onScreen.y) / 2 * window.innerHeight, behind: behind });
    }
    return Magnify.squareSize(points);
  }

  // Works out how strong the magnifier should be for what the reticle is on, and eases towards it
  function updateLens(hit, seconds) {
    // Only on a phone, while playing
    const playing = touchMode && started && !game.paused;
    const size = playing ? squareSizeOnScreen(hit) : null;

    // The strength wanted (a whole step, or 1 for off), then part of the way there
    lensWanted = Magnify.wanted(size, Magnify.SMALLEST_SQUARE, Magnify.MOST);
    lensZoom = Magnify.ease(lensZoom, lensWanted, seconds, Magnify.EASE_RATE);
  }

  // Draws the magnified middle of the screen over the normal view, with its frame; or hides the frame
  function drawLens() {
    // Off: no frame
    const showing = touchMode && started && !game.paused && Magnify.showing(lensZoom);
    lensBox.hidden = !showing;
    if (!showing) return;

    // The lens's box: centred, half the screen's area, the screen's shape
    const w = window.innerWidth;
    const h = window.innerHeight;
    const rect = Magnify.lensRect(w, h, Magnify.LENS_SHARE);

    // The same eyes as the main view, zoomed in
    lensCamera.position.copy(camera.position);
    lensCamera.rotation.copy(camera.rotation);
    lensCamera.fov = camera.fov;
    lensCamera.aspect = camera.aspect;
    lensCamera.zoom = Magnify.cameraZoom(lensZoom, rect.scale);
    lensCamera.updateProjectionMatrix();

    // Draw only inside the box (the renderer counts up from the bottom); the shadows are already worked out
    const fromBottom = h - rect.y - rect.height;
    renderer.setScissorTest(true);
    renderer.setScissor(rect.x, fromBottom, rect.width, rect.height);
    renderer.setViewport(rect.x, fromBottom, rect.width, rect.height);
    renderer.shadowMap.autoUpdate = false;
    renderer.render(scene, lensCamera);

    // Back to the whole screen for the next frame
    renderer.shadowMap.autoUpdate = true;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, w, h);

    // The frame round it, and its strength in the corner
    lensBox.style.left = rect.x + "px";
    lensBox.style.top = rect.y + "px";
    lensBox.style.width = rect.width + "px";
    lensBox.style.height = rect.height + "px";
    lensLabel.textContent = Magnify.label(lensWanted > 1 ? lensWanted : lensZoom);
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
    if (started) game.update(seconds);

    // Watchers turn: every drawn thing takes its thing's facing
    for (const group of thingGroups.values()) group.rotation.y = group.userData.thing.facing;
    updateFading(seconds);
    fireworks.update(seconds);

    // Turn, unless a menu is open or the game is paused
    if (menuOpen === null && !game.paused && started) turn(seconds);
    if (menuOpen === null && !game.paused && started && touchMode) turnByFingers(seconds);
    watchTutorialLooking();

    // Look out from the eyes
    if (game.player && game.player.eye) {
      camera.position.set(game.player.eye.x, game.player.eye.y, game.player.eye.z);
      camera.rotation.set(tilt, yaw, 0);
    }

    // On a phone the reticle sits in the middle of the screen, and the screen edges don't turn the view
    if (touchMode) {
      const middle = Touch.middle(window.innerWidth, window.innerHeight);
      mouse.x = middle.x;
      mouse.y = middle.y;
      mouse.inside = false;
    }

    // The camera's matrices for this frame, so what's under the reticle and the magnifier's sums use the new view
    camera.updateMatrixWorld();

    // The reticle follows the mouse (and stays on the menu's target while the menu is open)
    let shownHit = null;
    if (game.paused || !started) {
      showPointedAt(null);
    } else if (menuOpen !== null) {
      shownHit = menuTarget;
      showPointedAt(menuTarget);
    } else {
      reticle.style.left = mouse.x + "px";
      reticle.style.top = mouse.y + "px";
      const hit = hitUnderReticle();
      shownHit = hit;
      showPointedAt(hit);

      // Absorbing stops as soon as the reticle leaves the square; still holding, the next square is absorbed
      if (absorbing && !sameSquare(squareOf(hit), absorbing)) stopAbsorbing();
      sweepOntoNewSquare(hit);
    }

    // On a phone: grey out the build buttons that can't be used here, and size the magnifier
    updateBuildButtons();
    updateLens(shownHit, seconds);

    // The normal view, then the magnifier over its middle
    renderer.render(scene, camera);
    drawLens();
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

    // Only one finger turns the view at a time
    if (dragFinger !== null) return;
    const armed = Touch.armEdges(null, event.clientX, event.clientY, window.innerWidth, window.innerHeight, Touch.EDGE_SHARE);
    dragFinger = { id: event.pointerId, x: event.clientX, y: event.clientY, armed: armed };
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

  // The turning finger lifted (or the browser took it away)
  function endDrag(event) {
    if (dragFinger && event.pointerId === dragFinger.id) dragFinger = null;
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

  // TRANSFER tapped: move into the robot on the square under the reticle
  transferButton.addEventListener("pointerdown", function (event) {
    event.preventDefault();
    event.stopPropagation();
    if (menuOpen !== null) closeMenu();
    transferTapped();
  });

  // The LOOK pad: where its middle is on the screen, and its radius
  function lookPadMiddle() {
    const box = lookPad.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2, radius: box.width / 2 };
  }

  // Moves the pad's knob under the thumb (kept inside the ring) and works out how hard it's pushed
  function pushLookPad(clientX, clientY) {
    // How far the thumb is off the middle
    const dx = clientX - lookFinger.middle.x;
    const dy = clientY - lookFinger.middle.y;
    lookFinger.push = Touch.stickPush(dx, dy, lookFinger.middle.radius, Touch.STICK_DEAD);

    // The knob follows the thumb, no further than the ring
    const distance = Math.sqrt(dx * dx + dy * dy);
    const limit = lookFinger.middle.radius;
    const shrink = distance > limit ? limit / distance : 1;
    lookKnob.style.transform = "translate(" + (dx * shrink) + "px, " + (dy * shrink) + "px)";
  }

  // The thumb lifted off the pad: stop turning and put the knob back in the middle
  function letGoOfLookPad(event) {
    if (!lookFinger || (event && event.pointerId !== lookFinger.id)) return;
    lookFinger = null;
    lookPad.classList.remove("held");
    lookKnob.style.transform = "";
  }

  // A thumb on the LOOK pad: start turning towards where it pushes
  lookPad.addEventListener("pointerdown", function (event) {
    event.preventDefault();
    event.stopPropagation();
    if (!started || game.paused || lookFinger !== null) return;
    if (menuOpen !== null) closeMenu();

    // Keep this thumb's events on the pad even if it slides off
    if (lookPad.setPointerCapture) lookPad.setPointerCapture(event.pointerId);
    lookFinger = { id: event.pointerId, middle: lookPadMiddle(), push: { x: 0, y: 0 } };
    lookPad.classList.add("held");
    pushLookPad(event.clientX, event.clientY);
  });

  // The thumb moving on the pad
  lookPad.addEventListener("pointermove", function (event) {
    if (!lookFinger || event.pointerId !== lookFinger.id) return;
    pushLookPad(event.clientX, event.clientY);
  });
  lookPad.addEventListener("pointerup", letGoOfLookPad);
  lookPad.addEventListener("pointercancel", letGoOfLookPad);
  lookPad.addEventListener("lostpointercapture", letGoOfLookPad);

  // No long-press menu on the thumb buttons
  absorbButton.addEventListener("contextmenu", function (event) { event.preventDefault(); });
  lookPad.addEventListener("contextmenu", function (event) { event.preventDefault(); });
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
    if (document.hidden && !game.paused) {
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
  pauseButton.addEventListener("click", function (event) {
    event.stopPropagation();
    if (started) togglePause();
  });

  // A click anywhere off an open menu (outside the view, e.g. on the help line) closes it too
  document.addEventListener("mousedown", function (event) {
    if (menuOpen === null) return;
    if (menuBox.contains(event.target) || pickerBox.contains(event.target)) return;
    if (event.target.closest && event.target.closest("button.corner, #levels-button")) return;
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
    looking: function () { return { yaw: yaw, tilt: tilt }; },
    lens: function () { return { zoom: lensZoom, wanted: lensWanted, showing: !lensBox.hidden }; },
    tutorial: function () { return tutorial ? tutorial.slice() : null; },
  };
})();
