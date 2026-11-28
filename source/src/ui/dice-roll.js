// Dice roll animation (pure, no DOM): random faces for a while after a click, then the real roll.
// The faces are only for show; the result comes from the game rng when the animation ends.

/**
 * @param {object} options
 * @param {number} options.seconds How long the dice roll.
 * @param {number} options.faceEvery How often the faces change, in seconds.
 * @param {() => number} options.randomFace A die face (1-6) for show.
 */
export function createDiceRoll({ seconds, faceEvery, randomFace }) {
  if (!(seconds > 0) || !(faceEvery > 0)) throw new Error('Dice roll needs positive seconds and faceEvery');
  let rolling = false;
  let elapsed = 0;
  let sinceFace = 0;
  /** @type {[number, number]} */
  let faces = [1, 1];

  return {
    get rolling() {
      return rolling;
    },
    /** Faces to show while rolling. */
    get faces() {
      return faces;
    },
    /** Start rolling (no effect while already rolling). */
    start() {
      if (rolling) return;
      rolling = true;
      elapsed = 0;
      sinceFace = 0;
      faces = [randomFace(), randomFace()];
    },
    /** Stop without finishing (the real roll does not happen). */
    cancel() {
      rolling = false;
    },
    /**
     * Advance the animation.
     * @param {number} dt Seconds.
     * @returns {boolean} True on the step the roll ends: roll the real dice now.
     */
    update(dt) {
      if (!rolling) return false;
      elapsed += dt;
      sinceFace += dt;
      if (sinceFace >= faceEvery) {
        sinceFace -= faceEvery;
        faces = [randomFace(), randomFace()];
      }
      if (elapsed < seconds) return false;
      rolling = false;
      return true;
    }
  };
}

/**
 * Size factor of a rolled number on the board `age` seconds after the roll: it grows and shrinks for `seconds`,
 * then stays at 1.
 * @param {number} age
 * @param {{pulseSeconds: number, pulseScale: number, pulsesPerSecond: number}} dice
 */
export function rolledNumberScale(age, { pulseSeconds, pulseScale, pulsesPerSecond }) {
  if (age < 0 || age >= pulseSeconds) return 1;
  return 1 + pulseScale * Math.abs(Math.sin(age * Math.PI * pulsesPerSecond));
}
