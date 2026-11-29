// Every tunable value lives here, so a retune is a one-line change.
// Rules under test: docs/trial-rules.md (buildings, roads, and troops that help or harm them). Every cost and number is a placeholder.

/** Unique id of this game: storage prefix. */
export const GAME_ID = 'troop-strategy-q7m2';
export const TITLE = 'Troop Strategy';

/** Logical canvas size (game units). The board is drawn inside it, the side panel is HTML. */
export const VIEW = {
  width: 700,
  height: 700,
  pixelArt: false,
  background: '#15161d' // same as --bg in style.css
};

/**
 * The whole page (board, panel, bars, menus) is laid out at this design size and scaled to fit the window, so the
 * same aspect ratio always looks the same (core/stage.js). The width follows the window ratio: 1600 at 16:9.
 */
export const STAGE = {
  height: 900, // design height in CSS pixels
  minWidth: 1200, // 4:3; narrower windows get empty bands above and below
  maxWidth: 2100 // about 21:9; wider windows get empty bands on the sides
};

/** Board drawing, in game units. */
export const BOARD_VIEW = {
  margin: 50, // space around the board; the cell side fills the rest of the canvas (100 on a 6 x 6 board)
  numberRadius: 17,
  troopRing: 30, // radius of the circle of troop slots around the cell center
  troopRadius: 11,
  buildingSize: 13, // half size of a building at an intersection
  roadWidth: 7, // thickness of a road on a cell side
  pointCircle: 8, // radius of the circle drawn on intersections with something to do
  pointPick: 18, // max distance to click an intersection circle
  edgePick: 16, // max distance to click the middle of a cell side (roads)
  colors: {
    wood: '#2f6b3a',
    stone: '#6f727c',
    grain: '#9a9a3c', // olive wheat field, kept apart from gold
    iron: '#4d5f7d',
    gold: '#d39a10',
    grid: '#0d0e13',
    number: '#f3efe2',
    numberHot: '#c0392b', // 6 and 8, the most likely numbers
    numberText: '#1b1b22',
    select: '#ffffff',
    target: 'rgba(255, 255, 255, 0.28)', // move destinations
    attack: 'rgba(229, 72, 77, 0.45)', // cells you can attack
    point: 'rgba(255, 255, 255, 0.9)' // intersection circles and road slots
  }
};

export const KEYS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  confirm: ['Enter', 'Space'],
  pause: ['Escape', 'KeyP']
};

/** Standard gamepad mapping: 0 = A, 1 = B, 9 = Start, 12-15 = d-pad. */
export const PAD = {
  left: [14],
  right: [15],
  up: [12],
  down: [13],
  confirm: [0],
  pause: [9]
};

/** The four resources found on normal cells. Gold is separate (gold cells, ports). */
export const RESOURCES = /** @type {const} */ (['wood', 'stone', 'grain', 'iron']);
export const GOLD = 'gold';

export const BOARD = {
  sizes: [4, 5, 6], // board sizes (cells per side) offered in the main menu
  defaultSize: 6, // size picked until the player chooses another one
  // Per size: gold cells [row, col] (0-based); they have a number and produce gold.
  // goldPick: how many of them are used, picked at random (all when missing).
  // quadrants: balance each quadrant on its own (one gold cell each, in quadrant order: top-left, top-right,
  // bottom-right, bottom-left); otherwise the whole board is balanced as one region. Quadrants smaller than
  // BOARD.numbers (4 x 4) get one number of each odds: one of 6 and 8, one of 5 and 9, one of 4 and 10, one of 3 and 11.
  // leftoverFirst: resources given first to the cells left over after an even share (then a random choice).
  // noStart: intersections [row, col] (0..size) where no start building can go.
  /** @type {Record<number, {gold: [number, number][], goldPick?: number, quadrants: boolean, leftoverFirst?: string[], noStart?: [number, number][]}>} */
  layouts: {
    4: {
      gold: [
        [1, 1],
        [1, 2],
        [2, 1],
        [2, 2]
      ],
      goldPick: 1, // one of the 4 center cells
      quadrants: true, // every corner start (the 4 spaced inner intersections) touches one whole quadrant...
      leftoverFirst: ['wood', 'stone'], // ...so every quadrant has wood and stone, the gold one too
      noStart: [[2, 2]] // the center, between the 4 center cells: it would touch a cell of every other inner start
    },
    5: {
      gold: [
        [1, 1],
        [1, 3],
        [3, 1],
        [3, 3]
      ], // around the center cell (2,2): one near each corner, as on 6 x 6; no intersection touches two of them
      quadrants: false
    },
    6: {
      gold: [
        [1, 1],
        [1, 4],
        [4, 4],
        [4, 1]
      ], // quadrant centers
      quadrants: true
    }
  },
  numbers: [3, 4, 5, 6, 8, 9, 10, 11], // every region gets these numbers as many whole times as fit...
  extraNumbers: [4, 5, 9, 10], // ...and its leftover cells get these (shuffled once, handed out in turn: a different one per 6 x 6 quadrant)
  rerollSums: [2, 7, 12] // dice sums that are rolled again
};

