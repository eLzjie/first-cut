"""Times every word of a voiceover or a video, for word-by-word captions. Runs on this computer; nothing is uploaded.

  python words.py <audio or video> [--script "what is said, if you have it"] [--names "Acme, Priya"] [--language en]

Writes <file>.words.json: [{"text": "Hello", "s": 0.42, "e": 0.71}, ...] in seconds. In the scene, point a caption at it:
<div class="captions" data-words="src/voice.words.json">. A misheard word is fixed by editing that file.
Checking a generated voice? Leave --script out: it nudges Whisper to hear the words you expect.
"""
import argparse, json, os
from media import transcribe

if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("file"); ap.add_argument("--script"); ap.add_argument("--names"); ap.add_argument("--language")
    a = ap.parse_args()
    words, _, lang = transcribe(a.file, a.script or a.names, a.language)
    out = os.path.splitext(a.file)[0] + ".words.json"
    with open(out, "w", encoding="utf-8") as f:
        json.dump(words, f, indent=1, ensure_ascii=False)
    print(" ".join(w["text"] for w in words))
    print(f"{len(words)} words in {lang}, {words[-1]['e'] if words else 0:.1f} s: {out}")
