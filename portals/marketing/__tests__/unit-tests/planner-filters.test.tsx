import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useLocation } from 'react-router';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../testkit';
import { makeSocialCalendarItem, makeSocialScheduledPost, socialCalendarMock, socialScheduledPostsMock } from '../mocks';
import { calendarSettingsMock, makePlannerPost, makeQualityMark, refusedMock, weeklyGoalsMock } from '../mocks/planner.mock';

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
  useUserData: () => ({ user: null }),
}));

import { gridRange, monthWeeks } from '../../src/pages/social-accounts-page/publish/calendar-grid';
import PublishTab from '../../src/pages/social-accounts-page/publish/PublishTab';
import GoalProgress from '../../src/pages/social-accounts-page/planner/GoalProgress';
import { isNarrowed, oneOfList, passes, type PlannerFilters } from '../../src/pages/social-accounts-page/planner/filters/filters';
import { SOCIAL_WEEKLY_GOALS } from '../../src/pages/social-accounts-page/planner/queries';

beforeEach(() => dialogsMock.notify.mockReset());

const none: PlannerFilters = { status: null, label: null, quality: null, search: '' };

describe('filtering posts', () => {
  const post = makePlannerPost({ status: 'DRAFT', labels: ['Event'], text: 'Sunday Run Club', quality: makeQualityMark({ score: 60 }) });
  const check = (change: Partial<PlannerFilters>, of = post) => passes(of, { ...none, ...change }, 70);

  it('lets everything through until something narrows it', () => {
    expect(check({})).toBe(true);
    expect(isNarrowed(none)).toBe(false);
    expect(isNarrowed({ ...none, search: '  ' })).toBe(false);
    for (const change of [{ status: 'DRAFT' }, { label: 'Event' }, { quality: 'LOW' }, { search: 'run' }] as Partial<PlannerFilters>[]) {
      expect(isNarrowed({ ...none, ...change })).toBe(true);
    }
  });

  it('goes by status, by label whatever its capitals, and by words anywhere in the text', () => {
    expect([check({ status: 'DRAFT' }), check({ status: 'FAILED' })]).toEqual([true, false]);
    expect([check({ label: 'event' }), check({ label: 'Tips' })]).toEqual([true, false]);
    expect([check({ search: ' run CLUB ' }), check({ search: 'walk' })]).toEqual([true, false]);
  });

  it('goes by quality against the target', () => {
    const good = makePlannerPost({ quality: makeQualityMark({ score: 70, stale: true }) });
    const unchecked = makePlannerPost({ quality: null });
    expect([check({ quality: 'LOW' }), check({ quality: 'LOW' }, good), check({ quality: 'LOW' }, unchecked)]).toEqual([true, false, false]);
    expect([check({ quality: 'GOOD' }), check({ quality: 'GOOD' }, good), check({ quality: 'GOOD' }, unchecked)]).toEqual([false, true, false]);
    expect([check({ quality: 'UNCHECKED' }), check({ quality: 'UNCHECKED' }, unchecked)]).toEqual([false, true]);
    expect([check({ quality: 'STALE' }), check({ quality: 'STALE' }, good), check({ quality: 'STALE' }, unchecked)]).toEqual([false, true, false]);
  });

  it('reads nothing into an address it does not know', () => {
    expect(oneOfList(['A', 'B'], 'B')).toBe('B');
    expect(oneOfList(['A', 'B'], 'C')).toBeNull();
    expect(oneOfList(['A', 'B'], null)).toBeNull();
  });
});

function LocationProbe() {
  const { search } = useLocation();
  return <output data-testid="location">{search}</output>;
}

