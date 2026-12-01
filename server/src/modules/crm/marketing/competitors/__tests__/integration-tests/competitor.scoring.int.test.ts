import { CompetitorModel } from '../../competitor.model';
import { CompetitorScoreModel } from '../../competitor.results.model';
import { dayOf, refreshScores, refreshScoresOf, scoreBusiness } from '../../competitor.scoring';
import { saveCompetitorSettings } from '../../competitor.settings';
import { DIMENSIONS } from '../../competitor.types';
import { business, competitor, daysBefore, gone, indexesReady, NOW, readSourceDoc, reload, snapshot, source, USER } from '../fixtures';

/** The scores of one business: our own accounts and every active competitor, measured together and kept once a day. */

const weights = (over: Record<string, number>) => Object.fromEntries(DIMENSIONS.map((key) => [key, over[key] ?? 0]));

beforeAll(indexesReady, 60_000);

describe('who is scored', () => {
  it('is us first, then each active competitor by name, with ranks', async () => {
    const pods = await business({ name: 'Pods', weights: weights({ REACH: 100 }) });
    const big = await competitor([pods], { name: 'Zed' });
    const small = await competitor([pods], { name: 'Alpha' });
    const unread = await competitor([pods], { name: 'Beta' });
    await competitor([pods], { name: 'Paused', status: 'PAUSED' });
    await competitor([await business()], { name: 'Elsewhere' });
    await readSourceDoc('OWN', pods._id, { followers: 1000 });
    await readSourceDoc('COMPETITOR', big._id, { followers: 100_000 });
    await readSourceDoc('COMPETITOR', small._id, { followers: 1000 });
    const subjects = await scoreBusiness(pods, NOW);
    expect(subjects.map(({ owner, name, overall, rank, coverage_pct }) => [owner, name, overall, rank, coverage_pct])).toEqual([
      ['OWN', 'Pods', 60, 2, 100],
      ['COMPETITOR', 'Alpha', 60, 2, 100],
      ['COMPETITOR', 'Beta', null, null, 0],
      ['COMPETITOR', 'Zed', 100, 1, 100],
    ]);
    expect(subjects[2]?.owner_id).toBe(String(unread._id));
  });

  it('counts only accounts that were read and are switched on', async () => {
    const pods = await business({ weights: weights({ REACH: 100 }) });
    await readSourceDoc('OWN', pods._id, { followers: 10 });
    await readSourceDoc('OWN', pods._id, { followers: 1000 }, { is_active: false });
    await source('OWN', pods._id, { metrics: { followers: 5000 } });
    expect((await scoreBusiness(pods, NOW))[0]?.metrics.followers).toBe(10);
  });

  it('uses the weights of Settings until the business has its own', async () => {
    await saveCompetitorSettings({ weights: weights({ WEB: 10 }) }, USER);
    const pods = await business();
    await readSourceDoc('OWN', pods._id, { web_score: 40, engagement_rate_pct: 6 });
    expect((await scoreBusiness(pods, NOW))[0]).toMatchObject({ overall: 40, coverage_pct: 100 });
    const own = await business({ weights: weights({ ENGAGEMENT: 10 }) });
    await readSourceDoc('OWN', own._id, { web_score: 40, engagement_rate_pct: 6 });
    expect((await scoreBusiness(own, NOW))[0]).toMatchObject({ overall: 91 });
  });
});

