# Drydock: a big arena for Double Shift

_2026-12-22. "My calls" lists the decisions that are easiest to change later._

## What was asked

> Come up with some improvements. I would really like to have a much bigger map, like Unreal Tournament, see how you can make that happen. Might have to redesign things. You can use 5k of my OpenArt.

## What stands in the way today

The whole match is a flat 88 × 26 m strip. Positions are 2D, cover is a list of circles, bots walk in straight lines and there is one way to reach the enemy. Stretching the strip would only add walking. The feel of an Unreal Tournament map comes from height, several routes, fast travel, things worth fighting over in the middle, and tall landmarks at each end.

## Approaches

1. **Scale the strip.** Cheap, but it is the same fight with a longer walk. Rejected.
2. **Adopt a physics engine and author the level in Blender.** Most freedom, but the simulation has to stay deterministic and run headless in Node for the tests and the balance script. Rejected.
3. **Add height to the existing simulation, with the level as plain data.** Boxes and ramps drive collision, sight lines, bot navigation, the minimap and the visible geometry, so what you see is always what you hit. **Chosen.**

## The map

240 × 114 m, twelve times the old floor area, mirrored left to right. A shipwreck snapped in two, with a drop to open space between the halves.

| Route | Height | Character |
| --- | --- | --- |
| Main lane | 0 | Crawler waves, the clock gates, a bridge over the break. The direct way. |
| Engine pit (north) | −6 | Haul road, the rich scrap pile, close cover. Overlooked from the lane. |
| Yard and High Line (south) | 0 and +8 | Container maze below, catwalk and crane platform above. |
| Underpass | −6 | A narrow walkway under the bridge that links the pit to the yard. Holds the Overcharge. |

The clocks are twice their old size, so each base is visible from anywhere on the map.

## New rules

- **Relays.** Three capture points across the middle: Engine, Midspan and Crane. Stand in the ring to take one. You can deploy and shop at a relay you hold. They also control the clock shields. See [Shields and the quota](#shields-and-the-quota).
- **Five a side.** Three a side is empty at this size.
- **Movement.** Jump (Space), dash (Shift), jump pads, express belts from each base, and a long way down if you miss.
- **Pickups.** Repair kits, one Overcharge (double damage), scrap caches (pay).
- **Four turret pads** per base. The two on the ramparts start with turrets, except Night's on Easy.
- **Streak calls** and a kill feed.

The brief said there would be no healing and nothing more would be added. The bigger map is the reason for changing that: a 200 m walk back for a new body is not fun without repairs on the way.

## Shields and the quota

Added after the first feedback on the live build: the best tactic was to rent a Breaker and rush the clock from the side, and matches needed another way to end, based on kills or resources.

The first build only reduced damage to a clock by 60% while its shift was even or ahead on relays. That was not enough. A script that rents a Breaker, walks in through the side and ignores everything else won 12 of 12 matches on Easy (typically in 99 seconds), 11 of 12 on Normal and 9 of 12 on Hard. The feedback was right.

- **Shield.** A clock takes no damage unless the other shift holds more relays. Shields always hold for the first 90 seconds, so the opening is about the middle.
- **Tower.** While the shield is up, the clock shoots the nearest machine or crawler within 16 m, from any side. Shots in a row on the same target go 40, 70, 100 and so on. The rampart guns only covered the front.
- **Quota.** The first shift to 3,000 scrap wins. Relays earn 2 a second each, hauls 60 or 210, crew wrecks 15, harvester wrecks 50. Only kills made by crew count. In an earlier version every kill counted, and the towers and turrets won matches for a player who stood still.
- **Clocks** have 2,000 health, down from 2,400, and relays no longer drain them.
- **Bots** wait outside the guns with their Breakers until the shield drops, and send one more machine to the relays while their own is down.
- **Goals on screen** send everyone, Breakers included, to the relays until the Night shield is down.
- **Difficulty.** Your crew on Easy now plays at Easy level instead of Normal.

Wins for the same scripts out of 48 matches each, with the new rules:

| Script | Easy | Normal | Hard |
| --- | ---: | ---: | ---: |
| Side rush with a Breaker | 37 | 17 | 3 |
| Follow the goals on screen | 47 | 47 | 35 |
| Relays only, never touch the clock | 48 | 45 | 25 |
| Stand still | 5 | 1 | 0 |

All of these matches ended before overtime, typically after 4 to 8 minutes, by a mix of broken clocks and met quotas.

## Helping people find their way

Floor chevrons follow the real path to the current objective. A minimap shows both shifts, the relays and the trucks. The buy screen lets you pick where to deploy.

## Unchanged

Destroy the enemy clock to win. Two wallets, rentals, upgrades, waves, harvester routes, escorts, the commander view, grades and training all stay. So do the controls, including right mouse to walk.

## My calls

- The new map replaces the old one. The old game is in git at `c1935b2`.
- Map data lives in one module, so another map is a new data file.
- OpenArt is used for textures, sky, posters, title art, music and effects. Generated images are processed into tiling textures by a script in `art/`.

## Done when

- Playing the objectives wins more often than a lone side rush on the clock.
- The tests cover the map, navigation, relays, movement and a full match on every difficulty.
- An active scripted player usually beats Normal before overtime, and an idle one loses.
- Bots use all three routes and do not get stuck or walk off the edge.
- The browser smoke tests pass on the offline HTML file.
- It holds 60 fps on integrated graphics at 1440 × 900.
