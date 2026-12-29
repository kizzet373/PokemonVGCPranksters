import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { countRosterMatchups, createMatchupCounts, packLimitlessPairings, pairingSyncQueue, rosterMatchResults, serializeMatchupCounts } from './tournament-matchups.mjs';

const team = (...ids) => ids.map((id) => ({ id }));
const unchanged = (pokemon) => pokemon;

test('pairing sync prioritizes larger events in the current scope without starving older scopes', () => {
  const buckets = new Map([
    ['older', [{ id: 'older-1' }, { id: 'older-2' }]],
    ['active', [{ id: 'small', players: 8 }, { id: 'largest', players: 100 },
      { id: 'large', players: 80 }, { id: 'medium', players: 50 }]],
    ['other', [{ id: 'other-1' }]],
  ]);
  assert.deepEqual([...pairingSyncQueue(buckets, 'active')].map(({ id }) => id),
    ['largest', 'large', 'medium', 'older-1', 'small', 'other-1', 'older-2']);
  assert.deepEqual([...pairingSyncQueue(buckets, 'empty')].map(({ id }) => id),
    ['older-1', 'small', 'other-1', 'older-2', 'largest', 'large', 'medium']);
});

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
  const ids = new Set(['basculegion', 'incineroar', 'rillaboom']);
  countRosterMatchups(counts, entries, ids);
  assert.deepEqual(counts.pairs.get('basculegion').get('incineroar'), [1, 0, 1]);
  assert.deepEqual(counts.pairs.get('incineroar').get('basculegion'), [0, 1, 1]);
  assert.ok(!counts.pairs.get('rillaboom').has('rillaboom'));
  assert.ok(!counts.pairs.get('basculegion').has('non-meta'));
});

test('a shared pair on both rosters is not counted as both a win and a loss for itself', () => {
  const counts = createMatchupCounts();
  const ids = new Set(['a', 'b', 'c', 'd']);
  countRosterMatchups(counts, [[team('a', 'b', 'c'), team('a', 'b', 'd'), 1]], ids);
  assert.ok(!counts.pairs.get('a').has('b'));
  assert.deepEqual(counts.pairs.get('a').get('d'), [1, 0, 0]);
});

test('a Pokemon outside the top 50 can be both a subject and an opponent', () => {
  const counts = createMatchupCounts();
  countRosterMatchups(counts, [[team('rank-51'), team('rank-50', 'rank-52'), 1]], new Set(['rank-50', 'rank-51', 'rank-52']));
  assert.deepEqual(counts.pairs.get('rank-51').get('rank-52'), [1, 0, 0]);
  assert.deepEqual(counts.pairs.get('rank-50').get('rank-51'), [0, 1, 0]);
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
  const pairs = new Map(Array.from({ length: 65 }, (_, i) => [`opponent-${i}`, [i, 64 - i, 2]]));
  pairs.set('too-few', [4, 0, 8]);
  counts.pairs.set('self', pairs);
  const { species } = serializeMatchupCounts(counts, new Map());
  assert.equal(species.self.best.length, 30);
  assert.equal(species.self.worst.length, 30);
  assert.equal(species.self.best[0][0], 'opponent-64');
  assert.equal(species.self.worst[0][0], 'opponent-0');
  assert.equal(new Set([...species.self.best, ...species.self.worst].map(([id]) => id)).size, 60);
});

test('a matchup needs 50 wins and losses combined; ties do not qualify it', () => {
  const counts = createMatchupCounts();
  counts.pairs.set('self', new Map([
    ['at-minimum', [24, 26, 0]],
    ['below-minimum', [25, 24, 10]],
  ]));
  const { species, minimumDecidedMatches } = serializeMatchupCounts(counts, new Map());
  assert.equal(minimumDecidedMatches, 50);
  assert.deepEqual(species.self, { best: [['at-minimum', 24, 26, 0]], worst: [] });
});

test('every selectable scope has a report, and regulation coverage rolls up to Full', () => {
  const data = new URL('../public/data/usage-stats/', import.meta.url);
  const json = (file) => JSON.parse(readFileSync(new URL(file, data), 'utf8'));
  const { scopes } = json('index.json');
  const reports = scopes.map(({ id }) => [id, json(`matchups/${id}.json`)]);
  for (const mode of ['split', 'grouped']) {
    let includesBeyondTop50 = false;
    const full = reports.find(([id]) => id === 'full')[1][mode];
    assert.ok(full.matches > 0 && full.species.incineroar);
    assert.equal(full.matches, reports.filter(([id]) => id.startsWith('full-'))
      .reduce((sum, [, report]) => sum + report[mode].matches, 0));
    for (const [id, report] of reports) {
      const { files, totals } = scopes.find((scope) => scope.id === id);
      assert.equal(report[mode].totalTournaments, totals.tournaments, `${id} ${mode}`);
      assert.ok(report[mode].tournaments <= report[mode].totalTournaments, `${id} ${mode}`);
      const usage = json((mode === 'split' ? files.pokemonSeparateMegas : files.pokemon).replace('usage-stats/', ''));
      const eligible = new Set(usage.pokemon.filter(({ count }) => count >= 10).map(({ id }) => id));
      const top50 = new Set([...eligible].slice(0, 50));
      for (const { best, worst } of Object.values(report[mode].species)) {
        assert.ok(best.length <= 30 && worst.length <= 30, `${id} ${mode}`);
        const rows = [...best, ...worst];
        assert.ok(rows.every(([opponent]) => eligible.has(opponent)), `${id} ${mode}`);
        assert.ok(rows.every(([, wins, losses]) => wins + losses >= 50), `${id} ${mode}`);
        includesBeyondTop50 ||= rows.some(([opponent]) => !top50.has(opponent));
      }
    }
    assert.ok(includesBeyondTop50, mode);
  }
});
