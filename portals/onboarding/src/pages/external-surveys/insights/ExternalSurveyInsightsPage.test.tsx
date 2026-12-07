/**
 * One survey's insights: loading, a failed load with Retry, the funnel tiles
 * (a null rate reads "Not enough data", never 0%), the daily chart, the period
 * picker, and each question's breakdown — options, average, NPS, written
 * answers, drop-off — with sections left out of the numbering.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import { MemoryRouter, Route, Routes } from 'react-router';

// jsdom has no canvas layout for chart.js; the chart's data is what is checked.
vi.mock('react-chartjs-2', () => ({
  Line: ({ data }: { data: { labels: string[]; datasets: { label: string; data: number[] }[] } }) => (
    <div data-testid="line">{data.datasets.map((set) => `${set.label}:${set.data.join(',')}`).join('|')}</div>
  ),
}));

import ExternalSurveyInsightsPage from './ExternalSurveyInsightsPage';
import { EXTERNAL_SURVEY_INSIGHTS } from '../queries';

const question = (over: Record<string, unknown>) => ({
  __typename: 'ExternalSurveyQuestionInsight',
  qid: 'q',
  title: 'Q',
  type: 'SHORT_TEXT',
  answered: 0,
  stopped_after: 0,
  average: null,
  samples: [],
  options: [],
  nps: null,
  ...over,
});

const insights = (over: Record<string, unknown> = {}) => ({
  __typename: 'ExternalSurveyInsights',
  survey_id: 's1',
  views: 120,
  starts: 60,
  completions: 30,
  verified: 12,
  in_progress: 30,
  start_rate: 0.5,
  completion_rate: 0.5,
  verify_rate: null,
  avg_duration_seconds: 95,
  stopped_before_first: 8,
  daily: [
    { __typename: 'SurveyDailyCount', date: '2026-12-01', count: 2 },
    { __typename: 'SurveyDailyCount', date: '2026-12-02', count: 5 },
  ],
  questions: [
    question({ qid: 'sec', title: 'About you', type: 'SECTION' }),
    question({
      qid: 'q1',
      title: 'Favourite format',
      type: 'SINGLE_CHOICE',
      answered: 30,
      stopped_after: 4,
      options: [
        { __typename: 'ExternalSurveyOptionCount', id: 'o1', label: 'Workshops', count: 20 },
        { __typename: 'ExternalSurveyOptionCount', id: 'o2', label: 'Meetups', count: 10 },
      ],
    }),
    question({ qid: 'q2', title: 'Rate us', type: 'RATING', answered: 28, average: 4.25 }),
    question({
      qid: 'q3',
      title: 'Recommend us?',
      type: 'NPS',
      answered: 25,
      nps: { __typename: 'ExternalSurveyNps', score: 40, promoters: 15, passives: 5, detractors: 5 },
    }),
    question({ qid: 'q4', title: 'Anything else?', type: 'LONG_TEXT', answered: 2, samples: ['More weekend slots', 'Great hosts'] }),
    question({ qid: 'q5', title: 'Your city', type: 'SHORT_TEXT' }),
    question({ qid: 'q6', title: 'Pick one', type: 'DROPDOWN', options: [{ __typename: 'ExternalSurveyOptionCount', id: 'a', label: 'A', count: 0 }] }),
    question({ qid: 'q7', title: 'Too new', type: 'NPS', answered: 1, nps: { __typename: 'ExternalSurveyNps', score: null, promoters: 1, passives: 0, detractors: 0 } }),
  ],
  ...over,
});

const head = { __typename: 'ExternalSurvey', id: 's1', title: 'Host feedback', url: 'https://duncit.com/s', status: 'CLOSED' };
const answer = (days: number, value: unknown): MockedResponse => ({
  request: { query: EXTERNAL_SURVEY_INSIGHTS, variables: { id: 's1', days } },
  result: { data: { externalSurvey: head, externalSurveyInsights: value } },
});

const renderPage = (mocks: MockedResponse[]) =>
  render(
    <MockedProvider mocks={mocks}>
      <MemoryRouter initialEntries={['/surveys/external/s1/insights']}>
        <Routes>
          <Route path="/surveys/external/:id/insights" element={<ExternalSurveyInsightsPage />} />
        </Routes>
      </MemoryRouter>
    </MockedProvider>,
  );

describe('ExternalSurveyInsightsPage', () => {
  it('shows a spinner, then the funnel with rates and a null rate as not enough data', async () => {
    renderPage([answer(30, insights())]);
    expect(screen.getByRole('progressbar', { name: 'Loading insights' })).toBeInTheDocument();

    const tiles = await screen.findByTestId('funnel-tiles');
    expect(within(tiles).getByText('120')).toBeInTheDocument();
    expect(within(tiles).getAllByText('50% of views')).toHaveLength(1);
    expect(within(tiles).getByText('50% of starts')).toBeInTheDocument();
    expect(within(tiles).getByText('Not enough data of completions')).toBeInTheDocument();
    expect(within(tiles).getByText('1 min 35 s')).toBeInTheDocument();
    expect(within(tiles).getByText('8 stopped before the first answer')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Host feedback' })).toBeInTheDocument();
    expect(screen.getByText('Closed')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Responses' })).toHaveAttribute('href', '/surveys/external/s1/responses');
  });

  it('charts completions per day, named for screen readers with the total', async () => {
    renderPage([answer(30, insights())]);
    expect(await screen.findByTestId('line')).toHaveTextContent('Completed:2,5');
    expect(screen.getByRole('img', { name: 'Completed responses per day: Completed 7' })).toBeInTheDocument();
  });

  it('breaks down each question, numbering past sections', async () => {
    renderPage([answer(30, insights())]);
    await screen.findByTestId('funnel-tiles');

    expect(screen.queryByText(/About you/)).not.toBeInTheDocument();
    const choice = screen.getByRole('article', { name: '1. Favourite format' });
    expect(within(choice).getByText('Single choice')).toBeInTheDocument();
    expect(within(choice).getByText('30 answered')).toBeInTheDocument();
    expect(within(choice).getByText('4 stopped here')).toBeInTheDocument();
    expect(within(choice).getByText('20 · 67%')).toBeInTheDocument();
    expect(within(choice).getByText('10 · 33%')).toBeInTheDocument();

    expect(screen.getByTestId('average-q2')).toHaveTextContent('Average: 4.3');
    const nps = screen.getByRole('article', { name: '3. Recommend us?' });
    expect(within(nps).getByText('40')).toBeInTheDocument();
    expect(within(nps).getByText('Promoters 15')).toBeInTheDocument();
    expect(within(nps).getByText('Passives 5')).toBeInTheDocument();
    expect(within(nps).getByText('Detractors 5')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Latest answers' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'More weekend slots',
      'Great hosts',
    ]);
    expect(within(screen.getByRole('article', { name: '5. Your city' })).getByText('No answers yet.')).toBeInTheDocument();
    expect(within(screen.getByRole('article', { name: '6. Pick one' })).getByText('No answers yet.')).toBeInTheDocument();
    expect(within(screen.getByRole('article', { name: '7. Too new' })).getByText('Not enough data')).toBeInTheDocument();
    expect(within(choice).queryByText('No answers yet.')).not.toBeInTheDocument();
  });

  it('says when nothing was completed and the survey has no questions', async () => {
    renderPage([answer(30, insights({ daily: [{ __typename: 'SurveyDailyCount', date: '2026-12-01', count: 0 }], questions: [] }))]);
    expect(await screen.findByTestId('insights-daily-empty')).toHaveTextContent('No completed responses in this period.');
    expect(screen.getByText('This survey has no questions yet.')).toBeInTheDocument();
  });

  it('reloads for the period picked', async () => {
    renderPage([answer(30, insights()), answer(7, insights({ views: 9 }))]);
    await screen.findByTestId('funnel-tiles');
    expect(screen.getByTestId('days-30')).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByTestId('days-7'));
    expect(await screen.findByText('9')).toBeInTheDocument();
    expect(screen.getByTestId('days-7')).toHaveAttribute('aria-pressed', 'true');

    // Pressing the chosen period again keeps it rather than clearing the choice.
    fireEvent.click(screen.getByTestId('days-7'));
    expect(screen.getByTestId('days-7')).toHaveAttribute('aria-pressed', 'true');
  });

  it('says insights failed to load and Retry loads them', async () => {
    renderPage([{ request: { query: EXTERNAL_SURVEY_INSIGHTS, variables: { id: 's1', days: 30 } }, error: new Error('offline') }, answer(30, insights())]);
    expect(await screen.findByText('Insights could not be loaded.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('funnel-tiles')).toBeInTheDocument();
  });
});
