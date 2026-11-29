// Flying tokens (DOM, Web Animations API): small colored circles that travel between two screen points,
// for cards a cell produces (cell -> hand) and bank trades (hand -> bank -> hand). Only for show.

import { FX } from '../config.js';

/** @typedef {{x: number, y: number}} Point Client position (CSS pixels). */

/**
 * Send `count` tokens of one color from `from` to `to`, one after the other.
 * @param {object} options
 * @param {Point} options.from
 * @param {Point} options.to
 * @param {string} options.color
 * @param {number} options.count
 * @param {number} [options.delay] Seconds before the first token leaves.
 * @param {number} [options.scale] Page scale (core/stage.js): tokens live outside the scaled stage, so their size follows it.
 * @returns {number} Seconds until the last token arrives.
 */
export function flyTokens({ from, to, color, count, delay = 0, scale = 1 }) {
  for (let i = 0; i < count; i++) {
    const token = document.createElement('span');
    token.className = 'token';
    token.style.background = color;
    token.style.setProperty('--size', `${FX.tokenSize * scale}px`);
    document.body.append(token);
    const animation = token.animate(
      [
        { transform: `translate(${from.x}px, ${from.y}px) scale(0.6)`, opacity: 0.9 },
        { transform: `translate(${(from.x + to.x) / 2}px, ${(from.y + to.y) / 2}px) scale(1.15)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${to.x}px, ${to.y}px) scale(0.8)`, opacity: 0.85 }
      ],
      { duration: FX.flySeconds * 1000, delay: (delay + i * FX.stagger) * 1000, easing: 'ease-in-out', fill: 'backwards' }
    );
    animation.onfinish = () => token.remove();
    animation.oncancel = () => token.remove();
  }
  return delay + Math.max(0, count - 1) * FX.stagger + FX.flySeconds;
}

/** Center of an element, in client coordinates. @param {Element} el @returns {Point} */
export function centerOf(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
