// Click choices (pure): what the active player can do by clicking a cell, an intersection or a cell side.
// The board needs no tool buttons: click a road slot (middle of a cell side) to build a road; an
// intersection circle to place your start building, build, promote, trade, move a settlement or attack a
// rival building; one of your cells to pick troops, then where they go or whom they fight.

import { TROOPS } from '../config.js';
import { affordableTimes, boardOf, freeSlots, playersIn, troopsOf } from './state.js';
import { checkAction, fittingCount, portTradeOptions, priceOf, promotionsAt, touchesOwnCastle } from './actions.js';

/**
 * @typedef {{kind: 'action', action: import('./actions.js').Action}
 *   | {kind: 'move-settlement', point: number}
 *   | {kind: 'move-troops', cell: number}
 *   | {kind: 'attack-from', cell: number}
 *   | {kind: 'attack', from: number, target: number, enemies: number[]}
 *   | {kind: 'attack-building', target: number}} Choice
 */

/** @typedef {import('./state.js').GameState} GameState */

/** Enemies the active player can fight in `target`, attacking from the neighboring cell `from` (or from inside: same cell). */
export function attackableEnemies(/** @type {GameState} */ state, /** @type {number} */ from, /** @type {number} */ target) {
  const count = from === target ? troopsOf(state, from, state.current) : 1;
  return playersIn(state, target).filter((d) => d !== state.current && !checkAction(state, { type: 'attack', from, target, defender: d, count }));
}

/**
 * The move a click on `to` makes: `wanted` troops, or fewer if fewer fit; null if it is not valid.
 * @param {GameState} state
 * @param {number} from
 * @param {number} to
 * @param {number} wanted
 * @returns {import('./actions.js').Action | null}
 */
export function moveTo(state, from, to, wanted) {
  const action = /** @type {const} */ ({ type: 'move', from, to, count: fittingCount(state, wanted, from, to) });
  return checkAction(state, action) ? null : action;
}

/**
 * What a click on `cell` can do, with `source` (one of the player's cells) selected or null,
 * and `count` troops picked to move.
 * @param {GameState} state
 * @param {number | null} source
 * @param {number} cell
 * @param {number} [count]
 * @returns {Choice[]}
 */
export function cellChoices(state, source, cell, count = 1) {
  if (state.phase !== 'actions') return [];
  /** @type {Choice[]} */
  const choices = [];
  if (source !== null && source !== cell) {
    const action = moveTo(state, source, cell, count);
    if (action) choices.push({ kind: 'action', action });
  }
  if (source !== null) {
    const enemies = attackableEnemies(state, source, cell);
    if (enemies.length) choices.push({ kind: 'attack', from: source, target: cell, enemies });
  }
  if (source === null || source === cell) {
    const recruit = /** @type {const} */ ({ type: 'recruit', cell });
    if (!checkAction(state, recruit)) choices.push({ kind: 'action', action: recruit });
  }
  return choices;
}

/**
 * Cells to highlight once a source is selected: where `count` troops can move, and where they can attack.
 * @param {GameState} state
 * @param {number} source
 * @param {number} count
 */
export function sourceTargets(state, source, count) {
  /** @type {number[]} */
  const moves = [];
  /** @type {number[]} */
  const attacks = [];
  for (let cell = 0; cell < boardOf(state).cellCount; cell++) {
    for (const c of cellChoices(state, source, cell, count)) {
      if (c.kind === 'attack') attacks.push(cell);
      else if (c.kind === 'action' && c.action.type === 'move') moves.push(cell);
    }
  }
  return { moves, attacks };
}

/**
 * The menu of a click on a cell (nothing selected), always the same shape: recruit 1 troop (next to your castle;
 * disabled when the cell is full or you cannot pay), move your troops from it, attack from it.
 * @param {GameState} state
 * @param {number} cell
 * @returns {(Choice & {disabled?: boolean})[]}
 */
export function cellMenu(state, cell) {
  if (state.phase !== 'actions') return [];
  /** @type {(Choice & {disabled?: boolean})[]} */
  const menu = [];
  const recruit = /** @type {const} */ ({ type: 'recruit', cell });
  if (touchesOwnCastle(state, state.current, cell)) menu.push({ kind: 'action', action: recruit, disabled: checkAction(state, recruit) !== null });
  if (troopsOf(state, cell, state.current) > 0) {
    const { moves, attacks } = sourceTargets(state, cell, 1);
    if (moves.length) menu.push({ kind: 'move-troops', cell });
    if (attacks.length) menu.push({ kind: 'attack-from', cell });
  }
  return menu;
}

/**
 * Where the active player can recruit now, and how many troops they could buy in each cell (free room, and what
 * they can pay): the board draws that many white rings in the empty slots.
 * @param {GameState} state
 * @returns {{cell: number, count: number}[]}
 */
export function recruitSpots(state) {
  if (state.phase !== 'actions') return [];
  const purse = state.players[state.current].resources;
  /** @type {{cell: number, count: number}[]} */
  const spots = [];
  for (let cell = 0; cell < boardOf(state).cellCount; cell++) {
    const recruit = /** @type {const} */ ({ type: 'recruit', cell });
    if (checkAction(state, recruit)) continue;
    const batches = affordableTimes(purse, priceOf(state, recruit), Math.ceil(freeSlots(state, cell) / TROOPS.recruitBatch));
    spots.push({ cell, count: Math.min(freeSlots(state, cell), batches * TROOPS.recruitBatch) });
  }
  return spots;
}

/**
 * What a click on an intersection can do: place the start castle (setup), build, promote (castle, cannon or port), trade,
 * start moving a settlement, or attack a rival building.
 * @param {GameState} state
 * @param {number} point
 * @returns {Choice[]}
 */
export function pointChoices(state, point) {
  if (state.phase === 'setup') {
    const action = /** @type {const} */ ({ type: 'place-start', point });
    return checkAction(state, action) ? [] : [{ kind: 'action', action }];
  }
  if (state.phase !== 'actions') return [];
  /** @type {Choice[]} */
  const choices = [];
  /** @type {import('./actions.js').Action[]} */
  const actions = [
    { type: 'build-settlement', point },
    ...promotionsAt(state, point).map((to) => /** @type {const} */ ({ type: 'promote', point, to })),
    ...portTradeOptions(state, point).map((pay) => /** @type {const} */ ({ type: 'port-trade', point, pay }))
  ];
  for (const action of actions) if (!checkAction(state, action)) choices.push({ kind: 'action', action });
  if (settlementDestinations(state, point).length) choices.push({ kind: 'move-settlement', point });
  if (!checkAction(state, { type: 'attack-building', target: point })) choices.push({ kind: 'attack-building', target: point });
  return choices;
}

/** Free intersections where the settlement at `from` can move now (along a road). */
export function settlementDestinations(/** @type {GameState} */ state, /** @type {number} */ from) {
  return boardOf(state).pointNeighbors(from).filter((to) => !checkAction(state, { type: 'move-settlement', from, to }));
}

/** Intersections with something to do (drawn as circles on the board). */
export function activePoints(/** @type {GameState} */ state) {
  /** @type {number[]} */
  const out = [];
  for (let p = 0; p < boardOf(state).pointCount; p++) if (pointChoices(state, p).length) out.push(p);
  return out;
}

/** Edges where the active player can build a road now (drawn as road slots). */
export function roadSlots(/** @type {GameState} */ state) {
  /** @type {number[]} */
  const out = [];
  if (state.phase !== 'actions') return out;
  for (let e = 0; e < boardOf(state).edgeCount; e++) if (!checkAction(state, { type: 'build-road', edge: e })) out.push(e);
  return out;
}
