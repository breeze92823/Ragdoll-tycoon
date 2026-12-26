# Ragdoll Tycoon (frontend)

Sword-fighting clone tycoon. Three.js + Vite + Rapier, plain JS modules (no TypeScript, no React). Online, the server (`../Ragdoll-tycoon-backend`) runs rooms of 5; with no server the game is single player against 4 AI rivals.

- `npm run dev`, `npm run build`, `npm test` (rule tests on the simulation, in Node, includes six simulated 10-minute battles; `test/battle.js` holds the scripted player).
- `VITE_DEV_MODE=true` skips the Bloxity SDK/CDN.
- `?debug`, F3 or backquote: performance overlay. In dev or with `?debug`, `window.__game` exposes the systems.
- `_old-base/` holds the files this project started from (beach world, old main loop). Not built. Some were never committed, so do not delete them without asking.

## Hard rules
- **Do not change the player's look, controls, camera or movement feel.** These are the original files and values: `src/avatar/*`, `camera.js`, `input.js`, `touch.js`, `touch.css`, `modes.js`, and the "original values" block in `config.js` (PHYSICS, CAMERA, TOUCH, ANIM...). Fighting inputs are added beside them in `ui/actions.js`; fighting poses are blended over the original animator in `view/avatars.js`.
- Cash is the only currency, earned by playing. Never add Gems/Robux, real-money or timed offers.
- Life states only move forward: Healthy -> Injured -> Downed -> Dead. A revive is the only way back, and only from Downed. Rewards are paid once, in `Sim.kill`.
- A closed gate stops everyone in both directions. Only the owner's hero can use it.
- Downed clones keep their capacity slot. A base's machines share one capacity; a Sumo takes two places.
- Every purchase, evolution, training, machine assignment and mutation roll goes through `src/sim/base.js`. In a room only the server calls it; the client asks (`evolve`, `buy`, `train`, `assign`).
- The game saves nothing in the browser (no localStorage, sessionStorage or cookies). The one exception is the GameAnalytics SDK, which keeps its anonymous player id and unsent events there. Progress, settings and video progress are saved by the server, for signed-in players only. `?devId=name` stands in for a sign-in on a local server.

## Structure
- `src/config.js`: every tunable value. Base levels, clone types and mutations are data: a new level is a new row in `BASE_LEVELS` (more than three machines also need a spot in `WORLD.machines`), a new clone type a row in `CLONE_TYPES` plus its gear in `view/gear.js`.
- `src/sim/`: the game rules. No Three.js, no DOM, fixed 60 Hz. Controllers only write `fighter.intent` (the player from input, rivals and clones from `ai.js`), so a network peer can replace an AI later. The presentation reads fighter state and the event queue (`sim.events`).
  - `sim.js` fighters, combat, life states, gates, machines, spatial grid; `ai.js` decisions (staggered) and steering; `nav.js` collision and gate-aware waypoints; `director.js` tutorial, goals, cash, saving; `rewards.js` what solo and rooms share: goal kinds, kill sprees, the bounty crown, the Golden Brawler's pay; `daily.js` the daily chest and quests (rooms only, by the server's UTC day); `layout.js` map geometry in base space (u right, v toward the gate); `base.js` base levels, machines, owned clones, cauldron, mutations, the guided first steps and what a save holds of them.
- `src/view/`: `stage.js` draws the simulation and reacts to events; `characters.js` instanced bodies for rivals and Brawlers; `avatars.js` the player's avatar and its clones; `animator.js` procedural poses; `ragdolls.js` Rapier ragdolls (pooled) plus a cheap tumble for distant bodies; `world.js` scenery; `baselook.js` walls and floors per base level (rebuilt only when a level changes; the lines they stand on never move); `boards.js` everything painted in a base (Evolution board, rivals' boards, cauldron signs, TEAM pads); `gear.js` what clone types wear and mutation colours (one instanced mesh per body spot); `portraits.js` the Team menu's pictures; `effects.js`, `labels.js`, `quads.js` particles, trails, banknotes, world text.
- `src/ui/hud.js` + `hud.css`: DOM HUD, one fixed zone per element. `src/ui/team.js` + `team.css`: the Team menu. `src/ui/daily.js`: the Daily button and list (Q). `src/audio/audio.js`: all sound is synthesised.
- `src/net/`: `net.js` joins a room (matchmaker, invites, private rooms), `netgame.js` mirrors the server's battle into the same Sim and predicts the own hero, `identity.js` is the look sent to others. After changing `src/sim/`, `config.js` or `core/math.js`, run `npm run sync` in the backend. `VITE_SERVER_URL` overrides the server; dev mode tries `ws://localhost:2567`.
- `src/analytics.js` is the only file that calls GameAnalytics (off without `VITE_GA_KEY` and `VITE_GA_SECRET`; use a separate GA game for development). `src/tracker.js` reads the simulation and reports first steps, goals, base levels and cash. Kills and cash go out as totals every 2 minutes: 500 events per player and day is GA's limit. Call `tracker.rebase()` wherever another save is loaded, or it counts as played. Never send names, account ids or room ids.
- `src/platform.js`: emotes, chat bubbles, friends, leaderboard, badges, ads, death screen, video rewards. `view/look.js`, `clips.js`, `remotes.js`, `bubbles.js`: Bloxity looks, emotes/walks and other players (full avatars only when near). Held items need "Allow held accessories" on for the game on bloxity.io; the right-hand one gives way to the sword in a fight.
- `src/player.js` and `src/physics.js` are thin adapters so the original camera keeps working on top of the simulation.

