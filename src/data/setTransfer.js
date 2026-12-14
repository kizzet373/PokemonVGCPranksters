import { spreadSpeciesId, spreadStats } from './championsSpreads.js';
import { defaultMetaScope } from './metaScopes.js';
import { readStatPoints } from './tournamentSpreads.js';

export const transferId = (value) => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const text = (value) => typeof value === 'string' ? value.trim().slice(0, 100) : '';

export function readTransferScope(scope) {
  return scope && { id: text(scope.id), month: text(scope.month), format: text(scope.format) };
}

export function makeSetTransfer(pokemon, set, { scope, tournament, published = false } = {}) {
  return {
    species: pokemon.id ?? pokemon.name,
    name: pokemon.name,
    ...(set && { ability: set.ability ?? '', item: set.item ?? pokemon.megaStone ?? '', moves: set.attacks ?? [] }),
    ...(published && { points: readStatPoints(set?.statPoints), nature: set?.nature }),
    scope: tournament ? { month: tournament.date?.slice(0, 7), format: tournament.format }
      : scope ? { id: scope.id, month: scope.month, format: scope.format } : undefined,
  };
}

export function readSetTransfer(raw) {
  if (!raw || raw.length > 2400) return null;
  let value;
  try { value = JSON.parse(raw); } catch { return null; }
  if (!text(value?.species)) return null;

  return {
    species: text(value.species), name: text(value.name),
    ...(Array.isArray(value.moves) && { ability: text(value.ability), item: text(value.item), moves: value.moves.slice(0, 4).map(text) }),
    points: readStatPoints(value.points), nature: text(value.nature),
    scope: readTransferScope(value.scope),
  };
}

export function resolveTransferScope(scopes, scope) {
  if (!scope) return defaultMetaScope(scopes);
  const match = scopes.find(({ id }) => id === scope.id);
  if (match || !scope.format) return match ?? null;
  return scopes.filter((entry) => transferId(entry.format) === transferId(scope.format) && entry.month <= scope.month)
    .sort((a, b) => b.month.localeCompare(a.month))[0] ?? null;
}

const itemAliases = {
  charizardx: 'charizarditex', megastonex: 'charizarditex', charizardy: 'charizarditey', megastoney: 'charizarditey',
  frosslassite: 'froslassite', lopunite: 'lopunnite', loppunite: 'lopunnite', lopunnyite: 'lopunnite',
  lucarite: 'lucarionite', lucarioite: 'lucarionite', lucaritez: 'lucarionitez', lucarioz: 'lucarionitez',
  lucarioitez: 'lucarionitez', megastonez: 'lucarionitez', skarmoryite: 'skarmorite',
};

export function resolveTransferSpecies(transfer, getSpecies, generation) {
  const keys = [transfer.species, transfer.name].filter(Boolean);
  const original = keys.flatMap((key) => [key, spreadSpeciesId(key)]).map((key) => getSpecies(key)).find(Boolean);
  const itemId = transferId(transfer.item);
  const item = generation.items.get(itemAliases[itemId] ?? itemId);
  const megaId = Object.entries(item?.megaStone ?? {}).find(([base, mega]) =>
    keys.some((key) => [transferId(base), transferId(mega), transferId(`mega ${mega.replace(/-mega/i, '')}`)].includes(transferId(key))))?.[1];
  return { species: megaId ? getSpecies(megaId) : original, item, isMega: Boolean(megaId) };
}

export function transferSpreadEntry(transfer, species) {
  return { id: species.id, name: species.name, topSets: transfer.moves ? [{
    ability: transfer.ability?.toLowerCase() || null, item: transfer.item?.toLowerCase() || null,
    attacks: transfer.moves.filter(Boolean).map((move) => move.toLowerCase()),
  }] : [] };
}

const pointObject = (points) => Object.fromEntries(spreadStats.map((stat, index) => [stat, points[index]]));

export function resolveTransferredSpread(transfer, observed, fallback, getNature) {
  const exactNature = getNature(transfer.nature);
  const observedPoints = readStatPoints(observed?.points);
  return {
    nature: exactNature || getNature(observed?.nature) || fallback.nature,
    points: transfer.points ? pointObject(transfer.points) : observedPoints ? pointObject(observedPoints) : fallback.statPoints,
    spreadOrigin: transfer.points ? exactNature ? 'published' : 'published-points' : exactNature ? 'published-nature' : 'estimated',
  };
}

export const spreadOriginLabels = {
  published: 'Published spread',
  'published-points': 'Published stat points \u00b7 Estimated nature',
  'published-nature': 'Estimated stat points \u00b7 Published nature',
  estimated: 'Estimated spread',
  edited: 'Edited spread',
};

export function setTransferLabel(transfer) {
  return spreadOriginLabels[transfer.points ? transfer.nature ? 'published' : 'published-points'
    : transfer.nature ? 'published-nature' : 'estimated'];
}
