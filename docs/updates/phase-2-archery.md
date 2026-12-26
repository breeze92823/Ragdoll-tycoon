# Phase 2: Archery

Shared rules, keys and base positions are in the [overview](00-overview.md). Prices are in [economy](economy.md).

**Goal:** add a second way to fight, and give players control of a larger army.
**Safety:** follow [safe updates](safe-updates.md). Existing play and progress must not change.
**Needs first:** the Phase 1 Weapon Rack and two weapon slots.
**Network format changes:** yes. Release frontend and backend together.

**Release in three steps**
- **2A:** Bow and Crossbow.
- **2C:** [Siege Hour](live-events.md), which lets every player fire a catapult early.
- **2B:** Archer clone, clone orders and the reinforcement horn. **Released after the Keep (3A).**

## What the player gets

They buy a bow, put it in slot 2, and soften enemies before switching to a blade. Archer clones shoot from behind the front line. One button tells the army to follow, defend or attack.

## 1. Ranged weapons

| | Bow | Crossbow |
|---|---|---|
| Unlock | Fort | Fortress |
| Price | $20,000 | $40,000 |
| Control | Hold to draw, release to shoot | Press to shoot |
| Damage | 10 at the shortest draw, up to 34 fully drawn | 58, counts as a heavy hit |
| Time | Shortest draw 0.3 s, full draw 0.9 s, then 0.25 s before the next draw | 1.9 s reload |
| Arrow speed | 34 m/s | 44 m/s |
| Range | 28 m | 28 m |
| Moving | 60% speed while drawing | 75% speed while reloading |

At best, both deal about 30 damage a second. The katana deals about 77, so blades must win up close.

**Tapping the bow must never be the best way to use it**

| Bow use | Damage | Time per shot | Damage a second |
|---|---|---|---|
| Quick tap | 10 | 0.55 s | 18 |
| Half draw (0.6 s) | 22 | 0.85 s | 26 |
| Full draw | 34 | 1.15 s | 30 |

- Letting go before 0.3 s still shoots, but only once 0.3 s has passed.
- Damage rises evenly from 0.3 s to 0.9 s.
- The server checks the shortest draw and the wait itself. Without them, fast tapping could deal about 83 damage a second.

**Shared rules**
- Ammunition is unlimited. There is nothing to collect or buy.
- Either ranged weapon can go in either slot. Carrying both is allowed, but leaves no blade.
- Being hit by a heavy attack cancels a draw. Swapping weapons cancels a draw or reload.
- The right arm disabled: 60% damage, the same as blades. The left arm disabled: drawing and reloading take 50% longer.
- Kills count for streaks, goals, quests and mastery, exactly like blade kills.

## 2. Arrows

- Arrows are real flying objects with a trail, not instant hits. At 15 m a bow shot takes about 0.45 s to arrive.
- They fly almost flat, so fences, walls and closed gates always stop them. An open gate lets them through.
- They stop at the first enemy, never hurt the shooter's own team, and disappear after 28 m.
- Machines, the cauldron, the Weapon Rack and towers stop them.
- Newcomer Shield and respawn protection block arrows as usual. Shooting ends the shooter's own Newcomer Shield.
- Arrows that miss stay stuck in the ground or a wall for 3 s. This is only a visual effect, limited to 24.
- At most 48 arrows fly at once. If the limit is reached, the oldest disappears.

**Damage against each target**

| Target | Damage taken |
|---|---|
| Sumo | 50% |
| Everyone else | 100% |

## 3. Aiming

- **Mouse:** shoots where the camera looks. A small crosshair appears only while holding a ranged weapon.
- **Touch:** hold the attack button to draw and slide to aim. Release to shoot. For the crossbow, tap.
- **Aim help:** shots bend toward an enemy within 6 degrees, or 12 degrees on touch.
- A ring around the crosshair fills during a draw or reload.
- The camera itself doesn't zoom or change.

The game currently registers only the start of a press. This phase needs to know when attack is held and released.

## 4. Archer clone

| Value | Setting |
|---|---|
| Unlock and price | Fort, $15,000 |
| Army places | 1 |
| Build time | 12 s |
| Health | 0.7 of a plain clone |
| Attack | 13 damage every 1.8 s |
| Arrow speed, range | 22 m/s, 14 m |
| Look | Green hood, quiver, short bow |

- Stays about 8 m from its target and behind melee clones.
- Steps back when an enemy comes within 4 m. If cornered, it uses a weak kick.
- Shoots only with a clear line, never through a wall.
- At most three Archers shoot at the same hero at once, so nobody is deleted by a full Archer army.
- Clone Training and mutations work as for other types: Frost arrows slow, Giant arrows are bigger, and so on.

## 5. Clone orders

Press F or tap the order button to change the order. The army confirms with a short shout and an icon above the button.

