import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { parseDescriptions, parseMoveAccuracy } from './sync-champions-descriptions.mjs';

test('prefers Champions descriptions over base text and ignores other game overrides', () => {
  const records = parseDescriptions(`export const MovesText = {
    'direclaw': { shortDesc: "Wrong chance", champions: { shortDesc: "30% chance" } },
    fakeout: { shortDesc: "Base", champions: { desc: "Champions full text" } },
    protect: { desc: "Base full text", gen8: { shortDesc: "Older text" } },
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
  assert.equal(records.accuracy.rockslide, 95);
  assert.deepEqual(parseMoveAccuracy('export const Moves = { foo: { accuracy: 95 }, bar: { accuracy: true } }'), { foo: 95 });
  assert.deepEqual(learnsets.moves.filter((id) => !records.moves[id]), []);
});
