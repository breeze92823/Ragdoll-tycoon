# Phase 3: Castles and siege weapons

Shared rules, keys and base positions are in the [overview](00-overview.md). Prices are in [economy](economy.md).

**Goal:** give players a big dream they can see across the map, and exciting weapons to defend it.
**Safety:** follow [safe updates](safe-updates.md). Existing play and progress must not change.
**Needs first:** releases 2A (hold-and-release input, flying objects) and 2C (Siege Hour).
**Network format changes:** yes. Release frontend and backend together.
**Not yet:** nobody can damage or rob a base until Phase 4. Until release 4B, only bot castles can be raided.

**Release in two steps**
- **3A:** Keep, catapult, barrels and breakable props. Up to 7 army places, 53 fighters. **Released before Archer clones and orders (2B),** so top players have something big to save for.
- **3B:** Castle, cannons, elite clones and [decoration](live-events.md). Up to 8 army places, 58 fighters.

## What the player gets

Their Fortress becomes a Keep, then a Castle with towers and banners. They fire a catapult over the wall, push it into battle, and guard the gate with cannons.

## 1. New base levels

| | Fortress (today) | Keep | Castle |
|---|---|---|---|
| Price | $45,000 | 4 sections of $30,000: $120,000 | 6 sections of $40,000: $240,000 |
| Clone Machines | 3 | 3 | 4 |
| Army places | 6 | 7 | 8 |
| Extra cash per kill | $15 | $19 | $25 |
| Mutation chance | 15% | 18% | 20% |
| Wall height | 2.15 m | 2.4 m | 2.8 m |
| Corner tower radius | 0.75 m | 1.0 m | 1.25 m |
| Daily quest pay, each | $2,500 | $3,000 | $3,500 |
| Offline cash per hour | $900 | $1,200 | $1,600 |
| Unlocks | Medic, Odachi, Crossbow | Catapult, elite clones (from 3B) | Cannons |

- Clone Machine 4 stands at (10.4, -9.6), with its TEAM pad in front like the others.
- These levels unlock no clone type. The Evolution board must show the siege weapon instead of an empty space.
- Walls stay on today's lines, so gates, paths and collision remain the same.

**Building in sections**

- The Evolution board sells one section at a time, in a fixed order. Each appears at once with dust, hammering and a cheer from the clones, and adds $1 cash per kill.
- The base therefore grows about every 10 minutes instead of once an hour, and everyone in the room can see it.
- Machines, army places, mutation chance and unlocks arrive with the last section.
- Sections never move walls, gates or paths, so a half-built base plays like the old level.
- The board shows the next section, the finished picture and "3 of 6".

**Look**

| Level | Style |
|---|---|
| Keep | Pale stone walls, wooden walkway, square corner towers about 5 m tall, team-colour flags |
| Castle | Darker stone base, battlements, round-looking towers about 7 m tall with roofs, large banners, a stone gatehouse |

- Use the same chunky blocks and dark outlines as today. Materials are wood, stone, bronze and cloth.
- Tall parts belong on the corners and gatehouse, so they don't block the camera inside.
- The last section plays a longer build show: dust, rising towers, flags and a message to the whole room.

## 2. Catapult

| Value | Setting |
|---|---|
| Unlock and price | Keep, $35,000 |
| Limit | One per player |
| Range | 14 to 45 m |
| Damage | 60 in the centre, falling to 30 at the edge |
| Blast radius | 3.2 m |
| Knockback | 14, with a large upward throw |
| Landing warning | 2.2 s ground circle |
| Reload | 10 s |
| Health | 240 while outside; can't be damaged in its own base |

**From inside the base**
- It stands on its pad at (6.5, 6.5). The map centre is about 35 m away.
- Press E to operate it. Turn with the camera, hold attack to push the landing circle farther, and release to fire. Press E to leave.
- The rock flies over the walls. The camera stays with the player.

