# Live events, collection and seasons

Shared rules are in the [overview](00-overview.md). All pay is in [economy](economy.md).

**Goal:** no two sessions feel the same, and players always have a reason to stay for "one more".
**Safety:** follow [safe updates](safe-updates.md). Existing play and progress must not change.

## 1. Event clock

Every room and solo game runs one short event every 10 minutes. A one-line message comes 30 s before. Events never stop normal play, and nobody is moved or forced to join.

| From release | Order |
|---|---|
| 1B | Golden Rush, Giant Clones, Hammer Time, Big Bonk |
| 2A | Siege Hour, then one of the four above, and so on |
| 5B | Siege Hour, Ragdoll King, one of the four above |

- A room's first event starts after 4 minutes, so short visits also see one.
- Only one event runs at a time. During a player raid, the next event waits.
- The server chooses and runs events. A server setting turns each one off without a new release.

## 2. The events

| Event | Length | What happens | Extra pay |
|---|---|---|---|
| Golden Rush | 90 s | Up to 5 Brawlers are replaced by Golden Brawlers | $500 each, as today |
| Giant Clones | 2 min | Clones that step out are Giants | None |
| Hammer Time | 2 min | Every hero holds a War Hammer; own weapons return afterwards | None |
| Big Bonk | 2 min | Hits throw enemies twice as far and ragdolls fall slowly | None |
| Siege Hour | 2 min | See below | $100 a hit, at most $1,000 |

- Big Bonk changes knockback and ragdolls only. **Player movement, jumping and camera never change.**
- Giant Clones doesn't count for the "mutant" goal, so the goal keeps its value.
- Kills count for goals, quests and the Battle Track as usual.

## 3. Siege Hour (release 2A)

A neutral catapult drops into the map centre. It gives new players the best toy in the game long before they can buy one.

- Stand within 2.5 m for 3 s to capture it. An enemy standing there stops the capture.
- The holder operates it with the Phase 3 controls: camera to turn, hold to set distance, release to fire.
- Reload 6 s, range 14 to 30 m, damage 45 in the centre and 20 at the edge.
- The holder can be hit while operating. Dying, or moving 3 m away, frees the catapult.
- Rocks can't land in bases, and everyone sees the landing circle for 2.2 s.
- Newcomer Shield and respawn protection block it. All teams take full damage, since anyone can use it.
- It breaks apart when the event ends.
- Bots try to capture it, but wait 15 s so players come first.

Phase 3 reuses its rock, landing circle and controls, so this work is only done once.

## 4. Weekly quests (release 1B)

- Three quests each Monday, UTC: one for fighting, one for the army and one for events.
- Examples: 400 hero kills; 150 clone kills; take part in 6 events.
- Reward for the set: 5x quest pay and one item for the collection book.
- Sized for about 3 sessions a week. Missing a week costs nothing.

## 5. Collection book (release 1B, grows with each phase)

One page each for mutants, weapons and mastery looks, kill effects, castle items, and badges.

- Shows found items in colour and missing ones as outlines, with how to get them.
- A finished page gives a hero title and a banner design. No cash and no power.
- Existing deeds count at once where the save knows about them.

**Kill effects** (looks only): confetti, feathers, bubbles, coins and stars. Two come from the book, the rest cost $5,000 to $25,000. Each uses the existing particle budget.

## 6. Castle decoration (release 3B)

- Fixed spots for statues, banners, torches, paths and a trophy stand.
- $5,000 to $75,000 an item. Visitors can see them.
- They never block movement, arrows or the camera, and raids can't damage them.
- Repeated items are drawn together in one go, with at most 12 per base.

## 7. Seasons (after release 5A)

- A new look about every 6 weeks: frost, harvest, pirates and so on.
- Each has one special mutant colour, three decorations, one kill effect and one event in the theme.
- All bought with cash or earned by playing. **They stay available after the season**, so nobody has to fear missing out.
- Load a season's items only when it is active or owned.

## Tracking

- Share of players in the room who take part in each event.
- How many players leave in the 2 minutes after an event. If many do, put the next event's name in the closing message.
- Weekly quest sets finished, pages finished, and cash spent on looks.

If fewer than 30% take part in an event, change or remove it.

## Done when

- [ ] Events run in rooms and solo, and the next one is the same for everyone in a room.
- [ ] Hammer Time always gives back the right weapons, also after death, rejoining or leaving.
- [ ] No Siege Hour rock lands in a base.
- [ ] Turning an event off works without a release.
- [ ] Each event's first use causes no freeze.
- [ ] Movement feels the same during every event.
