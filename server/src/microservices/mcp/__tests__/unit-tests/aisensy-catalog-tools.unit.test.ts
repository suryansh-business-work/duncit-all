/**
 * aisensy_* template and campaign tools: AiSensy's catalogue as the portal
 * reads it, the one delete AiSensy supports (a template, confirmed first), and
 * the one it does not (a campaign), which answers so and changes nothing.
 */
import { Kind, validate, type DocumentNode, type OperationDefinitionNode } from 'graphql';
import { getVariableValues } from 'graphql/execution/values';
import { needsConfirmation } from '../../catalog/risk';
import { ToolInputError } from '../../execute/validate';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { CURATED_TOOLS } from '../../tools/curated';
import {
  AISENSY_CATALOG_TOOLS,
  capabilitiesTool,
  deleteCampaignTool,
  deleteTemplateTool,
  getCampaignAnalyticsTool,
  getCampaignDetailsTool,
  getTemplateByIdTool,
  getTemplateByNameTool,
  listAllTemplatesTool,
} from '../../tools/aisensy/aisensy.catalog.tools';
import { toolContext, type FakeContext } from './fixtures';
import { servedSchema } from './served-schema';

// The schema Apollo serves, which is what these tools run against.
const schema = servedSchema();

let context: FakeContext;
beforeEach(() => {
  context = toolContext({ endpoint: 'communications' });
});

const respond = (field: string, value: unknown) => context.execute.mockResolvedValue({ data: { [field]: value } });
const lastCall = () => context.execute.mock.calls.at(-1) as [DocumentNode, Record<string, unknown>];

function expectServedCall([document, variables]: [DocumentNode, Record<string, unknown>], kind: 'query' | 'mutation') {
  expect(validate(schema, document)).toEqual([]);
  const operation = document.definitions.find((definition): definition is OperationDefinitionNode => definition.kind === Kind.OPERATION_DEFINITION);
  expect(getVariableValues(schema, operation?.variableDefinitions ?? [], variables).errors ?? []).toEqual([]);
  expect(operation?.operation).toBe(kind);
}

const template = (name: string, status: string, language = 'en') => ({ id: `${name}-${language}`, name, status, language });

const CAPABILITIES = [
  { operation: 'TEMPLATE_DELETE', supported: true, reason: '' },
  { operation: 'CAMPAIGN_DELETE', supported: false, reason: 'AiSensy offers no API to delete or stop an API campaign; do it in the AiSensy dashboard' },
];

describe('the catalogue tools', () => {
  it('are on the gateway and Communications, and only the template delete is destructive and confirmed', () => {
    for (const tool of AISENSY_CATALOG_TOOLS) {
      expect(tool).toMatchObject({ category: 'communications', listedOn: [GATEWAY_ENDPOINT, 'communications'] });
      expect(CURATED_TOOLS).toContain(tool);
    }
    expect(deleteTemplateTool).toMatchObject({ risk: 'DESTRUCTIVE', confirm: true, outward: true });
    expect(needsConfirmation('MUTATION', 'deleteAisensyTemplate')).toBe(true);
    for (const tool of AISENSY_CATALOG_TOOLS.filter((entry) => entry !== deleteTemplateTool)) expect(tool).toMatchObject({ risk: 'READ', confirm: false });
  });

  it('ask the served API only valid questions with variables it accepts', async () => {
    respond('aisensyTemplateList', { templates: [], truncated: false, fetched_at: '', error: '' });
    await listAllTemplatesTool.run(context, {});
    respond('aisensyTemplatesByName', []);
    await getTemplateByNameTool.run(context, { name: 'welcome' });
    respond('aisensyTemplateById', null);
    await getTemplateByIdTool.run(context, { id: 't1' });
    respond('aisensyCampaignDetail', {});
    await getCampaignDetailsTool.run(context, { name: 'welcome' });
    respond('aisensyCampaignAnalytics', {});
    await getCampaignAnalyticsTool.run(context, { name: 'welcome', from: '2026-12-01T00:00:00Z' });
    respond('aisensyCapabilities', CAPABILITIES);
    await capabilitiesTool.run(context, {});
    await deleteCampaignTool.run(context, { name: 'welcome' });
    for (const call of context.execute.mock.calls as [DocumentNode, Record<string, unknown>][]) expectServedCall(call, 'query');
    respond('deleteAisensyTemplate', true);
    await deleteTemplateTool.run(context, { template_id: 't1' });
    expectServedCall(lastCall(), 'mutation');
  });
});

