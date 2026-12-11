import { readFile, writeFile } from 'node:fs/promises';
import { fetchLimitless, LimitlessRateLimitError } from './limitless-api.mjs';

const dataPath = new URL('../public/data/regulation-m-a-tournaments.json', import.meta.url);
const source = 'https://play.limitlesstcg.com/api/tournaments?game=VGC';
const pageSize = 100;
const sinceArgument = process.argv.find((arg) => arg.startsWith('--since='));
const overlapMs = 14 * 86_400_000;

function dateOnly(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : null;
}

function championsRegulation(tournament) {
  // Organizers sometimes use the previous API format when a new regulation launches.
  const title = (tournament.name ?? '').normalize('NFKC');
  const match = title.match(/\b(?:m\s*[-/\u2013\u2014]\s*([a-z])|reg(?:ulation)?\.?\s*(?:set\s+)?m\s*([a-z]))\b/i);
  if (match) return 'M-' + (match[1] ?? match[2]).toUpperCase();
  return /^M-[A-Z]$/.test(tournament.format) ? tournament.format : null;
}

async function fetchTournamentPage(page) {
  const response = await fetchLimitless(source + '&limit=' + pageSize + '&page=' + page);
  if (!response.ok) throw new Error('Limitless tournament page ' + page + ' returned HTTP ' + response.status);
  const tournaments = await response.json();
  if (!Array.isArray(tournaments)) throw new Error('Expected a Limitless tournament array on page ' + page);
  return tournaments;
}

async function main() {
  const file = JSON.parse((await readFile(dataPath, 'utf8')).replace(/^\uFEFF/, ''));
  const latestLimitlessDate = file.tournaments.find((tournament) => tournament.limitlessFormat != null)?.date;
  const lastImport = latestLimitlessDate ? Date.parse(latestLimitlessDate) : Date.now();
  const since = sinceArgument?.slice('--since='.length)
    ?? dateOnly(Math.min(Date.now(), lastImport) - overlapMs);
  if (!since || dateOnly(since) !== since) throw new Error('Expected --since=YYYY-MM-DD.');

  const byId = new Map(file.tournaments.map((tournament) => [tournament.id, tournament]));
  let added = 0;
  let corrected = 0;
  let pages = 0;

  for (let page = 1; ; page += 1) {
    const rows = await fetchTournamentPage(page);
    if (!rows.length) break;
    pages += 1;
    let reachedOlderResults = false;

    for (const row of rows) {
      const date = dateOnly(row.date);
      if (!date) continue;
      if (date < since) {
        reachedOlderResults = true;
        continue;
      }

      const format = championsRegulation(row);
      if (!row.id || !row.players || !format) continue;

      const existing = byId.get(row.id);
      if (!existing) {
        byId.set(row.id, { ...row, limitlessFormat: row.format, format, date });
        added += 1;
      } else if (existing.format !== format || existing.limitlessFormat !== row.format) {
        byId.set(row.id, { ...existing, format, limitlessFormat: row.format });
        corrected += 1;
      }
    }

    if (reachedOlderResults) break;
  }

  console.log('Added ' + added + ' and corrected ' + corrected + ' Limitless tournaments since ' + since + ' (' + pages + ' pages checked).');
  if (!added && !corrected) return;

  const tournaments = [...byId.values()].sort((a, b) => b.date.localeCompare(a.date));
  await writeFile(dataPath, JSON.stringify({
    ...file,
    source,
    sources: [source],
    regulations: [...new Set(tournaments.map((tournament) => tournament.format))].sort(),
    fetchedAt: new Date().toISOString(),
    pageSize,
    pages: { vgc: pages },
    count: tournaments.length,
    tournaments,
  }, null, 2) + '\n', 'utf8');
}

main().catch((error) => {
  if (error instanceof LimitlessRateLimitError) {
    console.warn(error.message + ' The tournament scan will resume on the next refresh.');
    return;
  }
  console.error(error);
  process.exitCode = 1;
});
