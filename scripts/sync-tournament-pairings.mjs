import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { fetchLimitless, LimitlessRateLimitError } from './limitless-api.mjs';
import { packLimitlessPairings, pairingSyncQueue } from './tournament-matchups.mjs';
import { tournamentReportScopes } from './report-scopes.mjs';
import { defaultMetaScopeId } from '../src/data/metaScopes.js';

const data = new URL('../public/data/', import.meta.url);
const directory = new URL('tournament-pairings/', data);
const limit = Number(process.argv.find((arg) => arg.startsWith('--limit='))?.slice(8) ?? 35);
if (!Number.isInteger(limit) || limit < 1 || limit > 45) throw new Error('Pairing sync limit must be between 1 and 45.');
const scope = process.argv.find((arg) => arg.startsWith('--scope='))?.slice(8);
if (scope !== undefined && !/^\d{4}-\d{2}-[a-z0-9-]+$/.test(scope)) throw new Error('Use a month and regulation scope, such as 2026-12-m-d.');
const preferredScope = scope ?? defaultMetaScopeId(JSON.parse(await readFile(new URL('usage-stats/index.json', data), 'utf8')).scopes);

await mkdir(directory, { recursive: true });
const cached = new Set(await readdir(directory));
const index = JSON.parse(await readFile(new URL('standings-index.json', data), 'utf8'));
const buckets = new Map();
for (const id of index.tournamentOrder) {
  if (!/^[a-f\d]{24}$/.test(id) || cached.has(`${id}.json`) || !index.byTournamentId[id]?.file) continue;
  const { tournament, source } = JSON.parse(await readFile(new URL(index.byTournamentId[id].file, data), 'utf8'));
  if (!source?.startsWith('https://play.limitlesstcg.com/') || tournament.players < 8) continue;
  const [{ id: key }] = tournamentReportScopes(tournament);
  if (scope && key !== scope) continue;
  if (!buckets.has(key)) buckets.set(key, []);
  buckets.get(key).push({ id, players: tournament.players });
}

let processed = 0;
let saved = 0;
for (const { id } of pairingSyncQueue(buckets, preferredScope)) {
  if (processed >= limit) break;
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
}
console.log(`Saved ${saved} pairing reports.`);
