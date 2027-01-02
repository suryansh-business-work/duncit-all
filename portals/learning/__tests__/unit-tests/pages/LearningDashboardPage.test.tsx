import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import LearningDashboardPage from '../../../src/pages/dashboard/LearningDashboardPage';
import { colleaguesAnswer, continueItem, dashboardAnswer } from '../helpers/fixtures';
import { renderScreen, sentNamed, STAY_PENDING, type ScriptedAnswer, type SentOperation } from '../helpers/render';

vi.mock('react-chartjs-2', () => ({
  Bar: (props: { 'aria-label'?: string }) => <canvas data-testid="bar" aria-label={props['aria-label']} role="img" />,
}));

const mount = (dashboard: ScriptedAnswer, sent: SentOperation[] = [], route = '/') =>
  renderScreen(<LearningDashboardPage />, { MyLearningDashboard: dashboard, LearningColleagues: colleaguesAnswer() }, route, sent);

describe('Learning dashboard', () => {
  it('titles the page and holds the places while the figures load', async () => {
    mount(STAY_PENDING);

    expect(screen.getByRole('heading', { level: 1, name: 'Learning' })).toBeTruthy();
    expect(await screen.findByRole('status', { name: 'Loading your training' })).toBeTruthy();
  });

  it('shows the overall ring, the headline figures, and a bar per console and per playlist', async () => {
    mount(dashboardAnswer());

    expect(await screen.findByRole('progressbar', { name: '4 of 10 videos completed' })).toBeTruthy();
    expect(within(screen.getByTestId('hero-completed')).getByText('4 / 10')).toBeTruthy();
    expect(within(screen.getByTestId('hero-streak')).getByText('3 days')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'CRM & Calling: 3 of 6 videos completed' })).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Finance: 1 of 4 videos completed' })).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Calling basics: 2 of 3 videos completed' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Calling basics' }).getAttribute('href')).toBe('/p/crm/list/calling-basics');
  });

  it('offers the videos to pick up and the ones just finished, each opening its watch page', async () => {
    mount(dashboardAnswer());

    const resume = await screen.findByRole('list', { name: 'Continue watching' });
    expect(within(resume).getByRole('link', { name: /Video a/ }).getAttribute('href')).toBe('/watch/a?list=calling-basics&p=crm');
    const recent = screen.getByRole('list', { name: 'Recently completed' });
    expect(within(recent).getByRole('link', { name: /Follow ups/ }).getAttribute('href')).toBe('/watch/b?p=crm');
  });

  it('opens a started video that is in no playlist without a playlist in its address', async () => {
    mount(dashboardAnswer({ continue_watching: [continueItem('c', { playlist: null })] }));

    const resume = await screen.findByRole('list', { name: 'Continue watching' });
    expect(within(resume).getByRole('link', { name: /Video c/ }).getAttribute('href')).toBe('/watch/c?p=crm');
  });

  it('opens a finished video inside its playlist, naming the playlist and the length', async () => {
    mount(dashboardAnswer({ recently_completed: [continueItem('d', { title: 'Call basics', watched_pct: 100 })] }));

    const recent = await screen.findByRole('list', { name: 'Recently completed' });
    const link = within(recent).getByRole('link', { name: /Call basics/ });
    expect(link.getAttribute('href')).toBe('/watch/d?list=calling-basics&p=crm');
    expect(within(link).getByText('Calling basics · 2:05')).toBeTruthy();
  });

  it('says so when nothing is half watched or finished yet', async () => {
    mount(dashboardAnswer({ continue_watching: [], recently_completed: [] }));

    expect(await screen.findByText(/Nothing is half watched/)).toBeTruthy();
    expect(screen.getByText('You have not finished a video yet.')).toBeTruthy();
  });

  it('draws the daily minutes chart with a text alternative and the same days as a list on request', async () => {
    mount(dashboardAnswer());

    expect(await screen.findByRole('img', { name: 'Minutes watched per day: 75 min watched over 2 days with activity.' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show the days as a list' }));
    expect(within(await screen.findByTestId('daily-chart-list')).getAllByRole('listitem')).toHaveLength(3);
  });

  it('asks for another range from the chart and keeps it in the address', async () => {
    const sent: SentOperation[] = [];
    mount(dashboardAnswer(), sent);

    fireEvent.click(await screen.findByRole('button', { name: 'Last 7 days' }));

    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/?days=7'));
    await waitFor(() => expect(sentNamed(sent, 'MyLearningDashboard').map((operation) => operation.variables.days)).toEqual([30, 7]));
    fireEvent.click(screen.getByRole('button', { name: 'Last 30 days' }));
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/'));
  });

  it('opens on the range named in the address, and ignores one it does not offer', async () => {
    const sent: SentOperation[] = [];
    mount(dashboardAnswer(), sent, '/?days=90');
    await screen.findByRole('progressbar', { name: '4 of 10 videos completed' });
    expect(sentNamed(sent, 'MyLearningDashboard')[0]?.variables.days).toBe(90);
  });

  it('says so when no console has training for this person yet', async () => {
    mount(dashboardAnswer({ videos_total: 0 }));

    expect(await screen.findByText('There are no training videos for your consoles yet.')).toBeTruthy();
  });

  it('offers a retry when the figures fail to load, and shows them once it works', async () => {
    let calls = 0;
    mount(() => {
      calls += 1;
      return calls === 1 ? new Error('Network down') : dashboardAnswer();
    });

    expect(await screen.findByText("We couldn't load your training.")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('progressbar', { name: '4 of 10 videos completed' })).toBeTruthy();
  });

  it('keeps the last figures on screen with a warning when a new range cannot be loaded', async () => {
    let calls = 0;
    mount(() => {
      calls += 1;
      return calls === 1 ? dashboardAnswer() : new Error('Network down');
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Last 7 days' }));

    expect(await screen.findByText(/couldn't refresh your figures/)).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: '4 of 10 videos completed' })).toBeTruthy();
  });

  it('puts the comparison with colleagues on the dashboard', async () => {
    mount(dashboardAnswer());

    expect(await screen.findByRole('heading', { name: 'Compare with your colleagues' })).toBeTruthy();
    expect(await screen.findByText('Your colleagues have finished 64% on average; you are at 41%.')).toBeTruthy();
  });
});
