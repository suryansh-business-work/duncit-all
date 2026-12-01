import type { AuthUser } from '@context';
import { getCatalog } from '@microservices/mcp/catalog/catalog';
import { categoriesOf } from '@microservices/mcp/catalog/self-service';
import { refusalFor, REFUSAL_MESSAGES, type Viewer } from '@microservices/mcp/catalog/visibility';
import { SUPPORTED_SCOPES } from '@microservices/mcp/mcp.constants';
import { mcpSettingsService } from '@microservices/mcp/settings/settings.service';
import type { McpTool } from '@microservices/mcp/tools/tool.types';
import type { GraphLookups, ToolInfo } from '../graph/validate';
import { WORKFLOWS_CATEGORY } from '../workflow.constants';
import { getWorkflowSettings, type WorkflowSettings } from '../services/settings.service';

/**
 * Which of Duncit's tools a workflow may use, as the person it runs for. The
 * same refusals an AI client meets, and three of a workflow's own: what the
 * settings block, the MCP service's own tools, and anything that would let a
 * run change workflows, its schedule or its own safety.
 */

const NO_SELF_CHANGE = 'A run cannot change workflows, schedules or their settings.';
const BLOCKED = 'The workflow settings block this tool.';
const NOT_A_STEP = 'This tool belongs to the MCP service and is not a step.';

export function workflowRefusal(tool: McpTool, settings: Pick<WorkflowSettings, 'blocked_tools'>): string | null {
  if (tool.category === 'mcp') return NOT_A_STEP;
  if (settings.blocked_tools.includes(tool.name)) return BLOCKED;
  return categoriesOf(tool).includes(WORKFLOWS_CATEGORY) && tool.risk !== 'READ' ? NO_SELF_CHANGE : null;
}

export async function viewerFor(user: AuthUser): Promise<Viewer> {
  return { user, scopes: [...SUPPORTED_SCOPES], settings: await mcpSettingsService.get() };
}

export interface ToolBox {
  /** Every tool this person's workflows may use. */
  usable: readonly McpTool[];
  byName: ReadonlyMap<string, McpTool>;
  settings: WorkflowSettings;
}

export async function toolBoxFor(user: AuthUser): Promise<ToolBox> {
  const [viewer, settings] = await Promise.all([viewerFor(user), getWorkflowSettings()]);
  const usable = getCatalog().tools.filter((tool) => workflowRefusal(tool, settings) === null && refusalFor(tool, viewer) === null);
  return { usable, byName: new Map(usable.map((tool) => [tool.name, tool])), settings };
}

/** What validation asks about tools, answered for this person. */
export async function lookupsFor(user: AuthUser, workflowId?: string): Promise<GraphLookups> {
  const [viewer, settings] = await Promise.all([viewerFor(user), getWorkflowSettings()]);
  const { byName } = getCatalog();
  return {
    workflowId,
    tool(name): ToolInfo | null {
      const tool = byName.get(name);
      if (!tool) return null;
      const refused = refusalFor(tool, viewer);
      return { name, refusal: workflowRefusal(tool, settings) ?? (refused ? REFUSAL_MESSAGES[refused] : null), parameters: tool.inputSchema };
    },
  };
}

/** Whether a tool changes something. */
export const changesData = (tool: McpTool): boolean => tool.risk !== 'READ';
