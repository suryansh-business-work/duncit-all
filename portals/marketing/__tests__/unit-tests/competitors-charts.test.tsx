import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { ChartData } from 'chart.js';
import { renderWithProviders } from '../testkit';
import { makeBusinessRow, makeDashboard, makeItem, makeRanked, OWN_RANKED, UNRANKED } from '../mocks/competitors.mock';

vi.mock('@duncit/table', async () => (await import('../mocks/competitors.mock')).competitorTable());
// jsdom has no canvas: the chart hands back the data it was given for the test to read.
vi.mock('react-chartjs-2', () => {
  const Chart = ({ data, 'aria-label': ariaLabel }: { data: ChartData; 'aria-label': string }) => (
    <div role="img" aria-label={ariaLabel} data-labels={JSON.stringify(data.labels)} data-series={JSON.stringify(data.datasets.map((set) => [set.label, set.data]))} />
  );
  return { Line: Chart, Bar: Chart };
});
const dates = vi.hoisted(() => ({ formatDateTime: (date: Date | string) => `at ${new Date(date).toISOString().slice(0, 16)}` }));
vi.mock('@duncit/app-settings', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/app-settings')>()), useDateFormat: () => dates, formatDay: (day: string) => `day ${day}` }));

import BusinessScoresTable from '../../src/pages/competitors/dashboard/BusinessScoresTable';
import DashboardCharts from '../../src/pages/competitors/dashboard/DashboardCharts';
import RankingTable from '../../src/pages/competitors/dashboard/RankingTable';
import TopPostsTable from '../../src/pages/competitors/dashboard/TopPostsTable';
import { toRankedRow, type RankedRow } from '../../src/pages/competitors/RankedTable';
import { clientTableFetch } from '../../../../packages/table/src/clientFetch';

/** The dashboard's charts and tables: what is drawn, and what is never drawn as zero. */

const show = (page: ReactElement) => renderWithProviders(page);
const drawn = (name: string) => {
  const chart = screen.getByRole('img', { name });
  return { labels: JSON.parse(chart.getAttribute('data-labels') ?? '[]'), series: JSON.parse(chart.getAttribute('data-series') ?? '[]') };
};
const rows = async () => (await screen.findAllByTestId('table-row')).map((row) => within(row));
const column = async (field: string) => (await rows()).map((row) => row.getByTestId(`cell-${field}`).textContent);

describe('the charts', () => {
  it('draw both sides over time and by dimension, and leave out a dimension nobody was measured on', () => {
    show(<DashboardCharts dashboard={makeDashboard()} />);
    expect(drawn('Score over time')).toEqual({
      labels: ['day 2026-11-29', 'day 2026-11-30'],
      series: [
        ['Duncit', [null, 55.4]],
        ['Best competitor', [70, 72]],
        ['Competitor average', [47, 48]],
      ],
    });
    expect(drawn('Score by dimension')).toEqual({
      labels: ['Reach', 'Website'],
      series: [
        ['Duncit', [20, null]],
        ['Best competitor', [90, 35]],
        ['Competitor average', [50, 35]],
      ],
    });
    expect(drawn('Audience over time').series).toEqual([
      ['Duncit', [880, 900]],
      ['All competitors together', [40000, null]],
    ]);
    expect(drawn('Share of audience')).toEqual({ labels: ['Misfits', 'Duncit'], series: [['Followers', [12400, 900]]] });
    expect(drawn('Where competitors are read')).toEqual({ labels: ['Instagram', 'Google Maps'], series: [['Accounts and links', [4, 2]]] });
    expect(screen.queryByText('Nothing has been read yet.')).not.toBeInTheDocument();
  });

  it('say that nothing was read, instead of an empty frame', () => {
    const none = [null, null];
    show(
      <DashboardCharts
        dashboard={makeDashboard({
          score_trend: { days: ['2026-11-29', '2026-11-30'], own: none, best: none, average: none },
          audience_trend: { days: ['2026-11-29', '2026-11-30'], own: none, competitors: none },
          dimensions: [{ key: 'GROWTH', own: null, average: null, best: null, best_name: '' }],
          audience: [],
          source_kinds: [],
        })}
      />,
    );
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getAllByText('Nothing has been read yet.')).toHaveLength(5);
  });

  it('draw the scores when only one side has any, and the ten biggest audiences', () => {
    const audience = Array.from({ length: 12 }, (_unused, index) => ({ owner: 'COMPETITOR' as const, owner_id: `c${index}`, name: `Rival ${index}`, followers: 100 - index, share_pct: 5 }));
    show(<DashboardCharts dashboard={makeDashboard({ score_trend: { days: ['2026-11-30'], own: [null], best: [12], average: [12] }, audience })} />);
    expect(drawn('Score over time').series[1]).toEqual(['Best competitor', [12]]);
    expect(drawn('Share of audience').labels).toHaveLength(10);
    expect(drawn('Share of audience').labels.at(-1)).toBe('Rival 9');
  });

  it('each says how it is worked out', () => {
    show(<DashboardCharts dashboard={makeDashboard()} />);
    expect(screen.getAllByRole('button').map((button) => button.getAttribute('title') ?? button.getAttribute('aria-label'))).toHaveLength(5);
    expect(screen.getAllByRole('button')[0]).toHaveAccessibleDescription('The overall score of each day: yours, the best competitor’s and the average of all of them.');
  });
});

