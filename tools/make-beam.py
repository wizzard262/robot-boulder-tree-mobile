# Makes sounds/beam.wav: the sound of moving into a robot, a sci-fi "beaming" shimmer made from scratch.
#   python tools/make-beam.py
# A cluster of high bell-like tones that sparkle on and off quickly, over a soft hiss, swelling up, holding,
# then fading away, with a slow rise in pitch. Our own sound (no recordings used).
import os
import wave

import numpy as np

RATE = 44100
SECONDS = 2.2
OUT = os.path.join(os.path.dirname(__file__), "..", "sounds", "beam.wav")

# The tones in the shimmer (Hz): a loose, slightly clashing chord high up, so it rings like a chime cluster
TONES = [1046.5, 1318.5, 1480.0, 1760.0, 2093.0, 2489.0, 2960.0, 3520.0]


def timeline():
    # One time value per sample
    count = int(RATE * SECONDS)
    return np.arange(count) / RATE


def swell(t):
    # Loudness over time: up over 0.5 s, hold, then fade out over the last 0.9 s
    rise = np.clip(t / 0.5, 0, 1)
    fall = np.clip((SECONDS - t) / 0.9, 0, 1)
    return np.sin(rise * np.pi / 2) * fall ** 1.5


def sparkle(t, rate_hz, seed):
    # A fast, uneven on-off flutter: random steps rate_hz times a second, smoothed so it doesn't click
    random = np.random.default_rng(seed)
    steps = random.random(int(SECONDS * rate_hz) + 2)
    positions = t * rate_hz
    index = positions.astype(int)
    blend = positions - index
    smooth = blend * blend * (3 - 2 * blend)
    return steps[index] * (1 - smooth) + steps[index + 1] * smooth


def shimmer(t):
    # Each tone flutters on its own, and the whole chord drifts up a little as it goes
    glide = 1 + 0.06 * (t / SECONDS)
    total = np.zeros_like(t)
    for number, tone in enumerate(TONES):
        phase = 2 * np.pi * np.cumsum(tone * glide) / RATE
        flutter = sparkle(t, 28 + number * 3, seed=number) ** 2
        total += np.sin(phase) * flutter / (1 + number * 0.15)
    return total


def hiss(t):
    # A soft wash of noise: the difference of samples takes out the rumble, then a short average takes off the harsh top
    random = np.random.default_rng(99)
    noise = random.standard_normal(len(t))
    bright = np.diff(noise, prepend=0.0)
    softened = np.convolve(bright, np.ones(6) / 6, mode="same")
    return softened * sparkle(t, 40, seed=50)


def echo(signal, seconds, amount):
    # Adds a quieter copy a moment later, so it sounds like it's in a room
    delay = int(RATE * seconds)
    echoed = signal.copy()
    echoed[delay:] += amount * signal[:-delay]
    return echoed


def normalise(signal, peak=0.9):
    # Scales the loudest point to peak
    return signal * (peak / np.max(np.abs(signal)))


def write_wav(path, signal):
    # 16-bit mono WAV, the same as the game's other sounds
    samples = (np.clip(signal, -1, 1) * 32767).astype("<i2")
    with wave.open(path, "wb") as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(RATE)
        file.writeframes(samples.tobytes())
    print("Wrote " + os.path.normpath(path) + " (" + str(SECONDS) + " s)")


def make_beam():
    # The shimmer and hiss together, shaped by the swell, with a short echo
    t = timeline()
    sound = shimmer(t) + 0.6 * hiss(t)
    shaped = sound * swell(t)
    roomy = echo(shaped, 0.09, 0.3)
    return normalise(roomy)


if __name__ == "__main__":
    write_wav(OUT, make_beam())
