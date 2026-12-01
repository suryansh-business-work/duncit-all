import { competitorAnalyses, competitorComparison, competitorDashboard, competitorDetail } from '../../competitor.dashboard';
import { CompetitorAnalysisModel, CompetitorCandidateModel, CompetitorScoreModel, CompetitorSuggestionModel } from '../../competitor.results.model';
import { dayOf } from '../../competitor.scoring';
import { DIMENSIONS } from '../../competitor.types';
import { business, competitor, daysBefore, gone, indexesReady, item, NOW, readSourceDoc, reload, snapshot, source } from '../fixtures';

/** What the Dashboard, Competitors vs Duncit and one competitor's page draw, from real rows. */

const weights = (over: Record<string, number>) => Object.fromEntries(DIMENSIONS.map((key) => [key, over[key] ?? 0]));
const day = (days: number) => dayOf(daysBefore(days));
const score = (business_id: unknown, owner: 'OWN' | 'COMPETITOR', owner_id: unknown, on: string, overall: number | null) =>
  CompetitorScoreModel.create({ business_id: String(business_id), owner, owner_id: String(owner_id), day: on, overall });
const analysis = (business_id: unknown, headline: string, days: number) =>
  CompetitorAnalysisModel.collection.insertOne({ business_id: String(business_id), headline, points: [], created_at: daysBefore(days) } as never);

/** Two businesses with everything the dashboard counts. */
async function stage() {
  const pods = await business({ name: 'Pods', weights: weights({ REACH: 100 }) });
  const store = await business({ name: 'Store', weights: weights({ WEB: 100 }) });
  const off = await business({ name: 'Off', is_active: false });
  const misfits = await competitor([pods], { name: 'Misfits' });
  const meetup = await competitor([pods, store], { name: 'Meetup' });
  await readSourceDoc('OWN', pods._id, { followers: 1000 });
  const reach = await readSourceDoc('COMPETITOR', misfits._id, { followers: 99_000 });
  await readSourceDoc('COMPETITOR', meetup._id, { followers: 0, web_score: 80 }, { kind: 'WEBSITE', key: 'WEBSITE:meetup.in' });
  return { pods, store, off, misfits, meetup, reach };
}

beforeAll(indexesReady, 60_000);

