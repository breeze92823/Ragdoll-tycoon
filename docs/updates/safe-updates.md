# Safe updates: only add, never break

Applies to every release. If another spec disagrees with this file, this file wins.

**The promise:** a player who ignores everything new can still play exactly the game they had before, with everything they had before.

## 1. What stays locked

Don't change these in any update:

- Movement, camera, controls, touch buttons and the character's look.
- Stats of the Longsword, Katana and all existing clones and mutations.
- Live prices, cash per kill, streaks, and the pay of existing goals, chests and quests.
- The first ten goals and how they repeat.
- The guided first steps.
- Names and meanings of existing save fields.
- The order of existing weapons, clones and base levels in their lists. New ones go after the last one, because the network uses their position.

A bug fix to something locked is allowed, but in its own release, never mixed with new features. The one exception is the ragdoll settling fix, already committed with 0A: it changes only how thrown bodies come to rest.

## 2. How to add

1. **New files first.** Each feature gets its own rules file and its own drawing file. Existing files only get a short call to it.
2. **Every feature has a switch on the server.** Off means the game behaves as if the feature didn't exist. The server already has two live settings, for cash and Brawlers; follow the same pattern.
3. **Switched off never means lost.** Hide the feature, but keep what players own in their save. Give equipped weapons a stand-in: the Longsword or Katana they own.
4. **A new feature that fails must not stop the game.** Its menu or effect is skipped and the error is reported.
5. **One theme per release,** so a problem has one likely cause.
6. **Events are optional.** They never change a player's weapon, clones or fights unless that player joins in.

Needed switches: weapon trial, mastery, offline cash, events (one each), ranged weapons, orders, horn, siege weapons, elite clones, barrels, bot raids, player raids, rebirth and the King.

Army size and castle levels can't simply be switched off for players who own them. They need the phone test **before** release instead.

## 3. Saves

Today, an older build reading a newer save drops clones it doesn't know, lowers a base level it doesn't know, and then **saves that loss**. New things therefore go in new fields that an old build never touches.

| New thing | Store it like this | Not like this |
|---|---|---|
| Weapons | New field: owned weapons and slots. The old weapon field always holds a Longsword or Katana | A new name in the old field |
| Archer, its training, and its place in a machine | New field for clones added by updates | Inside the old clone, training and machine lists |
| Keep, Castle, Citadel | New field: castle level and sections. The old base level stays 3 (Fortress) | Base level 4, 5 or 6 |
| Machine 4 and Elite setting | New field | A longer old machine list |
| New goals | Their own list and progress, shown in turn with the old goals | At the end of the old list |

- Every new field is optional. Missing or damaged means "not owned yet", never an error.
- An old build then shows a Castle as a Fortress for a while, but loses nothing.
- Cash spent is safe as well: what it bought is still there after the update returns.
- **Rebirth** is the one exception, since it resets old fields on purpose. It has its own save copy.
- Back up the database before every release.

**Why goals get their own list:** the old list repeats after goal ten, and its length decides which goal comes next. A longer list would swap the current goal of every player who has finished it once.

## 4. Old browser tabs

A player may have yesterday's page open when the server updates. Nothing checks this today, and a changed network format would be read wrongly.

- Add a version number to joining a room, in release 0B, before any phase changes the format.
- If the versions don't match, the player sees "New update! Reloading..." and their progress is saved first.
- Reload at most once by itself; after that, show a button, so it can't loop.
- Pages from before 0B send no number and don't know this message. Test what they do when refused, and release 0B at a quiet hour.
- Before a server update, let running rooms save and close properly.

## 5. Existing things the plan must touch

These can't be avoided. Each one gets its own test and is watched after release.

| Release | Existing thing | Change | How to keep it safe |
|---|---|---|---|
| 0A | Ragdolls | A thrown body settles once its torso has been still for half a second | Looks only. Its test now uses the same throws every run; no limit was loosened |
| 0B | Joining a room | Version check | Old-tab test below |
| 0C | Respawn and bot heroes | Comeback help: more health, bots look elsewhere for 10 s | Switch; ends with the next hero kill |
| 0C, 1A | Saving | New fields | Old-save tests below |
| 1A | 10-kill goal | Checks if the katana is owned, not held | Same result for anyone with one weapon |
| 1B | Server attack check | 0.12 s to 0.08 s | Only for Dual Blades; others keep 0.12 s |
| 1B, 2A | Bots | Use new weapons | Switch; at Camp level bots never change |
| 1C | Brawlers | Up to 5 become Golden Brawlers during Golden Rush | Switch; same Golden Brawler as today |
| 1C | Knockback | Doubled inside the Big Bonk ring | Switch; only when both fighters are inside |
| 2C | Battlefield | Siege Hour rocks can hit anyone outside a base | Switch; 2.2 s warning, never in or near a base |
| 2A | Attack button | Notices hold and release | Blades still swing on press, with the same timing |
| 2B | Clone behaviour | Orders | "Follow" is today's code, unchanged |
| 3A, 3B, 5A | Fighter limit | 48, 53, 58, 68 | Phone test first; only grows with larger bases |
| 4A | Closed gates | Can break during a raid | Only at castles, only during a raid |
| 4A | Clone paths | Learn side openings | Old paths are used when no wall is broken |
| 5B | Map centre | The King takes one Brawler's place, and Brawlers fall to 8 | Switch; back to normal when he leaves |
| 5A | Clone training | Kept while a clone isn't owned | Same result for anyone who hasn't done a rebirth |

If a release needs to change something not in this table, add it here first and say why.

## 6. Checks before every release

- [ ] **All existing tests pass without being edited.** If one must change, that is a change to the old game: put it in the table above.
- [ ] **Same battle test:** with all new switches off, the same starting seed gives exactly the same kills, deaths and cash as the last release. Record these results before starting each phase.
- [ ] **Old saves:** keep one sample save for each stage and each past release: new player, Outpost, Fort, Fortress with everything, a guest, and one from before base levels. Each loads with the same cash, clones, training and goal.
- [ ] **There and back:** load a save in the new build, save, load in the previous build, save, then load in the new build again. Nothing is lost.
- [ ] **Damaged save:** wrong or missing new fields never stop a player from joining.
- [ ] **Switches:** turn each new feature off and on in a running room.
- [ ] **Old tab:** a page from the last release gets the update message.
- [ ] **Performance test** from the [overview](00-overview.md).
- [ ] **Shared rules** are the same in frontend and backend.

## 7. Releasing

1. Put it on the dev channel and play it for a day. Use a test server and test database, never the live one.
2. Back up the live database.
3. Release server and frontend together at a quiet hour, with the new switches **off**.
4. Check that the old game works: join, fight, buy, leave, return.
5. Turn the new switches on, one at a time.
6. Watch errors, crashes, failed saves and time played for 24 hours.

| If this happens | Do this |
|---|---|
| One new feature misbehaves | Turn its switch off. No release needed |
| The old game misbehaves | Go back to the last version. Saves are safe because of section 3 |
| Any player loses progress | Go back at once, restore from the backup, and find the cause before trying again |
