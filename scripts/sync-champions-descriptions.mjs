import { readFile, rename, writeFile } from 'node:fs/promises';
import ts from 'typescript';
import { pathToFileURL } from 'node:url';

const root = 'https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/text/';
const moveRulesUrl = 'https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/mods/champions/moves.ts';
const baseMoveRulesUrl = 'https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/moves.ts';
const output = new URL('../public/data/champions-descriptions.json', import.meta.url);
const temporary = new URL('champions-descriptions.json.tmp', output);

function property(object, name) {
  return object?.properties?.find((entry) => ts.isPropertyAssignment(entry) && entry.name.text === name)?.initializer;
}

function readText(object, name) {
  const value = property(object, name);
  return value && ts.isStringLiteralLike(value) ? value.text.trim() : '';
}

export function parseMoveRules(source) {
  const file = ts.createSourceFile('moves.ts', source, ts.ScriptTarget.Latest);
  const table = file.statements.filter(ts.isVariableStatement).flatMap((statement) => [...statement.declarationList.declarations])
    .find((entry) => entry.name.text === 'Moves')?.initializer;
  if (file.parseDiagnostics.length || !table || !ts.isObjectLiteralExpression(table)) throw new Error('Unexpected Champions move data');

  return Object.fromEntries(table.properties.filter(ts.isPropertyAssignment).map((entry) => {
    const rule = {};
    for (const key of ['basePower', 'accuracy']) {
      const value = property(entry.initializer, key);
      if (value && ts.isNumericLiteral(value)) rule[key] = Number(value.text);
      if (key === 'accuracy' && value?.kind === ts.SyntaxKind.TrueKeyword) rule.accuracy = true;
    }
    return [entry.name.text, { ...rule, inherit: property(entry.initializer, 'inherit')?.kind === ts.SyntaxKind.TrueKeyword }];
  }));
}

export function buildMoveStats(base, champions) {
  const ids = new Set([...Object.keys(base), ...Object.keys(champions)]);
  return Object.fromEntries([...ids].sort().flatMap((id) => {
    const overlay = champions[id];
    const { basePower, accuracy } = { ...((!overlay || overlay.inherit) && base[id]), ...overlay };
    return basePower !== undefined && accuracy !== undefined ? [[id, [basePower, accuracy]]] : [];
  }));
}

export function parseDescriptions(source, declarationName) {
  const file = ts.createSourceFile('text.ts', source, ts.ScriptTarget.Latest);
  const declaration = file.statements.filter(ts.isVariableStatement).flatMap((statement) => [...statement.declarationList.declarations])
    .find((entry) => entry.name.text === declarationName);
  if (file.parseDiagnostics.length || !declaration?.initializer || !ts.isObjectLiteralExpression(declaration.initializer)) {
    throw new Error(`Unexpected Showdown text table: ${declarationName}`);
  }

  return Object.fromEntries(declaration.initializer.properties.filter(ts.isPropertyAssignment).flatMap((entry) => {
    const id = entry.name.text ?? '';
    const champions = property(entry.initializer, 'champions');
    const description = readText(champions, 'desc') || readText(champions, 'shortDesc')
      || readText(entry.initializer, 'desc') || readText(entry.initializer, 'shortDesc');
    return description && /^[a-z0-9]+$/.test(id) ? [[id, description]] : [];
  }));
}

async function main() {
  const previous = await readFile(output, 'utf8').catch((error) => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  try {
    const kinds = [['moves', 'MovesText', 500], ['abilities', 'AbilitiesText', 250], ['items', 'ItemsText', 200]];
    const data = await Promise.all(kinds.map(async ([kind, symbol, minimum]) => {
      const response = await fetch(`${root}${kind}.ts`, { signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw new Error(`${kind}: HTTP ${response.status}`);
      const entries = parseDescriptions(await response.text(), symbol);
      if (Object.keys(entries).length < minimum) throw new Error(`Too few Showdown ${kind} descriptions`);
      return [kind, entries];
    }));
    const records = Object.fromEntries(data);
    const [base, champions] = await Promise.all([baseMoveRulesUrl, moveRulesUrl].map(async (url) => {
      const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw new Error(`Move data: HTTP ${response.status} (${url})`);
      return parseMoveRules(await response.text());
    }));
    const moveStats = buildMoveStats(base, champions);
    if (Object.keys(moveStats).length < 500) throw new Error('Too few move stat records');
    // The December patch decouples Fire Boost from keeping the Flash Fire ability.
    records.abilities.flashfire = 'Grants immunity to Fire-type moves. Being hit by one grants Fire Boost, increasing Fire-type damage by 50% even after Mega Evolution.';
    const next = JSON.stringify({ ...records, moveStats, license: 'champions-learnsets-license.txt' }) + '\n';
    if (next !== previous) {
      await writeFile(temporary, next);
      await rename(temporary, output);
    }
    console.log(`Champions descriptions: ${kinds.map(([kind]) => `${Object.keys(records[kind]).length} ${kind}`).join(', ')}.`);
  } catch (error) {
    if (!previous) throw error;
    console.warn(`Kept existing Champions descriptions: ${error.message}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
