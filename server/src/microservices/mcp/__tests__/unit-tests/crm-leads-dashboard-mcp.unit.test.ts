import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { needsConfirmation } from '../../catalog/risk';
import type { JsonSchema } from '../../catalog/json-schema';
import { checkArguments } from '../../execute/schema-check';
import { GATEWAY_ENDPOINT, META_PARAMS } from '../../mcp.constants';
import { LEADS_DASHBOARD_RULE } from '../../server/leads-dashboard-rules';
import { instructionsFor } from '../../server/mcp.server';
import type { GraphQLTool } from '../../tools/tool.types';

/**
 * CRM › Leads › Leads Dashboard on MCP: the tool comes from the console's own
 * GraphQL, sits in the CRM category, describes every argument, reads without a
 * yes, and CRM clients are told how to read its figures.
 */

registerCatalogSource({ typeDefsByModule, resolvers });
const tools = getCatalog().tools.filter((each): each is GraphQLTool => each.source === 'graphql' && each.module === 'leadDashboardTypeDefs');

function undescribed(schema: JsonSchema, path = ''): string[] {
  return Object.entries(schema.properties ?? {}).flatMap(([name, property]) => {
    if ((META_PARAMS as readonly string[]).includes(name)) return [];
    const here = `${path}${name}`;
    const inner = undescribed(property, `${here}.`);
    return property.description ? inner : [here, ...inner];
  });
}

describe('the leads dashboard tool', () => {
  it('is the module’s one tool, in the CRM category', () => {
    expect(tools.map((each) => each.name)).toEqual(['crm_crm_leads_dashboard']);
    expect(tools[0].category).toBe('crm');
  });

  it('leaves no argument undescribed and names the priorities the server accepts', () => {
    expect(undescribed(tools[0].inputSchema)).toEqual([]);
    expect(tools[0].inputSchema.properties?.input?.properties?.priority?.description).toContain('Low, Medium, High');
  });

  it('reads without asking for a yes', () => {
    expect(needsConfirmation('QUERY', 'crmLeadsDashboard')).toBe(false);
  });

  it('takes every filter the portal page offers and refuses a lead type that is not one', () => {
    const problems = (input: Record<string, unknown>) =>
      checkArguments(tools[0].inputSchema, { input, mcp_reason: 'a test' }, true).map(({ path }) => path);
    expect(
      problems({ entity_type: 'HOST_LEAD', from: '2026-12-01', to: '2026-12-05', assigned_user_id: 'u1', lead_source: 'Instagram', city: 'Lucknow', priority: 'High' })
    ).toEqual([]);
    expect(problems({ entity_type: 'USER_LEAD' })).toEqual(['input.entity_type']);
  });
});

describe('what CRM clients are told', () => {
  it('tells gateway and CRM clients, and no one else', () => {
    for (const endpoint of [GATEWAY_ENDPOINT, 'crm']) expect(instructionsFor(endpoint)).toContain(LEADS_DASHBOARD_RULE);
    for (const endpoint of ['marketing', 'pods']) expect(instructionsFor(endpoint)).not.toContain(LEADS_DASHBOARD_RULE);
  });

  it('names only the tool that exists', () => {
    const names = new Set(tools.map((each) => each.name));
    for (const word of LEADS_DASHBOARD_RULE.match(/\bcrm_[a-z_]+\b/g) ?? []) expect(names.has(word)).toBe(true);
  });
});
