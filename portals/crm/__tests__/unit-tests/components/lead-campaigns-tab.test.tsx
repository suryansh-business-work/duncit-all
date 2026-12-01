import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError, validate, type DocumentNode } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import { useTranslation } from '@duncit/shell';
import { LEAD_CAMPAIGN_EVENTS, LEAD_CAMPAIGN_SUMMARY, LEAD_CAMPAIGNS } from '@/api/leadCampaigns.gql';
import type { CrmLeadEntityType } from '@/api/crm.types';
import type { CommunityLead, CreatorLead } from '@/api/prospectLeads.types';
import { leadCampaignsTab } from '@/components/leadCampaignsTab';
import LeadTabs, { type LeadTab } from '@/components/LeadTabs';
import { WA_PROFILE_PICTURE } from '@/components/wa-shared/waOps.gql';
import { buildEcommLeadTabs } from '@/pages/ecomm-leads/ecommLeadTabs';
import { buildHostLeadTabs } from '@/pages/host-leads/HostLeadDetailPage/buildHostLeadTabs';
import { buildProspectLeadTabs } from '@/pages/prospect-leads/prospectLeadTabs';
import UserLeadDetailPage from '@/pages/user-leads/UserLeadDetailPage';
import { WA_LEAD_DETAIL } from '@/pages/user-leads/waLeads.gql';
import { buildVenueLeadTabs } from '@/pages/venue-leads/VenueLeadDetailPage/buildVenueLeadTabs';
import { ecommLead, hostLead, venueLead } from '../fixtures/leads';
import { leadDetail } from '../fixtures/waLeads';
import { renderWithApollo } from '../helpers/renderWithApollo';
import { schemaMockLink, serverSchema } from '../schema-mock';

const AT = '2026-11-20T10:00:00.000Z';

/** One email campaign of a lead, as the server answers it. */
const row = (id: string, title: string, over: Record<string, unknown> = {}) => ({
  __typename: 'PersonCampaign',
  id,
  channel: 'EMAIL',
  campaign_id: `c-${id}`,
  title,
  campaign: {
    __typename: 'Campaign',
    id: `c-${id}`,
    description: '',
    state: 'SENT',
    audience: { __typename: 'CampaignAudience', kind: 'LIST', name: 'Pune venues' },
    scheduled_at: null,
    started_at: AT,
    sent_at: AT,
    ends_at: null,
    created_by: 'Ravi Kumar',
    error: null,
    stats: { __typename: 'CampaignStats', currency: '₹' },
  },
  recipient: {
    __typename: 'CampaignRecipient',
    id,
    person_type: 'VENUE_LEAD',
    address: 'owner@grandhall.in',
    status: 'SENT',
    reason_code: null,
    reason: '',
    sent_at: AT,
    delivered_at: AT,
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
    created_at: AT,
    ...over,
  },
});

const campaignsMock = (lead_type: string, lead_id: string, rows: unknown[]): MockedResponse => ({
  request: { query: LEAD_CAMPAIGNS, variables: { lead_type, lead_id, channels: null, query: { page: 1, page_size: 20 } } },
  result: { data: { campaigns: { __typename: 'PersonCampaignPage', rows, total: rows.length, page: 1, page_size: 20 } } },
});
const summaryMock = (lead_type: string, lead_id: string, campaigns: number): MockedResponse => ({
  request: { query: LEAD_CAMPAIGN_SUMMARY, variables: { lead_type, lead_id } },
  result: {
    data: {
      summary: {
        __typename: 'PersonCampaignSummary',
        campaigns,
        sent: campaigns,
        opened: 0,
        clicked: 0,
        unsubscribed: 0,
        conversions: 0,
        revenue: 0,
        last_at: campaigns ? AT : null,
        by_channel: campaigns ? [{ __typename: 'CampaignChannelCount', channel: 'EMAIL', count: campaigns }] : [],
      },
    },
  },
});

function CampaignsOf({ entity, id }: Readonly<{ entity: CrmLeadEntityType; id: string }>) {
  const { t } = useTranslation();
  return <LeadTabs tabs={[leadCampaignsTab(entity, id, t)]} />;
}

const KINDS: CrmLeadEntityType[] = ['VENUE_LEAD', 'HOST_LEAD', 'ECOMM_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD'];

