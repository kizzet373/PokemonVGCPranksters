import { setTimeout as sleep } from 'node:timers/promises';

export class LimitlessRateLimitError extends Error {}

export async function fetchLimitless(url) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (response.status !== 429) return response;

    const reset = response.headers.get('retry-after')
      ?? response.headers.get('ratelimit')?.match(/\bt=(\d+)/)?.[1];
    const waitSeconds = reset && /^\d+$/.test(reset) ? Number(reset) + 1 : 5 * (attempt + 1);
    if (attempt === 2 || waitSeconds > 90) {
      throw new LimitlessRateLimitError('Limitless rate limit reached. Retry in ' + waitSeconds + ' seconds.');
    }

    await response.body?.cancel();
    console.warn('Limitless rate limit reached. Waiting ' + waitSeconds + ' seconds.');
    await sleep(waitSeconds * 1_000);
  }
}
