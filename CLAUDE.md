# Ragdoll Tycoon (frontend)

Sword-fighting clone tycoon. Three.js + Vite + Rapier, plain JS modules (no TypeScript, no React). Online, the server (`../Ragdoll-tycoon-backend`) runs rooms of 5; with no server the game is single player against 4 AI rivals.

- `npm run dev`, `npm run build`, `npm test` (rule tests on the simulation, in Node, includes six simulated 10-minute battles).
- `VITE_DEV_MODE=true` skips the Bloxity SDK/CDN.
- `?debug`, F3 or backquote: performance overlay. In dev or with `?debug`, `window.__game` exposes the systems.
- `_old-base/` holds the files this project started from (beach world, old main loop). Not built. Some were never committed, so do not delete them without asking.

## Hard rules
- **Do not change the player's look, controls, camera or movement feel.** These are the original files and values: `src/avatar/*`, `camera.js`, `input.js`, `touch.js`, `touch.css`, `modes.js`, and the "original values" block in `config.js` (PHYSICS, CAMERA, TOUCH, ANIM...). Fighting inputs are added beside them in `ui/actions.js`; fighting poses are blended over the original animator in `view/avatars.js`.
- Cash is the only currency, earned by playing. Never add Gems/Robux, real-money or timed offers.
- Life states only move forward: Healthy -> Injured -> Downed -> Dead. A revive is the only way back, and only from Downed. Rewards are paid once, in `Sim.kill`.
- A closed gate stops everyone in both directions. Only the owner's hero can use it.
- Downed clones keep their capacity slot.
- Nothing is saved in the browser (no localStorage, sessionStorage or cookies). Progress, settings and video progress are saved by the server, for signed-in players only. `?devId=name` stands in for a sign-in on a local server.

## Structure
- `src/config.js`: every tunable value. Capacity, clone types, machines and upgrades are data (`CLONE_TYPES`, `MACHINES`, `MACHINE`, `UPGRADES`).
- `src/sim/`: the game rules. No Three.js, no DOM, fixed 60 Hz. Controllers only write `fighter.intent` (the player from input, rivals and clones from `ai.js`), so a network peer can replace an AI later. The presentation reads fighter state and the event queue (`sim.events`).
  - `sim.js` fighters, combat, life states, gates, machines, spatial grid; `ai.js` decisions (staggered) and steering; `nav.js` collision and gate-aware waypoints; `director.js` tutorial, goals, cash, saving; `layout.js` map geometry in base space (u right, v toward the gate).
- `src/view/`: `stage.js` draws the simulation and reacts to events; `characters.js` instanced bodies for rivals and Brawlers; `avatars.js` the player's avatar and its clones; `animator.js` procedural poses; `ragdolls.js` Rapier ragdolls (pooled) plus a cheap tumble for distant bodies; `world.js` scenery; `effects.js`, `labels.js`, `quads.js` particles, trails, banknotes, world text.
- `src/ui/hud.js` + `hud.css`: DOM HUD, one fixed zone per element. `src/audio/audio.js`: all sound is synthesised.
- `src/net/`: `net.js` joins a room (matchmaker, invites, private rooms), `netgame.js` mirrors the server's battle into the same Sim and predicts the own hero, `identity.js` is the look sent to others. After changing `src/sim/`, `config.js` or `core/math.js`, run `npm run sync` in the backend. `VITE_SERVER_URL` overrides the server; dev mode tries `ws://localhost:2567`.
- `src/platform.js`: emotes, chat bubbles, friends, leaderboard, badges, ads, death screen, video rewards. `view/look.js`, `clips.js`, `remotes.js`, `bubbles.js`: Bloxity looks, emotes/walks and other players (full avatars only when near). Held items need "Allow held accessories" on for the game on bloxity.io; the right-hand one gives way to the sword in a fight.
- `src/player.js` and `src/physics.js` are thin adapters so the original camera keeps working on top of the simulation.

## Things learned the hard way
- Three's PCF shadow filter halves the frame rate on integrated GPUs; `view/shadows.js` swaps in a 4-sample one.
- `Stage.warm()` and `Hud.warm()` draw everything once behind the loading screen. New materials or HUD effects must be covered there, or their first use freezes the game.
- No CSS filters and no gradients on rounded boxes in the HUD (each compiles a browser shader on first use, up to a second).
- HUD changes: check 1920x1080, 1366x768, 844x390 and 390x844. Bloxity draws its own toolbar and chat over the top-left corner; `Hud.reserve` keeps zones out of it.

- The SDK `<script defer>` must stay in `<head>`: in the build the game module lands there, and order decides whether `window.Legion` exists.

## Mobile
Every feature needs a touch path (Pointer Events), 44 px targets, safe areas, and portrait plus landscape. Phones are capped at pixel ratio 1.5 and 4 ragdolls.

## Deploy
`.github/workflows/deploy.yml` uploads `dist/` to Bloxity Hosting (main = prod, dev = dev channel). `GAME_SLUG` in `config.js` must match the slug registered on bloxity.io. The git remote still points at another game's repository: change it before pushing.
