import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { countRosterMatchups, createMatchupCounts, packLimitlessPairings, rosterMatchResults, serializeMatchupCounts } from './tournament-matchups.mjs';

const team = (...ids) => ids.map((id) => ({ id }));
const unchanged = (pokemon) => pokemon;

test('pairings ignore byes and double losses, and exclude teams omitted from metric reporting', () => {
  const matches = packLimitlessPairings([
    { player1: 'a', player2: 'b', winner: 'a' },
    { player1: 'a', player2: 'b', winner: 0 },
    { player1: 'a', player2: 'b', winner: -1 },
    { player1: 'a', winner: 'a' },
    { player1: 'c', player2: 'a', winner: 'c' },
    { player1: 'd', player2: 'a', winner: 'a' },
  ]);
  const a = { player: 'a', team: team('basculegion', 'rillaboom', 'rillaboom') };
  const b = { player: 'b', team: team('incineroar', 'rillaboom', 'non-meta') };
  const entries = rosterMatchResults([a, b, { player: 'c', team: team('x'), drop: 1 },
    { player: 'd', team: team('x'), reporting: { valid: false } }], matches, unchanged);
  assert.equal(entries.length, 2);
  assert.deepEqual(entries[0][0], team('basculegion', 'rillaboom'));
  const counts = createMatchupCounts();
  countRosterMatchups(counts, entries, new Set(['basculegion', 'incineroar', 'rillaboom']));
  assert.deepEqual(counts.pairs.get('basculegion').get('incineroar'), [1, 0, 1]);
  assert.deepEqual(counts.pairs.get('incineroar').get('basculegion'), [0, 1, 1]);
  assert.ok(!counts.pairs.get('rillaboom').has('rillaboom'));
  assert.ok(!counts.pairs.get('basculegion').has('non-meta'));
});

test('a shared pair on both rosters is not counted as both a win and a loss for itself', () => {
  const counts = createMatchupCounts();
  countRosterMatchups(counts, [[team('a', 'b', 'c'), team('a', 'b', 'd'), 1]], new Set(['a', 'b', 'c', 'd']));
  assert.ok(!counts.pairs.get('a').has('b'));
  assert.deepEqual(counts.pairs.get('a').get('d'), [1, 0, 0]);
});

test('in-person rounds must agree in both directions and count only once', () => {
  const a = { name: 'Player A [US]', team: team('one'), rounds: { 1: { name: 'Player B [MX]', result: 'W' } } };
  const b = { name: 'Player B [MX]', team: team('two'), rounds: { 1: { name: a.name, result: 'L' } } };
  assert.deepEqual(rosterMatchResults([a, b], null, unchanged), [[team('one'), team('two'), 1]]);
  assert.deepEqual(rosterMatchResults([a, { ...b, rounds: { 1: { name: a.name, result: 'W' } } }], null, unchanged), []);
  assert.deepEqual(rosterMatchResults([a, b, b], null, unchanged), []);
});

test('reports cap the rankings, skip low samples, and do not repeat opponents across lists', () => {
  const counts = createMatchupCounts();
  const pairs = new Map(Array.from({ length: 45 }, (_, i) => [`opponent-${i}`, [i, 44 - i, 2]]));
  pairs.set('too-few', [4, 0, 8]);
  counts.pairs.set('self', pairs);
  const { species } = serializeMatchupCounts(counts, new Map());
  assert.equal(species.self.best.length, 20);
  assert.equal(species.self.worst.length, 20);
  assert.equal(species.self.best[0][0], 'opponent-44');
  assert.equal(species.self.worst[0][0], 'opponent-0');
  assert.equal(new Set([...species.self.best, ...species.self.worst].map(([id]) => id)).size, 40);
});

test('every selectable scope has a report, and regulation coverage rolls up to Full', () => {
  const data = new URL('../public/data/usage-stats/', import.meta.url);
  const json = (file) => JSON.parse(readFileSync(new URL(file, data), 'utf8'));
  const { scopes } = json('index.json');
  const reports = scopes.map(({ id }) => [id, json(`matchups/${id}.json`)]);
  for (const mode of ['split', 'grouped']) {
    const full = reports.find(([id]) => id === 'full')[1][mode];
    assert.ok(full.matches > 0 && full.species.incineroar);
    assert.equal(full.matches, reports.filter(([id]) => id.startsWith('full-'))
      .reduce((sum, [, report]) => sum + report[mode].matches, 0));
  }
});
