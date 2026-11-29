// Tests for the board sizes (BOARD.sizes): geometry, gold cells and balanced numbers and resources on each size,
// the start castle on small boards, the drawing layout, and a short bot game on each size.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOARD, GOLD, VIEW, BOARD_VIEW } from '../source/src/config.js';
import { createRng } from '../source/src/core/rng.js';
import { checkAction } from '../source/src/systems/actions.js';
import { boardGeometry, generateCells } from '../source/src/systems/board.js';
import { createState } from '../source/src/systems/state.js';
import { placeStart } from '../source/src/systems/turn.js';
import { boardLayout } from '../source/src/scenes/board-layout.js';
import { STYLES } from '../tools/sim/bot.mjs';
import { emptyStats, playGame } from '../tools/sim/run.mjs';

/** How many times each value appears in a list. @param {(string | number)[]} list */
const tally = (list) => list.reduce((acc, x) => ({ ...acc, [x]: (acc[x] ?? 0) + 1 }), /** @type {Record<string, number>} */ ({}));

test('geometry: cells, intersections and edges for every size; unknown sizes are refused', () => {
  for (const [size, cells, points, edges] of [
    [4, 16, 25, 40],
    [5, 25, 36, 60],
    [6, 36, 49, 84]
  ]) {
    const g = boardGeometry(size);
    assert.deepEqual([g.cellCount, g.pointCount, g.edgeCount], [cells, points, edges], `${size} x ${size}`);
    for (let e = 0; e < g.edgeCount; e++) assert.equal(g.edgeBetween(...g.edgeEnds(e)), e);
  }
  assert.throws(() => boardGeometry(7), /Board size/);
  assert.throws(() => createState(createRng(1), 2, 3), /Board size/);
});

test('4 x 4: one gold cell among the 4 center ones; every quadrant has wood, stone and one number of each odds', () => {
  const { cellId, quadrantOf } = boardGeometry(4);
  const center = [cellId(1, 1), cellId(1, 2), cellId(2, 1), cellId(2, 2)];
  const ways = (/** @type {number} */ n) => 6 - Math.abs(7 - n);
  /** @type {Set<number>} */
  const seen = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const cells = generateCells(createRng(seed), 4);
    const gold = cells.filter((c) => c.kind === 'gold');
    assert.equal(gold.length, 1);
    assert.ok(center.includes(gold[0].id));
    assert.equal(gold[0].resource, GOLD);
    seen.add(gold[0].id);
    assert.deepEqual(tally(cells.map((c) => c.number)), Object.fromEntries(BOARD.numbers.map((n) => [n, 2])), 'each number twice');
    for (let q = 0; q < 4; q++) {
      const quadrant = cells.filter((c) => quadrantOf(c.id) === q);
      const resources = quadrant.map((c) => c.resource);
      assert.ok(resources.includes('wood') && resources.includes('stone'), `seed ${seed}, quadrant ${q}: wood and stone`);
      assert.equal(new Set(resources).size, 4, 'no resource twice in a quadrant');
      assert.deepEqual(quadrant.map((c) => ways(c.number)).sort(), [2, 3, 4, 5], 'one number of each odds');
    }
  }
  assert.equal(seen.size, 4, 'every center cell can be the gold one');
});

test('5 x 5: gold at (1,1), (1,3), (3,1) and (3,3), around the center (2,2); each number 3 times plus one extra; resources balanced', () => {
  const { cellId } = boardGeometry(5);
  for (let seed = 1; seed <= 20; seed++) {
    const cells = generateCells(createRng(seed), 5);
    assert.deepEqual(
      cells.filter((c) => c.kind === 'gold').map((c) => c.id),
      [cellId(1, 1), cellId(1, 3), cellId(3, 1), cellId(3, 3)]
    );
    const numbers = tally(cells.map((c) => c.number));
    const extra = BOARD.numbers.filter((n) => numbers[n] === 4);
    assert.equal(extra.length, 1);
    assert.ok(BOARD.extraNumbers.includes(extra[0]));
    for (const n of BOARD.numbers) if (n !== extra[0]) assert.equal(numbers[n], 3);
    for (const n of Object.values(tally(cells.filter((c) => c.kind === 'normal').map((c) => c.resource)))) assert.ok(n === 5 || n === 6);
  }
});

