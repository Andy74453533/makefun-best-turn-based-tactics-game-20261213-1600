[![make.fun — best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Andy74453533/makefun-best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Andy74453533/makefun-best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# Ember Lanterns — Turn-Based Tactics

Entry for the make.fun bounty: https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600

A three-battle turn-based tactics campaign. Four lantern-keepers — Mara the
Warden, Ilya the Ranger, Sef the Pyromancer and Noa the Tidecaller — hold the
road north against the dead: husks, venom skitters and spitters, tombstone
brutes, a grave acolyte, and finally the Ember Revenant on its throne of coals.

## How it plays

- **One shared initiative track.** Every unit, friend and foe, acts in speed
  order (the strip at the top). Killing an enemy before its slot means it
  never acts.
- **2 AP per activation.** Move (blue tiles, terrain costs apply), attack once
  (red brackets), use your ability once — in any order. Undo rewinds a move
  before you commit to an action.
- **Terrain is a weapon.** Charwood gives cover against ranged attacks, high
  ground extends range and damage, marsh eats movement, ember beds burn
  anyone who lingers, shrines heal whoever holds them, walls block sight.
- **No blind shots.** Hovering an enemy shows the exact hit chance, damage
  range and *why* (cover, falloff, high ground). The combat log repeats the
  roll afterwards, hit or miss.
- **Telegraphed enemy.** Red threat tiles show everywhere the enemy can strike
  next; an icon over each enemy and the intent list say what it plans to do.
- **A campaign, not a skirmish.** Wounds carry between battles, fallen keepers
  return at 40% HP, and after each victory you choose one of three permanent
  boons. Win all three battles to relight the road; lose all four keepers and
  the lanterns go out.

Abilities: Aegis Stance (guard + taunt), Piercing Volley (line shot through
cover), Ember Nova (plus-shaped blast + Burn), Tide Mend (heal + cleanse).
Status effects — Burn, Poison, Slow, Guard — tick visibly on the board.

## Controls

- **Mouse:** click a blue tile to move, click a bracketed enemy to attack,
  click a target tile in ability mode, right-click cancels targeting.
- **Keyboard:** arrows/WASD move the cursor, Enter confirms, `1` attack,
  `2` ability, `3` wait, `E` end turn, `U` undo, `T` threat tiles,
  `H` help, `P` pause, `M` mute, `R` restart.

## Run it

Static files, no build step, no network, no assets — every sprite is drawn on
canvas and every sound is synthesized with WebAudio.

```sh
node serve.ts        # Node 22; serves game/ — open the printed address
```

Or serve the `game/` folder with any static HTTP server and open
`game/index.html` in desktop Chrome.

Hand-in check (copies `game/` + `screenshots/` and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are deterministic real renders: `?shot=1..4` builds the same
mid-battle states listed in `shots.json`.

## Source layout

One clear job per file under `game/src/`:

- `terrain-and-maps.js` — terrain rules, the three campaign maps, boons
- `unit-classes.js` — keeper/enemy classes, abilities, silhouettes' data
- `turn-order.js` — the shared initiative track
- `pathfinding.js` — Dijkstra movement, line of sight, threat tiles
- `combat-resolution.js` — hit/damage forecasts, statuses, terrain effects
- `enemy-ai.js` — enemy planning and telegraphed intent
- `game-state.js` — campaign state and every rule that changes it
- `render-board.js` — terrain, ranges, threat wash, path preview
- `render-units.js` — unit silhouettes, HP, status, intent, effects
- `render-hud.js` — initiative track, unit card, forecast, log, overlays
- `input-controls.js` — mouse + keyboard
- `synth-audio.js` — WebAudio sound effects and ambience
- `screenshot-scenes.js` — deterministic screenshot states
- `main.js` — boot and frame loop

## License

MIT — see [LICENSE](LICENSE).
