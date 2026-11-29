// Tests for the page scaling (core/stage.js): the design size depends only on the window's aspect ratio.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STAGE } from '../source/src/config.js';
import { stageSize } from '../source/src/core/stage.js';

test('stage: the same aspect ratio gives the same design size, only the scale changes', () => {
  const small = stageSize(1280, 720, STAGE);
  const big = stageSize(2560, 1440, STAGE);
  assert.deepEqual([small.width, small.height], [1600, 900], '16:9 is 1600 x 900');
  assert.deepEqual([big.width, big.height], [small.width, small.height]);
  assert.equal(big.scale, small.scale * 2);
  assert.deepEqual([small.left, small.top], [0, 0], '16:9 fills the window');
  const a = stageSize(100, 200, STAGE);
  const b = stageSize(200, 400, STAGE);
  assert.deepEqual([a.width, a.height], [b.width, b.height]);
});

test('stage: other ratios widen or narrow the design within limits, then leave empty bands', () => {
  assert.equal(stageSize(1440, 900, STAGE).width, 1440, '16:10');
  assert.equal(stageSize(1024, 768, STAGE).width, STAGE.minWidth, '4:3');
  const tall = stageSize(600, 900, STAGE);
  assert.equal(tall.width, STAGE.minWidth, 'portrait keeps the narrowest design');
  assert.ok(tall.top > 0 && tall.left === 0, 'bands above and below');
  const ultra = stageSize(3840, 1080, STAGE);
  assert.equal(ultra.width, STAGE.maxWidth);
  assert.ok(ultra.left > 0 && ultra.top === 0, 'bands on the sides');
  const fits = (/** @type {ReturnType<typeof stageSize>} */ s, /** @type {number} */ w, /** @type {number} */ h) =>
    s.width * s.scale <= w + 1e-9 && s.height * s.scale <= h + 1e-9;
  assert.ok(fits(tall, 600, 900) && fits(ultra, 3840, 1080), 'the scaled stage always fits the window');
  assert.deepEqual(stageSize(0, 0, STAGE).scale, 1, 'a hidden window does not break');
});
