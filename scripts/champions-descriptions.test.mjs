import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { buildMoveStats, parseDescriptions, parseMoveRules } from './sync-champions-descriptions.mjs';

test('prefers full text within each game, with Champions overrides taking priority', () => {
  const records = parseDescriptions(`export const MovesText = {
    'direclaw': { desc: "Wrong chance", champions: { shortDesc: "30% chance" } },
    fakeout: { shortDesc: "Base", champions: { desc: "Champions full text", shortDesc: "Short" } },
    protect: { desc: "Base full text", shortDesc: "Base short", gen8: { desc: "Older text" } },
    unnamed: { name: "No effect text" },
  };`, 'MovesText');
  assert.deepEqual(records, { direclaw: '30% chance', fakeout: 'Champions full text', protect: 'Base full text' });
  assert.throws(() => parseDescriptions('export const changed = {}', 'MovesText'), /Unexpected/);
});

test('generated text uses Champions-specific mechanics and covers the learnset', async () => {
  const load = async (name) => JSON.parse(await readFile(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'));
  const [records, learnsets] = await Promise.all([load('champions-descriptions'), load('champions-learnsets')]);
  assert.match(records.moves.direclaw, /30%/);
  assert.match(records.abilities.piercingdrill, /1\/4/);
  assert.match(records.abilities.flashfire, /after Mega Evolution/);
  assert.match(records.moves.rockslide, /20%/);
  assert.match(records.moves.protect, /Fails if the user moves last/);
  assert.match(records.abilities.intimidate, /behind a substitute/);
  assert.match(records.items.assaultvest, /only select damaging moves/);
  assert.match(records.items.slowbronite, /not Galarian Slowbro/);
  assert.deepEqual(records.moveStats.rockslide, [75, 95]);
  assert.deepEqual(records.moveStats.protect, [0, true]);
  assert.deepEqual(records.moveStats.thunderwave, [0, 90]);
  assert.deepEqual(learnsets.moves.filter((id) => !records.moveStats[id]), []);
  assert.deepEqual(learnsets.moves.filter((id) => !records.moves[id]), []);
});

test('move stats merge partial Champions overrides and preserve no-accuracy-check moves', () => {
  const base = parseMoveRules('export const Moves = { foo: { basePower: 60, accuracy: 90 }, bar: { basePower: 0, accuracy: 80 }, baz: { basePower: 90, accuracy: 100 } }');
  const champions = parseMoveRules('export const Moves = { foo: { inherit: true, basePower: 80 }, bar: { inherit: true, accuracy: true }, baz: { basePower: 40, accuracy: 85 } }');
  assert.deepEqual(buildMoveStats(base, champions), { foo: [80, 90], bar: [0, true], baz: [40, 85] });
});
