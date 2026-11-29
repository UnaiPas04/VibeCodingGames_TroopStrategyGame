// Tests for troops (docs/trial-rules.md): recruit, move, troop fights, blocking, building attacks and victory.
// Troops are worth TROOPS.fightValue (1) each in fights; at most 4 per cell.
// Cell 14 = (2,2): corners 16, 17, 24, 23. Cell 15: 17, 18, 25, 24. Cell 20: 23, 24, 31, 30. Cell 21: 24, 25, 32, 31.
// Intersection 32 = (4,4): cells 21, 22, 27, 28 around it; neighbors 25, 33, 39, 31.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COSTS, TROOPS } from '../source/src/config.js';
import { applyAction, attackBonuses, buildingFight, checkAction, moveCost } from '../source/src/systems/actions.js';
import { cellChoices, pointChoices, sourceTargets } from '../source/src/systems/choices.js';
import { canPayWithGold } from '../source/src/systems/state.js';
import { endTurn, produce } from '../source/src/systems/turn.js';
import { P, fixedDice, road, setup } from './helpers.js';

test('troop scale: 4 per cell, each worth 1 in fights', () => {
  assert.deepEqual([TROOPS.maxPerCell, TROOPS.fightValue, TROOPS.recruitBatch], [4, 1, 1]);
});

test('gold in a cost is paid with gold, on top of the gold that replaces missing cards', () => {
  assert.equal(canPayWithGold({ iron: 3, gold: 1 }, { iron: 3, gold: 2 }), false);
  assert.equal(canPayWithGold({ iron: 2, gold: 3 }, { iron: 3, gold: 2 }), true);
  assert.equal(canPayWithGold({ iron: 2, gold: 2 }, { iron: 3, gold: 2 }), false);
});

test('recruit: 1 troop per click in a cell next to your castle, until the cell is full', () => {
  const state = setup(2, { grain: 9 });
  state.buildings[P] = { type: 'castle', owner: 0 };
  assert.equal(checkAction(state, { type: 'recruit', cell: 9 }), 'error.no-castle');
  const r = applyAction(state, { type: 'recruit', cell: 14 });
  assert.deepEqual([r.count, state.cells[14].troops[0]], [1, 1]);
  assert.equal(state.players[0].resources.grain, 9 - COSTS.recruit.grain);
  applyAction(state, { type: 'recruit', cell: 14 });
  assert.equal(state.cells[14].troops[0], 2, 'each click adds one');
  state.cells[15].troops[1] = 3;
  assert.equal(applyAction(state, { type: 'recruit', cell: 15 }).count, 1);
  assert.equal(checkAction(state, { type: 'recruit', cell: 15 }), 'error.cell-full');
  state.buildings[3] = { type: 'port', owner: 0 };
  state.buildings[31] = { type: 'cannon', owner: 0 };
  assert.equal(checkAction(state, { type: 'recruit', cell: 2 }), 'error.no-castle', 'ports do not recruit');
  assert.equal(checkAction(state, { type: 'recruit', cell: 26 }), 'error.no-castle', 'cannons do not recruit');
});

test('move: only to cells next to your buildings, at any distance, for half a grain per troop and cell (rounded up)', () => {
  const state = setup(2, { grain: 20 });
  state.buildings[P] = { type: 'castle', owner: 0 };
  state.cells[14].troops[0] = 2;
  assert.equal(checkAction(state, { type: 'move', from: 14, to: 9, count: 1 }), 'error.move-needs-building');
  assert.deepEqual(sourceTargets(state, 14, 2).moves, [15, 20, 21, 35], 'around the castle, and cell 35 by the far settlement');
  applyAction(state, { type: 'move', from: 14, to: 21, count: 2 });
  assert.equal(state.cells[21].troops[0], 2);
  assert.equal(state.players[0].resources.grain, 20 - 2); // 2 troops x 2 cells x 0.5
  assert.deepEqual(moveCost(1, 1), { grain: 1 }, 'rounded up: 1 troop, 1 cell is 1 grain');
  assert.deepEqual(moveCost(3, 3), { grain: 5 }, '9 troop-cells: 4.5, so 5 grain');
  state.buildings[26] = { type: 'castle', owner: 1 }; // a rival building does not count
  assert.equal(checkAction(state, { type: 'move', from: 21, to: 22, count: 1 }), 'error.move-needs-building');
});

test('troop fight bonuses: the attacker adds the attack of their buildings on the cell, the defender the defense of theirs', () => {
  const state = setup(2);
  state.buildings[P] = { type: 'castle', owner: 0 }; // attack 2
  state.buildings[17] = { type: 'cannon', owner: 0 }; // attack 4
  state.buildings[18] = { type: 'castle', owner: 1 }; // defense 2
  state.buildings[25] = { type: 'port', owner: 1 }; // defense 1
  assert.deepEqual(attackBonuses(state, 15, 1), { attackerBonus: 6, defenderBonus: 3 });
});

