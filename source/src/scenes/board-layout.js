// Where things are drawn on the canvas (pure, game units): cells, intersections, edges, hit tests.
// Every board size fills the same square: the cell side is the canvas side minus the margins, split by the size.

import { BOARD_VIEW, VIEW } from '../config.js';
import { boardGeometry } from '../systems/board.js';

/** @typedef {ReturnType<typeof buildLayout>} Layout */

/** @param {number} size */
function buildLayout(size) {
  const board = boardGeometry(size);
  const { margin } = BOARD_VIEW;
  const CELL = (Math.min(VIEW.width, VIEW.height) - 2 * margin) / size;

  /** Top-left corner and size of a cell. */
  const cellRect = (/** @type {number} */ id) => ({ x: margin + board.cellCol(id) * CELL, y: margin + board.cellRow(id) * CELL, w: CELL, h: CELL });

  const cellCenter = (/** @type {number} */ id) => ({ x: margin + (board.cellCol(id) + 0.5) * CELL, y: margin + (board.cellRow(id) + 0.5) * CELL });

  const pointPos = (/** @type {number} */ id) => ({ x: margin + board.pointCol(id) * CELL, y: margin + board.pointRow(id) * CELL });

  /**
   * Position of troop slot k of a cell with `slots` places: a circle around the center, starting at the top.
   * @param {number} id
   * @param {number} k
   * @param {number} slots
   */
  function troopSlot(id, k, slots) {
    const c = cellCenter(id);
    const angle = -Math.PI / 2 + (k * 2 * Math.PI) / slots;
    return { x: c.x + Math.cos(angle) * BOARD_VIEW.troopRing, y: c.y + Math.sin(angle) * BOARD_VIEW.troopRing };
  }

  /** Middle of an edge (a cell side). */
  function edgeMid(/** @type {number} */ id) {
    const [a, b] = board.edgeEnds(id).map(pointPos);
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  /**
   * Cell under a position (or null outside the board), the nearest intersection and edge middle, and their distances.
   * @param {number} x
   * @param {number} y
   */
  function hitTest(x, y) {
    const col = Math.floor((x - margin) / CELL);
    const row = Math.floor((y - margin) / CELL);
    const cell = col >= 0 && col < size && row >= 0 && row < size ? board.cellId(row, col) : null;
    const pc = Math.min(size, Math.max(0, Math.round((x - margin) / CELL)));
    const pr = Math.min(size, Math.max(0, Math.round((y - margin) / CELL)));
    const point = board.pointId(pr, pc);
    const p = pointPos(point);
    let edge = 0;
    let edgeDistance = Infinity;
    for (let e = 0; e < board.edgeCount; e++) {
      const m = edgeMid(e);
      const d = Math.hypot(m.x - x, m.y - y);
      if (d < edgeDistance) {
        edge = e;
        edgeDistance = d;
      }
    }
    return { cell, point, pointDistance: Math.hypot(p.x - x, p.y - y), edge, edgeDistance };
  }

  return Object.freeze({ board, cellSize: CELL, cellRect, cellCenter, pointPos, troopSlot, edgeMid, hitTest });
}

/** @type {Map<number, Layout>} */
const layouts = new Map();

/**
 * Drawing positions for a board of this size (built once per size).
 * @param {number} size One of BOARD.sizes.
 * @returns {Layout}
 */
export function boardLayout(size) {
  let layout = layouts.get(size);
  if (!layout) {
    layout = buildLayout(size);
    layouts.set(size, layout);
  }
  return layout;
}
