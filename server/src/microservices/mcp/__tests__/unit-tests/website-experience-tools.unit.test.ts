/**
 * Website Campaigns and Website Occasions as tools of the REAL catalog: both
 * families are whole, every argument is described, what changes the websites
 * waits for the person's yes, and what only a visitor does is not a tool.
 */
import { resolvers, typeDefsByModule } from '@modules/index';
import { registryOf } from '@modules/crm/marketing/websiteExperience/shared/wx.registry';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { deniedReason } from '../../catalog/denylist';
import type { JsonSchema } from '../../catalog/json-schema';
import { needsConfirmation, reachesOutside, riskOf } from '../../catalog/risk';
import { isListedOn } from '../../catalog/visibility';
import { checkArguments } from '../../execute/schema-check';
import { GATEWAY_ENDPOINT, META_PARAMS } from '../../mcp.constants';
import { instructionsFor } from '../../server/mcp.server';
import { MCP_PROMPTS } from '../../server/prompts';
import { WEBSITE_EXPERIENCE_PROMPTS, WEBSITE_EXPERIENCE_RULE } from '../../server/website-experience-rules';
import type { GraphQLTool } from '../../tools/tool.types';

registerCatalogSource({ typeDefsByModule, resolvers });
const MODULES = new Set(['websiteExperienceTypeDefs', 'websiteCampaignTypeDefs', 'websiteOccasionTypeDefs']);
const tools = getCatalog().tools.filter((tool): tool is GraphQLTool => tool.source === 'graphql' && MODULES.has(tool.module));
const named = (name: string): GraphQLTool => {
  const found = tools.find((tool) => tool.name === name);
  if (!found) throw new Error(`no tool ${name}`);
  return found;
};

const LIFECYCLE = ['archive', 'create', 'duplicate', 'pause', 'publish', 'resume', 'rollback', 'schedule', 'update'];
const READS = ['analytics', 'calendar', 'logs_table', 'overview', 'templates', 'versions'];

/** The names each system's family has. */
const familyOf = (noun: 'campaign' | 'occasion'): string[] => [
  ...LIFECYCLE.map((verb) => `marketing_${verb}_website_${noun}`),
  ...READS.map((what) => `marketing_website_${noun}_${what}`),
  `marketing_website_${noun}s_table`,
  `marketing_website_${noun}`,
  `marketing_validate_website_${noun}`,
  `marketing_delete_website_${noun}_draft`,
];

describe('the tools', () => {
  it('are both families, what they share, and nothing else', () => {
    const expected = [
      ...familyOf('campaign'),
      'marketing_website_campaign_leads_table',
      'marketing_set_website_campaign_winner',
      ...familyOf('occasion'),
      'marketing_website_occasion_types',
      'marketing_set_website_occasion_enabled',
      'marketing_website_experience_sites',
      'marketing_website_experience_components',
      'marketing_website_experience_active',
      'marketing_website_experience_conflicts',
      'marketing_website_experience_preview',
      'marketing_website_experience_draft',
      'marketing_website_experience_health',
      'marketing_website_experience_settings',
      'marketing_website_experience_permissions',
      'marketing_set_website_experience_switch',
      'marketing_update_website_experience_safeguards',
    ];
    const sort = (list: string[]) => [...list].sort((a, b) => a.localeCompare(b));
    expect(sort(tools.map((tool) => tool.name))).toEqual(sort(expected));
  });

  it('are on the Marketing connector', () => {
    for (const tool of tools) expect(isListedOn(tool, 'marketing')).toBe(true);
    expect(isListedOn(named('marketing_publish_website_campaign'), 'finance')).toBe(false);
  });

  it('leave out what only a visitor does', () => {
    for (const field of ['recordWebsiteExperienceEvents', 'submitWebsiteCampaignLead']) {
      expect(deniedReason(field)).toEqual(expect.any(String));
      expect(tools.some((tool) => tool.field === field)).toBe(false);
    }
  });

  it('App Occasions keep their own', () => {
    const all = getCatalog().tools.map((tool) => tool.name);
    for (const name of ['marketing_occasion_themes', 'marketing_save_occasion_theme', 'marketing_set_occasion_live', 'marketing_set_occasion_schedule']) expect(all).toContain(name);
  });
});

/** Every argument path of a schema with no description, shared meta parameters left out. */
function undescribed(schema: JsonSchema, path = ''): string[] {
  return Object.entries(schema.properties ?? {}).flatMap(([name, property]) => {
    if ((META_PARAMS as readonly string[]).includes(name)) return [];
    const here = `${path}${name}`;
    const inner = [...undescribed(property, `${here}.`), ...(property.items ? undescribed(property.items, `${here}[].`) : [])];
    return property.description ? inner : [here, ...inner];
  });
}

