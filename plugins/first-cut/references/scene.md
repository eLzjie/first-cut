# Writing a scene

A scene is a web page. Style it with ordinary CSS and tell it when things happen with `data-` marks. Open the file in a browser to play it: space plays, the arrows step one frame, S shows the safe zone.

```html
<body data-format="9x16" data-duration="12" data-cover="1.5">
  <section class="scene" data-out="3">
    <h1 data-split data-enter="mask">Your ad is fine. <em>Your page isn't.</em></h1>
  </section>
  <section class="scene" data-in="3" data-out="7">
    <video src="src/walk.mp4" data-in="0" data-from="4.2"></video>
    <div class="n" data-count="25.5" data-suffix="%" data-enter="rise">25.5%</div>
  </section>
  <audio src="src/bed.wav" data-gain="0.5" data-fade-out="1"></audio>
  <script src="stage.js"></script>
</body>
```

## On the body

| Mark | What |
|---|---|
| `data-format` | `9x16` (1080 x 1920), `4x5` (1080 x 1350), `1x1` (1080 x 1080), `16x9` (1920 x 1080) |
| `data-duration` | length in seconds |
| `data-fps` | 30 unless you say otherwise |
| `data-cover` | the second to use for `out/cover.jpg` |

## When things are on screen

`data-in` and `data-out`, in seconds, **counted from the start of whatever they're inside**. Move a scene and everything in it moves too. Leave out `data-out` and it stays.

## How things arrive and leave

| Mark | Values |
|---|---|
| `data-enter` | `rise` `drop` `left` `right` `pop` `blur` `wipe` `mask` `fade` `type` |
| `data-delay`, `data-dur` | seconds; the default length is 0.7 |
| `data-ease` | any CSS easing |
| `data-split` | each word arrives on its own; `data-stagger="0.05"` is the gap. With `mask`, each word rises out of its own line |
| `data-exit` | `fade` `rise` `drop` `blur`, just before `data-out`. Things with an entrance fade out unless you use `none` |
| `data-cps` | letters per second for `type` |

**Any CSS animation works too,** with `animation-delay` counted from the start of the video. So does the Web Animations API. The renderer sets the clock, so don't use timers, `requestAnimationFrame` or `Math.random()`: they'd give a different picture on each run. For canvas or your own maths, define `window.onframe = (t) => { ... }`, which gets the time in seconds for every frame.

`--t` on the page is the time. `--p` on anything with a `data-out` runs from 0 to 1 while it's on screen, for example `transform: scale(calc(1 + var(--p) * 0.08))` for a slow push in.

## Numbers, footage, captions, sound

- **Counting:** `data-count="2500"` with `data-prefix`, `data-suffix`, `data-from`, `data-count-dur`. Decimals follow the number you write.
- **Video:** `data-in` puts it on screen, `data-from` is where in the clip to start, `data-speed` changes the pace. The clip's own sound isn't used; add it as `<audio>` with the same times.
- **Captions:** `<div class="captions" data-words="src/voice.words.json" data-per="3">`. The word being said gets the class `now`, and words already said get `said`. You style them.
- **Sound:** `<audio src data-at data-gain data-from data-length data-fade-in data-fade-out>`. The finished mix is set to -14 LUFS, about what the feeds play at, so set levels against each other. Music under a voice sits around 0.2 to 0.3.
- **Voice:** `data-voice` on each spoken line and `data-duck` on the music, and the music drops while someone talks. The check tells you when one line runs into the next.

## Slides

A page of `.slide` boxes becomes numbered PNGs: `node scripts/slides.mjs <post>`.

## If it looks wrong

- Text with `mask` that shows too early: the words need `data-split`.
- Bands in a dark gradient: put a faint noise image over it.
- Something decorative that breaks a check on purpose: `data-check="off"`.
