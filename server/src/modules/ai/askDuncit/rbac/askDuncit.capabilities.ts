import type { AuthUser } from '@context';
import { APP_PERSON_ONLY } from '@microservices/mcp/catalog/connector-shared';
import { categoriesOf, MEMBER_SELF_SERVICE_FIELDS } from '@microservices/mcp/catalog/self-service';
import { refusalFor, reachableCategories } from '@microservices/mcp/catalog/visibility';
import { SCOPE_READ, SCOPE_WRITE } from '@microservices/mcp/mcp.constants';
import type { McpSettingsValue } from '@microservices/mcp/settings/settings.types';
import type { McpCatalog, McpTool } from '@microservices/mcp/tools/tool.types';
import { ENGINE_EXCLUDED_CATEGORIES, ENGINE_EXCLUDED_FIELD } from '../askDuncit.constants';
import { APP_OPERATIONS } from '../mcp/appOperations.generated';
import type { AskDuncitRolePolicy, AskDuncitSettingsValue } from '../settings/askDuncitSettings.types';

/**
 * What the assistant may do for this person in this role — computed on the
 * server for every turn and re-checked for every single tool call. The model
 * only ever sees (and can only ever name) tools in this set; a name outside it
 * is refused and reported as an unauthorized tool attempt.
 *
 * Layers, all of which must agree:
 *   1. never the assistant's own API, MCP meta tools or Duncit Lite;
 *   2. the MCP refusal rules — the tool's console must be one the account can
 *      open, the MCP kill switches, writes enabled;
 *   3. the role policy with the person's own overrides — categories/tools
 *      allowed, blocked tools, read-only, and (for everyone but staff) only the
 *      operations the member apps themselves send;
 * and then, when it runs, the resolver's own RBAC and entity checks.
 */

export interface Capabilities {
  tools: readonly McpTool[];
  byName: ReadonlyMap<string, McpTool>;
  canWrite: boolean;
  scopes: readonly string[];
  /** Whether this tool must wait for the person's explicit yes before it runs. */
  requiresApproval(tool: McpTool): boolean;
}

export interface CapabilityInput {
  user: AuthUser;
  policy: AskDuncitRolePolicy;
  settings: AskDuncitSettingsValue;
  mcpSettings: McpSettingsValue;
  catalog: McpCatalog;
}

/** Tools no policy can open to the assistant. */
export function isEngineExcluded(tool: McpTool): boolean {
  if (tool.source === 'curated') return true;
  if (ENGINE_EXCLUDED_CATEGORIES.has(tool.category)) return true;
  return ENGINE_EXCLUDED_FIELD.test(tool.field);
}

const operationOf = (tool: McpTool): string => (tool.source === 'graphql' ? `${tool.kind}:${tool.field}` : '');

/** An operation one of the member apps sends (mcp/appOperations.generated.ts), or a member's own read. */
export function isAppOperation(tool: McpTool): boolean {
  if (tool.source !== 'graphql') return false;
  return APP_OPERATIONS.has(operationOf(tool)) || (tool.kind === 'QUERY' && MEMBER_SELF_SERVICE_FIELDS.has(tool.field));
}

/** What the app keeps for the person's own hands: paying, codes, identity documents, leaving Duncit. */
export const isPersonOnly = (tool: McpTool): boolean => APP_PERSON_ONLY.has(operationOf(tool));

/** Why the policy keeps a tool from a role, or null when it does not. */
export type PolicyRefusal = 'BLOCKED' | 'WRITES_OFF' | 'PERSON_ONLY' | 'NOT_IN_APP' | 'AREA_OFF';

export function policyRefusal(tool: McpTool, policy: AskDuncitRolePolicy, canWrite: boolean): PolicyRefusal | null {
  if (policy.blocked_tools.includes(tool.name)) return 'BLOCKED';
  if (tool.risk !== 'READ' && !canWrite) return 'WRITES_OFF';
  if (policy.allowed_tools.includes(tool.name)) return null;
  if (policy.app_tools_only && isPersonOnly(tool)) return 'PERSON_ONLY';
  if (policy.app_tools_only && !isAppOperation(tool)) return 'NOT_IN_APP';
  const inArea = policy.allowed_categories.includes('*') || categoriesOf(tool).some((category) => policy.allowed_categories.includes(category));
  return inArea ? null : 'AREA_OFF';
}

/** The role policy alone (layer 3). */
export const policyAllows = (tool: McpTool, policy: AskDuncitRolePolicy, canWrite: boolean): boolean =>
  policyRefusal(tool, policy, canWrite) === null;

/**
 * Destructive and confirm-gated tools always wait for a yes, as do tools that
 * reach outside Duncit. Other writes wait when the role says so.
 */
export function approvalRequired(tool: McpTool, policy: AskDuncitRolePolicy): boolean {
  if (tool.risk === 'READ') return false;
  if (tool.confirm || tool.risk === 'DESTRUCTIVE' || tool.outward) return true;
  return policy.approve_all_writes || policy.approval_tools.includes(tool.name);
}

export function resolveCapabilities(input: CapabilityInput): Capabilities {
  const { user, policy, settings, mcpSettings, catalog } = input;
  const canWrite = settings.features.write_actions && policy.allow_write && mcpSettings.write_tools_enabled;
  const scopes = canWrite ? [SCOPE_READ, SCOPE_WRITE] : [SCOPE_READ];
  const viewer = { user, scopes, settings: mcpSettings };
  const reachable = reachableCategories(user);
  const tools = catalog.tools.filter(
    (tool) =>
      !isEngineExcluded(tool) && refusalFor(tool, viewer, reachable) === null && policyAllows(tool, policy, canWrite)
  );
  return {
    tools,
    byName: new Map(tools.map((tool) => [tool.name, tool])),
    canWrite,
    scopes,
    requiresApproval: (tool) => approvalRequired(tool, policy),
  };
}
