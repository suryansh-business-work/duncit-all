/**
 * Survey Logs: the channel comes from the URL (an unknown one goes to the
 * external tab), switching tabs changes the address, each row's columns are
 * translated, and a row opens the response or survey it is about — or nothing,
 * when there is nothing left to open.
 */
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import type { SurveyLogRow } from '../queries';

const fixtures = vi.hoisted(() => ({ rows: [] as unknown[], options: [] as unknown[] }));

interface StubProps {
  columns: { field: string; cellRenderer?: (row: unknown) => ReactNode; valueGetter?: (row: unknown) => unknown }[];
  getRowId: (row: unknown) => string;
  onRowClick?: (row: unknown) => void;
  ariaLabel?: string;
  tableId: string;
}

vi.mock('@duncit/table', async (io) => ({
  ...(await io<typeof import('@duncit/table')>()),
  useApolloTableFetch: (_client: unknown, _query: unknown, _key: string, options: unknown) => {
    fixtures.options.push(options);
    return undefined;
  },
  DuncitTable: ({ columns, getRowId, onRowClick, ariaLabel, tableId }: StubProps) => (
    <div aria-label={ariaLabel} data-testid={tableId}>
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
  ),
}));

import SurveyLogsPage from './SurveyLogsPage';

const log = (over: Partial<SurveyLogRow>): SurveyLogRow => ({
  id: 'l1',
  channel: 'EXTERNAL',
  event: 'RESPONSE_SUBMITTED',
  source: 'WEBSITE',
  survey_id: 's1',
  survey_title: 'Host feedback',
  audience: 'HOST',
  response_id: 'r1',
  respondent_name: 'Asha Rao',
  respondent_email: 'asha@example.com',
  user_id: null,
  lead_entity: null,
  lead_id: null,
  actor_id: null,
  detail: 'Completed in 1 min',
  created_at: '2026-12-01T10:00:00.000Z',
  ...over,
});

function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{`${pathname}${search}`}</p>;
}

const renderAt = (path: string) =>
  render(
    <MockedProvider mocks={[]}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/surveys/logs/:channel" element={<><SurveyLogsPage /><Where /></>} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </MockedProvider>,
  );

const where = () => screen.getByTestId('where').textContent;

beforeEach(() => {
  fixtures.rows = [];
  fixtures.options = [];
});

describe('SurveyLogsPage', () => {
  it('opens the external tab for an unknown channel', () => {
    renderAt('/surveys/logs/nonsense');
    expect(where()).toBe('/surveys/logs/external');
    expect(screen.getByRole('tab', { name: 'External surveys' })).toHaveAttribute('aria-selected', 'true');
  });

  it('reads the channel from the URL and moves the URL with the tab', () => {
    renderAt('/surveys/logs/internal');
    expect(screen.getByRole('heading', { name: 'Survey Logs' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Internal surveys' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('onboarding-survey-logs-internal')).toHaveAttribute('aria-label', 'Internal surveys');
    expect(fixtures.options.at(-1)).toEqual({ extraVariables: { channel: 'INTERNAL' } });

    fireEvent.click(screen.getByRole('tab', { name: 'External surveys' }));
    expect(where()).toBe('/surveys/logs/external');
    expect(fixtures.options.at(-1)).toEqual({ extraVariables: { channel: 'EXTERNAL' } });
  });

  it('translates the event, source and audience and joins the respondent', () => {
    fixtures.rows = [log({}), log({ id: 'l2', audience: null, respondent_name: null, respondent_email: null, detail: null })];
    renderAt('/surveys/logs/external');
    const cell = (row: string, field: string) => within(screen.getByTestId(`row-${row}`)).getByTestId(`cell-${field}`);
    expect(cell('l1', 'event')).toHaveTextContent('Response submitted');
    expect(cell('l1', 'event')).toHaveAttribute('data-value', 'Response submitted');
    expect(cell('l1', 'source')).toHaveTextContent('duncit.com');
    expect(cell('l1', 'audience')).toHaveTextContent('Hosts');
    expect(cell('l1', 'respondent_email')).toHaveTextContent('Asha Rao · asha@example.com');
    expect(cell('l1', 'detail')).toHaveTextContent('Completed in 1 min');
    expect(cell('l2', 'audience')).toHaveTextContent('—');
    expect(cell('l2', 'respondent_email')).toHaveTextContent('—');
    expect(cell('l2', 'detail')).toHaveTextContent('—');
  });

  it('opens an external response in its survey responses', () => {
    fixtures.rows = [log({})];
    renderAt('/surveys/logs/external');
    fireEvent.click(screen.getByRole('button', { name: 'open l1' }));
    expect(where()).toBe('/surveys/external/s1/responses?response=r1');
  });

  it('opens an external survey event in the builder', () => {
    fixtures.rows = [log({ event: 'SURVEY_PUBLISHED', response_id: null })];
    renderAt('/surveys/logs/external');
    fireEvent.click(screen.getByRole('button', { name: 'open l1' }));
    expect(where()).toBe('/surveys/external/s1/edit');
  });

  it.each([
    ['a deleted survey', { event: 'SURVEY_DELETED' as const, response_id: null }],
    ['an internal survey answer', { channel: 'INTERNAL' as const }],
    ['a row with no survey', { survey_id: null }],
  ])('stays put for %s', (_name, over) => {
    fixtures.rows = [log(over)];
    renderAt('/surveys/logs/external');
    fireEvent.click(screen.getByRole('button', { name: 'open l1' }));
    expect(where()).toBe('/surveys/logs/external');
  });
});
