import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import type { AppNavItem } from '@duncit/shell';
import { renderCampaigns, settled } from '../campaign-testkit';
import { campaignDetailMock, makeCampaignDetail, makePostCampaign } from '../mocks';
import { acknowledgeMock, deletedPostsMock, insightsMock, makeInsights, makePostInsights, networksMock } from '../mocks/social-campaigns.mock';
import { tableById } from './table-mock';

vi.mock('@duncit/table', () => import('./table-mock'));
vi.mock('react-chartjs-2', () => ({ Line: () => null, Bar: () => null }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: ['MARKETING_MANAGER'] } }),
}));
const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));

import { buildNav } from '../../src/config/nav';
import CampaignDetailPage from '../../src/pages/campaigns/detail/CampaignDetailPage';
import SocialOverview from '../../src/pages/campaigns/social/SocialOverview';
import DeletedChip from '../../src/pages/campaigns/social/deleted/DeletedChip';
import { campaignColumns } from '../../src/pages/campaigns/list/campaign-columns';
import type { SocialCampaignPostInsights } from '../../src/pages/campaigns/social/queries';

const ENTRY = '/campaigns/social/instagram/p1';
const gonePost = (over: Partial<SocialCampaignPostInsights> = {}) => makePostInsights({ last_seen_at: '2026-11-22T04:25:00.000Z', deleted_at: '2026-11-22T04:30:00.000Z', ...over });

const renderOverview = (posts: SocialCampaignPostInsights[], mocks: MockedResponse[] = []) =>
  renderCampaigns(<SocialOverview campaignId="p1" detail={makeCampaignDetail({ campaign: makePostCampaign() })} />, {
    mocks: [networksMock(), insightsMock(makeInsights({ posts })), ...mocks],
    entry: ENTRY,
  });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('a post that was taken down on the network', () => {
  it('is named on the campaign’s page, with between when and when it went, and that nobody says who did it', async () => {
    renderOverview([gonePost({ text: 'Join us' }), makePostInsights({ post_id: 'p2', text: 'Still here' })]);
    const note = await screen.findByTestId('social-deleted');
    expect(note).toHaveTextContent('A post of this campaign is no longer on Instagram');
    expect(note).toHaveTextContent('Join us');
    expect(note).toHaveTextContent('Duncit India · Last seen 22 Nov 2026 · 09:55, found missing 22 Nov 2026 · 10:00.');
    expect(note).toHaveTextContent('Instagram tells no app who did that');
    expect(note).not.toHaveTextContent('Still here');
  });

  it('says only when it was found missing when it was never seen, and stands under a name when it has no text', async () => {
    renderOverview([gonePost({ text: '', account_name: '', last_seen_at: null }), gonePost({ post_id: 'p2' })]);
    const note = await screen.findByTestId('social-deleted');
    expect(note).toHaveTextContent('2 posts of this campaign are no longer on Instagram');
    const [first] = within(note).getAllByRole('listitem');
    expect(first).toHaveTextContent(/^PostFound missing 22 Nov 2026 · 10:00\.$/);
  });

  it('is not spoken of while every post is up', async () => {
    renderOverview([makePostInsights()]);
    await screen.findByTestId('social-insights');
    expect(screen.queryByTestId('social-deleted')).not.toBeInTheDocument();
  });

  it('is told apart in the table of posts, beside one that is up and one not looked for yet', async () => {
    renderOverview([gonePost({ post_id: 'a' }), makePostInsights({ post_id: 'b' }), makePostInsights({ post_id: 'c', last_seen_at: null })]);
    await screen.findByTestId('social-insights');
    await waitFor(() => expect(tableById('marketing-social-campaign-posts')).toHaveTextContent('Deleted'));
    const table = tableById('marketing-social-campaign-posts');
    // The chip is for the one that is gone; the others are words.
    expect([...table.querySelectorAll('.MuiChip-label')].map((chip) => chip.textContent)).toEqual(['Deleted']);
    expect(table).toHaveTextContent('Still up');
    expect(table).toHaveTextContent('—');
  });
});

