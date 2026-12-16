# Double Shift

Open **[Double Shift.html](./Double%20Shift.html)** in desktop Chrome. That single file contains the game, art, fonts, models, sounds, and credits. You can send it to a friend as is. It works offline and requires a mouse, keyboard, and WebGL 2. If a file viewer shows the source, save the file and open it in the browser.

## First shift

Choose **Training run** for a quiet rehearsal. You use the actual Runner, buy terminal, command view and Breaker. The practice harvester holds position. After you buy the Breaker you join eight allies on the approach to a damaged clock. Training has no enemies shooting back, time limit or grade. The next game starts with a fresh wallet. **Play match** skips training.

1. You are Day Shift. **Destroy the purple Night clock to win.** Their harvester funds their defenses. Wrecking it stops the delivery and pays you.
2. Start on Easy and deploy the free Runner. You start facing the purple harvester at the Engine pile. Hold right mouse or W to close the distance, then release when the cue says to stop. Keep the crosshair on the truck and hold left mouse. You can shoot through allies.
3. The opening haul is worth 210 to Night. Wreck it and your pay goes from 50 to 90. Turn toward the orange buy terminal at Day base and press E nearby. You can also shop after respawning.
4. If your team has 100 budget available, choose **Take command** and **Reinforce wave** to double the next wave from four to eight crawlers. Return to the buy screen and spend 60 of your personal pay to rent a Breaker.
5. Cover Day until the wave arrives. Follow the crawlers to Night’s clock. Get within 8 m and hold left mouse to drive the clock’s health to zero. You can also mark a friendly crawler or your truck with Q to send Rivet or Gasket as an escort.
6. After ten minutes both clocks lose five health per second. If they expire together, the shift with more scrap wins. If scrap also ties, Day gets the decision.

| Input | Action |
| --- | --- |
| WASD | Move and strafe |
| Hold right mouse button | Move forward in the direction you’re looking. Turn or fire while moving. |
| Mouse | Look and aim |
| Hold left button | Fire. The crosshair turns gold in range and flashes on hits. |
| Middle button or Q | Assign an escort. Mark the same wave or truck again to cancel. |
| E | Use the buy terminal or enter command at your clock. E also exits command. |
| Esc or P | Pause. Resume to capture the mouse again. |
| Enter | Deploy from the buy screen when no other button has focus |

When you take a hit, red hydraulic fluid splashes across the edges of the visor. The red arc points toward the latest attacker as you turn. The number above your health shows how much HP you lost in that burst. Sustained hits add streaks and keep the warning visible. The initial flash is disabled when your device requests reduced motion.

The buy terminal is the orange console to the right of the starting position. The clock door is behind you. Once deployed, the match continues during future shopping and commander visits. Only Pause freezes it.

## Economy and scoring

**My pay** covers rentals and permanent upgrades for this shift. The Runner is free. Spend 40 to rent a Sweeper, or 60 for a Breaker. Plating and Drive cost 50 each. Death ends the rental. A live switch costs the full new rental, preserves the health percentage, and gives no refund. A purchased upgrade follows you across units and lives.

**Team budget** pays for turrets at 150 each and one extra squad per wave at 100. There are two pads at each end. The bot commander takes over when you leave. A manually chosen route persists until a wreck. Changing the route during a trip affects the next departure. A wreck loses the load and the harvester returns empty after 15 seconds.

| Delivery | Team budget | Each field seat | Approximate round trip |
| --- | ---: | ---: | ---: |
| Safe | 55 | 10 | 31 seconds |
| Engine | 210 | 25 | 60 seconds |

A win starts at B, a loss at D. Gain a grade for 10 unit kills or at least 375 damage to the enemy clock. Gain another for five deliveries on a route you set or five kills by turrets you placed. The best grade and fastest win are stored locally per difficulty when browser storage is available. Moving the offline file or changing browser profiles can give you a separate record history.

## Implementation and tuning

The fixed-step [match simulation](src/game.js) is independent of [Three.js rendering](src/scene.js). The [brief](idea-board.design.md) supplied starting values. Testing exposed long midfield stalemates and overly quick ranged clock kills. The shipped build keeps 45-second waves, raises the pace and damage of minions, adjusts contact ranges, makes Runner shots deal 60% damage to buildings, and lets Breakers deal 64 per hit to structures. Runners deal triple damage to trucks. Night begins loading at the exposed Engine pile and Day waits 22 seconds before assigning a dedicated hunter. Turrets have 220 health and deal 24 damage per second. Humans wait five seconds to respawn and bots wait six. The additional second creates a short opening after winning a fight. Safe and Engine payouts are tuned for the actual round-trip times above.

The [regression suite](tests/game.test.js) includes a controlled assault with a starting Breaker. The test grants the 10 pay missing from the normal opening wallet. It runs the same pilot and defenders with and without reinforcements. In 12 fixed seeds the reinforced pilot dealt 448–576 damage directly to the clock before dying or reaching 25 seconds. Regular squads in the same test yielded 0–128 direct clock damage by that pilot. The [mission tests](tests/mission.test.js) also check the live opening in 12 Easy seeds, a practice playthrough, payout accounting and the audio sample bank. The full-match balance script uses normal starting pay and movement, targeting, and weapon cooldowns. Its results describe scripted players, not a prediction of human win rates.

## Development

Tested with Node 24, npm, desktop Chrome and Blender 5.1.2. Generated GLBs are included. Blender is needed only to rebuild them.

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

The browser tests use installed Chrome through Playwright with a fresh profile and networking disabled for the local file. The training test uses held mouse buttons, movement, the terminal, both purchases and the clock, then verifies that practice leaves the match records untouched. The longer test waits for an actual match to finish, checks the pay stub, rematches, and verifies the saved grade. Screenshots go to `/tmp/shift-*.png` unless you set `SHOTS=0`.

To regenerate the low-poly models from [Blender scripts](art/export.py), run this from the project root with Blender on your path.

```sh
blender --background --python-exit-code 1 --python art/export.py
npm run build
```

The [audio bank](src/sound.js) synthesizes machinery from filtered noise and inharmonic resonances when the player first interacts. Footfalls use the same stride timing as the camera. The title illustration was made with the built-in imagegen tool. See [art/title.md](art/title.md) for the prompt and [public/salvage.png](public/salvage.png) for the source image. The logo is an original [SVG](public/double-shift.svg). Three.js and Barlow license notices are included in the offline file and the web distribution.
