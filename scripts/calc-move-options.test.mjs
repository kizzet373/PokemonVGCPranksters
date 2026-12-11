import assert from 'node:assert/strict';
import test from 'node:test';
import { rankCalcMoveOptions } from '../src/data/calcMoveOptions.js';

const moves = ['Absorb', 'Bounce', 'Crunch', 'Dig', 'Earthquake', 'Fly', 'Gust', 'Haze', 'Iron Head', 'Jump Kick']
  .map((name) => ({ id: name.toLowerCase().replace(' ', ''), name }));

test('highlights up to eight legal moves in usage order, then sorts the rest by name', () => {
  const ranks = ['jumpkick', 'illegal', 'ironhead', 'haze', 'gust', 'fly', 'earthquake', 'dig', 'bounce', 'crunch', 'absorb'];
  const options = rankCalcMoveOptions(moves, ranks);
  assert.deepEqual(options.map(({ id }) => id), [
    'jumpkick', 'ironhead', 'haze', 'gust', 'fly', 'earthquake', 'dig', 'bounce', 'absorb', 'crunch',
  ]);
  assert.equal(options.filter(({ isPopular }) => isPopular).length, 8);
  assert.ok(options.slice(0, 8).every(({ isPopular }) => isPopular));
});

test('does not highlight unplayed moves or duplicate an observed move', () => {
  const options = rankCalcMoveOptions(moves, ['crunch', 'crunch', 'illegal']);
  assert.deepEqual(options.map(({ id }) => id), ['crunch', ...moves.filter(({ id }) => id !== 'crunch').map(({ id }) => id)]);
  assert.equal(options.filter(({ isPopular }) => isPopular).length, 1);
  assert.deepEqual(rankCalcMoveOptions([...moves].reverse()), moves);
});
