// Looks at a post the way a viewer will, before anyone else does.
//   node check.mjs <post folder | scene.html> [--every 0.5]
// Reads the page: text outside the safe zone, too small, too faint, cut off or on top of other text, and an empty first
// frame. If out/<name>.mp4 exists it also listens and looks for frozen, black or silent stretches.
// Writes out/check.png: frames with the safe zone drawn on. Look at it: a script can't tell you whether it's any good.
// Add data-check="off" to decoration that breaks these rules on purpose. Exits 1 when something needs fixing.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { args, die, isMain, launch, measure, open, scene, serve } from "./lib.mjs";

/** Runs in the page: every block of text on screen right now, with its box, size and contrast. */
async function readText(shot) {
  const img = await createImageBitmap(await (await fetch(shot)).blob());
  const canvas = new OffscreenCanvas(img.width, img.height), g = canvas.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const k = img.width / innerWidth;
  const lum = ([r, gr, b]) => { const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(gr) + 0.0722 * f(b); };
  const seen = (el) => { let o = 1; for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e); if (c.visibility === "hidden" || c.display === "none") return 0; o *= Number(c.opacity); } return o; };
  const blocks = new Map(), walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const node = walk.currentNode, el = node.parentElement;
    if (!node.textContent.trim() || el.closest('[data-check="off"],.fc-bar,script,style')) continue;
    if (seen(el) < 0.6) continue;
    let block = el;
    while (/^(inline|contents)/.test(getComputedStyle(block).display) && block.parentElement !== document.body) block = block.parentElement;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
    if (!rects.length) continue;
    const b = blocks.get(block) || { text: "", size: 0, x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, color: getComputedStyle(el).color };
    b.text += node.textContent;
    const size = parseFloat(getComputedStyle(el).fontSize);
    b.size = Math.max(b.size, size);
    // A line box is taller than its letters (1.5 times in some fonts), so measure the letters: tight headlines don't overlap.
    for (const r of rects) { const pad = Math.max(0, (r.height - size * 0.9) / 2); b.x0 = Math.min(b.x0, r.left); b.y0 = Math.min(b.y0, r.top + pad); b.x1 = Math.max(b.x1, r.right); b.y1 = Math.max(b.y1, r.bottom - pad); }
    blocks.set(block, b);
  }
  const out = [];
  for (const [el, b] of blocks) {
    // Skip a block that is still arriving or leaving: its place and colour aren't final.
    const moving = [...el.getAnimations({ subtree: true }), ...(function up(e, l = []) { return e ? up(e.parentElement, l.concat(e.getAnimations())) : l; })(el.parentElement)]
      .some((a) => { const t = a.effect.getTiming(); return t.iterations !== Infinity && a.currentTime > t.delay && a.currentTime < t.delay + t.duration; });
    let clipped = false;
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const c = getComputedStyle(e);
      if (!/hidden|clip/.test(c.overflow) || e.classList.contains("fc-word")) continue;
      const r = e.getBoundingClientRect();
      if (b.x1 > r.right + 3 || b.x0 < r.left - 3 || b.y1 > r.bottom + 6 || b.y0 < r.top - 6) clipped = true;
    }
    // Contrast against the ring of pixels just around the words.
    const px = [], ring = (x, y) => { if (x >= 0 && y >= 0 && x < innerWidth && y < innerHeight) px.push([...g.getImageData(Math.floor(x * k), Math.floor(y * k), 1, 1).data].slice(0, 3)); };
    for (let i = 0; i <= 24; i++) { const x = b.x0 + ((b.x1 - b.x0) * i) / 24; ring(x, b.y0 - 4); ring(x, b.y1 + 4); }
    const rgb = (b.color.match(/[\d.]+/g) || [255, 255, 255]).slice(0, 3).map(Number), L = lum(rgb);
    const ratios = px.map((p) => { const m = lum(p); return (Math.max(L, m) + 0.05) / (Math.min(L, m) + 0.05); }).sort((x, y) => x - y);
    out.push({ text: b.text.trim().replace(/\s+/g, " ").slice(0, 60), size: Math.round(b.size), box: [b.x0, b.y0, b.x1, b.y1].map(Math.round), clipped, moving, contrast: Number((ratios[Math.floor(ratios.length / 3)] ?? 21).toFixed(1)) });
  }
  return out;
}

