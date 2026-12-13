import { spreadSpeciesId } from '../src/data/championsSpreads.js';
import { readStatPoints, tournamentPlayerKey } from '../src/data/tournamentSpreads.js';
import { normalizePokemon } from './pokemon-normalization.mjs';

const dayMs = 86_400_000;
const textKey = tournamentPlayerKey;
const itemKey = (value) => ['noitem', 'none'].includes(spreadSpeciesId(value)) ? '' : spreadSpeciesId(value);
const eventAliases = { laic: 'latin america international', naic: 'north america international',
  euic: 'europe international', ocic: 'oceania international' };

export function eventKey(value) {
  const words = textKey(value).normalize('NFD').replace(/\p{M}/gu, '').match(/[a-z0-9]+/g) ?? [];
  const year = words.find((word) => /^20\d{2}$/.test(word));
  const name = words.filter((word) => word !== year && !['pokemon', 'vgc', 'championships', 'championship'].includes(word)).join(' ');
  return name ? `${eventAliases[name] ?? name}:${year ?? ''}` : '';
}

function matchesFinish(rank, placing) {
  const label = textKey(rank);
  if (label === 'champion') return placing === 1;
  if (/^runner[ -]up$/.test(label)) return placing === 2;
  const exact = label.match(/^#?(\d+)(?:st|nd|rd|th)?$/);
  if (exact) return placing === Number(exact[1]);
  const band = label.match(/^top (4|8|16|32|64|128|256)$/);
  return Boolean(band && placing > Number(band[1]) / 2 && placing <= Number(band[1]));
}

function setKey(pokemon) {
  const id = spreadSpeciesId(pokemon.id);
  const moves = (pokemon.attacks ?? []).map(spreadSpeciesId).filter(Boolean).sort();
  const ability = spreadSpeciesId(pokemon.ability);
  return id && ability && moves.length === 4 && new Set(moves).size === 4
    ? JSON.stringify([id, itemKey(pokemon.item), ability, moves]) : null;
}

function publishedSet([name, item, ability, , nature, attacks, points]) {
  const id = textKey(name).replace(/-mega(?:-[a-z])?$/, '');
  const pokemon = normalizePokemon({ id, item, ability, attacks });
  return { key: setKey(pokemon), nature: spreadSpeciesId(nature), points: readStatPoints(points) };
}

export function matchPublishedSpread(tournament, standing, candidate) {
  const placing = Number(standing.placing);
  if (!candidate.evs || !/^[0-9a-f]{16}$/i.test(candidate.paste ?? '') || !Number.isInteger(placing) || placing < 1
    || !matchesFinish(candidate.rank, placing) || !(standing.team?.length >= 4)
    || !Array.isArray(candidate.sets) || candidate.sets.length !== standing.team.length) return null;
  if (!candidate.player || ![standing.name, standing.player, standing['Trainer name']].some((name) =>
    textKey(name) === textKey(candidate.player))) return null;
  const name = eventKey(candidate.event);
  const days = (Date.parse(candidate.date) - Date.parse(tournament.date)) / dayMs;
  if (!name || name !== eventKey(tournament.name) || !(days >= 0 && days <= 7)) return null;

  const sets = new Map();
  for (const set of candidate.sets) {
    if (!Array.isArray(set)) return null;
    const member = publishedSet(set);
    if (!member.key || sets.has(member.key)) return null;
    sets.set(member.key, member);
  }

  const points = {};
  for (const pokemon of standing.team) {
    const key = setKey(pokemon);
    const member = sets.get(key);
    if (!member || (pokemon.nature && member.nature && spreadSpeciesId(pokemon.nature) !== member.nature)) return null;
    const official = readStatPoints(pokemon.statPoints);
    if (official && member.points?.some((value, index) => value !== official[index])) return null;
    // Open sheets can be encoded as all zeroes in the paste feed.
    if (member.points?.some(Boolean)) points[pokemon.id] = member.points;
    sets.delete(key);
  }
  const names = [...new Set([standing.name, standing.player].map(textKey).filter(Boolean))];
  return Object.keys(points).length ? { source: `https://pokepast.es/${candidate.paste}`, names, points } : null;
}

export function matchTournamentSpreads(tournament, standings, candidates) {
  const rows = {};
  for (const standing of standings) {
    const matches = candidates.flatMap((candidate) => matchPublishedSpread(tournament, standing, candidate) ?? []);
    if (!matches.length) continue;
    const first = matches[0];
    if (matches.every(({ points }) => JSON.stringify(points) === JSON.stringify(first.points))) {
      if (Object.hasOwn(rows, standing.placing)) rows[standing.placing] = null;
      else rows[standing.placing] = first;
    }
  }
  return Object.fromEntries(Object.entries(rows).filter(([, row]) => row));
}
