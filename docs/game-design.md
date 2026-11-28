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
| Place your start castle (setup) | Click a free inner intersection (not next to another castle) | – |
| Build a road | Click a dashed mark in the middle of a cell side (one click; the pointer shows the cost). Marks over rival roads take them over | – |
| Build a settlement | Click a circle on an intersection next to your road (one click) | – |
| Promote (castle, cannon or port), trade at a port, move a settlement | Click the ring around your building, then pick in the popup (moving: then click the destination) | Tab, Enter |
| Recruit 2 troops | Click a cell next to your castle (one click) | – |
| Move troops | Click one of your cells (all its troops are picked: change the number with − + or the mouse wheel), then a highlighted cell (next to one of your buildings); a box shows the price: Accept, or click the same cell again | Accept: Enter |
| Troop attack | With troops selected, click a red neighboring cell (your troops already there help); or, in the menu of your selected cell, attack the rivals inside it with all your troops. The form shows the odds | Fight: Enter |
| Building attack | Click the ring around a rival building (next to one of your buildings, or with your troops around it): the form shows both totals and the odds | Fight: Enter |
| Exchange gold for a card | Panel buttons | Tab, Enter |
| End turn | Panel button | Tab, Enter |
| Free play (test mode: every action is free, for everyone) | Panel checkbox "Free play (test)" | Tab, Space |
| Cancel, or pause | – | Escape |

The dice are rolled automatically. Hovering a road mark or a circle shows the building in faded color and its cost. Clicking a cell shows its details.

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
| `BOARD.numbers`, `extraNumbers`, `goldCells` | Numbers per quadrant and gold cell places. |
| `AUTO_ROLL` | Roll the dice automatically at the start of each turn. |
| `PORT_TRADE` | Port goods paid for 1 gold. |
| `BOARD.rerollSums` | Dice sums rolled again. |

Debug: `?debug` shows the overlay; `?seed=N` repeats a board; `?scene=play&players=3` skips the menu. `window.__game.play` has `act(action)`, `roll()`, `endTurn()`, `click({point} | {edge} | {cell})`, `choose(index)`, `press(action)`, `setCount(n)` and `state()`.

Simulation: `npm run simulate -- 20 balanced warlord 150` (games, two bot styles, turns) prints results, game length, income, spending, leftover cards, what was built, how much of the board troops fill and how many cells are blocked.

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
