// The engine, end to end in a real browser: node --test "tests/*.test.mjs"
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { group, judge, readVideo, voices } from "../plugins/first-cut/scripts/check.mjs";
import { check } from "../plugins/first-cut/scripts/check.mjs";
import { args, launch, open, scene, serve } from "../plugins/first-cut/scripts/lib.mjs";
import { newPost, slug } from "../plugins/first-cut/scripts/new-post.mjs";
import { mix } from "../plugins/first-cut/scripts/render.mjs";

const dir = mkdtempSync(join(tmpdir(), "first-cut-"));
let browser, web, page, post;
before(async () => {
  post = newPost("Test Póst!", { dir });
  const s = scene(post);
  web = await serve(s.root);
  browser = await launch();
  ({ page } = await open(browser, web.url, s));
});
after(async () => { await browser?.close(); web?.close(); rmSync(dir, { recursive: true, force: true }); });
const at = (t, fn) => page.evaluate(async ([time, body]) => { await window.seek(time); return new Function(body)(); }, [t, `return (${fn})()`]);

test("words start hidden behind their mask, one by one", async () => {
  const hidden = "() => [...document.querySelectorAll('h1 .fc-in')].map((e) => e.getBoundingClientRect().top - e.parentElement.getBoundingClientRect().top)";
  assert.ok((await at(0, hidden)).every((d) => d > 100));
  const mid = await at(0.2, hidden);
  assert.ok(mid[0] < mid.at(-1), "the first word is ahead of the last");
  assert.ok((await at(2, hidden)).every((d) => Math.abs(d) < 1));
});
test("scenes switch on time, and nested times count from the scene", async () => {
  const shown = "() => [...document.querySelectorAll('.scene')].map((e) => getComputedStyle(e).visibility)";
  assert.deepEqual(await at(1, shown), ["visible", "hidden", "hidden"]);
  assert.deepEqual(await at(2.6, shown), ["hidden", "visible", "hidden"]);
  assert.deepEqual(await at(8.9, shown), ["hidden", "hidden", "visible"]);
});
test("the same time always gives the same picture, whichever way you arrive", async () => {
  await at(3.1, "() => 0");
  const a = await page.screenshot();
  await at(8, "() => 0");
  await at(3.1, "() => 0");
  assert.ok(a.equals(await page.screenshot()));
});
test("numbers count up and land exactly", async () => {
  const n = "() => document.querySelector('[data-count]').textContent";
  assert.equal(await at(2.6, n), "0");
  assert.equal(await at(5.5, n), "3");
});
test("the starter passes its own check", async () => assert.deepEqual(await check(post, { every: 1 }), []));
test("the check finds text under the app's buttons, tiny text, faint text and an empty first frame", async () => {
  const bad = newPost("bad", { dir }), f = join(bad, "scene.html");
  writeFileSync(f, readFileSync(f, "utf8").replace(/<h1[\s\S]*?<\/h1>/, '<p style="position:absolute;left:0;top:1700px">low</p><p style="font-size:14px">tiny</p><p style="color:#222">faint</p><p style="position:absolute;left:100px;top:600px">one</p><p style="position:absolute;left:104px;top:608px">two</p>'));
  const kinds = (await check(bad, { every: 1 })).map((p) => p.split(":")[0]);
  for (const k of ["safe zone", "too small", "too faint", "overlap", "first frame"]) assert.ok(kinds.includes(k), k);
});
test("tight stacked headlines are not an overlap", async () => {
  const tight = newPost("tight", { dir }), f = join(tight, "scene.html");
  writeFileSync(f, readFileSync(f, "utf8").replace(/<h1[\s\S]*?<\/h1>/, '<h1 style="line-height:.95">First big line</h1><h1 style="line-height:.95">Second big line</h1>'));
  assert.ok(!(await check(tight, { every: 1 })).some((p) => p.startsWith("overlap")));
});
test("only a post's own folder is served", async () => assert.equal((await fetch(`${web.url}/..%2f..%2fpackage.json`)).status, 404));
test("voice, music and effects mix to exactly the length asked for", () => {
  const one = { from: 0, length: 0, gain: 0.5, fadeIn: 0, fadeOut: 0 };
  for (const effects of [1, 4, 9]) {
    const list = [{ ...one, at: 0.2, voice: true }, { ...one, at: 1.6, voice: true }, { ...one, at: 0, duck: true, fadeOut: 1 }, ...Array.from({ length: effects }, (_, i) => ({ ...one, at: i * 0.3 }))];
    // -t and -fs are only here to protect the computer if this ever breaks: the mix has to stop by itself at 4 s.
    const r = spawnSync("ffmpeg", ["-v", "error", ...list.flatMap(() => ["-f", "lavfi", "-i", "sine=duration=1:sample_rate=48000"]), "-filter_complex", mix(list, 4), "-map", "[out]", "-t", "20", "-fs", "20M", "-f", "s16le", "-ac", "1", "-ar", "8000", "-"], { maxBuffer: 5e6, timeout: 20000 });
    assert.equal((r.stdout.length / 16000).toFixed(1), "4.0", `${effects} effects`);
  }
});
test("small pieces", () => {
  assert.deepEqual(args(["a", "--draft", "--from", "2"]), { _: ["a"], draft: true, from: "2" });
  assert.equal(slug("Why your ADS look: expensive?"), "why-your-ads-look-expensive");
  assert.equal(slug("Café Niño"), "cafe-nino");
  assert.match(mix([{ at: 1.5, from: 0, length: 0, gain: 0.5, fadeIn: 0, fadeOut: 1 }], 10), /adelay=1500\|1500\[a0\];\[a0\]amix=inputs=1/);
  const v = { from: 0, length: 0, gain: 1, fadeIn: 0, fadeOut: 0 }, ducked = mix([{ ...v, at: 1, voice: true }, { ...v, at: 0, duck: true }, { ...v, at: 2 }], 5);
  assert.match(ducked, /\[a0\]amix=inputs=1.*\[voice\]\[key\]/);
  assert.match(ducked, /\[a1\]amix=inputs=1.*\[music\];\[music\]\[key\]sidechaincompress/);
  assert.match(ducked, /\[a2\]\[voice\]\[ducked\]amix=inputs=3/);
  assert.doesNotMatch(mix([{ ...v, at: 0, voice: true }], 5), /sidechain/);
  assert.deepEqual(voices([{ src: "2", at: 2, seconds: 2 }, { src: "1", at: 0, seconds: 2.5 }], 3).map((x) => x.why), ["is still talking when 2 starts, 0.5 s too long", "runs 1.0 s past the end of the video"]);
  assert.deepEqual(voices([{ src: "1", at: 0, seconds: 1.9 }, { src: "2", at: 2, seconds: 1 }], 3), []);
  const p = { kind: "too small", text: "x", why: "y" };
  assert.deepEqual(group([{ ...p, t: 0 }, { ...p, t: 1 }]).map((g) => [g.from, g.to]), [[0, 1]]);
  assert.equal(judge([], { safe: [0, 0, 1, 1], format: "9x16" }, 0)[0].kind, "first frame");
  assert.deepEqual(readVideo("freeze_start: 3\nfreeze_duration: 2.7\nIntegrated loudness:\n    I:  -14.1 LUFS").frozen, [[3, 2.7]]);
});
