import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderCampaigns, settled } from '../campaign-testkit';
import { campaignActionMock, campaignDetailMock, makeCampaignDetail, makePostCampaign, makeSocialPublishTarget } from '../mocks';
import {
  figure,
  IMAGE,
  insightsMock,
  makeInsights,
  makeInsightsAccount,
  makeNetwork,
  makePostInsights,
  makeSocialContent,
  makeSocialLink,
  makeSocialPost,
  makeSocialSource,
  makeTrendPoint,
  networksMock,
  NO_SAVES,
  noFigure,
  refreshInsightsMock,
  socialCampaignMock,
} from '../mocks/social-campaigns.mock';
import { tableById } from './table-mock';

vi.mock('@duncit/table', () => import('./table-mock'));
interface ChartData {
  labels: string[];
  datasets: { label: string; data: (number | null)[] }[];
}
vi.mock('react-chartjs-2', () => {
  const Chart = ({ data, 'aria-label': label }: { data: ChartData; 'aria-label': string }) => (
    <div role="img" aria-label={label} data-labels={JSON.stringify(data.labels)} data-series={JSON.stringify(data.datasets.map((set) => [set.label, set.data]))} />
  );
  return { Line: Chart, Bar: Chart };
});
const userCtx = vi.hoisted(() => ({ roles: ['MARKETING_MANAGER'] as string[] | undefined }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: userCtx.roles && { user_id: 'u1', roles: userCtx.roles } }),
}));
const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));

import { RETRY_CAMPAIGN, type CampaignRow } from '../../src/pages/campaigns/queries';
import CampaignDetailPage from '../../src/pages/campaigns/detail/CampaignDetailPage';
import SocialContentPanel from '../../src/pages/campaigns/social/SocialContentPanel';
import SocialNotice from '../../src/pages/campaigns/social/SocialNotice';
import SocialOverview from '../../src/pages/campaigns/social/SocialOverview';

const ENTRY = '/campaigns/social/instagram/p1';
const detailOf = (campaign: Partial<CampaignRow> = {}) => makeCampaignDetail({ campaign: makePostCampaign(campaign) });

beforeEach(() => {
  userCtx.roles = ['MARKETING_MANAGER'];
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
});

/* ── What was posted ────────────────────────────────────────────── */

const renderContent = (mocks: MockedResponse[], campaign: Partial<CampaignRow> = {}) =>
  renderCampaigns(<SocialContentPanel campaignId="p1" detail={detailOf(campaign)} />, { mocks, entry: ENTRY });