describe('the filters over the calendar', () => {
  const september = (items = [makeSocialCalendarItem()]) => socialCalendarMock(gridRange(monthWeeks('2026-09')), items);
  const renderAt = (path: string, mocks: MockedResponse[]) =>
    renderWithProviders(
      <>
        <PublishTab onCompose={vi.fn()} onOpenPost={vi.fn()} />
        <LocationProbe />
      </>,
      { mocks: [...mocks, calendarSettingsMock(), weeklyGoalsMock()], initialEntries: [path] },
    );
  const bar = () => within(screen.getByRole('group', { name: 'Narrow the calendar' }));
  const pick = (filter: string, option: string) => {
    fireEvent.mouseDown(bar().getByRole('combobox', { name: filter }));
    fireEvent.click(screen.getByRole('option', { name: option }));
  };
  const event = makeSocialCalendarItem({ id: 'e', labels: ['Event'], quality: makeQualityMark({ score: 90 }) });
  const draft = makeSocialCalendarItem({ id: 'd', status: 'DRAFT', at: '2026-09-18T10:00:00.000Z' });

  it('narrow it and are kept in the address beside what was there, and clear again', async () => {
    renderAt('/?selectedtab=publish', [september([event, draft])]);
    await screen.findByTestId('social-calendar-item-e');
    expect(screen.queryByTestId('planner-clear-filters')).not.toBeInTheDocument();
    pick('Label', 'Event');
    expect(screen.getByTestId('location')).toHaveTextContent('?selectedtab=publish&label=Event');
    expect(screen.queryByTestId('social-calendar-item-d')).not.toBeInTheDocument();
    pick('Label', 'Any label');
    pick('Status', 'Draft');
    expect(screen.queryByTestId('social-calendar-item-e')).not.toBeInTheDocument();
    pick('Quality', 'Not checked');
    fireEvent.change(bar().getByRole('searchbox', { name: 'Search posts' }), { target: { value: 'recap' } });
    expect(screen.getByTestId('social-calendar-item-d')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('?selectedtab=publish&post_status=DRAFT&quality=UNCHECKED&q=recap');
    fireEvent.click(screen.getByTestId('planner-clear-filters'));
    expect(screen.getByTestId('location')).toHaveTextContent(/^\?selectedtab=publish$/);
    expect(screen.getByTestId('social-calendar-item-e')).toBeInTheDocument();
  });

  it('open on a shared address, a label no longer kept included, and ignore what they do not know', async () => {
    renderAt('/?label=Retired&post_status=NOPE&quality=NOPE', [september([event, makeSocialCalendarItem({ id: 'r', labels: ['Retired'] })])]);
    expect(await screen.findByTestId('social-calendar-item-r')).toBeInTheDocument();
    expect(screen.queryByTestId('social-calendar-item-e')).not.toBeInTheDocument();
    expect(bar().getByRole('combobox', { name: 'Label' })).toHaveTextContent('Retired');
    expect(bar().getByRole('combobox', { name: 'Status' })).not.toHaveTextContent('NOPE');
  });

  it('reach the lists too, and say when nothing matches', async () => {
    renderAt('/?q=run', [
      september([]),
      socialScheduledPostsMock('QUEUE', [makeSocialScheduledPost({ id: 'q1', text: 'Sunday run' }), makeSocialScheduledPost({ id: 'q2', text: 'Walk' })]),
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Queue' }));
    expect(await screen.findByTestId('social-scheduled-q1')).toBeInTheDocument();
    expect(screen.queryByTestId('social-scheduled-q2')).not.toBeInTheDocument();
    fireEvent.change(bar().getByRole('searchbox', { name: 'Search posts' }), { target: { value: 'swim' } });
    expect(await screen.findByTestId('social-queue-nothing-matches')).toHaveTextContent('No post matches these filters.');
  });
});

describe('GoalProgress', () => {
  it('shows this week against each network’s goal', async () => {
    renderWithProviders(<GoalProgress />, {
      mocks: [
        weeklyGoalsMock([
          { platform: 'INSTAGRAM', goal: 5, published: 2, planned: 1 },
          { platform: 'X', goal: 1, published: 3, planned: 0 },
        ]),
      ],
    });
    expect(await screen.findByText('Instagram: 2 of 5 posted')).toBeInTheDocument();
    expect(screen.getByText('X: 3 of 1 posted')).toBeInTheDocument();
  });

  it('is not there without goals, or when they cannot be read', async () => {
    const { unmount } = renderWithProviders(<GoalProgress />, { mocks: [weeklyGoalsMock()] });
    await waitFor(() => expect(screen.queryByTestId('planner-goals')).not.toBeInTheDocument());
    unmount();
    renderWithProviders(<GoalProgress />, { mocks: [refusedMock(SOCIAL_WEEKLY_GOALS, {}, 'Not now')] });
    await waitFor(() => expect(screen.queryByTestId('planner-goals')).not.toBeInTheDocument());
  });
});
