// Plays the phone controls in a visible browser pretending to be a phone held sideways (844x390, touch),
// takes screenshots and prints what happened and any page errors.
//   node tools/phone-shot.js <number> [--close]     e.g. node tools/phone-shot.js 02
// Fingers are sent as real touch events, so the page sees what a phone would send.
// The window stays open at the end so you can look (close it to finish), unless --close is given.
// It borrows Playwright from ..\harrier-carrier-playwright-tests
const path = require("path");
const { chromium } = require(path.join(__dirname, "..", "..", "harrier-carrier-playwright-tests", "node_modules", "playwright"));

const PHONE = { width: 844, height: 390 };

// Runs in the page: makes the start card's lettering bigger, the way Android's font size setting does, and says whether
// PLAY is wholly on the screen and whether all the words fit
function startCardAtLettering(size) {
  const parts = [...document.querySelectorAll("#start *")];
  // Back to the normal sizes first, then read them all before changing any
  parts.forEach(part => { part.style.fontSize = ""; });
  const normal = parts.map(part => parseFloat(getComputedStyle(part).fontSize));
  parts.forEach((part, i) => { part.style.fontSize = size === 1 ? "" : normal[i] * size + "px"; });
  const play = document.getElementById("play").getBoundingClientRect();
  const words = document.querySelector("#start ul.touch-only");
  return {
    playShows: play.top >= 0 && play.left >= 0 && play.bottom <= innerHeight && play.right <= innerWidth,
    wordsFit: words.scrollHeight <= words.clientHeight + 1,
  };
}

