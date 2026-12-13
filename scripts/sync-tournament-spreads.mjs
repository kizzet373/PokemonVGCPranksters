import { readFile, writeFile, rename } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { eventKey, matchTournamentSpreads } from './tournament-spread-matching.mjs';

const feed = 'https://raw.githubusercontent.com/PizzaTimeJoshua/munchstats/teams-data/app/';
const data = new URL('../public/data/', import.meta.url);
const output = new URL('tournament-spreads.json', data);
const temporary = new URL('tournament-spreads.json.tmp', data);
const read = async (path) => JSON.parse((await readFile(new URL(path, data), 'utf8')).replace(/^\uFEFF/, ''));

async function fetchFeed(file) {
  const response = await fetch(new URL(file, feed), { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
  return response;
}

async function main() {
  const previous = await readFile(output, 'utf8').catch((error) => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  try {
    const { repos, api_version } = await (await fetchFeed('index.json')).json();
    const index = await read('standings-index.json');
    const sources = repos?.filter(({ reg, file, format }) => /^m[a-z]$/.test(reg)
      && file === `champions-${reg}.json.gz` && new RegExp(`^gen9championsvgc\\d{4}reg${reg}$`).test(format)) ?? [];
    if (api_version !== 1 || !sources.length) throw new Error('Unexpected community teams index');
    const candidates = new Map();
    for (const { reg, file, format } of sources) {
      const response = await fetchFeed(file);
      const { stat_label, format: actualFormat, teams } = JSON.parse(gunzipSync(Buffer.from(await response.arrayBuffer())));
      if (stat_label !== 'SP' || actualFormat !== format || !Array.isArray(teams)) throw new Error(`Unexpected team data in ${file}`);
      for (const team of teams) {
        const name = eventKey(team.event);
        if (!name || !team.evs || !team.paste || !team.rank) continue;
        const key = `${reg}:${name}`;
        if (!candidates.has(key)) candidates.set(key, []);
        candidates.get(key).push(team);
      }
    }

    const tournaments = {};
    for (const { tournament, file } of Object.values(index.byTournamentId)) {
      const reg = tournament.format?.toLowerCase().replace('-', '');
      const possible = candidates.get(`${reg}:${eventKey(tournament.name)}`);
      if (!possible?.length || !file) continue;
      const { standings } = await read(file);
      const matches = matchTournamentSpreads(tournament, standings, possible);
      if (Object.keys(matches).length) tournaments[tournament.id] = matches;
    }
    const published = Object.values(tournaments).flatMap(Object.values);
    if (!published.length && previous) throw new Error('No verified matches found');
    const next = JSON.stringify({ tournaments }) + '\n';
    if (next !== previous) {
      await writeFile(temporary, next);
      await rename(temporary, output);
    }
    console.log(`Tournament spreads: ${published.length} published teams, ${published.reduce((count, row) => count + Object.keys(row.points).length, 0)} Pokemon across ${Object.keys(tournaments).length} events.`);
  } catch (error) {
    if (!previous) throw error;
    console.warn(`Kept existing tournament spreads: ${error.message}`);
  }
}

await main();
