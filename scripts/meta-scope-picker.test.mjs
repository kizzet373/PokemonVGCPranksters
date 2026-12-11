import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultMetaScope, groupMetaPeriods, metaPeriodId, scopeForMetaPeriod } from '../src/data/metaScopes.js';

const scope = (month, format, count) => ({
  id: `${month}-${format.toLowerCase()}`, type: 'month', month, format, totals: { tournaments: count },
});
const full = { id: 'full', type: 'full' };
const juneA = scope('2026-06', 'M-A', 73);
const juneB = scope('2026-06', 'M-B', 49);
const julyB = scope('2026-07', 'M-B', 116);
const julyC = scope('2026-07', 'M-C', 1);

test('groups existing month and regulation shards without creating a mixed scope', () => {
  const periods = groupMetaPeriods([julyC, full, juneB, julyB, juneA, { type: 'month', month: '2026-08' }]);
  assert.deepEqual([...periods.keys()], ['full', '2026-06', '2026-07']);
  assert.deepEqual(periods.get('2026-06'), [juneA, juneB]);
  assert.deepEqual(periods.get('full'), [full]);
  assert.equal(metaPeriodId(juneA), '2026-06');
  assert.equal(metaPeriodId(full), 'full');
});

test('keeps the same regulation when present and uses the existing default rule otherwise', () => {
  assert.equal(scopeForMetaPeriod([juneA, juneB], julyB), juneB);
  assert.equal(scopeForMetaPeriod([julyB, julyC], juneA), julyB);
  assert.equal(scopeForMetaPeriod([julyB, julyC], full), julyB);
  assert.equal(scopeForMetaPeriod([full], julyB), full);
  assert.equal(scopeForMetaPeriod([julyC], juneA), julyC);
  assert.equal(scopeForMetaPeriod(undefined, full), null);
  assert.equal(defaultMetaScope([full, juneB, julyB, julyC]), julyB);
});
