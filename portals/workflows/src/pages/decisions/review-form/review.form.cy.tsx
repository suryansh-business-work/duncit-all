import { describe, expect, it } from 'vitest';
import type { Decision } from '../../../lib/types';
import { buildReviewSchema, REVIEW_LIMITS, reviewValues } from './review.types';

const t = (key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const schema = buildReviewSchema(t as never);
const issues = (over: Record<string, unknown>) => {
  const result = schema.safeParse({ verdict: 'CORRECT', better_choice: '', lesson: '', everywhere: false, ...over });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

describe('what a person says about a decision', () => {
  it('may simply be that it was right', () => {
    expect(issues({})).toEqual([]);
  });

  it('says what to do instead when it was wrong', () => {
    expect(issues({ verdict: 'WRONG' })).toEqual(['lesson: workflows.decisions.sayWhat']);
    expect(issues({ verdict: 'WRONG', better_choice: 'The reel' })).toEqual([]);
    expect(issues({ verdict: 'WRONG', lesson: 'Never post on Sundays' })).toEqual([]);
  });

  it('holds both texts to the server’s length', () => {
    expect(issues({ better_choice: 'x'.repeat(REVIEW_LIMITS.better + 1) })).toEqual(['better_choice: workflows.decisions.tooLong:{"max":500}']);
    expect(issues({ lesson: 'x'.repeat(REVIEW_LIMITS.lesson + 1) })).toEqual(['lesson: workflows.decisions.tooLong:{"max":1000}']);
  });

  it('starts from what was said before', () => {
    const decision = { verdict: 'WRONG', better_choice: 'The reel', lesson: 'Prefer reels' } as Decision;
    expect(reviewValues(decision)).toEqual({ verdict: 'WRONG', better_choice: 'The reel', lesson: 'Prefer reels', everywhere: false });
    expect(reviewValues({ ...decision, verdict: 'PENDING' }).verdict).toBe('CORRECT');
  });
});