export const PLAYERS = {
  min: 2,
  max: 4,
  colors: ['#e5484d', '#3e8ef7', '#30a46c', '#f5c542'], // red, blue, green, yellow (by player index)
  grey: '#8b8d98' // buildings and roads with no owner
};

/** Troops live in cells. A cell full of one player's troops is blocked: rival buildings around it collect nothing from it. */
export const TROOPS = {
  maxPerCell: 4, // all players together; 4 of one player block the cell
  recruitBatch: 1, // troops added by one recruit (one click: click again for more)
  fightValue: 1, // what each troop adds to a fight total (1: a troop weighs like a settlement, so buildings matter in fights)
  siegeLoss: 2 // troops a failed building attack costs the attacker in each cell around the attacked building
};

/** Moving troops: the player picks how many troops and how far; only grain is paid. */
export const MOVE = {
  grainPerTroopCell: 0.5, // cost = troops x cells x this, rounded up (0.5: 1 grain per 2 troop-cells)
  maxCells: Infinity // farthest destination in orthogonal steps (Infinity: any, as long as you can pay); it must touch one of your buildings
};

/**
 * Attack and defense of each building (totals). Troop fight: the attacker adds the attack of their buildings on the
 * corners of the attacked cell, the defender the defense of theirs. Building attack: see actions.js (buildingFight).
 */
export const BUILDING_STATS = {
  settlement: { attack: 1, defense: 1 },
  castle: { attack: 2, defense: 2 },
  cannon: { attack: 4, defense: 2 },
  port: { attack: 0, defense: 1 }
};

/** Cards a building gets when a cell it touches produces (one per building: several buildings add up). */
export const PRODUCTION = { settlement: 1, castle: 2, cannon: 1, port: 2 };

/** Roll the dice automatically at the start of each turn. Off: the player clicks the dice (they pulse until then). */
export const AUTO_ROLL = false;

/** Dice and roll animations (seconds). */
export const DICE = {
  rollSeconds: 1.5, // random faces after a click on the dice, then the real roll
  faceEvery: 0.08, // how often the faces change while rolling
  pulseSeconds: 2, // rolled numbers on the board grow and shrink this long (their white ring stays)
  pulseScale: 0.35, // extra size of a rolled number at the top of a pulse
  pulsesPerSecond: 2
};

/** Flying tokens: cards from a producing cell to your hand, and between your hand and the bank in a trade. */
export const FX = {
  flySeconds: 0.7, // flight of one token
  stagger: 0.09, // delay between tokens of the same flight
  tokenSize: 16 // diameter in CSS pixels
};

export const PORT_TRADE = { give: 2, gold: 1 }; // port goods paid -> gold received
export const BANK_TRADE = { give: 4, gold: 1 }; // cards of one resource paid -> gold received (always, from the side panel)

/** Roads. */
export const ROADS = {
  overRival: true // a connected rival road can be built over (same cost) and becomes yours
};

/**
 * Cost of every action, in resource cards. Missing cards are paid with gold, 1:1.
 * @type {Record<string, Record<string, number>>}
 */
export const COSTS = {
  road: { wood: 2 }, // early expansion runs on wood...
  settlement: { wood: 2, stone: 1 },
  moveSettlement: { grain: 2 }, // one step along a road
  recruit: { grain: 1 }, // TROOPS.recruitBatch troops in a cell next to one of your castles
  attack: { iron: 2 }, // troops attack a neighboring cell, or rivals inside their own cell
  castle: { stone: 4, wood: 1 }, // ...and the late promotions on stone (castle: inside only)
  cannon: { stone: 3, iron: 2 }, // inside or on the coast
  port: { stone: 3, wood: 2 }, // coast only
  attackBuilding: { iron: 2, stone: 1 } // attack a rival building (stone: the resource left over the most)
};

export const LOG_LINES = 14; // entries shown in the side panel log

/**
 * What each game event sounds like: the only place that links gameplay to sound.
 * @type {Record<string, import('./core/audio.js').SoundRef>}
 */
export const SOUND_EVENTS = {
  'ui:action': 'select',
  'dice:rolled': 'jump',
  'trade:done': 'coin',
  'road:built': 'select',
  'troops:moved': 'select',
  'fight:won': 'explosion',
  'fight:lost': 'hit',
  'building:changed': 'powerup',
  'game:over': 'coin'
};

/** @type {Record<string, string>} */
export const AUDIO_FILES = {};
