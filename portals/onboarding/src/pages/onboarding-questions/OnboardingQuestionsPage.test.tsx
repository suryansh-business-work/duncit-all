/**
 * Onboarding › Onboarding Questions: the list, its create/edit/delete flow and
 * the Onboarding AI beside it. The grid is a stand-in that draws every column
 * through its real cell renderer, so the page's own columns are what is shown.
 */
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import type { OnboardingQuestionRow } from './question-kinds';

const fixtures = vi.hoisted(() => ({
  rows: [] as unknown[],
  columns: [] as { field: string; valueGetter?: (row: unknown) => unknown }[],
  refetches: 0,
  confirm: vi.fn(),
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
}));

vi.mock('@duncit/dialogs', async (io) => ({
  ...(await io<typeof import('@duncit/dialogs')>()),
  useConfirm: () => fixtures.confirm,
  notifySuccess: fixtures.notifySuccess,
  notifyError: fixtures.notifyError,
}));

vi.mock('@duncit/shell', async (io) => ({
  ...(await io<typeof import('@duncit/shell')>()),
  AskBotPanel: ({ botKey }: { botKey: string }) => <div data-testid="ask-bot-panel">{botKey}</div>,
}));

interface StubProps {
  columns: { field: string; cellRenderer?: (row: unknown) => ReactNode; valueGetter?: (row: unknown) => unknown }[];
  getRowId: (row: unknown) => string;
  toolbarActions?: ReactNode;
  emptyText?: string;
  refetchRef?: { current: (() => void) | null };
}

vi.mock('@duncit/table', async (io) => ({
  ...(await io<typeof import('@duncit/table')>()),
  useApolloTableFetch: () => undefined,
  DuncitTable: ({ columns, getRowId, toolbarActions, emptyText, refetchRef }: StubProps) => {
    fixtures.columns = columns;
    if (refetchRef) refetchRef.current = () => (fixtures.refetches += 1);
    return (
      <div>
        {toolbarActions}
        {fixtures.rows.length === 0 && <p>{emptyText}</p>}
        {fixtures.rows.map((row) => (
          <div key={getRowId(row)} data-testid={`row-${getRowId(row)}`}>
            {columns.map((column) => (
              <div key={column.field}>{column.cellRenderer?.(row)}</div>
            ))}
          </div>
        ))}
      </div>
    );
  },
}));

import OnboardingQuestionsPage from './OnboardingQuestionsPage';
import { CREATE_ONBOARDING_QUESTION, DELETE_ONBOARDING_QUESTION, UPDATE_ONBOARDING_QUESTION } from './queries';

const venueRow: OnboardingQuestionRow = {
  id: 'q1',
  kind: 'VENUE',
  question: 'What commission does Duncit take?',
  answer: 'The venue commission on the offer.',
  tags: ['commission'],
  is_active: true,
  sort_order: 1,
};

const input = {
  kind: 'GENERAL',
  question: 'How long does onboarding take?',
  answer: 'About a week.',
  tags: ['timeline'],
  sort_order: 0,
  is_active: true,
};

const created: MockedResponse = {
  request: { query: CREATE_ONBOARDING_QUESTION, variables: { input } },
  result: { data: { createOnboardingQuestion: { __typename: 'OnboardingQuestion', id: 'q2' } } },
};

const renderPage = (mocks: MockedResponse[] = []) =>
  render(
    <MockedProvider mocks={mocks}>
      <OnboardingQuestionsPage />
    </MockedProvider>
  );

const fill = (testId: string, value: string) => fireEvent.change(screen.getByTestId(testId), { target: { value } });

beforeEach(() => {
  fixtures.rows = [];
  fixtures.refetches = 0;
  fixtures.confirm.mockReset();
  fixtures.notifySuccess.mockReset();
  fixtures.notifyError.mockReset();
});