test('troop attack from a neighbor: troops + your troops inside + building attack + a die; ties go to the defender', () => {
  const state = setup(2, { iron: 20 });
  state.buildings[P] = { type: 'castle', owner: 0 }; // a corner of cells 14, 15, 20, 21: attack 2 for red there
  state.cells[14].troops[0] = 3;
  state.cells[15].troops[1] = 1;
  state.cells[21].troops[1] = 1;
  assert.equal(checkAction(state, { type: 'attack', from: 14, target: 21, defender: 1, count: 1 }), 'error.not-neighbor');
  assert.deepEqual(sourceTargets(state, 14, 3).attacks, [15]);
  const lost = applyAction(state, { type: 'attack', from: 14, target: 15, defender: 1, count: 1 }, fixedDice([1, 6])); // 1+2+1 vs 1+0+6
  assert.equal(lost.attackerWins, false);
  assert.deepEqual([state.cells[14].troops[0], state.cells[15].troops[1]], [2, 1]);
  assert.equal(state.players[0].resources.iron, 20 - COSTS.attack.iron);
  state.cells[15].troops[0] = 1; // one red troop already inside helps
  const won = applyAction(state, { type: 'attack', from: 14, target: 15, defender: 1, count: 2 }, fixedDice([3, 6])); // (2+1)+2+3 vs 1+6
  assert.deepEqual([won.attackerWins, won.helpers], [true, 1]);
  assert.deepEqual([state.cells[14].troops[0], state.cells[15].troops[0], state.cells[15].troops[1]], [0, 3, 0], 'the winners move in');
});

test('troop attack: a loss kills the attackers from outside and your troops inside too', () => {
  const state = setup(2, { iron: 20 });
  state.cells[14].troops[0] = 2;
  state.cells[20].troops[0] = 1;
  state.cells[20].troops[1] = 2;
  const r = applyAction(state, { type: 'attack', from: 14, target: 20, defender: 1, count: 2 }, fixedDice([1, 6])); // 3+1 vs 2+6
  assert.deepEqual([r.attackerWins, r.attackerLost], [false, 3]);
  assert.deepEqual([state.cells[14].troops[0], state.cells[20].troops[0], state.cells[20].troops[1]], [0, 0, 2]);
});

test('troop attack from inside the cell: every troop of yours there fights', () => {
  const state = setup(2, { iron: 20 });
  state.cells[21].troops[0] = 2;
  state.cells[21].troops[1] = 1;
  assert.equal(checkAction(state, { type: 'attack', from: 21, target: 21, defender: 1, count: 1 }), 'error.inside-all');
  assert.deepEqual(cellChoices(state, 21, 21).map((c) => c.kind), ['attack']);
  const r = applyAction(state, { type: 'attack', from: 21, target: 21, defender: 1, count: 2 }, fixedDice([6, 1])); // 2+6 vs 1+1
  assert.deepEqual([r.attackerWins, r.inside, r.moved], [true, true, 0]);
  assert.deepEqual(state.cells[21].troops, [2, 0]);
  state.cells[21].troops[1] = 2;
  applyAction(state, { type: 'attack', from: 21, target: 21, defender: 1, count: 2 }, fixedDice([1, 6]));
  assert.deepEqual(state.cells[21].troops, [0, 2], 'a loss inside kills them all');
});

test('blocking: a cell full of one player troops (4) pays only that player buildings', () => {
  const state = setup(2);
  state.cells.forEach((c) => (c.number = 3));
  Object.assign(state.cells[14], { number: 9, resource: 'wood', kind: 'normal' });
  state.buildings[16] = { type: 'castle', owner: 1 };
  state.buildings[17] = { type: 'settlement', owner: 0 };
  state.cells[14].troops[0] = 3;
  produce(state, 9);
  assert.deepEqual([state.players[0].resources.wood, state.players[1].resources.wood], [1, 2], '3 troops do not block');
  state.cells[14].troops[0] = 4;
  produce(state, 9);
  assert.deepEqual([state.players[0].resources.wood, state.players[1].resources.wood], [2, 2], '4 troops block the rival');
});

