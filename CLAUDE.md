# Climb Unseen (Robot Boulder Tree, phone version)

- **On screen and on the phone the game is called Climb Unseen** (Steve, v16, 2026-12-30). The repo, web address, privacy page and code keep Robot Boulder Tree; `tests/store.test.js` checks the names players see

- **This is the phone version** (repo `robot-boulder-tree-mobile`, made 2026-12-12 as a copy of `robot-boulder-tree` with its history). Remote `pc` is the computer version: fetch only, never push to it (its push address is disabled). Rule fixes from there can be merged across with `git fetch pc` then `git merge pc/main`
- It still plays with a mouse on a computer; touch controls switch on for a touch screen (`body.touch`)
- Later: an Android app wrapper for Google Play, the same way as Harrier Carrier and Showdown (a .NET Android WebView over these files). Never use the word "Sentinel" in the store title, icon, description or keywords

- Steve's game, ported from the Roblox version (`C:\DEV\SentinelRoblox`, live on Roblox as Robot_Boulder_Tree) to plain JavaScript in the browser, 2026-12-06
- Our own game in the style of the C64 classic *The Sentinel*: climb a tiled landscape by absorbing energy without being seen by the watchers. Own name, look and levels; mechanics only
- After every prompt about the game, add a short summary of it to [PROMPTS.md](PROMPTS.md) (spelling fixed), with any assumptions made
- Phone check: `node tools/phone-shot.js <number>` (visible browser pretending to be a phone held sideways, 844x390 with touch; sends real touch events: drag, hold ABSORB, MAKE menu, level picker, pause, held upright, and a computer without touch; prints OK/WRONG lines; `--close` to shut it and exit with an error if anything is wrong)
- Level check: `node tools/check-levels.js [numbers] [--save]` plays each level with the real rules but no watchers looking, and prints whether it can be won and the least energy left in hand on the safest route, building no more than 8 squares away (`MAX_REACH=12` to change) (`SHOW_PATH=1` prints the moves; `START_ENERGY=15` tries another start). Slow: a few seconds to two minutes a level
- Watchers-awake check: `node tools/play-levels.js 27-50 --games 100 --vary` has a pretend player play whole games by the real rules at a person's speed, with the watchers looking, draining and turning (about 2 minutes; fewer games is quicker). The level check above has the watchers **asleep**, so it only shows the climb and the energy work out
- After each change, save numbered screenshots in `screenshots/` with `node tools/shot.js <number>` (visible browser; borrows Playwright from `..\harrier-carrier-playwright-tests`; plays a few moves, prints page errors; the window stays open, add `--close` to shut it)
- The moving-into-a-robot sound (`sounds/beam.wav`, v6) is a sparkling sci-fi shimmer made by `python tools/make-beam.py` (numpy); the other sounds are still the Roblox game's
- The harriercarrier.com home page pictures (one half each for the Roblox and browser games, shown side by side with a comic zigzag between them): `node tools/make-banner.js` saves them in `screenshots/banner/` (1272x900 PNG); the website keeps webp copies (1272 and 764 wide) in `assets/robot_boulder_tree_*_half*.webp`
- The version (`Version.NUMBER` in `js/rules.js`, shown bottom right, and `?v=` on every script link in `index.html`) goes up by 1 with each change that goes live. Browser v1 = Roblox v3 (separate numbering)

## Tests

