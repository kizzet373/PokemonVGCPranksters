import assert from 'node:assert/strict';
import test from 'node:test';
import { firstPlacedStanding } from '../src/data/tournamentWinner.js';

test('winner details use first place or the same ranked fallback as the summary', () => {
  const winner = { placing: 1, team: [{ nature: 'Timid', attacks: ['protect'] }] };
  const fallback = { placing: 2 };
  const unplaced = { placing: null };
  assert.equal(firstPlacedStanding([unplaced, fallback, winner]), winner);
  assert.equal(firstPlacedStanding([{ placing: 7 }, unplaced, fallback]), fallback);
  assert.equal(firstPlacedStanding([unplaced]), undefined);
  assert.equal(firstPlacedStanding(undefined), undefined);
});