**Pushing it to the battlefield**
- Hold E at the back to push at 4 m/s, half walking speed. The player can't attack while pushing.
- It fits through the open gate. A gate can't close on it.
- It fires from anywhere outside bases, but must be still for 1 s first.
- Enemies can damage it with blades, arrows, catapults and cannons. Clones attack it only when no fighter is near.
- When destroyed, it breaks into pieces and pays the destroyer $300. The owner gets it back on the pad after 45 s, free.
- If left alone outside for 60 s, it returns to its pad. It also returns if the owner leaves.

**Fairness**
- The landing point can't be inside any base in this phase. The circle turns red and the shot is refused.
- The blast doesn't pass through walls or closed gates.
- It never hurts the owner's own team.
- Newcomer Shield and respawn protection block it.
- Teams below Keep take half damage from all siege weapons, except in Siege Hour.
- Everyone sees the landing circle. Enemies see red, the owner sees their team colour.

## 3. Cannons

| Value | Setting |
|---|---|
| Unlock and price | Castle, $60,000 for the pair |
| Position | Front wall, both sides of the gate |
| Damage | 75, first target only |
| Ball | 32 m/s, straight, 0.6 m radius |
| Range | 16 m from the wall |
| Turning | 50 degrees to each side |
| Reload | 7 s per cannon |
| Knockback | 14 |

- Press E to operate, aim with the camera, attack to fire, press E to leave.
- The range covers the area outside the gate but stops about 12 m from the map centre, so a castle can't control the middle.
- The player using it can still be hit by arrows and catapults.
- A cannon can't be destroyed or moved, and doesn't fire by itself.
- Style: bronze barrel, wooden mount, round ball and a big white smoke puff.

## 4. Barrels and breakable props (3A)

- Six powder barrels stand around the battlefield. One hit lights a 1 s fuse with a loud hiss; then 40 damage and a big throw within 3 m.
- A barrel hurts everyone near it, including the player who lit it, but not that player's clones. A kill pays whoever lit it.
- Barrels can set each other off. They return after 45 s, never next to a fighter.
- Carts, crates and hay bales break into looks-only pieces and return after 60 s. They pay nothing, so nobody farms them.
- All of it stays within the debris limits in the overview.

## 5. Elite clones (3B)

A stronger army with fewer bodies, which also helps phones.

| Value | Setting |
|---|---|
| Unlock and price | Keep, $40,000 once |
| Needs | The clone type at training level 5 |
| Army places | 3 |
| Health and damage | 2.6 and 2.1 times that type's normal values |
| Build time | 2.5 times that type's |
| Look | 25% larger, bronze shoulder plates, star over the head |

- Choose Normal or Elite per machine in the Team menu.
- Not for Sumo, which already takes 2 places, or Medic, which would revive too well.
- An elite can still mutate. A Giant elite is limited to 1.5 times normal size, so it fits through the gate.
- Three normal clones stay better at surrounding enemies; one elite is better in narrow places. If more than 70% of machines are set to Elite, lower its health.

## 6. Bots

- Bots reach Keep and Castle by today's rules: near the players' average, never above the strongest player.
- Bots at Keep fire a catapult from their base at groups of three or more, at most once every 20 s.
- Bots at Castle use a cannon when an enemy waits outside the gate.
- Bot siege weapons target only teams at Keep or above. Others can still be hit by accident, for half damage.
- Bot heroes leave a landing circle about 60% of the time. Clones never do, so the weapon feels strong.
- Bots don't push catapults in this phase.

## 7. Larger armies

- Raise the fighter limit from 48 to 53 in 3A, then to **58** in 3B: five bases with a hero and 8 clones, plus 13 Brawlers.
- By my count one fighter takes about 43 bytes, so a full update grows from about 2.1 KB to 2.5 KB. Measure the real figure.
- Test on a mid-range phone before anything else. If it is too slow, go in this order:
  1. Simpler bodies for distant fighters.
  2. Fewer Brawlers when many players are in the room.
  3. Keep the Castle at 7 army places.

