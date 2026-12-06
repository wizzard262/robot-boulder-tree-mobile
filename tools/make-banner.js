// Makes the harriercarrier.com home page pictures for Robot Boulder Tree: one half-panel picture each for the
// browser game and the Roblox game, side by side on the home page with a comic zigzag between them.
//   node tools/make-banner.js
// Browser half: a staged view of this game (no screen text), with the title laid over it.
// Roblox half: the Roblox store thumbnail (..\..\..\SentinelRoblox\store\thumbnail.png), with the title laid over it.
// Each is saved 1272x900 and 764x540 as PNG in screenshots/banner/; the website's webp copies are made from them.
// The window stays open at the end so you can look (close it to finish), unless --close is given.
// It borrows Playwright from ..\harrier-carrier-playwright-tests
const path = require("path");
const fs = require("fs");
const { chromium } = require(path.join(__dirname, "..", "..", "harrier-carrier-playwright-tests", "node_modules", "playwright"));

// The size of one half-panel picture (53% of a 2400-wide panel, the panel's 900 height)
const WIDTH = 1272;
const HEIGHT = 900;

const OUT = path.join(__dirname, "..", "screenshots", "banner");
const ROBLOX_THUMBNAIL = path.join(__dirname, "..", "..", "..", "..", "SentinelRoblox", "store", "thumbnail.png");

// A file path as a file:// address
function fileUrl(file) {
  return "file:///" + file.replace(/\\/g, "/");
}

// The title card laid over a picture: side = "left" or "right" (which side the text sits on), tag = the small label,
// look = { filter, shade, accent, lineColour, top, edge (gap from the side), position (which part of the picture shows),
//         oneLine (the title on one line), titleSize, lineSize }
function titlePage(background, side, tag, look) {
  const align = side === "left" ? "left" : "right";
  const margin = look.edge || "70px";
  const edge = side === "left" ? "left: " + margin + ";" : "right: " + margin + ";";
  return `<!DOCTYPE html><html><head>
<link href="https://fonts.googleapis.com/css2?family=Russo+One&family=Rajdhani:wght@700&display=swap" rel="stylesheet">
<style>
  html, body { margin: 0; width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; }
  .bg { position: absolute; inset: 0; background: url("${background}") ${look.position || "center"} / cover; filter: ${look.filter}; }
  .shade { position: absolute; inset: 0; background: ${look.shade}; }
  .text { position: absolute; top: ${look.top}; ${edge} text-align: ${align}; }
  h1 { margin: 0; font: 400 ${look.titleSize || "118px"}/0.98 "Russo One", sans-serif; color: #fff; text-shadow: 0 6px 0 rgba(0,0,0,0.35), 0 0 30px rgba(0,0,0,0.5); }
  h1 .gold { color: ${look.accent}; }
  .line { margin-top: 26px; font: 700 ${look.lineSize || "40px"} "Rajdhani", sans-serif; letter-spacing: 3px; color: ${look.lineColour}; text-shadow: 0 3px 6px rgba(0,0,0,0.7); }
  .tag { display: inline-block; margin-top: 20px; padding: 8px 18px; font: 700 34px "Rajdhani", sans-serif; letter-spacing: 2px; color: #141428; background: ${look.accent}; border-radius: 6px; box-shadow: 0 4px 12px rgba(0,0,0,0.4); }
</style></head><body>
<div class="bg"></div><div class="shade"></div>
<div class="text">
  <h1>Robot${look.oneLine ? " " : "<br>"}<span class="gold">Boulder</span> Tree</h1>
  <div class="line">CLIMB. ABSORB. DON'T GET SEEN.</div>
  <div class="tag">${tag}</div>
</div>
</body></html>`;
}

