import { readFile, rename, writeFile } from 'node:fs/promises';
import ts from 'typescript';
import { Generations, toID } from '@smogon/calc';

const source = 'https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/mods/champions/learnsets.ts';
const output = new URL('../public/data/champions-learnsets.json', import.meta.url);
const temporaryOutput = new URL('champions-learnsets.json.tmp', output);
const generation = Generations.get(9);

function objectProperties(node) {
  if (!node || !ts.isObjectLiteralExpression(node) || !node.properties.every(ts.isPropertyAssignment)) {
    throw new Error('Unexpected Champions learnset table structure.');
  }

  return new Map(node.properties.map((property) => {
    const key = property.name;
    if (!ts.isIdentifier(key) && !ts.isStringLiteral(key)) {
      throw new Error('Unexpected computed key in Champions learnset table.');
    }
    return [key.text, property.initializer];
  }));
}

function parseLearnsets(text) {
  const file = ts.createSourceFile('learnsets.ts', text, ts.ScriptTarget.Latest);
  if (file.parseDiagnostics.length) throw new Error('Invalid Champions learnset source.');
  const declaration = file.statements.filter(ts.isVariableStatement)
    .flatMap((statement) => [...statement.declarationList.declarations])
    .find((entry) => ts.isIdentifier(entry.name) && entry.name.text === 'Learnsets');
  const learnsets = new Map();
  const aliases = new Map();

  for (const [species, entry] of objectProperties(declaration?.initializer)) {
    const learnset = objectProperties(entry).get('learnset');
    if (learnset) {
      learnsets.set(species, [...objectProperties(learnset).keys()]);
    } else {
      const base = toID(generation.species.get(species)?.baseSpecies);
      if (base) aliases.set(species, base);
    }
  }

  return { learnsets, aliases };
}

function compileLearnsets(text) {
  const { learnsets, aliases } = parseLearnsets(text);

  // Showdown uses one entry for these forms whose move pools are shared.
  for (const [species, base] of Object.entries({
    aegislashblade: 'aegislash',
    aegislashshield: 'aegislash',
    gourgeistlarge: 'gourgeist',
    gourgeistsmall: 'gourgeist',
    mausholdfour: 'maushold',
    mimikyubusted: 'mimikyu',
    palafinhero: 'palafin',
    squawkabillyblue: 'squawkabilly',
    squawkabillywhite: 'squawkabilly',
    squawkabillyyellow: 'squawkabilly',
    tatsugiridroopy: 'tatsugiri',
  })) aliases.set(species, base);

  for (const item of generation.items) {
    for (const [base, mega] of Object.entries(item.megaStone ?? {})) {
      aliases.set(toID(mega), toID(base));
    }
  }

  const moves = [...new Set([...learnsets.values()].flat())].sort();
  if (learnsets.size < 250 || moves.length < 450) {
    throw new Error('Champions source returned too few learnsets or moves.');
  }
  const moveIndexes = new Map(moves.map((move, index) => [move, index]));
  const bySpecies = new Map([...learnsets].map(([species, moveIds]) => [
    species, moveIds.map((id) => moveIndexes.get(id)).sort((a, b) => a - b),
  ]));

  for (const [species, base] of aliases) {
    const target = aliases.get(base) ?? base;
    if (!bySpecies.has(species) && learnsets.has(target)) bySpecies.set(species, target);
  }

  return {
    schemaVersion: 1,
    source: 'https://github.com/smogon/pokemon-showdown/blob/master/data/mods/champions/learnsets.ts',
    license: 'champions-learnsets-license.txt',
    moves,
    species: Object.fromEntries([...bySpecies].sort(([a], [b]) => a.localeCompare(b))),
  };
}

let previous;
try {
  previous = await readFile(output, 'utf8');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

let data;
try {
  const response = await fetch(source, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  data = compileLearnsets(await response.text());
} catch (error) {
  if (!previous) throw error;
  console.warn('Kept the existing Champions learnsets: ' + error.message);
}

if (data) {
  const next = JSON.stringify(data) + '\n';
  if (next !== previous) {
    await writeFile(temporaryOutput, next);
    await rename(temporaryOutput, output);
  }
  console.log('Champions learnsets: ' + Object.keys(data.species).length + ' forms, ' + data.moves.length + ' moves, ' + Buffer.byteLength(next) + ' bytes.');
}