describe('aisensy_list_all_templates', () => {
  const LIST = {
    templates: [template('welcome_tpl', 'APPROVED'), template('welcome_tpl', 'REJECTED', 'hi'), template('Promo_Diwali', 'approved'), template('otp', 'PENDING')],
    truncated: true,
    fetched_at: '2026-12-05T10:00:00.000Z',
    error: '',
  };

  it('returns every template with how complete and how fresh the list is', async () => {
    respond('aisensyTemplateList', LIST);
    await expect(listAllTemplatesTool.run(context, {})).resolves.toEqual({
      total: 4,
      all_templates: 4,
      truncated: true,
      fetched_at: '2026-12-05T10:00:00.000Z',
      error: '',
      templates: LIST.templates,
    });
    expect(lastCall()[1]).toEqual({ fresh: false });
  });

  it('narrows by status and name text, whatever the case, and can ask for a fresh copy', async () => {
    respond('aisensyTemplateList', LIST);
    const result = (await listAllTemplatesTool.run(context, { status: 'approved', name_contains: 'PROMO', fresh: true })) as { total: number; templates: unknown[] };
    expect(lastCall()[1]).toEqual({ fresh: true });
    expect(result).toMatchObject({ total: 1, all_templates: 4, templates: [{ name: 'Promo_Diwali' }] });
    expect(await listAllTemplatesTool.run(context, { status: 'REJECTED' })).toMatchObject({ total: 1, templates: [{ language: 'hi' }] });
  });

  it('passes on why AiSensy could not be read', async () => {
    respond('aisensyTemplateList', { templates: [], truncated: false, fetched_at: '', error: 'AiSensy Project API is not configured in the Tech portal' });
    expect(await listAllTemplatesTool.run(context, {})).toMatchObject({ total: 0, error: 'AiSensy Project API is not configured in the Tech portal' });
  });
});

describe('aisensy_get_template_by_name and _by_id', () => {
  it('finds a template by name, one per language, or says none', async () => {
    respond('aisensyTemplatesByName', [template('welcome_tpl', 'APPROVED')]);
    await expect(getTemplateByNameTool.run(context, { name: ' welcome_tpl ', language: 'en' })).resolves.toEqual({ found: true, templates: [template('welcome_tpl', 'APPROVED')] });
    expect(lastCall()[1]).toEqual({ name: 'welcome_tpl', language: 'en' });
    respond('aisensyTemplatesByName', []);
    await expect(getTemplateByNameTool.run(context, { name: 'nothing' })).resolves.toEqual({ found: false, templates: [] });
    expect(lastCall()[1]).toEqual({ name: 'nothing', language: null });
  });

  it('finds a template by AiSensy’s id, or says AiSensy has none', async () => {
    respond('aisensyTemplateById', template('otp', 'APPROVED'));
    await expect(getTemplateByIdTool.run(context, { id: 'otp-en' })).resolves.toEqual({ found: true, template: template('otp', 'APPROVED') });
    respond('aisensyTemplateById', null);
    await expect(getTemplateByIdTool.run(context, { id: 'ghost' })).resolves.toEqual({ found: false, message: 'AiSensy has no template with the id ghost.' });
  });

  it.each([
    [getTemplateByNameTool, { name: '' }],
    [getTemplateByNameTool, { name: 'x'.repeat(513) }],
    [getTemplateByNameTool, { name: 'a', language: 'x'.repeat(21) }],
    [getTemplateByIdTool, { id: '' }],
    [getTemplateByIdTool, { id: 'x', other: 1 }],
  ])('%#: refuses bad arguments without asking the API', async (tool, args) => {
    await expect(tool.run(context, args)).rejects.toBeInstanceOf(ToolInputError);
    expect(context.execute).not.toHaveBeenCalled();
  });
});

