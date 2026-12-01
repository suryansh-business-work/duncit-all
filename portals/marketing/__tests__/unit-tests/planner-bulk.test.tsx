import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { makeSocialCalendarItem, makeSocialPublishTarget, makeSocialScheduledPost, socialCalendarMock, socialScheduledPostMock, socialScheduledPostsMock } from '../mocks';
import { bulkMock, bulkResult, calendarSettingsMock, inPlanner, makePlanner, makePlannerPost, makeQualityMark, refusedMock, weeklyGoalsMock } from '../mocks/planner.mock';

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
const userCtx = vi.hoisted(() => ({ roles: ['MARKETING_MANAGER'] as string[] | undefined }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: userCtx.roles } }),
}));

import { gridRange, monthWeeks } from '../../src/pages/social-accounts-page/publish/calendar-grid';
import PublishTab from '../../src/pages/social-accounts-page/publish/PublishTab';
import ScheduledPostCard from '../../src/pages/social-accounts-page/publish/ScheduledPostCard';
import BulkBar from '../../src/pages/social-accounts-page/planner/bulk/BulkBar';
import BulkDeleteDialog from '../../src/pages/social-accounts-page/planner/bulk/BulkDeleteDialog';
import { isBusy, isMovable, isOut, isPlanned, isWaiting, keyOf, plannerPostOf } from '../../src/pages/social-accounts-page/planner/planner';
import { MAX_PICKED, useSelection } from '../../src/pages/social-accounts-page/planner/useSelection';
import { canPublish } from '../../src/pages/social-accounts-page/planner/roles';
import {
  DELETE_SOCIAL_CALENDAR_POSTS,
  LABEL_SOCIAL_POSTS,
  MOVE_SOCIAL_POSTS_TO_DRAFTS,
  RESCHEDULE_SOCIAL_POSTS,
} from '../../src/pages/social-accounts-page/planner/queries';

beforeEach(() => {
  dialogsMock.confirm.mockReset();
  dialogsMock.notify.mockReset();
  userCtx.roles = ['MARKETING_MANAGER'];
});
afterEach(() => vi.useRealTimers());

const september = (items = [makeSocialCalendarItem()]) => socialCalendarMock(gridRange(monthWeeks('2026-09')), items);
const renderTab = (mocks: ReturnType<typeof september>[], onCompose = vi.fn()) => {
  renderWithProviders(<PublishTab onCompose={onCompose} onOpenPost={vi.fn()} />, { mocks: [...mocks, calendarSettingsMock(), weeklyGoalsMock()] });
  return onCompose;
};
const ref = (id: string, kind: 'PLANNED' | 'PUBLISHED' = 'PLANNED') => ({ kind, id });
const pickFromMenu = async (id: string, choice: string) => {
  fireEvent.click(await screen.findByTestId(`social-calendar-actions-${id}`));
  fireEvent.click(screen.getByRole('menuitem', { name: choice }));
};

