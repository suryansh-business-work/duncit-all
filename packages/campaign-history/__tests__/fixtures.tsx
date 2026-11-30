import type { ReactElement } from 'react';
import { gql } from '@apollo/client';
import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { render } from '@testing-library/react';
import { createDateFormatter, PUBLIC_APP_SETTINGS } from '@duncit/app-settings';
import {
  CAMPAIGN_EVENT_FIELDS,
  PERSON_CAMPAIGN_PAGE_FIELDS,
  PERSON_CAMPAIGN_SUMMARY_FIELDS,
  type CampaignEventFields,
  type CampaignFields,
  type CampaignHistorySource,
  type CampaignRecipientFields,
  type PersonCampaign,
  type PersonCampaignPage,
  type PersonCampaignSummary,
} from '../src';

/** A time on one day, and how the admin's settings write it (none are loaded here, so the defaults). */
export const at = (minute: number) => `2026-11-20T10:${String(minute).padStart(2, '0')}:00.000Z`;
export const shown = (iso: string) => createDateFormatter({ timeZoneAware: true }).formatDateTime(iso);

export const recipient = (over: Partial<CampaignRecipientFields> = {}): CampaignRecipientFields => ({
  id: 'r1',
  person_type: 'USER',
  address: 'asha@example.com',
  status: 'SENT',
  reason_code: null,
  reason: '',
  sent_at: at(1),
  delivered_at: at(1),
  opened_at: null,
  open_count: 0,
  clicked_at: null,
  click_count: 0,
  replied_at: null,
  dismissed_at: null,
  unsubscribed_at: null,
  conversions: 0,
  revenue: 0,
  cost: 0,
  created_at: at(0),
  ...over,
});

export const campaign = (over: Partial<CampaignFields> = {}): CampaignFields => ({
  id: 'c1',
  description: 'Weekend pods in Pune',
  state: 'SENT',
  audience: { kind: 'LIST', name: 'Pune members' },
  scheduled_at: null,
  started_at: at(1),
  sent_at: at(4),
  ends_at: null,
  created_by: 'Ravi Kumar',
  error: null,
  stats: { currency: '₹' },
  ...over,
});

export const personCampaign = (over: Partial<PersonCampaign> = {}): PersonCampaign => {
  const id = over.id ?? 'r1';
  return { id, channel: 'EMAIL', campaign_id: 'c1', title: 'Weekend pods', campaign: campaign(), recipient: recipient({ id }), ...over };
};

export const event = (over: Partial<CampaignEventFields> = {}): CampaignEventFields => ({
  id: 'e1',
  kind: 'OPENED',
  source: 'PIXEL',
  at: at(5),
  url: '',
  platform: '',
  device_type: '',
  os: '',
  browser: '',
  country: '',
  region: '',
  city: '',
  ...over,
});

export const summary = (over: Partial<PersonCampaignSummary> = {}): PersonCampaignSummary => ({
  campaigns: 4,
  sent: 3,
  opened: 2,
  clicked: 1,
  unsubscribed: 0,
  conversions: 1,
  revenue: 1499,
  last_at: at(1),
  by_channel: [
    { channel: 'EMAIL', count: 3 },
    { channel: 'WHATSAPP', count: 1 },
  ],
  ...over,
});

export const page = (rows: PersonCampaign[], over: Partial<PersonCampaignPage> = {}): PersonCampaignPage => ({ rows, total: rows.length, page: 1, page_size: 20, ...over });

/* ── The documents a console writes, and the answers to them ────── */

const CAMPAIGNS = gql`
  query TestCampaigns($user_id: ID!, $channels: [CampaignChannel!], $query: TableQueryInput) {
    campaigns: userCampaigns(user_id: $user_id, channels: $channels, query: $query) { ${PERSON_CAMPAIGN_PAGE_FIELDS} }
  }
`;
const SUMMARY = gql`
  query TestSummary($user_id: ID!) {
    summary: userCampaignSummary(user_id: $user_id) { ${PERSON_CAMPAIGN_SUMMARY_FIELDS} }
  }
`;
const EVENTS = gql`
  query TestEvents($user_id: ID!, $recipient_id: ID!) {
    events: userCampaignEvents(user_id: $user_id, recipient_id: $recipient_id) { ${CAMPAIGN_EVENT_FIELDS} }
  }
`;

export const source: CampaignHistorySource = { campaigns: CAMPAIGNS, summary: SUMMARY, events: EVENTS, person: { user_id: 'u1' } };

const typedCampaign = (one: CampaignFields) => ({
  __typename: 'Campaign',
  ...one,
  audience: { __typename: 'CampaignAudience', ...one.audience },
  stats: { __typename: 'CampaignStats', ...one.stats },
});
const typedRow = (row: PersonCampaign) => ({
  __typename: 'PersonCampaign',
  ...row,
  campaign: row.campaign ? typedCampaign(row.campaign) : null,
  recipient: { __typename: 'CampaignRecipient', ...row.recipient },
});

export const campaignsMock = (value: PersonCampaignPage, channels: string[] | null = null, number = 1): MockedResponse => ({
  request: { query: CAMPAIGNS, variables: { user_id: 'u1', channels, query: { page: number, page_size: 20 } } },
  result: { data: { campaigns: { __typename: 'PersonCampaignPage', ...value, rows: value.rows.map(typedRow) } } },
});
export const summaryMock = (value: PersonCampaignSummary): MockedResponse => ({
  request: { query: SUMMARY, variables: { user_id: 'u1' } },
  result: {
    data: { summary: { __typename: 'PersonCampaignSummary', ...value, by_channel: value.by_channel.map((one) => ({ __typename: 'CampaignChannelCount', ...one })) } },
  },
});
export const eventsMock = (value: CampaignEventFields[], recipientId = 'r1'): MockedResponse => ({
  request: { query: EVENTS, variables: { user_id: 'u1', recipient_id: recipientId } },
  result: { data: { events: value.map((one) => ({ __typename: 'CampaignEvent', ...one })) } },
});

/** The same question, refused or failed instead of answered. */
export const failing = ({ request }: MockedResponse, error: Error): MockedResponse => ({ request, error });
export const refused = ({ request }: MockedResponse): MockedResponse => ({
  request,
  result: { errors: [new GraphQLError('Access Denied', { extensions: { code: 'FORBIDDEN' } })] },
});

/** The admin's date and time settings; none saved unless a test says so. */
export const settingsMock = (settings: Record<string, unknown> | null = null): MockedResponse => ({
  request: { query: PUBLIC_APP_SETTINGS },
  maxUsageCount: Number.POSITIVE_INFINITY,
  result: { data: { publicAppSettings: settings } },
});

/** Mounts a part the way a console does: under Apollo, whose mocks answer at once. */
export const mount = (ui: ReactElement, mocks: MockedResponse[] = [], settings = settingsMock()) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[...mocks, settings]}>
      {ui}
    </MockedProvider>,
  );
