// Combat math (pure): building attack and defense, fight result and win odds. Rules: docs/trial-rules.md.

import { BUILDING_STATS } from '../config.js';

const DIE_FACES = 6;

/**
 * Sum of one stat (attack or defense) of a player's own buildings on the given intersections.
 * @param {Record<number, import('./state.js').Building>} buildings
 * @param {number} player
 * @param {number[]} points
 * @param {'attack' | 'defense'} stat
 */
export function buildingBonus(buildings, player, points, stat) {
  let bonus = 0;
  for (const p of points) {
    const b = buildings[p];
    if (b && b.owner === player) bonus += BUILDING_STATS[b.type][stat];
  }
  return bonus;
}

/**
 * Resolve one fight. The defender wins ties.
 * @param {{attackerTroops: number, attackerBonus: number, defenderTroops: number, defenderBonus: number, attackerDie: number, defenderDie: number}} f
 *   Troop values are already multiplied by TROOPS.fightValue.
 */
export function resolveFight(f) {
  const attackerTotal = f.attackerTroops + f.attackerBonus + f.attackerDie;
  const defenderTotal = f.defenderTroops + f.defenderBonus + f.defenderDie;
  return { attackerTotal, defenderTotal, attackerWins: attackerTotal > defenderTotal };
}

/**
 * Chance (0-1) that the attacker wins with this edge: attacker total minus defender total, without the dice.
 * @param {number} edge
 */
export function winChance(edge) {
  let wins = 0;
  for (let a = 1; a <= DIE_FACES; a++) for (let d = 1; d <= DIE_FACES; d++) if (edge + a > d) wins++;
  return wins / (DIE_FACES * DIE_FACES);
}
