# emberwick-labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/doyokol/emberwick-labyrinth/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/doyokol/emberwick-labyrinth/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Emberwick Labyrinth** — five courts of stone under one dying lantern. Walk
each maze by lamplight, gather the sun shards hidden in its far dead ends to
unseal the exit gate, and get out before the oil runs dry. The map fills in
as you explore and the gate is always marked; chalk crosses remember your
wrong turns, a flare briefly reveals the corridors, and the wisps that drift
toward your light spill oil when they touch you. Every run is timed against
par and every step is counted, across five courts that grow larger, darker
and more haunted. Keyboard (WASD/arrows, Shift to sprint, C for chalk, F for
a flare), mouse (click charted ground to stroll there) and touch all play,
with synthesised sound and no assets to load.

## Run it

```sh
node serve.ts
# then open http://localhost:8080 in a desktop browser
```

The game is the static site under `game/` — `game/index.html` also opens
directly from disk and plays offline. `node main.ts` is the entrypoint that
hands the game in: it copies `game/` and `screenshots/` to the output and
writes `dossier.json` with the vendored make.fun library
(`MAKEFUN_OUTPUT_DIR=out node main.ts` outside the grader).

Source layout: `game/src/config.js` (courts, lantern economy, palette),
`maze.js` (generation and route-finding), `state.js` (the whole game as a
DOM-free state machine), `render.js` (lamplit viewport, map and ledger
panel, overlays), `input.js`, `audio.js` (all sound synthesised) and
`shots.js` (the deterministic screenshot scenes).

---

<sub>Entered on [make.fun](https://make.fun/?ref=g1dy45zy&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
