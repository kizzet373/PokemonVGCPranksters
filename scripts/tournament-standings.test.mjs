import assert from 'node:assert/strict';
import test from 'node:test';
import { compareTournamentStandings, matchesStandingPlayer, standingGroup, standingPlacement } from '../src/data/tournamentStandings.js';

test('ranked finishers come first, then unplaced players, then drops', () => {
  const entries = [
    { name: 'Early drop', drop: 1, placing: 3 }, { name: 'Unplaced B', placing: null },
    { name: 'Third place', placing: '3' }, { name: 'Unplaced A', placing: '' },
    { name: 'Late drop', drop: '4', placing: null }, { name: 'Winner', placing: 1, drop: null },
  ];
  assert.deepEqual(entries.sort(compareTournamentStandings).map(({ name }) => name), [
    'Winner', 'Third place', 'Unplaced A', 'Unplaced B', 'Early drop', 'Late drop',
  ]);
  assert.equal(standingPlacement({ placing: '0' }), null);
  assert.equal(standingGroup({ placing: 3, drop: 1 }), 'drop');
});

test('player search matches display name or handle, ignoring case and surrounding whitespace', () => {
  const player = { name: 'Sample Player', player: 'sp123' };
  assert.ok(matchesStandingPlayer(player, '  PLAYer '));
  assert.ok(matchesStandingPlayer(player, 'SP123'));
  assert.ok(matchesStandingPlayer({}, ' '));
  assert.equal(matchesStandingPlayer(player, 'Somebody Else'), false);
});