- `node tests/rules.test.js` (energy, stacking, watchers' rules, the 25 levels getting harder, the tutorial's steps, pause clock, saved progress, shapes)
- `node tests/landscape.test.js` (landscape rules; **the Roblox game's eight levels checked against its own numbers** in `tests/fixtures/roblox-levels.json`, kept in the test as `ROBLOX_LEVELS`; every one of the 25 levels has room for its guards)
- `node tests/levels.test.js` (every level can be won with at least 5 energy to spare, never building more than 8 squares away or on more than 5 boulders, and no square as high as the start is a dead end (`tools/step-check.js`): plays again the route `tools/check-levels.js` found, kept in `tests/fixtures/level-routes.json`; after changing a level, the landscape or the rules, run `node tools/check-levels.js <numbers> --save`)
- `node tests/players.test.js` (the pretend player of `tools/play-levels.js`: wins easy levels, gets absorbed, plays by the same rules as the real game)
- `node tests/touch.test.js` (phone controls' sums: drag to look, the tilt limit, the reticle in the middle, edge turning, the phone's view and pinch zoom)
- `node tests/overview.test.js` (the camera going round a level before it starts)
- `node tests/aim.test.js` (a moved aim or a still one; the forgiving aim)
- `node tests/store.test.js` (the Google Play pictures, words and videos are there and fit Play's limits)
- `node tests/game.test.js` (sight lines, absorbing, making, moving, the watchers draining, hatching, cover, turning, pause, winning, level picker, the sleeping Guardian on the tutorial, turn times). Most tests play level 2 (`PLAIN`), the old level 1
- Add words to run only matching tests: `node tests/game.test.js "absorb"`

## Layout

Plain JavaScript, classic scripts loaded in order (no modules, no `fetch`), so it runs straight from the file; three.js r128 is a local copy in `js/three.min.js` (was cdnjs until v14, changed so the Google Play app works offline). The Google Play app is in `android/` (see README)

| File | What |
|---|---|
| `js/landscape.js` | Height map, tile shapes, top tile, flat tiles: a line-for-line port of `Landscape.luau` (grids count from 1 like Luau, so the numbers match) |
| `js/rules.js` | Energy, Scenery, Guardian, Levels (25), Tutorial, Pause, Progress, Version: ports of the shared Luau modules, plus the phone version's levels and tutorial |
| `js/shapes.js` | Polyhedra (rock, cones, tubes, tapered boxes) |
| `js/geometry.js` | World positions (same studs as Roblox: 8-stud squares, 4-stud steps, corner at 24,0,24) and **our own sight lines** (Roblox used its physics raycasts) |
| `js/game.js` | Everything that happens, no drawing: stacks, absorbing, making, moving, watchers as a state machine on a game clock, levels, pause, saving. Events to the screen through `game.on` |
| `js/models.js` | three.js drawing: landscape, things, hatching overlay, target, fireworks |
| `js/aim.js` | Whether the player moved their aim, or the thing under it just changed shape |
| `js/sun-image.js` | The sun's picture |
| `js/sound.js` | The WAV sounds in `sounds/`: the Roblox game's own, plus the beam and win sounds made here |
| `js/touch.js` | The phone controls' sums, no page: how far a drag turns the view, edge turning, the phone's view and pinch zoom, the middle of the screen |
| `js/overview.js` | The sums for the camera going round a level before it starts |
| `js/main.js` | The screen (port of `PlayerView.client.luau`): camera, reticle, menus, level picker, pause, input (mouse and touch) |

## Rules changed on v7 (2026-12-15, the same in the phone and computer versions; Roblox still has the old ones)

- Absorbing: point at a thing itself, or at its square's ground. Either way some of that ground must be in sight (`playerSeesGroundOf` tries 49 spots; the robot's, rock's or tree's own shape can hide some, never all from above). A still aim keeps absorbing the same square while the things on it change shape (`js/aim.js`); move the aim to sweep on
- Moving into a robot: with the pointer on the robot it always works, however high its pile; from its square or rocks, any part of it in sight will do (`playerSeesRobot`)
- The watchers needn't see the ground: any part of a rock or robot (the player's too) will do (`watcherSeesThing`: foot, middle or head). Whole-square cover still applies
  - What he sees goes down to **one tree**, a point every 2 seconds, each point planted as a tree on a random empty square (`Guardian.wantsStack`)
  - He takes only what he sees of a stack: a robot on a rock he can't see goes down to a tree on that rock, and the rock stays
  - So hatching (ground he sees) doesn't show every danger: a robot's head can stick up into his view from a clear square
- Energy shows as little trees at the top, 30 to a row, no number
- The level's watchers show as a row of little icons under or beside the energy (v19), one each; an absorbed one gets a red cross, from the left. `game.js` sends `"watchers" {left, total}` at the start of a level and as each one goes (`tellWatchers`); `showWatchers` in `main.js` draws them
- Starting any level, the same one too, always clears the "A WATCHER SEES YOU!" warning and its buzz first (`startLevel`, v19)
- Sounds: `sounds/win.wav` ("Dash", picked by Steve) is a power-up tune made by `python tools/make-win.py`, played with the fireworks; the buzz climbs an octave and a half over the last 10 energy (`Guardian.buzzPitch`). The sound tools share `tools/soundkit.py`
- The sun is Swooping Simulator's Sun King picture (`js/sun-image.js`, a copy), low in the sky on the side the light comes from

## Names and energy changed on v9 (2026-12-18, phone version only)

