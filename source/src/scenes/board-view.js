// Draws the board on the canvas: cells, numbers, troops, roads, buildings and highlights. Greybox shapes only.

import { BOARD_VIEW, DICE, PLAYERS, TROOPS, VIEW } from '../config.js';
import { rolledNumberScale } from '../ui/dice-roll.js';
import { boardLayout } from './board-layout.js';

/** @typedef {import('./board-layout.js').Layout} Layout */

const C = BOARD_VIEW.colors;
const OUTLINE = '#0d0e13';

/**
 * @typedef {object} Highlights
 * @property {number[]} [moves] Cells the selected troops can move to.
 * @property {number[]} [attacks] Cells the selected troops can attack.
 * @property {number | null} [source] Selected cell with your troops.
 * @property {{from: number, to: number, count: number, player: number} | null} [preview] Move being chosen:
 *   the troops that leave are drawn faded in the source, and the ones that arrive as ghosts in the destination.
 * @property {number[]} [rings] Buildings in a building attack (white rings).
 * @property {number[]} [points] Intersections with something to do (circles).
 * @property {number[]} [roads] Edges where a road can be built (slots).
 * @property {number | null} [sourcePoint] Settlement being moved.
 * @property {number | null} [selectedCell]
 * @property {number | null} [hoverCell]
 * @property {number | null} [hoverPoint] Circle under the pointer.
 * @property {number | null} [hoverRoad] Road slot under the pointer.
 * @property {{point: number, type: 'settlement' | 'castle' | 'cannon' | 'port'} | null} [ghost] Building a click would place, drawn faded.
 * @property {number} [player] Active player (color of slots and ghosts).
 * @property {{cell: number, count: number}[]} [recruits] Where the active player can recruit: `count` white rings in
 *   the cell's empty troop slots, one per troop they could buy there.
 * @property {{sum: number, age: number} | null} [rolled] Last roll: the cells with this number get a white ring, and
 *   their number pulses for DICE.pulseSeconds after the roll (`age`: seconds since the roll).
 */

/** @param {number | null} owner */
const ownerColor = (owner) => (owner === null ? PLAYERS.grey : PLAYERS.colors[owner]);

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../systems/state.js').GameState} state
 * @param {Highlights} hl
 */
export function drawBoard(ctx, state, hl) {
  const L = boardLayout(state.size);
  ctx.fillStyle = VIEW.background;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const player = hl.player ?? state.current;

  for (const cell of state.cells) drawCell(ctx, L, cell, hl.rolled ?? null);
  for (const id of hl.moves ?? []) fillCell(ctx, L, id, C.target);
  for (const id of hl.attacks ?? []) fillCell(ctx, L, id, C.attack);
  for (const cell of state.cells) drawTroops(ctx, L, cell, hl.preview ?? null);
  for (const spot of hl.recruits ?? []) drawRecruitRings(ctx, L, state.cells[spot.cell], spot.count);
  if (hl.hoverCell != null && hl.hoverPoint == null && hl.hoverRoad == null) strokeCell(ctx, L, hl.hoverCell, 'rgba(255,255,255,0.5)', 2);
  if (hl.selectedCell != null) strokeCell(ctx, L, hl.selectedCell, C.select, 3);

  for (const [edge, owner] of Object.entries(state.roads)) drawRoad(ctx, L, Number(edge), ownerColor(owner), 1);
  // After the roads, so the slots over rival roads (which can be built over) stay visible.
  for (const e of hl.roads ?? []) drawRoadSlot(ctx, L, e, PLAYERS.colors[player], e === hl.hoverRoad);
  for (const [point, b] of Object.entries(state.buildings)) drawBuilding(ctx, L, Number(point), b.type, ownerColor(b.owner), 1);
  for (const id of hl.points ?? []) drawPointCircle(ctx, L, id, id === hl.hoverPoint, id in state.buildings);
  if (hl.ghost) drawBuilding(ctx, L, hl.ghost.point, hl.ghost.type, PLAYERS.colors[player], 0.6);
  if (hl.sourcePoint != null) ringPoint(ctx, L, hl.sourcePoint, C.select, 3);
  for (const p of hl.rings ?? []) ringPoint(ctx, L, p, C.select, 3);
  if (hl.source != null) strokeCell(ctx, L, hl.source, C.select, 4);
}

/**
 * Troops of a cell on a ring of slots. With a move preview, the troops that leave are faded and the
 * ones that arrive are ghosts with a dashed outline.
 * @param {CanvasRenderingContext2D} ctx @param {Layout} L
 * @param {import('../systems/board.js').Cell} cell
 * @param {{from: number, to: number, count: number, player: number} | null} preview
 */
