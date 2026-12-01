import { GraphQLError, type DocumentNode } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import type {
  WebsiteCampaign,
  WebsiteCampaignComponent,
  WebsiteCampaignFigures,
  WebsiteCampaignLead,
  WebsiteExperienceCalendarEntry,
  WebsiteExperienceComponent,
  WebsiteExperienceConflict,
  WebsiteExperienceLog,
  WebsiteExperiencePermission,
  WebsiteExperienceSettings,
  WebsiteExperienceSite,
  WebsiteExperienceVersion,
  WebsiteOccasion,
  WebsiteOccasionComponent,
  WebsiteOccasionFigures,
} from '@duncit/gql-types';
// The registry itself, as the server holds it: what the console builds its form from is the real thing.
import { CAMPAIGN_REGISTRY } from '../../../../server/src/modules/crm/marketing/websiteExperience/shared/wx.registry.campaign';
import { OCCASION_REGISTRY } from '../../../../server/src/modules/crm/marketing/websiteExperience/shared/wx.registry.occasion';
import type { WxComponentDef, WxFieldDef } from '../../../../server/src/modules/crm/marketing/websiteExperience/shared/wx.types';
import { FIELD_LABEL } from '../../src/pages/website-experience/copy/field-copy';
import {
  COMBINE_OPTIONS,
  EXPERIENCE_ACTIVE,
  EXPERIENCE_COMPONENTS,
  EXPERIENCE_CONFLICTS,
  EXPERIENCE_DRAFT,
  EXPERIENCE_HEALTH,
  EXPERIENCE_PERMISSIONS,
  EXPERIENCE_PREVIEW,
  EXPERIENCE_SETTINGS,
  EXPERIENCE_SITES,
} from '../../src/pages/website-experience/queries';
import type { ApiValues, ComponentDef, Registry } from '../../src/pages/website-experience/types';

/* ------------------------------------------------------------- the registry */

const fieldView = (field: WxFieldDef) => ({
  __typename: 'WebsiteExperienceField' as const,
  key: field.key,
  type: field.type,
  group: field.group,
  required: field.required === true,
  max_length: field.max_length ?? null,
  min: field.min ?? null,
  max: field.max ?? null,
  options: [...(field.options ?? [])],
  depends_on_field: field.depends_on?.field ?? null,
  depends_on_values: [...(field.depends_on?.values ?? [])],
  default_json: field.default === undefined ? null : JSON.stringify(field.default),
  help: field.help,
});

/** As wx.view.ts answers it. */
const defView = (def: WxComponentDef): WebsiteExperienceComponent => ({
  __typename: 'WebsiteExperienceComponent',
  type: def.type,
  kind: def.kind,
  category: def.category,
  layer: def.layer,
  placements: [...def.placements],
  group: def.group,
  intrusive: def.intrusive,
  dismissible: def.dismissible,
  triggers: [...def.triggers],
  devices: [...def.devices],
  help: def.help,
  fields: def.fields.map(fieldView),
});

export const CAMPAIGN_DEFS = CAMPAIGN_REGISTRY.map(defView);
export const OCCASION_DEFS = OCCASION_REGISTRY.map(defView);

const byType = (defs: readonly ComponentDef[]): Registry => new Map(defs.map((def) => [def.type, def]));
export const CAMPAIGN_REGISTRY_MAP = byType(CAMPAIGN_DEFS);
export const OCCASION_REGISTRY_MAP = byType(OCCASION_DEFS);

export function defOf(type: string): ComponentDef {
  const def = CAMPAIGN_REGISTRY_MAP.get(type) ?? OCCASION_REGISTRY_MAP.get(type);
  if (!def) throw new Error(`No component ${type}`);
  return def;
}

/* ------------------------------------------------------------- the websites */

const goesIn = (placement: string) => [...CAMPAIGN_DEFS, ...OCCASION_DEFS].filter((def) => (def.placements as string[]).includes(placement)).map(({ type }) => type);
const place = (placement: WebsiteExperienceSite['placements'][number]['placement'], pages: string[]) => ({ __typename: 'WebsiteExperienceSitePlacement' as const, placement, pages, components: goesIn(placement) });
const page = (path: string, label: string) => ({ __typename: 'WebsiteExperiencePage' as const, path, label, dynamic: path.endsWith('/*') });

