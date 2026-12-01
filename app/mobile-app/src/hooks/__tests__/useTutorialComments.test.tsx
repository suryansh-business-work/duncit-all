import { act, renderHook } from '@testing-library/react-native';

import {
  MobileAddTutorialCommentDocument,
  MobileDeleteMyTutorialCommentDocument,
  MobileTutorialCommentsDocument,
} from '@/graphql/tutorials';
import { useTutorialComments } from '@/hooks/useTutorialComments';
import { graphqlRequest } from '@/services/graphql.client';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const request = graphqlRequest as jest.Mock;
const comment = (id: string) => ({ id, text: id, is_mine: true, created_at: '', author: null });
const page = (ids: string[], number: number, has_more: boolean) => ({
  tutorialComments: { rows: ids.map(comment), page: number, has_more },
});
const ids = (rows: { id: string }[]) => rows.map((row) => row.id);

beforeEach(() => jest.clearAllMocks());

async function open(id = 't1') {
  const view = renderHook(
    ({ tutorialId }: { tutorialId: string }) => useTutorialComments(tutorialId),
    {
      initialProps: { tutorialId: id },
    },
  );
  await act(async () => undefined);
  return view;
}

describe('reading', () => {
  it('reads the first page, then the next one without repeating a comment', async () => {
    request.mockResolvedValueOnce(page(['c1', 'c2'], 1, true));
    const { result } = await open();
    expect(ids(result.current.rows)).toEqual(['c1', 'c2']);
    request.mockResolvedValueOnce(page(['c2', 'c3'], 2, false));
    await act(() => result.current.loadMore());
    expect(request).toHaveBeenLastCalledWith(
      MobileTutorialCommentsDocument,
      { tutorial_id: 't1', page: 2 },
      { auth: true },
    );
    expect(ids(result.current.rows)).toEqual(['c1', 'c2', 'c3']);
    // Nothing more to read: asking again sends nothing.
    await act(() => result.current.loadMore());
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('keeps what it has when the next page fails, and can be tried from the start', async () => {
    request.mockResolvedValueOnce(page(['c1'], 1, true));
    const { result } = await open();
    request.mockRejectedValueOnce(new Error('down'));
    await act(() => result.current.loadMore());
    expect(result.current).toMatchObject({ failed: true, loading: false });
    expect(ids(result.current.rows)).toEqual(['c1']);
    request.mockResolvedValueOnce(page(['c9'], 1, false));
    await act(async () => result.current.retry());
    expect(result.current.failed).toBe(false);
    expect(ids(result.current.rows)).toEqual(['c9']);
  });

  it('says so when the first page fails', async () => {
    request.mockRejectedValueOnce(new Error('down'));
    const { result } = await open();
    expect(result.current).toMatchObject({ failed: true, loading: false, rows: [] });
  });

  it('drops an answer for a video the sheet has left', async () => {
    let answerFirst: (value: unknown) => void = () => undefined;
    let failSecond: (error: Error) => void = () => undefined;
    request
      .mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)))
      .mockReturnValueOnce(new Promise((_resolve, reject) => (failSecond = reject)))
      .mockResolvedValueOnce(page(['c3'], 1, false));
    const { result, rerender } = await open();
    rerender({ tutorialId: 't2' });
    rerender({ tutorialId: 't3' });
    await act(async () => {
      answerFirst(page(['c1'], 1, false));
      failSecond(new Error('down'));
    });
    expect(ids(result.current.rows)).toEqual(['c3']);
    expect(result.current.failed).toBe(false);
  });
});

describe('writing', () => {
  it('puts a new comment first', async () => {
    request.mockResolvedValueOnce(page(['c1'], 1, false));
    const { result } = await open();
    request.mockResolvedValueOnce({ addTutorialComment: comment('c2') });
    await act(() => result.current.add('Nice'));
    expect(request).toHaveBeenLastCalledWith(
      MobileAddTutorialCommentDocument,
      { tutorial_id: 't1', text: 'Nice' },
      { auth: true },
    );
    expect(ids(result.current.rows)).toEqual(['c2', 'c1']);
  });

  it('takes a comment away only when the server removed it', async () => {
    request.mockResolvedValueOnce(page(['c1', 'c2'], 1, false));
    const { result } = await open();
    request.mockResolvedValueOnce({ deleteMyTutorialComment: false });
    await act(async () => expect(await result.current.remove('c1')).toBe(false));
    expect(ids(result.current.rows)).toEqual(['c1', 'c2']);
    request.mockResolvedValueOnce({ deleteMyTutorialComment: true });
    await act(async () => expect(await result.current.remove('c1')).toBe(true));
    expect(request).toHaveBeenLastCalledWith(
      MobileDeleteMyTutorialCommentDocument,
      { comment_id: 'c1' },
      { auth: true },
    );
    expect(ids(result.current.rows)).toEqual(['c2']);
  });
});
