/**
 * The figures of the dashboard and the reports. A video in two languages is one
 * video: finishing either recording finishes it.
 */
import { groupVideos, type CatalogRow } from '../../learningCatalog';
import {
  dailyPoints,
  hoursOf,
  mean,
  median,
  pct,
  playlistProgress,
  portalProgress,
  round2,
  studyDays,
  videoStatus,
  type DayTotals,
  type ProgressMap,
} from '../../learningFigures';

const row = (id: string, over: Partial<CatalogRow> = {}): CatalogRow => ({
  id,
  key: id,
  portal: 'crm',
  playlist: 'Basics',
  title: id,
  language: 'en',
  thumbnail_url: '',
  duration_sec: 100,
  size_bytes: 1000,
  view_count: 0,
  like_count: 0,
  comment_count: 0,
  ...over,
});

const progress = (entries: [string, { completed?: boolean; watched_sec?: number }][]): ProgressMap =>
  new Map(entries.map(([id, item]) => [id, { completed: item.completed ?? false, watched_sec: item.watched_sec ?? 0 }]));

describe('videoStatus', () => {
  const [pair] = groupVideos([row('en', { key: 'CRM-1' }), row('hi', { key: 'CRM-1', language: 'hi' })]);

  it('is untouched when nothing was played', () => {
    expect(videoStatus(pair, progress([]))).toEqual({ completed: false, started: false, covered_sec: 0 });
  });

  it('is started and covers what was played, at most the length of the video', () => {
    expect(videoStatus(pair, progress([['en', { watched_sec: 40 }]]))).toEqual({ completed: false, started: true, covered_sec: 40 });
    expect(videoStatus(pair, progress([['en', { watched_sec: 140 }]])).covered_sec).toBe(100);
  });

  it('counts the video completed when either language is', () => {
    expect(videoStatus(pair, progress([['hi', { completed: true, watched_sec: 95 }]])).completed).toBe(true);
    expect(videoStatus(pair, progress([['en', { watched_sec: 30 }], ['hi', { watched_sec: 55 }]])).covered_sec).toBe(55);
  });

  it('covers what was played when the length is not known', () => {
    const [unknown] = groupVideos([row('a', { duration_sec: 0 })]);
    expect(videoStatus(unknown, progress([['a', { watched_sec: 70 }]])).covered_sec).toBe(70);
  });
});

describe('portalProgress', () => {
  const videos = groupVideos([
    row('a', { duration_sec: 100, size_bytes: 10 }),
    row('b', { duration_sec: 200, size_bytes: 20 }),
    row('c', { portal: 'finance', playlist: '', duration_sec: 60, size_bytes: 5 }),
  ]);
  const labels = new Map([['crm', 'CRM']]);

  it('totals each portal, in the order given, with what is done', () => {
    const rows = portalProgress(['crm', 'finance', 'support'], videos, progress([['a', { completed: true, watched_sec: 95 }], ['b', { watched_sec: 50 }]]), (key) => labels.get(key));
    expect(rows).toEqual([
      { portal: 'crm', label: 'CRM', videos_total: 2, videos_completed: 1, seconds_total: 300, seconds_watched: 145, bytes_total: 30 },
      { portal: 'finance', label: null, videos_total: 1, videos_completed: 0, seconds_total: 60, seconds_watched: 0, bytes_total: 5 },
      { portal: 'support', label: null, videos_total: 0, videos_completed: 0, seconds_total: 0, seconds_watched: 0, bytes_total: 0 },
    ]);
  });
});

describe('playlistProgress', () => {
  it('groups the videos of a playlist, leaves out those with none and keeps the order they appear in', () => {
    const videos = groupVideos([
      row('a', { playlist: 'Basics' }),
      row('b', { playlist: '' }),
      row('c', { playlist: 'Advanced: scoring' }),
      row('d', { playlist: 'Basics', duration_sec: 50 }),
      row('e', { portal: 'finance', playlist: 'Basics' }),
    ]);
    const rows = playlistProgress(videos, progress([['d', { completed: true }]]));
    expect(rows).toEqual([
      { portal: 'crm', playlist: 'Basics', slug: 'basics', videos_total: 2, videos_completed: 1, seconds_total: 150 },
      { portal: 'crm', playlist: 'Advanced: scoring', slug: 'advanced-scoring', videos_total: 1, videos_completed: 0, seconds_total: 100 },
      { portal: 'finance', playlist: 'Basics', slug: 'basics', videos_total: 1, videos_completed: 0, seconds_total: 100 },
    ]);
  });
});

describe('dailyPoints and studyDays', () => {
  const totals = new Map<string, DayTotals>([
    ['2026-12-22', { played_sec: 90, fast_sec: 30, completions: 1 }],
    ['2026-12-23', { played_sec: 59, fast_sec: 0, completions: 0 }],
  ]);

  it('gives one point per day, oldest first, zero for a day with nothing', () => {
    expect(dailyPoints(['2026-12-21', '2026-12-22', '2026-12-23'], totals)).toEqual([
      { date: '2026-12-21', minutes: 0, videos_completed: 0, fast_minutes: 0 },
      { date: '2026-12-22', minutes: 1.5, videos_completed: 1, fast_minutes: 0.5 },
      { date: '2026-12-23', minutes: 1, videos_completed: 0, fast_minutes: 0 },
    ]);
  });

  it('counts a day as a study day from a minute of video', () => {
    expect(studyDays(totals)).toEqual(['2026-12-22']);
    expect(studyDays(new Map([['2026-12-24', { played_sec: 60, fast_sec: 0, completions: 0 }]]))).toEqual(['2026-12-24']);
  });
});

describe('number helpers', () => {
  it('pct gives a share with one decimal, never above 100, and 0 for no whole', () => {
    expect(pct(1, 3)).toBe(33.3);
    expect(pct(5, 5)).toBe(100);
    expect(pct(7, 5)).toBe(100);
    expect(pct(3, 0)).toBe(0);
  });

  it('hoursOf and round2 round to the figure shown', () => {
    expect(hoursOf(5400)).toBe(1.5);
    expect(hoursOf(0)).toBe(0);
    expect(round2(1.23456)).toBe(1.23);
  });

  it('median is the middle, or the mean of the two in the middle', () => {
    expect(median([])).toBe(0);
    expect(median([40, 10, 90])).toBe(40);
    expect(median([10, 20, 30, 41])).toBe(25);
  });

  it('mean is the average with one decimal', () => {
    expect(mean([])).toBe(0);
    expect(mean([10, 20, 25])).toBe(18.3);
  });
});
