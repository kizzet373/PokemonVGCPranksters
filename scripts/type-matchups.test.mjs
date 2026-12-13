import assert from 'node:assert/strict';
import test from 'node:test';
import { multiplierFor, typeList } from '../src/utils/typeMatchups.js';

test('all 18 types have a single-type matchup, using neutral as the default', () => {
  assert.equal(new Set(typeList).size, 18);
  for (const attack of typeList) {
    for (const defense of typeList) {
      assert.ok([0, 0.5, 1, 2].includes(multiplierFor(attack, [defense])));
    }
  }
  assert.equal(multiplierFor('fire', ['grass']), 2);
  assert.equal(multiplierFor('grass', ['fire']), 0.5);
  assert.equal(multiplierFor('normal', ['normal']), 1);
});

test('dual typings stack, cancel, and preserve immunity', () => {
  assert.equal(multiplierFor('rock', ['fire', 'flying']), 4);
  assert.equal(multiplierFor('grass', ['fire', 'flying']), 0.25);
  assert.equal(multiplierFor('water', ['fire', 'dragon']), 1);
  assert.equal(multiplierFor('ground', ['fire', 'flying']), 0);
});