describe('aisensy_delete_template', () => {
  it('deletes by id and says which', async () => {
    respond('deleteAisensyTemplate', true);
    await expect(deleteTemplateTool.run(context, { template_id: ' t1 ' })).resolves.toEqual({ deleted: true, template_id: 't1' });
    expect(lastCall()[1]).toEqual({ template_id: 't1' });
  });

  it('passes on a refusal: a role that may not delete is told so, and nothing is claimed', async () => {
    context.execute.mockResolvedValue({ data: null, errors: [{ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } }] });
    await expect(deleteTemplateTool.run(context, { template_id: 't1' })).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
  });

  it('refuses an empty id', async () => {
    await expect(deleteTemplateTool.run(context, { template_id: '  ' })).rejects.toBeInstanceOf(ToolInputError);
  });
});

describe('aisensy campaign details and analytics', () => {
  it('reads one campaign by its exact name', async () => {
    const campaign = { id: 'c1', name: 'welcome', status: 'LIVE' };
    respond('aisensyCampaignDetail', campaign);
    await expect(getCampaignDetailsTool.run(context, { name: 'welcome' })).resolves.toEqual({ campaign });
  });

  it('passes the window on, or none, and returns AiSensy’s counts as served', async () => {
    const analytics = { campaign: { name: 'welcome' }, provider_outcomes: [{ outcome: 'DELIVERED', count: 3 }] };
    respond('aisensyCampaignAnalytics', analytics);
    await expect(getCampaignAnalyticsTool.run(context, { name: 'welcome', from: '2026-12-01T00:00:00Z', to: '2026-12-03T00:00:00Z' })).resolves.toEqual(analytics);
    expect(lastCall()[1]).toEqual({ name: 'welcome', from: '2026-12-01T00:00:00Z', to: '2026-12-03T00:00:00Z' });
    await getCampaignAnalyticsTool.run(context, { name: 'welcome' });
    expect(lastCall()[1]).toEqual({ name: 'welcome', from: null, to: null });
  });

  it('passes on that AiSensy has no campaign by that name', async () => {
    context.execute.mockResolvedValue({ data: null, errors: [{ message: 'AiSensy has no campaign named "x"', extensions: { code: 'NOT_FOUND' } }] });
    await expect(getCampaignDetailsTool.run(context, { name: 'x' })).rejects.toMatchObject({ message: 'AiSensy has no campaign named "x"' });
  });

  it('refuses a bad window', async () => {
    await expect(getCampaignAnalyticsTool.run(context, { name: 'welcome', from: '1 Dec' })).rejects.toBeInstanceOf(ToolInputError);
  });
});

describe('aisensy_delete_campaign', () => {
  it('never deletes anything: it reads the capability and answers that AiSensy cannot', async () => {
    respond('aisensyCapabilities', CAPABILITIES);
    await expect(deleteCampaignTool.run(context, { name: 'welcome' })).resolves.toEqual({
      supported: false,
      deleted: false,
      campaign: 'welcome',
      reason: 'AiSensy offers no API to delete or stop an API campaign; do it in the AiSensy dashboard',
    });
    expect(context.execute).toHaveBeenCalledTimes(1);
    const [document] = lastCall();
    expect((document.definitions[0] as OperationDefinitionNode).operation).toBe('query');
  });

  it('still answers unsupported, in its own words, when the capability list says nothing of it', async () => {
    respond('aisensyCapabilities', []);
    expect(await deleteCampaignTool.run(context, { name: 'welcome' })).toEqual({
      supported: false,
      deleted: false,
      campaign: 'welcome',
      reason: 'AiSensy offers no API to delete a campaign',
    });
  });
});

describe('aisensy_capabilities', () => {
  it('lists what can and cannot be done, as served', async () => {
    respond('aisensyCapabilities', CAPABILITIES);
    await expect(capabilitiesTool.run(context, {})).resolves.toEqual({ capabilities: CAPABILITIES });
  });

  it('takes no arguments', async () => {
    await expect(capabilitiesTool.run(context, { verbose: true })).rejects.toBeInstanceOf(ToolInputError);
  });
});
