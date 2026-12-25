/* First Cut stage: a web page you can film.
   Open the page in a browser and it plays. The renderer opens it with ?render and calls window.seek(t) for every frame,
   so every run gives the same video. How to write a scene: references/scene.md */
(() => {
  const SIZES = { "9x16": [1080, 1920], "4x5": [1080, 1350], "1x1": [1080, 1080], "16x9": [1920, 1080] };
  // Where apps don't cover the picture: [left, top, right, bottom]. Sources: references/platforms.md
  const SAFE = { "9x16": [65, 269, 1015, 1248], "4x5": [60, 60, 1020, 1290], "1x1": [60, 60, 1020, 1020], "16x9": [96, 64, 1824, 1016] };
  const body = document.body, root = document.documentElement;
  const format = body.dataset.format || "9x16", [W, H] = SIZES[format];
  const duration = parseFloat(body.dataset.duration || "10"), fps = parseInt(body.dataset.fps || "30", 10);
  root.style.setProperty("--w", `${W}px`);
  root.style.setProperty("--h", `${H}px`);

  const OUT = "cubic-bezier(.22,1,.36,1)";
  const ENTER = {
    rise: [{ opacity: 0, transform: "translateY(64px)" }, { opacity: 1, transform: "none" }],
    drop: [{ opacity: 0, transform: "translateY(-64px)" }, { opacity: 1, transform: "none" }],
    left: [{ opacity: 0, transform: "translateX(-90px)" }, { opacity: 1, transform: "none" }],
    right: [{ opacity: 0, transform: "translateX(90px)" }, { opacity: 1, transform: "none" }],
    pop: [{ opacity: 0, transform: "scale(.72)" }, { opacity: 1, transform: "scale(1.05)", offset: 0.55 }, { opacity: 1, transform: "none" }],
    blur: [{ opacity: 0, filter: "blur(26px)" }, { opacity: 1, filter: "blur(0px)" }],
    wipe: [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 -4% 0 0)" }],
    mask: [{ transform: "translateY(118%)" }, { transform: "none" }],
    fade: [{ opacity: 0 }, { opacity: 1 }],
  };
  const EXIT = {
    fade: [{ opacity: 1 }, { opacity: 0 }],
    rise: [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-56px)" }],
    drop: [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(56px)" }],
    blur: [{ opacity: 1, filter: "blur(0px)" }, { opacity: 0, filter: "blur(22px)" }],
  };
  const num = (el, key, fallback) => (el.dataset[key] === undefined ? fallback : parseFloat(el.dataset[key]));
  const all = (sel) => [...document.querySelectorAll(sel)];

  // data-in is counted from the parent scene's own start, so a scene can move without touching what's inside it.
  const startOf = (el) => {
    let t = 0;
    for (let e = el; e && e !== body; e = e.parentElement) t += num(e, "in", 0);
    return t;
  };

  // data-split: wrap each word so it can enter on its own.
  for (const el of all("[data-split]")) {
    const walk = (node) => {
      for (const child of [...node.childNodes]) {
        if (child.nodeType === 3) {
          const parts = child.textContent.split(/(\s+)/).filter((s) => s !== "");
          child.replaceWith(...parts.map((p) => {
            if (/^\s+$/.test(p)) return document.createTextNode(" ");
            const outer = document.createElement("span"), inner = document.createElement("span");
            outer.className = "fc-word";
            inner.className = "fc-in";
            inner.textContent = p;
            outer.append(inner);
            return outer;
          }));
        } else if (child.nodeType === 1 && child.tagName !== "BR") walk(child);
      }
    };
    walk(el);
  }

  const timed = all("[data-in],[data-out]").map((el) => {
    const start = startOf(el);
    return { el, start, end: el.dataset.out === undefined ? Infinity : start - num(el, "in", 0) + num(el, "out") };
  });

  for (const el of all("[data-enter]")) {
    const frames = ENTER[el.dataset.enter];
    if (!frames) continue; // "type" is handled below; anything else is a typo the checker reports
    const start = startOf(el) + num(el, "delay", 0), dur = num(el, "dur", 0.7), step = num(el, "stagger", 0.05);
    const targets = el.dataset.split !== undefined ? [...el.querySelectorAll(".fc-in")] : [el];
    targets.forEach((t, i) => t.animate(frames, { duration: dur * 1000, delay: (start + i * step) * 1000, easing: el.dataset.ease || OUT, fill: "both" }));
  }
  for (const { el, end } of timed) {
    const exit = EXIT[el.dataset.exit || (el.matches("[data-enter]") ? "fade" : "")];
    if (!exit || end === Infinity) continue;
    const dur = num(el, "exitDur", 0.25);
    el.animate(exit, { duration: dur * 1000, delay: (end - dur) * 1000, easing: "ease-in", fill: "forwards" });
  }

  const typed = all('[data-enter="type"]').map((el) => {
    const text = el.textContent, shown = document.createElement("span"), rest = document.createElement("span");
    rest.style.visibility = "hidden"; // keeps the line's width, so nothing jumps while it types
    el.replaceChildren(shown, rest);
    return { shown, rest, text, start: startOf(el) + num(el, "delay", 0), cps: num(el, "cps", 24) };
  });
  const counts = all("[data-count]").map((el) => ({
    el, to: num(el, "count"), from: num(el, "from", 0), start: startOf(el) + num(el, "delay", 0), dur: num(el, "countDur", 1.3),
    digits: (el.dataset.count.split(".")[1] || "").length, pre: el.dataset.prefix || "", post: el.dataset.suffix || "",
  }));
  const videos = all("video[data-in],video[data-from]").map((el) => {
    el.muted = true;
    el.playsInline = true;
    el.preload = "auto";
    return { el, start: startOf(el), from: num(el, "from", 0), speed: num(el, "speed", 1) };
  });
  const audio = all("audio").map((el) => {
    el.preload = "auto";
    return { el, src: el.getAttribute("src"), at: startOf(el) + num(el, "at", 0), gain: num(el, "gain", 1), from: num(el, "from", 0), length: num(el, "length", 0), fadeIn: num(el, "fadeIn", 0), fadeOut: num(el, "fadeOut", 0), voice: el.dataset.voice !== undefined, duck: el.dataset.duck !== undefined };
  });

  // Word-by-word captions: <div class="captions" data-words="voice.words.json">, from scripts/words.py
  const captions = all("[data-words]").map((el) => ({ el, start: startOf(el), per: num(el, "per", 3), chunks: [] }));
  const loadCaptions = Promise.all(captions.map(async (c) => {
    const words = await (await fetch(c.el.dataset.words)).json();
    let chunk = [];
    for (const w of words) {
      const prev = chunk.at(-1);
      if (chunk.length >= c.per || (prev && (w.s - prev.e > 0.45 || /[.?!]$/.test(prev.text)))) { c.chunks.push(chunk); chunk = []; }
      chunk.push(w);
    }
    if (chunk.length) c.chunks.push(chunk);
  }));

  const ease = (p) => 1 - Math.pow(1 - p, 4);
  let animations = null;

  window.seek = async (t) => {
    animations ??= document.getAnimations().map((a) => (a.pause(), a));
    for (const a of animations) a.currentTime = t * 1000;
    root.style.setProperty("--t", t.toFixed(4));
    for (const { el, start, end } of timed) {
      el.style.visibility = t >= start - 1e-6 && t < end ? "" : "hidden";
      if (end !== Infinity) el.style.setProperty("--p", Math.min(1, Math.max(0, (t - start) / (end - start))).toFixed(4));
    }
    for (const c of counts) {
      const v = c.from + (c.to - c.from) * ease(Math.min(1, Math.max(0, (t - c.start) / c.dur)));
      c.el.textContent = c.pre + v.toLocaleString("en-US", { minimumFractionDigits: c.digits, maximumFractionDigits: c.digits }) + c.post;
    }
    for (const c of typed) {
      const n = Math.min(c.text.length, Math.max(0, Math.floor((t - c.start) * c.cps)));
      c.shown.textContent = c.text.slice(0, n);
      c.rest.textContent = c.text.slice(n);
    }
    for (const c of captions) {
      const at = t - c.start, i = c.chunks.findIndex((k, j) => at >= k[0].s - 0.05 && at < (c.chunks[j + 1]?.[0].s ?? k.at(-1).e + 0.4) - 0.05);
      const chunk = c.chunks[i];
      c.el.innerHTML = chunk ? chunk.map((w) => `<span class="${at >= w.s - 0.02 && at < w.e + 0.08 ? "now" : at >= w.e ? "said" : ""}"></span>`).join(" ") : "";
      if (chunk) [...c.el.children].forEach((s, j) => (s.textContent = chunk[j].text));
    }
    window.onframe?.(t); // for canvas or anything else that needs the time
    await Promise.all(videos.map(({ el, start, from, speed }) => {
      const want = Math.max(0, from + (t - start) * speed);
      if (el.style.visibility === "hidden" || Math.abs(el.currentTime - want) < 1 / 240) return null;
      return new Promise((done) => {
        el.addEventListener("seeked", done, { once: true });
        setTimeout(done, 1500); // past the end of a clip there is no event: hold the last frame
        el.currentTime = Math.min(want, (el.duration || want) - 0.02);
      });
    }));
  };

  const ready = (async () => {
    await loadCaptions;
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
    await Promise.all(videos.map(({ el }) => (el.readyState >= 2 ? null : new Promise((done) => { el.addEventListener("loadeddata", done, { once: true }); el.addEventListener("error", done, { once: true }); }))));
    await window.seek(0);
  })();
  window.stage = { W, H, fps, duration, format, safe: SAFE[format], ready, audio: audio.map(({ el, ...a }) => a), cover: num(body, "cover", 0) };
  if (new URLSearchParams(location.search).has("render")) return;

  // Preview: fits the window, plays with sound. Space plays, arrows step a frame, S shows the safe zone.
  const bar = document.createElement("div");
  bar.className = "fc-bar";
  bar.innerHTML = '<button type="button">Play</button><input type="range" min="0" step="0.001" aria-label="Time"><output></output><span>space: play · arrows: one frame · S: safe zone</span>';
  const [button, range, out] = bar.children;
  range.max = duration;
  root.append(bar);
  const zone = document.createElement("div"), [x0, y0, x1, y1] = SAFE[format];
  zone.className = "fc-safe";
  zone.style.cssText = `left:${x0}px;top:${y0}px;width:${x1 - x0}px;height:${y1 - y0}px`;
  zone.hidden = true;
  body.append(zone);
  const fit = () => { const k = Math.min(innerWidth / W, (innerHeight - 56) / H); body.style.transform = `translate(${(innerWidth - W * k) / 2}px, 0) scale(${k})`; };
  addEventListener("resize", fit);
  fit();
  let t = 0, playing = false, last = 0;
  const show = () => { range.value = t; out.textContent = `${t.toFixed(2)} / ${duration.toFixed(1)} s`; return window.seek(t); };
  const hush = () => audio.forEach((a) => a.el.pause());
  const play = (on) => { playing = on; button.textContent = on ? "Pause" : "Play"; last = performance.now(); if (on) requestAnimationFrame(tick); else hush(); };
  const tick = async (now) => {
    if (!playing) return;
    t += (now - last) / 1000;
    last = now;
    if (t >= duration) { t = 0; hush(); }
    const on = (a) => t >= a.at && t < (a.length ? a.at + a.length : a.at + (a.el.duration || 0) - a.from), talking = audio.some((a) => a.voice && on(a));
    for (const a of audio) {
      const want = Math.min(1, a.gain) * (a.duck && talking ? 0.35 : 1);
      if (on(a) && a.el.paused) { a.el.currentTime = a.from + t - a.at; a.el.volume = want; a.el.play().catch(() => {}); }
      else a.el.volume += (want - a.el.volume) * 0.12;
    }
    await show();
    requestAnimationFrame(tick);
  };
  button.onclick = () => play(!playing);
  range.oninput = () => { play(false); t = parseFloat(range.value); show(); };
  addEventListener("keydown", (e) => {
    if (e.code === "Space") { e.preventDefault(); play(!playing); }
    if (e.key === "s" || e.key === "S") zone.hidden = !zone.hidden;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); play(false); t = Math.min(duration, Math.max(0, t + (e.key === "ArrowRight" ? 1 : -1) / fps)); show(); }
  });
  ready.then(show);
})();
