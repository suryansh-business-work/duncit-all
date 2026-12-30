import { GraphQLError, type DocumentNode } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import {
  CAMPAIGN_AUDIENCE_CHECK,
  CAMPAIGN_AUDIENCE_LISTS,
  CAMPAIGN_DETAIL,
  CAMPAIGN_RECIPIENT,
  CAMPAIGN_RECIPIENTS_CSV,
  CREATE_AUDIENCE_FROM_CAMPAIGN,
  DELETE_CAMPAIGN,
  LAUNCH_CAMPAIGN,
  type CampaignAudienceCheck,
  type CampaignAudienceList,
  type CampaignAudienceSnapshot,
  type CampaignDetail,
  type CampaignEvent,
  type CampaignLink,
  type CampaignRecipient,
  type CampaignRow,
  type CampaignStats,
} from '../../src/pages/campaigns/queries';
import {
  CAMPAIGN_DASHBOARD,
  CAMPAIGN_HEADLINE,
  type CampaignChannelFigures,
  type CampaignDashboard,
  type CampaignFigures,
} from '../../src/pages/campaigns/dashboard/queries';
import {
  EMAIL_CAMPAIGN,
  EMAIL_CAMPAIGN_VARIABLES,
  PREVIEW_EMAIL_CAMPAIGN,
  SAVE_EMAIL_CAMPAIGN,
  SEND_EMAIL_CAMPAIGN_TEST,
  type CampaignVariable,
  type EmailCampaignContent,
  type EmailCampaignPreview,
  type EmailCampaignSource,
} from '../../src/pages/campaigns/email/queries';
import { CAMPAIGN_SETTINGS, UPDATE_CAMPAIGN_SETTINGS, type CampaignSettings } from '../../src/pages/campaigns/settings/queries';

/**
 * Campaigns of every channel. The `make*` factories answer what the pages
 * read; the `*Mock` builders wrap them with `__typename` on every object, as
 * the server's schema names them, so the mocked cache stores them as production
 * does.
 */

/* ── What the pages read ────────────────────────────────────────── */

export const makeCampaignStats = (over: Partial<CampaignStats> = {}): CampaignStats => ({
  total: 1284,
  reachable: 912,
  pending: 0,
  sent: 900,
  delivered: 880,
  opened: 440,
  clicked: 88,
  replied: 0,
  dismissed: 0,
  unsubscribed: 4,
  skipped: 372,
  failed: 12,
  opens: 610,
  clicks: 120,
  machine_opens: 35,
  conversions: 11,
  revenue: 5499.5,
  cost: 0,
  currency: '₹',
  ...over,
});

export const makeCampaign = (over: Partial<CampaignRow> = {}): CampaignRow => ({
  id: 'c1',
  channel: 'EMAIL',
  name: 'Diwali offer',
  description: 'Early booking for members',
  state: 'SENT',
  audience: { kind: 'LIST', list_id: 'l1', name: 'Pune regulars', list_kind: 'IN_APP', list_mode: 'LIVE' },
  scheduled_at: null,
  started_at: '2026-11-20T04:30:00.000Z',
  sent_at: '2026-11-20T05:00:00.000Z',
  ends_at: null,
  created_at: '2026-11-19T04:30:00.000Z',
  updated_at: '2026-11-20T05:00:00.000Z',
  created_by: 'Asha Rao',
  error: null,
  hold_until: null,
  hold_reason: '',
  deleted_posts: 0,
  actions: ['RETRY', 'DUPLICATE'],
  ...over,
  stats: makeCampaignStats(over.stats),
});

export const makeCampaignSnapshot = (over: Partial<CampaignAudienceSnapshot> = {}): CampaignAudienceSnapshot => ({
  list_id: 'l1',
  name: 'Pune regulars',
  kind: 'IN_APP',
  mode: 'LIVE',
  lead_types: [],
  search: '',
  filters: [{ field: 'city', op: 'in', value: null, values: ['Pune', 'Goa'] }],
  crm_match: 'ALL',
  crm_groups: [],
  excluded: [],
  ...over,
});

export const makeCampaignLink = (over: Partial<CampaignLink> = {}): CampaignLink => ({
  index: 0,
  url: 'https://duncit.com/pods',
  kind: 'CTA',
  clicks: 100,
  people: 80,
  last_at: '2026-11-21T04:30:00.000Z',
  ...over,
});