export function judge(blocks, stage, t) {
  const [x0, y0, x1, y1] = stage.safe, small = stage.format === "16x9" ? 24 : 30, out = [];
  const say = (kind, b, why) => out.push({ kind, t, text: b.text, why });
  const still = blocks.filter((b) => !b.moving);
  for (const b of still) {
    const over = [[x0 - b.box[0], "left"], [y0 - b.box[1], "top"], [b.box[2] - x1, "right"], [b.box[3] - y1, "bottom"]].filter(([d]) => d > 6);
    if (over.length) say("safe zone", b, `${Math.round(Math.max(...over.map(([d]) => d)))} px past the ${over.map(([, side]) => side).join(" and ")}`);
    if (b.size < small) say("too small", b, `${b.size} px, wants ${small} or more`);
    if (b.clipped) say("cut off", b, "part of the text is outside its box");
    if (b.contrast < 3) say("too faint", b, `contrast ${b.contrast}, wants 3 or more`);
  }
  for (let i = 0; i < still.length; i++) for (let j = i + 1; j < still.length; j++) {
    const [a, b] = [still[i].box, still[j].box];
    const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
    const area = (r) => (r[2] - r[0]) * (r[3] - r[1]);
    if (w > 0 && h > 0 && w * h > 0.15 * Math.min(area(a), area(b))) say("overlap", still[i], `sits on "${still[j].text}"`);
  }
  if (t === 0 && !blocks.some((b) => b.size >= 60)) out.push({ kind: "first frame", t, text: "", why: "nothing big to read at 0 s, and that frame is the thumbnail in many feeds" });
  return out;
}

export function voices(list, duration) {
  const s = [...list].sort((a, b) => a.at - b.at), out = [];
  s.forEach((v, i) => {
    const end = v.at + v.seconds, next = s[i + 1], say = (why) => out.push({ kind: "voice", t: Number(v.at.toFixed(2)), text: v.src, why });
    if (!v.seconds) say("this file won't play");
    else if (next && end > next.at + 0.05) say(`is still talking when ${next.src} starts, ${(end - next.at).toFixed(1)} s too long`);
    else if (end > duration + 0.05) say(`runs ${(end - duration).toFixed(1)} s past the end of the video`);
  });
  return out;
}

/** Same problem on many frames is one problem, with the times it shows. */
export function group(list) {
  const map = new Map();
  for (const p of list) { const key = `${p.kind}|${p.text}`; const g = map.get(key) || { ...p, from: p.t, to: p.t }; g.to = p.t; map.set(key, g); }
  return [...map.values()];
}

export function readVideo(log) {
  const all = (re) => [...log.matchAll(re)].map((m) => m.slice(1).map(Number));
  const starts = all(/freeze_start: ([\d.]+)/g), lens = all(/freeze_duration: ([\d.]+)/g);
  return {
    frozen: starts.map(([s], i) => [s, lens[i]?.[0] ?? null]),
    black: all(/black_start:([\d.]+) black_end:([\d.]+)/g),
    loudness: Number(/Integrated loudness:\s+I:\s+(-?[\d.]+)/.exec(log)?.[1] ?? NaN),
    peak: Number(/True peak:\s+Peak:\s+(-?[\d.]+)/.exec(log)?.[1] ?? NaN),
  };
}

