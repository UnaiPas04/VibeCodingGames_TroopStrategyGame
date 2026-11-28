// Player actions (pure): validation and effects of every action.
// checkAction() returns null or an i18n error key; applyAction() applies a valid action and returns
// a result for the log. Missing resources are paid with gold, 1:1, automatically (except trades).
// Rules: docs/trial-rules.md; costs in config.js (COSTS).

import { BANK_TRADE, BOARD, COSTS, GOLD, MOVE, PORT_TRADE, RESOURCES, ROADS, TROOPS } from '../config.js';
import { buildingBonus, resolveFight } from './combat.js';
import {
  alivePlayers,
  boardOf,
  buildingAt,
  buildingsOf,
  canPay,
  canPayWithGold,
  cellTouchesOwnBuilding,
  emptyPurse,
  freeSlots,
  pay,
  payWithGold,
  roadAt,
  touchesOwnRoad,
  troopsOf
} from './state.js';

/** @typedef {'castle' | 'cannon' | 'port'} Promotion */

/**
 * @typedef {{type: 'place-start', point: number}
 *   | {type: 'build-road', edge: number}
 *   | {type: 'build-settlement', point: number}
 *   | {type: 'move-settlement', from: number, to: number}
 *   | {type: 'promote', point: number, to: Promotion}
 *   | {type: 'port-trade', point: number, pay: Record<string, number>}
 *   | {type: 'bank-trade', resource: string}
 *   | {type: 'recruit', cell: number}
 *   | {type: 'move', from: number, to: number, count: number}
 *   | {type: 'attack', from: number, target: number, defender: number, count: number}
 *   | {type: 'attack-building', target: number}} Action
 */

/** @typedef {import('./state.js').GameState} GameState */

/** Promotions allowed at an intersection: castles inside, ports on the coast (and corners), cannons anywhere. @returns {Promotion[]} */
export const promotionsAt = (/** @type {GameState} */ state, /** @type {number} */ point) => (boardOf(state).pointKind(point) === 'inner' ? ['castle', 'cannon'] : ['cannon', 'port']);

/**
 * Grain to move some troops some cells: troops x cells x MOVE.grainPerTroopCell, rounded up.
 * @param {number} count
 * @param {number} cells
 * @returns {Record<string, number>}
 */
export function moveCost(count, cells) {
  return { grain: Math.ceil(count * cells * MOVE.grainPerTroopCell) };
}

/**
 * Cost of an action (the start castle is free; trades are paid with cards, not here).
 * @param {GameState} state
 * @param {Action} action
 * @returns {Record<string, number>}
 */
export function costOf(state, action) {
  const B = boardOf(state);
  switch (action.type) {
    case 'build-road':
      return COSTS.road;
    case 'build-settlement':
      return COSTS.settlement;
    case 'move-settlement':
      return COSTS.moveSettlement;
    case 'promote':
      return COSTS[action.to] ?? {};
    case 'recruit':
      return COSTS.recruit;
    case 'move':
      return moveCost(action.count, B.isCell(action.from) && B.isCell(action.to) ? B.cellDistance(action.from, action.to) : 0);
    case 'attack':
      return COSTS.attack;
    case 'attack-building':
      return COSTS.attackBuilding;
    default:
      return {};
  }
}

/** What the active player really pays: nothing in free play (test mode), otherwise costOf. */
const priceOf = (/** @type {GameState} */ state, /** @type {Action} */ action) => (state.freePlay ? {} : costOf(state, action));

/** Resources a port can trade: those of the normal cells it touches. */
export const portGoods = (/** @type {GameState} */ state, /** @type {number} */ point) =>
  [...new Set(boardOf(state).pointCells(point).map((c) => state.cells[c].resource))].filter((r) => RESOURCES.includes(/** @type {any} */ (r)));

/**
 * Every way to pay a port trade with the port's goods (e.g. 2 wood, 2 stone, 1 wood + 1 stone).
 * @param {GameState} state
 * @param {number} point
 * @returns {Record<string, number>[]}
 */
export function portTradeOptions(state, point) {
  const goods = portGoods(state, point);
  /** @type {Record<string, number>[]} */
  const options = [];
  /** @param {number} index @param {number} left @param {Record<string, number>} acc */
  const walk = (index, left, acc) => {
    if (index === goods.length - 1) {
      options.push({ ...acc, [goods[index]]: left });
      return;
    }
    for (let n = left; n >= 0; n--) walk(index + 1, left - n, n > 0 ? { ...acc, [goods[index]]: n } : acc);
  };
  if (goods.length > 0) walk(0, PORT_TRADE.give, {});
  return options.map((o) => Object.fromEntries(Object.entries(o).filter(([, n]) => n > 0)));
}

