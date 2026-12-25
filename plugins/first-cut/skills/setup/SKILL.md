---
name: setup
description: Checks that this computer can make videos with First Cut and helps install what's missing. Use when First Cut is new on a computer, or when one of its scripts fails because something isn't installed.
license: MIT
---

# Set up First Cut

1. Run `node ../../scripts/doctor.mjs` (relative to this file). It changes nothing.
2. For each FIX line, say what it is and how big it is, then ask before installing. `--install` adds Playwright, about 10 MB, in `~/.first-cut`. It needs Chrome or Edge, and ffmpeg.
3. The lines marked optional are only for reading reference videos, captions, trimming talk and a generated voice. Offer them when they're needed. Captions download a speech model once, about 460 MB; set `FIRST_CUT_WHISPER=small.en` or `base` for a smaller or English-only one. The voice downloads its model once, 354 MB.
4. Run it again until it says "Ready to film."

If Chrome is open and something is locked, nothing needs closing: First Cut starts its own window in the background.
