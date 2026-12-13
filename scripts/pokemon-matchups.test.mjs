import assert from 'node:assert/strict';
import test from 'node:test';
import { commonMoveset, damagingMoves, groupMovesetCoverage, matchupTypes, moveEffectiveness, worstPokemonMatchups } from '../src/data/pokemonMatchups.js';

const entry = (id, typing, attacks, count = 1) => ({ id, name: id, typing, count, topSets: [{ attacks }] });

test('only damaging moves on the most common set count toward each type matchup', () => {
  const pokemon = entry('sample', ['Normal'], ['protect', 'thunder wave', 'flamethrower', 'energy ball']);
  pokemon.topSets.push({ attacks: ['surf'] });
  const moves = commonMoveset(pokemon);
  assert.equal(moves.length, 4);
  const attacks = damagingMoves(moves);
  assert.deepEqual(attacks.map(({ type }) => type), ['fire', 'grass']);
  const coverage = groupMovesetCoverage(attacks);
  assert.ok(coverage.get(2).includes('water'));
  assert.ok(coverage.get(2).includes('steel'));
  assert.ok(coverage.get(0.5).includes('dragon'));
  assert.equal([...coverage.values()].flat().length, 18);
  assert.equal(groupMovesetCoverage([]).size, 0);
});

test('move-specific matchups respect Freeze-Dry and Flying Press', () => {
  const [freezeDry, flyingPress] = commonMoveset(entry('sample', [], ['freeze-dry', 'flying press']));
  assert.equal(moveEffectiveness(freezeDry, ['water', 'dragon']), 4);
  assert.equal(moveEffectiveness(flyingPress, ['bug']), 1);
  assert.equal(moveEffectiveness(flyingPress, ['ghost', 'grass']), 0);
});

test('worst matchups compare both best hits, skip unknown sets and mirrors, and cap the ranking', () => {
  const pokemon = entry('sample', ['fire', 'flying'], ['heat wave', 'protect']);
  const opponents = [
    { ...pokemon },
    entry('no-attacks', ['rock'], ['protect', 'toxic']),
    entry('no-typing', [], ['rock slide']),
    entry('wins', ['grass'], ['tackle']),
    entry('unfavorable', ['rock', 'water'], ['rock slide', 'protect']),
    entry('less-bad', ['rock'], ['rock slide']),
    ...Array.from({ length: 5 }, (_, i) => entry(`other-${i}`, ['water'], ['stone edge'], i)),
  ];
  const result = worstPokemonMatchups(pokemon, pokemon.typing, damagingMoves(commonMoveset(pokemon)), opponents,
    (opponent) => matchupTypes(opponent.typing));
  assert.equal(result.length, 5);
  assert.equal(result[0].opponent.id, 'unfavorable');
  assert.equal(result[0].incoming.move.id, 'rockslide');
  assert.equal(result[0].incoming.value, 4);
  assert.equal(result[0].outgoing.value, 0.25);
  assert.equal(result[1].opponent.id, 'other-4');
  assert.ok(result.every(({ score }) => score > 0));
  assert.deepEqual(worstPokemonMatchups(pokemon, pokemon.typing, [], opponents, () => ['rock']), []);
});

test('equal multipliers show the stronger base-power move', () => {
  const pokemon = entry('sample', ['grass'], ['fake out', 'body slam']);
  const opponent = entry('opponent', ['flying'], ['brave bird']);
  const [result] = worstPokemonMatchups(pokemon, pokemon.typing, damagingMoves(commonMoveset(pokemon)), [opponent],
    ({ typing }) => typing);
  assert.equal(result.outgoing.move.id, 'bodyslam');
  assert.equal(result.outgoing.value, 1);
});
