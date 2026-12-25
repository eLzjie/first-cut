// Dust in the beam, and the light on the wire. Everything comes from the time, so every render is the same.
(() => {
  const c = document.getElementById("dust"), g = c.getContext("2d"), W = (c.width = 1920), H = (c.height = 1080);
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const motes = Array.from({ length: 170 }, () => { const near = r() < 0.6; return { x: near ? W / 2 + (r() - 0.5) * 900 : r() * W, y: r() * H, s: 0.7 + r() * 2.1, v: 6 + r() * 20, d: r() * 6.28, o: 0.12 + r() * 0.5, c: r() < 0.3 ? "203,182,255" : "255,255,255" }; });
  const wire = document.querySelector(".wire"), stops = wire ? [...wire.querySelectorAll("span")] : [];
  const from = parseFloat(wire?.dataset.in ?? 0), to = parseFloat(wire?.dataset.out ?? 1);
  window.onframe = (t) => {
    g.clearRect(0, 0, W, H);
    for (const m of motes) {
      const y = (((m.y - t * m.v) % H) + H) % H, x = m.x + Math.sin(t * 0.5 + m.d) * 16, tw = 0.65 + 0.35 * Math.sin(t * 1.4 + m.d * 3);
      g.fillStyle = `rgba(${m.c},${(m.o * tw * (1 - (y / H) * 0.55)).toFixed(3)})`;
      g.beginPath();
      g.arc(x, y, m.s, 0, 6.283);
      g.fill();
    }
    if (!wire) return;
    // The light rests at each step and moves between them, on the times in data-at.
    const pts = [[from, 0], ...stops.map((s) => [parseFloat(s.dataset.at), parseFloat(s.style.left) / 100]), [to, 1]];
    let at = 0;
    for (let i = 1; i < pts.length; i++) {
      const [t1, x1] = pts[i], x0 = pts[i - 1][1], p = Math.min(1, Math.max(0, (t - (t1 - 0.7)) / 0.7));
      if (t >= t1 - 0.7) at = x0 + (x1 - x0) * (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
    }
    wire.style.setProperty("--at", at.toFixed(4));
    stops.forEach((s) => s.classList.toggle("on", t >= parseFloat(s.dataset.at) - 0.1));
  };
})();
