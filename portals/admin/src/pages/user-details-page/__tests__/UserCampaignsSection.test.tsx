import { describe, expect, it } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { GraphQLError, validate, type DocumentNode } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { argumentsAt, fieldsAt, operationOf, variablesOf } from '../../../__tests__/gql-contract';
import { serverSchema } from '../../../__tests__/schema-mock';
import UserCampaignsSection from '../UserCampaignsSection';
import { USER_CAMPAIGN_EVENTS, USER_CAMPAIGN_SUMMARY, USER_CAMPAIGNS } from '../UserCampaignsSection/queries';
import { renderWithProviders } from './testkit';

const AT = '2026-11-20T10:00:00.000Z';
const USER_ID = 'u-1';

const row = {
  __typename: 'PersonCampaign',
  id: 'r1',
  channel: 'EMAIL',
  campaign_id: 'c1',
  title: 'Weekend pods in Pune',
  campaign: {
    __typename: 'Campaign',
    id: 'c1',
    description: '',
    state: 'SENT',
    audience: { __typename: 'CampaignAudience', kind: 'LIST', name: 'Pune members' },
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
    id: 'r1',
    person_type: 'USER',
    address: 'riya@example.com',
    status: 'SENT',
    reason_code: null,
    reason: '',
    sent_at: AT,
    delivered_at: AT,
    opened_at: AT,
    open_count: 2,
    clicked_at: null,
    click_count: 0,
    replied_at: null,
    dismissed_at: null,
    unsubscribed_at: null,
    conversions: 1,
    revenue: 1499,
    cost: 0,
    created_at: AT,
  },
};

const campaigns = (result?: MockedResponse['result']): MockedResponse => ({
  request: { query: USER_CAMPAIGNS, variables: { user_id: USER_ID, channels: null, query: { page: 1, page_size: 20 } } },
  result: result ?? { data: { campaigns: { __typename: 'PersonCampaignPage', rows: [row], total: 1, page: 1, page_size: 20 } } },
});
const summary = (result?: MockedResponse['result']): MockedResponse => ({
  request: { query: USER_CAMPAIGN_SUMMARY, variables: { user_id: USER_ID } },
  result: result ?? {
    data: {
      summary: {
        __typename: 'PersonCampaignSummary',
        campaigns: 1,
        sent: 1,
        opened: 1,
        clicked: 0,
        unsubscribed: 0,
        conversions: 1,
        revenue: 1499,
        last_at: AT,
        by_channel: [{ __typename: 'CampaignChannelCount', channel: 'EMAIL', count: 1 }],
      },
    },
  },
});

describe('the documents', () => {
  it('are what the API has', () => {
    const schema = serverSchema();
    if (!schema) throw new Error('the server schema could not be read');
    for (const document of [USER_CAMPAIGNS, USER_CAMPAIGN_SUMMARY, USER_CAMPAIGN_EVENTS] as DocumentNode[]) {
      expect(validate(schema, document).map((error) => error.message)).toEqual([]);
    }
  });

  it('ask about one account, and for what it did only campaign by campaign', () => {
    expect(operationOf(USER_CAMPAIGNS)).toEqual({ name: 'AdminUserCampaigns', type: 'query' });
    expect(variablesOf(USER_CAMPAIGNS)).toEqual({ user_id: 'ID!', channels: '[CampaignChannel!]', query: 'TableQueryInput' });
    expect(argumentsAt(USER_CAMPAIGNS, 'campaigns')).toEqual({ user_id: '$user_id', channels: '$channels', query: '$query' });
    expect(fieldsAt(USER_CAMPAIGNS, 'campaigns', 'rows')).not.toContain('events');
    expect(variablesOf(USER_CAMPAIGN_SUMMARY)).toEqual({ user_id: 'ID!' });
    expect(variablesOf(USER_CAMPAIGN_EVENTS)).toEqual({ user_id: 'ID!', recipient_id: 'ID!' });
  });
});

describe('UserCampaignsSection', () => {
  it('shows the account’s campaigns and opens one to what they did with it', async () => {
    const events: MockedResponse = {
      request: { query: USER_CAMPAIGN_EVENTS, variables: { user_id: USER_ID, recipient_id: 'r1' } },
      result: {
        data: {
          events: [
            {
              __typename: 'CampaignEvent', id: 'e1', kind: 'OPENED', source: 'PIXEL', at: AT, url: '',
              platform: '', device_type: 'MOBILE', os: 'Android', browser: 'Gmail', country: 'IN', region: 'MH', city: 'Pune',
            },
          ],
        },
      },
    };
    renderWithProviders(<UserCampaignsSection userId={USER_ID} />, { mocks: [campaigns(), summary(), events] });

    fireEvent.click(await screen.findByRole('button', { name: /Weekend pods in Pune/ }));
    const opened = within(screen.getByTestId('campaign-row-r1'));
    expect(opened.getByTestId('campaign-fact-address')).toHaveTextContent('riya@example.com');
    expect(opened.getByTestId('campaign-fact-revenue')).toHaveTextContent('₹1,499.00');
    expect(await opened.findByTestId('campaign-step-OPENED')).toHaveTextContent('Phone · Android · Gmail · Pune, MH, IN');
    expect(screen.getByTestId('campaign-summary-opened')).toHaveTextContent('100% of sent');
  });

  it('tells a seat the server refuses, such as another city’s admin, instead of failing', async () => {
    const refused = { errors: [new GraphQLError('Out of city scope', { extensions: { code: 'FORBIDDEN' } })] };
    renderWithProviders(<UserCampaignsSection userId={USER_ID} />, { mocks: [campaigns(refused), summary(refused)] });
    expect(await screen.findByText('You cannot see this person’s campaigns')).toBeInTheDocument();
    expect(screen.queryByText('Out of city scope')).toBeNull();
  });
});
