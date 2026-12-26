// film-kit: opens the real game in a visible browser with a pretend clock (tools/film-page.js), and saves pictures
// and video clips of it, with the game's own sounds mixed in. Used by tools/make-store-art.js and tools/make-videos.js.
// Borrows Playwright from ..\harrier-carrier-playwright-tests, and ffmpeg from Python's imageio-ffmpeg
// (python -m pip install --user imageio-ffmpeg), or set FFMPEG to your own copy.
const fs = require("fs");
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const { chromium } = require(path.join(__dirname, "..", "..", "harrier-carrier-playwright-tests", "node_modules", "playwright"));

const ROOT = path.join(__dirname, "..");
const FPS = 30;
const FRAME_MS = 1000 / FPS;
const RATE = 44100;

// A phone held sideways, as 1920 x 1080 pictures
const PHONE = { width: 896, height: 504, scale: 15 / 7 };

// Hides the version, the help line and (for landscape-only shots) everything else drawn over the game
const TIDY = "#version, #help { display: none !important; } .film-press { filter: brightness(1.5); transform: scale(0.93); }";
const BARE = "#top-words, #banner, #tutorial, #reticle, button.corner, #build-bar, #absorb-button, #overview, #zoom-label { display: none !important; }";

// The words over a clip, in the start card's yellow with a dark edge
const CAPTION = "#film-caption { position: fixed; left: 0; right: 0; top: 17%; z-index: 60; text-align: center; font: 900 46px 'Segoe UI Black', 'Segoe UI', sans-serif; color: #e2d65c; -webkit-text-stroke: 7px #141428; paint-order: stroke fill; }"
  + " #film-caption.big { font-size: 84px; } #film-caption small { display: block; font-size: 32px; color: #fff; }";

function ffmpegPath() {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  return execFileSync("python", ["-c", "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())"]).toString().trim();
}

// A visible browser that keeps drawing even when its window is covered
function openBrowser() {
  const flags = ["--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"];
  return chromium.launch({ headless: false, args: flags });
}

