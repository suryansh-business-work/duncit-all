import { describe, expect, it } from 'vitest';
import { LEARNING_COMMENT_MAX, blankComment, makeLearningCommentSchema } from './comment.types';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);

describe('the comment form rules', () => {
  const schema = makeLearningCommentSchema(t);
  const issues = (text: string) => {
    const result = schema.safeParse(blankComment(text));
    return result.success ? [] : result.error.issues.map((issue) => issue.message);
  };

  it('starts empty, or with the text to edit', () => {
    expect(blankComment()).toEqual({ text: '' });
    expect(blankComment('@Asha ')).toEqual({ text: '@Asha ' });
  });

  it('takes 1 to 1000 characters', () => {
    expect(issues('Useful, thanks')).toEqual([]);
    expect(issues('a'.repeat(LEARNING_COMMENT_MAX))).toEqual([]);
  });

  it('asks for text, and names the limit once it is passed', () => {
    expect(issues('   ')).toEqual(['learning.comments.errRequired']);
    expect(issues('a'.repeat(LEARNING_COMMENT_MAX + 1))).toEqual([`learning.comments.errTooLong:{"max":${LEARNING_COMMENT_MAX}}`]);
  });
});
