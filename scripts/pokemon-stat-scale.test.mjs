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
  assert.deepEqual([90, 95, 100, 120, 150].map((value) => pokemonStatPercent(value, ranges.attack)), [0, 25, 50, 70, 100]);
});

test('100 stays yellow even when a stat range falls to one side of it or is tied', () => {
  assert.equal(pokemonStatPercent(100, { min: 100, max: 100 }), 50);
  assert.equal(pokemonStatPercent(75, { min: 50, max: 75 }), 25);
  assert.equal(pokemonStatPercent(120, { min: 120, max: 140 }), 75);
  assert.equal(pokemonStatPercent(90, { min: 90, max: 90 }), undefined);
  assert.equal(pokemonStatPercent(undefined, { min: 50, max: 100 }), undefined);
});
