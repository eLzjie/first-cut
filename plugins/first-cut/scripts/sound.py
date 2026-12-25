"""Sound made in code, so nobody has to clear a licence: a music bed and the small sounds under cuts and text.

  python sound.py sfx <folder>                                     whoosh, tick, pop, riser, hit, type, shimmer (.wav)
  python sound.py bed <file.wav> [--seconds 30] [--bpm 100] [--mood night|bright|tense] [--drop 6.0] [--seed 1]

--drop is where the drums come in: put it on the reveal. Needs numpy.
"""
import argparse, os, wave
import numpy as np

SR = 48000
rng = np.random.default_rng(1)
t_ = lambda s: np.arange(int(SR * s)) / SR


def fft_filter(x, lo=0, hi=SR / 2):
    f = np.fft.rfftfreq(x.size, 1 / SR)
    gain = 1 / (1 + (lo / np.maximum(f, 1e-3)) ** 4) / (1 + (f / hi) ** 4)
    return np.fft.irfft(np.fft.rfft(x) * gain, x.size)


def save(path, x, peak=0.9):
    x = np.atleast_2d(x)
    if x.shape[0] == 1:
        x = np.vstack([x, x])
    x = x / max(1e-9, np.abs(x).max()) * peak
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with wave.open(path, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x.T * 32767).astype("<i2").tobytes())


def whoosh(s=0.55):
    t = t_(s); env = np.sin(np.pi * (t / s) ** 0.7) ** 2
    n = rng.standard_normal(t.size)
    return fft_filter(n, 500, 5200) * env * 0.8 + fft_filter(n, 120, 700) * env ** 2 * 0.5


def tick(): t = t_(0.05); return np.sin(2 * np.pi * 2100 * t) * np.exp(-t * 150) + rng.standard_normal(t.size) * np.exp(-t * 500) * 0.3
def pop(): t = t_(0.14); return np.sin(2 * np.pi * np.cumsum(620 * np.exp(-t * 16) + 190) / SR) * np.exp(-t * 34)
def hit(): t = t_(1.3); return np.sin(2 * np.pi * np.cumsum(95 * np.exp(-t * 11) + 43) / SR) * np.exp(-t * 4.2) + fft_filter(rng.standard_normal(t.size), 60, 1600) * np.exp(-t * 20) * 0.4
def riser(s=1.6): t = t_(s); p = t / s; return fft_filter(rng.standard_normal(t.size), 900, 9000) * p ** 3 * 0.7 + np.sin(2 * np.pi * np.cumsum(180 + 720 * p ** 2) / SR) * p ** 3 * 0.25
def shimmer(): t = t_(1.5); return sum(np.sin(2 * np.pi * f * t + i) * np.exp(-t * (2.6 + i * 0.5)) / (i + 1.4) for i, f in enumerate((1318.5, 1975.5, 2637, 3951)))


def typing(s=1.0, cps=17):
    out = np.zeros(int(SR * (s + 0.1)))
    for i in range(int(s * cps)):
        k = int((i / cps + rng.uniform(0, 0.012)) * SR); n = int(SR * 0.026); t = np.arange(n) / SR
        out[k:k + n] += (fft_filter(rng.standard_normal(n), 1400, 7500) * np.exp(-t * 190) + np.sin(2 * np.pi * rng.uniform(260, 360) * t) * np.exp(-t * 170) * 0.5) * rng.uniform(0.55, 1)
    return out


SFX = {"whoosh": whoosh, "tick": tick, "pop": pop, "riser": riser, "hit": hit, "type": typing, "shimmer": shimmer}
MOODS = {  # four bars of chords as MIDI notes, and the colour of the sound
    "night": ([[45, 52, 57, 60, 64], [41, 48, 57, 60, 65], [48, 55, 60, 64, 67], [43, 50, 59, 62, 67]], 1500),
    "bright": ([[48, 55, 60, 64, 71], [45, 52, 60, 64, 67], [41, 48, 57, 60, 64], [43, 50, 59, 62, 69]], 2600),
    "tense": ([[45, 52, 57, 60, 64], [45, 53, 57, 60, 65], [44, 52, 56, 59, 64], [45, 52, 57, 60, 64]], 1100),
}
hz = lambda m: 440 * 2 ** ((m - 69) / 12)


