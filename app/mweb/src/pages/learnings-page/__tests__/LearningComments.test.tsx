import '@testing-library/jest-dom/vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADD_LEARNING_COMMENT, DELETE_LEARNING_COMMENT, LEARNING_COMMENTS } from '../queries';
import { card, page, renderLearnings } from './testkit';

const h = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('../../../components/notify', () => ({ notifySuccess: h.success, notifyError: h.error, notify: vi.fn() }));

const comment = (id: string, over: Record<string, unknown> = {}) => ({
  __typename: 'TutorialComment',
  id,
  text: `Comment ${id}`,
  is_mine: false,
  created_at: '2026-12-01T10:00:00.000Z',
  author: { __typename: 'User', user_id: 'u1', full_name: 'Asha Rao', profile_photo: null },
  ...over,
});
const commentsMock = (number: number, rows: unknown[], has_more = false, maxUsageCount = 1) => ({
  request: { query: LEARNING_COMMENTS, variables: { tutorial_id: 't1', page: number } },
  result: { data: { tutorialComments: { __typename: 'TutorialCommentPage', rows, total: rows.length, page: number, has_more } } },
  maxUsageCount,
});
const failing = (query: unknown) => ({ request: { query, variables: () => true }, error: new Error('down') });

const open = async (...mocks: unknown[]) => {
  renderLearnings([...page([card()]), ...(mocks as never[])]);
  fireEvent.click(await screen.findByTestId('learning-comments-t1-button'));
  await screen.findByTestId('learning-comments');
};
const post = (text: string) => {
  fireEvent.change(screen.getByTestId('learning-comment-input'), { target: { value: text } });
  fireEvent.click(screen.getByTestId('learning-comment-post'));
};
const count = () => screen.getByTestId('learning-comments-t1').textContent;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(HTMLMediaElement.prototype.play).mockResolvedValue(undefined);
});

describe('reading the comments', () => {
  it('names each writer, and reads the next page on request', async () => {
    await open(commentsMock(1, [comment('c1'), comment('c2', { author: null })], true), commentsMock(2, [comment('c3')]));
    expect(await screen.findByText('Comment c1')).toBeInTheDocument();
    expect(screen.getByText('Duncit member')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show more comments' }));
    expect(await screen.findByText('Comment c3')).toBeInTheDocument();
    expect(screen.getByText('Comment c1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show more comments' })).toBeNull();
  });

  it('invites the first one when there is none, and closes', async () => {
    await open(commentsMock(1, []));
    expect(await screen.findByText('No comments yet. Be the first to say something.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('learning-comments')).toBeNull());
  });

  it('can be tried again when they cannot be read', async () => {
    await open(failing(LEARNING_COMMENTS), commentsMock(1, [comment('c1')]));
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Comment c1')).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load comments.")).toBeNull();
  });
});

describe('writing one', () => {
  it('sends it trimmed, reads the list again and counts it on the card', async () => {
    const sent: unknown[] = [];
    await open(commentsMock(1, []), {
      request: { query: ADD_LEARNING_COMMENT, variables: (variables: unknown) => { sent.push(variables); return true; } },
      result: { data: { addTutorialComment: { __typename: 'TutorialComment', id: 'c9' } } },
    }, commentsMock(1, [comment('c9', { text: 'Loved it', is_mine: true })]));
    await screen.findByText('No comments yet. Be the first to say something.');
    post('  Loved it ');
    expect(await screen.findByText('Loved it')).toBeInTheDocument();
    expect(sent).toEqual([{ tutorial_id: 't1', text: 'Loved it' }]);
    await waitFor(() => expect(screen.getByTestId('learning-comment-input')).toHaveValue(''));
    expect(count()).toContain('3');
  });

  it('refuses an empty one, and keeps the words when posting fails', async () => {
    await open(commentsMock(1, []), failing(ADD_LEARNING_COMMENT));
    await screen.findByText('No comments yet. Be the first to say something.');
    post('   ');
    expect(await screen.findByText('Write a comment first')).toBeInTheDocument();
    post('Loved it');
    expect(await screen.findByText("Couldn't post your comment.")).toBeInTheDocument();
    expect(screen.getByTestId('learning-comment-input')).toHaveValue('Loved it');
    expect(count()).toContain('2');
  });
});

describe('deleting one', () => {
  const mine = () => commentsMock(1, [comment('c1', { is_mine: true }), comment('c2')]);
  const press = async () => fireEvent.click(await screen.findByRole('button', { name: 'Delete comment' }));
  const confirm = async () => fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));

  it('offers it on the member\'s own only, asks first, then counts it', async () => {
    await open(mine(), {
      request: { query: DELETE_LEARNING_COMMENT, variables: { comment_id: 'c1' } },
      result: { data: { deleteMyTutorialComment: true } },
    });
    await press();
    await confirm();
    await waitFor(() => expect(h.success).toHaveBeenCalledWith('Comment deleted'));
    expect(screen.queryByText('Comment c1')).toBeNull();
    expect(screen.getByText('Comment c2')).toBeInTheDocument();
    expect(count()).toContain('1');
  });

  it('does nothing when the member thinks better of it', async () => {
    await open(mine());
    await press();
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await act(async () => undefined);
    expect(screen.getByText('Comment c1')).toBeInTheDocument();
    expect(h.error).not.toHaveBeenCalled();
  });

  it('keeps it and says so when it cannot be deleted', async () => {
    await open(mine(), failing(DELETE_LEARNING_COMMENT));
    await press();
    await confirm();
    await waitFor(() => expect(h.error).toHaveBeenCalledWith("Couldn't delete the comment."));
    expect(screen.getByText('Comment c1')).toBeInTheDocument();
    expect(count()).toContain('2');
  });
});
