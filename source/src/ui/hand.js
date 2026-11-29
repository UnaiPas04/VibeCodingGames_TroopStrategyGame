// Bottom bar under the board (HTML): the active player's cards, each with its bank trade button (shown while the
// pointer is over that card), and the two dice (click to roll) with the end turn button above them. Built once; update() only changes what differs,
// so hover and focus survive the frequent updates while the dice roll.

import { BANK_TRADE, BOARD_VIEW, GOLD, RESOURCES } from '../config.js';
import { resourceName } from './panel.js';

/** @typedef {import('./panel.js').Translate} Translate */

/**
 * @typedef {object} HandModel
 * @property {Record<string, number>} purse The active player's cards.
 * @property {boolean} canTrade Bank trades allowed now (actions phase).
 * @property {'ready' | 'rolling' | 'idle'} dice ready: waiting for a click (they pulse); idle: showing `faces` or blank.
 * @property {number[] | null} faces Faces shown, or null for blank dice.
 * @property {boolean} canEndTurn Show the end turn button (actions phase).
 */

/** Pips shown for each face, as cells of a 3 x 3 grid (0 top-left ... 8 bottom-right). */
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

const CARDS = [...RESOURCES, GOLD];

const esc = (/** @type {unknown} */ s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const colorOf = (/** @type {string} */ r) => BOARD_VIEW.colors[/** @type {keyof typeof BOARD_VIEW.colors} */ (r)];

/**
 * @param {HTMLElement} root The #hand-bar element.
 * @param {Translate} t
 */
export function createHand(root, t) {
  /** @type {HandModel | null} */
  let last = null;

  function build() {
    const dot = (/** @type {string} */ r) => `<i class="dot" style="--dot:${colorOf(r)}"></i>`;
    const cards = CARDS.map((r) => {
      const trade =
        r === GOLD
          ? ''
          : `<button class="trade" data-action="bank" data-resource="${r}" title="${esc(t('bank.trade', { give: BANK_TRADE.give, resource: resourceName(t, r), gold: BANK_TRADE.gold }))}">${dot(r)}${BANK_TRADE.give}:${BANK_TRADE.gold}${dot(GOLD)}</button>`;
      return `<div class="card" data-card="${r}" style="--res:${colorOf(r)}">${trade}<span>${esc(resourceName(t, r))}</span><b>0</b></div>`;
    }).join('');
    const die = `<span class="die">${'<i></i>'.repeat(9)}</span>`;
    root.innerHTML = `<div class="cards">${cards}</div><div class="turn-controls"><button class="primary end-turn" data-action="end-turn" hidden>${esc(t('action.end-turn'))}</button><button class="dice" data-action="roll" title="${esc(t('action.roll'))}" aria-label="${esc(t('action.roll'))}">${die}${die}</button></div>`;
    if (last) update(last);
  }

  /** @param {HandModel} model */
  function update(model) {
    last = model;
    for (const r of CARDS) {
      const card = root.querySelector(`[data-card="${r}"]`);
      const count = card?.querySelector('b');
      if (count && count.textContent !== String(model.purse[r])) count.textContent = String(model.purse[r]);
      const trade = card?.querySelector('button');
      if (trade instanceof HTMLButtonElement) trade.disabled = !(model.canTrade && model.purse[r] >= BANK_TRADE.give);
    }
    const endTurn = root.querySelector('.end-turn');
    if (endTurn instanceof HTMLElement) endTurn.hidden = !model.canEndTurn;
    const dice = root.querySelector('.dice');
    if (!(dice instanceof HTMLButtonElement)) throw new Error('Hand bar has no dice');
    dice.disabled = model.dice !== 'ready';
    dice.classList.toggle('ready', model.dice === 'ready');
    dice.classList.toggle('rolling', model.dice === 'rolling');
    dice.classList.toggle('blank', model.faces === null);
    dice.querySelectorAll('.die').forEach((die, i) => {
      const on = model.faces ? PIPS[/** @type {keyof typeof PIPS} */ (model.faces[i])] : [];
      die.querySelectorAll('i').forEach((pip, k) => pip.classList.toggle('on', on.includes(k)));
    });
  }

  build();
  return {
    update,
    /** Rebuild the texts (after a language change). */
    rebuild: build,
    /** The card element of a resource (where flying tokens land). @param {string} resource */
    card(resource) {
      const el = root.querySelector(`[data-card="${resource}"]`);
      if (!el) throw new Error(`No card for ${resource}`);
      return el;
    }
  };
}
