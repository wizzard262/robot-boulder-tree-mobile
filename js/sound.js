// Sound: our own sound effects (made from scratch for the Roblox game by its tools/make_sounds.py; beam remade here
//   by tools/make-beam.py as a sparkling sci-fi shimmer), played from sounds/.
//   suck (absorbing), blow (making), beam (moving into a robot), fireworks and win (winning; win is a power-up tune made by tools/make-win.py),
//   grind (a watcher turning), guardiansuck (a watcher draining), buzz (looped while a watcher sees you, higher as your energy runs out)
(function (root) {
  "use strict";

  const Sound = {};

  // How loud each sound plays (0 to 1), as in the Roblox game, but the fireworks are quieter so the winning tune stands out
  const VOLUME = { suck: 0.6, blow: 0.6, beam: 0.7, fireworks: 0.5, win: 0.7, grind: 0.8, guardiansuck: 0.7, buzz: 0.5 };
  Sound.NAMES = Object.keys(VOLUME);

  // One loaded copy of each sound, cloned each time it plays so sounds can overlap
  const loaded = {};
  for (const name of Sound.NAMES) {
    const audio = new Audio("sounds/" + name + ".wav");
    audio.preload = "auto";
    loaded[name] = audio;
  }

  // The buzz plays on a loop while a watcher can see the player
  const buzz = new Audio("sounds/buzz.wav");
  buzz.loop = true;
  buzz.volume = VOLUME.buzz;

  // Plays a sound once (names we don't know are ignored)
  Sound.play = function (name) {
    if (!loaded[name]) return;
    const copy = loaded[name].cloneNode();
    copy.volume = VOLUME[name];
    copy.play().catch(function () {
      // The browser won't play sound until the page has been clicked; nothing to do
    });
  };

  // How high the buzz sounds: 1 as recorded, 2 an octave up. Playing it faster is what raises it,
  // so the browser must not correct the pitch (older browsers have their own names for that).
  buzz.preservesPitch = false;
  buzz.mozPreservesPitch = false;
  buzz.webkitPreservesPitch = false;
  Sound.setBuzzPitch = function (pitch) {
    buzz.playbackRate = pitch;
  };

  // Starts or stops the buzz
  Sound.setBuzz = function (on) {
    if (on && buzz.paused) {
      buzz.currentTime = 0;
      buzz.play().catch(function () {});
    }
    if (!on && !buzz.paused) buzz.pause();
  };

  root.Sound = Sound;
})(this);
