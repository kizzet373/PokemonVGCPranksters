import assert from 'node:assert/strict';
import test from 'node:test';
import { Worker } from 'node:worker_threads';
import { getBenchmarkMove, getDamageBenchmark, makeBenchmarkCombatant } from '../src/data/damageBenchmark.js';

const workerUrl = new URL('../src/data/damageBenchmark.worker.js', import.meta.url).href;
const points = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
const combatant = (id) => makeBenchmarkCombatant({ id }, { points, nature: 'Serious' });

function runWorker(request) {
  const source = `import { parentPort } from 'node:worker_threads';
    globalThis.self = { postMessage: (result) => parentPort.postMessage(result) };
    await import(${JSON.stringify(workerUrl)});
    parentPort.once('message', (data) => self.onmessage({ data }));`;
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(`data:text/javascript,${encodeURIComponent(source)}`));
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', (code) => reject(new Error(`Worker exited before returning a result (${code}).`)));
    worker.postMessage(request);
  });
}

test('benchmark worker resolves the move ID and returns the same result as the engine', async () => {
  const request = { mode: 'survive', member: combatant('rillaboom'), opponent: combatant('incineroar'), moveId: 'flareblitz', field: {} };
  const expected = getDamageBenchmark({ ...request, move: getBenchmarkMove(request.moveId) });
  assert.deepEqual(await runWorker(request), expected);
});

test('unsupported moves return an error instead of leaving the benchmark pending', async () => {
  const request = { mode: 'ko', member: combatant('rillaboom'), opponent: combatant('incineroar'), moveId: 'protect' };
  assert.match((await runWorker(request)).error, /could not be evaluated/);
});
