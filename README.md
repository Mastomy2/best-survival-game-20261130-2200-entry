# Embervale — Survive the Long Night

[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Mastomy2/best-survival-game-20261130-2200-entry/rank.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Mastomy2/best-survival-game-20261130-2200-entry/reward.svg)](https://make.fun/c/best-survival-game-20261130-2200)

An original survival game for the [make.fun bounty](https://make.fun/c/best-survival-game-20261130-2200): **Ash**, a lone survivor in the Embervale meadow, gathers by day, builds by dusk — and holds the fire against the wolves that own the dark.

## How to play

Open `game/index.html` from any static server (or run `node serve.ts` and open http://localhost:8080). Keyboard and mouse, no network.

| Action | Key |
|---|---|
| Move | WASD / Arrow keys |
| Gather (hold near a resource) | E |
| Eat berries | Q |
| Eat a cooked meal | F |
| Craft campfire / shelter / torch / meal | 1 / 2 / 3 / 4 |
| Craft menu | B |
| Pause | P |
| Mute | M |

Mouse: click to start, or click the craft menu. Press **R** after game over to try again.

## The survival loop

- **Day and night:** a 150-second day cycles dawn → day → dusk → night. The sky, the light and the danger all change with it — bushes regrow at dawn, wolves come out at night.
- **Health and hunger:** hunger drains as you walk and faster at night; at zero hunger your health drains. Eat berries on the go, or cook a meal at a campfire to restore both.
- **Gather:** chop pines for wood, mine rocks for stone, pick berry bushes for berries and fiber.
- **Build:** a campfire (light + a safe zone wolves will not enter), a lean-to shelter (slow healing, slower hunger), a torch (carry light), a cooked meal (needs a fire nearby).
- **Threat:** wolves hunt at night and bite for 11 HP. Firelight turns them away — drive the pack off and the night goes quiet.

## Feel

- Hit feedback on every chop and pickup, floating +N text, screen shake on a bite, fire that flickers and sheds embers, fireflies at night, falling leaves by day.
- Synthesised WebAudio effects and a sparse pentatonic pluck that drifts with the time of day — no audio files.

## Layout

- `game/` — the game itself: plain static files, no build step, no network request.
  - `game/src/config.js` — tuning, recipes, palette, sky keys.
  - `game/src/random.js` — seeded RNG and math helpers.
  - `game/src/input.js` — keyboard + mouse input.
  - `game/src/sound.js` — synthesised WebAudio effects and music.
  - `game/src/world.js` — generation, the survival loop, wolves, crafting.
  - `game/src/render.js` — canvas drawing: sky, world, actors, light, HUD.
  - `game/src/shots.js` — the scripted screenshot scenes (`?shot=cover|day|night|craft`).
  - `game/src/main.js` — boot and the fixed-step game loop.
- `screenshots/` — four renders of the game's own code: dusk cover, day gathering, deep night, crafting.
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
