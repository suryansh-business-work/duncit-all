/** The reputation dashboard's numbers, worked out without AI from Duncit's own feedback. */
import { WEAK_CATEGORY_BELOW, WEAK_CATEGORY_MIN_RATINGS, dayKey, summarizeFeedback } from '../../reputation.analytics';

const FROM = new Date('2026-12-01T00:00:00.000Z');
const at = (days: number) => new Date(FROM.getTime() + days * 86_400_000);

type Row = Parameters<typeof summarizeFeedback>[0][number];
const row = (overall: number, over: Partial<Row> = {}): Row => ({ overall, categories: {}, tags: [], created_at: at(0), complaint: null, ...over });

describe('summarizeFeedback', () => {
  it('answers zeros, never a made-up number, for a period with no feedback', () => {
    expect(summarizeFeedback([], FROM)).toEqual({
      count: 0,
      average: 0,
      distribution: [1, 2, 3, 4, 5].map((stars) => ({ stars, count: 0 })),
      categories: [],
      sentiment: { positive_pct: 0, neutral_pct: 0, negative_pct: 0 },
      positive_themes: [],
      issues: [],
      trend: [],
      complaints: { open: 0, in_progress: 0, resolved: 0 },
      improve_categories: [],
    });
  });

  it('averages, spreads and splits sentiment at 4+ positive and 2- negative', () => {
    const summary = summarizeFeedback([row(5), row(4), row(3), row(1)], FROM);
    expect(summary.count).toBe(4);
    expect(summary.average).toBe(3.3);
    expect(summary.distribution).toEqual([
      { stars: 1, count: 1 },
      { stars: 2, count: 0 },
      { stars: 3, count: 1 },
      { stars: 4, count: 1 },
      { stars: 5, count: 1 },
    ]);
    expect(summary.sentiment).toEqual({ positive_pct: 50, neutral_pct: 25, negative_pct: 25 });
  });

  it('averages each category only over the ratings it got, and names a weak one only with enough ratings', () => {
    const rows = [
      row(2, { categories: { SERVICE: 2, CLEANLINESS: 5 } }),
      row(3, { categories: { SERVICE: 3, AMBIENCE: 1 } }),
      row(4, { categories: { SERVICE: 3 } }),
      // An older row saved without categories still counts for the overall rating.
      row(5, { categories: undefined as unknown as Record<string, number> }),
    ];
    const summary = summarizeFeedback(rows, FROM);
    expect(summary.categories).toEqual([
      { category: 'SERVICE', average: 2.7, count: 3 },
      { category: 'CLEANLINESS', average: 5, count: 1 },
      { category: 'AMBIENCE', average: 1, count: 1 },
    ]);
    // AMBIENCE is lower still, but one rating is not a pattern.
    expect(summary.improve_categories).toEqual(['SERVICE']);
    expect(WEAK_CATEGORY_MIN_RATINGS).toBe(3);
    expect(WEAK_CATEGORY_BELOW).toBe(3.5);
  });

  it('counts tags as praise on 4+ and as issues on 2-, ranked by count then name, five at most', () => {
    const rows = [
      row(5, { tags: ['coffee', 'staff'] }),
      row(4, { tags: ['coffee', 'music'] }),
      row(1, { tags: ['slow', 'coffee'] }),
      row(2, { tags: ['slow', 'noisy'] }),
      // A middling rating is neither praise nor an issue.
      row(3, { tags: ['parking'] }),
      // An older row saved without tags.
      row(5, { tags: undefined as unknown as string[] }),
      row(5, { tags: ['a1', 'a2', 'a3', 'a4'] }),
    ];
    const summary = summarizeFeedback(rows, FROM);
    expect(summary.positive_themes).toEqual([
      { tag: 'coffee', count: 2 },
      { tag: 'a1', count: 1 },
      { tag: 'a2', count: 1 },
      { tag: 'a3', count: 1 },
      { tag: 'a4', count: 1 },
    ]);
    expect(summary.issues).toEqual([
      { tag: 'slow', count: 2 },
      { tag: 'coffee', count: 1 },
      { tag: 'noisy', count: 1 },
    ]);
    expect(summary.positive_themes.concat(summary.issues).map((theme) => theme.tag)).not.toContain('parking');
  });

  it('trends the average week by week from the start of the period', () => {
    const summary = summarizeFeedback([row(2, { created_at: at(8) }), row(4, { created_at: at(1) }), row(5, { created_at: at(9) }), row(3, { created_at: at(2) })], FROM);
    expect(summary.trend).toEqual([
      { week_start: '2026-12-01', average: 3.5, count: 2 },
      { week_start: '2026-12-08', average: 3.5, count: 2 },
    ]);
  });

  it('counts complaints by their status and skips feedback without one', () => {
    const complaint = (status: string) => ({ complaint: { status } });
    const summary = summarizeFeedback(
      [row(1, complaint('OPEN')), row(2, complaint('OPEN')), row(1, complaint('IN_PROGRESS')), row(2, complaint('RESOLVED')), row(5), row(2, complaint('UNKNOWN'))],
      FROM
    );
    expect(summary.complaints).toEqual({ open: 2, in_progress: 1, resolved: 1 });
  });

  it('keys a day by its UTC date', () => {
    expect(dayKey(new Date('2026-12-23T23:59:59.000Z'))).toBe('2026-12-23');
  });
});
