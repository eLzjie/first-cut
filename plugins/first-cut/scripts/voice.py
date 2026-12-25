"""Reads a script out loud. Free, and it runs on this computer: nothing is uploaded.

  python voice.py script.txt --out src/voice            one take per line: 01.wav, 02.wav ... and voice.json with their lengths
  python voice.py script.txt --out src/voice --try af_heart,am_michael,bf_emma      the first line in each voice, to choose by ear
  python voice.py --voices                              every voice there is

Blank lines and lines starting with # are skipped. Write it the way it sounds: "acme dot com", "one point six percent".
A name it gets wrong: {Nguyen|win} is shown as Nguyen and said as "win".
[0.4] inside a line is a pause of 0.4 seconds. --speed 1 is calm, 1.1 is an ad.
In the scene: <audio src="src/voice/01.wav" data-at="0.3" data-voice>. Music marked data-duck gets out of its way.

Needs: pip install kokoro-onnx, and ffmpeg. The first run downloads the Kokoro voice model (Apache 2.0, 354 MB) to ~/.first-cut/voice.
"""
import argparse, hashlib, json, os, re, subprocess, sys, urllib.request

HOME = os.path.join(os.path.expanduser("~"), ".first-cut", "voice")
BASE = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"
FILES = {"kokoro-v1.0.onnx": "7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5", "voices-v1.0.bin": "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d"}
# The first letter of a voice is its language.
LANG = {"a": "en-us", "b": "en-gb", "e": "es", "f": "fr-fr", "h": "hi", "i": "it", "j": "ja", "p": "pt-br", "z": "cmn"}
# Rumble out, a little less box, a little more air, then an even level: how a voice is treated before it goes over music.
POLISH = ("highpass=f=70,equalizer=f=240:t=q:w=1.1:g=-1.5,equalizer=f=3800:t=q:w=1.2:g=2,"
          "acompressor=threshold=-21dB:ratio=2.6:attack=6:release=120:makeup=3dB,alimiter=limit=0.89:level=false")


def lines(text):
    """The takes in a script."""
    return [l.strip() for l in text.splitlines() if l.strip() and not l.strip().startswith("#")]


def said(line):
    return re.sub(r"\{([^|{}]*)\|([^{}]*)\}", r"\2", line)


def shown(line):
    return re.sub(r"\s*\[[\d.]+\]\s*", " ", re.sub(r"\{([^|{}]*)\|([^{}]*)\}", r"\1", line)).strip()


def split(line):
    """'So. [0.4] Why?' -> ['So.', 0.4, 'Why?']"""
    parts = re.split(r"\[(\d+(?:\.\d+)?)\]", said(line))
    return [float(p) if i % 2 else p.strip() for i, p in enumerate(parts) if i % 2 or p.strip()]


def model():
    os.makedirs(HOME, exist_ok=True)
    for name, want in FILES.items():
        path = os.path.join(HOME, name)
        if not os.path.exists(path):
            print(f"Downloading {name}, once...")
            urllib.request.urlretrieve(BASE + name, path + ".part")
            with open(path + ".part", "rb") as f:
                got = hashlib.file_digest(f, "sha256").hexdigest()
            if got != want:
                os.remove(path + ".part")
                sys.exit(f"{name} arrived damaged or changed. Try again, and don't use the file if it happens twice.")
            os.replace(path + ".part", path)
    from kokoro_onnx import Kokoro
    return Kokoro(*(os.path.join(HOME, n) for n in FILES))


def say(kokoro, line, voice, speed):
    import numpy as np
    out, rate = [], 24000
    for part in split(line):
        if isinstance(part, float):
            out.append(np.zeros(int(part * rate), dtype=np.float32))
        else:
            sound, rate = kokoro.create(part, voice=voice, speed=speed, lang=LANG.get(voice[0], "en-us"))
            out.append(sound.astype(np.float32))
    return np.concatenate(out), rate


def level(sound, rate, target=0.17):
    """Every take at the same loudness, measured only where there's speech."""
    import numpy as np
    w = rate // 20
    r = np.array([np.sqrt(np.mean(sound[i:i + w] ** 2)) for i in range(0, max(1, len(sound) - w), w)])
    return sound * (target / max(1e-4, float(np.sqrt(np.mean(r[r > r.max() * 0.15] ** 2)))))


def save(sound, rate, path):
    sound = level(sound, rate).astype("float32")
    p = subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(rate), "-ac", "1", "-i", "pipe:0", "-af", POLISH, "-ar", "48000", "-c:a", "pcm_s16le", path], input=sound.tobytes(), capture_output=True)
    if p.returncode:
        sys.exit(p.stderr.decode(errors="replace")[-600:])
    return round(len(sound) / rate, 3)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("script", nargs="?"); ap.add_argument("--out", default="src/voice"); ap.add_argument("--voice", default="af_heart")
    ap.add_argument("--speed", type=float, default=1.0); ap.add_argument("--try", dest="tries"); ap.add_argument("--voices", action="store_true")
    a = ap.parse_args()
    if not a.script and not a.voices:
        ap.error("give it a script, or --voices")
    k = model()
    if a.voices:
        print(" ".join(sorted(k.get_voices()))); sys.exit()
    with open(a.script, encoding="utf-8") as f:
        takes = lines(f.read())
    if not takes:
        sys.exit("The script has no lines to read.")
    os.makedirs(a.out, exist_ok=True)
    if a.tries:
        for v in a.tries.split(","):
            print(f"{v}: {save(*say(k, takes[0], v.strip(), a.speed), os.path.join(a.out, f'try-{v.strip()}.wav')):.1f} s")
        sys.exit()
    done = []
    for i, line in enumerate(takes, 1):
        name = f"{i:02d}.wav"
        done.append({"file": name, "seconds": save(*say(k, line, a.voice, a.speed), os.path.join(a.out, name)), "text": shown(line)})
        print(f"{name}  {done[-1]['seconds']:5.1f} s  {done[-1]['text']}")
    with open(os.path.join(a.out, "voice.json"), "w", encoding="utf-8") as f:
        json.dump({"voice": a.voice, "speed": a.speed, "lines": done}, f, indent=1, ensure_ascii=False)
    print(f"{sum(d['seconds'] for d in done):.1f} s in all. Cut the scenes to these lengths, plus a breath.")
