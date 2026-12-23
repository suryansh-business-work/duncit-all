/**
 * The partner drawer's other tabs, each opened from the URL: pods month by
 * month (or a brand's best sellers), the clickstream, logs and issues, and the
 * calls logged; each with what it shows when there is nothing yet.
 */
import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import type { EngagementPartner } from '@duncit/gql-types';
import PartnerDrawer from '../../../src/pages/partners/PartnerDrawer';
import {
  ENGAGEMENT_PARTNER,
  ENGAGEMENT_PARTNER_ACTIVITY,
  ENGAGEMENT_PARTNER_CALLS,
  ENGAGEMENT_PARTNER_ISSUES,
  ENGAGEMENT_PARTNER_PODS,
} from '../../../src/lib/queries';
import { charts } from '../../mocks/charts';
import { partner, renderAt, searchNow } from '../../fixtures';

const id = { id: 'p1' };
const answer = (query: unknown, data: Record<string, unknown>): MockedResponse => ({ request: { query, variables: id } as MockedResponse['request'], result: { data } });

const pods = (over: Record<string, unknown> = {}) =>
  answer(ENGAGEMENT_PARTNER_PODS, {
    engagementPartnerPods: {
      __typename: 'EngagementPartnerPods',
      pods: [
        { __typename: 'EngagementPod', id: 'pod1', title: 'Sunday Sketching', starts_at: '2026-12-14T10:00:00.000Z', completed_at: '2026-12-14T13:00:00.000Z', attendees: 8 },
        { __typename: 'EngagementPod', id: 'pod2', title: 'Pottery Night', starts_at: '2026-12-28T18:00:00.000Z', completed_at: null, attendees: 0 },
      ],
      months: [
        { __typename: 'EngagementPodMonth', month: '2026-11', total: 3, conducted: 2 },
        { __typename: 'EngagementPodMonth', month: '2026-12', total: 4, conducted: 1 },
      ],
      products: [],
      ...over,
    },
  });

const open = (row: EngagementPartner, tab: string, more: MockedResponse[]) => {
  renderAt(<PartnerDrawer partnerId={row.id} onClose={() => undefined} onChanged={() => undefined} />, {
    mocks: [answer(ENGAGEMENT_PARTNER, { engagementPartner: row }), ...more],
    route: `/partners?partner=${row.id}&detail=${tab}`,
  });
};

