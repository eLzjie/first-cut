# Examples

Two launch videos, made with First Cut:

- [first-cut-launch](first-cut-launch/scene.html), 34 seconds. [Watch it](https://www.elicelino.com/firstcut#watch)
- [copy-cat-launch](copy-cat-launch/scene.html), 36 seconds. [Watch it](https://www.elicelino.com/copycat#watch)

Open a `scene.html` in Chrome to play it with sound. To film it yourself, from this folder:

```
node ../plugins/first-cut/scripts/check.mjs first-cut-launch
node ../plugins/first-cut/scripts/render.mjs first-cut-launch
```

`brand/` is a brand kit: colours, type, a light, some dust, and the line that carries the story. Swap it for yours and the same scenes change with it. The clinics, ads and numbers inside the videos are made up, and labelled that way.

Music and effects come from `sound.py`. The voice is `voice.py` reading `script.txt`, one line per scene. Fonts are Vend Sans and Geist Mono, under the SIL Open Font License (see `brand/fonts`).
