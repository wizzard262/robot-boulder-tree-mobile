// make-videos: the store and YouTube videos, filmed from the real game in a visible browser, saved in store/videos/
//   node tools/make-videos.js                  all of them (a few minutes)
//   node tools/make-videos.js trailer short gameplay     only the ones named
//   trailer    1920 x 1080, about 40 seconds, with words and music: the Google Play preview video
//   short      1080 x 1920, about 25 seconds: YouTube Shorts and the like
//   gameplay   1920 x 1080: level 9 played from start to win, no words, only the game's own sounds
// Run python tools/make-music.py first if trailer-music.wav is missing. The clips are filmed several at a time.
const fs = require("fs");
const os = require("os");
const path = require("path");
const kit = require("./film-kit.js");
const routes = require("./film-routes.json");

const OUT = path.join(kit.ROOT, "store", "videos");
const MUSIC = path.join(OUT, "trailer-music.wav");
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), "climb-unseen-"));
const AT_ONCE = 5;

// ---------------------------------------------------------------------------
// The shots: each says how to get there, how long to film and the words over it
// ---------------------------------------------------------------------------

// A level turning round from above, with nothing over it but the words
function fromAbove(level, seconds, words) {
  return { seconds: seconds, words: words, bare: true, open: page => kit.showOverview(page, level) };
}

// The pretend player on a level, filmed from this moment in its play
function playing(level, from, seconds, words) {
  return {
    seconds: seconds,
    words: words,
    open: async page => {
      await kit.enterLevel(page, level);
      await page.evaluate(route => { Film.script = Film.playRoute(route); }, routes[level]);
      await kit.skipSeconds(page, from);
    },
  };
}

// Close to a watcher, who has turned to face you
function watcherClose(level, seconds, words) {
  return {
    seconds: seconds,
    words: words,
    bare: true,
    open: async page => {
      await kit.enterLevel(page, level);
      await page.evaluate(() => { Film.standNearTop(2, 3, 1); Film.watcherFacesPlayer(); Film.script = Film.lookAcross(0.12, 0.03, 9); });
    },
  };
}

const SHOTS = {
  title: fromAbove(40, 4, { big: true, text: "CLIMB UNSEEN", small: "Robot Strategy" }),
  build: playing(3, 12.2, 6, { text: "You can't walk. So you build." }),
  absorb: playing(3, 22, 4, { text: "Absorb the land for energy" }),
  watcher: watcherClose(26, 3, { text: "The watchers are turning" }),
  seen: playing(9, 56, 5, { text: "Don't let them see you" }),
  mountain: fromAbove(26, 1.8, { text: "50 levels" }),
  valleys: fromAbove(27, 1.8, { text: "Long valleys" }),
  pillars: fromAbove(29, 1.8, { text: "Pillar mountains" }),
  spiral: fromAbove(34, 1.8, { text: "Great peaks" }),
  win: playing(9, 74.8, 5.7, { text: "Absorb them all. Take the summit." }),
  end: fromAbove(37, 4, { big: true, text: "CLIMB UNSEEN", small: "50 levels · Plays offline" }),
};
const TRAILER = ["title", "build", "absorb", "watcher", "seen", "mountain", "valleys", "pillars", "spiral", "win", "end"];

// The short's shots: the same moments with no words on the picture; the words go on the tall card round it
const SHORT = ["title", "build", "watcher", "seen", "win", "end"].map(name => {
  SHOTS["s-" + name] = Object.assign({}, SHOTS[name], { words: null, card: SHOTS[name].words.big ? SHOTS[name].words.small : SHOTS[name].words.text });
  return "s-" + name;
});

// The whole of level 9: from above, then the play cut into pieces that are filmed side by side
const GAMEPLAY_SECONDS = 82;
const PIECE = 10;
const GAMEPLAY = ["g-above"];
SHOTS["g-above"] = { seconds: 5, open: page => kit.showOverview(page, 9) };
for (let from = 0; from < GAMEPLAY_SECONDS; from += PIECE) {
  const name = "g-" + from;
  SHOTS[name] = playing(9, from, Math.min(PIECE, GAMEPLAY_SECONDS - from), null);
  GAMEPLAY.push(name);
}

// ---------------------------------------------------------------------------
// Filming and joining
// ---------------------------------------------------------------------------