export const makeCampaignDetail = (over: Partial<CampaignDetail> = {}): CampaignDetail => ({
  campaign: makeCampaign(),
  audience: makeCampaignSnapshot(),
  skips: [{ reason: 'OPTED_OUT', count: 372 }],
  links: [makeCampaignLink(), makeCampaignLink({ index: 1, url: 'https://duncit.com/unsubscribe', kind: 'UNSUBSCRIBE', clicks: 4, people: 4, last_at: null })],
  timeline_unit: 'HOUR',
  timeline: [
    { at: '2026-11-20T10:00', opened: 200, clicked: 40, delivered: 0 },
    { at: '2026-11-20T12:00', opened: 240, clicked: 48, delivered: 0 },
  ],
  where: {
    devices: [{ label: 'MOBILE', count: 300 }],
    systems: [{ label: 'Android', count: 250 }],
    browsers: [{ label: 'Chrome', count: 240 }],
    countries: [{ label: 'India', count: 430 }],
    cities: [{ label: 'Pune', count: 200 }],
    platforms: [],
  },
  heatmap: [
    { weekday: 6, hour: 10, count: 200 },
    { weekday: 1, hour: 18, count: 50 },
  ],
  ...over,
});

export const makeCampaignRecipient = (over: Partial<CampaignRecipient> = {}): CampaignRecipient => ({
  id: 'r1',
  campaign_id: 'c1',
  person_type: 'USER',
  person_id: 'u1',
  name: 'Asha Rao',
  address: 'asha@example.com',
  found_via: null,
  found_source: null,
  status: 'SENT',
  reason_code: null,
  reason: '',
  sent_at: '2026-11-20T04:31:00.000Z',
  delivered_at: '2026-11-20T04:31:00.000Z',
  opened_at: '2026-11-20T06:00:00.000Z',
  open_count: 2,
  clicked_at: '2026-11-20T06:05:00.000Z',
  click_count: 1,
  replied_at: null,
  dismissed_at: null,
  unsubscribed_at: null,
  push_devices: null,
  conversions: 1,
  revenue: 499,
  cost: 0,
  created_at: '2026-11-20T04:30:30.000Z',
  ...over,
});

export const makeCampaignEvent = (over: Partial<CampaignEvent> = {}): CampaignEvent => ({
  id: 'e1',
  kind: 'CLICKED',
  source: 'LINK',
  at: '2026-11-20T06:05:00.000Z',
  link_index: 0,
  url: 'https://duncit.com/pods',
  platform: '',
  device_type: 'MOBILE',
  os: 'Android',
  browser: 'Chrome',
  country: 'India',
  region: 'Maharashtra',
  city: 'Pune',
  ...over,
});

export const makeAudienceCheck = (over: Partial<CampaignAudienceCheck> = {}): CampaignAudienceCheck => ({
  list_id: 'l1',
  list_name: 'Pune regulars',
  list_kind: 'IN_APP',
  list_mode: 'LIVE',
  total: 1284,
  reachable: 912,
  forced: 0,
  skips: [
    { reason: 'OPTED_OUT', count: 300 },
    { reason: 'NO_EMAIL', count: 72 },
  ],
  found: [],
  accounts: 0,
  no_account: 0,
  push: [],
  without_push: 0,
  consented: 0,
  without_consent: 0,
  named: 0,
  unnamed: 0,
  fallbacks: 0,
  variables: [],
  checked_at: '2026-11-30T06:00:00.000Z',
  ...over,
});

/** Two lists of accounts and one of leads, as the picker is answered. */
export const CAMPAIGN_LISTS: CampaignAudienceList[] = [
  { id: 'l1', name: 'Pune regulars', kind: 'IN_APP', mode: 'LIVE', member_count: 1284 },
  { id: 'l2', name: 'Goa weekenders', kind: 'IN_APP', mode: 'FIXED', member_count: 1 },
  { id: 'l3', name: 'Pune venues', kind: 'CRM', mode: 'GROWING', member_count: 60 },
];

export const makeCampaignSettings = (over: Partial<CampaignSettings> = {}): CampaignSettings => ({
  quiet_enabled: false,
  quiet_from: '21:00',
  quiet_to: '09:00',
  attribution_days: 7,
  utm_enabled: true,
  email_per_minute: 120,
  email_cap_count: 0,
  email_cap_days: 7,
  email_reply_to: '',
  email_test_to: ['qa@duncit.com'],
  whatsapp_per_minute: 60,
  whatsapp_block_low_wallet: true,
  whatsapp_low_wallet: 500,
  app_per_minute: 3000,
  app_devices: ['WEB', 'ANDROID', 'IOS'],
  popup_days: 7,
  social_sync_hours: 6,
  social_insight_days: 60,
  require_consent: false,
  ...over,
});