export async function check(target, o = {}) {
  const s = scene(target), web = await serve(s.root), browser = await launch();
  mkdirSync(s.out, { recursive: true });
  try {
    const { page, stage, errors } = await open(browser, web.url, s, 0.5);
    const every = Number(o.every) || Math.max(0.5, stage.duration / 48), times = [];
    for (let t = 0; t < stage.duration; t += every) times.push(Number(t.toFixed(2)));
    const found = [], cells = [];
    for (const t of times) {
      await page.evaluate((v) => window.seek(v), t);
      const shot = `data:image/png;base64,${(await page.screenshot()).toString("base64")}`;
      const list = judge(await page.evaluate(readText, shot), stage, t);
      found.push(...list);
      cells.push({ t, shot, bad: list.length > 0 });
    }
    const [x0, y0, x1, y1] = stage.safe, wide = stage.W > stage.H, cw = wide ? 420 : 220, k = cw / stage.W;
    const sheet = await browser.newPage({ viewport: { width: (cw + 10) * (wide ? 4 : 8) + 10, height: 600 } });
    await sheet.setContent(`<body style="margin:10px;background:#17161c;display:flex;flex-wrap:wrap;gap:10px;font:14px monospace">${cells.map((c) => `<div style="position:relative;width:${cw}px;outline:${c.bad ? "3px solid #ff5a5a" : "none"}"><img src="${c.shot}" style="width:100%;display:block"><i style="position:absolute;left:${x0 * k}px;top:${y0 * k}px;width:${(x1 - x0) * k}px;height:${(y1 - y0) * k}px;border:1px dashed #35e07f"></i><b style="position:absolute;left:0;top:0;background:#000;color:#fff;padding:1px 5px">${c.t}s</b></div>`).join("")}</body>`);
    await sheet.screenshot({ path: join(s.out, "check.png"), fullPage: true });

    // Voice lines that talk over each other, or get cut off by the end of the video.
    const said = await page.evaluate(() => Promise.all([...document.querySelectorAll("audio[data-voice]")].map(async (el) => {
      if (el.readyState < 1) await new Promise((r) => { el.onloadedmetadata = el.onerror = r; setTimeout(r, 3000); el.load(); });
      return { src: el.getAttribute("src"), at: window.stage.audio.find((a) => a.src === el.getAttribute("src"))?.at ?? 0, seconds: el.duration || 0 };
    })));
    found.push(...voices(said, stage.duration));

    const problems = group(found).map((p) => `${p.kind}: ${p.text ? `"${p.text}" ` : ""}${p.why} (${p.from === p.to ? `${p.from} s` : `${p.from} to ${p.to} s`})`);
    problems.unshift(...[...new Set(errors)].map((e) => `page error: ${e}`));
    const notes = [], film = join(s.out, `${s.name}.mp4`);
    if (existsSync(film)) {
      const v = readVideo(measure(["-i", film, "-vf", "freezedetect=n=-55dB:d=2.5,blackdetect=d=0.5:pix_th=0.03:pic_th=0.995", "-af", "ebur128=peak=true"]));
      for (const [at, len] of v.frozen) notes.push(`nothing moves for ${len ? `${len.toFixed(1)} s` : "the rest"} from ${at.toFixed(1)} s`);
      for (const [a, b] of v.black) problems.push(`black: ${a.toFixed(1)} to ${b.toFixed(1)} s`);
      if (stage.audio.length && !(v.loudness > -40)) problems.push("the video is silent, but the scene has sound");
      else if (stage.audio.length) notes.push(`loudness ${v.loudness} LUFS (aim: -14), peak ${v.peak} dB`);
    }
    writeFileSync(join(s.out, "check.json"), JSON.stringify({ problems, notes }, null, 2));
    console.log(problems.length ? `${problems.length} to fix:\n- ${problems.join("\n- ")}` : "Nothing to fix.");
    if (notes.length) console.log(`Worth knowing:\n- ${notes.join("\n- ")}`);
    console.log(`Look at ${join(s.out, "check.png")}`);
    return problems;
  } finally {
    await browser.close();
    web.close();
  }
}

if (isMain(import.meta)) {
  const o = args();
  await check(o._[0], o).then((p) => { process.exitCode = p.length ? 1 : 0; }, (e) => die(e.message));
}
