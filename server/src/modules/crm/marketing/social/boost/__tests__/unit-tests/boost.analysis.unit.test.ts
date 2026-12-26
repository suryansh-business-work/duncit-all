import { analyseBoost, type AnalysedBoost } from '../../boost.analysis';
import type { BoostSegment } from '../../boost.types';

const NOW = new Date('2026-12-28T12:00:00.000Z');
const HALF_DAY_AGO = new Date('2026-12-28T00:00:00.000Z');
const TWO_DAYS_AGO = new Date('2026-12-26T12:00:00.000Z');

const figures = (over: Partial<NonNullable<AnalysedBoost['metrics']>> = {}) => ({
  spend: 100,
  impressions: 2000,
  reach: 1800,
  link_clicks: 30,
  frequency: 1.1,
  ...over,
});

const boost = (over: Partial<AnalysedBoost> = {}): AnalysedBoost => ({
  status: 'ACTIVE',
  goal: 'TRAFFIC',
  currency: 'INR',
  daily_budget: 100,
  activated_at: HALF_DAY_AGO,
  delivery_status: 'ACTIVE',
  review_feedback: '',
  metrics: figures(),
  segments: [],
  ...over,
});

const codes = (notes: { code: string }[]) => notes.map((n) => n.code);

describe('a boost that cannot be judged yet', () => {
  it('reports Meta’s refusal with its words', () => {
    const out = analyseBoost(boost({ delivery_status: 'DISAPPROVED', review_feedback: 'Too much text' }), NOW);
    expect(out.verdict).toBe('REJECTED');
    expect(out.reasons).toEqual([{ code: 'REVIEW_REJECTED', value: 'Too much text' }]);
    expect(codes(out.suggestions)).toEqual(['FIX_AND_RESUBMIT']);
  });

  it('suggests starting only a boost that is made and paused', () => {
    expect(codes(analyseBoost(boost({ status: 'PAUSED', activated_at: null }), NOW).suggestions)).toEqual(['START_WHEN_READY']);
    const failed = analyseBoost(boost({ status: 'FAILED', activated_at: null }), NOW);
    expect(failed).toEqual({ verdict: 'NOT_STARTED', reasons: [], suggestions: [] });
  });

  it('waits for Meta’s review', () => {
    expect(analyseBoost(boost({ delivery_status: 'PENDING_REVIEW' }), NOW).verdict).toBe('IN_REVIEW');
  });

  it('asks for more showings, and only says to wait while the boost runs', () => {
    const thin = analyseBoost(boost({ metrics: figures({ impressions: 999 }) }), NOW);
    expect(thin).toEqual({
      verdict: 'TOO_EARLY',
      reasons: [{ code: 'NEEDS_MORE_DATA', value: '1000' }],
      suggestions: [{ code: 'WAIT_A_DAY', value: '' }],
    });
    expect(analyseBoost(boost({ status: 'ENDED', metrics: null }), NOW).suggestions).toEqual([]);
  });

  it('calls out a budget that is not being spent after a day', () => {
    const out = analyseBoost(boost({ activated_at: TWO_DAYS_AGO, metrics: figures({ spend: 99 }) }), NOW);
    expect(out.verdict).toBe('POOR');
    expect(out.reasons).toEqual([{ code: 'UNDER_DELIVERY', value: '99' }]);
    expect(codes(out.suggestions)).toEqual(['WIDEN_AUDIENCE']);
    // Once it has stopped, what it did not spend is no longer a fault of the audience.
    expect(analyseBoost(boost({ status: 'ENDED', activated_at: TWO_DAYS_AGO, metrics: figures({ spend: 99 }) }), NOW).verdict).not.toBe('POOR');
    // Half the budget is enough.
    expect(analyseBoost(boost({ activated_at: TWO_DAYS_AGO, metrics: figures({ spend: 100 }) }), NOW).verdict).not.toBe('POOR');
  });
});

