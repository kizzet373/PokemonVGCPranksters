import typeMatchups from '../data/type-matchups.json' with { type: 'json' };

export const typeList = typeMatchups.types;

export function multiplierFor(attackType, defenderTypes) {
  return defenderTypes.reduce((total, defenderType) => total * (typeMatchups.attack[attackType]?.[defenderType] ?? 1), 1);
}
