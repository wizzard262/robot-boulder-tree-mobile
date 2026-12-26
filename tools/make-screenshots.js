// make-screenshots: the Google Play screenshots, taken while the pretend player (tools/film-page.js) plays the real
// game by its real rules in a visible browser. Saved in store/:
//   phone-1.png to phone-8.png      1920 x 1080
//   tablet7-1.png to tablet7-8.png  1920 x 1080, laid out as on a 7-inch tablet
//   tablet10-1.png to tablet10-8.png  2560 x 1440, laid out as on a 10-inch tablet
//   node tools/make-screenshots.js
const path = require("path");
const kit = require("./film-kit.js");
const routes = require("./film-routes.json");

const STORE = path.join(kit.ROOT, "store");
const SCREENS = {
  phone: kit.PHONE,
  tablet7: { width: 1024, height: 576, scale: 1.875 },
  tablet10: { width: 1280, height: 720, scale: 2 },
};

// A level turning round from above, this many seconds in
function fromAbove(level, seconds) {
  return async page => { await kit.showOverview(page, level); await kit.skipSeconds(page, seconds); };
}

// The pretend player on a level: this many seconds after the nth time something happened (built, moved, watcher, won)
function playing(level, happened, nth, seconds) {
  return async page => {
    await kit.enterLevel(page, level);
    await page.evaluate(route => { Film.script = Film.playRoute(route); }, routes[level]);
    const count = () => page.evaluate(name => Film.marks.filter(mark => mark.name === name).length, happened);
    for (let n = 0; n < 1200 && await count() < nth; n++) await kit.skipSeconds(page, 0.1);
    if (await count() < nth) throw new Error("level " + level + ": never " + happened + " " + nth);
    await kit.skipSeconds(page, seconds);
  };
}

// Close to a watcher who has turned to face you
async function watcherClose(page) {
  await kit.enterLevel(page, 26);
  await kit.skipSeconds(page, 4.5);
  await page.evaluate(() => { Film.standNearTop(2, 3, 1); Film.watcherFacesPlayer(); });
  await kit.skipSeconds(page, 0.2);
}

const SHOTS = [
  playing(9, "built", 2, 0.3),
  fromAbove(40, 1),
  playing(9, "built", 5, -0.0),
  playing(3, "moved", 1, 0.4),
  watcherClose,
  playing(9, "moved", 4, 0.4),
  fromAbove(27, 2),
  playing(9, "won", 1, 1.6),
];

(async () => {
  const browser = await kit.openBrowser();

  // Each kind of screen side by side; its shots one after another
  await Promise.all(Object.keys(SCREENS).map(async name => {
    for (let i = 0; i < SHOTS.length; i++) {
      const page = await kit.openGame(browser, SCREENS[name]);
      await SHOTS[i](page);
      if (page.errors.length) throw new Error(page.errors.join("; "));
      await page.screenshot({ path: path.join(STORE, name + "-" + (i + 1) + ".png") });
      await page.context().close();
    }
  }));
  await browser.close();
  console.log("Saved in " + STORE);
})().catch(error => { console.error(error); process.exit(1); });
