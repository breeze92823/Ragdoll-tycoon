# Phase 1: Blades

Shared rules, keys and base positions are in the [overview](00-overview.md). Prices are in [economy](economy.md).

**Goal:** give players a choice of fighting style and a reason to return.
**Safety:** follow [safe updates](safe-updates.md). Existing play and progress must not change.
**Needs first:** Phase 0 released.
**Network format changes:** yes. Release frontend and backend together.

**Release in three steps**
- **1A:** Weapon Rack, two slots, Greatsword, training dummy and daily trial.
- **1B:** War Hammer, Dual Blades, Odachi and mastery.
- **1C:** offline earnings, and the [event clock with optional events, weekly quests and collection book](live-events.md).

## What the player gets

A Weapon Rack appears in the base. They buy blades, carry two, and swap in the middle of a fight. Using a weapon unlocks new looks for it. When they return after a break, their base has earned a little cash.

## 1. Weapon Rack

- Stands at (11.2, 2.4), facing the middle of the base. It is solid, about 1.1 m in radius.
- Appears once the guided first steps are finished, so it doesn't distract new players.
- Standing within 2.8 m shows the prompt "Weapons". Press E or the touch button to open it.
- The rack shows the player's owned weapons, so visitors can see them.

**Menu, same style as the Team menu**
- One card per weapon: picture, name, short role, and bars for damage, speed and reach.
- Card states: Equipped, Owned, Buy with price, or Locked with the base level needed.
- Two slots at the top. Tap a slot, then an owned weapon.
- The same weapon can't fill both slots. Slot 2 may be empty.
- A refused purchase shows the reason, such as "You need $3,200 more".

## 2. Weapons

| Weapon | Unlock | Price | Damage | Speed | Reach | Knockback | Swing width |
|---|---|---|---|---|---|---|---|
| Longsword (today) | Start | Free | 11 | 1.00 | 2.25 | 1.0 | 1.0 |
| Katana (today) | 10-kill goal | Free | 14 | 1.16 | 2.45 | 1.0 | 1.0 |
| Greatsword | Outpost | $6,000 | 22 | 0.72 | 2.60 | 1.6 | 1.0 |
| War Hammer | Fort | $12,000 | 26 | 0.60 | 2.15 | 2.2 | 0.85 |
| Dual Blades | Fort | $16,000 | 9.5 | 1.75 | 2.00 | 0.6 | 0.9 |
| Odachi | Fortress | $32,000 | 16 | 0.92 | 3.00 | 1.1 | 1.15 |

**Balance idea:** the katana is already about 48% stronger than the longsword (damage x speed). The new blades stay close to the katana, so players buy a style, not a stronger number.

| Weapon | Damage x speed | Compared with katana | Best at |
|---|---|---|---|
| Katana | 16.2 | 100% | Everything |
| Greatsword | 15.8 | 98% | Clearing space, big ragdoll hits |
| War Hammer | 15.6 | 96% | Launching enemies, breaking props and, later, buildings |
| Dual Blades | 16.6 | 102% | Duels and finishing |
| Odachi | 14.7 | 91% | Hitting groups safely |

- All weapons use the existing three-hit chain. Knockback and swing width are new weapon values.
- Dual Blades need a second blade in the left hand and alternate hands. If the left arm is disabled, only the right blade shows.
- Each weapon needs its own model, trail colour, swing sound and Weapon Rack picture.
- Bots use the new weapons too: from Outpost level, each bot hero picks a random weapon its level allows.

**War Hammer feel:** a slow wind-up, a deep thud, a ground ring and a short camera shake that respects the "reduced shake" setting. The third hit throws light enemies over a fence.

### Daily weapon trial (1A)

- Once a day, the player picks any weapon they don't own, whatever their base level, and uses it for 3 minutes.
- The time runs only outside the base. The weapon goes into slot 2 and the old one returns afterwards.
- Trial kills count for everything except mastery.
- At the end: "Greatsword: $6,000" with a button that pins it to the next unlock bar.
- Until 1B adds more weapons, players who already own all of them don't see the trial.

### Training dummy (1A)

- A straw ragdoll at (-7, 7.5) that wobbles, shows damage numbers and springs back up.
- It pays nothing and counts for nothing. It is for trying weapons, including a trial, whose time doesn't run in the base.

## 3. Carrying and swapping

- Keys 1 and 2 choose a slot. On touch, one swap button sits near the attack button.
- Swapping takes 0.35 s and restarts the attack chain. It is not possible while attacking, reviving, stunned or downed.
- The bottom HUD shows both slots with the active one highlighted.
- Both weapons and the active slot survive death and rejoining.

## 4. Weapon mastery (1B)

Hero kills with a weapon raise its mastery. **Looks only, never damage.**

| Tier | Kills | Unlock |
|---|---|---|
| Bronze | 50 | New trail colour |
| Silver | 200 | New blade colour |
| Gold | 600 | Gold blade, sparkle trail, star on the kill feed |

