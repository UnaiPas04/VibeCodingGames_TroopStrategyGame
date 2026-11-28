// Board geometry and generation (pure, no DOM). The board size is chosen per game (BOARD.sizes), so the
// geometry is an object built for one size: boardGeometry(size). Its functions are plain closures, so
// they can be destructured: const { cellCorners } = boardGeometry(6).
// Cells: id = row * size + col. Intersections (cell corner points): id = row * (size + 1) + col,
// with row and col in 0..size. Edges (cell sides, where roads go) join two neighboring intersections:
// first the horizontal ones (id = row * size + col), then the vertical ones. See docs/trial-rules.md.

import { BOARD, GOLD, RESOURCES } from '../config.js';

/**
 * @typedef {object} Cell
 * @property {number} id
 * @property {number} row
 * @property {number} col
 * @property {'normal' | 'gold'} kind normal: one of RESOURCES; gold: produces gold.
 * @property {string} resource One of RESOURCES, or GOLD.
 * @property {number} number Dice number.
 * @property {number[]} troops Troops per player index (filled in by createState).
 */

/** @typedef {ReturnType<typeof buildGeometry>} Geometry */

/** Throws unless the size is one of BOARD.sizes. */
export function checkSize(/** @type {unknown} */ size) {
  if (!BOARD.sizes.includes(/** @type {any} */ (size))) throw new Error(`Board size must be one of ${BOARD.sizes.join(', ')}, got ${size}`);
  return /** @type {number} */ (size);
}