## 8. New goals and quests

Add to the separate list of new goals (see [safe updates](safe-updates.md)). Skip each one for players who don't own the weapon.

| Goal | Reward |
|---|---|
| Hit 20 enemies with a catapult | $8,000 |
| Destroy 2 enemy catapults | $8,000 |
| Hit 10 enemies with a cannon | $10,000 |

## 9. Show it off

- Castles must be recognisable from the opposite base at every graphics setting.
- The Evolution board shows a picture of the next level.
- When any player evolves to Keep or Castle, the whole room sees a message.
- The sign beside the Weapon Rack changes to "Castle raids: coming soon".

## Save data

| New field | Holds | For an old save |
|---|---|---|
| Siege weapons | Catapult owned, cannons owned | Not owned |
| Sections | Number built toward the next level | 0 |
| Elite | Owned, and Normal or Elite per machine | Not owned, Normal |
| Decoration | Owned items and their spots | None |
| Castle level | New field: Keep or Castle. The old base level stays at Fortress | None |
| Machine 4 | New field | Empty |

If the game must go back to the previous build, a Castle shows as a Fortress for a while and returns with the update. Nothing is lost, because the old build never touches the new fields. Still make a database backup before release.

## Areas of the game affected

| Area | Change |
|---|---|
| Config | Two base rows, fourth machine spot, siege values, fighter limit, quest and offline pay |
| Base rules | Siege purchases, pad and cannon collision, next thing to save for |
| Fight rules | Siege objects separate from fighters, so they use no fighter places |
| Paths | Clones walk around catapults and cannons |
| Clone and bot behaviour | Attack a catapult, leave landing circles, operate siege weapons |
| Network and server room | Siege position, health and reload; operate, push, aim and fire requests |
| Drawing | Two castle styles, catapult, cannons, rocks, smoke, debris, landing circles |
| Interface | Siege purchase cards, operating buttons, four tubes in the Team menu |

Sell siege weapons in a new "Siege" tab of the Weapon Rack menu.

## Tracking

- Players reaching Keep and Castle, and playtime when they do.
- Siege purchases, shots, hits and catapults destroyed.
- Deaths by siege weapon, split into teams above and below Keep.
- Share of rooms with two or more real players at Castle or above at the same time. This decides when [player raids](phase-4-castle-raids.md) are released.
- Frame rate by device type before and after the fighter limit changes.

## Build order

1. Raise the fighter limit and measure phones and network. Stop and adjust here if needed.
2. Keep values, sections and simple walls, then the final Keep look.
3. Catapult inside the base, using the Siege Hour work.
4. Pushing and destroying the catapult.
5. Barrels and props, bots, goals, sound; phone tests. **Release 3A.** Release 2B follows.
6. Castle values, fourth machine, sections and look.
7. Cannons and elite clones.
8. Decoration, bots, goals, sound; phone tests. **Release 3B.**

## Done when

- [ ] A Fortress save loads unchanged and can evolve to Keep, then Castle.
- [ ] A half-built Keep or Castle keeps its sections after rejoining, and each is paid once.
- [ ] Every section can be seen from outside the base.
- [ ] An elite never gets stuck in a gate.
- [ ] A chain of all six barrels causes no freeze on a phone.
- [ ] The fourth machine works with buying, assigning, training and saving.
- [ ] A full room with 58 fighters keeps a playable frame rate on a mid-range phone.
- [ ] No siege shot can land in or hurt anyone inside another base.
- [ ] A player who reacts to the landing circle can always walk out of it.
- [ ] A catapult can't get stuck in a gate, wall or another catapult.
- [ ] Losing a catapult never costs the owner anything.
- [ ] Teams below Keep take half siege damage.
- [ ] The camera is never trapped behind a tower inside a base.
- [ ] Catapult and cannon work fully on touch.

## Not in this phase

Damage to bases, stealing, moving cannons, or automatic towers.
