# Phase 4: Castle raids

Shared rules, keys and base positions are in the [overview](00-overview.md). Prices are in [economy](economy.md).

**Goal:** give top players exciting risk and rivalry, without making victims quit.
**Safety:** follow [safe updates](safe-updates.md). Existing play and progress must not change.
**Needs first:** Phase 3 castles and siege weapons, stable in full rooms.
**Network format changes:** yes. Release frontend and backend together.

**Release in two steps**
- **4A, Step A:** only bot castles can be raided, plus defence practice.
- **4B, Step B:** player castles too, with Stronger Gate, Vault and rivals. **Released after Citadel and rebirth (5A) and the King (5B).** Use a server setting, so it can be turned off without a new release.

**Build 4B only when both are true**
1. Step A's numbers look healthy.
2. In at least 20% of rooms, two or more real players at Castle or above were there at the same time, two weeks in a row. This is a starting value.

Player raids in rooms without a second Castle player would look broken. If the second condition isn't met, keep improving bot raids and add seasons. Nothing else except 5C waits for 4B.

## What the player gets

They break into a rival castle, open the chest while an alarm rings, and run home with a heavy bag of cash. The owner gets a real chance to stop them, and loses little if they fail.

## 1. Who can raid

Both sides must be at **Castle level or above**. In addition, a player's castle can't be raided when:

- The owner joined less than 3 minutes ago.
- It has a raid shield.
- The owner was already away, with the game hidden, before the raid began.
- Another raid on it is already running.

Offline players are never raided, because their base isn't in any room. Players below Castle can fight nearby as today, but can't damage buildings, open the chest or carry the bag.

If a Castle player is in the room and no other castle is, one bot base should grow to Castle, following today's slow bot-change rules. In a room without bots, show "No castle to raid yet".

## 2. A raid, step by step

1. **Start.** A raider hits a castle's closed gate or side wall, or steps inside through an open gate and reaches for the chest. The alarm rings, the owner gets a warning with a direction arrow, and the room is told.
2. **Break in.** Break the gate or one of two marked side walls.
3. **Hold the chest.** Stay within 2.7 m and hold E for 5 s. Damage resets it. The chest can't be opened until the alarm has rung for 10 s, even if the gate was open.
4. **Carry the bag.** The raider moves at 70% of walking speed, can't sprint, and shows on everyone's screen.
5. **Get home.** Entering their own base completes the raid.

The breaking-in part lasts at most **3 minutes**. After the bag is taken, the carrier has another 2 minutes.

| If this happens | Result |
|---|---|
| Time runs out | The defender wins |
| The carrier dies | The bag drops for 20 s |
| The owner touches the dropped bag | The cash returns |
| Another raider touches it | They become the carrier |
| Nobody picks it up | The cash returns |
| The carrier leaves the game | The cash returns |

Going home with R is blocked while carrying the bag or operating a siege weapon. Otherwise, a raider could teleport to safety.

## 3. Breaking buildings

| Part | Health | Position |
|---|---|---|
| Gate | 1,200 | Front |
| Side walls, one each side | 1,500 | u = -13 and 13, v from -6 to -2, 4 m wide |

| Attack | Damage to buildings |
|---|---|
| Blades, heroes and clones | 35% of normal |
| War Hammer, heroes | 50% of normal |
| Arrows | None |
| Catapult | 4 times normal: 240 per direct hit |
| Cannon | None; it only defends |
| Battering ram | 90 every 1.5 s |

- A hero with a katana needs about 45 s alone. With a full army it should take about 20 to 30 s. Check this in tests.
- Damage shows in three stages: cracks, missing blocks, then a hole with flying pieces.
- During a raid, catapults may land inside the castle being raided. All other bases stay protected.
- A broken part is an opening for everyone, including the owner's clones.
- Buildings repair for free 60 s after the raid ends. A broken gate then returns open, so nobody is trapped.
- Damage never lowers the base level and never touches machines, cauldron or rack.

## 4. The money

The game pays most of the reward. Raiding is worth the risk, and being raided stays bearable.

| Rule | Value |
|---|---|
| The game pays the raider | $8,000 |
| Taken from the owner | 4% of cash in hand, at most $3,000 |
| Raider earns in total | At most $11,000 |
| Owner has less than $5,000 | Owner loses nothing |
| Bot castle | $8,000 from the game |
| After 5 successful raids in a day | The game's part is halved for the rest of the day |
| Same victim, third time in a day | No part from the game |

**Example:** an owner has $50,000. The owner loses $2,000 and the raider earns $10,000.

- The owner's share is taken when the chest opens. It is held in the bag until the raid ends.
- If the bag is recovered, the owner gets the whole share back.
- Any successful defence pays the owner $3,000, at most 3 times a day.
- If the owner leaves before the chest opens, they lose nothing and the raider gets $4,000 from the game. If they leave afterwards, the raid continues; any returned cash goes to their save.
- Cash is never taken from spending on levels, clones, weapons or training. Only cash in hand is at risk.
- Raid pay isn't changed by event cash multipliers.

## 5. Protection

| After | Raid shield |
|---|---|
| First successful raid on you | 10 minutes |
| Second within an hour | 20 minutes |
| Third or later within an hour | 30 minutes |
| A raid you defended | 3 minutes |

- A blue banner on the gate shows the shield and its remaining time.
- The shield ends if its owner starts a raid.
- The shield is saved, so leaving and joining again doesn't remove it.
- The first time a player reaches Castle, a short message explains raids and what can be lost.

## 6. Defending

- The owner respawns in their base in 4 s, as today.
- Clones ordered to Defend run to the broken part or the chest.
- Defeating a raider inside the castle pays $150 extra.
- Holding the order button (F) for 1 s during an alarm calls the whole army home.

