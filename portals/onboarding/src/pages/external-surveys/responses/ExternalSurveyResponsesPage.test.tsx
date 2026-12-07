/**
 * One survey's responses: the heading, the table's columns, the drawer opened
 * from `?response=<id>` (so a Slack link lands on it) in each of its states,
 * and deleting a response behind a destructive confirm.
 */
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';

const fixtures = vi.hoisted(() => ({
  rows: [] as unknown[],
  refetches: 0,
  extra: undefined as unknown,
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

interface StubProps {
  columns: { field: string; cellRenderer?: (row: unknown) => ReactNode; valueGetter?: (row: unknown) => unknown }[];
  getRowId: (row: unknown) => string;
  onRowClick?: (row: unknown) => void;
  emptyText?: string;
  refetchRef?: { current: (() => void) | null };
}

vi.mock('@duncit/table', async (io) => ({
  ...(await io<typeof import('@duncit/table')>()),
  useApolloTableFetch: (_client: unknown, _query: unknown, _key: string, options: unknown) => {
    fixtures.extra = options;
    return undefined;
  },
  DuncitTable: ({ columns, getRowId, onRowClick, emptyText, refetchRef }: StubProps) => {
    if (refetchRef) refetchRef.current = () => (fixtures.refetches += 1);
    return (
      <div>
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

import ExternalSurveyResponsesPage from './ExternalSurveyResponsesPage';
import { DELETE_EXTERNAL_SURVEY_RESPONSE, EXTERNAL_SURVEY_HEAD, EXTERNAL_SURVEY_RESPONSE } from '../queries';

const response = (over: Record<string, unknown> = {}) => ({
  __typename: 'ExternalSurveyResponse',
  id: 'r1',
  survey_id: 's1',
  audience: 'HOST',
  mode: 'AUTH',
  status: 'COMPLETED',
  progress: 100,
  answered_count: 2,
  question_count: 2,
  name: 'Asha Rao',
  email: 'asha@example.com',
  email_verified: true,
  verified_at: '2026-12-01T10:05:00.000Z',
  started_at: '2026-12-01T10:00:00.000Z',
  completed_at: '2026-12-01T10:04:00.000Z',
  duration_seconds: 75,
  matched_user_id: 'u42',
  created_at: '2026-12-01T10:00:00.000Z',
  matched_leads: [{ __typename: 'ExternalSurveyMatchedLead', entity_type: 'HOST_LEAD', lead_id: 'l1', name: 'Asha Studio' }],
  tracking: {
    __typename: 'ExternalSurveyTracking',
    utm_source: 'instagram',
    utm_medium: null,
    utm_campaign: 'winter',
    utm_content: null,
    referrer: null,
    device: 'mobile',
    locale: 'en-IN',
  },
  ...over,
});

const detail = (over: Record<string, unknown> = {}) => ({
  ...response(),
  survey_title: 'Host feedback',
  survey_code: 'abc123',
  items: [
    { __typename: 'ExternalSurveyAnswerItem', qid: 'sec', title: 'About you', type: 'SECTION', answer: null },
    { __typename: 'ExternalSurveyAnswerItem', qid: 'q1', title: 'Your city', type: 'SHORT_TEXT', answer: 'Lucknow' },
    { __typename: 'ExternalSurveyAnswerItem', qid: 'q2', title: 'Anything else?', type: 'LONG_TEXT', answer: null },
  ],
  ...over,
});

const head: MockedResponse = {
  request: { query: EXTERNAL_SURVEY_HEAD, variables: { id: 's1' } },
  result: { data: { externalSurvey: { __typename: 'ExternalSurvey', id: 's1', title: 'Host feedback', url: 'https://duncit.com/s', status: 'PUBLISHED' } } },
};
const loadResponse = (id: string, value: unknown): MockedResponse => ({
  request: { query: EXTERNAL_SURVEY_RESPONSE, variables: { id } },
  result: { data: { externalSurveyResponse: value } },
});

function Where() {
  const { search } = useLocation();
  return <p data-testid="search">{search}</p>;
}

const renderPage = (path: string, mocks: MockedResponse[]) =>
  render(
    <MockedProvider mocks={[head, ...mocks]}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/surveys/external/:id/responses" element={<><ExternalSurveyResponsesPage /><Where /></>} />
        </Routes>
      </MemoryRouter>
    </MockedProvider>,
  );

const drawer = () => screen.getByRole('region', { name: 'Response' });

beforeEach(() => {
  fixtures.rows = [response()];
  fixtures.refetches = 0;
  fixtures.confirm.mockReset();
  fixtures.confirm.mockResolvedValue(true);
  fixtures.notifySuccess.mockReset();
  fixtures.notifyError.mockReset();
});

describe('ExternalSurveyResponsesPage', () => {
  it('heads the page with the survey and its other pages, and asks the table for this survey only', async () => {
    renderPage('/surveys/external/s1/responses', []);
    expect(await screen.findByRole('heading', { level: 1, name: 'Host feedback' })).toBeInTheDocument();
    expect(screen.getByText('Published')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'External surveys' })).toHaveAttribute('href', '/surveys/external');
    expect(screen.getByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/surveys/external/s1/edit');
    expect(screen.getByRole('link', { name: 'Insights' })).toHaveAttribute('href', '/surveys/external/s1/insights');
    expect(screen.queryByRole('link', { name: 'Responses' })).not.toBeInTheDocument();
    expect(fixtures.extra).toEqual({ extraVariables: { survey_id: 's1' } });
  });

  it('draws a verified, completed row with its progress, leads, time and source', () => {
    renderPage('/surveys/external/s1/responses', []);
    const line = screen.getByTestId('row-r1');
    const cell = (field: string) => within(line).getByTestId(`cell-${field}`);
    expect(cell('status')).toHaveTextContent('Completed');
    expect(cell('progress')).toHaveTextContent('100%');
    expect(cell('name')).toHaveTextContent('Asha Rao');
    expect(cell('email_verified')).toHaveTextContent('Verified');
    expect(cell('email_verified')).toHaveAttribute('data-value', 'Yes');
    expect(cell('status')).toHaveAttribute('data-value', 'Completed');
    expect(cell('matched_leads')).toHaveTextContent('Asha Studio');
    expect(cell('duration_seconds')).toHaveTextContent('1 min 15 s');
    expect(cell('device')).toHaveTextContent('mobile');
    expect(cell('utm_source')).toHaveTextContent('instagram');
  });

  it('draws the blanks of an anonymous, unfinished row as dashes', () => {
    fixtures.rows = [
      response({
        id: 'r2',
        mode: 'UNAUTH',
        status: 'IN_PROGRESS',
        name: null,
        email: null,
        email_verified: false,
        matched_leads: [],
        duration_seconds: null,
        tracking: { utm_source: null, utm_medium: null, utm_campaign: null, utm_content: null, referrer: null, device: null, locale: null },
      }),
      response({ id: 'r3', email_verified: false }),
    ];
    renderPage('/surveys/external/s1/responses', []);
    const cell = (row: string, field: string) => within(screen.getByTestId(`row-${row}`)).getByTestId(`cell-${field}`);
    expect(cell('r2', 'status')).toHaveTextContent('In progress');
    expect(cell('r2', 'name')).toHaveTextContent('—');
    expect(cell('r2', 'email')).toHaveTextContent('—');
    expect(cell('r2', 'email_verified')).toHaveTextContent('—');
    expect(cell('r2', 'matched_leads')).toHaveTextContent('—');
    expect(cell('r2', 'device')).toHaveTextContent('—');
    expect(cell('r2', 'utm_source')).toHaveTextContent('—');
    expect(cell('r3', 'email_verified')).toHaveTextContent('Not verified');
  });

  it('opens a row into the drawer, putting it in the URL, and closes it again', async () => {
    renderPage('/surveys/external/s1/responses', [loadResponse('r1', detail())]);
    fireEvent.click(screen.getByRole('button', { name: 'open r1' }));
    expect(screen.getByTestId('search')).toHaveTextContent('?response=r1');
    expect(await within(drawer()).findByTestId('response-details')).toBeInTheDocument();

    fireEvent.click(within(drawer()).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.getByTestId('search')).toBeEmptyDOMElement());
  });

  it('reads a linked response in full: summary, matches, tracking and answers without sections', async () => {
    renderPage('/surveys/external/s1/responses?response=r1', [loadResponse('r1', detail())]);
    expect(screen.getByRole('progressbar', { name: 'Loading response' })).toBeInTheDocument();
    const details = await within(drawer()).findByTestId('response-details');

    expect(within(details).getByText('100% (2 of 2 answered)')).toBeInTheDocument();
    expect(within(details).getByText('asha@example.com')).toBeInTheDocument();
    expect(within(details).getAllByText('Verified').length).toBeGreaterThanOrEqual(2);
    expect(within(details).getByText('Host lead · Asha Studio')).toBeInTheDocument();
    expect(within(details).getByText('User u42')).toBeInTheDocument();
    expect(within(details).getByText('winter')).toBeInTheDocument();
    expect(within(details).getByText('en-IN')).toBeInTheDocument();
    const answers = within(details).getAllByRole('listitem');
    expect(answers).toHaveLength(2);
    expect(answers[0]).toHaveTextContent('Your cityLucknow');
    expect(answers[1]).toHaveTextContent('Anything else?Not answered');
    expect(within(details).queryByText('About you')).not.toBeInTheDocument();
  });

  it.each([
    [true, 'No CRM lead or user has this email.'],
    [false, 'Matching happens once the email is confirmed.'],
  ])('explains an empty match list (email confirmed: %s)', async (verified, text) => {
    const value = detail({ email_verified: verified, matched_leads: [], matched_user_id: null, name: null, email: null, completed_at: null, started_at: null });
    renderPage('/surveys/external/s1/responses?response=r1', [loadResponse('r1', value)]);
    expect(await within(drawer()).findByText(text)).toBeInTheDocument();
    expect(within(drawer()).getByText(verified ? 'Verified' : 'Not verified', { selector: 'dd' })).toBeInTheDocument();
  });

  it('hides the verified line for an anonymous response', async () => {
    renderPage('/surveys/external/s1/responses?response=r1', [loadResponse('r1', detail({ mode: 'UNAUTH' }))]);
    const details = await within(drawer()).findByTestId('response-details');
    expect(within(details).queryByText('Verified', { selector: 'dt' })).not.toBeInTheDocument();
  });

  it('says when a linked response is gone, and when it failed to load', async () => {
    const { unmount } = renderPage('/surveys/external/s1/responses?response=gone', [loadResponse('gone', null)]);
    expect(await within(drawer()).findByText('This response does not exist or was deleted.')).toBeInTheDocument();
    unmount();

    renderPage('/surveys/external/s1/responses?response=bad', [{ request: { query: EXTERNAL_SURVEY_RESPONSE, variables: { id: 'bad' } }, error: new Error('offline') }]);
    expect(await within(drawer()).findByText('The response could not be loaded.')).toBeInTheDocument();
  });

  it('deletes a response after a destructive confirm, closes the drawer and reloads the table', async () => {
    renderPage('/surveys/external/s1/responses?response=r1', [
      loadResponse('r1', detail()),
      { request: { query: DELETE_EXTERNAL_SURVEY_RESPONSE, variables: { id: 'r1' } }, result: { data: { deleteExternalSurveyResponse: true } } },
    ]);
    fireEvent.click(await screen.findByTestId('response-delete'));

    await waitFor(() => expect(fixtures.notifySuccess).toHaveBeenCalledWith('Response deleted'));
    expect(fixtures.confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Delete this response?', destructive: true }));
    expect(fixtures.refetches).toBe(1);
    await waitFor(() => expect(screen.getByTestId('search')).toBeEmptyDOMElement());
  });

  it('keeps the response when staff cancel the delete', async () => {
    fixtures.confirm.mockResolvedValueOnce(false);
    renderPage('/surveys/external/s1/responses?response=r1', [loadResponse('r1', detail())]);
    fireEvent.click(await screen.findByTestId('response-delete'));

    await waitFor(() => expect(fixtures.confirm).toHaveBeenCalled());
    expect(fixtures.notifySuccess).not.toHaveBeenCalled();
    expect(screen.getByTestId('search')).toHaveTextContent('?response=r1');
  });

  it('shows the server refusal when the delete fails', async () => {
    renderPage('/surveys/external/s1/responses?response=r1', [
      loadResponse('r1', detail()),
      {
        request: { query: DELETE_EXTERNAL_SURVEY_RESPONSE, variables: { id: 'r1' } },
        result: { errors: [new GraphQLError('Response not found', { extensions: { code: 'BAD_USER_INPUT' } })] },
      },
    ]);
    fireEvent.click(await screen.findByTestId('response-delete'));
    await waitFor(() => expect(fixtures.notifyError).toHaveBeenCalledWith('Response not found'));
    expect(fixtures.refetches).toBe(0);
  });
});
