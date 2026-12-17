import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { spreadSpeciesId, spreadStats } from '../src/data/championsSpreads.js';
import { collectSharedSpreads, inferMegaSpread, megaIdForSet, natureIds, roundPercent, validPoints } from './champions-spread-sources.mjs';

const outputDir = new URL('../public/data/champions-spreads/', import.meta.url);
const monthFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit' });
const currentMonth = monthFormatter.format(new Date());
const showdownMonths = new Map();
const reportTypes = ['showdown', 'ladder', 'community'];
const communityFeed = 'https://raw.githubusercontent.com/PizzaTimeJoshua/munchstats/teams-data/app/';

async function fetchSource(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok && response.status !== 404) throw new Error(`${url}: HTTP ${response.status}`);
  return response.ok ? response : null;
}

function readReport(file) {
  return readFile(new URL(file, outputDir), 'utf8').then(JSON.parse, () => null);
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
  const current = await readReport(file);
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
  const current = await readReport(file);
  if (current?.capturedAt > capturedAt || (current?.capturedAt === capturedAt && current.megaSpecies)) return;

  const species = {};
  const spreadsById = new Map();
  for (const { id, natures, spreads } of entries) {
    if (!id) continue;

    const nature = [...(natures ?? [])].sort((a, b) => b.percent - a.percent)
      .find(({ name, percent }) => natureIds.has(name?.toLowerCase()) && Number.isFinite(percent) && percent > 0);
    const rankedSpreads = [...(spreads ?? [])].filter(({ percent }) => Number.isFinite(percent) && percent >= 0)
      .sort((a, b) => b.percent - a.percent);
    const spread = rankedSpreads.find(({ statPoints, percent }) => percent > 0 && validPoints(spreadStats.map((stat) => statPoints?.[stat])));
    spreadsById.set(id, rankedSpreads);

    if (nature || spread) {
      species[spreadSpeciesId(id)] = [
        nature ? [nature.name.toLowerCase(), nature.percent] : null,
        spread ? [spreadStats.map((stat) => spread.statPoints[stat]), spread.percent] : null,
      ];
    }
  }

  let megaSpecies;
  await refreshSource(async () => {
    const response = await fetchSource('https://metaroll.app/api/v1/megas.json');
    const megas = await response?.json();
    if (megas?.capturedAt !== capturedAt || megas?.season !== season || !Array.isArray(megas?.entries)) {
      throw new Error('Mega stone usage was not from the same capture');
    }
    megaSpecies = {};
    for (const { id, stone, percent } of megas.entries) {
      const mega = megaIdForSet(id, stone);
      const inferred = inferMegaSpread(spreadsById.get(id) ?? [], percent);
      const points = spreadStats.map((stat) => inferred?.[stat]);
      if (mega && validPoints(points) && points.some(Boolean)) megaSpecies[mega] = points;
    }
  }, 'matching MetaRoll Mega stone usage');

  await store(file, { type: 'ladder', month, format, season, capturedAt, url: 'https://metaroll.app/', species,
    megaSpecies: megaSpecies ?? (current?.capturedAt === capturedAt ? current.megaSpecies : undefined) });
}

async function syncCommunity(scopes) {
  const manifest = await fetchSource(`${communityFeed}index.json`);
  const index = await manifest?.json();
  if (index?.api_version !== 1 || !Array.isArray(index?.repos)) throw new Error('Unexpected MunchStats team index');

  for (const { reg, format: gameFormat, file, revision } of index.repos) {
    if (!/^m[a-z]$/.test(reg) || !/^champions-m[a-z]\.json\.gz$/.test(file) || !revision
        || !new RegExp(`^gen9championsvgc\\d{4}reg${reg}$`).test(gameFormat)) continue;
    const format = `m-${reg[1]}`;
    const months = [...new Set(scopes.filter((scope) => scope.month && scope.format?.toLowerCase() === format).map(({ month }) => month))];
    await refreshSource(async () => {
      const pending = [];
      for (const month of months) {
        const target = `community/${month}-${format}.json`;
        if ((await readReport(target))?.revision !== revision) pending.push({ month, target });
      }
      if (!pending.length) return;

      const response = await fetchSource(`${communityFeed}${file}`);
      if (!response) throw new Error(`Missing ${file}`);
      const data = JSON.parse(gunzipSync(Buffer.from(await response.arrayBuffer())));
      if (data.api_version !== 1 || data.stat_label !== 'SP' || data.format !== gameFormat || !Array.isArray(data.teams)) {
        throw new Error(`Unexpected team data in ${file}`);
      }
      for (const { month, target } of pending) {
        const species = collectSharedSpreads(data.teams, month);
        if (Object.keys(species).length) await store(target, { type: 'community', month, format, revision,
          url: 'https://www.munchstats.com/teams/', species });
      }
    }, `shared builds for Reg ${format.toUpperCase()}`);
  }
}

const usageIndex = JSON.parse(await readFile(new URL('../usage-stats/index.json', outputDir), 'utf8'));
for (const type of reportTypes) await mkdir(new URL(`${type}/`, outputDir), { recursive: true });

async function refreshSource(refresh, label) {
  try {
    await refresh();
  } catch (error) {
    console.warn(`Could not update ${label}; keeping existing spread data. ${error.message}`);
  }
}

await refreshSource(syncLadder, 'MetaRoll');
await refreshSource(() => syncCommunity(usageIndex.scopes), 'VGCPastes team data from MunchStats');
for (const { month, format } of usageIndex.scopes) {
  if (!month || month >= currentMonth || !/^m-[a-z]$/i.test(format)) continue;
  await refreshSource(() => syncShowdown({ month, format: format.toLowerCase() }), `Showdown ${month} ${format}`);
}

const sources = [];
for (const type of reportTypes) {
  const reports = await readdir(new URL(`${type}/`, outputDir));
  for (const file of reports.filter((name) => name.endsWith('.json')).sort()) {
    const path = `${type}/${file}`;
    const { month, format } = JSON.parse(await readFile(new URL(path, outputDir), 'utf8'));
    sources.push({ type, month, format, path });
  }
}
await writeFile(new URL('index.json', outputDir), `${JSON.stringify({ sources })}\n`);
