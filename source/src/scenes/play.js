// Hot-seat match: every player takes turns on the same screen.
// Plays need few clicks, and every click that spends cards shows its price first (circles, one per card).
// Setup: each player clicks a free intersection to place their start building (a castle inside, a port on the
// coast). Then, each turn the player clicks the dice and:
// - a road slot (middle of a cell side) or a circle (intersection next to your road) opens "build road" /
//   "build settlement" with its price; a click outside cancels;
// - the ring around a building opens its menu: promote (castle, cannon or port), trade, move a settlement;
//   a rival building in reach opens the building attack form;
// - a cell opens the same menu every time: recruit 1 troop (next to your castle: white rings show how many you
//   can buy in each cell; the menu stays open to click again), move troops, attack. Moving: change the number
//   with − + or the mouse wheel, click a highlighted cell, then Accept (or click it again). Attacking: click a
//   red cell to open the attack form. Click the selected cell again to cancel.
// The rules live in systems/ (pure); this scene wires input, log, sounds and drawing.

import { AUTO_ROLL, BOARD, BOARD_VIEW, DICE, GOLD, LOG_LINES, VIEW } from '../config.js';
import { applyAction, attackBonuses, buildingFight, checkAction, startBuildingAt } from '../systems/actions.js';
import {
  activePoints,
  cellChoices,
  cellMenu,
  moveTo,
  pointChoices,
  recruitSpots,
  roadSlots,
  settlementDestinations,
  sourceTargets
} from '../systems/choices.js';
import { boardOf, troopsOf } from '../systems/state.js';
import { endTurn, newGame, placeStart, rollDice } from '../systems/turn.js';
import { formatMessage, renderPanel } from '../ui/panel.js';
import { createDiceRoll } from '../ui/dice-roll.js';
import { centerOf, flyTokens } from '../ui/fx.js';
import { createHand } from '../ui/hand.js';
import { describeChoice, renderHint, renderPopup } from '../ui/popup.js';
import { boardLayout } from './board-layout.js';
import { drawBoard } from './board-view.js';

/** @typedef {import('../ui/panel.js').Message} Message */
/** @typedef {import('../systems/choices.js').Choice} Choice */
/** @typedef {import('../systems/actions.js').Action} Action */

/** Choices a single click plays without a menu: only the free start building. Everything else shows its price first. */
const DIRECT = ['place-start'];

/** Builds previewed under the pointer (a faded building or road and a price hint). */
const PREVIEW = ['place-start', 'build-settlement', 'build-road'];