describe('OnboardingQuestionsPage', () => {
  it('shows the title, the empty list and the Onboarding AI', () => {
    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Onboarding Questions' })).toBeInTheDocument();
    expect(screen.getByText(/No onboarding questions yet/)).toBeInTheDocument();
    expect(screen.getByTestId('ask-bot-panel')).toHaveTextContent('onboarding');
  });

  it('shows each question with its full answer, tags and audience', () => {
    fixtures.rows = [venueRow, { ...venueRow, id: 'q3', kind: 'GENERAL', tags: [], is_active: false }];
    renderPage();

    const row = within(screen.getByTestId('row-q1'));
    expect(row.getByText(venueRow.question)).toBeInTheDocument();
    expect(row.getByText(venueRow.answer)).toBeInTheDocument();
    expect(row.getByText('commission')).toBeInTheDocument();
    expect(row.getByText('Venue')).toBeInTheDocument();
    expect(within(screen.getByTestId('row-q3')).getByText('Everyone')).toBeInTheDocument();
    expect(within(screen.getByTestId('row-q3')).getByText('Hidden')).toBeInTheDocument();
  });

  it('sorts, filters and exports by the question text and the localized audience', () => {
    renderPage();
    const valueOf = (field: string) => fixtures.columns.find((column) => column.field === field)?.valueGetter?.(venueRow);

    expect(valueOf('question')).toBe(venueRow.question);
    expect(valueOf('kind')).toBe('Venue');
  });

  it('closes the form on Cancel without saving', async () => {
    renderPage();

    fireEvent.click(screen.getByTestId('question-new'));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByTestId('question-form-dialog')).not.toBeInTheDocument());
    expect(fixtures.notifySuccess).not.toHaveBeenCalled();
  });

  it.each([
    ['a server error with no field reasons', { result: { errors: [new GraphQLError('Access Denied')] } }],
    ['a network failure', { error: new Error('Failed to fetch') }],
  ])('shows its own localized message for %s, not the raw text', async (_case, outcome) => {
    renderPage([{ request: created.request, ...outcome }]);

    fireEvent.click(screen.getByTestId('question-new'));
    fill('question-form-question', input.question);
    fill('question-form-answer', input.answer);
    fill('question-form-tags', 'timeline');
    fireEvent.click(screen.getByTestId('question-form-save'));

    expect(await screen.findByTestId('question-form-error')).toHaveTextContent('Could not save the question. Please try again.');
  });

  it('adds a question and refreshes the list', async () => {
    renderPage([created]);

    fireEvent.click(screen.getByTestId('question-new'));
    expect(screen.getByText('New onboarding question')).toBeInTheDocument();
    fill('question-form-question', input.question);
    fill('question-form-answer', input.answer);
    fill('question-form-tags', 'timeline');
    fireEvent.click(screen.getByTestId('question-form-save'));

    await waitFor(() => expect(fixtures.notifySuccess).toHaveBeenCalledWith('Question added'));
    expect(fixtures.refetches).toBe(1);
  });

  it('keeps the form open with the server field reasons when the input is refused', async () => {
    const refused = new GraphQLError('Validation failed', {
      extensions: { code: 'BAD_USER_INPUT', errors: ['Answer is required', 'At most 10 tags', 7] },
    });
    renderPage([{ ...created, result: { errors: [refused] } }]);

    fireEvent.click(screen.getByTestId('question-new'));
    fill('question-form-question', input.question);
    fill('question-form-answer', input.answer);
    fill('question-form-tags', 'timeline');
    fireEvent.click(screen.getByTestId('question-form-save'));

    expect(await screen.findByTestId('question-form-error')).toHaveTextContent('Answer is required At most 10 tags');
    expect(screen.getByTestId('question-form-dialog')).toBeInTheDocument();
    expect(fixtures.notifySuccess).not.toHaveBeenCalled();
  });

  it('edits a question, prefilled from its row', async () => {
    fixtures.rows = [venueRow];
    const update: MockedResponse = {
      request: {
        query: UPDATE_ONBOARDING_QUESTION,
        variables: {
          id: 'q1',
          input: { kind: 'VENUE', question: venueRow.question, answer: 'Ten percent.', tags: ['commission'], sort_order: 1, is_active: true },
        },
      },
      result: { data: { updateOnboardingQuestion: { __typename: 'OnboardingQuestion', id: 'q1' } } },
    };
    renderPage([update]);

    fireEvent.click(within(screen.getByTestId('row-q1')).getByTestId('row-action-edit'));
    expect(screen.getByText('Edit onboarding question')).toBeInTheDocument();
    expect(screen.getByTestId('question-form-question')).toHaveValue(venueRow.question);
    fill('question-form-answer', 'Ten percent.');
    fireEvent.click(screen.getByTestId('question-form-save'));

    await waitFor(() => expect(fixtures.notifySuccess).toHaveBeenCalledWith('Question updated'));
  });

  it('deletes a question only after it is confirmed', async () => {
    fixtures.rows = [venueRow];
    fixtures.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    renderPage([
      {
        request: { query: DELETE_ONBOARDING_QUESTION, variables: { id: 'q1' } },
        result: { data: { deleteOnboardingQuestion: true } },
      },
    ]);
    const deleteButton = () => within(screen.getByTestId('row-q1')).getByTestId('row-action-delete');

    fireEvent.click(deleteButton());
    await waitFor(() => expect(fixtures.confirm).toHaveBeenCalledTimes(1));
    expect(fixtures.notifySuccess).not.toHaveBeenCalled();

    fireEvent.click(deleteButton());
    await waitFor(() => expect(fixtures.notifySuccess).toHaveBeenCalledWith('Question deleted'));
    expect(fixtures.confirm.mock.calls[1][0]).toMatchObject({ title: 'Delete this question?', destructive: true });
    expect(fixtures.refetches).toBe(1);
  });

  it('says why when a delete fails', async () => {
    fixtures.rows = [venueRow];
    fixtures.confirm.mockResolvedValue(true);
    renderPage([
      {
        request: { query: DELETE_ONBOARDING_QUESTION, variables: { id: 'q1' } },
        result: { errors: [new GraphQLError('Onboarding question not found')] },
      },
    ]);

    fireEvent.click(within(screen.getByTestId('row-q1')).getByTestId('row-action-delete'));

    await waitFor(() => expect(fixtures.notifyError).toHaveBeenCalledWith('Could not delete the question. Please try again.'));
    expect(fixtures.refetches).toBe(0);
  });
});