describe('what each takes', () => {
  it.each(tools.map((tool) => [tool.name, tool] as const))('%s leaves no argument undescribed', (_name, tool) => {
    expect(undescribed(tool.inputSchema)).toEqual([]);
  });

  it('says a component’s values in the registry’s own words', () => {
    const components = named('marketing_create_website_campaign').inputSchema.properties.input.properties?.components;
    const values = components?.items?.properties?.values.properties ?? {};
    const heading = registryOf('CAMPAIGN')[0].fields.find((field) => field.key === 'heading');
    expect(values.heading.description).toContain(heading?.help);
    expect(values.heading.description).toContain('At most 90 characters.');
    expect(values.sections.description).toContain('At most 6.');
    expect(values.theme.enum).toEqual(['SITE', 'LIGHT', 'DARK', 'BRAND', 'CUSTOM']);
  });

  it('refuses a component, a place or a value that is not one before anything runs', () => {
    const problems = (component: Record<string, unknown>) =>
      checkArguments(named('marketing_create_website_campaign').inputSchema, { input: { name: 'Pods', components: [{ type: 'ANNOUNCEMENT_BAR', values: { heading: 'Hi' }, ...component }] } }, 'MUTATION').map((issue) => issue.path);
    expect(problems({})).toEqual([]);
    expect(problems({ type: 'SPLASH' })).toHaveLength(1);
    expect(problems({ placement: 'SIDEBAR' })).toHaveLength(1);
    expect(problems({ values: { headline: 'Hi' } })).toHaveLength(1);
    expect(problems({ values: { heading: 'Hi', theme: 'NEON' } })).toHaveLength(1);
  });
});

describe('what changes the websites', () => {
  const CHANGES = [
    'publishWebsiteCampaign',
    'scheduleWebsiteCampaign',
    'pauseWebsiteCampaign',
    'resumeWebsiteCampaign',
    'archiveWebsiteCampaign',
    'rollbackWebsiteCampaign',
    'setWebsiteCampaignWinner',
    'publishWebsiteOccasion',
    'scheduleWebsiteOccasion',
    'pauseWebsiteOccasion',
    'resumeWebsiteOccasion',
    'archiveWebsiteOccasion',
    'rollbackWebsiteOccasion',
    'setWebsiteOccasionEnabled',
    'setWebsiteExperienceSwitch',
  ];

  it.each(CHANGES)('%s waits for the person’s yes, and reaches outside', (field) => {
    expect(needsConfirmation('MUTATION', field)).toBe(true);
    expect(reachesOutside('MUTATION', field)).toBe(true);
  });

  it.each(['createWebsiteCampaign', 'updateWebsiteCampaign', 'duplicateWebsiteCampaign', 'createWebsiteOccasion', 'updateWebsiteOccasion', 'duplicateWebsiteOccasion'])('%s only touches a draft', (field) => {
    expect(needsConfirmation('MUTATION', field)).toBe(false);
  });

  it('a draft is deleted, and the safeguards changed, only on a yes', () => {
    for (const field of ['deleteWebsiteCampaignDraft', 'deleteWebsiteOccasionDraft']) expect(riskOf('MUTATION', field)).toBe('DESTRUCTIVE');
    expect(needsConfirmation('MUTATION', 'updateWebsiteExperienceSafeguards')).toBe(true);
  });

  it('looking never changes anything', () => {
    for (const tool of tools.filter((one) => one.kind === 'QUERY')) {
      expect(riskOf('QUERY', tool.field)).toBe('READ');
      expect(reachesOutside('QUERY', tool.field)).toBe(false);
    }
  });
});

describe('how an agent works them', () => {
  it('is told on the Marketing connector and the gateway only', () => {
    expect(instructionsFor('marketing')).toContain(WEBSITE_EXPERIENCE_RULE);
    expect(instructionsFor(GATEWAY_ENDPOINT)).toContain(WEBSITE_EXPERIENCE_RULE);
    expect(instructionsFor('crm')).not.toContain(WEBSITE_EXPERIENCE_RULE);
  });

  it('has prompts that never publish by themselves', () => {
    for (const prompt of WEBSITE_EXPERIENCE_PROMPTS) expect(MCP_PROMPTS).toContain(prompt);
    const [campaign, occasion, report] = WEBSITE_EXPERIENCE_PROMPTS;
    expect(campaign.render({ idea: 'Winter pods', website: 'Duncit Ads' })).toContain('Use the website "Duncit Ads"');
    expect(campaign.render({})).toContain('ask me which ones');
    expect(campaign.render({})).toContain('ask me what it is for');
    expect(campaign.render({ idea: 'x' })).toContain('Only after I say publish');
    expect(occasion.render({ occasion: 'Diwali' })).toContain('never work them out');
    expect(occasion.render({})).toContain('ask me which one');
    expect(report.render({})).toContain('last 30 days');
    expect(report.render({ days: '7' })).toContain('last 7 days');
  });
});
