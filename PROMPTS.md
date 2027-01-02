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

## 3. A phone version, then Google Play (2026-12-12)

- Steve: can we make Robot Boulder Tree into a mobile game too? Is its close copy of The Sentinel an issue? And if we push it to Google Play?
- Steve picked: its own repo `robot-boulder-tree-mobile` with touch controls, live on GitHub Pages first; the Google Play app once he's tried it on his phone
- Built (v2): drag to look with the reticle fixed in the middle, hold ABSORB (drag with another finger to sweep), MAKE for the menu, bigger buttons, touch words on the start card, pause and help line, full screen held sideways on Play, a "turn your phone" cover when upright, smaller text on short screens; `tools/phone-shot.js` checks it all with real touch events
- The copy question: game rules can't be copyrighted and the name, look, levels and sounds are our own; keep the word "Sentinel" out of the Play listing
- Assumptions: the reticle stays in the middle on a phone (drag to aim) rather than following a finger; a real mouse moving switches back to the computer controls

## 4. 25 levels, easy to hard, level 1 a tutorial (2026-12-12)

- Steve: expand it to 25 levels, from easy to harder, and make level 1 a tutorial
- Built (v3): level 1 is a gentle landscape with the Guardian asleep and a six-step guide in a box top left (mouse or touch words, ticked off in any order); levels 2 to 25 rise in hill height, lose trees, gain sentries (up to 6) and watchers turn more often (30 down to 16 seconds)
- Assumptions: the Guardian sleeps on the tutorial so nothing can go wrong while learning; the old eight levels' seeds are kept where they fit the curve; the new seeds were picked so the climb grows; saved progress has its own key (both versions live on the same github.io address, so the computer version's best level no longer carries over)

## 5. Edge turning, a magnifier, build buttons, LOOK pad, pause top right (2026-12-12)

- Steve: on the phone, at the edges of the screen (about 15%) the view must carry on turning. In the distance we can't see anything: where something is a long way off, magnify the middle of the screen (about half its area); the same where a square is a very thin line because we're level with it, even if it's close
- Steve: pointing at the ground, rocks or robot of a square with a robot on it should allow transfer to that robot. Buttons along the bottom: tree, rock, robot, transfer, then absorb. Pause top right, and on pause we can change level
- Steve: also a scroll-around button bottom left
- Built (v4): a finger held in the edge band keeps turning; the LOOK pad bottom left (a joystick); the magnifier opens by itself (×2 to ×5) when the square under the cross looks smaller than 36 px on its narrow side; TREE, ROCK, ROBOT, TRANSFER and ABSORB along the bottom, greyed out when they can't be used; TRANSFER from the robot's square; Pause top right with Change level on the pause cover
- Assumptions: edge turning carries on the drag's direction and only counts once the finger has been clear of that edge; the LOOK pad turns like a joystick (push right = turn right), the opposite way to dragging the landscape; the magnifier is phone only and steps in whole numbers so it doesn't wobble; the computer version also gets Pause top right and Change level in the pause

## 6. A narrower view and pinch zoom instead of the magnifier; a slower LOOK pad (2026-12-12)

- Steve: the zoom doesn't work well; maybe a narrower field of vision, or what else? Picked: narrower view plus pinch to zoom, magnifier removed
- Steve: the move (LOOK) button is too sensitive; make it 60% as sensitive
- Built (v5): the phone's view is 45° tall instead of 70°; two fingers pinch to zoom in up to 4× more and back out, "ZOOM ×n" under Pause; LOOK turns at 54° a second at the rim (was 90°)
- Assumptions: the computer keeps its 70° view; turning by the edges and LOOK slows down while zoomed in; a finger left on the screen after a pinch doesn't turn the view until it's lifted

## 7. Buttons moved in, pictures on the build buttons, a new beaming sound (2026-12-13)

