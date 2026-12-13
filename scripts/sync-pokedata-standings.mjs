import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeDataText, normalizePokemon } from './pokemon-normalization.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const dataDir = path.join(rootDir, 'public', 'data');
const tournamentsPath = path.join(dataDir, 'regulation-m-a-tournaments.json');
const standingsDir = path.join(dataDir, 'standings');
const pokemonStatsPath = path.join(dataDir, 'pokemon-stats.json');
const pokemonUsagePath = path.join(dataDir, 'usage-stats', 'pokemon', 'full.json');

const sourcePageUrl = 'https://www.pokedata.ovh/standingsVGC/';
const standings2Url = 'https://www.pokedata.ovh/standings2/';
const earliestDate = '2026-04-01';
const game = 'VGC';
const format = 'M-A';
const requestDelayMs = 350;
const dryRun = process.argv.includes('--dry-run');
const verbose = process.argv.includes('--verbose') || dryRun;
// Las Vegas used M-C after Ranked Battles switched to M-D.
const standings2RegulationOverrides = new Map([['1000093', 'M-C']]);

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function parseJsonFile(contents) {
  return JSON.parse(contents.replace(/^\uFEFF/, ''));
}

async function readJson(pathname, fallback) {
  try {
    return parseJsonFile(await readFile(pathname, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') {
      return fallback;
    }

    throw error;
  }
}

function localDateOnly(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function dateSortValue(date) {
  return new Date(`${date}T00:00:00.000Z`).getTime();
}

function sortNewestFirst(tournaments) {
  return [...tournaments].sort((a, b) => dateSortValue(b.date) - dateSortValue(a.date));
}

function decodeHtmlEntities(value) {
  return value
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([a-f\d]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function textContent(value) {
  return decodeHtmlEntities(value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
}

function normalizeTournamentName(name) {
  return normalizeDataText(name)?.replace(/\s+/g, ' ') ?? '';
}

function parsePokeDataDate(dateText) {
  const monthNames = new Map([
    ['january', 1],
    ['february', 2],
    ['march', 3],
    ['april', 4],
    ['may', 5],
    ['june', 6],
    ['july', 7],
    ['august', 8],
    ['september', 9],
    ['october', 10],
    ['november', 11],
    ['december', 12],
  ]);
  const match = normalizeDataText(dateText).match(/^([a-z]+)\s+(\d{1,2})(?:\s*-\s*(?:[a-z]+\s+)?\d{1,2})?,\s*(\d{4})$/i);

  if (!match) {
    return null;
  }

  const [, monthName, dayText, yearText] = match;
  const month = monthNames.get(monthName);
  const day = Number(dayText);
  const year = Number(yearText);

  if (!month || !Number.isInteger(day) || !Number.isInteger(year)) {
    return null;
  }

  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseButtonLink(attributes) {
  const match = attributes.match(/\blocation\.href\s*=\s*['"]([^'"]+)['"]/i);

  if (!match) {
    return null;
  }

  return new URL(match[1], sourcePageUrl).toString();
}

function tournamentIdFromLink(link) {
  const { pathname } = new URL(link);
  const segments = pathname.split('/').filter(Boolean);

  return segments.at(-1) ?? null;
}

function mastersJsonUrl(tournamentId) {
  return new URL(`${tournamentId}/masters/${tournamentId}_Masters.json`, sourcePageUrl).toString();
}

function parseTournamentButtons(html) {
  const buttons = [];
  const divButtonPattern = /<div\b[^>]*>[\s\S]*?<button\b([^>]*)>([\s\S]*?)<\/button>[\s\S]*?<\/div>/gi;

  for (const match of html.matchAll(divButtonPattern)) {
    const [, attributes, rawLabel] = match;
    const label = textContent(rawLabel).toLowerCase();
    const [name, dateText] = label.split(' - ');
    const link = parseButtonLink(attributes);
    const id = link ? tournamentIdFromLink(link) : null;
    const date = dateText ? parsePokeDataDate(dateText) : null;

    if (!name || !date || !link || !id) {
      continue;
    }

    buttons.push({
      id,
      name: normalizeTournamentName(name),
      date,
      link,
      source: mastersJsonUrl(id),
    });
  }

  return buttons;
}

function parseStandings2Cards(html) {
  const candidates = [];
  const cards = /<div class="tournament vg"[^>]*>\s*<div class="title">([^<]+)<\/div>\s*<div class="dates">([^<]+)<\/div>(?:(?!<\/form>)[\s\S])*?name="id"\s+value="(\d+)"/gi;
  for (const [, title, dates, id] of html.matchAll(cards)) {
    const date = parsePokeDataDate(textContent(dates));
    if (!date) continue;
    candidates.push({
      id,
      name: normalizeTournamentName(textContent(title)),
      date,
      format: standings2RegulationOverrides.get(id)
        ?? (date >= '2026-09-09' && date < '2026-12-02' ? 'M-C' : null),
      link: new URL(id, standings2Url).href,
      roster: new URL('RosterData/' + id + '.json', standings2Url).href,
    });
  }
  return candidates;
}

function toAliasKey(value) {
  return normalizeDataText(value)
    ?.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u2640/g, 'female')
    .replace(/\u2642/g, 'male')
    .replace(/[^a-z0-9]+/g, '');
}

function pokemonNameAliases(name) {
  const normalizedName = normalizeDataText(name);

  if (!normalizedName) {
    return new Set();
  }

  const aliases = new Set([normalizedName]);
  const regionalPrefixes = [
    ['hisuian', ['hisui', 'hisuian']],
    ['alolan', ['alola', 'alolan']],
    ['galarian', ['galar', 'galarian']],
    ['paldean', ['paldea', 'paldean']],
  ];

  for (const [prefix, suffixes] of regionalPrefixes) {
    if (!normalizedName.startsWith(`${prefix} `)) {
      continue;
    }

    const baseName = normalizedName.slice(prefix.length + 1);
    for (const suffix of suffixes) {
      aliases.add(`${baseName} ${suffix}`);
      aliases.add(`${baseName}-${suffix}`);
    }
  }

  if (normalizedName.startsWith('paldean tauros ')) {
    const breed = normalizedName.replace(/^paldean tauros\s+/, '');
    aliases.add(`tauros ${breed}`);
    aliases.add(`tauros paldean ${breed}`);
  }

  return aliases;
}

function addLegalPokemonRecord(lookup, pokemon) {
  const id = normalizeDataText(pokemon.id ?? pokemon.pokeApiName ?? pokemon.name);
  const name = normalizeDataText(pokemon.name ?? pokemon.pokeApiName ?? pokemon.id);
  const aliases = new Set([
    id,
    name,
    normalizeDataText(pokemon.pokeApiName),
    normalizeDataText(pokemon.pokeApiId),
  ]);

  for (const alias of pokemonNameAliases(name)) {
    aliases.add(alias);
  }

  for (const alias of aliases) {
    const key = toAliasKey(alias);

    if (key && !lookup.has(key)) {
      lookup.set(key, { id, name });
    }
  }
}

async function buildLegalPokemonLookup() {
  const pokemonStats = await readJson(pokemonStatsPath, { pokemon: [] });
  const pokemonUsage = await readJson(pokemonUsagePath, { pokemon: [] });
  const lookup = new Map();

  for (const pokemon of pokemonUsage.pokemon ?? []) {
    addLegalPokemonRecord(lookup, pokemon);
  }

  for (const pokemon of pokemonStats.pokemon ?? []) {
    addLegalPokemonRecord(lookup, pokemon);
  }

  return lookup;
}

function incomingPokemonAliases(name) {
  const normalizedName = normalizeDataText(name);

  if (!normalizedName) {
    return new Set();
  }

  const bracketMatch = normalizedName.match(/^(.+?)\s*[\[(](.+?)[\])]$/);
  const aliases = new Set([normalizedName]);

  if (bracketMatch) {
    const [, baseName, formName] = bracketMatch;
    const cleanedFormName = formName.replace(/\s+forme?$/i, '').trim();
    const formWithoutBaseName = cleanedFormName.endsWith(` ${baseName}`)
      ? cleanedFormName.slice(0, -baseName.length).trim()
      : cleanedFormName;
    const defaultFormNames = new Set(['unremarkable', 'normal', 'ordinary', 'average', 'default']);

    if (cleanedFormName === 'male' || cleanedFormName === 'female') {
      aliases.add(baseName + (cleanedFormName === 'female' ? ' \u2640' : ' \u2642'));
      if (cleanedFormName === 'male') aliases.add(baseName);
    }

    aliases.add(cleanedFormName);
    aliases.add(`${baseName} ${cleanedFormName}`);
    aliases.add(`${cleanedFormName} ${baseName}`);

    if (formWithoutBaseName && formWithoutBaseName !== cleanedFormName) {
      aliases.add(formWithoutBaseName);
      aliases.add(`${baseName} ${formWithoutBaseName}`);
      aliases.add(`${formWithoutBaseName} ${baseName}`);
    }

    if (defaultFormNames.has(cleanedFormName) || defaultFormNames.has(formWithoutBaseName)) {
      aliases.add(baseName);
    }

    if (baseName === 'sinistcha' && cleanedFormName === 'masterpiece') {
      aliases.add(baseName);
    }
  }

  aliases.add(normalizedName.replace(/[♀♂]/g, ''));

  return aliases;
}

function findLegalPokemon(rawPokemon = {}, legalPokemonLookup) {
  const aliases = incomingPokemonAliases(rawPokemon.name ?? rawPokemon.id);
  aliases.add(normalizeDataText(rawPokemon.id));

  for (const alias of aliases) {
    const key = toAliasKey(alias);
    const pokemon = legalPokemonLookup.get(key);

    if (pokemon) {
      return pokemon;
    }
  }

  return null;
}

function rawDecklist(standing) {
  const decklist = standing?.decklist ?? standing?.Decklist;

  return Array.isArray(decklist) ? decklist : [];
}

function normalizeTeam(rawTeam, legalPokemonLookup) {
  const team = [];
  const illegalPokemon = [];
  const issues = [];

  if (!Array.isArray(rawTeam) || rawTeam.length === 0) {
    issues.push({
      code: 'team-unavailable',
      message: 'No Pokemon team data was available.',
    });

    return { team, illegalPokemon, issues };
  }

  for (const [pokemonIndex, rawPokemon] of rawTeam.entries()) {
    if (!rawPokemon || typeof rawPokemon !== 'object' || Array.isArray(rawPokemon)) {
      const fallbackName = `unknown pokemon ${pokemonIndex + 1}`;

      illegalPokemon.push(fallbackName);
      issues.push({
        code: 'pokemon-unavailable',
        message: `Pokemon data was malformed for team slot ${pokemonIndex + 1}.`,
      });
      continue;
    }

    const legalPokemon = findLegalPokemon(rawPokemon, legalPokemonLookup);

    if (!legalPokemon) {
      const fallbackName = normalizeDataText(rawPokemon.name ?? rawPokemon.id) ?? `unknown pokemon ${pokemonIndex + 1}`;
      const fallbackId = (normalizeDataText(rawPokemon.id) ?? fallbackName)
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');

      illegalPokemon.push(fallbackName);
      issues.push({
        code: 'pokemon-unavailable',
        message: `Pokemon data could not be resolved for ${fallbackName}.`,
      });
      team.push(normalizePokemon({
        id: fallbackId || `unknown-pokemon-${pokemonIndex + 1}`,
        name: fallbackName,
        ability: rawPokemon.ability,
        item: rawPokemon.item,
        statPoints: rawPokemon.statPoints,
        attacks: Array.isArray(rawPokemon.badges) ? rawPokemon.badges : rawPokemon.attacks ?? [],
      }));
      continue;
    }

    team.push(normalizePokemon({
      id: legalPokemon.id,
      name: legalPokemon.name,
      ability: rawPokemon.ability,
      item: rawPokemon.item,
      statPoints: rawPokemon.statPoints,
      ...(rawPokemon.nature ? { nature: rawPokemon.nature } : {}),
      attacks: Array.isArray(rawPokemon.badges) ? rawPokemon.badges : rawPokemon.attacks ?? [],
    }));
  }

  return { team, illegalPokemon, issues };
}

function normalizeStanding(standing, legalPokemonLookup) {
  const safeStanding = standing && typeof standing === 'object' && !Array.isArray(standing) ? standing : {};
  const { decklist, Decklist, ...rest } = safeStanding;
  const rawTeam = Array.isArray(decklist) ? decklist : Array.isArray(Decklist) ? Decklist : [];
  const { team, illegalPokemon, issues } = normalizeTeam(rawTeam, legalPokemonLookup);

  return {
    standing: {
      ...rest,
      team,
      ...(issues.length > 0 ? {
        reporting: {
          valid: false,
          issues,
        },
      } : {}),
    },
    illegalPokemon,
  };
}

function sortedStandings(standings) {
  return [...standings].sort((a, b) => {
    const placingA = Number(a?.placing) || Number.MAX_SAFE_INTEGER;
    const placingB = Number(b?.placing) || Number.MAX_SAFE_INTEGER;
    return placingA - placingB;
  });
}

function validateTopFour(standings, legalPokemonLookup) {
  const topFour = sortedStandings(standings).slice(0, 4);

  if (topFour.length === 0) {
    return { valid: false, reason: 'no standings found' };
  }

  for (const standing of topFour) {
    const team = rawDecklist(standing);

    if (!Array.isArray(team) || team.length === 0) {
      return { valid: false, reason: `top ${standing.placing ?? '?'} has no pokemon` };
    }

    const { illegalPokemon, issues } = normalizeTeam(team, legalPokemonLookup);

    if (issues.length > 0) {
      return {
        valid: false,
        reason: illegalPokemon.length > 0
          ? `top ${standing.placing ?? '?'} has unresolved pokemon: ${illegalPokemon.join(', ')}`
          : `top ${standing.placing ?? '?'} has incomplete team data`,
      };
    }
  }

  return { valid: true, reason: null };
}

function summarizeTournament(tournament) {
  return {
    id: tournament.id,
    name: tournament.name,
    date: tournament.date,
    game: tournament.game,
    format: tournament.format,
    players: tournament.players,
    organizerId: tournament.organizerId,
  };
}

function standingsFilePath(tournamentId) {
  return path.join(standingsDir, `${tournamentId}.json`);
}

async function fetchText(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });

  if (!response.ok) {
    throw new Error(`PokeData returned ${response.status} ${response.statusText} for ${url}`);
  }

  return response.text();
}

async function fetchStandings(url) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`PokeData returned ${response.status} ${response.statusText} for ${url}`);
  }

  const standings = await response.json();

  if (!Array.isArray(standings)) {
    throw new Error(`Expected PokeData standings to be an array for ${url}`);
  }

  return standings;
}

