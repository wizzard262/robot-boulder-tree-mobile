// Tests that the Google Play pictures, words and videos are all there and fit Play's limits.
// Run: node tests/store.test.js
const fs = require("fs");
const path = require("path");
const { test, check, finish } = require("./kit.js");

const STORE = path.join(__dirname, "..", "store");
const listing = fs.readFileSync(path.join(STORE, "listing.md"), "utf8");

// A PNG's width and height, from its header
function sizeOf(name) {
  const bytes = fs.readFileSync(path.join(STORE, name));
  return bytes.readUInt32BE(16) + "x" + bytes.readUInt32BE(20);
}

// The words under a heading, up to the next one
function under(heading) {
  const after = listing.split("## " + heading)[1];
  return after.slice(after.indexOf("\n")).split("\n## ")[0].trim();
}

test("the icon and feature graphic are the sizes Play asks for", function () {
  check(sizeOf("icon-512.png") === "512x512", sizeOf("icon-512.png"));
  check(sizeOf("feature-graphic.png") === "1024x500", sizeOf("feature-graphic.png"));
});

// For each kind of screen: eight pictures (Play's most), all one size, each under 8 MB
for (const [screen, size] of [["phone", "1920x1080"], ["tablet7", "1920x1080"], ["tablet10", "2560x1440"]]) {
  test("eight " + screen + " screenshots at " + size, function () {
    for (let n = 1; n <= 8; n++) {
      const name = screen + "-" + n + ".png";
      check(sizeOf(name) === size, name + " is " + sizeOf(name));
      check(fs.statSync(path.join(STORE, name)).size < 8 * 1024 * 1024, name + " is over 8 MB");
    }
  });
}

test("the name, short and full descriptions fit", function () {
  const name = listing.match(/App name \(max 30\) \| ([^(|]+)/)[1].trim();
  check(name.length <= 30, name.length + " letters in the name");
  check(under("Short description").length <= 80, under("Short description").length + " letters in the short description");
  check(under("Full description").length <= 4000, under("Full description").length + " letters in the full description");
});

test("the words Play shows never say Sentinel", function () {
  const words = under("Short description") + under("Full description");
  check(!/sentinel/i.test(words), "Sentinel is in the listing");
});

test("the three videos are there", function () {
  for (const name of ["trailer", "short", "level-9-gameplay"]) {
    const file = path.join(STORE, "videos", "climb-unseen-" + name + ".mp4");
    check(fs.statSync(file).size > 1000000, name + " looks empty");
  }
});

// The name players see must match the Google Play name, everywhere it is shown
test("the start screen and the phone's icon say Climb Unseen, never the old name", function () {
  const REPO = path.join(__dirname, "..");
  // Each file that shows the name, and the words that show it
  const places = [
    ["index.html", "<h1>CLIMB UNSEEN</h1>"],
    ["index.html", "<title>Climb Unseen</title>"],
    ["android/MainActivity.cs", 'Label = "Climb Unseen"'],
    ["android/Properties/AndroidManifest.xml", 'android:label="Climb Unseen"'],
    ["android/Resources/values/Strings.xml", ">Climb Unseen<"],
  ];
  for (const [file, words] of places) {
    const text = fs.readFileSync(path.join(REPO, file), "utf8");
    check(text.includes(words), file + " doesn't have " + words);
    check(!/robot boulder tree/i.test(text), file + " still says Robot Boulder Tree");
  }
  // The store's own description uses the same name
  check(!/robot boulder tree/i.test(under("Full description")), "the store description still says Robot Boulder Tree");
});

finish();
