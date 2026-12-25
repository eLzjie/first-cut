<a href="https://www.elicelino.com/firstcut"><img src="assets/hero.svg" width="100%" alt="First Cut. Idea in, first cut out. Bring an idea, a style and a reference, and get back a finished post in your brand, already checked."></a>

# First Cut

A content studio inside Claude Code and Codex. Tell it the idea, the style and a video you like. It writes the hooks, builds the post in your brand, looks at its own frames, fixes what's wrong, and hands you a finished file.

Reels, ads, launch videos, carousels and stills.

<a href="https://www.elicelino.com/firstcut#watch"><img src="assets/watch.jpg" width="100%" alt="Watch First Cut work, a 34 second video made with First Cut"></a>

That video was made with First Cut. [Its scene is in this repo](examples/first-cut-launch/scene.html).

## Install

**Claude Code**

```
/plugin marketplace add eLzjie/first-cut
/plugin install first-cut@first-cut
```

**Codex**

```
codex plugin marketplace add eLzjie/first-cut
```

Then install First Cut from the plugins list.

**Any other agent that reads `SKILL.md` files:** clone this repo and point it at `plugins/first-cut/skills`. Keep the folder together, because the skills share scripts.

Then say `set up First Cut`. It needs Node 20, Chrome or Edge, and ffmpeg. Python is only for captions, trimming talk and reading reference videos.

## Say what you want

| You say | You get |
|---|---|
| "Make a 20 second reel about why our quotes take a day" | Three hooks to choose from, then the video, cover and post text |
| "Make one like this" plus a video | A breakdown of its cuts, pace, text and sound, then the same format with your content |
| "Give it a voice" | The script read out loud, scenes cut to the words, and the music out of its way |
| "Cut the ums out of this and add captions" | A tight cut on word boundaries, with every join checked |
| "What should we post next?" | Five ideas, ranked, with the evidence for each |
| "Set up our brand" plus your website | One file with your look, voice and the facts you're allowed to claim |

## A post is a web page

There's no video editor and no framework to learn. A scene is HTML with time marks on it:

```html
<body data-format="9x16" data-duration="12">
  <section class="scene" data-out="3">
    <h1 data-split data-enter="mask">Your ad is fine. <em>Your page isn't.</em></h1>
  </section>
  <section class="scene" data-in="3">
    <div data-count="25.5" data-suffix="%">25.5%</div>
  </section>
  <audio src="src/bed.wav" data-gain="0.5"></audio>
  <script src="stage.js"></script>
</body>
```

Open it in a browser and it plays. If Chrome can show it, First Cut can film it: CSS animations, SVG, canvas, video, your own fonts. The renderer sets the clock for every frame, so the same scene always gives the same video. A 9 second reel at 1080 x 1920 took 7 seconds to film on the computer this was built on.

[Everything a scene can do](plugins/first-cut/references/scene.md)

## It checks its own work

Before you see anything, `check.mjs` reads the post every half second:

```
4 to fix:
- safe zone: "Book today" 519 px past the bottom (0 to 2 s)
- too faint: "from 9 to 5" contrast 1.2, wants 3 or more (0 to 2 s)
- cut off: "Same-day repairs" part of the text is outside its box (3 to 5 s)
- first frame: nothing big to read at 0 s, and that frame is the thumbnail in many feeds (0 s)
```

After filming it listens and watches too: loudness, silence, black frames, and stretches where nothing moves.

## Sound with nothing to clear

`sound.py` makes music and effects in code, so there's no licence and no claim against your video. Tell it where the drums come in.

## A voice, without a studio or a subscription

`voice.py` reads your script with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), an open voice model that runs on your computer. Nothing is uploaded and nothing is billed. Write one line per scene, cut the scenes to the lengths it gives you, and mark the music `data-duck` so it drops while the voice speaks. Both launch videos were made this way.

Your own voice is better still: record the same lines and drop the files in.

## What it won't do

- Use anyone else's footage, music, words or face.
- Invent reviews, numbers or deadlines.
- Post anything. You do that.

## Goes with Copy Cat

[Copy Cat](https://github.com/eLzjie/copy-cat) finds the ads and pages that work in your market and helps you build your own. Both read the same `brand/brand.json`.

Prefer another renderer? The skills for hooks, breakdowns, trimming and honest claims work just as well with HyperFrames or Remotion.

## Tests

`node --test "tests/*.test.mjs"` films in a real browser, and `python tests/voice_test.py` checks the voice script. Found something wrong? Open an issue with the scene that broke it.

MIT licence. Made by [Eli Celino](https://www.elicelino.com), who builds funnels, apps and ads for founders.
