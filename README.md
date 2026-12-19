[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/VAHTEDS/best-flight-game-20261219-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/VAHTEDS/best-flight-game-20261219-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

# Amber Coast Air

The evening mail run over a golden-hour island. You are the only pilot of
Amber Coast Air, flying the cream-and-crimson prop plane **ACA-7** out of
Amber Field. Four jobs before the light goes:

1. **The Ring Run** — thread six glowing rings in order, around the coast,
   over the pine hills, past Gull Rock Light and over Port Amber's rooftops.
2. **Cargo for Kestrel Meadow** — drop a supply crate by parachute onto the
   meadow target, allowing for the eastward evening breeze.
3. **Spot the Marigold** — the fishing boat FV Marigold is overdue east of
   Port Amber. Find her orange flag and circle her low so the lifeboat can
   launch.
4. **Bring Her Home** — land back at Amber Field heading north, gear and
   flaps down, gentle sink, on the centreline — then brake to a stop.

Fuel burns the whole time, hard arrivals bend the airframe, and a stall at
low speed will drop the nose whether you like it or not. Touch down at Amber
Field mid-evening to refuel and patch up. The flight log at the end scores
every job, the landing quality, remaining fuel and the clock.

The island is procedural: a seeded heightmap rendered as a voxel-space
column raycast, with coast, hills, Mount Saffron, a village, a lighthouse
with a rotating beam, boats, drifting clouds and a sunset that never quite
sets. All art is drawn on canvas and all sound (prop engine, wind, chimes,
tower radio) is synthesized with WebAudio. No libraries, no assets, no
network requests — the game is plain static files.

## How to play

| Keys | Action |
| --- | --- |
| ↑ / ↓ | climb / descend |
| ← / → or A / D | bank left / right |
| Q / E | rudder |
| W / S, Shift / Ctrl, mouse wheel | throttle up / down |
| M | mouse steering on/off (move mouse to bank and climb) |
| Space or click | drop the cargo crate |
| G | landing gear |
| F | flaps |
| B | wheel brakes (on the ground) |
| C | chase / cockpit view |
| P or Esc | pause |
| R | restart the evening |
| N | sound on/off |

Take off heading north from Amber Field (throttle up with W, rotate at about
55 knots with ↑), follow the amber objective marker and the minimap, and
mind the fuel gauge. Instruments — compass tape, airspeed and altitude
tapes, artificial horizon, throttle/fuel/airframe bars — are always lit.

Staged screenshot states are available at `?shot=cover`, `?shot=approach`,
`?shot=mission` and `?shot=debrief`.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
```

Requires Node 22+. The hand-in program copies `game/` and `screenshots/` to
the output directory and writes `dossier.json`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` + `game/src/*.js` — the game (ES modules split by job:
  `terrain.js` island + raycaster, `plane.js` aircraft + cockpit,
  `missions.js`, `hud.js` instruments, `screens.js`, `input.js`,
  `audio.js`, `camera.js`, `shots.js`, `main.js` flight model + loop)
- `main.ts` — hand-in / dossier builder
- `serve.ts` — tiny local static server
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged
- `screenshots/` — four real renders of the game

MIT licensed; see `LICENSE`.
