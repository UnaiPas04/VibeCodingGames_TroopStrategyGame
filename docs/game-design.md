# Troop Strategy

<!-- Prototype brief. Rules under test: trial-rules.md. -->

## Pitch

A board game on a 6 x 6 grid where **buildings are the center**: place a castle or port, spread roads, build and promote settlements to collect resources from the cells around them. Troops help your buildings or harm the rivals': they block rival production and topple rival buildings.

## Question this prototype answers

Do buildings first, with troops that only block and topple ([trial-rules.md](trial-rules.md)), give interesting choices every turn, an economy that does not pile up cards, and games that end?

## Core verb

Build: roads, then settlements, then promotions. Troops protect them and attack the rivals'.

## Controls

| Action | Mouse | Keyboard |
| ------ | ----- | -------- |
| Pick the board size (4 x 4, 5 x 5 or 6 x 6; remembered) | Main menu toggles, before the player count | Tab, Enter |
| Place your start building (setup) | Click a free intersection: inside it is a castle, on the coast a port (not touching a cell of another start building) | – |
| Build a road | Click a dashed mark in the middle of a cell side: "Build a road" with its price (a click outside cancels). Marks over rival roads take them over | Enter |
| Build a settlement | Click a circle on an intersection next to your road: "Build a settlement" with its price | Enter |
| Promote (castle, cannon or port), trade at a port, move a settlement | Click the ring around your building, then pick in the popup (moving: then click the destination) | Tab, Enter |
| Recruit 1 troop | White rings show where, and how many troops you can buy in each cell. Click the cell: "Recruit 1 troop"; the menu stays open, one click per troop | Tab, Enter |
| Move troops | Click one of your cells: "Move troops" (1 grain per 2 troop × cell, rounded up). Change the number with − + or the mouse wheel, click a highlighted cell (next to one of your buildings); a box shows the price: Accept, or click the same cell again | Accept: Enter |
| Troop attack | Click one of your cells: "Attack", then a red cell (a neighbor: your troops already there help; or the same cell: all your troops fight the rivals inside). The form shows the odds and the price | Fight: Enter |
| Building attack | Click the ring around a rival building (next to one of your buildings, or with your troops around it): the form shows both totals and the odds | Fight: Enter |
| Roll the dice | Click the dice under the board (they pulse when it is time to roll); they roll for 1.5 s | Tab, Enter |
| Bank trade (4 cards of one resource → 1 gold) | Hover one of your cards (under the board): click its [●] 4:1 [●] button | Tab, Enter |
| End turn | Panel button | Tab, Enter |
| Free play (test mode: every action is free, for everyone) | Panel checkbox "Free play (test)" | Tab, Space |
| Cancel, or pause | – | Escape |