function rosterKey(entry) {
  return (entry.n ?? '').normalize('NFC').trim().toLowerCase() + ':' + (entry.c ?? '');
}

async function fetchStandings2(candidate) {
  const load = async (url) => {
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error('PokeData returned HTTP ' + response.status + ' for ' + url);
    return response.json();
  };

  let source = new URL('standings/' + candidate.id + '_Masters.json', standings2Url).href;
  let [payload, roster] = await Promise.all([load(source), load(candidate.roster)]);
  if (!payload) {
    source = new URL('standings/' + candidate.id + '_Master.json', standings2Url).href;
    payload = await load(source);
  }
  if (!Array.isArray(payload?.standings?.players) || !Array.isArray(roster)) {
    throw new Error('Masters standings or team lists are unavailable');
  }

  const byPlayer = new Map();
  for (const entry of roster) {
    if (entry.d !== 'M' || !Array.isArray(entry.tl)) continue;
    const key = rosterKey(entry);
    // The standings export lacks team-list IDs for disambiguating duplicate names.
    byPlayer.set(key, byPlayer.has(key) ? null : entry.tl);
  }

  return {
    source,
    standings: payload.standings.players.map((player, index) => {
      const [wins, losses, ties] = player.s ?? [];
      return {
        name: player.n,
        country: player.c,
        placing: player.d > 0 ? null : index + 1,
        drop: player.d > 0 ? player.d : null,
        record: { wins, losses, ties },
        decklist: (byPlayer.get(rosterKey(player)) ?? []).filter(Array.isArray)
          .map(([, , nature, , ability, name, item, attacks]) => ({ name, nature, ability, item, attacks })),
      };
    }),
  };
}

