# Ragdoll Tycoon updates: overview and shared rules

Read this first. It holds what all specs share, so they don't repeat it.

| Spec | Theme | Main additions |
|---|---|---|
| [Phase 0](phase-0-first-session.md) | First session | Next unlock bar, Battle Track, comeback help |
| [Phase 1](phase-1-blades.md) | Blades | Weapon Rack, 4 weapons, trials, mastery, offline earnings |
| [Phase 2](phase-2-archery.md) | Archery | Bow, Crossbow, Archer clone, clone orders, horn |
| [Phase 3](phase-3-castles-and-siege.md) | Castles and siege | Keep, Castle, catapult, cannons, elite clones, barrels |
| [Phase 4](phase-4-castle-raids.md) | Raids | Breakable gates and walls, stealing cash, rivals |
| [Phase 5](phase-5-citadel-and-rebirth.md) | Endgame | Citadel, rebirth, boss, later clans |
| [Live events](live-events.md) | All phases | Event clock, Siege Hour, weekly quests, collection, seasons |
| [Safe updates](safe-updates.md) | **All phases, read second** | Only add, never break: locked things, switches, saves, checks |
| [Economy](economy.md) | All phases | Income, every price, daily pay, time per level |

## Release order

Small releases, one at a time, **in the order of this table**. Each gives players something new and shows clearly what helped. The number is the phase whose spec describes the release, so the numbers don't run in order.

| Release | Players get | Why it keeps them |
|---|---|---|
| **0A** | Daily chest and quests, already built, with the ragdoll settling fix | A reason to come back tomorrow, and the baseline |
| **0B** | Nothing to see: version check, feature switches and safety tests | Later updates can't break the game |
| **0C** | Next unlock bar, Battle Track, comeback help | Longer first sessions |
| **1A** | Weapon Rack, Greatsword, training dummy, daily weapon trial | First real choice and a taste of what's next |
| **1B** | War Hammer, Dual Blades, Odachi, mastery | A fighting style of their own |
| **1C** | Optional events, weekly quests, offline cash, collection book | Variety in every session |
| **2A** | Bow, Crossbow | A second way to fight |
| **2C** | Siege Hour | The best toy, for everyone, early |
| **3A** | Keep in sections, own catapult, barrels and breakable props | A visible dream that grows every 10 minutes |
| **2B** | Archer clone, clone orders, reinforcement horn | A bigger army that listens |
| **3B** | Castle, cannons, 8 army places, elite clones, decoration | Pride and showing off |
| **4A** | Raids on bot castles, defence practice | Risk with nothing to lose |
| **5A** | Citadel, 10 army places, rebirth | A fresh start with a permanent reward |
| **5B** | The Ragdoll King | Playing together |
| **4B** | Raids on player castles, rivals and revenge | Rivalry; only when [enough rooms have two Castle players](phase-4-castle-raids.md) |
| **5C** | Weekly raid board, clans | Friends; only when rooms are busy |

**Why this order**
- The Keep comes before Archer clones and orders, because top players run out of new things to buy after about an hour and a half of play.
- Citadel and rebirth don't wait for player raids. Those need two Castle players in one room, which may be rare for a long time.

After 5A, a [season](live-events.md) about every 6 weeks keeps the game fresh.

These specs were written against the working copy of 26 December 2026. Current income was measured in simulated battles; all new prices, damage and timings are **starting values to playtest**.

## What is already in the game

Do not build these again:

- One extra clone per base level (4 / 4 / 5 / 6).
- Daily chest and three daily quests.
- Clone Training, 10 levels per clone type.
- Ten goals that loop, kill sprees, the bounty crown and the Golden Brawler.
- Saving for Bloxity guests. Only players with no token at all are not saved, which was a deliberate choice.
- GameAnalytics tracking.

The daily chest, quests and ragdoll settling fix were committed together on 26 December 2026. They are release 0A.

## Economy

All income, prices and timings are in [economy](economy.md). In short: about $2,250 to $3,900 a minute depending on base level, about 6 hours of play or 9 days of 30 minutes to be able to buy a Citadel with everything before it, and never more than about 15 minutes to the next purchase.

## Rules for every phase

**Only add, never break**
- Someone who ignores everything new keeps exactly the game and progress they had. The full rules are in [safe updates](safe-updates.md).
- Every new feature has a server switch and goes live switched off.

**Money**
- Cash is the only currency. Never sell anything for Gems, Robux or real money, and never make a timed offer.
- Every purchase is checked in the shared base rules, and only the server decides it in a room.

**Feel**
- Don't change the original movement, camera, controls or character look. New actions sit beside them.
- Lives only move forward: Healthy, Injured, Downed, Dead.
- Every new action needs an answer the player can see, hear and feel: a pose, an effect, a sound and a physical reaction.

