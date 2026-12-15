import { getBenchmarkMove, getDamageBenchmark } from './damageBenchmark.js';

self.onmessage = ({ data: { moveId, ...scenario } }) => {
  const result = getDamageBenchmark({ ...scenario, move: getBenchmarkMove(moveId) });
  self.postMessage(result ?? { error: 'This move could not be evaluated with the selected sets.' });
};
