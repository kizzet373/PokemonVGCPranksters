import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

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