// Opens the game past its start card, every level unlocked, on the given screen
async function openGame(browser, screen, options) {
  const settings = options || {};
  const context = await browser.newContext({ viewport: { width: screen.width, height: screen.height }, deviceScaleFactor: screen.scale, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  page.errors = [];
  page.on("pageerror", error => page.errors.push(error.message));
  await page.addInitScript({ path: path.join(__dirname, "film-page.js") });
  await page.addInitScript(() => localStorage.setItem("robotBoulderTreeMobile.bestLevel", "50"));
  await page.goto("file:///" + path.join(ROOT, "index.html").replace(/\\/g, "/"));
  await page.addStyleTag({ content: TIDY + CAPTION + (settings.bare ? BARE : "") });
  await page.evaluate(() => { document.documentElement.requestFullscreen = null; Film.catchSounds(); Play.start(); Film.skip(3, 33); });
  return page;
}

// Picks a level in the level picker, which shows it turning round from above
async function showOverview(page, level) {
  await page.evaluate(n => {
    Play.openLevelPicker();
    document.querySelectorAll("#picker button")[n - 1].click();
    Film.skip(2, 33);
  }, level);
}

// Picks a level and goes straight in
async function enterLevel(page, level) {
  await showOverview(page, level);
  await page.evaluate(() => { document.getElementById("overview-start").click(); Film.skip(2, 33); });
}

// Puts words over the picture (null takes them away)
async function setCaption(page, words) {
  await page.evaluate(given => {
    const old = document.getElementById("film-caption");
    if (old) old.remove();
    if (!given) return;
    const label = document.createElement("div");
    label.id = "film-caption";
    label.className = given.big ? "big" : "";
    label.textContent = given.text;
    if (given.small) {
      const small = document.createElement("small");
      small.textContent = given.small;
      label.appendChild(small);
    }
    document.body.appendChild(label);
  }, words);
}

// Goes on this many seconds with no pictures, a bit at a time so the browser stays responsive
async function skipSeconds(page, seconds) {
  let left = Math.round(seconds * FPS);
  while (left > 0) {
    const some = Math.min(60, left);
    await page.evaluate(([count, ms]) => Film.skip(count, ms), [some, FRAME_MS]);
    left -= some;
  }
}

// Saves this many seconds as a silent clip, and returns the sounds heard in it, timed from its start
async function recordClip(page, seconds, file) {
  const count = Math.round(seconds * FPS);
  const encoder = spawn(ffmpegPath(), ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
    "-vf", "scale=1920:1080:out_color_matrix=bt709:out_range=tv", "-c:v", "libx264", "-preset", "fast", "-crf", "17", "-pix_fmt", "yuv420p",
    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", file]);
  let trouble = "";
  encoder.stderr.on("data", words => { trouble += words; });
  const finished = new Promise(resolve => encoder.on("close", resolve));
  const cdp = await page.context().newCDPSession(page);
  const from = await page.evaluate(() => { return { at: Film.seconds, sounds: Film.sounds.length }; });

  // For each frame: move the game on, take its picture, hand it to ffmpeg
  for (let n = 0; n < count; n++) {
    await page.evaluate(ms => Film.tick(ms), FRAME_MS);
    const shot = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 95, optimizeForSpeed: true });
    if (!encoder.stdin.write(Buffer.from(shot.data, "base64"))) await new Promise(resolve => encoder.stdin.once("drain", resolve));
  }
  encoder.stdin.end();
  if (await finished !== 0) throw new Error("ffmpeg: " + trouble);
  if (page.errors.length) throw new Error("page: " + page.errors.join("; "));
  const sounds = await page.evaluate(start => Film.sounds.slice(start), from.sounds);
  return { file: file, seconds: count / FPS, sounds: sounds.map(sound => Object.assign({}, sound, { at: sound.at - from.at })) };
}

// Reads a 16-bit WAV as one channel of numbers from -1 to 1
function readWav(file) {
  const bytes = fs.readFileSync(file);
  let at = 12;
  let channels = 1;
  let rate = RATE;
  while (at < bytes.length) {
    const name = bytes.toString("ascii", at, at + 4);
    const size = bytes.readUInt32LE(at + 4);
    if (name === "fmt ") { channels = bytes.readUInt16LE(at + 10); rate = bytes.readUInt32LE(at + 12); }
    if (name === "data") {
      const samples = new Float32Array(Math.floor(size / 2 / channels));
      for (let i = 0; i < samples.length; i++) samples[i] = bytes.readInt16LE(at + 8 + i * 2 * channels) / 32768;
      return { samples: samples, rate: rate };
    }
    at += 8 + size + (size % 2);
  }
  throw new Error("no sound in " + file);
}

// How loud each sound is in the game (js/sound.js)
const VOLUME = { suck: 0.6, blow: 0.6, beam: 0.7, fireworks: 0.5, win: 0.7, grind: 0.8, guardiansuck: 0.7, buzz: 0.5 };

// Mixes the sounds (and music, if given) into a WAV this many seconds long
function mixSounds(sounds, seconds, file, music) {
  const mix = new Float32Array(Math.round(seconds * RATE));
  const loaded = {};
  const load = name => loaded[name] || (loaded[name] = readWav(path.join(ROOT, "sounds", name + ".wav")));

  // Adds one sound: from here, at this speed and loudness, until the end (going round again if looped)
  const add = (wav, from, until, speed, loud, looped) => {
    const step = speed * wav.rate / RATE;
    const first = Math.max(0, Math.round(from * RATE));
    const last = Math.min(mix.length, Math.round(until * RATE));
    for (let i = first; i < last; i++) {
      let place = (i - Math.round(from * RATE)) * step;
      if (looped) place %= wav.samples.length;
      if (place >= wav.samples.length) break;
      mix[i] += wav.samples[Math.floor(place)] * loud;
    }
  };

  // The buzz runs until the next word about it; everything else plays once
  const inOrder = sounds.slice().sort((a, b) => a.at - b.at);
  inOrder.forEach((sound, i) => {
    if (sound.buzz === undefined) { add(load(sound.name), sound.at, seconds, 1, VOLUME[sound.name], false); return; }
    if (!sound.buzz) return;
    const next = inOrder.slice(i + 1).find(other => other.buzz !== undefined);
    add(load("buzz"), sound.at, next ? next.at : seconds, sound.pitch, VOLUME.buzz * 0.6, true);
  });
  if (music) add(readWav(music), 0, seconds, 1, 0.55, false);

  // Turn it all down if it's too loud anywhere, and fade the last second
  let loudest = 0;
  for (const sample of mix) loudest = Math.max(loudest, Math.abs(sample));
  const turnDown = loudest > 0.95 ? 0.95 / loudest : 1;
  const bytes = Buffer.alloc(44 + mix.length * 2);
  bytes.write("RIFF", 0); bytes.writeUInt32LE(36 + mix.length * 2, 4); bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(RATE, 24); bytes.writeUInt32LE(RATE * 2, 28); bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36); bytes.writeUInt32LE(mix.length * 2, 40);
  for (let i = 0; i < mix.length; i++) {
    const fade = Math.min(1, (mix.length - i) / RATE);
    bytes.writeInt16LE(Math.round(mix[i] * turnDown * fade * 32767), 44 + i * 2);
  }
  fs.writeFileSync(file, bytes);
}

// Runs ffmpeg and complains if it fails
function ffmpeg(args) {
  execFileSync(ffmpegPath(), ["-y", "-loglevel", "error"].concat(args), { stdio: ["ignore", "inherit", "inherit"] });
}

module.exports = { ROOT, FPS, PHONE, openBrowser, openGame, showOverview, enterLevel, setCaption, skipSeconds, recordClip, mixSounds, ffmpeg };
