import ts from 'typescript';
import { toId } from '../src/utils/championStats.js';

// PokéAPI and Showdown give some forms different IDs. Do not fall back to the base species.
const showdownIds = {
  'aegislash-shield': 'aegislash',
  'basculegion-male': 'basculegion',
  'basculegion-female': 'basculegionf',
  'gourgeist-average': 'gourgeist',
  'greninja-battle-bond': 'greninjabond',
  'indeedee-male': 'indeedee',
  'indeedee-female': 'indeedeef',
  'lycanroc-midday': 'lycanroc',
  'maushold-family-of-four': 'maushold',
  'meowstic-male': 'meowstic',
  'meowstic-male-mega': 'meowsticmmega',
  'meowstic-female-mega': 'meowsticfmega',
  'mimikyu-disguised': 'mimikyu',
  'morpeko-full-belly': 'morpeko',
  'palafin-zero': 'palafin',
  'pyroar-male': 'pyroar',
  'squawkabilly-green-plumage': 'squawkabilly',
  'squawkabilly-blue-plumage': 'squawkabillyblue',
  'squawkabilly-yellow-plumage': 'squawkabillyyellow',
  'squawkabilly-white-plumage': 'squawkabillywhite',
  'tatsugiri-curly': 'tatsugiri',
  'tauros-paldea-aqua-breed': 'taurospaldeaaqua',
  'tauros-paldea-blaze-breed': 'taurospaldeablaze',
  'tauros-paldea-combat-breed': 'taurospaldeacombat',
  'toxtricity-amped': 'toxtricity',
};

export function parseChampionsRoster(source) {
  const file = ts.createSourceFile('formats-data.ts', source, ts.ScriptTarget.Latest);
  const table = file.statements.filter(ts.isVariableStatement).flatMap((statement) => [...statement.declarationList.declarations])
    .find(({ name }) => ts.isIdentifier(name) && name.text === 'FormatsData')?.initializer;
  if (file.parseDiagnostics.length || !table || !ts.isObjectLiteralExpression(table)) throw new Error('Invalid Champions roster source');

  return new Set(table.properties.flatMap((entry) => {
    if (!ts.isPropertyAssignment(entry) || !ts.isObjectLiteralExpression(entry.initializer)) return [];
    const fields = new Map(entry.initializer.properties.filter(ts.isPropertyAssignment).map((field) => [field.name.text, field.initializer]));
    const marker = fields.get('isNonstandard');
    const tier = fields.get('tier');
    return (!marker || marker.kind === ts.SyntaxKind.NullKeyword) && tier && ts.isStringLiteralLike(tier) && tier.text !== 'Illegal'
      ? [entry.name.text] : [];
  }));
}

export function championsPokedex(pokemon, roster) {
  return pokemon.flatMap((entry) => {
    const championsId = showdownIds[entry.id] ?? toId(entry.id);
    return roster.has(championsId) ? [{ ...entry, championsId }] : [];
  });
}
