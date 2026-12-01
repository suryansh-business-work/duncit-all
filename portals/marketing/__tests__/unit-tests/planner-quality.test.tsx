import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../testkit';
import { makeSocialCalendarItem, makeSocialScheduledPost, socialCalendarMock, socialScheduledPostMock } from '../mocks';
import {
  calendarSettingsMock,
  gqlPostQuality,
  makeCalendarSettings,
  makePlanner,
  makePlannerPost,
  makePostQuality,
  makeQualityMark,
  makeQualityReport,
  qualityCheckMock,
  qualityReportMock,
  weeklyGoalsMock,
} from '../mocks/planner.mock';

const clock = vi.hoisted(() => ({
  now: () => new Date('2026-09-15T08:00:00.000Z'),
  dayKey: (value: Date | string) => (typeof value === 'string' ? value : value.toISOString()).slice(0, 10),
  formatTime: (value: string) => `at ${value.slice(11, 16)}`,
  formatDateTime: (value: string) => `on ${value.slice(0, 10)}`,
}));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => clock,
}));
const dialogsMock = vi.hoisted(() => ({ confirm: vi.fn(), notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  useConfirm: () => dialogsMock.confirm,
  notify: dialogsMock.notify,
}));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: ['MARKETING_MANAGER'] } }),
}));

import { gridRange, monthWeeks } from '../../src/pages/social-accounts-page/publish/calendar-grid';
import PublishTab from '../../src/pages/social-accounts-page/publish/PublishTab';
import QualityChip from '../../src/pages/social-accounts-page/planner/quality/QualityChip';
import QualityDrawer from '../../src/pages/social-accounts-page/planner/quality/QualityDrawer';
import QualityReport from '../../src/pages/social-accounts-page/planner/quality/QualityReport';
import QualityResult from '../../src/pages/social-accounts-page/planner/quality/QualityResult';
import { reportRange } from '../../src/pages/social-accounts-page/planner/quality/report-period';
import { SOCIAL_POST_QUALITY, SOCIAL_QUALITY_REPORT, type PostQuality, type PostRef } from '../../src/pages/social-accounts-page/planner/queries';

beforeEach(() => {
  dialogsMock.confirm.mockReset();
  dialogsMock.notify.mockReset();
});
afterEach(() => vi.useRealTimers());

const ref = (id: string): PostRef => ({ kind: 'PLANNED', id });
const september = (items = [makeSocialCalendarItem()]) => socialCalendarMock(gridRange(monthWeeks('2026-09')), items);
const postQualityMock = (post: PostRef, quality: PostQuality | null): MockedResponse => ({
  request: { query: SOCIAL_POST_QUALITY, variables: { kind: post.kind, id: post.id } },
  result: { data: { socialPostQuality: quality && gqlPostQuality(quality) } },
});

describe('QualityChip', () => {
  it('says the score, and whether it is still true of the post', () => {
    const { rerender } = renderWithProviders(<QualityChip mark={makeQualityMark({ score: 70 })} minScore={70} />);
    expect(screen.getByLabelText('Quality 70 out of 100')).toHaveTextContent('70');
    rerender(<QualityChip mark={makeQualityMark({ score: 69, stale: true })} minScore={70} />);
    expect(screen.getByLabelText('Quality 69 out of 100, before the last change')).toBeInTheDocument();
    rerender(<QualityChip mark={null} minScore={70} />);
    expect(screen.queryByTestId('planner-quality-chip')).not.toBeInTheDocument();
  });
});

