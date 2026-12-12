import assert from 'node:assert/strict';
import test from 'node:test';
import { calculate, calcStat, Field, Generations, Move, Pokemon } from '../src/vendor/champions-calc.js';

const gen = Generations.get(0);
const defender = new Pokemon(gen, 'Rillaboom', { level: 50 });

function damage(species, move, options, field = {}) {
  return calculate(gen, new Pokemon(gen, species, { level: 50, ...options }), defender, new Move(gen, move), new Field({ gameType: 'Doubles', ...field })).range();
}

test('Facade doubles when burned and ignores the physical burn penalty', () => {
  const neutral = damage('Zangoose', 'Facade', { ability: 'Immunity' });
  assert.ok(damage('Zangoose', 'Facade', { ability: 'Immunity', status: 'brn' })[0] > neutral[1]);
  assert.ok(damage('Zangoose', 'Slash', { status: 'brn' })[1] < damage('Zangoose', 'Slash')[0]);
});

test('Toxic Boost doubles physical power for poison and bad poison, but not burn', () => {
  const boosted = damage('Zangoose', 'Facade', { ability: 'Toxic Boost', status: 'psn' });
  assert.deepEqual(boosted, damage('Zangoose', 'Facade', { ability: 'Toxic Boost', status: 'tox' }));
  assert.ok(boosted[0] > damage('Zangoose', 'Facade', { ability: 'Immunity', status: 'psn' })[1]);
  assert.deepEqual(damage('Zangoose', 'Facade', { ability: 'Toxic Boost', status: 'brn' }),
    damage('Zangoose', 'Facade', { ability: 'Immunity', status: 'brn' }));
});

test('Fire Boost applies after Mega Evolution regardless of the new ability', () => {
  const mega = { ability: 'Water Compaction', item: 'Heatranite' };
  assert.ok(damage('Heatran-Mega', 'Heat Wave', mega, { attackerSide: { isFireBoost: true } })[0] > damage('Heatran-Mega', 'Heat Wave', mega)[1]);
  assert.equal(gen.species.get('tatsugiricurlymega').abilities[0], 'Special Order');
});

test('Champions applies nature to the invested stat and keeps the move in Doubles spread mode', () => {
  assert.equal(calcStat(gen, 'atk', 115, 31, 32, 50, 'Adamant'), 183);
  assert.equal(gen.moves.get('rockslide').target, 'allAdjacentFoes');
  assert.ok(damage('Zangoose', 'Rock Slide')[1] < damage('Zangoose', 'Rock Slide', {}, { gameType: 'Singles' })[1]);
});
