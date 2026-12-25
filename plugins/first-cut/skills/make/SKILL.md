---
name: make
description: Turns an idea into a finished post in the person's brand, as a reel, ad, launch video, carousel or still, with captions, sound and the post text. Use when someone wants a video, reel, short, TikTok, ad creative, motion graphic, product video, carousel or social post made or changed, even from one rough sentence.
license: MIT
argument-hint: "[the idea, plus any style, footage or reference]"
---

# Make a post

They bring an idea, a style and maybe a reference. You bring back a finished file that you have already checked.

Paths here are relative to this file. The scripts are in `../../scripts/`; run them from the person's project folder. If one fails because something isn't installed, use the setup skill.

## 1. Find out what's fixed

Look before asking: `brand/brand.json` (the look and voice), `posts/` (what they've made), `refs/` (videos already broken down), `results.md` (what worked).

Ask only what would change the video, in one message: who it's for, what they should do next, and what footage exists. If the idea is clear, skip the questions and say what you assumed.

No brand kit? For one post, take the look from what they gave you and carry on. Offer the brand-kit skill after.

## 2. Show a brief before you build

`node ../../scripts/new-post.mjs "<name>" --format 9x16` makes the folder (`4x5`, `1x1`, `16x9`; `--slides` for a carousel). Fill in `brief.md`:

- three hooks that are really different, with your pick marked;
- the beats: seconds, what's on screen, the words, the sound;
- where every fact comes from. Anything you can't source comes out.

Show the hooks and the beats in the chat and ask which hook. If they said to just build it, take your pick and go.

Read `../../references/craft.md` before the first brief of a session. With a reference, use the breakdown skill first and build from its card.

## 3. Build

Write `scene.html`. It's a normal web page with time marks: `../../references/scene.md` has all of them. Design it like a page worth looking at. The starter shows how the marks work, not how a post should look.

- **Footage:** copy it into the post's `src/`. Never move or edit the original. Raw talking footage goes through the trim skill first.
- **Voice:** their own recording first, if they'll make one. Otherwise `python ../../scripts/voice.py script.txt --out src/voice` reads one line per scene and gives the lengths. Offer two or three voices with `--try` and let them pick by ear.
  - Cut each scene to its line plus a breath, never the other way round. Say the same words the screen shows, or fewer.
  - Mark the takes `data-voice` and the music `data-duck`.
  - `python ../../scripts/words.py src/voice/01.wav` gives word times. Use them for captions, to land pictures on words, and to hear what a stranger would: a word it gets wrong is a word to respell in the script.
- **Sound:** `python ../../scripts/sound.py bed src/bed.wav --seconds 20 --drop 4` and `sfx src` make music and effects with no licence to clear. Put the drop on the reveal.
- **AI images or clips:** only with a tool they already have, and only after they agree to the cost. `../../references/ai-footage.md` has what makes them look real.

## 4. Check, then film

1. `node ../../scripts/check.mjs <post>` reads every half second of the page for text that's cut off, too small, faint, overlapping or under the app's buttons. Fix everything it lists.
2. Look at `out/check.png` yourself. Is the first frame worth stopping for? Does the eye know where to go? Would you keep watching at the halfway mark? The script can't answer these. Fix what bothers you, then look again.
3. `node ../../scripts/render.mjs <post> --draft` for a quick look, then without `--draft` for the real file.
4. Run the check again. With the video there, it also reports frozen stretches, black frames and loudness.

## 5. Hand it over

Give them the file, the cover and the post text: a first line that works alone, no begging for likes, five hashtags at most. Say what's AI-made, since most apps want that labelled. Name the one thing you'd test next.

Never post or schedule it yourself.

## Honest by default

`../../references/honest.md` covers claims, proof, rights and AI labels. In short: real numbers with a source, no invented reviews, no income promises, no one else's footage, music or face.