**Respect for the player**
- Long sessions must come from fun, not pressure. No streak resets, no pay for standing still, no blocking pop-ups on leaving.
- Many players are young. Daily tracks end with "All done today" and never ask for more.

**Platforms**
- Everything needs a touch control of at least 44 px and must work in portrait and landscape.
- Check 1920x1080, 1366x768, 844x390 and 390x844.
- Everything must work solo against bots as well as in rooms, unless its spec says otherwise.

**Saves**
- New save fields are optional. An old save must load without losing anything.
- New clones, castle levels, machines and goals go in new save fields, never into the old lists. See [safe updates](safe-updates.md).

**Release**
- After changing shared game rules, sync them to the backend.
- When the network format changes, release frontend and backend together. Each spec says if it does.
- New models and effects must be drawn once behind the loading screen, or their first use freezes the game.

## Performance, effects and sound

The game must run as well as it does today, on phones and in browsers. These limits apply to all phases together.

| What | Phone | Computer |
|---|---|---|
| Ragdolls with full physics | 3 to 4, as today | 4 to 8, as today |
| Flying debris pieces, looks only | 24 | 60 |
| Arrows and rocks in the air | 48 | 48 |
| Sounds at once | 20, as today | 20, as today |
| Large effects at once (explosion, evolve, boss slam) | 2 | 4 |

- **Physics:** debris and stuck arrows are simple moving shapes, not physics bodies. Take them from a fixed pool and reuse them; never create or delete them during a fight.
- **Drawing:** objects of one kind are drawn together. Castle walls are merged into one shape per base when a section is finished.
- **Effects:** follow the existing quality presets. When too many large effects start together, shrink the farthest first. Never drop a warning circle: it affects play.
- **Sound:** every new sound gets a volume, priority and minimum gap in the existing sound table. From high to low: raid alarm and warnings, own hits and kills, siege, other fights, decoration. The same sound from ten clones plays once or twice, not ten times. Music goes quieter under alarms and explosions.
- **Processor first:** automatic quality lowers the resolution, which doesn't help when the simulation is the limit. Larger armies are therefore the main risk.

**Test before each release:** 10 minutes in a full room on a mid-range phone, a laptop with built-in graphics, and a computer. The average frame rate must be within 5% of the last release, with no freeze over 100 ms after loading. If it fails, the release waits.

Anti-cheat work is out of scope for now. The server already decides cash and damage; keep it that way.

## Keys

| Key | Use | Status |
|---|---|---|
| WASD / arrows, Shift, Space, Esc | Move, sprint, jump, release mouse | In use |
| Click, E | Attack, interact | In use |
| Q, R, V, N | Daily, go home, camera mode, night | In use |
| G | Watch a video to revive | In use |
| 1, 2 | Swap weapon | Phase 1 |
| F | Tap: next clone order. Hold 1 s during a raid alarm: call the army home | 2B, 4B |
| H | Reinforcement horn | 2B |

One key or button never gets two different hold actions.

## Fighter limit

| Phase | Largest army | Fighters needed (5 bases + 13 Brawlers) |
|---|---|---|
| Today to 2C | 6 | 48, exactly today's limit |
| 3A and 2B | 7 | 53 |
| 3B and 4A | 8 | 58 |
| 5A and later | 10 | 68 |

The horn (2B) uses Brawler places and elite clones (3B) use three army places for one body, so neither needs more fighters.

## Where things go in a base

Base positions are (u, v): u is right when looking out of the gate, v is toward the gate. A base runs from -13 to 13 both ways.

| Object | Position | Status |
|---|---|---|
| Clone Machines 1 to 3 | (0, -9.6), (5.2, -9.6), (-5.2, -9.6) | Built |
| Evolution board | (-11.05, -11.05) | Built |
| Cauldron | (-10.9, 2.4) | Built |
| Chest | (11.5, 11.4) | Built |
| Weapon Rack | (11.2, 2.4) | Phase 1 |
| Training dummy | (-7, 7.5) | Phase 1 |
| Clone Machine 4 | (10.4, -9.6) | Phase 3 |
| Catapult pad | (6.5, 6.5) | Phase 3 |
| Cannons | (-7.5, 12.2) and (7.5, 12.2) | Phase 3 |
| Breakable side walls | u = -13 and 13, v from -6 to -2 | Phase 4 |

## When to make the next release

1. No open bug loses progress or crashes the game.
2. Next-day return, 7-day return and session length are the same or better than before the release.
3. The performance test above and all [safe update checks](safe-updates.md) pass.
4. Enough players have reached the point where the next release begins. If few reach Fortress, fix the early game before building castles.

Analytics went live on 25 December 2026, so the first 7-day numbers come in January. With few players a day, wait for at least a few hundred new players before judging a change; small groups jump around by chance.

Compare guests with signed-in players only on build 1.0.17 or later; earlier labels are wrong.