export const makeFigures = (over: Partial<CampaignFigures> = {}): CampaignFigures => ({
  campaigns: 4,
  reachable: 912,
  sent: 900,
  delivered: 880,
  opened: 440,
  clicked: 88,
  replied: 0,
  unsubscribed: 4,
  skipped: 372,
  failed: 12,
  conversions: 11,
  revenue: 5500,
  cost: 109,
  delivery_rate: 0.9778,
  open_rate: 0.5,
  click_rate: 0.1,
  unsubscribe_rate: 0.0045,
  conversion_rate: 0.125,
  ...over,
});

export const makeChannelFigures = (over: Partial<CampaignChannelFigures> = {}): CampaignChannelFigures => ({ channel: 'EMAIL', ...makeFigures(), ...over });

export const makeCampaignDashboard = (over: Partial<CampaignDashboard> = {}): CampaignDashboard => ({
  currency: '₹',
  totals: makeFigures(),
  previous: makeFigures({ campaigns: 2, sent: 1000, failed: 12, unsubscribed: 0, cost: 0 }),
  by_channel: [makeChannelFigures(), makeChannelFigures({ channel: 'WHATSAPP', campaigns: 1 })],
  timeline: [{ at: '2026-11-20', opened: 440, clicked: 88, delivered: 880 }],
  heatmap: [{ weekday: 6, hour: 10, count: 200 }],
  top: [makeCampaign()],
  upcoming: [makeCampaign({ id: 'c2', name: 'New year', state: 'SCHEDULED', scheduled_at: '2026-12-30T04:30:00.000Z' })],
  running: [makeCampaign({ id: 'c3', name: 'Weekend', state: 'SENDING' })],
  attention: [makeCampaign({ id: 'c4', name: 'Broken one', state: 'FAILED', error: 'The mailbox refused it' })],
  drafts: 2,
  ...over,
});

const NO_FIGURES: Partial<CampaignFigures> = {
  campaigns: 0,
  reachable: 0,
  sent: 0,
  delivered: 0,
  opened: 0,
  clicked: 0,
  replied: 0,
  unsubscribed: 0,
  skipped: 0,
  failed: 0,
  conversions: 0,
  revenue: 0,
  cost: 0,
  delivery_rate: 0,
  open_rate: 0,
  click_rate: 0,
  unsubscribe_rate: 0,
  conversion_rate: 0,
};

/** The half of the dashboard nothing was published in, unless it says otherwise. */
export const makePostsDashboard = (over: Partial<CampaignDashboard> = {}): CampaignDashboard =>
  makeCampaignDashboard({
    totals: makeFigures(NO_FIGURES),
    previous: makeFigures(NO_FIGURES),
    by_channel: [],
    timeline: [],
    heatmap: [],
    top: [],
    upcoming: [],
    running: [],
    attention: [],
    drafts: 0,
    ...over,
  });

/** An Instagram campaign: 3 posts out to 8,000 followers, seen by 12,400. */
export const makePostCampaign = (over: Partial<CampaignRow> = {}): CampaignRow =>
  makeCampaign({
    id: 'p1',
    channel: 'INSTAGRAM',
    name: 'Weekend reels',
    audience: { kind: 'FOLLOWERS', list_id: null, name: 'Duncit India', list_kind: null, list_mode: null },
    ...over,
    stats: makeCampaignStats({
      total: 8000,
      reachable: 8000,
      pending: 7997,
      sent: 3,
      delivered: 3,
      opened: 12400,
      clicked: 310,
      replied: 25,
      unsubscribed: 0,
      skipped: 0,
      failed: 1,
      opens: 20100,
      clicks: 402,
      machine_opens: 0,
      conversions: 12,
      revenue: 5988,
      ...over.stats,
    }),
  });

export const makeEmailContent = (over: Partial<EmailCampaignContent> = {}): EmailCampaignContent => ({
  subject: 'Hi {{first_name|there}}',
  preheader: 'Book early',
  reply_to: 'hello@duncit.com',
  body_mode: 'MJML',
  body: '<mjml><mj-body><mj-text>Diwali</mj-text></mj-body></mjml>',
  html: '<p>Diwali</p>',
  ignore_quiet: true,
  audience: { kind: 'LIST', list_id: 'l1', exclude_list_ids: ['l2'], removed: [], forced: [] },
  ...over,
});

export const makeEmailSource = (campaign: Partial<EmailCampaignSource['campaign']> = {}, email: Partial<EmailCampaignContent> | null = {}): EmailCampaignSource => ({
  campaign: { id: 'c1', name: 'Diwali offer', description: 'Early booking', state: 'DRAFT', scheduled_at: null, ...campaign },
  email: email && makeEmailContent(email),
});

