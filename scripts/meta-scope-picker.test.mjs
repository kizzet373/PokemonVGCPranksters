import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultMetaScope, groupMetaPeriods, isAllFormatsScope, matchesMetaScope, metaPeriodId, scopeForMetaPeriod } from '../src/data/metaScopes.js';
import { tournamentReportScopes } from './report-scopes.mjs';

const scope = (month, format, count) => ({
  id: `${month}-${format.toLowerCase()}`, type: 'month', month, format, totals: { tournaments: count },
});
const full = { id: 'full', type: 'full' };
const juneA = scope('2026-06', 'M-A', 73);
const juneB = scope('2026-06', 'M-B', 49);
const julyB = scope('2026-07', 'M-B', 116);
const julyC = scope('2026-07', 'M-C', 1);
const fullB = { id: 'full-m-b', type: 'full', format: 'M-B' };

test('groups existing month and regulation shards without creating a mixed scope', () => {
  const periods = groupMetaPeriods([fullB, julyC, full, juneB, julyB, juneA, { type: 'month', month: '2026-08' }]);
  assert.deepEqual([...periods.keys()], ['full', '2026-06', '2026-07']);
  assert.deepEqual(periods.get('2026-06'), [juneA, juneB]);
  assert.deepEqual(periods.get('full'), [full, fullB]);
  assert.equal(metaPeriodId(juneA), '2026-06');
  assert.equal(metaPeriodId(full), 'full');
  assert.equal(metaPeriodId(fullB), 'full');
});

test('keeps the same regulation when present and uses the existing default rule otherwise', () => {
  assert.equal(scopeForMetaPeriod([juneA, juneB], julyB), juneB);
  assert.equal(scopeForMetaPeriod([julyB, julyC], juneA), julyB);
  assert.equal(scopeForMetaPeriod([julyB, julyC], full), julyB);
  assert.equal(scopeForMetaPeriod([full], julyB), full);
  assert.equal(scopeForMetaPeriod([full, fullB], julyB), fullB);
  assert.equal(scopeForMetaPeriod([full, fullB], juneA), full);
  assert.equal(scopeForMetaPeriod([juneA, juneB], fullB), juneB);
  assert.equal(scopeForMetaPeriod([julyC], juneA), julyC);
  assert.equal(scopeForMetaPeriod(undefined, full), null);
  assert.equal(defaultMetaScope([full, juneB, julyB, julyC]), julyB);
  assert.equal(defaultMetaScope([fullB, full, juneB, julyB, julyC]), julyB);
});

test('all-time regulation scopes match history for that regulation only', () => {
  const juneTournament = { date: '2026-06-23', format: 'm-b' };
  const julyTournament = { date: '2026-07-12', format: 'M-B' };
  const otherTournament = { date: '2026-06-20', format: 'm-a' };

  assert.ok(matchesMetaScope(juneTournament, fullB));
  assert.ok(matchesMetaScope(julyTournament, fullB));
  assert.ok(!matchesMetaScope(otherTournament, fullB));
  assert.ok(matchesMetaScope(otherTournament, full));
  assert.ok(matchesMetaScope(juneTournament, juneB));
  assert.ok(!matchesMetaScope(julyTournament, juneB));
  assert.ok(isAllFormatsScope(full));
  assert.ok(!isAllFormatsScope(fullB));
  assert.deepEqual(tournamentReportScopes(juneTournament).map(({ id }) => id), ['2026-06-m-b', 'full-m-b']);
  assert.deepEqual(tournamentReportScopes(julyTournament).map(({ id }) => id), ['2026-07-m-b', 'full-m-b']);
});
