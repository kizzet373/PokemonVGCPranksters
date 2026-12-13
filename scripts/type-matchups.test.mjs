import assert from 'node:assert/strict';
import test from 'node:test';
import { groupTypeMatchups, multiplierFor, typeList } from '../src/utils/typeMatchups.js';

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

test('defense groups incoming types once and offense groups each attacking type independently', () => {
  const defense = groupTypeMatchups({ defenderTypes: ['fire', 'flying'] });
  assert.deepEqual(defense.get(4), ['rock']);
  assert.deepEqual(defense.get(0), ['ground']);
  assert.deepEqual(defense.get(0.25), ['grass', 'bug']);
  assert.equal(new Set([...defense.values()].flat()).size, 18);
  const fire = groupTypeMatchups({ attackType: 'fire' });
  const flying = groupTypeMatchups({ attackType: 'flying' });
  assert.ok(fire.get(2).includes('steel'));
  assert.ok(flying.get(0.5).includes('steel'));
});
