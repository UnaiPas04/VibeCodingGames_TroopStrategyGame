// Seeded random numbers (mulberry32). Same seed -> same sequence: reproducible levels and bugs.

/** @param {number} seed */
export function createRng(seed = Date.now()) {
  let state = seed >>> 0;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  return {
    seed,
    /** Float in [0, 1). */
    next,
    /** Float in [min, max). */
    range: (/** @type {number} */ min, /** @type {number} */ max) => min + next() * (max - min),
    /** Integer in [min, max] (inclusive). */
    int: (/** @type {number} */ min, /** @type {number} */ max) => min + Math.floor(next() * (max - min + 1)),
    /** @template T @param {T[]} list @returns {T} */
    pick: (list) => list[Math.floor(next() * list.length)],
    chance: (/** @type {number} */ p) => next() < p,
    /** New array with the items in random order (Fisher-Yates). @template T @param {readonly T[]} list @returns {T[]} */
    shuffle(list) {
      const out = [...list];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    }
  };
}

/**
 * An unpredictable 32-bit seed from the browser's (or Node's) crypto random source.
 * Use it where knowing one stream must not reveal another (the board must not reveal the dice).
 */
export function randomSeed() {
  return globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
}

/**
 * A second seed derived from a seed, for an independent stream that stays reproducible (?seed=N for tests).
 * Mixes the bits (murmur3 finalizer) so nearby seeds give unrelated streams.
 * @param {number} seed
 * @param {number} salt Different salts give different streams.
 */
export function deriveSeed(seed, salt) {
  let h = (seed ^ Math.imul(salt, 0x9e3779b9)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** @typedef {ReturnType<typeof createRng>} Rng */
