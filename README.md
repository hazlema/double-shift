# Double Shift

Open **[Double Shift.html](./Double%20Shift.html)** in desktop Chrome. That single file contains the game, art, fonts, models, music, sounds and credits. You can send it to a friend as is. It works offline and requires a mouse, keyboard and WebGL 2. If a file viewer shows the source, save the file and open it in the browser.

## The map

The Drydock is a wrecked starship snapped in two, 240 × 114 m, with a drop into open space between the halves. Each shift has a walled base with a clock tower you can see from anywhere.

| Route | Height | What it's for |
| --- | --- | --- |
| Main lane | 0 | The straight way to the clocks. Crawler waves march down it and cross the Midspan bridge. |
| Engine pit, north | −6 m | The rich scrap pile, truck traffic and close cover. Exposed to anyone on the lane above. |
| Yard, south | 0 | A container maze with a second bridge. |
| High Line, south | +8 m | Catwalks over the yard, the Crane platform, and a nest at 15 m. |
| Underpass | −6 m | A narrow walkway under the bridges from the pit to the yard. The Overcharge sits here. |

Round pads throw you up to the next level. A belt along the lane outside each gate carries you toward the middle. Falling into the gap costs you the body you were in.

## First shift

Choose **Training run** for a quiet rehearsal of the whole loop: stop a truck, take a relay, order a bigger wave, buy a Breaker and break a damaged clock. Nothing shoots back, and it doesn't count toward your records. **Play match** skips it.

1. You are Day Shift. **Destroy the purple Night clock, or be first to turn in 3,000 scrap.** You have four bot crewmates and so does Night.
2. Yellow arrows on the floor lead to your current goal. The first is Night's harvester at the Engine pile. Runners do triple damage to it. Wrecking it denies Night 210 and pays you 40.
3. **Take relays.** Stand in the ring at Engine, Midspan or Crane until it turns orange. Each one you hold turns in 2 scrap a second.
4. **Drop the shield.** A shielded clock takes no damage, and its tower shoots anyone who comes within 16 m from any side. Each shot in a row on the same machine hits harder. While you hold more relays than Night, their shield and tower are both off. Shields always hold for the first 90 seconds. The same rules protect your clock.
5. A relay you hold is also a shop and a place to step out after a wreck. Once you have 60 pay, rent a Breaker there.
6. Go to the clock door in your base and choose **Take command** to spend team budget. **Reinforce wave** doubles the next wave from four crawlers to eight. Pads take turrets.
7. Follow the wave through the purple gate. A Breaker hits from 9 m and does double damage to buildings.
8. After ten minutes both shields go down and both clocks lose five health per second. If they expire together, the shift with more scrap wins. If scrap also ties, Day gets the decision.

| Input | Action |
| --- | --- |
| WASD | Move and strafe |
| Hold right mouse button | Move forward in the direction you’re looking |
| Mouse | Look and aim |
| Hold left button | Fire. The crosshair turns gold in range and flashes on hits. |
| Space | Jump |
| Shift, or double-tap a direction | Dash. Works in the air. |
| E | Use the terminal, a relay you hold, or the clock door. E also exits command. |
| Middle button or Q | Send a crewmate to escort a wave or truck. Mark it again to cancel. |
| Tab | Scoreboard |
| Esc or P | Pause. Mouse speed, field of view and music volume are here. |
| Enter | Deploy from the buy screen when no other button has focus |

A Sweeper blast at your own feet launches you without hurting. The match keeps running while you shop or command. Only Pause freezes it.

## Pickups

| Pickup | Effect | Returns after |
| --- | --- | ---: |
| Repair kit | +75 health | 25 s |
| Scrap cache | +25 pay | 40 s |
| Overcharge | Double damage for 18 s | 75 s. First one at 0:30. |

## Economy and scoring

**Scrap** is the score. The first shift to 3,000 wins, even if both clocks are standing. Destroying a clock still wins at any score. The bars under the clocks show both totals, and a call goes out at 75%.

| Source | Scrap |
| --- | ---: |
| Each relay you hold | 2 per second |
| Safe or Engine delivery | 60 or 210 |
| Rival crew wrecked by your crew | 15 |
| Harvester wrecked by your crew | 50 |

