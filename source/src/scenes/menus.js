// Menu scenes (title, pause, game over). Their UI is HTML in index.html; these scenes
// only pick the screen, draw a background and handle gamepad navigation (ui.navigate).

import { BOARD, PLAYERS, VIEW } from '../config.js';
import { playerName } from '../ui/panel.js';

/** @param {CanvasRenderingContext2D} ctx */
function clear(ctx) {
  ctx.fillStyle = VIEW.background;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

/** Storage key of the last board size picked in the title menu. */
const SIZE_KEY = 'boardSize';

/**
 * Title menu: board size (remembered between visits) and the player count buttons that start a game.
 * @param {import('../main.js').Game} game
 */
export function createTitleScene(game) {
  const sizesRoot = document.querySelector('[data-sizes]');
  const saved = game.storage.get(SIZE_KEY, BOARD.defaultSize);
  let size = BOARD.sizes.includes(saved) ? saved : BOARD.defaultSize;

  /** One toggle button per board size; the picked one is pressed. */
  function renderSizes() {
    if (!(sizesRoot instanceof HTMLElement)) throw new Error('Missing [data-sizes] in index.html');
    sizesRoot.innerHTML = BOARD.sizes
      .map((s) => `<button class="small" data-action="board-size" data-size="${s}" aria-pressed="${s === size}">${game.t('menu.size', { size: s })}</button>`)
      .join('');
  }
  renderSizes();
  game.i18n.onChange(renderSizes);

  return {
    name: 'title',
    /** Menu buttons (data-action), merged into game.actions by main.js. @type {Record<string, (button: HTMLElement) => void>} */
    actions: {
      'board-size': (button) => {
        size = Number(button.dataset.size);
        game.storage.set(SIZE_KEY, size);
        renderSizes();
        /** @type {HTMLElement | null} */ (sizesRoot?.querySelector(`[data-size="${size}"]`) ?? null)?.focus();
      },
      'new-game': (button) => game.scenes.switch(game.sceneList.play, { players: Number(button.dataset.players), size })
    },
    enter() {
      game.ui.show('title');
    },
    update() {
      game.ui.navigate(game.input);
    },
    render: clear
  };
}

/** @param {import('../main.js').Game} game */
export function createPauseScene(game) {
  return {
    name: 'pause',
    enter() {
      game.ui.show('pause');
    },
    exit() {
      game.ui.show(null);
    },
    update() {
      if (game.input.pressed('pause')) {
        game.scenes.pop();
        return;
      }
      game.ui.navigate(game.input);
    },
    render(/** @type {CanvasRenderingContext2D} */ ctx) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  };
}

/** @param {import('../main.js').Game} game */
export function createGameOverScene(game) {
  /** @type {number | null} */
  let winner = null;
  const showWinner = () => game.ui.set('winner', game.t('log.winner', { player: playerName(game.t, winner) }));
  game.i18n.onChange(() => {
    if (game.scenes.current?.name === 'gameover') showWinner();
  });
  return {
    name: 'gameover',
    enter(/** @type {{winner: number | null}} */ data) {
      winner = data?.winner ?? null;
      showWinner();
      const banner = document.querySelector('[data-screen="gameover"]');
      if (banner instanceof HTMLElement) banner.style.setProperty('--player', winner === null ? PLAYERS.grey : PLAYERS.colors[winner]);
      game.ui.show('gameover');
    },
    update() {
      game.ui.navigate(game.input);
    },
    render: clear,
    debugState: () => ({ winner })
  };
}
