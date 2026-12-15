import { championsDamageGeneration } from './championsDamage.js';
import { spreadStats } from './championsSpreads.js';
import { defaultChampionsSpread } from './defaultChampionsSpread.js';
import { getChampionsBaseStats, makeMetaBenchmarkSet, natures } from './teamBuilder.js';
import { readStatPoints } from './tournamentSpreads.js';
import { toId } from '../utils/championStats.js';

const noItem = (value) => ['none', 'noitem'].includes(toId(value));
const byPoints = (points) => Object.fromEntries(spreadStats.map((stat, index) => [stat, points[index]]));
const isSupportedItem = (item) => item && !item.isNonstandard;

export function makePrepBenchmarkSet(catalog, entry, { source, index = 0, reports = catalog.spreads } = {}) {
  const species = catalog.byId.get(entry.species) ?? catalog.lookup.get(toId(entry.species));
  if (!species || !championsDamageGeneration.species.get(species.id)) return null;
  const meta = makeMetaBenchmarkSet({ ...catalog, spreads: reports }, species);
  if (!meta) return null;
  const origin = source ? 'Published' : 'Pasted';
  const knownPoints = readStatPoints(entry.points);
  const knownNature = natures.find(({ name }) => toId(name) === toId(entry.nature))?.name;
  const scoutedMoves = entry.moves ?? [];
  const namesOnly = !source && !entry.item && !entry.ability && !entry.nature && !entry.evs && !knownPoints && !scoutedMoves.length;
  // Older Showdown imports stored an empty item string instead of recording that the set was itemless.
  const itemless = noItem(entry.item) || (!source && !namesOnly && !entry.item);
  const recordedItem = championsDamageGeneration.items.get(toId(entry.item));
  const recordedAbility = championsDamageGeneration.abilities.get(toId(entry.ability));
  const knownItem = itemless || Boolean(isSupportedItem(recordedItem));
  const knownAbility = Boolean(recordedAbility && !recordedAbility.isNonstandard);
  const megaStone = species.mega?.item;
  const item = megaStone ?? (itemless ? '' : knownItem ? recordedItem.name : namesOnly ? meta.item : '');
  const ability = species.mega ? species.megaAbility : knownAbility ? recordedAbility.name : meta.ability;
  const matchesMeta = toId(item) === toId(meta.item) && (!knownAbility || toId(ability) === toId(meta.ability))
    && scoutedMoves.every((move) => meta.moves.some((known) => toId(move) === toId(known)));
  const fallback = defaultChampionsSpread(getChampionsBaseStats(species), (scoutedMoves.length ? scoutedMoves : meta.moves)
    .filter((move) => championsDamageGeneration.moves.get(toId(move))?.category === 'Status').length, toId(item));

  return {
    ...meta, key: `prep-${index}`, item, ability, moves: scoutedMoves.length ? scoutedMoves : meta.moves,
    nature: knownNature ?? (matchesMeta ? meta.nature : fallback.nature),
    points: knownPoints ? byPoints(knownPoints) : matchesMeta ? meta.points : fallback.statPoints,
    provenance: {
      origin, nature: knownNature ? origin : 'Estimated', points: knownPoints ? origin : 'Estimated',
      item: megaStone && toId(entry.item) !== toId(megaStone) ? 'Mega' : knownItem ? origin : namesOnly ? 'Estimated' : 'Unavailable',
      ability: species.mega ? 'Mega' : knownAbility ? origin : 'Estimated',
      moves: scoutedMoves.length === 4 ? origin : scoutedMoves.length ? 'Partial' : 'Estimated',
      scoutedMoves,
      incompatibleEvs: Boolean(entry.evs && !knownPoints),
    },
  };
}