test('building attack: reach, both totals, and what each side loses', () => {
  const state = setup(2, { iron: 9, stone: 9, gold: 9 });
  state.buildings[32] = { type: 'settlement', owner: 1 }; // defense 1
  state.buildings[33] = { type: 'castle', owner: 1 }; // neighbor: defense 2
  state.buildings[10] = { type: 'settlement', owner: 1 };
  assert.equal(checkAction(state, { type: 'attack-building', target: 32 }), 'error.building-out-of-reach');
  state.buildings[31] = { type: 'cannon', owner: 0 }; // neighbor: attack 4
  state.buildings[P] = { type: 'castle', owner: 0 }; // diagonal: does not count
  assert.equal(checkAction(state, { type: 'attack-building', target: 10 }), 'error.building-out-of-reach');
  assert.equal(checkAction(state, { type: 'attack-building', target: 31 }), 'error.no-rival-building');
  assert.deepEqual(pointChoices(state, 32).map((c) => c.kind), ['attack-building']);
  state.cells[21].troops[0] = 2;
  state.cells[22].troops[0] = 1;
  state.cells[27].troops[1] = 3;
  state.cells[28].troops[1] = 1;
  const { defender, ...f } = buildingFight(state, 32);
  assert.equal(defender, 1);
  assert.deepEqual(f, { attackerBuildings: 4, defenderBuildings: 3, attackerTroops: 3, defenderTroops: 4 });
  const lose = applyAction(state, { type: 'attack-building', target: 32 }, fixedDice([1, 1])); // 4+3+1 vs 3+4+1: a tie goes to the defender
  assert.deepEqual([lose.destroyed, lose.troopsLost], [false, 3]);
  assert.deepEqual([state.cells[21].troops[0], state.cells[22].troops[0]], [0, 0], 'the attacker loses 2 per cell, never below 0');
  assert.deepEqual(COSTS.attackBuilding, { iron: 2, stone: 1 }, 'iron and stone, no gold');
  assert.deepEqual([state.players[0].resources.iron, state.players[0].resources.stone, state.players[0].resources.gold], [9 - 2, 9 - 1, 9], 'gold untouched');
  assert.equal(state.buildings[31].type, 'cannon', 'the attacking buildings stay');
  state.cells[21].troops[0] = 2;
  state.cells[22].troops[0] = 2;
  const win = applyAction(state, { type: 'attack-building', target: 32 }, fixedDice([6, 1])); // 4+4+6 vs 3+4+1
  assert.deepEqual([win.destroyed, win.troopsLost], [true, 0]);
  assert.equal(state.buildings[32], undefined, 'destroyed, whatever its type');
  assert.deepEqual([state.cells[27].troops[1], state.cells[28].troops[1]], [3, 1], 'the defender loses only the building, not their troops');
  assert.deepEqual([state.cells[21].troops[0], state.cells[22].troops[0]], [2, 2], 'the winner loses nothing either');
});

test('building attack with troops only, and a destroyed castle is gone too', () => {
  const state = setup(2, { iron: 9, gold: 9 });
  state.buildings[32] = { type: 'castle', owner: 1 };
  state.cells[21].troops[0] = 1;
  assert.equal(checkAction(state, { type: 'attack-building', target: 32 }), null, 'troops around it are enough');
  applyAction(state, { type: 'attack-building', target: 32 }, fixedDice([6, 1])); // 1+6 vs 2+1
  assert.equal(state.buildings[32], undefined);
});

test('victory: a player with no buildings is out (troops and roads go); the last one standing wins', () => {
  const state = setup(3, { iron: 9, gold: 9 });
  delete state.buildings[47]; // blue's far settlement
  state.buildings[31] = { type: 'cannon', owner: 0 };
  state.buildings[32] = { type: 'settlement', owner: 1 };
  state.cells[5].troops[1] = 3;
  state.roads[road(32, 33)] = 1;
  const r = applyAction(state, { type: 'attack-building', target: 32 }, fixedDice([6, 1]));
  assert.deepEqual(r.eliminated, [1]);
  assert.equal(state.players[1].eliminated, true);
  assert.deepEqual([state.cells[5].troops[1], state.roads[road(32, 33)]], [0, undefined]);
  assert.equal(state.phase, 'actions', 'green is still in');
  endTurn(state);
  assert.equal(state.current, 2, 'eliminated players are skipped');
  state.phase = 'actions';
  state.current = 0;
  delete state.buildings[46]; // green's far settlement
  state.buildings[30] = { type: 'settlement', owner: 2 };
  applyAction(state, { type: 'attack-building', target: 30 }, fixedDice([6, 1]));
  assert.deepEqual([state.phase, state.winner], ['over', 0]);
});

test('cell clicks: recruit on a cell next to your castle; with troops selected, move or attack', () => {
  const state = setup(2, { grain: 5, iron: 5 });
  state.buildings[P] = { type: 'castle', owner: 0 };
  assert.deepEqual(cellChoices(state, null, 14).map((c) => c.kind === 'action' && c.action.type), ['recruit']);
  state.cells[14].troops[0] = 2;
  state.cells[15].troops[1] = 1;
  assert.deepEqual(cellChoices(state, 14, 15, 2).map((c) => c.kind), ['action', 'attack'], 'cell 15 has room and touches your castle');
  assert.deepEqual(cellChoices(state, 14, 14).map((c) => c.kind), ['action'], 'no rivals inside: only recruit');
  state.cells[14].troops[1] = 1;
  assert.deepEqual(cellChoices(state, 14, 14).map((c) => c.kind), ['attack', 'action'], 'rivals inside: attack them, or recruit');
});