describe('QualityResult', () => {
  it('shows the score against the target, each parameter with its reason and fix, and the suggested text', () => {
    const onUseText = vi.fn();
    renderWithProviders(<QualityResult quality={makePostQuality()} minScore={70} onUseText={onUseText} />);
    expect(screen.getByText('60/100')).toBeInTheDocument();
    expect(screen.getByText('Below your target of 70.')).toBeInTheDocument();
    const [hook, action] = screen.getAllByTestId('planner-quality-parameter');
    expect(hook).toHaveTextContent('A strong hook9/10It opens with a question.');
    expect(hook).not.toHaveTextContent('What to change');
    expect(action).toHaveTextContent('What to change: End with the sign-up link.');
    expect(within(action).getByRole('progressbar', { name: 'A clear call to action' })).toHaveAttribute('aria-valuenow', '30');
    fireEvent.click(screen.getByTestId('planner-use-text'));
    expect(onUseText).toHaveBeenCalledWith('Who runs on Sunday? Sign up today.');
  });

  it('says when the post changed since, and offers no text where none is needed or the post cannot change', () => {
    const { rerender } = renderWithProviders(<QualityResult quality={makePostQuality({ score: 90, stale: true, improved_text: '', summary: '' })} minScore={70} onUseText={vi.fn()} />);
    expect(screen.getByText('The post or the quality parameters changed after this check.')).toBeInTheDocument();
    expect(screen.queryByText(/Below your target/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('planner-improved-text')).not.toBeInTheDocument();
    rerender(<QualityResult quality={makePostQuality()} minScore={70} />);
    expect(screen.getByTestId('planner-improved-text')).toBeInTheDocument();
    expect(screen.queryByTestId('planner-use-text')).not.toBeInTheDocument();
  });
});

describe('QualityDrawer', () => {
  const renderDrawer = (mocks: MockedResponse[], post = makePlannerPost(), checking = false) => {
    const handlers = { onCheck: vi.fn(), onUseText: vi.fn(), onClose: vi.fn() };
    renderWithProviders(<QualityDrawer post={post} minScore={70} checking={checking} {...handlers} />, { mocks });
    return handlers;
  };

  it('shows the last check with when it was made, and checks again', async () => {
    const { onCheck, onUseText, onClose } = renderDrawer([postQualityMock(ref('c1'), makePostQuality())]);
    expect(await screen.findByTestId('planner-quality-result')).toBeInTheDocument();
    expect(screen.getByText('Checked on 2026-09-14')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(onCheck).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('planner-use-text'));
    expect(onUseText).toHaveBeenCalledWith('Who runs on Sunday? Sign up today.');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('explains a post never checked', async () => {
    renderDrawer([postQualityMock(ref('c1'), null)]);
    expect(await screen.findByText(/This post has not been checked yet/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check quality' })).toBeEnabled();
  });

  it('offers no new words for a post that is out', async () => {
    const network = makePlannerPost({ kind: 'PUBLISHED', status: 'PUBLISHED', id: 'n1' });
    renderDrawer([postQualityMock(network, makePostQuality())], network);
    expect(await screen.findByTestId('planner-improved-text')).toBeInTheDocument();
    expect(screen.queryByTestId('planner-use-text')).not.toBeInTheDocument();
  });

  it('waits for a check that is running, and says why the last one cannot be read', async () => {
    renderDrawer([{ request: { query: SOCIAL_POST_QUALITY, variables: { kind: 'PLANNED', id: 'c1' } }, result: { errors: [new GraphQLError('Not now')] } }], makePlannerPost(), true);
    expect(await screen.findByText('Not now')).toBeInTheDocument();
    expect(screen.getByTestId('planner-quality-check')).toBeDisabled();
    expect(screen.queryByText(/has not been checked yet/)).not.toBeInTheDocument();
  });
});

describe('the period of a report', () => {
  it('is whole days around today', () => {
    const day = (offset: number) => new Date(2026, 8, 15 + offset).toISOString();
    expect(reportRange('LAST', '2026-09-15')).toEqual({ from: day(-30), to: day(1) });
    expect(reportRange('NEXT', '2026-09-15')).toEqual({ from: day(0), to: day(30) });
    expect(reportRange('BOTH', '2026-09-15')).toEqual({ from: day(-30), to: day(30) });
  });
});

describe('QualityReport', () => {
  const both = reportRange('BOTH', '2026-09-15');
  const renderReport = (mocks: MockedResponse[], checking = false, platform: 'X' | null = null) => {
    const planner = makePlanner();
    renderWithProviders(<QualityReport planner={planner} checking={checking} platform={platform} />, { mocks });
    return planner;
  };

  it('shows the numbers, the bars and the posts to look at first', async () => {
    const weak = makeSocialCalendarItem({ id: 'w', text: 'Weak one', quality: makeQualityMark({ score: 30 }) });
    const planner = renderReport([qualityReportMock(both, makeQualityReport({ weakest: [weak, makeSocialCalendarItem({ id: 'w2', text: '', quality: makeQualityMark() })], to_check: [ref('a'), ref('b')] }))]);
    const tiles = await screen.findByTestId('planner-report-tiles');
    expect(tiles).toHaveTextContent('74/100');
    expect(tiles).toHaveTextContent('10 of 12');
    expect(tiles).toHaveTextContent('Below 70');
    const parameters = screen.getByTestId('planner-report-parameters');
    expect(parameters).toHaveTextContent('A clear call to action5.4/1010 posts');
    expect(parameters).toHaveTextContent('A strong hook8/101 post');
    expect(screen.getByTestId('planner-report-networks')).toHaveTextContent('Instagram71/1006 posts');
    expect(screen.getByText('No checked post has reached your target yet.')).toBeInTheDocument();
    expect(screen.getByTestId('planner-report-post-w2')).toHaveTextContent('Post without text');
    fireEvent.click(screen.getByTestId('planner-report-post-w'));
    expect(planner.showQuality).toHaveBeenCalledWith(expect.objectContaining({ id: 'w', kind: 'PLANNED' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check 2 posts' }));
    expect(planner.checkQuality).toHaveBeenCalledWith([expect.objectContaining(ref('a')), expect.objectContaining(ref('b'))]);
  });

  it('is for one network when it is given one, and for the period picked', async () => {
    const next = { ...reportRange('NEXT', '2026-09-15'), platform: 'X' };
    renderReport([qualityReportMock({ ...both, platform: 'X' }), qualityReportMock(next, makeQualityReport({ posts: 4, checked: 3 }))], false, 'X');
    expect(await screen.findByText('10 of 12')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Period' }));
    fireEvent.click(screen.getByRole('option', { name: 'Next 30 days' }));
    expect(await screen.findByText('3 of 4')).toBeInTheDocument();
  });

  it('has nothing to show before anything is checked, and waits for a running check', async () => {
    const empty = makeQualityReport({ checked: 0, average_score: null, parameters: [], platforms: [], to_check: [ref('a')] });
    renderReport([qualityReportMock(both, empty)], true);
    expect(await screen.findByTestId('planner-nothing-checked')).toBeInTheDocument();
    expect(screen.getByTestId('planner-report-tiles')).toHaveTextContent('Not yet');
    expect(screen.queryByTestId('planner-report-parameters')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check 1 post' })).toBeDisabled();
  });

  it('says why it could not be read', async () => {
    renderReport([{ request: { query: SOCIAL_QUALITY_REPORT, variables: both }, result: { errors: [new GraphQLError('Report is down')] } }]);
    expect(await screen.findByText('Report is down')).toBeInTheDocument();
    expect(screen.queryByTestId('planner-report-tiles')).not.toBeInTheDocument();
  });
});

describe('checking posts from the page', () => {
  const renderTab = (mocks: MockedResponse[], onCompose = vi.fn()) => {
    renderWithProviders(<PublishTab onCompose={onCompose} onOpenPost={vi.fn()} />, {
      mocks: [...mocks, calendarSettingsMock(makeCalendarSettings({ quality_min_score: 50 })), weeklyGoalsMock()],
    });
    return onCompose;
  };
  const tick = async (ids: string[]) => {
    await screen.findByTestId(`social-calendar-item-${ids[0]}`);
    fireEvent.click(screen.getByTestId('planner-select-mode'));
    for (const id of ids) fireEvent.click(screen.getByTestId(`social-calendar-item-${id}`));
    fireEvent.click(within(screen.getByTestId('planner-bulk-bar')).getByRole('button', { name: 'Check quality' }));
    await act(() => Promise.resolve());
  };
  /** Six posts on two days, so none is folded away. */
  const six = Array.from({ length: 6 }, (_, i) => makeSocialCalendarItem({ id: `p${i}`, text: i === 5 ? '' : `Post ${i}`, at: `2026-09-${17 + (i % 2)}T1${i}:00:00.000Z` }));
  const ids = six.map((item) => item.id);

  it('checks a few at a time, and lists the ones that could not be checked with the reason', async () => {
    const first = qualityCheckMock(ids.slice(0, 5).map((id) => ({ ...ref(id), quality: makePostQuality(), message: null })));
    const second = qualityCheckMock([{ ...ref('p5'), quality: null, message: 'The AI is switched off' }]);
    renderTab([september(six), first.mock, second.mock, september(six)]);
    await tick(ids);
    expect(await screen.findByTestId('planner-problems')).toHaveTextContent('Post without text: The AI is switched off');
    expect(first.calls).toHaveBeenCalledTimes(1);
    expect(second.calls).toHaveBeenCalledTimes(1);
    expect(dialogsMock.notify).toHaveBeenCalledWith('5 posts checked', 'success');
    expect(screen.queryByTestId('planner-progress')).not.toBeInTheDocument();
    expect(dialogsMock.confirm).not.toHaveBeenCalled();
  });

  it('shows how far it has come, and reports a failed request', async () => {
    const slow = { ...qualityCheckMock([{ ...ref('p0'), quality: makePostQuality(), message: null }]).mock, delay: 60 };
    renderTab([september(six), { ...slow, result: { errors: [new GraphQLError('Server is away')] } }]);
    await tick(['p0']);
    expect(await screen.findByTestId('planner-progress')).toHaveTextContent('Checking post quality: 0 of 1');
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Server is away', 'error'));
    expect(screen.queryByTestId('planner-progress')).not.toBeInTheDocument();
  });

  it('says nothing was checked when nothing was', async () => {
    renderTab([september(six), qualityCheckMock([{ ...ref('p0'), quality: null, message: null }]).mock, september(six)]);
    await tick(['p0']);
    expect(await screen.findByTestId('planner-problems')).toHaveTextContent('Post 0:');
    expect(dialogsMock.notify).not.toHaveBeenCalled();
  });

  it('counts nothing for an empty answer', async () => {
    const nothing = { request: qualityCheckMock([{ ...ref('p0'), quality: null, message: null }]).mock.request, result: { data: { checkSocialPostsQuality: null } } };
    renderTab([september(six), nothing, september(six)]);
    await tick(['p0']);
    await waitFor(() => expect(screen.queryByTestId('planner-progress')).not.toBeInTheDocument());
    expect(screen.queryByTestId('planner-problems')).not.toBeInTheDocument();
    expect(dialogsMock.notify).not.toHaveBeenCalled();
  });

  const report = (count: number) => qualityReportMock(reportRange('BOTH', '2026-09-15'), makeQualityReport({ to_check: Array.from({ length: count }, (_, i) => ref(`r${i}`)) }));

  it('asks first before many AI calls, and makes none when the answer is no', async () => {
    dialogsMock.confirm.mockResolvedValue(false);
    renderTab([september([]), report(11)]);
    fireEvent.click(screen.getByRole('button', { name: 'Quality' }));
    expect(screen.queryByTestId('planner-filters')).not.toBeInTheDocument();
    expect(screen.queryByTestId('planner-select-mode')).not.toBeInTheDocument();
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Check 11 posts' }));
    });
    expect(dialogsMock.confirm).toHaveBeenCalledWith({ title: 'Check 11 posts?', message: 'Every post is one AI call, and this can take a minute or two.' });
    expect(screen.queryByTestId('planner-progress')).not.toBeInTheDocument();
  });

  it('checks every post of a large batch once that is agreed', async () => {
    dialogsMock.confirm.mockResolvedValue(true);
    const batch = (from: number, to: number) =>
      qualityCheckMock(Array.from({ length: to - from }, (_, i) => ({ ...ref(`r${from + i}`), quality: makePostQuality(), message: null })));
    const batches = [batch(0, 5), batch(5, 10), batch(10, 11)];
    renderTab([september([]), report(11), ...batches.map((each) => each.mock), report(0)]);
    fireEvent.click(screen.getByRole('button', { name: 'Quality' }));
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Check 11 posts' }));
    });
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('11 posts checked', 'success'));
    for (const each of batches) expect(each.calls).toHaveBeenCalledTimes(1);
  });

  it('opens a post’s quality from its menu, checks it, and puts the suggested text into the composer', async () => {
    const check = qualityCheckMock([{ ...ref('c1'), quality: makePostQuality(), message: null }]);
    const onCompose = renderTab([
      september(),
      postQualityMock(ref('c1'), null),
      check.mock,
      september(),
      postQualityMock(ref('c1'), makePostQuality()),
      socialScheduledPostMock(makeSocialScheduledPost({ id: 'c1' })),
    ]);
    fireEvent.click(await screen.findByTestId('social-calendar-actions-c1'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Quality' }));
    await screen.findByText(/has not been checked yet/);
    fireEvent.click(screen.getByTestId('planner-quality-check'));
    fireEvent.click(await screen.findByTestId('planner-use-text'));
    await waitFor(() =>
      expect(onCompose).toHaveBeenCalledWith({ post: expect.objectContaining({ id: 'c1' }), text: 'Who runs on Sunday? Sign up today.' }),
    );
    await waitFor(() => expect(screen.queryByTestId('planner-quality-drawer')).not.toBeInTheDocument());
  });

  it('closes a post’s quality again', async () => {
    renderTab([september(), postQualityMock(ref('c1'), null)]);
    fireEvent.click(await screen.findByTestId('social-calendar-actions-c1'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Quality' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('planner-quality-drawer')).not.toBeInTheDocument());
  });
});
