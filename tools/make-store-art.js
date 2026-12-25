// make-store-art: the Google Play pictures, taken from the real game in a visible browser, saved in store/
//   node tools/make-store-art.js [--close]
//   icon-source.png   a close look at a watcher on his top square (python tools/make-icons.py turns it into the app icons)
//   feature-graphic.png  1024 x 500, a level seen from above with the name across it
//   phone-1.png to phone-4.png  1920 x 1080, the game as played on a phone held sideways
// It borrows Playwright from ..\harrier-carrier-playwright-tests
const path = require("path");
const { chromium } = require(path.join(__dirname, "..", "..", "harrier-carrier-playwright-tests", "node_modules", "playwright"));

// Where the pictures go
const STORE = path.join(__dirname, "..", "store");

// Hides everything drawn over the game (energy, words, buttons), for the pictures that are only the landscape
const NO_SCREEN = "#top-words, #banner, #help, #version, #tutorial, #reticle, button.corner, #build-bar, #absorb-button, #overview { display: none !important; }";

// Opens the game in a page of this size with every level unlocked, past the start card
async function openGame(browser, width, height, touch) {
  const page = await browser.newPage({ viewport: { width: width, height: height }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
  await page.addInitScript(() => localStorage.setItem("robotBoulderTreeMobile.bestLevel", "50"));
  await page.goto("file:///" + path.join(__dirname, "..", "index.html").replace(/\\/g, "/"));
  await page.waitForTimeout(1500);
  if (touch) await page.tap("#play");
  else await page.click("#play");
  await page.waitForTimeout(500);
  return page;
}

// Starts a level and goes straight in (no overview)
async function playLevel(page, number) {
  await page.evaluate(n => {
    const picker = document.getElementById("picker");
    if (picker) picker.hidden = true;
    Play.game.startLevel(n);
  }, number);
  await page.waitForTimeout(600);
  const start = await page.$("#overview-start");
  if (start && await start.isVisible()) await start.click();
  await page.waitForTimeout(800);
}

// Puts the player in a new robot on a flat square this many squares from the top (nearest first), a little lower,
// looking at the watcher's lens
async function standNearTop(page, nearest, farthest) {
  await page.evaluate(([nearest, farthest]) => {
    const g = Play.game;
    const target = g.target;
    const squares = g.flatTiles.filter(t => {
      const apart = Math.max(Math.abs(t.x - target.x), Math.abs(t.z - target.z));
      return apart >= nearest && apart <= farthest && t.height < target.height && !g.isTakenOrTarget(t.x, t.z);
    });
    squares.sort((a, b) => b.height - a.height);
    const watcher = g.watchers[0].thing;
    for (const square of squares) {
      const robot = g.addThing("robot", square.x, square.z);
      g.enterBody(robot, watcher.foot);
      Play.lookAt({ x: watcher.foot.x, y: watcher.foot.y + 4, z: watcher.foot.z });
      return;
    }
  }, [nearest, farthest]);
}

(async () => {
  const closeAtEnd = process.argv.includes("--close");
  const browser = await chromium.launch({ headless: false, slowMo: 20 });

  // The icon's source: a watcher on his top square, close up, from a little below
  const iconPage = await openGame(browser, 800, 800, false);
  await iconPage.addStyleTag({ content: NO_SCREEN });
  await playLevel(iconPage, 26);
  await standNearTop(iconPage, 2, 3);
  await iconPage.waitForTimeout(800);
  await iconPage.screenshot({ path: path.join(STORE, "icon-source.png") });

  // The feature graphic: a level turning round from above, with nothing over it
  const featurePage = await openGame(browser, 1024, 500, false);
  await featurePage.addStyleTag({ content: NO_SCREEN });
  await featurePage.evaluate(() => { document.getElementById("picker").hidden = true; Play.game.startLevel(40); });
  await featurePage.waitForTimeout(600);
  await featurePage.evaluate(() => { Play.openLevelPicker(); });
  await featurePage.waitForTimeout(300);
  const button = await featurePage.$("#picker button:has-text('40:')");
  if (button) await button.click();
  await featurePage.waitForTimeout(4000);
  await featurePage.screenshot({ path: path.join(STORE, "feature-source.png") });

  // The phone pictures: as played, sideways, at full HD
  const phone = await openGame(browser, 1920, 1080, true);
  const shots = [
    { level: 2, name: "phone-1" },
    { level: 26, name: "phone-2" },
    { level: 29, name: "phone-3" },
    { level: 40, name: "phone-4" },
  ];
  for (const shot of shots) {
    await playLevel(phone, shot.level);
    // Look at the top square, where the watcher stands
    await phone.evaluate(() => {
      const g = Play.game;
      Play.lookAt({ x: g.target.top.x, y: g.target.top.y + 3, z: g.target.top.z });
    });
    await phone.waitForTimeout(1200);
    await phone.screenshot({ path: path.join(STORE, shot.name + ".png") });
  }

  console.log("Saved in " + STORE);
  if (closeAtEnd) await browser.close();
})();
