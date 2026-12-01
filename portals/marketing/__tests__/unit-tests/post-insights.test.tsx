import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../testkit';
import { figure, noFigure } from '../mocks/social-campaigns.mock';
import { makePostInsight, postInsightsMock } from '../mocks/post-insights.mock';

// chart.js draws on a canvas jsdom does not implement; keep only the accessible stand-in.
vi.mock('react-chartjs-2', () => ({
  Bar: (props: { 'aria-label': string }) => <canvas role="img" aria-label={props['aria-label']} />,
}));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (value: string) => `on ${value.slice(0, 16)}` }),
}));
const dialogsMock = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...dialogsMock }));

import PostInsights from '../../src/pages/social-accounts-page/post-insights/PostInsights';
import SyncedPost from '../../src/pages/social-accounts-page/post-insights/SyncedPost';
import { SOCIAL_POST_INSIGHTS } from '../../src/pages/social-accounts-page/post-insights/queries';
import { isOutSomewhere } from '../../src/pages/social-accounts-page/publish/post-status';
import { SOCIAL_POST } from '../../src/pages/social-accounts-page/queries';
import { makeSocialPublishTarget } from '../mocks';

beforeEach(() => {
  dialogsMock.notifyError.mockReset();
  dialogsMock.notifySuccess.mockReset();
});
afterEach(() => vi.useRealTimers());

const asked = { kind: 'PLANNED', id: 'sp1' } as const;
const askedNow = { ...asked, refresh: true };
const rejected = (variables: Record<string, unknown>, message: string): MockedResponse => ({
  request: { query: SOCIAL_POST_INSIGHTS, variables },
  result: { errors: [new GraphQLError(message)] },
});
const renderInsights = (mocks: MockedResponse[]) => renderWithProviders(<PostInsights {...asked} />, { mocks });
const refreshButton = () => screen.getByTestId('post-insights-refresh');

