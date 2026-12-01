import type { ComponentType } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderCampaigns, whereabouts } from '../campaign-testkit';
import {
  campaignActionMock,
  campaignDetailMock,
  crmAudienceFieldsMock,
  deleteCampaignMock,
  makeCampaign,
  makeCampaignDetail,
  makeCampaignLink,
  makeCampaignSnapshot,
  makeCampaignStats,
  makePostCampaign,
} from '../mocks';
import { __setTableRows, tableById } from './table-mock';

vi.mock('@duncit/table', () => import('./table-mock'));
interface ChartData {
  labels: string[];
  datasets: { label: string; data: number[] }[];
}
vi.mock('react-chartjs-2', () => {
  const Chart = ({ data, 'aria-label': label }: { data: ChartData; 'aria-label': string }) => (
    <div role="img" aria-label={label} data-labels={JSON.stringify(data.labels)} data-series={JSON.stringify(data.datasets.map((set) => [set.label, set.data]))} />
  );
  return { Line: Chart, Bar: Chart };
});
const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));
// What a channel has of its own is the registry's to say; here email has a Content tab and Instagram adds to the overview.
vi.mock('../../src/pages/campaigns/registry', () => {
  const Content: ComponentType<{ campaignId: string }> = ({ campaignId }) => <div>{`content of ${campaignId}`}</div>;
  const Overview: ComponentType<{ campaignId: string }> = ({ campaignId }) => <div>{`insights of ${campaignId}`}</div>;
  const screens: Record<string, object> = { EMAIL: { Content }, INSTAGRAM: { Overview } };
  return { screensOf: (channel: string) => screens[channel] ?? {}, hasWizard: (channel: string) => channel === 'EMAIL' };
});

const userCtx = vi.hoisted(() => ({ roles: ['MARKETING_MANAGER'] as string[] }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: userCtx.roles } }),
}));

import CampaignDetailPage from '../../src/pages/campaigns/detail/CampaignDetailPage';
import { PAUSE_CAMPAIGN, type CampaignDetail, type CampaignRow } from '../../src/pages/campaigns/queries';
import type { CampaignChannel } from '../../src/pages/campaigns/channels';

const renderDetail = (mocks: MockedResponse[], { tab = '', channel = 'EMAIL' as CampaignChannel } = {}) => {
  const search = tab && `?selectedtab=${tab}`;
  return renderCampaigns(<CampaignDetailPage channel={channel} />, { mocks, entry: `/campaigns/email/c1${search}`, path: '/campaigns/email/:id' });
};

const detailOf = (campaign: Partial<CampaignRow>, over: Partial<CampaignDetail> = {}) => makeCampaignDetail({ campaign: makeCampaign(campaign), ...over });
const shown = () => screen.findByTestId('campaign-detail');

beforeEach(() => {
  __setTableRows([]);
  userCtx.roles = ['MARKETING_MANAGER'];
});

afterEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe('one campaign', () => {
  it('says what it is, where it stands, who it is for and when', async () => {
    const onRequest = vi.fn();
    renderDetail([campaignDetailMock(detailOf({ ends_at: '2026-12-01T04:30:00.000Z' }), { onRequest })]);
    expect(await screen.findByRole('heading', { name: 'Diwali offer', level: 1 })).toBeInTheDocument();
    expect(onRequest).toHaveBeenCalledWith({ channel: 'EMAIL', id: 'c1' });
    expect(screen.getByText('Early booking for members')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Email' })).toHaveAttribute('href', '/campaigns/email');
    expect(screen.getByRole('link', { name: 'Pune regulars · In-App Audience' })).toHaveAttribute('href', '/audience/l1');
    const facts = screen.getByTestId('campaign-facts');
    expect(facts).toHaveTextContent('Scheduled for—');
    expect(facts).toHaveTextContent('Started20 Nov 2026 · 10:00');
    expect(facts).toHaveTextContent('Finished20 Nov 2026 · 10:30');
    expect(facts).toHaveTextContent('Ends1 Dec 2026 · 10:00');
    expect(facts).toHaveTextContent('Created byAsha Rao');
  });

  it('names a ready-made audience without a link, and leaves out what it does not have', async () => {
    renderDetail([campaignDetailMock(detailOf({ description: '', created_by: '', audience: { kind: 'ALL_USERS', list_id: null, name: '', list_kind: null, list_mode: null } }))]);
    await shown();
    const facts = screen.getByTestId('campaign-facts');
    expect(facts).toHaveTextContent('AudienceEvery active Duncit account');
    expect(facts).toHaveTextContent('Created by—');
    expect(facts).not.toHaveTextContent('Ends');
    expect(within(facts).queryByRole('link')).not.toBeInTheDocument();
  });

  it('goes back to its channel’s list', async () => {
    renderDetail([campaignDetailMock()]);
    await shown();
    fireEvent.click(screen.getByRole('button', { name: 'Back to the campaigns' }));
    expect(whereabouts()).toBe('/campaigns/email');
  });

  it('that cannot be read says why', async () => {
    renderDetail([campaignDetailMock(undefined, { failWith: 'Campaign not found' })]);
    expect(await screen.findByText('Campaign not found')).toBeInTheDocument();
  });
});

describe('what went wrong, and what it waits for', () => {
  it.each([
    [{ error: 'The mailbox refused it' }, 'The mailbox refused it'],
    [{ hold_until: '2026-11-21T03:30:00.000Z', hold_reason: 'QUIET_HOURS' }, 'Waiting for quiet hours to end, at 21 Nov 2026 · 09:00.'],
    [{ hold_until: '2026-11-21T03:30:00.000Z', hold_reason: 'WALLET' }, 'Waiting until 21 Nov 2026 · 09:00.'],
    [{ state: 'SENDING', stats: makeCampaignStats({ pending: 1200 }) }, 'Going out now. 1,200 people left.'],
    [{ state: 'SENDING', stats: makeCampaignStats({ pending: 1 }) }, 'Going out now. 1 person left.'],
    [makePostCampaign({ state: 'SENDING' }), 'Going out now. 3 posts are out.'],
    [makePostCampaign({ state: 'SENDING', stats: makeCampaignStats({ sent: 1 }) }), 'Going out now. 1 post is out.'],
  ] as [Partial<CampaignRow>, string][])('%j: %s', async (campaign, text) => {
    renderDetail([campaignDetailMock(detailOf(campaign))]);
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('is a reviewer’s yes, with the way there for whoever may give it', async () => {
    renderDetail([campaignDetailMock(detailOf(makePostCampaign({ state: 'SCHEDULED', hold_reason: 'APPROVAL' })))]);
    expect(await screen.findByText(/Waiting for a reviewer to say yes\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Approvals' })).toHaveAttribute('href', '/approvals');
  });

  it('is a reviewer’s yes, and nothing more to an editor', async () => {
    userCtx.roles = ['MARKETING_EDITOR'];
    renderDetail([campaignDetailMock(detailOf(makePostCampaign({ state: 'SCHEDULED', hold_reason: 'APPROVAL' })))]);
    expect(await screen.findByText(/Waiting for a reviewer to say yes\./)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open Approvals' })).not.toBeInTheDocument();
  });
});

describe('what can be done with it', () => {
  it('is offered as its state allows, asked about and then shown', async () => {
    const read = vi.fn();
    renderDetail([
      campaignDetailMock(detailOf({ state: 'SENDING', actions: ['PAUSE', 'CANCEL', 'DUPLICATE'] }), { onRequest: read, times: 1 }),
      campaignActionMock(PAUSE_CAMPAIGN, 'pauseCampaign', makeCampaign({ state: 'PAUSED', actions: ['RESUME', 'CANCEL', 'DUPLICATE'] })),
      campaignDetailMock(detailOf({ state: 'PAUSED', actions: ['RESUME', 'CANCEL', 'DUPLICATE'] }), { onRequest: read }),
    ]);
    await shown();
    const actions = screen.getByRole('group', { name: 'Actions for Diwali offer' });
    expect(within(actions).getAllByRole('button').map((button) => button.textContent)).toEqual(['Pause', 'Cancel campaign', 'Duplicate']);
    fireEvent.click(within(actions).getByRole('button', { name: 'Pause' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Pause' }));
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Campaign paused.'));
    expect(await screen.findByRole('button', { name: 'Resume' })).toBeInTheDocument();
    // The rest of the page is read again too.
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
  });

  it('still shows it as it was when reading it again fails', async () => {
    renderDetail([
      campaignDetailMock(detailOf({ state: 'SENDING', actions: ['PAUSE'] }), { times: 1 }),
      campaignActionMock(PAUSE_CAMPAIGN, 'pauseCampaign', makeCampaign({ state: 'PAUSED', actions: ['RESUME'] })),
      campaignDetailMock(undefined, { failWith: 'Away' }),
    ]);
    await shown();
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Pause' }));
    expect(await screen.findByRole('button', { name: 'Resume' })).toBeInTheDocument();
    expect(screen.queryByText('Away')).not.toBeInTheDocument();
  });

  it('leaves for the list once it is deleted', async () => {
    renderDetail([campaignDetailMock(detailOf({ state: 'DRAFT', actions: ['DELETE'] })), deleteCampaignMock()]);
    await shown();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/email'));
  });
});

describe('a campaign that is going out', () => {
  it('is read again every ten seconds, and left alone once it has gone', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const read = vi.fn();
    renderDetail([
      campaignDetailMock(detailOf({ state: 'SENDING', actions: [], stats: makeCampaignStats({ sent: 10 }) }), { onRequest: read, times: 1 }),
      campaignDetailMock(detailOf({ state: 'SENT', actions: [], stats: makeCampaignStats({ sent: 900 }) }), { onRequest: read }),
    ]);
    await waitFor(() => expect(screen.getByText(/Going out now/)).toBeInTheDocument());
    await act(() => vi.advanceTimersByTimeAsync(10_500));
    await waitFor(() => expect(screen.queryByText(/Going out now/)).not.toBeInTheDocument());
    expect(read).toHaveBeenCalledTimes(2);
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(read).toHaveBeenCalledTimes(2);
  });
});

describe('the overview', () => {
  it('shows how far it got, each stage against the one before', async () => {
    renderDetail([campaignDetailMock()]);
    await shown();
    expect(screen.getByTestId('funnel-total')).toHaveTextContent('Audience1,284');
    expect(screen.getByTestId('funnel-reachable')).toHaveTextContent('Reach91271% of Audience');
    expect(screen.getByTestId('funnel-opened')).toHaveTextContent('Opened44050% of Delivered');
    expect(screen.getByTestId('funnel-conversions')).toHaveTextContent('Conversions1112.5% of Clicked');
    expect(screen.getByTestId('kpi-opens')).toHaveTextContent('610');
    expect(screen.getByTestId('kpi-machine')).toHaveTextContent('35');
    expect(screen.getByTestId('kpi-revenue')).toHaveTextContent('₹5,499.50');
  });

  it('shows what posts did: who follows, who saw, who followed a link', async () => {
    renderDetail([campaignDetailMock(detailOf(makePostCampaign()))], { channel: 'INSTAGRAM' });
    await shown();
    expect(screen.getByTestId('funnel-total')).toHaveTextContent('Followers8,000');
    // Posts are seen by more people than follow the account: the bar is full and the share says so.
    const reached = screen.getByTestId('funnel-opened');
    expect(reached).toHaveTextContent('Reached12,400155% of Followers');
    expect(reached.lastElementChild?.firstElementChild).toHaveStyle({ width: '100%' });
    expect(screen.getByTestId('funnel-clicked')).toHaveTextContent('Clicked3102.5% of Reached');
    expect(screen.queryByTestId('funnel-delivered')).not.toBeInTheDocument();
    expect(screen.getByTestId('kpi-sent')).toHaveTextContent('Posts out3');
    // Views and comments are the network's to say: its own panel has them, or why it does not.
    expect(screen.queryByTestId('kpi-opens')).not.toBeInTheDocument();
    expect(screen.queryByTestId('kpi-replied')).not.toBeInTheDocument();
    expect(screen.getByTestId('kpi-revenue')).toHaveTextContent('₹5,988.00');
    for (const key of ['unsubscribed', 'skipped', 'machine', 'cost']) expect(screen.queryByTestId(`kpi-${key}`)).not.toBeInTheDocument();
    const chart = screen.getByRole('img', { name: 'Views and clicks over time' });
    expect((JSON.parse(chart.dataset.series ?? '') as [string, number[]][]).map(([label]) => label)).toEqual(['Views', 'Clicked']);
  });

  it('is drawn empty for a campaign nobody was in', async () => {
    renderDetail([campaignDetailMock(detailOf({ stats: makeCampaignStats({ total: 0, reachable: 0, sent: 0, delivered: 0, opened: 0, clicked: 0, conversions: 0 }) }))]);
    await shown();
    const reach = screen.getByTestId('funnel-reachable');
    expect(reach).toHaveTextContent('Reach0— of Audience');
    expect(reach.lastElementChild?.firstElementChild).toHaveStyle({ width: '0%' });
  });

  it('shows when it was opened and clicked, the quiet hours too', async () => {
    renderDetail([campaignDetailMock()]);
    const chart = await screen.findByRole('img', { name: 'Opens and clicks over time' });
    expect(JSON.parse(chart.dataset.labels ?? '')).toEqual(['20 Nov 2026 09:00', '20 Nov 2026 10:00', '20 Nov 2026 11:00', '20 Nov 2026 12:00']);
    expect(JSON.parse(chart.dataset.series ?? '')).toEqual([
      ['Opened', [0, 200, 0, 240]],
      ['Clicked', [0, 40, 0, 48]],
    ]);
  });

  it('adds deliveries where the channel reports them', async () => {
    renderDetail([campaignDetailMock(makeCampaignDetail({ timeline_unit: 'DAY', timeline: [{ at: '2026-11-20', opened: 1, clicked: 1, delivered: 3 }] }))]);
    const chart = await screen.findByRole('img', { name: 'Opens and clicks over time' });
    expect((JSON.parse(chart.dataset.series ?? '') as [string, number[]][]).at(-1)).toEqual(['Delivered', [0, 3]]);
  });

  it('shows the best hours as a table, the busiest in full colour', async () => {
    renderDetail([campaignDetailMock()]);
    expect(await screen.findByTestId('heatmap-best')).toHaveTextContent('Busiest: Fri, 10:00');
    expect(screen.getByRole('table', { name: 'Best hours' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Fri 10:00: 200' })).toHaveAttribute('data-share', '1.00');
    expect(screen.getByRole('cell', { name: 'Sun 18:00: 50' })).toHaveAttribute('data-share', '0.25');
    expect(screen.getByRole('cell', { name: 'Mon 03:00: 0' })).toHaveAttribute('data-share', '0.00');
  });

  it('shows where and on what, and the links that were followed most', async () => {
    renderDetail([campaignDetailMock(makeCampaignDetail({ links: [makeCampaignLink({ url: 'https://duncit.com/b', clicks: 1 }), makeCampaignLink({ index: 1, url: 'https://duncit.com/a', clicks: 9 })] }))]);
    await shown();
    const card = (title: string) => screen.getByText(title).closest('.MuiCard-root') as HTMLElement;
    expect(card('Devices')).toHaveTextContent('MOBILE300');
    expect(card('Cities')).toHaveTextContent('Pune200');
    expect(card('Duncit app')).toHaveTextContent('Nothing recorded yet');
    expect(card('Top links')).toHaveTextContent('https://duncit.com/a9https://duncit.com/b1');
  });

  it('says so while nothing has happened', async () => {
    renderDetail([campaignDetailMock(makeCampaignDetail({ timeline: [], heatmap: [], links: [] }))]);
    expect(await screen.findByTestId('campaign-timeline-empty')).toHaveTextContent('Nothing recorded yet');
    expect(screen.getByTestId('campaign-heatmap-empty')).toBeInTheDocument();
    expect(screen.getByText('This campaign has no tracked links.')).toBeInTheDocument();
  });

  it('starts with what its channel adds', async () => {
    renderDetail([campaignDetailMock(detailOf({ channel: 'INSTAGRAM', actions: [] }))], { channel: 'INSTAGRAM' });
    expect(await screen.findByText('insights of c1')).toBeInTheDocument();
  });
});

describe('the tabs', () => {
  const names = () => screen.getAllByRole('tab').map((tab) => tab.textContent);

  it('are everything there is to know of a message', async () => {
    renderDetail([campaignDetailMock()]);
    await shown();
    expect(names()).toEqual(['Overview', 'Recipients', 'Links', 'Content', 'Audience']);
    fireEvent.click(screen.getByRole('tab', { name: 'Content' }));
    expect(await screen.findByText('content of c1')).toBeInTheDocument();
    expect(whereabouts()).toBe('/campaigns/email/c1?selectedtab=content');
    fireEvent.click(screen.getByRole('tab', { name: 'Recipients' }));
    expect(tableById('marketing-campaign-recipients')).toBeInTheDocument();
  });

  it('of a post have nobody to list: it has followers', async () => {
    renderDetail([campaignDetailMock(detailOf({ channel: 'INSTAGRAM', actions: [] }))], { channel: 'INSTAGRAM', tab: 'recipients' });
    await shown();
    expect(names()).toEqual(['Overview', 'Links']);
    expect(screen.getByText('insights of c1')).toBeInTheDocument();
  });
});

describe('the links', () => {
  it('are each listed with their clicks and how many people made them', async () => {
    renderDetail([campaignDetailMock()], { tab: 'links' });
    await shown();
    const [first, second] = await screen.findAllByTestId('table-row');
    expect(within(first).getByRole('link', { name: 'https://duncit.com/pods' })).toHaveAttribute('target', '_blank');
    expect(within(first).getByTestId('cell-kind')).toHaveTextContent('Button');
    expect(within(first).getByTestId('cell-clicks')).toHaveTextContent('100');
    expect(within(first).getByTestId('cell-people')).toHaveTextContent('80');
    expect(within(second).getByTestId('cell-kind')).toHaveTextContent('Unsubscribe');
  });

  it('can be searched', async () => {
    renderDetail([campaignDetailMock()], { tab: 'links' });
    await shown();
    fireEvent.change(screen.getByRole('textbox', { name: 'table-search' }), { target: { value: 'unsubscribe' } });
    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(1));
  });

  it('say so when there are none', async () => {
    renderDetail([campaignDetailMock(makeCampaignDetail({ links: [] }))], { tab: 'links' });
    await shown();
    expect(await screen.findByTestId('table-empty')).toHaveTextContent('This campaign has no tracked links.');
  });
});

describe('the audience, as it was', () => {
  const renderAudience = (detail: CampaignDetail, mocks: MockedResponse[] = []) => renderDetail([campaignDetailMock(detail), ...mocks], { tab: 'audience' });

  it('of accounts says its list, its mode, its filters and who was left out and why', async () => {
    renderAudience(makeCampaignDetail({ audience: makeCampaignSnapshot({ search: 'asha', excluded: [{ list_id: 'l2', name: 'Goa weekenders' }] }) }));
    await shown();
    expect(await screen.findByRole('link', { name: 'Pune regulars' })).toHaveAttribute('href', '/audience/l1');
    expect(screen.getByText('In-App Audience')).toBeInTheDocument();
    expect(screen.getByText('Live')).toBeInTheDocument();
    expect(screen.getByText('asha')).toBeInTheDocument();
    expect(screen.getByText('City: Pune, Goa')).toBeInTheDocument();
    expect(screen.getByText('Goa weekenders')).toBeInTheDocument();
    expect(screen.getByTestId('skip-OPTED_OUT')).toHaveTextContent('372');
    expect(screen.queryByText('Lead types')).not.toBeInTheDocument();
  });

  it('of leads says which, and its rules in the words the audience pages use', async () => {
    const audience = makeCampaignSnapshot({
      kind: 'CRM',
      mode: 'GROWING',
      lead_types: ['VENUE_LEAD'],
      filters: [],
      crm_match: 'ANY',
      crm_groups: [
        { match: 'ALL', rules: [{ field: 'city', op: 'in', value: null, values: ['Pune'] }] },
        { match: 'ALL', rules: [{ field: 'area', op: 'contains', value: 'Baner', values: [] }] },
      ],
    });
    renderAudience(makeCampaignDetail({ audience, skips: [] }), [crmAudienceFieldsMock()]);
    await shown();
    expect(await screen.findByText('City is any of Pune')).toBeInTheDocument();
    expect(screen.getByText('or Area contains Baner')).toBeInTheDocument();
    expect(screen.getByText('Venue leads')).toBeInTheDocument();
    expect(screen.queryByTestId('skip-reasons')).not.toBeInTheDocument();
    expect(screen.getByText('None')).toBeInTheDocument();
  });

  it('joins groups that all had to match with and', async () => {
    const group = (value: string) => ({ match: 'ALL' as const, rules: [{ field: 'area', op: 'contains', value, values: [] }] });
    renderAudience(makeCampaignDetail({ audience: makeCampaignSnapshot({ kind: 'CRM', filters: [], crm_groups: [group('Baner'), group('Aundh')] }) }), [crmAudienceFieldsMock()]);
    expect(await screen.findByText(/^and .*Aundh$/)).toBeInTheDocument();
  });

  it('of everybody says so, with no list to open', async () => {
    const campaign = makeCampaign({ audience: { kind: 'ALL_USERS', list_id: null, name: '', list_kind: null, list_mode: null } });
    renderAudience(makeCampaignDetail({ campaign, audience: makeCampaignSnapshot({ list_id: null, name: '', kind: null, mode: null, filters: [] }) }));
    await shown();
    expect(await screen.findByText('No filters — everyone')).toBeInTheDocument();
    expect(screen.getAllByText('Every active Duncit account').length).toBeGreaterThan(1);
    expect(screen.queryByRole('link', { name: 'Every active Duncit account' })).not.toBeInTheDocument();
  });

  it('is not known for a campaign from before audiences were kept', async () => {
    renderAudience(makeCampaignDetail({ audience: null }));
    expect(await screen.findByTestId('audience-none')).toHaveTextContent('No audience saved with this campaign');
  });
});