(async () => {
  const num = process.argv[2] || "02";
  const closeAtEnd = process.argv.includes("--close");
  const browser = await chromium.launch({ headless: false, slowMo: 40, args: ["--autoplay-policy=no-user-gesture-required"] });
  const phone = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

  // Ignore the computer's real mouse passing over this window: the game would take it as "not a phone" and hide the buttons
  await phone.addInitScript(() => {
    window.addEventListener("pointermove", event => { if (event.pointerType === "mouse") event.stopImmediatePropagation(); }, true);
    window.addEventListener("mousemove", event => event.stopImmediatePropagation(), true);
  });
  const page = await phone.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  const file = "file:///" + path.join(__dirname, "..", "index.html").replace(/\\/g, "/");
  const shot = async name => page.screenshot({ path: path.join(__dirname, "..", "screenshots", num + "-phone-" + name + ".png") });
  const results = [];
  const report = (ok, what) => { results.push(ok); console.log((ok ? "OK    " : "WRONG ") + what); };

  // Raw fingers through the browser's own touch input: down, move, up
  const cdp = await phone.newCDPSession(page);
  const finger = (type, points) => cdp.send("Input.dispatchTouchEvent", { type: type, touchPoints: points });

  // The level picker with all 25 levels: every row's words on one line inside it, no row over the next, all on the screen
  const checkPickerRows = async (where, what) => {
    const look = await where.evaluate(() => {
      const picker = document.getElementById("picker");
      const box = picker.getBoundingClientRect();
      const rows = Array.from(picker.querySelectorAll("button"));
      const squashed = rows.filter(row => row.scrollHeight > row.clientHeight || row.scrollWidth > row.clientWidth);
      const over = rows.filter((row, i) => i > 0 && row.getBoundingClientRect().top < rows[i - 1].getBoundingClientRect().bottom);
      // Words on one line are one line box tall
      const twoLines = rows.filter(row => {
        const words = document.createRange();
        words.selectNodeContents(row);
        return words.getClientRects().length > 1;
      });
      const onScreen = box.top >= 0 && box.left >= 0 && box.bottom <= window.innerHeight && box.right <= window.innerWidth;
      return { rows: rows.length, squashed: squashed.length, over: over.length, twoLines: twoLines.length, onScreen: onScreen, width: Math.round(box.width), rowHeight: rows[0].clientHeight };
    });
    report(look.rows === 25 && !look.squashed && !look.over && !look.twoLines && look.onScreen, what + ": all 25 levels on one line each, none overlapping: " + JSON.stringify(look));
  };

  // The level turning round before it starts: it moves, the game's clock doesn't, the player's robot and the watchers
  // are there with an arrow each, the buttons are on the screen and nothing of the game's own is
  const checkOverview = async (where, what) => {
    const look = () => where.evaluate(() => ({ at: Play.overview(), clock: Play.game.time }));
    const first = await look();
    await where.waitForTimeout(700);
    const later = await look();
    const turned = !!first.at && !!later.at && Math.hypot(later.at.x - first.at.x, later.at.z - first.at.z) > 5;
    const shown = await where.evaluate(() => {
      const start = document.getElementById("overview-start").getBoundingClientRect();
      let arrows = 0;
      let bodyShown = false;
      Play.scene.traverse(item => {
        if (item.geometry && item.geometry.type === "ConeGeometry" && item.material.type === "MeshBasicMaterial") arrows += 1;
        if (item.userData.thing && item.userData.thing === Play.game.player.body) bodyShown = item.visible;
      });
      const hidden = ["pause-button", "absorb-button", "build-bar", "top-words", "banner", "reticle"].every(id => document.getElementById(id).getClientRects().length === 0);
      return { title: document.querySelector("#overview .title").textContent, arrows: arrows, wanted: Play.game.watchers.length + 1, bodyShown: bodyShown, startOnScreen: start.width > 0 && start.bottom <= window.innerHeight, hidden: hidden };
    });
    const ok = turned && first.clock === later.clock && shown.arrows === shown.wanted && shown.bodyShown && shown.startOnScreen && shown.hidden;
    report(ok, what + " turns round from above with START, the clock still: " + JSON.stringify(shown));
  };

  // Turns the view until the cross is on a square's ground (not on the thing standing there)
  const aimAtGroundOf = async square => page.evaluate(spot => {
    const ground = Play.game.squareGround(spot.x, spot.z);
    const offsets = [[3, 0], [-3, 0], [0, 3], [0, -3], [3, 3], [-3, -3], [3, -3], [-3, 3]];
    for (const [ox, oz] of offsets) {
      Play.lookAt({ x: ground.x + ox, y: ground.y, z: ground.z + oz });
      const look = Play.looking();
      Play.camera.rotation.set(look.tilt, look.yaw, 0);
      Play.camera.updateMatrixWorld();
      const middle = Play.hitAt(window.innerWidth / 2, window.innerHeight / 2);
      if (middle && !middle.thing && middle.tileX === spot.x && middle.tileZ === spot.z) return;
    }
  }, square);

  // A computer (no touch): no thumb buttons, mouse words on the start card; it runs beside the phone's part, in its own window
  const checkComputer = async () => {
    const computer = await browser.newContext({ viewport: { width: 1600, height: 900 } });
    const desk = await computer.newPage();
    desk.on("pageerror", e => errors.push("computer: " + e.message));
    await desk.goto(file);
    await desk.waitForTimeout(1500);
    report(await desk.isVisible("#start ul.mouse-only") && !(await desk.isVisible("#absorb-button")), "on a computer: mouse words and no thumb buttons");
    await desk.evaluate(() => { Play.game.best = 25; });
    await desk.click("#play");
    await desk.waitForTimeout(600);
    await desk.screenshot({ path: path.join(__dirname, "..", "screenshots", num + "-computer-levels.png") });
    await checkPickerRows(desk, "level picker after Play on a computer");
    await desk.setViewportSize({ width: 1000, height: 600 });
    await desk.waitForTimeout(400);
    await checkPickerRows(desk, "level picker in a small window");
    await desk.setViewportSize({ width: 1600, height: 900 });
    await desk.locator("#picker button").nth(10).click();
    await desk.waitForTimeout(600);
    await desk.screenshot({ path: path.join(__dirname, "..", "screenshots", num + "-computer-overview.png") });
    await checkOverview(desk, "level 11 on a computer");
    await desk.keyboard.press("Enter");
    await desk.waitForTimeout(300);
    report(await desk.evaluate(() => !Play.overview() && Play.game.number === 11), "Enter starts it too");
    await desk.close();
  };
  const computerPart = checkComputer();

  // The start card with the touch words
  await page.goto(file);
  await page.waitForTimeout(2000);
  await shot("start");
  const touchWords = await page.isVisible("#start ul.touch-only");
  const mouseWords = await page.isVisible("#start ul.mouse-only");
  report(touchWords && !mouseWords, "start card shows the touch words, not the mouse words");
  // PLAY must show without scrolling, with normal lettering and with a phone's large lettering (Steve's A51 uses 1.5)
  for (const size of [1, 1.5, 2]) {
    const seen = await page.evaluate(startCardAtLettering, size);
    report(seen.playShows, "PLAY shows on the start card with lettering at " + size + (seen.wordsFit ? ", all the words fit" : ", the words scroll"));
    if (size === 1.5) await shot("start-large-lettering");
  }
  // Steve's Galaxy A51 (881x411 beside its camera hole, lettering at 1.5): every word fits too
  await page.setViewportSize({ width: 881, height: 411 });
  const onA51 = await page.evaluate(startCardAtLettering, 1.5);
  report(onA51.playShows && onA51.wordsFit, "on a Galaxy A51 with lettering at 1.5, PLAY and all the words fit");
  await page.setViewportSize(PHONE);
  await page.evaluate(startCardAtLettering, 1);
  await page.tap("#play");
  await page.waitForTimeout(1500);
  await shot("level-1");
  report(await page.evaluate(() => Play.touchMode()), "phone controls are on");
  report(await page.isVisible("#absorb-button") && await page.isVisible("#transfer-button") && await page.locator("#look-pad").count() === 0, "ABSORB and TREE/ROCK/ROBOT/TELEPORT show, and no LOOK pad");
  // The energy: a row of trees, no number; more than 30 make a second row
  const energyLook = async () => page.evaluate(() => {
    const trees = Array.from(document.querySelectorAll("#energy svg"));
    const rows = new Set(trees.map(tree => tree.offsetTop || Math.round(tree.getBoundingClientRect().top)));
    return { trees: trees.length, rows: rows.size, words: document.getElementById("energy").textContent.trim() };
  });
  await page.waitForTimeout(400);
  const startTrees = await energyLook();
  const startEnergy = await page.evaluate(() => Rules.Energy.START);
  report(startTrees.trees === startEnergy && startTrees.rows === 1 && startTrees.words === "", "the start energy (" + startEnergy + ") shows as one row of trees, no number: " + JSON.stringify(startTrees));
  await page.evaluate(() => Play.game.setEnergy(52));
  await page.waitForTimeout(500);
  await shot("energy-rows");
  const manyTrees = await energyLook();
  report(manyTrees.trees === 52 && manyTrees.rows === 2, "energy 52 shows as two rows: " + JSON.stringify(manyTrees));
  const energyBox = await page.locator("#energy").boundingBox();
  const tutorialBox = await page.locator("#tutorial").boundingBox();
  report(energyBox.x >= tutorialBox.x + tutorialBox.width, "the trees don't sit on the tutorial box");
  await page.evaluate(() => Play.game.setEnergy(10));

  // ABSORB halfway from a quarter in to the right edge; the build buttons between the middle and ABSORB, the left half free to drag
  const middleOf = box => box.x + box.width / 2;
  const absorbBox = await page.locator("#absorb-button").boundingBox();
  const barBox = await page.locator("#build-bar").boundingBox();
  report(Math.abs(middleOf(absorbBox) - PHONE.width * 0.875) < 3, "ABSORB's middle is 87.5% across: " + Math.round(middleOf(absorbBox)));
  const gapToAbsorb = absorbBox.x - (barBox.x + barBox.width);
  report(barBox.x >= PHONE.width / 2 && gapToAbsorb > 0 && gapToAbsorb < 20, "the build buttons fit in the right half, from " + Math.round(barBox.x) + " to just short of ABSORB");
  const widths = await page.evaluate(() => Array.from(document.querySelectorAll("#build-bar .build")).map(button => Math.round(button.getBoundingClientRect().width)));
  report(Math.min(...widths) >= 44, "each is wide enough to tap: " + widths.join(", "));
  const pictures = await page.evaluate(() => Array.prototype.map.call(document.querySelectorAll("#build-bar .build svg use"), use => use.getAttribute("href")).join(" "));
  report(pictures === "#icon-tree #icon-rock #icon-robot #icon-transfer", "each build button shows its picture: " + pictures);
  // The longest word, TELEPORT, stays inside its button
  const wordFits = await page.evaluate(() => {
    const button = document.getElementById("transfer-button");
    const word = button.querySelector("small");
    return word.textContent === "TELEPORT" && word.getBoundingClientRect().width <= button.clientWidth;
  });
  report(wordFits, "the last build button says TELEPORT, and the word fits");
  const pauseBox = await page.locator("#pause-button").boundingBox();
  report(pauseBox && pauseBox.x > PHONE.width - 150 && pauseBox.y < 60, "Pause is top right");
  const tutorialStep = async () => (await page.textContent("#tutorial .count")) + " | " + (await page.textContent("#tutorial .step"));
  const firstStep = await tutorialStep();
  report(await page.isVisible("#tutorial") && firstStep.includes("STEP 1 OF 7") && firstStep.includes("drag"), "level 1 shows the tutorial's first step in touch words: " + firstStep);

  // One finger dragged right: the view turns left (yaw goes up)
  const before = await page.evaluate(() => Play.looking());
  await finger("touchStart", [{ x: 300, y: 200, id: 1 }]);
  for (let step = 1; step <= 10; step++) await finger("touchMove", [{ x: 300 + step * 15, y: 200, id: 1 }]);
  await finger("touchEnd", []);
  const after = await page.evaluate(() => Play.looking());
  report(after.yaw > before.yaw + 0.1, "dragging right turned the view left: yaw " + before.yaw.toFixed(2) + " -> " + after.yaw.toFixed(2));
  report(await page.evaluate(() => Play.game.player.energy) === 10 && !(await page.textContent("#message")), "a drag absorbs nothing by itself");
  await shot("dragged");

  // A drag that ends held at the right edge keeps turning while the finger rests there
  await finger("touchStart", [{ x: 500, y: 200, id: 1 }]);
  for (let step = 1; step <= 10; step++) await finger("touchMove", [{ x: 500 + step * 33, y: 200, id: 1 }]);
  const atEdge = await page.evaluate(() => Play.looking().yaw);
  await page.waitForTimeout(1000);
  const heldEdge = await page.evaluate(() => Play.looking().yaw);
  await finger("touchEnd", []);
  report(heldEdge > atEdge + 0.3, "a finger held at the right edge keeps turning: yaw " + atEdge.toFixed(2) + " -> " + heldEdge.toFixed(2));

  // The bottom left, where buttons used to be, drags the view too
  await finger("touchStart", [{ x: 180, y: 345, id: 1 }]);
  const cornerBefore = await page.evaluate(() => Play.looking().yaw);
  for (let step = 1; step <= 8; step++) await finger("touchMove", [{ x: 180 + step * 10, y: 345, id: 1 }]);
  const cornerAfter = await page.evaluate(() => Play.looking().yaw);
  await finger("touchEnd", []);
  report(cornerAfter > cornerBefore + 0.1, "dragging in the bottom left turns the view: yaw " + cornerBefore.toFixed(2) + " -> " + cornerAfter.toFixed(2));

  // The sun in the sky
  const lookedFrom = await page.evaluate(() => { const was = Play.looking(); Play.look(Math.atan2(0.6, 0.8), 0.2); return was; });
  await page.waitForTimeout(400);
  await shot("sun");
  await page.evaluate(was => Play.look(was.yaw, was.tilt), lookedFrom);

  // A finger held still in the middle doesn't turn
  await finger("touchStart", [{ x: 422, y: 195, id: 1 }]);
  const stillBefore = await page.evaluate(() => Play.looking().yaw);
  await page.waitForTimeout(600);
  const stillAfter = await page.evaluate(() => Play.looking().yaw);
  await finger("touchEnd", []);
  report(Math.abs(stillAfter - stillBefore) < 0.001, "a finger held still in the middle doesn't turn: yaw " + stillBefore.toFixed(3) + " -> " + stillAfter.toFixed(3));

  // The phone's narrower view, then two fingers pinched apart zoom in, and together zoom back out
  const normalView = await page.evaluate(() => Play.zoom());
  report(Math.abs(normalView.fov - 45) < 0.01, "a phone sees a narrower view: " + normalView.fov.toFixed(1) + " degrees");
  await finger("touchStart", [{ x: 380, y: 195, id: 4 }]);
  await finger("touchStart", [{ x: 380, y: 195, id: 4 }, { x: 460, y: 195, id: 5 }]);
  for (let step = 1; step <= 8; step++) await finger("touchMove", [{ x: 380 - step * 10, y: 195, id: 4 }, { x: 460 + step * 10, y: 195, id: 5 }]);
  const pinched = await page.evaluate(() => Play.zoom());
  await page.waitForTimeout(300);
  await shot("zoomed");
  const zoomWords = await page.textContent("#zoom-label");
  report(pinched.zoom > 1.8 && pinched.fov < 30 && zoomWords.includes("ZOOM"), "pinching apart zoomed in: " + pinched.zoom.toFixed(2) + "x, " + pinched.fov.toFixed(1) + " degrees, says " + zoomWords);
  await finger("touchEnd", []);
  await finger("touchStart", [{ x: 300, y: 195, id: 6 }]);
  await finger("touchStart", [{ x: 300, y: 195, id: 6 }, { x: 540, y: 195, id: 7 }]);
  for (let step = 1; step <= 8; step++) await finger("touchMove", [{ x: 300 + step * 14, y: 195, id: 6 }, { x: 540 - step * 14, y: 195, id: 7 }]);
  await finger("touchEnd", []);
  const unpinched = await page.evaluate(() => Play.zoom());
  report(Math.abs(unpinched.zoom - 1) < 0.01 && !(await page.textContent("#zoom-label")), "pinching together zoomed back out: " + unpinched.zoom.toFixed(2) + "x");
  const secondStep = await tutorialStep();
  report(secondStep.includes("STEP 2 OF 7") && secondStep.includes("ABSORB"), "looking around ticks off step 1: " + secondStep);

  // Point the cross in the middle at a tree itself, with some of its ground in sight
  const pointed = await page.evaluate(size => {
    const g = Play.game;
    const trees = g.allThings().filter(t => t.kind === "tree" && g.topOn(t.x, t.z) === t);
    for (const tree of trees) {
      // Turn so the tree is under the cross, then check the cross really is on it
      if (!g.playerSeesGroundOf(tree.x, tree.z)) continue;
      Play.lookAt({ x: tree.foot.x, y: tree.foot.y + 3, z: tree.foot.z });
      const look = Play.looking();
      Play.camera.rotation.set(look.tilt, look.yaw, 0);
      Play.camera.updateMatrixWorld();
      const middle = Play.hitAt(size.width / 2, size.height / 2);
      if (middle && middle.thing === tree) return { x: tree.x, z: tree.z };
    }
    return null;
  }, PHONE);
  report(!!pointed, "found a tree to point at: " + JSON.stringify(pointed));
  await page.waitForTimeout(400);
  await shot("pointing");

  // Hold ABSORB: the tree is absorbed (worth 1)
  if (pointed) {
    const box = await page.locator("#absorb-button").boundingBox();
    const energyBefore = await page.evaluate(() => Play.game.player.energy);
    await finger("touchStart", [{ x: box.x + box.width / 2, y: box.y + box.height / 2, id: 2 }]);
    await page.waitForTimeout(400);
    await shot("absorbing");
    await page.waitForTimeout(2400);
    await finger("touchEnd", []);
    const energyAfter = await page.evaluate(() => Play.game.player.energy);
    const said = await page.textContent("#message");
    report(energyAfter === energyBefore + 1, "holding ABSORB on the tree took it, and nothing behind it: energy " + energyBefore + " -> " + energyAfter + (said ? " (said: " + said + ")" : ""));
    report(!(await page.getAttribute("#absorb-button", "class")).includes("held"), "letting go of ABSORB lets the button go");
    const thirdStep = await tutorialStep();
    report(thirdStep.includes("STEP 3 OF 7") && thirdStep.includes("ROBOT"), "absorbing a tree ticks off step 2: " + thirdStep);
  }

  // The cross on the now bare square: ROBOT is greyed out (energy 1), TREE isn't; tap TREE
  if (pointed) {
    await aimAtGroundOf(pointed);
    await page.waitForTimeout(300);
    const treeOff = await page.getAttribute('#build-bar [data-kind="tree"]', "class");
    const robotOff = await page.getAttribute('#build-bar [data-kind="robot"]', "class");
    const transferOff = await page.getAttribute("#transfer-button", "class");
    report(!treeOff.includes("off") && !robotOff.includes("off") && transferOff.includes("off"), "on bare ground with 11 energy: TREE and ROBOT ready, TELEPORT greyed out (no robot there)");
    await page.tap('#build-bar [data-kind="tree"]');
    await page.waitForTimeout(500);
    const top = await page.evaluate(spot => { const t = Play.game.topOn(spot.x, spot.z); return t ? t.kind : null; }, pointed);
    report(top === "tree", "TREE made a tree there: " + top);
    await shot("made-tree");
    report((await tutorialStep()).includes("STEP 3 OF 7"), "making a tree is not making a robot: still step 3");

    // With too little energy ROBOT greys out
    await page.evaluate(() => { Play.game.player.energy = 2; });
    await page.waitForTimeout(200);
    const robotPoor = await page.getAttribute('#build-bar [data-kind="robot"]', "class");
    report(robotPoor.includes("off"), "with 2 energy ROBOT is greyed out");

    // Absorb it back, make a robot there, and TELEPORT from its ground (the cross still on the ground, not the robot)
    await page.evaluate(spot => {
      const g = Play.game;
      g.drainTop(spot.x, spot.z);
      g.player.energy = 10;
      g.make("robot", { tileX: spot.x, tileZ: spot.z });
    }, pointed);
    await aimAtGroundOf(pointed);
    await page.waitForTimeout(400);
    const transferReady = !(await page.getAttribute("#transfer-button", "class")).includes("off");
    report(transferReady, "with the cross on a robot's square, TELEPORT is ready");
    await page.tap("#transfer-button");
    await page.waitForTimeout(600);
    const inIt = await page.evaluate(spot => { const t = Play.game.topOn(spot.x, spot.z); return !!t && t.owned; }, pointed);
    report(inIt, "TELEPORT moved into the robot on that square");
    await shot("transferred");
  }

  // A robot on a pile of five rocks, right beside the player: the cross on the robot, then TELEPORT
  const pile = await page.evaluate(size => {
    const g = Play.game;
    const foot = g.player.body.foot;
    const far = t => { const top = g.squareGround(t.x, t.z); return Math.hypot(top.x - foot.x, top.z - foot.z); };
    const free = g.flatTiles.filter(t => !g.isTakenOrTarget(t.x, t.z)).sort((a, b) => far(a) - far(b));
    for (const tile of free) {
      for (let i = 0; i < 5; i++) g.addThing("rock", tile.x, tile.z);
      const robot = g.addThing("robot", tile.x, tile.z);
      for (const up of [4.5, 4, 3, 2]) {
        Play.lookAt({ x: robot.foot.x, y: robot.foot.y + up, z: robot.foot.z });
        const look = Play.looking();
        Play.camera.rotation.set(look.tilt, look.yaw, 0);
        Play.camera.updateMatrixWorld();
        Play.scene.updateMatrixWorld();
        const middle = Play.hitAt(size.width / 2, size.height / 2);
        if (middle && middle.thing === robot) return { x: tile.x, z: tile.z, distance: Math.round(far(tile)) };
      }
    }
    return null;
  }, PHONE);
  await page.waitForTimeout(400);
  await shot("robot-on-pile");
  await page.tap("#transfer-button");
  await page.waitForTimeout(600);
  const onPile = await page.evaluate(spot => { const t = spot && Play.game.topOn(spot.x, spot.z); return !!t && t.owned; }, pile);
  report(onPile, "TELEPORT with the cross on a robot up on five rocks: " + JSON.stringify(pile) + " (last message: " + (await page.textContent("#message")) + ")");

  // Finish the tutorial by hand (Guardian absorbed, a robot on his square, moved in): well done, then level 2
  await page.evaluate(() => {
    const g = Play.game;
    const t = g.target;
    for (let i = 0; i < 4; i++) g.drainTop(t.x, t.z);
    g.player.energy = 20;
    g.player.eye = { x: t.top.x + 20, y: t.top.y + 12, z: t.top.z + 20 };
    g.make("robot", { tileX: t.x, tileZ: t.z });
    g.transfer(g.topOn(t.x, t.z));
  });
  await page.waitForTimeout(1500);
  await shot("tutorial-done");
  report((await tutorialStep()).includes("TUTORIAL DONE"), "finishing the tutorial says well done");
  await page.waitForTimeout(8000);
  const levelNow = await page.evaluate(() => Play.game.number);
  await checkOverview(page, "the next level after a win");
  await page.tap("#overview-start");
  await page.waitForTimeout(300);
  report(levelNow === 2 && await page.isVisible("#tutorial"), "level 2 follows, with the well-done words still up for a while (level " + levelNow + ")");

  // Pause (top right) shows the touch words and Change level; the level picker fits the short screen
  await page.tap("#pause-button");
  await page.waitForTimeout(400);
  await shot("paused");
  report(await page.isVisible("#pause-cover .touch-only") && !(await page.isVisible("#pause-cover .mouse-only")), "pause shows the touch words");
  report(await page.isVisible("#levels-button"), "pause shows Change level");
  await page.evaluate(() => { Play.game.best = 25; });
  await page.tap("#levels-button");
  await page.waitForTimeout(400);
  await shot("levels");
  await checkPickerRows(page, "level picker on a phone");
  const oldNames = await page.evaluate(() => (document.body.textContent.replace(/<script[^]*?<\/script>/g, "").match(/overseer|lookout/gi) || []).length);
  const lastRow = await page.locator("#picker button").last().textContent();
  report(oldNames === 0 && lastRow === "25: 7 watchers", "everyone is a watcher, no Overseer or Lookout on the page; the last row says " + lastRow);
  const picker = await page.locator("#picker").boundingBox();
  report(picker && picker.y >= 0 && picker.y + picker.height <= PHONE.height, "level picker opens over the pause and fits the screen");
  await page.locator("#picker button").nth(10).tap();
  await page.waitForTimeout(600);
  await shot("overview");
  await checkOverview(page, "level 11, just picked,");

  // Change level on it opens the picker again; picking another shows that one
  await page.tap("#overview-levels");
  await page.waitForTimeout(300);
  await page.tap("#picker button");
  await page.waitForTimeout(600);
  await checkOverview(page, "level 1, picked instead,");
  await page.tap("#overview-start");
  const clockAtStart = await page.evaluate(() => Play.game.time);
  await page.waitForTimeout(600);
  const playing = await page.evaluate(before => {
    let bodyShown = true;
    let arrows = 0;
    Play.scene.traverse(item => {
      if (item.userData.thing && item.userData.thing === Play.game.player.body) bodyShown = item.visible;
      if (item.geometry && item.geometry.type === "ConeGeometry" && item.material.type === "MeshBasicMaterial") arrows += 1;
    });
    const eye = Play.game.player.eye;
    const inEyes = Math.hypot(Play.camera.position.x - eye.x, Play.camera.position.z - eye.z) < 0.01;
    return !Play.overview() && !Play.game.paused && Play.game.time > before && !bodyShown && arrows === 0 && inEyes;
  }, clockAtStart);
  report(playing && await page.isVisible("#tutorial") && !(await page.isVisible("#pause-cover")), "START goes into the robot and the level plays, no arrows left");

  // Held upright: asked to turn sideways
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(600);
  await shot("upright");
  report(await page.isVisible("#turn"), "held upright asks to turn the phone");

  // Wait for the computer's part, if it's still going
  await computerPart;

  const wrong = results.filter(ok => !ok).length;
  console.log(results.length - wrong + " OK, " + wrong + " wrong");
  console.log(errors.join("\n") || "no errors");
  if (closeAtEnd) {
    await browser.close();
    process.exit(wrong ? 1 : 0);
  }
  console.log("Window left open: close it to finish");
  await new Promise(resolve => browser.on("disconnected", resolve));
})();
