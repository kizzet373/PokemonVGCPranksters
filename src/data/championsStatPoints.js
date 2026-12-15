import { championsDamageGeneration } from './championsDamage.js';
import { spreadStats } from './championsSpreads.js';

export const maxPoints = 66;
export const maxPerStat = 32;

export function totalPoints(points) {
  return spreadStats.reduce((sum, stat) => sum + (points?.[stat] ?? 0), 0);
}

export function getChampionsBaseStats(species) {
  return species && (championsDamageGeneration.species.get(species.id)?.baseStats ?? species.baseStats);
}
