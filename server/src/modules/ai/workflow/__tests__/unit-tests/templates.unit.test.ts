import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '@microservices/mcp/catalog/catalog';
import type { McpTool } from '@microservices/mcp/tools/tool.types';
import { isRisky } from '../../engine/approvalRules';
import { workflowRefusal } from '../../engine/tools';
import { actionArgs, actionTool } from '../../graph/actions';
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

describe('social steps', () => {
  const filledIn: [string, Record<string, unknown>][] = [
    ...['TEXT', 'IMAGE', 'VIDEO', 'DOCUMENT', 'POLL'].map((content): [string, Record<string, unknown>] => ['whatsapp_send', { account_id: 'a', to: '1@g.us', content, text: 'Hi', url: 'https://x/y', choices: ['A', 'B'], reply_to: 'm1' }]),
    ['whatsapp_send', { account_id: 'a', to: '1@g.us', content: 'TEXT', text: 'Hi' }],
    ['social_post', { account_ids: ['a'], post_type: 'REEL', text: 'Hi', url: 'https://x/y', media_type: 'VIDEO', publish: 'SCHEDULE', scheduled_at: '2027-01-01', first_comment: 'x' }],
    ['social_reply', { reply_on: 'COMMENT', target_id: 'c', text: 'Hi' }],
    ['social_reply', { reply_on: 'DIRECT_MESSAGE', target_id: 'c', text: 'Hi' }],
    ['boost_create', { account_id: 'a', media_id: 'm', goal: 'TRAFFIC', link_url: 'https://x', budget: 500, budget_limit: 500, days: 5, cities: [{ key: '1', name: 'Noida', region: 'UP' }], age_min: 18, age_max: 40 }],
    ['boost_switch', { action: 'START', boost_id: 'b' }],
    ['boost_switch', { action: 'PAUSE', boost_id: 'b' }],
  ];

  it.each(filledIn)('%s %j gives a real tool what it needs and nothing it does not take', (kind, config) => {
    const tool = actionTool(kind, config);
    const drawing = { nodes: [{ id: 'start', kind: 'start', title: '', notes: '', config: {}, x: 0, y: 0 }, { id: 'do', kind: 'tool', title: '', notes: '', config: { tool, args: actionArgs(kind, config, 'wf-1234', 'w1') }, x: 0, y: 0 }], edges: [{ id: 'e', source: 'start', source_handle: 'next', target: 'do' }] };
    expect(validateGraph(drawing, [], lookups)).toEqual([]);
    const taken = named(tool).inputSchema.properties?.input?.properties;
    const given = (actionArgs(kind, config, 'wf-1234', 'w1').input ?? {}) as object;
    expect(Object.keys(given).filter((key) => !taken?.[key])).toEqual([]);
  });

  it('starting a boost and sending to people always count as risky', () => {
    for (const name of ['marketing_start_social_boost', 'openwa_message_send_text', 'openwa_message_reply', 'marketing_send_social_message']) expect(isRisky(named(name))).toBe(true);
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
