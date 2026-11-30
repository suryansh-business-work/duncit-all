import { validate } from 'graphql';
import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { needsConfirmation } from '../../catalog/risk';
import { alsoInFor } from '../../catalog/self-service';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { instructionsFor } from '../../server/mcp.server';
import { CURATED_TOOLS } from '../../tools/curated';
import { LEADS_TO_MOVE, MOVE_CRM_LEADS, MOVE_LEADS_RULE } from '../../tools/crm/lead-move.tools';
import { toolContext, type FakeContext } from './fixtures';

/**
 * CRM › Tools › Move leads on MCP — list_crm_leads_to_move and move_crm_leads:
 * they run the console's own operations, hold a call to the form's bounds and
 * words before reaching the API, ask for the person's yes, link each lead to its
 * CRM page, and are offered wherever the console is.
 */

registerCatalogSource({ typeDefsByModule, resolvers });
const { schema } = getCatalog();

const toolNamed = (name: string) => CURATED_TOOLS.find((each) => each.name === name);
let context: FakeContext;
const run = (name: string, args: Record<string, unknown>) => {
  const tool = toolNamed(name);
  if (!tool) throw new Error(`${name} is not curated`);
  return tool.run(context, args);
};
const move = (args: Record<string, unknown>) => run('move_crm_leads', args);
const list = (args: Record<string, unknown>) => run('list_crm_leads_to_move', args);

beforeEach(() => {
  context = toolContext({ endpoint: 'crm' });
});

describe('list_crm_leads_to_move', () => {
  const page = {
    total: 1,
    page: 1,
    page_size: 25,
    rows: [{ id: 'v1', name: 'Clay Studio', city: 'Pune', area: 'Baner', lead_status: 'New', assigned_to: '', quality_score: null, created_at: null }],
  };

  it('is a CRM read on the gateway and the CRM connector that needs no yes', () => {
    expect(toolNamed('list_crm_leads_to_move')).toMatchObject({ category: 'crm', risk: 'READ', confirm: false, listedOn: [GATEWAY_ENDPOINT, 'crm'] });
  });

  it('runs the picker’s own query, which returns no phone number or email', () => {
    expect(validate(schema, LEADS_TO_MOVE)).toEqual([]);
    expect(JSON.stringify(LEADS_TO_MOVE)).not.toMatch(/"(contacts|phones|emails|mobile_number|email)"/);
  });

  it('lists a type newest first, each lead with its CRM page', async () => {
    context.execute.mockResolvedValue({ data: { crmLeadsToMove: page } });
    expect(await list({ from: 'VENUE_LEAD', search: '  ' })).toEqual({
      entity_type: 'VENUE_LEAD',
      ...page,
      rows: [{ ...page.rows[0], open_url: 'https://crm.duncit.com/venue-leads/v1/view' }],
    });
    expect(context.execute).toHaveBeenCalledWith(LEADS_TO_MOVE, {
      entity_type: 'VENUE_LEAD',
      query: { page: 1, page_size: 25, sort_by: 'created_at', sort_dir: 'desc' },
    });
  });

  it.each([
    ['OLDEST', 'created_at', 'asc'],
    ['NAME', 'name', 'asc'],
    ['SCORE_DESC', 'quality_score', 'desc'],
    ['SCORE_ASC', 'quality_score', 'asc'],
  ])('searches and sorts by %s on the server', async (sort, sort_by, sort_dir) => {
    context.execute.mockResolvedValue({ data: { crmLeadsToMove: { ...page, rows: [] } } });
    await list({ from: 'HOST_LEAD', search: ' zumba ', sort, page: 2, page_size: 100 });
    expect(context.execute.mock.calls[0][1]).toEqual({ entity_type: 'HOST_LEAD', query: { search: 'zumba', page: 2, page_size: 100, sort_by, sort_dir } });
  });

  it.each([
    ['no lead type', {}],
    ['an unknown lead type', { from: 'SHOP_LEAD' }],
    ['a page below 1', { from: 'HOST_LEAD', page: 0 }],
    ['more than 100 a page', { from: 'HOST_LEAD', page_size: 101 }],
    ['an unknown order', { from: 'HOST_LEAD', sort: 'PHONE' }],
    ['a field it does not take', { from: 'HOST_LEAD', include_contacts: true }],
  ])('refuses %s before calling the API', async (_case, args) => {
    await expect(list(args)).rejects.toMatchObject({ code: 'INVALID_ARGUMENTS' });
    expect(context.execute).not.toHaveBeenCalled();
  });

  it('passes the API’s own refusal on with its code', async () => {
    context.execute.mockResolvedValue({ data: null, errors: [{ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } }] });
    await expect(list({ from: 'HOST_LEAD' })).rejects.toMatchObject({ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } });
  });
});

