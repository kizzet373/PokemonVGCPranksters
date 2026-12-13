import { Generations, toID } from '../vendor/champions-calc.js';
import { Generations as StandardGenerations } from '@smogon/calc';
import { multiplierFor, typeList } from '../utils/typeMatchups.js';

const championsMoves = Generations.get(0).moves;
const standardMoves = StandardGenerations.get(9).moves;
const tiers = new Map([0, 0.25, 0.5, 1, 2, 4].map((value, index) => [value, index]));

export function matchupTypes(types = []) {
  return [...new Set(types.map(toID))].filter((type) => typeList.includes(type));
}

export function commonMoveset(pokemon) {
  const names = pokemon?.topSets?.[0]?.attacks ?? [];
  return names.map((name) => {
    const id = toID(name);
    const move = championsMoves.get(id) ?? standardMoves.get(id);
    return { id, name: move?.name ?? name, type: toID(move?.type), category: move?.category, power: move?.basePower ?? 0 };
  });
}

export const damagingMoves = (moves) => moves.filter(({ type, category }) =>
  typeList.includes(type) && (category === 'Physical' || category === 'Special'));

export function moveEffectiveness(move, defendingTypes) {
  return defendingTypes.reduce((value, type) => {
    if (move.id === 'freezedry' && type === 'water') return value * 2;
    return value * multiplierFor(move.type, [type]) * (move.id === 'flyingpress' ? multiplierFor('flying', [type]) : 1);
  }, 1);
}

function bestMove(moves, defendingTypes) {
  return moves.reduce((best, move) => {
    const value = moveEffectiveness(move, defendingTypes);
    return !best || value > best.value || (value === best.value && move.power > best.move.power)
      ? { move, value } : best;
  }, null);
}

export function groupMovesetCoverage(moves) {
  const groups = new Map();
  if (!moves.length) return groups;
  for (const type of typeList) {
    const { value } = bestMove(moves, [type]);
    if (!groups.has(value)) groups.set(value, []);
    groups.get(value).push(type);
  }
  return groups;
}

export function worstPokemonMatchups(pokemon, types, moves, opponents, getTypes, limit = 5) {
  if (!types.length || !moves.length) return [];

  return opponents.flatMap((opponent) => {
    if (opponent === pokemon || (opponent.id && opponent.id === pokemon?.id)) return [];
    const opponentTypes = getTypes(opponent);
    if (!opponentTypes.length) return [];
    const incoming = bestMove(damagingMoves(commonMoveset(opponent)), types);
    if (!incoming) return [];
    const outgoing = bestMove(moves, opponentTypes);
    const score = tiers.get(incoming.value) - tiers.get(outgoing.value);
    return score > 0 ? [{ opponent, types: opponentTypes, incoming, outgoing, score }] : [];
  }).sort((a, b) => b.score - a.score || b.incoming.value - a.incoming.value
    || (b.opponent.count ?? 0) - (a.opponent.count ?? 0) || a.opponent.name.localeCompare(b.opponent.name)).slice(0, limit);
}
