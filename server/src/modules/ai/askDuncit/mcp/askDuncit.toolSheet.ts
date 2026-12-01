import type { JsonSchema } from '@microservices/mcp/catalog/json-schema';
import { META_PARAMS } from '@microservices/mcp/mcp.constants';
import { summaryOf } from '@microservices/mcp/tools/meta/shared';
import type { McpTool } from '@microservices/mcp/tools/tool.types';

/**
 * A tool in a few lines: what it does and its parameters, short enough to give
 * the model several at once. Saves the describe_tool round most answers used to
 * spend (and, past the round limit, ran out of).
 */

const MAX_PARAMS = 24;
const DESCRIPTION_CHARS = 90;

const META: readonly string[] = META_PARAMS;

function typeName(schema: JsonSchema): string {
  if (schema.enum?.length) return schema.enum.slice(0, 12).join('|');
  if (schema.type === 'array') return `${schema.items ? typeName(schema.items) : 'value'}[]`;
  return String(schema.type ?? 'value');
}

/** `name*: string — what it is` per parameter; an input object's own fields, one level in. */
function paramLines(schema: JsonSchema, prefix = '', depth = 0): string[] {
  const required = new Set(schema.required ?? []);
  return Object.entries(schema.properties ?? {})
    .filter(([key]) => depth > 0 || !META.includes(key))
    .flatMap(([key, value]) => {
      const name = `${prefix}${key}${required.has(key) ? '*' : ''}`;
      if (value.type === 'object' && value.properties && depth < 1) return paramLines(value, `${prefix}${key}.`, depth + 1);
      const about = value.description ? ` — ${value.description.slice(0, DESCRIPTION_CHARS)}` : '';
      return [`${name}: ${typeName(value)}${about}`];
    });
}

export function compactParameters(tool: McpTool): string {
  const lines = paramLines(tool.inputSchema);
  if (!lines.length) return 'no parameters';
  const shown = lines.slice(0, MAX_PARAMS).join('; ');
  return lines.length > MAX_PARAMS ? `${shown}; … (describe_tool shows all ${lines.length})` : shown;
}

/** One line for the model: name, what it does, how it is approved, its parameters. */
export function toolSheet(tool: McpTool, needsApproval: boolean): string {
  const approval = needsApproval ? ', needs their approval' : '';
  const effect = tool.risk === 'READ' ? 'reads' : `changes data${approval}`;
  // The catalog's description ends with how the tool runs, which the model does not need to pick it.
  const [summary] = summaryOf(tool.description).split(' Runs the Duncit GraphQL');
  return `- ${tool.name} (${effect}): ${summary} | ${compactParameters(tool)}`;
}
