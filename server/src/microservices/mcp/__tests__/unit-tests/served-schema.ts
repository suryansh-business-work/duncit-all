import { buildASTSchema, concatAST, Kind, parse, type DefinitionNode, type GraphQLSchema } from 'graphql';
import { typeDefs } from '@modules/index';

/**
 * The schema Apollo serves: every module's SDL, with two definitions of the
 * same type merged into one (their fields together, the first of a repeated
 * field kept), the way Apollo's own type-def merge reads them. Curated MCP
 * tools run their documents through Apollo, so this is the schema they are
 * checked against — not the MCP catalogue's, where the last definition wins.
 */

type Named = { name: { value: string } };
const MERGED_LISTS = ['fields', 'values', 'types', 'interfaces'] as const;
const MERGED_KINDS = new Set<string>([Kind.OBJECT_TYPE_DEFINITION, Kind.INPUT_OBJECT_TYPE_DEFINITION, Kind.INTERFACE_TYPE_DEFINITION, Kind.ENUM_TYPE_DEFINITION, Kind.UNION_TYPE_DEFINITION]);

function union(left: readonly Named[] = [], right: readonly Named[] = []): Named[] {
  const seen = new Set(left.map((entry) => entry.name.value));
  return [...left, ...right.filter((entry) => !seen.has(entry.name.value))];
}

function mergeTwo(first: DefinitionNode, second: DefinitionNode): DefinitionNode {
  const merged: Record<string, unknown> = { ...first };
  const a = first as unknown as Record<string, readonly Named[] | undefined>;
  const b = second as unknown as Record<string, readonly Named[] | undefined>;
  for (const key of MERGED_LISTS) if (a[key] || b[key]) merged[key] = union(a[key], b[key]);
  return merged as unknown as DefinitionNode;
}

export function servedSchema(): GraphQLSchema {
  const byName = new Map<string, DefinitionNode>();
  const rest: DefinitionNode[] = [];
  const documents = typeDefs.map((sdl) => (typeof sdl === 'string' ? parse(sdl) : sdl));
  for (const definition of concatAST(documents).definitions) {
    const name = 'name' in definition && definition.name ? `${definition.kind}:${definition.name.value}` : '';
    if (!name || !MERGED_KINDS.has(definition.kind)) {
      rest.push(definition);
      continue;
    }
    const earlier = byName.get(name);
    byName.set(name, earlier ? mergeTwo(earlier, definition) : definition);
  }
  return buildASTSchema({ kind: Kind.DOCUMENT, definitions: [...byName.values(), ...rest] }, { assumeValidSDL: true });
}