describe('what can be done with a post', () => {
  const states = ['DRAFT', 'PENDING_APPROVAL', 'SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'PARTIAL', 'FAILED'] as const;
  const where = (test: (post: ReturnType<typeof makePlannerPost>) => boolean) => states.filter((status) => test(makePlannerPost({ status })));

  it('depends on where it stands', () => {
    expect(where(isMovable)).toEqual(['DRAFT', 'PENDING_APPROVAL', 'SCHEDULED']);
    expect(where(isWaiting)).toEqual(['PENDING_APPROVAL', 'SCHEDULED']);
    expect(where(isOut)).toEqual(['PUBLISHED', 'PARTIAL']);
    expect(where(isBusy)).toEqual(['PUBLISHING']);
  });

  it('is little for a post read back from a network, which is out and not ours to change', () => {
    const network = makePlannerPost({ kind: 'PUBLISHED', status: 'PUBLISHED' });
    expect([isPlanned(network), isMovable(network), isWaiting(network), isOut(network)]).toEqual([false, false, false, true]);
  });

  it('reads a Duncit post by when it went out, else when it goes', () => {
    expect(plannerPostOf(makeSocialScheduledPost({ id: 's', published_at: '2026-09-14T10:00:00.000Z', labels: ['Event'] }))).toMatchObject({
      kind: 'PLANNED',
      id: 's',
      at: '2026-09-14T10:00:00.000Z',
      labels: ['Event'],
    });
    expect(plannerPostOf(makeSocialScheduledPost({ published_at: null, scheduled_at: null })).at).toBeNull();
    expect(keyOf(ref('s'))).toBe('PLANNED s');
  });

  it('is a manager’s where it reaches the networks', () => {
    expect(canPublish(['MARKETING_EDITOR', 'CITY_ADMIN'])).toBe(true);
    expect(canPublish(['MARKETING_EDITOR'])).toBe(false);
    expect(canPublish(undefined)).toBe(false);
  });
});

describe('useSelection', () => {
  const setup = () => {
    const onFull = vi.fn();
    return { onFull, hook: renderHook(() => useSelection(onFull)) };
  };
  const post = (id: string) => makePlannerPost({ id });

  it('is off, then ticks and unticks, clears, and forgets everything when it stops', () => {
    const { hook } = setup();
    expect(hook.result.current.picked).toBeNull();
    act(() => hook.result.current.setSelecting(true));
    expect(hook.result.current.picked?.size).toBe(0);
    act(() => hook.result.current.toggle(post('a')));
    act(() => hook.result.current.toggle(post('b')));
    act(() => hook.result.current.toggle(post('a')));
    expect([...(hook.result.current.picked?.keys() ?? [])]).toEqual(['PLANNED b']);
    act(() => hook.result.current.clear());
    expect(hook.result.current.picked?.size).toBe(0);
    act(() => hook.result.current.setSelecting(false));
    expect(hook.result.current.picked).toBeNull();
    // A tick starts it by itself.
    act(() => hook.result.current.toggle(post('a')));
    expect(hook.result.current.picked?.size).toBe(1);
  });

  it('holds as many as one change takes, and says when it is full', () => {
    const { hook, onFull } = setup();
    act(() => hook.result.current.pickAll(Array.from({ length: MAX_PICKED + 5 }, (_, i) => post(`p${i}`))));
    expect(hook.result.current.picked?.size).toBe(MAX_PICKED);
    act(() => hook.result.current.toggle(post('one-more')));
    expect(onFull).toHaveBeenCalledTimes(1);
    expect(hook.result.current.picked?.size).toBe(MAX_PICKED);
  });
});

describe('BulkBar', () => {
  const renderBar = (posts: ReturnType<typeof makePlannerPost>[], shown = posts) => {
    const planner = makePlanner();
    const onPickAll = vi.fn();
    const onClear = vi.fn();
    renderWithProviders(
      <BulkBar planner={planner} picked={new Map(posts.map((post) => [keyOf(post), post]))} shown={shown} onPickAll={onPickAll} onClear={onClear} />,
    );
    return { planner, onPickAll, onClear, bar: within(screen.getByRole('toolbar', { name: 'Actions for the selected posts' })) };
  };
  const draft = makePlannerPost({ id: 'd', status: 'DRAFT' });
  const scheduled = makePlannerPost({ id: 's' });
  const sent = makePlannerPost({ id: 'o', status: 'PUBLISHED' });
  const going = makePlannerPost({ id: 'g', status: 'PUBLISHING' });
  const network = makePlannerPost({ id: 'n', kind: 'PUBLISHED', status: 'PUBLISHED' });

  it('hands each action the ticked posts that can take it, never one that is going out', () => {
    const { planner, bar } = renderBar([draft, scheduled, sent, going, network]);
    expect(bar.getByText('5 posts selected')).toBeInTheDocument();
    fireEvent.click(bar.getByRole('button', { name: 'Check quality' }));
    fireEvent.click(bar.getByRole('button', { name: 'Reschedule' }));
    fireEvent.click(bar.getByRole('button', { name: 'Move to drafts' }));
    fireEvent.click(bar.getByRole('button', { name: 'Labels' }));
    fireEvent.click(bar.getByRole('button', { name: 'Delete' }));
    expect(planner.checkQuality).toHaveBeenCalledWith([draft, scheduled, sent, network]);
    expect(planner.reschedule).toHaveBeenCalledWith([draft, scheduled]);
    expect(planner.toDrafts).toHaveBeenCalledWith([scheduled]);
    expect(planner.label).toHaveBeenCalledWith([draft, scheduled, sent]);
    expect(planner.remove).toHaveBeenCalledWith([draft, scheduled, sent, network]);
  });

  it('switches off what no ticked post can take', () => {
    const { bar } = renderBar([network]);
    for (const name of ['Reschedule', 'Move to drafts', 'Labels']) expect(bar.getByRole('button', { name })).toBeDisabled();
    expect(bar.getByRole('button', { name: 'Delete' })).toBeEnabled();
  });

  it('is all off with nothing ticked and nothing shown', () => {
    const { bar } = renderBar([]);
    for (const button of bar.getAllByRole('button')) expect(button).toBeDisabled();
  });

  it('ticks everything shown, and clears', () => {
    const { bar, onPickAll, onClear } = renderBar([draft], [draft, scheduled]);
    fireEvent.click(bar.getByRole('button', { name: 'Select all 2 shown' }));
    expect(onPickAll).toHaveBeenCalledWith([draft, scheduled]);
    fireEvent.click(bar.getByRole('button', { name: 'Clear selection' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});

describe('BulkDeleteDialog', () => {
  const renderDialog = (posts: ReturnType<typeof makePlannerPost>[], mayDeleteFromNetworks = true) => {
    const onDelete = vi.fn((): Promise<unknown> => Promise.resolve(undefined));
    const onCancel = vi.fn();
    renderWithProviders(<BulkDeleteDialog posts={posts} mayDeleteFromNetworks={mayDeleteFromNetworks} onCancel={onCancel} onDelete={onDelete} />);
    return { onDelete, onCancel };
  };
  const sent = makePlannerPost({ status: 'PUBLISHED' });
  const network = makePlannerPost({ id: 'n', kind: 'PUBLISHED', status: 'PUBLISHED' });
  const alsoNetworks = () => screen.queryByRole('checkbox', { name: 'Also delete from the social networks' });

  it('deletes from Duncit only unless the networks are ticked, and never by default', async () => {
    const { onDelete } = renderDialog([sent]);
    expect(screen.getByRole('dialog', { name: 'Delete this post?' })).toBeInTheDocument();
    expect(alsoNetworks()).not.toBeChecked();
    fireEvent.click(screen.getByTestId('planner-delete-confirm'));
    await waitFor(() => expect(onDelete).toHaveBeenLastCalledWith(false));
    fireEvent.click(alsoNetworks() as HTMLElement);
    fireEvent.click(screen.getByTestId('planner-delete-confirm'));
    await waitFor(() => expect(onDelete).toHaveBeenLastCalledWith(true));
  });

  it('says nothing about networks for posts that are not out', () => {
    renderDialog([makePlannerPost(), makePlannerPost({ id: 'd', status: 'DRAFT' })]);
    expect(screen.getByRole('dialog', { name: 'Delete 2 posts?' })).toBeInTheDocument();
    expect(alsoNetworks()).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('tells an editor that the networks are a manager’s', () => {
    renderDialog([sent], false);
    expect(alsoNetworks()).not.toBeInTheDocument();
    expect(screen.getByText('Only a marketing manager can delete posts from the social networks.')).toBeInTheDocument();
  });

  it('cannot delete a post that is on its network only until the networks are ticked', () => {
    renderDialog([network]);
    expect(screen.getByText(/1 post is on its network only/)).toBeInTheDocument();
    expect(screen.getByTestId('planner-delete-confirm')).toBeDisabled();
    fireEvent.click(alsoNetworks() as HTMLElement);
    expect(screen.getByTestId('planner-delete-confirm')).toBeEnabled();
    expect(screen.queryByText(/on its network only/)).not.toBeInTheDocument();
  });

  it('cancels, and stays open while it deletes', async () => {
    const { onDelete, onCancel } = renderDialog([sent]);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    let finish: () => void = () => undefined;
    onDelete.mockImplementation(() => new Promise((resolve) => (finish = () => resolve(undefined))));
    fireEvent.click(screen.getByTestId('planner-delete-confirm'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled());
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
    await act(() => Promise.resolve(finish()));
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled();
  });
});

describe('changing posts from the calendar', () => {
  it('deletes a ticked batch, shows the ones that stayed with the reason, and unticks', async () => {
    const items = [makeSocialCalendarItem({ id: 'a', text: 'Draft one', status: 'DRAFT' }), makeSocialCalendarItem({ id: 'b', text: '', at: '2026-09-18T10:00:00.000Z' })];
    const remove = bulkMock(
      DELETE_SOCIAL_CALENDAR_POSTS,
      'deleteSocialCalendarPosts',
      { posts: [ref('a'), ref('b')], from_networks: false },
      bulkResult([ref('a'), ref('b')], { b: 'This post is going out right now.' }),
    );
    renderTab([september(items), remove.mock, september([items[1]])]);
    await screen.findByTestId('social-calendar-item-a');
    fireEvent.click(screen.getByTestId('planner-select-mode'));
    expect(screen.getByTestId('planner-select-mode')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('planner-select-all'));
    expect(screen.getByText('2 posts selected')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('planner-bulk-delete'));
    fireEvent.click(screen.getByTestId('planner-delete-confirm'));

    const problems = await screen.findByTestId('planner-problems');
    expect(problems).toHaveTextContent('1 post was left as it was');
    expect(problems).toHaveTextContent('Post without text: This post is going out right now.');
    expect(remove.calls).toHaveBeenCalledTimes(1);
    expect(dialogsMock.notify).toHaveBeenCalledWith('1 post deleted', 'success');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText('0 posts selected')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId('social-calendar-item-a')).not.toBeInTheDocument());

    fireEvent.click(within(problems).getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('planner-problems')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('planner-select-mode'));
    expect(screen.queryByTestId('planner-bulk-bar')).not.toBeInTheDocument();
  });

  it('deletes one post from its networks when that is ticked', async () => {
    const remove = bulkMock(DELETE_SOCIAL_CALENDAR_POSTS, 'deleteSocialCalendarPosts', { posts: [ref('c1')], from_networks: true }, bulkResult([ref('c1')]));
    renderTab([september([makeSocialCalendarItem({ status: 'PUBLISHED' })]), remove.mock, september([])]);
    await pickFromMenu('c1', 'Delete');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Also delete from the social networks' }));
    fireEvent.click(screen.getByTestId('planner-delete-confirm'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('1 post deleted', 'success'));
    expect(screen.queryByTestId('planner-problems')).not.toBeInTheDocument();
  });

  it('keeps the dialog open and says why when the server refuses, and closes on cancel', async () => {
    renderTab([september(), refusedMock(DELETE_SOCIAL_CALENDAR_POSTS, { posts: [ref('c1')], from_networks: false }, 'The server is away')]);
    await pickFromMenu('c1', 'Delete');
    fireEvent.click(screen.getByTestId('planner-delete-confirm'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('The server is away', 'error'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('says nothing was changed when the answer is empty, or gives no reason', async () => {
    const nothing = { request: { query: MOVE_SOCIAL_POSTS_TO_DRAFTS, variables: { ids: ['c1'] } }, result: { data: { moveSocialPostsToDrafts: null } } };
    const noReason = bulkMock(MOVE_SOCIAL_POSTS_TO_DRAFTS, 'moveSocialPostsToDrafts', { ids: ['c1'] }, { done: 0, failed: 1, results: [{ ...ref('c1'), ok: false, message: null }] });
    renderTab([september(), nothing, september(), noReason.mock, september()]);
    await pickFromMenu('c1', 'Move to drafts');
    await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
    expect(screen.queryByTestId('planner-problems')).not.toBeInTheDocument();
    await pickFromMenu('c1', 'Move to drafts');
    expect(await screen.findByTestId('planner-problems')).toHaveTextContent('Run club recap:');
    expect(dialogsMock.notify).not.toHaveBeenCalled();
  });

  it('moves a post in time', async () => {
    const move = bulkMock(RESCHEDULE_SOCIAL_POSTS, 'rescheduleSocialPosts', { ids: ['c1'], shift_minutes: 120 }, bulkResult([ref('c1')]));
    renderTab([september(), move.mock, september()]);
    await pickFromMenu('c1', 'Reschedule');
    const dialog = screen.getByRole('dialog', { name: 'Reschedule this post' });
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: 'How to move them' }));
    fireEvent.click(screen.getByRole('option', { name: 'By days or hours' }));
    fireEvent.change(within(dialog).getByRole('spinbutton', { name: 'Move by' }), { target: { value: '2' } });
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: 'Unit' }));
    fireEvent.click(screen.getByRole('option', { name: 'Hours' }));
    fireEvent.click(within(dialog).getByTestId('planner-reschedule-save'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('1 post rescheduled', 'success'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('moves a post to the day it is dropped on, at the same hour', async () => {
    const move = bulkMock(RESCHEDULE_SOCIAL_POSTS, 'rescheduleSocialPosts', { ids: ['c1'], scheduled_at: '2026-09-21T10:00:00.000Z' }, bulkResult([ref('c1')]));
    renderTab([september(), move.mock, september()]);
    fireEvent.dragStart(await screen.findByTestId('social-calendar-item-c1'), { dataTransfer: { setData: vi.fn() } });
    fireEvent.dragOver(screen.getByTestId('social-calendar-cell-2026-09-21'));
    fireEvent.drop(screen.getByTestId('social-calendar-cell-2026-09-21'));
    await waitFor(() => expect(move.calls).toHaveBeenCalledTimes(1));
  });

  it('takes a waiting post back to drafts', async () => {
    const back = bulkMock(MOVE_SOCIAL_POSTS_TO_DRAFTS, 'moveSocialPostsToDrafts', { ids: ['c1'] }, bulkResult([ref('c1')]));
    renderTab([september(), back.mock, september()]);
    await pickFromMenu('c1', 'Move to drafts');
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('1 post moved to drafts', 'success'));
  });

  it('labels a post from the team’s list', async () => {
    const label = bulkMock(LABEL_SOCIAL_POSTS, 'labelSocialPosts', { ids: ['c1'], add: ['Event'], remove: [] }, bulkResult([ref('c1')]));
    renderTab([september(), label.mock, september()]);
    await pickFromMenu('c1', 'Labels');
    const dialog = screen.getByRole('dialog', { name: 'Labels of this post' });
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: 'Add' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Event' }));
    fireEvent.click(within(dialog).getByTestId('planner-labels-save'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Labels changed on 1 post', 'success'));
  });

  it('says so when no more posts can be ticked', async () => {
    const items = Array.from({ length: MAX_PICKED + 1 }, (_, i) => makeSocialCalendarItem({ id: `p${i}`, status: 'DRAFT' }));
    renderTab([september(items)]);
    await screen.findByTestId('social-calendar-item-p0');
    fireEvent.click(screen.getByTestId('planner-select-mode'));
    fireEvent.click(screen.getByTestId('planner-select-all'));
    fireEvent.click(screen.getByRole('button', { name: `+${MAX_PICKED - 2} more` }));
    fireEvent.click(screen.getByTestId(`social-calendar-item-p${MAX_PICKED}`));
    expect(dialogsMock.notify).toHaveBeenCalledWith('Pick at most 100 posts at a time.', 'info');
  });

  it('forgets the ticks when another view is opened', async () => {
    renderTab([september(), socialScheduledPostsMock('QUEUE', [])]);
    await screen.findByTestId('social-calendar-item-c1');
    fireEvent.click(screen.getByTestId('planner-select-mode'));
    fireEvent.click(screen.getByRole('button', { name: 'Queue' }));
    expect(screen.queryByTestId('planner-bulk-bar')).not.toBeInTheDocument();
  });
});

describe('posts in a list', () => {
  const queue = makeSocialScheduledPost({ id: 'q1', text: 'Sunday run', labels: ['Event'], quality: makeQualityMark({ score: 55, stale: true }) });
  const other = makeSocialScheduledPost({ id: 'q2', text: '' });

  it('are ticked on their cards and deleted together', async () => {
    const remove = bulkMock(DELETE_SOCIAL_CALENDAR_POSTS, 'deleteSocialCalendarPosts', { posts: [ref('q2')], from_networks: false }, bulkResult([ref('q2')]));
    renderTab([september([]), socialScheduledPostsMock('QUEUE', [queue, other]), remove.mock, socialScheduledPostsMock('QUEUE', [queue])]);
    fireEvent.click(screen.getByRole('button', { name: 'Queue' }));
    const card = await screen.findByTestId('social-scheduled-q1');
    expect(within(card).getByTestId('social-post-label')).toHaveTextContent('Event');
    expect(within(card).getByLabelText('Quality 55 out of 100, before the last change')).toHaveTextContent('55');
    fireEvent.click(screen.getByTestId('planner-select-mode'));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select: Sunday run' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select: Post without text' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select: Sunday run' }));
    expect(screen.getByRole('checkbox', { name: 'Select: Post without text' })).toBeChecked();
    fireEvent.click(screen.getByTestId('planner-bulk-delete'));
    fireEvent.click(screen.getByTestId('planner-delete-confirm'));
    await waitFor(() => expect(screen.queryByTestId('social-scheduled-q2')).not.toBeInTheDocument());
  });

  it('are copied, moved and checked from their cards', () => {
    const planner = makePlanner();
    renderWithProviders(inPlanner(planner, <ScheduledPostCard post={queue} onEdit={vi.fn()} />));
    const placed = expect.objectContaining({ id: 'q1', kind: 'PLANNED' });
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reschedule' }));
    fireEvent.click(screen.getByRole('button', { name: 'Quality' }));
    expect(planner.duplicate).toHaveBeenCalledWith(placed);
    expect(planner.reschedule).toHaveBeenCalledWith([placed]);
    expect(planner.showQuality).toHaveBeenCalledWith(placed);
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('cannot be moved once they are out, and offer nothing while they go out', () => {
    const { unmount } = renderWithProviders(inPlanner(makePlanner(), <ScheduledPostCard post={makeSocialScheduledPost({ status: 'PUBLISHED' })} onEdit={vi.fn()} />));
    expect(screen.queryByRole('button', { name: 'Reschedule' })).not.toBeInTheDocument();
    unmount();
    renderWithProviders(inPlanner(makePlanner(), <ScheduledPostCard post={makeSocialScheduledPost({ status: 'PUBLISHING' })} onEdit={vi.fn()} />));
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('that are out are deleted through the dialog that asks about their networks, after the card’s own dialog has closed', async () => {
    const sent = makeSocialScheduledPost({ id: 'c1', status: 'PUBLISHED', published_at: '2026-09-17T10:00:00.000Z', targets: [makeSocialPublishTarget({ status: 'PUBLISHED' })] });
    renderTab([september([makeSocialCalendarItem({ status: 'PUBLISHED' })]), socialScheduledPostMock(sent)]);
    fireEvent.click(await screen.findByTestId('social-calendar-item-c1'));
    const card = await screen.findByTestId('social-scheduled-c1');
    fireEvent.click(within(card).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('dialog', { name: 'Delete this post?' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId('social-scheduled-c1')).not.toBeInTheDocument());
  });

  it('that are out are deleted the same way from a list', () => {
    const planner = makePlanner();
    renderWithProviders(inPlanner(planner, <ScheduledPostCard post={makeSocialScheduledPost({ id: 'o', status: 'PARTIAL' })} onEdit={vi.fn()} />));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(planner.remove).toHaveBeenCalledWith([expect.objectContaining({ id: 'o' })]);
    expect(dialogsMock.confirm).not.toHaveBeenCalled();
  });
});
