export function rankCalcMoveOptions(learnableMoves, rankedIds = []) {
  const remaining = new Map(learnableMoves.map((move) => [move.id, move]));
  const popular = [];

  for (const id of rankedIds) {
    if (popular.length === 8) break;
    const move = remaining.get(id);
    if (!move) continue;

    popular.push({ id, name: move.name, isPopular: true });
    remaining.delete(id);
  }

  return [...popular, ...[...remaining.values()].sort((a, b) => a.name.localeCompare(b.name))];
}
