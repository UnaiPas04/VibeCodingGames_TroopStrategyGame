// Popup menu (HTML) shown next to the click, so a play needs little mouse travel.
// It lists the choices of that click, or a form: move troops (price and Accept), troop attack, building
// attack. Prices are rows of colored circles, one per card (gold circles for gold). Buttons use data-action
// (handled by the play scene).

import { BOARD_VIEW, COSTS, MOVE, PLAYERS, TROOPS } from '../config.js';
import { costOf, startBuildingAt } from '../systems/actions.js';
import { winChance } from '../systems/combat.js';
import { boardOf } from '../systems/state.js';
import { costText, playerName } from './panel.js';

/** @typedef {import('./panel.js').Translate} Translate */
/** @typedef {import('../systems/choices.js').Choice & {disabled?: boolean}} MenuChoice */

/**
 * @typedef {{kind: 'menu', choices: MenuChoice[], compact?: boolean, count?: number, max?: number, cell?: number}
 *   | {kind: 'move', from: number, to: number, count: number, max: number}
 *   | {kind: 'attack', from: number, target: number, enemies: number[], defender: number, count: number, max: number, helpers: number, attackerBonus: number, defenderBonus: number}
 *   | {kind: 'attack-building', target: number, defender: number, building: string, attackerBuildings: number, defenderBuildings: number, attackerTroops: number, defenderTroops: number}} PopupModel
 */

/** More circles than this of one resource are shown as "n ×" and one circle. */
const MAX_DOTS = 8;