describe('the posts of a campaign', () => {
  it('are shown as they were planned, with where each is out and why one is not', async () => {
    const asked = vi.fn();
    const out = makeSocialPost({
      id: 'a',
      text: 'Out on Instagram',
      status: 'PARTIAL',
      published_at: '2026-11-20T04:30:00.000Z',
      media: [IMAGE, { ...IMAGE, url: `${IMAGE.url}2` }],
      first_comment: '#run',
      campaign: { id: 'p1', channel: 'INSTAGRAM', name: 'Weekend reels' },
      targets: [
        makeSocialPublishTarget({ account_id: 'ig1', account_name: 'Duncit India', platform: 'INSTAGRAM', status: 'PUBLISHED', permalink: 'https://instagram.com/p/1' }),
        makeSocialPublishTarget({ account_id: 'ig2', account_name: 'Duncit Goa', platform: 'INSTAGRAM', status: 'FAILED', error: 'The picture is too wide.' }),
      ],
    });
    const waiting = makeSocialPost({ id: 'b', text: 'Not yet', status: 'SCHEDULED', scheduled_at: '2026-12-05T04:30:00.000Z' });
    const draft = makeSocialPost({ id: 'c', text: 'With the rest' });
    const plan = ['b', 'a', 'c'].map((post_id) => ({ post_id, scheduled_at: null }));
    renderContent([socialCampaignMock(makeSocialSource({}, { posts: [out, waiting, draft], plan }), { onRequest: asked })], { actions: ['DUPLICATE'] });

    const list = await screen.findByTestId('campaign-posts');
    expect(asked).toHaveBeenCalledWith({ channel: 'INSTAGRAM', id: 'p1' });
    const [first, second, third] = within(list).getAllByTestId(/^social-scheduled-/);
    expect(first).toHaveTextContent('Post 1');
    expect(first).toHaveTextContent('Goes out 5 Dec 2026 · 10:00');
    expect(second).toHaveTextContent('Post 2');
    expect(second).toHaveTextContent('Partly sent');
    expect(second).toHaveTextContent('Sent 20 Nov 2026 · 10:00');
    expect(second).toHaveTextContent('Duncit Goa: The picture is too wide.');
    expect(within(second).getByRole('link', { name: /Duncit India · Posted/ })).toHaveAttribute('href', 'https://instagram.com/p/1');
    // The page is this campaign's: nothing on it says which campaign it is, and the calendar's buttons are not here.
    expect(second).not.toHaveTextContent('Campaign: Weekend reels');
    expect(within(second).queryByRole('button')).not.toBeInTheDocument();
    expect(third).toHaveTextContent('Goes out with the campaign');
    expect(within(list).getAllByTestId('social-media-strip')).toHaveLength(1);
    expect(list).toHaveTextContent('First comment (Instagram)#run');
    expect(screen.getByText('More bookings in Pune')).toBeInTheDocument();
    expect(screen.queryByText(/did not go out everywhere/)).not.toBeInTheDocument();
  });

  it('leave the goal out when there is none', async () => {
    renderContent([socialCampaignMock(makeSocialSource({}, { goal: '' }))]);
    await screen.findByTestId('campaign-posts');
    expect(screen.queryByText('Goal')).not.toBeInTheDocument();
  });

  it('that a network refused are tried again, and the page says how that went', async () => {
    const retried = vi.fn();
    const reread = vi.fn();
    const page = vi.fn();
    const campaign = makePostCampaign({ state: 'PARTIAL', actions: ['RETRY', 'DUPLICATE'] });
    renderCampaigns(<CampaignDetailPage channel="INSTAGRAM" />, {
      mocks: [
        campaignDetailMock(makeCampaignDetail({ campaign }), { onRequest: page }),
        socialCampaignMock(undefined, { onRequest: reread }),
        campaignActionMock(RETRY_CAMPAIGN, 'retryCampaign', { ...campaign, state: 'PARTIAL' }, { onRequest: retried }),
      ],
      entry: `${ENTRY}?selectedtab=content`,
      path: '/campaigns/social/instagram/:id',
    });
    const alert = (await screen.findByText('Some posts did not go out everywhere. Each says why.', undefined, { timeout: 5_000 })).closest<HTMLElement>('[role="alert"]');
    if (!alert) throw new Error('no alert');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try failed again' }));
    const question = await screen.findByRole('dialog', { name: 'Try the failed ones again?' });
    expect(question).toHaveTextContent('The 1 post of “Weekend reels” that was refused is tried again.');
    fireEvent.click(within(question).getByRole('button', { name: 'Try failed again' }));
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Trying again now.'));
    expect(retried).toHaveBeenCalledWith({ channel: 'INSTAGRAM', id: 'p1' });
    // The posts, and the page around them.
    await waitFor(() => expect(reread).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(page).toHaveBeenCalledTimes(2));
  });

  it('that could not be tried again say why', async () => {
    renderContent([socialCampaignMock(), campaignActionMock(RETRY_CAMPAIGN, 'retryCampaign', makePostCampaign(), { failWith: 'There is nothing left to try again' })], { state: 'FAILED', actions: ['RETRY'] });
    fireEvent.click(await screen.findByRole('button', { name: 'Try failed again' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Try failed again' }));
    await waitFor(() => expect(toasts.notifyError).toHaveBeenCalledWith('There is nothing left to try again'));
  });

  it('are read again while they are going out', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const asked = vi.fn();
    renderContent([socialCampaignMock(undefined, { onRequest: asked })], { state: 'SENDING' });
    await screen.findByTestId('campaign-posts');
    expect(asked).toHaveBeenCalledTimes(1);
    await act(() => vi.advanceTimersByTimeAsync(10_500));
    expect(asked.mock.calls.length).toBeGreaterThan(1);
  });

  it('are none yet, or none any more', async () => {
    renderContent([socialCampaignMock(makeSocialSource({}, { posts: [], plan: [] }))]);
    expect(await screen.findByText('No posts yet')).toBeInTheDocument();
  });

  it('that cannot be read say so', async () => {
    renderContent([socialCampaignMock(undefined, { failWith: 'Campaign not found' })]);
    expect(await screen.findByText('Campaign not found')).toBeInTheDocument();
  });

  it('are none of a campaign with nothing written of it', async () => {
    renderContent([socialCampaignMock(makeSocialSource({}, null))]);
    expect(await screen.findByText('No posts yet')).toBeInTheDocument();
  });
});

/* ── What has to be put right ───────────────────────────────────── */

const renderNotice = (mocks: MockedResponse[]) => renderCampaigns(<SocialNotice channel="INSTAGRAM" />, { mocks, entry: '/campaigns/social/instagram' });

describe('what has to be put right on a network', () => {
  const missing = [
    { gap: 'RECONNECT' as const, why: 'The account’s access has expired.', accounts: ['Duncit India', 'Duncit Goa'] },
    { gap: 'MISSING_PERMISSION' as const, why: NO_SAVES, accounts: [] },
    { gap: 'API_VERSION' as const, why: 'Instagram has retired the API version in use.', accounts: [] },
  ];

  it('is listed with the accounts it is about, the key it is, and the way to where it is done', async () => {
    renderNotice([networksMock([makeNetwork({ channel: 'X', category: 'SOCIAL_X' }), makeNetwork({ missing })])]);
    const list = await screen.findByRole('region', { name: 'What to fix on Instagram' });
    const items = within(list).getAllByRole('listitem').map((item) => item.textContent);
    expect(items).toEqual([
      'The account’s access has expired.Accounts: Duncit India, Duncit Goa',
      NO_SAVES,
      'Instagram has retired the API version in use.In the Tech portal it is under Environment Variables, SOCIAL_INSTAGRAM.',
    ]);
    expect(within(list).getByRole('link', { name: 'Open Social Accounts' })).toHaveAttribute('href', '/settings/social-accounts');
    expect(within(list).getByRole('link', { name: 'Open Integrations' })).toHaveAttribute('href', '/settings/integrations?selectedtab=SOCIAL_INSTAGRAM');
    expect(within(list).getByTestId('social-guide-open-instagram')).toBeInTheDocument();
  });

  it('is named to an editor, who is not sent where an editor may not go', async () => {
    userCtx.roles = ['MARKETING_EDITOR'];
    renderNotice([networksMock([makeNetwork({ missing })])]);
    const list = await screen.findByTestId('social-fixes');
    expect(list).toHaveTextContent('Environment Variables, SOCIAL_INSTAGRAM');
    expect(within(list).getByRole('link', { name: 'Open Social Accounts' })).toBeInTheDocument();
    expect(within(list).queryByRole('link', { name: 'Open Integrations' })).not.toBeInTheDocument();
    expect(within(list).queryByTestId('social-guide-open-instagram')).not.toBeInTheDocument();
  });

  it('is named to whoever is not known yet', async () => {
    userCtx.roles = undefined;
    renderNotice([networksMock([makeNetwork({ missing: [{ gap: 'ACCESS_LEVEL', why: 'The plan is too small.', accounts: [] }] })])]);
    const list = await screen.findByTestId('social-fixes');
    expect(within(list).queryByRole('link')).not.toBeInTheDocument();
    expect(within(list).queryByRole('button')).not.toBeInTheDocument();
  });

  it('is nothing when all is well, and nothing of a network nobody knows', async () => {
    renderNotice([networksMock([makeNetwork()])]);
    await settled();
    expect(screen.queryByTestId('social-fixes')).not.toBeInTheDocument();
  });

  it('says so when it cannot be read', async () => {
    renderNotice([networksMock([], { failWith: 'You may not read this' })]);
    expect(await screen.findByText('You may not read this')).toBeInTheDocument();
  });

  it('is nothing of a network that is not told of', async () => {
    renderNotice([networksMock([])]);
    await settled();
    expect(screen.queryByTestId('social-fixes')).not.toBeInTheDocument();
  });
});

/* ── What the network says ──────────────────────────────────────── */

const renderOverview = (mocks: MockedResponse[], campaign: Partial<CampaignRow> = {}) =>
  renderCampaigns(<SocialOverview campaignId="p1" detail={detailOf(campaign)} />, { mocks: [networksMock(), ...mocks], entry: ENTRY });
const shown = () => screen.findByTestId('social-insights');
const seriesOf = (name: string) => JSON.parse(screen.getByRole('img', { name }).dataset.series ?? '[]') as [string, (number | null)[]][];
const refreshButton = () => screen.getByRole('button', { name: 'Refresh now' });

describe('what the network says of a campaign', () => {
  it('is its figures, and for every one that is missing why', async () => {
    const asked = vi.fn();
    renderOverview([insightsMock(makeInsights(), { onRequest: asked })]);
    await shown();
    expect(asked).toHaveBeenCalledWith({ channel: 'INSTAGRAM', id: 'p1' });
    expect(screen.getByText('What Instagram says')).toBeInTheDocument();
    expect(screen.getByText('Read 22 Nov 2026 · 10:00. Next read 22 Nov 2099 · 16:00.')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-views')).toHaveTextContent('20,100');
    expect(screen.getByTestId('kpi-reach')).toHaveTextContent('12,400');
    expect(screen.getByTestId('kpi-watch_time_s')).toHaveTextContent('2h 2m');
    expect(screen.getByTestId('kpi-engagement_rate')).toHaveTextContent('4.2%');
    expect(screen.queryByTestId('kpi-saves')).not.toBeInTheDocument();
    const gaps = screen.getByTestId('social-gaps');
    expect(gaps).toHaveTextContent('Not available');
    expect(within(gaps).getAllByRole('listitem').map((item) => item.textContent)).toEqual([`Saves, New followers: ${NO_SAVES}`, 'Post clicks: Instagram does not count this here.']);
  });

  it('has no list of missing figures when the network gives them all', async () => {
    renderOverview([insightsMock(makeInsights({ figures: [figure('VIEWS', 20100)] }))]);
    await shown();
    expect(screen.getByTestId('kpi-views')).toHaveTextContent('20,100');
    expect(screen.queryByTestId('social-gaps')).not.toBeInTheDocument();
  });

  it('is drawn by the day, each day also as numbers', async () => {
    renderOverview([insightsMock()]);
    await shown();
    expect(seriesOf('Views and reach by day')).toEqual([
      ['Views', [8000, 12100]],
      ['Reach', [6000, null]],
    ]);
    expect(seriesOf('Engagement and link clicks by day')).toEqual([
      ['Engagement', [300, 300]],
      ['Link clicks', [40, 12]],
    ]);
    expect(seriesOf('Follower growth')).toEqual([['Followers', [8010, null]]]);
    const days = tableById('marketing-social-campaign-days');
    const [first, second] = await within(days).findAllByTestId('table-row');
    expect(within(first).getByTestId('cell-day')).toHaveTextContent('20 Nov 2026');
    expect(within(first).getByTestId('cell-views')).toHaveTextContent('8,000');
    expect(within(first).getByTestId('cell-visitors')).toHaveTextContent('35');
    // Nobody said, which is not nothing.
    expect(within(first).getByTestId('cell-saves')).toHaveTextContent('—');
    expect(within(second).getByTestId('cell-reach')).toHaveTextContent('—');
    fireEvent.change(within(days).getByLabelText('table-search'), { target: { value: '21 nov' } });
    await waitFor(() => expect(within(days).getAllByTestId('table-row')).toHaveLength(1));
  });

  it('draws no line the network never gave a point of, and no chart without one', async () => {
    const silent = { views: null, reach: null, engagement: null, followers: null };
    renderOverview([insightsMock(makeInsights({ trend: [makeTrendPoint(silent), makeTrendPoint({ ...silent, day: '2026-11-21' })] }))]);
    await shown();
    expect(screen.queryByRole('img', { name: 'Views and reach by day' })).not.toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Follower growth' })).not.toBeInTheDocument();
    expect(seriesOf('Engagement and link clicks by day')).toEqual([['Link clicks', [40, 40]]]);
  });

  it('has no days to draw before there are any', async () => {
    renderOverview([insightsMock(makeInsights({ trend: [] }))]);
    await shown();
    expect(tableById('marketing-social-campaign-days')).toBeNull();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('is told post by post, a missing figure with its reason and never as a zero', async () => {
    const posts = [
      makePostInsights(),
      makePostInsights({ post_id: 'p2', account_name: 'Duncit Goa', text: '', permalink: '', engagement_rate: null, figures: [figure('VIEWS', 5)] }),
    ];
    renderOverview([insightsMock(makeInsights({ posts }))]);
    await shown();
    const table = tableById('marketing-social-campaign-posts');
    const [first, second] = await within(table).findAllByTestId('table-row');
    expect(within(first).getByRole('link', { name: 'Join us' })).toHaveAttribute('href', 'https://instagram.com/p/1');
    expect(within(first).getByTestId('cell-account_name')).toHaveTextContent('Duncit India');
    expect(within(first).getByTestId('cell-values.VIEWS')).toHaveTextContent('12,400');
    expect(within(first).getByTestId('cell-engagement_rate')).toHaveTextContent('4.2%');
    expect(within(within(first).getByTestId('cell-values.SAVES')).getByTitle(NO_SAVES)).toHaveTextContent('Not available');
    // What the network does not count at all has no column.
    expect(within(first).queryByTestId('cell-values.POST_CLICKS')).not.toBeInTheDocument();
    expect(within(second).getByTestId('cell-text')).toHaveTextContent('Post');
    expect(within(second).queryByRole('link')).not.toBeInTheDocument();
    expect(within(second).getByTestId('cell-values.REACH')).toHaveTextContent('Not available');
    expect(within(second).getByTestId('cell-engagement_rate')).toHaveTextContent('—');
    fireEvent.change(within(table).getByLabelText('table-search'), { target: { value: 'goa' } });
    await waitFor(() => expect(within(table).getAllByTestId('table-row')).toHaveLength(1));
  });

  it('is told account by account, with the followers each gained', async () => {
    const accounts = [makeInsightsAccount(), makeInsightsAccount({ account_id: 'old', name: 'Duncit Goa', handle: '', status: null, followers: null, followers_gained: null })];
    renderOverview([insightsMock(makeInsights({ accounts }))]);
    await shown();
    const table = tableById('marketing-social-campaign-accounts');
    const [first, second] = await within(table).findAllByTestId('table-row');
    expect(within(first).getByTestId('cell-name')).toHaveTextContent('Duncit India · @duncit.in');
    expect(within(first).getByTestId('cell-status')).toHaveTextContent('Connected');
    expect(within(first).getByTestId('cell-followers')).toHaveTextContent('8,120');
    expect(within(first).getByTestId('cell-followers_at_launch')).toHaveTextContent('8,000');
    expect(within(first).getByTestId('cell-followers_gained')).toHaveTextContent('120');
    expect(within(first).getByTestId('cell-values.REACH')).toHaveTextContent('15,000');
    expect(within(second).getByTestId('cell-status')).toHaveTextContent('Not connected any more');
    expect(within(second).getByTestId('cell-followers_gained')).toHaveTextContent('—');
    fireEvent.change(within(table).getByLabelText('table-search'), { target: { value: 'goa' } });
    await waitFor(() => expect(within(table).getAllByTestId('table-row')).toHaveLength(1));
  });

  it('comes with what its links brought, from a click to a payment', async () => {
    renderOverview([insightsMock(makeInsights({ links: [makeSocialLink(), makeSocialLink({ short_link_id: 'l2', url: 'https://duncit.com/earn', short_url: 'https://duncit.com/earn123' })] }))]);
    await shown();
    expect(screen.getByTestId('kpi-link-clicks')).toHaveTextContent('402');
    expect(screen.getByTestId('kpi-link-people')).toHaveTextContent('310');
    expect(screen.getByTestId('kpi-link-conversions')).toHaveTextContent('43');
    expect(screen.getByTestId('kpi-link-revenue')).toHaveTextContent('₹5,988');
    const table = tableById('marketing-social-campaign-links');
    const [row] = await within(table).findAllByTestId('table-row');
    expect(within(row).getByRole('link', { name: 'https://duncit.com/pods/run' })).toHaveAttribute('href', 'https://duncit.com/pods/run');
    expect(within(row).getByTestId('cell-short_url')).toHaveTextContent('https://duncit.com/abc1234');
    expect(within(row).getByTestId('cell-bookings')).toHaveTextContent('12');
    expect(within(row).getByTestId('cell-payments')).toHaveTextContent('11');
    expect(within(row).getByTestId('cell-revenue')).toHaveTextContent('₹5,988');
    fireEvent.change(within(table).getByLabelText('table-search'), { target: { value: 'earn' } });
    await waitFor(() => expect(within(table).getAllByTestId('table-row')).toHaveLength(1));
  });

  it('says when nothing was read of its links yet', async () => {
    renderOverview([insightsMock(makeInsights({ links: [], link_totals: { clicks: 0, people: 0, conversions: 0, revenue: 0, read_at: null } }))]);
    await shown();
    expect(screen.getByText('Not read yet.')).toBeInTheDocument();
    expect(within(tableById('marketing-social-campaign-links')).getByTestId('table-empty')).toHaveTextContent('This campaign has no tracked links.');
  });

  it('comes with how its comments read', async () => {
    renderOverview([insightsMock()]);
    await shown();
    const card = screen.getByTestId('social-sentiment');
    expect(card).toHaveTextContent('How comments read');
    expect(card).toHaveTextContent('Positive18');
    expect(card).toHaveTextContent('Negative2');
    expect(card).toHaveTextContent('Flagged: 1. Not read yet: 3.');
  });

  it('says so when no comment has been read', async () => {
    renderOverview([insightsMock(makeInsights({ sentiment: { positive: 0, neutral: 0, negative: 0, flagged: 0, pending: 0 } }))]);
    await shown();
    expect(screen.getByTestId('social-sentiment')).toHaveTextContent('No comments read yet');
    expect(screen.queryByText(/^Flagged/)).not.toBeInTheDocument();
  });

  it('opens with what to fix: what the network lacks and what this campaign’s own figures lack', async () => {
    const network = makeNetwork({ missing: [{ gap: 'RECONNECT', why: 'The account’s access has expired.', accounts: ['Duncit Goa'] }] });
    renderCampaigns(<SocialOverview campaignId="p1" detail={detailOf()} />, { mocks: [networksMock([network]), insightsMock()], entry: ENTRY });
    const list = await screen.findByTestId('social-fixes');
    expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['The account’s access has expired.Accounts: Duncit Goa', `${NO_SAVES}Accounts: Duncit India`]);
  });

  it('is only what to fix while nothing is out', async () => {
    const asked = vi.fn();
    const network = makeNetwork({ missing: [{ gap: 'NO_ACCOUNT', why: 'No Instagram account is connected.', accounts: [] }] });
    renderCampaigns(<SocialOverview campaignId="p1" detail={detailOf({ state: 'DRAFT', stats: { ...makePostCampaign().stats, sent: 0 } })} />, {
      mocks: [networksMock([network]), insightsMock(undefined, { onRequest: asked })],
      entry: ENTRY,
    });
    expect(await screen.findByText('No Instagram account is connected.')).toBeInTheDocument();
    expect(asked).not.toHaveBeenCalled();
  });

  it('says so when it cannot be read', async () => {
    renderOverview([insightsMock(undefined, { failWith: 'Campaign not found' })]);
    expect(await screen.findByText('Campaign not found')).toBeInTheDocument();
  });

  it('is still there without the network’s own standing', async () => {
    renderCampaigns(<SocialOverview campaignId="p1" detail={detailOf()} />, { mocks: [networksMock([], { failWith: 'No' }), insightsMock()], entry: ENTRY });
    await shown();
    expect(screen.queryByTestId('social-fixes')).not.toBeInTheDocument();
  });

  it('is on the campaign’s page, above how far it got', async () => {
    renderCampaigns(<CampaignDetailPage channel="INSTAGRAM" />, {
      mocks: [campaignDetailMock(detailOf()), networksMock(), insightsMock()],
      entry: ENTRY,
      path: '/campaigns/social/instagram/:id',
    });
    expect(await screen.findByTestId('social-insights', undefined, { timeout: 5_000 })).toBeInTheDocument();
  });
});

describe('asking the network now', () => {
  it('brings the latest figures in, and the page’s own with them', async () => {
    const refreshed = vi.fn();
    const reread = vi.fn();
    renderOverview([insightsMock(), refreshInsightsMock(makeInsights({ figures: makeInsights().figures.map((one) => (one.metric === 'VIEWS' ? figure('VIEWS', 25000) : one)) }), { onRequest: refreshed }), campaignDetailMock(undefined, { onRequest: reread })]);
    await shown();
    expect(refreshButton()).toBeEnabled();
    expect(screen.getByTestId('social-read-held')).toBeEmptyDOMElement();
    fireEvent.click(refreshButton());
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('The latest figures are in.'));
    expect(refreshed).toHaveBeenCalledWith({ id: 'p1' });
    expect(screen.getByTestId('kpi-views')).toHaveTextContent('25,000');
    await waitFor(() => expect(reread).toHaveBeenCalledWith({ channel: 'INSTAGRAM', id: 'p1' }));
  });

  it('says why when it cannot', async () => {
    renderOverview([insightsMock(), refreshInsightsMock(undefined, { failWith: 'Instagram is away' })]);
    await shown();
    fireEvent.click(refreshButton());
    await waitFor(() => expect(toasts.notifyError).toHaveBeenCalledWith('Instagram is away'));
    expect(refreshButton()).toBeEnabled();
  });

  it('waits a minute after the last time', async () => {
    renderOverview([insightsMock(makeInsights({ read_at: new Date().toISOString() }))]);
    await shown();
    expect(refreshButton()).toBeDisabled();
    expect(refreshButton()).toHaveAccessibleDescription('Read less than a minute ago. Wait a moment before you ask again.');
  });

  it('waits while it is being read, and looks for the answer', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const asked = vi.fn();
    renderOverview([insightsMock(makeInsights({ reading: true }), { onRequest: asked, times: 1 }), insightsMock()]);
    await shown();
    expect(refreshButton()).toBeDisabled();
    expect(screen.getByTestId('social-read-held')).toHaveTextContent('Being read now.');
    await act(() => vi.advanceTimersByTimeAsync(5_500));
    await waitFor(() => expect(refreshButton()).toBeEnabled());
  });

  it('waits for its turn once the network has said it was asked too often', async () => {
    const why = 'Instagram is limiting how often it may be asked. It is asked again later.';
    renderOverview([insightsMock(makeInsights({ figures: [noFigure('VIEWS', 'RATE_LIMITED', why)] }))]);
    await shown();
    expect(refreshButton()).toBeDisabled();
    expect(screen.getByTestId('social-read-held')).toHaveTextContent(why);
  });

  it('says when it was never read, when it is about to be, and when it will not be again', async () => {
    renderOverview([insightsMock(makeInsights({ read_at: null, next_read_at: '2020-01-01T00:00:00.000Z' }))]);
    await shown();
    expect(screen.getByText('Not read yet. Read again in a few minutes.')).toBeInTheDocument();
  });

  it('is over once its posts are too old', async () => {
    renderOverview([insightsMock(makeInsights({ next_read_at: null }))]);
    await shown();
    expect(screen.getByText('Read 22 Nov 2026 · 10:00. Its posts are too old to be read again.')).toBeInTheDocument();
  });
});

describe('a campaign with a post of its own time', () => {
  it('shows that time, and the rest with the campaign', async () => {
    const social = makeSocialContent({ posts: [makeSocialPost({ scheduled_at: '2099-12-05T04:30:00.000Z' })] });
    renderContent([socialCampaignMock(makeSocialSource({}, social))]);
    expect(await screen.findByTestId('social-scheduled-p1')).toHaveTextContent('Goes out 5 Dec 2099 · 10:00');
  });
});
