"""Reading video and sound: shared by breakdown.py, words.py and cut.py. Needs ffmpeg, numpy and Pillow."""
import json, os, re, subprocess, tempfile
from fractions import Fraction
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HDR_TRC = ("arib-std-b67", "smpte2084")
TONEMAP = ("zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,"
           "zscale=t=bt709:m=bt709:r=tv,format=yuv420p")


def run(cmd):
    return subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")


def video_facts(path):
    j = json.loads(run(["ffprobe", "-v", "error", "-print_format", "json", "-show_streams", "-show_format", path]).stdout or "{}")
    v = next((s for s in j.get("streams", []) if s.get("codec_type") == "video"), None)
    if not v:
        return None
    rot = 0
    for sd in v.get("side_data_list") or []:
        if "rotation" in sd:
            rot = int(sd["rotation"])
    rot = int(v.get("tags", {}).get("rotate", rot))
    w, h = v["width"], v["height"]
    if abs(rot) % 180 == 90:
        w, h = h, w
    try:
        fps = round(float(Fraction(v.get("r_frame_rate", "0/1"))), 2)
    except (ValueError, ZeroDivisionError):
        fps = None
    return {"dur": round(float(j.get("format", {}).get("duration", 0)), 2), "w": w, "h": h, "fps": fps,
            "hdr": v.get("color_transfer") in HDR_TRC,
            "audio": any(s.get("codec_type") == "audio" for s in j["streams"])}


def grab(path, t, height, hdr, out):
    """One frame at t seconds, upright, tone-mapped if HDR. Returns a PIL image or None."""
    if not os.path.exists(out):
        vf = (TONEMAP + "," if hdr else "") + f"scale=-2:{height}"
        run(["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{max(0, t):.2f}", "-i", path, "-frames:v", "1", "-vf", vf, "-q:v", "3", out])
    return Image.open(out).convert("RGB") if os.path.exists(out) else None


def font(size):
    return ImageFont.load_default(size=size)


def label(draw, xy, text, size=20, fg="white", bg="black"):
    f = font(size)
    l, t, r, b = draw.textbbox((0, 0), text, font=f)
    x, y = xy
    draw.rectangle([x, y, x + r - l + 10, y + b - t + 8], fill=bg)
    draw.text((x + 5, y + 4 - t), text, fill=fg, font=f)


def audio_pcm(path, sr=16000, start=0.0, dur=None):
    """Mono float32 samples of a file's sound (an empty array when it has none)."""
    cmd = ["ffmpeg", "-v", "error", "-ss", f"{start:.3f}"] + (["-t", f"{dur:.3f}"] if dur else []) +           ["-i", path, "-vn", "-ac", "1", "-ar", str(sr), "-f", "s16le", "-"]
    return np.frombuffer(subprocess.run(cmd, capture_output=True).stdout, "<i2").astype(np.float32) / 32768