const PLACES = [
  ...(['TOP_BAR', 'HEADER', 'FOOTER', 'FLOATING', 'POPUP', 'OVERLAY', 'STICKY_BOTTOM'] as const).map((placement) => place(placement, ['/*'])),
  ...(['HERO', 'INLINE_PRIMARY', 'INLINE_SECONDARY'] as const).map((placement) => place(placement, ['/'])),
  place('PAGE', ['/campaign/*', '/occasion/*']),
];
const LANDING = [page('/campaign/*', 'Campaign pages'), page('/occasion/*', 'Occasion pages')];

const site = (code: WebsiteExperienceSite['site'], name: string, url: string, pages: WebsiteExperienceSite['pages']): WebsiteExperienceSite => ({
  __typename: 'WebsiteExperienceSite',
  site: code,
  name,
  url,
  pages: [...pages, ...LANDING],
  placements: PLACES,
});

export const MAIN_SITE = site('MAIN', 'Duncit Main Website', 'https://www.duncit.com', [page('/', 'Home'), page('/about', 'About'), page('/blog/*', 'Blog posts')]);
export const ADS_SITE = site('ADS', 'Duncit Ads', 'https://www.ads.duncit.com', [page('/', 'Home')]);
export const SITES_LIST = [MAIN_SITE, site('EARNWITH', 'Earn With Duncit', 'https://earnwith.duncit.com', [page('/', 'Home')]), ADS_SITE, site('PARTNERS', 'Duncit Partner', 'https://partners.duncit.com', [page('/', 'Home')])];

/* --------------------------------------------------------------- components */

const NO_VALUES = Object.fromEntries(Object.keys(FIELD_LABEL).map((key) => [key, null])) as Omit<ApiValues, '__typename'>;

/** A component's values as the server sends them: every one it does not hold is null. */
export const apiValues = (values: Omit<Partial<ApiValues>, '__typename'> = {}): ApiValues => ({ __typename: 'WebsiteComponentValues', ...NO_VALUES, ...values });

export const makeCampaignComponent = (over: Partial<WebsiteCampaignComponent> = {}): WebsiteCampaignComponent => ({
  __typename: 'WebsiteCampaignComponent',
  id: 'comp-bar-1',
  type: 'ANNOUNCEMENT_BAR',
  enabled: true,
  placement: 'TOP_BAR',
  values: apiValues({ heading: 'Diwali offer', cta_label: 'See pods', cta_url: '/pods', theme: 'BRAND', align: 'CENTER', sticky: false }),
  site_overrides: [],
  pages: [],
  exclude_pages: [],
  devices: ['DESKTOP', 'TABLET', 'MOBILE'],
  trigger: 'IMMEDIATE',
  delay_seconds: 0,
  scroll_percent: 0,
  frequency: 'EVERY_VISIT',
  frequency_hours: 0,
  max_views: 0,
  dismissible: true,
  dismiss_hours: 24,
  suppress_after_conversion: false,
  ...over,
});

export const makeOccasionComponent = (over: Partial<WebsiteOccasionComponent> = {}): WebsiteOccasionComponent => ({
  __typename: 'WebsiteOccasionComponent',
  id: 'comp-strip-1',
  type: 'GREETING_STRIP',
  enabled: true,
  placement: 'TOP_BAR',
  values: apiValues({ heading: 'Happy Diwali', shapes: ['DIYA'], theme: 'SITE' }),
  site_overrides: [],
  pages: [],
  exclude_pages: [],
  devices: ['DESKTOP', 'TABLET', 'MOBILE'],
  trigger: 'IMMEDIATE',
  delay_seconds: 0,
  scroll_percent: 0,
  frequency: 'EVERY_VISIT',
  frequency_hours: 0,
  max_views: 0,
  dismissible: true,
  dismiss_hours: 24,
  ...over,
});

/* ------------------------------------------------------------------ records */

