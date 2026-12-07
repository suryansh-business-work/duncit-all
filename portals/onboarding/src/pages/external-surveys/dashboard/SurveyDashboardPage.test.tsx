/**
 * The Survey Dashboard: loading, a failed load with Retry, the external and
 * internal tiles, the two-line daily chart, the breakdowns (each key read the
 * way it was sent, a blank one as "Not given"), the period picker, and the
 * top-surveys table that searches by title and opens a survey's insights.
 */
import { useEffect, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import type { TableFetch } from '@duncit/table';

vi.mock('react-chartjs-2', () => ({
  Line: ({ data }: { data: { datasets: { label: string; data: number[] }[] } }) => (
    <div data-testid="line">{data.datasets.map((set) => `${set.label}:${set.data.join(',')}`).join('|')}</div>
  ),
}));

interface StubProps {
  fetchRows: TableFetch<{ id: string; title: string }>;
  getRowId: (row: { id: string }) => string;
  onRowClick?: (row: { id: string }) => void;
  emptyText?: string;
  columns: { field: string; valueGetter?: (row: unknown) => unknown }[];
}

/** Runs the page's own client-side fetch (search + sort) and draws what it returns. */
function TableStub({ fetchRows, getRowId, onRowClick, emptyText, columns }: Readonly<StubProps>) {
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<{ id: string; title: string }[]>([]);
  useEffect(() => {
    void fetchRows({ search, page: 1, pageSize: 10, sortBy: 'completions', sortDir: 'desc', filters: [] }).then((page) => setRows(page.rows));
  }, [fetchRows, search]);
  return (
    <div data-testid="top-table">
      <input aria-label="search top" value={search} onChange={(event) => setSearch(event.target.value)} />
      {rows.length === 0 && <p>{emptyText}</p>}
      {rows.map((row) => (
        <button key={getRowId(row)} type="button" onClick={() => onRowClick?.(row)}>
          {columns.map((column) => String(column.valueGetter?.(row) ?? (row as unknown as Record<string, unknown>)[column.field])).join(' | ')}
        </button>
      ))}
    </div>
  );
}

vi.mock('@duncit/table', async (io) => ({
  ...(await io<typeof import('@duncit/table')>()),
  DuncitTable: (props: StubProps) => <TableStub {...props} />,
}));

import SurveyDashboardPage from './SurveyDashboardPage';
import { SURVEY_DASHBOARD } from '../queries';

const kc = (key: string, count: number) => ({ __typename: 'SurveyKeyCount', key, count });
const top = (id: string, title: string, completions: number) => ({
  __typename: 'SurveyTopSurvey',
  id,
  title,
  audience: 'VENUE',
  mode: 'AUTH',
  status: 'PUBLISHED',
  views: 50,
  completions,
});

const dashboard = (over: Record<string, unknown> = {}) => ({
  __typename: 'SurveyDashboard',
  days: 30,
  external: {
    __typename: 'SurveyDashboardExternal',
    surveys: 6,
    published: 3,
    drafts: 2,
    closed: 1,
    views: 400,
    starts: 90,
    completions: 45,
    verified: 20,
    completion_rate: 0.5,
    avg_duration_seconds: 42,
  },
  internal: {
    __typename: 'SurveyDashboardInternal',
    responses: 31,
    app_responses: 21,
    lead_responses: 10,
    by_kind: [kc('HOST', 18), kc('VENUE', 13)],
    lead_by_source: [kc('MANUAL', 7), kc('LINK', 3)],
  },
  daily: [
    { __typename: 'SurveyDashboardDay', date: '2026-12-01', external: 4, internal: 1 },
    { __typename: 'SurveyDashboardDay', date: '2026-12-02', external: 6, internal: 0 },
  ],
  by_audience: [kc('VENUE', 30), kc('HOST', 15)],
  by_device: [kc('MOBILE', 40), kc('', 5)],
  by_source: [kc('instagram', 25), kc('', 20)],
  top_surveys: [top('t1', 'Venue onboarding', 12), top('t2', 'Host check-in', 30)],
  ...over,
});

const answer = (days: number, value: unknown): MockedResponse => ({ request: { query: SURVEY_DASHBOARD, variables: { days } }, result: { data: { surveyDashboard: value } } });

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

const renderPage = (mocks: MockedResponse[]) =>
  render(
    <MockedProvider mocks={mocks}>
      <MemoryRouter initialEntries={['/surveys/dashboard']}>
        <Routes>
          <Route path="/surveys/dashboard" element={<SurveyDashboardPage />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </MockedProvider>,
  );

describe('SurveyDashboardPage', () => {
  it('shows a spinner, then the external and internal tiles', async () => {
    renderPage([answer(30, dashboard())]);
    expect(screen.getByRole('heading', { name: 'Survey Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Loading the survey dashboard' })).toBeInTheDocument();

    const external = await screen.findByTestId('dashboard-external-tiles');
    expect(within(external).getByText('3 published · 2 drafts · 1 closed')).toBeInTheDocument();
    expect(within(external).getByText('400')).toBeInTheDocument();
    expect(within(external).getByText('50% of starts')).toBeInTheDocument();
    expect(within(external).getByText('42 s')).toBeInTheDocument();
    const internal = screen.getByTestId('dashboard-internal-tiles');
    expect(within(internal).getByText('31')).toBeInTheDocument();
    expect(within(internal).getByText('21')).toBeInTheDocument();
    expect(within(internal).getByText('10')).toBeInTheDocument();
  });

  it('charts external and internal answers per day', async () => {
    renderPage([answer(30, dashboard())]);
    expect(await screen.findByTestId('line')).toHaveTextContent('External:4,6|Internal:1,0');
    expect(screen.getByRole('img', { name: 'Answers per day: External 10, Internal 1' })).toBeInTheDocument();
  });

  it('reads each breakdown key the way it was sent, and a blank one as Not given', async () => {
    renderPage([answer(30, dashboard())]);
    await screen.findByTestId('dashboard-external-tiles');
    const section = (name: string) => screen.getByRole('region', { name });

    expect(within(section('External answers by audience')).getByText('Venues')).toBeInTheDocument();
    expect(within(section('External answers by device')).getByText('Mobile')).toBeInTheDocument();
    expect(within(section('External answers by device')).getByText('Not given')).toBeInTheDocument();
    expect(within(section('External answers by utm_source')).getByText('instagram')).toBeInTheDocument();
    expect(within(section('External answers by utm_source')).getByText('20 · 44%')).toBeInTheDocument();
    expect(within(section('Internal answers by kind')).getByText('Hosts')).toBeInTheDocument();
    expect(within(section('CRM lead answers by how they were given')).getByText('Filled by staff')).toBeInTheDocument();
    expect(within(section('CRM lead answers by how they were given')).getByText('CRM survey link')).toBeInTheDocument();
  });

  it('lists the top surveys by completions, searches them by title and opens one', async () => {
    renderPage([answer(30, dashboard())]);
    const table = await screen.findByTestId('top-table');
    const rows = await within(table).findAllByRole('button');
    expect(rows.map((row) => row.textContent)).toEqual([
      'Host check-in | Venues | Email verified | Published | 50 | 30',
      'Venue onboarding | Venues | Email verified | Published | 50 | 12',
    ]);

    fireEvent.change(within(table).getByLabelText('search top'), { target: { value: 'venue' } });
    await waitFor(() => expect(within(table).getAllByRole('button')).toHaveLength(1));

    fireEvent.click(within(table).getByRole('button', { name: /Venue onboarding/ }));
    expect(screen.getByTestId('where')).toHaveTextContent('/surveys/external/t1/insights');
  });

  it('says when a quiet period has nothing to show', async () => {
    const quiet = dashboard({
      daily: [{ __typename: 'SurveyDashboardDay', date: '2026-12-01', external: 0, internal: 0 }],
      by_audience: [],
      by_device: [],
      by_source: [],
      internal: { ...dashboard().internal, by_kind: [], lead_by_source: [] },
      top_surveys: [],
    });
    renderPage([answer(30, quiet)]);
    expect(await screen.findByTestId('dashboard-daily-empty')).toHaveTextContent('No answers in this period.');
    expect(screen.getAllByText('No answers in this period.')).toHaveLength(6);
    expect(await screen.findByText('No completed external responses in this period.')).toBeInTheDocument();
  });

  it('reloads for the period picked', async () => {
    renderPage([answer(30, dashboard()), answer(90, dashboard({ days: 90, external: { ...dashboard().external, views: 999 } }))]);
    await screen.findByTestId('dashboard-external-tiles');
    fireEvent.click(screen.getByTestId('days-90'));
    expect(await screen.findByText('999')).toBeInTheDocument();
  });

  it('says the dashboard failed to load and Retry loads it', async () => {
    renderPage([{ request: { query: SURVEY_DASHBOARD, variables: { days: 30 } }, error: new Error('offline') }, answer(30, dashboard())]);
    expect(await screen.findByText('The survey dashboard could not be loaded.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('dashboard-external-tiles')).toBeInTheDocument();
  });
});