def gray_frames(path, fps=10, w=64, start=0.0, dur=None):
    """Tiny grayscale frames (fps a second) as an (n, h, w) array: enough for motion, brightness and cut curves."""
    f = video_facts(path); h = max(2, int(round(w * f["h"] / f["w"] / 2)) * 2)
    cmd = ["ffmpeg", "-v", "error", "-ss", f"{start:.3f}"] + (["-t", f"{dur:.3f}"] if dur else []) +           ["-i", path, "-vf", f"fps={fps},scale={w}:{h}", "-f", "rawvideo", "-pix_fmt", "gray", "-"]
    raw = subprocess.run(cmd, capture_output=True).stdout
    return np.frombuffer(raw[: len(raw) // (w * h) * w * h], np.uint8).reshape(-1, h, w)


def grid(images, cols, out, cell_h=360, labels=None, bg=(24, 24, 26)):
    """Images in rows of `cols`, each with an optional label in its corner -> out PNG. Returns out."""
    cells = []
    for i, im in enumerate(images):
        if im is None:
            continue
        im = im.copy(); im.thumbnail((cell_h * 2, cell_h)); cells.append((im, labels[i] if labels else None))
    if not cells:
        return None
    cw = max(im.width for im, _ in cells); rows = (len(cells) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * (cw + 6), rows * (cell_h + 6)), bg); d = ImageDraw.Draw(sheet)
    for k, (im, lab) in enumerate(cells):
        x, y = (k % cols) * (cw + 6), (k // cols) * (cell_h + 6)
        sheet.paste(im, (x + (cw - im.width) // 2, y + (cell_h - im.height) // 2))
        if lab:
            label(d, (x + 2, y + 2), lab, size=18)
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True); sheet.save(out)
    return out


def timeline_png(video, out, start=0.0, end=None, words=None, cuts=None, beats=None, thumbs=12, soft=None):
    """One picture of a stretch of video: a filmstrip, the waveform, motion, cut marks (red), beats (yellow) and every
    word where it's said; soft cuts (orange) are motion spikes the scene score missed (jump cuts, edits inside a window).
    Read this instead of watching: it shows where a cut lands against the words and the sound.
    (The idea comes from browser-use/video-use's timeline view.)"""
    f = video_facts(video); end = min(end or f["dur"], f["dur"]); span = max(0.1, end - start)
    W = 1800; tw = W // thumbs; tmp = tempfile.mkdtemp()
    frames = [grab(video, start + span * (i + 0.5) / thumbs, 260, f.get("hdr"), os.path.join(tmp, f"{i}.jpg")) for i in range(thumbs)]
    th = min(420, max([im.height * (tw - 4) // im.width for im in frames if im] or [200]))
    H = th + 150 + 80 + 130 + 34
    img = Image.new("RGB", (W, H), (18, 18, 20)); d = ImageDraw.Draw(img)
    X = lambda s: int((s - start) / span * W)
    for i, im in enumerate(frames):
        if im:
            t = im.copy(); t.thumbnail((tw - 4, th)); img.paste(t, (i * tw + (tw - t.width) // 2, 0))
    y0 = th + 8                                                    # waveform
    pcm = audio_pcm(video, 8000, start, span)
    if pcm.size:
        seg = max(1, pcm.size // W); env = np.abs(pcm[: seg * W].reshape(-1, seg)).max(1); env = env / max(1e-6, env.max())
        for x, v in enumerate(env):
            d.line([(x, y0 + 70 - int(v * 66)), (x, y0 + 70 + int(v * 66))], fill=(90, 170, 255))
    else:
        label(d, (8, y0 + 50), "no sound", size=20)
    y1 = y0 + 150                                                  # motion: how much the picture changes
    g = gray_frames(video, 10, 48, start, span).astype(np.float32)
    if len(g) > 2:
        m = np.r_[0, np.abs(np.diff(g, axis=0)).mean((1, 2))]; m = m / max(1e-6, m.max())
        d.line([(int(i / max(1, len(m) - 1) * (W - 1)), y1 + 70 - int(v * 64)) for i, v in enumerate(m)], fill=(120, 230, 140), width=2)
    label(d, (W - 150, y1 + 2), "motion", size=16)
    for b in beats or []:
        if start <= b <= end:
            d.line([(X(b), y0 + 128), (X(b), y0 + 146)], fill=(250, 210, 60), width=2)
    y2 = y1 + 80                                                   # words, in three staggered rows
    for i, w in enumerate(words or []):
        if start <= w["s"] <= end:
            x = X(w["s"]); row = i % 3
            d.line([(x, y2 + row * 40), (x, y2 + row * 40 + 10)], fill=(200, 200, 200))
            d.text((x + 2, y2 + row * 40 + 10), w["text"], fill=(235, 235, 235), font=font(20))
    for c in soft or []:                                           # soft cuts: orange, dashed
        if start <= c <= end:
            for y in range(0, H - 34, 14):
                d.line([(X(c), y), (X(c), y + 7)], fill=(255, 150, 40), width=2)
    for c in cuts or []:                                           # cut marks across everything
        if start <= c <= end:
            d.line([(X(c), 0), (X(c), H - 34)], fill=(255, 60, 60), width=3)
    step = 1 if span <= 20 else 5 if span <= 120 else 15           # time axis
    t0 = int(np.ceil(start / step) * step)
    for s in range(t0, int(end) + 1, step):
        d.line([(X(s), H - 34), (X(s), H - 24)], fill=(180, 180, 180)); d.text((X(s) + 3, H - 26), f"{s}s", fill=(180, 180, 180), font=font(18))
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True); img.save(out)
    return out



def transcribe(path, prompt=None, language=None, model=os.environ.get("FIRST_CUT_WHISPER", "small")):
    """Every word with its time, from Whisper on this computer. Nothing is uploaded; the model downloads once."""
    from faster_whisper import WhisperModel
    segs, info = WhisperModel(model, device="cpu", compute_type="int8").transcribe(path, language=language, word_timestamps=True, initial_prompt=prompt)
    segs = list(segs)
    words = [{"text": w.word.strip(), "s": round(w.start, 3), "e": round(w.end, 3)} for s in segs for w in (s.words or []) if w.word.strip()]
    return words, segs, info.language
