import { toId } from '../utils/championStats.js';
import { getLearnsetMoveIds } from './championsLearnsets.js';

function formKey(value) {
  return toId(value?.replaceAll('\u2640', ' female').replaceAll('\u2642', ' male'));
}

export function indexPokemonStats(records = []) {
  return new Map(records.map((record) => [formKey(record.name), record]));
}

function learnableMovesForRow(row, stats, snapshot) {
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

export function matchesPokemonSearch(row, { abilityTerms, moveTerms, moveMode, statsByName, learnsets }) {
  const stats = statsByName.get(formKey(row.name));

  if (abilityTerms.length) {
    const abilities = [
      ...(row.topAbilities ?? []).map(({ ability }) => ability),
      ...(row.megaStone ? [] : (stats?.abilities ?? []).map(({ name }) => name)),
    ].map(toId);
    if (!matchesTerms(abilities, abilityTerms)) return false;
  }

  if (!moveTerms.length) return true;

  if (moveMode === 'top-sets') {
    return (row.topSets ?? []).some((set) => matchesTerms((set.attacks ?? []).map(toId), moveTerms));
  }

  return matchesTerms(learnableMovesForRow(row, stats, learnsets), moveTerms);
}