export const makeCampaign = (over: Partial<WebsiteCampaign> = {}): WebsiteCampaign => ({
  __typename: 'WebsiteCampaign',
  id: 'c1',
  name: 'Diwali offer',
  description: 'Two for one',
  objective: 'OFFER',
  sites: ['MAIN'],
  components: [makeCampaignComponent()],
  variants: [],
  winner_variant: null,
  starts_at: null,
  ends_at: null,
  timezone: 'Asia/Kolkata',
  priority: 50,
  utm_campaign: 'diwali-offer',
  goal: 'CTA_CLICK',
  status: 'DRAFT',
  version: 3,
  live_version: null,
  has_unpublished_changes: true,
  live_starts_at: null,
  live_ends_at: null,
  has_history: false,
  created_by: 'Asha',
  created_at: '2026-11-01T06:00:00.000Z',
  updated_by: 'Asha',
  updated_at: '2026-11-20T06:00:00.000Z',
  published_at: null,
  ...over,
});

export const makeOccasion = (over: Partial<WebsiteOccasion> = {}): WebsiteOccasion => ({
  __typename: 'WebsiteOccasion',
  id: 'o1',
  name: 'Diwali lights',
  occasion_type: 'DIWALI',
  description: '',
  sites: ['MAIN'],
  components: [makeOccasionComponent()],
  pages: [],
  exclude_pages: [],
  starts_at: null,
  ends_at: null,
  timezone: 'Asia/Kolkata',
  recurrence: 'CUSTOM',
  windows: [{ __typename: 'WebsiteOccasionWindow', starts_at: '2027-10-28T18:30:00.000Z', ends_at: '2027-10-30T18:30:00.000Z' }],
  current_window: { __typename: 'WebsiteOccasionWindow', starts_at: '2027-10-28T18:30:00.000Z', ends_at: '2027-10-30T18:30:00.000Z' },
  priority: 50,
  enabled: true,
  status: 'DRAFT',
  version: 2,
  live_version: null,
  has_unpublished_changes: true,
  has_history: false,
  created_by: 'Asha',
  created_at: '2026-11-01T06:00:00.000Z',
  updated_by: 'Asha',
  updated_at: '2026-11-20T06:00:00.000Z',
  published_at: null,
  ...over,
});

export const makeConflict = (over: Partial<WebsiteExperienceConflict> = {}): WebsiteExperienceConflict => ({
  __typename: 'WebsiteExperienceConflict',
  severity: 'WARNING',
  site: 'MAIN',
  placement: 'TOP_BAR',
  component_id: 'comp-bar-1',
  other_kind: 'CAMPAIGN',
  other_id: 'c9',
  other_name: 'Referral bar',
  other_component_id: 'comp-bar-9',
  other_component_type: 'ANNOUNCEMENT_BAR',
  winner: 'THIS',
  reason: 'Both want the bar above the header at the same time.',
  suggestion: 'Change the dates of one of them.',
  ...over,
});

export const makeLog = (over: Partial<WebsiteExperienceLog> = {}): WebsiteExperienceLog => ({
  __typename: 'WebsiteExperienceLog',
  id: 'l1',
  kind: 'CAMPAIGN',
  entity_id: 'c1',
  entity_name: 'Diwali offer',
  action: 'UPDATED',
  actor_id: 'u1',
  actor_name: 'Asha',
  source: 'PORTAL',
  sites: ['MAIN'],
  status: 'DRAFT',
  version: 3,
  before_json: '{"name":"Diwali"}',
  after_json: '{"name":"Diwali offer"}',
  created_at: '2026-11-20T06:00:00.000Z',
  ...over,
});

export const makeVersion = (over: Partial<WebsiteExperienceVersion> = {}): WebsiteExperienceVersion => ({
  __typename: 'WebsiteExperienceVersion',
  version: 3,
  name: 'Diwali offer',
  note: 'SAVED',
  published: false,
  saved_by: 'Asha',
  saved_at: '2026-11-20T06:00:00.000Z',
  ...over,
});

