// Game state and read-only queries (pure, no DOM). The state is a plain JSON-friendly object.

import { BOARD, GOLD, PLAYERS, RESOURCES, TROOPS } from '../config.js';
import { boardGeometry, checkSize, generateCells } from './board.js';

/** @typedef {Record<string, number>} Purse  Resource cards by name (RESOURCES + GOLD). */

/**
 * @typedef {object} Player
 * @property {number} id Player index (also their color).
 * @property {Purse} resources
 * @property {boolean} eliminated No buildings left: out of the game.
 */

/**
 * @typedef {object} Building
 * @property {'settlement' | 'castle' | 'cannon' | 'port'} type
 * @property {number} owner Player index.
 */

/**
 * @typedef {object} GameState
 * @property {number} size Cells per board side (one of BOARD.sizes).
 * @property {number} playerCount
 * @property {Player[]} players
 * @property {import('./board.js').Cell[]} cells
 * @property {Record<number, Building>} buildings By intersection id.
 * @property {Record<number, number>} roads Owner by edge id.
 * @property {number} current Index of the active player.
 * @property {'setup' | 'roll' | 'actions' | 'over'} phase setup: each player places a castle or port.
 * @property {number[] | null} dice Last accepted roll [a, b].
 * @property {number} turn Turn counter, starting at 1 after the setup.
 * @property {number | null} winner
 * @property {boolean} freePlay Test mode: every action is free (trades still need their cards).
 */

/** The geometry of the game's board (cell, intersection and edge ids and their relations). */
export const boardOf = (/** @type {GameState} */ state) => boardGeometry(state.size);

/** @returns {Purse} */
export const emptyPurse = () => Object.fromEntries([...RESOURCES, GOLD].map((r) => [r, 0]));

/**
 * New game, in the setup phase: player 0 places their first building.
 * @param {import('./board.js').BoardRng} rng
 * @param {number} playerCount
 * @param {number} [size] Cells per board side (one of BOARD.sizes).
 * @returns {GameState}
 */
export function createState(rng, playerCount, size = BOARD.defaultSize) {
  checkSize(size);
  if (!Number.isInteger(playerCount) || playerCount < PLAYERS.min || playerCount > PLAYERS.max) {
    throw new Error(`Player count must be ${PLAYERS.min}-${PLAYERS.max}, got ${playerCount}`);
  }
  return {
    size,
    playerCount,
    players: Array.from({ length: playerCount }, (_, id) => ({ id, resources: emptyPurse(), eliminated: false })),
    cells: generateCells(rng, size).map((cell) => ({ ...cell, troops: Array(playerCount).fill(0) })),
    buildings: {},
    roads: {},
    current: 0,
    phase: 'setup',
    dice: null,
    turn: 0,
    winner: null,
    freePlay: false
  };
}

/** @param {GameState} state @param {number} cell */
export function cellAt(state, cell) {
  if (!boardOf(state).isCell(cell)) throw new Error(`Invalid cell: ${cell}`);
  return state.cells[cell];
}

/** Building at an intersection, or undefined. */
export const buildingAt = (/** @type {GameState} */ state, /** @type {number} */ point) => state.buildings[point];

/** Owner of the road on an edge, or undefined. */
export const roadAt = (/** @type {GameState} */ state, /** @type {number} */ edge) => state.roads[edge];

/** Buildings owned by a player, as [point, building] pairs. */
export function buildingsOf(/** @type {GameState} */ state, /** @type {number} */ player) {
  return Object.entries(state.buildings)
    .filter(([, b]) => b.owner === player)
    .map(([point, b]) => /** @type {[number, Building]} */ ([Number(point), b]));
}

/** Edges with a road of the player. */
export const roadsOf = (/** @type {GameState} */ state, /** @type {number} */ player) =>
  Object.entries(state.roads)
    .filter(([, owner]) => owner === player)
    .map(([edge]) => Number(edge));

/** True if one of the player's roads starts at the intersection. */
export const touchesOwnRoad = (/** @type {GameState} */ state, /** @type {number} */ player, /** @type {number} */ point) =>
  boardOf(state).pointEdges(point).some((e) => state.roads[e] === player);

