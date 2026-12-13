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
  return getLearnsetMoveIds(snapshot, row.championsId, row.id, apiName, normalizedForm, dexAlias, formKey(row.name));
}

export function searchTerms(query) {
  return query.split(',').map(toId).filter(Boolean);
}

function matchesTerms(values, terms) {
  return terms.every((term) => values.some((value) => value.includes(term)));
}

export function matchesPokemonSearch(row, { terms, statsByName, learnsets }) {
  return matchesTerms(pokemonSearchValues(row, statsByName, learnsets), terms);
}

export function pokemonSearchValues(row, statsByName, learnsets) {
  const stats = statsByName.get(formKey(row.name));
  const learnedMoves = learnableMovesForRow(row, stats, learnsets);
  return [
    row.name, row.id, row.dexNumber, stats?.pokeApiName,
    ...(row.abilities ?? []),
    ...(row.topAbilities ?? []).map(({ ability }) => ability),
    ...(row.baseAbilities ?? []).map(({ ability }) => ability),
    ...(row.megaStone ? [] : (stats?.abilities ?? []).map(({ name }) => name)),
    ...(learnedMoves.length ? learnedMoves : (row.topSets ?? []).flatMap(({ attacks }) => attacks ?? [])),
  ].map(toId);
}
