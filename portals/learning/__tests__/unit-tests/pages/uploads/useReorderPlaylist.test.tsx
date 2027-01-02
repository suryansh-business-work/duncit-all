import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { moveOne, useReorderPlaylist } from '../../../../src/pages/uploads/useReorderPlaylist';
import { LEARNING_PORTAL_VIDEOS } from '../../../../src/pages/uploads/queries';

const h = vi.hoisted(() => ({
  mutate: vi.fn(),
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
  portals: [] as string[],
  data: { rows: [] as unknown[], total: 0, playlists: [] as string[], loading: false, error: undefined as unknown, reload: vi.fn() },
}));

vi.mock('@apollo/client/react', async (importOriginal) => ({ ...(await importOriginal<typeof import('@apollo/client/react')>()), useApolloClient: () => ({ mutate: h.mutate }) }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notifySuccess: h.notifySuccess, notifyError: h.notifyError }));
vi.mock('../../../../src/pages/uploads/useLearningPlaylists', () => ({
  PORTAL_VIDEOS_PAGE_SIZE: 100,
  useLearningPlaylists: (portal: string) => {
    h.portals.push(portal);
    return h.data;
  },
}));

const video = (id: string, playlist: string | null) => ({ id, title: `Video ${id}`, playlist, language: 'en', sort_order: 1 });
const ROWS = [video('a', 'Basics'), video('b', 'Basics'), video('c', 'Advanced'), video('d', 'Basics')];

const setData = (rows: unknown[], total = rows.length) => {
  h.data = { rows, total, playlists: ['Basics', 'Advanced'], loading: false, error: undefined, reload: vi.fn() };
};
const onSaved = vi.fn();
const mount = (initialPortal = 'crm') => renderHook(() => useReorderPlaylist(initialPortal, onSaved));
const ids = (result: ReturnType<typeof mount>['result']) => result.current.items.map((item) => item.id);

beforeEach(() => {
  vi.clearAllMocks();
  h.portals = [];
  setData(ROWS);
  h.mutate.mockResolvedValue({ data: { reorderLearningPlaylist: true } });
});

describe('moveOne', () => {
  it('swaps an item with the one above or below, leaving the list it was given alone', () => {
    const list = ['a', 'b', 'c'];
    expect(moveOne(list, 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveOne(list, 1, 1)).toEqual(['a', 'c', 'b']);
    expect(list).toEqual(['a', 'b', 'c']);
  });
});

describe('the playlist being ordered', () => {
  it('starts on the console it was given, with no playlist chosen and nothing to save', () => {
    const { result } = mount('finance');
    expect(h.portals[0]).toBe('finance');
    expect(result.current.portal).toBe('finance');
    expect(result.current.playlist).toBe('');
    expect(result.current.items).toEqual([]);
    expect(result.current.canSave).toBe(false);
  });

  it('lists the videos of the chosen playlist in the server\'s order', () => {
    const { result } = mount();
    act(() => result.current.choosePlaylist('Basics'));
    expect(ids(result)).toEqual(['a', 'b', 'd']);
    expect(result.current.canSave).toBe(false);
  });

  it('forgets the playlist, and any moves, when another console is chosen', () => {
    const { result } = mount();
    act(() => result.current.choosePlaylist('Basics'));
    act(() => result.current.move(0, 1));
    act(() => result.current.choosePortal('support'));
    expect(result.current.portal).toBe('support');
    expect(result.current.playlist).toBe('');
    expect(h.portals.at(-1)).toBe('support');
  });

  it('drops the moves when another playlist is chosen', () => {
    const { result } = mount();
    act(() => result.current.choosePlaylist('Basics'));
    act(() => result.current.move(0, 1));
    act(() => result.current.choosePlaylist('Advanced'));
    act(() => result.current.choosePlaylist('Basics'));
    expect(ids(result)).toEqual(['a', 'b', 'd']);
  });
});

describe('moving videos', () => {
  it('moves one down and then one up, and then there is something to save', () => {
    const { result } = mount();
    act(() => result.current.choosePlaylist('Basics'));
    act(() => result.current.move(0, 1));
    expect(ids(result)).toEqual(['b', 'a', 'd']);
    expect(result.current.canSave).toBe(true);
    act(() => result.current.move(2, -1));
    expect(ids(result)).toEqual(['b', 'd', 'a']);
  });

  it('leaves out a moved video that is gone when the list is read again', () => {
    const { result, rerender } = mount();
    act(() => result.current.choosePlaylist('Basics'));
    act(() => result.current.move(0, 1));
    setData(ROWS.filter((row) => row.id !== 'b'));
    rerender();
    expect(ids(result)).toEqual(['a', 'd']);
  });

  it('cannot save a console with more videos than one page holds, which would send a partial list', () => {
    setData(ROWS, 150);
    const { result } = mount();
    act(() => result.current.choosePlaylist('Basics'));
    act(() => result.current.move(0, 1));
    expect(result.current.truncated).toBe(true);
    expect(result.current.maxVideos).toBe(100);
    expect(result.current.canSave).toBe(false);
  });
});

describe('saving the order', () => {
  it('sends the console, the playlist and the ids in the new order, then says so and reloads', async () => {
    const { result } = mount();
    act(() => result.current.choosePlaylist('Basics'));
    act(() => result.current.move(0, 1));
    let saved = false;
    await act(async () => {
      saved = await result.current.save();
    });
    expect(saved).toBe(true);
    expect(h.mutate).toHaveBeenCalledWith(expect.objectContaining({ variables: { portal: 'crm', playlist: 'Basics', ids: ['b', 'a', 'd'] }, refetchQueries: [LEARNING_PORTAL_VIDEOS] }));
    expect(h.notifySuccess).toHaveBeenCalledWith('Playlist order saved');
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(result.current.canSave).toBe(false);
    expect(result.current.saving).toBe(false);
  });

  it('keeps the moves and says why when the server refuses', async () => {
    h.mutate.mockRejectedValue(new Error('boom'));
    const { result } = mount();
    act(() => result.current.choosePlaylist('Basics'));
    act(() => result.current.move(0, 1));
    let saved = true;
    await act(async () => {
      saved = await result.current.save();
    });
    expect(saved).toBe(false);
    expect(h.notifyError).toHaveBeenCalledWith("We couldn't save the order.");
    expect(onSaved).not.toHaveBeenCalled();
    expect(ids(result)).toEqual(['b', 'a', 'd']);
    expect(result.current.canSave).toBe(true);
  });
});