describe('your score in every business', () => {
  it('stands beside the competitors’, with a link to the comparison', async () => {
    show(<BusinessScoresTable rows={[makeBusinessRow(), makeBusinessRow({ id: 'b2', name: 'Store', competitors: 0, own_score: null, own_rank: null, ranked: 0, average_score: null, best_score: null, best_name: '', open_suggestions: 0 })]} />);
    expect(screen.getByRole('region', { name: 'Your score in every business' })).toBeInTheDocument();
    const [pods, store] = await rows();
    expect(pods.getByRole('link', { name: 'Pods' })).toHaveAttribute('href', '/competitors/analysis?business=b1');
    expect(pods.getByTestId('cell-own_score')).toHaveTextContent('55.4');
    expect(pods.getByTestId('cell-own_rank')).toHaveTextContent('2 of 5');
    expect(pods.getByTestId('cell-average_score')).toHaveTextContent('48');
    expect(pods.getByTestId('cell-best_score')).toHaveTextContent('72');
    expect(pods.getByTestId('cell-best_name')).toHaveTextContent('Misfits');
    expect(pods.getByTestId('cell-competitors')).toHaveTextContent('4');
    expect(pods.getByTestId('cell-open_suggestions')).toHaveTextContent('6');
    expect(within(store.getByTestId('cell-own_score')).getByText('Not measured')).toBeInTheDocument();
    expect(store.getByTestId('cell-own_rank')).toHaveTextContent('—');
  });

  it('is found by the business or by the best competitor', async () => {
    show(<BusinessScoresTable rows={[makeBusinessRow(), makeBusinessRow({ id: 'b2', name: 'Store', best_name: 'Playo' })]} />);
    expect(await rows()).toHaveLength(2);
    fireEvent.change(screen.getByLabelText('table-search'), { target: { value: 'playo' } });
    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(1));
    expect(screen.getByRole('link', { name: 'Store' })).toBeInTheDocument();
  });

  it('sorts by a score, and says when there is no business', async () => {
    const { unmount } = show(<BusinessScoresTable rows={[makeBusinessRow({ own_score: 80 }), makeBusinessRow({ id: 'b2', name: 'Store', own_score: 9.5 })]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sort by Your score' }));
    await waitFor(async () => expect(await column('name')).toEqual(['StoreStore', 'PodsPods']));
    unmount();
    show(<BusinessScoresTable rows={[]} />);
    expect(await screen.findByTestId('table-empty')).toHaveTextContent('No business yet');
  });
});

describe('the ranking', () => {
  const ranking = [UNRANKED, OWN_RANKED, makeRanked(), makeRanked({ owner_id: 'c2', name: 'Playo', rank: 3, overall: 30, metrics: { followers: 99, followers_change_pct: 0, engagement_rate_pct: 1, posts_per_week: 1 } })];

  it('shows Duncit and its competitors with the figures behind each score', async () => {
    show(<RankingTable rows={[makeRanked(), OWN_RANKED, UNRANKED]} />);
    expect(screen.getByRole('region', { name: 'Ranking' })).toBeInTheDocument();
    await rows();
    const row = (name: string) => within(screen.getAllByTestId('table-row').find((one) => within(one).queryAllByText(name).length > 0) as HTMLElement);
    const misfits = row('Misfits');
    expect(misfits.getByRole('link', { name: 'Misfits' })).toHaveAttribute('href', '/competitors/all/c1');
    expect(misfits.getByTestId('cell-overall')).toHaveTextContent('72');
    expect(misfits.getByTestId('cell-coverage_pct')).toHaveTextContent('85.5%');
    expect(misfits.getByTestId('cell-position')).toHaveTextContent('1');
    expect(misfits.getByTestId('cell-metrics.followers')).toHaveTextContent('12,400');
    expect(misfits.getByTestId('cell-metrics.followers_change_pct')).toHaveTextContent('+2.4%');
    expect(misfits.getByTestId('cell-metrics.engagement_rate_pct')).toHaveTextContent('3.3%');
    expect(misfits.getByTestId('cell-metrics.posts_per_week')).toHaveTextContent('5');
    const own = row('Duncit (Pods)');
    expect(own.queryByRole('link')).not.toBeInTheDocument();
    expect(own.getByTestId('cell-metrics.followers_change_pct')).toHaveTextContent('-1%');
    const unmeasured = row('Newcomer');
    expect(within(unmeasured.getByTestId('cell-overall')).getByText('Not measured')).toBeInTheDocument();
    for (const field of ['position', 'metrics.followers', 'metrics.followers_change_pct', 'metrics.engagement_rate_pct', 'metrics.posts_per_week']) {
      expect(unmeasured.getByTestId(`cell-${field}`)).toHaveTextContent('—');
    }
  });

  it('tints our own row, and only ours', async () => {
    show(<RankingTable rows={ranking} />);
    await waitFor(() => expect(screen.getByRole('region', { name: 'Ranking' })).toHaveAttribute('data-tinted', 'OWN:b1'));
  });

  it('starts by rank, and one with no score is last', async () => {
    show(<RankingTable rows={ranking} />);
    const names = (await rows()).map((row) => row.getByTestId('cell-name').textContent);
    expect(names.map((name) => ['Misfits', 'Duncit', 'Playo', 'Newcomer'].find((one) => name?.includes(one)))).toEqual(['Misfits', 'Duncit', 'Playo', 'Newcomer']);
  });

  it.each(['Followers', 'Growth in 30 days', 'Engagement rate (%)', 'Posts a week'])('sorts by %s', async (header) => {
    show(<RankingTable rows={ranking} />);
    await rows();
    fireEvent.click(screen.getByRole('button', { name: `Sort by ${header}` }));
    const expected: Record<string, string[]> = {
      Followers: ['Newcomer', 'Playo', 'Duncit', 'Misfits'],
      'Growth in 30 days': ['Newcomer', 'Duncit', 'Playo', 'Misfits'],
      'Engagement rate (%)': ['Newcomer', 'Playo', 'Misfits', 'Duncit'],
      'Posts a week': ['Newcomer', 'Playo', 'Duncit', 'Misfits'],
    };
    await waitFor(async () => {
      const names = (await rows()).map((row) => row.getByTestId('cell-name').textContent);
      expect(names.map((name) => ['Misfits', 'Duncit', 'Playo', 'Newcomer'].find((one) => name?.includes(one)))).toEqual(expected[header]);
    });
  });

  it.each(['Duncit', 'playo'])('is searched by the name it shows: %s', async (term) => {
    show(<RankingTable rows={ranking} />);
    expect(await rows()).toHaveLength(4);
    fireEvent.change(screen.getByLabelText('table-search'), { target: { value: term } });
    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(1));
  });

  it('says when nothing was read', async () => {
    show(<RankingTable rows={[]} />);
    expect(await screen.findByTestId('table-empty')).toHaveTextContent('Nothing has been read yet.');
  });
});

