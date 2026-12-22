# Sage & Shears

A cosy hair-salon game. A client sits down and leaves a handwritten ticket — a
length, a curl, a colour, a finish — and you drag nine tools across her hair
until it matches. Hit **Done** for stars and a tip, then the next one walks in.

Static and dependency-free: open `index.html`, or `npm start` from the repo root
and visit <http://localhost:8080/salon/>. Works with a mouse or a finger.

## How it plays

| Tool | What it does | Cost |
| --- | --- | --- |
| Brush | takes frizz out, relaxes curl and crimp | — |
| Snip | shortens wherever you drag | — |
| Tonic | grows it back | a little frizz |
| Curl | winds the wand through it | heat |
| Crimp | zigzags it | heat |
| Iron | straightens curl and crimp out | heat |
| Dye | pulls the colour towards the swatch you picked | — |
| Gloss | shine up, frizz down, soothes heat damage | — |
| Wash | resets frizz and most of the heat damage | dulls shine |

The three heat tools (red dot) are the only way to get ringlets or poker-straight
hair, and they are also the only way to ruin it. Heat damage keeps working after
you stop: frizz creeps back, shine is capped, and the score takes a hit of up to
22 points. Gloss and wash undo it.

Scoring weighs length and curl heaviest (1.3 each), then colour (1.2),
smoothness (0.9), crimp and shine (0.7). 86% is three stars, 66% two, 42% one.

`1`–`9` pick a tool, `Z` undoes the last stroke, `Enter` finishes the client.
Day and tips are kept in `localStorage`; photos last for the session only.

## How it is built

- `js/hair.js` — the strand model. 150 strands, each with its own length, curl,
  crimp, frizz, shine, heat damage and colour. Geometry is parametric, not
  simulated: a strand leaves the scalp along the skull tangent, bends towards
  gravity, is pushed out of the face and neck, and carries curl, crimp and frizz
  as offsets across that line. Curl shortens the hang, so ringlets really do sit
  higher. No canvas, no DOM — it runs under `node --test`.
- `js/clients.js` — who walks in, what they ask for, and the scoring.
- `js/draw.js` — paints the salon into a 1000×1250 stage that is scaled at the
  end, so the same code draws the canvas and the photo.
- `js/game.js` — tools, the render loop, the lookbook and saving.

Tools apply as a radial brush scaled by frame time, so a slow drag and a fast
one land the same amount of work.

## Development

```
npm run test:salon                  # from the repo root
node tools/build-artifact.js        # flatten into dist/ for publishing
```

The build script inlines the stylesheet and the four scripts into one file and
drops the document skeleton, which is what a Claude Artifact supplies itself.

## If you want this as a Snapchat Lens

The mechanics port, the code does not. Lens Studio takes TypeScript, Screen
Transform for the UI, an Interaction Component for the drags, the Tween Manager
package for the animation, Persistent Storage for progress and the Leaderboard
module for rank. The strand maths here would become a custom material or a
bone-rigged 2D mesh; the real cost is the art, not the logic.
