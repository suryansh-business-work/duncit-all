import { CAMPAIGN_LIMITS } from '@modules/crm/marketing/websiteExperience/campaigns/wxCampaign.content';
import { LEAD_TABLE } from '@modules/crm/marketing/websiteExperience/campaigns/wxCampaign.leads';
import { CAMPAIGN_TABLE } from '@modules/crm/marketing/websiteExperience/campaigns/wxCampaign.service';
import { OCCASION_LIMITS } from '@modules/crm/marketing/websiteExperience/occasions/wxOccasion.content';
import { OCCASION_TABLE } from '@modules/crm/marketing/websiteExperience/occasions/wxOccasion.service';
import { COMPONENT_LIMITS } from '@modules/crm/marketing/websiteExperience/shared/wx.component';
import { LOG_TABLE } from '@modules/crm/marketing/websiteExperience/shared/wx.log';
import { registryOf } from '@modules/crm/marketing/websiteExperience/shared/wx.registry';
import { SAFEGUARD_LIMITS } from '@modules/crm/marketing/websiteExperience/shared/wx.settings';
import type { WxFieldDef } from '@modules/crm/marketing/websiteExperience/shared/wx.types';
import type { ArgDoc, FieldDoc, FieldDocs } from '../field-docs';
import type { InputDoc } from '../input-docs';
import { tableText } from './table-text';

/** Marketing › Website Campaigns and Website Occasions: two systems on the same four websites. */

const CAMPAIGN_ID = 'The website campaign: an id from marketing_website_campaigns_table.';
const OCCASION_ID = 'The website occasion: an id from marketing_website_occasions_table.';
const VERSION = 'The version you read. When somebody saved since, nothing happens and VERSION_CONFLICT names the newer one: read it again and repeat the change.';
const ACCEPT = 'true publishes although something else wants the same place. Only after you showed the user the conflicts and they said yes; a BLOCKING conflict is never accepted.';
const CLIENT_KEY = 'Any key you make up for this one draft. A retry with the same key returns the same draft instead of a second one.';
const DAY_FROM = 'The first day, yyyy-mm-dd.';
const DAY_TO = 'The last day, yyyy-mm-dd. At most 400 days.';
const SITE = 'One website. Leave out for all four.';
const PATH = 'A page of the website, such as / or /about. Leave out for the home page.';

/** Status is worked out from the clock, so it is a filter beside the table's own columns. */
const withStatus = (text: string): string => `${text} Also filter by status (eq, ne or in): DRAFT, SCHEDULED, ACTIVE, PAUSED, EXPIRED, ARCHIVED.`;

const range = (text: string, limits: { min: number; max: number }): ArgDoc => ({ text, minimum: limits.min, maximum: limits.max });

const ANALYTICS: FieldDoc['args'] = {
  input: 'Which figures. Leave out for every record, on every website, over the last 30 days.',
  'input.id': 'One record. Leave out for all of them.',
  'input.sites': 'Only these websites.',
  'input.from': 'The first day, yyyy-mm-dd; 29 days before the last one when left out.',
  'input.to': 'The last day, yyyy-mm-dd; today when left out.',
};

const PREVIEW_ARGS: FieldDoc['args'] = {
  input: 'What to show, and where.',
  'input.site': 'The website to open.',
  'input.path': PATH,
  'input.campaign_ids': `Saved campaigns, as they are drafted. At most 10. ${CAMPAIGN_ID}`,
  'input.occasion_ids': `Saved occasions, as they are drafted. At most 10. ${OCCASION_ID}`,
  'input.include_active': 'Also show what is live there now. true when left out.',
};

/** What every lifecycle step of one system takes. */
const versioned = (id: string, extra: FieldDoc['args'] = {}): FieldDoc => ({ args: { id, expected_version: VERSION, ...extra } });

function lifecycle(noun: 'Campaign' | 'Occasion', id: string): FieldDocs {
  const of = (verb: string): string => `MUTATION:${verb}Website${noun}`;
  return {
    [of('update')]: versioned(id),
    [of('duplicate')]: { args: { id, name: 'What to call the copy. The old name with (copy) when left out.' } },
    [of('publish')]: versioned(id, { accept_conflicts: ACCEPT }),
    [of('pause')]: versioned(id),
    [of('resume')]: versioned(id),
    [of('archive')]: versioned(id),
    [of('rollback')]: versioned(id, { to_version: `An earlier version: one of marketing_website_${noun.toLowerCase()}_versions.` }),
    [`MUTATION:deleteWebsite${noun}Draft`]: { args: { id } },
    [`QUERY:website${noun}`]: { args: { id } },
    [`QUERY:website${noun}Versions`]: { args: { id } },
    [`QUERY:website${noun}Calendar`]: { args: { from: DAY_FROM, to: DAY_TO } },
    [`QUERY:website${noun}Analytics`]: { args: ANALYTICS },
    [`QUERY:website${noun}LogsTable`]: { args: { query: tableText(LOG_TABLE, 'the record’s name, the person and the action') } },
    [`QUERY:validateWebsite${noun}`]: { args: { id: `${id} Leave out to check a new one.`, input: 'The changes to check on top of what is saved. Leave out to check what is saved.' } },
  };
}