describe('growth', () => {
  const grown = async (...rows: [number, number | null][]) => {
    const pods = await business();
    const row = await readSourceDoc('OWN', pods._id, { followers: 1200 });
    await Promise.all(rows.map(([days, followers]) => snapshot(row._id, 'OWN', pods._id, dayOf(daysBefore(days)), followers)));
    return (await scoreBusiness(pods, NOW))[0]?.metrics.followers_change_pct;
  };

  it('is against the day a month ago', async () => {
    expect(await grown([35, 600], [30, 1000], [25, 1100], [1, 1190])).toBe(20);
  });

  it('is against an earlier day, or a later one, when that day was not read', async () => {
    expect(await grown([38, 600], [33, 1000])).toBe(20);
    expect(await grown([22, 1000], [20, 1100])).toBe(20);
  });

  it('is against the day nearest to a month ago, on either side of it', async () => {
    expect(await grown([40, 600], [29, 1000])).toBe(20);
    expect(await grown([31, 1000], [22, 600])).toBe(20);
    expect(await grown([32, 1000], [28, 600])).toBe(20);
    expect(await grown([30, null], [33, 1000], [20, 600])).toBe(20);
  });

  it('is against each account’s own nearest day', async () => {
    const pods = await business();
    const one = await readSourceDoc('OWN', pods._id, { followers: 1100 });
    const two = await readSourceDoc('OWN', pods._id, { followers: 110 });
    await snapshot(one._id, 'OWN', pods._id, dayOf(daysBefore(29)), 1000);
    await snapshot(two._id, 'OWN', pods._id, dayOf(daysBefore(36)), 100);
    expect((await scoreBusiness(pods, NOW))[0]?.metrics.followers_change_pct).toBe(10);
  });

  it('is unknown when no day near it was read, or none had followers', async () => {
    expect(await grown([41, 1000], [19, 1000])).toBeNull();
    expect(await grown([30, null])).toBeNull();
    expect(await grown()).toBeNull();
  });
});

describe('keeping them', () => {
  it('is one row a subject a day, the last worked out', async () => {
    const pods = await business({ name: 'Pods' });
    const misfits = await competitor([pods], { name: 'Misfits' });
    await readSourceDoc('COMPETITOR', misfits._id, { followers: 100, web_score: 50 });
    await refreshScores(String(pods._id), NOW);
    await readSourceDoc('COMPETITOR', misfits._id, { web_score: 90 });
    await refreshScores(String(pods._id), NOW);
    await refreshScores(String(pods._id), daysBefore(-1));
    const rows = await CompetitorScoreModel.find({ owner: 'COMPETITOR' }).sort({ day: 1 }).lean();
    expect(rows.map(({ day, name, owner_id }) => [day, name, owner_id])).toEqual([
      ['2026-12-01', 'Misfits', String(misfits._id)],
      ['2026-12-02', 'Misfits', String(misfits._id)],
    ]);
    expect(rows[0]?.dimensions.find(({ key }) => key === 'WEB')).toMatchObject({ score: 90, weight: 10 });
    expect(rows[0]?.metrics).toMatchObject({ followers: 100, web_score: 90 });
    expect(await CompetitorScoreModel.countDocuments({ owner: 'OWN' })).toBe(2);
    expect((await reload.competitor(misfits._id)).last_score).toBe(rows[0]?.overall);
  });

  it('takes somebody no longer tracked out of today, and leaves the days before', async () => {
    const pods = await business();
    const misfits = await competitor([pods]);
    await refreshScores(String(pods._id), daysBefore(1));
    await refreshScores(String(pods._id), NOW);
    const other = await business();
    await refreshScores(String(other._id), NOW);
    await CompetitorModel.updateOne({ _id: misfits._id }, { $set: { status: 'PAUSED' } });
    await refreshScores(String(pods._id), NOW);
    const rows = await CompetitorScoreModel.find({ business_id: String(pods._id), owner: 'COMPETITOR' }).lean();
    expect(rows.map(({ day }) => day)).toEqual(['2026-11-30']);
    expect(await CompetitorScoreModel.countDocuments({ business_id: String(other._id) })).toBe(1);
  });

  it('is nothing for a business that is gone', async () => {
    expect(await refreshScores(gone(), NOW)).toEqual([]);
    expect(await CompetitorScoreModel.countDocuments()).toBe(0);
  });

  it('is done once for each business named, today by itself', async () => {
    const [one, two] = [await business(), await business()];
    const before = dayOf(new Date());
    await refreshScoresOf([String(one._id), String(two._id), String(one._id)]);
    const rows = await CompetitorScoreModel.find().lean();
    expect(rows).toHaveLength(2);
    for (const { day } of rows) expect([before, dayOf(new Date())]).toContain(day);
  });

  it('is the day of the admin’s time zone', () => {
    expect(dayOf(new Date('2026-11-30T20:00:00Z'))).toBe('2026-12-01');
  });
});
