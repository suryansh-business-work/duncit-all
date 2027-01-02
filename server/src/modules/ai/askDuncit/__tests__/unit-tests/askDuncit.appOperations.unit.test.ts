/**
 * The list of operations a member's assistant may use is the list the member
 * apps send. An app that starts (or stops) sending one fails here until the
 * list is generated again, so the assistant cannot fall behind the app.
 *
 * Every one of them is also held to the schema Apollo serves: the document the
 * assistant runs, and the arguments the model is told it may send.
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import {
  isEnumType,
  isInputObjectType,
  isListType,
  isNonNullType,
  validate,
  type GraphQLArgument,
  type GraphQLInputField,
  type GraphQLInputType,
} from 'graphql';
import { resolvers, typeDefsByModule } from '@modules/index';
import { servedSchema } from '@microservices/mcp/__tests__/unit-tests/served-schema';
import { getCatalog, registerCatalogSource } from '@microservices/mcp/catalog/catalog';
import type { JsonSchema } from '@microservices/mcp/catalog/json-schema';
import { META_PARAMS } from '@microservices/mcp/mcp.constants';
import type { GraphQLTool } from '@microservices/mcp/tools/tool.types';
import { APP_OPERATIONS } from '../../mcp/appOperations.generated';
import * as quickQueries from '../../mcp/askDuncit.quickTools.queries';

const REPO_ROOT = path.resolve(__dirname, '../../../../../../..');
const META = new Set<string>(META_PARAMS);

registerCatalogSource({ typeDefsByModule, resolvers });
const catalog = getCatalog();
const served = servedSchema();

type Kind = 'QUERY' | 'MUTATION';
const OPERATIONS = [...APP_OPERATIONS].map((operation) => operation.split(':') as [Kind, string]);
const servedField = (kind: Kind, field: string) => (kind === 'QUERY' ? served.getQueryType() : served.getMutationType())?.getFields()[field];
const toolOf = (kind: Kind, field: string) =>
  catalog.tools.find((tool): tool is GraphQLTool => tool.source === 'graphql' && tool.kind === kind && tool.field === field);
const TOOLS = OPERATIONS.flatMap(([kind, field]) => toolOf(kind, field) ?? []);

const differs = (where: string, shown: readonly string[], taken: readonly string[]) => {
  const [a, b] = [[...shown].sort().join(), [...taken].sort().join()];
  return a === b ? [] : [`${where}: offers [${a}], the API takes [${b}]`];
};

/** One argument's own shape: unwrapped alongside its JSON schema, then compared. */
function mismatchOf(type: GraphQLInputType, shown: JsonSchema | undefined, where: string): string[] {
  if (isNonNullType(type)) return mismatchOf(type.ofType, shown, where);
  if (isListType(type)) return mismatchOf(type.ofType, shown?.items, `${where}[]`);
  if (isEnumType(type)) {
    // Support and speech each declare `enum TranscriptFormat`, and the served
    // schema merges them. Renaming either would break saved queries, so a
    // support tool offers the two formats support writes.
    const merged = type.name === 'TranscriptFormat' && where.startsWith('support_');
    const taken = merged ? ['DOCX', 'TXT'] : type.getValues().map((value) => value.name);
    return differs(where, shown?.enum ?? [], taken);
  }
  // Past the depth the catalog describes, the schema names the type only.
  if (isInputObjectType(type) && shown?.properties) return mismatches(Object.values(type.getFields()), shown, where);
  return [];
}

/** Where what the assistant is told to send differs from what the API takes. */
function mismatches(inputs: ReadonlyArray<GraphQLArgument | GraphQLInputField>, shown: JsonSchema, where: string): string[] {
  const own = (names: readonly string[]) => names.filter((name) => !META.has(name));
  const required = inputs.filter((input) => isNonNullType(input.type) && input.defaultValue === undefined);
  return [
    ...differs(where, own(Object.keys(shown.properties ?? {})), inputs.map((input) => input.name)),
    ...differs(`${where} (required)`, own(shown.required ?? []), required.map((input) => input.name)),
    ...inputs.flatMap((input) => mismatchOf(input.type, shown.properties?.[input.name], `${where}.${input.name}`)),
  ];
}

it('matches what the apps send today', () => {
  const script = path.join(REPO_ROOT, 'scripts/generate-ask-duncit-app-operations.mjs');
  expect(execFileSync(process.execPath, [script, '--check'], { cwd: REPO_ROOT, encoding: 'utf8' })).toContain('matches the apps');
}, 60_000);

it('names operations the API has', () => {
  expect(OPERATIONS.filter(([kind, field]) => !servedField(kind, field))).toEqual([]);
});

it('has a tool for every operation, or a recorded reason there is none', () => {
  const skipped = new Set(catalog.skipped.map((entry) => `${entry.kind}:${entry.field}`));
  expect(OPERATIONS.filter(([kind, field]) => !toolOf(kind, field) && !skipped.has(`${kind}:${field}`))).toEqual([]);
  expect(TOOLS.length).toBeGreaterThan(100);
});

it('runs each one with a document the served schema accepts', () => {
  expect(TOOLS.flatMap((tool) => validate(served, tool.document).map((error) => `${tool.name}: ${error.message}`))).toEqual([]);
});

it('tells the model exactly the arguments, required ones and choices the API takes', () => {
  expect(TOOLS.flatMap((tool) => mismatches(servedField(tool.kind, tool.field)?.args ?? [], tool.inputSchema, tool.name))).toEqual([]);
});

it('reads the quick tools and the live context with documents the served schema accepts', () => {
  const documents = Object.entries(quickQueries);
  expect(documents.length).toBeGreaterThan(8);
  expect(documents.flatMap(([name, document]) => validate(served, document).map((error) => `${name}: ${error.message}`))).toEqual([]);
});
