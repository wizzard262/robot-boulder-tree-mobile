// Plays the phone controls in a visible browser pretending to be a phone held sideways (844x390, touch),
// takes screenshots and prints what happened and any page errors.
//   node tools/phone-shot.js <number> [--close]     e.g. node tools/phone-shot.js 02
// Fingers are sent as real touch events, so the page sees what a phone would send.
// The window stays open at the end so you can look (close it to finish), unless --close is given.
// It borrows Playwright from ..\harrier-carrier-playwright-tests
const path = require("path");
const { chromium } = require(path.join(__dirname, "..", "..", "harrier-carrier-playwright-tests", "node_modules", "playwright"));

const PHONE = { width: 844, height: 390 };

(async () => {
  const num = process.argv[2] || "02";
  const closeAtEnd = process.argv.includes("--close");
  const browser = await chromium.launch({ headless: false, slowMo: 40, args: ["--autoplay-policy=no-user-gesture-required"] });
  const phone = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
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

  // The start card with the touch words
  await page.goto(file);
  await page.waitForTimeout(2000);
  await shot("start");
  const touchWords = await page.isVisible("#start ul.touch-only");
  const mouseWords = await page.isVisible("#start ul.mouse-only");
  report(touchWords && !mouseWords, "start card shows the touch words, not the mouse words");
  await page.tap("#play");
  await page.waitForTimeout(1500);
  await shot("level-1");
  report(await page.evaluate(() => Play.touchMode()), "phone controls are on");
  report(await page.isVisible("#absorb-button") && await page.isVisible("#transfer-button") && await page.isVisible("#look-pad"), "ABSORB, TREE/ROCK/ROBOT/TRANSFER and LOOK show");
  // LOOK a quarter of the way in from the left, ABSORB a quarter in from the right, the build buttons in the middle between them
  const middleOf = box => box.x + box.width / 2;
  const lookBox = await page.locator("#look-pad").boundingBox();
  const absorbBox = await page.locator("#absorb-button").boundingBox();
  const barBox = await page.locator("#build-bar").boundingBox();
  report(Math.abs(middleOf(lookBox) - PHONE.width * 0.25) < 3, "LOOK's middle is 25% across: " + Math.round(middleOf(lookBox)));
  report(Math.abs(middleOf(absorbBox) - PHONE.width * 0.75) < 3, "ABSORB's middle is 75% across: " + Math.round(middleOf(absorbBox)));
  report(Math.abs(middleOf(barBox) - PHONE.width / 2) < 3, "the build buttons are in the middle: " + Math.round(middleOf(barBox)));
  report(barBox.x > lookBox.x + lookBox.width && barBox.x + barBox.width < absorbBox.x, "the build buttons sit between LOOK and ABSORB without touching");
  const pictures = await page.evaluate(() => Array.prototype.map.call(document.querySelectorAll("#build-bar .build svg use"), use => use.getAttribute("href")).join(" "));
  report(pictures === "#icon-tree #icon-rock #icon-robot #icon-transfer", "each build button shows its picture: " + pictures);
  const pauseBox = await page.locator("#pause-button").boundingBox();
  report(pauseBox && pauseBox.x > PHONE.width - 150 && pauseBox.y < 60, "Pause is top right");
  const tutorialStep = async () => (await page.textContent("#tutorial .count")) + " | " + (await page.textContent("#tutorial .step"));
  const firstStep = await tutorialStep();
  report(await page.isVisible("#tutorial") && firstStep.includes("STEP 1 OF 6") && firstStep.includes("drag"), "level 1 shows the tutorial's first step in touch words: " + firstStep);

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

  // A finger held still in the middle doesn't turn
  await finger("touchStart", [{ x: 422, y: 195, id: 1 }]);
  const stillBefore = await page.evaluate(() => Play.looking().yaw);
  await page.waitForTimeout(600);
  const stillAfter = await page.evaluate(() => Play.looking().yaw);
  await finger("touchEnd", []);
  report(Math.abs(stillAfter - stillBefore) < 0.001, "a finger held still in the middle doesn't turn: yaw " + stillBefore.toFixed(3) + " -> " + stillAfter.toFixed(3));

  // The LOOK pad held and pushed right turns right (yaw goes down)
  const pad = await page.locator("#look-pad").boundingBox();
  const padX = pad.x + pad.width / 2;
  const padY = pad.y + pad.height / 2;
  await finger("touchStart", [{ x: padX, y: padY, id: 3 }]);
  await finger("touchMove", [{ x: padX + pad.width / 2, y: padY, id: 3 }]);
  const padBefore = await page.evaluate(() => Play.looking().yaw);
  await page.waitForTimeout(800);
  await shot("look-pad");
  const padAfter = await page.evaluate(() => Play.looking().yaw);
  await finger("touchEnd", []);
  report(padAfter < padBefore - 0.3, "LOOK pushed right turns right: yaw " + padBefore.toFixed(2) + " -> " + padAfter.toFixed(2));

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
  report(secondStep.includes("STEP 2 OF 6") && secondStep.includes("ABSORB"), "looking around ticks off step 1: " + secondStep);

  // Point the cross in the middle at the ground of a square with a tree on it
  const pointed = await page.evaluate(size => {
    const g = Play.game;
    const trees = g.allThings().filter(t => t.kind === "tree" && g.topOn(t.x, t.z) === t);
    const offsets = [[3, 0], [-3, 0], [0, 3], [0, -3], [3, 3], [-3, -3], [3, -3], [-3, 3]];
    for (const tree of trees) {
      const ground = g.squareGround(tree.x, tree.z);
      for (const [ox, oz] of offsets) {
        // Turn so that spot is under the cross, then check the cross really is on that square's ground
        Play.lookAt({ x: ground.x + ox, y: ground.y, z: ground.z + oz });
        const look = Play.looking();
        Play.camera.rotation.set(look.tilt, look.yaw, 0);
        Play.camera.updateMatrixWorld();
        const middle = Play.hitAt(size.width / 2, size.height / 2);
        if (middle && !middle.thing && middle.tileX === tree.x && middle.tileZ === tree.z) return { x: tree.x, z: tree.z };
      }
    }
    return null;
  }, PHONE);
  report(!!pointed, "found a tree's ground to point at: " + JSON.stringify(pointed));
  await page.waitForTimeout(400);
  await shot("pointing");

  // Hold ABSORB: the tree is absorbed (worth 1)
  if (pointed) {
    const box = await page.locator("#absorb-button").boundingBox();
    const energyBefore = await page.evaluate(() => Play.game.player.energy);
    await finger("touchStart", [{ x: box.x + box.width / 2, y: box.y + box.height / 2, id: 2 }]);
    await page.waitForTimeout(400);
    await shot("absorbing");
    await page.waitForTimeout(1200);
    await finger("touchEnd", []);
    const energyAfter = await page.evaluate(() => Play.game.player.energy);
    const said = await page.textContent("#message");
    report(energyAfter === energyBefore + 1, "holding ABSORB took the tree: energy " + energyBefore + " -> " + energyAfter + (said ? " (said: " + said + ")" : ""));
    report(!(await page.getAttribute("#absorb-button", "class")).includes("held"), "letting go of ABSORB lets the button go");
    const thirdStep = await tutorialStep();
    report(thirdStep.includes("STEP 3 OF 6") && thirdStep.includes("ROBOT"), "absorbing a tree ticks off step 2: " + thirdStep);
  }

  // The cross on the now bare square: ROBOT is greyed out (energy 1), TREE isn't; tap TREE
  if (pointed) {
    await page.waitForTimeout(300);
    const treeOff = await page.getAttribute('#build-bar [data-kind="tree"]', "class");
    const robotOff = await page.getAttribute('#build-bar [data-kind="robot"]', "class");
    const transferOff = await page.getAttribute("#transfer-button", "class");
    report(!treeOff.includes("off") && !robotOff.includes("off") && transferOff.includes("off"), "on bare ground with 11 energy: TREE and ROBOT ready, TRANSFER greyed out (no robot there)");
    await page.tap('#build-bar [data-kind="tree"]');
    await page.waitForTimeout(500);
    const top = await page.evaluate(spot => { const t = Play.game.topOn(spot.x, spot.z); return t ? t.kind : null; }, pointed);
    report(top === "tree", "TREE made a tree there: " + top);
    await shot("made-tree");
    report((await tutorialStep()).includes("STEP 3 OF 6"), "making a tree is not making a robot: still step 3");

    // With too little energy ROBOT greys out
    await page.evaluate(() => { Play.game.player.energy = 2; });
    await page.waitForTimeout(200);
    const robotPoor = await page.getAttribute('#build-bar [data-kind="robot"]', "class");
    report(robotPoor.includes("off"), "with 2 energy ROBOT is greyed out");

    // Absorb it back, make a robot there, and TRANSFER from its ground (the cross still on the ground, not the robot)
    await page.evaluate(spot => {
      const g = Play.game;
      g.drainTop(spot.x, spot.z);
      g.player.energy = 10;
      g.make("robot", { tileX: spot.x, tileZ: spot.z });
      const ground = g.squareGround(spot.x, spot.z);
      const offsets = [[3, 0], [-3, 0], [0, 3], [0, -3], [3, 3], [-3, -3], [3, -3], [-3, 3]];
      for (const [ox, oz] of offsets) {
        Play.lookAt({ x: ground.x + ox, y: ground.y, z: ground.z + oz });
        const look = Play.looking();
        Play.camera.rotation.set(look.tilt, look.yaw, 0);
        Play.camera.updateMatrixWorld();
        const middle = Play.hitAt(window.innerWidth / 2, window.innerHeight / 2);
        if (middle && !middle.thing && middle.tileX === spot.x) return;
      }
    }, pointed);
    await page.waitForTimeout(400);
    const transferReady = !(await page.getAttribute("#transfer-button", "class")).includes("off");
    report(transferReady, "with the cross on a robot's square, TRANSFER is ready");
    await page.tap("#transfer-button");
    await page.waitForTimeout(600);
    const inIt = await page.evaluate(spot => { const t = Play.game.topOn(spot.x, spot.z); return !!t && t.owned; }, pointed);
    report(inIt, "TRANSFER moved into the robot on that square");
    await shot("transferred");
  }

  // Finish the tutorial by hand (Guardian absorbed, a robot on his square, moved in): well done, then level 2
  await page.evaluate(() => {
    const g = Play.game;
    const t = g.target;
    for (let i = 0; i < 5; i++) g.drainTop(t.x, t.z);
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
  report(levelNow === 2 && await page.isVisible("#tutorial"), "level 2 follows, with the well-done words still up for a while (level " + levelNow + ")");

  // Pause (top right) shows the touch words and Change level; the level picker fits the short screen
  await page.tap("#pause-button");
  await page.waitForTimeout(400);
  await shot("paused");
  report(await page.isVisible("#pause-cover .touch-only") && !(await page.isVisible("#pause-cover .mouse-only")), "pause shows the touch words");
  report(await page.isVisible("#levels-button"), "pause shows Change level");
  await page.tap("#levels-button");
  await page.waitForTimeout(400);
  await shot("levels");
  const picker = await page.locator("#picker").boundingBox();
  report(picker && picker.y >= 0 && picker.y + picker.height <= PHONE.height, "level picker opens over the pause and fits the screen");
  await page.tap("#picker button");
  await page.waitForTimeout(600);
  report(!(await page.evaluate(() => Play.game.paused)) && !(await page.isVisible("#pause-cover")), "picking a level carries on playing");

  // Held upright: asked to turn sideways
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(600);
  await shot("upright");
  report(await page.isVisible("#turn"), "held upright asks to turn the phone");

  // A computer (no touch): no thumb buttons, mouse words on the start card
  const computer = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const desk = await computer.newPage();
  desk.on("pageerror", e => errors.push("computer: " + e.message));
  await desk.goto(file);
  await desk.waitForTimeout(1500);
  report(await desk.isVisible("#start ul.mouse-only") && !(await desk.isVisible("#absorb-button")), "on a computer: mouse words and no thumb buttons");
  await desk.close();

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
