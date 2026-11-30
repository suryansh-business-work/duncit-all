import { validate } from 'graphql';
import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { needsConfirmation } from '../../catalog/risk';
import { alsoInFor } from '../../catalog/self-service';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { instructionsFor } from '../../server/mcp.server';
import { CURATED_TOOLS } from '../../tools/curated';
import { MOVE_CRM_LEADS, MOVE_LEADS_RULE } from '../../tools/crm/lead-move.tools';
import { toolContext, type FakeContext } from './fixtures';

/**
 * move_crm_leads — CRM › Tools › Move leads as one MCP tool: it runs the
 * console's own mutation, asks for the person's yes, refuses a bad request
 * before reaching the API, and is offered wherever the console is.
 */

registerCatalogSource({ typeDefsByModule, resolvers });
const { schema } = getCatalog();

const tool = CURATED_TOOLS.find((each) => each.name === 'move_crm_leads');
let context: FakeContext;
const run = (args: Record<string, unknown>) => {
  if (!tool) throw new Error('move_crm_leads is not curated');
  return tool.run(context, args);
};

beforeEach(() => {
  context = toolContext({ endpoint: 'crm' });
});

describe('move_crm_leads', () => {
  it('is a CRM write that needs the person’s yes, on the gateway and the CRM connector', () => {
    expect(tool).toMatchObject({ category: 'crm', risk: 'WRITE', confirm: true, listedOn: [GATEWAY_ENDPOINT, 'crm'] });
    expect(tool?.description).toContain('Confirm with the user first.');
  });

  it('runs an operation valid against the served schema', () => {
    expect(validate(schema, MOVE_CRM_LEADS)).toEqual([]);
  });

  it('sends the request as the mutation input, unchanged', async () => {
    const result = { from: 'VENUE_LEAD', to: 'HOST_LEAD', moved: 1, skipped: 0, failed: 0, rows: [] };
    context.execute.mockResolvedValue({ data: { moveCrmLeads: result } });
    const args = { from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_ids: ['l1', 'l2'], reason: 'They host workshops' };
    expect(await run(args)).toEqual(result);
    expect(context.execute).toHaveBeenCalledWith(MOVE_CRM_LEADS, { input: args });
  });

  it.each([
    ['the same type twice', { from: 'HOST_LEAD', to: 'HOST_LEAD', lead_ids: ['l1'] }],
    ['no leads', { from: 'HOST_LEAD', to: 'VENUE_LEAD', lead_ids: [] }],
    ['more than 100 leads', { from: 'HOST_LEAD', to: 'VENUE_LEAD', lead_ids: Array.from({ length: 101 }, (_, i) => `l${i}`) }],
    ['an unknown lead type', { from: 'SHOP_LEAD', to: 'VENUE_LEAD', lead_ids: ['l1'] }],
    ['a reason over 300 characters', { from: 'HOST_LEAD', to: 'VENUE_LEAD', lead_ids: ['l1'], reason: 'r'.repeat(301) }],
    ['a field it does not take', { from: 'HOST_LEAD', to: 'VENUE_LEAD', lead_ids: ['l1'], delete_source: true }],
  ])('refuses %s before calling the API', async (_case, args) => {
    await expect(run(args)).rejects.toMatchObject({ code: 'INVALID_ARGUMENTS' });
    expect(context.execute).not.toHaveBeenCalled();
  });

  it('passes the API’s own refusal on with its code', async () => {
    context.execute.mockResolvedValue({ data: null, errors: [{ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } }] });
    await expect(run({ from: 'HOST_LEAD', to: 'VENUE_LEAD', lead_ids: ['l1'] })).rejects.toMatchObject({ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } });
  });
});

describe('the Move leads API on MCP', () => {
  it('makes the derived moveCrmLeads tool ask for a yes too', () => {
    expect(needsConfirmation('MUTATION', 'moveCrmLeads')).toBe(true);
    expect(needsConfirmation('QUERY', 'crmLeadsToMove')).toBe(false);
  });

  it('offers the picker and the move on the CRM connector only: Marketing no longer hosts the tool', () => {
    expect(alsoInFor('crmLeadsToMove', 'QUERY', 'crm')).toBeUndefined();
    expect(alsoInFor('moveCrmLeads', 'MUTATION', 'crm')).toBeUndefined();
  });

  it('tells gateway and CRM clients to confirm before moving, and no one else', () => {
    for (const endpoint of [GATEWAY_ENDPOINT, 'crm']) expect(instructionsFor(endpoint)).toContain(MOVE_LEADS_RULE);
    for (const endpoint of ['marketing', 'pods']) expect(instructionsFor(endpoint)).not.toContain(MOVE_LEADS_RULE);
  });
});