/** @param {number} size */
function buildGeometry(size) {
  const POINTS = size + 1;
  const CELL_COUNT = size * size;
  const POINT_COUNT = POINTS * POINTS;
  const HORIZONTAL = POINTS * size;
  const EDGE_COUNT = 2 * HORIZONTAL;

  const cellRow = (/** @type {number} */ id) => Math.floor(id / size);
  const cellCol = (/** @type {number} */ id) => id % size;
  const cellId = (/** @type {number} */ row, /** @type {number} */ col) => row * size + col;
  const isCell = (/** @type {number} */ id) => Number.isInteger(id) && id >= 0 && id < CELL_COUNT;
  const isPoint = (/** @type {number} */ id) => Number.isInteger(id) && id >= 0 && id < POINT_COUNT;
  const isEdge = (/** @type {number} */ id) => Number.isInteger(id) && id >= 0 && id < EDGE_COUNT;
  const pointRow = (/** @type {number} */ id) => Math.floor(id / POINTS);
  const pointCol = (/** @type {number} */ id) => id % POINTS;
  const pointId = (/** @type {number} */ row, /** @type {number} */ col) => row * POINTS + col;

  /** Orthogonal neighbor cells. */
  function cellNeighbors(/** @type {number} */ id) {
    const r = cellRow(id);
    const c = cellCol(id);
    /** @type {number[]} */
    const out = [];
    if (r > 0) out.push(id - size);
    if (c < size - 1) out.push(id + 1);
    if (r < size - 1) out.push(id + size);
    if (c > 0) out.push(id - 1);
    return out;
  }

  /** Two cells that share a side. */
  const areNeighbors = (/** @type {number} */ a, /** @type {number} */ b) => cellNeighbors(a).includes(b);

  /** Orthogonal steps between two cells. */
  const cellDistance = (/** @type {number} */ a, /** @type {number} */ b) => Math.abs(cellRow(a) - cellRow(b)) + Math.abs(cellCol(a) - cellCol(b));

  /** The 4 intersections at the corners of a cell. */
  function cellCorners(/** @type {number} */ id) {
    const r = cellRow(id);
    const c = cellCol(id);
    return [pointId(r, c), pointId(r, c + 1), pointId(r + 1, c + 1), pointId(r + 1, c)];
  }

  /** Cells touching an intersection: 4 (inner), 2 (coast) or 1 (corner). */
  function pointCells(/** @type {number} */ id) {
    const r = pointRow(id);
    const c = pointCol(id);
    /** @type {number[]} */
    const out = [];
    for (const [dr, dc] of [
      [-1, -1],
      [-1, 0],
      [0, -1],
      [0, 0]
    ]) {
      const row = r + dr;
      const col = c + dc;
      if (row >= 0 && row < size && col >= 0 && col < size) out.push(cellId(row, col));
    }
    return out;
  }

  /** @returns {'inner' | 'coast' | 'corner'} */
  function pointKind(/** @type {number} */ id) {
    const n = pointCells(id).length;
    return n === 4 ? 'inner' : n === 2 ? 'coast' : 'corner';
  }

  /** Orthogonal neighbor intersections. */
  function pointNeighbors(/** @type {number} */ id) {
    const r = pointRow(id);
    const c = pointCol(id);
    /** @type {number[]} */
    const out = [];
    if (r > 0) out.push(id - POINTS);
    if (c < size) out.push(id + 1);
    if (r < size) out.push(id + POINTS);
    if (c > 0) out.push(id - 1);
    return out;
  }

  /** The 2 intersections at the ends of an edge. @returns {[number, number]} */
  function edgeEnds(/** @type {number} */ id) {
    if (!isEdge(id)) throw new Error(`Invalid edge: ${id}`);
    if (id < HORIZONTAL) {
      const a = pointId(Math.floor(id / size), id % size);
      return [a, a + 1];
    }
    const v = id - HORIZONTAL;
    const a = pointId(Math.floor(v / POINTS), v % POINTS);
    return [a, a + POINTS];
  }

  /** The edge joining two neighboring intersections, or null if they are not neighbors. */
  function edgeBetween(/** @type {number} */ a, /** @type {number} */ b) {
    if (!isPoint(a) || !isPoint(b) || !pointNeighbors(a).includes(b)) return null;
    const [p, q] = a < b ? [a, b] : [b, a];
    if (q === p + 1) return pointRow(p) * size + pointCol(p);
    return HORIZONTAL + p;
  }

  /** Edges that start at an intersection: 4 (inner), 3 (coast) or 2 (corner). */
  const pointEdges = (/** @type {number} */ id) => pointNeighbors(id).map((n) => /** @type {number} */ (edgeBetween(id, n)));

  /** Two intersections on the corners of a common cell (neighbors, or opposite corners of a cell). */
  function pointsShareCell(/** @type {number} */ a, /** @type {number} */ b) {
    if (a === b) return false;
    const cells = pointCells(b);
    return pointCells(a).some((c) => cells.includes(c));
  }

  /** Quadrant index of a cell (even sizes): 0 top-left, 1 top-right, 2 bottom-right, 3 bottom-left. */
  function quadrantOf(/** @type {number} */ id) {
    const half = size / 2;
    const top = cellRow(id) < half;
    const left = cellCol(id) < half;
    return top ? (left ? 0 : 1) : left ? 3 : 2;
  }

  return Object.freeze({
    size,
    cellCount: CELL_COUNT,
    pointCount: POINT_COUNT,
    edgeCount: EDGE_COUNT,
    cellRow,
    cellCol,
    cellId,
    isCell,
    isPoint,
    isEdge,
    pointRow,
    pointCol,
    pointId,
    cellNeighbors,
    areNeighbors,
    cellDistance,
    cellCorners,
    pointCells,
    pointKind,
    pointNeighbors,
    edgeEnds,
    edgeBetween,
    pointEdges,
    pointsShareCell,
    quadrantOf
  });
}

/** @type {Map<number, Geometry>} */
const geometries = new Map();

/**
 * The geometry of a board of this size (built once per size).
 * @param {number} size One of BOARD.sizes.
 * @returns {Geometry}
 */
export function boardGeometry(size) {
  let geometry = geometries.get(size);
  if (!geometry) {
    geometry = buildGeometry(checkSize(size));
    geometries.set(size, geometry);
  }
  return geometry;
}

/** @typedef {{int: (min: number, max: number) => number, shuffle: <T>(list: readonly T[]) => T[]}} BoardRng */

/**
 * The gold cells of a new board of this size: every cell of BOARD.layouts[size].gold, or `goldPick` of
 * them at random when it is set (4 x 4: one of the 4 center cells).
 * @param {BoardRng} rng
 * @param {number} size
 * @returns {number[]} Cell ids.
 */
export function pickGoldCells(rng, size) {
  const { cellId } = boardGeometry(size);
  const layout = BOARD.layouts[size];
  const all = layout.gold.map(([row, col]) => cellId(row, col));
  const pick = layout.goldPick ?? all.length;
  return pick >= all.length ? all : rng.shuffle(all).slice(0, pick);
}