/** @param {import('../main.js').Game} game */
export function createPlayScene(game) {
  const panelRoot = /** @type {HTMLElement} */ (document.getElementById('panel'));
  const popupRoot = /** @type {HTMLElement} */ (document.getElementById('popup'));
  const hintRoot = /** @type {HTMLElement} */ (document.getElementById('hint'));
  const bankBar = /** @type {HTMLElement} */ (document.getElementById('bank-bar'));
  const handBar = /** @type {HTMLElement} */ (document.getElementById('hand-bar'));
  const bankEl = /** @type {HTMLElement} */ (bankBar.querySelector('[data-bank]'));
  const hand = createHand(handBar, game.t);
  // The faces shown while the dice roll are only for show: Math.random keeps the seeded dice rng (game.diceRng),
  // which decides the real roll, the same with or without the animation.
  const diceRoll = createDiceRoll({ seconds: DICE.rollSeconds, faceEvery: DICE.faceEvery, randomFace: () => 1 + Math.floor(Math.random() * 6) });
  /** @type {import('../systems/state.js').GameState} */
  let state; // created in enter()
  let playerCount = 2;
  let boardSize = BOARD.defaultSize;

  /** Drawing positions of the current board. */
  const layout = () => boardLayout(state.size);

  const noHighlights = () => ({
    moves: /** @type {number[]} */ ([]),
    attacks: /** @type {number[]} */ ([]),
    points: /** @type {number[]} */ ([]),
    roads: /** @type {number[]} */ ([]),
    recruits: /** @type {{cell: number, count: number}[]} */ ([])
  });

  const ctl = {
    /** Selected cell with your troops. @type {number | null} */ source: null,
    /** Troops picked to move from the selected cell. */ count: 1,
    /** What the selected troops do: move or attack (only those targets light up). @type {'move' | 'attack'} */ mode: 'move',
    /** Settlement being moved. @type {number | null} */ sourcePoint: null,
    /** @type {import('../ui/popup.js').PopupModel | null} */ popup: null,
    /** Game position the popup points at. */ popupAt: { x: 0, y: 0 },
    /** @type {number | null} */ infoCell: null,
    /** @type {Message | null} */ message: null,
    /** @type {Message[]} */ log: [],
    /** What is under the pointer. @type {{cell: number | null, point: number | null, road: number | null}} */
    hover: { cell: null, point: null, road: null },
    /** Last hint shown, to update it only when it changes. */ hintKey: '',
    /** Seconds since the last roll (the rolled numbers pulse on the board for a while). */ rolledAge: 0,
    hl: noHighlights()
  };

  function clearSelection() {
    ctl.source = null;
    ctl.sourcePoint = null;
    ctl.popup = null;
    ctl.message = null;
  }

  /** @param {string} key @param {Record<string, any>} [params] */
  function log(key, params) {
    ctl.log.push({ key, params });
    if (ctl.log.length > LOG_LINES) ctl.log.splice(0, ctl.log.length - LOG_LINES);
  }

  /**
   * Position inside #ui (design CSS pixels, before the stage scale) of a point in game units, moved by `offset`.
   * Screen rectangles are scaled by the stage, so they are divided by its scale.
   */
  function toUi(/** @type {{x: number, y: number}} */ g, offset = { x: 0, y: 0 }) {
    const s = game.stage.scale;
    const canvas = game.view.canvas.getBoundingClientRect();
    const ui = /** @type {HTMLElement} */ (popupRoot.parentElement).getBoundingClientRect();
    return {
      left: (canvas.left - ui.left + (g.x / VIEW.width) * canvas.width) / s + offset.x,
      top: (canvas.top - ui.top + (g.y / VIEW.height) * canvas.height) / s + offset.y
    };
  }

  /** Client position (CSS pixels, for flying tokens) of a point in game units. */
  function toClient(/** @type {{x: number, y: number}} */ g) {
    const canvas = game.view.canvas.getBoundingClientRect();
    return { x: canvas.left + (g.x / VIEW.width) * canvas.width, y: canvas.top + (g.y / VIEW.height) * canvas.height };
  }

  /** Cards and dice under the board. */
  function renderHand() {
    hand.update({
      purse: state.players[state.current].resources,
      canTrade: state.phase === 'actions',
      dice: diceRoll.rolling ? 'rolling' : state.phase === 'roll' ? 'ready' : 'idle',
      faces: diceRoll.rolling ? diceRoll.faces : state.dice,
      canEndTurn: state.phase === 'actions'
    });
  }

  /** Bank trade: the paid cards fly from the hand to the bank, then the gold flies back. @param {Record<string, any>} r */
  function showBankTrade(r) {
    const bank = centerOf(bankEl);
    const arrived = flyTokens({ from: cardsOf(r.player, r.resource), to: bank, color: BOARD_VIEW.colors[/** @type {keyof typeof BOARD_VIEW.colors} */ (r.resource)], count: r.paid, scale: game.stage.scale });
    flyTokens({ from: bank, to: cardsOf(r.player, GOLD), color: BOARD_VIEW.colors.gold, count: r.gold, delay: arrived, scale: game.stage.scale });
  }

  /**
   * Where a player's cards of one resource are on screen (flying tokens leave or land there): the active player's
   * card under the board, or a rival's name in the players list.
   * @param {number} player
   * @param {string} resource
   */
  function cardsOf(player, resource) {
    if (player === state.current) return centerOf(hand.card(resource));
    const row = panelRoot.querySelector(`[data-player="${player}"] b`);
    if (!row) throw new Error(`No players list row for player ${player}`);
    return centerOf(row);
  }

  /**
   * Production: the cards fly from each cell to their owner (the active player's hand, or a rival's name in the
   * players list). Blocked cells pay nothing, so nothing flies from them.
   */
  function showGains(/** @type {{cell: number, player: number, resource: string, amount: number}[]} */ gains) {
    gains.forEach((g, i) => {
      const color = BOARD_VIEW.colors[/** @type {keyof typeof BOARD_VIEW.colors} */ (g.resource)];
      flyTokens({ from: toClient(layout().cellCenter(g.cell)), to: cardsOf(g.player, g.resource), color, count: g.amount, delay: i * 0.15, scale: game.stage.scale });
    });
  }

  /** Troops of the active player in the selected cell. */
  const sourceTroops = () => (ctl.source === null ? 0 : troopsOf(state, ctl.source, state.current));

  /** Recompute highlights and redraw the panel and the popup after any change. */
  function refresh() {
    ctl.hl = noHighlights();
    if (ctl.source !== null && sourceTroops() === 0) ctl.source = null;
    if (ctl.source !== null) ctl.count = Math.max(1, Math.min(ctl.count, sourceTroops()));
    if (ctl.popup?.kind === 'menu' && ctl.popup.compact) Object.assign(ctl.popup, { count: ctl.count, max: sourceTroops() });
    if (ctl.popup?.kind === 'move') {
      // The pending move follows the troop count; it closes if it is no longer possible.
      const action = moveTo(state, ctl.popup.from, ctl.popup.to, ctl.count);
      ctl.popup = action && action.type === 'move' ? { ...ctl.popup, count: action.count, max: sourceTroops() } : null;
    }
    if (ctl.popup?.kind === 'menu' && ctl.popup.cell !== undefined) {
      // A cell menu stays open after a recruit: it follows the cards left (and closes when nothing is left to do).
      const choices = cellMenu(state, ctl.popup.cell);
      ctl.popup = choices.length ? { ...ctl.popup, choices } : null;
    }
    if (ctl.sourcePoint !== null) ctl.hl.points = settlementDestinations(state, ctl.sourcePoint);
    else if (ctl.source !== null) {
      const targets = sourceTargets(state, ctl.source, ctl.count);
      if (ctl.mode === 'move') ctl.hl.moves = targets.moves;
      else ctl.hl.attacks = targets.attacks;
    } else {
      // Building marks only while no troops are selected, so cell clicks never hit them by mistake.
      ctl.hl.points = activePoints(state);
      ctl.hl.roads = roadSlots(state);
      ctl.hl.recruits = recruitSpots(state);
    }
    renderPanel(panelRoot, { state, infoCell: ctl.infoCell, message: ctl.message, log: ctl.log }, game.t);
    renderHand();
    const compact = ctl.popup?.kind === 'menu' && ctl.popup.compact;
    renderPopup(popupRoot, ctl.popup, toUi(ctl.popupAt, compact ? undefined : { x: 16, y: -16 }), state, game.t);
    ctl.hintKey = '-'; // force the hint to refresh (or hide) on the next update
  }

  /** The build the pointer is over (road slot, settlement circle, start building), for its preview. @returns {Action | null} */
  function hoverAction() {
    if (ctl.popup || ctl.sourcePoint !== null || ctl.source !== null) return null;
    if (ctl.hover.road !== null) return { type: 'build-road', edge: ctl.hover.road };
    const choices = ctl.hover.point !== null ? pointChoices(state, ctl.hover.point) : [];
    const [only] = choices;
    return choices.length === 1 && only.kind === 'action' && PREVIEW.includes(only.action.type) ? only.action : null;
  }

  /** The build whose menu is open: its preview stays on the board while the player decides. @returns {Action | null} */
  function pendingBuild() {
    const only = ctl.popup?.kind === 'menu' && ctl.popup.choices.length === 1 ? ctl.popup.choices[0] : null;
    return only?.kind === 'action' && PREVIEW.includes(only.action.type) ? only.action : null;
  }

  /** Small text next to the pointer: what a click there does, and its cost. */
  /**
   * What a click under the pointer can do, for the hint: everything drawn with a white ring or a dashed mark
   * (road slots, building circles and rings, recruit rings, lit move and attack cells, settlement destinations).
   * @returns {import('../ui/popup.js').MenuChoice[]}
   */
  function hintChoices() {
    if (ctl.popup && !(ctl.popup.kind === 'menu' && ctl.popup.compact)) return []; // other popups hide the hint
    const { cell, point, road } = ctl.hover;
    if (ctl.sourcePoint !== null) return point !== null ? [{ kind: 'move-settlement', point: ctl.sourcePoint }] : [];
    if (ctl.source !== null) {
      if (cell === null) return [];
      if (ctl.mode === 'move' && ctl.hl.moves.includes(cell)) {
        const move = moveTo(state, ctl.source, cell, ctl.count);
        return move ? [{ kind: 'action', action: move }] : [];
      }
      if (ctl.mode === 'attack' && ctl.hl.attacks.includes(cell)) return cellChoices(state, ctl.source, cell, ctl.count).filter((c) => c.kind === 'attack');
      return [];
    }
    if (road !== null) return [{ kind: 'action', action: { type: 'build-road', edge: road } }];
    if (point !== null) return pointChoices(state, point);
    if (cell !== null && ctl.hl.recruits.some((r) => r.cell === cell)) return cellMenu(state, cell).filter((c) => !c.disabled);
    return [];
  }

  /** Small label next to the pointer: what a click there can do, and the price of each choice. */
  function updateHint() {
    const choices = hintChoices();
    const key = choices.length ? `${JSON.stringify(choices)}:${game.input.pointer.x | 0}:${game.input.pointer.y | 0}` : '';
    if (key === ctl.hintKey) return;
    ctl.hintKey = key;
    const rows = choices.map((c) => describeChoice(game.t, state, c));
    renderHint(hintRoot, rows, toUi(game.input.pointer, { x: 14, y: 14 }), game.t);
  }

  /** The move being chosen (open move box, or a move target under the pointer), for the ghost troops. */
  function movePreview() {
    if (ctl.source === null && ctl.popup?.kind !== 'move') return null;
    const pending = ctl.popup?.kind === 'move' ? ctl.popup : null;
    const from = pending ? pending.from : /** @type {number} */ (ctl.source);
    const to = pending ? pending.to : ctl.hover.cell;
    if (to === null || (!pending && (ctl.popup?.kind === 'attack' || !ctl.hl.moves.includes(to)))) return null;
    const action = moveTo(state, from, to, ctl.count);
    return action && action.type === 'move' ? { from, to, count: action.count, player: state.current } : null;
  }

  /** @param {Action} action */
  function perform(action) {
    const error = checkAction(state, action);
    if (error) {
      ctl.message = { key: error };
      return false;
    }
    const r = action.type === 'place-start' ? placeStart(state, action.point) : applyAction(state, action, game.diceRng);
    ctl.message = null;
    const player = r.player;
    switch (r.type) {
      case 'place-start':
        log('log.start', { player, building: r.building });
        game.events.emit('building:changed');
        if (r.setupDone) beginTurn();
        break;
      case 'build-road':
        log(r.previousOwner === undefined ? 'log.road' : 'log.road-taken', { player, owner: r.previousOwner });
        game.events.emit('road:built');
        break;
      case 'build-settlement':
        log('log.build', { player });
        game.events.emit('building:changed');
        break;
      case 'move-settlement':
        log(r.previousRoadOwner === player ? 'log.move-settlement' : 'log.move-settlement-road', { player, owner: r.previousRoadOwner });
        game.events.emit('building:changed');
        break;
      case 'promote':
        log('log.promote', { player, building: r.building });
        game.events.emit('building:changed');
        break;
      case 'port-trade':
        log('log.trade', { player, pay: r.paid });
        game.events.emit('building:changed');
        break;
      case 'bank-trade':
        log('log.bank', { player, resource: r.resource, paid: r.paid, gold: r.gold });
        game.events.emit('trade:done');
        showBankTrade(r);
        break;
      case 'recruit':
        log('log.recruit', { player, count: r.count });
        game.events.emit('troops:moved');
        break;
      case 'move':
        log('log.move', { player, count: r.count, cells: r.cells });
        game.events.emit('troops:moved');
        break;
      case 'attack':
        log(r.attackerWins ? 'log.attack-win' : 'log.attack-lose', {
          player,
          owner: r.defender,
          mine: r.attackerTotal,
          theirs: r.defenderTotal,
          lost: r.attackerWins ? r.defenderLost : r.attackerLost
        });
        game.events.emit(r.attackerWins ? 'fight:won' : 'fight:lost', r);
        break;
      case 'attack-building':
        log(r.destroyed ? 'log.siege-win' : 'log.siege-lose', { player, owner: r.defender, building: r.building, mine: r.attackerTotal, theirs: r.defenderTotal, lost: r.troopsLost });
        game.events.emit(r.destroyed ? 'fight:won' : 'fight:lost', r);
        break;
    }
    if (r.goldUsed > 0) log('log.gold-used', { player, gold: r.goldUsed });
    for (const p of r.eliminated ?? []) log('log.eliminated', { player: p });
    if (state.winner !== null) {
      log('log.winner', { player: state.winner });
      game.events.emit('game:over', { winner: state.winner });
      game.scenes.switch(game.sceneList.gameover, { winner: state.winner });
    }
    return true;
  }

  /**
   * Pick the troops of one of your cells (all of them at first) to move or to attack with: only those targets
   * light up. Moving: a compact box on the lower part of the cell holds the troop count (− +); it never blocks the
   * neighbor cells.
   * @param {number} cell
   * @param {'move' | 'attack'} mode
   */
  function select(cell, mode) {
    ctl.source = cell;
    ctl.mode = mode;
    ctl.infoCell = cell;
    const troops = troopsOf(state, cell, state.current);
    ctl.count = troops;
    // Moving: start with the most troops the player can pay to move somewhere, so some destinations light up.
    while (mode === 'move' && ctl.count > 1 && sourceTargets(state, cell, ctl.count).moves.length === 0) ctl.count--;
    ctl.popup = null;
    if (mode !== 'move' || troops < 2) return;
    const rect = layout().cellRect(cell);
    ctl.popup = { kind: 'menu', choices: [], compact: true, count: ctl.count, max: troops };
    ctl.popupAt = { x: rect.x + 4, y: rect.y + rect.h * 0.45 };
  }

  /** After a move: keep moving from the source while troops are left there (to split them), otherwise stop. */
  function afterMove(/** @type {number} */ from) {
    if (troopsOf(state, from, state.current) > 0) select(from, 'move');
    else ctl.source = null;
  }

  /** The menu of a cell (recruit, move troops, attack), next to it. False when there is nothing to do there. */
  function openCellMenu(/** @type {number} */ cell) {
    const choices = cellMenu(state, cell);
    if (!choices.length) return false;
    ctl.popup = { kind: 'menu', choices, cell };
    ctl.popupAt = besideCell(cell);
    return true;
  }

  /** Attack with the troops of a cell: straight to the form when the only target is inside it, otherwise pick a red cell. */
  function startAttack(/** @type {number} */ cell) {
    const { attacks } = sourceTargets(state, cell, troopsOf(state, cell, state.current));
    const inside = cellChoices(state, cell, cell).find((c) => c.kind === 'attack');
    if (attacks.length === 1 && attacks[0] === cell && inside?.kind === 'attack') {
      ctl.count = troopsOf(state, cell, state.current);
      return openAttack(inside);
    }
    select(cell, 'attack');
  }

  /** Point just right of a cell, so a box placed there leaves the cell (and its ghost troops) visible. */
  function besideCell(/** @type {number} */ cell) {
    const r = layout().cellRect(cell);
    return { x: r.x + r.w - 12, y: r.y + 14 };
  }

  /** Show the price of moving the picked troops to `to`, with Accept. Another click picks another destination. */
  function openMove(/** @type {number} */ from, /** @type {number} */ to) {
    ctl.popup = { kind: 'move', from, to, count: ctl.count, max: sourceTroops() };
    ctl.popupAt = besideCell(to);
  }

  /** Move the picked troops (as many as fit) from `from` to `to`. */
  function confirmMove(/** @type {number} */ from, /** @type {number} */ to) {
    ctl.popup = null;
    const action = moveTo(state, from, to, ctl.count);
    if (action && perform(action)) afterMove(from);
  }

  /** @param {Extract<Choice, {kind: 'attack'}>} choice */
  function openAttack(choice) {
    const defender = choice.enemies[0];
    const max = troopsOf(state, choice.from, state.current);
    const inside = choice.from === choice.target; // from inside, every troop fights
    const helpers = inside ? 0 : troopsOf(state, choice.target, state.current);
    ctl.popup = { ...choice, defender, count: inside ? max : Math.min(ctl.count, max), max, helpers, ...attackBonuses(state, choice.target, defender) };
    ctl.popupAt = besideCell(choice.target);
  }

  /** @param {Extract<Choice, {kind: 'attack-building'}>} choice */
  function openBuildingAttack(choice) {
    ctl.popup = { kind: 'attack-building', target: choice.target, building: state.buildings[choice.target].type, ...buildingFight(state, choice.target) };
    ctl.popupAt = layout().pointPos(choice.target);
  }

  /** The attacked building and the attacker's buildings that join the attack (white rings). */
  function buildingAttackRings(/** @type {number} */ target) {
    return [target, ...boardOf(state).pointNeighbors(target).filter((p) => state.buildings[p]?.owner === state.current)];
  }

  /** @param {import('../ui/popup.js').MenuChoice} choice */
  function runChoice(choice) {
    if (choice.disabled) return;
    const menuCell = ctl.popup?.kind === 'menu' ? ctl.popup.cell : undefined;
    ctl.popup = null;
    if (choice.kind === 'attack') return openAttack(choice);
    if (choice.kind === 'attack-building') return openBuildingAttack(choice);
    if (choice.kind === 'move-troops') return select(choice.cell, 'move');
    if (choice.kind === 'attack-from') return startAttack(choice.cell);
    if (choice.kind === 'move-settlement') {
      ctl.source = null;
      ctl.sourcePoint = choice.point;
      return;
    }
    const { action } = choice;
    if (!perform(action)) return;
    if (action.type === 'move') afterMove(action.from);
    // Recruiting keeps the cell menu open: one more click, one more troop.
    if (action.type === 'recruit' && menuCell !== undefined) openCellMenu(menuCell);
  }

  /** Choices of a click: play it at once when it is a single cheap one, open its form, or list them. @param {Choice[]} choices @param {{x: number, y: number}} at */
  function offer(choices, at) {
    const [only] = choices;
    if (choices.length === 1 && only.kind === 'action' && DIRECT.includes(only.action.type)) return void perform(only.action);
    if (choices.length === 1 && only.kind === 'attack-building') return openBuildingAttack(only);
    ctl.popup = { kind: 'menu', choices };
    ctl.popupAt = at;
  }

  /** @param {ReturnType<import('./board-layout.js').Layout['hitTest']>} hit */
  function onBoardClick(hit) {
    if (ctl.popup) {
      const pending = ctl.popup.kind === 'move' ? ctl.popup : null;
      const passive = pending || (ctl.popup.kind === 'menu' && ctl.popup.compact);
      ctl.popup = null; // a click outside the popup closes it
      if (pending && hit.cell === pending.to) return confirmMove(pending.from, pending.to); // second click on the destination accepts
      if (!passive) return; // compact and move boxes do not block the board: the click also plays
    }
    ctl.message = null;
    const circle = hit.pointDistance <= BOARD_VIEW.pointPick && ctl.hl.points.includes(hit.point) ? hit.point : null;
    if (ctl.sourcePoint !== null) {
      if (circle !== null) perform({ type: 'move-settlement', from: ctl.sourcePoint, to: circle });
      ctl.sourcePoint = null;
      return;
    }
    if (circle !== null) return offer(pointChoices(state, circle), layout().pointPos(circle));
    const road = hit.edgeDistance <= BOARD_VIEW.edgePick && ctl.hl.roads.includes(hit.edge) ? hit.edge : null;
    if (road !== null) return offer([{ kind: 'action', action: { type: 'build-road', edge: road } }], layout().edgeMid(road));
    if (state.phase !== 'actions') {
      ctl.infoCell = hit.cell;
      return;
    }

    const cell = hit.cell;
    if (ctl.source !== null) {
      // Troops picked: a lit cell moves them (move box) or attacks (attack form); any other click cancels.
      const wanted = (/** @type {Choice} */ c) => (ctl.mode === 'move' ? c.kind === 'action' && c.action.type === 'move' : c.kind === 'attack');
      const [only] = cell === null ? [] : cellChoices(state, ctl.source, cell, ctl.count).filter(wanted);
      if (only?.kind === 'action' && only.action.type === 'move') return openMove(only.action.from, only.action.to);
      if (only?.kind === 'attack') return openAttack(only);
      ctl.source = null;
      return;
    }
    if (cell === null) return;
    ctl.infoCell = cell; // the panel shows the cell details too
    openCellMenu(cell);
  }

  function roll() {
    if (state.phase !== 'roll') return;
    const r = rollDice(state, game.diceRng);
    log('log.roll', { player: state.current, a: r.dice[0], b: r.dice[1], sum: r.sum });
    if (r.rerolled.length) log('log.rerolled', { sums: r.rerolled });
    for (const g of r.gains) log('log.gain', { player: g.player, amount: g.amount, resource: g.resource });
    if (r.gains.length === 0) log('log.no-gain');
    ctl.rolledAge = 0;
    showGains(r.gains);
    game.events.emit('dice:rolled', r);
  }

  function beginTurn() {
    log('log.turn', { turn: state.turn, player: state.current });
    if (AUTO_ROLL) roll();
  }

  function finishTurn() {
    if (state.phase !== 'actions') return;
    clearSelection();
    ctl.infoCell = null;
    endTurn(state);
    beginTurn();
  }

  /** Panel and popup buttons (data-action), merged into game.actions by main.js. Each refreshes the view. */
  /** @type {Record<string, (button: HTMLElement) => void>} */
  const actions = {
    /** Click on the dice: they roll for DICE.rollSeconds, then the real roll happens (see update). */
    roll: () => {
      if (state.phase === 'roll') diceRoll.start();
    },
    'end-turn': finishTurn,
    /** Bank trade: BANK_TRADE.give cards of the button's resource for gold. */
    bank: (button) => {
      perform({ type: 'bank-trade', resource: button.dataset.resource ?? '' });
    },
    /** Test mode checkbox: every action is free while it is on. */
    'free-play': (box) => {
      state.freePlay = box instanceof HTMLInputElement ? box.checked : !state.freePlay;
      log(state.freePlay ? 'log.free-play-on' : 'log.free-play-off');
    },
    choose: (button) => {
      if (ctl.popup?.kind !== 'menu') return;
      const choice = ctl.popup.choices[Number(button.dataset.index)];
      if (choice) runChoice(choice);
    },
    'move-count': (button) => {
      ctl.count += Number(button.dataset.delta);
    },
    'confirm-move': () => {
      if (ctl.popup?.kind === 'move') confirmMove(ctl.popup.from, ctl.popup.to);
    },
    count: (button) => {
      if (ctl.popup?.kind !== 'attack' || ctl.popup.from === ctl.popup.target) return;
      ctl.popup.count = Math.max(1, Math.min(ctl.popup.max, ctl.popup.count + Number(button.dataset.delta)));
    },
    defender: (button) => {
      if (ctl.popup?.kind !== 'attack') return;
      const defender = Number(button.dataset.player);
      ctl.popup = { ...ctl.popup, defender, ...attackBonuses(state, ctl.popup.target, defender) };
    },
    cancel: () => {
      ctl.popup = null;
    },
    fight: () => {
      if (ctl.popup?.kind !== 'attack') return;
      const { from, target, defender, count } = ctl.popup;
      ctl.popup = null;
      ctl.source = null;
      perform({ type: 'attack', from, target, defender, count });
    },
    'fight-building': () => {
      if (ctl.popup?.kind !== 'attack-building') return;
      const { target } = ctl.popup;
      ctl.popup = null;
      perform({ type: 'attack-building', target });
    }
  };
  for (const [name, run] of Object.entries(actions)) {
    actions[name] = (button) => {
      if (game.scenes.current?.name !== 'play') return;
      run(button);
      if (game.scenes.current?.name === 'play') refresh();
    };
  }

  // The panel is built in JS, so it is redrawn when the language changes.
  game.i18n.onChange(() => {
    hand.rebuild();
    if (state && !panelRoot.hidden) refresh();
  });

  /** A fake hit on an intersection, a road slot or a cell, for automated checks. */
  const fakeHit = (/** @type {{point?: number, edge?: number, cell?: number}} */ at) => ({
    cell: at.cell ?? null,
    point: at.point ?? 0,
    pointDistance: at.point === undefined ? Infinity : 0,
    edge: at.edge ?? 0,
    edgeDistance: at.edge === undefined ? Infinity : 0
  });

  // Automated checks (and a remote seat) can act through window.__game.play.
  game.debug.expose('play', {
    act: (/** @type {Action} */ action) => {
      const ok = perform(action);
      if (game.scenes.current?.name === 'play') refresh();
      return ok ? null : ctl.message?.key;
    },
    /** Roll at once, without the dice animation. */
    roll: () => {
      diceRoll.cancel();
      roll();
      refresh();
    },
    endTurn: () => actions['end-turn'](panelRoot),
    /** Click an intersection ({point}), a road slot ({edge}) or a cell ({cell}). */
    click: (/** @type {{point?: number, edge?: number, cell?: number}} */ at) => {
      onBoardClick(fakeHit(at));
      if (game.scenes.current?.name === 'play') refresh();
    },
    choose: (/** @type {number} */ index) => {
      const button = document.createElement('button');
      button.dataset.index = String(index);
      actions.choose(button);
    },
    /** Press a popup or panel button by its data-action. */
    press: (/** @type {string} */ name) => actions[name]?.(panelRoot),
    setCount: (/** @type {number} */ n) => {
      ctl.count = n;
      refresh();
    },
    state: () => state
  });

  return {
    name: 'play',
    actions,
    enter(/** @type {{players?: number, size?: number} | undefined} */ data) {
      playerCount = data?.players ?? playerCount;
      boardSize = data?.size ?? boardSize;
      state = newGame(game.rng, playerCount, boardSize);
      ctl.log = [];
      ctl.infoCell = null;
      clearSelection();
      game.ui.show(null);
      diceRoll.cancel();
      panelRoot.hidden = false;
      bankBar.hidden = false;
      handBar.hidden = false;
      log('log.setup');
      refresh();
    },
    exit() {
      diceRoll.cancel();
      panelRoot.hidden = true;
      bankBar.hidden = true;
      handBar.hidden = true;
      ctl.popup = null;
      renderPopup(popupRoot, null, { left: 0, top: 0 }, state, game.t);
      renderHint(hintRoot, [], { left: 0, top: 0 }, game.t);
    },
    update(/** @type {number} */ dt) {
      const { input } = game;
      ctl.rolledAge += dt;
      if (diceRoll.update(dt)) {
        roll();
        refresh();
      } else if (diceRoll.rolling) renderHand();
      if (input.pressed('pause')) {
        if (ctl.popup || ctl.sourcePoint !== null || ctl.source !== null) {
          clearSelection();
          refresh();
        } else {
          game.scenes.push(game.sceneList.pause);
        }
        return;
      }
      const hit = layout().hitTest(input.pointer.x, input.pointer.y);
      const point = hit.pointDistance <= BOARD_VIEW.pointPick && ctl.hl.points.includes(hit.point) ? hit.point : null;
      const road = point === null && hit.edgeDistance <= BOARD_VIEW.edgePick && ctl.hl.roads.includes(hit.edge) ? hit.edge : null;
      ctl.hover = { cell: hit.cell, point, road };
      // Mouse wheel: scroll up for more troops, down for fewer.
      if (input.pointer.wheel !== 0 && ctl.source !== null) {
        ctl.count -= input.pointer.wheel;
        refresh();
      }
      if (input.pointer.pressed) {
        onBoardClick(hit);
        if (game.scenes.current?.name === 'play') refresh();
      }
      updateHint();
    },
    render(/** @type {CanvasRenderingContext2D} */ ctx) {
      // The build under the pointer, or the one whose menu is open, is drawn faded (a building or a road).
      const preview = hoverAction() ?? pendingBuild();
      const ghost =
        preview && (preview.type === 'place-start' || preview.type === 'build-settlement')
          ? { point: preview.point, type: preview.type === 'place-start' ? startBuildingAt(state, preview.point) : /** @type {const} */ ('settlement') }
          : null;
      const pending = ctl.popup?.kind === 'attack' || ctl.popup?.kind === 'move' ? ctl.popup : null;
      const targetCell = ctl.popup?.kind === 'attack' ? ctl.popup.target : ctl.popup?.kind === 'move' ? ctl.popup.to : null;
      drawBoard(ctx, state, {
        ...ctl.hl,
        preview: movePreview(),
        source: pending ? pending.from : ctl.source,
        sourcePoint: ctl.sourcePoint,
        rings: ctl.popup?.kind === 'attack-building' ? buildingAttackRings(ctl.popup.target) : [],
        selectedCell: targetCell ?? (ctl.infoCell !== ctl.source ? ctl.infoCell : null),
        hoverCell: ctl.hover.cell,
        hoverPoint: ctl.hover.point,
        hoverRoad: preview?.type === 'build-road' ? preview.edge : ctl.hover.road,
        recruits: ctl.hl.recruits,
        ghost,
        rolled: state.dice && !diceRoll.rolling ? { sum: state.dice[0] + state.dice[1], age: ctl.rolledAge } : null
      });
    },
    debugState() {
      return {
        phase: state.phase,
        current: state.current,
        turn: state.turn,
        dice: state.dice,
        rolling: diceRoll.rolling,
        source: ctl.source,
        count: ctl.count,
        popup: ctl.popup?.kind ?? null,
        message: ctl.message?.key ?? null,
        winner: state.winner,
        players: state.players.map((p) => ({ ...p.resources, eliminated: p.eliminated })),
        troops: state.players.map((p) => state.cells.reduce((s, c) => s + c.troops[p.id], 0)),
        buildings: Object.keys(state.buildings).length,
        roads: Object.keys(state.roads).length,
        lastLog: ctl.log.slice(-3).map((m) => formatMessage(game.t, m))
      };
    }
  };
}
