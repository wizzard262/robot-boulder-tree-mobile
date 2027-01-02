# Climb Unseen: Play Console answers, release and YouTube text

The listing's own words and pictures are in [listing.md](listing.md). Play Console's questions change now and then: if one isn't here, the facts to answer from are "no data leaves the phone, no permissions, no ads, no purchases, no accounts, no chat, no links".

**Version 1.3 (version code 5, game v19) sent to Google for review 2027-01-02**, replacing 1.2 (version code 4, sent 2026-12-30), which was still in review; sending it restarted the review (Steve asked for the update), full rollout to production, 177 countries and the rest of the world, free; it goes public by itself when it passes. In it: the store listing ( app ID `4973762869006928129`, language en-US): name, descriptions, icon, feature graphic, 8 phone and 16 tablet screenshots, trailer. Pictures not labelled as AI (real game shots). Category, contact details and all 10 forms under App content are done: age 13+, ratings PEGI 7, ESRB Everyone, USK 6, Australia PG (mild fantasy violence: watchers drain robots).

## Before sending for review

1. The privacy page must open: https://www.harriercarrier.com/robot-boulder-tree-privacy.html
2. The trailer is on YouTube, public or unlisted, with ads off and no age limit

3. The sun picture (`js/sun-image.js`) stays as it is (Steve, 2026-12-29)

## App content

| Form | Answer |
|---|---|
| Privacy policy | https://www.harriercarrier.com/robot-boulder-tree-privacy.html |
| App access | All of it works without signing in |
| Ads | No ads |
| Advertising ID | Not used |
| Target age | 13 and over (as for Harrier Carrier; younger ages bring in the Families rules) |
| News app, health, financial features, government app | No to each |

### Data safety

| Question | Answer |
|---|---|
| Does the app collect or share any of the listed data? | No |

The highest level reached is kept on the phone only, and Google doesn't count that as collecting.

### Content rating

| Question | Answer |
|---|---|
| Category | Game |
| Violence | None to people or animals: robots, boulders and trees fade away when absorbed. If asked about mild or fantasy violence against made-up things, answer from that |
| Fear, sex, bad language, drugs, gambling | No |
| Players can talk to each other or share things | No |
| Shares location, or sells anything | No |

## Release

- **1.3 (version code 5, game v19)**: a count of watchers at the top, a red cross through each absorbed one; starting a level again while watched clears the warning
- **1.2 (version code 4, game v18)**: PLAY always shows on the first screen, even with large lettering; the start screen, the icon and the store description now say Climb Unseen
- Next version: bump `ApplicationVersion` first, then **Production → Create new release**
- If the game changes first: bump `ApplicationVersion` in `android/RobotBoulderTree.csproj`, run `android/build-release.ps1`, upload the new `-Signed.aab`

Release notes:

```
<en-US>
First release: 50 levels, from a gentle tutorial to mountains with nine watchers on them.
</en-US>
```

## YouTube

On the **harrier carrier** channel, all three videos in their own playlist (Steve, 2026-12-26). Playlist and videos stay Unlisted until the game is out, then Public.

Uploaded 2026-12-26, all Unlisted and marked made for kids (Steve):

- Playlist: https://www.youtube.com/playlist?list=PLMMwoKhuNLhs
- Trailer: https://youtu.be/butXQih43Pw (in the Play listing)
- Short: https://youtube.com/shorts/1s9k9kuz_sE
- Level 9: https://youtu.be/rr-pRQc0-TU

Playlist title:

```
Climb Unseen: Robot Strategy
```

Playlist description:

```
You are a robot that can't walk. To climb, you build.

Videos from Climb Unseen: Robot Strategy, a strategy game about climbing a strange landscape without being seen. Absorb trees and boulders for energy, stack boulders, teleport into a new robot higher up, and absorb every watcher on the way to the summit. 50 levels, and it plays offline.

https://www.harriercarrier.com/
```

### Trailer: `videos/climb-unseen-trailer.mp4` (39 seconds, 1920 x 1080)

Title:

```
Climb Unseen: Robot Strategy (trailer)
```

Description:

```
You are a robot that can't walk. To climb, you build.

Absorb trees and boulders for energy, stack boulders, put a new robot on top and teleport into it. Stay out of sight of the watchers, absorb every one of them, then take the summit. 50 levels, and it plays offline.

https://www.harriercarrier.com/
```

### Short: `videos/climb-unseen-short.mp4` (28 seconds, 1080 x 1920)

Title:

```
You can't walk. So you build. #shorts
```

### Gameplay: `videos/climb-unseen-level-9-gameplay.mp4` (87 seconds, 1920 x 1080)

Title:

```
Climb Unseen: level 9, start to win
```

Description:

```
Level 9 of 50, with three watchers. Played by our test player using the game's real buttons and rules.
```

The music and every sound are our own, made in code (`tools/make-music.py` and the sound makers in `tools/`), so there are no rights to clear.