- Steve: on the phone, move LOOK and ABSORB in to about 25% from the left and right; the other buttons in the middle, with icons that match the game for the rock (boulder), tree and robot
- Steve: make the teleport noise more like a Star Trek transporter
- Built (v6): LOOK's middle sits 25% across and ABSORB's 75% across; TREE, ROCK, ROBOT and TRANSFER sit in the middle between them as square picture buttons (a tree, a grey boulder, a robot with its red eye, an arrow into a robot), with the name and cost small underneath; the help line on bigger touch screens moved above the buttons. The beam sound is remade by `tools/make-beam.py`: high chiming tones that sparkle on and off over a soft hiss, swelling up, holding and fading, rising a little in pitch (2.2 s)
- Assumptions: TRANSFER joins the middle row with its own picture (Steve named three buttons); the words stay small under the pictures so the tutorial's "tap ROBOT" still matches; the sound is our own, in the style of a sci-fi transporter, not a copy of the TV one

## 8. Point at things, sharper-eyed watchers, energy as trees, the sun, a winning tune (2026-12-15)

- Steve: a trumpet fanfare at the end of a level. After hearing five fanfares he picked a short one, then wanted something that fits the game's sounds better; from retro power-ups he picked "Dash"
- Steve: absorb by putting the cursor on a thing, not only on the ground, as long as we can see the ground
- Steve: the Guardian needn't see the ground to absorb rocks or robots he can see. He takes everything he sees down to one tree, spreading the energy randomly over empty squares; a robot on a rock he can't see goes, the rock stays
- Steve: show energy as rows of small trees instead of a number (50 or more must fit)
- Steve: as the Guardian or a Sentry drains our last 10 energy, the sound must get higher, for urgency
- Steve: with the cursor on a robot on a high pile of boulders, we must be able to teleport in
- Steve: the same sun in the sky as in Swooping Simulator
- Steve: remove the left thumb controller and move the right one halfway out. The build buttons were first widened to fill the gap, then he asked for them all to fit in the right half, so a finger can drag the left half
- Steve: the tutorial must tell the player to build a screen of one or more trees to hide behind
- Built (v7): all of the above, with a seventh tutorial step (ticked by making any tree)
- Assumptions: "robots it can see" includes the player's own robot; a seen robot on an unseen rock ends as a tree on that rock ("down to one tree"); the buzz climbs an octave and a half; the sun sits low so it's in view, on the side the light comes from; the fireworks are quieter so the tune stands out

## 9. Sentries are now called Guards (2026-12-15)

- Steve: rename sentry to guard everywhere in the code and the game
- Built (v8): every word on screen, in the code, tests and notes (the older entries above keep the old word). The Guardian keeps his name
- Assumptions: only the phone and computer versions; the Roblox game still says sentry

## 10. Checking every level, 15 energy, the Overseer and his Lookouts (2026-12-18)