describe('the campaigns of a lead', () => {
  it('are asked for with documents the API has', () => {
    const schema = serverSchema();
    if (!schema) throw new Error('the server schema could not be read');
    for (const document of [LEAD_CAMPAIGNS, LEAD_CAMPAIGN_SUMMARY, LEAD_CAMPAIGN_EVENTS] as DocumentNode[]) {
      expect(validate(schema, document).map((error) => error.message)).toEqual([]);
    }
  });

  it.each(KINDS)('are its own, for a %s', async (entity) => {
    renderWithApollo(<CampaignsOf entity={entity} id="lead-1" />, [campaignsMock(entity, 'lead-1', [row('r1', 'Host with us')]), summaryMock(entity, 'lead-1', 1)]);
    expect(screen.getByRole('tab', { name: 'Campaigns' })).toHaveAttribute('data-testid', 'lead-tab-campaigns');
    expect(await screen.findByText('Host with us')).toBeInTheDocument();
    expect(await screen.findByTestId('campaign-summary-campaigns')).toHaveTextContent('Campaigns11 sent');
  });

  it('open to everything the lead did with one', async () => {
    const events: MockedResponse = {
      request: { query: LEAD_CAMPAIGN_EVENTS, variables: { lead_type: 'VENUE_LEAD', lead_id: 'lead-1', recipient_id: 'r1' } },
      result: {
        data: {
          events: [
            {
              __typename: 'CampaignEvent', id: 'e1', kind: 'CLICKED', source: 'LINK', at: AT, url: 'https://duncit.com/partners',
              platform: '', device_type: 'DESKTOP', os: 'Windows', browser: 'Edge', country: 'IN', region: 'MH', city: 'Pune',
            },
          ],
        },
      },
    };
    const clicked = { opened_at: AT, open_count: 1, clicked_at: AT, click_count: 1 };
    renderWithApollo(<CampaignsOf entity="VENUE_LEAD" id="lead-1" />, [campaignsMock('VENUE_LEAD', 'lead-1', [row('r1', 'Host with us', clicked)]), summaryMock('VENUE_LEAD', 'lead-1', 1), events]);
    fireEvent.click(await screen.findByRole('button', { name: /Host with us/ }));
    const opened = within(screen.getByTestId('campaign-row-r1'));
    expect(opened.getByTestId('campaign-fact-person')).toHaveTextContent('Venue lead');
    expect(await opened.findByRole('region', { name: 'Links they clicked' })).toHaveTextContent('https://duncit.com/partners');
    expect(opened.getByTestId('campaign-step-CLICKED')).toHaveTextContent('Computer · Windows · Edge · Pune, MH, IN');
  });

  it('are refused to somebody without CRM access', async () => {
    const refused = { errors: [new GraphQLError('Access Denied', { extensions: { code: 'FORBIDDEN' } })] };
    renderWithApollo(<CampaignsOf entity="HOST_LEAD" id="lead-1" />, [
      { ...campaignsMock('HOST_LEAD', 'lead-1', []), result: refused },
      { ...summaryMock('HOST_LEAD', 'lead-1', 0), result: refused },
    ]);
    expect(await screen.findByText('You cannot see this person’s campaigns')).toBeInTheDocument();
  });

  it('draw whatever the API can answer', async () => {
    const { container } = render(
      <MockedProvider mocks={[]} link={schemaMockLink()}>
        <MemoryRouter>
          <CampaignsOf entity="ECOMM_LEAD" id="lead-1" />
        </MemoryRouter>
      </MockedProvider>,
    );
    await waitFor(() => expect(container.querySelectorAll('[data-testid^="campaign-row-"]').length).toBeGreaterThan(0));
    fireEvent.click(within(screen.getByRole('list', { name: 'Campaigns of this person' })).getAllByRole('button')[0]);
    expect(await screen.findByTestId('campaign-timeline')).toBeInTheDocument();
  });
});

describe('where the tab is', () => {
  const t = (key: string) => key;
  const prospect = { id: 'p1', contacts: [], social_links: [], services_offered: [], activity_log: [], dynamic_values_json: '{}' } as unknown as CreatorLead & CommunityLead;
  const tabs: Record<string, LeadTab[]> = {
    venue: buildVenueLeadTabs({ lead: venueLead(), t, navigate: () => undefined, followUpLabel: '' }),
    host: buildHostLeadTabs({ lead: hostLead(), t, followUpLabel: '', preferredDate: null }),
    ecomm: buildEcommLeadTabs(ecommLead(), t),
    creator: buildProspectLeadTabs('CREATOR_LEAD', prospect, 'Riya', t),
    community: buildProspectLeadTabs('COMMUNITY_LEAD', prospect, 'Trail Runners', t),
  };

  it.each(Object.keys(tabs))('on a %s lead it comes right before Communications', (kind) => {
    const values = tabs[kind].map((tab) => tab.value);
    expect(values.filter((value) => value === 'campaigns')).toHaveLength(1);
    expect(values.indexOf('campaigns')).toBe(values.indexOf('communications') - 1);
  });

  it('on a WhatsApp lead it shows that lead’s campaigns', async () => {
    renderWithApollo(
      <UserLeadDetailPage />,
      [
        { request: { query: WA_LEAD_DETAIL, variables: { id: 'l1' } }, maxUsageCount: 5, result: { data: { waUserLead: { __typename: 'WaUserLead', ...leadDetail() } } } },
        { request: { query: WA_PROFILE_PICTURE, variables: () => true }, maxUsageCount: 5, result: { data: { waProfilePicture: null } } },
        campaignsMock('WA_USER_LEAD', 'l1', [row('r9', 'Sunday walk', { person_type: 'WA_USER_LEAD', address: '+919876543210' })]),
        summaryMock('WA_USER_LEAD', 'l1', 1),
      ],
      { route: '/user-leads/l1', path: '/user-leads/:id' },
    );
    const names = (await screen.findAllByRole('tab')).map((tab) => tab.textContent);
    expect(names.slice(0, 5)).toEqual(['Overview', 'Messages', 'AI insight', 'Campaigns', 'Edit']);
    fireEvent.click(screen.getByRole('tab', { name: 'Campaigns' }));
    expect(await screen.findByText('Sunday walk')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('selectedtab=campaigns');
  });
});
