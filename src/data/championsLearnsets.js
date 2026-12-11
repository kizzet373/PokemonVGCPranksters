import { toId } from '../utils/championStats.js';

export function getLearnsetMoveIds(snapshot, ...speciesNames) {
  for (const name of speciesNames) {
    const entry = snapshot?.species[toId(name)];
    const indexes = typeof entry === 'string' ? snapshot.species[entry] : entry;

    if (Array.isArray(indexes)) return indexes.map((index) => snapshot.moves[index]);
  }

  return [];
}