- Steve: stuck on level 9 or 10, couldn't get enough energy to climb out of a deep valley; it may rely on random tree placement. Challenging is good, but some levels seem too hard or impossible: check all of them
- Steve: in the level list, show each level as "level 01: 1 guardian, 0 guards" (there's only ever one Guardian)
- Steve: suggest better names for the game, the guards and the Guardian, and other objects that could change the theme completely
- Built: `tools/check-levels.js` plays every level with the real rules (watchers never look) and finds the safest route. Found: level 16 can't be won at all; level 10 leaves only 1 energy spare and level 21 none (one look from a watcher ends them); level 19 leaves 3. Levels 7, 10 and 21 start with no energy in sight
- Built: the level picker says "LEVEL 01: 1 GUARDIAN, 0 GUARDS" (two-digit numbers; the tutorial adds "(TUTORIAL)"); the banner when a level starts is unchanged
- Assumptions: capitals like the rest of the menus
- Steve picked: start with 15 energy and check every level (rather than only fixing the bad four, or trees near the start); keep the theme and the name Robot Boulder Tree; the watchers become the Overseer and Lookouts. Then: make all that and push it
- Built (v9): 15 energy at the start; level 16 gets seed 1963; `tests/levels.test.js` plays a saved winning route for every level and fails if one leaves less than 5 energy spare; the Overseer and Lookouts on screen (the picker says "LEVEL 01: 1 OVERSEER, 0 LOOKOUTS")
- Assumptions: only the words on screen and in the notes change; the code keeps `guardian` and `guard`; the computer version and Roblox keep the old names and 10 energy

## 11. Robots on tall piles, and a forgiving aim (2026-12-18)

- Steve: putting a robot on a tall pile of boulders sometimes says I can't see the square. If I can see the ground of the square, I should always be able to put a robot on top and transfer
- Steve: when a square is in sight but only a few pixels high at that angle, make the aim more forgiving: a few pixels above or below, the intent is still clear, so treat the target area as larger
- Built (v10): making needs the top in sight or some of the square's ground; moving into a robot also works when its square's ground is in sight. The reticle looks up to 12 pixels above and below (6 to the sides) when its middle is on a slope, the sky or an edge wall, and takes the nearest flat square or thing
- Assumptions: the rule covers rocks and trees too, not only robots; the forgiving aim never moves off a flat square or thing already under the middle; the same for the mouse on a computer screen; only the phone version

## 12. Level 15: nowhere to go; ledges and steps up (2026-12-18)

- Steve: got to level 15, but after many plays it seems impossible: a few trees, but can't get high enough to get out of the start valley
- Found: the checker's route for level 15 built on squares up to 16 away, far too small to hit on a phone. Allowed only 8 squares away, it left 2 energy spare; level 21 left 1
- Steve: it wasn't the energy: I'd get high and then there was nowhere to go (only lower squares in sight). Even tall mountains need a couple of squares halfway to step up on. You shouldn't have to build massive towers of boulders: a set of steps up, not too many. It should not take more than 5 boulders to get the next step up; distance is not so big a deal. Is this going to make it too easy? Then: push it when ready
- Found: on most levels some squares had no way up without a pile of 6 or more boulders; on levels 12 and 19 the top itself needed one from almost everywhere
- Built (v11): ledges on long hillsides (a flat square within 2 of every square); `tools/step-check.js` checks every square as high as the start has a way to the top in steps of at most 5 boulders; new landscapes for every level but 1, 8, 13 and 20, picked so they pass, the climb growing from about 12 to 25 steps; the checker never uses piles over 5 boulders and builds within 8 squares; the tests check all of it
- Assumptions: low pits below the start don't count (a climbing player wouldn't go down into them); a step may build up to 10 squares away; levels already played get new landscapes too, as the old ones broke the rule

## 13. Absorb every watcher; Lookouts lower down (2026-12-19)

- Steve: make it so you have to absorb all the guards and the Guardian (Overseer and Lookouts on screen)
- Steve: put some lower, some half the height up
- Built (v11): the top square only wins once every watcher is gone ("Absorb every Lookout to win: N left"); absorbing the last one while on the top wins. Lookouts stand at a spread of heights (about half, 0.8, 0.55, 0.7, 0.45 and 0.85 of the way up). Level 25 has a new landscape (its start became a dead end). All levels checked again: every one can be won, with at least 8 energy to spare
- Assumptions: "some lower" means a mix, the first Lookout about halfway up; the tutorial (no Lookouts) is unchanged

## 14. The level list on one line a row (2026-12-19)

- Steve: I don't like the listing on the level select and start screen. Each level should be on one line, wider if needed, and the rows overlap. Put the words like this: "01: overseer + 3 lookouts"
- Built (v12): rows read "10: overseer + 2 lookouts"; the box is as wide as its longest row; rows keep their full height and the list scrolls when it's taller than the window. `tools/phone-shot.js` checks all 25 rows on a phone, a computer and a small window
- Assumptions: small letters as typed; levels with none say "+ 0 lookouts"; level 1 keeps "(tutorial)"; the banner when a level starts is unchanged

## 15. TRANSFER becomes TELEPORT (2026-12-19)

- Steve: change the word on the button from transfer to teleport
- Built (v12): the button, the start card, the help line and the tutorial all say TELEPORT
- Assumptions: the computer's right-click menu still says "Move into robot"; the code keeps the name `transfer`

## 16. One name for them all: watchers (2026-12-19)

- Steve: call the Overseer and the Lookouts one thing; what should it be? Offered Watchers, Overseers, Lookouts or Wardens; he picked Watchers
- Built (v12): every one is a watcher on screen: level rows ("11: 4 watchers"), the level banner ("LEVEL 11 OF 25: 4 WATCHERS"), the warning ("A WATCHER SEES YOU!"), the start card, the tutorial and the messages
- Assumptions: the count includes the one on the top square; the code keeps `guardian` and `guard`; how they look and behave is unchanged

