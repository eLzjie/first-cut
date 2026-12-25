"""A rough cut of someone talking, on word boundaries. Whisper runs on this computer; nothing is uploaded.
The rules (from browser-use/video-use): never cut inside a word, pad each edge 30 to 200 ms, fade the sound 30 ms at
every cut, and look at every cut before showing anyone.

  python cut.py words <video> [--names "Acme, Priya"]    word times and a readable take sheet:
                                                         <video>.words.json and <video>.takes.md
  python cut.py view <video> [--start 4 --end 12]        frames, waveform and words in one picture
  python cut.py render <cut.json>                        makes the cut, then checks each join: <out>-checks.png

cut.json, with times from the take sheet:
  {"source": "src/raw.mp4", "out": "src/cut.mp4", "keep": [[1.20, 4.85], [6.10, 9.40]], "pad": 0.08, "grade": "warm"}
"""
import argparse, json, os, re, sys, tempfile
import numpy as np
from media import TONEMAP, audio_pcm, grab, grid, run, timeline_png, transcribe, video_facts

FILLERS = {"um", "uh", "erm", "uhm", "hmm", "mm", "ah", "umm", "uhh"}
GRADES = {"warm": "eq=contrast=1.05:saturation=0.92:gamma=1.02,colorbalance=rs=0.04:gs=0.01:bs=-0.04:rh=0.03:bh=-0.03",
          "neutral": "eq=contrast=1.04:saturation=1.04"}


def words(a):
    # Whisper drops "um"s unless the prompt shows them. We want them, so they can be cut.
    ws, _, _ = transcribe(a.video, prompt=f"Umm, uh, so, like, you know, I mean... {a.names or ''}")
    base = os.path.splitext(a.video)[0]
    json.dump(ws, open(base + ".words.json", "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    lines, cur = [], []
    fill = lambda t: re.sub(r"\W", "", t.lower()) in FILLERS
    def flush():
        if cur:
            lines.append(f"[{cur[0]['s']:7.2f} - {cur[-1]['e']:7.2f}]  " + " ".join(f"({w['text']})" if fill(w["text"]) else w["text"] for w in cur))
            cur.clear()
    for w in ws:
        if cur and w["s"] - cur[-1]["e"] >= 0.35:
            gap = w["s"] - cur[-1]["e"]; flush()
            if gap >= 0.6:
                lines.append(f"                     ... {gap:.1f}s pause ...")
        cur.append(w)
        if re.search(r"[.?!]$", w["text"]):
            flush()
    flush()
    dur = video_facts(a.video)["dur"]
    open(base + ".takes.md", "w", encoding="utf-8").write(
        f"# {os.path.basename(a.video)} ({dur:.1f}s, {len(ws)} words)\n(fillers in brackets. Put the parts to keep in cut.json, using these times.)\n\n" + "\n".join(lines) + "\n")
    print(f"{len(ws)} words, {sum(fill(w['text']) for w in ws)} fillers -> {base}.words.json and {base}.takes.md")


def view(a):
    base = os.path.splitext(a.video)[0]; wf = base + ".words.json"
    ws = json.load(open(wf, encoding="utf-8")) if os.path.exists(wf) else None
    end = a.end or video_facts(a.video)["dur"]
    out = f"{base}.view-{a.start:g}-{end:g}.png"
    print(timeline_png(a.video, out, a.start, end, ws))


def render(a):
    e = json.load(open(a.edl, encoding="utf-8")); src, out = e["source"], e["out"]; f = video_facts(src)
    pad, fade = float(e.get("pad", 0.08)), float(e.get("fade_ms", 30)) / 1000
    keep = []
    for s, t in sorted(e["keep"]):
        s, t = max(0.0, s - pad), min(f["dur"], t + pad)
        if keep and s <= keep[-1][1]:
            keep[-1][1] = max(keep[-1][1], t)              # padding made two pieces touch: join them
        else:
            keep.append([s, t])
    fc, n, aud = [], len(keep), f["audio"]
    for i, (s, t) in enumerate(keep):
        fc.append(f"[0:v]trim=start={s:.3f}:end={t:.3f},setpts=PTS-STARTPTS[v{i}]")
        if aud:
            fc.append(f"[0:a]atrim=start={s:.3f}:end={t:.3f},asetpts=PTS-STARTPTS,afade=t=in:d={fade},afade=t=out:st={max(0, t - s - fade):.3f}:d={fade}[a{i}]")
    fc.append("".join(f"[v{i}]" + (f"[a{i}]" if aud else "") for i in range(n)) + f"concat=n={n}:v=1:a={1 if aud else 0}[vc]" + ("[ac]" if aud else ""))
    g = e.get("grade"); chain = GRADES.get(g, g) if g else None
    fc.append("[vc]" + ",".join(x for x in [TONEMAP if f.get("hdr") else None, chain, "format=yuv420p"] if x) + "[vo]")
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    p = run(["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-filter_complex", ";".join(fc), "-map", "[vo]"]
            + (["-map", "[ac]", "-c:a", "aac", "-b:a", "192k", "-ar", "48000"] if aud else []) +
            ["-c:v", "libx264", "-crf", "17", "-preset", "medium", "-r", "30", "-map_metadata", "-1", "-movflags", "+faststart", out])
    if p.returncode:
        sys.exit(f"render failed:\n{p.stderr[-1200:]}")
    # Check every cut: the frame just before and after, and whether the sound jumps (a pop or a clipped word).
    bounds = list(np.cumsum([t - s for s, t in keep])[:-1]); tmp = tempfile.mkdtemp(); flags = []
    pcm = audio_pcm(out, 16000) if aud else np.zeros(0)
    ims, labs = [], []
    for k, b in enumerate(bounds):
        ims += [grab(out, b - 0.12, 300, False, os.path.join(tmp, f"{k}a.jpg")), grab(out, b + 0.08, 300, False, os.path.join(tmp, f"{k}b.jpg"))]
        labs += [f"cut {k + 1} before {b:.2f}s", f"cut {k + 1} after"]
        if pcm.size:
            i = int(b * 16000); w = 320
            db = lambda x: 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-6) if x.size else -120
            jump = db(pcm[i: i + w]) - db(pcm[max(0, i - w): i])
            if abs(jump) > 12:
                flags.append(f"cut {k + 1} at {b:.2f}s: the sound jumps {jump:+.0f} dB (listen there; widen the pad or move the cut)")
    sheet = grid(ims, 4, os.path.splitext(out)[0] + "-checks.png", 300, labs) if ims else None
    total = sum(t - s for s, t in keep)
    print(f"{out}: {total:.1f}s from {f['dur']:.1f}s, {n} pieces, {len(bounds)} cuts" + (f" | check sheet: {sheet}" if sheet else ""))
    print("\n".join(flags) if flags else "no sound jumps at the cuts")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("words"); p.add_argument("video"); p.add_argument("--names", help="names and terms to spell right"); p.set_defaults(fn=words)
    p = sub.add_parser("view"); p.add_argument("video"); p.add_argument("--start", type=float, default=0.0); p.add_argument("--end", type=float); p.set_defaults(fn=view)
    p = sub.add_parser("render"); p.add_argument("edl"); p.set_defaults(fn=render)
    a = ap.parse_args(); a.fn(a)