/**
 * True if a road on the edge would connect: one of its ends has the player's building, or one of their roads
 * and no rival building (a rival building blocks the way: your roads reach it, but do not go on past it).
 */
function connectsRoad(/** @type {GameState} */ state, /** @type {number} */ player, /** @type {number} */ edge) {
  return boardOf(state).edgeEnds(edge).some((p) => {
    const building = buildingAt(state, p);
    return building ? building.owner === player : touchesOwnRoad(state, player, p);
  });
}

/** True if one of the player's castles stands on a corner of the cell (they can recruit there). */
export const touchesOwnCastle = (/** @type {GameState} */ state, /** @type {number} */ player, /** @type {number} */ cell) =>
  boardOf(state).cellCorners(cell).some((p) => state.buildings[p]?.type === 'castle' && state.buildings[p].owner === player);

/**
 * Troops a move of `wanted` troops actually carries: no more than the source has or the destination fits.
 * @param {GameState} state
 * @param {number} wanted
 * @param {number} from
 * @param {number} to
 */
export function fittingCount(state, wanted, from, to) {
  return Math.max(0, Math.min(wanted, troopsOf(state, from, state.current), freeSlots(state, to)));
}

/** Building bonuses in a troop fight: the attacker's attack and the defender's defense, on the 4 corners of the attacked cell. */
export function attackBonuses(/** @type {GameState} */ state, /** @type {number} */ target, /** @type {number} */ defender) {
  const points = boardOf(state).cellCorners(target);
  return {
    attackerBonus: buildingBonus(state.buildings, state.current, points, 'attack'),
    defenderBonus: buildingBonus(state.buildings, defender, points, 'defense')
  };
}

/**
 * Both sides of an attack on the rival building at `target`, without the dice.
 * Attacker: attack of their buildings on its 4 neighboring intersections + their troops in the cells around it.
 * Defender: defense of the building + defense of their buildings on its neighboring intersections + their troops around it.
 * Troops are counted, and worth TROOPS.fightValue each in the totals.
 * @param {GameState} state
 * @param {number} target
 */
export function buildingFight(state, target) {
  const attacker = state.current;
  const defender = state.buildings[target].owner;
  const B = boardOf(state);
  const neighbors = B.pointNeighbors(target);
  const cells = B.pointCells(target);
  const count = (/** @type {number} */ player) => cells.reduce((sum, c) => sum + troopsOf(state, c, player), 0);
  return {
    defender,
    attackerBuildings: buildingBonus(state.buildings, attacker, neighbors, 'attack'),
    defenderBuildings: buildingBonus(state.buildings, defender, [target, ...neighbors], 'defense'),
    attackerTroops: count(attacker),
    defenderTroops: count(defender)
  };
}

/** True if the player can reach a rival building: one of their buildings next to it, or their troops around it. */
function reachesBuilding(/** @type {GameState} */ state, /** @type {number} */ player, /** @type {number} */ target) {
  const B = boardOf(state);
  return B.pointNeighbors(target).some((p) => buildingAt(state, p)?.owner === player) || B.pointCells(target).some((c) => troopsOf(state, c, player) > 0);
}

/**
 * The free start building placed at an intersection: a castle inside the board, a port on the coast (or a corner).
 * @returns {'castle' | 'port'}
 */
export const startBuildingAt = (/** @type {GameState} */ state, /** @type {number} */ point) =>
  boardOf(state).pointKind(point) === 'inner' ? 'castle' : 'port';

/** True if a start building at `point` would share no cell with any building. */
function spacedStart(/** @type {GameState} */ state, /** @type {number} */ point) {
  const B = boardOf(state);
  return Object.keys(state.buildings).every((p) => !B.pointsShareCell(point, Number(p)));
}

/** True if the board layout forbids start buildings at the intersection (BOARD.layouts[size].noStart: the 4 x 4 center). */
const startForbidden = (/** @type {GameState} */ state, /** @type {number} */ point) =>
  (BOARD.layouts[state.size].noStart ?? []).some(([row, col]) => boardOf(state).pointId(row, col) === point);

/** True if some free intersection for the same start building (castle or port) still keeps start buildings apart. */
function spacedStartLeft(/** @type {GameState} */ state, /** @type {'castle' | 'port'} */ type) {
  const B = boardOf(state);
  for (let p = 0; p < B.pointCount; p++) {
    if (startBuildingAt(state, p) === type && !buildingAt(state, p) && !startForbidden(state, p) && spacedStart(state, p)) return true;
  }
  return false;
}

