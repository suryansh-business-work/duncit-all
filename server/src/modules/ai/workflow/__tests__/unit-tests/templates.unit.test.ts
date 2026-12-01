import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '@microservices/mcp/catalog/catalog';
import type { McpTool } from '@microservices/mcp/tools/tool.types';
import { workflowRefusal } from '../../engine/tools';
import { NODE_KINDS } from '../../graph/nodeKinds';
import { validateGraph } from '../../graph/validate';
import { kindsSheet } from '../../services/builder.service';
import { findTemplate, WORKFLOW_TEMPLATES } from '../../services/templates';

registerCatalogSource({ typeDefsByModule, resolvers });
const { byName, tools } = getCatalog();
const free = { blocked_tools: [] as string[] };
const named = (name: string) => byName.get(name) as McpTool;
const lookups = {
  tool: (name: string) => {
    const tool = byName.get(name);
    return tool ? { name, refusal: workflowRefusal(tool, free), parameters: tool.inputSchema } : null;
  },
};

describe('templates', () => {
  it.each(WORKFLOW_TEMPLATES.map((template) => [template.key, template] as const))('%s is complete and runs on tools that exist', (_key, template) => {
    expect(validateGraph(template.drawing, template.drawing.inputs, lookups)).toEqual([]);
    expect(template.drawing.nodes.every((node) => node.title)).toBe(true);
  });

  it('is found by its key', () => {
    expect(new Set(WORKFLOW_TEMPLATES.map((template) => template.key)).size).toBe(WORKFLOW_TEMPLATES.length);
    expect(findTemplate('daily_brief')?.name).toBe('Daily Duncit brief');
    expect(findTemplate('nope')).toBeUndefined();
  });
});

describe('what a run may use', () => {
  it('never changes workflows, and never reaches the MCP service itself', () => {
    const own = tools.filter((tool) => tool.category === 'workflows');
    expect(own.length).toBeGreaterThan(40);
    for (const tool of own) expect({ tool: tool.name, allowed: workflowRefusal(tool, free) === null }).toEqual({ tool: tool.name, allowed: tool.risk === 'READ' });
    expect(workflowRefusal(named('mcp_call_tool'), free)).toContain('MCP service');
  });

  it('leaves out what the settings block', () => {
    expect(workflowRefusal(named('support_tickets'), { blocked_tools: ['support_tickets'] })).toContain('block');
    expect(workflowRefusal(named('support_tickets'), free)).toBeNull();
  });

  it('keeps what only a person does out of MCP, and asks before what makes things happen', () => {
    for (const name of ['workflows_decide_workflow_approval', 'workflows_trust_workflow_step', 'workflows_update_workflow_safety']) expect(byName.has(name)).toBe(false);
    for (const name of ['workflows_run_workflow', 'workflows_revert_workflow_run', 'workflows_create_workflow_schedule', 'workflows_delete_workflow']) expect(named(name).confirm).toBe(true);
    expect(named('workflows_add_workflow_node').confirm).toBe(false);
  });
});

it('describes every kind of step to the builder', () => {
  const sheet = kindsSheet();
  for (const kind of NODE_KINDS) expect(sheet).toContain(`- ${kind.kind}: `);
});
