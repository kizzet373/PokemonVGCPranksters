import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isAllFormatsScope, isFullScope, isRegulationMonthScope } from '../src/data/metaScopes.js';

const dataDir = new URL('../public/data/', import.meta.url);
const readReport = (file) => JSON.parse(readFileSync(new URL(file, dataDir), 'utf8'));

test('full regulation reports cover exactly the tournaments in each format', () => {
  const { scopes } = readReport('usage-stats/index.json');
  const { scopes: eloScopes } = readReport('prankster-elo/index.json');
  const monthly = scopes.filter(isRegulationMonthScope);
  const allTime = scopes.filter((scope) => isFullScope(scope) && !isAllFormatsScope(scope));
  assert.deepEqual(new Set(allTime.map(({ format }) => format)), new Set(monthly.map(({ format }) => format)));
  assert.equal(allTime.reduce((total, scope) => total + scope.totals.tournaments, 0), scopes.find(isAllFormatsScope).totals.tournaments);

  for (const scope of allTime) {
    const months = monthly.filter(({ format }) => format === scope.format);
    for (const key of ['tournaments', 'recordsWithTeams', 'pokemonSets', 'totalGamesPlayed']) {
      assert.equal(scope.totals[key], months.reduce((total, month) => total + month.totals[key], 0), `${scope.id} ${key}`);
    }
    Object.values(scope.files).forEach((file) => {
      const report = readReport(file);
      assert.equal(report.scope.id, scope.id);
      assert.equal(report.scope.format, scope.format);
      assert.equal(report.totals.tournaments, scope.totals.tournaments);
    });

    const elo = eloScopes.find(({ id }) => id === scope.id);
    assert.equal(elo.format, scope.format);
    assert.equal(readReport(elo.file).totals.tournaments, scope.totals.tournaments);
    const results = readReport(`usage-stats/pokemon-results/${scope.id}.json`);
    const resultTournaments = Object.values(results.tournaments);
    assert.ok(resultTournaments.length > 0);
    assert.ok(resultTournaments.every(({ format }) => format === scope.format));
  }
});
