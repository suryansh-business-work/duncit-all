/**
 * useCommentActions: what each action sends, what it tells the thread, what the
 * person is told, and what is put back when the server refuses.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gql } from '@apollo/client';
import { act, renderHook } from '@testing-library/react';
import { LEARNING_LOGGER } from '../src/learning-player/learning';
import { asRemoved } from '../src/learning-comments/commentLogic';
import type { LearningCommentSort } from '../src/learning-comments/types';
import { comment, commentsClient, TUTORIAL, wire } from './helpers/commentsTestkit';
import { STAY_PENDING, type SentOperation } from './helpers/learningApollo';

const h = vi.hoisted(() => ({ confirm: vi.fn(), notifyError: vi.fn(), notifySuccess: vi.fn(), copy: vi.fn() }));
vi.mock('@duncit/dialogs', async (orig) => ({
  ...(await orig<typeof import('@duncit/dialogs')>()),
  useConfirm: () => h.confirm,
  notifyError: h.notifyError,
  notifySuccess: h.notifySuccess,
}));
vi.mock('@duncit/utils', async (orig) => ({ ...(await orig<typeof import('@duncit/utils')>()), copyToClipboard: h.copy }));

const { useCommentActions } = await import('../src/learning-comments/useCommentActions');

const likeResult = (liked: boolean, count: number) => ({
  toggleTutorialCommentLike: { __typename: 'TutorialCommentLikeResult', comment_id: 'c1', liked, like_count: count },
});
const shareResult = (count: number) => ({ recordTutorialCommentShare: { __typename: 'TutorialActivityResult', tutorial_id: TUTORIAL, count } });

function setup(answers: Parameters<typeof commentsClient>[0], sort: LearningCommentSort = 'TOP') {
  const sent: SentOperation[] = [];
  const dispatch = vi.fn();
  const { client, wrapper } = commentsClient(answers, sent);
  client.cache.writeFragment({
    id: client.cache.identify({ __typename: 'Tutorial', id: TUTORIAL }),
    fragment: gql`
      fragment TutorialCount on Tutorial {
        comment_count
      }
    `,
    data: { __typename: 'Tutorial', comment_count: 4 },
  });
  const hook = renderHook(() => useCommentActions({ tutorialId: TUTORIAL, sort, dispatch }), { wrapper });
  /** The video's `comment_count` as the cache holds it. */
  const count = () => (client.cache.extract() as Record<string, { comment_count?: number }>)[`Tutorial:${TUTORIAL}`]?.comment_count;
  return { ...hook, client, dispatch, sent, count };
}

const sentVariables = (sent: SentOperation[], name: string) => sent.find((operation) => operation.name === name)?.variables;

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(LEARNING_LOGGER, 'warn').mockImplementation(() => undefined);
});

describe('posting', () => {
  it('puts a new top-level comment first, counts it on the video and announces it', async () => {
    const added = comment('new', { mine: true });
    const { result, dispatch, sent, count } = setup({ LearningCommentAdd: { addTutorialComment: wire(added) } });
    let posted = false;
    await act(async () => {
      posted = await result.current.post('Hello', null);
    });
    expect(posted).toBe(true);
    expect(sentVariables(sent, 'LearningCommentAdd')).toEqual({ tutorial_id: TUTORIAL, text: 'Hello', parent_id: null });
    expect(dispatch).toHaveBeenCalledWith({ type: 'added', item: expect.objectContaining({ id: 'new' }), placement: 'start' });
    expect(count()).toBe(5);
    expect(result.current.announcement).toBe('Your comment was posted');
  });

  it('puts a comment last when the thread reads oldest first', async () => {
    const { result, dispatch } = setup({ LearningCommentAdd: { addTutorialComment: wire(comment('new')) } }, 'OLDEST');
    await act(async () => {
      await result.current.post('Hello', null);
    });
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'added', placement: 'end' }));
  });

  it('files a reply under its parent, last, and announces a reply', async () => {
    const { result, dispatch, sent } = setup({ LearningCommentAdd: { addTutorialComment: wire(comment('r1', { parent_id: 'p1', depth: 1 })) } });
    await act(async () => {
      await result.current.post('Thanks', 'p1');
    });
    expect(sentVariables(sent, 'LearningCommentAdd')?.parent_id).toBe('p1');
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'added', placement: 'end' }));
    expect(result.current.announcement).toBe('Your reply was posted');
  });

  it('keeps the thread and the count as they were, and says so, when the server refuses', async () => {
    const { result, dispatch, count } = setup({ LearningCommentAdd: new Error('rate limited') });
    let posted = true;
    await act(async () => {
      posted = await result.current.post('Hello', null);
    });
    expect(posted).toBe(false);
    expect(dispatch).not.toHaveBeenCalled();
    expect(count()).toBe(4);
    expect(h.notifyError).toHaveBeenCalledWith("We couldn't post your comment.");
    expect(LEARNING_LOGGER.warn).toHaveBeenCalledWith('LearningPage', 'commentAdd', { message: expect.stringContaining('rate limited') });
  });

  it('treats an answer with no data as a refusal', async () => {
    const { result, client, dispatch } = setup({});
    vi.spyOn(client, 'mutate').mockResolvedValueOnce({ data: undefined });
    let posted = true;
    await act(async () => {
      posted = await result.current.post('Hello', null);
    });
    expect(posted).toBe(false);
    expect(dispatch).not.toHaveBeenCalled();
    expect(LEARNING_LOGGER.warn).toHaveBeenCalledWith('LearningPage', 'commentAdd', { message: 'learning-no-answer' });
  });
});

