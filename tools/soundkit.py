# The bits the sound makers in this folder share: the sample rate, an echo, and writing a WAV file.
import os
import wave

import numpy as np

RATE = 44100
SOUNDS = os.path.join(os.path.dirname(__file__), "..", "sounds")


def echo(signal, seconds, amount):
    # Adds a quieter copy a moment later, so it sounds like it's in a room
    delay = int(RATE * seconds)
    echoed = signal.copy()
    echoed[delay:] += amount * signal[:-delay]
    return echoed


def normalise(signal, peak=0.9):
    # Scales the loudest point to peak
    return signal * (peak / np.max(np.abs(signal)))


def write_wav(name, signal):
    # 16-bit mono WAV in sounds/, the same as the game's other sounds
    path = os.path.join(SOUNDS, name)
    samples = (np.clip(signal, -1, 1) * 32767).astype("<i2")
    with wave.open(path, "wb") as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(RATE)
        file.writeframes(samples.tobytes())
    print("Wrote " + os.path.normpath(path) + " (" + str(round(len(signal) / RATE, 2)) + " s)")
