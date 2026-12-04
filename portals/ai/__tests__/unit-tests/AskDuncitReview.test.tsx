/**
 * Ask Duncit › Feedback & Evaluation and Knowledge Base — how the assistant
 * learns: by a person reviewing a rated answer (optionally drafting an article
 * from the corrected answer), and by articles a person writes and publishes.
 */
import type { DocumentNode } from 'graphql';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import AskDuncitFeedbackPage from '../../src/pages/ask-duncit/feedback';
import AskDuncitKnowledgePage from '../../src/pages/ask-duncit/knowledge';
import { CREATE_ASK_DUNCIT_KNOWLEDGE, DELETE_ASK_DUNCIT_KNOWLEDGE, REVIEW_ASK_DUNCIT_FEEDBACK, UPDATE_ASK_DUNCIT_KNOWLEDGE } from '../../src/pages/ask-duncit/shared/mutations';
import { ASK_DUNCIT_CONVERSATION_DETAIL, ASK_DUNCIT_FEEDBACK_TABLE, ASK_DUNCIT_KNOWLEDGE_ARTICLE, ASK_DUNCIT_KNOWLEDGE_TABLE } from '../../src/pages/ask-duncit/shared/queries';
import { renderWithProviders } from '../testkit';
import { answerQuery, mutationOf, queryOptions, resetApollo } from '../hooks-mock';

const held = vi.hoisted(() => ({ confirm: true, rows: new Map<unknown, object[]>(), fetches: { count: 0 } }));
vi.mock('@apollo/client/react', async (original) => ({ ...(await original<object>()), ...(await import('../hooks-mock')).hooks }));
vi.mock('@duncit/dialogs', async (original) => ({ ...(await original<object>()), notifyError: vi.fn(), notifySuccess: vi.fn(), useConfirm: () => async () => held.confirm }));
vi.mock('@duncit/table', async () => ({
  ...(await import('./table-mock')),
  dateColumn: (column: object) => column,
  useApolloTableFetch: (_client: unknown, query: DocumentNode) => async () => {
    held.fetches.count += 1;
    const rows = held.rows.get(query) ?? [];
    return { rows, total: rows.length };
  },
}));

const wordless = { errors: [{ message: '' }] };
const rating = (over: object = {}) => ({
  id: 'f1', conversation_id: 'c1', user_id: 'u1', content: 'Refunds take a month', confidence: 0.35, low_confidence: true, rating: 'DOWN', comment: 'wrong', review_status: null,
  review_note: '', model: 'gpt-4o', created_at: '2026-12-01T10:00:00.000Z', ...over,
});
const article = (over: object = {}) => ({ id: 'k1', title: 'Refund policy', kind: 'POLICY', audience_roles: ['MEMBER', 'HOST'], tags: ['refunds'], locale: '', status: 'PUBLISHED', version: 3, hits: 12, updated_at: '2026-12-01T10:00:00.000Z', ...over });

beforeEach(() => {
  resetApollo();
  vi.mocked(notifyError).mockReset();
  vi.mocked(notifySuccess).mockReset();
  held.confirm = true;
  held.rows.clear();
  held.fetches.count = 0;
});