describe('the dashboard', () => {
  it('is empty, and breaks nothing, before there is a business', async () => {
    const board = await competitorDashboard(null, null, NOW);
    expect(board).toMatchObject({
      business: null,
      businesses: [],
      totals: { competitors: 0, sources: 0, failing_sources: 0, new_items: 0, candidates: 0, open_suggestions: 0 },
      ranking: [],
      audience: [],
      source_kinds: [],
      top_items: [],
      latest_analysis: null,
    });
    expect(board.dimensions).toHaveLength(8);
    expect(board.score_trend.days).toHaveLength(30);
    expect(board.score_trend.own.every((value) => value === null)).toBe(true);
  });

  it('is the business asked for, else the first active one', async () => {
    const { pods, store, off } = await stage();
    expect((await competitorDashboard(String(store._id), null, NOW)).business?.name).toBe('Store');
    for (const asked of [null, undefined, gone(), String(off._id)]) expect((await competitorDashboard(asked, null, NOW)).business?.id).toBe(String(pods._id));
  });

  it('ranks everyone, and says where each business stands', async () => {
    const { pods, misfits, meetup } = await stage();
    await CompetitorSuggestionModel.create({ business_id: String(pods._id), title: 'Open', key: 'a', status: 'PLANNED' });
    await CompetitorSuggestionModel.create({ business_id: String(pods._id), title: 'Done', key: 'b', status: 'DONE' });
    const board = await competitorDashboard(String(pods._id), 30, NOW);
    expect(board.ranking.map(({ name, overall, rank }) => [name, overall, rank])).toEqual([
      ['Pods', 60, 2],
      ['Meetup', 0, 3],
      ['Misfits', 100, 1],
    ]);
    expect(board.ranking[0]?.metrics).toMatchObject({ followers: 1000, members: null });
    expect(board.businesses).toEqual([
      { id: String(pods._id), name: 'Pods', competitors: 2, own_score: 60, own_rank: 2, ranked: 3, average_score: 50, best_score: 100, best_name: 'Misfits', open_suggestions: 1 },
      expect.objectContaining({ name: 'Store', competitors: 1, own_score: null, own_rank: null, ranked: 1, best_score: 80, best_name: 'Meetup', open_suggestions: 0 }),
    ]);
    expect(board.dimensions.find(({ key }) => key === 'REACH')).toEqual({ key: 'REACH', own: 60, average: 50, best: 100, best_name: 'Misfits' });
    expect(board.audience).toEqual([
      { owner: 'COMPETITOR', owner_id: String(misfits._id), name: 'Misfits', followers: 99_000, share_pct: 99 },
      { owner: 'OWN', owner_id: String(pods._id), name: 'Pods', followers: 1000, share_pct: 1 },
      { owner: 'COMPETITOR', owner_id: String(meetup._id), name: 'Meetup', followers: 0, share_pct: 0 },
    ]);
  });

  it('shares nothing when nobody has followers, and has no best without competitors', async () => {
    const pods = await business();
    await readSourceDoc('OWN', pods._id, { followers: 0 });
    const board = await competitorDashboard(null, null, NOW);
    expect(board.audience).toEqual([expect.objectContaining({ followers: 0, share_pct: 0 })]);
    expect(board.businesses[0]).toMatchObject({ best_score: null, best_name: '', average_score: null });
  });

  it('counts what is waiting, what is new and what cannot be read', async () => {
    const { pods, misfits, meetup } = await stage();
    await source('COMPETITOR', misfits._id, { status: 'FAILED' });
    await source('COMPETITOR', misfits._id, { status: 'UNREADABLE' });
    await source('COMPETITOR', misfits._id, { status: 'FAILED', is_active: false });
    await source('OWN', pods._id, { status: 'FAILED', removed_at: NOW });
    await source('COMPETITOR', gone(), { status: 'FAILED' });
    await item('COMPETITOR', misfits._id, { first_seen_at: daysBefore(2) });
    await item('COMPETITOR', meetup._id, { first_seen_at: daysBefore(20) });
    await item('OWN', pods._id, { first_seen_at: daysBefore(1) });
    await CompetitorCandidateModel.create({ business_id: String(pods._id), name: 'New one', key: 'new' });
    await CompetitorCandidateModel.create({ business_id: String(pods._id), name: 'Dismissed', key: 'old', status: 'DISMISSED' });
    const board = await competitorDashboard(String(pods._id), 7, NOW);
    expect(board.totals).toEqual({ competitors: 2, sources: 6, failing_sources: 2, new_items: 1, candidates: 1, open_suggestions: 0 });
    expect(board.source_kinds).toEqual([
      { kind: 'INSTAGRAM', count: 4 },
      { kind: 'WEBSITE', count: 1 },
    ]);
  });

  it('draws the score and the audience over the window asked for', async () => {
    const { pods, misfits, reach } = await stage();
    await score(pods._id, 'OWN', pods._id, day(0), 40);
    await score(pods._id, 'COMPETITOR', misfits._id, day(3), 90);
    await score(pods._id, 'COMPETITOR', misfits._id, day(9), 10);
    await score(gone(), 'OWN', pods._id, day(1), 99);
    await snapshot(reach._id, 'COMPETITOR', misfits._id, day(2), 500);
    await snapshot('elsewhere', 'COMPETITOR', gone(), day(2), 900);
    const board = await competitorDashboard(String(pods._id), 7, NOW);
    expect(board.score_trend.days).toEqual([6, 5, 4, 3, 2, 1, 0].map(day));
    expect(board.score_trend.own).toEqual([null, null, null, null, null, null, 40]);
    expect(board.score_trend.best).toEqual([null, null, null, 90, null, null, null]);
    expect(board.audience_trend.competitors).toEqual([null, null, null, null, 500, 500, 500]);
    expect(board.audience_trend.own.every((value) => value === null)).toBe(true);
  });

  it('shows the eight competitor posts that drew the most in the window', async () => {
    const { pods, misfits } = await stage();
    const post = (text: string, over: Record<string, unknown>) => item('COMPETITOR', misfits._id, { text, published_at: daysBefore(2), ...over });
    await post('viewed', { views: 4000 });
    await post('talked', { comments: 90 });
    await post('liked', { likes: 250, kind: 'VIDEO' });
    await post('page', { likes: 9999, kind: 'PAGE' });
    await post('old', { likes: 9999, published_at: daysBefore(40) });
    await item('OWN', pods._id, { text: 'ours', likes: 9999, published_at: daysBefore(1) });
    await Promise.all(Array.from({ length: 8 }, (_unused, index) => post(`quiet ${index}`, { likes: index })));
    const { top_items } = await competitorDashboard(String(pods._id), 30, NOW);
    expect(top_items).toHaveLength(8);
    expect(top_items.slice(0, 3).map(({ text, owner_name }) => [text, owner_name])).toEqual([
      ['talked', 'Misfits'],
      ['liked', 'Misfits'],
      ['viewed', 'Misfits'],
    ]);
  });

  it('has the newest comparison', async () => {
    const { pods } = await stage();
    await analysis(pods._id, 'Older', 9);
    await analysis(pods._id, 'Newest', 1);
    await analysis(gone(), 'Another’s', 0);
    expect((await competitorDashboard(String(pods._id), null, NOW)).latest_analysis).toMatchObject({ headline: 'Newest' });
  });
});

