import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('the Pokédex covers all National Dex numbers and preserves alternate forms', async () => {
  const { pokemon } = JSON.parse(await readFile(new URL('../public/data/pokedex.json', import.meta.url), 'utf8'));
  const numbers = [...new Set(pokemon.map(({ dexNumber }) => dexNumber))];
  assert.ok(numbers.length >= 1025);
  assert.ok(numbers.every((number, index) => number === index + 1));
  assert.equal(new Set(pokemon.map(({ id }) => id)).size, pokemon.length);
  assert.deepEqual(pokemon.find(({ id }) => id === 'bulbasaur').typing, ['grass', 'poison']);
  assert.equal(pokemon.find(({ id }) => id === 'charizard-mega-x').dexNumber, 6);
  assert.equal(pokemon.find(({ id }) => id === 'meowstic-female-mega').name, 'Mega Meowstic Female');
});
