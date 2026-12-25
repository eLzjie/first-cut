// Carousels and stills: every .slide on a page becomes a PNG.
//   node slides.mjs <post folder | page.html> [--scale 1]
// Writes out/01.png, out/02.png ... at the size of the slide, plus out/sheet.png with all of them side by side.
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { args, die, isMain, launch, scene, serve } from "./lib.mjs";

export async function slides(target, o = {}) {
  const s = scene(target), web = await serve(s.root), browser = await launch();
  mkdirSync(s.out, { recursive: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 1400 }, deviceScaleFactor: Number(o.scale) || 1 });
    await page.goto(`${web.url}${s.path}?render`, { waitUntil: "networkidle" });
    await page.evaluate(async () => { await window.stage?.ready; await document.fonts.ready; });
    const found = await page.locator(".slide").all();
    if (!found.length) die('No slides: give each one class="slide".');
    const files = [];
    for (const [i, el] of found.entries()) {
      const file = join(s.out, `${String(i + 1).padStart(2, "0")}.png`);
      await el.screenshot({ path: file });
      files.push(file);
      const over = await el.evaluate((n) => (n.scrollWidth > n.clientWidth + 2 || n.scrollHeight > n.clientHeight + 2 ? `${n.scrollWidth}x${n.scrollHeight} in ${n.clientWidth}x${n.clientHeight}` : ""));
      if (over) { console.log(`slide ${i + 1}: something runs off the edge (${over})`); process.exitCode = 1; }
    }
    const sheet = await browser.newPage({ viewport: { width: Math.min(files.length, 5) * 330 + 10, height: 600 } });
    await sheet.setContent(`<body style="margin:10px;background:#17161c;display:flex;flex-wrap:wrap;gap:10px">${files.map((f) => `<img style="width:320px;height:auto" src="data:image/png;base64,${readFileSync(f).toString("base64")}">`).join("")}</body>`);
    await sheet.screenshot({ path: join(s.out, "sheet.png"), fullPage: true });
    console.log(`${files.length} slides in ${s.out}. Look at sheet.png.`);
    return files;
  } finally {
    await browser.close();
    web.close();
  }
}

if (isMain(import.meta)) {
  const o = args();
  await slides(o._[0], o).catch((e) => die(e.message));
}