export const makeEmailPreview = (over: Partial<EmailCampaignPreview> = {}): EmailCampaignPreview => ({
  subject: 'Hi Asha',
  html: '<p>Hello Asha</p>',
  errors: [],
  variables: ['first_name'],
  unknown_variables: [],
  size_kb: 12.4,
  ...over,
});

/* ── As the server sends them ───────────────────────────────────── */

export const typed = <T extends object>(typename: string, value: T) => ({ __typename: typename, ...value });
export const typedList = <T extends object>(typename: string, values: readonly T[]) => values.map((value) => typed(typename, value));

export const typedCampaign = (campaign: CampaignRow) => ({
  ...typed('Campaign', campaign),
  audience: typed('CampaignAudience', campaign.audience),
  stats: typed('CampaignStats', campaign.stats),
});

const typedSnapshot = (audience: CampaignAudienceSnapshot) => ({
  ...typed('CampaignAudienceSnapshot', audience),
  filters: typedList('CrmAudienceRule', audience.filters),
  crm_groups: audience.crm_groups.map((group) => ({ ...typed('CrmAudienceGroup', group), rules: typedList('CrmAudienceRule', group.rules) })),
  excluded: typedList('CampaignExcludedList', audience.excluded),
});

const typedDetail = (detail: CampaignDetail) => ({
  ...typed('CampaignDetail', detail),
  campaign: typedCampaign(detail.campaign),
  audience: detail.audience && typedSnapshot(detail.audience),
  skips: typedList('CampaignSkipCount', detail.skips),
  links: typedList('CampaignLink', detail.links),
  timeline: typedList('CampaignPoint', detail.timeline),
  where: typed('CampaignWhere', Object.fromEntries(Object.entries(detail.where).map(([key, rows]) => [key, typedList('CampaignLabelCount', rows)]))),
  heatmap: typedList('CampaignHeatCell', detail.heatmap),
});

const typedCheck = (check: CampaignAudienceCheck) => ({
  ...typed('CampaignAudienceCheck', check),
  skips: typedList('CampaignSkipCount', check.skips),
  found: typedList('FoundContactSourceCount', check.found),
  push: typedList('CampaignDeviceCount', check.push),
  variables: typedList('CampaignVariableCount', check.variables),
});

const typedDashboard = (dashboard: CampaignDashboard) => ({
  ...typed('CampaignDashboard', dashboard),
  totals: typed('CampaignFigures', dashboard.totals),
  previous: typed('CampaignFigures', dashboard.previous),
  by_channel: typedList('CampaignChannelFigures', dashboard.by_channel),
  timeline: typedList('CampaignPoint', dashboard.timeline),
  heatmap: typedList('CampaignHeatCell', dashboard.heatmap),
  top: dashboard.top.map(typedCampaign),
  upcoming: dashboard.upcoming.map(typedCampaign),
  running: dashboard.running.map(typedCampaign),
  attention: dashboard.attention.map(typedCampaign),
});

/* ── Answers ────────────────────────────────────────────────────── */

type Variables = Record<string, unknown>;

export interface CampaignMockOptions {
  /** The server refuses with this. */
  failWith?: string;
  /** The value it refuses over, as its input calls it. */
  failOn?: string;
  /** Answers only a request with these variables; any by default. */
  when?: (variables: Variables) => boolean;
  /** Told every request it answers. */
  onRequest?: (variables: Variables) => void;
  delay?: number;
  /** How many times it answers. */
  times?: number;
}

export function answer(query: DocumentNode, data: Variables, { failWith, failOn, when, onRequest, delay = 0, times = 20 }: CampaignMockOptions = {}): MockedResponse {
  return {
    request: {
      query,
      variables: (variables: Variables) => {
        if (when && !when(variables)) return false;
        onRequest?.(variables);
        return true;
      },
    },
    result: failWith === undefined ? { data } : { errors: [new GraphQLError(failWith, failOn ? { extensions: { code: 'BAD_USER_INPUT', field: failOn } } : undefined)] },
    delay,
    maxUsageCount: times,
  };
}

export const campaignDetailMock = (detail: CampaignDetail = makeCampaignDetail(), options?: CampaignMockOptions) =>
  answer(CAMPAIGN_DETAIL, { campaignDetail: typedDetail(detail) }, options);

export const campaignListsMock = (lists: CampaignAudienceList[] = CAMPAIGN_LISTS, options?: CampaignMockOptions) =>
  answer(CAMPAIGN_AUDIENCE_LISTS, { audienceLists: typedList('AudienceList', lists) }, options);

export const audienceCheckMock = (check: CampaignAudienceCheck = makeAudienceCheck(), options?: CampaignMockOptions) =>
  answer(CAMPAIGN_AUDIENCE_CHECK, { campaignAudienceCheck: typedCheck(check) }, options);

