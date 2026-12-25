# brand.json

Shared with Copy Cat. Everything is optional except `name`. Leave out what you don't know rather than guessing.

```json
{
  "name": "Northside Plumbing",
  "site": "https://example.com",
  "audience": "Homeowners within 30 km who have a leak right now",
  "voice": { "is": ["calm", "plain", "quick"], "never": "Don't let your pipes hold you hostage!", "words": ["fix", "today"], "avoid": ["solutions"] },
  "colors": { "bg": "#0f1720", "ink": "#ffffff", "muted": "#a8b3bf", "accent": "#ffd23f", "onAccent": "#1a1400" },
  "type": { "display": "Archivo", "body": "Inter", "weight": 800, "tracking": "-0.03em", "files": ["fonts/Archivo.woff2"] },
  "shape": { "radius": "14px", "notes": "Thick lines, no shadows" },
  "motion": { "feel": "quick and solid", "avoid": ["bouncing"] },
  "logo": { "file": "logo.svg", "clear": "the height of the N on every side" },
  "facts": [{ "say": "4,100 jobs since 2019", "source": "booking system export, 2 Dec 2026" }],
  "rules": ["Never show a customer's address", "Prices only with 'from'"]
}
```

`facts` is the list of things a post may claim. Each one has a source. If a claim isn't there, ask for its source before using it.