describe('move_crm_leads', () => {
  const result = {
    from: 'VENUE_LEAD',
    to: 'HOST_LEAD',
    moved: 1,
    skipped: 1,
    failed: 1,
    rows: [
      { lead_id: 'l1', name: 'Clay Studio', outcome: 'MOVED', reason: '', carried_fields: ['Amenities'] },
      { lead_id: 'l2', name: 'Nomad', outcome: 'SKIPPED', reason: 'Already one of the host leads.', carried_fields: [] },
      { lead_id: 'l3', name: '', outcome: 'FAILED', reason: 'Not found among the venue leads.', carried_fields: [] },
    ],
  };

  it('is a CRM write that needs the person’s yes, on the gateway and the CRM connector', () => {
    const tool = toolNamed('move_crm_leads');
    expect(tool).toMatchObject({ category: 'crm', risk: 'WRITE', confirm: true, listedOn: [GATEWAY_ENDPOINT, 'crm'] });
    expect(tool?.description).toContain('Confirm with the user first.');
    expect(tool?.description).toContain('audience lists, campaign messages');
    expect(tool?.description).toContain('SUPER_ADMIN, CRM_MANAGER');
  });

  it('runs an operation valid against the served schema', () => {
    expect(validate(schema, MOVE_CRM_LEADS)).toEqual([]);
  });

  it('sends the request as the mutation input and links each lead it did not fail on', async () => {
    context.execute.mockResolvedValue({ data: { moveCrmLeads: result } });
    const args = { from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_ids: ['l1', 'l2', 'l3'], reason: 'They host workshops' };
    expect(await move(args)).toEqual({
      ...result,
      rows: [
        { ...result.rows[0], open_url: 'https://crm.duncit.com/host-leads/l1/view' },
        { ...result.rows[1], open_url: 'https://crm.duncit.com/host-leads/l2/view' },
        { ...result.rows[2], open_url: null },
      ],
    });
    expect(context.execute).toHaveBeenCalledWith(MOVE_CRM_LEADS, { input: args });
  });

  it('trims the ids and the reason as the form does, and sends a blank reason as none', async () => {
    context.execute.mockResolvedValue({ data: { moveCrmLeads: { ...result, rows: [] } } });
    await move({ from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_ids: [' l1 '], reason: '   ' });
    expect(context.execute.mock.calls[0][1]).toEqual({ input: { from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_ids: ['l1'] } });
  });

  it.each([
    ['the same type twice', { from: 'HOST_LEAD', to: 'HOST_LEAD', lead_ids: ['l1'] }, 'to: Pick a different lead type from the one they are now.'],
    ['no leads', { from: 'HOST_LEAD', to: 'VENUE_LEAD', lead_ids: [] }, 'lead_ids: Pick at least one lead to move.'],
    ['a blank lead id', { from: 'HOST_LEAD', to: 'VENUE_LEAD', lead_ids: ['  '] }, 'lead_ids.0: A lead id cannot be blank.'],
    ['a lead id too long to be one', { from: 'HOST_LEAD', to: 'VENUE_LEAD', lead_ids: ['x'.repeat(65)] }, 'lead_ids.0: This is not a lead id.'],
    ['more than 100 leads', { from: 'HOST_LEAD', to: 'VENUE_LEAD', lead_ids: Array.from({ length: 101 }, (_, i) => `l${i}`) }, 'lead_ids: Move at most 100 leads at a time.'],
    ['a reason over 300 characters', { from: 'HOST_LEAD', to: 'VENUE_LEAD', lead_ids: ['l1'], reason: 'r'.repeat(301) }, 'reason: Keep the reason under 300 characters.'],
  ])('refuses %s by field, in the form’s own words, before calling the API', async (_case, args, message) => {
    await expect(move(args)).rejects.toMatchObject({ code: 'INVALID_ARGUMENTS', message });
    expect(context.execute).not.toHaveBeenCalled();
  });

  it.each([
    ['an unknown lead type', { from: 'SHOP_LEAD', to: 'VENUE_LEAD', lead_ids: ['l1'] }],
    ['no target type', { from: 'HOST_LEAD', lead_ids: ['l1'] }],
    ['a field it does not take', { from: 'HOST_LEAD', to: 'VENUE_LEAD', lead_ids: ['l1'], delete_source: true }],
  ])('refuses %s before calling the API', async (_case, args) => {
    await expect(move(args)).rejects.toMatchObject({ code: 'INVALID_ARGUMENTS' });
    expect(context.execute).not.toHaveBeenCalled();
  });

  it('passes the API’s own refusal on with its code', async () => {
    context.execute.mockResolvedValue({ data: null, errors: [{ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } }] });
    await expect(move({ from: 'HOST_LEAD', to: 'VENUE_LEAD', lead_ids: ['l1'] })).rejects.toMatchObject({ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } });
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

  it('tells gateway and CRM clients to list, confirm and report, and no one else', () => {
    for (const endpoint of [GATEWAY_ENDPOINT, 'crm']) expect(instructionsFor(endpoint)).toContain(MOVE_LEADS_RULE);
    for (const endpoint of ['marketing', 'pods']) expect(instructionsFor(endpoint)).not.toContain(MOVE_LEADS_RULE);
    expect(MOVE_LEADS_RULE).toContain('list_crm_leads_to_move');
  });
});
