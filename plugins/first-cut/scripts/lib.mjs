// Shared by the First Cut scripts: arguments, a small file server, Chrome and ffmpeg.
import { spawn, spawnSync } from "node:child_process";
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const HOME = join(homedir(), ".first-cut");
export const PLUGIN = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const isMain = (meta) => Boolean(process.argv[1]) && meta.url === pathToFileURL(resolve(process.argv[1])).href;

export function args(argv = process.argv.slice(2)) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith("--")) out._.push(argv[i]);
    else if (argv[i + 1] === undefined || argv[i + 1].startsWith("--")) out[argv[i].slice(2)] = true;
    else out[argv[i].slice(2)] = argv[++i];
  }
  return out;
}

export const die = (message) => { console.error(message); process.exit(1); };

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".woff2": "font/woff2", ".ttf": "font/ttf" };

/** Serves one folder on this computer only, with byte ranges so video can seek. */
export function serve(root) {
  const base = resolve(root);
  const server = createServer((req, res) => {
    const file = resolve(base, "." + decodeURIComponent(new URL(req.url, "http://x").pathname));
    if ((file !== base && !file.startsWith(base + sep)) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end(); return; }
    const size = statSync(file).size, head = { "content-type": TYPES[extname(file).toLowerCase()] || "application/octet-stream", "accept-ranges": "bytes", "cache-control": "no-store" };
    const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range || "");
    if (!range) { res.writeHead(200, { ...head, "content-length": size }); createReadStream(file).pipe(res); return; }
    const from = Number(range[1]), to = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (from > to) { res.writeHead(416, { "content-range": `bytes */${size}` }).end(); return; }
    res.writeHead(206, { ...head, "content-length": to - from + 1, "content-range": `bytes ${from}-${to}/${size}` });
    createReadStream(file, { start: from, end: to }).pipe(res);
  });
  return new Promise((done) => server.listen(0, "127.0.0.1", () => done({ url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })));
}

/** Playwright from the project, or from the folder `doctor.mjs --install` fills. */
export function playwright() {
  for (const dir of [process.cwd(), HOME, join(homedir(), ".copy-cat")]) for (const name of ["playwright-core", "playwright"]) {
    try { return createRequire(join(dir, "x.js"))(name); } catch { /* try the next place */ }
  }
  throw new Error(`Playwright isn't installed yet. Run: node "${join(PLUGIN, "scripts", "doctor.mjs")}" --install`);
}

export async function launch(options = {}) {
  const { chromium } = playwright();
  let why;
  for (const channel of ["chrome", "msedge", undefined]) {
    try { return await chromium.launch({ channel, args: ["--force-color-profile=srgb", "--font-render-hinting=none", "--hide-scrollbars"], ...options }); } catch (e) { why ??= e; }
  }
  throw new Error(`Couldn't open Chrome or Edge. ${String(why).split("\n")[0]}`);
}

/** A post is a folder with scene.html, or any .html file. */
export function scene(target) {
  if (!target) die("Which post? Pass its folder, or an .html file.");
  const full = resolve(target), file = existsSync(full) && statSync(full).isDirectory() ? join(full, "scene.html") : full;
  if (!existsSync(file)) die(`No scene at ${file}`);
  // relative() gives a full path when the post is on another Windows drive.
  const dir = dirname(file), rel = relative(process.cwd(), dir), inside = !rel.startsWith("..") && !isAbsolute(rel);
  const root = inside ? process.cwd() : dir;
  return { file, dir, root, path: "/" + relative(root, file).split(sep).map(encodeURIComponent).join("/"), name: basename(file) === "scene.html" ? basename(dir) : basename(file, ".html"), out: join(dir, "out") };
}

export async function open(browser, base, s, scale = 1) {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1080 }, deviceScaleFactor: scale });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => { if (r.status() >= 400 && !r.url().endsWith("favicon.ico")) errors.push(`missing file: ${decodeURIComponent(new URL(r.url()).pathname)}`); });
  await page.goto(`${base}${s.path}?render`, { waitUntil: "load" });
  if (!(await page.evaluate(() => Boolean(window.stage)))) throw new Error(`The page has no stage.${errors.length ? ` ${errors[0]}` : " Does it load stage.js at the end of the body?"}`);
  const stage = await page.evaluate(async () => { await window.stage.ready; const { ready, ...rest } = window.stage; return rest; });
  await page.setViewportSize({ width: stage.W, height: stage.H });
  return { page, stage, errors };
}

export function ffmpeg(list, input) {
  const p = spawn("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", ...list], { stdio: [input ? "pipe" : "ignore", "ignore", "pipe"] });
  let err = "";
  p.stderr.on("data", (d) => (err += d));
  const done = new Promise((ok, no) => { p.on("error", no); p.on("close", (code) => (code ? no(new Error(`ffmpeg: ${err.trim().slice(-600)}`)) : ok())); });
  return input ? { stdin: p.stdin, done } : done;
}

/** ffmpeg's report text (it writes measurements to stderr). */
export const measure = (list) => spawnSync("ffmpeg", ["-hide_banner", "-nostats", ...list, "-f", "null", "-"], { encoding: "utf8", maxBuffer: 1 << 26 }).stderr || "";
export const has = (cmd, flag = "-version") => spawnSync(cmd, [flag], { stdio: "ignore" }).status === 0;
