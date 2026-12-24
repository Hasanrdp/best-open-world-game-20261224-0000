# Kitefall Atlas — Chart the Wind That Fell

[![make.fun](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/Hasanrdp/best-open-world-game-20261224-0000/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/Hasanrdp/best-open-world-game-20261224-0000/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)

An original open-world game that runs offline in a desktop browser from
static files — no network, no build step, no libraries. A gale tore the
Atlas into five pages and scattered them to five beacons across one
96×96-tile continent. Cross it on foot or by sail-cart, follow the gold
route on a map that matches the ground, and lay the pages on the Great
Sundial.

![Crystal Hollow](screenshots/1-cover.jpg)

## The world

Five biomes in one isometric continent, drawn entirely with canvas paths:

- **Tumbletown** — twelve roofs, a well, market banners, and Old Marrow
  the mapmaker, who starts your quest.
- **Glass Observatory** — a bottle-glass dome and brass telescope on the
  snowy north-west peak.
- **Windmill Terraces** — two turning mills over wheat terraces, where
  gusts shove your cart sideways.
- **Crystal Hollow** — singing purple spires on lavender salt flats.
- **Sunken Bell** — a leaning chapel tower in the lagoon; swim out at
  dusk while the bell still tolls.
- **Great Sundial** — a ring of standing stones whose gnomon shadow
  tells the in-game hour; the journey ends here.
- **Skybridge** over the Glass River and the **Kite Shrine** gate,
  eight landmarks in all, each charted on your map as you discover it.

Systems that reward choosing a route: a live minimap with a dashed gold
route to your current task, a full Atlas map (**M**) with legend and
landmark labels, a compass with a target diamond, beacons you can
navigate by, six named NPCs with dialogue, 24 wind motes to gather,
sprint stamina, swimming, a drivable sail-cart with gust physics, and a
six-minute day cycle that turns the lagoon to bottled sky at dusk and
lights the road lamps at night. Procedural WebAudio wind, footsteps,
splashes, page chimes and the lagoon bell — no audio files.

![Riding the terrace road](screenshots/2-gale-cart.jpg)
![The Sunken Bell at dusk](screenshots/3-sunken-bell.jpg)
![The full Atlas](screenshots/4-atlas-map.jpg)

## Controls

| Input | Action |
| --- | --- |
| WASD / arrows | walk · steer the Gale Cart |
| E | talk · take a page · board / leave the cart |
| SHIFT | sprint on foot · catch a gust in the cart |
| Mouse click | walk / drive to that spot |
| Mouse drag · wheel | look around · zoom |
| M | full map of the continent |
| H / P / R | help · pause · restart |

## Run it

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Or open `game/index.html` through any static file server. Everything the
game loads is under `game/`; it makes no network request.

## Layout

- `game/src/config.js` — landmarks, roads, quest script, NPCs, controls
- `game/src/world.js` — seeded heightfield, five biomes, river, road
  network, props and motes (deterministic: the map matches the ground)
- `game/src/render.js` — isometric renderer: cliff faces, animated
  water, hand-drawn landmarks, beacons, day cycle
- `game/src/hud.js` — minimap + gold route, full Atlas, quest panel,
  compass, dialogue, title and victory cards
- `game/src/quests.js` — the torn-Atlas quest state machine
- `game/src/audio.js` — procedural wind and sound effects
- `game/src/main.js` — loop, input, foot/cart movement, interactions,
  screenshot staging (`?shot=cover|cart|bell|map`) and a scripted
  playtest (`?autotest=1` drives the whole quest and reports PASS/FAIL)
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to the
  output and writes `dossier.json` with the kit's `vendor/makefun-game.ts`
- `screenshots/` — four real renders of the game's own code, 1280×720

## Trial

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed — see `LICENSE`.