function buildTournamentRecord(candidate, standingsCount) {
  return {
    game,
    name: candidate.name,
    date: candidate.date,
    format: candidate.format ?? format,
    id: candidate.id,
    players: standingsCount,
    organizerId: null,
    source: candidate.link,
  };
}

function buildStandingsPayload({ tournament, candidate, standings, legalPokemonLookup }) {
  const normalizedStandings = [];
  const invalidStandings = [];

  for (const standing of standings) {
    let result;

    try {
      result = normalizeStanding(standing, legalPokemonLookup);
    } catch (error) {
      const safeStanding = standing && typeof standing === 'object' && !Array.isArray(standing) ? standing : {};
      const { decklist: _decklist, Decklist: _Decklist, ...rest } = safeStanding;

      result = {
        standing: {
          ...rest,
          team: [],
          reporting: {
            valid: false,
            issues: [{
              code: 'normalization-failed',
              message: `Standing data could not be normalized: ${error.message}`,
            }],
          },
        },
        illegalPokemon: ['unknown pokemon'],
      };
    }

    normalizedStandings.push(result.standing);

    if (result.illegalPokemon.length > 0) {
      invalidStandings.push({
        placing: standing.placing,
        reason: `unresolved pokemon: ${result.illegalPokemon.join(', ')}`,
      });
    }
  }

  return {
    payload: {
      schemaVersion: 3,
      source: candidate.source,
      tournament: summarizeTournament(tournament),
      fetchedAt: new Date().toISOString(),
      standingsCount: normalizedStandings.length,
      invalidStandingsCount: invalidStandings.length,
      standings: normalizedStandings,
    },
    invalidStandings,
  };
}

