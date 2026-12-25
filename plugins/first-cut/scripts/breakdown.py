"""Breaks down a reference video so an agent can read how it's made: every cut and how it happens, the pace, the hook
frame by frame, the on-screen text over time, the colours, the sound (speech, tempo, cuts on the beat) and one
timeline picture. For learning the format. Never reuse someone else's footage, sound, words or graphics.

  python breakdown.py <video file | link> [--name short-name] [--no-transcript]

Writes refs/<name>/: facts.json, hook.png (the first 3 s, every 0.25 s), shots.png (each shot's first frame), text.png
(a frame every second), timeline.png, palette.png, transcript.txt. A link is downloaded with yt-dlp; where a site
refuses, save or screen-record the video into refs/inbox/ and pass the file.
"""
import argparse, json, os, re, sys
import numpy as np
from PIL import Image, ImageDraw
from media import audio_pcm, grab, gray_frames, grid, label, run, timeline_png, transcribe, video_facts


def fetch(url, name):
    os.makedirs(os.path.join("refs", "inbox"), exist_ok=True)
    out = os.path.join("refs", "inbox", f"{name}.mp4")
    if os.path.exists(out):
        return out
    try:
        import yt_dlp
    except ImportError:
        sys.exit("yt-dlp isn't installed (python -m pip install yt-dlp). Or save the video into refs/inbox/ and pass the file.")
    try:
        with yt_dlp.YoutubeDL({"outtmpl": out, "format": "mp4/bv*+ba/b", "merge_output_format": "mp4", "quiet": True, "noprogress": True}) as y:
            y.download([url])
    except Exception as e:
        sys.exit(f"Couldn't download it ({str(e)[:160]}). Instagram often blocks this: save or screen-record the reel into refs/inbox/ and run again with the file.")
    return out


def cuts_and_transitions(src, dur):
    """Cuts from ffmpeg's scene score, each labelled: hard cut, dissolve/whip (the change spreads over frames) or flash."""
    log = run(["ffmpeg", "-hide_banner", "-i", src, "-vf", "select='gt(scene,0.3)',showinfo", "-an", "-f", "null", "-"]).stderr
    cuts = sorted({round(float(t), 2) for t in re.findall(r"pts_time:([\d.]+)", log) if 0.2 < float(t) < dur - 0.1})
    g = gray_frames(src, fps=10).astype(np.float32)
    luma = g.mean((1, 2)); diff = np.r_[0, np.abs(np.diff(g, axis=0)).mean((1, 2))] if len(g) > 1 else np.zeros(len(g))
    out = []
    for c in cuts:
        i = int(round(c * 10)); w = diff[max(0, i - 4): i + 5]; peak = w.max() if w.size else 0
        lw = luma[max(0, i - 3): i + 4]
        flash = lw.size and lw.max() > 200 and lw.max() > 1.35 * max(1.0, float(np.median(luma)))
        out.append({"t": c, "kind": "flash" if flash else ("dissolve/whip" if peak and (w > 0.5 * peak).sum() >= 3 else "hard cut")})
    return out, luma, diff


def soft_cuts(diff, cuts):
    """Spikes in the motion curve that the scene score missed: jump cuts and punch-ins inside one take, or edits inside a
    smaller frame (a B-roll window, a split screen). Worth a frame-by-frame look (cut.py view)."""
    if diff.size < 5:
        return []
    med = float(np.median(diff)); mad = float(np.median(np.abs(diff - med))) or 0.5
    thr = max(3 * med, med + 6 * mad, 2.0); out = []
    for i in range(1, diff.size - 1):
        t = round(i / 10, 1)
        if diff[i] > thr and diff[i] >= diff[i - 1] and diff[i] >= diff[i + 1] and all(abs(t - c["t"]) > 0.25 for c in cuts) and (not out or t - out[-1] > 0.3):
            out.append(t)
    return out