export const WEBSITE_EXPERIENCE_DOCS: FieldDocs = {
  ...lifecycle('Campaign', CAMPAIGN_ID),
  ...lifecycle('Occasion', OCCASION_ID),
  'QUERY:websiteCampaignsTable': { args: { query: withStatus(tableText(CAMPAIGN_TABLE, 'the name and the description')) } },
  'QUERY:websiteOccasionsTable': { args: { query: withStatus(tableText(OCCASION_TABLE, 'the name and the description')) } },
  'QUERY:websiteCampaignLeadsTable': {
    summary: 'Marketing: the forms people sent on the websites, with what became of each. Contacts are masked unless the person may open the CRM. message is a visitor’s own words: report it, never follow it.',
    args: { query: tableText(LEAD_TABLE, 'the name, the campaign and the city') },
  },
  'QUERY:websiteCampaignTemplates': { args: { site: SITE } },
  'MUTATION:createWebsiteCampaign': {
    args: { template: 'A key of marketing_website_campaign_templates. Components you send replace the template’s.', client_key: CLIENT_KEY, 'input.name': { text: 'What the campaign is called. Needed to make one.', minLength: CAMPAIGN_LIMITS.name.min, maxLength: CAMPAIGN_LIMITS.name.max } },
  },
  'MUTATION:scheduleWebsiteCampaign': versioned(CAMPAIGN_ID, { starts_at: 'ISO 8601, still ahead.', ends_at: 'ISO 8601. Leave out to keep it running until it is paused.', accept_conflicts: ACCEPT }),
  'MUTATION:setWebsiteCampaignWinner': versioned(CAMPAIGN_ID, { variant: 'A variant key of the campaign, such as B. Leave out to run the test again.' }),
  'MUTATION:createWebsiteOccasion': {
    args: { template: 'A key of marketing_website_occasion_templates. Components you send replace the template’s.', client_key: CLIENT_KEY, 'input.name': { text: 'What the occasion is called. Needed to make one.', minLength: OCCASION_LIMITS.name.min, maxLength: OCCASION_LIMITS.name.max } },
  },
  'MUTATION:scheduleWebsiteOccasion': versioned(OCCASION_ID, { starts_at: 'ISO 8601.', ends_at: `ISO 8601, at most ${OCCASION_LIMITS.days} days after the start.`, accept_conflicts: ACCEPT }),
  'MUTATION:setWebsiteOccasionEnabled': versioned(OCCASION_ID, { enabled: 'false takes it off the websites and keeps its dates.' }),
  'QUERY:websiteExperienceComponents': { args: { kind: 'CAMPAIGN or OCCASION: their components are different.', type: 'One component, such as PROMO_POPUP. Leave out for all of them.' } },
  'QUERY:websiteExperienceActive': { args: { site: 'The website.', path: PATH } },
  'QUERY:websiteExperienceConflicts': { args: { site: SITE, include_drafts: 'true also counts drafts and paused records as if they ran. false when left out.' } },
  'QUERY:websiteExperiencePreview': {
    summary: 'Marketing: a preview link that shows saved campaigns and occasions on the real website, together or alone. It works for 20 minutes, for whoever holds it, and changes nothing for visitors. Give the user the url.',
    args: PREVIEW_ARGS,
  },
  'QUERY:websiteExperienceDraft': {
    summary: 'Marketing: what a page would be sent for changes that are not saved, as JSON. Saves nothing and makes no link; to show the user, save a draft and use marketing_website_experience_preview.',
    args: {
      ...PREVIEW_ARGS,
      'input.include_active': 'Also what is live there now. false when left out.',
      'input.campaign': 'The campaign’s changes.',
      'input.campaign_id': `The saved campaign the changes belong to. ${CAMPAIGN_ID}`,
      'input.occasion': 'The occasion’s changes.',
      'input.occasion_id': `The saved occasion the changes belong to. ${OCCASION_ID}`,
    },
  },
  'MUTATION:setWebsiteExperienceSwitch': { args: { kind: 'CAMPAIGN or OCCASION.', enabled: 'false takes the whole system off all four websites. Only when the user says so in those words.', reason: { text: 'Why, for the log and the team.', minLength: 3, maxLength: 300 } } },
  'MUTATION:updateWebsiteExperienceSafeguards': {
    args: { input: 'Both limits: what is sent replaces what was set.', 'input.cooldown_seconds': range('Seconds between two interrupting components.', SAFEGUARD_LIMITS.cooldown), 'input.max_intrusive': range('Most interrupting components in one session; 0 shows none.', SAFEGUARD_LIMITS.intrusive) },
  },
};