test('6 x 6 stays the default board', () => {
  assert.deepEqual(generateCells(createRng(9)), generateCells(createRng(9), 6));
  assert.equal(createState(createRng(1), 2).size, 6);
});

test('4 x 4: no start building in the center; later the center can be built on', () => {
  const { pointId } = boardGeometry(4);
  const state = createState(createRng(1), 2, 4);
  assert.equal(checkAction(state, { type: 'place-start', point: pointId(2, 2) }), 'error.start-center');
  assert.equal(checkAction(state, { type: 'place-start', point: pointId(1, 1) }), null);
  placeStart(state, pointId(1, 1));
  placeStart(state, pointId(3, 3));
  state.phase = 'actions';
  state.freePlay = true;
  state.roads[/** @type {number} */ (boardGeometry(4).edgeBetween(pointId(1, 1), pointId(1, 2)))] = 0;
  state.roads[/** @type {number} */ (boardGeometry(4).edgeBetween(pointId(1, 2), pointId(2, 2)))] = 0;
  assert.equal(checkAction(state, { type: 'build-settlement', point: pointId(2, 2) }), null, 'a settlement can go in the center later');
  assert.equal(createState(createRng(1), 2, 5).size, 5);
  assert.equal(checkAction(createState(createRng(1), 2, 6), { type: 'place-start', point: boardGeometry(6).pointId(3, 3) }), null, 'other sizes have no forbidden center');
});

test('start castle on a small board: when no spaced place is left inside, any free inner intersection will do', () => {
  const { pointId } = boardGeometry(4);
  const state = createState(createRng(1), 3, 4);
  placeStart(state, pointId(1, 2));
  placeStart(state, pointId(3, 2)); // with the center forbidden, no spaced inner place is left
  assert.equal(checkAction(state, { type: 'place-start', point: pointId(1, 1) }), null);
  assert.equal(checkAction(state, { type: 'place-start', point: pointId(2, 2) }), 'error.start-center', 'never the center');
  assert.equal(checkAction(state, { type: 'place-start', point: pointId(0, 1) }), 'error.start-too-close', 'spaced coast places are left for a port, like the corner (0,0)');
  assert.equal(checkAction(state, { type: 'place-start', point: pointId(0, 0) }), null);

  const spaced = createState(createRng(1), 3, 4);
  placeStart(spaced, pointId(1, 1));
  assert.equal(checkAction(spaced, { type: 'place-start', point: pointId(1, 2) }), 'error.start-too-close', 'spaced places are left: (1,3), (3,1), (3,3)');
  assert.equal(checkAction(spaced, { type: 'place-start', point: pointId(3, 3) }), null);
});

test('layout: every size fills the same square of the canvas, and the hit test follows the size', () => {
  for (const size of BOARD.sizes) {
    const L = boardLayout(size);
    const last = L.pointPos(boardGeometry(size).pointCount - 1);
    assert.deepEqual(last, { x: VIEW.width - BOARD_VIEW.margin, y: VIEW.height - BOARD_VIEW.margin });
    const c = L.cellCenter(size + 1); // row 1, col 1
    assert.equal(L.hitTest(c.x, c.y).cell, size + 1);
  }
});

test('bots play a short game on every size', () => {
  for (const size of BOARD.sizes) {
    const r = playGame(3, [STYLES.balanced, STYLES.warlord], [emptyStats(), emptyStats()], 10, size);
    assert.ok(r.turns > 0, `${size} x ${size}`);
  }
});