- On screen the Guardian and the guards are all just **watchers** (Steve, v12; on v9 to v11 they were the Overseer and his Lookouts). The code still says `guardian` and `guard` (kinds, `Rules.Guardian`, the sounds), as the rules tell them apart: the Guardian stands on the top square
- The level picker lists each level as "10: 3 watchers" (`Levels.listing`, v12), and the banner says "LEVEL 10 OF 25: 3 WATCHERS"; the tutorial adds "(tutorial)". Each row stays on one line: the box is as wide as its longest row and scrolls
- Every level starts with **15 energy** (was 10): with 10, level 10 left 1 energy spare on its safest route and level 21 none, so one look from a watcher ended them
- Level 16 has a new seed (1963; 1948 couldn't be won at all)
- v11: **ledges** and **new landscapes** (Steve got high on level 15 and had nowhere to go: only lower squares in sight). See "Ledges and steps up" below

## Building on tall piles and a forgiving aim (v10, 2026-12-18, phone version only)

- Making something needs the top it would stand on in sight **or some of the square's ground** (`playerSeesGroundOf`): a pile of rocks taller than the eyes hides its own top, and that used to say "can't see". Moving into a robot works the same way: pointed at, any part of it in sight, or its square's ground in sight
- **Forgiving aim** (`Aim.forgivingHit` in `js/aim.js`): when the reticle's middle lands on a slope, the sky or an edge wall, the screen tries spots up to 12 px above and below (and 6 px to each side), 3 px apart, nearest first, and takes the first flat square or thing. A far square seen edge-on is only a few pixels high. The lit-up square shows what was picked

## Ledges and steps up (v11, 2026-12-18, phone version only)

- **Ledges** (`Landscape.addLedges`, called by `Landscape.forLevel`, which the game uses instead of `generate`): every tile with no flat square within 2 squares has its corners lifted to its highest one, then cliffs are smoothed as usual. `generate` itself still matches the Roblox game
- **Steps up** (Steve: "it should not take more than 5 boulders to get the next step up"; distance matters less): `node tools/step-check.js [numbers]` checks that from the start square, and every flat square as high as it, there's a way to the top where each step needs a pile of at most 5 boulders on a square within 10 that you can see. Going down or across on the way is fine. Low pits below the start are allowed. `node tools/step-check.js find <level> <first seed> <how many>` lists seeds that pass
- Only levels 1, 8, 13 and 20 kept their seeds; the rest were picked with `find`, the climb from start to top growing from about 12 to 25 steps (so the Roblox seeds are gone from this version)
- `tools/check-levels.js` now also never uses a pile over 5 boulders (`MAX_ROCKS`); `NO_LEDGES=1` tries the landscapes without ledges
- **Winning needs every watcher absorbed** (Steve): moving onto the top square wins only once the Guardian and every guard are gone (`Game.winIfDone`); with some left it says "Absorb every watcher to win: N left", and absorbing the last one while on the top square wins. The checker and the level test play to that rule
- **Guards at a spread of heights** (Steve: "put some lower, some half the height up"): `Levels.spreadGuardSquares` puts each in turn on the free square nearest a share of the height from the lowest flat square to the top (`Levels.GUARD_HEIGHTS`: 0.5, 0.8, 0.55, 0.7, 0.45, 0.85), still spread 6 apart and away from the edge and the Guardian. `Levels.guardSquares` (the highest squares, the Roblox way) is kept for the Roblox test
- **The top square is the only highest place** (Steve, v12): `Landscape.raiseTop`, called last by `Landscape.forLevel`, lifts the top square one step when any other point of the landscape, sloping squares included, is as high (20 of the 25 levels). A test checks all 25
- **Three sets of landscape colours** (Steve picked them from twelve, v12): original (yellow and blue), coral (coral and turquoise) and glow (aqua, purple and pink), in `Levels.COLOURS`; each level's `colours` says which, a shuffled mix that is the same every time you play, never two alike in a row, level 1 the original
- **A level turns round from above before it starts** (Steve, v12): after picking one, and for the next one after a win, until START (or Enter); Change level opens the picker over it. The player's robot has a green arrow and each watcher a red one, the hatching shows, and the game's clock stands still. After being absorbed the level starts straight away, as before. Sums in `js/overview.js`, the rest in `js/main.js` (`openOverview`, `closeOverview`, `turnOverview`)
- **Every watcher is worth 4** (Steve, v12; the Guardian on the top square was 5). The tutorial says to destroy all the watchers and finish on the highest point
- Routes for 24 levels were found again after that (`tests/fixtures/level-routes.json`); level 14's landscape didn't change and its old route still wins. Its search takes over 8 minutes, so run levels side by side and leave that one out unless its landscape changes
- Level 25's seed became 25169 when the guards moved (its start square had become a dead end)

## How it differs from the Roblox version

- One player (no server); `game.js` does what the server scripts did
- Sight lines: the landscape is two triangles a square; for the player each thing is a few round shapes just inside its drawn outline; for the watchers each tree, rock and robot is a box filling its whole square, as tall as the thing (same rule as Roblox's blocker boxes)
- Hatching is per sloped triangle (Roblox did it per wedge, two per triangle)
- Saved progress is in the browser (`localStorage` key `robotBoulderTreeMobile.bestLevel`; its own key, as both versions share the github.io address) instead of Roblox's DataStore
- Hiding the browser tab pauses (Roblox paused on its Esc menu); coming back carries on if hiding paused it
- A start card with the controls and a Play button, because browsers won't play sound before a click
- The start square can differ from Roblox's on some levels, as the sight stand-ins are close to but not exactly Roblox's meshes

## 25 levels and the tutorial (v3)

- Level 1 is the **tutorial**: low hills (14), lots of trees, no guards, and the Guardian **asleep** (he never looks, turns or drains). A box top left shows seven steps (look around, absorb a tree, make a robot, move into it, make a tree to hide behind (v7), absorb the Guardian, finish), in mouse or touch words; each is ticked off when first done, in any order (`Rules.Tutorial`). Winning finishes it whatever was skipped. Finishing it shows "well done" with a warning that from now on the Guardian turns; it stays up for 12 seconds on level 2
- Levels 2 to 25 get harder step by step: hills 20 → 32, trees 30% → 8%, guards 0 → 6, and each watcher's turn time 30 → 16 seconds (`turnSeconds`, new). Levels 2, 3, 5, 6, 8, 9 and 11 are the old eight's seeds; the others were picked so the climb from the start to the top grows from about 12 to 25 steps
- Saved progress uses its own key, as both versions share the github.io address

## Phone controls (v2, changed in v4)

- One finger dragged across the landscape turns the view (the landscape moves with the finger); the reticle stays in the middle
- v4: a dragging finger held in the outer **15%** of the screen keeps turning, as if still dragging (faster nearer the edge). A side only counts once the finger has been clear of its band in that drag, so a finger put down near an edge and dragged away doesn't turn the wrong way
- v7: the LOOK pad is gone; dragging is the only way to look. **Everything to press is in the right half** (ABSORB's middle at 87.5% across, the build buttons from the middle of the screen up to it), so the whole left half is free to drag
- Hold **ABSORB** (round, bottom right) to absorb the square or thing under the reticle; drag with another finger while holding to sweep
- v4: **TREE (1), ROCK (2), ROBOT (3), TELEPORT** along the bottom (v6: each a small picture in the game's colours with its name and cost under it; the pictures are SVG symbols at the top of `index.html`), act straight away on the square under the reticle (MAKE and its menu are gone on phones). Each is greyed out when it can't be used there (or can't be afforded); a tap on a grey one says why
- v12: the button says **TELEPORT** (was TRANSFER; Steve's word). The code still says `transfer`
- v4: **TELEPORT** works pointing at the robot, the ground of its square or the rocks under it (`game.choicesOn`); the computer's right-click menu now offers Move into robot the same way
- v4: **Pause is top right**, on phones and computers; the pause cover has **Change level** (the Levels button is gone). Picking a level carries on playing
- v5: **Zoom** (replaces v4's magnifier, which didn't work well): a phone's view is **45°** tall (a computer's 70°), so far-off squares are bigger; **two fingers pinch** to zoom in up to 4× more and back out ("ZOOM ×n" under Pause while zoomed). A finger left from a pinch doesn't turn; edge turning slows down while zoomed
- Play goes full screen and locks sideways where the browser allows (not on an iPhone); held upright, a cover asks to turn the phone
- A real mouse moving turns the touch controls off again (laptops with touch screens)

## 50 levels and shaped landscapes (v14, 2026-12-25)

- Steve: 50 levels, the last 10 harder than level 25 was; some landscapes with a mountain in the middle, long valleys, several pillar mountains, one a spiral path round a central mountain, some early ones quite flat
- A level can have `shape` (`central`, `valleys`, `pillars`, `spiral`) in `Levels.LIST`: `Landscape.generateShaped` lays the shape (a 0 to 1 height share per point) under smaller random hills, then rounds the heights down to **terraces 4 steps apart** (`Landscape.TERRACE_STEPS`). The terraces are what make shaped levels climbable: smooth steep shapes left steps too tall for 5 boulders, or brows you couldn't see over. Levels without a shape are the old hills, unchanged
- Levels 3 and 4 are now quite flat (max height 10 and 12); 26 to 40 are as hard as 25 was, with mixed shapes; 41 to 50 have 7 or 8 guards, fewer trees (0.07 to 0.05), quicker turns (14 to 11 seconds), higher tops (35 to 36); 40 is the spiral
- v15 (2026-12-29): levels 27, 31, 35, 39, 42, 46, 47, 49 and 50 got new landscapes with more places to hide, as the pretend player hardly ever won them with the watchers awake; same watchers, trees and turn times. Picked with `node tools/find-level.js <level> --wins 25` (how many games in 100 it should win). 49 is plain hills now, not pillars
- New levels' seeds come from `node tools/find-level.js <level>`: tries 150 seeds, keeps those passing the step check with room for the guards, plays the longest climbs first, and prints the first won with 5+ spare. Then `node tools/check-levels.js <level> --save`

## Next

- Steve plays it and says what to change
- Try it on a real phone; then the Google Play app
- Ideas carried over from Roblox: proper 2-player, polish; VR (WebXR) was the original browser idea
