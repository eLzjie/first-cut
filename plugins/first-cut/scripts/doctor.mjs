// Is this computer ready? node doctor.mjs [--install]
// --install adds playwright-core to ~/.first-cut (about 10 MB). It installs nothing else and changes nothing else.
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { args, has, HOME, launch, playwright } from "./lib.mjs";

const win = process.platform === "win32", mac = process.platform === "darwin", o = args();
if (o.install) {
  mkdirSync(HOME, { recursive: true });
  spawnSync("npm", ["install", "--prefix", HOME, "--no-audit", "--no-fund", "playwright-core@1"], { stdio: "inherit", shell: win });
}
const rows = [], row = (ok, name, fix, optional) => rows.push({ ok, name, fix, optional });
row(Number(process.versions.node.split(".")[0]) >= 20, `Node ${process.versions.node}`, "needs 20 or newer: nodejs.org");
let pw = true;
try { playwright(); } catch { pw = false; }
row(pw, "Playwright (drives Chrome)", "run this again with --install");
let chrome = false;
if (pw) { try { await (await launch()).close(); chrome = true; } catch { /* reported below */ } }
row(chrome, "Chrome or Edge", pw ? "install Google Chrome" : "checked after Playwright is in");
row(has("ffmpeg") && has("ffprobe"), "ffmpeg", win ? "winget install Gyan.FFmpeg" : mac ? "brew install ffmpeg" : "sudo apt install ffmpeg");
const python = ["python3", "python"].find((c) => spawnSync(c, ["-c", "import sys; sys.exit(sys.version_info < (3, 10))"], { stdio: "ignore" }).status === 0);
const lib = (names) => Boolean(python) && spawnSync(python, ["-c", `import ${names}`], { stdio: "ignore" }).status === 0;
row(lib("numpy, PIL"), "Python with numpy and Pillow (reading reference videos, making sound)", python ? `${python} -m pip install numpy pillow` : "Python 3.10 or newer: python.org", true);
row(lib("faster_whisper"), "faster-whisper (captions and trimming talk, runs on this computer)", `${python || "python"} -m pip install faster-whisper`, true);
row(lib("kokoro_onnx"), "kokoro-onnx (reads a script out loud, runs on this computer)", `${python || "python"} -m pip install kokoro-onnx`, true);
row(lib("yt_dlp"), "yt-dlp (reference videos from a link)", `${python || "python"} -m pip install yt-dlp`, true);
for (const r of rows) console.log(`${r.ok ? "ok      " : r.optional ? "optional" : "FIX     "}  ${r.name}${r.ok ? "" : `: ${r.fix}`}`);
const missing = rows.filter((r) => !r.ok && !r.optional).length;
console.log(missing ? `\n${missing} to fix before you can film.` : "\nReady to film.");
process.exitCode = missing ? 1 : 0;