// Saves a page as the full-size picture and the small copy
async function savePicture(browser, html, name) {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
  const htmlFile = path.join(OUT, name + ".html");
  fs.writeFileSync(htmlFile, html);
  await page.goto(fileUrl(htmlFile));
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(OUT, name + ".png") });
  await page.setViewportSize({ width: WIDTH, height: HEIGHT });
  await page.close();
  fs.unlinkSync(htmlFile);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const closeAtEnd = process.argv.includes("--close");
  const browser = await chromium.launch({ headless: false, slowMo: 20 });

  // --- The browser game: stage a view and shoot it with no screen text
  const game = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
  const errors = [];
  game.on("pageerror", e => errors.push(e.message));
  await game.goto(fileUrl(path.join(__dirname, "..", "index.html")));
  await game.waitForTimeout(1500);
  await game.click("#play");
  await game.addStyleTag({ content: "body > *:not(#view) { display: none !important; }" });
  await game.evaluate(() => {
    const g = Play.game;
    g.startLevel(1);
    g.setPaused(true);
    const w = g.watchers[0];
    const guardian = w.thing;
    const gf = guardian.foot;

    // Turn him to look out over the middle of the landscape
    guardian.facing = Math.atan2(-(g.middle.x - gf.x), -(g.middle.z - gf.z));
    const ahead = { x: -Math.sin(guardian.facing), z: -Math.cos(guardian.facing) };
    const side = { x: -ahead.z, z: ahead.x };

    // A few boulders and robots out in front of him, where he looks
    const inView = g.flatTiles.filter(t => {
      if (g.isTakenOrTarget(t.x, t.z)) return false;
      const d = { x: (t.x - guardian.x), z: (t.z - guardian.z) };
      const along = d.x * ahead.x + d.z * ahead.z;
      return along > 3 && along < 14 && Math.abs(d.x * side.x + d.z * side.z) < along * 0.8;
    });
    inView.slice(0, 5).forEach(function (t, i) {
      g.addThing("rock", t.x, t.z);
      if (i % 2 === 0) g.addThing("rock", t.x, t.z);
      if (i === 1 || i === 4) g.addThing("robot", t.x, t.z, guardian.facing + Math.PI);
    });

    // Stand behind his shoulder and above him, looking out the way he looks
    const eye = { x: gf.x - ahead.x * 16 + side.x * 7, y: gf.y + 13, z: gf.z - ahead.z * 16 + side.z * 7 };
    g.player.eye = eye;
    g.look(w);
    Play.lookAt({ x: gf.x + ahead.x * 60 - side.x * 6, y: gf.y - 20, z: gf.z + ahead.z * 60 - side.z * 6 });
  });
  await game.waitForTimeout(1500);
  const shotFile = path.join(OUT, "browser-view.png");
  await game.screenshot({ path: shotFile });
  await game.close();

  // --- Title cards over each picture
  const browserLook = { filter: "saturate(1.15) contrast(1.05)", shade: "linear-gradient(270deg, rgba(10,20,60,0.55), rgba(10,20,60,0) 60%)", accent: "#e2d65c", lineColour: "#ffffff", top: "90px" };
  await savePicture(browser, titlePage(fileUrl(shotFile), "right", "PLAY IN YOUR BROWSER", browserLook), "browser-half");
  const robloxLook = { filter: "none", shade: "linear-gradient(270deg, rgba(5,10,30,0.55), rgba(5,10,30,0) 62%)", accent: "#ffcf3a", lineColour: "#7ad8ff", top: "34px", edge: "170px", position: "0% center", oneLine: true, titleSize: "84px", lineSize: "34px" };
  await savePicture(browser, titlePage(fileUrl(ROBLOX_THUMBNAIL), "right", "A GAME ON ROBLOX", robloxLook), "roblox-half");

  console.log("Saved in " + OUT);
  console.log(errors.join("\n") || "no errors");
  if (closeAtEnd) {
    await browser.close();
    return;
  }
  console.log("Window left open: close it to finish");
  await new Promise(resolve => browser.on("disconnected", resolve));
})();
