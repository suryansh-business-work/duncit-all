/**
 * The campaign tools against the REAL catalog: every operation of the console is
 * one, on the connectors of the people who run or look at campaigns; nothing that
 * reaches a person runs without a yes; every argument is described, and a limit
 * is the server's own.
 */
import { resolvers, typeDefsByModule } from '@modules/index';
import { CAMPAIGN_LIMITS, SETTING_RANGES, WHATSAPP_LIMITS } from '@modules/crm/marketing/campaigns/campaign.limits';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { deniedReason } from '../../catalog/denylist';
import type { JsonSchema, ToolInputSchema } from '../../catalog/json-schema';
import { needsConfirmation, reachesOutside, riskOf } from '../../catalog/risk';
import { isListedOn } from '../../catalog/visibility';
import { checkArguments } from '../../execute/schema-check';
import { META_PARAMS } from '../../mcp.constants';
import { CAMPAIGNS_RULE, LEAD_CAMPAIGNS_RULE, USER_CAMPAIGNS_RULE } from '../../server/campaign-rules';
import { instructionsFor } from '../../server/mcp.server';
import { findPrompt } from '../../server/prompts';
import type { GraphQLTool } from '../../tools/tool.types';

registerCatalogSource({ typeDefsByModule, resolvers });
const MODULES = new Set(['campaignTypeDefs', 'campaignWhatsappTypeDefs', 'campaignAppTypeDefs', 'campaignSocialTypeDefs']);
const tools = getCatalog().tools.flatMap((tool): GraphQLTool[] => (tool.source === 'graphql' && MODULES.has(tool.module) ? [tool] : []));
const byField = new Map(tools.map((tool) => [tool.field, tool]));
const tool = (field: string): GraphQLTool => {
  const found = byField.get(field);
  if (!found) throw new Error(`no tool for ${field}`);
  return found;
};

const undescribed = (schema: JsonSchema, path = ''): string[] =>
  Object.entries(schema.properties ?? {}).flatMap(([name, property]) => {
    if ((META_PARAMS as readonly string[]).includes(name)) return [];
    const here = `${path}${name}`;
    const inner = [...undescribed(property, `${here}.`), ...(property.items ? undescribed(property.items, `${here}[].`) : [])];
    return property.description ? inner : [here, ...inner];
  });

describe('every operation of campaigns', () => {
  it('is a tool, but for what only the app or a person may do', () => {
    expect([...byField.keys()].sort()).toEqual(
      [
        'acknowledgeSocialCampaignDeletions',
        'acknowledgeSocialChannelDeletions',
        'applyObservedWhatsappRates',
        'campaignAudienceCheck',
        'campaignAudiencePeople',
        'campaignDashboard',
        'campaignDetail',
        'campaignRecipient',
        'campaignRecipientsTable',
        'campaignSettings',
        'campaignsTable',
        'cancelCampaign',
        'createAudienceFromCampaign',
        'deleteCampaign',
        'emailCampaignVariables',
        'endCampaign',
        'launchCampaign',
        'leadCampaignEvents',
        'leadCampaignSummary',
        'leadCampaigns',
        'pauseCampaign',
        'previewEmailCampaign',
        'refreshSocialCampaignInsights',
        'resumeCampaign',
        'retryCampaign',
        'saveAppCampaign',
        'saveEmailCampaign',
        'saveSocialCampaign',
        'saveWhatsappCampaign',
        'sendAppCampaignTest',
        'sendEmailCampaignTest',
        'sendWhatsappCampaignTest',
        'socialCampaignDeletedPosts',
        'socialCampaignInsights',
        'socialCampaignNetworks',
        'syncWhatsappCampaign',
        'updateCampaignSettings',
        'updateWhatsappRates',
        'userCampaignEvents',
        'userCampaignSummary',
        'userCampaigns',
        'whatsappEstimate',
        'whatsappObservedRates',
        'whatsappRates',
        'whatsappTrackedBase',
        'whatsappWallet',
      ].sort()
    );
    expect(deniedReason('recordAppCampaignEvent')).toMatch(/reported by the app/);
    expect(deniedReason('campaignRecipientsCsv')).toMatch(/console download/);
  });

  it.each(tools.map((each) => [each.name, each] as const))('%s says what it does and leaves no argument undescribed', (_name, each) => {
    expect(each.description.length).toBeGreaterThan(40);
    expect(undescribed(each.inputSchema)).toEqual([]);
  });
});

