import { readFile, rename, writeFile } from 'node:fs/promises';
import ts from 'typescript';
import { pathToFileURL } from 'node:url';

const root = 'https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/text/';
const moveRulesUrl = 'https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/mods/champions/moves.ts';
const output = new URL('../public/data/champions-descriptions.json', import.meta.url);
const temporary = new URL('champions-descriptions.json.tmp', output);

function property(object, name) {
  return object?.properties?.find((entry) => ts.isPropertyAssignment(entry) && entry.name.text === name)?.initializer;
}

function readText(object, name) {
  const value = property(object, name);
  return value && ts.isStringLiteralLike(value) ? value.text.trim() : '';
}

export function parseMoveAccuracy(source) {
  const file = ts.createSourceFile('moves.ts', source, ts.ScriptTarget.Latest);
  const table = file.statements.filter(ts.isVariableStatement).flatMap((statement) => [...statement.declarationList.declarations])
    .find((entry) => entry.name.text === 'Moves')?.initializer;
  if (file.parseDiagnostics.length || !table || !ts.isObjectLiteralExpression(table)) throw new Error('Unexpected Champions move data');

  return Object.fromEntries(table.properties.filter(ts.isPropertyAssignment).flatMap((entry) => {
    const accuracy = property(entry.initializer, 'accuracy');
    return accuracy && ts.isNumericLiteral(accuracy) ? [[entry.name.text, Number(accuracy.text)]] : [];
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
    const description = readText(champions, 'shortDesc') || readText(champions, 'desc')
      || readText(entry.initializer, 'shortDesc') || readText(entry.initializer, 'desc');
    return description && /^[a-z0-9]+$/.test(id) ? [[id, description]] : [];
  }));
}

async function main() {
  const previous = await readFile(output, 'utf8').catch((error) => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  try {
    const kinds = [['moves', 'MovesText'], ['abilities', 'AbilitiesText']];
    const data = await Promise.all(kinds.map(async ([kind, symbol]) => {
      const response = await fetch(`${root}${kind}.ts`, { signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw new Error(`${kind}: HTTP ${response.status}`);
      return [kind, parseDescriptions(await response.text(), symbol)];
    }));
    const records = Object.fromEntries(data);
    if (Object.keys(records.moves).length < 500 || Object.keys(records.abilities).length < 250) {
      throw new Error('Too few Showdown descriptions');
    }
    const moveRules = await fetch(moveRulesUrl, { signal: AbortSignal.timeout(20_000) });
    if (!moveRules.ok) throw new Error(`Champions move data: HTTP ${moveRules.status}`);
    const accuracy = parseMoveAccuracy(await moveRules.text());
    // The December patch decouples Fire Boost from keeping the Flash Fire ability.
    records.abilities.flashfire = 'Grants immunity to Fire-type moves. Being hit by one grants Fire Boost, increasing Fire-type damage by 50% even after Mega Evolution.';
    const next = JSON.stringify({ ...records, accuracy, license: 'champions-learnsets-license.txt' }) + '\n';
    if (next !== previous) {
      await writeFile(temporary, next);
      await rename(temporary, output);
    }
    console.log(`Champions descriptions: ${Object.keys(records.moves).length} moves and ${Object.keys(records.abilities).length} abilities.`);
  } catch (error) {
    if (!previous) throw error;
    console.warn(`Kept existing Champions descriptions: ${error.message}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
