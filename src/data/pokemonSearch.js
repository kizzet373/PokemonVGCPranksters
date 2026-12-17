import { toId } from '../utils/championStats.js';
import { getLearnsetMoveIds } from './championsLearnsets.js';

export function formKey(value) {
  return toId(value?.replaceAll('\u2640', ' female').replaceAll('\u2642', ' male'));
}

export function indexPokemonStats(records = []) {
  return new Map(records.map((record) => [formKey(record.name), record]));
}

export function learnableMovesForRow(row, stats, snapshot) {
  const apiName = stats?.pokeApiName ?? '';
  const normalizedForm = (apiName || row.id || '')
    .replace(/-female$/, '-f')
    .replace(/-(?:male|breed|family-of-three|family-of-four|zero|disguised|average|full-belly|midday)$/, '')
    .replace(/^tatsugiri-curly$/, 'tatsugiri');

  const dexAlias = row.dexNumber ? row.id.replace(/-(male|female)-mega$/, (_, sex) => `-${sex[0]}-mega`) : '';
  return getLearnsetMoveIds(snapshot, row.championsId ?? row.catalog?.championsId, row.id, apiName, normalizedForm, dexAlias, formKey(row.name));
}

export function searchTerms(query) {
  return query.split(',').map(toId).filter(Boolean);
}

export function lastPokemonSearchTerm(query) {
  return query.slice(query.lastIndexOf(',') + 1).trim();
}

export function completePokemonSearch(query, name) {
  const previous = query.lastIndexOf(',');
  return previous < 0 ? name : `${query.slice(0, previous + 1)} ${name}`;
}

function matchesTerms(values, terms) {
  return terms.every((term) => values.some((value) => value.includes(term)));
}

export function matchesPokemonSearch(row, { terms, statsByName, learnsets, kind }) {
  const { identity, moves, abilities } = pokemonSearchEntries(row, statsByName, learnsets);
  const values = [...identity, ...abilities, ...moves].map(toId);
  if (!terms.length || (kind !== 'move' && kind !== 'ability')) return matchesTerms(values, terms);
  return matchesTerms(values, terms.slice(0, -1))
    && (kind === 'move' ? moves : abilities).some((name) => toId(name) === terms.at(-1));
}

export function pokemonSearchEntries(row, statsByName, learnsets) {
  const stats = statsByName.get(formKey(row.name));
  const learnedMoves = learnableMovesForRow(row, stats, learnsets);
  return {
    identity: [row.name, row.id, row.dexNumber, stats?.pokeApiName, row.catalog?.name, row.catalog?.id, row.catalog?.dexNumber],
    abilities: [
      ...(row.abilities ?? []),
      ...(row.catalog?.abilities ?? []),
      ...(row.topAbilities ?? []).map(({ ability }) => ability),
      ...(row.baseAbilities ?? []).map(({ ability }) => ability),
      ...(row.megaStone ? [] : (stats?.abilities ?? []).map(({ name }) => name)),
    ],
    moves: learnedMoves.length ? learnedMoves : (row.topSets ?? []).flatMap(({ attacks }) => attacks ?? []),
  };
}

export function pokemonSearchSuggestions(rows, query, getEntries, moveLabel, abilityLabel) {
  const term = lastPokemonSearchTerm(query);
  if (term.length < 2) return [];
  const key = formKey(term);
  if (!key) return [];
  const options = [];
  const seen = new Set();

  function add(kind, id, name, keys, row) {
    const score = keys.includes(key) ? 0 : keys.some((value) => value.startsWith(key)) ? 1
      : keys.some((value) => value.includes(key)) ? 2 : null;
    const optionKey = `${kind}:${id}`;
    if (score == null || seen.has(optionKey)) return;
    seen.add(optionKey);
    options.push({ kind, id, name, row, score });
  }

  for (const row of rows) {
    const { identity, abilities, moves } = getEntries(row);
    add('pokemon', row.id ?? row.name, row.name, identity.map((value) => formKey(String(value ?? ''))), row);
    for (const [kind, names, label] of [['move', moves, moveLabel], ['ability', abilities, abilityLabel]]) {
      for (const name of names) {
        const id = toId(name);
        if (id && id.includes(key)) add(kind, id, label(name, id), [id]);
      }
    }
  }

  options.sort((a, b) => a.score - b.score || a.name.localeCompare(b.name) || a.kind.localeCompare(b.kind));
  const selected = new Set(['pokemon', 'move', 'ability'].map((kind) => options.find((option) => option.kind === kind)).filter(Boolean));
  for (const option of options) {
    if (selected.size >= 12) break;
    selected.add(option);
  }
  return options.filter((option) => selected.has(option));
}
