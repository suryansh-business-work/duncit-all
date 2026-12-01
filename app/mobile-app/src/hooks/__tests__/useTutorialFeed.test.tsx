import { act, renderHook } from '@testing-library/react-native';
import { NO_TUTORIAL_FILTERS, type TutorialFilters } from '@duncit/utils';

import { useTutorialFeed, useTutorialTopics } from '@/hooks/useTutorialFeed';
import { graphqlRequest } from '@/services/graphql.client';
import { tutorialItem } from '@/utils/__mocks__/tutorial-fixture';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const request = graphqlRequest as jest.Mock;
const page = (ids: string[], number: number, has_more: boolean) => ({
  tutorials: { rows: ids.map((id) => tutorialItem({ id })), page: number, has_more },
});
const ids = (rows: { id: string }[]) => rows.map((row) => row.id);

beforeEach(() => jest.clearAllMocks());

async function open(filters: TutorialFilters = NO_TUTORIAL_FILTERS) {
  const view = renderHook((props: TutorialFilters) => useTutorialFeed(props), {
    initialProps: filters,
  });
  await act(async () => undefined);
  return view;
}

/** A request the test settles by hand. */
function pending() {
  let resolve: (value: unknown) => void = () => undefined;
  let reject: (error: Error) => void = () => undefined;
  request.mockReturnValueOnce(
    new Promise((yes, no) => {
      resolve = yes;
      reject = no;
    }),
  );
  return { resolve: (value: unknown) => resolve(value), reject: () => reject(new Error('down')) };
}

describe('paging', () => {
  it('asks for nothing when there is no next page', async () => {
    request.mockResolvedValueOnce(page(['t1'], 1, false));
    const { result } = await open();
    act(() => result.current.loadMore());
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('asks for one page at a time, and stays usable when one fails', async () => {
    request.mockResolvedValueOnce(page(['t1'], 1, true));
    const { result } = await open();
    const second = pending();
    act(() => result.current.loadMore());
    expect(result.current.loadingMore).toBe(true);
    act(() => result.current.loadMore());
    expect(request).toHaveBeenCalledTimes(2);
    await act(async () => second.reject());
    expect(result.current).toMatchObject({ loadingMore: false, failed: false });
    request.mockResolvedValueOnce(page(['t1', 't2'], 2, false));
    await act(async () => result.current.loadMore());
    expect(ids(result.current.rows)).toEqual(['t1', 't2']);
  });
});

describe('a filter changed while an answer was on its way', () => {
  it('drops the old first page, answered or failed', async () => {
    const first = pending();
    const second = pending();
    const { result, rerender } = await open();
    rerender({ ...NO_TUTORIAL_FILTERS, topic: 'joining' });
    request.mockResolvedValueOnce(page(['t9'], 1, false));
    rerender({ ...NO_TUTORIAL_FILTERS, topic: 'hosting' });
    await act(async () => {
      first.resolve(page(['t1'], 1, false));
      second.reject();
    });
    expect(ids(result.current.rows)).toEqual(['t9']);
    expect(result.current.failed).toBe(false);
  });

  it('drops the old next page, answered or failed', async () => {
    request.mockResolvedValueOnce(page(['t1'], 1, true));
    const { result, rerender } = await open();
    const late = pending();
    act(() => result.current.loadMore());
    request.mockResolvedValueOnce(page(['t5'], 1, true));
    rerender({ ...NO_TUTORIAL_FILTERS, language: 'hi' });
    await act(async () => late.resolve(page(['t2'], 2, false)));
    expect(ids(result.current.rows)).toEqual(['t5']);

    const lateFailure = pending();
    act(() => result.current.loadMore());
    request.mockResolvedValueOnce(page(['t7'], 1, false));
    rerender({ ...NO_TUTORIAL_FILTERS, language: 'en' });
    await act(async () => lateFailure.reject());
    expect(ids(result.current.rows)).toEqual(['t7']);
  });
});

describe('changing one card', () => {
  it('touches that card only', async () => {
    request.mockResolvedValueOnce(page(['t1', 't2'], 1, false));
    const { result } = await open();
    act(() => result.current.patch('t2', { like_count: 99 }));
    expect(result.current.rows.map((row) => row.like_count)).toEqual([4, 99]);
    act(() => result.current.bumpComments('t2', 1));
    act(() => result.current.bumpComments('t1', -5));
    expect(result.current.rows.map((row) => row.comment_count)).toEqual([0, 3]);
  });
});

describe('useTutorialTopics', () => {
  it('lists the topics, and nothing when they cannot be read', async () => {
    const topic = { id: 'k1', key: 'joining', label: 'Joining pods' };
    request.mockResolvedValueOnce({ tutorialTopics: [topic] });
    const { result } = renderHook(() => useTutorialTopics());
    await act(async () => undefined);
    expect(result.current).toEqual([topic]);
    request.mockRejectedValueOnce(new Error('down'));
    const failed = renderHook(() => useTutorialTopics());
    await act(async () => undefined);
    expect(failed.result.current).toEqual([]);
  });

  it('drops an answer that comes after the screen has gone', async () => {
    const late = pending();
    const { result, unmount } = renderHook(() => useTutorialTopics());
    unmount();
    await act(async () => late.resolve({ tutorialTopics: [{ id: 'k1', key: 'k', label: 'K' }] }));
    expect(result.current).toEqual([]);
  });
});
