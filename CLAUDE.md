# Robot Boulder Tree (phone version)

- **This is the phone version** (repo `robot-boulder-tree-mobile`, made 2026-12-12 as a copy of `robot-boulder-tree` with its history). Remote `pc` is the computer version: fetch only, never push to it (its push address is disabled). Rule fixes from there can be merged across with `git fetch pc` then `git merge pc/main`
- It still plays with a mouse on a computer; touch controls switch on for a touch screen (`body.touch`)
- Later: an Android app wrapper for Google Play, the same way as Harrier Carrier and Showdown (a .NET Android WebView over these files). Never use the word "Sentinel" in the store title, icon, description or keywords

- Steve's game, ported from the Roblox version (`C:\DEV\SentinelRoblox`, live on Roblox as Robot_Boulder_Tree) to plain JavaScript in the browser, 2026-12-06
- Our own game in the style of the C64 classic *The Sentinel*: climb a tiled landscape by absorbing energy without being seen by the watchers. Own name, look and levels; mechanics only
- After every prompt about the game, add a short summary of it to [PROMPTS.md](PROMPTS.md) (spelling fixed), with any assumptions made
- Phone check: `node tools/phone-shot.js <number>` (visible browser pretending to be a phone held sideways, 844x390 with touch; sends real touch events: drag, hold ABSORB, MAKE menu, level picker, pause, held upright, and a computer without touch; prints OK/WRONG lines; `--close` to shut it and exit with an error if anything is wrong)
- After each change, save numbered screenshots in `screenshots/` with `node tools/shot.js <number>` (visible browser; borrows Playwright from `..\harrier-carrier-playwright-tests`; plays a few moves, prints page errors; the window stays open, add `--close` to shut it)
- The harriercarrier.com home page pictures (one half each for the Roblox and browser games, shown side by side with a comic zigzag between them): `node tools/make-banner.js` saves them in `screenshots/banner/` (1272x900 PNG); the website keeps webp copies (1272 and 764 wide) in `assets/robot_boulder_tree_*_half*.webp`
- The version (`Version.NUMBER` in `js/rules.js`, shown bottom right, and `?v=` on every script link in `index.html`) goes up by 1 with each change that goes live. Browser v1 = Roblox v3 (separate numbering)

## Tests

- `node tests/rules.test.js` (energy, stacking, watchers' rules, levels, pause clock, saved progress, shapes)
- `node tests/landscape.test.js` (landscape rules, and **every level checked against the Roblox game's own numbers** in `tests/fixtures/roblox-levels.json`: corner heights, target, sentries, trees; made by running the Roblox modules in Lune)
- `node tests/touch.test.js` (phone controls' sums: drag to look, the tilt limit, the reticle in the middle)
- `node tests/game.test.js` (sight lines, absorbing, making, moving, the watchers draining, hatching, cover, turning, pause, winning, level picker)
- Add words to run only matching tests: `node tests/game.test.js "absorb"`

## Layout

Plain JavaScript, classic scripts loaded in order (no modules, no `fetch`), so it runs straight from the file; three.js r128 from cdnjs.

| File | What |
|---|---|
| `js/landscape.js` | Height map, tile shapes, top tile, flat tiles: a line-for-line port of `Landscape.luau` (grids count from 1 like Luau, so the numbers match) |
| `js/rules.js` | Energy, Scenery, Guardian, Levels, Pause, Progress, Version: ports of the shared Luau modules |
| `js/shapes.js` | Polyhedra (rock, cones, tubes, tapered boxes) |
| `js/geometry.js` | World positions (same studs as Roblox: 8-stud squares, 4-stud steps, corner at 24,0,24) and **our own sight lines** (Roblox used its physics raycasts) |
| `js/game.js` | Everything that happens, no drawing: stacks, absorbing, making, moving, watchers as a state machine on a game clock, levels, pause, saving. Events to the screen through `game.on` |
| `js/models.js` | three.js drawing: landscape, things, hatching overlay, target, fireworks |
| `js/sound.js` | The Roblox game's own WAV sounds in `sounds/` |
| `js/touch.js` | The phone controls' sums, no page: how far a drag turns the view, the middle of the screen |
| `js/main.js` | The screen (port of `PlayerView.client.luau`): camera, reticle, menus, level picker, pause, input (mouse and touch) |

## How it differs from the Roblox version

- One player (no server); `game.js` does what the server scripts did
- Sight lines: the landscape is two triangles a square; for the player each thing is a few round shapes just inside its drawn outline; for the watchers each tree, rock and robot is a box filling its whole square, as tall as the thing (same rule as Roblox's blocker boxes)
- Hatching is per sloped triangle (Roblox did it per wedge, two per triangle)
- Saved progress is in the browser (`localStorage` key `robotBoulderTree.bestLevel`) instead of Roblox's DataStore
- Hiding the browser tab pauses (Roblox paused on its Esc menu); coming back carries on if hiding paused it
- A start card with the controls and a Play button, because browsers won't play sound before a click
- The start square can differ from Roblox's on some levels, as the sight stand-ins are close to but not exactly Roblox's meshes

## Phone controls (v2)

- One finger dragged across the landscape turns the view (the landscape moves with the finger); the reticle stays in the middle
- Hold **ABSORB** (round, bottom right) to absorb the square under the reticle; drag with another finger while holding to sweep
- **MAKE** opens the make / move-into menu for what's under the reticle; tapping it again, or the view, closes it
- Play goes full screen and locks sideways where the browser allows (not on an iPhone); held upright, a cover asks to turn the phone
- A real mouse moving turns the touch controls off again (laptops with touch screens)

## Next

- Steve plays it and says what to change
- Try it on a real phone; then the Google Play app
- Ideas carried over from Roblox: proper 2-player, polish; VR (WebXR) was the original browser idea
