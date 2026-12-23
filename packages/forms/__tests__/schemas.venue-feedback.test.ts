/**
 * A guest's Duncit feedback form — one schema for mWeb and the Duncit app. Its
 * limits are the server's (VENUE_FEEDBACK_LIMITS), so every boundary here is
 * one the server would refuse at. Assertions on messages are on KEYS.
 */
import { describe, expect, it } from 'vitest';
import { VENUE_FEEDBACK_LIMITS } from '@duncit/utils';

import { makeVenueFeedbackSchema } from '../src/schemas';

const t = (key: string, options?: { vars?: Record<string, string> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const schema = makeVenueFeedbackSchema(t);

const VALID = {
  experienceId: '64b7f0c2a1b2c3d4e5f60719',
  overall: 4,
  categories: { SERVICE: 5 },
  comment: 'Great',
  tags: ['friendly'],
  followUpConsent: false,
};

const issuesFor = (values: Record<string, unknown>) => {
  const result = schema.safeParse({ ...VALID, ...values });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}=${issue.message}`);
};

describe('makeVenueFeedbackSchema', () => {
  it('accepts a full feedback and trims the comment', () => {
    expect(schema.parse({ ...VALID, comment: '  Great  ' })).toEqual(VALID);
  });

  it('accepts a star rating alone: categories, comment and tags are optional', () => {
    expect(issuesFor({ categories: {}, comment: '', tags: [] })).toEqual([]);
  });

  it('asks for a visit to be picked', () => {
    expect(issuesFor({ experienceId: '' })).toEqual(['experienceId=venueFeedback.form.pick']);
  });

  it('asks for an overall rating: 0 (nothing picked) and 6 are refused, 1 and 5 pass', () => {
    expect(issuesFor({ overall: 0 })).toEqual(['overall=venueFeedback.form.overallRequired']);
    expect(issuesFor({ overall: 6 })).toEqual(['overall=venueFeedback.form.overallRequired']);
    expect(issuesFor({ overall: 1 })).toEqual([]);
    expect(issuesFor({ overall: 5 })).toEqual([]);
  });

  it('refuses a category the server does not know, or a category star out of range', () => {
    expect(issuesFor({ categories: { PARKING: 3 } })).not.toEqual([]);
    expect(issuesFor({ categories: { SERVICE: 0 } })).not.toEqual([]);
    expect(issuesFor({ categories: { SERVICE: 2.5 } })).not.toEqual([]);
  });

  it('refuses a comment over the limit and says the limit', () => {
    const max = VENUE_FEEDBACK_LIMITS.commentMax;
    expect(issuesFor({ comment: 'a'.repeat(max) })).toEqual([]);
    expect(issuesFor({ comment: 'a'.repeat(max + 1) })).toEqual([`comment=venueFeedback.form.commentTooLong:{"max":"${max}"}`]);
  });

  it('refuses more tags than the server keeps', () => {
    const tags = Array.from({ length: VENUE_FEEDBACK_LIMITS.tagsMax + 1 }, (_, index) => `tag${index}`);
    expect(issuesFor({ tags })).toHaveLength(1);
    expect(issuesFor({ tags: tags.slice(1) })).toEqual([]);
  });
});
