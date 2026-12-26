# Phase 0: First session

Shared rules are in the [overview](00-overview.md). All pay is in [economy](economy.md).

**Goal:** more players stay past the first 10 minutes and return the next day. Every later phase depends on this one.
**Network format changes:** 0A no further ones. 0B and 0C yes; release frontend and backend together.

## Release 0A: the baseline

Release the daily chest and three daily quests exactly as built, with the ragdoll settling fix. All of it was committed on 26 December 2026. The fix changes only how thrown bodies come to rest, so it shouldn't affect the numbers. Add nothing else. Record next-day return, 7-day return and session length: later releases are compared with these numbers.

## Release 0B: safety

Players see nothing new. It is a release of its own, because every later one relies on it and any problem must be easy to trace. Details are in [safe updates](safe-updates.md).

- Version check when joining a room, with a clear "New update" message.
- Server switches for new features.
- Sample saves, the "same battle" test and the "there and back" save test.

## Release 0C: the first session

### 1. Next unlock bar

- A small bar shows one target: picture, name and "$1,200 to go".
- It picks the cheapest useful thing the player can buy at their level. Tapping it in the Team menu, Weapon Rack or Evolution board pins another target.
- When affordable, it glows once, plays one sound and points to where to buy it.
- It never covers the objective. On portrait phones it shows only the picture and bar.

### 2. Battle Track

Four chests a day, filled by hero kills. No clock and no reward for standing still.

| Hero kills today | Pays (x quest pay) | At Fort |
|---|---|---|
| 20 | 0.5 | $1,000 |
| 60 | 0.75 | $1,500 |
| 120 | 1 | $2,000 |
| 200 | 1.75 | $3,500 |

- 200 kills is about 22 minutes for an average player, so one good session finishes it.
- Chests open by themselves with a coin burst. There is nothing to miss.
- After the fourth, the track says "All done today". The game doesn't push for more.
- Uses the server's UTC day, like the daily quests. Rooms only.

### 3. Comeback help

- After 3 deaths without a hero kill, the player respawns with 25% more health, shown by a warm glow.
- It ends with their next hero kill. It is given at most once every 3 minutes and only when fighting outside the base, so it can't be farmed.
- Bot heroes also avoid choosing that player as a target for 10 s after the respawn.

### 4. A better first 10 minutes

| Minute | What the player should have felt |
|---|---|
| 1 | First clone steps out |
| 2 | First ragdoll fight won |
| 4 | Cauldron, free Boxer and Outpost |
| 7 | Katana from the 10-kill goal |
| 10 | Close to Fort, with the next unlock on screen |

- Check each step's drop in the existing onboarding tracking and fix the largest one first.
- From release 2C, a player's first room should reach a Siege Hour within about 10 minutes.

### 5. End of session

When a player opens the menu to leave, show one calm line: "Tomorrow: a new chest and three new quests". No pop-up that blocks leaving.

## Save data

| New field | Holds | For an old save |
|---|---|---|
| Battle Track | Day and kills | 0 |
| Pinned target | Item name | None: chosen automatically |

"Restart game" keeps the Battle Track of the day, so its chests can't be paid twice.

## Tracking

- Minutes to Outpost and Fort.
- Battle Track chests opened, per chest.
- Comeback help given, and whether the player was still there 5 minutes later.
- Purchases of the item shown on the bar.

## Done when

- [ ] 0B: the version check, switches and three safety tests work, and nothing looks or plays differently.
- [ ] 0A numbers are recorded before 0C is released.
- [ ] The bar never shows something the player can't buy at their level.
- [ ] Each chest pays once a day, also after rejoining or restarting.
- [ ] Comeback help ends with the first hero kill.
- [ ] Everything fits at 844x390 and 390x844 beside the existing HUD.