const esc = (/** @type {unknown} */ s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * A price as colored circles: one per card, in the resource's color (gold for gold). Free: the "free" text.
 * The text price is the tooltip. Circles are a placeholder: they will become resource icons.
 * @param {Translate} t
 * @param {Partial<Record<string, number>>} cost
 * @returns {string} HTML
 */
export function costDots(t, cost) {
  const parts = Object.entries(cost)
    .filter(([, n]) => n)
    .map(([r, n]) => {
      const dot = `<i class="dot" style="--dot:${BOARD_VIEW.colors[/** @type {keyof typeof BOARD_VIEW.colors} */ (r)]}"></i>`;
      return /** @type {number} */ (n) > MAX_DOTS ? `<span class="dots-n">${n}×</span>${dot}` : dot.repeat(/** @type {number} */ (n));
    });
  if (!parts.length) return `<span class="price free">${esc(t('cost.free'))}</span>`;
  return `<span class="price" title="${esc(costText(t, cost))}">${parts.join('')}</span>`;
}

/**
 * Label and price of a choice (price: a cost for costDots, and an optional note after the circles).
 * @param {Translate} t
 * @param {import('../systems/state.js').GameState} state
 * @param {MenuChoice} choice
 * @returns {{label: string, cost: Record<string, number> | null, note?: string}}
 */
export function describeChoice(t, state, choice) {
  switch (choice.kind) {
    case 'move-settlement':
      return { label: t('choice.move-settlement'), cost: COSTS.moveSettlement };
    case 'move-troops':
      // Under 1 grain per troop and cell (MOVE.grainPerTroopCell = 0.5): one grain for every 2 troop-cells.
      return MOVE.grainPerTroopCell >= 1
        ? { label: t('choice.move-troops'), cost: { grain: MOVE.grainPerTroopCell }, note: t('cost.per-troop-cell') }
        : { label: t('choice.move-troops'), cost: { grain: 1 }, note: t('cost.per-troop-cells', { n: Math.round(1 / MOVE.grainPerTroopCell) }) };
    case 'attack-from':
      return { label: t('choice.attack-from'), cost: COSTS.attack };
    case 'attack':
      return { label: t(choice.from === choice.target ? 'choice.attack-inside' : 'choice.attack'), cost: COSTS.attack };
    case 'attack-building':
      return { label: t('choice.attack-building'), cost: COSTS.attackBuilding };
  }
  const a = choice.action;
  const cost = costOf(state, a);
  switch (a.type) {
    case 'place-start':
      return { label: t(startBuildingAt(state, a.point) === 'port' ? 'choice.start-port' : 'choice.start-castle'), cost };
    case 'build-road':
      return { label: t('choice.road'), cost };
    case 'build-settlement':
      return { label: t('choice.build'), cost };
    case 'promote':
      return { label: t('choice.' + a.to), cost };
    case 'port-trade':
      return { label: t('choice.trade', { pay: costText(t, a.pay) }), cost: null };
    case 'recruit':
      return { label: t('choice.recruit-one'), cost };
    case 'move':
      return { label: t('choice.move', { count: a.count, cells: boardOf(state).cellDistance(a.from, a.to) }), cost };
    default:
      return { label: a.type, cost };
  }
}

/** Label and price as HTML (menus and the pointer hint). @param {Translate} t @param {ReturnType<typeof describeChoice>} d */
const choiceHtml = (t, { label, cost, note }) =>
  `<span>${esc(label)}</span>${cost ? `<small class="price-row">${costDots(t, cost)}${note ? ` ${esc(note)}` : ''}</small>` : ''}`;

/** − n + buttons. @param {string} action @param {number} count @param {number} max @param {string} [title] */
const stepper = (action, count, max, title = '') => `<div class="row stepper" title="${esc(title)}">
  <button class="small" data-action="${action}" data-delta="-1" ${count <= 1 ? 'disabled' : ''}>−</button>
  <b>${count}</b>
  <button class="small" data-action="${action}" data-delta="1" ${count >= max ? 'disabled' : ''}>+</button></div>`;

/** @param {Translate} t @param {string} fightAction */
const fightButtons = (t, fightAction) => `<div class="row">
  <button class="primary" data-action="${fightAction}">${esc(t('attack.fight'))}</button>
  <button data-action="cancel">${esc(t('action.cancel'))}</button></div>`;

/** Title of a form: its name and its price in circles. @param {Translate} t @param {string} label @param {Record<string, number>} cost */
const formTitle = (t, label, cost) => `<b class="form-title"><span>${esc(label)}</span>${costDots(t, cost)}</b>`;

/**
 * @param {HTMLElement} root The popup element.
 * @param {PopupModel | null} model
 * @param {{left: number, top: number}} at Position inside #ui, in CSS pixels.
 * @param {import('../systems/state.js').GameState} state
 * @param {Translate} t
 */
export function renderPopup(root, model, at, state, t) {
  if (!model) {
    root.hidden = true;
    root.innerHTML = '';
    return;
  }
  root.hidden = false;
  const compact = model.kind === 'menu' && !!model.compact;
  root.classList.toggle('compact', compact);
  if (model.kind === 'menu') {
    // The compact menu on the cell whose troops are moving holds the number of troops to move.
    const count = compact && (model.max ?? 0) > 1 ? stepper('move-count', model.count ?? 1, model.max ?? 1, t('move.wheel')) : '';
    root.innerHTML =
      count +
      model.choices
        .map((c, i) => `<button data-action="choose" data-index="${i}" ${c.disabled ? 'disabled' : ''}>${choiceHtml(t, describeChoice(t, state, c))}</button>`)
        .join('');
  } else if (model.kind === 'move') {
    const action = /** @type {const} */ ({ type: 'move', from: model.from, to: model.to, count: model.count });
    root.innerHTML = `
      ${formTitle(t, t('choice.move', { count: model.count, cells: boardOf(state).cellDistance(model.from, model.to) }), costOf(state, action))}
      ${model.max > 1 ? stepper('move-count', model.count, model.max) : ''}
      <div class="row">
        <button class="primary" data-action="confirm-move">${esc(t('action.accept'))}</button>
        <button data-action="cancel">${esc(t('action.cancel'))}</button>
      </div>
      <span class="muted">${esc(t('move.retarget'))}</span>`;
  } else if (model.kind === 'attack') {
    const defenderTroops = state.cells[model.target].troops[model.defender];
    const inside = model.from === model.target;
    const edge = (model.count + model.helpers - defenderTroops) * TROOPS.fightValue + model.attackerBonus - model.defenderBonus;
    const defenders =
      model.enemies.length > 1
        ? `<div class="row">${model.enemies
            .map(
              (p) =>
                `<button class="small" style="--player:${PLAYERS.colors[p]}" data-action="defender" data-player="${p}" aria-pressed="${p === model.defender}">${esc(playerName(t, p))}</button>`
            )
            .join('')}</div>`
        : '';
    root.innerHTML = `
      ${formTitle(t, t(inside ? 'choice.attack-inside' : 'choice.attack'), COSTS.attack)}
      <span class="muted">${esc(t('attack.versus', { defender: playerName(t, model.defender), troops: defenderTroops }))}</span>
      ${defenders}
      ${inside ? `<span>${esc(t('attack.inside-all', { count: model.count }))}</span>` : `<div class="row"><span>${esc(t('attack.troops'))}</span>${stepper('count', model.count, model.max)}</div>`}
      ${model.helpers ? `<span class="muted">${esc(t('attack.helpers', { count: model.helpers }))}</span>` : ''}
      <span class="muted">${esc(t('attack.bonus', { mine: model.attackerBonus, theirs: model.defenderBonus }))}</span>
      <b>${esc(t('attack.odds', { pct: Math.round(winChance(edge) * 100) }))}</b>
      ${fightButtons(t, 'fight')}`;
  } else {
    const edge = model.attackerBuildings - model.defenderBuildings + (model.attackerTroops - model.defenderTroops) * TROOPS.fightValue;
    root.innerHTML = `
      ${formTitle(t, t('choice.attack-building'), COSTS.attackBuilding)}
      <span class="muted">${esc(t('siege.versus', { defender: playerName(t, model.defender), building: t('building.' + model.building) }))}</span>
      <span class="muted">${esc(t('siege.mine', { attack: model.attackerBuildings, troops: model.attackerTroops }))}</span>
      <span class="muted">${esc(t('siege.theirs', { defense: model.defenderBuildings, troops: model.defenderTroops }))}</span>
      <b>${esc(t('attack.odds', { pct: Math.round(winChance(edge) * 100) }))}</b>
      <span class="muted">${esc(t('siege.outcome', { loss: TROOPS.siegeLoss }))}</span>
      ${fightButtons(t, 'fight-building')}`;
  }
  // Keep the popup inside the page (layout sizes: CSS pixels of the design, before the stage scale).
  const parent = root.parentElement;
  const w = root.offsetWidth;
  const h = root.offsetHeight;
  const left = parent ? Math.min(at.left, parent.clientWidth - w - 8) : at.left;
  const top = parent ? Math.min(at.top, parent.clientHeight - h - 8) : at.top;
  root.style.left = `${Math.max(8, left)}px`;
  root.style.top = `${Math.max(8, top)}px`;
  // Compact menus never take the keyboard focus: the board keeps the wheel and the clicks.
  if (!compact) /** @type {HTMLElement | null} */ (root.querySelector('.primary') ?? root.querySelector('button:not([disabled])'))?.focus({ preventScroll: true });
}

/**
 * Small label next to the pointer: what a click there can do, one row per choice with its price in circles.
 * Never takes clicks.
 * @param {HTMLElement} root The hint element.
 * @param {ReturnType<typeof describeChoice>[]} rows Nothing to show: an empty list.
 * @param {{left: number, top: number}} at Position inside #ui, in CSS pixels.
 * @param {Translate} t
 */
export function renderHint(root, rows, at, t) {
  root.hidden = rows.length === 0;
  if (!rows.length) return;
  root.innerHTML = rows.map((row) => `<div class="hint-row">${choiceHtml(t, row)}</div>`).join('');
  root.style.left = `${at.left}px`;
  root.style.top = `${at.top}px`;
}
