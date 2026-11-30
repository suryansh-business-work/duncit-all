/**
 * The answer Instagram, Facebook and Threads share: what comes back for each
 * metric, and what is made of one metric refusing the whole call.
 */
import { SocialApiError } from '../../../../social/providers/http';
import { askGraph, fill, kindOf, sumOf, together, valueOf, type GraphInsight } from '../../insights/graph.insights';
import { blank } from '../../insights/reading';
import { metric } from '../fakeNetwork';

const refusal = (code: number, message = 'refused') => new SocialApiError('Instagram', 400, message, code === 190, { code });

describe('askGraph', () => {
  it('asks for all of them at once, and what is left out is not there yet', async () => {
    const ask = jest.fn(async () => ({ data: [metric('views', 40)] }));
    const answers = await askGraph(['views', 'reach'], ask);
    expect(ask.mock.calls).toEqual([['views,reach']]);
    expect(answers.get('reach')).toBe('NOT_YET');
    expect(valueOf(answers.get('views'))).toBe(40);
  });

  it('asks one by one when a metric is refused, and loses only that one', async () => {
    const ask = jest.fn(async (names: string) => {
      if (names.includes('impressions')) throw refusal(100, '(#100) The value must be a valid insights metric');
      return { data: [metric(names, 7)] };
    });
    const answers = await askGraph(['impressions', 'reach'], ask);
    expect(ask.mock.calls.map(([names]) => names)).toEqual(['impressions,reach', 'impressions', 'reach']);
    expect(answers.get('impressions')).toBe('NOT_SUPPORTED');
    expect(valueOf(answers.get('reach'))).toBe(7);
  });

  it('does not ask again when the whole call was refused for another reason', async () => {
    const ask = jest.fn(async () => Promise.reject(refusal(10)));
    const answers = await askGraph(['views', 'reach'], ask);
    expect(ask).toHaveBeenCalledTimes(1);
    expect([...answers.values()]).toEqual(['MISSING_PERMISSION', 'MISSING_PERMISSION']);
  });

  it('takes an answer with no data as nothing yet, and one it cannot read as no answer', async () => {
    expect([...(await askGraph(['views'], async () => ({}))).values()]).toEqual(['NOT_YET']);
    expect([...(await askGraph(['views'], async () => ({ data: 'oops' as never }))).values()]).toEqual(['UNAVAILABLE']);
  });
});

describe('the value of a metric', () => {
  const series: GraphInsight = { name: 'views', values: [{ value: 3 }, { value: '4' }, { value: 'x' }] };

  it('is its lifetime value, or its total', () => {
    expect(valueOf({ name: 'reach', total_value: { value: 12 } })).toBe(12);
    expect(valueOf(series)).toBe(3);
    expect(valueOf({ name: 'reach' })).toBe('NOT_YET');
    expect(valueOf('RATE_LIMITED')).toBe('RATE_LIMITED');
    expect(valueOf(undefined)).toBe('NOT_YET');
  });

  it('adds up a series, a total per link, or a single total', () => {
    expect(sumOf(series)).toBe(7);
    expect(sumOf({ name: 'clicks', link_total_values: [{ value: 11 }, { value: 2 }] })).toBe(13);
    expect(sumOf({ name: 'likes', total_value: { value: 5 } })).toBe(5);
    expect(sumOf({ name: 'likes' })).toBe('NOT_YET');
    expect(sumOf('MISSING_PERMISSION')).toBe('MISSING_PERMISSION');
    expect(sumOf(undefined)).toBe('NOT_YET');
  });

  it('puts several together, leaving out the ones that did not come', () => {
    const answers = new Map<string, GraphInsight | 'NOT_SUPPORTED'>([
      ['reposts', metric('reposts', 2)],
      ['quotes', 'NOT_SUPPORTED'],
    ]);
    expect(together(answers, ['reposts', 'quotes'])).toBe(2);
    expect(together(answers, ['quotes'])).toBe('NOT_SUPPORTED');
  });
});

describe('kindOf', () => {
  it('reads one kind of a breakdown, which leaves out the ones that are zero', () => {
    const clicks = metric('post_clicks_by_type', { 'link clicks': 18, 'photo view': 'x' });
    expect(kindOf(clicks, 'link clicks')).toBe(18);
    expect(kindOf(clicks, 'other clicks')).toBe(0);
  });

  it('makes no zero of a breakdown that is not there', () => {
    expect(kindOf(metric('post_clicks_by_type', null), 'link clicks')).toBe('NOT_YET');
    expect(kindOf(metric('post_clicks_by_type', 7), 'link clicks')).toBe('NOT_YET');
    expect(kindOf({ name: 'post_clicks_by_type' }, 'link clicks')).toBe('NOT_YET');
    expect(kindOf('MISSING_PERMISSION', 'link clicks')).toBe('MISSING_PERMISSION');
    expect(kindOf(undefined, 'link clicks')).toBe('NOT_YET');
  });
});

describe('fill', () => {
  const answers = new Map<string, GraphInsight>([
    ['likes', metric('likes', 9)],
    ['ig_reels_avg_watch_time', metric('ig_reels_avg_watch_time', 4_260)],
  ]);

  it('writes the figures down under their own names, and never over one that is there', () => {
    const reading = blank();
    reading.figures.likes = 11;
    fill(reading, answers, { likes: 'likes', saved: 'saves' });
    expect(reading).toEqual({ figures: { likes: 11 }, gaps: { saves: 'NOT_YET' } });
  });

  it('turns milliseconds into seconds, and leaves a reason as it is', () => {
    const reading = blank();
    fill(reading, answers, { ig_reels_avg_watch_time: 'avg_watch_s', ig_reels_video_view_total_time: 'watch_time_s' }, true);
    expect(reading).toEqual({ figures: { avg_watch_s: 4.3 }, gaps: { watch_time_s: 'NOT_YET' } });
  });
});
