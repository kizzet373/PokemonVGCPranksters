import assetIndex from '../data/asset-index.json';

function normalizedText(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function itemKey(value) {
  return normalizedText(value).replace(/\s+/g, '-').replace(/[']/g, '');
}

function typeKey(value) {
  return normalizedText(value).replace(/\s+/g, '-');
}

export function getTypeIcon(name) {
  const key = typeKey(name);

  return key ? `/assets/type-icons/sword-shield/${key}.png` : null;
}

export function getPokemonSprite(id) {
  const key = normalizedText(id);
  const baseMegaKey = key.replace(/[-\s]?mega(?:[-\s]?[a-z])?$/, '');

  return assetIndex.pokemon[key] ?? assetIndex.pokemon[baseMegaKey] ?? null;
}

export function getPokedexSprite(id, pokeApiId) {
  const key = normalizedText(id);
  return assetIndex.pokemon[key] ?? (pokeApiId ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${pokeApiId}.png` : null);
}

export function getItemSprite(name) {
  const normalizedName = normalizedText(name);

  return assetIndex.items[normalizedName] ?? assetIndex.items[itemKey(normalizedName)] ?? null;
}

export function getMoveIcon(name) {
  return assetIndex.moves[normalizedText(name)]?.icon ?? null;
}

export function getMoveType(name) {
  return assetIndex.moves[normalizedText(name)]?.type ?? null;
}

export function getNameAsset({ kind, id, name }) {
  if (kind === 'pokemon') {
    return getPokemonSprite(id ?? name);
  }

  if (kind === 'items') {
    return getItemSprite(name);
  }

  if (kind === 'moves') {
    return getMoveIcon(name);
  }

  return null;
}
