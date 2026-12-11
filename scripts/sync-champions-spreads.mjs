import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { Generations } from '@smogon/calc';
import { spreadSpeciesId, spreadStats } from '../src/data/championsSpreads.js';

const outputDir = new URL('../public/data/champions-spreads/', import.meta.url);
const natureIds = new Set([...Generations.get(9).natures].map(({ id }) => id));
const monthFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit' });
const currentMonth = monthFormatter.format(new Date());
const showdownMonths = new Map();

async function fetchSource(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok && response.status !== 404) throw new Error(`${url}: HTTP ${response.status}`);
  return response.ok ? response : null;
}

function validPoints(points) {
  return points.length === spreadStats.length
    && points.every((value) => Number.isInteger(value) && value >= 0 && value <= 32)
    && points.reduce((total, value) => total + value, 0) <= 66;
}

function roundPercent(percent) {
  return Number(percent.toFixed(1));
}

async function store(file, report) {
  if (!Object.keys(report.species).length) throw new Error(`${file} has no valid spreads`);
  const target = new URL(file, outputDir);
  const temporary = new URL(`${file}.tmp`, outputDir);
  await writeFile(temporary, `${JSON.stringify(report)}\n`);
  await rename(temporary, target);
  console.log(`${file}: ${Object.keys(report.species).length} Pokémon`);
}

async function syncShowdown({ month, format }) {
  const file = `showdown/${month}-${format}.json`;
  const current = await readFile(new URL(file, outputDir), 'utf8').then(JSON.parse, () => null);
  if (current?.url?.endsWith('bo3-1630.json')) return;

  const directory = `https://www.smogon.com/stats/${month}/chaos/`;
  if (!showdownMonths.has(month)) {
    const listing = await fetchSource(directory);
    const files = (await listing?.text())?.match(/gen9championsvgc\d{4}regm[a-z](?:bo3)?-1630\.json/g) ?? [];
    showdownMonths.set(month, [...new Set(files)].sort().reverse());
  }

  for (const suffix of ['bo3', '']) {
    if (!suffix && current) return;
    const filename = showdownMonths.get(month).find((file) => file.endsWith(`reg${spreadSpeciesId(format)}${suffix}-1630.json`));
    if (!filename) continue;
    const url = `${directory}${filename}`;
    const response = await fetchSource(url);
    if (!response) continue;

    const { info, data } = await response.json();
    if (info?.metagame !== filename.replace('-1630.json', '') || !data) throw new Error(`Unexpected report at ${url}`);
    const species = {};

    for (const [name, record] of Object.entries(data)) {
      const spreads = Object.entries(record.Spreads ?? {}).filter(([, weight]) => Number.isFinite(weight) && weight > 0);
      const total = spreads.reduce((sum, [, weight]) => sum + weight, 0);
      for (const [spread, weight] of spreads.sort((a, b) => b[1] - a[1])) {
        const [nature, values] = spread.toLowerCase().split(':');
        const points = values?.split('/').map(Number);
        if (!natureIds.has(nature) || !points || !validPoints(points)) continue;
        species[spreadSpeciesId(name)] = [nature, points, roundPercent(100 * weight / total)];
        break;
      }
    }

    await store(file, { type: 'showdown', month, format, url, species });
    return;
  }
}

async function syncLadder() {
  const response = await fetchSource('https://metaroll.app/api/v1/all.json');
  if (!response) throw new Error('MetaRoll bulk data not found');
  const { format: battleFormat, season, capturedAt, entries } = await response.json();
  if (battleFormat !== 'doubles' || !/^M-\d+$/.test(season) || !Array.isArray(entries)) {
    throw new Error('Unexpected MetaRoll report');
  }

  // Season changes don't always line up with calendar months or tournament regulations.
  const seasonPage = await fetchSource(`https://www.serebii.net/pokemonchampions/rankedbattle/season${season.toLowerCase()}.shtml`);
  const format = (await seasonPage?.text())?.match(/<title>[^<]*\(Regulation (M-[A-Z])\)/i)?.[1]?.toLowerCase();
  if (!format) throw new Error(`Could not verify the regulation for ranked Season ${season}`);

  const month = monthFormatter.format(new Date(capturedAt));
  const file = `ladder/${month}-${format}.json`;
  const current = await readFile(new URL(file, outputDir), 'utf8').then(JSON.parse, () => null);
  if (current?.capturedAt >= capturedAt) return;

  const species = {};
  for (const { id, natures, spreads } of entries) {
    if (!id) continue;

    const nature = [...(natures ?? [])].sort((a, b) => b.percent - a.percent)
      .find(({ name, percent }) => natureIds.has(name?.toLowerCase()) && Number.isFinite(percent) && percent > 0);
    const spread = [...(spreads ?? [])].sort((a, b) => b.percent - a.percent)
      .find(({ statPoints, percent }) => validPoints(spreadStats.map((stat) => statPoints?.[stat])) && Number.isFinite(percent) && percent > 0);

    if (nature || spread) {
      species[spreadSpeciesId(id)] = [
        nature ? [nature.name.toLowerCase(), nature.percent] : null,
        spread ? [spreadStats.map((stat) => spread.statPoints[stat]), spread.percent] : null,
      ];
    }
  }

  await store(file, { type: 'ladder', month, format, season, capturedAt, url: 'https://metaroll.app/', species });
}

const usageIndex = JSON.parse(await readFile(new URL('../usage-stats/index.json', outputDir), 'utf8'));
for (const type of ['showdown', 'ladder']) await mkdir(new URL(`${type}/`, outputDir), { recursive: true });

async function refreshSource(refresh, label) {
  try {
    await refresh();
  } catch (error) {
    console.warn(`Could not update ${label}; keeping existing spread data. ${error.message}`);
  }
}

await refreshSource(syncLadder, 'MetaRoll');
for (const { month, format } of usageIndex.scopes) {
  if (!month || month >= currentMonth || !/^m-[a-z]$/i.test(format)) continue;
  await refreshSource(() => syncShowdown({ month, format: format.toLowerCase() }), `Showdown ${month} ${format}`);
}

const sources = [];
for (const type of ['showdown', 'ladder']) {
  const reports = await readdir(new URL(`${type}/`, outputDir));
  for (const file of reports.filter((name) => name.endsWith('.json')).sort()) {
    const path = `${type}/${file}`;
    const { month, format } = JSON.parse(await readFile(new URL(path, outputDir), 'utf8'));
    sources.push({ type, month, format, path });
  }
}
await writeFile(new URL('index.json', outputDir), `${JSON.stringify({ sources })}\n`);
