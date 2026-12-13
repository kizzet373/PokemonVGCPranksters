import assert from 'node:assert/strict';
import test from 'node:test';
import { withPokedexMeta } from '../src/data/pokedexMeta.js';
import { indexPokemonStats } from '../src/data/pokemonSearch.js';

test('Pokédex adds scoped tournament metrics and full detail data without replacing its catalog fields', () => {
  const base = { id: 'charizard', name: 'Charizard', dexNumber: 6, baseStats: { hp: 78 } };
  const mega = { id: 'charizard-mega-y', name: 'Mega Charizard Y', dexNumber: 6 };
  const unused = { id: 'bulbasaur', name: 'Bulbasaur', dexNumber: 1 };
  const report = { id: mega.id, name: 'mega charizard y', count: 17, usagePercent: 12, record: { winRate: 52 },
    topSets: [{ item: 'charizardite y' }], topAbilities: [{ ability: 'drought' }], baseAbilities: [{ ability: 'blaze' }] };
  const [baseRow, megaRow, unusedRow] = withPokedexMeta([base, mega, unused], [report], new Map());
  assert.equal(baseRow, base);
  assert.equal(unusedRow, unused);
  assert.equal(megaRow.dexNumber, 6);
  assert.equal(megaRow.name, mega.name);
  assert.equal(megaRow.count, 17);
  assert.equal(megaRow.usagePercent, 12);
  assert.equal(megaRow.record.winRate, 52);
  assert.equal(megaRow.topSets[0].item, 'charizardite y');
  assert.equal(megaRow.meta, report);
});

test('form aliases resolve to the right Pokédex entry without duplicating older report rows', () => {
  const dex = [
    { id: 'tauros', name: 'Tauros' },
    { id: 'tauros-paldea-aqua-breed', name: 'Tauros (Paldea Aqua Breed)' },
    { id: 'meowstic-male-mega', name: 'Mega Meowstic Male' },
  ];
  const name = 'paldean tauros aqua breed';
  const stats = indexPokemonStats([{ name, pokeApiName: dex[1].id }]);
  const rows = withPokedexMeta(dex, [
    { id: 'tauros-paldea-aqua', name, count: 42 },
    { id: dex[1].id, name, count: 2 },
    { id: 'meowstic-m-mega', name: 'mega meowstic-m', count: 12 },
  ], stats);
  assert.deepEqual(rows.map(({ count }) => count), [undefined, 42, 12]);
});
