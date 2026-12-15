# Makes sounds/win.wav: the sound of winning a level, made from scratch.
#   python tools/make-win.py
# One straight dash of square-wave notes to the top, like a 1980s games machine's power-up ("Dash", picked by Steve
# from five). Our own tune (no recordings used).
import numpy as np

from soundkit import RATE, echo, normalise, write_wav

# The notes in order (piano key numbers: 60 = middle C), and how long each one is, in seconds
NOTES = [60, 64, 67, 72, 76, 79, 84, 88, 91, 96]
NOTE_LENGTH = 0.045

# How thin the square wave is: 0.5 is round and hollow, 0.125 thin and reedy
THINNESS = 0.25

# How long the last note rings, in seconds
LAST = 0.28


def square(key, length):
    # One square-wave note from its overtones, leaving out any too high for the file to hold
    t = np.arange(int(RATE * length)) / RATE
    frequency = 440.0 * 2 ** ((key - 69) / 12)
    note = np.zeros_like(t)
    for number in range(1, 40):
        if frequency * number > RATE * 0.42:
            break
        strength = np.sin(np.pi * number * THINNESS) / number
        note += strength * np.cos(2 * np.pi * frequency * number * t)

    # A crisp start and a short end, so the notes don't click
    start = np.clip(t / 0.002, 0, 1)
    end = np.clip((length - t) / 0.008, 0, 1)
    return note * start * end


def make_win():
    # Each note straight after the one before; the last one rings and fades
    parts = [square(key, NOTE_LENGTH) for key in NOTES[:-1]]
    last = square(NOTES[-1], LAST)
    parts.append(last * np.linspace(1, 0, len(last)) ** 1.5)

    # A moment of quiet after it for a light echo to die away in
    parts.append(np.zeros(int(RATE * 0.15)))
    return normalise(echo(np.concatenate(parts), 0.07, 0.2))


if __name__ == "__main__":
    write_wav("win.wav", make_win())
