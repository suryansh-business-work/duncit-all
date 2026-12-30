import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Link } from 'react-router';
import type { MockedResponse } from '@apollo/client/testing';
import { renderCampaigns, settled, whereabouts } from '../campaign-testkit';
import { campaignDashboardMock, makeCampaign, makeCampaignDashboard, makeCampaignStats, makeChannelFigures, makeFigures, makePostCampaign, makePostsDashboard } from '../mocks';
import { tableById } from './table-mock';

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
const userCtx = vi.hoisted(() => ({ roles: ['MARKETING_MANAGER'] as string[] }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: userCtx.roles } }),
}));
// Which channels can be started is the registry's to say; here email and Instagram can.
vi.mock('../../src/pages/campaigns/registry', () => ({
  hasWizard: (channel: string) => channel === 'EMAIL' || channel === 'INSTAGRAM',
  screensOf: () => ({}),
}));

import CampaignDashboardPage from '../../src/pages/campaigns/dashboard/CampaignDashboardPage';

const renderDashboard = (mocks: MockedResponse[] = [campaignDashboardMock()], entry = '/campaigns') => renderCampaigns(<CampaignDashboardPage />, { mocks, entry });
const card = (id: string) => screen.findByTestId(`dashboard-${id}`);
const MESSAGES = ['EMAIL', 'WHATSAPP', 'NOTIFICATION', 'POPUP', 'STATUS'];
const NETWORKS = ['INSTAGRAM', 'FACEBOOK', 'THREADS', 'YOUTUBE', 'LINKEDIN', 'X'];

beforeEach(() => {
  userCtx.roles = ['MARKETING_MANAGER'];
});