function drawTroops(ctx, L, cell, preview) {
  const slots = TROOPS.maxPerCell;
  const leaving = preview && preview.from === cell.id ? preview.count : 0;
  const arriving = preview && preview.to === cell.id ? preview.count : 0;
  let slot = 0;
  cell.troops.forEach((n, player) => {
    // The last `leaving` troops of the mover in the source are the ones that go.
    const firstLeaving = preview && player === preview.player ? n - leaving : n;
    for (let i = 0; i < n && slot < slots; i++, slot++) drawTroop(ctx, L.troopSlot(cell.id, slot, slots), PLAYERS.colors[player], i >= firstLeaving ? 'leaving' : 'solid');
  });
  for (let i = 0; i < arriving && slot < slots; i++, slot++) drawTroop(ctx, L.troopSlot(cell.id, slot, slots), PLAYERS.colors[/** @type {number} */ (preview?.player)], 'arriving');
}

/**
 * White rings in the empty troop slots of a cell: troops the active player can recruit there.
 * @param {CanvasRenderingContext2D} ctx @param {Layout} L @param {import('../systems/board.js').Cell} cell @param {number} count
 */
function drawRecruitRings(ctx, L, cell, count) {
  const slots = TROOPS.maxPerCell;
  const used = cell.troops.reduce((a, b) => a + b, 0);
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  for (let k = 0; k < count && used + k < slots; k++) {
    const p = L.troopSlot(cell.id, used + k, slots);
    ctx.beginPath();
    ctx.arc(p.x, p.y, BOARD_VIEW.troopRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * One troop token. Previews: 'leaving' is faded, 'arriving' is a ghost with a dashed outline.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x: number, y: number}} p
 * @param {string} color
 * @param {'solid' | 'leaving' | 'arriving'} look
 */
function drawTroop(ctx, p, color, look) {
  ctx.save();
  ctx.globalAlpha = look === 'solid' ? 1 : look === 'leaving' ? 0.3 : 0.55;
  ctx.beginPath();
  ctx.arc(p.x, p.y, BOARD_VIEW.troopRadius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = look === 'arriving' ? '#ffffff' : OUTLINE;
  if (look === 'arriving') ctx.setLineDash([3, 3]);
  ctx.stroke();
  ctx.restore();
}

/** @param {CanvasRenderingContext2D} ctx @param {Layout} L @param {number} id @param {string} color */
function fillCell(ctx, L, id, color) {
  const r = L.cellRect(id);
  ctx.fillStyle = color;
  ctx.fillRect(r.x, r.y, r.w, r.h);
}

/**
 * @param {CanvasRenderingContext2D} ctx @param {Layout} L @param {import('../systems/board.js').Cell} cell
 * @param {{sum: number, age: number} | null} rolled
 */
function drawCell(ctx, L, cell, rolled) {
  const r = L.cellRect(cell.id);
  ctx.fillStyle = C[/** @type {keyof typeof C} */ (cell.resource)];
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeStyle = C.grid;
  ctx.lineWidth = 2;
  ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
  const c = L.cellCenter(cell.id);
  const hit = rolled !== null && cell.number === rolled.sum;
  const scale = hit ? rolledNumberScale(rolled.age, DICE) : 1;
  if (hit) {
    // The white ring marks the cells of the last roll.
    ctx.beginPath();
    ctx.arc(c.x, c.y, BOARD_VIEW.numberRadius * scale + 6, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
  drawNumber(ctx, c.x, c.y, cell.number, scale);
}

/** @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} n @param {number} scale */
function drawNumber(ctx, x, y, n, scale) {
  const radius = BOARD_VIEW.numberRadius * scale;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = C.number;
  ctx.fill();
  const hot = n === 6 || n === 8;
  ctx.fillStyle = hot ? C.numberHot : C.numberText;
  ctx.font = `bold ${radius}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(n), x, y - 2);
  // Pips: how likely the number is (ways to roll it with two dice).
  const pips = 6 - Math.abs(7 - n);
  for (let i = 0; i < pips; i++) {
    ctx.beginPath();
    ctx.arc(x + (i - (pips - 1) / 2) * 4 * scale, y + radius * 0.62, 1.3 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * A road along a cell side, kept clear of the intersections so the buildings stay visible.
 * @param {CanvasRenderingContext2D} ctx @param {Layout} L @param {number} edge @param {string} color @param {number} alpha
 */
function drawRoad(ctx, L, edge, color, alpha) {
  const [a, b] = L.board.edgeEnds(edge).map(L.pointPos);
  const inset = BOARD_VIEW.buildingSize + 4;
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const ux = (b.x - a.x) / len;
  const uy = (b.y - a.y) / len;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x + ux * inset, a.y + uy * inset);
  ctx.lineTo(b.x - ux * inset, b.y - uy * inset);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = BOARD_VIEW.roadWidth + 4;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = BOARD_VIEW.roadWidth;
  ctx.stroke();
  ctx.restore();
}

/**
 * Where a road can be built: a small dashed mark in the middle of the side; under the pointer, a faded road.
 * @param {CanvasRenderingContext2D} ctx @param {Layout} L @param {number} edge @param {string} color @param {boolean} hover
 */
function drawRoadSlot(ctx, L, edge, color, hover) {
  if (hover) return drawRoad(ctx, L, edge, color, 0.6);
  // A short dashed stroke along the side, unlike the round intersection circles.
  const m = L.edgeMid(edge);
  const [a, b] = L.board.edgeEnds(edge).map(L.pointPos);
  const half = 14;
  const ux = Math.sign(b.x - a.x);
  const uy = Math.sign(b.y - a.y);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(m.x - ux * half, m.y - uy * half);
  ctx.lineTo(m.x + ux * half, m.y + uy * half);
  ctx.lineWidth = 4;
  ctx.strokeStyle = C.point;
  ctx.stroke();
  ctx.restore();
}

/**
 * Clickable circle on an intersection: place, build, promote, trade or move a settlement.
 * Around an existing building it is a ring, so the building stays visible.
 * @param {CanvasRenderingContext2D} ctx @param {Layout} L
 * @param {number} id
 * @param {boolean} hover
 * @param {boolean} hasBuilding
 */
function drawPointCircle(ctx, L, id, hover, hasBuilding) {
  const { x, y } = L.pointPos(id);
  ctx.beginPath();
  if (hasBuilding) {
    ctx.arc(x, y, BOARD_VIEW.buildingSize + 6, 0, Math.PI * 2);
    ctx.lineWidth = hover ? 4 : 2;
    ctx.strokeStyle = C.point;
    ctx.stroke();
    return;
  }
  ctx.arc(x, y, BOARD_VIEW.pointCircle + (hover ? 3 : 0), 0, Math.PI * 2);
  ctx.fillStyle = hover ? C.point : 'rgba(255,255,255,0.25)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = C.point;
  ctx.stroke();
}

/**
 * @param {CanvasRenderingContext2D} ctx @param {Layout} L
 * @param {number} point
 * @param {'settlement' | 'castle' | 'cannon' | 'port'} type
 * @param {string} color
 * @param {number} alpha
 */
function drawBuilding(ctx, L, point, type, color, alpha) {
  const { x, y } = L.pointPos(point);
  const s = BOARD_VIEW.buildingSize;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  if (type === 'settlement') {
    // House: square with a roof.
    ctx.moveTo(x - s * 0.8, y + s * 0.8);
    ctx.lineTo(x - s * 0.8, y - s * 0.1);
    ctx.lineTo(x, y - s);
    ctx.lineTo(x + s * 0.8, y - s * 0.1);
    ctx.lineTo(x + s * 0.8, y + s * 0.8);
  } else if (type === 'castle') {
    // Keep with three merlons.
    const w = s * 2.2;
    const h = s * 1.9;
    ctx.moveTo(x - w / 2, y + h / 2);
    ctx.lineTo(x - w / 2, y - h / 2);
    for (let i = 0; i < 5; i++) {
      const left = x - w / 2 + (i * w) / 5;
      const top = i % 2 === 0 ? y - h / 2 : y - h / 2 + 6;
      ctx.lineTo(left, top);
      ctx.lineTo(left + w / 5, top);
    }
    ctx.lineTo(x + w / 2, y + h / 2);
  } else if (type === 'cannon') {
    // Cannon: a wheel with a barrel pointing up and right.
    ctx.arc(x - s * 0.25, y + s * 0.35, s * 0.6, 0, Math.PI * 2);
    ctx.moveTo(x - s * 0.6, y - s * 0.05);
    ctx.lineTo(x + s * 0.75, y - s * 0.95);
    ctx.lineTo(x + s * 1.05, y - s * 0.5);
    ctx.lineTo(x - s * 0.2, y + s * 0.45);
  } else {
    // Port: a circle with an anchor mark.
    ctx.arc(x, y, s, 0, Math.PI * 2);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (type === 'port') {
    ctx.beginPath();
    ctx.moveTo(x, y - s * 0.6);
    ctx.lineTo(x, y + s * 0.55);
    ctx.moveTo(x - s * 0.55, y + s * 0.15);
    ctx.quadraticCurveTo(x, y + s * 0.95, x + s * 0.55, y + s * 0.15);
    ctx.stroke();
  }
  ctx.restore();
}

/** @param {CanvasRenderingContext2D} ctx @param {Layout} L @param {number} id @param {string} color @param {number} width */
function strokeCell(ctx, L, id, color, width) {
  const r = L.cellRect(id);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.strokeRect(r.x + width / 2, r.y + width / 2, r.w - width, r.h - width);
}

/** @param {CanvasRenderingContext2D} ctx @param {Layout} L @param {number} id @param {string} color @param {number} width */
function ringPoint(ctx, L, id, color, width) {
  const { x, y } = L.pointPos(id);
  ctx.beginPath();
  ctx.arc(x, y, BOARD_VIEW.buildingSize + 5, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}
