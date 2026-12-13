import assert from 'node:assert/strict';
import test from 'node:test';
import { patchViewParams, readViewSort, resolveViewScope, rowDetailId } from '../src/data/viewParams.js';
import { emptyPokemonFilters, pokemonFilterParams, readPokemonFilters } from '../src/data/pokemonFilters.js';

test('view updates preserve scope and encode row IDs and text without losing special characters', () => {
  const base = new URLSearchParams('scope=full');
  const updated = patchViewParams(base, { detail: rowDetailId({ id: 'foo+bar/&?' }), q: 'A & B' });
  assert.equal(base.toString(), 'scope=full');
  const shared = new URLSearchParams(updated.toString());
  assert.equal(shared.get('detail'), 'foo+bar/&?');
  assert.equal(shared.get('q'), 'A & B');
  assert.equal(patchViewParams(shared, { q: '', detail: null }).toString(), 'scope=full');
  assert.equal(rowDetailId({ name: 'focus sash' }), 'focus sash');
});

test('explicit Full and monthly scopes override the default; invalid routes fall back', () => {
  const scopes = [{ id: 'full' }, { id: '2026-12-m-d' }];
  assert.equal(resolveViewScope(scopes, 'full', '2026-12-m-d'), scopes[0]);
  assert.equal(resolveViewScope(scopes, 'unknown', '2026-12-m-d'), scopes[1]);
  assert.equal(resolveViewScope([], 'full'), null);
});

test('filters and sort round-trip with safe fallbacks for invalid parameters', () => {
  const filters = { types: ['water', 'fairy'], ranges: { hp: { min: '100', max: '' }, winRate: { min: '52.5', max: '99' } } };
  const params = patchViewParams('sort=winRate&dir=asc', pokemonFilterParams(filters));
  assert.deepEqual(readPokemonFilters(params, ['water', 'fairy']), filters);
  assert.deepEqual(readPokemonFilters(patchViewParams(params, pokemonFilterParams(emptyPokemonFilters)), ['water']), emptyPokemonFilters);
  assert.deepEqual(readPokemonFilters(new URLSearchParams('types=bug,water,water&hp-min=80&hp-max=60'), ['water']),
    { types: ['water'], ranges: {} });
  const fallback = { id: 'usagePercent', desc: true };
  assert.deepEqual(readViewSort(params, [{ id: 'winRate' }], fallback), { id: 'winRate', desc: false });
  assert.equal(readViewSort(params, [], fallback), fallback);
});
