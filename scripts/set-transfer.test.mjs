import assert from 'node:assert/strict';
import test from 'node:test';
import { Generations } from '../src/vendor/champions-calc.js';
import { defaultChampionsSpread } from '../src/data/defaultChampionsSpread.js';
import { makeSetTransfer, readSetTransfer, resolveTransferredSpread, resolveTransferScope, resolveTransferSpecies } from '../src/data/setTransfer.js';

const exact = { id: 'rillaboom', name: 'rillaboom', nature: 'adamant', statPoints: [18, 25, 1, 0, 9, 13], attacks: ['wood hammer'] };
const fallback = defaultChampionsSpread({ atk: 110, spa: 90, def: 100, spd: 70, spe: 90 }, 0, '');
const getNature = (value) => ({ adamant: 'Adamant', jolly: 'Jolly' })[value];

test('only actual standings transfers mark the source spread as published', () => {
  const roundTrip = (options) => readSetTransfer(JSON.stringify(makeSetTransfer(exact, exact, options)));
  const tournament = { date: '2026-10-03', format: 'm-c' };
  const published = roundTrip({ tournament, published: true });
  const aggregate = roundTrip({ scope: { id: '2026-10-m-c', month: '2026-10', format: 'm-c' } });
  const observed = { nature: 'jolly', points: [2, 32, 0, 0, 0, 32] };
  assert.equal(resolveTransferredSpread(published, observed, fallback, getNature).spreadOrigin, 'published');
  assert.deepEqual(resolveTransferredSpread(published, observed, fallback, getNature).points, { hp: 18, atk: 25, def: 1, spa: 0, spd: 9, spe: 13 });
  assert.equal(resolveTransferredSpread({ ...published, nature: '' }, observed, fallback, getNature).spreadOrigin, 'published-points');
  assert.equal(resolveTransferredSpread({ ...published, points: null }, observed, fallback, getNature).spreadOrigin, 'published-nature');
  assert.equal(resolveTransferredSpread(aggregate, observed, fallback, getNature).spreadOrigin, 'estimated');
  assert.equal(resolveTransferredSpread(aggregate, observed, fallback, getNature).nature, 'Jolly');
  assert.equal(resolveTransferredSpread(aggregate, null, fallback, getNature).points.spe, 32);
});

test('bad spread data cannot claim published points and fallback scopes stay in regulation', () => {
  const transfer = readSetTransfer(JSON.stringify({ species: 'rillaboom', points: [32, 32, 3, 0, 0, 0] }));
  assert.equal(transfer.points, null);
  assert.equal(readSetTransfer('{invalid'), null);
  const scopes = [{ id: '10-b', month: '2026-10', format: 'M-B' }, { id: '09-c', month: '2026-09', format: 'M-C' },
    { id: '11-c', month: '2026-11', format: 'M-C' }];
  assert.equal(resolveTransferScope(scopes, { month: '2026-10', format: 'm-c' }).id, '09-c');
  assert.equal(resolveTransferScope(scopes, { month: '2026-10', format: 'm-d' }), null);
});

test('a held stone resolves the correct Mega without substituting the base form', () => {
  const gen = Generations.get(0);
  const getSpecies = (name) => gen.species.get(name.toLowerCase().replace(/[^a-z0-9]/g, ''));
  for (const name of ['Raichu', 'Raichu-Mega-Y', 'Mega Raichu Y']) {
    const result = resolveTransferSpecies({ species: name, item: 'raichunite y' }, getSpecies, gen);
    assert.equal(result.species.name, 'Raichu-Mega-Y');
    assert.equal(result.species.abilities[0], 'No Guard');
  }
  assert.equal(resolveTransferSpecies({ species: 'Raichu', item: 'raichunite y' },
    (name) => name === 'Raichu' ? getSpecies(name) : undefined, gen).species, undefined);
});
