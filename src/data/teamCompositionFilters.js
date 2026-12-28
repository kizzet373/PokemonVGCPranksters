export const teamCompositionLimit = 200;

export function readTeamPokemonFilter(value) {
  return [...new Set((value ?? '').split(',').filter((id) => /^[a-z0-9-]+$/.test(id)))].slice(0, 6);
}

export function filterTeamCompositions({ pokemon, rows }, ids, teamCount) {
  const indexById = new Map(pokemon.map(({ id }, index) => [id, index]));
  const required = ids.map((id) => indexById.get(id));
  const combos = [];
  const matchingPokemon = new Set();
  let count = 0;
  if (required.includes(undefined)) return { combos, count, uniquePokemonCount: 0 };

  for (const [index, row] of rows.entries()) {
    if (!required.every((member) => row.includes(member, 2))) continue;
    count += 1;
    for (let member = 2; member < row.length; member += 1) matchingPokemon.add(row[member]);
    if (combos.length >= teamCompositionLimit) continue;
    const [records, winRate, ...members] = row;
    const usagePercent = teamCount ? Number(((records / teamCount) * 100).toFixed(4)) : 0;
    combos.push({ rank: index + 1, pokemon: members.map((member) => pokemon[member]), count: records,
      usagePercent, record: { winRate } });
  }

  return { combos, count, uniquePokemonCount: matchingPokemon.size };
}