### Defence practice (4A)

- Before player raids exist, owners can start a practice attack from the Evolution board: three waves of Brawlers with a ram try to reach the chest.
- It pays $4,000 for the first win each day and nothing afterwards. Losing costs nothing.
- It uses the room's Brawler places, and only one can run at a time.
- The owner sees which wall broke first, which teaches where to place clones.

## 7. New purchases

All need Castle level and are bought in the Siege tab.

| Item | Price | Effect |
|---|---|---|
| Battering ram | $30,000 | Pushed like the catapult, 400 health, returns free 45 s after being destroyed |
| Stronger Gate | $25,000 | Gate and side walls have 50% more health |
| Vault | $25,000 | The owner loses 2% of cash in hand, at most $1,500. The game's part stays the same |

A player can have either the ram or the catapult outside at one time, not both.

## 8. Revenge

- After being raided, the owner can take revenge on that raider for 15 minutes in the same room.
- A successful revenge raid pays $2,000 extra, paid by the game.
- Revenge ignores the raider's shield once. It doesn't ignore the other protections in section 1.
- The kill feed and raid result name both players. Don't add messages that mock the victim.

**Rivals (4B)**
- The player's screen lists up to 5 rivals: people they raided or were raided by, with the score between them.
- When a rival is in the same room, a small marker shows above their base. No message is sent to anyone who isn't playing.
- Players can remove a rival from the list. The list never shows more than the public name.

## 9. Bots

- Bot castles defend: the hero returns home, clones guard the chest, and cannons fire at the gate area.
- Bots don't raid players at launch. This keeps all losses caused by real rivals.
- A bot castle can be raided again after 10 minutes.
- Solo play supports raids on bot castles with the same rules.

## 10. New goals

Add to the separate list of new goals (see [safe updates](safe-updates.md)), and skip them for players below Castle.

| Goal | Reward |
|---|---|
| Complete 1 castle raid | $10,000 |
| Break 3 gates or walls | $8,000 |
| Defend your castle once | $10,000 |

A room of bots can't attack the player, so the defence goal must also be skipped in solo play and while Step B is off.

## Save data

| New field | Holds | For an old save |
|---|---|---|
| Raid items | Ram, Stronger Gate, Vault | Not owned |
| Shield end | Server time | None |
| Recent times raided | Up to 3 times | Empty |
| Raids today | Day and count | 0 |
| Raids won and defended | Totals | 0 |
| Rivals | Up to 5 account ids with scores | Empty |
| Practice | Day last won | Never |

Save both players at once when the chest opens and again when the raid ends. If the server stops between the two, the most the owner can lose is $3,000.

## Rules that must change

- **Closed gates:** the project rule says a closed gate stops everyone in both directions. Add one exception: a gate broken during a raid is open to all until repaired. Update both project note files.
- **Paths:** clones and bots only know the front gate as an entrance. They must learn the two side openings.
- **Bots leaving:** when an owner leaves, their base turns into a bot base with another level. During a raid with a bag taken, wait until the raid ends.

## Areas of the game affected

| Area | Change |
|---|---|
| Config | Raid, building, money and shield values |
| New raid rules | One shared set of raid states for solo and rooms |
| Fight rules | Damage to buildings, carrying, dropping, blocked teleport |
| Collision and paths | Openings in walls and gates |
| Solo and room directors | Eligibility, pay, shields, revenge |
| Network and server room | Building health, raid state, bag, shield; chest hold request |
| Drawing | Damage stages, ram, bag, alarm, shield banner |
| Interface | Raid warning, timer, bag marker, result screen |

## Tracking

- Raids started, chest opened, completed and defended.
- Cash gained and lost per raid.
- Raids suffered per player per day.
- **Most important:** how often victims leave within 5 minutes of a raid, and return the next day, compared with Castle players who were not raided.

| If this happens | Do this first |
|---|---|
| Victims leave clearly more often | Halve the owner's loss; the game pays the rest |
| More than 70% of raids succeed | Add building health |
| Fewer than 30% succeed | Shorten the chest hold to 4 s |
| Players avoid Castle level | Make being raided optional |

## Build order

1. Breakable gate and walls with openings and paths, in a test room.
2. Raid steps, bag and pay against bot castles.
3. Alarm, timer, damage looks and result screen.
4. Ram and defence practice.
5. **Release Step A (4A)** and watch the numbers. Releases 5A and 5B follow; check the two conditions for 4B.
6. Stronger Gate, Vault, shields, player losses, leaving rules, revenge and rivals.
7. **Release Step B (4B)** with the setting off, then turn it on.

## Done when

- [ ] Calling the army home never blows the horn.
- [ ] Raids work against a Citadel with 10 army places and 68 fighters in the room.
- [ ] A rebirth in the middle of any raid state is refused, and a player who has just done one can't be raided.
- [ ] A player below Castle can neither raid nor be raided.
- [ ] With two friends raiding each other all day, the game's part stops after two raids per victim.
- [ ] No situation takes more than $3,000 from an owner in one raid.
- [ ] Every way a raid can end pays or returns the bag exactly once, including both players leaving.
- [ ] Leaving during a raid never gives a better result than staying after the chest has opened.
- [ ] The bag carrier can't teleport, sprint or carry the bag through a closed gate.
- [ ] Buildings always repair, and nobody is stuck in a wall when they do.
- [ ] Clones use a side opening when it is the shortest way.
- [ ] A shield lasts through leaving and rejoining.
- [ ] Turning off player raids works at once without a new release.
- [ ] Players understand from the screen alone why a castle can't be raided.

## Not in this phase

Offline raids, stealing clones or items, losing base levels, bots raiding players, or clan wars.