describe('a visits boost', () => {
  it('is good when people tap cheaply', () => {
    // 30 of 2000 is 1.5%; 100 rupees for 30 taps is 3.33.
    const out = analyseBoost(boost(), NOW);
    expect(out.verdict).toBe('GOOD');
    expect(out.reasons).toEqual([
      { code: 'CTR_GOOD', value: '1.5' },
      { code: 'CLICK_COST_GOOD', value: '3.33' },
    ]);
    expect(codes(out.suggestions)).toEqual(['KEEP_RUNNING']);
  });

  it('is average between the marks', () => {
    // 0.75% and 20 rupees a tap.
    const out = analyseBoost(boost({ metrics: figures({ link_clicks: 15, spend: 300 }) }), NOW);
    expect(out.verdict).toBe('AVERAGE');
    expect(codes(out.reasons)).toEqual(['CTR_AVERAGE', 'CLICK_COST_AVERAGE']);
    expect(codes(out.suggestions)).toEqual(['TRY_NEW_CREATIVE']);
  });

  it('is poor when few tap and each tap is dear', () => {
    const out = analyseBoost(boost({ metrics: figures({ link_clicks: 4, spend: 200 }) }), NOW);
    expect(out.verdict).toBe('POOR');
    expect(codes(out.reasons)).toEqual(['CTR_POOR', 'CLICK_COST_POOR']);
    expect(codes(out.suggestions)).toEqual(['PAUSE_AND_CHANGE']);
  });

  it('judges only the rate when there is no tap to price, or the money is not rupees', () => {
    expect(codes(analyseBoost(boost({ metrics: figures({ link_clicks: 0 }) }), NOW).reasons)).toEqual(['CTR_POOR']);
    expect(codes(analyseBoost(boost({ currency: 'USD' }), NOW).reasons)).toEqual(['CTR_GOOD']);
  });
});

describe('a reach boost', () => {
  const reach = (spend: number, people = 2000, over: Partial<AnalysedBoost> = {}) =>
    analyseBoost(boost({ goal: 'REACH', metrics: figures({ spend, reach: people }), ...over }), NOW);

  it('is judged on the price of 1,000 people', () => {
    expect(reach(100)).toMatchObject({ verdict: 'GOOD', reasons: [{ code: 'REACH_COST_GOOD', value: '50' }] });
    expect(reach(300).verdict).toBe('AVERAGE');
    expect(reach(500).verdict).toBe('POOR');
  });

  it('gives no money verdict without rupees or without anyone reached', () => {
    expect(reach(100, 2000, { currency: 'USD' })).toMatchObject({ verdict: 'AVERAGE', reasons: [] });
    expect(reach(100, 0)).toMatchObject({ verdict: 'AVERAGE', reasons: [] });
  });

  it('marks an ad down when the same people keep seeing it', () => {
    const out = analyseBoost(boost({ goal: 'REACH', metrics: figures({ spend: 100, frequency: 3.456 }) }), NOW);
    expect(out.verdict).toBe('AVERAGE');
    expect(out.reasons).toContainEqual({ code: 'SEEN_TOO_OFTEN', value: '3.46' });
    expect(codes(out.suggestions)).toEqual(['TRY_NEW_CREATIVE', 'WIDEN_AUDIENCE']);
  });
});

describe('the best group and placement', () => {
  const segment = (kind: BoostSegment['kind'], label: string, spend: number, reach: number, link_clicks: number, impressions = 500): BoostSegment => ({
    kind,
    label,
    spend,
    impressions,
    reach,
    link_clicks,
  });
  const segments = [
    segment('AUDIENCE', '18-24 male', 50, 1000, 5),
    segment('AUDIENCE', '25-34 female', 50, 400, 20),
    segment('AUDIENCE', 'tiny', 1, 1000, 100, 199),
    segment('PLACEMENT', 'feed', 40, 400, 0),
    segment('PLACEMENT', 'story', 40, 800, 8),
  ];

  it('picks by the price of a tap for visits and of a person for reach, ignoring thin groups', () => {
    const visits = analyseBoost(boost({ segments }), NOW).suggestions;
    expect(visits).toContainEqual({ code: 'BEST_AUDIENCE', value: '25-34 female' });
    expect(visits).toContainEqual({ code: 'BEST_PLACEMENT', value: 'story' });
    const reached = analyseBoost(boost({ goal: 'REACH', segments }), NOW).suggestions;
    expect(reached).toContainEqual({ code: 'BEST_AUDIENCE', value: '18-24 male' });
    expect(reached).toContainEqual({ code: 'BEST_PLACEMENT', value: 'story' });
  });
});

it('reads the clock itself when not handed one', () => {
  expect(analyseBoost(boost({ activated_at: new Date(), metrics: figures() })).verdict).toBe('GOOD');
});
