import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { fetchLimitless, LimitlessRateLimitError } from './limitless-api.mjs';
import { packLimitlessPairings } from './tournament-matchups.mjs';

const data = new URL('../public/data/', import.meta.url);
const directory = new URL('tournament-pairings/', data);
const limit = Number(process.argv.find((arg) => arg.startsWith('--limit='))?.slice(8) ?? 35);
if (!Number.isInteger(limit) || limit < 1 || limit > 45) throw new Error('Pairing sync limit must be between 1 and 45.');

await mkdir(directory, { recursive: true });
const cached = new Set(await readdir(directory));
const index = JSON.parse(await readFile(new URL('standings-index.json', data), 'utf8'));
const buckets = new Map();
for (const id of index.tournamentOrder) {
  if (!/^[a-f\d]{24}$/.test(id) || cached.has(`${id}.json`) || !index.byTournamentId[id]?.file) continue;
  const { tournament, source } = JSON.parse(await readFile(new URL(index.byTournamentId[id].file, data), 'utf8'));
  if (!source?.startsWith('https://play.limitlesstcg.com/') || tournament.players < 8) continue;
  const key = `${tournament.date.slice(0, 7)}-${tournament.format}`;
  if (!buckets.has(key)) buckets.set(key, []);
  buckets.get(key).push(id);
}

let processed = 0;
let saved = 0;
while (processed < limit && buckets.size) {
  for (const [key, candidates] of buckets) {
    const id = candidates.shift();
    if (!candidates.length) buckets.delete(key);
    processed += 1;
    try {
      const response = await fetchLimitless(`https://play.limitlesstcg.com/api/tournaments/${id}/pairings`);
      if (!response.ok && response.status !== 404) throw new Error(`HTTP ${response.status}`);
      const pairings = response.ok ? await response.json() : [];
      if (!Array.isArray(pairings)) throw new Error('Unexpected pairings response');
      if (response.ok) {
        await writeFile(new URL(`${id}.json`, directory), `${JSON.stringify(packLimitlessPairings(pairings))}\n`);
        saved += 1;
      }
      const remaining = response.headers.get('ratelimit')?.match(/\br=(\d+)/)?.[1];
      if (remaining !== undefined && Number(remaining) <= 2) {
        console.log(`Saved ${saved} pairing reports; stopping before the API rate limit.`);
        process.exit(0);
      }
    } catch (error) {
      console.warn(`Could not sync pairings for ${id}: ${error.message}`);
      if (error instanceof LimitlessRateLimitError) {
        console.log(`Saved ${saved} pairing reports; remaining events will retry next refresh.`);
        process.exit(0);
      }
    }
    if (processed >= limit) break;
  }
}
console.log(`Saved ${saved} pairing reports.`);
