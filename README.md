# Pocket Cup — Ember Foxes vs Azure Herons

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/kucingubioon/pocket-cup-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/kucingubioon/pocket-cup-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

An original five-a-side soccer game in pure HTML, CSS, and JavaScript (Canvas). No build tools, no external dependencies, no network requests, no copied art, names, or sounds — everything is drawn and synthesised by the game's own code.

Two minutes on the clock, one cup on the line. You are the Ember Foxes (red) against the Azure Herons (blue). Outscore them before the final whistle. Pick a difficulty on the title screen first — Easy, Normal, or Hard (keys 1/2/3, arrow keys, or click) — it sets how fast the Herons close you down, how far out they shoot from, and how fast sprinting drains your stamina.

## How to Run

Open `game/index.html` in any modern desktop browser (keep the `src/` folder beside it inside `game/` — the game loads its modules as plain local files). The game starts at a title screen over a live attract match; press Enter or click to kick off.

Optional: serve the folder with any static server, e.g. `python3 -m http.server` in this folder, then open the local address shown. Or `node serve.ts` and open http://localhost:8080.

## How to Play

- **Move:** WASD / arrow keys. The player you control wears a white ring and a gold marker; when the Foxes lose the ball, control switches to the nearest outfield Fox automatically. Press **C** to cycle players by hand.
- **Shoot:** Space — tap for a quick shot, hold to power it up. When the other side has the ball, Space is a tackle lunge instead.
- **Pass:** X passes to the teammate best aligned with where you are moving; **click** anywhere to pass toward that spot.
- **Sprint:** hold Shift (drains the stamina bar under your player; it refills when you ease off).
- **Pause:** P. **Sound:** M.
- **Match:** 2 minutes on the clock, goals counted live on the scoreboard. A goal freezes play for a short celebration, then the team that conceded kicks off. At 00:00 the whistle goes: win, lose, or draw, with every goal and its minute listed, and Enter starts a rematch.

## Under the hood

- **Real match logic:** dribbling, passing, tackling, shooting with power, goalkeeper rush-outs and saves (hard shots deflect off players), kickoff resets after every goal, a countdown clock, and a full-time result.
- **Team AI:** the Herons chase, mark, support, dribble, and shoot; your Fox teammates hold shape, push up in support, and cover when you lose the ball.
- **Presentation:** striped pitch with penalty boxes, centre circle, corner arcs and netted goals; a seeded crowd in the stands; scoreboard with team colours and clock; goal banner; title, pause, and full-time screens; synthesised WebAudio sounds (kick, save, goal cheer, whistle) — no audio files.
- **Deterministic screenshots:** `?shot=start|play|goal|end&seed=1` stages each scene from the real rules, so the screenshots are true renders of the game.

## Files

- `game/index.html` — the playable game page
- `game/src/config.js` — constants: pitch, teams, formation, speeds, match length
- `game/src/world.js` — match simulation: players, ball, goals, clock, AI
- `game/src/render.js` — all canvas drawing: pitch, stands, players, HUD, screens
- `game/src/input.js` — keyboard and mouse controls
- `game/src/sound.js` — synthesised sounds (WebAudio, no files)
- `game/src/shots.js` — screenshot scenes (`?shot=`)
- `game/src/main.js` — the game loop
- `game/src/random.js` — seeded RNG
- `screenshots/` — four real gameplay screenshots, in judging order (title, live play, goal, full time)
- `main.ts` + `vendor/makefun-game.ts` — the make.fun entry program (Node 22) that copies `game/` and `screenshots/` to the output and writes the dossier
- `LICENSE` — MIT

---

<sub>Entered on [make.fun](https://make.fun/?ref=4cyqp7fh&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
