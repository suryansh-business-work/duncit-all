#!/usr/bin/env node
/**
 * Every field a table's search box covers must be in the search registry.
 *
 * A field `runTableQuery` searches but SEARCH_ENTITIES does not list still works,
 * by scanning the MongoDB collection: nothing breaks, it is only slow, so nobody
 * notices. This reads each call's model and searchFields with the TypeScript
 * checker and fails on a field that is neither indexed nor listed, with its
 * reason, in SEARCH_NOT_INDEXED (server/src/services/search/search.registry.ts).
 *
 * A call whose model or fields are computed cannot be read. Those are counted and
 * printed, and Tech > Search Engine lists any that turn out not to be indexed.
 */
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVER = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'server');
const ts = createRequire(join(SERVER, 'package.json'))('typescript');
const REGISTRY = 'src/services/search/search.registry.ts';

const configFile = ts.readConfigFile(join(SERVER, 'tsconfig.json'), ts.sys.readFile);
const { fileNames, options } = ts.parseJsonConfigFileContent(configFile.config, ts.sys, SERVER);
const program = ts.createProgram(fileNames, { ...options, noEmit: true });
const checker = program.getTypeChecker();

/** The expression a name stands for, followed through imports and constants. */
function resolved(node, depth = 0) {
  let at = node;
  while (at && (ts.isAsExpression(at) || ts.isParenthesizedExpression(at) || ts.isSatisfiesExpression(at))) at = at.expression;
  if (!at || depth > 12 || !(ts.isIdentifier(at) || ts.isPropertyAccessExpression(at))) return at;
  let symbol = checker.getSymbolAtLocation(ts.isIdentifier(at) ? at : at.name);
  if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
  const declared = symbol?.valueDeclaration;
  return declared?.initializer ? resolved(declared.initializer, depth + 1) : at;
}

/** The strings of an array written out in code, or null when any part is computed. */
function strings(node) {
  const at = resolved(node);
  if (!at) return null;
  if (ts.isStringLiteralLike(at)) return [at.text];
  if (!ts.isArrayLiteralExpression(at)) return null;
  const parts = at.elements.map((element) => strings(ts.isSpreadElement(element) ? element.expression : element));
  return parts.includes(null) ? null : parts.flat();
}

function property(object, name) {
  for (const entry of [...object.properties].reverse()) {
    if (ts.isSpreadAssignment(entry)) {
      const inner = resolved(entry.expression);
      const found = inner && ts.isObjectLiteralExpression(inner) ? property(inner, name) : null;
      if (found) return found;
    } else if (entry.name?.text === name) return ts.isShorthandPropertyAssignment(entry) ? entry.name : entry.initializer;
  }
  return null;
}

function modelName(node) {
  const at = resolved(node);
  if (at && ts.isBinaryExpression(at)) return modelName(at.right);
  const first = at && ts.isCallExpression(at) ? at.arguments[0] : null;
  return first && ts.isStringLiteralLike(first) ? first.text : null;
}

function readRegistry() {
  const source = program.getSourceFile(join(SERVER, REGISTRY).replaceAll('\\', '/'));
  const objects = new Map();
  source.forEachChild((node) => {
    if (!ts.isVariableStatement(node)) return;
    for (const declared of node.declarationList.declarations) objects.set(declared.name.text, declared.initializer);
  });
  const entities = new Map(
    objects.get('SEARCH_ENTITIES').properties.map((entry) => [entry.name.text, new Set(strings(property(entry.initializer, 'fields')))])
  );
  return { entities, excluded: new Set(objects.get('SEARCH_NOT_INDEXED').properties.map((entry) => entry.name.text)) };
}

const { entities, excluded } = readRegistry();
const missing = [];
const unreadable = [];
let checked = 0;

function visit(node, file) {
  if (ts.isCallExpression(node) && node.expression.getText() === 'runTableQuery') {
    const at = `${file.fileName.split('/server/')[1]}:${file.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
    const model = modelName(node.arguments[0]);
    const config = resolved(node.arguments[3]);
    const fields = config && ts.isObjectLiteralExpression(config) ? strings(property(config, 'searchFields')) : null;
    if (!model || !fields) unreadable.push(at);
    else {
      checked += 1;
      for (const field of fields) {
        if (!entities.get(model)?.has(field) && !excluded.has(model) && !excluded.has(`${model}.${field}`)) missing.push(`${model}.${field}  (${at})`);
      }
    }
  }
  ts.forEachChild(node, (child) => visit(child, file));
}

for (const file of program.getSourceFiles()) if (!file.isDeclarationFile && file.fileName.includes('/server/src/')) visit(file, file);

if (checked === 0) {
  console.error('verify-search-registry: read no table search at all; the scan itself is broken.');
  process.exit(1);
}
if (missing.length > 0) {
  console.error(`verify-search-registry: ${missing.length} searched field(s) are neither indexed nor excluded:\n  ${missing.join('\n  ')}`);
  console.error(`\nAdd each to SEARCH_ENTITIES in server/${REGISTRY}, or to SEARCH_NOT_INDEXED with the reason.`);
  process.exit(1);
}
console.log(`verify-search-registry: ${checked} table searches covered (${unreadable.length} built at run time: ${unreadable.join(', ')})`);