- Clone kills don't count. The weapon that dealt the final blow gets the kill.
- If an enemy bleeds out, the kill goes to the weapon that downed it.
- Players choose any unlocked look in the Weapon Rack.
- Reaching a tier shows an announcement for the player only.

## 5. Offline earnings (1C)

| Base level | Per hour away | Maximum (8 hours) |
|---|---|---|
| Camp | $0 | $0 |
| Outpost | $300 | $2,400 |
| Fort | $600 | $4,800 |
| Fortress | $900 | $7,200 |

- Starts after 30 minutes away and stops at 8 hours.
- Paid automatically on joining: "Your clones earned $4,800 while you were away".
- Worth about one to two and a half minutes of play, so playing always pays far better.
- After 3 or more days away, the player also gets the "Welcome back" bonus: double kill cash for the first 10 minutes of fighting, at most once every 7 days.
- Uses the server's clock and the last saved time. The new time is stored at once, so it can't be paid twice.
- Rooms only, for players with a save. Reconnecting after a dropped connection doesn't count as being away.

## 6. "Coming soon" sign (1C)

A small covered crate beside the rack reads "Archery: coming soon". It isn't clickable and shows no date.

## Rules that must change

- **Goal reward:** the 10-kill goal gives the katana if the player isn't *holding* one. It must check whether they *own* one. Otherwise, holding another weapon counts as not having the katana.
- **New weapon from a goal:** add it to the owned list and put it in the active slot. Move the old weapon to slot 2 if that is empty.
- **Attack rate check:** the server ignores attacks less than 0.12 s apart. Dual Blades can attack about every 0.13 s, so normal network delay would drop hits. Lower the check to about 0.08 s for Dual Blades only.

## Save data

| New field | Holds | For an old save |
|---|---|---|
| Owned weapons | List of names | Longsword plus the saved weapon; also the katana if the first goal is done |
| Loadout | Slot 1, slot 2, active slot | Saved weapon in slot 1 |
| Mastery kills | Number per weapon | 0 |
| Chosen look | One per weapon | Default |
| Trial | Day last used | Never |
| Welcome back | Day last given | Never |

Always keep writing the old single weapon field, with a Longsword or Katana the player owns, so going back to an older build is safe. "Restart game" clears owned weapons and mastery.

## Areas of the game affected

| Area | Change |
|---|---|
| Config | Weapon rows, prices, mastery tiers, offline rates |
| Base rules | Buy and equip checks, save and load, rack collision, next thing to save for |
| Fight rules | Knockback, swing width, swap state, which weapon gets the kill |
| Solo and room directors | Goal reward, mastery, offline pay |
| Network and server room | New weapon numbers, second blade, buy, equip and swap requests |
| Drawing | Five new weapon meshes counting the second Dual Blade, rack, training dummy, trails, pictures |
| Interface | Rack menu, two weapon slots, touch swap button |
| Tracking | Purchases, kills per weapon, offline pay |

## Tracking

- Cash spent on each weapon.
- Kills per weapon, sent in the existing two-minute totals to stay within the daily event limit.
- Mastery tiers reached and offline cash paid.

**Balance check:** look only at players who own at least three weapons. If one gets more than 40% of their kills, adjust it.

## Build order

1. Owned weapons, loadout and old-save loading.
2. Weapon values and swapping, tested with simple shapes.
3. Rack menu, purchases, trial and training dummy.
4. Greatsword model, trail and sounds; phone tests. **Release 1A.**
5. War Hammer, Dual Blades with the second-hand blade, and Odachi.
6. Mastery.
7. Balance tests, then phone tests. **Release 1B.**
8. Offline earnings, weekly quests, collection book and the sign.
9. Event clock and the four optional events; phone tests. **Release 1C.**

## Done when

- [ ] An old save with a katana loads with longsword and katana owned, and no lost cash.
- [ ] A player at Outpost can buy only the Greatsword; the others show the level they need.
- [ ] Buying with too little cash changes nothing and says why.
- [ ] Swapping works with keys and touch, and can't cancel an attack.
- [ ] Other players in the room see the correct weapon, including both Dual Blades.
- [ ] Finishing the 10-kill goal with another weapon equipped still gives the katana.
- [ ] Every Dual Blades hit registers with 150 ms of network delay.
- [ ] A trial ends with the old weapon back, also after death, leaving or rejoining, and works once a day.
- [ ] The training dummy never pays cash or counts for a goal.
- [ ] Mastery changes no damage number.
- [ ] Joining twice in a row pays offline cash once.
- [ ] No freeze when a weapon is drawn for the first time.
- [ ] Existing simulated battles still pass, with time to each base level within 10% of before.

## Not in this phase

Bows, weapon damage upgrades, weapon trading, or different weapons for clones.
