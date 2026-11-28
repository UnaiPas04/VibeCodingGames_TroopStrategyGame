// Tests for the dice roll animation (ui/dice-roll.js): timing, faces and the pulse of the rolled numbers.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DICE } from '../source/src/config.js';
import { createDiceRoll, rolledNumberScale } from '../source/src/ui/dice-roll.js';

test('dice roll: random faces while rolling, done once after the set time, then idle', () => {
  let n = 0;
  const roll = createDiceRoll({ seconds: 1.5, faceEvery: 0.1, randomFace: () => (n++ % 6) + 1 });
  assert.equal(roll.update(1), false, 'nothing happens before a click');
  roll.start();
  assert.equal(roll.rolling, true);
  const first = roll.faces.join();
  let done = 0;
  for (let i = 0; i < 14; i++) if (roll.update(0.1)) done++;
  assert.equal(done, 0, 'still rolling at 1.4 s');
  assert.notEqual(roll.faces.join(), first, 'the faces change');
  assert.equal(roll.update(0.1), true, 'ends at 1.5 s');
  assert.equal(roll.rolling, false);
  assert.equal(roll.update(0.1), false, 'ends only once');
});

test('dice roll: a click while rolling does not restart it; cancel stops without a result', () => {
  const roll = createDiceRoll({ seconds: 1, faceEvery: 0.1, randomFace: () => 3 });
  roll.start();
  roll.update(0.6);
  roll.start();
  assert.equal(roll.update(0.5), true, 'the first click keeps its timing');
  roll.start();
  roll.cancel();
  assert.equal(roll.update(2), false);
  assert.throws(() => createDiceRoll({ seconds: 0, faceEvery: 0.1, randomFace: () => 1 }), /positive/);
});

test('rolled numbers pulse for DICE.pulseSeconds, then keep their normal size', () => {
  assert.equal(rolledNumberScale(0, DICE), 1);
  const scales = Array.from({ length: 20 }, (_, i) => rolledNumberScale((i * DICE.pulseSeconds) / 20, DICE));
  assert.ok(Math.max(...scales) > 1.2, 'they grow');
  assert.ok(scales.every((s) => s >= 1 && s <= 1 + DICE.pulseScale));
  assert.equal(rolledNumberScale(DICE.pulseSeconds, DICE), 1);
  assert.equal(rolledNumberScale(60, DICE), 1);
});