describe('PostInsights', () => {
  it('says that the networks are being asked, then shows each one’s figures with what they count', async () => {
    renderInsights([
      postInsightsMock(asked, [
        makePostInsight({ figures: [...makePostInsight().figures, figure('LIKES', 402)] }),
        makePostInsight({ account_id: 'x1', account_name: 'Duncit on X', platform: 'X', figures: [figure('VIEWS', 40)], engagement_rate: null }),
      ]),
    ]);
    expect(screen.getByRole('progressbar', { name: 'Asking the networks' })).toBeInTheDocument();
    expect(screen.queryByTestId('post-insights-refresh')).not.toBeInTheDocument();

    const instagram = await screen.findByTestId('post-insights-ig1');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Insights' })).toContainElement(instagram);
    expect(screen.getByText('Instagram insights')).toBeInTheDocument();
    expect(screen.getByText('Duncit India · Read on 2026-09-14T08:00.')).toBeInTheDocument();
    expect(within(instagram).getByTestId('post-insight-views')).toHaveTextContent('12,400');
    expect(within(instagram).getByTestId('post-insight-reach')).toHaveTextContent('9,000');
    expect(within(instagram).getByTestId('post-insight-reach')).toHaveTextContent('People who saw it');
    expect(within(instagram).getByTestId('post-insight-likes')).toHaveTextContent(/^Likes402$/);
    expect(within(instagram).getByTestId('post-insight-avg_watch_s')).toHaveTextContent('8s');
    expect(within(instagram).getByTestId('post-insight-engagement_rate')).toHaveTextContent('4.2%');

    const onX = screen.getByTestId('post-insights-x1');
    expect(screen.getByText('X insights')).toBeInTheDocument();
    expect(within(onX).getByTestId('post-insight-views')).toHaveTextContent('40');
    expect(within(onX).queryByTestId('post-insight-engagement_rate')).not.toBeInTheDocument();
  });

  it('never shows a figure nobody gave as a zero: it says why it is missing', async () => {
    renderInsights([postInsightsMock(asked, [makePostInsight()])]);
    const card = await screen.findByTestId('post-insights-ig1');
    expect(within(card).queryByTestId('post-insight-saves')).not.toBeInTheDocument();
    const reasons = within(card).getAllByRole('listitem').map((item) => item.textContent);
    expect(reasons).toEqual(['Saves: The connection was not given instagram_manage_insights. Reconnect the account.', 'Post clicks: Instagram does not count this here.']);
  });

  it('shows only the reasons of a network that gave nothing, which was never read', async () => {
    renderInsights([postInsightsMock(asked, [makePostInsight({ account_name: '', read_at: null, engagement_rate: null, figures: [noFigure('VIEWS', 'DISCONNECTED', 'The account is no longer connected, so its figures stay as they were.')] })])]);
    const card = await screen.findByTestId('post-insights-ig1');
    expect(screen.getByText('Not connected any more · Not read yet.')).toBeInTheDocument();
    expect(within(card).getAllByRole('listitem')).toHaveLength(1);
    expect(within(card).queryByTestId(/^post-insight-/)).not.toBeInTheDocument();
  });

  it('says that the figures are older ones, and that a post is gone from its network', async () => {
    renderInsights([postInsightsMock(asked, [makePostInsight({ read_error: 'Instagram could not be reached. It is asked again later.', deleted_at: '2026-09-15T06:30:00.000Z' })])]);
    const card = await screen.findByTestId('post-insights-ig1');
    expect(within(card).getAllByRole('alert').map((alert) => alert.textContent)).toEqual([
      'Instagram no longer has this post. It was found missing on 2026-09-15T06:30.',
      'No newer figures than these could be read. Instagram could not be reached. It is asked again later.',
    ]);
    expect(within(card).getByTestId('post-insight-views')).toHaveTextContent('12,400');
  });

  it('explains figures that could not be loaded', async () => {
    renderInsights([rejected(asked, 'Post not found')]);
    expect(await screen.findByRole('alert')).toHaveTextContent('Post not found');
    expect(screen.queryByTestId('post-insights-refresh')).not.toBeInTheDocument();
  });

  it('puts under each network what it is given for it', async () => {
    renderWithProviders(<PostInsights {...asked} under={(insight) => <p>{`more of ${insight.account_id}`}</p>} />, {
      mocks: [postInsightsMock(asked, [makePostInsight(), makePostInsight({ account_id: 'ig2' })])],
    });
    expect(await screen.findByText('more of ig1')).toBeInTheDocument();
    expect(screen.getByText('more of ig2')).toBeInTheDocument();
  });

  it('asks the networks again when told to, and shows the new figures', async () => {
    const again = postInsightsMock(askedNow, [makePostInsight({ read_at: '2026-09-15T08:00:00.000Z', figures: [figure('VIEWS', 13000)] })]);
    renderInsights([postInsightsMock(asked, [makePostInsight()]), again]);
    await screen.findByTestId('post-insights-ig1');
    expect(again.result).not.toHaveBeenCalled();
    fireEvent.click(refreshButton());
    await waitFor(() => expect(screen.getByTestId('post-insight-views')).toHaveTextContent('13,000'));
    expect(again.result).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Duncit India · Read on 2026-09-15T08:00.')).toBeInTheDocument();
    await waitFor(() => expect(dialogsMock.notifySuccess).toHaveBeenCalledWith('The latest figures are in.'));
  });

  it('does not claim new figures when a network refused, which its card says', async () => {
    const why = 'Instagram is limiting how often it may be asked. It is asked again later.';
    renderInsights([postInsightsMock(asked, [makePostInsight()]), postInsightsMock(askedNow, [makePostInsight({ read_error: why })])]);
    await screen.findByTestId('post-insights-ig1');
    fireEvent.click(refreshButton());
    expect(await screen.findByRole('alert')).toHaveTextContent(why);
    expect(dialogsMock.notifySuccess).not.toHaveBeenCalled();
    expect(dialogsMock.notifyError).not.toHaveBeenCalled();
  });

  it('keeps the figures it has when the answer is empty, and claims nothing', async () => {
    const result = vi.fn(() => ({ data: null }));
    renderInsights([postInsightsMock(asked, [makePostInsight()]), { request: { query: SOCIAL_POST_INSIGHTS, variables: askedNow }, result }]);
    await screen.findByTestId('post-insights-ig1');
    fireEvent.click(refreshButton());
    await waitFor(() => expect(result).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(refreshButton()).toBeEnabled());
    expect(screen.getByTestId('post-insight-views')).toHaveTextContent('12,400');
    expect(dialogsMock.notifySuccess).not.toHaveBeenCalled();
  });

  it('keeps the figures it has when asking again fails, and says so', async () => {
    renderInsights([postInsightsMock(asked, [makePostInsight()]), rejected(askedNow, 'The server is busy')]);
    await screen.findByTestId('post-insights-ig1');
    fireEvent.click(refreshButton());
    await waitFor(() => expect(dialogsMock.notifyError).toHaveBeenCalledWith('The server is busy'));
    expect(screen.getByTestId('post-insight-views')).toHaveTextContent('12,400');
    await waitFor(() => expect(refreshButton()).toBeEnabled());
  });

  it('waits a minute after a read before it asks again, unless another network can be asked', async () => {
    const justNow = new Date().toISOString();
    const { unmount } = renderInsights([postInsightsMock(asked, [makePostInsight({ read_at: justNow })])]);
    await screen.findByTestId('post-insights-ig1');
    expect(refreshButton()).toBeDisabled();
    expect(refreshButton()).toHaveAccessibleDescription('Read less than a minute ago. Wait a moment before you ask again.');
    unmount();

    renderInsights([postInsightsMock(asked, [makePostInsight({ read_at: justNow }), makePostInsight({ account_id: 'ig2', read_at: null })])]);
    await screen.findByTestId('post-insights-ig2');
    expect(refreshButton()).toBeEnabled();
  });
});