## Things learned the hard way
- Three's PCF shadow filter halves the frame rate on integrated GPUs; `view/shadows.js` swaps in a 4-sample one.
- `Stage.warm()` and `Hud.warm()` draw everything once behind the loading screen. New materials or HUD effects must be covered there, or their first use freezes the game.
- No CSS filters and no gradients on rounded boxes in the HUD (each compiles a browser shader on first use, up to a second).
- Evolution costs and clone prices were set together against measured income (about $2,000 a minute at 11 kills a minute): changing either, or kill cash, streaks or goals, moves the time to each level.
- Full armies plus 13 Brawlers fill all 48 fighter slots (`SIM.maxFighters`): more capacity needs more slots, and the server's Brawlers event knob stops at 13.
- Daily rewards skip the cash event and are never handed out twice: "Restart game" and signing in keep the account's `daily` part of the save. Guests get quests but no chest. No countdowns, paid skips or videos there.
- Saves hold a goal's number, so add goals only at the end of `GOALS`; the list repeats from `GOAL_LOOP`.
- Clone Training raises health and damage together, so 2% a level is about 44% more fighting power at level 10.
- A clone's build (`stats.w`, `stats.h`) scales how it is drawn; its ragdoll is simulated at normal size and scaled when drawn.
- HUD changes: follow "HUD layout" below. Bloxity draws its own toolbar and chat over the top-left corner; `Hud.reserve` keeps zones out of it.

- The SDK `<script defer>` must stay in `<head>`: in the build the game module lands there, and order decides whether `window.Legion` exists.

## Mobile
Every feature needs a touch path (Pointer Events), 44 px targets, safe areas, and portrait plus landscape. Phones are capped at pixel ratio 1.5 and 4 ragdolls.

## HUD layout (phones especially)
Players on phones reported the goal, "READY TO BUY", counters and kill feed covering the fight in portrait, and the Daily button sitting on the CAM button in landscape. To keep that from coming back:
- **The middle of the screen belongs to the game.** Lasting HUD pieces (cash, goal, next-unlock bar, counters, kill feed, health, buttons) hug an edge or a corner. Only brief pop-ups (announce, callout, combo, title) may cross the middle, and they fade on their own.
- **Phones held upright** (`max-width: 560px`): top-right column = day/respawn, then cash + settings, then Daily, then counters (`.stats`). Goal and next-unlock form one compact band right under `--res-h` (next-unlock row, then goal text with its bar beside it); the kill feed is two short lines under that band. Under 380 px wide the counters stack to stay right of the chat area. Nothing lasting goes below about `--res-h + 90px`.
- **Phones held sideways** (`orientation: landscape and max-height: 520px`): the browser bars leave about 260-280 px of height, so the CAM button's top is only ~135 px down. Top row right = Daily, settings, day, respawn; cash and goal sit in the strip between the toolbar and that row (`--strip-l`/`--strip-r`, keep it at least 230 px wide); counters and feed under the top row on the right; health between the thumbs. Never stack anything in the right-hand column below the top row: that is where the touch cluster grows.
- A new HUD piece or button gets its own spot in **both** phone layouts in `hud.css`, plus `Hud.overlaps()` if it is lasting. Long text (player names, clone names) is cut with an ellipsis, never left to run under something.
- **Check before calling a HUD change done:** run with `?debug` (or in dev) at 1920x1080, 1366x768, 844x390, 800x282 (landscape phone with browser bars), 390x844, 412x680 and 360x600, with the goal bar, next-unlock bar, shield, Daily and a long kill feed showing. Every resize logs `HUD overlaps at WxH: ...` to the console if lasting pieces cover each other, a touch button or Bloxity's reserved areas; `__game.hud.overlaps()` returns the same list on demand. An empty list at every size is the bar.
- Known exception: on landscape phones narrower than about 700 px, with no SDK (dev mode), Bloxity's estimated 330 px toolbar leaves no room, so the goal strip crosses it. The real toolbar is narrower.

## Deploy
`.github/workflows/deploy.yml` uploads `dist/` to Bloxity Hosting (main = prod, dev = dev channel). `GAME_SLUG` in `config.js` must match the slug registered on bloxity.io. The git remote still points at another game's repository: change it before pushing.