describe('Competitors vs Duncit', () => {
  it('is everyone side by side, the weights used, and every comparison', async () => {
    const { pods } = await stage();
    await analysis(pods._id, 'Older', 9);
    await analysis(pods._id, 'Newest', 1);
    const page = await competitorComparison(pods, NOW);
    expect(page.business.name).toBe('Pods');
    expect(page.weights.filter(({ weight }) => weight > 0)).toEqual([{ key: 'REACH', weight: 100 }]);
    expect(page.subjects.map(({ owner, name }) => [owner, name])).toEqual([
      ['OWN', 'Pods'],
      ['COMPETITOR', 'Meetup'],
      ['COMPETITOR', 'Misfits'],
    ]);
    expect(page.analysis?.headline).toBe('Newest');
    expect(page.history.map(({ headline }) => headline)).toEqual(['Newest', 'Older']);
  });

  it('has no comparison before the first, and the default weights', async () => {
    const page = await competitorComparison(await business(), NOW);
    expect(page).toMatchObject({ analysis: null, history: [] });
    expect(page.weights.find(({ key }) => key === 'REACH')).toEqual({ key: 'REACH', weight: 20 });
  });

  it.each([
    [undefined, 20],
    [null, 20],
    [3, 3],
    [0, 1],
    [500, 20],
  ])('lists %s comparisons as %i at most', async (limit, size) => {
    await Promise.all(Array.from({ length: 22 }, (_unused, index) => analysis('b1', `H${index}`, index)));
    const list = await competitorAnalyses('b1', limit);
    expect(list).toHaveLength(size);
    expect(list[0]?.headline).toBe('H0');
  });
});

describe('one competitor', () => {
  it('has its score in each business it is in, and its followers over the window', async () => {
    const { store, meetup, pods } = await stage();
    const site = await source('COMPETITOR', meetup._id);
    await snapshot(site._id, 'COMPETITOR', meetup._id, day(1), 70);
    const page = await competitorDetail(meetup, 7, NOW);
    expect(page.competitor.name).toBe('Meetup');
    expect(page.scores.map(({ business_name, overall, rank, ranked, own_score, coverage_pct }) => [business_name, overall, rank, ranked, own_score, coverage_pct])).toEqual([
      ['Pods', 0, 3, 3, 60, 100],
      ['Store', 80, 1, 1, null, 100],
    ]);
    expect(page.scores[0]).toMatchObject({ business_id: String(pods._id), metrics: { web_score: 80 } });
    expect(page.scores[1]?.business_id).toBe(String(store._id));
    expect(page.scores[0]?.dimensions).toHaveLength(8);
    expect(page.audience_trend).toEqual({ days: [6, 5, 4, 3, 2, 1, 0].map(day), followers: [null, null, null, null, null, 70, 70] });
  });

  it('has no score while it is paused', async () => {
    const pods = await business();
    const doc = await competitor([pods], { status: 'PAUSED' });
    const page = await competitorDetail(await reload.competitor(doc._id), null, NOW);
    expect(page.scores).toEqual([expect.objectContaining({ overall: null, rank: null, coverage_pct: 0, dimensions: [] })]);
    expect(page.scores[0]?.metrics.followers).toBeNull();
    expect(page.audience_trend.days).toHaveLength(30);
  });
});
