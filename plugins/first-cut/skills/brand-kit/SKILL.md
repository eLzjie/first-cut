---
name: brand-kit
description: Saves a brand's look and voice, meaning its colours, type, shape, motion, tone and rules, so every post comes out on brand. Use when someone wants to set up or change their brand, match their website, or when posts keep coming out looking generic.
license: MIT
argument-hint: "<website, images, or a few words about the feel>"
---

# Set up the brand

One brand, two files: `brand/brand.json` (the facts) and `brand/brand.css` (the same colours and type, as the scenes read them). Copy Cat reads the same `brand.json`, so do this once.

1. **Look at what exists.** Open their site, their last posts, a logo file or a deck. Read real colours and typefaces from the page's styles rather than guessing from a picture. No brand yet? Ask for three words for how it should feel and one brand they admire, then propose one direction, not five.
2. **Ask only for what you can't see:** who it speaks to, how it talks (three words, plus something it would never say), anything that must never appear, and which facts and numbers are true, with where each came from.
3. **Write `brand.json`** in the shape of `../../references/brand-kit.md`. Leave out what you don't know.
4. **Write `brand.css`** from it, with the same variable names as `../../starters/brand.css`. Use fonts they're allowed to use. Google Fonts are safe: download the files into `brand/fonts/` and load them with `@font-face`, so a video looks the same offline.
5. **Show it, don't describe it.** Make a one-frame scene with a headline, a sentence, a number and a button in the brand, take the still, and ask "Does this look like you?" Change it until it does.

Never copy another brand's logo, name, photos or typeface files into a kit.