def bed(seconds, bpm, mood, drop):
    chords, bright = MOODS[mood]
    n, beat = int(SR * seconds), 60 / bpm
    L, R = np.zeros(n + SR * 3), np.zeros(n + SR * 3)

    def put(sig, at, gain=1.0, pan=0.0):
        i = int(at * SR)
        if 0 <= i < n:
            L[i:i + sig.size] += sig[: L.size - i] * gain * (1 - max(0, pan)); R[i:i + sig.size] += sig[: R.size - i] * gain * (1 + min(0, pan))

    bar = beat * 4
    kick_t = t_(0.32); kick = np.sin(2 * np.pi * np.cumsum(120 * np.exp(-kick_t * 28) + 46) / SR) * np.exp(-kick_t * 10)
    hat = fft_filter(rng.standard_normal(int(SR * 0.06)), 6500, 15000) * np.exp(-t_(0.06) * 75)
    snap_t = t_(0.2); snap = fft_filter(rng.standard_normal(snap_t.size), 1100, 6500) * np.exp(-snap_t * 26)
    for b in range(int(np.ceil(seconds / bar)) + 1):
        notes, at = chords[b % 4], b * bar
        t = t_(bar + 0.6); env = np.minimum(1, t / 0.5) * np.minimum(1, np.maximum(0, (bar + 0.6 - t) / 0.6))
        for i, m in enumerate(notes):  # a soft pad: two detuned saws per note, filtered
            for det, pan in ((0.9965, -0.55), (1.0035, 0.55)):
                ph = hz(m) * det * t
                put(fft_filter(2 * (ph % 1) - 1, 30, bright * (0.55 if at < drop else 1)) * env, at, 0.05, pan)
        sub = np.sin(2 * np.pi * hz(notes[0] - 12) * t) * env
        put(sub, at, 0.20 if at < drop else 0.30)
        for s in range(8):  # an eighth-note pluck, sparse until the drop
            when = at + s * beat / 2
            if when < drop and s % 4:
                continue
            m = notes[2 + (s * 2 + b) % 3] + 12; q = t_(0.42)
            put((np.sin(2 * np.pi * hz(m) * q) + 0.35 * np.sin(4 * np.pi * hz(m) * q)) * np.exp(-q * 9), when, 0.075, -0.4 if s % 2 else 0.4)
        for s in range(4):
            when = at + s * beat
            if when >= drop - 1e-6:
                put(kick, when, 0.62); put(hat, when + beat / 2, 0.13, 0.25)
                if s % 2:
                    put(snap, when, 0.22, -0.15)
    x = np.vstack([L[:n], R[:n]])
    k = np.ones(n)  # the pad ducks under each kick
    for i in range(int(seconds / beat) + 1):
        at = i * beat
        if at >= drop - 1e-6:
            a = int(at * SR); m = min(n - a, int(SR * 0.28))
            if m > 0:
                k[a:a + m] = np.minimum(k[a:a + m], 0.62 + 0.38 * np.arange(m) / m)
    fade = np.minimum(1, np.arange(n) / (SR * 0.4)) * np.minimum(1, (n - np.arange(n)) / (SR * 1.4))
    return np.tanh(x * k * fade * 1.5)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("sfx"); p.add_argument("folder")
    p = sub.add_parser("bed"); p.add_argument("file"); p.add_argument("--seconds", type=float, default=30); p.add_argument("--bpm", type=float, default=100)
    p.add_argument("--mood", choices=MOODS, default="night"); p.add_argument("--drop", type=float, default=0); p.add_argument("--seed", type=int, default=1)
    a = ap.parse_args()
    if a.cmd == "sfx":
        for name, make in SFX.items():
            save(os.path.join(a.folder, f"{name}.wav"), make(), 0.8)
        print(f"{len(SFX)} sounds in {a.folder}: {', '.join(SFX)}")
    else:
        rng = np.random.default_rng(a.seed)
        save(a.file, bed(a.seconds, a.bpm, a.mood, a.drop), 0.85)
        print(f"{a.file}: {a.seconds:g} s, {a.bpm:g} bpm, {a.mood}{f', drums from {a.drop:g} s' if a.drop else ''}")