describe('SyncedPost', () => {
  const detail = {
    __typename: 'SocialPostDetail',
    post: {
      __typename: 'SocialPost',
      id: 'p1',
      account_id: 'ig1',
      account_name: 'Duncit India',
      platform: 'INSTAGRAM',
      text: 'Make something',
      media_url: null,
      permalink: null,
      published_at: null,
      likes: 12,
      comments: 2,
      shares: 1,
      views: null,
      engagement: 15,
      engagement_rate: 1.2,
      ai_score: null,
      ai_analysis: null,
    },
    average: { __typename: 'SocialPostAverage', posts: 8, likes: 80, comments: 6, shares: 2, views: 3000, engagement: 88 },
    sentiment: { __typename: 'SocialSentimentSummary', positive: 5, neutral: 2, negative: 1, flagged: 1, pending: 0 },
    recent_comments: [],
  };
  const postMock = (result: MockedResponse['result']): MockedResponse => ({ request: { query: SOCIAL_POST, variables: { id: 'p1' } }, result });

  it('says what will show once the sync has read the post, and asks for nothing until then', () => {
    renderWithProviders(<SyncedPost postId={null} />);
    expect(screen.getByTestId('post-insights-unsynced')).toHaveTextContent('once the account’s next sync has read this post');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('shows the post against the account’s usual, the AI’s read of it and its comments', async () => {
    renderWithProviders(<SyncedPost postId="p1" />, { mocks: [postMock({ data: { socialPost: detail } })] });
    expect(screen.getByRole('progressbar', { name: 'Opening the post' })).toBeInTheDocument();
    expect(await screen.findByText('Account average: 80')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'This post compared with the account’s average' })).toBeInTheDocument();
    expect(screen.getByTestId('social-post-analyse')).toHaveTextContent('Analyse with AI');
    expect(screen.getByText('No comments yet.')).toBeInTheDocument();
  });

  it('explains a post that could not be loaded', async () => {
    renderWithProviders(<SyncedPost postId="p1" />, { mocks: [postMock({ errors: [new GraphQLError('Post not found')] })] });
    expect(await screen.findByRole('alert')).toHaveTextContent('Post not found');
  });
});

describe('isOutSomewhere', () => {
  it('is a post at least one network took', () => {
    const [waiting, refused, taken] = (['PENDING', 'FAILED', 'PUBLISHED'] as const).map((status) => makeSocialPublishTarget({ status }));
    expect(isOutSomewhere({ targets: [] })).toBe(false);
    expect(isOutSomewhere({ targets: [waiting, refused] })).toBe(false);
    expect(isOutSomewhere({ targets: [refused, taken] })).toBe(true);
  });
});