describe('saying it has been seen', () => {
  it('takes the button away, keeps the post marked, and has the sidebar count again', async () => {
    const said = vi.fn();
    const counted = vi.fn();
    const after = makeInsights({ posts: [gonePost({ deletion_acknowledged_at: '2026-11-22T05:00:00.000Z' })] });
    renderOverview([gonePost()], [acknowledgeMock(after, { onRequest: said }), deletedPostsMock([], { onRequest: counted })]);
    fireEvent.click(await screen.findByRole('button', { name: 'Got it' }));
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Marked as seen.'));
    expect(said).toHaveBeenCalledWith({ id: 'p1' });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Got it' })).not.toBeInTheDocument());
    expect(screen.getByTestId('social-deleted')).toHaveTextContent('no longer on Instagram');
    await waitFor(() => expect(counted).toHaveBeenCalled());
  });

  it('says why when it could not be saved, and can be tried again', async () => {
    renderOverview([gonePost()], [acknowledgeMock(undefined, { failWith: 'You may not do that' })]);
    fireEvent.click(await screen.findByRole('button', { name: 'Got it' }));
    await waitFor(() => expect(toasts.notifyError).toHaveBeenCalledWith('You may not do that'));
    expect(screen.getByRole('button', { name: 'Got it' })).toBeEnabled();
  });
});

describe('the badge', () => {
  it('stands beside the state on the campaign’s own page', async () => {
    renderCampaigns(<CampaignDetailPage channel="INSTAGRAM" />, {
      mocks: [campaignDetailMock(makeCampaignDetail({ campaign: makePostCampaign({ deleted_posts: 1 }) })), networksMock(), insightsMock(makeInsights({ posts: [gonePost()] }))],
      entry: ENTRY,
      path: '/campaigns/social/instagram/:id',
    });
    expect(await screen.findByTestId('campaign-deleted-chip')).toHaveTextContent('Post deleted on Instagram');
  });

  it('counts, and is not there when nothing was deleted', async () => {
    const { rerender } = renderCampaigns(<DeletedChip campaign={makePostCampaign({ deleted_posts: 3 })} />, { mocks: [], entry: ENTRY });
    expect(screen.getByTestId('campaign-deleted-chip')).toHaveTextContent('3 posts deleted on Instagram');
    rerender(<DeletedChip campaign={makePostCampaign()} />);
    await settled();
    expect(screen.queryByTestId('campaign-deleted-chip')).not.toBeInTheDocument();
  });

  it('is in the lists of campaigns, whose state column is wide enough for it only where there are posts', () => {
    const args = { t: ((key: string) => key) as never, numbers: { count: String, percent: String, money: String } as never, formatDateTime: String, actions: () => [] };
    const stateOf = (channels: Parameters<typeof campaignColumns>[0]['channels']) => campaignColumns({ ...args, channels }).find((column) => column.field === 'state');
    expect(stateOf(['INSTAGRAM'])?.width).toBe(260);
    expect(stateOf(['EMAIL', 'X'])?.width).toBe(260);
    expect(stateOf(['EMAIL'])?.width).toBe(130);
    renderCampaigns(<>{stateOf(['INSTAGRAM'])?.cellRenderer?.(makePostCampaign({ deleted_posts: 2 }) as never, 0 as never)}</>, { mocks: [], entry: ENTRY });
    expect(screen.getByTestId('campaign-deleted-chip')).toHaveTextContent('2 posts deleted on Instagram');
  });
});

describe('the sidebar', () => {
  const socials = (nav: AppNavItem[]) => {
    const campaigns = nav.find((item) => item.labelKey === 'shell.nav.campaigns');
    const group = campaigns?.children?.find((item) => item.labelKey === 'shell.nav.socialsCampaign');
    return Object.fromEntries((group?.children ?? []).map((item) => [item.labelKey, item.badge?.count ?? null]));
  };
  const NONE = { 'shell.nav.instagram': null, 'shell.nav.facebook': null, 'shell.nav.threads': null, 'shell.nav.youtube': null, 'shell.nav.linkedin': null, 'shell.nav.x': null };

  it.each([['a manager', 'MARKETING_MANAGER'], ['an editor', 'MARKETING_EDITOR']])('counts the deleted posts beside their network for %s', (_who, role) => {
    expect(socials(buildNav([role]))).toEqual(NONE);
    const nav = buildNav([role], [], [{ channel: 'INSTAGRAM', count: 2 }, { channel: 'X', count: 1 }]);
    expect(socials(nav)).toEqual({ ...NONE, 'shell.nav.instagram': 2, 'shell.nav.x': 1 });
  });
});