function selectCandidates({ buttons, tournamentFile }) {
  const today = localDateOnly();
  const existingNames = new Set((tournamentFile.tournaments ?? []).map((tournament) => normalizeTournamentName(tournament.name)));
  const existingIds = new Set((tournamentFile.tournaments ?? []).map((tournament) => tournament.id));

  return buttons.filter((button) => (
    dateSortValue(button.date) < dateSortValue(today)
    && dateSortValue(button.date) > dateSortValue(earliestDate)
    && !existingNames.has(normalizeTournamentName(button.name))
    && !existingIds.has(button.id)
  ));
}

async function main() {
  const [tournamentFile, legalPokemonLookup, html, standings2Html] = await Promise.all([
    readJson(tournamentsPath),
    buildLegalPokemonLookup(),
    fetchText(sourcePageUrl).catch((error) => {
      console.warn(error.message);
      return '';
    }),
    fetchText(standings2Url).catch((error) => {
      console.warn(error.message);
      return '';
    }),
  ]);
  const buttons = parseTournamentButtons(html);
  const standings2Cards = parseStandings2Cards(standings2Html);
  const formatByName = new Map(standings2Cards.filter((card) => card.format).map((card) => [card.name, card.format]));
  let correctedCount = 0;
  for (const tournament of tournamentFile.tournaments ?? []) {
    if (!tournament.source?.startsWith(sourcePageUrl)) continue;
    const correctedFormat = formatByName.get(normalizeTournamentName(tournament.name));
    if (correctedFormat && tournament.format !== correctedFormat) {
      tournament.format = correctedFormat;
      correctedCount += 1;
    }
  }

  const candidates = selectCandidates({
    buttons: [...standings2Cards.filter((candidate) => candidate.date >= '2026-09-09'), ...buttons],
    tournamentFile,
  });
  const importedNames = new Set();
  const importedTournaments = [];
  const skippedTournaments = [];

  console.log(`Found ${buttons.length} PokeData tournament button${buttons.length === 1 ? '' : 's'}.`);
  console.log(`Found ${candidates.length} new PokeData candidate${candidates.length === 1 ? '' : 's'} after date and duplicate filters.`);

  for (const candidate of candidates) {
    if (importedNames.has(candidate.name)) continue;
    if (candidate.roster && !candidate.format) {
      const reason = 'official regulation is unconfirmed';
      skippedTournaments.push({ name: candidate.name, reason });
      console.warn('Skipped ' + candidate.name + ': ' + reason);
      continue;
    }
    await sleep(requestDelayMs);

    try {
      const { source, standings } = candidate.roster
        ? await fetchStandings2(candidate)
        : { source: candidate.source, standings: await fetchStandings(candidate.source) };
      const topFourValidation = validateTopFour(standings, legalPokemonLookup);

      if (!topFourValidation.valid && topFourValidation.reason === 'no standings found') {
        skippedTournaments.push({ name: candidate.name, reason: topFourValidation.reason });

        if (verbose) {
          console.log(`Skipped ${candidate.name}: ${topFourValidation.reason}`);
        }

        continue;
      }

      if (!topFourValidation.valid && verbose) {
        console.log(`Importing ${candidate.name} with invalid standings: ${topFourValidation.reason}`);
      }

      const tournament = buildTournamentRecord(candidate, standings.length);
      const { payload, invalidStandings } = buildStandingsPayload({
        tournament, candidate: { ...candidate, source }, standings, legalPokemonLookup,
      });

      if (!dryRun) {
        await mkdir(standingsDir, { recursive: true });
        await writeFile(standingsFilePath(tournament.id), `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
      }

      importedTournaments.push({ tournament, invalidStandings });
      importedNames.add(candidate.name);
      console.log(`${dryRun ? 'Would import' : 'Imported'} ${candidate.name} (${payload.standingsCount}/${standings.length} standings).`);

      if (verbose && invalidStandings.length > 0) {
        console.log(`  Preserved ${invalidStandings.length} invalid standing${invalidStandings.length === 1 ? '' : 's'} for tournament display; reporting will exclude them.`);
      }
    } catch (error) {
      skippedTournaments.push({ name: candidate.name, reason: error.message });
      console.warn(`Skipped ${candidate.name}: ${error.message}`);
    }
  }

  if (!dryRun && (importedTournaments.length > 0 || correctedCount > 0)) {
    const tournaments = sortNewestFirst([
      ...importedTournaments.map(({ tournament }) => tournament),
      ...(tournamentFile.tournaments ?? []),
    ]);
    const updatedTournamentFile = {
      ...tournamentFile,
      fetchedAt: new Date().toISOString(),
      count: tournaments.length,
      regulations: [...new Set(tournaments.map((tournament) => tournament.format))].sort(),
      tournaments,
      pokedata: {
        source: sourcePageUrl,
        sources: [sourcePageUrl, standings2Url],
        fetchedAt: new Date().toISOString(),
        importedCount: importedTournaments.length,
        skippedCount: skippedTournaments.length,
      },
    };

    await writeFile(tournamentsPath, `${JSON.stringify(updatedTournamentFile, null, 2)}\n`, 'utf8');
  }

  if (dryRun) {
    console.log('Dry run complete. No files were written.');
  }

  console.log(`${dryRun ? 'Would import' : 'Imported'} ${importedTournaments.length} PokeData tournament${importedTournaments.length === 1 ? '' : 's'}.`);
  console.log(`Skipped ${skippedTournaments.length} PokeData tournament${skippedTournaments.length === 1 ? '' : 's'}.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
