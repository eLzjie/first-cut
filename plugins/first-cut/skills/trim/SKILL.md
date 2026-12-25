---
name: trim
description: Cuts raw talking footage down to the good parts by removing ums, pauses, false starts and repeated takes on word boundaries, then checks every cut. Use when someone has raw video of a person talking, several takes, a podcast or a long recording and wants it tightened, or wants captions on it.
license: MIT
argument-hint: "<video file> [what to keep, or how long]"
---

# Trim talking footage

Whisper runs on their computer and nothing is uploaded. Paths are relative to this file; run the scripts from the project folder.

1. Copy the video into the post's `src/`. The original stays untouched.
2. `python ../../scripts/cut.py words src/raw.mp4 --names "<names and terms to spell right>"` writes a take sheet. Read it.
3. Choose what stays. Keep the clearest take of anything said twice, usually the last. Drop fillers, false starts and pauses over about 0.4 s, and leave a breath where the tone is calm. Don't change what they meant: never join two sentences into something they didn't say.
4. Show them the lines you'd keep and the new length before cutting.
5. Write `src/cut.json` and run `python ../../scripts/cut.py render src/cut.json`. Look at the `-checks.png` sheet: a jump cut is fine, a cut in the middle of a blink or a gesture isn't. Fix any "sound jumps" line it prints.
6. For captions, `python ../../scripts/words.py src/cut.mp4`, then use the make skill.
