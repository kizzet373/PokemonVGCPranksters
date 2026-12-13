import typeMatchups from '../data/type-matchups.json' with { type: 'json' };

export const typeList = typeMatchups.types;

export function multiplierFor(attackType, defenderTypes) {
  return defenderTypes.reduce((total, defenderType) => total * (typeMatchups.attack[attackType]?.[defenderType] ?? 1), 1);
}

export function groupTypeMatchups({ attackType, defenderTypes = [] }) {
  const groups = new Map();
  for (const type of typeList) {
    const value = attackType ? multiplierFor(attackType, [type]) : multiplierFor(type, defenderTypes);
    if (!groups.has(value)) groups.set(value, []);
    groups.get(value).push(type);
  }
  return groups;
}