// Films every shot named, several at a time, each in its own page; returns the clips by name
async function filmAll(names) {
  const clips = {};
  const waiting = names.slice();
  const browser = await kit.openBrowser();

  // Each worker takes the next shot until there are none
  const work = async () => {
    while (waiting.length > 0) {
      const name = waiting.shift();
      const shot = SHOTS[name];
      const page = await kit.openGame(browser, kit.PHONE, { bare: shot.bare });
      await shot.open(page);
      await kit.setCaption(page, shot.words);
      clips[name] = await kit.recordClip(page, shot.seconds, path.join(WORK, name + ".mp4"));
      await page.context().close();
      console.log("filmed " + name);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));

  // Each of the short's clips goes on its own tall card
  for (const name of names.filter(name => SHOTS[name].card)) await putOnCard(browser, clips[name], SHOTS[name].card);
  await browser.close();
  return clips;
}

// Puts a clip in the middle of a tall card (1080 x 1920) with the game's name above it and these words below
async function putOnCard(browser, clip, words) {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  await page.setContent(`<style>
    body { margin: 0; height: 1920px; background: linear-gradient(#2a3f8f, #141428 45%, #141428 60%, #3a1746); text-align: center; font-family: "Segoe UI Black", "Segoe UI", sans-serif; font-weight: 900; }
    div { position: absolute; left: 60px; right: 60px; color: #e2d65c; line-height: 1.1; }
  </style><div style="top:290px;font-size:150px">CLIMB<br>UNSEEN</div><div style="top:1360px;font-size:92px;color:#fff">${words}</div>`);
  const card = clip.file.replace(".mp4", ".png");
  await page.screenshot({ path: card });
  await page.close();
  const tall = clip.file.replace(".mp4", "-tall.mp4");
  kit.ffmpeg(["-loop", "1", "-framerate", String(kit.FPS), "-i", card, "-i", clip.file, "-filter_complex", "[1]scale=1080:-2[game];[0][game]overlay=0:(H-h)/2:shortest=1",
    "-c:v", "libx264", "-preset", "fast", "-crf", "17", "-pix_fmt", "yuv420p", tall]);
  clip.file = tall;
}

// Joins clips into one video with their sounds, and music if asked
function join(clips, names, file, music) {
  const list = path.join(WORK, path.basename(file) + ".txt");
  fs.writeFileSync(list, names.map(name => "file '" + clips[name].file.replace(/\\/g, "/") + "'").join("\n"));

  // Each clip's sounds, moved on by the length of the clips before it
  let length = 0;
  const sounds = [];
  for (const name of names) {
    const clip = clips[name];
    for (const sound of clip.sounds) sounds.push(Object.assign({}, sound, { at: sound.at + length }));
    length += clip.seconds;
    // A buzz never runs on into another shot, unless it's one play cut into pieces
    if (music) sounds.push({ at: length - 0.001, buzz: false, pitch: 1 });
  }
  const wav = path.join(WORK, path.basename(file) + ".wav");
  kit.mixSounds(sounds, length, wav, music);

  kit.ffmpeg(["-f", "concat", "-safe", "0", "-i", list, "-i", wav].concat(["-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", path.join(OUT, file)]));
  console.log("saved " + file + ", " + length.toFixed(1) + " seconds");
}

(async () => {
  const asked = process.argv.slice(2);
  const wants = name => asked.length === 0 || asked.includes(name);
  fs.mkdirSync(OUT, { recursive: true });

  // Every shot needed, once each
  const names = new Set();
  if (wants("trailer")) TRAILER.forEach(name => names.add(name));
  if (wants("short")) SHORT.forEach(name => names.add(name));
  if (wants("gameplay")) GAMEPLAY.forEach(name => names.add(name));
  const clips = await filmAll(Array.from(names));

  if (wants("trailer")) join(clips, TRAILER, "climb-unseen-trailer.mp4", MUSIC);
  if (wants("short")) join(clips, SHORT, "climb-unseen-short.mp4", MUSIC);
  if (wants("gameplay")) join(clips, GAMEPLAY, "climb-unseen-level-9-gameplay.mp4", null);

  // The work folder is this run's own
  fs.rmSync(WORK, { recursive: true });
})().catch(error => { console.error(error); process.exit(1); });
