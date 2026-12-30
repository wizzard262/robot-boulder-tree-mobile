# Climb Unseen (Robot Boulder Tree, phone version)

Climb. Absorb. Don't get seen.

A browser game in the style of the 1980s classic *The Sentinel*, ported from our Roblox game of the same name. You are a robot standing still on a hilly, tiled landscape. Absorb trees, boulders and robots for energy, build robots higher up and beam into them, until you have absorbed every watcher and taken the highest square. Stay out of the watchers' hatched views.

- Play: open `index.html` (it runs straight from the file), or https://wizzard262.github.io/robot-boulder-tree-mobile/
- 50 levels from easy to hard; level 1 is a tutorial with its one watcher asleep. Landscapes: rolling hills, quite flat plains (3 and 4), a great middle mountain, long valleys, pillar mountains and a spiral path round a peak (40)
- On a phone (held sideways): drag the landscape to look round, hold **ABSORB** to absorb what's under the cross, tap **TREE**, **ROCK** or **ROBOT** to make one there, **TELEPORT** to move into the robot on it. Pinch with two fingers to zoom in on far-off squares. **Pause** (top right) lets you change level
- Hold the left button on a thing, or its square, to absorb it (you must see its ground); right click to make a tree, boulder or robot, or to move into a robot; screen edges or arrow keys to turn; P to pause
- Tests: `node tests/rules.test.js`, `node tests/landscape.test.js`, `node tests/game.test.js`, `node tests/touch.test.js`, `node tests/aim.test.js`, `node tests/levels.test.js`, `node tests/overview.test.js`, `node tests/store.test.js`

## Google Play app (`android/`)

A .NET Android app (C#), built like Future City Battle: one full-screen WebView over this repo's own `index.html`, `css`, `js` and `sounds`, linked into the app at build time, so a game change only needs a rebuild. The app serves the files at `https://appassets.androidplatform.net/` (`android/GameFiles.cs`) so the `?v=` on the links and local storage work. three.js is a local copy (`js/three.min.js`, r128, MIT) so it works offline.

- Package `climb.unseen.robot.strategy`; store text and pictures in `store/` (`store/listing.md`)
- Try it on the emulator: `dotnet build android -c Debug -p:EmbedAssembliesIntoApk=true`, then `adb install -r` the `-Signed.apk` from `android/bin/Debug/net10.0-android`
- Release for Play: bump `ApplicationVersion` in `android/RobotBoulderTree.csproj`, then `powershell -File android/build-release.ps1` (signs with the Harrier Carrier upload key from Key Vault; needs `az login`)
- Store pictures and videos are in `store/` and `store/videos/`; how to remake each is at the top of `store/listing.md`. The Play Console answers and YouTube text are in `store/play-console.md`
- The screenshots and videos are filmed from the real game (`tools/film-kit.js`, `tools/film-page.js`): a pretend clock gives exact video frames, and a pretend player follows a winning route (`tools/film-routes.json`) with the real buttons and rules. Needs Playwright (from `..\harrier-carrier-playwright-tests`) and `python -m pip install --user imageio-ffmpeg`
