// Films a scene: every frame, in order, plus its sound.
//   node render.mjs <post folder | scene.html> [--draft] [--from 2 --to 6] [--pages 3] [--out file.mp4]
// Writes out/<name>.mp4 and out/cover.jpg. --draft is half size, for a quick look (out/<name>.draft.mp4).
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { freemem } from "node:os";
import { join, resolve } from "node:path";
import { args, die, ffmpeg, has, isMain, launch, measure, open, scene, serve } from "./lib.mjs";

/** ffmpeg filter for the sound list the page declares with <audio data-at data-gain ...>. */
export function mix(list, duration) {
  const parts = list.map((a, i) => {
    const f = [`[${i}:a]atrim=start=${a.from}${a.length ? `:duration=${a.length}` : ""}`, "asetpts=PTS-STARTPTS", "aresample=48000", "aformat=channel_layouts=stereo"];
    if (a.fadeIn) f.push(`afade=t=in:d=${a.fadeIn}`);
    if (a.fadeOut) f.push(`afade=t=out:st=${Math.max(0, (a.length || duration - a.at) - a.fadeOut).toFixed(3)}:d=${a.fadeOut}`);
    const ms = Math.round(a.at * 1000);
    return `${f.join(",")},volume=${a.gain},adelay=${ms}|${ms}[a${i}]`;
  });
  const all = list.map((_, i) => `[a${i}]`), voice = all.filter((_, i) => list[i].voice), music = all.filter((_, i) => list[i].duck);
  const join = (ins) => `${ins.join("")}amix=inputs=${ins.length}:normalize=0:dropout_transition=0`, full = `apad=whole_dur=${duration},atrim=duration=${duration}`; // padded to the length, never endless: ffmpeg can miss the end and fill the disk
  if (!voice.length || !music.length) return `${parts.join(";")};${join(all)},${full}[out]`;
  // Music marked data-duck drops while a voice speaks, and comes back when it stops.
  const rest = all.filter((x) => !voice.includes(x) && !music.includes(x));
  return [...parts, `${join(voice)},${full},asplit=2[voice][key]`, `${join(music)},${full}[music]`, "[music][key]sidechaincompress=threshold=0.02:ratio=9:attack=60:release=420[ducked]", `${join([...rest, "[voice]", "[ducked]"])},${full}[out]`].join(";");
}

export async function render(target, o = {}) {
  if (!has("ffmpeg")) die("ffmpeg isn't installed. Run doctor.mjs: it says how to get it.");
  const s = scene(target), web = await serve(s.root), browser = await launch(), tmp = join(s.out, `.tmp-${process.pid}`);
  mkdirSync(tmp, { recursive: true });
  try {
    const first = await open(browser, web.url, s, o.draft ? 0.5 : 1), { stage } = first;
    if (first.errors.length) die(`Fix these first:\n- ${[...new Set(first.errors)].join("\n- ")}`);
    const from = Number(o.from ?? 0), to = Math.min(Number(o.to ?? stage.duration), stage.duration);
    const a = Math.round(from * stage.fps), b = Math.round(to * stage.fps), total = b - a;
    // Each page needs about 700 MB with big images: use what's free, and never more than four.
    const pages = Math.max(1, Math.min(Number(o.pages) || 4, Math.floor(freemem() / 1.2e9), Math.ceil(total / 30)));
    const out = resolve(o.out || join(s.out, `${s.name}${o.draft ? ".draft" : ""}.mp4`)), began = Date.now();
    let done = 0;
    const film = async (i) => {
      const { page } = i ? await open(browser, web.url, s, o.draft ? 0.5 : 1) : first;
      const cdp = await page.context().newCDPSession(page);
      const start = a + Math.floor((total * i) / pages), end = a + Math.floor((total * (i + 1)) / pages), file = join(tmp, `${i}.mkv`);
      const enc = ffmpeg(["-f", "image2pipe", "-framerate", String(stage.fps), "-c:v", o.draft ? "mjpeg" : "png", "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", o.draft ? "20" : "6", "-pix_fmt", o.draft ? "yuv420p" : "yuv444p", file], true);
      for (let f = start; f < end; f++) {
        await page.evaluate((t) => window.seek(t), f / stage.fps);
        const shot = await cdp.send("Page.captureScreenshot", { format: o.draft ? "jpeg" : "png", ...(o.draft && { quality: 82 }), optimizeForSpeed: true });
        if (!enc.stdin.write(Buffer.from(shot.data, "base64"))) await new Promise((ok) => enc.stdin.once("drain", ok));
        if (++done % 60 === 0 && !o.quiet) console.log(`${done}/${total} frames`);
      }
      enc.stdin.end();
      await enc.done;
      return file;
    };
    const parts = await Promise.all(Array.from({ length: pages }, (_, i) => film(i)));
    writeFileSync(join(tmp, "list.txt"), parts.map((p) => `file '${p.replace(/\\/g, "/")}'`).join("\n"));

    const sounds = stage.audio.filter((x) => x.at < to).map((x) => ({ ...x, file: join(s.dir, x.src) }));
    let sound = [];
    if (sounds.length) {
      const wav = join(tmp, "mix.wav");
      await ffmpeg([...sounds.flatMap((x) => ["-i", x.file]), "-filter_complex", mix(sounds, stage.duration), "-map", "[out]", "-t", String(stage.duration), "-c:a", "pcm_f32le", wav]);
      // Loudness in two passes (-14 LUFS, what the feeds play at): one pass misses by a few dB.
      const m = JSON.parse(/\{[^{}]*"input_i"[^{}]*\}/.exec(measure(["-i", wav, "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json"]))?.[0] || "{}");
      const loud = Number(m.input_i) > -70 ? `loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,` : "";
      sound = ["-ss", String(from), "-i", wav, "-af", `${loud}aresample=48000`, "-c:a", "aac", "-b:a", "192k", "-shortest"];
    }
    await ffmpeg(["-f", "concat", "-safe", "0", "-i", join(tmp, "list.txt"), ...sound, "-c:v", "libx264", "-preset", o.draft ? "veryfast" : "slow", "-crf", String(o.crf ?? (o.draft ? 24 : 17)), "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-map_metadata", "-1", "-movflags", "+faststart", out]);
    if (!o.draft && from === 0) await ffmpeg(["-ss", String(stage.cover), "-i", out, "-frames:v", "1", "-q:v", "2", join(s.out, "cover.jpg")]);
    console.log(`${out}\n${(total / stage.fps).toFixed(1)} s, ${total} frames in ${((Date.now() - began) / 1000).toFixed(0)} s on ${pages} page${pages > 1 ? "s" : ""}`);
    return out;
  } finally {
    await browser.close();
    web.close();
    rmSync(tmp, { recursive: true, force: true });
  }
}

if (isMain(import.meta)) {
  const o = args();
  await render(o._[0], o).catch((e) => die(e.message));
}