Your cards and the dice are under the board, the bank above it. After a roll the rolled numbers pulse and keep a white ring; the cards you get fly from each cell to your hand (a rival's, to their name in the players list), and a bank trade sends your cards to the bank and the gold back. Hovering a road mark or a circle shows the building in faded color and its price. Clicking a cell opens its menu, always the same: recruit, move troops, attack (what applies); the panel shows its details. Prices are rows of colored circles, one per card. Hovering anything with a white ring or a dashed mark (road slots, building circles and rings, recruit rings, lit move and attack cells) shows what a click there does, with its price.

## Core loop

Roll the dice (production) → build, recruit, move, attack → end turn → next player. A player with no buildings is out.

## Win and lose conditions

The last player with buildings standing wins ([B10](trial-rules.md#b10-elimination-and-victory)).

## Players

2 to 4, hot seat (same screen, taking turns). No bots in the game (bots exist only in the simulator, `tools/sim/`).

## Signals

- **Keep if:** players hesitate between several builds most turns, and cards do not pile up.
- **Kill or retune if:** the board fills up early and turns become empty, or one opening always wins.
- **Timebox:** a few playtests per rule change.

## Next

- **Resource icons:** prices are shown as colored circles, one per card (2 grain = 2 olive circles). Replace them with icons for wood, stone, grain, iron and gold (menus, hints, bank trade, cards).

## Cut list

Cards (2, 7, 12 are rerolled), troop upkeep, bots in the game, online play, art, animations, saves.

## Tuning

Everything is in `source/src/config.js`:

| Value | What it changes |
| ----- | --------------- |
| `COSTS` | Cost of every action. |
| `PRODUCTION` | Cards each building type collects. |
| `TROOPS` | Troops per cell (4 also block it), troops per recruit, fight value per troop, troops lost around an attacked building. |
| `MOVE` | Grain per troop and cell, farthest destination. |
| `BUILDING_STATS` | Attack and defense of each building type. |
| `BOARD.sizes`, `defaultSize`, `layouts` | Board sizes in the menu; per size, gold cells (and how many are picked at random) and whether each quadrant is balanced on its own. |
| `BOARD.numbers`, `extraNumbers` | Numbers of each region (whole board, or each 6 x 6 quadrant). |
| `AUTO_ROLL` | Roll the dice automatically at the start of each turn (off: click the dice). |
| `DICE`, `FX` | Dice roll time, rolled number pulse, flying card tokens. |
| `STAGE` | Design size of the page (height 900; width from the window ratio, 1600 at 16:9): the whole page scales to fit, so the same ratio always looks the same. |
| `PORT_TRADE` | Port goods paid for 1 gold. |
| `BANK_TRADE` | Cards of one resource paid for 1 gold, without a port. |
| `BOARD.rerollSums` | Dice sums rolled again. |

Debug: `?debug` shows the overlay; `?seed=N` repeats a board; `?scene=play&players=3&size=5` skips the menu. `window.__game.play` has `act(action)`, `roll()`, `endTurn()`, `click({point} | {edge} | {cell})`, `choose(index)`, `press(action)`, `setCount(n)` and `state()`.

Simulation: `npm run simulate -- 20 balanced warlord 150 6 notrades` (games, two bot styles, turns, board size; `notrades` bans port and bank trades) prints results, game length, income, spending, leftover cards, what was built, how much of the board troops fill and how many cells are blocked.

## Log

| Date | Change or playtest | Result (keep / kill / retune) |
| ---- | ------------------ | ----------------------------- |
| 2026-11-25 | Troop version (see the `trial-rules-grid` branch): bot simulations show huge card surpluses and games that never end. | Kill troops as the center. |
| 2026-11-26 | Buildings first: start castle or port, roads, settlements next to roads, production per building (1 / 2 / 2), numbered gold cells; no troops. Bots: ~30–40 cards in hand at turn 25, but the board is nearly full by turn 50 and then cards pile up (~600–900 by turn 100); grain and iron barely used. | Keep: more balanced and fun than the troop version. |
| 2026-11-26 | New costs: road 2 wood, settlement 2 wood + 1 stone, castle 5 stone, port 3 stone + 2 wood (wood for the early expansion, stone for the late promotions). | Pending playtest. |
| 2026-11-27 | Troops back, buildings first: 8 troops block a cell for the rivals; recruit 4 for 1 grain next to castles; moves only to cells touching your roads; troop attack (2 iron) and building attack (3 iron + 2 gold, topples); the last player with buildings wins. Castle 4 stone + 1 wood. Bots (10 games, balanced vs warlord, 150 turns): 3 games end (62–70 turns); troops fill 56% of the board by turn 50 and 75% by turn 100; grain then piles up (100–240 in hand). | Pending playtest. |
| 2026-11-27 | Troops move to cells next to your buildings; your troops inside the attacked cell join the fight (and fall if you lose); attack from inside with all troops; recruit 4 for 2 grain; building attack 2 iron. Bots (16 games each): 10/16 end, median 45–54 turns, but some end at turn 5 (start buildings side by side). Next rework decided (troops at half scale, attack/defense per building, cannon, building attack rework): see trial-rules.md. | Pending playtest. |
| 2026-11-28 | Rework: troops at half scale (4 per cell, worth 2 in fights, 4 block a cell); attack and defense per building; cannon (3 stone + 2 iron, attack 4); start castle inside only, not next to another one; building attack (2 iron + 1 gold) by click on the rival building: neighbors and troops around it count, a win destroys it, the loser loses 2 troops per cell around it. Bots (16 games, 150 turns): balanced vs balanced 14/16 end, median 64 turns (18–105); balanced vs warlord 10/16 end, median 57 (30–89); no more turn-5 eliminations. | Pending playtest. |
| 2026-11-28 | You can build over a connected rival road (2 wood) and take it, so rival roads never wall you in. Free play checkbox in the panel (every action free) to test mechanics. | Pending playtest. |
| 2026-11-28 | Rival buildings block the way: your road can reach a rival building but not go on past it. Bots (64 games, 150 turns): with this block, building over rival roads lets more games end (balanced vs balanced 55 → 60 of 64, balanced vs warlord 50 → 57); without the block it made no difference. Bots never trade at ports (they value gold like any card). | Pending playtest. |
| 2026-11-28 | Bot fix: the "games that never end" (6–11%) were a bot bug, not a rule problem. The leader (20+ castles, 1000+ cards of each kind) kept the loser's last settlements surrounded instead of destroying them, because the surrounding scored more than the building. Each standing building now has its own value. Bots (64 games, 500 turns, current rules): **every game ends**; balanced vs balanced median 52 (12–120), balanced vs warlord 57 (12–134), expander vs warlord 55 (12–140); 78–84% end by turn 70. A few games still end at turn 12. | Keep the bot fix. |
| 2026-11-28 | Short games (by turn 20, ~6%): the loser barely acts. Starting with stone decides a lot (when only one player has it, they win 24 of 26), and gold helps (65–73%: building attacks need gold); the odds of the numbers do not matter. Start castles now share no cell (no diagonal). Bots (64 games, 500 turns): every game ends; the turn-12 game is gone (shortest now 16); medians 52 / 59 / 56; 78–83% end by turn 70. | Keep; start with a castle (not 2 settlements). |
| 2026-11-28 | Troops worth 1 in fights instead of 2 (`TROOPS.fightValue`). With 2, troops decided almost every fight (up to 32 in a building attack against at most 16 from buildings) and 2 troops for 2 grain matched a cannon; with 1, a troop weighs like a settlement and where you place cannons and castles matters. The die weighs more (±5 = 5 troops), but the popup shows the win chance before every attack, so the risk is the player's choice. Bots (64 games per matchup, 150 turns), value 2 → 1: games ended 64 → 61–63 of 64, medians about the same (52–59 → 56–57), ended by turn 70 50–53 → 44–49; building attacks won 69–74% → 61–62%, with 14–19 attempts per game instead of 12–14; more recruits (40 → 49–56 per game) and a few more promotions (19–20 → 22–25). | Retune: pending playtest. |
| 2026-11-28 | Board size in the main menu: 4 x 4 (1 gold cell, one of the 4 center cells at random), 5 x 5 (gold at (2,2) and (4,4) counting from 1), 6 x 6 (unchanged, default). On small boards, when no spaced start place is left, the start castle can go on any free inner intersection. Bots (16 games, balanced vs balanced, 300 turns): 4 x 4 15/16 end, median 67 (22–293); 5 x 5 16/16, median 57 (24–83); 6 x 6 14/16, median 67 (18–136). | Pending playtest. |
| 2026-11-28 | 4 x 4 balanced by quadrants: every 2 x 2 quadrant has wood and stone (no resource twice) and one number of each odds (6/8, 5/9, 4/10, 3/11), so every corner start can expand. | Pending playtest. |
| 2026-11-28 | The first building can also be a port on the coast (any board size), for when the inside has no good place left. Start buildings share no cell. | Pending playtest. |
| 2026-11-28 | 4 x 4: no start building in the center (only the start building; later it can be built on). | Pending playtest. |
| 2026-11-28 | Bank trade 4:1 (4 cards of one resource → 1 gold) in the side panel; the "1 gold → 1 card" buttons are gone (gold pays missing cards by itself); the long help text above the players list is gone (a better way to show it is pending). Bots do not use the bank trade yet. | Pending playtest. |
| 2026-11-28 | UI: cards and dice under the board, bank above it. Click the dice to roll (they pulse at the start of the turn, then show random faces for 1.5 s); the rolled numbers pulse for 2 s and keep a white ring (gold cells no longer have one). The cards you get fly from the cells to your hand (blocked cells pay nothing, so nothing flies). Bank trade from a button over each card (on hover); its cards fly to the bank and the gold back. Blocked cells no longer have a colored frame (it looked like a road). | Pending playtest. |
| 2026-11-29 | 5 x 5 with 4 gold cells, (1,1), (1,3), (3,1) and (3,3), instead of 2: one near each corner, so 3 or 4 players start with the same chances. | Pending playtest. |
| 2026-11-29 | The whole page (board, panel, bars, menus) is laid out at a design size (height 900, width from the window ratio: 1600 at 16:9, 1200 to 2100) and scaled as a whole: the same aspect ratio looks the same at any window size. | Pending playtest. |
| 2026-11-29 | Menus show prices as colored circles. Roads and settlements ask first ("Build a road" / "Build a settlement", a click outside cancels). Recruit 1 troop for 1 grain per click, with white rings where you can recruit (as many as you can buy); the cell menu is always the same (recruit, move troops, attack), and troops are never picked by themselves. | Pending playtest. |
| 2026-11-29 | Moving troops costs half (½ grain per troop and cell, rounded up). Hover hints with prices on everything with a white ring or a dashed mark. | Pending playtest. |
| 2026-11-29 | Building attack: a win only destroys the building (the defender keeps their troops); a loss costs the attacker 2 troops per cell around it, never a building. Rivals' cards fly to their name in the players list. | Pending playtest. |
| 2026-11-29 | Bots without trades (64 games): stone is the least used resource for every style (12–51% spent), then wood; iron is mostly used by aggressive bots (75–77%), grain and gold run out for them. Building attack now costs 2 iron + 1 stone (no gold). Bots may play up to 500 actions a turn (was 25). Event cards (planned) will shorten games. Bots after the change (32 games each, 300 turns, no trades): games that end 18 → 22 (balanced vs balanced), 27 → 29 (balanced vs warlord), 29 → 32 (expander vs warlord), medians 55 / 67 / 69 turns; stone used 63–81% by warlord (was 33–51%), 35–65% by the others (was 23–27%); warlord still runs out of grain and gold. | Keep; pending playtest. |
