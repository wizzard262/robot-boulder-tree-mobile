# make-music: the trailer's own music, made from scratch (no samples, so no rights to clear): a slow, uneasy
# minor-key pulse with a plucked pattern over it, building every four bars. Saved as store/videos/trailer-music.wav
#   python tools/make-music.py [seconds]
import sys
import wave
from pathlib import Path

import numpy as np

RATE = 44100
OUT = Path(__file__).resolve().parent.parent / "store" / "videos" / "trailer-music.wav"

# 120 beats a minute; the chords, two bars each: A minor, F, C, G (as notes in half steps from A at 110 Hz)
BEAT = 0.5
CHORDS = [(0, 3, 7), (-4, 0, 3), (3, 7, 10), (-2, 2, 5)]


def pitch(steps):
    """The frequency this many half steps from A (110 Hz)."""
    return 110 * 2 ** (steps / 12)


def note(frequency, seconds, fade, brightness):
    """One note: a few harmonics dying away."""
    t = np.arange(int(seconds * RATE)) / RATE
    sound = np.zeros_like(t)
    for harmonic in range(1, 6):
        sound += np.sin(2 * np.pi * frequency * harmonic * t) * brightness ** (harmonic - 1)
    attack = np.minimum(1, t / 0.006)
    ending = np.minimum(1, (seconds - t) / 0.02)
    return sound * attack * ending * np.exp(-t / fade)


def add(mix, sound, at, loud):
    """Adds a sound into the mix from this time."""
    first = int(at * RATE)
    last = min(len(mix), first + len(sound))
    if last > first:
        mix[first:last] += sound[: last - first] * loud


def make(seconds):
    mix = np.zeros(int(seconds * RATE))
    beats = int(seconds / BEAT)

    # For each beat: the bass, then the plucks, then a soft tick once it has got going
    for beat in range(beats):
        at = beat * BEAT
        chord = CHORDS[(beat // 8) % len(CHORDS)]
        add(mix, note(pitch(chord[0] - 12), 0.48, 0.28, 0.45), at, 0.30)
        if beat >= 8:
            for half in range(2):
                step = chord[(beat * 2 + half) % 3] + (24 if (beat + half) % 4 == 3 else 12)
                add(mix, note(pitch(step), 0.6, 0.18, 0.35), at + half * BEAT / 2, 0.13)
        if beat >= 24:
            hiss = np.random.default_rng(beat).normal(0, 1, int(0.05 * RATE))
            add(mix, hiss * np.exp(-np.arange(len(hiss)) / (0.012 * RATE)), at + BEAT / 2, 0.035)

    # A held chord underneath, swelling in and out over each two bars
    for part in range(int(np.ceil(beats / 8))):
        long = 8 * BEAT
        t = np.arange(int(long * RATE)) / RATE
        swell = np.sin(np.pi * t / long) ** 0.7
        for step in CHORDS[part % len(CHORDS)]:
            add(mix, np.sin(2 * np.pi * pitch(step + 12) * t + 0.4 * np.sin(2 * np.pi * 0.7 * t)) * swell, part * long, 0.06)

    return mix / np.max(np.abs(mix)) * 0.8


if __name__ == "__main__":
    length = float(sys.argv[1]) if len(sys.argv) > 1 else 42.0
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(OUT), "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(RATE)
        out.writeframes((make(length) * 32767).astype("<i2").tobytes())
    print("Saved " + str(OUT))
