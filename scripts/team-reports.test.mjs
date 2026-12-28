import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { filterTeamCompositions, readTeamPokemonFilter, teamCompositionLimit } from '../src/data/teamCompositionFilters.js';

const dataDir = new URL('../public/data/', import.meta.url);
const readReport = (path) => JSON.parse(readFileSync(new URL(path, dataDir), 'utf8'));

test('reported team counts are complete for each scope and size even when rows are capped', () => {
  const { scopes } = readReport('usage-stats/index.json');
  for (const scope of scopes) {
    const { teamSizes } = readReport(scope.files.teams);
    assert.deepEqual(teamSizes.map(({ size }) => size), [2, 3, 4, 5, 6]);

    for (const { size, compositionCount, uniquePokemonCount, combos } of teamSizes) {
      const label = `${scope.id}, size ${size}`;
      const visiblePokemon = new Set(combos.flatMap(({ pokemon }) => pokemon.map(({ id }) => id)));
      assert.ok(Number.isInteger(compositionCount) && compositionCount >= 0, label);
      assert.ok(Number.isInteger(uniquePokemonCount) && uniquePokemonCount >= visiblePokemon.size, label);
      assert.equal(combos.length, Math.min(compositionCount, 200), label);
      if (compositionCount === combos.length) assert.equal(uniquePokemonCount, visiblePokemon.size, label);
      if (scope.id === 'full') assert.ok(compositionCount > combos.length, label);
    }
  }
});

test('filter shards contain all compositions and agree with the default report ranks and metrics', () => {
  const { scopes } = readReport('usage-stats/index.json');
  for (const scope of scopes) {
    const { teamSizes, totals } = readReport(scope.files.teams);
    for (const { size, compositionCount, combos } of teamSizes) {
      const shard = readReport(`usage-stats/team-filters/${scope.id}/${size}.json`);
      assert.equal(shard.rows.length, compositionCount, `${scope.id} size ${size}`);
      const filtered = filterTeamCompositions(shard, [], totals.recordsWithTeams);
      assert.equal(filtered.count, compositionCount);
      assert.deepEqual(filtered.combos, combos.map(({ record, ...combo }) => ({ ...combo, record: { winRate: record.winRate } })));
    }
  }
});

test('filters intersect selected Pokemon and can return combinations outside the default top 200', () => {
  const pokemon = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id }));
  const rows = [...Array.from({ length: teamCompositionLimit }, () => [10, 60, 0, 1, 2]), [4, 50, 0, 1, 3], [3, null, 1, 2, 3]];
  const report = { pokemon, rows };
  assert.deepEqual(readTeamPokemonFilter('a,d,a,invalid id'), ['a', 'd']);
  const matches = filterTeamCompositions(report, ['a', 'd'], 100);
  assert.equal(matches.count, 1);
  assert.deepEqual(matches.combos[0], { rank: teamCompositionLimit + 1, count: 4, usagePercent: 4, pokemon: [pokemon[0], pokemon[1], pokemon[3]], record: { winRate: 50 } });
  assert.equal(matches.uniquePokemonCount, 3);
  assert.equal(filterTeamCompositions(report, ['a', 'unknown'], 100).count, 0);
  assert.equal(filterTeamCompositions(report, ['a', 'b'], 100).count, teamCompositionLimit + 1);
});
