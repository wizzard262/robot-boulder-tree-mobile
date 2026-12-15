// Takes screenshots of the game in a visible browser, plays a few moves and prints any page errors.
//   node tools/shot.js <number> [--close]     e.g. node tools/shot.js 01
// The window stays open at the end so you can look (close it to finish), unless --close is given.
// It borrows Playwright from ..\harrier-carrier-playwright-tests
const path = require("path");
const { chromium } = require(path.join(__dirname, "..", "..", "harrier-carrier-playwright-tests", "node_modules", "playwright"));

(async () => {
  const num = process.argv[2] || "01";
  const closeAtEnd = process.argv.includes("--close");
  const browser = await chromium.launch({ headless: false, slowMo: 40, args: ["--autoplay-policy=no-user-gesture-required"] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  const file = "file:///" + path.join(__dirname, "..", "index.html").replace(/\\/g, "/");
  const shot = async name => page.screenshot({ path: path.join(__dirname, "..", "screenshots", num + "-" + name + ".png") });

  // The start card
  await page.goto(file);
  await page.waitForTimeout(2000);
  await shot("start");
  await page.click("#play");
  await page.mouse.move(800, 450);
  await page.waitForTimeout(1500);
  await shot("level-1");

  // Look at the Guardian on the top square
  await page.evaluate(() => {
    const g = Play.game;
    Play.lookAt({ x: g.target.top.x, y: g.target.top.y + 3, z: g.target.top.z });
  });
  await page.waitForTimeout(800);
  await shot("guardian");

  // Make a robot on a higher square the player can see, then move into it and look round
  const made = await page.evaluate(() => {
    const g = Play.game;
    const start = g.startTile;
    const tiles = g.flatTiles.filter(t => t.height > start.height && !g.isTakenOrTarget(t.x, t.z));
    tiles.sort((a, b) => b.height - a.height);
    for (const t of tiles) {
      const result = g.make("robot", { tileX: t.x, tileZ: t.z });
      if (result.ok) return { tile: t, robot: g.topOn(t.x, t.z).id };
    }
    return null;
  });
  console.log("made robot:", JSON.stringify(made));
  if (made) {
    await page.evaluate(id => {
      const g = Play.game;
      const robot = g.allThings().find(t => t.id === id);
      Play.lookAt({ x: robot.foot.x, y: robot.foot.y + 2, z: robot.foot.z });
    }, made.robot);
    await page.waitForTimeout(600);
    await shot("made-robot");
    const moved = await page.evaluate(id => {
      const g = Play.game;
      const robot = g.allThings().find(t => t.id === id);
      return g.transfer(robot);
    }, made.robot);
    console.log("moved in:", JSON.stringify(moved));
    await page.waitForTimeout(1000);
    await shot("moved");
  }

  // Find, on screen, a tree (some of its ground in sight) and a bare flat square
  const spots = await page.evaluate(() => {
    const g = Play.game;
    let tree = null, bare = null;
    for (let y = 200; y < 820 && !(tree && bare); y += 12) {
      for (let x = 100; x < 1500 && !(tree && bare); x += 12) {
        const hit = Play.hitAt(x, y);
        if (!hit) continue;
        if (!tree && hit.thing && hit.thing.kind === "tree" && g.playerSeesGroundOf(hit.thing.x, hit.thing.z)) tree = { x, y };
        if (!bare && !hit.thing && hit.tileX && hit.flat && !g.topOn(hit.tileX, hit.tileZ)) bare = { x, y };
      }
    }
    return { tree, bare };
  });
  console.log("spots:", JSON.stringify(spots));

  // Hold the left button on the tree itself: it is absorbed
  if (spots.tree) {
    const before = await page.evaluate(() => Play.game.player.energy);
    await page.mouse.move(spots.tree.x, spots.tree.y);
    await page.waitForTimeout(300);
    await shot("pointing-at-tree");
    await page.mouse.down();
    await page.waitForTimeout(1600);
    await page.mouse.up();
    const after = await page.evaluate(() => Play.game.player.energy);
    const said = await page.textContent("#message");
    console.log("absorbed by holding the button: energy " + before + " -> " + after + (said ? " (said: " + said + ")" : ""));
  }

  // Right click on a bare flat square: the make menu
  if (spots.bare) {
    await page.mouse.move(spots.bare.x, spots.bare.y);
    await page.waitForTimeout(300);
    await page.mouse.click(spots.bare.x, spots.bare.y, { button: "right" });
    await page.waitForTimeout(600);
    await shot("menu");
    await page.click("#menu button:nth-child(1)");
    await page.waitForTimeout(600);
    const made = await page.evaluate(() => Play.game.allThings().length);
    console.log("picked Tree from the menu; things now " + made);
    await shot("made-tree");
  }

  // Let the watchers work for a while, then pause
  await page.waitForTimeout(4000);
  await page.keyboard.press("p");
  await page.waitForTimeout(500);
  await shot("paused");
  await page.keyboard.press("p");

  // Level 7 (three sentries) from the level picker's game call, looking at the nearest sentry
  await page.evaluate(() => {
    const g = Play.game;
    g.best = 8;
    g.pickLevel(7);
    const sentry = g.watchers[1].thing;
    Play.lookAt({ x: sentry.foot.x, y: sentry.foot.y + 3, z: sentry.foot.z });
  });
  await page.waitForTimeout(3000);
  await shot("level-7");

  // From high above, looking down on the hatching where the watchers look
  await page.evaluate(() => {
    const g = Play.game;
    g.player.eye = { x: 152, y: 230, z: 330 };
    Play.lookAt({ x: 152, y: 0, z: 140 });
  });
  await page.waitForTimeout(800);
  await shot("hatching");

  // Win: absorb the Guardian by hand, make a robot on the target and move in
  const win = await page.evaluate(() => {
    const g = Play.game;
    g.startLevel(1);
    const t = g.target;
    for (let i = 0; i < 5; i++) g.drainTop(t.x, t.z);
    g.player.energy = 20;
    g.player.eye = { x: t.top.x + 20, y: t.top.y + 12, z: t.top.z + 20 };
    const made = g.make("robot", { tileX: t.x, tileZ: t.z });
    Play.lookAt({ x: t.top.x, y: t.top.y + 25, z: t.top.z });
    return made;
  });
  console.log("robot on target:", JSON.stringify(win));
  await page.evaluate(() => {
    const g = Play.game;
    const robot = g.topOn(g.target.x, g.target.z);
    g.transfer(robot);
    Play.look(Play.camera.rotation.y, 0.25);
  });
  await page.waitForTimeout(3500);
  await shot("fireworks");

  console.log(errors.join("\n") || "no errors");
  if (closeAtEnd) {
    await browser.close();
    return;
  }
  console.log("Window left open: close it to finish");
  await new Promise(resolve => browser.on("disconnected", resolve));
})();
