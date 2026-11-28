// Smoke test for the headless simulation bots (tools/sim): a short game runs with the real rules.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STYLES, playTurn } from '../tools/sim/bot.mjs';
import { emptyStats, playGame } from '../tools/sim/run.mjs';
import { buildingsOf } from '../source/src/systems/state.js';
import { fixedDice, setup } from './helpers.js';

// Bug: a bot leading in troops around a rival building scored the surrounding higher than the building,
// so it never destroyed it and the game never ended.
test('a bot destroys a rival building it has surrounded instead of keeping it surrounded', () => {
  for (const st of Object.values(STYLES)) {
    for (const troops of [3, 4]) {
      const state = setup(2, { iron: 10, gold: 5 });
      state.buildings[25] = { type: 'castle', owner: 0 }; // next to the rival settlement at 32
      state.buildings[32] = { type: 'settlement', owner: 1 };
      for (const cell of [21, 22, 27, 28]) state.cells[cell].troops[0] = troops; // the cells around it (4 block them)
      playTurn(state, fixedDice(Array.from({ length: 40 }, (_, i) => (i % 2 ? 1 : 6))), st);
      assert.ok(buildingsOf(state, 1).length < 2, `${st.name} with ${troops} troops per cell attacks the rival buildings`);
    }
  }
});

test('bots place their start buildings and play a short game with the real rules', () => {
  const s = [emptyStats(), emptyStats()];
  const r = playGame(7, [STYLES.expander, STYLES.warlord], s, 12);
  assert.ok(r.turns > 0 && r.turns <= 12);
  assert.ok(Object.values(s[0].actions).reduce((a, b) => a + b, 0) > 0, 'the bots act');
});