describe('a subject as the grid sorts it', () => {
  it('carries its place, last when it has no rank, and its score by dimension', () => {
    expect(toRankedRow(makeRanked(), 3)).toMatchObject({ name: 'Misfits', position: 1, by: { REACH: 90, WEB: 35, GROWTH: null } });
    expect(toRankedRow(UNRANKED, 3)).toMatchObject({ rank: null, position: 4, by: {} });
  });

  it('sorts an unmeasured subject last by place, as the table does', async () => {
    const subjects = [UNRANKED, OWN_RANKED, makeRanked()].map((subject) => toRankedRow(subject, 3));
    const fetchRows = clientTableFetch<RankedRow>(subjects, ({ name }) => name, [{ field: 'position', headerName: 'Rank', type: 'number' }]);
    const page = await fetchRows({ search: '', page: 1, pageSize: 25, sortBy: 'position', sortDir: 'asc', filters: [] });
    expect(page.rows.map(({ owner_id }) => owner_id)).toEqual(['c1', 'b1', 'c9']);
  });
});

describe('their best posts', () => {
  it('say whose each is, what it drew and when, and open it', async () => {
    show(<TopPostsTable rows={[makeItem()]} />);
    const [post] = await rows();
    expect(post.getByTestId('cell-owner_name')).toHaveTextContent('Misfits');
    expect(post.getByRole('link', { name: 'Sunday football recap' })).toHaveAttribute('href', 'https://www.instagram.com/p/abc/');
    expect(post.getByTestId('cell-source_kind')).toHaveTextContent('Instagram');
    expect(post.getByTestId('cell-likes')).toHaveTextContent('1,200');
    expect(post.getByTestId('cell-comments')).toHaveTextContent('40');
    expect(post.getByTestId('cell-views')).toHaveTextContent('—');
    expect(post.getByTestId('cell-published_at')).toHaveTextContent('at 2026-11-28T06:00');
  });

  it('are named by their title first, and by "Untitled" when they have no words', async () => {
    show(<TopPostsTable rows={[makeItem({ title: 'Football finals', text: 'Long text' }), makeItem({ id: 'i2', text: '', url: 'not an address', published_at: null })]} />);
    const [titled, untitled] = await rows();
    expect(titled.getByRole('link', { name: 'Football finals' })).toBeInTheDocument();
    expect(untitled.getByText('Untitled')).toBeInTheDocument();
    expect(untitled.queryByRole('link')).not.toBeInTheDocument();
    expect(untitled.getByTestId('cell-published_at')).toHaveTextContent('—');
  });

  it('are found by competitor, title or words, and say when there are none', async () => {
    const { unmount } = show(<TopPostsTable rows={[makeItem(), makeItem({ id: 'i2', owner_name: 'Playo', text: 'Badminton night' })]} />);
    expect(await rows()).toHaveLength(2);
    fireEvent.change(screen.getByLabelText('table-search'), { target: { value: 'badminton' } });
    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(1));
    expect(screen.getByTestId('cell-owner_name')).toHaveTextContent('Playo');
    unmount();
    show(<TopPostsTable rows={[]} />);
    expect(await screen.findByTestId('table-empty')).toHaveTextContent('Nothing has been read yet.');
  });
});
