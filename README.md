# STARFALL: A Sky Full of Stories

*PS 09: Shooting Star Moments.* STARFALL is a shared night sky. Every small happy moment someone posts becomes a glowing star. Visitors can wander the sky, read the stars' stories, react to them, and answer with **Echoes**. An Echo is a smaller star joined to the original by a line of light, so related stories grow into constellations.

## Run it

```bash
npm install
npm run dev          # API on :4000, client on http://localhost:5173
```

- Without MongoDB, the server saves the sky to `server/data/sky.json`. The file is created and filled with a week of demo moments on first start.
- To use MongoDB, set `MONGODB_URI` (and optionally `MONGODB_DB`) before starting. An empty collection gets the same demo data.
- If the server isn't running, the client switches to a sky that runs entirely in the browser, saved to `localStorage`. You can force this mode with `?local`.
- `SIMULATE=false` turns off the simulated visitors who post now and then (every 35–80 s on the server).
- Production: `npm run build`, then `npm start`. The server serves `client/dist`.

## The experience

| Section | What it does |
| --- | --- |
| **Explore** | A full-screen canvas sky. Drag or use the arrow keys to pan, scroll or pinch to zoom, and select a star to read its story. Each day has its own region of the sky. Older days lie to the west, and within a day time runs west to east. Includes search, a mood filter and a live count of stars in view. |
| **Release a star** | The `+` button (or <kbd>N</kbd>) opens "What made you smile today?" with a mood, a star colour, public/anonymous, a live star preview and a character counter. On release, a star forms where the preview was, flies along a curved trail to its place in the sky and settles in with a burst of light. |
| **Echoes** | Echo stars branch outward from the star they answer. The echoes list orders constellations by recent activity, number of echoes, or your own. Previewing a constellation moves the sky behind the list to it. |
| **Daily Replay** | A time-lapse of one day. Stars arrive as shooting stars in the order they were posted, and echo lines draw themselves in. Includes a timeline with an hourly activity chart, play/pause, 1×/2×/4× speed, previous/next day and an end-of-day summary. |
| **My Universe** | Your personal constellation, stats, mood breakdown and every star you have released. You can edit your name here. |

Reactions (Shine, Warmth, Me too, Make a wish) each release their own pattern of particles from the star. When someone echoes one of your stars, you get a toast and an entry under the bell icon.

## Architecture

```
shared/   types, moods/colours, seeded PRNG, sky layout (placeRoot / placeEcho), demo data, validation
server/   Express 5 + Socket.IO; MongoDB or atomic JSON file store; rate limiting; anonymous author ids stripped
client/   React 19 + TypeScript + Tailwind 4 + Framer Motion
  engine/   SkyEngine (camera, input, stars, links, flights, particles, replay) + Backdrop (parallax stars, nebulae, dust, meteors)
  data/     backend adapters (live / local), store (useSyncExternalStore), toasts
  sky/      engine context, state→renderer sync, camera helpers
  views/    Explore, Echoes, Replay, Universe
  components/ story panel, release portal, nav, top bar, SVG constellations, icons…
```

- All rendering happens in a single `requestAnimationFrame` loop on one canvas. The engine never reads React state. `useSkySync` passes plain star data into it, and the engine reports back through callbacks (select, hover, visible count, launch complete).
- Glows come from cached sprites. The canvas resolution follows `devicePixelRatio` (up to 2×) and `ResizeObserver`. Off-screen objects are skipped, and the hover card follows its star by updating its position directly rather than re-rendering React.
- SVG is used for the constellation diagrams in the story panel, the echoes list and My Universe.
- The motion respects `prefers-reduced-motion`.

## Soundtrack

The background music is `client/public/audio/midnight-lofi.mp3`, an original 160-second loop at 72 BPM in D major. `scripts/compose-soundtrack.mjs` synthesises every instrument from scratch: Rhodes, felt piano, pads, bass, brushed drums, bells, vinyl crackle and wind. No samples or third-party music are used. To change and re-render it, run `node scripts/compose-soundtrack.mjs` (needs `ffmpeg` with libmp3lame).

`client/src/audio/soundtrack.ts` plays it through one Web Audio graph created outside React. It starts on the first click, tap or key press, fades in to 18% volume, loops without a seam, and fades out and suspends while the tab is hidden. If the file can't load, the app stays silent.

## Credits

The sky photographs (`client/public/sky/milky-way-6k.jpg` at the original's native 6000 px width, and a 3000 px version that loads first) are crops of ESO's all-sky Milky Way panorama: [ESO/S. Brunier](https://www.eso.org/public/images/eso0932a/), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It's credited in the app's bottom-right corner on desktop.
