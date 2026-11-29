/**
 * Console ↔ MCP parity: every GraphQL operation a console's own source sends
 * is reachable on that console's MCP connector, or is kept out of MCP on
 * purpose with a reason (catalog.skipped). The catalog is the REAL one, built
 * from the API's typeDefs exactly as the server builds it, and the operations
 * are read from the console's source files — so a screen that starts calling a
 * new query, or a query filed under another console's category, fails here by
 * name instead of being missing for the agents (CLAUDE.md rule 84).
 */
import fs from 'node:fs';
import path from 'node:path';
import { Kind, parse, type DocumentNode } from 'graphql';
import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { CONSOLE_SHARED_FIELDS } from '../../catalog/self-service';
import { isListedOn } from '../../catalog/visibility';
import type { GraphQLTool } from '../../tools/tool.types';

registerCatalogSource({ typeDefsByModule, resolvers });
const catalog = getCatalog();

const REPO_ROOT = path.resolve(__dirname, '../../../../../..');

/** Each console checked, by its connector and where its screens live. */
const CONSOLES = [{ connector: 'marketing', source: 'portals/marketing/src' }] as const;

type RootKind = 'QUERY' | 'MUTATION';

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(full);
    return /\.tsx?$/.test(entry.name) && !/\.(test|cy)\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

const INTERPOLATION = /\$\{[^}]*\}/g;

/**
 * One document with its interpolations dropped: only the root fields matter
 * here. A fragment appended after the operation simply goes; fields spliced
 * inside a selection (`field { ${FIELDS} }`) would leave it empty, so that
 * shape is read again with a stand-in field.
 */
function parseDocument(body: string): DocumentNode {
  try {
    return parse(body.replaceAll(INTERPOLATION, ''));
  } catch {
    return parse(body.replaceAll(INTERPOLATION, '__typename'));
  }
}

/**
 * Every gql document in a file. A `gql` written as inline code in a comment
 * (a backtick or a letter right before it) is not a template, so it is skipped.
 */
function documentsIn(file: string): DocumentNode[] {
  const text = fs.readFileSync(file, 'utf8');
  return [...text.matchAll(/(?<![\w`])gql`([\s\S]*?)`/g)].map((match) => parseDocument(match[1]));
}

/** The root fields of a document's queries and mutations, as `KIND:field`. */
function rootFieldsOf(doc: DocumentNode): string[] {
  return doc.definitions.flatMap((definition) => {
    if (definition.kind !== Kind.OPERATION_DEFINITION || definition.operation === 'subscription') return [];
    const kind: RootKind = definition.operation === 'mutation' ? 'MUTATION' : 'QUERY';
    return definition.selectionSet.selections.flatMap((selection) =>
      selection.kind === Kind.FIELD && !selection.name.value.startsWith('__') ? [`${kind}:${selection.name.value}`] : []
    );
  });
}

const graphqlTools = new Map<string, GraphQLTool>(
  catalog.tools.flatMap((tool) => (tool.source === 'graphql' ? [[`${tool.kind}:${tool.field}`, tool] as const] : []))
);
const skipped = new Set<string>(catalog.skipped.map((entry) => `${entry.kind}:${entry.field}`));

describe.each(CONSOLES)('the $connector console', ({ connector, source }) => {
  const operations = [...new Set(sourceFiles(path.join(REPO_ROOT, source)).flatMap((file) => documentsIn(file).flatMap(rootFieldsOf)))].sort();

  it('was read: its screens send GraphQL operations', () => {
    expect(operations.length).toBeGreaterThan(100);
  });

  it('can do on its MCP connector everything its screens do', () => {
    const unreachable = operations.filter((operation) => {
      const tool = graphqlTools.get(operation);
      if (!tool) return !skipped.has(operation);
      return !isListedOn(tool, connector);
    });
    expect(unreachable).toEqual([]);
  });

  it('shares only operations its screens really send, so the list cannot rot', () => {
    const shared = CONSOLE_SHARED_FIELDS.find(([category]) => category === connector)?.[1] ?? new Set<string>();
    expect([...shared].filter((operation) => !operations.includes(operation))).toEqual([]);
  });
});

describe('a console-shared operation', () => {
  it('keeps its own name and category, and is listed on both connectors', () => {
    const popups = graphqlTools.get('QUERY:appPopupsTable');
    expect(popups && { category: popups.category, alsoIn: popups.alsoIn }).toEqual({ category: 'platform', alsoIn: ['marketing'] });
    expect(popups && isListedOn(popups, 'marketing')).toBe(true);
    expect(popups && isListedOn(popups, 'admin')).toBe(true);
  });

  it('is not listed on a connector whose console never sends it', () => {
    const popups = graphqlTools.get('QUERY:appPopupsTable');
    expect(popups && isListedOn(popups, 'finance')).toBe(false);
  });
});