/** @param {unknown} n */
const isCount = (n) => Number.isInteger(n) && /** @type {number} */ (n) >= 1;

/**
 * Validate an action for the active player.
 * @param {GameState} state
 * @param {Action} action
 * @returns {string | null} null if valid, otherwise an i18n error key.
 */
export function checkAction(state, action) {
  const B = boardOf(state);
  if (state.phase === 'over') return 'error.game-over';
  if (action.type === 'place-start') {
    if (state.phase !== 'setup' || !B.isPoint(action.point)) return 'error.invalid-target';
    if (buildingAt(state, action.point)) return 'error.point-taken';
    if (startForbidden(state, action.point)) return 'error.start-center';
    // Start buildings (a castle inside, a port on the coast) share no cell (no neighbors, no diagonals): nobody
    // recruits next to a rival's start castle. On small boards the spaced places inside can run out: then any free
    // inner intersection will do (and the same for the coast).
    if (!spacedStart(state, action.point) && spacedStartLeft(state, startBuildingAt(state, action.point))) return 'error.start-too-close';
    return null;
  }
  if (state.phase === 'setup') return 'error.place-start-first';
  if (state.phase !== 'actions') return 'error.roll-first';
  const me = state.current;
  const purse = state.players[me].resources;
  const affordable = () => (canPayWithGold(purse, priceOf(state, action)) ? null : 'error.cannot-pay');

  switch (action.type) {
    case 'build-road':
      if (!B.isEdge(action.edge)) return 'error.invalid-target';
      if (roadAt(state, action.edge) === me || (!ROADS.overRival && roadAt(state, action.edge) !== undefined)) return 'error.road-taken';
      if (!connectsRoad(state, me, action.edge)) return 'error.road-not-connected';
      return affordable();
    case 'build-settlement':
      if (!B.isPoint(action.point)) return 'error.invalid-target';
      if (buildingAt(state, action.point)) return 'error.point-taken';
      if (!touchesOwnRoad(state, me, action.point)) return 'error.need-road';
      return affordable();
    case 'move-settlement': {
      if (!B.isPoint(action.from) || !B.isPoint(action.to)) return 'error.invalid-target';
      const b = buildingAt(state, action.from);
      if (!b || b.type !== 'settlement' || b.owner !== me) return 'error.not-your-settlement';
      if (!B.pointNeighbors(action.from).includes(action.to)) return 'error.not-neighbor';
      if (roadAt(state, /** @type {number} */ (B.edgeBetween(action.from, action.to))) === undefined) return 'error.need-road-there';
      if (buildingAt(state, action.to)) return 'error.point-taken';
      return affordable();
    }
    case 'promote': {
      if (!B.isPoint(action.point)) return 'error.invalid-target';
      const b = buildingAt(state, action.point);
      if (!b || b.type !== 'settlement' || b.owner !== me) return 'error.not-your-settlement';
      if (!promotionsAt(state, action.point).includes(action.to)) return 'error.bad-promotion';
      return affordable();
    }
    case 'port-trade': {
      if (!B.isPoint(action.point)) return 'error.invalid-target';
      const b = buildingAt(state, action.point);
      if (!b || b.type !== 'port' || b.owner !== me) return 'error.not-your-port';
      const goods = portGoods(state, action.point);
      const entries = Object.entries(action.pay ?? {});
      const total = entries.reduce((sum, [, n]) => sum + n, 0);
      const valid = entries.every(([r, n]) => goods.includes(r) && Number.isInteger(n) && n >= 0);
      if (!valid || total !== PORT_TRADE.give) return 'error.bad-goods';
      return canPay(purse, action.pay) ? null : 'error.cannot-pay';
    }
    case 'bank-trade': // BANK_TRADE.give cards of one resource for gold, paid with those cards (never with gold)
      if (!RESOURCES.includes(/** @type {any} */ (action.resource))) return 'error.invalid-target';
      return purse[action.resource] >= BANK_TRADE.give ? null : 'error.cannot-pay';
    case 'recruit':
      if (!B.isCell(action.cell)) return 'error.invalid-target';
      if (!touchesOwnCastle(state, me, action.cell)) return 'error.no-castle';
      if (freeSlots(state, action.cell) < 1) return 'error.cell-full';
      return affordable();
    case 'move': {
      if (!B.isCell(action.from) || !B.isCell(action.to) || action.from === action.to) return 'error.invalid-target';
      if (B.cellDistance(action.from, action.to) > MOVE.maxCells) return 'error.too-far';
      if (!isCount(action.count)) return 'error.bad-count';
      if (troopsOf(state, action.from, me) < action.count) return 'error.not-enough-troops';
      if (!cellTouchesOwnBuilding(state, me, action.to)) return 'error.move-needs-building';
      if (freeSlots(state, action.to) < action.count) return 'error.cell-full';
      return affordable();
    }
    case 'attack': {
      const { from, target, defender, count } = action;
      if (!B.isCell(from) || !B.isCell(target)) return 'error.invalid-target';
      const inside = from === target;
      if (!inside && !B.areNeighbors(from, target)) return 'error.not-neighbor';
      if (!Number.isInteger(defender) || defender === me || !state.players[defender] || troopsOf(state, target, defender) < 1) {
        return 'error.no-defender';
      }
      if (!isCount(count) || count > troopsOf(state, from, me)) return 'error.not-enough-troops';
      if (inside && count !== troopsOf(state, from, me)) return 'error.inside-all'; // from inside, every troop fights
      return affordable();
    }
    case 'attack-building': {
      if (!B.isPoint(action.target)) return 'error.invalid-target';
      const target = buildingAt(state, action.target);
      if (!target || target.owner === me) return 'error.no-rival-building';
      if (!reachesBuilding(state, me, action.target)) return 'error.building-out-of-reach';
      return affordable();
    }
    default:
      return 'error.unknown-action';
  }
}

