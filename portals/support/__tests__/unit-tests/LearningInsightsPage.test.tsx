import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import TutorialInsightsPage from '../../src/pages/tutorials/insights/TutorialInsightsPage';
import { rangeOf } from '../../src/pages/tutorials/insights/useInsightFilters';
import { isDailyMetric } from '../../src/pages/tutorials/insights/metrics';
import { renderWithProviders } from '../testkit';
import { insightsErrorMock, insightsMock, makeInsights, optionsMock } from '../mocks/learnings.mock';

const renderPage = (asked: Record<string, unknown>[] = [], entry = '/learnings/insights') =>
  renderWithProviders(<TutorialInsightsPage />, { mocks: [insightsMock(asked), optionsMock()], initialEntries: [entry] });

describe('TutorialInsightsPage', () => {
  it('shows how many watched, shared, saved, downloaded and found it helpful', async () => {
    renderPage();
    const kpis = await screen.findByTestId('tutorial-insights-kpis');
    const text = kpis.textContent ?? '';
    expect(text).toContain('Plays40');
    expect(text).toContain('Views30');
    expect(text).toContain('24 played to the end');
    expect(text).toContain('Members who watched18');
    expect(text).toContain('Shares5');
    expect(text).toContain('11 clicks on shared links');
    expect(text).toContain('Saves6');
    expect(text).toContain('Downloads4');
    expect(text).toContain('80%');
    expect(text).toContain('8 yes, 2 no');
    expect(screen.getByText('Joining pods')).toBeInTheDocument();
    // A language reads as its name, never as the stored code.
    expect(screen.getByText('Hindi')).toBeInTheDocument();
  });

  it('draws the figure that is picked, and names it for a screen reader', async () => {
    renderPage();
    const chart = await screen.findByTestId('tutorial-insights-chart');
    expect(chart).toHaveAccessibleName(/^Views, 30 in total/);
    fireEvent.change(screen.getByTestId('tutorial-insights-metric'), { target: { value: 'shares' } });
    await waitFor(() => expect(screen.getByTestId('tutorial-insights-chart')).toHaveAccessibleName(/^Shares, 5 in total/));
    fireEvent.change(screen.getByTestId('tutorial-insights-metric'), { target: { value: 'downloads' } });
    expect(await screen.findByText('Nothing in these days yet.')).toBeInTheDocument();
  });

  it('asks for the days and the learning in the address', async () => {
    const asked: Record<string, unknown>[] = [];
    renderPage(asked, '/learnings/insights?days=7&learning=t1');
    await screen.findByTestId('tutorial-insights-kpis');
    const today = rangeOf(7, new Date());
    expect(asked.at(-1)).toMatchObject({ ...today, tutorial_id: 't1' });
  });

  it('changes both from the filters, and reads an unknown range as the default', async () => {
    const asked: Record<string, unknown>[] = [];
    renderPage(asked, '/learnings/insights?days=3');
    await screen.findByTestId('tutorial-insights-kpis');
    expect(asked.at(-1)).toMatchObject({ ...rangeOf(28, new Date()), tutorial_id: null });
    fireEvent.change(screen.getByTestId('tutorial-insights-days'), { target: { value: '90' } });
    await waitFor(() => expect(asked.at(-1)).toMatchObject(rangeOf(90, new Date())));
    fireEvent.change(await screen.findByTestId('tutorial-insights-learning'), { target: { value: 't1' } });
    await waitFor(() => expect(asked.at(-1)).toMatchObject({ tutorial_id: 't1' }));
    fireEvent.change(screen.getByTestId('tutorial-insights-learning'), { target: { value: 'ALL' } });
    await waitFor(() => expect(asked.at(-1)).toMatchObject({ tutorial_id: null }));
  });

  it('lists each learning with its own figures', async () => {
    renderPage();
    const section = (await screen.findByText('By learning')).closest('.MuiCard-root') as HTMLElement;
    expect(await within(section).findByText('Join a pod')).toBeInTheDocument();
  });

  it('says when nothing happened and when it could not be read', async () => {
    renderWithProviders(<TutorialInsightsPage />, {
      mocks: [insightsMock([], makeInsights({ by_topic: [], by_language: [], top_tutorials: [], daily: [] })), optionsMock()],
    });
    expect((await screen.findAllByText('Nothing in these days yet.')).length).toBeGreaterThan(1);
  });

  it('names English as English, not by its code', async () => {
    const english = [{ __typename: 'TutorialInsightGroup' as const, key: 'en', label: 'en', views: 7, plays: 9 }];
    renderWithProviders(<TutorialInsightsPage />, {
      mocks: [insightsMock([], makeInsights({ by_language: english })), optionsMock()],
    });
    const section = (await screen.findByText('By language')).closest('.MuiCard-root') as HTMLElement;
    expect(within(section).getByText('English')).toBeInTheDocument();
    expect(within(section).queryByText('Hindi')).toBeNull();
  });

  it('shows the error in words', async () => {
    renderWithProviders(<TutorialInsightsPage />, { mocks: [insightsErrorMock(), optionsMock()] });
    expect(await screen.findByText("Couldn't load the insights.")).toBeInTheDocument();
  });
});

describe('the window and the figures', () => {
  it('counts both ends of the range', () => {
    expect(rangeOf(7, new Date(2026, 11, 1))).toEqual({ from: '2026-11-25', to: '2026-12-01' });
  });

  it('knows its own figures', () => {
    expect(isDailyMetric('views')).toBe(true);
    expect(isDailyMetric('nonsense')).toBe(false);
    expect(isDailyMetric(null)).toBe(false);
  });
});