describe('the campaigns dashboard', () => {
  it('asks for the last thirty days in the admin’s zone, unless the address says otherwise', async () => {
    const onRequest = vi.fn();
    renderDashboard([campaignDashboardMock(undefined, { onRequest })], '/campaigns?from=2026-11-01&to=2026-11-07');
    await card('top');
    expect(onRequest).toHaveBeenCalledWith({
      from: '2026-10-31T18:30:00.000Z',
      to: '2026-11-07T18:29:59.999Z',
      messages: MESSAGES,
      withMessages: true,
      posts: NETWORKS,
      withPosts: true,
    });
  });

  it('is asked again for another range', async () => {
    const onRequest = vi.fn();
    renderDashboard([campaignDashboardMock(undefined, { onRequest })]);
    await card('top');
    const before = onRequest.mock.calls.length;
    fireEvent.click(within(screen.getByTestId('analytics-preset')).getAllByRole('button')[0]);
    await waitFor(() => expect(onRequest.mock.calls.length).toBeGreaterThan(before));
    const { from, to } = onRequest.mock.calls.at(-1)?.[0] as { from: string; to: string };
    expect(Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)).toBe(7);
    // Networks mean nothing here: a campaign has a channel.
    expect(screen.queryByTestId('analytics-networks')).not.toBeInTheDocument();
  });

  it('asks once for each window the address moves to, even while the move is in flight', async () => {
    const onRequest = vi.fn();
    const mocks = Array.from({ length: 8 }, () => campaignDashboardMock(undefined, { onRequest }));
    renderCampaigns(
      <>
        <Link to="/campaigns?from=2026-11-08&to=2026-11-14">Next window</Link>
        <CampaignDashboardPage />
      </>,
      { mocks, entry: '/campaigns?from=2026-11-01&to=2026-11-07' },
    );
    await card('top');
    // Outside `act`, as a browser does it: the move is free to interleave with the answers.
    const env = globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean };
    env.IS_REACT_ACT_ENVIRONMENT = false;
    screen.getByRole('link', { name: 'Next window' }).click();
    await vi.waitFor(() => expect(onRequest.mock.calls.length).toBeGreaterThan(1), { timeout: 4000 });
    // Long enough for a request too many to show itself.
    await new Promise((resolve) => setTimeout(resolve, 300));
    env.IS_REACT_ACT_ENVIRONMENT = true;
    expect(onRequest.mock.calls.map(([vars]) => (vars as { from: string }).from)).toEqual(['2026-10-31T18:30:00.000Z', '2026-11-07T18:30:00.000Z']);
  });

  it('shows the figures against the window before, what they cost among them', async () => {
    renderDashboard();
    expect(await screen.findByTestId('kpi-campaigns')).toHaveTextContent('Up 100%');
    expect(screen.getByTestId('kpi-open_rate')).toHaveTextContent('50%');
    expect(screen.getByTestId('kpi-cost')).toHaveTextContent('₹109.00');
  });

  it('counts posts apart from messages, once there are any', async () => {
    const instagram = makeChannelFigures({ channel: 'INSTAGRAM', campaigns: 2, sent: 6, opened: 12400, clicked: 310, replied: 25, failed: 1 });
    renderDashboard([campaignDashboardMock(undefined, undefined, makePostsDashboard({ totals: makeFigures(instagram), by_channel: [instagram], top: [makePostCampaign()] }))]);
    const messages = within(await screen.findByRole('region', { name: 'Messages' }));
    const posts = within(screen.getByRole('region', { name: 'Socials' }));
    expect(messages.getByTestId('kpi-sent')).toHaveTextContent('900');
    expect(messages.getByTestId('kpi-open_rate')).toHaveTextContent('50%');
    expect(posts.getByTestId('kpi-sent')).toHaveTextContent('Posts out6');
    expect(posts.getByTestId('kpi-opened')).toHaveTextContent('12,400');
    expect(posts.queryByTestId('kpi-open_rate')).not.toBeInTheDocument();

    const chart = screen.getByRole('img', { name: 'By network' });
    expect(JSON.parse(chart.dataset.labels ?? '')).toEqual(['Instagram']);
    expect(JSON.parse(chart.dataset.series ?? '')).toEqual([
      ['Reached', [12400]],
      ['Clicked', [310]],
    ]);
    const network = await within(tableById('marketing-campaign-networks')).findByTestId('table-row');
    expect(within(network).getByTestId('cell-sent')).toHaveTextContent('6');
    expect(within(network).getByTestId('cell-click_rate')).toHaveTextContent('2.5%');
    expect(within(network).getByTestId('cell-replied')).toHaveTextContent('25');
    for (const field of ['delivered', 'open_rate', 'cost']) expect(within(network).queryByTestId(`cell-${field}`)).not.toBeInTheDocument();
    expect(await card('top')).toHaveTextContent('Weekend reels12,400 reached · 310 link clicks · 12 conversions');
  });

  it('has no clicks to share out on a network that reached nobody', async () => {
    const silent = makeChannelFigures({ channel: 'X', campaigns: 1, sent: 1, opened: 0, clicked: 0 });
    renderDashboard([campaignDashboardMock(undefined, undefined, makePostsDashboard({ totals: makeFigures(silent), by_channel: [silent] }))]);
    await screen.findByRole('img', { name: 'By network' });
    const network = await within(tableById('marketing-campaign-networks')).findByTestId('table-row');
    expect(within(network).getByTestId('cell-click_rate')).toHaveTextContent('0%');
  });

  it('says nothing of posts while there are none', async () => {
    renderDashboard();
    expect(await screen.findByRole('region', { name: 'Messages' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Socials' })).not.toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'By network' })).not.toBeInTheDocument();
  });

  it('is of posts alone to an editor, who may not read the rest', async () => {
    userCtx.roles = ['MARKETING_EDITOR'];
    const onRequest = vi.fn();
    renderDashboard([campaignDashboardMock(null, { onRequest })]);
    expect(await screen.findByRole('region', { name: 'Socials' })).toBeInTheDocument();
    expect(onRequest).toHaveBeenCalledWith(expect.objectContaining({ messages: [], withMessages: false, posts: NETWORKS, withPosts: true }));
    expect(screen.queryByRole('region', { name: 'Messages' })).not.toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Opens and clicks over time' })).not.toBeInTheDocument();
    expect(screen.getByTestId('channels-empty')).toBeInTheDocument();
  });

  it('asks for no posts for somebody who sends nothing but WhatsApp', async () => {
    userCtx.roles = ['COMMUNICATIONS_MANAGER'];
    const onRequest = vi.fn();
    renderDashboard([campaignDashboardMock(undefined, { onRequest }, null)]);
    await screen.findByRole('region', { name: 'Messages' });
    expect(onRequest).toHaveBeenCalledWith(expect.objectContaining({ messages: ['WHATSAPP'], withMessages: true, posts: [], withPosts: false }));
  });

  it('asks nothing for somebody who works with no channel', async () => {
    userCtx.roles = ['SUPPORT_USER'];
    const onRequest = vi.fn();
    renderDashboard([campaignDashboardMock(undefined, { onRequest })]);
    expect(screen.getByRole('heading', { name: 'Campaigns dashboard' })).toBeInTheDocument();
    await settled();
    expect(onRequest).not.toHaveBeenCalled();
    expect(screen.queryByTestId('dashboard-top')).not.toBeInTheDocument();
  });

  it('says what needs somebody, and what is waiting to be finished', async () => {
    renderDashboard();
    expect(await screen.findByText('1 campaign needs you.')).toBeInTheDocument();
    expect(screen.getByText('2 drafts are waiting to be finished.')).toBeInTheDocument();
    const attention = await card('attention');
    expect(attention).toHaveTextContent('The mailbox refused it');
    expect(within(attention).getByRole('link', { name: 'Broken one' })).toHaveAttribute('href', '/campaigns/email/c4');
  });

  it('lists what is running, what is coming up and what did best', async () => {
    renderDashboard();
    expect(await card('running')).toHaveTextContent('Weekend900 of 912 sent');
    expect(await card('upcoming')).toHaveTextContent('New year30 Dec 2026 · 10:00 · Pune regulars');
    expect(await card('top')).toHaveTextContent('50% opened · 10% clicked · 11 conversions');
  });

  it('says how far one that stopped had got, when there is no error to show', async () => {
    renderDashboard([
      campaignDashboardMock(
        makeCampaignDashboard({
          attention: [makeCampaign({ state: 'PAUSED', stats: makeCampaignStats({ sent: 10, reachable: 40 }) })],
          upcoming: [makeCampaign({ id: 'c2', state: 'SCHEDULED', scheduled_at: null })],
        }),
      ),
    ]);
    expect(await card('attention')).toHaveTextContent('10 of 40 sent');
    expect(await card('upcoming')).toHaveTextContent('· Pune regulars');
  });

  it('compares the channels, as bars and as numbers, and opens one', async () => {
    renderDashboard();
    const chart = await screen.findByRole('img', { name: 'By channel' });
    expect(JSON.parse(chart.dataset.labels ?? '')).toEqual(['Email', 'WhatsApp']);
    expect(JSON.parse(chart.dataset.series ?? '')).toEqual([
      ['Delivered', [880, 880]],
      ['Opened', [440, 440]],
      ['Clicked', [88, 88]],
    ]);
    const table = within(tableById('marketing-campaign-channels'));
    const [email, whatsapp] = await table.findAllByTestId('table-row');
    expect(within(email).getByTestId('cell-channel')).toHaveTextContent('Email');
    expect(within(email).getByTestId('cell-delivery_rate')).toHaveTextContent('97.8%');
    expect(within(email).getByTestId('cell-revenue')).toHaveTextContent('₹5,500.00');
    expect(within(whatsapp).getByTestId('cell-campaigns')).toHaveTextContent('1');
    fireEvent.change(table.getByRole('textbox', { name: 'table-search' }), { target: { value: 'whats' } });
    await waitFor(() => expect(table.getAllByTestId('table-row')).toHaveLength(1));
    fireEvent.click(table.getByText('rowclick-0'));
    expect(whereabouts()).toBe('/campaigns/whatsapp');
  });

  it('shows when people open and click, day by day and hour by hour', async () => {
    renderDashboard();
    const chart = await screen.findByRole('img', { name: 'Opens and clicks over time' });
    expect(JSON.parse(chart.dataset.labels ?? '')).toEqual(['19 Nov 2026', '20 Nov 2026']);
    expect(screen.getByTestId('heatmap-best')).toHaveTextContent('Busiest: Fri, 10:00');
  });

  it('says so while there is nothing to show', async () => {
    renderDashboard([campaignDashboardMock(makeCampaignDashboard({ by_channel: [], timeline: [], heatmap: [], top: [], upcoming: [], running: [], attention: [], drafts: 0 }))]);
    expect(await card('attention')).toHaveTextContent('Nothing is paused or failed.');
    expect(await card('running')).toHaveTextContent('Nothing is going out right now.');
    expect(await card('upcoming')).toHaveTextContent('Nothing is scheduled.');
    expect(await card('top')).toHaveTextContent('Nobody has opened a campaign in this range.');
    expect(screen.getByTestId('channels-empty')).toBeInTheDocument();
    expect(screen.queryByText(/campaigns? needs? you./)).not.toBeInTheDocument();
    expect(screen.queryByText(/waiting to be finished/)).not.toBeInTheDocument();
  });

  it('waits in its own shape, and says when it cannot be read', async () => {
    renderDashboard([campaignDashboardMock(undefined, { failWith: 'Pick a range of at most 366 days' })]);
    expect(screen.getByRole('status', { name: 'Loading the dashboard' })).toBeInTheDocument();
    expect(await screen.findByText('Pick a range of at most 366 days')).toBeInTheDocument();
  });

  it('starts a campaign on the channels this person works with', async () => {
    const first = renderDashboard();
    expect(screen.getByRole('button', { name: 'New campaign: Instagram' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'New campaign: Email' }));
    expect(whereabouts()).toBe('/campaigns/email/new');
    first.unmount();
    userCtx.roles = ['MARKETING_EDITOR'];
    renderDashboard([campaignDashboardMock(null)]);
    expect(screen.getByRole('button', { name: 'New campaign: Instagram' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New campaign: Email' })).not.toBeInTheDocument();
    await card('top');
  });
});