describe('a yes first', () => {
  it.each([
    'saveEmailCampaign',
    'saveWhatsappCampaign',
    'saveAppCampaign',
    'saveSocialCampaign',
    'launchCampaign',
    'resumeCampaign',
    'retryCampaign',
    'endCampaign',
    'cancelCampaign',
    'deleteCampaign',
    'sendEmailCampaignTest',
    'sendWhatsappCampaignTest',
    'sendAppCampaignTest',
    'updateCampaignSettings',
    'updateWhatsappRates',
    'applyObservedWhatsappRates',
  ])('%s', (field) => {
    expect(needsConfirmation('MUTATION', field)).toBe(true);
  });

  it.each(['launchCampaign', 'saveEmailCampaign', 'saveSocialCampaign', 'retryCampaign', 'sendEmailCampaignTest', 'sendWhatsappCampaignTest'])('%s is flagged as reaching people', (field) => {
    expect(reachesOutside('MUTATION', field)).toBe(true);
  });

  it('stopping one, reading, and making a list of people wait for nobody', () => {
    for (const field of ['pauseCampaign', 'syncWhatsappCampaign', 'refreshSocialCampaignInsights', 'acknowledgeSocialCampaignDeletions', 'acknowledgeSocialChannelDeletions', 'createAudienceFromCampaign']) expect(needsConfirmation('MUTATION', field)).toBe(false);
    for (const field of ['campaignDetail', 'whatsappWallet', 'campaignAudienceCheck', 'campaignAudiencePeople']) expect(needsConfirmation('QUERY', field)).toBe(false);
    expect([riskOf('MUTATION', 'cancelCampaign'), riskOf('MUTATION', 'deleteCampaign'), riskOf('MUTATION', 'pauseCampaign')]).toEqual(['DESTRUCTIVE', 'DESTRUCTIVE', 'WRITE']);
  });
});

describe('the limits', () => {
  const email = (over: Record<string, unknown> = {}) => ({ name: 'October drop', audience: { kind: 'ALL_USERS' }, schedule: { when: 'DRAFT' }, ...over });
  const problems = (field: string, input: unknown) =>
    checkArguments(tool(field).inputSchema as ToolInputSchema, { input, mcp_reason: 'a test', mcp_confirm: true }, true).map(({ path }) => path);

  it('accept exactly what the console accepts', () => {
    expect(problems('saveEmailCampaign', email())).toEqual([]);
    expect(problems('saveEmailCampaign', email({ name: 'x'.repeat(CAMPAIGN_LIMITS.nameMax), subject: 'x'.repeat(CAMPAIGN_LIMITS.subjectMax), body: 'x'.repeat(CAMPAIGN_LIMITS.emailBodyMax) }))).toEqual([]);
    const ends = (end: 0 | 1) => Object.fromEntries(Object.entries(SETTING_RANGES).map(([field, range]) => [field, range[end]]));
    expect(problems('updateCampaignSettings', ends(0))).toEqual([]);
    expect(problems('updateCampaignSettings', ends(1))).toEqual([]);
    expect(problems('updateWhatsappRates', { marketing_per_msg: WHATSAPP_LIMITS.rateMax, tax_percent: WHATSAPP_LIMITS.taxMax, currency_symbol: '₹' })).toEqual([]);
  });

  it.each<[string, unknown, string]>([
    ['saveEmailCampaign', email({ name: 'ab' }), 'input.name'],
    ['saveEmailCampaign', email({ name: 'x'.repeat(CAMPAIGN_LIMITS.nameMax + 1) }), 'input.name'],
    ['saveEmailCampaign', email({ subject: 'x'.repeat(CAMPAIGN_LIMITS.subjectMax + 1) }), 'input.subject'],
    ['saveEmailCampaign', email({ audience: undefined }), 'input.audience'],
    ['saveEmailCampaign', email({ audience: { kind: 'EVERYBODY' } }), 'input.audience.kind'],
    ['saveEmailCampaign', email({ schedule: { when: 'SOON' } }), 'input.schedule.when'],
    ['saveEmailCampaign', email({ body_mode: 'WORD' }), 'input.body_mode'],
    ['saveWhatsappCampaign', email({ repeat_every_days: WHATSAPP_LIMITS.repeatDaysMax + 1 }), 'input.repeat_every_days'],
    ['saveWhatsappCampaign', email({ buttons: [{ index: WHATSAPP_LIMITS.buttonIndexMax + 1 }] }), 'input.buttons[0].index'],
    ['updateCampaignSettings', { email_per_minute: SETTING_RANGES.email_per_minute[1] + 1 }, 'input.email_per_minute'],
    ['updateCampaignSettings', { attribution_days: 0 }, 'input.attribution_days'],
    ['updateCampaignSettings', { app_devices: ['TV'] }, 'input.app_devices[0]'],
    ['updateWhatsappRates', { marketing_per_msg: -1 }, 'input.marketing_per_msg'],
    ['updateWhatsappRates', { tax_percent: WHATSAPP_LIMITS.taxMax + 1 }, 'input.tax_percent'],
    ['saveAppCampaign', email({ channel: 'EMAIL' }), 'input.channel'],
    ['saveSocialCampaign', { channel: 'TIKTOK', name: 'x', schedule: { when: 'DRAFT' } }, 'input.channel'],
  ])('refuse %s %j, naming the field, before anything runs', (field, input, path) => {
    expect(problems(field, input)).toContain(path);
  });
});