export const makeLead = (over: Partial<WebsiteCampaignLead> = {}): WebsiteCampaignLead => ({
  __typename: 'WebsiteCampaignLead',
  id: 'lead1',
  campaign_id: 'c1',
  campaign_name: 'Diwali offer',
  component_id: 'comp-form-1',
  variant: 'B',
  site: 'MAIN',
  path: '/',
  device: 'MOBILE',
  lead_type: 'HOST_LEAD',
  name: 'Ravi Kumar',
  email: 'r•••@•••.com',
  phone: '•••••••210',
  city: 'Lucknow',
  message: '',
  outcome: 'CREATED',
  crm_lead_id: 'crm1',
  crm_url: 'https://crm.duncit.com/host-leads/crm1',
  failure: '',
  utm_source: 'duncit-website',
  utm_medium: 'website_campaign',
  utm_campaign: 'diwali-offer',
  created_at: '2026-11-20T06:00:00.000Z',
  ...over,
});

export const makeEntry = (over: Partial<WebsiteExperienceCalendarEntry> = {}): WebsiteExperienceCalendarEntry => ({
  __typename: 'WebsiteExperienceCalendarEntry',
  id: 'c1',
  name: 'Diwali offer',
  sites: ['MAIN'],
  status: 'ACTIVE',
  starts_at: '2026-12-02T04:30:00.000Z',
  ends_at: '2026-12-04T18:30:00.000Z',
  ...over,
});

export const makeCampaignFigures = (key: string, over: Partial<WebsiteCampaignFigures> = {}): WebsiteCampaignFigures => ({
  __typename: 'WebsiteCampaignFigures',
  key,
  label: key,
  impressions: 1200,
  unique_impressions: 800,
  clicks: 96,
  cta_clicks: 60,
  dismissals: 14,
  submissions: 12,
  conversions: 20,
  ctr: 8,
  conversion_rate: 2.5,
  ...over,
});

export const makeOccasionFigures = (key: string, over: Partial<WebsiteOccasionFigures> = {}): WebsiteOccasionFigures => ({
  __typename: 'WebsiteOccasionFigures',
  key,
  label: key,
  eligible_visits: 5000,
  impressions: 4200,
  unique_impressions: 2100,
  interactions: 90,
  cta_clicks: 40,
  dismissals: 30,
  ...over,
});

export const makeSettings = (over: Partial<WebsiteExperienceSettings> = {}): WebsiteExperienceSettings => ({
  __typename: 'WebsiteExperienceSettings',
  campaigns: { __typename: 'WebsiteExperienceSwitch', enabled: true, reason: '', changed_by: '', changed_at: null },
  occasions: { __typename: 'WebsiteExperienceSwitch', enabled: false, reason: 'Wrong colours', changed_by: 'Asha', changed_at: '2026-11-20T06:00:00.000Z' },
  cooldown_seconds: 30,
  max_intrusive: 2,
  updated_at: null,
  ...over,
});

/* -------------------------------------------------------------------- mocks */

type Variables = Record<string, unknown>;
type Result = { data: Record<string, unknown> };

export const ANSWERS = 50;

/** Answers a document whatever it is asked, and writes down what it was asked. */
export const answer = (query: DocumentNode, data: Record<string, unknown> | ((variables: Variables) => Record<string, unknown>), asked: Variables[] = [], maxUsageCount = ANSWERS): MockedResponse => ({
  request: { query, variables: () => true },
  maxUsageCount,
  result: (variables: Variables): Result => {
    asked.push(variables);
    return { data: typeof data === 'function' ? data(variables) : data };
  },
});

/** Refuses it as the server does. */
export const refuse = (query: DocumentNode, message: string, extensions: Record<string, unknown> = {}, maxUsageCount = 1): MockedResponse => ({
  request: { query, variables: () => true },
  maxUsageCount,
  result: { errors: [new GraphQLError(message, { extensions })] },
});

export const ALL_PERMISSIONS: WebsiteExperiencePermission[] = [
  'CAMPAIGN_VIEW',
  'CAMPAIGN_CREATE',
  'CAMPAIGN_EDIT',
  'CAMPAIGN_PUBLISH',
  'CAMPAIGN_ANALYTICS',
  'OCCASION_VIEW',
  'OCCASION_CREATE',
  'OCCASION_EDIT',
  'OCCASION_PUBLISH',
  'OCCASION_ANALYTICS',
  'EMERGENCY_SWITCH',
];