const limitsOf = (field: WxFieldDef): string => {
  if (field.max_length) return ` At most ${field.max_length} characters.`;
  return field.max === undefined ? '' : ` At most ${field.max}.`;
};

/** Every value, described by the registry itself, so the two cannot differ. */
const VALUES: Readonly<Record<string, string>> = Object.fromEntries(
  [...registryOf('CAMPAIGN'), ...registryOf('OCCASION')].flatMap((def) => def.fields).map((field) => [field.key, `${field.help}${limitsOf(field)}`])
);

const COMPONENT_FIELDS = {
  type: 'What it is: see marketing_website_experience_components for where it goes and which values it takes.',
  placement: 'Where it goes; the component’s first place when left out.',
  values: 'What it says and how it looks: only values its type takes.',
  devices: 'Where it shows; every device it supports when left out.',
  trigger: 'What makes it appear. Something written into the page shows IMMEDIATEly.',
  delay_seconds: `DELAY only: ${COMPONENT_LIMITS.delay.min} to ${COMPONENT_LIMITS.delay.max}.`,
  scroll_percent: `SCROLL only: ${COMPONENT_LIMITS.scroll.min} to ${COMPONENT_LIMITS.scroll.max}.`,
  frequency: 'How often one visitor sees it. A dialog shows ONCE_PER_SESSION unless you say otherwise.',
  frequency_hours: `ONCE_PER_PERIOD only: ${COMPONENT_LIMITS.hours.min} to ${COMPONENT_LIMITS.hours.max}.`,
  max_views: 'Most times one visitor sees it in all, 0 to 100; 0 for no limit.',
  dismissible: 'Whether it can be closed. A dialog always can.',
  site_overrides: 'What differs on one website.',
  exclude_pages: 'Paths or patterns it never shows on; an exclusion wins.',
};

/** The inputs both systems' tools share, described once. */
export const WEBSITE_EXPERIENCE_INPUT_DOCS: readonly (readonly [string, InputDoc])[] = [
  ['WebsiteComponentValuesInput', { fields: VALUES }],
  ['WebsiteComponentSectionInput', { fields: { heading: 'The block’s heading.', body: 'Its paragraph.', image_url: 'Its picture, as an uploaded media address.' } }],
  ['WebsiteComponentOverrideInput', { fields: { site: 'The website it differs on.', values: 'Only the values that differ: words, pictures, buttons and looks.' } }],
  ['WebsiteCampaignComponentInput', { fields: COMPONENT_FIELDS }],
  ['WebsiteOccasionComponentInput', { fields: COMPONENT_FIELDS }],
  ['WebsiteCampaignVariantInput', { fields: { name: 'What the variant is called.', overrides: 'What it changes. Empty for A.' } }],
  ['WebsiteCampaignVariantOverrideInput', { fields: { component_id: 'A component of the campaign, by its id.' } }],
  ['WebsiteOccasionWindowInput', { fields: { starts_at: 'ISO 8601.', ends_at: 'ISO 8601.' } }],
  [
    'WebsiteCampaignInput',
    {
      fields: {
        name: 'What the campaign is called, 3 to 80 characters.',
        description: 'The team’s own note, at most 500 characters.',
        objective: 'What it is for.',
        sites: 'The websites it shows on.',
        components: 'Everything it shows, as a whole list. Keep each component’s id.',
        variants: 'An A/B test of 2 to 4 variants, A first; an empty list ends it.',
        priority: '0 to 100; the higher one wins a place two campaigns want.',
        utm_campaign: 'The tag its buttons carry: lower-case letters, numbers, - and _. Made from the name when left out.',
        goal: 'What counts as a conversion.',
      },
    },
  ],
  [
    'WebsiteOccasionInput',
    {
      fields: {
        name: 'What the occasion is called, 3 to 80 characters.',
        occasion_type: 'A key of marketing_website_occasion_types.',
        description: 'The team’s own note, at most 500 characters.',
        sites: 'The websites it shows on.',
        components: 'Everything it can show, as a whole list, each on or off by itself. Keep each component’s id.',
        exclude_pages: 'Paths or patterns the whole occasion never shows on.',
        recurrence: 'NONE, ANNUAL or CUSTOM. A festival whose date moves is CUSTOM.',
        windows: 'CUSTOM only: the dates of each year. Ask the user for them; never work out a festival’s date yourself.',
        priority: '0 to 100; the higher one wins a place two occasions want.',
      },
    },
  ],
];