export const campaignSettingsMock = (settings: CampaignSettings = makeCampaignSettings(), options?: CampaignMockOptions) =>
  answer(CAMPAIGN_SETTINGS, { campaignSettings: typed('CampaignSettings', settings) }, options);

export const updateCampaignSettingsMock = (settings: CampaignSettings = makeCampaignSettings(), options?: CampaignMockOptions) =>
  answer(UPDATE_CAMPAIGN_SETTINGS, { updateCampaignSettings: typed('CampaignSettings', settings) }, options);

export const campaignHeadlineMock = (dashboard: CampaignDashboard = makeCampaignDashboard(), options?: CampaignMockOptions) => {
  const { __typename, currency, totals, previous } = typedDashboard(dashboard);
  return answer(CAMPAIGN_HEADLINE, { campaignDashboard: { __typename, currency, totals, previous } }, options);
};

/** Both halves of the dashboard; null is one that was not asked for. */
export const campaignDashboardMock = (
  messages: CampaignDashboard | null = makeCampaignDashboard(),
  options?: CampaignMockOptions,
  posts: CampaignDashboard | null = makePostsDashboard(),
) => answer(CAMPAIGN_DASHBOARD, { ...(messages && { messages: typedDashboard(messages) }), ...(posts && { posts: typedDashboard(posts) }) }, options);

export const campaignRecipientMock = (recipient: CampaignRecipient = makeCampaignRecipient(), events: CampaignEvent[] = [makeCampaignEvent()], options?: CampaignMockOptions) =>
  answer(
    CAMPAIGN_RECIPIENT,
    { campaignRecipient: { __typename: 'CampaignRecipientDetail', recipient: typed('CampaignRecipient', recipient), events: typedList('CampaignEvent', events) } },
    options,
  );

export const recipientsCsvMock = (csv: string, options?: CampaignMockOptions) => answer(CAMPAIGN_RECIPIENTS_CSV, { campaignRecipientsCsv: csv }, options);

const NEW_LIST = { id: 'l9', name: 'Diwali offer: Clicked' };

export const createAudienceFromCampaignMock = (list = NEW_LIST, options?: CampaignMockOptions) =>
  answer(CREATE_AUDIENCE_FROM_CAMPAIGN, { createAudienceFromCampaign: typed('AudienceList', list) }, options);

/** Any of the actions that answer the campaign as it now stands. */
export const campaignActionMock = (query: DocumentNode, field: string, campaign: CampaignRow, options?: CampaignMockOptions) =>
  answer(query, { [field]: typedCampaign(campaign) }, options);

export const launchCampaignMock = (campaign: CampaignRow = makeCampaign({ state: 'SENDING' }), options?: CampaignMockOptions) =>
  campaignActionMock(LAUNCH_CAMPAIGN, 'launchCampaign', campaign, options);

export const deleteCampaignMock = (options?: CampaignMockOptions) => answer(DELETE_CAMPAIGN, { deleteCampaign: true }, options);

export const saveEmailCampaignMock = (campaign: CampaignRow = makeCampaign({ state: 'DRAFT' }), options?: CampaignMockOptions) =>
  campaignActionMock(SAVE_EMAIL_CAMPAIGN, 'saveEmailCampaign', campaign, options);

export const emailCampaignMock = (source: EmailCampaignSource = makeEmailSource(), options?: CampaignMockOptions) =>
  answer(
    EMAIL_CAMPAIGN,
    {
      campaignDetail: {
        __typename: 'CampaignDetail',
        campaign: typed('Campaign', source.campaign),
        email: source.email && { ...typed('EmailCampaignContent', source.email), audience: typed('CampaignAudienceChoice', source.email.audience) },
      },
    },
    options,
  );

export const previewEmailMock = (preview: EmailCampaignPreview = makeEmailPreview(), options?: CampaignMockOptions) =>
  answer(PREVIEW_EMAIL_CAMPAIGN, { previewEmailCampaign: typed('EmailCampaignPreview', preview) }, options);

export const emailVariablesMock = (variables: CampaignVariable[] = [{ name: 'first_name', sample: 'Asha' }, { name: 'app_name', sample: '' }], options?: CampaignMockOptions) =>
  answer(EMAIL_CAMPAIGN_VARIABLES, { emailCampaignVariables: typedList('CampaignVariable', variables) }, options);

export const sendEmailTestMock = (sent = 1, options?: CampaignMockOptions) => answer(SEND_EMAIL_CAMPAIGN_TEST, { sendEmailCampaignTest: sent }, options);
