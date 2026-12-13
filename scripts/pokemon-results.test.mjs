import assert from 'node:assert/strict';
import test from 'node:test';
import { addPokemonResults, createPokemonResults, serializePokemonResults } from './pokemon-results.mjs';

const team = [{ id: 'gengar', item: 'gengarite' }, { id: 'rillaboom' }];
const normalize = (member) => member;
const split = (member) => member.item === 'gengarite' ? { ...member, id: 'gengar-mega' } : member;

test('top results rank by finish then event size and skip dropped, unplaced, and invalid entries', () => {
  const full = createPokemonResults();
  const month = createPokemonResults();
  const add = (id, players, standings, reports = [full, month]) => addPokemonResults(reports, {
    tournament: { id, name: id, players, date: '2026-12-07', format: 'M-D' }, standings,
  }, normalize, split);
  add('small', 32, [{ placing: 1, team }, { placing: 2, team }, { placing: 1, team, drop: 3 }, { placing: null, team }, { placing: 1, team, reporting: { valid: false } }]);
  add('large', 256, [{ placing: '1', name: 'Player', team }]);
  add('older', 512, [{ placing: 1, team }], [full]);

  const report = serializePokemonResults(month);
  assert.deepEqual(report.grouped.gengar.map((i) => report.results[i].tournamentId), ['large', 'small', 'small']);
  assert.deepEqual(report.split['gengar-mega'].map((i) => report.results[i].placing), [1, 1, 2]);
  assert.equal(report.split.gengar, undefined);
  assert.equal(report.results[report.split.rillaboom.at(-1)].standingIndex, 1);
  assert.equal(report.results[report.grouped.gengar[0]].player, 'Player');
  assert.equal(report.tournaments.older, undefined);
});

test('rankings are bounded and share result rows between Pokemon on the same team', () => {
  const report = createPokemonResults();
  addPokemonResults([report], {
    tournament: { id: 'a', name: 'Event A', players: 64, date: '2026-12-07' },
    standings: Array.from({ length: 20 }, (_, i) => ({ placing: 20 - i, team })),
  }, normalize, split);
  const data = serializePokemonResults(report);
  assert.equal(data.grouped.gengar.length, 12);
  assert.deepEqual(data.grouped.gengar, data.grouped.rillaboom);
  assert.deepEqual(data.grouped.gengar.map((i) => data.results[i].placing), Array.from({ length: 12 }, (_, i) => i + 1));
});