Kills by towers, turrets and crawlers don't count.

**My pay** covers rentals and upgrades. The Runner is free, a Sweeper costs 40 and a Breaker 60. Plating and Drive cost 50 each and last the match. A wreck ends the rental. Switching while alive costs the full rental, keeps your health percentage and gives no refund. Standing in the ring when a relay turns pays 10.

**Team budget** pays for turrets at 150 each and one extra squad per wave at 100. Each base has four pads. The two on the ramparts start with turrets, except Night's on Easy. The bot commander takes over when you leave. A route you choose persists until a wreck. A wreck loses the load and the truck returns empty after 15 seconds.

| Delivery | Team budget | Each crew member | Round trip |
| --- | ---: | ---: | ---: |
| Safe | 60 | 10 | 31 seconds |
| Engine | 210 | 25 | 59 seconds |

A win starts at B, a loss at D. Gain a grade for 10 unit kills or 500 damage to the enemy clock. Gain another for five deliveries on a route you set, five kills by turrets you placed, or five relays taken. The best grade and fastest win are stored per difficulty when browser storage is available. Moving the offline file or changing browser profiles can start a separate history.

## Implementation and tuning

The fixed-step [match simulation](src/game.js) is independent of [Three.js rendering](src/scene.js) and runs headless in Node.

- [map.js](src/map.js) is the level as plain data: boxes, ramps, pads, belts, relays and pickups. The same list drives collision, sight lines, bot navigation, the minimap and the visible geometry, so what you see is what you hit.
- [nav.js](src/nav.js) builds the bots' route graph from that list, including jumps, drops and launch pads. It also lays the floor arrows.
- [world.js](src/world.js) dresses the same boxes with textures, baked shade and lamp light, signs and rails.
- [radar.js](src/radar.js) paints the minimap.

The [design note](docs/superpowers/specs/2026-12-22-drydock-arena-design.md) covers why the map looks the way it does. The original [brief](idea-board.design.md) described a smaller deck with three a side and no healing.

`npm run balance` plays full matches with a scripted player that uses normal pay, movement, sight lines and cooldowns. In the last run of 48 matches each, it won 47 on Easy, 47 on Normal and 35 on Hard. Rushing the clock from the side with a Breaker won 37, 17 and 3. Standing still won 5, 1 and 0. These describe a script and don't predict how people will do. Set `LEVEL=1` and `N=16` to pick a difficulty and match count, and name the styles to play, as in `npm run balance push rush`.

## Development

Tested with Node 24, npm, desktop Chrome and Blender 5.1.2. Generated models, textures and audio are included.

```sh
npm ci
npm run dev
npm test
npm run balance
npm run build
npm run smoke
npm run smoke -- --damage
npm run smoke -- --training
npm run smoke -- --complete
```

The production build creates a web distribution in `dist/` and rebuilds the offline HTML in the project root. Run `npm run itch` with `zip` and `unzip` installed to build and verify `release/double-shift-web.zip`. This is the playable HTML5 upload for itch.io.

The browser tests use installed Chrome through Playwright with a fresh profile and networking disabled for the local file. They steer by the on-screen markers, as a player would. `--complete` waits for a real match on Hard to finish, checks the pay stub, rematches and verifies the saved grade. It can take ten minutes. Screenshots go to `/tmp/shift-*.png` unless you set `SHOTS=0`.

They use software rendering by default, which works but is slow. To use the graphics card on Linux with Vulkan:

```sh
CHROME_ARGS="--use-angle=vulkan --enable-features=Vulkan --ignore-gpu-blocklist" npm run smoke
```

To regenerate the low-poly models from the [Blender scripts](art/export.py), run this from the project root with Blender on your path. Add names after `--` to rebuild only those.

```sh
blender --background --python-exit-code 1 --python art/export.py
npm run build
```

[art/openart.md](art/openart.md) lists the generated textures, sky, posters, music, announcer and effects with their prompts. [textures.py](art/textures.py) and [audio.py](art/audio.py) turn those originals into the files in `public/`. Machinery and footsteps are still [synthesized](src/sound.js) in the browser. See [art/title.md](art/title.md) for the title art. The logo is an original [SVG](public/double-shift.svg). Three.js and Barlow license notices are included in the offline file and the web distribution.