/** A marketing editor's: writes and reads, and publishes nothing. */
export const EDITOR_PERMISSIONS = ALL_PERMISSIONS.filter((permission) => !permission.endsWith('PUBLISH') && permission !== 'EMERGENCY_SWITCH');

export const permissionsMock = (held: readonly WebsiteExperiencePermission[] = ALL_PERMISSIONS) => answer(EXPERIENCE_PERMISSIONS, { websiteExperiencePermissions: [...held] });
export const sitesMock = () => answer(EXPERIENCE_SITES, { websiteExperienceSites: SITES_LIST });
export const componentsMock = () => answer(EXPERIENCE_COMPONENTS, ({ kind }) => ({ websiteExperienceComponents: kind === 'CAMPAIGN' ? CAMPAIGN_DEFS : OCCASION_DEFS }));
export const settingsMock = (over: Partial<WebsiteExperienceSettings> = {}, uses = ANSWERS) => answer(EXPERIENCE_SETTINGS, { websiteExperienceSettings: makeSettings(over) }, [], uses);
export const conflictsMock = (conflicts: WebsiteExperienceConflict[] = [], asked: Variables[] = []) => answer(EXPERIENCE_CONFLICTS, { websiteExperienceConflicts: conflicts }, asked);
export const activeMock = (items: unknown[] = [], asked: Variables[] = []) => answer(EXPERIENCE_ACTIVE, { websiteExperienceActive: JSON.stringify({ v: 1, items }) }, asked);

export const healthMock = () =>
  answer(EXPERIENCE_HEALTH, {
    websiteExperienceHealth: [
      {
        __typename: 'WebsiteExperienceHealth',
        site: 'MAIN',
        loads_today: 412,
        render_errors_today: 1,
        last_error: 'No picture',
        last_error_at: '2026-11-20T06:00:00.000Z',
        slots: [
          { __typename: 'WebsiteExperienceSlotHealth', placement: 'TOP_BAR', last_seen_at: '2026-11-20T06:00:00.000Z' },
          { __typename: 'WebsiteExperienceSlotHealth', placement: 'FOOTER', last_seen_at: null },
        ],
      },
      { __typename: 'WebsiteExperienceHealth', site: 'ADS', loads_today: 3, render_errors_today: 0, last_error: '', last_error_at: null, slots: [] },
    ],
  });

export const PREVIEW_ORIGIN = 'https://www.duncit.com';

/** A link that runs out in twenty minutes; each one is another address. */
export function previewMock(asked: Variables[] = [], lifeMs = 20 * 60_000): MockedResponse {
  let made = 0;
  return answer(
    EXPERIENCE_PREVIEW,
    ({ input }) => {
      made += 1;
      const { site: code, path } = input as { site: string; path: string };
      return {
        websiteExperiencePreview: {
          __typename: 'WebsiteExperiencePreview',
          url: `${PREVIEW_ORIGIN}${path}?wx_preview=token-${made}`,
          token: `token-${made}`,
          site: code,
          path,
          origin: PREVIEW_ORIGIN,
          expires_at: new Date(Date.now() + lifeMs).toISOString(),
          config_json: '{}',
        },
      };
    },
    asked,
  );
}

const NOTHING_SHOWS = { v: 1, items: [] as unknown[] };

export const draftMock = (asked: Variables[] = [], config: unknown = NOTHING_SHOWS) => answer(EXPERIENCE_DRAFT, { websiteExperienceDraft: JSON.stringify(config) }, asked);

export const combineMock = () =>
  answer(COMBINE_OPTIONS, {
    websiteCampaignsTable: { __typename: 'WebsiteCampaignTablePage', rows: [{ __typename: 'WebsiteCampaign', id: 'c1', name: 'Diwali offer' }, { __typename: 'WebsiteCampaign', id: 'c9', name: 'Referral bar' }] },
    websiteOccasionsTable: { __typename: 'WebsiteOccasionTablePage', rows: [{ __typename: 'WebsiteOccasion', id: 'o9', name: 'Holi colours' }] },
  });

/** Everything an editor reads before it stands, and its preview. */
export const editorMocks = (draftAsked: Variables[] = []): MockedResponse[] => [permissionsMock(), sitesMock(), componentsMock(), previewMock(), draftMock(draftAsked), combineMock()];
