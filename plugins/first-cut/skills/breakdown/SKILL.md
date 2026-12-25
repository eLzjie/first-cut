---
name: breakdown
description: Works out how a video, reel, ad or carousel is made, meaning its hook, cuts, pace, on-screen text, colour, sound and why it holds attention, and writes a recipe for making something in that format. Use when someone shares a video or link they like, asks why something works, or says "make one like this" or "copy this style".
license: MIT
argument-hint: "<video file or link>"
---

# Break down a reference

Learn the format, then make your own. Never reuse the other person's footage, sound, words, graphics or face.

Paths are relative to this file. Run the scripts from the person's project folder.

1. **Measure it.** `python ../../scripts/breakdown.py <file or link> --name <short-name>` writes `refs/<name>/`. If the site refuses the download, ask them to save or screen-record it into `refs/inbox/` and use that file. For a carousel or a still, open the images and go to step 3.
2. **Look at all of it.** Open `hook.png`, `shots.png`, `text.png`, `timeline.png` and `palette.png`, and read `facts.json` and the transcript. For one moment that matters, `python ../../scripts/cut.py view <file> --start 4 --end 5`. Orange marks on the timeline are cuts inside a shot that the measurement can miss.
3. **Write `refs/<name>/card.md`:**
   - **Hook:** what's on screen and in text in the first 3 seconds, and why someone stops.
   - **Structure:** each beat, its seconds and its job. Where the pace changes.
   - **Text:** the class of typeface (say "heavy grotesque", not a guess at the name), size against the frame, place, how it arrives, what gets emphasis.
   - **Movement:** kinds of cut and what they land on, camera, transitions.
   - **Look and sound:** colour in words, grain, voice, tempo, effects and where they hit.
   - **Why it works:** the feeling, and who would send it to whom.
   - **The recipe:** the same format for this brand, beat by beat, with what they'd need to film. Mark what to leave out.
4. **Tell them** in a few lines, with two or three key frames, and offer to make one. The make skill builds from the card.

Say what you measured and what you're judging. A video can work because of who posted it, not how it's cut. If you can't tell, say so.
