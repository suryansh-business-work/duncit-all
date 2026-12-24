import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useVideoRowActions } from '../../../../src/pages/uploads/useVideoRowActions';
import { videoRow } from '../../helpers/uploadsKit';

const h = vi.hoisted(() => ({
  mutate: vi.fn(),
  confirm: vi.fn(),
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
}));

vi.mock('@apollo/client/react', async (importOriginal) => ({ ...(await importOriginal<typeof import('@apollo/client/react')>()), useApolloClient: () => ({ mutate: h.mutate }) }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  useConfirm: () => h.confirm,
  notifySuccess: h.notifySuccess,
  notifyError: h.notifyError,
}));

const refetch = vi.fn();
const clearSelection = vi.fn();
const mount = () => renderHook(() => useVideoRowActions({ refetch, clearSelection })).result.current;

/** A refusal the server explains in its own words (a console the manager may not change). */
const refusal = (message: string) => Object.assign(new Error(message), { errors: [{ message, extensions: { code: 'BAD_USER_INPUT' } }] });

beforeEach(() => {
  vi.clearAllMocks();
  h.confirm.mockResolvedValue(true);
  h.mutate.mockResolvedValue({ data: { setLearningVideosStatus: 1 } });
});

describe('publishing and unpublishing one video', () => {
  it('publishes a draft, says so and reloads the table', async () => {
    const actions = mount();
    await act(() => actions.toggle(videoRow('a', { status: 'DRAFT' })));
    expect(h.mutate).toHaveBeenCalledWith(expect.objectContaining({ variables: { ids: ['a'], status: 'PUBLISHED' } }));
    expect(h.notifySuccess).toHaveBeenCalledWith('Video published');
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('moves a published video back to draft', async () => {
    const actions = mount();
    await act(() => actions.toggle(videoRow('a', { status: 'PUBLISHED' })));
    expect(h.mutate).toHaveBeenCalledWith(expect.objectContaining({ variables: { ids: ['a'], status: 'DRAFT' } }));
    expect(h.notifySuccess).toHaveBeenCalledWith('Video moved back to draft');
  });

  it('says it could not, keeps the table as it is, when the server refuses with no explanation', async () => {
    h.mutate.mockRejectedValue(new Error('network down'));
    const actions = mount();
    await act(() => actions.toggle(videoRow('a')));
    expect(h.notifyError).toHaveBeenCalledWith("We couldn't change the status.");
    expect(h.notifySuccess).not.toHaveBeenCalled();
    expect(refetch).not.toHaveBeenCalled();
  });

  it('shows a refusal the server explains, as the server wrote it', async () => {
    h.mutate.mockRejectedValue(refusal('Only STAFF videos can be changed here'));
    const actions = mount();
    await act(() => actions.toggle(videoRow('a')));
    expect(h.notifyError).toHaveBeenCalledWith('Only STAFF videos can be changed here');
  });
});

describe('changing the status of the ticked videos', () => {
  const rows = [videoRow('a'), videoRow('b'), videoRow('c')];

  it('does nothing for no rows, and does not even ask', async () => {
    const actions = mount();
    await act(() => actions.bulk([], 'PUBLISHED'));
    expect(h.confirm).not.toHaveBeenCalled();
    expect(h.mutate).not.toHaveBeenCalled();
  });

  it('asks first, then publishes them all, reports how many changed, clears the ticks and reloads', async () => {
    h.mutate.mockResolvedValue({ data: { setLearningVideosStatus: 2 } });
    const actions = mount();
    await act(() => actions.bulk(rows, 'PUBLISHED'));
    expect(h.confirm).toHaveBeenCalledWith({
      title: 'Publish 3 videos?',
      message: 'They become visible to the staff of their console.',
      confirmLabel: 'Publish selected',
    });
    expect(h.mutate).toHaveBeenCalledWith(expect.objectContaining({ variables: { ids: ['a', 'b', 'c'], status: 'PUBLISHED' } }));
    expect(h.notifySuccess).toHaveBeenCalledWith('2 videos updated');
    expect(clearSelection).toHaveBeenCalledTimes(1);
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('words one video in the singular', async () => {
    const actions = mount();
    await act(() => actions.bulk([videoRow('a')], 'DRAFT'));
    expect(h.confirm).toHaveBeenCalledWith({
      title: 'Unpublish 1 video?',
      message: 'They are hidden from the staff of their console until published again.',
      confirmLabel: 'Unpublish selected',
    });
    expect(h.notifySuccess).toHaveBeenCalledWith('1 video updated');
  });

  it('counts every row as changed when the server sends no number', async () => {
    h.mutate.mockResolvedValue({ data: undefined });
    const actions = mount();
    await act(() => actions.bulk(rows, 'PUBLISHED'));
    expect(h.notifySuccess).toHaveBeenCalledWith('3 videos updated');
  });

  it('changes nothing when the manager says no', async () => {
    h.confirm.mockResolvedValue(false);
    const actions = mount();
    await act(() => actions.bulk(rows, 'PUBLISHED'));
    expect(h.mutate).not.toHaveBeenCalled();
    expect(clearSelection).not.toHaveBeenCalled();
    expect(refetch).not.toHaveBeenCalled();
  });

  it('keeps the ticks and the table when the change fails', async () => {
    h.mutate.mockRejectedValue(new Error('boom'));
    const actions = mount();
    await act(() => actions.bulk(rows, 'PUBLISHED'));
    expect(h.notifyError).toHaveBeenCalledWith("We couldn't change the status.");
    expect(clearSelection).not.toHaveBeenCalled();
    expect(refetch).not.toHaveBeenCalled();
  });
});

describe('deleting a video', () => {
  it('names the video in the question, deletes it after a yes and reloads', async () => {
    const actions = mount();
    await act(() => actions.remove(videoRow('a', { title: 'CRM basics' })));
    expect(h.confirm).toHaveBeenCalledWith({
      title: 'Delete this video?',
      message: '"CRM basics" and its files are removed for everyone. This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    expect(h.mutate).toHaveBeenCalledWith(expect.objectContaining({ variables: { tutorial_id: 'a' } }));
    expect(h.notifySuccess).toHaveBeenCalledWith('Video deleted');
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('keeps the video when the manager says no', async () => {
    h.confirm.mockResolvedValue(false);
    const actions = mount();
    await act(() => actions.remove(videoRow('a')));
    expect(h.mutate).not.toHaveBeenCalled();
    expect(refetch).not.toHaveBeenCalled();
  });

  it('says it could not delete, and keeps the table, when the server fails', async () => {
    h.mutate.mockRejectedValue(new Error('boom'));
    const actions = mount();
    await act(() => actions.remove(videoRow('a')));
    expect(h.notifyError).toHaveBeenCalledWith("We couldn't delete the video.");
    expect(h.notifySuccess).not.toHaveBeenCalled();
    expect(refetch).not.toHaveBeenCalled();
  });

  it('shows a refusal the server explains', async () => {
    h.mutate.mockRejectedValue(refusal('This video is read-only for your role'));
    const actions = mount();
    await act(() => actions.remove(videoRow('a')));
    expect(h.notifyError).toHaveBeenCalledWith('This video is read-only for your role');
  });
});