describe('Feedback & evaluation', () => {
  it('lists each rating with its confidence and review, falling back where a value is missing', async () => {
    held.rows.set(ASK_DUNCIT_FEEDBACK_TABLE, [rating(), rating({ id: 'f2', rating: 'UP', comment: '', confidence: null, review_status: 'ACCEPTED' })]);
    renderWithProviders(<AskDuncitFeedbackPage />);
    const [down, up] = await screen.findAllByTestId('table-row');
    expect(within(down as HTMLElement).getByTestId('cell-confidence')).toHaveTextContent('35%');
    expect(within(down as HTMLElement).getByTestId('cell-feedback.review_status')).toHaveTextContent('PENDING');
    expect(within(down as HTMLElement).getByTestId('cell-comment')).toHaveTextContent('wrong');
    expect(within(up as HTMLElement).getByTestId('cell-confidence')).toHaveTextContent('—');
    expect(within(up as HTMLElement).getByTestId('cell-comment')).toHaveTextContent('—');
    expect(within(up as HTMLElement).getByTestId('cell-feedback.review_status')).toHaveTextContent('ACCEPTED');
  });

  it('accepts a rating and drafts an article from the corrected answer, then reloads the list', async () => {
    held.rows.set(ASK_DUNCIT_FEEDBACK_TABLE, [rating()]);
    mutationOf(REVIEW_ASK_DUNCIT_FEEDBACK).mockResolvedValueOnce({ data: { reviewAskDuncitFeedback: { knowledge_draft_id: 'k9' } } });
    renderWithProviders(<AskDuncitFeedbackPage />);
    fireEvent.click(await screen.findByTestId('table-row'));
    const dialog = await screen.findByRole('dialog', { name: 'Review this answer' });
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Draft a knowledge article from my note' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByText('Accept it and write the corrected answer (10+ characters) to draft an article.')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Note or corrected answer' }), { target: { value: 'Refunds take five working days.' } });
    const before = held.fetches.count;
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Saved. A draft article is waiting in the Knowledge base.'));
    expect(mutationOf(REVIEW_ASK_DUNCIT_FEEDBACK)).toHaveBeenCalledWith({ variables: { messageId: 'f1', status: 'ACCEPTED', note: 'Refunds take five working days.', addToKnowledge: true } });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(held.fetches.count).toBeGreaterThan(before);
  });

  it('dismisses a rating with no article, and hides the article option once dismissed', async () => {
    held.rows.set(ASK_DUNCIT_FEEDBACK_TABLE, [rating()]);
    mutationOf(REVIEW_ASK_DUNCIT_FEEDBACK).mockResolvedValueOnce({ data: { reviewAskDuncitFeedback: { knowledge_draft_id: null } } });
    renderWithProviders(<AskDuncitFeedbackPage />);
    fireEvent.click(await screen.findByTestId('table-row'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: 'Decision' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Dismiss' }));
    expect(within(dialog).queryByRole('checkbox')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Saved'));
    expect(mutationOf(REVIEW_ASK_DUNCIT_FEEDBACK)).toHaveBeenCalledWith({ variables: { messageId: 'f1', status: 'DISMISSED', note: '', addToKnowledge: false } });
  });

  it('keeps the review open and says why when it is refused', async () => {
    held.rows.set(ASK_DUNCIT_FEEDBACK_TABLE, [rating()]);
    mutationOf(REVIEW_ASK_DUNCIT_FEEDBACK).mockRejectedValueOnce(wordless);
    renderWithProviders(<AskDuncitFeedbackPage />);
    fireEvent.click(await screen.findByTestId('table-row'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Could not save. Try again.'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('opens the conversation behind a rating, and closes the review on Cancel or Escape', async () => {
    held.rows.set(ASK_DUNCIT_FEEDBACK_TABLE, [rating()]);
    renderWithProviders(<AskDuncitFeedbackPage />);
    fireEvent.click(await screen.findByTestId('table-row'));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Open conversation' }));
    expect(queryOptions.get(ASK_DUNCIT_CONVERSATION_DETAIL)).toMatchObject({ variables: { id: 'c1' }, skip: false });
    const backdrops = document.querySelectorAll('.MuiBackdrop-root');
    fireEvent.click(backdrops[backdrops.length - 1] as HTMLElement);
    await waitFor(() => expect(queryOptions.get(ASK_DUNCIT_CONVERSATION_DETAIL)).toMatchObject({ variables: { id: null }, skip: true }));
    // The review comes back to the screen reader once the drawer over it has gone.
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(screen.getByTestId('table-row'));
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(mutationOf(REVIEW_ASK_DUNCIT_FEEDBACK)).not.toHaveBeenCalled();
  });
});

describe('Knowledge base', () => {
  it('lists articles with who they are for, everyone when nobody is named', async () => {
    held.rows.set(ASK_DUNCIT_KNOWLEDGE_TABLE, [article(), article({ id: 'k2', title: 'Draft SOP', status: 'DRAFT', audience_roles: [] })]);
    renderWithProviders(<AskDuncitKnowledgePage />);
    const [published, draft] = await screen.findAllByTestId('table-row');
    expect(within(published as HTMLElement).getByTestId('cell-audience_roles')).toHaveTextContent('Member, Host');
    expect(within(draft as HTMLElement).getByTestId('cell-audience_roles')).toHaveTextContent('Everyone');
    expect(within(draft as HTMLElement).getByTestId('cell-status')).toHaveTextContent('DRAFT');
  });

  it('writes a new article for the roles picked, with its tags split', async () => {
    renderWithProviders(<AskDuncitKnowledgePage />);
    fireEvent.click(screen.getByRole('button', { name: 'New article' }));
    const dialog = await screen.findByRole('dialog', { name: 'New article' });
    expect(queryOptions.get(ASK_DUNCIT_KNOWLEDGE_ARTICLE)).toMatchObject({ skip: true });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Title' }), { target: { value: 'Pod refunds' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Article' }), { target: { value: 'Refunds reach you in five working days.' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Tags' }), { target: { value: 'refunds, pods, refunds' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Host' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Member' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Host' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Saved'));
    expect(mutationOf(CREATE_ASK_DUNCIT_KNOWLEDGE)).toHaveBeenCalledWith({
      variables: { input: { title: 'Pod refunds', body: 'Refunds reach you in five working days.', kind: 'ARTICLE', status: 'DRAFT', audience_roles: ['MEMBER'], tags: ['refunds', 'pods'], locale: '' } },
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('edits an article once it has loaded, and keeps it open when the save is refused', async () => {
    held.rows.set(ASK_DUNCIT_KNOWLEDGE_TABLE, [article()]);
    answerQuery(ASK_DUNCIT_KNOWLEDGE_ARTICLE, { data: { askDuncitKnowledgeArticle: { ...article(), body: 'Refunds reach you in five working days.' } } });
    mutationOf(UPDATE_ASK_DUNCIT_KNOWLEDGE).mockRejectedValueOnce(wordless);
    renderWithProviders(<AskDuncitKnowledgePage />);
    fireEvent.click(await screen.findByTestId('table-row'));
    const dialog = await screen.findByRole('dialog', { name: 'Edit article' });
    expect(queryOptions.get(ASK_DUNCIT_KNOWLEDGE_ARTICLE)).toMatchObject({ variables: { id: 'k1' }, skip: false });
    expect(within(dialog).getByRole('textbox', { name: 'Tags' })).toHaveValue('refunds');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Could not save. Try again.'));
    expect(mutationOf(UPDATE_ASK_DUNCIT_KNOWLEDGE).mock.calls[0]?.[0]?.variables).toMatchObject({ id: 'k1', input: { title: 'Refund policy', tags: ['refunds'], audience_roles: ['MEMBER', 'HOST'] } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('shows a spinner and no form until the article has loaded', async () => {
    held.rows.set(ASK_DUNCIT_KNOWLEDGE_TABLE, [article()]);
    answerQuery(ASK_DUNCIT_KNOWLEDGE_ARTICLE, { loading: true });
    renderWithProviders(<AskDuncitKnowledgePage />);
    fireEvent.click(await screen.findByTestId('table-row'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText('Loading…')).toBeInTheDocument();
    expect(within(dialog).queryByTestId('ask-duncit-knowledge-form')).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('deletes an article only after a yes, and says why when that is refused', async () => {
    held.rows.set(ASK_DUNCIT_KNOWLEDGE_TABLE, [article()]);
    renderWithProviders(<AskDuncitKnowledgePage />);
    const remove = await screen.findByRole('button', { name: 'Delete' });
    held.confirm = false;
    fireEvent.click(remove);
    await waitFor(() => expect(mutationOf(DELETE_ASK_DUNCIT_KNOWLEDGE)).not.toHaveBeenCalled());
    expect(screen.queryByRole('dialog')).toBeNull();
    held.confirm = true;
    const before = held.fetches.count;
    fireEvent.click(remove);
    await waitFor(() => expect(mutationOf(DELETE_ASK_DUNCIT_KNOWLEDGE)).toHaveBeenCalledWith({ variables: { id: 'k1' } }));
    await waitFor(() => expect(held.fetches.count).toBeGreaterThan(before));
    mutationOf(DELETE_ASK_DUNCIT_KNOWLEDGE).mockRejectedValueOnce(wordless);
    fireEvent.click(remove);
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Could not save. Try again.'));
  });
});
