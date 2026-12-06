# Robot Boulder Tree (browser): prompts

Each of Steve's prompts about the browser version, in short, and what was done.

## 1. Port the Roblox game to JavaScript in the browser (2026-12-06)

- Steve: can we port our Roblox Sentinel-style game to JavaScript in the browser?
- Steve picked: a new GitHub repo `robot-boulder-tree` on GitHub Pages (built and tested locally first, not pushed until he says), and a straight port of Roblox v3 (mouse and keyboard, one player; touch and VR later)
- Built: the same eight levels (checked number for number against the Roblox code run in Lune), absorbing by holding the button and sweeping, the right-click make menu, moving into robots, the Guardian and lesser sentries with their cones, draining, hatching, generous cover and turning, the target and fireworks, pause, level picker with saved progress, the Roblox game's own sounds
- Assumptions: hiding the tab pauses (in place of Roblox's Esc menu); a start card with a Play button (browsers need a click before sound); browser version numbering starts again at v1

## 2. Home page pictures: Roblox and browser side by side (2026-12-06)

- Steve: cut the Robot Boulder Tree panel on harriercarrier.com in half with a comic-book zigzag down the middle, Roblox on one side and this browser game on the other; two different pictures, each looking a bit different; do the same for Railhead and Beachhead
- Built: `tools/make-banner.js` makes the two half pictures (Roblox store art with a one-line title and "A GAME ON ROBLOX"; a staged daytime view from behind the Guardian with "PLAY IN YOUR BROWSER"); the website's split panels are in the HarrierCarrierWebsite repo