describe('editing', () => {
  it('shows the server\'s copy of an edited comment and announces it', async () => {
    const edited = comment('c1', { text: 'Better', edited: true, mine: true });
    const { result, dispatch, sent } = setup({ LearningCommentEdit: { editTutorialComment: wire(edited) } });
    let saved = false;
    await act(async () => {
      saved = await result.current.edit(comment('c1', { mine: true }), 'Better');
    });
    expect(saved).toBe(true);
    expect(sentVariables(sent, 'LearningCommentEdit')).toEqual({ comment_id: 'c1', text: 'Better' });
    expect(dispatch).toHaveBeenCalledWith({ type: 'patch', id: 'c1', patch: expect.objectContaining({ text: 'Better', edited: true }) });
    expect(result.current.announcement).toBe('Comment updated');
  });

  it('leaves the comment as it was when the change is refused', async () => {
    const { result, dispatch } = setup({ LearningCommentEdit: new Error('not yours') });
    let saved = true;
    await act(async () => {
      saved = await result.current.edit(comment('c1'), 'Better');
    });
    expect(saved).toBe(false);
    expect(dispatch).not.toHaveBeenCalled();
    expect(h.notifyError).toHaveBeenCalledWith("We couldn't save your change.");
  });
});

describe('liking', () => {
  it('shows the like at once, then the server\'s count', async () => {
    const { result, dispatch } = setup({ LearningCommentLike: likeResult(true, 7) });
    await act(async () => {
      await result.current.like(comment('c1', { like_count: 2 }));
    });
    expect(dispatch.mock.calls.map(([action]) => action)).toEqual([
      { type: 'patch', id: 'c1', patch: { liked_by_me: true, like_count: 3 } },
      { type: 'patch', id: 'c1', patch: { liked_by_me: true, like_count: 7 } },
    ]);
  });

  it('takes an unlike the same way', async () => {
    const { result, dispatch } = setup({ LearningCommentLike: likeResult(false, 1) });
    await act(async () => {
      await result.current.like(comment('c1', { like_count: 2, liked_by_me: true }));
    });
    expect(dispatch.mock.calls[0][0]).toEqual({ type: 'patch', id: 'c1', patch: { liked_by_me: false, like_count: 1 } });
  });

  it('puts the like back and says so when the server refuses', async () => {
    const { result, dispatch } = setup({ LearningCommentLike: new Error('offline') });
    await act(async () => {
      await result.current.like(comment('c1', { like_count: 2 }));
    });
    expect(dispatch.mock.calls.map(([action]) => action)).toEqual([
      { type: 'patch', id: 'c1', patch: { liked_by_me: true, like_count: 3 } },
      { type: 'patch', id: 'c1', patch: { liked_by_me: false, like_count: 2 } },
    ]);
    expect(h.notifyError).toHaveBeenCalledWith("We couldn't save your like.");
  });
});