/** True if one of the player's buildings stands on a corner of the cell. */
export const cellTouchesOwnBuilding = (/** @type {GameState} */ state, /** @type {number} */ player, /** @type {number} */ cell) =>
  boardOf(state).cellCorners(cell).some((p) => state.buildings[p]?.owner === player);

/** Players still in the game. */
export const alivePlayers = (/** @type {GameState} */ state) => state.players.filter((p) => !p.eliminated).map((p) => p.id);

// ---- Troops ----

/** Troops of one player in a cell. */
export const troopsOf = (/** @type {GameState} */ state, /** @type {number} */ cell, /** @type {number} */ player) =>
  cellAt(state, cell).troops[player] ?? 0;

/** All troops in a cell. */
export const totalTroops = (/** @type {GameState} */ state, /** @type {number} */ cell) =>
  cellAt(state, cell).troops.reduce((a, b) => a + b, 0);

export const freeSlots = (/** @type {GameState} */ state, /** @type {number} */ cell) => TROOPS.maxPerCell - totalTroops(state, cell);

/** Players with troops in a cell. */
export const playersIn = (/** @type {GameState} */ state, /** @type {number} */ cell) =>
  cellAt(state, cell)
    .troops.map((n, p) => (n > 0 ? p : -1))
    .filter((p) => p >= 0);

/** Troops of a player on the whole board. */
export const troopsOnBoard = (/** @type {GameState} */ state, /** @type {number} */ player) =>
  state.cells.reduce((sum, cell) => sum + cell.troops[player], 0);

/** The player whose troops fill the cell (it is blocked for their rivals), or null. */
export function blockerOf(/** @type {GameState} */ state, /** @type {number} */ cell) {
  const i = cellAt(state, cell).troops.findIndex((n) => n >= TROOPS.maxPerCell);
  return i >= 0 ? i : null;
}

// ---- Resources ----

/** @param {Purse} purse @param {Partial<Purse>} cost */
export const canPay = (purse, cost) => Object.entries(cost).every(([r, n]) => (purse[r] ?? 0) >= (n ?? 0));

/** Can pay the cost if gold is exchanged 1:1 for the missing resources (gold in the cost itself is paid with gold). */
export function canPayWithGold(/** @type {Purse} */ purse, /** @type {Partial<Purse>} */ cost) {
  let gold = cost[GOLD] ?? 0;
  for (const [r, n] of Object.entries(cost)) if (r !== GOLD) gold += Math.max(0, (n ?? 0) - (purse[r] ?? 0));
  return gold <= purse[GOLD];
}

/**
 * How many times a cost can be paid (with gold for the missing cards), up to `max`. A free cost fits `max` times.
 * @param {Purse} purse
 * @param {Partial<Purse>} cost
 * @param {number} max
 */
export function affordableTimes(purse, cost, max) {
  let n = 0;
  while (n < max && canPayWithGold(purse, Object.fromEntries(Object.entries(cost).map(([r, k]) => [r, (k ?? 0) * (n + 1)])))) n++;
  return n;
}

/**
 * Pay a cost, exchanging gold 1:1 for whatever is missing.
 * @param {Purse} purse
 * @param {Partial<Purse>} cost
 * @returns {number} Gold exchanged.
 */
export function payWithGold(purse, cost) {
  if (!canPayWithGold(purse, cost)) throw new Error(`Cannot pay ${JSON.stringify(cost)}, even with gold`);
  let gold = 0;
  for (const [r, n] of Object.entries(cost)) {
    if (r === GOLD) continue;
    const missing = Math.max(0, (n ?? 0) - (purse[r] ?? 0));
    purse[r] += missing;
    gold += missing;
  }
  purse[GOLD] -= gold;
  pay(purse, cost);
  return gold;
}

/** @param {Purse} purse @param {Partial<Purse>} cost */
export function pay(purse, cost) {
  if (!canPay(purse, cost)) throw new Error(`Cannot pay ${JSON.stringify(cost)}`);
  for (const [r, n] of Object.entries(cost)) purse[r] -= n ?? 0;
}
