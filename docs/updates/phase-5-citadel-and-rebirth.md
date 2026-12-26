# Phase 5: Citadel and rebirth

Shared rules, keys and base positions are in the [overview](00-overview.md). Prices are in [economy](economy.md).

**Goal:** keep the best players for the long term.
**Safety:** follow [safe updates](safe-updates.md). Existing play and progress must not change.
**Needs first:** release 4A (raids on bot castles). It doesn't wait for player raids (4B).
**Network format changes:** yes. Release frontend and backend together.

**Release in three parts:** 5A Citadel and rebirth, 5B boss, 5C clans and weekly raid boards. Player raids (4B) come between 5B and 5C. Both 4B and 5C have their own conditions.

## What the player gets

They build the largest base in the game, then choose to start again with a permanent cash bonus and a crown. The whole room unites against a giant ragdoll king.

# Part 5A: Citadel and rebirth

## 1. Citadel

| Value | Castle | Citadel |
|---|---|---|
| Price | $240,000 | 8 sections of $60,000: $480,000 |
| Clone Machines | 4 | 4 |
| Army places | 8 | 10 |
| Extra cash per kill | $25 | $33 |
| Mutation chance | 20% | 22% |
| Wall height | 2.8 m | 3.0 m |
| Daily quest pay, each | $3,500 | $4,500 |
| Offline cash per hour | $1,600 | $2,200 |

- Look: white stone, bronze roofs, a tall gatehouse and torches. It must stand out from every other base.
- Raids use Castle rules. Until 4B, only bot castles can be raided. Citadel buildings have 20% more health.
- Raise the fighter limit from 58 to **68**. An update grows to about 2.9 KB by my count.
- Repeat Phase 3's phone test first. If it fails, use 9 army places, which needs 63 fighters.

## 2. Rebirth

**Condition:** own a Castle for rebirths 1 and 2, and a Citadel from rebirth 3. Rebirth is always a choice and has no deadline.

The first one comes after about 4 hours of play, or about a week of short sessions. Most players would never see it at Citadel.

| Starts again | Stays |
|---|---|
| Cash, back to $30 | All weapons and mastery |
| Base level and sections, back to Camp | All Clone Training levels |
| Bought clone types | Catapult, cannons, raid items, horn and elite clones |
| | Decoration and collection book |
| | Goals, kills, badges, daily chest and quests |

- Kept siege and raid items work again when the base reaches the level they need.
- Kept training works again when the clone type is bought.
- The guided first steps are skipped. The cauldron is kept, and its promised first mutant isn't given again.

**Rewards**

| Reward | Detail |
|---|---|
| Cash bonus | +25% for each rebirth, up to 10 rebirths (+250%) |
| Crown icon | Beside the player's name, with the rebirth number |
| Castle style | One new colour style at rebirths 1, 3, 5 and 10 |

- The bonus applies to kills and goals only. It doesn't apply to raids, daily rewards, offline cash or videos.
- The rebirth icon must look different from the bounty crown, which marks the longest kill spree.

**One perk of your choice at each of the first four rebirths**

| Perk | Effect |
|---|---|
| Head start | A new run begins at Outpost with $10,000 |
| Lucky cauldron | +2% mutation chance |
| Long horn | Horn clones stay 60 s instead of 45 s |
| Master builder | Castle sections cost 5% less |

Later rebirths give looks only, so old players don't become unbeatable.

**How long a new run takes**

Buying all levels and clones again costs $485,500 to Castle or $965,500 to Citadel.

| Run | Goal | Play time |
|---|---|---|
| After rebirth 1 | Castle | about 2 h |
| After rebirth 2 | Citadel | about 3 h |
| After rebirth 4 | Citadel | about 2 h 20 min |

Kept training and weapons should make real runs faster. Measure before changing the bonus.

**Screen**
1. A "Rebirth" button appears on the Evolution board at Castle, or at Citadel from the third rebirth.
2. It lists what is lost, what stays and the new bonus.
3. It warns about cash in hand: "You have $212,000. It will be lost."
4. The player holds a button for 3 s to confirm.
5. The base breaks apart in a big ragdoll show, a new Camp appears, and the room is told.

Rebirth is refused during a raid, while carrying a bag, or while dead. No raid shield is needed, because a Camp can't be raided.

# Part 5B: The Ragdoll King

- Appears in the map centre every 30 minutes, as every third event of the [event clock](live-events.md), with a one-minute warning.
- He stays for up to 4 minutes, then leaves without a reward.
- He uses the place of one Brawler, so no extra fighter is needed. Brawlers fall to 8 during the fight.
- Works in rooms and solo.

| Value | Setting |
|---|---|
| Health | 1,500 + 1,000 per real player, at most 6,500 |
| Size | 3 times a normal fighter |
| Speed | Slower than walking players |

Health travels over the network with an upper limit of about 6,550, so 6,500 is the most this format allows.

