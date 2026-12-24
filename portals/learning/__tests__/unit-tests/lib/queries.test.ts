import { describe, expect, it } from 'vitest';
import { print } from 'graphql';
import { STAFF_LEARNINGS, STAFF_LEARNING_CARDS } from '../../../src/lib/queries';

describe('the watch page query', () => {
  it('reads the engagement numbers through the shared fragment, so the bar and the Apollo cache see the same fields', () => {
    const text = print(STAFF_LEARNINGS);

    expect(text).toContain('...LearningEngagementFields');
    expect(text).toMatch(/fragment LearningEngagementFields on Tutorial \{[^}]*comment_count[^}]*\}/);
    expect(text).toContain('view_count');
  });

  it('keeps the cards query to the few numbers a card draws', () => {
    const text = print(STAFF_LEARNING_CARDS);

    expect(text).toContain('like_count');
    expect(text).not.toContain('LearningEngagementFields');
  });
});
