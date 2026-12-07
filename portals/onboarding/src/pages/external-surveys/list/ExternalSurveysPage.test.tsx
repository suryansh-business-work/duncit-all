/**
 * Onboarding › Surveys › External Surveys: the list, every row-menu action
 * (open, share, copy, duplicate, status moves, delete) and how a refusal from
 * the server is shown. The grid is a stand-in that draws every column through
 * its real cell renderer, so the page's own columns and menu are what is shown.
 */
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import type { ExternalSurveyRow } from '../queries';

const fixtures = vi.hoisted(() => ({
  rows: [] as unknown[],
  refetches: 0,
  confirm: vi.fn(),
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
  copy: vi.fn(),
}));

vi.mock('@duncit/dialogs', async (io) => ({
  ...(await io<typeof import('@duncit/dialogs')>()),
  useConfirm: () => fixtures.confirm,
  notifySuccess: fixtures.notifySuccess,
  notifyError: fixtures.notifyError,
}));

vi.mock('@duncit/utils', async (io) => ({
  ...(await io<typeof import('@duncit/utils')>()),
  copyToClipboard: fixtures.copy,
}));

interface StubColumn {
  field: string;
  cellRenderer?: (row: unknown) => ReactNode;
  valueGetter?: (row: unknown) => unknown;
}

interface StubProps {
  columns: StubColumn[];
  getRowId: (row: unknown) => string;
  onRowClick?: (row: unknown) => void;
  toolbarActions?: ReactNode;
  emptyText?: string;
  refetchRef?: { current: (() => void) | null };
}