**Attacks, all with a clear warning**

| Attack | Warning | Effect |
|---|---|---|
| Slam | 1.2 s ground circle, 4 m | 45 damage and a big throw |
| Sweep | 0.8 s raised arm | 30 damage in front |
| Charge | 1.0 s ground line | 35 damage along the line |

- Below half health he attacks 25% faster.
- He can't be stunned, downed or pushed. He is defeated outright, with a giant ragdoll fall.
- Siege weapons deal 50% damage to him, so a catapult can't replace the fight.
- Players can still fight one another. Cooperation is encouraged by the reward, not forced.

**Reward**
- $6,000 for every player whose team dealt at least 5% of the damage.
- The top team gets the King's paper crown above its hero until the next King. It has no effect.
- New players can join in. If their Newcomer Shield is still active, attacking ends it as usual.

# Part 5C: Clans and weekly raid boards

**Build this only after 4B, and when half of all rooms have at least 3 real players for two weeks in a row.** Clans in empty rooms make a game feel dead.

## Weekly raid board

- Counts successful raids on player castles, not bots. It starts again each Monday, UTC.
- At most 3 raids against the same player count each week, so friends can't trade wins.
- The top 10 get a banner for their castle for one week. No cash and no power.
- **Check first:** the code uses all-time Bloxity boards. Confirm in Bloxity's documentation whether weekly boards exist. If not, the server must keep the weekly scores.

## Clans

| Rule | Value |
|---|---|
| Create | Castle level, $75,000 |
| Members | Up to 20 |
| Roles | Leader and member |
| Shows | Short clan tag beside the name |
| Clan goal | One shared weekly goal, such as 2,000 kills together |
| Reward | $5,000 for each member who took part |

- Clan members in one room can still hurt each other, but can't raid each other.
- Names and tags need a bad-word filter and a report option before release.
- No clan chat. Use Bloxity's chat.
- If the leader leaves, the longest-standing member takes over.

The $75,000 clan price is extra and isn't part of the totals in [economy](economy.md).

# For all parts

## New goals

Add to the separate list of new goals (see [safe updates](safe-updates.md)). Skip the Citadel goal below Castle.

| Goal | Reward |
|---|---|
| Build a Citadel | $20,000 |
| Help defeat the Ragdoll King | $10,000 |

## Save data

| New field | Holds | For an old save |
|---|---|---|
| Rebirths | 0 to 10 | 0 |
| Perks | Up to 4 | None |
| Castle styles | Owned and chosen | Default |
| Highest base level | For badges and statistics | Current level |
| Weekly raids | Week, count, and count per victim | 0 |
| Clan | Clan id | None |

- **Important:** today a save only loads training for clones the player owns. After rebirth that would delete kept training. Load and save it for every type, and apply it only to owned types.
- Store a rebirth in one save, so a server stop can't leave half of it.
- Keep a copy of the save from just before rebirth for 7 days, for support.
- Clans need their own database collection.

## Areas of the game affected

| Area | Change |
|---|---|
| Config | Citadel row, rebirth, boss and clan values, fighter limit |
| Base rules | Rebirth reset, training load rule, styles |
| Directors | Cash bonus, boss timer and rewards |
| Clone and bot behaviour | Boss attacks; bots help against the King |
| Network and server room | Rebirth count, styles, boss warnings, clan tag |
| Drawing | Citadel, styles, King, crown icon |
| Interface | Rebirth screen, boss bar, clan screen, weekly board |
| Database | Save copy, clans, weekly scores |

## Tracking

- Share of Castle and Citadel owners who rebirth, and how long they wait.
- Whether players return the day after a rebirth. A drop means the restart feels too hard.
- Time per run and highest rebirth reached.
- King fights: players taking part, share defeated and time needed.
- Real players per room, needed for the 5C condition.

## Build order

1. Fighter limit of 68 and phone test.
2. Citadel.
3. Training load rule, then rebirth and its screen.
4. **Release 5A.**
5. King, attacks, reward and polish.
6. **Release 5B.**
7. Check the 5C condition. Weekly board first, clans second.

## Done when

- [ ] A full room with 68 fighters is playable on a mid-range phone.
- [ ] Rebirth keeps every item in the "Stays" list after leaving and rejoining.
- [ ] A connection lost during rebirth leaves either the old save or the new one, never a mix.
- [ ] A player at Castle can do rebirths 1 and 2, but not 3.
- [ ] The cash bonus applies once and only to kills and goals.
- [ ] Rebirth can't be confirmed by accident on touch.
- [ ] Every King attack can be avoided by a player who reacts to the warning.
- [ ] King health shows correctly with five players.
- [ ] Every player with 5% of the damage is paid once, even if dead when he falls.
- [ ] Rebirth and bounty crowns can't be confused on a phone screen.

## Not in this phase

A second map, trading between players, clan wars, or anything bought with real money.