describe('sharing', () => {
  it('copies the link to the comment, tells the person and records the share', async () => {
    h.copy.mockResolvedValue(true);
    const { result, dispatch, sent } = setup({ LearningCommentShare: shareResult(3) });
    await act(async () => {
      await result.current.share(comment('c1'));
    });
    expect(h.copy).toHaveBeenCalledWith(`${window.location.origin}/watch/${TUTORIAL}?c=c1`);
    expect(h.notifySuccess).toHaveBeenCalledWith('Link to the comment copied');
    expect(sentVariables(sent, 'LearningCommentShare')).toEqual({ comment_id: 'c1' });
    expect(dispatch).toHaveBeenCalledWith({ type: 'patch', id: 'c1', patch: { share_count: 3 } });
  });

  it('records nothing when the link could not be copied', async () => {
    h.copy.mockResolvedValue(false);
    const { result, dispatch, sent } = setup({});
    await act(async () => {
      await result.current.share(comment('c1'));
    });
    expect(h.notifyError).toHaveBeenCalledWith("We couldn't copy the link.");
    expect(h.notifySuccess).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('still counts the link as copied when only the share count is missed', async () => {
    h.copy.mockResolvedValue(true);
    const { result, dispatch } = setup({ LearningCommentShare: new Error('offline') });
    await act(async () => {
      await result.current.share(comment('c1'));
    });
    expect(h.notifySuccess).toHaveBeenCalledWith('Link to the comment copied');
    expect(h.notifyError).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
    expect(LEARNING_LOGGER.warn).toHaveBeenCalledWith('LearningPage', 'commentShare', { message: expect.stringContaining('offline') });
  });
});

describe('deleting your own comment', () => {
  it('asks first, and does nothing when the person says no', async () => {
    h.confirm.mockResolvedValue(false);
    const { result, dispatch, sent } = setup({});
    await act(async () => {
      await result.current.removeMine(comment('c1', { mine: true }));
    });
    expect(h.confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Delete your comment?', destructive: true }));
    expect(sent).toEqual([]);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('takes a comment with no replies out of the thread and off the video count', async () => {
    h.confirm.mockResolvedValue(true);
    const { result, dispatch, count, sent } = setup({ LearningCommentDeleteMine: { deleteMyTutorialComment: true } });
    await act(async () => {
      await result.current.removeMine(comment('c1', { mine: true }));
    });
    expect(sentVariables(sent, 'LearningCommentDeleteMine')).toEqual({ comment_id: 'c1' });
    expect(dispatch).toHaveBeenCalledWith({ type: 'dropped', id: 'c1' });
    expect(count()).toBe(3);
    expect(result.current.announcement).toBe('Comment deleted');
  });

  it('keeps a comment that has replies as a removed placeholder', async () => {
    h.confirm.mockResolvedValue(true);
    const mine = comment('c1', { mine: true, reply_count: 2 });
    const { result, dispatch } = setup({ LearningCommentDeleteMine: { deleteMyTutorialComment: true } });
    await act(async () => {
      await result.current.removeMine(mine);
    });
    expect(dispatch).toHaveBeenCalledWith({ type: 'patch', id: 'c1', patch: asRemoved(mine) });
  });

  it.each([
    ['says it did not delete', { LearningCommentDeleteMine: { deleteMyTutorialComment: false } }],
    ['refuses', { LearningCommentDeleteMine: new Error('gone') }],
  ])('leaves the thread and the count alone when the server %s', async (_name, answers) => {
    h.confirm.mockResolvedValue(true);
    const { result, dispatch, count } = setup(answers);
    await act(async () => {
      await result.current.removeMine(comment('c1', { mine: true }));
    });
    expect(dispatch).not.toHaveBeenCalled();
    expect(count()).toBe(4);
    expect(h.notifyError).toHaveBeenCalledWith("We couldn't delete the comment.");
  });
});

describe('moderating', () => {
  it('removes a comment with the reason given and takes it off the video count', async () => {
    const target = comment('c1', { text: 'Rude' });
    const { result, dispatch, sent, count } = setup({ LearningCommentRemove: { removeTutorialComment: true } });
    let removed = false;
    await act(async () => {
      removed = await result.current.moderate(target, 'Abusive');
    });
    expect(removed).toBe(true);
    expect(sentVariables(sent, 'LearningCommentRemove')).toEqual({ comment_id: 'c1', reason: 'Abusive' });
    expect(dispatch).toHaveBeenCalledWith({ type: 'patch', id: 'c1', patch: asRemoved(target) });
    expect(count()).toBe(3);
    expect(result.current.announcement).toBe('Comment removed');
  });

  it('sends no reason when none was written', async () => {
    const { result, sent } = setup({ LearningCommentRemove: { removeTutorialComment: true } });
    await act(async () => {
      await result.current.moderate(comment('c1'), '');
    });
    expect(sentVariables(sent, 'LearningCommentRemove')?.reason).toBeNull();
  });

  it.each([
    ['says it did not remove', { LearningCommentRemove: { removeTutorialComment: false } }],
    ['refuses', { LearningCommentRemove: new Error('forbidden') }],
  ])('keeps the comment and the count when the server %s', async (_name, answers) => {
    const { result, dispatch, count } = setup(answers);
    let removed = true;
    await act(async () => {
      removed = await result.current.moderate(comment('c1'), 'Spam');
    });
    expect(removed).toBe(false);
    expect(dispatch).not.toHaveBeenCalled();
    expect(count()).toBe(4);
    expect(h.notifyError).toHaveBeenCalledWith("We couldn't remove the comment.");
  });
});

describe('the count on the video', () => {
  it('never goes below zero', async () => {
    h.confirm.mockResolvedValue(true);
    const { result, client, count } = setup({ LearningCommentDeleteMine: { deleteMyTutorialComment: true } });
    client.cache.modify({ id: client.cache.identify({ __typename: 'Tutorial', id: TUTORIAL }), fields: { comment_count: () => 0 } });
    await act(async () => {
      await result.current.removeMine(comment('c1', { mine: true }));
    });
    expect(count()).toBe(0);
  });
});

describe('the count moves at once', () => {
  it('counts a comment before the server answers, and takes it back when it refuses', async () => {
    const pending = setup({ LearningCommentAdd: STAY_PENDING });
    act(() => {
      void pending.result.current.post('Hello', null);
    });
    expect(pending.count()).toBe(5);

    const refused = setup({ LearningCommentAdd: new Error('offline') });
    await act(async () => {
      await refused.result.current.post('Hello', null);
    });
    expect(refused.count()).toBe(4);
  });

  it('puts the count back when a delete is refused', async () => {
    h.confirm.mockResolvedValue(true);
    const { result, count } = setup({ LearningCommentDeleteMine: new Error('offline') });
    await act(async () => {
      await result.current.removeMine(comment('c1', { mine: true }));
    });
    expect(count()).toBe(4);
  });
});