describe('the connectors', () => {
  it('list every campaign tool on Marketing, with what its WhatsApp messages are made from', () => {
    expect(tools.filter((each) => !isListedOn(each, 'marketing')).map((each) => each.name)).toEqual([]);
    const names = ['communications_aisensy_campaigns', 'communications_aisensy_templates', 'communications_create_aisensy_template', 'communications_create_aisensy_campaign'];
    const found = getCatalog().tools.filter((each) => names.includes(each.name));
    expect(found.map((each) => each.name).sort()).toEqual([...names].sort());
    expect(found.filter((each) => !isListedOn(each, 'marketing')).map((each) => each.name)).toEqual([]);
  });

  it('lend a person’s campaigns to the console that shows the person, and nothing that sends', () => {
    const listed = (endpoint: string) => tools.filter((each) => isListedOn(each, endpoint)).map((each) => each.field).sort();
    expect(listed('admin')).toEqual(['userCampaignEvents', 'userCampaignSummary', 'userCampaigns']);
    expect(listed('crm')).toEqual(['leadCampaignEvents', 'leadCampaignSummary', 'leadCampaigns']);
  });

  it('are told how to run one, and how to read a person’s', () => {
    expect(instructionsFor('marketing')).toContain(CAMPAIGNS_RULE);
    expect(instructionsFor('admin')).toContain(USER_CAMPAIGNS_RULE);
    expect(instructionsFor('crm')).toContain(LEAD_CAMPAIGNS_RULE);
    for (const rule of [CAMPAIGNS_RULE, USER_CAMPAIGNS_RULE, LEAD_CAMPAIGNS_RULE]) expect(instructionsFor('finance')).not.toContain(rule);
  });
});

describe('the prompts', () => {
  const render = (name: string, args: Record<string, string> = {}) => findPrompt(name)?.render(args) ?? '';

  it('run_campaign asks for the channel when none was given, and launches only on a yes', () => {
    expect(render('run_campaign')).toContain('0. Ask me which channel first.');
    const text = render('run_campaign', { channel: 'EMAIL', about: 'Diwali pods' });
    expect(text).not.toContain('Ask me which channel');
    expect(text).toContain('campaign about: "Diwali pods"');
    expect(text.indexOf('marketing_campaign_audience_check')).toBeLessThan(text.indexOf('marketing_launch_campaign'));
    expect(text).toContain('Only after I say yes call marketing_launch_campaign');
  });

  it('campaign_report reads one campaign, or all of them, and sends nothing', () => {
    expect(render('campaign_report', { campaign: 'Diwali' })).toContain('Find it with marketing_campaigns_table');
    expect(render('campaign_report', { days: '7' })).toContain('the last 7 days');
    expect(render('campaign_report')).toContain('the last 30 days');
    for (const text of [render('campaign_report'), render('campaign_report', { campaign: 'x' })]) expect(text).toContain('send nothing');
  });

  it('what_somebody_was_sent looks a person up and changes nothing', () => {
    expect(render('what_somebody_was_sent', { person: 'asha@x.com' })).toContain('"asha@x.com"');
    expect(render('what_somebody_was_sent')).toContain('Change nothing');
  });
});
