# Robot Boulder Tree (phone version)

- **This is the phone version** (repo `robot-boulder-tree-mobile`, made 2026-12-12 as a copy of `robot-boulder-tree` with its history). Remote `pc` is the computer version: fetch only, never push to it (its push address is disabled). Rule fixes from there can be merged across with `git fetch pc` then `git merge pc/main`
- It still plays with a mouse on a computer; touch controls switch on for a touch screen (`body.touch`)
- Later: an Android app wrapper for Google Play, the same way as Harrier Carrier and Showdown (a .NET Android WebView over these files). Never use the word "Sentinel" in the store title, icon, description or keywords

- Steve's game, ported from the Roblox version (`C:\DEV\SentinelRoblox`, live on Roblox as Robot_Boulder_Tree) to plain JavaScript in the browser, 2026-12-06
- Our own game in the style of the C64 classic *The Sentinel*: climb a tiled landscape by absorbing energy without being seen by the watchers. Own name, look and levels; mechanics only
- After every prompt about the game, add a short summary of it to [PROMPTS.md](PROMPTS.md) (spelling fixed), with any assumptions made
- Phone check: `node tools/phone-shot.js <number>` (visible browser pretending to be a phone held sideways, 844x390 with touch; sends real touch events: drag, hold ABSORB, MAKE menu, level picker, pause, held upright, and a computer without touch; prints OK/WRONG lines; `--close` to shut it and exit with an error if anything is wrong)
- After each change, save numbered screenshots in `screenshots/` with `node tools/shot.js <number>` (visible browser; borrows Playwright from `..\harrier-carrier-playwright-tests`; plays a few moves, prints page errors; the window stays open, add `--close` to shut it)
- The moving-into-a-robot sound (`sounds/beam.wav`, v6) is a sparkling sci-fi shimmer made by `python tools/make-beam.py` (numpy); the other sounds are still the Roblox game's
- The harriercarrier.com home page pictures (one half each for the Roblox and browser games, shown side by side with a comic zigzag between them): `node tools/make-banner.js` saves them in `screenshots/banner/` (1272x900 PNG); the website keeps webp copies (1272 and 764 wide) in `assets/robot_boulder_tree_*_half*.webp`
- The version (`Version.NUMBER` in `js/rules.js`, shown bottom right, and `?v=` on every script link in `index.html`) goes up by 1 with each change that goes live. Browser v1 = Roblox v3 (separate numbering)

## Tests

