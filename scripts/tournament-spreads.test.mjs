import assert from 'node:assert/strict';
import test from 'node:test';
import { readStatPoints, withTournamentSpreads } from '../src/data/tournamentSpreads.js';
import { eventKey, matchPublishedSpread, matchTournamentSpreads } from './tournament-spread-matching.mjs';

const stats = [2, 32, 0, 0, 0, 32];
const event = { id: '1', name: '2027 Stuttgart Pokémon VGC Regional Championships', date: '2026-11-28' };
const species = ['sneasler', 'rillaboom', 'kingambit', 'arcanine-hisui'];
const standing = { name: 'Test Champion', placing: 1, team: species.map((id) => ({
  id, name: id, item: 'Life Orb', ability: 'Ability', nature: 'Adamant', attacks: ['a', 'b', 'c', 'd'],
})) };
const paste = {
  event: 'Stuttgart Regional 2027', date: '2026-11-30', player: standing.name, rank: 'Champion', evs: true, paste: '1234567890abcdef',
  sets: species.map((id) => [id, 'life orb', 'ability', '', 'Adamant', ['d', 'c', 'b', 'a'], stats]).reverse(),
};

test('exact public teams join regardless of set or move order', () => {
  assert.equal(eventKey('LAIC 2027'), eventKey('2027 Latin America Pokémon VGC International Championships'));
  const result = matchPublishedSpread(event, standing, paste);
  assert.deepEqual(Object.keys(result.points), species);
  assert.deepEqual(result.points.sneasler, stats);
  assert.equal(result.source, 'https://pokepast.es/1234567890abcdef');
});

test('same species are insufficient when event, date, player, placing or set differs', () => {
  for (const patch of [{ event: 'Stuttgart Cup 2027' }, { date: '2026-12-06' }, { player: 'Someone Else' }, { rank: 'Runner Up' }, { evs: false }]) {
    assert.equal(matchPublishedSpread(event, standing, { ...paste, ...patch }), null);
  }
  const changed = structuredClone(paste);
  changed.sets[0][5][0] = 'other move';
  assert.equal(matchPublishedSpread(event, standing, changed), null);
});

test('conflicting pastes and unreported investment are never shown', () => {
  const changed = structuredClone(paste);
  changed.sets[0][6] = [4, 30, 0, 0, 0, 32];
  assert.deepEqual(matchTournamentSpreads(event, [standing], [paste, changed]), {});
  changed.sets[0][6] = [0, 0, 0, 0, 0, 0];
  assert.equal(matchPublishedSpread(event, standing, changed).points['arcanine-hisui'], undefined);
  assert.equal(readStatPoints([252, 0, 0, 0, 0, 252]), null);
  assert.deepEqual(readStatPoints({ hp: 2, atk: 32, def: 0, spa: 0, spd: 0, spe: 32 }), stats);
});

test('published spreads attach only to the matching standing and do not replace source points', () => {
  const spreads = { [event.id]: matchTournamentSpreads(event, [standing], [paste]) };
  const member = { ...standing.team[0], statPoints: [4, 30, 0, 0, 0, 32] };
  const row = { ...standing, team: [member, ...standing.team.slice(1)] };
  const enriched = withTournamentSpreads(row, event.id, row.placing, spreads);
  assert.equal(enriched.team[0], member);
  assert.deepEqual(enriched.team[1].statPoints, stats);
  const unrelated = { ...row, name: 'Different player' };
  assert.equal(withTournamentSpreads(unrelated, event.id, 1, spreads), unrelated);
});
