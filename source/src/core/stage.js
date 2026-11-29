// Fixed design resolution for the whole page (board, panel, bars, menus). The stage is laid out at a design size
// that depends only on the window's aspect ratio (a fixed height, and the width that ratio gives, within limits),
// then scaled as a whole to fit the window. Same aspect ratio -> same layout, at any window size.

/**
 * @typedef {object} StageOptions
 * @property {number} height Design height (CSS pixels before scaling).
 * @property {number} minWidth Narrowest design width; narrower windows get empty bands above and below.
 * @property {number} maxWidth Widest design width; wider windows get empty bands on the sides.
 */

/**
 * Design size, scale and position of the stage for a window (pure).
 * @param {number} viewW Window width.
 * @param {number} viewH Window height.
 * @param {StageOptions} options
 */
export function stageSize(viewW, viewH, { height, minWidth, maxWidth }) {
  if (!(viewW > 0) || !(viewH > 0)) return { width: minWidth, height, scale: 1, left: 0, top: 0 };
  const width = Math.round(Math.min(maxWidth, Math.max(minWidth, (height * viewW) / viewH)));
  const scale = Math.min(viewW / width, viewH / height);
  return { width, height, scale, left: (viewW - width * scale) / 2, top: (viewH - height * scale) / 2 };
}

/**
 * Lay out and scale the stage element now and on every window resize. Create it before anything that measures
 * the stage (the canvas view), so its resize listener runs first.
 * @param {HTMLElement} element The #stage element.
 * @param {StageOptions} options
 */
export function createStage(element, options) {
  const stage = { width: options.minWidth, height: options.height, scale: 1 };

  function apply() {
    const s = stageSize(window.innerWidth, window.innerHeight, options);
    Object.assign(stage, { width: s.width, height: s.height, scale: s.scale });
    element.style.width = `${s.width}px`;
    element.style.height = `${s.height}px`;
    element.style.transform = `translate(${s.left}px, ${s.top}px) scale(${s.scale})`;
  }

  window.addEventListener('resize', apply);
  apply();
  return stage;
}

/** @typedef {ReturnType<typeof createStage>} Stage */