/** BOARD.numbers grouped by their odds (n and 14 - n roll the same: 6 and 8, 5 and 9...), most likely first. */
function oddsGroups() {
  const ways = (/** @type {number} */ n) => 6 - Math.abs(7 - n);
  /** @type {Map<number, number[]>} */
  const groups = new Map();
  for (const n of [...BOARD.numbers].sort((a, b) => ways(b) - ways(a))) groups.set(ways(n), [...(groups.get(ways(n)) ?? []), n]);
  return [...groups.values()];
}

/**
 * Numbers for regions smaller than BOARD.numbers (4 x 4 quadrants): each region gets one number of each odds
 * group (one of 6 and 8, one of 5 and 9...), and each group is dealt evenly over the regions.
 * @param {BoardRng} rng
 * @param {number} regionCount
 * @param {number} regionSize
 * @returns {number[][]} Numbers of each region, in no particular order.
 */
function numbersByOdds(rng, regionCount, regionSize) {
  const groups = oddsGroups();
  if (regionSize !== groups.length || groups.some((g) => regionCount % g.length !== 0)) {
    throw new Error(`Regions of ${regionSize} cells cannot get one number of each of the ${groups.length} odds groups`);
  }
  const dealt = groups.map((g) => rng.shuffle(Array.from({ length: regionCount / g.length }, () => g).flat()));
  return Array.from({ length: regionCount }, (_, r) => dealt.map((pool) => pool[r]));
}

/**
 * Build the cells for a new game. The board is split in regions (the 4 quadrants when the layout asks for
 * balanced quadrants, otherwise the whole board), and each region gets:
 * - numbers: BOARD.numbers as many whole times as fit, the rest from BOARD.extraNumbers (shuffled once for
 *   the board, and handed out in turn, so the 6 x 6 quadrants each get a different extra number). Regions
 *   smaller than BOARD.numbers (4 x 4 quadrants) get one number of each odds instead (see numbersByOdds);
 * - resources on its non-gold cells: each resource the same number of times; the rest are the layout's
 *   leftoverFirst resources (4 x 4: wood and stone, so every quadrant has them), then a random choice of others.
 * @param {BoardRng} rng
 * @param {number} [size]
 * @returns {Cell[]}
 */
export function generateCells(rng, size = BOARD.defaultSize) {
  const g = boardGeometry(size);
  const layout = BOARD.layouts[size];
  const goldCells = pickGoldCells(rng, size);
  if (layout.quadrants && size % 2 !== 0) throw new Error(`Balanced quadrants need an even board size, got ${size}`);

  /** @type {Cell[]} */
  const cells = Array.from({ length: g.cellCount }, (_, id) => ({ id, row: g.cellRow(id), col: g.cellCol(id), kind: 'normal', resource: '', number: 0, troops: [] }));
  const regions = layout.quadrants ? [0, 1, 2, 3].map((q) => cells.filter((c) => g.quadrantOf(c.id) === q)) : [cells];
  const small = regions[0].length < BOARD.numbers.length;
  const byOdds = small ? numbersByOdds(rng, regions.length, regions[0].length) : [];
  const extras = rng.shuffle(BOARD.extraNumbers);
  let nextExtra = 0;
  regions.forEach((region, r) => {
    const n = region.length;
    const whole = Math.floor(n / BOARD.numbers.length);
    const rest = Array.from({ length: n % BOARD.numbers.length }, () => extras[nextExtra++ % extras.length]);
    const numbers = rng.shuffle(small ? byOdds[r] : [...Array.from({ length: whole }, () => BOARD.numbers).flat(), ...rest]);
    const normal = n - region.filter((c) => goldCells.includes(c.id)).length;
    const leftover = normal % RESOURCES.length;
    const first = layout.leftoverFirst ?? [];
    const others = () => rng.shuffle(RESOURCES.filter((x) => !first.includes(x)));
    const resources = rng.shuffle([
      ...Array.from({ length: Math.floor(normal / RESOURCES.length) }, () => RESOURCES).flat(),
      ...(leftover ? [...first, ...others()].slice(0, leftover) : [])
    ]);
    region.forEach((cell, i) => {
      cell.number = numbers[i];
      if (goldCells.includes(cell.id)) {
        cell.kind = 'gold';
        cell.resource = GOLD;
      } else {
        cell.resource = /** @type {string} */ (resources.pop());
      }
    });
  });
  return cells;
}
