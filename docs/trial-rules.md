# Trial Rules

Rules that are being **tested** in the sandbox. They sit between the brainstorm and the official rules:

1. [combat-ideas.md](combat-ideas.md): free ideas, nothing decided.
2. **trial-rules.md** (this file): rules chosen to be tested. They are programmed and played.
3. [game-rules.md](game-rules.md): official rules. A trial rule moves there once playtests confirm it works.

When a trial rule contradicts an official rule, **the trial rule wins** during testing.

All costs and numbers are **placeholders** to be tuned in playtests. Every one of them lives in `source/src/config.js`.

> **Buildings first.** This branch turns the game around: **buildings are the center of the game**, and troops only help your buildings or harm the rivals': they block rival production and, in the long run, topple rival buildings. Troops do not produce anything. The previous rules (troops by majority, towers) are kept in the `trial-rules-grid` branch.

## Game mode

- **Players:** 2 to 4, all on the same screen, taking turns (hot seat). No bots.
- **No cards:** a roll of **2, 7 or 12 is rerolled** until it gives another sum.
- **Victory:** a player with no buildings left is out. The **last player with buildings standing** wins (see [B10](#b10-elimination-and-victory)).

## Terms

- **Intersection:** a cell corner. Buildings stand on intersections.
  - **Inner:** touches 4 cells. **Coast:** on the board edge, touches 2 cells. **Corner:** a board corner, touches 1 cell.
  - **Neighboring intersections:** joined by a cell side (no diagonals).
- **Side:** a cell side, joining two neighboring intersections. Roads go on sides.
- **Quadrant:** one of the four 3 x 3 quarters of the board.
- **Neighboring cells:** two cells that share a side.
- **Blocked cell:** a cell with 4 troops of one player (see [B7](#b7-troops-and-blocking)).

## B0. Board

The board size is picked in the main menu: **4 x 4, 5 x 5 or 6 x 6** (default 6 x 6).

- **6 x 6:** each quadrant has **1 gold cell** in its center and 8 resource cells: **2 wood, 2 stone, 2 grain, 2 iron**.
  - **Every cell has a number**, gold cells too. Each quadrant gets the numbers **3, 4, 5, 6, 8, 9, 10, 11** once, plus **one extra number** among **4, 5, 9 and 10** (a different one in each quadrant). The 9 numbers are shuffled over the quadrant's 9 cells.
  - On the whole board, 4, 5, 9 and 10 appear 5 times; 3, 6, 8 and 11 appear 4 times.
- **5 x 5:** **4 gold cells**, at (1,1), (1,3), (3,1) and (3,3) counting from 0, around the center cell (2,2): one near each corner, and no intersection touches two of them. The numbers 3–11 (no 7) appear 3 times each, plus one extra among 4, 5, 9 and 10. The 21 resource cells get 5 of each resource, and one of them a sixth.
- **4 x 4:** **1 gold cell**, one of the 4 center cells at random. Balanced by **quadrants** (2 x 2), so every corner start (the 4 inner intersections that keep start castles apart) has the same chances:
  - every quadrant has **wood and stone**, and no resource twice: wood, stone, grain and iron (the gold quadrant: wood, stone, gold and grain or iron);
  - every quadrant gets **one number of each odds**: one of 6 and 8, one of 5 and 9, one of 4 and 10, one of 3 and 11. On the whole board, each number appears twice.
- Gold cells belong to nobody: they pay gold to the buildings around them, like any other cell.

## B1. Setup

- In player order, each player places **one free start building**, on any board size:
  - a **castle** on a free **inner** intersection (only castles recruit troops), or
  - a **port** on a free **coast** intersection (or a corner), for when the inside has no good place left.
- Start buildings cannot **share a cell**: not neighbors (one side apart), not diagonal. So nobody can recruit troops in a cell of a rival's start castle.
- **4 x 4:** no start building in the **center** (between the 4 center cells): it would share a cell with every other inner intersection. Later in the game the center can be built on as usual.
  - On small boards the spaced places inside can still run out (on 4 x 4 with 3 or 4 players). Then the castle can go on **any free inner intersection** (the same for a port on the coast).
- Then turn 1 starts with the first player.

## B2. Buildings

Each building has an **attack** and a **defense** value (used in fights, added to troops and dice) and a **production**:

| Building | Defense | Attack | Production | Where | Cost |
| --- | --- | --- | --- | --- | --- |
| Settlement | 1 | 1 | 1 | free intersection next to your road | 2 wood + 1 stone |
| Castle | 2 | 2 | 2 (x2) | **inside only** (promotion); recruits troops | 4 stone + 1 wood |
| Cannon | 2 | 4 | 1 | inside or coast (promotion) | 3 stone + 2 iron |
| Port | 1 | 0 | 2 (x2) | **coast only** (promotion, or free start building); trades for gold | 3 stone + 2 wood |

- Castles, cannons and ports are **promotions** of a settlement: click the settlement and pick one.

## B3. Production

- When a number is rolled, every cell with that number produces. **Each building on one of its 4 corners** gives its owner its production in cards of the cell's resource (gold on gold cells).
- Several buildings around the same cell add up, even if they belong to different players.
- A **blocked** cell only pays the buildings of the player who blocks it.

## B4. Roads and settlements

- A road goes on a cell side. It must **start at one of your buildings or at one of your roads** (one of its two ends touches them).
- **Rival buildings block the way:** your road can reach a rival building, but no road of yours can go on from that intersection (unless it is your building). Example: you at (0,0) and the rival at (0,1): you can build a road up to their building, not a road out of it.
- You can also **build over a rival road** (same rules and price): it **becomes yours**. So rival roads never wall you in.
- A settlement goes on a **free intersection that touches one of your roads**.

## B5. Moving a settlement

- A settlement moves **one step**, to a neighboring intersection, **along a road** (yours or a rival's), and the destination must be free.
- The road it travels along **becomes yours**.
- Only settlements move.

## B6. Trade and gold

- **Ports** trade 2 cards of the resources of the cells they touch for 1 gold.
- **Bank trade:** at any time in your turn, **4 cards of one resource** give **1 gold** (side panel buttons). No port needed; ports stay cheaper (2 for 1).
- **Gold** pays automatically for the cards you are missing when you buy an action, 1 for 1.

## B7. Troops and blocking

- Troops live in **cells**: at most **4 troops per cell**, all players together. In fights, **each troop counts 1** (`TROOPS.fightValue`).
- Troops produce nothing. If one player has **4 troops in a cell**, the cell is **blocked**: rival buildings around it collect nothing from it.
- **Recruit:** **1 troop for 1 grain**, in any of the 4 cells around one of your **castles** (while the cell has room). Recruit again for more.
- **Move:** pick a cell of yours, how many of its troops, and a destination at any distance that **touches one of your buildings** (one of its 4 corners) and has room. Cost: **half a grain per troop and cell**, rounded up (2 troops 1 cell: 1 grain; 3 troops 3 cells: 5 grain). Troops pass through any cell.

## B8. Troop attack

- Troops attack the rivals in a cell, in two ways:
  - **From a neighboring cell** (sharing a side): the attacker picks how many troops to risk. **Their own troops already in the attacked cell join the fight.**
  - **From inside the cell:** **all** the attacker's troops there fight.
- If the attacked cell has troops of several rivals, the attacker picks one of them.
- **Attacker:** troops (1 each) + the **attack** of their buildings on the 4 corners of the attacked cell + a die.
- **Defender:** troops (1 each) + the **defense** of their buildings on those corners + a die.
- The attacker wins only with a higher total (ties go to the defender).
  - **Win:** the defender's troops in that cell die, and the troops from outside move in (as many as fit).
  - **Loss:** **every attacking troop dies**: the ones that came from outside and the attacker's troops inside the cell.
- Cost: **2 iron**.

## B9. Building attack

- Click a **rival building** to attack it. You need one of your buildings on its **4 neighboring intersections**, or troops in the cells around it.
- **Attacker:** the **attack** of their buildings on its 4 neighboring intersections + their troops in the cells around it (1 each) + a die.
- **Defender:** the **defense** of the attacked building + the **defense** of their buildings on its 4 neighboring intersections + their troops in the cells around it (1 each) + a die.
- The attacker wins only with a higher total (ties go to the defender).
  - **Win:** the attacked building is **destroyed** (any type). The defender keeps their troops.
  - **Loss:** the attacker loses **2 troops in each cell around the attacked building** (never below 0: 4, 2, 3, 0 become 2, 0, 1, 0). The attacker never risks a building.
- Cost: **2 iron + 1 stone**.

## B10. Elimination and victory

- A player with **no buildings** is out of the game: their troops, roads and cards are removed, and their turns are skipped.
- The **last player with buildings** wins.

## Turn

1. **Roll** two dice (click the dice). Production (B3).
2. **Actions**, in any order, as many as you can pay.
3. **End turn.**

## Costs

| Action | Cost |
| --- | --- |
| Start castle or port (setup) | free |
| Road | 2 wood |
| Settlement | 2 wood + 1 stone |
| Promote to castle | 4 stone + 1 wood |
| Promote to cannon | 3 stone + 2 iron |
| Promote to port | 3 stone + 2 wood |
| Move a settlement (one step) | 2 grain |
| Port trade | 2 port goods → 1 gold |
| Bank trade | 4 cards of one resource → 1 gold |
| Recruit (1 troop) | 1 grain |
| Move troops | ½ grain per troop and cell, rounded up |
| Troop attack | 2 iron |
| Building attack | 2 iron + 1 stone |

The early expansion runs on wood; the late promotions run on stone; troops run on grain and iron.

## Planned

- **Event cards** (on 2, 7 and 12, rerolled for now): they will be designed to shorten games, so long bot games are not a problem to fix with the base rules.
- **Road ownership from troops:** who owns a road may depend on the troops around it.
- **Troop upkeep** (paid in grain): not for now.

## Open questions

- **Game length:** target about 70 turns (the first turns go fast, with little to buy). The cards for 2, 7 and 12 will change it. See the simulation results in [game-design.md](game-design.md#log).
- **Cards still pile up late** (300–800 in hand after turn 100), once there is no room left to build or recruit.
- Can a castle or port also be placed (not only promoted) later in the game?