- `node tests/rules.test.js` (energy, stacking, watchers' rules, the 25 levels getting harder, the tutorial's steps, pause clock, saved progress, shapes)
- `node tests/landscape.test.js` (landscape rules; **the Roblox game's eight levels checked against its own numbers** in `tests/fixtures/roblox-levels.json`, kept in the test as `ROBLOX_LEVELS`; every one of the 25 levels has room for its sentries)
- `node tests/touch.test.js` (phone controls' sums: drag to look, the tilt limit, the reticle in the middle, edge turning, the LOOK pad, the phone's view and pinch zoom)
- `node tests/game.test.js` (sight lines, absorbing, making, moving, the watchers draining, hatching, cover, turning, pause, winning, level picker, the sleeping Guardian on the tutorial, turn times). Most tests play level 2 (`PLAIN`), the old level 1
- Add words to run only matching tests: `node tests/game.test.js "absorb"`

## Layout

Plain JavaScript, classic scripts loaded in order (no modules, no `fetch`), so it runs straight from the file; three.js r128 from cdnjs.

| File | What |
|---|---|
| `js/landscape.js` | Height map, tile shapes, top tile, flat tiles: a line-for-line port of `Landscape.luau` (grids count from 1 like Luau, so the numbers match) |
| `js/rules.js` | Energy, Scenery, Guardian, Levels (25), Tutorial, Pause, Progress, Version: ports of the shared Luau modules, plus the phone version's levels and tutorial |
| `js/shapes.js` | Polyhedra (rock, cones, tubes, tapered boxes) |
| `js/geometry.js` | World positions (same studs as Roblox: 8-stud squares, 4-stud steps, corner at 24,0,24) and **our own sight lines** (Roblox used its physics raycasts) |
| `js/game.js` | Everything that happens, no drawing: stacks, absorbing, making, moving, watchers as a state machine on a game clock, levels, pause, saving. Events to the screen through `game.on` |
| `js/models.js` | three.js drawing: landscape, things, hatching overlay, target, fireworks |
| `js/sound.js` | The Roblox game's own WAV sounds in `sounds/` |
| `js/touch.js` | The phone controls' sums, no page: how far a drag turns the view, edge turning, the LOOK pad, the phone's view and pinch zoom, the middle of the screen |
| `js/main.js` | The screen (port of `PlayerView.client.luau`): camera, reticle, menus, level picker, pause, input (mouse and touch) |

## How it differs from the Roblox version

- One player (no server); `game.js` does what the server scripts did
- Sight lines: the landscape is two triangles a square; for the player each thing is a few round shapes just inside its drawn outline; for the watchers each tree, rock and robot is a box filling its whole square, as tall as the thing (same rule as Roblox's blocker boxes)
- Hatching is per sloped triangle (Roblox did it per wedge, two per triangle)
- Saved progress is in the browser (`localStorage` key `robotBoulderTreeMobile.bestLevel`; its own key, as both versions share the github.io address) instead of Roblox's DataStore
- Hiding the browser tab pauses (Roblox paused on its Esc menu); coming back carries on if hiding paused it
- A start card with the controls and a Play button, because browsers won't play sound before a click
- The start square can differ from Roblox's on some levels, as the sight stand-ins are close to but not exactly Roblox's meshes

## 25 levels and the tutorial (v3)

- Level 1 is the **tutorial**: low hills (14), lots of trees, no sentries, and the Guardian **asleep** (he never looks, turns or drains). A box top left shows six steps (look around, absorb a tree, make a robot, move into it, absorb the Guardian, finish), in mouse or touch words; each is ticked off when first done, in any order (`Rules.Tutorial`). Finishing it shows "well done" with a warning that from now on the Guardian turns; it stays up for 12 seconds on level 2
- Levels 2 to 25 get harder step by step: hills 20 → 32, trees 30% → 8%, sentries 0 → 6, and each watcher's turn time 30 → 16 seconds (`turnSeconds`, new). Levels 2, 3, 5, 6, 8, 9 and 11 are the old eight's seeds; the others were picked so the climb from the start to the top grows from about 12 to 25 steps
- Saved progress uses its own key, as both versions share the github.io address

## Phone controls (v2, changed in v4)

- One finger dragged across the landscape turns the view (the landscape moves with the finger); the reticle stays in the middle
- v4: a dragging finger held in the outer **15%** of the screen keeps turning, as if still dragging (faster nearer the edge). A side only counts once the finger has been clear of its band in that drag, so a finger put down near an edge and dragged away doesn't turn the wrong way
- v4: **LOOK** pad, bottom left (v6: its middle a quarter of the way in from the left): hold and push; it works like a joystick (push right = turn right, push up = look up), faster the further it's pushed. v5: 60% as fast (54° a second at the rim)
- Hold **ABSORB** (round, bottom right; v6: its middle a quarter of the way in from the right) to absorb the square under the reticle; drag with another finger while holding to sweep
- v4: **TREE (1), ROCK (2), ROBOT (3), TRANSFER** along the bottom (v6: in the middle, between LOOK and ABSORB, each a small picture in the game's colours with its name and cost under it; the pictures are SVG symbols at the top of `index.html`), act straight away on the square under the reticle (MAKE and its menu are gone on phones). Each is greyed out when it can't be used there (or can't be afforded); a tap on a grey one says why
- v4: **TRANSFER** works pointing at the robot, the ground of its square or the rocks under it (`game.choicesOn`); the computer's right-click menu now offers Move into robot the same way
- v4: **Pause is top right**, on phones and computers; the pause cover has **Change level** (the Levels button is gone). Picking a level carries on playing
- v5: **Zoom** (replaces v4's magnifier, which didn't work well): a phone's view is **45°** tall (a computer's 70°), so far-off squares are bigger; **two fingers pinch** to zoom in up to 4× more and back out ("ZOOM ×n" under Pause while zoomed). A finger left from a pinch doesn't turn; edge turning and LOOK slow down while zoomed
- Play goes full screen and locks sideways where the browser allows (not on an iPhone); held upright, a cover asks to turn the phone
- A real mouse moving turns the touch controls off again (laptops with touch screens)

## Next

- Steve plays it and says what to change
- Try it on a real phone; then the Google Play app
- Ideas carried over from Roblox: proper 2-player, polish; VR (WebXR) was the original browser idea
