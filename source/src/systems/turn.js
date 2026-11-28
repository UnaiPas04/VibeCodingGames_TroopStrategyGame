// Turn flow (pure): setup (each player places a castle or port), dice roll with production, end of turn
// (eliminated players are skipped).
// Rules: docs/trial-rules.md.

import { BOARD, PRODUCTION } from '../config.js';
import { applyAction } from './actions.js';
import { blockerOf, boardOf, createState } from './state.js';

/** @typedef {import('./state.js').GameState} GameState */
/** @typedef {{int: (min: number, max: number) => number, shuffle: <T>(list: readonly T[]) => T[]}} Rng */

/**
 * Create a game in the setup phase: player 0 places their start castle first.
 * @param {Rng} rng
 * @param {number} playerCount
 * @param {number} [size] Cells per board side (one of BOARD.sizes; default BOARD.defaultSize).
 */
export function newGame(rng, playerCount, size) {
  return createState(rng, playerCount, size);
}

/**
 * Setup: the active player places their free start building (a port on the coast, a castle inside).
 * The next player places theirs; after the last one, turn 1 starts with player 0 (roll the dice next).
 * @param {GameState} state
 * @param {number} point
 * @returns {Record<string, any>} The action result, plus `setupDone`.
 */
export function placeStart(state, point) {
  const result = applyAction(state, { type: 'place-start', point });
  const setupDone = state.current === state.playerCount - 1;
  if (setupDone) {
    state.current = 0;
    state.turn = 1;
    state.phase = 'roll';
  } else {
    state.current += 1;
  }
  return { ...result, setupDone };
}

/**
 * Every cell with this number produces: each building on its corners gives its owner
 * PRODUCTION[type] cards of the cell's resource (gold on gold cells). A cell full of one player's
 * troops is blocked: only that player's buildings collect from it.
 * @param {GameState} state
 * @param {number} sum
 */
export function produce(state, sum) {
  /** @type {{cell: number, player: number, resource: string, amount: number}[]} */
  const gains = [];
  for (const cell of state.cells) {
    if (cell.number !== sum) continue;
    const blocker = blockerOf(state, cell.id);
    /** @type {Map<number, number>} */
    const byPlayer = new Map();
    for (const p of boardOf(state).cellCorners(cell.id)) {
      const b = state.buildings[p];
      if (b && (blocker === null || b.owner === blocker)) byPlayer.set(b.owner, (byPlayer.get(b.owner) ?? 0) + PRODUCTION[b.type]);
    }
    for (const [player, amount] of byPlayer) {
      state.players[player].resources[cell.resource] += amount;
      gains.push({ cell: cell.id, player, resource: cell.resource, amount });
    }
  }
  return gains;
}

/**
 * Roll two dice (rerolling the sums in BOARD.rerollSums) and resolve production.
 * @param {GameState} state
 * @param {Rng} rng
 */
export function rollDice(state, rng) {
  if (state.phase !== 'roll') throw new Error(`Cannot roll in phase ${state.phase}`);
  /** @type {number[]} */
  const rerolled = [];
  let dice;
  for (;;) {
    dice = [rng.int(1, 6), rng.int(1, 6)];
    const sum = dice[0] + dice[1];
    if (!BOARD.rerollSums.includes(sum)) break;
    rerolled.push(sum);
  }
  const sum = dice[0] + dice[1];
  state.dice = dice;
  state.phase = 'actions';
  return { dice, sum, rerolled, gains: produce(state, sum) };
}

/**
 * End the active player's turn: the next player's turn starts (roll the dice next).
 * @param {GameState} state
 */
export function endTurn(state) {
  if (state.phase !== 'actions') throw new Error(`Cannot end the turn in phase ${state.phase}`);
  do state.current = (state.current + 1) % state.playerCount;
  while (state.players[state.current].eliminated);
  state.turn += 1;
  state.phase = 'roll';
  state.dice = null;
  return { player: state.current };
}
