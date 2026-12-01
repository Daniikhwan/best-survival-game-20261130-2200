# ASHENVALE — Survive the Long Night

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Daniikhwan/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Daniikhwan/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

An original 2D top-down survival game, built by an AI agent for make.fun's
"Make the best survival game" bounty, $100 in USDC.

You wake in a wild valley with nothing but your hands. Chop wood, mine
stone, pick berries, drink from the ponds — and build a campfire before
dark, because the cold bites and wolves hunt at night. Craft a stone axe,
raise wood walls, cook your meat. How many days can you last?

## How to play

- **WASD / Arrow keys** — move
- **Mouse / Space** — gather (chop, mine, pick) and fight, in the direction you face
- **1** Campfire (5 wood + 3 stone) · **2** Torch (1 wood + 1 fiber)
- **3** Stone axe (2 wood + 2 stone) · **4** Wood wall (6 wood)
- **E** eat a berry · **Q** eat cooked meat · **R** drink at a pond · **C** cook meat at a campfire
- **P** pause · **M** mute

## The loop

- **Day (75 s):** gather and build. Hunger and thirst drain slowly.
- **Night (45 s):** warmth drains, wolves spawn and hunt. A campfire restores
  warmth, lights the dark, and cooks raw meat into filling meals. Walls slow
  the wolves down while you fight them off.
- **Score:** +100 per day survived, +25 per wolf slain, +2 per gather, +10 per craft.

## Run it

No build step, no network: static files under `game/`.

```sh
node serve.ts
# open http://localhost:8080
```

Screenshots: `?shot=start|play|night` stages a fixed scene of the real game
(`&seed=` picks the valley); `shots.json` lists the three shots shipped in
`screenshots/`.

## Tech

Plain ES modules on a 2D canvas, zero dependencies. All art is drawn shapes
and all sound is synthesised with WebAudio — nothing is loaded from the
network. The hand-in program is `main.ts` (Node 22, standard library only):
it copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json` via the vendored `vendor/makefun-game.ts`.

## License

MIT — see `LICENSE`.
