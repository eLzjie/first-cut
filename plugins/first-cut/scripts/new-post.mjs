// Starts a post: node new-post.mjs "<name>" [--format 9x16|4x5|1x1|16x9] [--slides]
// Makes posts/<date>-<name>/ with brief.md, scene.html, the stage and the brand's CSS, so the folder works on its own.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { args, die, isMain, PLUGIN } from "./lib.mjs";

export const slug = (s) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);

export function newPost(name, o = {}) {
  if (!name || !slug(name)) die('Name the post: new-post.mjs "why your ads look expensive"');
  const dir = join(o.dir || "posts", `${new Date().toLocaleDateString("en-CA")}-${slug(name)}`);
  if (existsSync(dir)) die(`${dir} already exists.`);
  mkdirSync(join(dir, "src"), { recursive: true });
  const format = o.format || (o.slides ? "4x5" : "9x16");
  const read = (f) => readFileSync(join(PLUGIN, "starters", f), "utf8").replaceAll("{{name}}", name).replaceAll("{{format}}", format);
  writeFileSync(join(dir, "brief.md"), read("brief.md"));
  writeFileSync(join(dir, "scene.html"), read(o.slides ? "slides.html" : "scene.html"));
  for (const f of ["stage.js", "stage.css"]) copyFileSync(join(PLUGIN, "stage", f), join(dir, f));
  const own = join("brand", "brand.css");
  copyFileSync(existsSync(own) ? own : join(PLUGIN, "starters", "brand.css"), join(dir, "brand.css"));
  if (!existsSync(own)) console.log("No brand/brand.css yet, so this uses plain defaults. /first-cut:brand-kit makes one.");
  console.log(dir);
  return dir;
}

if (isMain(import.meta)) { const o = args(); newPost(o._[0], o); }