## 17. All watchers worth 4, one highest square, the tutorial says how to win (2026-12-19)

- Steve: the level select text can be just 1/2/3 watchers; in the tutorial, mention we must destroy all the watchers (make them all worth 4, not 5 points) and finish on the level's highest point; make sure on each level that no other square is as high as the watcher's top square
- Found: on 20 of the 25 levels other squares were as high as the top one
- Built (v12): the top square goes up one step where anything else is as high; every watcher is worth 4; the tutorial's last two steps and its "well done" say to destroy all the watchers and finish on the highest point. Every level can still be won, with at least 8 energy to spare
- Assumptions: level rows keep their number ("11: 4 watchers"), as several levels have the same count; trees and watchers may stand on different squares on the 20 changed levels

## 18. Other colours for the squares, mixed across the levels (2026-12-19)

- Steve: show me other square colour options (light green and light blue, pastel blue and pastel pink, and others), and we can randomise them across the levels
- Shown: twelve sets pictured in the game. Steve picked night glow, coral and the original, at random
- Built (v12): each level is drawn in one of the three, a shuffled mix with no two alike in a row
- Assumptions: a level keeps its colours every time you play it; level 1 is the original; the sky, trees and watchers are unchanged

## 19. The level turning round before it starts (2026-12-19)

- Steve: in the pictures we saw the level from above; can we see this rotating when we pick the level, with the watchers and robot on, and a button to start?
- Built (v12): the level turns slowly, seen from above, with a green arrow over your robot and a red one over each watcher, until START (Enter works too); a Change level button beside it
- Assumptions: also shown for the next level after a win, but not after being absorbed; the arrows are there because the robot and watchers are tiny from that far; nothing moves or drains until START

## 20. Seen by a watcher, but no buzz and no energy lost (2026-12-25)

- Steve: on his phone, "A WATCHER SEES YOU!" came up, but there was no sound and no energy lost. Other sounds play
- Checked: the game's rules in random play on every level (the warning never stayed up over 2 seconds without energy going), and the real page on a computer and as a phone: the warning, the buzz and 1 energy every 2 seconds all work
- Not changed yet: by design a watcher takes energy only if he still sees you 2 seconds after spotting you, so hiding, teleporting or a tree landing in the way in that time costs nothing. Waiting for Steve to say which level and what he was doing when it happens again

## 21. Criss-cross hatching (2026-12-25)

- Steve: change the hatching so it's not just lines one way, but criss-cross
- Built (v13): the hatching has diagonal stripes both ways, crossing, same colour, thickness and spacing as before
- Assumptions: phone version only for now; the computer version keeps its one-way stripes

## 22. 50 levels, harder last ten, new landscapes (2026-12-25)

- Steve: increase it to 50 levels, make the last 10 harder than it is now; make a few with more differing landscapes: more mountain in the centre, long valleys, several pillar mountains around the level, one a spiral path around a central mountain, some early ones quite flat
- Built (v14): levels 26 to 50, shaped landscapes (middle mountain, valleys, pillars, one spiral at level 40) built in terraces so they can be climbed with 5 boulders a step; levels 3 and 4 quite flat; levels 41 to 50 have more watchers (8 and 9), fewer trees, quicker turns and higher tops than level 25. Every level checked winnable with 5+ energy spare and no dead-end squares
- Assumptions: levels 1 to 25 keep their landscapes except 3 and 4; "pillars" are terraced cones, as a sheer pillar can't be climbed under the 5-boulder rule; the spiral is a groove winding round the mountain's sides

## 23. The Google Play app (2026-12-25)