describe('PartnerDrawer tabs', () => {
  it('charts pods held and run per month and lists the latest, held or not', async () => {
    open(partner(), 'pods', [pods()]);
    const list = within(await screen.findByTestId('partner-pods'));
    expect(charts.bar?.label).toBe('Pods in each of the last 12 months');
    expect(charts.bar?.data.labels).toEqual(['2026-11', '2026-12']);
    expect(charts.bar?.data.datasets.map((set) => [set.label, set.data])).toEqual([
      ['Pods', [3, 4]],
      ['Held', [2, 1]],
    ]);
    expect(charts.bar?.options.plugins.legend.display).toBe(true);
    expect(charts.bar?.options.plugins.tooltip.callbacks.label({ dataset: { label: 'Pods' }, parsed: { y: 1200 } })).toBe('Pods: 1,200');
    expect(charts.bar?.options.plugins.tooltip.callbacks.label({ dataset: {}, parsed: {} })).toBe(': 0');
    expect(list.getByText('Sunday Sketching').closest('li')).toHaveTextContent('Held');
    expect(list.getByText(/8 attendees/)).toBeInTheDocument();
    expect(list.getByText('Pottery Night').closest('li')).toHaveTextContent('Not held yet');
  });

  it('says there are no pods yet', async () => {
    open(partner(), 'pods', [pods({ pods: [], months: [] })]);
    expect(await screen.findByTestId('partner-pods-empty')).toHaveTextContent('No pods yet.');
  });

  it('lists a Partner Brand’s best sellers instead, or says nothing sold', async () => {
    const brand = partner({ kind: 'BRAND' });
    open(brand, 'pods', [
      pods({ pods: [], products: [{ __typename: 'EngagementProduct', id: 'pr1', name: 'Clay kit', units: 40, revenue: 12000 }] }),
    ]);
    expect(await screen.findByText('Clay kit')).toBeInTheDocument();
    expect(screen.getByText('40 units · ₹12,000')).toBeInTheDocument();
    expect(charts.bar).toBeNull();
  });

  it('says a brand has sold nothing yet', async () => {
    open(partner({ kind: 'BRAND' }), 'pods', [pods({ pods: [] })]);
    expect(await screen.findByTestId('partner-products-empty')).toHaveTextContent('Nothing sold yet.');
  });

  it('shows the clickstream: events per day, top screens, sessions and the latest events', async () => {
    open(partner(), 'activity', [
      answer(ENGAGEMENT_PARTNER_ACTIVITY, {
        engagementPartnerActivity: {
          __typename: 'EngagementPartnerActivity',
          events: [
            { __typename: 'EngagementEvent', id: 'e1', type: 'click', name: 'book_pod', screen: 'PodDetails', platform: 'ANDROID', at: '2026-12-20T10:00:00.000Z' },
            { __typename: 'EngagementEvent', id: 'e2', type: 'click', name: '', screen: '', platform: '', at: null },
          ],
          sessions: [
            { __typename: 'EngagementSession', id: 's1', started_at: '2026-12-20T09:55:00.000Z', ended_at: null, events: 12, clicks: 5, errors: 1, platform: '' },
          ],
          days: [
            { __typename: 'EngagementDay', date: '2026-12-19', events: 0 },
            { __typename: 'EngagementDay', date: '2026-12-20', events: 12 },
          ],
          top_screens: [{ __typename: 'EngagementScreen', screen: 'PodDetails', views: 1500 }],
        },
      }),
    ]);
    const events = within(await screen.findByTestId('partner-events'));
    expect(charts.bar?.label).toBe('Clickstream events in each of the last 30 days');
    expect(charts.bar?.data.datasets[0].data).toEqual([0, 12]);
    expect(charts.bar?.options.plugins.legend.display).toBe(false);
    expect(screen.getByText('1,500 views')).toBeInTheDocument();
    expect(within(screen.getByTestId('partner-sessions')).getByText(/· None · 12 events · 5 clicks · 1 errors$/)).toBeInTheDocument();
    expect(events.getByText('book_pod')).toBeInTheDocument();
    expect(events.getByText(/ANDROID · PodDetails$/)).toBeInTheDocument();
    expect(events.getByText('Unnamed event')).toBeInTheDocument();
    expect(events.getByText('Never · None · None')).toBeInTheDocument();
  });

  it('says no clickstream is recorded', async () => {
    open(partner(), 'activity', [
      answer(ENGAGEMENT_PARTNER_ACTIVITY, {
        engagementPartnerActivity: { __typename: 'EngagementPartnerActivity', events: [], sessions: [], days: [], top_screens: [] },
      }),
    ]);
    expect(await screen.findByTestId('partner-events-empty')).toHaveTextContent('No clickstream recorded.');
  });

  it('lists app errors and warnings, support tickets and problem reports', async () => {
    open(partner(), 'issues', [
      answer(ENGAGEMENT_PARTNER_ISSUES, {
        engagementPartnerIssues: {
          __typename: 'EngagementPartnerIssues',
          logs: [
            { __typename: 'EngagementLog', id: 'l1', level: 'error', page: '/pods', component: 'PodCard', platform: 'web', message: 'Payment failed for [email]', at: '2026-12-20T10:00:00.000Z' },
            { __typename: 'EngagementLog', id: 'l2', level: 'warn', page: '', component: 'Checkout', platform: '', message: 'Slow load', at: null },
            { __typename: 'EngagementLog', id: 'l3', level: 'warn', page: '', component: '', platform: 'ios', message: 'Retrying', at: null },
          ],
          tickets: [
            { __typename: 'EngagementTicket', id: 't1', subject: 'Payout late', status: 'OPEN', priority: 'HIGH', category: 'PAYOUT', created_at: null, last_message_at: null },
          ],
          reports: [
            { __typename: 'EngagementReport', id: 'r1', impact: 'MAJOR', status: 'NEW', message: 'App crashes on open', page_url: '/', created_at: null },
          ],
        },
      }),
    ]);
    const logs = within(await screen.findByTestId('partner-logs'));
    expect(logs.getByText('Payment failed for [email]').closest('li')).toHaveTextContent('error');
    expect(logs.getByText(/web · \/pods$/)).toBeInTheDocument();
    expect(logs.getByText('Never · None · Checkout')).toBeInTheDocument();
    expect(logs.getByText('Never · ios · None')).toBeInTheDocument();
    expect(within(screen.getByTestId('partner-tickets')).getByText('Never · OPEN · HIGH')).toBeInTheDocument();
    expect(within(screen.getByTestId('partner-reports')).getByText('Never · MAJOR · NEW')).toBeInTheDocument();
  });

  it('says there were no issues', async () => {
    open(partner(), 'issues', [
      answer(ENGAGEMENT_PARTNER_ISSUES, { engagementPartnerIssues: { __typename: 'EngagementPartnerIssues', logs: [], tickets: [], reports: [] } }),
    ]);
    expect(await screen.findByTestId('partner-logs-empty')).toHaveTextContent('Nothing here.');
    expect(screen.getByTestId('partner-reports-empty')).toBeInTheDocument();
  });

  it('lists the calls with how they went, how long, who logged them and the recording', async () => {
    const call = (over: Record<string, unknown>) => ({
      __typename: 'EngagementCall',
      type: 'CALL',
      target: '+919800000001',
      notes: '',
      duration_seconds: 0,
      recording_url: '',
      created_at: null,
      by: 'Riya',
      ...over,
    });
    open(partner(), 'calls', [
      answer(ENGAGEMENT_PARTNER_CALLS, {
        engagementPartnerCalls: [
          call({ id: 'c1', status: 'CALL_BACK', notes: 'After Diwali', duration_seconds: 300 }),
          call({ id: 'c2', status: 'completed', recording_url: 'https://calls.example.com/c2.mp3' }),
        ],
      }),
    ]);
    const calls = within(await screen.findByTestId('partner-calls'));
    expect(calls.getByText('Asked to call back · 5 min · After Diwali')).toBeInTheDocument();
    expect(calls.getByText('completed')).toBeInTheDocument();
    expect(calls.getAllByText('Never · by Riya')).toHaveLength(2);
    expect(calls.getByRole('link', { name: 'Play recording' })).toHaveAttribute('href', 'https://calls.example.com/c2.mp3');
  });

  it('says no calls are logged, and a tab that cannot load says so', async () => {
    open(partner(), 'calls', [answer(ENGAGEMENT_PARTNER_CALLS, { engagementPartnerCalls: [] })]);
    expect(await screen.findByTestId('partner-calls-empty')).toHaveTextContent('No calls logged yet.');
    fireEvent.click(screen.getByRole('tab', { name: 'Logs and issues' }));
    await waitFor(() => expect(searchNow(screen.getByTestId).get('detail')).toBe('issues'));
    expect(await screen.findByTestId('query-guard-error')).toBeInTheDocument();
  });
});
