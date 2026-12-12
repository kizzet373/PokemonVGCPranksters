import assert from 'node:assert/strict';
import test from 'node:test';
import { getPokemonStatRanges, pokemonStatPercent } from '../src/components/table/pokemonStatScale.js';

test('scales each Champions stat independently using only table-eligible Pokemon', () => {
  const ranges = getPokemonStatRanges([
    { count: 20, championsStats: { attack: 90, speed: 95 } },
    { count: 12, championsStats: { attack: 120, speed: 60 } },
    { count: 10, championsStats: { attack: 150, speed: 80 } },
    { count: 9, championsStats: { attack: 200, speed: 200 } },
    { count: 11 },
  ], 10);
  assert.deepEqual(ranges, { attack: { min: 90, max: 150 }, speed: { min: 60, max: 95 } });
  assert.deepEqual([90, 120, 150].map((value) => pokemonStatPercent(value, ranges.attack)), [0, 50, 100]);
});

test('missing and tied stat ranges keep their neutral color', () => {
  assert.equal(pokemonStatPercent(100, { min: 100, max: 100 }), undefined);
  assert.equal(pokemonStatPercent(undefined, { min: 50, max: 100 }), undefined);
});