- Steve: start making it into a Google Play game, in C#, like Future City Battle; the code in this repo; do what you can to set it up for Google Play while he's out
- Built: `android/` (C# .NET Android, a full-screen WebView over the game's own files), the store text and pictures in `store/`, a privacy page on harriercarrier.com (committed there, not pushed). three.js is now a local copy so the app works offline
- Not done (needs Steve): creating the app in the Play Console, uploading, the forms (content rating, data safety), and publishing the privacy page

## 24. Everything needed to publish on Google Play (2026-12-26)

- Steve: publish the game fully, and make some screenshots and some videos; get all the resources needed ready and put them into the repo
- Made: 8 phone and 16 tablet screenshots, a feature graphic with the store name, a trailer, an upright short and a full play of level 9 (all filmed from the real game), our own trailer music, and `store/play-console.md` with the form answers, release notes and YouTube text
- Assumptions: the store pictures and videos say CLIMB UNSEEN (the store name) while the game itself still says Robot Boulder Tree; the videos don't mention price or ads, as making money isn't decided

## 25. Name and sun kept (2026-12-29)

- Steve: would Unseen Robot Climber Strategy be a better name? Looked at other suns too
- Decided: the store name stays Climb Unseen: Robot Strategy, and the sun stays as it is. The game didn't change

## 26. Levels 27 to 50 played with the watchers awake (2026-12-29)

- Steve: stuck on level 27; are all the tests without watchers? Test more realistically, with watchers, whether levels 27 to 50 can really be finished
- Built: `tools/play-levels.js`, a pretend player at a person's speed, by the real rules, with the watchers awake
- Found, wins in 100 games: 27: 12, 28: 44, 29: 21, 30: 24, 31: 9, 32: 40, 33: 77, 34: 32, 35: 5, 36: 41, 37: 40, 38: 36, 39: 1, 40: 69, 41: 51, 42: 4, 43: 40, 44: 25, 45: 64, 46: 0, 47: 2, 48: 72, 49: 15, 50: 0. With more games 46 was won 7 times in about 2,200, and 50 never in over 8,000
- Why: on 39, 46, 47 and 50 an average square is seen by more than one watcher at any moment (about 0.5 on 45 and 48, which are won often)
- The levels themselves changed next: see 27

## 27. The nine hardest levels made easier (2026-12-29)

- Steve: yes, make those levels easier and test them again
- Built (v15): new landscapes for 27, 31, 35, 39, 42, 46, 47, 49 and 50, picked by playing them with the watchers awake
- Wins in 100 fresh games: 27: 34, 31: 29, 35: 21, 39: 50, 42: 70, 46: 34, 47: 22, 49: 17, 50: 27
- Assumptions: the number of watchers, trees and turn times stay as they were; 42 came out easier than aimed for; the store picture of level 27 was taken again

## 28. The game itself is called Climb Unseen (2026-12-30)

- Steve: is the latest version on Google Play? No update came and his phone shows v14; the first words in the game still say Robot Boulder Tree
- Changed (v16, app 1.2, version code 4): the start screen, the page title and the name under the phone's icon say Climb Unseen; so does the store description
- Assumptions: the short name (no ": Robot Strategy") on screen, as on the store pictures; the repo, web address, privacy page and code keep the old name

## 29. PLAY always shows on the first screen (2026-12-30)

- Steve: make the first screen fit his phone so PLAY shows
- Why it didn't: his Galaxy A51 has its lettering set to 1.5 times normal, so the words pushed PLAY off the bottom
- Changed (v17, still app 1.2, version code 4): on a phone the card is wider and PLAY sits top right beside the name; if the words are still too tall, only the words scroll. `tools/phone-shot.js` checks PLAY at 1, 1.5 and 2 times lettering

## 30. Every word fits on the first screen (2026-12-30)

- Steve: make the last line fit too
- Changed (v18, still app 1.2, version code 4): smaller gaps round the name and the words on a phone, the lettering the same size; `tools/phone-shot.js` checks it at the Galaxy A51's size and lettering

## 31. A count of watchers, and a clean restart (2027-01-02)

- Steve: a counter at the top, like the trees: a little icon for each watcher on the level, and each one absorbed gets a red cross through it
- Steve: if you are being watched, pause and choose the same level again, it restarts with the watcher still seeing you
- Changed (v19, app 1.3, version code 5): the row of watcher icons; starting a level now clears the warning and the buzz. The new player was unseen, but the screen was never told
- Assumptions: the crosses fill from the left, whichever watcher went; on a small phone the icons go on a row under the trees