vi.mock('@duncit/table', async (io) => ({
  ...(await io<typeof import('@duncit/table')>()),
  useApolloTableFetch: () => undefined,
  DuncitTable: ({ columns, getRowId, onRowClick, toolbarActions, emptyText, refetchRef }: StubProps) => {
    if (refetchRef) refetchRef.current = () => (fixtures.refetches += 1);
    return (
      <div>
        {toolbarActions}
        {fixtures.rows.length === 0 && <p>{emptyText}</p>}
        {fixtures.rows.map((row) => (
          <div key={getRowId(row)} data-testid={`row-${getRowId(row)}`}>
            <button type="button" onClick={() => onRowClick?.(row)}>{`open ${getRowId(row)}`}</button>
            {columns.map((column) => (
              <div key={column.field} data-testid={`cell-${column.field}`} data-value={String(column.valueGetter?.(row) ?? '')}>
                {column.cellRenderer ? column.cellRenderer(row) : String(column.valueGetter?.(row) ?? '')}
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  },
}));

import ExternalSurveysPage from './ExternalSurveysPage';
import { DELETE_EXTERNAL_SURVEY, DUPLICATE_EXTERNAL_SURVEY, SET_EXTERNAL_SURVEY_STATUS } from '../queries';

const row = (over: Partial<ExternalSurveyRow> = {}): ExternalSurveyRow => ({
  id: 's1',
  code: 'abc123',
  url: 'https://duncit.com/survey/for-hosts/abc123',
  title: 'Host feedback',
  audience: 'HOST',
  mode: 'UNAUTH',
  status: 'DRAFT',
  views: 4,
  question_count: 3,
  updated_at: '2026-12-01T10:00:00.000Z',
  ...over,
});

function Where() {
  const location = useLocation();
  return <p data-testid="where">{location.pathname}</p>;
}

const renderPage = (mocks: MockedResponse[] = []) =>
  render(
    <MockedProvider mocks={mocks}>
      <MemoryRouter initialEntries={['/surveys/external']}>
        <Routes>
          <Route path="/surveys/external" element={<ExternalSurveysPage />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </MockedProvider>,
  );

const openMenu = (title = 'Host feedback') => fireEvent.click(screen.getByRole('button', { name: `Actions for ${title}` }));
const choose = (label: string) => fireEvent.click(screen.getByRole('menuitem', { name: label }));
const menuLabels = () => screen.getAllByRole('menuitem').map((item) => item.textContent);

beforeEach(() => {
  fixtures.rows = [row()];
  fixtures.refetches = 0;
  fixtures.confirm.mockReset();
  fixtures.confirm.mockResolvedValue(true);
  fixtures.notifySuccess.mockReset();
  fixtures.notifyError.mockReset();
  fixtures.copy.mockReset();
});

describe('ExternalSurveysPage', () => {
  it('shows the heading, the empty text and a New survey button that opens the builder', () => {
    fixtures.rows = [];
    renderPage();
    expect(screen.getByRole('heading', { name: 'External Surveys' })).toBeInTheDocument();
    expect(screen.getByText('No external surveys yet. Create one to get a duncit.com link.')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('external-survey-new'));
    expect(screen.getByTestId('where')).toHaveTextContent('/surveys/external/new');
  });

  it('draws each column with its translated value and opens the editor on a row click', () => {
    renderPage();
    const line = screen.getByTestId('row-s1');
    expect(within(line).getByTestId('cell-audience')).toHaveTextContent('Hosts');
    expect(within(line).getByTestId('cell-mode')).toHaveTextContent('Anonymous');
    expect(within(line).getByTestId('cell-status')).toHaveTextContent('Draft');
    expect(within(line).getByTestId('cell-status')).toHaveAttribute('data-value', 'Draft');

    fireEvent.click(screen.getByRole('button', { name: 'open s1' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/surveys/external/s1/edit');
  });

  it.each([
    ['DRAFT', ['Publish']],
    ['PUBLISHED', ['Close survey']],
    ['CLOSED', ['Reopen', 'Back to draft']],
  ] as const)('offers the status moves a %s survey can make', (status, moves) => {
    fixtures.rows = [row({ status })];
    renderPage();
    openMenu();
    expect(menuLabels()).toEqual(['Edit', 'Responses', 'Insights', 'Share', 'Copy link', 'Duplicate', ...moves, 'Delete']);
  });

  it.each([
    ['Edit', 'edit'],
    ['Responses', 'responses'],
    ['Insights', 'insights'],
  ])('%s opens that page of the survey', (label, page) => {
    renderPage();
    openMenu();
    choose(label);
    expect(screen.getByTestId('where')).toHaveTextContent(`/surveys/external/s1/${page}`);
  });

  it('shares a draft with its link and a note that it answers nobody yet, and closes', async () => {
    renderPage();
    openMenu();
    choose('Share');
    const dialog = await screen.findByRole('dialog', { name: 'Share survey' });
    expect(within(dialog).getByTestId('survey-link')).toHaveValue('https://duncit.com/survey/for-hosts/abc123');
    expect(within(dialog).getByTestId('share-not-live')).toHaveTextContent('This survey is a draft');
    expect(within(dialog).getByRole('link', { name: 'Open the survey in a new tab' })).toHaveAttribute('href', 'https://duncit.com/survey/for-hosts/abc123');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shares a published survey without the not-live note', async () => {
    fixtures.rows = [row({ status: 'PUBLISHED' })];
    renderPage();
    openMenu();
    choose('Share');
    const dialog = await screen.findByRole('dialog', { name: 'Share survey' });
    expect(within(dialog).queryByTestId('share-not-live')).not.toBeInTheDocument();
  });

  it('copies the link and says whether the copy worked', async () => {
    fixtures.copy.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    renderPage();
    openMenu();
    choose('Copy link');
    await waitFor(() => expect(fixtures.notifySuccess).toHaveBeenCalledWith('Survey link copied'));
    expect(fixtures.copy).toHaveBeenCalledWith('https://duncit.com/survey/for-hosts/abc123');

    openMenu();
    choose('Copy link');
    await waitFor(() => expect(fixtures.notifyError).toHaveBeenCalledWith('The link could not be copied. Select it and copy it yourself.'));
  });

  it('duplicates into a new draft and opens it', async () => {
    renderPage([{ request: { query: DUPLICATE_EXTERNAL_SURVEY, variables: { id: 's1' } }, result: { data: { duplicateExternalSurvey: { id: 's2', __typename: 'ExternalSurvey' } } } }]);
    openMenu();
    choose('Duplicate');
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/surveys/external/s2/edit'));
    expect(fixtures.notifySuccess).toHaveBeenCalledWith('Survey duplicated as a new draft');
  });

  it('shows the fallback when duplicating fails with no message for staff', async () => {
    renderPage([{ request: { query: DUPLICATE_EXTERNAL_SURVEY, variables: { id: 's1' } }, error: new Error('socket hang up') }]);
    openMenu();
    choose('Duplicate');
    await waitFor(() => expect(fixtures.notifyError).toHaveBeenCalledWith('The survey could not be duplicated. Try again.'));
  });

  it('publishes a draft without asking, then reloads the list', async () => {
    renderPage([
      {
        request: { query: SET_EXTERNAL_SURVEY_STATUS, variables: { id: 's1', status: 'PUBLISHED' } },
        result: { data: { setExternalSurveyStatus: { id: 's1', status: 'PUBLISHED', __typename: 'ExternalSurvey' } } },
      },
    ]);
    openMenu();
    choose('Publish');
    await waitFor(() => expect(fixtures.notifySuccess).toHaveBeenCalledWith('Survey published'));
    expect(fixtures.confirm).not.toHaveBeenCalled();
    expect(fixtures.refetches).toBe(1);
  });

  it('asks before closing a live survey and does nothing when staff cancel', async () => {
    fixtures.rows = [row({ status: 'PUBLISHED' })];
    fixtures.confirm.mockResolvedValueOnce(false);
    renderPage();
    openMenu();
    choose('Close survey');
    await waitFor(() => expect(fixtures.confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Close this survey?' })));
    expect(fixtures.notifySuccess).not.toHaveBeenCalled();
    expect(fixtures.refetches).toBe(0);
  });

  it('closes a live survey once confirmed', async () => {
    fixtures.rows = [row({ status: 'PUBLISHED' })];
    renderPage([
      {
        request: { query: SET_EXTERNAL_SURVEY_STATUS, variables: { id: 's1', status: 'CLOSED' } },
        result: { data: { setExternalSurveyStatus: { id: 's1', status: 'CLOSED', __typename: 'ExternalSurvey' } } },
      },
    ]);
    openMenu();
    choose('Close survey');
    await waitFor(() => expect(fixtures.notifySuccess).toHaveBeenCalledWith('Survey closed'));
  });

  it('shows the server refusal when a status move is refused', async () => {
    fixtures.rows = [row({ status: 'CLOSED' })];
    renderPage([
      {
        request: { query: SET_EXTERNAL_SURVEY_STATUS, variables: { id: 's1', status: 'DRAFT' } },
        result: { errors: [new GraphQLError('A survey with responses cannot go back to draft.', { extensions: { code: 'BAD_USER_INPUT' } })] },
      },
    ]);
    openMenu();
    choose('Back to draft');
    await waitFor(() => expect(fixtures.notifyError).toHaveBeenCalledWith('A survey with responses cannot go back to draft.'));
    expect(fixtures.refetches).toBe(0);
  });

  it('deletes only after a destructive confirm naming the survey', async () => {
    fixtures.confirm.mockResolvedValueOnce(false);
    renderPage([{ request: { query: DELETE_EXTERNAL_SURVEY, variables: { id: 's1' } }, result: { data: { deleteExternalSurvey: true } } }]);
    openMenu();
    choose('Delete');
    await waitFor(() => expect(fixtures.confirm).toHaveBeenCalledTimes(1));
    expect(fixtures.confirm.mock.calls[0][0]).toMatchObject({ destructive: true, message: expect.stringContaining('“Host feedback”') });
    expect(fixtures.notifySuccess).not.toHaveBeenCalled();

    openMenu();
    choose('Delete');
    await waitFor(() => expect(fixtures.notifySuccess).toHaveBeenCalledWith('Survey deleted'));
    expect(fixtures.refetches).toBe(1);
  });

  it('shows the server refusal when a survey with completed responses cannot be deleted', async () => {
    renderPage([
      {
        request: { query: DELETE_EXTERNAL_SURVEY, variables: { id: 's1' } },
        result: { errors: [new GraphQLError('Close it instead.', { extensions: { code: 'BAD_USER_INPUT' } })] },
      },
    ]);
    openMenu();
    choose('Delete');
    await waitFor(() => expect(fixtures.notifyError).toHaveBeenCalledWith('Close it instead.'));
  });
});
