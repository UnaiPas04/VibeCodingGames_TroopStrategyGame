// Tests for the cell menu (always the same shape: recruit 1 troop, move troops, attack), the recruit rings
// (how many troops you could buy in each cell) and affordableTimes.
// Board 6 x 6: P = 24 is the intersection (3,3); cell 14 = (2,2) and cell 15 = (2,3) touch it. See helpers.js.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COSTS, TROOPS } from '../source/src/config.js';
import { applyAction } from '../source/src/systems/actions.js';
import { cellMenu, recruitSpots } from '../source/src/systems/choices.js';
import { affordableTimes } from '../source/src/systems/state.js';
import { P, setup } from './helpers.js';

/** Kinds of a menu, with the action type and a "(off)" mark for disabled choices. */
const kinds = (/** @type {ReturnType<typeof cellMenu>} */ menu) =>
  menu.map((c) => (c.kind === 'action' ? c.action.type : c.kind) + (c.disabled ? ' (off)' : ''));

test('affordableTimes: how many times a cost can be paid, gold filling the gaps, up to a limit', () => {
  assert.equal(affordableTimes({ grain: 3, gold: 0 }, { grain: 1 }, 10), 3);
  assert.equal(affordableTimes({ grain: 3, gold: 2 }, { grain: 1 }, 10), 5, 'gold pays the missing grain');
  assert.equal(affordableTimes({ grain: 9, gold: 0 }, { grain: 1 }, 4), 4, 'never above the limit');
  assert.equal(affordableTimes({ grain: 0, gold: 0 }, {}, 4), 4, 'a free cost fits the limit');
  assert.equal(affordableTimes({ grain: 0, gold: 0 }, { grain: 1 }, 4), 0);
});

test('cell menu: the same choices whether the cell has 0 or 2 of your troops', () => {
  const state = setup(2, { grain: 5, iron: 5 });
  state.buildings[P] = { type: 'castle', owner: 0 };
  assert.deepEqual(kinds(cellMenu(state, 14)), ['recruit'], 'no troops yet: recruit only');
  applyAction(state, { type: 'recruit', cell: 14 });
  applyAction(state, { type: 'recruit', cell: 14 });
  assert.deepEqual(kinds(cellMenu(state, 14)), ['recruit', 'move-troops'], 'with troops: recruit, then move');
  state.cells[15].troops[1] = 1;
  assert.deepEqual(kinds(cellMenu(state, 14)), ['recruit', 'move-troops', 'attack-from'], 'a rival next door: attack too');
  state.cells[14].troops[0] = TROOPS.maxPerCell;
  assert.deepEqual(kinds(cellMenu(state, 14)), ['recruit (off)', 'move-troops', 'attack-from'], 'a full cell keeps recruit, disabled');
  assert.deepEqual(cellMenu(state, 9), [], 'far from your buildings and troops: nothing');
});

test('recruit rings: in every cell next to your castle, as many as you can pay and fit', () => {
  const state = setup(2, { grain: 3 });
  state.buildings[P] = { type: 'castle', owner: 0 };
  const spots = () => Object.fromEntries(recruitSpots(state).map((s) => [s.cell, s.count]));
  assert.deepEqual(spots(), { 14: 3, 15: 3, 20: 3, 21: 3 }, '3 grain: 3 rings in each of the 4 cells');
  state.cells[15].troops[1] = 3;
  assert.equal(spots()[15], 1, 'only 1 slot left there');
  applyAction(state, { type: 'recruit', cell: 14 });
  assert.deepEqual(spots(), { 14: 2, 15: 1, 20: 2, 21: 2 }, 'spending grain lowers the rings everywhere');
  state.players[0].resources.grain = 0;
  assert.deepEqual(spots(), {}, 'no cards: no rings');
  state.freePlay = true;
  assert.equal(spots()[20], TROOPS.maxPerCell, 'free play: every empty slot');
  assert.equal(COSTS.recruit.grain, 1);
});