/**
 * Apply a valid action for the active player. Throws if the action is not valid.
 * The setup placement does not pass the turn: placeStart in turn.js does.
 * @param {GameState} state
 * @param {Action} action
 * @param {{int: (min: number, max: number) => number}} [rng] Dice for the fights.
 * @returns {Record<string, any>} What happened, for the log and sounds. Always has `type`, `player`, `goldUsed` and `eliminated`.
 */
export function applyAction(state, action, rng) {
  const B = boardOf(state);
  const error = checkAction(state, action);
  if (error) throw new Error(`Invalid action ${JSON.stringify(action)}: ${error}`);
  const me = state.current;
  const purse = state.players[me].resources;
  const trade = action.type === 'port-trade' || action.type === 'bank-trade';
  const goldUsed = trade ? 0 : payWithGold(purse, priceOf(state, action));
  const dice = () => {
    if (!rng) throw new Error(`${action.type} needs dice`);
    return rng;
  };

  /** @type {Record<string, any>} */
  let result = {};
  switch (action.type) {
    case 'place-start':
      state.buildings[action.point] = { type: startBuildingAt(state, action.point), owner: me };
      result = { point: action.point, building: state.buildings[action.point].type };
      break;
    case 'build-road': {
      const previousOwner = state.roads[action.edge]; // a rival's, when building over their road
      state.roads[action.edge] = me;
      result = { edge: action.edge, previousOwner };
      break;
    }
    case 'build-settlement':
      state.buildings[action.point] = { type: 'settlement', owner: me };
      result = { point: action.point };
      break;
    case 'move-settlement': {
      const edge = /** @type {number} */ (B.edgeBetween(action.from, action.to));
      const previousRoadOwner = state.roads[edge];
      state.buildings[action.to] = state.buildings[action.from];
      delete state.buildings[action.from];
      state.roads[edge] = me; // the road it travels along becomes the mover's
      result = { from: action.from, to: action.to, edge, previousRoadOwner };
      break;
    }
    case 'promote':
      state.buildings[action.point].type = action.to;
      result = { point: action.point, building: action.to };
      break;
    case 'port-trade':
      pay(purse, action.pay);
      purse[GOLD] += PORT_TRADE.gold;
      result = { point: action.point, paid: action.pay, gold: PORT_TRADE.gold };
      break;
    case 'bank-trade':
      purse[action.resource] -= BANK_TRADE.give;
      purse[GOLD] += BANK_TRADE.gold;
      result = { resource: action.resource, paid: BANK_TRADE.give, gold: BANK_TRADE.gold };
      break;
    case 'recruit': {
      const count = Math.min(TROOPS.recruitBatch, freeSlots(state, action.cell));
      state.cells[action.cell].troops[me] += count;
      result = { cell: action.cell, count };
      break;
    }
    case 'move':
      state.cells[action.from].troops[me] -= action.count;
      state.cells[action.to].troops[me] += action.count;
      result = { from: action.from, to: action.to, count: action.count, cells: B.cellDistance(action.from, action.to) };
      break;
    case 'attack':
      result = troopFight(state, action, dice());
      break;
    case 'attack-building':
      result = buildingAttack(state, action, dice());
      break;
  }
  return { type: action.type, player: me, goldUsed, ...result, eliminated: eliminateBeaten(state) };
}