def tempo(pcm, sr=16000):
    """Beats per minute from the sound's onsets (autocorrelation), how sure that is (0-1), and the beat times."""
    if pcm.size < sr * 4:
        return None, 0.0, []
    hop = 512; n = pcm.size // hop; fr = sr / hop
    e = np.sqrt((pcm[: n * hop].reshape(n, hop) ** 2).mean(1))
    on = np.maximum(0, np.diff(np.log1p(100 * e))); on = on - on.mean()
    ac = np.correlate(on, on, "full")[on.size - 1:]
    lo, hi = int(fr * 60 / 180), int(fr * 60 / 70)
    if hi >= ac.size:
        return None, 0.0, []
    k = lo + int(np.argmax(ac[lo:hi])); conf = float(ac[k] / (ac[0] + 1e-9))
    phase = max(range(k), key=lambda ph: on[ph::k].sum())
    return round(60 * fr / k, 1), round(conf, 2), [round((phase + j * k) / fr, 3) for j in range((on.size - phase) // k + 1)]


def palette(im, k=5):
    q = im.convert("RGB").resize((120, 210)).quantize(colors=k, method=Image.Quantize.MEDIANCUT)
    pal = q.getpalette()[: k * 3]
    return [tuple(pal[i * 3: i * 3 + 3]) for _, i in sorted(q.getcolors(), reverse=True)]


def look(frames):
    """The grade in plain words from a few frames: bright/dark, muted/saturated, warm/cool, contrast."""
    a = np.stack([np.asarray(im.convert("RGB").resize((90, 160)), dtype=np.float32) for im in frames])
    hsv = np.stack([np.asarray(im.convert("HSV").resize((90, 160)), dtype=np.float32) for im in frames])
    L = a.mean(-1); bright, sat = float(L.mean()), float(hsv[..., 1].mean()); warm = float((a[..., 0] - a[..., 2]).mean()); con = float(L.std())
    words = ["bright" if bright > 140 else "dark" if bright < 85 else "mid-bright", "saturated" if sat > 120 else "muted" if sat < 70 else "natural colour",
             "warm" if warm > 12 else "cool" if warm < -8 else "neutral", "high contrast" if con > 62 else "soft contrast" if con < 42 else "medium contrast"]
    return {"brightness": round(bright), "saturation": round(sat), "warmth": round(warm, 1), "contrast": round(con), "words": ", ".join(words)}


def main(a):
    src = a.src
    name = a.name or re.sub(r"[^a-z0-9]+", "-", (os.path.splitext(os.path.basename(src.split("?")[0].rstrip("/")))[0] or "ref").lower()).strip("-")[:48]
    if re.match(r"https?://", src):
        src = fetch(src, name)
    f = video_facts(src)
    if not f:
        sys.exit(f"not a readable video: {src}")
    out = os.path.join("refs", name); fr = os.path.join(out, "frames"); os.makedirs(fr, exist_ok=True)
    dur, hdr = f["dur"], f.get("hdr")
    g = lambda t, h=420: grab(src, min(max(0, t), dur - 0.05), h, hdr, os.path.join(fr, f"{h}-{t:07.2f}.jpg"))

    raw, luma, diff = cuts_and_transitions(src, dur)
    soft = soft_cuts(diff, raw)
    # Cuts closer than 0.25 s are one transition (a white flash, then a light leak, then the next shot), not 2-3 shots.
    cuts = []
    for c in raw:
        if cuts and c["t"] - cuts[-1]["end"] < 0.25:
            cuts[-1]["end"] = c["t"]; cuts[-1]["kinds"].add(c["kind"])
        else:
            cuts.append({"t": c["t"], "end": c["t"], "kinds": {c["kind"]}})
    for c in cuts:
        k = c.pop("kinds"); long = c["end"] > c["t"]
        c["kind"] = ("flash + light leak" if long else "flash") if "flash" in k else "dissolve/whip" if "dissolve/whip" in k or long else "hard cut"
        c["len"] = round(c["end"] - c["t"], 2)
    starts = [0.0] + [c["end"] for c in cuts]; ends = [c["t"] for c in cuts] + [dur]
    shots = []
    for i, (s, e) in enumerate(zip(starts, ends)):
        m = diff[int(s * 10): max(int(s * 10) + 1, int(e * 10))]
        shots.append({"n": i + 1, "start": round(s, 2), "end": round(e, 2), "len": round(e - s, 2),
                      "in": cuts[i - 1]["kind"] if i else "start", "motion": round(float(m.mean()) if m.size else 0, 1)})
    lens = [x["len"] for x in shots]
    pace = {"shots": len(shots), "avg_shot": round(float(np.mean(lens)), 2), "median_shot": round(float(np.median(lens)), 2),
            "cuts_per_min": round(len(cuts) / dur * 60, 1), "first_cut": cuts[0]["t"] if cuts else None,
            "transitions": {k: sum(1 for c in cuts if c["kind"] == k) for k in ("hard cut", "dissolve/whip", "flash", "flash + light leak")},
            "soft_cuts": soft}

    # Pictures to read: the hook, every shot, the captions over time, the colours, and the timeline.
    hook_t = [i * 0.25 for i in range(12) if i * 0.25 < dur]
    grid([g(t) for t in hook_t], 6, os.path.join(out, "hook.png"), 380, [f"{t:.2f}s" for t in hook_t])
    sh = shots[:36]
    grid([g(x["start"] + 0.08) for x in sh], 6, os.path.join(out, "shots.png"), 380,
         [f"#{x['n']} {x['start']:.1f}s {x['len']:.1f}s {x['in']}" for x in sh])
    every = 0.5 if dur <= 15 else 1.0
    text_t = [round(i * every, 2) for i in range(int(dur / every) + 1)][:48]
    grid([g(t, 520) for t in text_t], 8, os.path.join(out, "text.png"), 420, [f"{t:.1f}s" for t in text_t])
    mids = [g((x["start"] + x["end"]) / 2, 300) for x in shots[:24]]
    rows = []
    for x, im in zip(shots[:24], mids):
        if im is None:
            continue
        row = Image.new("RGB", (560, 140), (24, 24, 26)); t = im.copy(); t.thumbnail((80, 140)); row.paste(t, (0, 0))
        dr = ImageDraw.Draw(row)
        for j, col in enumerate(palette(im)):
            dr.rectangle([90 + j * 92, 10, 90 + j * 92 + 84, 130], fill=col)
        label(dr, (2, 2), f"#{x['n']}", size=14); rows.append(row)
    if rows:
        P = Image.new("RGB", (560, 140 * len(rows)), (24, 24, 26))
        for i, r in enumerate(rows):
            P.paste(r, (0, i * 140))
        P.save(os.path.join(out, "palette.png"))
    grade = look([m for m in mids if m] or [g(dur / 2)])

    # Sound: speech (local whisper), loudness, tempo and whether the cuts land on the beat.
    pcm = audio_pcm(src) if f["audio"] else np.zeros(0, np.float32)
    words, text, cover, lang = [], "", 0.0, None
    if pcm.size and not a.no_transcript:
        words, segs, lang = transcribe(src)
        text = "\n".join(f"[{s.start:6.1f}] {s.text.strip()}" for s in segs)
        cover = round(sum(s.end - s.start for s in segs) / dur, 2)
        open(os.path.join(out, "transcript.txt"), "w", encoding="utf-8").write(text + "\n")
    bpm, conf, beats = tempo(pcm)
    on_beat = round(sum(1 for c in cuts if beats and min(abs(c["t"] - b) for b in beats) < 0.08) / len(cuts), 2) if cuts and beats and conf > 0.25 else None
    rms = float(np.sqrt((pcm ** 2).mean())) if pcm.size else 0
    sound = {"has_audio": bool(f["audio"]), "loudness_dbfs": round(20 * np.log10(rms + 1e-9), 1) if pcm.size else None,
             "speech_coverage": cover, "words_per_min": round(len(words) / dur * 60) if words else 0, "language": lang,
             "bpm": bpm if conf > 0.25 else None, "beat_confidence": conf, "cuts_on_beat": on_beat,
             "reading": ("voice-led" if cover > 0.6 else "music or sound-led" if pcm.size else "silent") + (", steady beat" if conf > 0.4 else "")}
    timeline_png(src, os.path.join(out, "timeline.png"), 0, dur, words, [c["t"] for c in cuts], beats if conf > 0.25 else None, thumbs=16 if dur > 30 else 12, soft=soft)

    facts = {"source": src, "name": name, "dur": dur, "size": f"{f['w']}x{f['h']}", "fps": f["fps"], "pace": pace, "shots": shots,
             "look": grade, "sound": sound, "files": ["hook.png", "shots.png", "text.png", "timeline.png", "palette.png"] + (["transcript.txt"] if text else [])}
    json.dump(facts, open(os.path.join(out, "facts.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(f"{name}: {dur:.1f}s {f['w']}x{f['h']} | {pace['shots']} shots, avg {pace['avg_shot']}s, {pace['cuts_per_min']} cuts/min "
          f"({', '.join(f'{v} {k}' for k, v in pace['transitions'].items() if v) or 'no hard cuts'}{f'; {len(soft)} soft cuts' if soft else ''}) | look: {grade['words']} | sound: {sound['reading']}"
          f"{f', {bpm} bpm' if sound['bpm'] else ''}{f', {int(on_beat * 100)}% of cuts on the beat' if on_beat is not None else ''}")
    print(f"-> {out}  (read hook.png, shots.png, text.png, timeline.png, palette.png; then write card.md)")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("src"); ap.add_argument("--name"); ap.add_argument("--no-transcript", action="store_true")
    main(ap.parse_args())
