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

  return getLearnsetMoveIds(snapshot, row.id, apiName, normalizedForm, formKey(row.name));
}

export function searchTerms(query) {
  return query.split(',').map(toId).filter(Boolean);
}

function matchesTerms(values, terms) {
  return terms.every((term) => values.some((value) => value.includes(term)));
}

export function matchesPokemonSearch(row, { terms, statsByName, learnsets }) {
  const stats = statsByName.get(formKey(row.name));
  const learnedMoves = learnableMovesForRow(row, stats, learnsets);
  const values = [
    row.name, row.id, stats?.pokeApiName,
    ...(row.topAbilities ?? []).map(({ ability }) => ability),
    ...(row.baseAbilities ?? []).map(({ ability }) => ability),
    ...(row.megaStone ? [] : (stats?.abilities ?? []).map(({ name }) => name)),
    ...(learnedMoves.length ? learnedMoves : (row.topSets ?? []).flatMap(({ attacks }) => attacks ?? [])),
  ].map(toId);
  return matchesTerms(values, terms);
}
