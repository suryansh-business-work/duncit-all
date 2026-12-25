import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderHook } from '@testing-library/react';
import LearningDashboardPage from '../../../src/pages/dashboard/LearningDashboardPage';
import { playlistsByConsole } from '../../../src/pages/dashboard/playlistOrder';
import { hasRanking } from '../../../src/pages/compare/useColleagues';
import { useScrollToCurrent } from '../../../src/pages/watch/useScrollToCurrent';
import type { LearningColleaguePage, LearningPlaylistProgress } from '../../../src/lib/types';
import { colleaguesAnswer, dashboardAnswer, playlistsAnswer, playlistSummary } from '../helpers/fixtures';
import { renderScreen, sentNamed, type ScriptedAnswer, type SentOperation } from '../helpers/render';

vi.mock('react-chartjs-2', () => ({ Bar: (props: { 'aria-label'?: string }) => <canvas role="img" aria-label={props['aria-label']} /> }));

const progress = (playlist: string, done: number, total = 4, portal = 'crm'): LearningPlaylistProgress => ({
  portal,
  playlist,
  slug: playlist.toLowerCase(),
  videos_total: total,
  videos_completed: done,
  seconds_total: 100,
});
const sent = (playlist: LearningPlaylistProgress) => ({ __typename: 'LearningPlaylistProgress', ...playlist });
const SIX = [progress('Done', 4), progress('Fresh', 0), progress('Quarter', 1), progress('Half', 2), progress('Later', 0), progress('Last', 0)];

const mount = (dashboard: ScriptedAnswer, log: SentOperation[] = [], lists: ScriptedAnswer = playlistsAnswer(playlistSummary('Half', { slug: 'half', lead_id: 'h9' }))) =>
  renderScreen(<LearningDashboardPage />, { MyLearningDashboard: dashboard, LearningColleagues: colleaguesAnswer(), StaffLearningPlaylists: lists }, '/', log);

describe('playlistsByConsole', () => {
  it('puts the ones under way first (furthest first), then untouched, then finished, and keeps five', () => {
    const [group] = playlistsByConsole(SIX);

    expect(group.top.map((entry) => entry.playlist)).toEqual(['Half', 'Quarter', 'Fresh', 'Later', 'Last']);
    expect(group.total).toBe(6);
  });

  it('keeps each console apart and does not call an empty playlist finished', () => {
    const groups = playlistsByConsole([progress('A', 0, 0), progress('B', 0, 3, 'finance')]);

    expect(groups.map((group) => [group.portal, group.top.length])).toEqual([['crm', 1], ['finance', 1]]);
  });
});

describe('Dashboard: progress by playlist', () => {
  it('shows five per console in a labelled area that scrolls on its own, with a way to the rest', async () => {
    mount(dashboardAnswer({ playlists: SIX.map(sent) }));

    const region = await screen.findByTestId('playlist-progress-scroll');
    expect(region.getAttribute('role')).toBe('region');
    expect(region.getAttribute('aria-label')).toBeTruthy();
    expect(getComputedStyle(region).overflowY).toBe('auto');
    expect(getComputedStyle(region).maxHeight).toBe('480px');
    expect(within(region).getAllByRole('progressbar')).toHaveLength(5);
    expect(within(region).queryByRole('link', { name: 'Done' })).toBeNull();
    expect(within(region).getByRole('link', { name: /See all .* playlists/ }).getAttribute('href')).toBe('/p/crm');
  });

  it("shares a playlist's short link, or its name's address while the id is unknown", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    mount(dashboardAnswer({ playlists: [progress('Half', 2), progress('Quarter', 1)].map(sent) }));
    const region = await screen.findByTestId('playlist-progress-scroll');
    const [half, quarter] = within(region).getAllByRole('listitem').filter((item) => within(item).queryByRole('button', { name: 'Copy link' }));

    await waitFor(() => {
      fireEvent.click(within(half).getByRole('button', { name: 'Copy link' }));
      expect(writeText).toHaveBeenLastCalledWith(`${globalThis.location.origin}/l/h9`);
    });
    fireEvent.click(within(quarter).getByRole('button', { name: 'Copy link' }));
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith(`${globalThis.location.origin}/p/crm/list/quarter`));
    expect(within(region).queryByRole('link', { name: /See all/ })).toBeNull();
  });

  it('asks for the dashboard in the chosen language, and again when it is changed', async () => {
    const log: SentOperation[] = [];
    mount(dashboardAnswer(), log);
    await screen.findByTestId('playlist-progress-scroll');
    expect(sentNamed(log, 'MyLearningDashboard')[0]?.variables).toMatchObject({ language: 'en' });

    fireEvent.click(screen.getByRole('button', { name: 'Hindi' }));

    await waitFor(() => expect(sentNamed(log, 'MyLearningDashboard').at(-1)?.variables).toMatchObject({ language: 'hi' }));
  });

  it('calls an unknown size unknown, never 0 GB, on the tile and on each console', async () => {
    const base = dashboardAnswer().myLearningDashboard;
    mount(dashboardAnswer({ bytes_total: 0, portals: base.portals.map((entry) => ({ ...entry, bytes_total: 0 })) }));

    expect(within(await screen.findByTestId('hero-volume')).getByText(/Size not known/)).toBeTruthy();
    expect(screen.queryByText(/0 GB/)).toBeNull();
    expect(screen.getAllByText(/Size not known/).length).toBeGreaterThan(1);
  });
});

describe('hasRanking', () => {
  const page = (average: number, percents: number[]) => ({ average_percent_complete: average, rows: percents.map((percent_complete) => ({ percent_complete })) }) as LearningColleaguePage;

  it('is off only while everyone is at nothing', () => {
    expect(hasRanking(page(0, [0, 0]))).toBe(false);
    expect(hasRanking(page(0, [0, 3]))).toBe(true);
    expect(hasRanking(page(12, []))).toBe(true);
  });
});

describe('useScrollToCurrent', () => {
  it('does nothing without a list, or with no video open in it', () => {
    const view = renderHook(({ id }) => useScrollToCurrent(id), { initialProps: { id: 'a' } });
    const list = document.createElement('ul');
    list.scrollTop = 25;
    view.result.current.current = list;

    view.rerender({ id: 'b' });

    expect(list.scrollTop).toBe(25);
  });
});