/**
 * Troops attack a cell: from a neighboring cell (the attacker's troops already inside join the fight),
 * or from inside the cell itself (all of them fight). Each side: troops x TROOPS.fightValue + a die, plus
 * the attack (attacker) or defense (defender) of their buildings on the attacked cell's corners; the
 * defender wins ties. A win kills the defender's troops there and moves the outside attackers in (as many
 * as fit); a loss kills every attacking troop, inside and outside.
 * @param {GameState} state
 * @param {Extract<Action, {type: 'attack'}>} action
 * @param {{int: (min: number, max: number) => number}} rng
 */
function troopFight(state, { from, target, defender, count }, rng) {
  const me = state.current;
  const inside = from === target;
  const helpers = inside ? 0 : troopsOf(state, target, me); // own troops already in the attacked cell
  const defenderTroops = troopsOf(state, target, defender);
  const fight = {
    attackerTroops: (count + helpers) * TROOPS.fightValue,
    defenderTroops: defenderTroops * TROOPS.fightValue,
    ...attackBonuses(state, target, defender),
    attackerDie: rng.int(1, 6),
    defenderDie: rng.int(1, 6)
  };
  const outcome = resolveFight(fight);
  let moved = 0;
  if (outcome.attackerWins) {
    state.cells[target].troops[defender] = 0;
    moved = inside ? 0 : Math.min(count, freeSlots(state, target));
    state.cells[from].troops[me] -= moved;
    state.cells[target].troops[me] += moved;
  } else {
    state.cells[from].troops[me] -= count;
    state.cells[target].troops[me] = 0; // the ones inside fall too
  }
  return {
    from,
    target,
    defender,
    inside,
    helpers,
    ...fight,
    ...outcome,
    moved,
    attackerLost: outcome.attackerWins ? 0 : count + helpers,
    defenderLost: outcome.attackerWins ? defenderTroops : 0
  };
}

/**
 * Attack on a rival building (see buildingFight for both totals); the defender wins ties.
 * Win: the building is destroyed and the defender loses TROOPS.siegeLoss troops in each cell around it.
 * Loss: the attacker loses TROOPS.siegeLoss troops in each cell around it; their buildings stay.
 * @param {GameState} state
 * @param {Extract<Action, {type: 'attack-building'}>} action
 * @param {{int: (min: number, max: number) => number}} rng
 */
function buildingAttack(state, { target }, rng) {
  const f = buildingFight(state, target);
  const building = state.buildings[target].type;
  const outcome = resolveFight({
    attackerTroops: f.attackerTroops * TROOPS.fightValue,
    attackerBonus: f.attackerBuildings,
    defenderTroops: f.defenderTroops * TROOPS.fightValue,
    defenderBonus: f.defenderBuildings,
    attackerDie: rng.int(1, 6),
    defenderDie: rng.int(1, 6)
  });
  const loser = outcome.attackerWins ? f.defender : state.current;
  let troopsLost = 0;
  for (const c of boardOf(state).pointCells(target)) {
    const lost = Math.min(TROOPS.siegeLoss, state.cells[c].troops[loser]);
    state.cells[c].troops[loser] -= lost;
    troopsLost += lost;
  }
  if (outcome.attackerWins) delete state.buildings[target];
  return { target, ...f, ...outcome, building, destroyed: outcome.attackerWins, troopsLost };
}

/**
 * Players who have no building left are out: their troops, roads and cards go. When one player is
 * left with buildings, they win.
 * @param {GameState} state
 * @returns {number[]} Players eliminated now.
 */
export function eliminateBeaten(state) {
  if (state.phase === 'setup') return [];
  /** @type {number[]} */
  const out = [];
  for (const p of state.players) {
    if (p.eliminated || buildingsOf(state, p.id).length > 0) continue;
    p.eliminated = true;
    p.resources = emptyPurse();
    for (const cell of state.cells) cell.troops[p.id] = 0;
    for (const [edge, owner] of Object.entries(state.roads)) if (owner === p.id) delete state.roads[Number(edge)];
    out.push(p.id);
  }
  const alive = alivePlayers(state);
  if (alive.length <= 1) {
    state.phase = 'over';
    state.winner = alive[0] ?? null;
  }
  return out;
}