| Order | Behaviour |
|---|---|
| Follow (default) | Exactly today's behaviour |
| Defend | Stay in or just outside the base and fight anyone who comes near |
| Attack | Go for enemies up to 28 m from the hero, instead of today's 15 m |

- New clones follow the current order as soon as they step out.
- Clones still revive teammates under every order.
- The order returns to Follow on joining a room. It is not saved.
- The player's clones never open or close gates. If the gate is shut, they wait beside it.
- Bots don't use orders. Their current behaviour stays.

### Reinforcement horn (2B)

| Value | Setting |
|---|---|
| Unlock and price | Fort, $12,000 once |
| Charge | 10 hero kills without dying |
| Effect | 3 extra plain clones for 45 s |
| Wait before the next charge starts | 2 min |

- The horn has its own touch button beside the order button, shown only to players who own it, and its own key, H. It glows when charged. One press blows it. All three clones jump out of the ground around the hero with a horn call.
- They use no army places and don't train or mutate. They follow the current order and turn to confetti when time is up.
- They take Brawler places: 3 fewer Brawlers appear while they are there, never fewer than 4 in the room. If there is no room, the horn stays charged.
- A room allows 3 horns at once. Bots don't use horns.
- Dying loses the charge, not the horn.

## 6. Bots

- From Fort level, about one bot hero in three carries a bow as its second weapon.
- Bot draw time is 1.4 s with a visible pose, so players can react.
- Bot aim is off by up to 7 degrees and doesn't fully lead a moving target.
- Bots switch to a blade when someone is within 6 m.

## 7. New goals and quests

Add to the separate list of new goals (see [safe updates](safe-updates.md)):

| Goal | Reward |
|---|---|
| Get 25 kills with a ranged weapon | $3,500 |
| Get 5 kills from more than 15 m | $3,000 |

Only players who own a ranged weapon can finish these. For others, these goals are skipped, never shown as a wall. Don't add ranged daily quests in this phase, for the same reason.

## Save data

| New field | Holds | For an old save |
|---|---|---|
| Ranged weapons | Part of the owned weapons list | Not owned |
| Archer | New field for clones added by updates: owned, training, machine | Not owned, level 0 |
| Horn | Owned or not | Not owned |

No other save changes.

## Areas of the game affected

| Area | Change |
|---|---|
| Config | Ranged weapon rows, Archer row, arrow values, order distances |
| Fight rules | Arrow list, flight, collision, damage; draw and reload states |
| Collision | A path check for fast arrows, so they can't skip through a thin fence between two steps |
| Clone behaviour | Archer spacing and line of fire; three orders |
| Network | Flying arrows in each update, about 12 bytes each; draw state and order |
| Server room | Draw, release, shoot and order requests |
| Drawing | Bow, crossbow and arrow models, draw poses, Archer clothes, stuck arrows |
| Interface | Crosshair, draw ring, order button, separate horn button |
| Sound | Draw, release, hit, wall hit and reload |

With all 48 arrows in the air, the network adds about 0.6 KB per update. Measure this in a full room.

## Tracking

- Cash spent on each ranged weapon and on Archer.
- Share of kills by weapon and average time holding each slot.
- How often each clone order is used.
- Deaths caused by arrows. If more than a third of player deaths come from arrows, reduce range first, then damage.

## Build order

1. Arrow flight and collision with simple shapes and tests.
2. Bow with hold and release, on mouse and touch.
3. Crossbow.
4. Bots with bows, models, sound and goals; full-room network and phone tests. **Release 2A.**
5. Siege Hour: rock flight over fences, landing circle and controls, which Phase 3 reuses; phone tests. **Release 2C.**
6. Phase 3's release 3A comes here.
7. Archer clone.
8. Clone orders and horn.
9. Full-room network and phone tests. **Release 2B.**

## Done when

- [ ] An arrow never passes through a fence, wall or closed gate at any frame rate.
- [ ] An arrow passes through an open gate.
- [ ] Tapping the bow as fast as possible deals less damage a second than full draws, also with a changed client.
- [ ] The horn and the clone order can't be triggered by the same press.
- [ ] A katana user who reaches an archer wins most equal fights.
- [ ] Two players see the same arrow hit the same target with 150 ms of delay.
- [ ] Drawing, aiming and shooting work with one thumb while the other moves.
- [ ] No more than three Archers shoot at one hero.
- [ ] Sumos take half damage from arrows and cannot be killed from complete safety by one bow user.
- [ ] Follow behaves exactly like the game before this update.
- [ ] Three horns at once never go over the fighter limit (53 when 2B is released).
- [ ] Horn clones always leave after 45 s, also when their hero dies or leaves.
- [ ] A player without a ranged weapon is never stuck on a ranged goal.
- [ ] A mid-range phone keeps its previous frame rate in a full fight with Archers.

## Not in this phase

Special arrows, headshots, zooming, shooting arrows over walls, or damage to buildings.
